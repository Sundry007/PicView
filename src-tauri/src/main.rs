// 防止 Windows 发布版弹出控制台黑框
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai_upscale;
mod file_assoc;
mod formats;
mod processor;
mod state;
#[cfg(test)]
mod tests;

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use tauri::http::{header, Response, StatusCode};
use tauri::{Manager, State};

use crate::ai_upscale::{
    build_ai_status, detect_gpu_name, download_and_install_ai_engine, run_ai_upscale,
    AiEngineStatus,
};
use crate::file_assoc::{
    get_file_assoc_status, register_file_associations, unregister_file_associations,
    FileAssocStatus,
};
use crate::formats::{
    decode_image, extract_exif_and_histogram, is_supported_image, mime_for_ext,
    scan_directory_images, ImageExifInfo,
};
use crate::processor::{
    crop_image as do_crop_image, encode_fast_preview_png, encode_thumbnail_jpeg, encode_to_format,
    fast_enhance_image, resize_simd, rotate_free_bicubic, FastEnhanceParams,
};
use crate::state::{AppState, ImageDocument, MemoryStats, OpenResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportEstimate {
    estimated_bytes: u64,
    original_bytes: u64,
    ratio_percent: f64,
    width: u32,
    height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportResult {
    saved_path: String,
    saved_bytes: u64,
}

/// 获取命令行启动参数中传入的首个有效图片/目录路径
#[tauri::command]
fn get_startup_path(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    Ok(guard.startup_path.clone())
}

/// 打开指定图片或目录：扫描同目录全部支持格式并自然排序，仅探测文件头元数据
#[tauri::command]
async fn open_path(path: String, state: State<'_, AppState>) -> Result<OpenResult, String> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(format!("路径不存在: {path}"));
    }

    let (dir, selected_file) = if target.is_dir() {
        let items = scan_directory_images(&target)?;
        if items.is_empty() {
            return Err("该文件夹中未找到受支持的图片文件".into());
        }
        (target.clone(), PathBuf::from(&items[0].path))
    } else {
        if !is_supported_image(&target) {
            return Err("暂不支持该文件格式".into());
        }
        let parent = target
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        (parent, target.clone())
    };

    let items = tauri::async_runtime::spawn_blocking(move || scan_directory_images(&dir))
        .await
        .map_err(|e| format!("后台扫描目录失败: {e}"))??;

    let selected_norm = selected_file.to_string_lossy().to_ascii_lowercase();
    let mut current_index = items
        .iter()
        .position(|it| it.path.to_ascii_lowercase() == selected_norm)
        .unwrap_or(0);

    let active_path = if items.is_empty() {
        selected_file
    } else {
        if current_index >= items.len() {
            current_index = 0;
        }
        PathBuf::from(&items[current_index].path)
    };

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let doc = guard.load_document_meta(&active_path)?;
    guard.items = items.clone();
    guard.current_index = current_index;

    Ok(OpenResult {
        document: doc,
        items,
        current_index,
    })
}

/// 切换到当前目录列表的指定索引（瞬间清空旧图编辑缓冲以维持极低内存）
#[tauri::command]
async fn switch_to_index(index: usize, state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let target_path = guard
        .items
        .get(index)
        .map(|it| PathBuf::from(&it.path))
        .ok_or("图片索引越界")?;
    let doc = guard.load_document_meta(&target_path)?;
    guard.current_index = index;
    Ok(doc)
}

/// 异步解析当前图片 EXIF 拍摄信息与 64 档 RGB / 亮度直方图
#[tauri::command]
async fn get_image_info(state: State<'_, AppState>) -> Result<ImageExifInfo, String> {
    let (path, editor_clone) = {
        let guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        let p = guard
            .doc
            .as_ref()
            .map(|d| PathBuf::from(&d.path))
            .ok_or("当前未打开图片")?;
        (p, guard.editor_image.clone())
    };

    tauri::async_runtime::spawn_blocking(move || {
        extract_exif_and_histogram(&path, editor_clone.as_ref())
    })
    .await
    .map_err(|e| format!("读取图像信息失败: {e}"))
}

/// 90 度顺/逆时针快速旋转
#[tauri::command]
async fn rotate_90(clockwise: bool, state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let rotated = tauri::async_runtime::spawn_blocking(move || {
        if clockwise {
            img.rotate90()
        } else {
            img.rotate270()
        }
    })
    .await
    .map_err(|e| format!("旋转失败: {e}"))?;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.commit_edit(rotated)
}

/// 水平或垂直镜像翻转
#[tauri::command]
async fn flip_image(horizontal: bool, state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let flipped = tauri::async_runtime::spawn_blocking(move || {
        if horizontal {
            img.fliph()
        } else {
            img.flipv()
        }
    })
    .await
    .map_err(|e| format!("翻转失败: {e}"))?;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.commit_edit(flipped)
}

/// 自由角度高精度双三次旋转（支持自动裁切旋转黑边）
#[tauri::command]
async fn rotate_free(
    angle_deg: f32,
    auto_crop: bool,
    state: State<'_, AppState>,
) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let rotated =
        tauri::async_runtime::spawn_blocking(move || rotate_free_bicubic(&img, angle_deg, auto_crop))
            .await
            .map_err(|e| format!("自由旋转失败: {e}"))??;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.commit_edit(rotated)
}

/// 按像素矩形精确裁剪
#[tauri::command]
async fn crop_image(
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    state: State<'_, AppState>,
) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let cropped = tauri::async_runtime::spawn_blocking(move || do_crop_image(&img, x, y, width, height))
        .await
        .map_err(|e| format!("裁剪失败: {e}"))??;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.commit_edit(cropped)
}

/// SIMD 高性能尺寸调整
#[tauri::command]
async fn resize_image(
    width: u32,
    height: u32,
    algorithm: String,
    state: State<'_, AppState>,
) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let resized =
        tauri::async_runtime::spawn_blocking(move || resize_simd(&img, width, height, &algorithm))
            .await
            .map_err(|e| format!("缩放失败: {e}"))??;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.commit_edit(resized)
}

/// 纯 Rust 极速清晰化预览（不覆盖当前图，直接进入左右分屏对比模式）
#[tauri::command]
async fn preview_fast_enhance(
    params: FastEnhanceParams,
    state: State<'_, AppState>,
) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let scale_label = format!("极速高清 {}x", params.scale.clamp(1, 4));
    let enhanced = tauri::async_runtime::spawn_blocking(move || fast_enhance_image(&img, &params))
        .await
        .map_err(|e| format!("高清增强失败: {e}"))??;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.set_compare_preview(enhanced, scale_label)
}

/// 检测本地 Real-ESRGAN Vulkan GPU 引擎及可用模型状态（首次按需后台探测 GPU 型号并缓存，不拖慢冷启动）
#[tauri::command]
async fn get_ai_status(state: State<'_, AppState>) -> Result<AiEngineStatus, String> {
    let cached_gpu = {
        let guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.gpu_name.clone()
    };

    let gpu_name = match cached_gpu {
        Some(name) => name,
        None => {
            let detected = tauri::async_runtime::spawn_blocking(detect_gpu_name)
                .await
                .unwrap_or_else(|_| "Vulkan 兼容 GPU".into());
            if let Ok(mut guard) = state.inner.lock() {
                guard.gpu_name = Some(detected.clone());
            }
            detected
        }
    };

    Ok(build_ai_status(&gpu_name))
}

/// 一键下载配置本地 Real-ESRGAN Vulkan 引擎
#[tauri::command]
async fn download_ai_engine(state: State<'_, AppState>) -> Result<AiEngineStatus, String> {
    let cached_gpu = {
        let guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.gpu_name.clone()
    };
    let gpu = match cached_gpu {
        Some(name) => name,
        None => tauri::async_runtime::spawn_blocking(detect_gpu_name)
            .await
            .unwrap_or_else(|_| "Vulkan 兼容 GPU".into()),
    };

    tauri::async_runtime::spawn_blocking(move || download_and_install_ai_engine(&gpu))
        .await
        .map_err(|e| format!("下载配置 AI 引擎失败: {e}"))?
}

/// 调用本地 Real-ESRGAN Vulkan GPU 执行真 AI 超分辨率并生成分屏对比预览
#[tauri::command]
async fn preview_ai_upscale(
    model_id: String,
    scale: u32,
    state: State<'_, AppState>,
) -> Result<ImageDocument, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let label = format!("AI 超清 {}x", if scale == 4 { 4 } else { 2 });
    let upscaled = tauri::async_runtime::spawn_blocking(move || run_ai_upscale(&img, &model_id, scale))
        .await
        .map_err(|e| format!("AI 超分任务异常: {e}"))??;

    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.set_compare_preview(upscaled, label)
}

/// 确认应用当前高清对比预览图
#[tauri::command]
fn apply_compare_preview(state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let preview = guard.compare_image.take().ok_or("当前没有可应用的高清预览")?;
    guard.compare_encoded_cache = None;
    guard.compare_label = None;
    guard.commit_edit(preview)
}

/// 放弃高清对比预览并立即释放预览缓冲区
#[tauri::command]
fn discard_compare_preview(state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    guard.compare_image = None;
    guard.compare_encoded_cache = None;
    guard.compare_label = None;
    let doc = guard.doc.as_mut().ok_or("当前未打开图片")?;
    doc.has_compare_preview = false;
    doc.compare_preview_width = None;
    doc.compare_preview_height = None;
    doc.compare_label = None;
    Ok(doc.clone())
}

/// 撤销上一步编辑
#[tauri::command]
fn undo_edit(state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let prev = guard.undo_stack.pop().ok_or("没有可撤销的历史记录")?;
    if let Some(curr) = guard.editor_image.take() {
        guard.redo_stack.push(curr);
    }
    guard.compare_image = None;
    guard.compare_encoded_cache = None;
    guard.compare_label = None;

    let w = prev.width();
    let h = prev.height();
    let png = encode_fast_preview_png(&prev)?;
    guard.revision_counter += 1;
    let rev = guard.revision_counter;
    guard.editor_image = Some(prev);
    guard.encoded_current_cache = Some((rev, png));

    let can_undo = !guard.undo_stack.is_empty();
    let can_redo = !guard.redo_stack.is_empty();
    let doc = guard.doc.as_mut().ok_or("当前无打开文档")?;
    doc.width = w;
    doc.height = h;
    doc.revision = rev;
    doc.is_dirty = can_undo;
    doc.can_undo = can_undo;
    doc.can_redo = can_redo;
    doc.has_compare_preview = false;
    doc.compare_preview_width = None;
    doc.compare_preview_height = None;
    doc.compare_label = None;
    Ok(doc.clone())
}

/// 重做已撤销的编辑
#[tauri::command]
fn redo_edit(state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let next = guard.redo_stack.pop().ok_or("没有可重做的历史记录")?;
    if let Some(curr) = guard.editor_image.take() {
        guard.undo_stack.push(curr);
    }
    let w = next.width();
    let h = next.height();
    let png = encode_fast_preview_png(&next)?;
    guard.revision_counter += 1;
    let rev = guard.revision_counter;
    guard.editor_image = Some(next);
    guard.encoded_current_cache = Some((rev, png));

    let can_undo = !guard.undo_stack.is_empty();
    let can_redo = !guard.redo_stack.is_empty();
    let doc = guard.doc.as_mut().ok_or("当前无打开文档")?;
    doc.width = w;
    doc.height = h;
    doc.revision = rev;
    doc.is_dirty = true;
    doc.can_undo = can_undo;
    doc.can_redo = can_redo;
    doc.has_compare_preview = false;
    Ok(doc.clone())
}

/// 放弃所有编辑并恢复原始磁盘文件（同时彻底释放编辑内存）
#[tauri::command]
fn reset_to_original(state: State<'_, AppState>) -> Result<ImageDocument, String> {
    let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    let path = guard
        .doc
        .as_ref()
        .map(|d| PathBuf::from(&d.path))
        .ok_or("当前未打开图片")?;
    guard.load_document_meta(&path)
}

/// 实时估算指定目标格式与压缩质量下的输出文件体积
#[tauri::command]
async fn estimate_export_size(
    format: String,
    quality: u8,
    state: State<'_, AppState>,
) -> Result<ExportEstimate, String> {
    let (img, orig_size) = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        let sz = guard.doc.as_ref().map(|d| d.file_size).unwrap_or(1);
        let im = guard.ensure_editor_image()?;
        (im, sz)
    };

    let w = img.width();
    let h = img.height();
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        encode_to_format(&img, &format, quality, true)
    })
    .await
    .map_err(|e| format!("估算体积失败: {e}"))??;

    let est = bytes.len() as u64;
    let ratio = if orig_size > 0 {
        (est as f64 / orig_size as f64) * 100.0
    } else {
        100.0
    };

    Ok(ExportEstimate {
        estimated_bytes: est,
        original_bytes: orig_size,
        ratio_percent: ratio,
        width: w,
        height: h,
    })
}

/// 编码并将当前图像导出到目标路径
#[tauri::command]
async fn export_image(
    target_path: String,
    format: String,
    quality: u8,
    state: State<'_, AppState>,
) -> Result<ExportResult, String> {
    let img = {
        let mut guard = state.inner.lock().map_err(|_| "状态锁异常")?;
        guard.ensure_editor_image()?
    };

    let out_path = PathBuf::from(&target_path);
    let saved_bytes = tauri::async_runtime::spawn_blocking(move || -> Result<u64, String> {
        let bytes = encode_to_format(&img, &format, quality, false)?;
        if let Some(parent) = out_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(&out_path, &bytes).map_err(|e| format!("写入文件失败: {e}"))?;
        Ok(bytes.len() as u64)
    })
    .await
    .map_err(|e| format!("导出任务失败: {e}"))??;

    Ok(ExportResult {
        saved_path: target_path,
        saved_bytes,
    })
}

/// 在 Windows 资源管理器中打开并高亮选中当前文件
#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(format!("/select,{path}"))
            .spawn()
            .map_err(|e| format!("打开资源管理器失败: {e}"))?;
    }
    Ok(())
}

/// 返回后端缓存与内存占用概况（用于性能自检）
#[tauri::command]
fn get_memory_stats(state: State<'_, AppState>) -> Result<MemoryStats, String> {
    let guard = state.inner.lock().map_err(|_| "状态锁异常")?;
    Ok(MemoryStats {
        thumb_cache_count: guard.thumb_cache.len(),
        history_steps: guard.undo_stack.len() + guard.redo_stack.len(),
        editor_loaded: guard.editor_image.is_some(),
    })
}

/// 查询当前 Windows 默认应用与图片格式关联状态
#[tauri::command]
fn get_default_app_status() -> FileAssocStatus {
    get_file_assoc_status()
}

/// 注册 18 种支持图片格式关联，并可选直接打开 Windows 默认应用设置页
#[tauri::command]
fn register_default_app(open_settings: bool) -> Result<FileAssocStatus, String> {
    register_file_associations(open_settings)
}

/// 清理 PicView 在当前用户下的文件格式关联
#[tauri::command]
fn unregister_default_app() -> Result<FileAssocStatus, String> {
    unregister_file_associations()
}

/// 构造二进制图像 HTTP 响应（带 no-store 防止 WebView2 无上限囤积历史大图内存）
fn build_binary_response(status: StatusCode, mime: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(body)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

/// 解析 URL query 参数中的指定键
fn extract_query_param(query: &str, key: &str) -> Option<String> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return Some(percent_decode_str(v).decode_utf8_lossy().into_owned());
            }
        }
    }
    None
}

/// 处理自定义 picview:// 异步二进制图像流协议（零 Base64 膨胀、极致低内存）
fn handle_picview_protocol(
    app: &tauri::AppHandle,
    uri_path: &str,
    uri_query: &str,
) -> Response<Vec<u8>> {
    let state = app.state::<AppState>();
    let route = uri_path.trim_start_matches('/');

    match route {
        "current" => {
            let direct_info = {
                let guard = match state.inner.lock() {
                    Ok(g) => g,
                    Err(_) => {
                        return build_binary_response(
                            StatusCode::INTERNAL_SERVER_ERROR,
                            "text/plain",
                            b"lock error".to_vec(),
                        )
                    }
                };
                if guard.can_direct_stream_current() {
                    guard
                        .doc
                        .as_ref()
                        .map(|d| (PathBuf::from(&d.path), d.extension.clone()))
                } else {
                    None
                }
            };

            if let Some((file_path, ext)) = direct_info {
                return match fs::read(&file_path) {
                    Ok(bytes) => build_binary_response(StatusCode::OK, mime_for_ext(&ext), bytes),
                    Err(e) => build_binary_response(
                        StatusCode::NOT_FOUND,
                        "text/plain",
                        format!("read error: {e}").into_bytes(),
                    ),
                };
            }

            let cached_or_source = {
                let guard = match state.inner.lock() {
                    Ok(g) => g,
                    Err(_) => {
                        return build_binary_response(
                            StatusCode::INTERNAL_SERVER_ERROR,
                            "text/plain",
                            b"lock error".to_vec(),
                        )
                    }
                };
                let rev = guard.doc.as_ref().map(|d| d.revision).unwrap_or(0);
                if let Some((cached_rev, ref bytes)) = guard.encoded_current_cache {
                    if cached_rev == rev {
                        return build_binary_response(StatusCode::OK, "image/png", bytes.clone());
                    }
                }
                (
                    rev,
                    guard.editor_image.clone(),
                    guard.doc.as_ref().map(|d| PathBuf::from(&d.path)),
                )
            };

            let (rev, editor_opt, path_opt) = cached_or_source;
            let img = match editor_opt {
                Some(im) => im,
                None => match path_opt {
                    Some(p) => match decode_image(&p) {
                        Ok(im) => im,
                        Err(e) => {
                            return build_binary_response(
                                StatusCode::INTERNAL_SERVER_ERROR,
                                "text/plain",
                                e.into_bytes(),
                            );
                        }
                    },
                    None => {
                        return build_binary_response(
                            StatusCode::NOT_FOUND,
                            "text/plain",
                            b"no image".to_vec(),
                        );
                    }
                },
            };

            match encode_fast_preview_png(&img) {
                Ok(bytes) => {
                    if let Ok(mut guard) = state.inner.lock() {
                        if guard.doc.as_ref().map(|d| d.revision) == Some(rev) {
                            guard.encoded_current_cache = Some((rev, bytes.clone()));
                        }
                    }
                    build_binary_response(StatusCode::OK, "image/png", bytes)
                }
                Err(e) => build_binary_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "text/plain",
                    e.into_bytes(),
                ),
            }
        }

        "compare" => {
            let guard = match state.inner.lock() {
                Ok(g) => g,
                Err(_) => {
                    return build_binary_response(
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "text/plain",
                        b"lock error".to_vec(),
                    )
                }
            };
            if let Some(ref bytes) = guard.compare_encoded_cache {
                build_binary_response(StatusCode::OK, "image/png", bytes.clone())
            } else {
                build_binary_response(
                    StatusCode::NOT_FOUND,
                    "text/plain",
                    b"no compare preview".to_vec(),
                )
            }
        }

        "thumb" => {
            let Some(path_str) = extract_query_param(uri_query, "path") else {
                return build_binary_response(
                    StatusCode::BAD_REQUEST,
                    "text/plain",
                    b"missing path".to_vec(),
                );
            };

            {
                if let Ok(mut guard) = state.inner.lock() {
                    if let Some(cached) = guard.thumb_cache.get(&path_str) {
                        return build_binary_response(StatusCode::OK, "image/jpeg", cached.clone());
                    }
                }
            }

            let path = PathBuf::from(&path_str);
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();

            if ext == "avif" {
                if let Ok(bytes) = fs::read(&path) {
                    return build_binary_response(StatusCode::OK, "image/avif", bytes);
                }
            }

            match decode_image(&path).and_then(|im| encode_thumbnail_jpeg(&im, 140)) {
                Ok(thumb_bytes) => {
                    if let Ok(mut guard) = state.inner.lock() {
                        guard.thumb_cache.put(path_str, thumb_bytes.clone());
                    }
                    build_binary_response(StatusCode::OK, "image/jpeg", thumb_bytes)
                }
                Err(_) => {
                    if let Ok(raw) = fs::read(&path) {
                        build_binary_response(StatusCode::OK, mime_for_ext(&ext), raw)
                    } else {
                        build_binary_response(
                            StatusCode::NOT_FOUND,
                            "text/plain",
                            b"thumb error".to_vec(),
                        )
                    }
                }
            }
        }

        _ => build_binary_response(StatusCode::NOT_FOUND, "text/plain", b"unknown route".to_vec()),
    }
}

fn main() {
    let startup_path = std::env::args()
        .skip(1)
        .find(|arg| !arg.starts_with('-') && Path::new(arg).exists());

    let app_state = AppState::new(startup_path);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(app_state)
        .setup(|app| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("picview", |ctx, request, responder| {
            let app_handle = ctx.app_handle().clone();
            let uri_path = request.uri().path().to_string();
            let uri_query = request.uri().query().unwrap_or("").to_string();
            tauri::async_runtime::spawn_blocking(move || {
                let response = handle_picview_protocol(&app_handle, &uri_path, &uri_query);
                responder.respond(response);
            });
        })
        .invoke_handler(tauri::generate_handler![
            get_startup_path,
            open_path,
            switch_to_index,
            get_image_info,
            rotate_90,
            flip_image,
            rotate_free,
            crop_image,
            resize_image,
            preview_fast_enhance,
            get_ai_status,
            download_ai_engine,
            preview_ai_upscale,
            apply_compare_preview,
            discard_compare_preview,
            undo_edit,
            redo_edit,
            reset_to_original,
            estimate_export_size,
            export_image,
            reveal_in_explorer,
            get_memory_stats,
            get_default_app_status,
            register_default_app,
            unregister_default_app,
        ])
        .run(tauri::generate_context!())
        .expect("启动 PicView 桌面应用失败");
}

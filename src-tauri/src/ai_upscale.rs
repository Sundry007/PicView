use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use image::DynamicImage;
use serde::{Deserialize, Serialize};

use crate::processor::resize_simd;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Real-ESRGAN Vulkan AI 引擎状态
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiEngineStatus {
    pub available: bool,
    pub gpu_name: String,
    pub engine_path: Option<String>,
    pub models: Vec<AiModelOption>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiModelOption {
    pub id: String,
    pub name: String,
    pub description: String,
    pub recommended_scale: u32,
    pub supported_scales: Vec<u32>,
    pub available: bool,
}

/// 探测本机独立显卡型号（优先展示 NVIDIA / AMD / Intel 真实 GPU）
pub fn detect_gpu_name() -> String {
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("powershell");
        cmd.creation_flags(CREATE_NO_WINDOW).args([
            "-NoProfile",
            "-Command",
            "(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join '|'",
        ]);
        if let Ok(output) = cmd.output() {
            if output.status.success() {
                let raw = String::from_utf8_lossy(&output.stdout);
                let gpus: Vec<&str> = raw
                    .trim()
                    .split('|')
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty() && !s.to_ascii_lowercase().contains("virtual") && !s.to_ascii_lowercase().contains("todesk"))
                    .collect();
                // 优先返回 NVIDIA 或 AMD 独立显卡
                if let Some(nv) = gpus.iter().find(|g| g.to_ascii_uppercase().contains("NVIDIA")) {
                    return (*nv).to_string();
                }
                if let Some(first) = gpus.first() {
                    return (*first).to_string();
                }
            }
        }
    }
    "Vulkan 兼容 GPU".to_string()
}

/// 按优先级搜索本地 Real-ESRGAN ncnn-vulkan 引擎目录
pub fn locate_ai_engine_dir() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            candidates.push(exe_dir.join("ai-engine"));
            // 适配开发目录结构：src-tauri/target/release/picview.exe -> 向上回溯查找项目根目录 ai-engine
            for ancestor in exe_dir.ancestors().take(5) {
                candidates.push(ancestor.join("ai-engine"));
            }
        }
    }

    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("ai-engine"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("ai-engine"));
        }
    }

    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(local_app_data).join("PicView").join("ai-engine"));
    }

    for dir in candidates {
        if dir.join("realesrgan-ncnn-vulkan.exe").is_file() && dir.join("models").is_dir() {
            return Some(dir);
        }
    }
    None
}

/// 组装完整的 AI 引擎状态与可用模型清单
pub fn build_ai_status(gpu_name: &str) -> AiEngineStatus {
    let dir = locate_ai_engine_dir();
    let models_dir = dir.as_ref().map(|d| d.join("models"));

    let has_model = |name: &str| -> bool {
        models_dir
            .as_ref()
            .map(|md| md.join(format!("{name}.bin")).is_file() && md.join(format!("{name}.param")).is_file())
            .unwrap_or(false)
    };

    let has_video = has_model("realesr-animevideov3-x2") || has_model("realesr-animevideov3-x4");

    let models = vec![
        AiModelOption {
            id: "realesrgan-x4plus".into(),
            name: "通用照片超清 (Real-ESRGAN x4+)".into(),
            description: "真实照片、人像、风景纹理重建，画质最细腻".into(),
            recommended_scale: 2,
            supported_scales: vec![2, 4],
            available: has_model("realesrgan-x4plus"),
        },
        AiModelOption {
            id: "realesrgan-x4plus-anime".into(),
            name: "动漫与插画精修 (Anime 6B)".into(),
            description: "专为二次元、线条画、设计稿优化，边缘锐利干净".into(),
            recommended_scale: 2,
            supported_scales: vec![2, 4],
            available: has_model("realesrgan-x4plus-anime"),
        },
        AiModelOption {
            id: "realesr-animevideov3".into(),
            name: "极速轻清通用 (Fast v3)".into(),
            description: "极低显存、推理飞快，支持原生 2x / 4x 实时提清".into(),
            recommended_scale: 2,
            supported_scales: vec![2, 4],
            available: has_video,
        },
    ];

    let available = dir.is_some() && models.iter().any(|m| m.available);

    AiEngineStatus {
        available,
        gpu_name: gpu_name.to_string(),
        engine_path: dir.map(|d| d.to_string_lossy().to_string()),
        models,
    }
}

/// 一键下载并解压官方 Real-ESRGAN Vulkan 轻量包至用户本地目录（自动适配 Windows 系统代理）
pub fn download_and_install_ai_engine(gpu_name: &str) -> Result<AiEngineStatus, String> {
    let target_dir = std::env::var("LOCALAPPDATA")
        .map(|p| PathBuf::from(p).join("PicView").join("ai-engine"))
        .unwrap_or_else(|_| PathBuf::from("ai-engine"));

    fs::create_dir_all(&target_dir).map_err(|e| format!("创建 AI 引擎目录失败: {e}"))?;

    let zip_path = std::env::temp_dir().join("picview_realesrgan_vulkan.zip");
    let url = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip";

    #[cfg(target_os = "windows")]
    {
        // 使用 PowerShell Invoke-WebRequest 自动沿用 Windows 系统代理配置
        let script = format!(
            "$ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest -Uri '{}' -OutFile '{}' -UseBasicParsing",
            url,
            zip_path.to_string_lossy().replace('\'', "''")
        );
        let mut cmd = Command::new("powershell");
        cmd.creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", &script]);
        let output = cmd.output().map_err(|e| format!("启动下载失败: {e}"))?;
        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("下载 AI 引擎失败，请检查网络连接: {err}"));
        }
    }

    // 使用纯 Rust zip 解压，仅提取可执行文件、运行库与 models/
    let file = fs::File::open(&zip_path).map_err(|e| format!("打开下载包失败: {e}"))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("解析 zip 失败: {e}"))?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| format!("读取压缩条目失败: {e}"))?;
        let name = entry.name().to_string();
        // 跳过演示视频与示例图片，节省磁盘空间
        if name.ends_with(".mp4") || name.ends_with(".jpg") {
            continue;
        }
        let Some(enclosed) = entry.enclosed_name() else {
            continue;
        };
        let out_path = target_dir.join(enclosed);
        if entry.is_dir() {
            let _ = fs::create_dir_all(&out_path);
        } else {
            if let Some(parent) = out_path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            let mut out_file =
                fs::File::create(&out_path).map_err(|e| format!("写入文件失败: {e}"))?;
            std::io::copy(&mut entry, &mut out_file)
                .map_err(|e| format!("解压文件失败: {e}"))?;
        }
    }
    let _ = fs::remove_file(&zip_path);

    let status = build_ai_status(gpu_name);
    if !status.available {
        return Err("引擎解压后未检测到有效模型文件".into());
    }
    Ok(status)
}

/// 调用本地 Real-ESRGAN ncnn-vulkan 在 GPU 上执行真 AI 超分辨率重建
pub fn run_ai_upscale(
    img: &DynamicImage,
    model_id: &str,
    target_scale: u32,
) -> Result<DynamicImage, String> {
    let engine_dir = locate_ai_engine_dir().ok_or("未找到本地 Real-ESRGAN AI 引擎，请先点击配置按钮")?;
    let exe = engine_dir.join("realesrgan-ncnn-vulkan.exe");
    let models_dir = engine_dir.join("models");

    let target_scale = if target_scale == 4 { 4 } else { 2 };
    let target_w = img.width().saturating_mul(target_scale);
    let target_h = img.height().saturating_mul(target_scale);
    if (target_w as u64) * (target_h as u64) > 100_000_000 {
        return Err("目标分辨率超过 1 亿像素，请先缩小或选择 2x 倍率以避免显存不足".into());
    }

    // realesrgan-x4plus 与 anime 原生倍率为 4x，若用户选 2x 则 AI 4x 超采样后精准下采样至 2x，细节更干净
    let (model_arg, cli_scale, need_downscale) = match model_id {
        "realesr-animevideov3" => {
            let name = if target_scale == 2 {
                "realesr-animevideov3-x2"
            } else {
                "realesr-animevideov3-x4"
            };
            (name, target_scale, false)
        }
        "realesrgan-x4plus-anime" => ("realesrgan-x4plus-anime", 4, target_scale == 2),
        _ => ("realesrgan-x4plus", 4, target_scale == 2),
    };

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_dir = std::env::temp_dir().join(format!("picview_ai_{stamp}"));
    fs::create_dir_all(&tmp_dir).map_err(|e| format!("创建临时工作目录失败: {e}"))?;

    let in_path = tmp_dir.join("input.png");
    let out_path = tmp_dir.join("output.png");

    // 清理守卫，确保无论成败都不残留临时文件
    struct CleanupGuard(PathBuf);
    impl Drop for CleanupGuard {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    let _guard = CleanupGuard(tmp_dir.clone());

    img.save(&in_path)
        .map_err(|e| format!("写入 AI 输入缓冲失败: {e}"))?;

    let mut cmd = Command::new(&exe);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    cmd.current_dir(&engine_dir)
        .arg("-i")
        .arg(&in_path)
        .arg("-o")
        .arg(&out_path)
        .arg("-m")
        .arg(&models_dir)
        .arg("-n")
        .arg(model_arg)
        .arg("-s")
        .arg(cli_scale.to_string())
        .arg("-f")
        .arg("png");

    let output = cmd
        .output()
        .map_err(|e| format!("调用 Real-ESRGAN Vulkan 失败: {e}"))?;

    if !output.status.success() || !out_path.is_file() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("AI GPU 超分执行出错: {stderr}"));
    }

    let upscaled = image::open(&out_path).map_err(|e| format!("读取 AI 输出图像失败: {e}"))?;

    if need_downscale {
        resize_simd(&upscaled, target_w, target_h, "lanczos3")
    } else {
        Ok(upscaled)
    }
}

/// 检查路径是否存在（供测试验证）
#[allow(dead_code)]
pub fn is_engine_ready_at(dir: &Path) -> bool {
    dir.join("realesrgan-ncnn-vulkan.exe").is_file() && dir.join("models").is_dir()
}

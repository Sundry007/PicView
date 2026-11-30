use std::num::NonZeroUsize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use image::DynamicImage;
use lru::LruCache;
use serde::{Deserialize, Serialize};

use crate::formats::{decode_image, is_direct_stream_ext, probe_image_meta, FolderItem};
use crate::processor::encode_fast_preview_png;

/// 编辑历史栈最大深度，严格锁死内存峰值
const MAX_HISTORY_STEPS: usize = 8;
/// 缩略图 LRU 最大缓存条数（每张约 8~12KB，满载总内存 < 2MB）
const THUMB_LRU_CAPACITY: usize = 120;

/// 暴露给前端的当前图像文档状态
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageDocument {
    pub path: String,
    pub file_name: String,
    pub dir_path: String,
    pub extension: String,
    pub format_label: String,
    pub width: u32,
    pub height: u32,
    pub file_size: u64,
    pub modified_ms: u64,
    pub is_animated: bool,
    pub is_vector: bool,
    pub has_alpha: bool,
    pub is_dirty: bool,
    pub revision: u64,
    pub can_undo: bool,
    pub can_redo: bool,
    pub has_compare_preview: bool,
    pub compare_preview_width: Option<u32>,
    pub compare_preview_height: Option<u32>,
    pub compare_label: Option<String>,
}

/// 打开文件或目录返回的完整上下文
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenResult {
    pub document: ImageDocument,
    pub items: Vec<FolderItem>,
    pub current_index: usize,
}

/// 内存使用统计快照
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryStats {
    pub thumb_cache_count: usize,
    pub history_steps: usize,
    pub editor_loaded: bool,
}

/// 内部可变核心状态
pub struct CoreState {
    pub startup_path: Option<String>,
    pub gpu_name: Option<String>,
    pub items: Vec<FolderItem>,
    pub current_index: usize,
    pub doc: Option<ImageDocument>,
    pub revision_counter: u64,

    /// 延迟加载的当前可编辑图像（纯浏览直通格式时保持为 None，零未压缩位图内存）
    pub editor_image: Option<DynamicImage>,
    /// 主画布流缓存（仅在经过编辑或非浏览器原生格式时生成，避免重复 PNG 编码）
    pub encoded_current_cache: Option<(u64, Vec<u8>)>,

    /// 有界撤销 / 重做历史栈
    pub undo_stack: Vec<DynamicImage>,
    pub redo_stack: Vec<DynamicImage>,

    /// 高清分屏对比预览（After 侧）
    pub compare_image: Option<DynamicImage>,
    pub compare_encoded_cache: Option<Vec<u8>>,
    pub compare_label: Option<String>,

    /// 固定容量缩略图字节流 LRU 缓存
    pub thumb_cache: LruCache<String, Vec<u8>>,
}

/// 线程安全全局共享状态包装
pub struct AppState {
    pub inner: Mutex<CoreState>,
}

impl AppState {
    pub fn new(startup_path: Option<String>) -> Self {
        Self {
            inner: Mutex::new(CoreState {
                startup_path,
                gpu_name: None,
                items: Vec::new(),
                current_index: 0,
                doc: None,
                revision_counter: 1,
                editor_image: None,
                encoded_current_cache: None,
                undo_stack: Vec::new(),
                redo_stack: Vec::new(),
                compare_image: None,
                compare_encoded_cache: None,
                compare_label: None,
                thumb_cache: LruCache::new(NonZeroUsize::new(THUMB_LRU_CAPACITY).unwrap()),
            }),
        }
    }
}

impl CoreState {
    /// 切换或打开新图时，立即释放旧图全部编辑缓冲、历史栈与对比预览以保持极低内存
    pub fn clear_editing_buffers(&mut self) {
        self.editor_image = None;
        self.encoded_current_cache = None;
        self.undo_stack.clear();
        self.undo_stack.shrink_to_fit();
        self.redo_stack.clear();
        self.redo_stack.shrink_to_fit();
        self.compare_image = None;
        self.compare_encoded_cache = None;
        self.compare_label = None;
    }

    /// 载入指定路径的图片元信息（零全图解码，毫秒完成）
    pub fn load_document_meta(&mut self, path: &Path) -> Result<ImageDocument, String> {
        self.clear_editing_buffers();
        let meta = probe_image_meta(path)?;
        self.revision_counter += 1;

        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("image")
            .to_string();
        let dir_path = path
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        let doc = ImageDocument {
            path: path.to_string_lossy().to_string(),
            file_name,
            dir_path,
            extension: meta.extension,
            format_label: meta.format_label,
            width: meta.width,
            height: meta.height,
            file_size: meta.file_size,
            modified_ms: meta.modified_ms,
            is_animated: meta.is_animated,
            is_vector: meta.is_vector,
            has_alpha: meta.has_alpha,
            is_dirty: false,
            revision: self.revision_counter,
            can_undo: false,
            can_redo: false,
            has_compare_preview: false,
            compare_preview_width: None,
            compare_preview_height: None,
            compare_label: None,
        };
        self.doc = Some(doc.clone());
        Ok(doc)
    }

    /// 确保当前图像已按需解码进内存并返回克隆（供编辑或导出操作使用）
    pub fn ensure_editor_image(&mut self) -> Result<DynamicImage, String> {
        if let Some(ref img) = self.editor_image {
            return Ok(img.clone());
        }
        let path_str = self
            .doc
            .as_ref()
            .map(|d| d.path.clone())
            .ok_or("当前未打开任何图片")?;
        let decoded = decode_image(&PathBuf::from(path_str))?;
        self.editor_image = Some(decoded.clone());
        Ok(decoded)
    }

    /// 提交一次编辑结果：压入有界 Undo 栈、更新文档尺寸与 revision、清除旧对比预览
    pub fn commit_edit(&mut self, new_img: DynamicImage) -> Result<ImageDocument, String> {
        if let Some(prev) = self.editor_image.take() {
            self.undo_stack.push(prev);
            if self.undo_stack.len() > MAX_HISTORY_STEPS {
                self.undo_stack.remove(0);
            }
        }
        self.redo_stack.clear();
        self.compare_image = None;
        self.compare_encoded_cache = None;
        self.compare_label = None;

        let new_w = new_img.width();
        let new_h = new_img.height();
        let encoded_png = encode_fast_preview_png(&new_img)?;
        self.revision_counter += 1;
        let rev = self.revision_counter;
        self.editor_image = Some(new_img);
        self.encoded_current_cache = Some((rev, encoded_png));

        let doc = self.doc.as_mut().ok_or("当前无打开文档")?;
        doc.width = new_w;
        doc.height = new_h;
        doc.is_dirty = true;
        doc.is_animated = false;
        doc.is_vector = false;
        doc.revision = rev;
        doc.can_undo = !self.undo_stack.is_empty();
        doc.can_redo = false;
        doc.has_compare_preview = false;
        doc.compare_preview_width = None;
        doc.compare_preview_height = None;
        doc.compare_label = None;

        Ok(doc.clone())
    }

    /// 写入高清对比预览图（不直接修改当前图，用户确认后再 commit）
    pub fn set_compare_preview(
        &mut self,
        preview_img: DynamicImage,
        label: String,
    ) -> Result<ImageDocument, String> {
        let pw = preview_img.width();
        let ph = preview_img.height();
        let encoded = encode_fast_preview_png(&preview_img)?;
        self.compare_image = Some(preview_img);
        self.compare_encoded_cache = Some(encoded);
        self.compare_label = Some(label.clone());

        let doc = self.doc.as_mut().ok_or("当前无打开文档")?;
        doc.has_compare_preview = true;
        doc.compare_preview_width = Some(pw);
        doc.compare_preview_height = Some(ph);
        doc.compare_label = Some(label);
        Ok(doc.clone())
    }

    /// 判断当前主画布流是否可直接零解码返回原文件字节
    pub fn can_direct_stream_current(&self) -> bool {
        if self.editor_image.is_some() {
            return false;
        }
        self.doc
            .as_ref()
            .map(|d| !d.is_dirty && is_direct_stream_ext(&d.extension))
            .unwrap_or(false)
    }
}

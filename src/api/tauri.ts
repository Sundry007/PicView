import { invoke } from "@tauri-apps/api/core";
import type {
  AiEngineStatus,
  CropRect,
  ExportEstimate,
  ExportFormat,
  ExportResult,
  FastEnhanceParams,
  FileAssocStatus,
  ImageDocument,
  ImageExifInfo,
  OpenResult,
  ResizeAlgorithm,
} from "../types";

/**
 * 构造自定义 picview:// 二进制图像流协议地址
 * Windows WebView2 下使用 http://picview.localhost/ 避免 Base64 内存膨胀
 */
export function picviewProtocolUrl(route: string): string {
  const isWindows = navigator.userAgent.includes("Windows");
  const base = isWindows ? "http://picview.localhost" : "picview://localhost";
  const clean = route.startsWith("/") ? route.slice(1) : route;
  return `${base}/${clean}`;
}

/** 当前主画布图像流 URL */
export function getCurrentImageUrl(revision: number): string {
  return picviewProtocolUrl(`current?rev=${revision}`);
}

/** 高清对比预览流 URL（After 侧） */
export function getComparePreviewUrl(revision: number, tag: number): string {
  return picviewProtocolUrl(`compare?rev=${revision}&t=${tag}`);
}

/** 缩略图二进制流 URL（固定 140px 低内存 LRU 缓存） */
export function getThumbnailUrl(filePath: string): string {
  return picviewProtocolUrl(`thumb?path=${encodeURIComponent(filePath)}`);
}

/** 格式化文件体积为人类易读单位 */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

/** 格式化修改时间戳 */
export function formatTimestamp(ms: number): string {
  if (!ms) return "—";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Tauri Rust 后端命令封装 */
export const api = {
  /** 获取命令行启动时传入的初始图片路径 */
  getStartupPath: () => invoke<string | null>("get_startup_path"),

  /** 打开指定文件或文件夹（自动扫描同目录全部支持格式并自然排序） */
  openPath: (path: string) => invoke<OpenResult>("open_path", { path }),

  /** 按当前目录列表索引切换图片（瞬间释放前一张编辑缓冲） */
  switchToIndex: (index: number) => invoke<ImageDocument>("switch_to_index", { index }),

  /** 获取详细 EXIF 元数据与 RGB/亮度直方图 */
  getImageInfo: () => invoke<ImageExifInfo>("get_image_info"),

  /** 90 度倍数快速旋转（-90 或 90） */
  rotate90: (clockwise: boolean) => invoke<ImageDocument>("rotate_90", { clockwise }),

  /** 水平或垂直镜像翻转 */
  flipImage: (horizontal: boolean) => invoke<ImageDocument>("flip_image", { horizontal }),

  /** 自由角度高精度双三次旋转（-45° ~ +45°） */
  rotateFree: (angleDeg: number, autoCrop: boolean) =>
    invoke<ImageDocument>("rotate_free", { angleDeg, autoCrop }),

  /** 按像素矩形精确裁剪 */
  cropImage: (rect: CropRect) =>
    invoke<ImageDocument>("crop_image", {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    }),

  /** 高性能 SIMD 尺寸缩放 */
  resizeImage: (width: number, height: number, algorithm: ResizeAlgorithm) =>
    invoke<ImageDocument>("resize_image", { width, height, algorithm }),

  /** 生成极速原生高清预览（进入左右对比模式，不直接覆盖画布） */
  previewFastEnhance: (params: FastEnhanceParams) =>
    invoke<ImageDocument>("preview_fast_enhance", { params }),

  /** 检测本地 Real-ESRGAN Vulkan AI 引擎与可用模型、GPU 信息 */
  getAiStatus: () => invoke<AiEngineStatus>("get_ai_status"),

  /** 调用本地 Real-ESRGAN Vulkan GPU 执行真 AI 超分并进入对比预览 */
  previewAiUpscale: (modelId: string, scale: 2 | 4) =>
    invoke<ImageDocument>("preview_ai_upscale", { modelId, scale }),

  /** 一键下载/补全 Real-ESRGAN Vulkan 引擎（若本地缺失） */
  downloadAiEngine: () => invoke<AiEngineStatus>("download_ai_engine"),

  /** 应用当前高清对比预览到主编辑图像 */
  applyComparePreview: () => invoke<ImageDocument>("apply_compare_preview"),

  /** 放弃当前高清对比预览 */
  discardComparePreview: () => invoke<ImageDocument>("discard_compare_preview"),

  /** 撤销上一步编辑 */
  undoEdit: () => invoke<ImageDocument>("undo_edit"),

  /** 重做编辑 */
  redoEdit: () => invoke<ImageDocument>("redo_edit"),

  /** 一键恢复原图（释放全部历史快照） */
  resetToOriginal: () => invoke<ImageDocument>("reset_to_original"),

  /** 估算指定格式与质量下的导出体积 */
  estimateExportSize: (format: ExportFormat, quality: number) =>
    invoke<ExportEstimate>("estimate_export_size", { format, quality }),

  /** 执行格式转换与保存导出 */
  exportImage: (targetPath: string, format: ExportFormat, quality: number) =>
    invoke<ExportResult>("export_image", { targetPath, format, quality }),

  /** 在系统资源管理器中定位当前图片 */
  revealInExplorer: (path: string) => invoke<void>("reveal_in_explorer", { path }),

  /** 读取当前后端内存使用概况（调试与性能自检用） */
  getMemoryStats: () =>
    invoke<{ thumbCacheCount: number; historySteps: number; editorLoaded: boolean }>(
      "get_memory_stats"
    ),

  /** 查询当前 Windows 默认应用与格式关联注册状态 */
  getDefaultAppStatus: () => invoke<FileAssocStatus>("get_default_app_status"),

  /** 注册 18 种支持的图片格式并可选直达 Windows 默认应用设置页 */
  registerDefaultApp: (openSettings: boolean) =>
    invoke<FileAssocStatus>("register_default_app", { openSettings }),

  /** 清理 PicView 在当前用户下的文件格式关联 */
  unregisterDefaultApp: () => invoke<FileAssocStatus>("unregister_default_app"),
};

/** PicView 前后端共享核心类型定义 */

/** 皮肤主题：Antigravity 暗夜极光（默认） / OLED 紫青暗房 / 浅色工作室 */
export type ThemeMode = "antigravity" | "dark" | "light";

/** 鼠标滚轮默认行为：缩放图片 或 切换上一张/下一张 */
export type WheelBehavior = "zoom" | "navigate";

export type PanelTab =
  | "none"
  | "info"
  | "crop"
  | "resize"
  | "enhance"
  | "export";

/** 当前打开的图片元数据与展示状态 */
export interface ImageDocument {
  path: string;
  fileName: string;
  dirPath: string;
  extension: string;
  formatLabel: string;
  width: number;
  height: number;
  fileSize: number;
  modifiedMs: number;
  isAnimated: boolean;
  isVector: boolean;
  hasAlpha: boolean;
  /** 是否存在未保存的编辑修改 */
  isDirty: boolean;
  /** 当前图像版本号（变化时驱动 picview:// 无缓冲流刷新） */
  revision: number;
  /** 可撤回/可重做状态 */
  canUndo: boolean;
  canRedo: boolean;
  /** 是否存在待确认的高清对比预览图 */
  hasComparePreview: boolean;
  comparePreviewWidth?: number;
  comparePreviewHeight?: number;
  compareLabel?: string;
}

/** 目录下单个图片条目（轻量元数据，仅用于浏览列表与胶片缩略图带） */
export interface FolderItem {
  path: string;
  fileName: string;
  extension: string;
  index: number;
}

/** 打开文件或文件夹后的完整浏览上下文 */
export interface OpenResult {
  document: ImageDocument;
  items: FolderItem[];
  currentIndex: number;
}

/** EXIF 与详细图像属性信息 */
export interface ImageExifInfo {
  cameraMake?: string;
  cameraModel?: string;
  lensModel?: string;
  focalLength?: string;
  aperture?: string;
  exposureTime?: string;
  iso?: string;
  dateTaken?: string;
  software?: string;
  colorSpace?: string;
  bitDepth?: string;
  dpi?: string;
  /** 64 档归一化亮度直方图 (0..100) */
  lumaHistogram: number[];
  /** RGB 三通道 64 档直方图 */
  rHistogram: number[];
  gHistogram: number[];
  bHistogram: number[];
}

/** 裁剪参数（相对于当前图像真实像素坐标） */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 裁剪比例预设 */
export type AspectRatioPreset =
  | "free"
  | "original"
  | "1:1"
  | "16:9"
  | "9:16"
  | "4:3"
  | "3:4"
  | "3:2"
  | "2:3"
  | "21:9";

/** 缩放重采样算法 */
export type ResizeAlgorithm = "lanczos3" | "catmullRom" | "mitchell" | "nearest";

/** 极速原生高清增强参数 */
export interface FastEnhanceParams {
  /** 放大倍率：1, 2, 4 */
  scale: 1 | 2 | 4;
  /** 边缘细节锐化强度 0..100 */
  sharpness: number;
  /** 轻度平滑降噪强度 0..100 */
  denoise: number;
  /** 微观对比度/通透感 0..100 */
  clarity: number;
}

/** AI 超分引擎状态 */
export interface AiEngineStatus {
  available: boolean;
  gpuName: string;
  enginePath?: string;
  models: AiModelOption[];
}

export interface AiModelOption {
  id: string;
  name: string;
  description: string;
  recommendedScale: 2 | 4;
  supportedScales: (2 | 4)[];
  available: boolean;
}

/** 格式转换与导出参数 */
export type ExportFormat = "jpeg" | "png" | "webp" | "avif" | "bmp" | "tiff" | "ico";

export interface ExportEstimate {
  estimatedBytes: number;
  originalBytes: number;
  ratioPercent: number;
  width: number;
  height: number;
}

export interface ExportResult {
  savedPath: string;
  savedBytes: number;
}

/** Windows 默认应用与文件格式关联状态 */
export interface FileAssocStatus {
  registered: boolean;
  registeredExe?: string;
  currentExe: string;
  extensions: string[];
}

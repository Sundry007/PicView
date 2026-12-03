import React from "react";
import {
  Aperture,
  Crop,
  FileOutput,
  FolderOpen,
  ImagePlus,
  RotateCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ThemeMode } from "../types";

interface WelcomeDropzoneProps {
  theme: ThemeMode;
  showMatrixBackdrop: boolean;
  isDraggingFile: boolean;
  defaultAppRegistered: boolean;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onOpenDefaultApp: () => void;
}

const SUPPORTED_BADGES = [
  "JPG",
  "PNG",
  "WebP",
  "AVIF",
  "GIF",
  "SVG",
  "PSD",
  "TIFF",
  "BMP",
  "ICO",
  "TGA",
  "QOI",
  "HDR",
  "EXR",
];

const FEATURE_CARDS = [
  {
    icon: RotateCw,
    title: "旋转与校准",
    desc: "双三次自由拉直 · 自动裁黑边",
    colorVar: "var(--accent)",
  },
  {
    icon: Crop,
    title: "精准裁剪",
    desc: "三分构图线 · 10 种常用比例",
    colorVar: "var(--ag-violet)",
  },
  {
    icon: Sparkles,
    title: "AI 变高清",
    desc: "Vulkan GPU 4x 超分 · 分屏对比",
    colorVar: "var(--accent)",
  },
  {
    icon: FileOutput,
    title: "格式压缩",
    desc: "7 格式导出 · 实时体积预估",
    colorVar: "var(--ag-amber)",
  },
];

/**
 * Antigravity 暗夜极光 × Swiss Studio Bento 空状态欢迎页
 */
export const WelcomeDropzone: React.FC<WelcomeDropzoneProps> = ({
  theme,
  showMatrixBackdrop,
  isDraggingFile,
  defaultAppRegistered,
  onOpenFile,
  onOpenFolder,
  onOpenDefaultApp,
}) => {
  const isAg = theme === "antigravity";

  return (
    <main className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 relative overflow-hidden">
      {/* Antigravity 极客边缘数字矩阵微纹 & 底部三色极光地平线 */}
      <div
        aria-hidden="true"
        className={`ag-matrix-backdrop ${showMatrixBackdrop ? "is-enabled" : ""}`}
      />
      <div aria-hidden="true" className="ag-aurora-horizon" />

      {/* 非 Antigravity 皮肤时的柔和中心光晕 */}
      {!isAg && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[420px] rounded-full blur-[130px] opacity-25"
          style={{
            background:
              "radial-gradient(circle at 38% 45%, rgba(124,58,237,0.55) 0%, rgba(8,145,178,0.42) 52%, transparent 74%)",
          }}
        />
      )}

      <div
        className="relative z-10 w-full max-w-[590px] rounded-[24px] p-7 sm:p-8 text-center transition-all duration-200 glass-modal"
        style={{
          borderColor: isDraggingFile ? "var(--accent)" : "var(--border-strong)",
          boxShadow: isDraggingFile
            ? "0 0 0 2px var(--accent), var(--shadow-modal)"
            : "var(--shadow-modal)",
        }}
      >
        {/* 顶部品牌徽标 */}
        <div
          className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
          style={
            isAg
              ? {
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  boxShadow: "0 12px 32px -10px rgba(16, 185, 129, 0.25)",
                  color: "#f4f4f6",
                }
              : {
                  background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 50%, #0891b2 100%)",
                  boxShadow: "0 12px 28px -8px rgba(124, 58, 237, 0.55)",
                  color: "#ffffff",
                }
          }
        >
          <Aperture className="w-7 h-7" strokeWidth={1.85} aria-hidden="true" />
        </div>

        <h1 className="text-[21px] font-semibold tracking-tight mb-1.5">
          {isDraggingFile ? "松开鼠标即可极速预览" : "欢迎使用 PicView"}
        </h1>
        <p
          className="text-xs mb-6 max-w-lg mx-auto leading-relaxed text-balance"
          style={{ color: "var(--text-secondary)" }}
        >
          Rust 原生低内存图像引擎 · 零 Base64 二进制流秒开 · 本地 GPU AI 超分精修
        </p>

        {/* 主操作按钮组 */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-6">
          <button
            onClick={onOpenFile}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold btn-brand"
          >
            <ImagePlus className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
            <span>打开图片</span>
          </button>

          <button
            onClick={onOpenFolder}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium btn-secondary"
          >
            <FolderOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>浏览文件夹</span>
          </button>

          <button
            onClick={onOpenDefaultApp}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium btn-secondary"
            style={{ color: "var(--text-secondary)" }}
          >
            <ShieldCheck
              className="w-4 h-4"
              style={{ color: defaultAppRegistered ? "var(--success)" : "var(--accent)" }}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{defaultAppRegistered ? "默认应用已注册" : "设为默认看图"}</span>
          </button>
        </div>

        {/* 2x2 精修能力 Bento 网格 */}
        <div
          className="grid grid-cols-2 gap-2.5 pt-5 pb-5 border-t mb-4 text-left"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {FEATURE_CARDS.map(({ icon: Icon, title, desc, colorVar }) => (
            <div key={title} className="flex items-start gap-2.5 p-3 rounded-xl surface-card">
              <div
                className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center"
                style={{ background: "var(--bg-hover)", color: colorVar }}
              >
                <Icon className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-tight">{title}</div>
                <div
                  className="text-[11px] mt-1 leading-snug"
                  style={{ color: "var(--text-muted)" }}
                >
                  {desc}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 14 格式均衡两行展示 */}
        <div className="grid grid-cols-7 gap-1.5 max-w-[490px] mx-auto">
          {SUPPORTED_BADGES.map((fmt) => (
            <span
              key={fmt}
              className="py-0.5 rounded-md text-[10px] font-mono font-medium tracking-wider surface-card text-center"
              style={{ color: "var(--text-secondary)" }}
            >
              {fmt}
            </span>
          ))}
        </div>
      </div>

      {/* 底部快捷键微提示 */}
      <div
        className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] z-10"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="inline-flex items-center gap-1.5">
          <kbd className="kbd-chip">Ctrl+O</kbd> 打开
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="kbd-chip">← / →</kbd> 切图
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="kbd-chip">滚轮</kbd> 缩放或切图
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="kbd-chip">?</kbd> 全部快捷键
        </span>
      </div>
    </main>
  );
};

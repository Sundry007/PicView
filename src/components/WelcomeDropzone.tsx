import React from "react";
import { Aperture, FolderOpen, ImagePlus, ShieldCheck, Sparkles, Crop, RotateCw, FileOutput } from "lucide-react";

interface WelcomeDropzoneProps {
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

/** 极简现代空状态欢迎画布 */
export const WelcomeDropzone: React.FC<WelcomeDropzoneProps> = ({
  isDraggingFile,
  defaultAppRegistered,
  onOpenFile,
  onOpenFolder,
  onOpenDefaultApp,
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 relative overflow-hidden">
      {/* 柔和氛围背光 */}
      <div
        className="pointer-events-none absolute w-[520px] h-[520px] rounded-full blur-[130px] opacity-20"
        style={{
          background:
            "radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(99,102,241,0.35) 45%, transparent 72%)",
        }}
      />

      <div
        className={`relative z-10 w-full max-w-lg rounded-3xl p-8 text-center transition-all duration-200 border ${
          isDraggingFile ? "scale-[1.02]" : ""
        }`}
        style={{
          background: "var(--bg-elevated)",
          borderColor: isDraggingFile ? "var(--accent)" : "var(--border-subtle)",
          boxShadow: isDraggingFile
            ? "0 0 0 2px var(--accent), var(--shadow-float)"
            : "var(--shadow-float)",
        }}
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500 flex items-center justify-center shadow-lg mb-5">
          <Aperture className="w-7 h-7 text-white" strokeWidth={2} />
        </div>

        <h1 className="text-xl font-semibold tracking-tight mb-1.5">
          {isDraggingFile ? "松开鼠标即可极速打开" : "欢迎使用 PicView"}
        </h1>
        <p className="text-xs mb-6" style={{ color: "var(--text-secondary)" }}>
          Rust 原生高性能图像引擎 · 低内存瞬开 · 本地 GPU AI 变高清与无损精修
        </p>

        {/* 主操作按钮 */}
        <div className="flex items-center justify-center gap-3 mb-7">
          <button
            onClick={onOpenFile}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow-md transition-all cursor-pointer active:scale-[0.98]"
          >
            <ImagePlus className="w-4 h-4" />
            <span>打开图片</span>
          </button>

          <button
            onClick={onOpenFolder}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
              background: "var(--bg-hover)",
            }}
          >
            <FolderOpen className="w-4 h-4" />
            <span>浏览文件夹</span>
          </button>

          <button
            onClick={onOpenDefaultApp}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-secondary)",
              background: "var(--bg-hover)",
            }}
          >
            <ShieldCheck className={`w-4 h-4 ${defaultAppRegistered ? "text-emerald-400" : "text-sky-400"}`} />
            <span>{defaultAppRegistered ? "默认应用已注册" : "设为默认看图"}</span>
          </button>
        </div>

        {/* 能力亮点 */}
        <div
          className="grid grid-cols-4 gap-2 pt-5 pb-4 border-t mb-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {[
            { icon: RotateCw, label: "旋转翻转" },
            { icon: Crop, label: "精准裁剪" },
            { icon: Sparkles, label: "AI 变高清" },
            { icon: FileOutput, label: "格式压缩" },
          ].map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex flex-col items-center gap-1.5 py-2 rounded-xl"
              style={{ background: "var(--bg-hover)" }}
            >
              <Icon className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {label}
              </span>
            </div>
          ))}
        </div>

        {/* 多格式支持徽章 */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {SUPPORTED_BADGES.map((fmt) => (
            <span
              key={fmt}
              className="px-2 py-0.5 rounded-md text-[10px] font-medium tracking-wider"
              style={{
                background: "var(--bg-hover)",
                color: "var(--text-muted)",
              }}
            >
              {fmt}
            </span>
          ))}
        </div>
      </div>

      <p className="mt-5 text-[11px] z-10" style={{ color: "var(--text-muted)" }}>
        快捷键：<kbd className="px-1.5 py-0.5 rounded bg-white/5">Ctrl+O</kbd> 打开 ·{" "}
        <kbd className="px-1.5 py-0.5 rounded bg-white/5">← / →</kbd> 切图 ·{" "}
        <kbd className="px-1.5 py-0.5 rounded bg-white/5">滚轮</kbd> 缩放 ·{" "}
        <kbd className="px-1.5 py-0.5 rounded bg-white/5">F11</kbd> 全屏
      </p>
    </div>
  );
};

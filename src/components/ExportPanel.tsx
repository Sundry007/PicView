import React, { useEffect, useState } from "react";
import { Download, FileOutput, FolderDown, Save, X } from "lucide-react";
import type { ExportEstimate, ExportFormat, ImageDocument } from "../types";
import { api, formatBytes } from "../api/tauri";

interface ExportPanelProps {
  doc: ImageDocument;
  onExportSaveAs: (format: ExportFormat, quality: number) => void;
  onExportQuickCopy: (format: ExportFormat, quality: number) => void;
  onOverwriteOriginal: (format: ExportFormat, quality: number) => void;
  onClose: () => void;
}

const FORMAT_OPTIONS: {
  id: ExportFormat;
  label: string;
  tag: string;
  supportsQuality: boolean;
}[] = [
  { id: "jpeg", label: "JPEG", tag: "通用高压缩", supportsQuality: true },
  { id: "png", label: "PNG", tag: "无损透明", supportsQuality: false },
  { id: "webp", label: "WebP", tag: "现代无损", supportsQuality: false },
  { id: "avif", label: "AVIF", tag: "极致压缩率", supportsQuality: true },
  { id: "tiff", label: "TIFF", tag: "专业印刷", supportsQuality: false },
  { id: "bmp", label: "BMP", tag: "无压缩位图", supportsQuality: false },
  { id: "ico", label: "ICO", tag: "桌面图标", supportsQuality: false },
];

/** 格式转换与实时压缩率估算导出面板 */
export const ExportPanel: React.FC<ExportPanelProps> = ({
  doc,
  onExportSaveAs,
  onExportQuickCopy,
  onOverwriteOriginal,
  onClose,
}) => {
  const initialFmt = (): ExportFormat => {
    const ext = doc.extension.toLowerCase();
    if (ext === "jpg" || ext === "jpeg") return "jpeg";
    if (ext === "png") return "png";
    if (ext === "webp") return "webp";
    if (ext === "avif") return "avif";
    if (ext === "tif" || ext === "tiff") return "tiff";
    if (ext === "bmp") return "bmp";
    if (ext === "ico") return "ico";
    return "png";
  };

  const [format, setFormat] = useState<ExportFormat>(initialFmt);
  const [quality, setQuality] = useState(90);
  const [estimate, setEstimate] = useState<ExportEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const selectedMeta = FORMAT_OPTIONS.find((f) => f.id === format)!;

  useEffect(() => {
    let cancelled = false;
    setEstimating(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.estimateExportSize(format, quality);
        if (!cancelled) setEstimate(res);
      } catch {
        if (!cancelled) setEstimate(null);
      } finally {
        if (!cancelled) setEstimating(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [format, quality, doc.revision, doc.path]);

  const savedPercent = estimate ? 100 - estimate.ratioPercent : 0;
  const barPercent = estimate ? Math.min(100, Math.max(4, estimate.ratioPercent)) : 0;

  return (
    <aside
      aria-label="格式转换与导出面板"
      className="w-[316px] shrink-0 glass-panel flex flex-col h-full z-20 animate-panel-in"
    >
      <div
        className="h-11 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 font-semibold text-xs">
          <FileOutput className="w-4 h-4" style={{ color: "var(--accent)" }} strokeWidth={1.8} aria-hidden="true" />
          <span>格式转换与导出</span>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭导出面板"
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <section className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            导出格式
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    setFormat(opt.id);
                    setConfirmOverwrite(false);
                  }}
                  aria-pressed={active}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    !active ? "interactive-item" : ""
                  }`}
                  style={
                    active
                      ? {
                          background: "var(--bg-active)",
                          borderColor: "var(--border-accent)",
                        }
                      : {
                          background: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }
                  }
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {opt.tag}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {selectedMeta.supportsQuality && (
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">压缩质量</span>
              <span
                className="font-mono font-semibold tabular-nums"
                style={{ color: "var(--accent)" }}
              >
                {quality}%
              </span>
            </div>
            <input
              type="range"
              aria-label="导出图像压缩质量"
              min={20}
              max={100}
              value={quality}
              onChange={(e) => setQuality(parseInt(e.target.value, 10))}
              className="studio-slider"
            />
            <div className="flex justify-between text-[10.5px]" style={{ color: "var(--text-muted)" }}>
              <span>更小体积</span>
              <span>均衡推荐 (85-92)</span>
              <span>极高画质</span>
            </div>
          </section>
        )}

        {/* 实时体积预估与压缩比可视化条 */}
        <section
          className="rounded-xl p-3.5 border space-y-2.5"
          style={{ borderColor: "var(--border-subtle)", background: "var(--bg-canvas)" }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: "var(--text-muted)" }}>预估导出体积</span>
            {estimating ? (
              <span className="font-medium animate-pulse" style={{ color: "var(--accent)" }}>
                测算中…
              </span>
            ) : estimate ? (
              <span
                className="font-semibold"
                style={{ color: savedPercent >= 0 ? "var(--success)" : "var(--warning)" }}
              >
                {savedPercent >= 0
                  ? `节省 ${savedPercent.toFixed(1)}%`
                  : `增加 ${Math.abs(savedPercent).toFixed(1)}%`}
              </span>
            ) : null}
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              原文件 {formatBytes(doc.fileSize)}
            </span>
            <span
              className="text-sm font-mono font-semibold tabular-nums"
              style={{ color: "var(--accent)" }}
            >
              {estimate ? formatBytes(estimate.estimatedBytes) : "—"}
            </span>
          </div>

          {/* 体积占比可视化指示条 */}
          <div
            className="h-1.5 rounded-full overflow-hidden"
            style={{ background: "var(--bg-hover)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${barPercent}%`,
                background:
                  savedPercent >= 0
                    ? "linear-gradient(90deg, #10b981, #06b6d4)"
                    : "linear-gradient(90deg, #f59e0b, #fb7185)",
              }}
            />
          </div>

          <div className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
            导出分辨率：{doc.width} × {doc.height} px
            {format === "ico" && "（自动适配 ≤256px）"}
          </div>
        </section>

        {/* 保存动作按钮组 */}
        <section className="space-y-2">
          <button
            onClick={() => onExportSaveAs(format, quality)}
            className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>另存为 {selectedMeta.label}…</span>
          </button>

          <button
            onClick={() => onExportQuickCopy(format, quality)}
            className="w-full py-2 rounded-xl text-xs font-medium btn-secondary flex items-center justify-center gap-1.5"
          >
            <FolderDown className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
            <span>快速导出副本到同目录</span>
          </button>

          {!confirmOverwrite ? (
            <button
              onClick={() => setConfirmOverwrite(true)}
              className="w-full py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 interactive-item"
              style={{ color: "var(--warning)" }}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>覆盖保存原文件</span>
            </button>
          ) : (
            <div
              className="p-3 rounded-xl border space-y-2.5"
              style={{
                borderColor: "var(--warning)",
                background: "var(--warning-soft)",
              }}
            >
              <div className="text-[11px] leading-relaxed font-medium" style={{ color: "var(--warning)" }}>
                确认直接覆盖原文件吗？此操作将替换磁盘文件，不可通过 Ctrl+Z 撤销。
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setConfirmOverwrite(false)}
                  className="py-1.5 rounded-lg text-[11px] font-medium btn-secondary"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    setConfirmOverwrite(false);
                    onOverwriteOriginal(format, quality);
                  }}
                  className="py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  确认覆盖
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};

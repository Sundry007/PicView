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

/** 格式转换与压缩体积预估导出面板 */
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

  // 防抖测算目标格式与质量下的真实编码体积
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

  return (
    <aside className="w-[310px] shrink-0 glass-panel flex flex-col h-full z-20">
      <div className="h-11 px-4 flex items-center justify-between border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-2 font-medium text-xs">
          <FileOutput className="w-4 h-4 text-sky-400" />
          <span>格式转换与导出</span>
        </div>
        <button onClick={onClose} className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 目标格式网格 */}
        <section className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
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
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active ? "bg-sky-500/18 border-sky-400/50" : "hover:bg-white/8"
                  }`}
                  style={{ borderColor: active ? undefined : "var(--border-subtle)" }}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {opt.tag}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 画质滑块 */}
        {selectedMeta.supportsQuality && (
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">压缩质量</span>
              <span className="font-mono font-semibold text-sky-400 tabular-nums">{quality}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={quality}
              onChange={(e) => setQuality(parseInt(e.target.value, 10))}
              className="studio-slider"
            />
            <div className="flex justify-between text-[10px]" style={{ color: "var(--text-muted)" }}>
              <span>更小体积</span>
              <span>均衡推荐 (85-92)</span>
              <span>极高画质</span>
            </div>
          </section>
        )}

        {/* 实时体积预估卡 */}
        <section
          className="rounded-xl p-3 border space-y-2"
          style={{ borderColor: "var(--border-subtle)", background: "var(--bg-canvas)" }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: "var(--text-muted)" }}>预估导出体积</span>
            {estimating ? (
              <span className="text-sky-400 animate-pulse">测算中…</span>
            ) : estimate ? (
              <span
                className={`font-medium ${
                  savedPercent >= 0 ? "text-emerald-400" : "text-amber-400"
                }`}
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
            <span className="text-sm font-mono font-semibold text-sky-400 tabular-nums">
              {estimate ? formatBytes(estimate.estimatedBytes) : "—"}
            </span>
          </div>

          <div className="text-[10.5px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            导出分辨率：{doc.width} × {doc.height} px
            {format === "ico" && "（自动适配 ≤256px 图标）"}
          </div>
        </section>

        {/* 保存动作按钮组 */}
        <section className="space-y-2">
          <button
            onClick={() => onExportSaveAs(format, quality)}
            className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>另存为 {selectedMeta.label}…</span>
          </button>

          <button
            onClick={() => onExportQuickCopy(format, quality)}
            className="w-full py-2 rounded-xl text-xs font-medium border hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <FolderDown className="w-3.5 h-3.5 text-sky-400" />
            <span>快速导出副本到同目录</span>
          </button>

          {!confirmOverwrite ? (
            <button
              onClick={() => setConfirmOverwrite(true)}
              className="w-full py-2 rounded-xl text-xs font-medium text-amber-400/90 hover:bg-amber-500/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>覆盖保存原文件</span>
            </button>
          ) : (
            <div className="p-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
              <div className="text-[11px] text-amber-300">
                确认直接覆盖原文件吗？此操作不可通过 Ctrl+Z 撤销。
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setConfirmOverwrite(false)}
                  className="py-1.5 rounded-lg text-[11px] bg-white/10 hover:bg-white/15 cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    setConfirmOverwrite(false);
                    onOverwriteOriginal(format, quality);
                  }}
                  className="py-1.5 rounded-lg text-[11px] font-medium bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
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

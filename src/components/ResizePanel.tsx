import React, { useEffect, useState } from "react";
import { Check, Link2, Link2Off, Scaling, X } from "lucide-react";
import type { ImageDocument, ResizeAlgorithm } from "../types";

interface ResizePanelProps {
  doc: ImageDocument;
  onApplyResize: (width: number, height: number, algorithm: ResizeAlgorithm) => void;
  onClose: () => void;
}

const SCALE_PRESETS = [25, 50, 75, 150, 200];

const ALGORITHMS: { id: ResizeAlgorithm; label: string; desc: string }[] = [
  { id: "lanczos3", label: "Lanczos3（推荐）", desc: "最锐利精细，适合照片与高质量缩放输出" },
  { id: "catmullRom", label: "Catmull-Rom", desc: "锐度与平滑均衡，几乎无振铃伪影" },
  { id: "mitchell", label: "Mitchell 柔和", desc: "边缘柔顺自然，适合大幅度缩小" },
  { id: "nearest", label: "最近邻像素", desc: "保留硬朗像素锯齿，适合像素画与图标" },
];

/** 精确尺寸调整与 SIMD 重采样面板 */
export const ResizePanel: React.FC<ResizePanelProps> = ({
  doc,
  onApplyResize,
  onClose,
}) => {
  const [width, setWidth] = useState(doc.width);
  const [height, setHeight] = useState(doc.height);
  const [lockRatio, setLockRatio] = useState(true);
  const [algorithm, setAlgorithm] = useState<ResizeAlgorithm>("lanczos3");

  useEffect(() => {
    setWidth(doc.width);
    setHeight(doc.height);
  }, [doc.width, doc.height, doc.revision]);

  const aspect = doc.width / Math.max(1, doc.height);

  const handleWidthChange = (raw: string) => {
    const val = Math.max(1, Math.min(16384, parseInt(raw, 10) || 1));
    setWidth(val);
    if (lockRatio) {
      setHeight(Math.max(1, Math.round(val / aspect)));
    }
  };

  const handleHeightChange = (raw: string) => {
    const val = Math.max(1, Math.min(16384, parseInt(raw, 10) || 1));
    setHeight(val);
    if (lockRatio) {
      setWidth(Math.max(1, Math.round(val * aspect)));
    }
  };

  const applyPercent = (pct: number) => {
    setWidth(Math.max(1, Math.round((doc.width * pct) / 100)));
    setHeight(Math.max(1, Math.round((doc.height * pct) / 100)));
  };

  const unchanged = width === doc.width && height === doc.height;
  const targetMp = ((width * height) / 1_000_000).toFixed(2);

  return (
    <aside
      aria-label="调整尺寸面板"
      className="w-[316px] shrink-0 glass-panel flex flex-col h-full z-20 animate-panel-in"
    >
      <div
        className="h-11 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 font-semibold text-xs">
          <Scaling className="w-4 h-4" style={{ color: "var(--accent)" }} strokeWidth={1.8} aria-hidden="true" />
          <span>调整尺寸</span>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭尺寸面板"
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 当前与目标对比卡 */}
        <div className="rounded-xl p-3 surface-card flex items-center justify-between text-xs">
          <span style={{ color: "var(--text-muted)" }}>当前尺寸</span>
          <span className="font-mono font-medium tabular-nums">
            {doc.width} × {doc.height} px
          </span>
        </div>

        {/* 快捷百分比 */}
        <section className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            快捷缩放比例
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {SCALE_PRESETS.map((pct) => (
              <button
                key={pct}
                onClick={() => applyPercent(pct)}
                className="py-1.5 rounded-lg text-[11px] font-mono font-medium surface-card interactive-item"
                style={{ color: "var(--text-primary)" }}
              >
                {pct}%
              </button>
            ))}
          </div>
        </section>

        {/* 精确像素宽高 */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              目标像素 ({targetMp} MP)
            </span>
            <button
              onClick={() => setLockRatio((v) => !v)}
              aria-pressed={lockRatio}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors border"
              style={
                lockRatio
                  ? {
                      background: "var(--bg-active)",
                      color: "var(--brand)",
                      borderColor: "var(--border-accent)",
                    }
                  : {
                      background: "var(--bg-surface)",
                      color: "var(--text-secondary)",
                      borderColor: "var(--border-subtle)",
                    }
              }
            >
              {lockRatio ? (
                <Link2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Link2Off className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{lockRatio ? "锁定比例" : "自由比例"}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                宽度 (px)
              </span>
              <input
                type="number"
                min={1}
                max={16384}
                value={width}
                onChange={(e) => handleWidthChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg text-xs font-mono tabular-nums studio-input"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                高度 (px)
              </span>
              <input
                type="number"
                min={1}
                max={16384}
                value={height}
                onChange={(e) => handleHeightChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg text-xs font-mono tabular-nums studio-input"
              />
            </label>
          </div>
        </section>

        {/* SIMD 重采样算法 */}
        <section className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            Rust SIMD 重采样滤镜
          </div>
          <div className="space-y-1.5">
            {ALGORITHMS.map((alg) => {
              const active = algorithm === alg.id;
              return (
                <button
                  key={alg.id}
                  onClick={() => setAlgorithm(alg.id)}
                  aria-pressed={active}
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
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
                  <div className="text-xs font-semibold">{alg.label}</div>
                  <div className="text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {alg.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <button
          onClick={() => onApplyResize(width, height, algorithm)}
          disabled={unchanged}
          className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
        >
          <Check className="w-4 h-4" aria-hidden="true" />
          <span>应用新尺寸 ({width} × {height})</span>
        </button>
      </div>
    </aside>
  );
};

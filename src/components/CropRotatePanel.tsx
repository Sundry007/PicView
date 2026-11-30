import React, { useState } from "react";
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  X,
} from "lucide-react";
import type { AspectRatioPreset, CropRect, ImageDocument } from "../types";

interface CropRotatePanelProps {
  doc: ImageDocument;
  cropRect: CropRect;
  cropAspect: AspectRatioPreset;
  previewRotateAngle: number;
  onSelectAspect: (preset: AspectRatioPreset) => void;
  onCropChange: (rect: CropRect) => void;
  onApplyCrop: () => void;
  onResetCrop: () => void;
  onPreviewAngleChange: (angle: number) => void;
  onApplyFreeRotate: (angle: number, autoCrop: boolean) => void;
  onRotate90: (clockwise: boolean) => void;
  onFlip: (horizontal: boolean) => void;
  onClose: () => void;
}

const ASPECT_OPTIONS: { id: AspectRatioPreset; label: string }[] = [
  { id: "free", label: "自由" },
  { id: "original", label: "原比例" },
  { id: "1:1", label: "1:1" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "4:3", label: "4:3" },
  { id: "3:4", label: "3:4" },
  { id: "3:2", label: "3:2" },
  { id: "2:3", label: "2:3" },
  { id: "21:9", label: "21:9" },
];

/** 裁剪与旋转校准面板 */
export const CropRotatePanel: React.FC<CropRotatePanelProps> = ({
  doc,
  cropRect,
  cropAspect,
  previewRotateAngle,
  onSelectAspect,
  onCropChange,
  onApplyCrop,
  onResetCrop,
  onPreviewAngleChange,
  onApplyFreeRotate,
  onRotate90,
  onFlip,
  onClose,
}) => {
  const [autoCropBlackEdge, setAutoCropBlackEdge] = useState(true);

  const clampNum = (val: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(val) ? val : min)));

  return (
    <aside className="w-[310px] shrink-0 glass-panel flex flex-col h-full z-20">
      <div className="h-11 px-4 flex items-center justify-between border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-2 font-medium text-xs">
          <Crop className="w-4 h-4 text-sky-400" />
          <span>裁剪与旋转</span>
        </div>
        <button onClick={onClose} className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 区块一：快速旋转与翻转 */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
            快速旋转与镜像
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { icon: RotateCcw, label: "左转90°", fn: () => onRotate90(false) },
              { icon: RotateCw, label: "右转90°", fn: () => onRotate90(true) },
              { icon: FlipHorizontal2, label: "水平翻转", fn: () => onFlip(true) },
              { icon: FlipVertical2, label: "垂直翻转", fn: () => onFlip(false) },
            ].map(({ icon: Icon, label, fn }) => (
              <button
                key={label}
                onClick={fn}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border transition-colors cursor-pointer hover:bg-white/10"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Icon className="w-4 h-4 text-sky-400" />
                <span className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 区块二：自由角度水平校准 */}
        <section
          className="space-y-2.5 p-3 rounded-xl border"
          style={{ borderColor: "var(--border-subtle)", background: "var(--bg-hover)" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              自由角度微调
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-sky-400 tabular-nums">
                {previewRotateAngle > 0 ? `+${previewRotateAngle.toFixed(1)}°` : `${previewRotateAngle.toFixed(1)}°`}
              </span>
              {previewRotateAngle !== 0 && (
                <button
                  onClick={() => onPreviewAngleChange(0)}
                  className="text-[10.5px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/15 cursor-pointer"
                >
                  归零
                </button>
              )}
            </div>
          </div>

          <input
            type="range"
            min={-45}
            max={45}
            step={0.5}
            value={previewRotateAngle}
            onChange={(e) => onPreviewAngleChange(parseFloat(e.target.value))}
            className="studio-slider"
          />

          <label className="flex items-center gap-2 text-[11.5px] cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}>
            <input
              type="checkbox"
              checked={autoCropBlackEdge}
              onChange={(e) => setAutoCropBlackEdge(e.target.checked)}
              className="accent-sky-500 rounded"
            />
            <span>自动裁切旋转后的边角留白</span>
          </label>

          {previewRotateAngle !== 0 && (
            <button
              onClick={() => onApplyFreeRotate(previewRotateAngle, autoCropBlackEdge)}
              className="w-full py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>应用 {previewRotateAngle.toFixed(1)}° 旋转</span>
            </button>
          )}
        </section>

        {/* 区块三：精确裁剪比例与坐标 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              画布裁剪比例
            </span>
            <button
              onClick={onResetCrop}
              className="text-[11px] hover:underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              全选重置
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {ASPECT_OPTIONS.map((opt) => {
              const active = cropAspect === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onSelectAspect(opt.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer border ${
                    active
                      ? "bg-sky-500/20 text-sky-400 border-sky-400/50"
                      : "hover:bg-white/10 border-transparent"
                  }`}
                  style={{
                    background: active ? undefined : "var(--bg-hover)",
                    color: active ? undefined : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* 像素级坐标输入 */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: "width", label: "宽度 (W)", max: doc.width - cropRect.x, min: 16 },
                { key: "height", label: "高度 (H)", max: doc.height - cropRect.y, min: 16 },
                { key: "x", label: "起点 X", max: Math.max(0, doc.width - cropRect.width), min: 0 },
                { key: "y", label: "起点 Y", max: Math.max(0, doc.height - cropRect.height), min: 0 },
              ] as const
            ).map(({ key, label, min, max }) => (
              <label key={key} className="space-y-1">
                <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                  {label}
                </span>
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={Math.round(cropRect[key])}
                  onChange={(e) => {
                    const nextVal = clampNum(parseInt(e.target.value, 10), min, max);
                    onCropChange({ ...cropRect, [key]: nextVal });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums border"
                  style={{
                    background: "var(--bg-canvas)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-primary)",
                  }}
                />
              </label>
            ))}
          </div>

          <button
            onClick={onApplyCrop}
            disabled={
              cropRect.x === 0 &&
              cropRect.y === 0 &&
              cropRect.width === doc.width &&
              cropRect.height === doc.height
            }
            className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed shadow cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>确认裁剪 ({Math.round(cropRect.width)} × {Math.round(cropRect.height)})</span>
          </button>
        </section>
      </div>
    </aside>
  );
};

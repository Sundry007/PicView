import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, MoveHorizontal, X } from "lucide-react";
import type { AspectRatioPreset, CropRect, ImageDocument, WheelBehavior } from "../types";
import { getComparePreviewUrl, getCurrentImageUrl } from "../api/tauri";

interface ImageCanvasProps {
  doc: ImageDocument;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  zoom: number;
  pan: { x: number; y: number };
  onZoomChange: (zoom: number, pan?: { x: number; y: number }) => void;
  onPanChange: (pan: { x: number; y: number }) => void;
  onFitRequest: () => void;
  onToggleActualSize: () => void;
  cropActive: boolean;
  cropRect: CropRect;
  cropAspect: AspectRatioPreset;
  onCropChange: (rect: CropRect) => void;
  previewRotateAngle: number;
  compareTag: number;
  onApplyCompare: () => void;
  onDiscardCompare: () => void;
  busyMessage: string | null;
  wheelBehavior: WheelBehavior | null;
  onFirstWheel: () => void;
  /** 缩放 HUD 提示版本号（由缩放动作递增触发柔和浮现） */
  zoomHudTick: number;
  /** 是否显示 Antigravity 边缘数字矩阵暗纹 */
  showMatrixBackdrop: boolean;
}

type DragHandle = "move" | "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

function aspectPresetToNumber(preset: AspectRatioPreset, doc: ImageDocument): number | null {
  switch (preset) {
    case "free":
      return null;
    case "original":
      return doc.width / Math.max(1, doc.height);
    case "1:1":
      return 1;
    case "16:9":
      return 16 / 9;
    case "9:16":
      return 9 / 16;
    case "4:3":
      return 4 / 3;
    case "3:4":
      return 3 / 4;
    case "3:2":
      return 3 / 2;
    case "2:3":
      return 2 / 3;
    case "21:9":
      return 21 / 9;
  }
}

/**
 * 120fps GPU 合成层主图像画布
 * 集成：以光标为中心的平滑缩放、中央微光缩放 HUD、8 向交互裁剪框、
 * 旋转校准网格、以及支持拖拽/键盘/快捷定位的高清分屏对比拉杆
 */
export const ImageCanvas: React.FC<ImageCanvasProps> = ({
  doc,
  canPrev,
  canNext,
  onPrev,
  onNext,
  zoom,
  pan,
  onZoomChange,
  onPanChange,
  onToggleActualSize,
  cropActive,
  cropRect,
  cropAspect,
  onCropChange,
  previewRotateAngle,
  compareTag,
  onApplyCompare,
  onDiscardCompare,
  busyMessage,
  wheelBehavior,
  onFirstWheel,
  zoomHudTick,
  showMatrixBackdrop,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastWheelNavRef = useRef<number>(0);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);

  // 高清分屏对比滑杆位置（0..100 百分比）
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // 缩放百分比中央微光 HUD（操作缩放时显示 850ms 后淡出）
  const [showZoomHud, setShowZoomHud] = useState(false);
  const zoomHudTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (zoomHudTick <= 0) return;
    setShowZoomHud(true);
    if (zoomHudTimerRef.current) window.clearTimeout(zoomHudTimerRef.current);
    zoomHudTimerRef.current = window.setTimeout(() => setShowZoomHud(false), 850);
    return () => {
      if (zoomHudTimerRef.current) window.clearTimeout(zoomHudTimerRef.current);
    };
  }, [zoomHudTick]);

  // 裁剪框拖拽状态
  const cropDragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    initial: CropRect;
  } | null>(null);

  useEffect(() => {
    if (doc.hasComparePreview) {
      setSplitPercent(50);
    }
  }, [doc.hasComparePreview, compareTag]);

  // 鼠标滚轮交互：首次滚动询问偏好；支持“缩放图片”与“切上/下一张”双模式及修饰键临时反向
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 0.5) return;

      if (wheelBehavior === null) {
        onFirstWheel();
        return;
      }

      const effectiveMode: WheelBehavior = e.ctrlKey
        ? "zoom"
        : e.shiftKey
        ? "navigate"
        : cropActive || doc.hasComparePreview
        ? "zoom"
        : wheelBehavior;

      if (effectiveMode === "navigate") {
        const now = performance.now();
        if (now - lastWheelNavRef.current < 130) return;
        lastWheelNavRef.current = now;
        if (e.deltaY < 0) {
          if (canPrev) onPrev();
        } else {
          if (canNext) onNext();
        }
        return;
      }

      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);

      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.min(32, Math.max(0.05, zoom * factor));
      const scaleRatio = nextZoom / zoom;

      const nextPan = {
        x: cx - (cx - pan.x) * scaleRatio,
        y: cy - (cy - pan.y) * scaleRatio,
      };
      onZoomChange(nextZoom, nextPan);
    },
    [
      wheelBehavior,
      onFirstWheel,
      cropActive,
      doc.hasComparePreview,
      canPrev,
      canNext,
      onPrev,
      onNext,
      zoom,
      pan,
      onZoomChange,
    ]
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-interactive='true']")) return;
    setIsPanning(true);
    panStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      px: pan.x,
      py: pan.y,
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingSplit && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const imgDisplayW = doc.width * zoom;
        const imgLeft = rect.left + rect.width / 2 + pan.x - imgDisplayW / 2;
        const rel = ((e.clientX - imgLeft) / Math.max(1, imgDisplayW)) * 100;
        setSplitPercent(Math.min(99, Math.max(1, rel)));
        return;
      }

      if (cropDragRef.current) {
        const { handle, startX, startY, initial } = cropDragRef.current;
        const dx = (e.clientX - startX) / zoom;
        const dy = (e.clientY - startY) / zoom;
        const maxW = doc.width;
        const maxH = doc.height;
        const minSize = Math.min(24, maxW, maxH);
        const ratio = aspectPresetToNumber(cropAspect, doc);

        let { x, y, width, height } = initial;

        if (handle === "move") {
          x = Math.min(Math.max(0, initial.x + dx), maxW - initial.width);
          y = Math.min(Math.max(0, initial.y + dy), maxH - initial.height);
        } else {
          let left = initial.x;
          let top = initial.y;
          let right = initial.x + initial.width;
          let bottom = initial.y + initial.height;

          if (handle.includes("w")) left = Math.min(right - minSize, Math.max(0, initial.x + dx));
          if (handle.includes("e"))
            right = Math.max(left + minSize, Math.min(maxW, initial.x + initial.width + dx));
          if (handle.includes("n")) top = Math.min(bottom - minSize, Math.max(0, initial.y + dy));
          if (handle.includes("s"))
            bottom = Math.max(top + minSize, Math.min(maxH, initial.y + initial.height + dy));

          width = right - left;
          height = bottom - top;

          if (ratio !== null) {
            if (handle === "n" || handle === "s") {
              width = height * ratio;
              const center = initial.x + initial.width / 2;
              left = center - width / 2;
              if (left < 0) left = 0;
              if (left + width > maxW) {
                width = maxW - left;
                height = width / ratio;
                if (handle === "n") top = bottom - height;
              }
            } else {
              height = width / ratio;
              if (handle.includes("n")) {
                top = bottom - height;
                if (top < 0) {
                  top = 0;
                  height = bottom;
                  width = height * ratio;
                  if (handle.includes("w")) left = right - width;
                }
              } else if (top + height > maxH) {
                height = maxH - top;
                width = height * ratio;
                if (handle.includes("w")) left = right - width;
              }
            }
          }

          x = Math.max(0, Math.min(maxW - minSize, left));
          y = Math.max(0, Math.min(maxH - minSize, top));
          width = Math.max(minSize, Math.min(maxW - x, width));
          height = Math.max(minSize, Math.min(maxH - y, height));
        }

        onCropChange({
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(width),
          height: Math.round(height),
        });
        return;
      }

      if (panStartRef.current) {
        const { mx, my, px, py } = panStartRef.current;
        onPanChange({
          x: px + (e.clientX - mx),
          y: py + (e.clientY - my),
        });
      }
    };

    const handleMouseUp = () => {
      if (panStartRef.current) {
        panStartRef.current = null;
        setIsPanning(false);
      }
      if (cropDragRef.current) {
        cropDragRef.current = null;
      }
      if (isDraggingSplit) {
        setIsDraggingSplit(false);
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [zoom, pan, doc, cropAspect, onCropChange, onPanChange, isDraggingSplit]);

  const startCropDrag = (handle: DragHandle, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initial: { ...cropRect },
    };
  };

  const currentUrl = getCurrentImageUrl(doc.revision);
  const compareUrl = doc.hasComparePreview
    ? getComparePreviewUrl(doc.revision, compareTag)
    : null;

  const crispPixelRendering = zoom >= 4;
  const displayW = doc.width * zoom;
  const displayH = doc.height * zoom;

  return (
    <main
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-interactive='true']")) return;
        onToggleActualSize();
      }}
      className={`relative flex-1 overflow-hidden flex items-center justify-center group ${
        isPanning ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{ background: "var(--bg-canvas)" }}
    >
      {/* Antigravity 极客边缘数字矩阵微暗纹（中心图像区完全纯净无干扰）与底部三色极光地平线辉光 */}
      <div
        aria-hidden="true"
        className={`ag-matrix-backdrop ${showMatrixBackdrop ? "is-enabled" : ""}`}
      />
      <div aria-hidden="true" className="ag-aurora-horizon" />

      {/* 主图像渲染舞台（GPU 合成层） */}
      <div
        className="relative z-10 will-change-transform"
        style={{
          width: `${displayW}px`,
          height: `${displayH}px`,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
          transition:
            isPanning || cropDragRef.current || isDraggingSplit
              ? "none"
              : "transform 65ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <div
          className={`relative w-full h-full overflow-hidden rounded-[3px] ${
            doc.hasAlpha || doc.isVector ? "checkerboard-bg" : ""
          }`}
          style={{
            transform: previewRotateAngle !== 0 ? `rotate(${previewRotateAngle}deg)` : undefined,
            boxShadow: "var(--shadow-image)",
          }}
        >
          {/* 原图 / 当前编辑图 */}
          <img
            src={currentUrl}
            alt={doc.fileName}
            decoding="async"
            className="w-full h-full object-contain block pointer-events-none"
            style={{
              imageRendering: crispPixelRendering ? "pixelated" : "auto",
            }}
          />

          {/* 高清分屏对比层（右侧显示高清图，左侧透出原图） */}
          {doc.hasComparePreview && compareUrl && (
            <>
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{
                  clipPath: `inset(0 0 0 ${splitPercent}%)`,
                }}
              >
                <img
                  src={compareUrl}
                  alt="高清预览对比图"
                  decoding="async"
                  className="w-full h-full object-contain block"
                  style={{
                    imageRendering: crispPixelRendering ? "pixelated" : "auto",
                  }}
                />
              </div>

              {/* 发光光学分割线与支持鼠标拖拽 + 键盘步进的对比手柄 */}
              <div
                data-interactive="true"
                role="slider"
                tabIndex={0}
                aria-label="原图与高清图分屏对比滑杆"
                aria-valuemin={1}
                aria-valuemax={99}
                aria-valuenow={Math.round(splitPercent)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") {
                    e.stopPropagation();
                    e.preventDefault();
                    setSplitPercent((v) => Math.max(1, v - 5));
                  } else if (e.key === "ArrowRight") {
                    e.stopPropagation();
                    e.preventDefault();
                    setSplitPercent((v) => Math.min(99, v + 5));
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setIsDraggingSplit(true);
                }}
                className="absolute top-0 bottom-0 w-8 -ml-4 flex items-center justify-center cursor-ew-resize z-30"
                style={{ left: `${splitPercent}%` }}
              >
                <div
                  className="w-[2px] h-full"
                  style={{
                    background: "linear-gradient(180deg, #8b5cf6 0%, #22d3ee 100%)",
                    boxShadow: "0 0 14px rgba(139, 92, 246, 0.9)",
                  }}
                />
                <div
                  className="absolute w-8 h-8 rounded-full flex items-center justify-center shadow-xl border-2 text-white"
                  style={{
                    background: "linear-gradient(135deg, #7c3aed, #0891b2)",
                    borderColor: "#ffffff",
                  }}
                >
                  <MoveHorizontal className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                </div>
              </div>
            </>
          )}

          {/* 自由旋转实时校准参考网格 */}
          {previewRotateAngle !== 0 && (
            <div className="absolute inset-0 pointer-events-none z-20">
              <div className="w-full h-full grid grid-cols-4 grid-rows-4">
                {Array.from({ length: 16 }).map((_, idx) => (
                  <div key={idx} className="border border-cyan-300/30" />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 交互式裁剪框覆盖层 */}
        {cropActive && !doc.hasComparePreview && (
          <div className="absolute inset-0 z-20 pointer-events-none">
            <div
              className="absolute left-0 right-0 top-0 bg-black/64"
              style={{ height: `${(cropRect.y / doc.height) * 100}%` }}
            />
            <div
              className="absolute left-0 right-0 bottom-0 bg-black/64"
              style={{
                height: `${((doc.height - cropRect.y - cropRect.height) / doc.height) * 100}%`,
              }}
            />
            <div
              className="absolute left-0 bg-black/64"
              style={{
                top: `${(cropRect.y / doc.height) * 100}%`,
                height: `${(cropRect.height / doc.height) * 100}%`,
                width: `${(cropRect.x / doc.width) * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/64"
              style={{
                top: `${(cropRect.y / doc.height) * 100}%`,
                height: `${(cropRect.height / doc.height) * 100}%`,
                width: `${((doc.width - cropRect.x - cropRect.width) / doc.width) * 100}%`,
              }}
            />

            <div
              data-interactive="true"
              onMouseDown={(e) => startCropDrag("move", e)}
              className="absolute pointer-events-auto cursor-move border-[1.5px] border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
              style={{
                left: `${(cropRect.x / doc.width) * 100}%`,
                top: `${(cropRect.y / doc.height) * 100}%`,
                width: `${(cropRect.width / doc.width) * 100}%`,
                height: `${(cropRect.height / doc.height) * 100}%`,
              }}
            >
              {/* 黄金三分构图线 */}
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/25" />
                ))}
              </div>

              {/* 实时裁剪尺寸浮标 */}
              <div
                className="absolute -top-7 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold text-white tabular-nums whitespace-nowrap pointer-events-none shadow-lg"
                style={{
                  background: "linear-gradient(135deg, rgba(124,58,237,0.92), rgba(8,145,178,0.92))",
                }}
              >
                {Math.round(cropRect.width)} × {Math.round(cropRect.height)} px
              </div>

              {/* 四角粗控制柄 */}
              {(
                [
                  { id: "nw", cls: "-top-1.5 -left-1.5 cursor-nwse-resize" },
                  { id: "ne", cls: "-top-1.5 -right-1.5 cursor-nesw-resize" },
                  { id: "sw", cls: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
                  { id: "se", cls: "-bottom-1.5 -right-1.5 cursor-nwse-resize" },
                ] as const
              ).map(({ id, cls }) => (
                <div
                  key={id}
                  data-interactive="true"
                  onMouseDown={(e) => startCropDrag(id, e)}
                  className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-violet-500 shadow-md ${cls}`}
                />
              ))}

              {/* 四边中点控制柄 */}
              {(
                [
                  { id: "n", cls: "-top-1 left-1/2 -translate-x-1/2 w-7 h-2 cursor-ns-resize" },
                  { id: "s", cls: "-bottom-1 left-1/2 -translate-x-1/2 w-7 h-2 cursor-ns-resize" },
                  { id: "w", cls: "-left-1 top-1/2 -translate-y-1/2 w-2 h-7 cursor-ew-resize" },
                  { id: "e", cls: "-right-1 top-1/2 -translate-y-1/2 w-2 h-7 cursor-ew-resize" },
                ] as const
              ).map(({ id, cls }) => (
                <div
                  key={id}
                  data-interactive="true"
                  onMouseDown={(e) => startCropDrag(id, e)}
                  className={`absolute rounded-full bg-white/95 border border-violet-500 shadow ${cls}`}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 中央柔和缩放 HUD 胶囊（缩放时短暂浮现，不拦截任何鼠标事件） */}
      {showZoomHud && !busyMessage && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-1/2 left-1/2 px-4 py-2 rounded-2xl glass-surface font-mono text-sm font-semibold tabular-nums z-30 animate-hud-in"
          style={{ color: "var(--text-primary)" }}
        >
          {Math.round(zoom * 100)}%
        </div>
      )}

      {/* 左右悬浮切图导航箭头（鼠标悬停视口时轻柔显现） */}
      {canPrev && !cropActive && !doc.hasComparePreview && (
        <button
          data-interactive="true"
          onClick={onPrev}
          title="上一张 (←)"
          aria-label="上一张图片"
          className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full glass-surface flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer z-20 interactive-item"
          style={{ color: "var(--text-primary)" }}
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={1.85} aria-hidden="true" />
        </button>
      )}
      {canNext && !cropActive && !doc.hasComparePreview && (
        <button
          data-interactive="true"
          onClick={onNext}
          title="下一张 (→)"
          aria-label="下一张图片"
          className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full glass-surface flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer z-20 interactive-item"
          style={{ color: "var(--text-primary)" }}
        >
          <ChevronRight className="w-5 h-5" strokeWidth={1.85} aria-hidden="true" />
        </button>
      )}

      {/* 高清分屏对比顶部徽章与底部确认控制栏（含 WCAG 单击替代分屏位置） */}
      {doc.hasComparePreview && (
        <>
          <div className="absolute top-4 left-4 px-3 py-1 rounded-xl glass-surface text-[11px] font-medium z-30 pointer-events-none">
            原图 · <span className="font-mono tabular-nums">{doc.width} × {doc.height}</span>
          </div>
          <div
            className="absolute top-4 right-4 px-3 py-1 rounded-xl glass-surface text-[11px] font-medium z-30 pointer-events-none"
            style={{ color: "var(--accent)" }}
          >
            {doc.compareLabel ?? "高清预览"} ·{" "}
            <span className="font-mono tabular-nums">
              {doc.comparePreviewWidth} × {doc.comparePreviewHeight}
            </span>
          </div>

          <div
            data-interactive="true"
            className="absolute bottom-20 left-1/2 -translate-x-1/2 flex flex-wrap items-center gap-2 px-3 py-2 rounded-2xl glass-surface z-30"
          >
            <div className="flex items-center gap-1 pr-1 border-r" style={{ borderColor: "var(--border-subtle)" }}>
              {[25, 50, 75].map((pct) => (
                <button
                  key={pct}
                  onClick={() => setSplitPercent(pct)}
                  aria-label={`将对比中线定位至 ${pct}%`}
                  className="px-2 py-1 rounded-lg text-[10.5px] font-mono tabular-nums interactive-item"
                  style={
                    Math.abs(splitPercent - pct) < 3
                      ? { background: "var(--bg-active)", color: "var(--brand)" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  {pct}%
                </button>
              ))}
            </div>
            <button
              onClick={onDiscardCompare}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium btn-secondary"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>放弃</span>
            </button>
            <button
              onClick={onApplyCompare}
              className="flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold btn-brand"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>应用高清结果</span>
            </button>
          </div>
        </>
      )}

      {/* 后台高速处理/AI 推理悬浮提示条 */}
      {busyMessage && (
        <div
          role="status"
          aria-live="assertive"
          className="absolute inset-0 backdrop-blur-[2px] flex items-center justify-center z-40"
          style={{ background: "var(--scrim)" }}
        >
          <div className="glass-modal px-5 py-3.5 rounded-2xl flex items-center gap-3 animate-modal-in">
            <div
              className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: "var(--brand)", borderTopColor: "transparent" }}
            />
            <span className="text-xs font-medium">{busyMessage}</span>
          </div>
        </div>
      )}
    </main>
  );
};

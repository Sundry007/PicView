import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Check, X, MoveHorizontal } from "lucide-react";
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
  /** 是否处于裁剪模式 */
  cropActive: boolean;
  cropRect: CropRect;
  cropAspect: AspectRatioPreset;
  onCropChange: (rect: CropRect) => void;
  /** 自由角度实时预览（度） */
  previewRotateAngle: number;
  /** 是否显示高清对比预览 */
  compareTag: number;
  onApplyCompare: () => void;
  onDiscardCompare: () => void;
  busyMessage: string | null;
  /** 鼠标滚轮行为偏好（null 表示首次使用尚未设置） */
  wheelBehavior: WheelBehavior | null;
  /** 首次滚动鼠标滚轮时触发询问弹窗 */
  onFirstWheel: () => void;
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
 * 集成：以光标为中心的平滑缩放、拖拽平移、交互式 8 向裁剪框、旋转校准网格、高清分屏对比拉杆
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastWheelNavRef = useRef<number>(0);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);

  // 高清分屏对比滑杆位置（0..100 百分比）
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // 裁剪框拖拽状态
  const cropDragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    initial: CropRect;
  } | null>(null);

  // 切换新对比预览时重置分隔条到中间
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

      // 首次使用鼠标滚轮时弹出偏好引导弹窗，不误操作当前画布
      if (wheelBehavior === null) {
        onFirstWheel();
        return;
      }

      // Ctrl+滚轮 恒为缩放；Shift+滚轮 恒为切图；裁剪/高清对比期间默认缩放避免误切丢失预览
      const effectiveMode: WheelBehavior = e.ctrlKey
        ? "zoom"
        : e.shiftKey
        ? "navigate"
        : cropActive || doc.hasComparePreview
        ? "zoom"
        : wheelBehavior;

      if (effectiveMode === "navigate") {
        const now = performance.now();
        // 130ms 防抖冷却，适配高精度触控板与自由滚轮，避免一次连跳多张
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
      // 鼠标相对视口中心的偏移
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);

      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.min(32, Math.max(0.05, zoom * factor));
      const scaleRatio = nextZoom / zoom;

      // 维持光标处图像像素锚点不动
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

  // 画布左键拖拽平移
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

  // 全局鼠标移动与抬起处理（平移 / 裁剪拖拽 / 分屏对比拉杆）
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
          if (handle.includes("e")) right = Math.max(left + minSize, Math.min(maxW, initial.x + initial.width + dx));
          if (handle.includes("n")) top = Math.min(bottom - minSize, Math.max(0, initial.y + dy));
          if (handle.includes("s")) bottom = Math.max(top + minSize, Math.min(maxH, initial.y + initial.height + dy));

          width = right - left;
          height = bottom - top;

          // 如果锁定了宽高比，则按拖拽主轴同步约束另一维且不越界
          if (ratio !== null) {
            if (handle === "n" || handle === "s") {
              width = height * ratio;
              const center = initial.x + initial.width / 2;
              left = center - width / 2;
              if (left < 0) {
                left = 0;
              }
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
              } else {
                if (top + height > maxH) {
                  height = maxH - top;
                  width = height * ratio;
                  if (handle.includes("w")) left = right - width;
                }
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

  // 高倍放大时采用像素清晰模式，缩小或正常浏览保持高质量双线性/各向异性过滤
  const crispPixelRendering = zoom >= 4;

  const displayW = doc.width * zoom;
  const displayH = doc.height * zoom;

  return (
    <div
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
      {/* 主图像渲染舞台（GPU 合成层） */}
      <div
        className="relative will-change-transform"
        style={{
          width: `${displayW}px`,
          height: `${displayH}px`,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
          transition: isPanning || cropDragRef.current || isDraggingSplit ? "none" : "transform 60ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        {/* 图像层（含透明背景棋盘格与自由旋转微调预览） */}
        <div
          className={`relative w-full h-full overflow-hidden rounded-[2px] shadow-2xl ${
            doc.hasAlpha || doc.isVector ? "checkerboard-bg" : ""
          }`}
          style={{
            transform: previewRotateAngle !== 0 ? `rotate(${previewRotateAngle}deg)` : undefined,
            boxShadow: "0 20px 60px -15px rgba(0,0,0,0.65)",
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
                  alt="高清预览"
                  decoding="async"
                  className="w-full h-full object-contain block"
                  style={{
                    imageRendering: crispPixelRendering ? "pixelated" : "auto",
                  }}
                />
              </div>

              {/* 发光分割线与可拖拽手柄 */}
              <div
                data-interactive="true"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setIsDraggingSplit(true);
                }}
                className="absolute top-0 bottom-0 w-7 -ml-3.5 flex items-center justify-center cursor-ew-resize z-30"
                style={{ left: `${splitPercent}%` }}
              >
                <div className="w-[2px] h-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.95)]" />
                <div className="absolute w-8 h-8 rounded-full bg-slate-900/90 border-2 border-sky-400 text-sky-300 flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
                  <MoveHorizontal className="w-4 h-4" />
                </div>
              </div>
            </>
          )}

          {/* 自由旋转实时校准参考网格 */}
          {previewRotateAngle !== 0 && (
            <div className="absolute inset-0 pointer-events-none z-20">
              <div className="w-full h-full grid grid-cols-4 grid-rows-4">
                {Array.from({ length: 16 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="border border-sky-300/25"
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 交互式裁剪框覆盖层 */}
        {cropActive && !doc.hasComparePreview && (
          <div className="absolute inset-0 z-20 pointer-events-none">
            {/* 外部暗化遮罩（四块拼合，避免 SVG 缩放模糊） */}
            <div
              className="absolute left-0 right-0 top-0 bg-black/62"
              style={{ height: `${(cropRect.y / doc.height) * 100}%` }}
            />
            <div
              className="absolute left-0 right-0 bottom-0 bg-black/62"
              style={{
                height: `${((doc.height - cropRect.y - cropRect.height) / doc.height) * 100}%`,
              }}
            />
            <div
              className="absolute left-0 bg-black/62"
              style={{
                top: `${(cropRect.y / doc.height) * 100}%`,
                height: `${(cropRect.height / doc.height) * 100}%`,
                width: `${(cropRect.x / doc.width) * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/62"
              style={{
                top: `${(cropRect.y / doc.height) * 100}%`,
                height: `${(cropRect.height / doc.height) * 100}%`,
                width: `${((doc.width - cropRect.x - cropRect.width) / doc.width) * 100}%`,
              }}
            />

            {/* 裁剪高亮框本体 */}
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
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-slate-950/90 border border-white/15 text-[11px] font-medium text-sky-300 tabular-nums whitespace-nowrap pointer-events-none shadow-md">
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
                  className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-sky-500 shadow ${cls}`}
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
                  className={`absolute rounded-full bg-white/95 border border-sky-500 shadow ${cls}`}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 左右悬浮切图导航箭头（鼠标悬停视口时轻柔显现） */}
      {canPrev && !cropActive && !doc.hasComparePreview && (
        <button
          data-interactive="true"
          onClick={onPrev}
          title="上一张 (←)"
          className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full glass-surface flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 cursor-pointer z-20"
          style={{ color: "var(--text-primary)" }}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      {canNext && !cropActive && !doc.hasComparePreview && (
        <button
          data-interactive="true"
          onClick={onNext}
          title="下一张 (→)"
          className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full glass-surface flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 cursor-pointer z-20"
          style={{ color: "var(--text-primary)" }}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}

      {/* 高清分屏对比顶部徽章与底部确认栏 */}
      {doc.hasComparePreview && (
        <>
          <div className="absolute top-4 left-4 px-2.5 py-1 rounded-lg glass-surface text-[11px] font-medium z-30 pointer-events-none">
            原图 · {doc.width} × {doc.height}
          </div>
          <div className="absolute top-4 right-4 px-2.5 py-1 rounded-lg glass-surface text-[11px] font-medium text-sky-400 z-30 pointer-events-none">
            {doc.compareLabel ?? "高清预览"} · {doc.comparePreviewWidth} × {doc.comparePreviewHeight}
          </div>

          <div
            data-interactive="true"
            className="absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 rounded-2xl glass-surface z-30"
          >
            <span className="text-xs px-1.5" style={{ color: "var(--text-secondary)" }}>
              左右拖动中间滑杆对比清晰度（可滚轮放大细看）
            </span>
            <button
              onClick={onDiscardCompare}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-secondary)",
              }}
            >
              <X className="w-3.5 h-3.5" />
              放弃
            </button>
            <button
              onClick={onApplyCompare}
              className="flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              应用高清结果
            </button>
          </div>
        </>
      )}

      {/* 后台高速处理/AI 推理悬浮提示条 */}
      {busyMessage && (
        <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center z-40">
          <div className="glass-surface px-5 py-3.5 rounded-2xl flex items-center gap-3">
            <div className="w-4 h-4 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
            <span className="text-xs font-medium">{busyMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
};

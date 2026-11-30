import React from "react";
import {
  Crop,
  Download,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Info,
  Maximize,
  Minimize,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
  RotateCcwSquare,
} from "lucide-react";
import type { ImageDocument, PanelTab } from "../types";

interface FloatingDockProps {
  doc: ImageDocument;
  activeTab: PanelTab;
  showFilmstrip: boolean;
  isFullscreen: boolean;
  onSelectTab: (tab: PanelTab) => void;
  onToggleFilmstrip: () => void;
  onToggleFullscreen: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitWindow: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetOriginal: () => void;
}

interface DockButtonProps {
  icon: React.FC<{ className?: string }>;
  title: string;
  label?: string;
  active?: boolean;
  disabled?: boolean;
  highlight?: boolean;
  onClick: () => void;
}

const DockButton: React.FC<DockButtonProps> = ({
  icon: Icon,
  title,
  label,
  active,
  disabled,
  highlight,
  onClick,
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`h-8 shrink-0 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
      label ? "px-2.5" : "w-8"
    } ${
      active
        ? "bg-sky-500/20 text-sky-400 ring-1 ring-sky-400/40"
        : highlight
        ? "text-sky-400 hover:bg-sky-500/15"
        : "hover:bg-white/10"
    }`}
    style={{
      color: active || highlight ? undefined : "var(--text-primary)",
    }}
  >
    <Icon className="w-4 h-4 shrink-0" />
    {label && <span className="text-[11.5px] font-medium whitespace-nowrap">{label}</span>}
  </button>
);

const Divider = () => (
  <div className="w-px h-4 mx-1 shrink-0" style={{ background: "var(--border-strong)" }} />
);

/**
 * 底部悬浮毛玻璃胶囊工具栏
 * 布局克制、分层清晰：缩放 | 一键旋转翻转 | 核心 P 图工作台 | 撤销重做 | 视图控制
 */
export const FloatingDock: React.FC<FloatingDockProps> = ({
  doc,
  activeTab,
  showFilmstrip,
  isFullscreen,
  onSelectTab,
  onToggleFilmstrip,
  onToggleFullscreen,
  onZoomIn,
  onZoomOut,
  onFitWindow,
  onRotateLeft,
  onRotateRight,
  onFlipH,
  onFlipV,
  onUndo,
  onRedo,
  onResetOriginal,
}) => {
  const toggleTab = (tab: PanelTab) => {
    onSelectTab(activeTab === tab ? "none" : tab);
  };

  return (
    <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[96vw]">
      <div className="pointer-events-auto glass-surface rounded-2xl px-2.5 py-1.5 flex flex-nowrap items-center gap-0.5 overflow-x-auto overflow-y-hidden">
        {/* 视图缩放 */}
        <DockButton icon={ZoomOut} title="缩小 (-)" onClick={onZoomOut} />
        <DockButton icon={ZoomIn} title="放大 (+)" onClick={onZoomIn} />
        <DockButton icon={Maximize} title="适应窗口 (0)" onClick={onFitWindow} />

        <Divider />

        {/* 高频一键旋转与镜像翻转 */}
        <DockButton icon={RotateCcw} title="逆时针旋转 90° (L)" onClick={onRotateLeft} />
        <DockButton icon={RotateCw} title="顺时针旋转 90° (R)" onClick={onRotateRight} />
        <DockButton icon={FlipHorizontal2} title="水平镜像翻转 (H)" onClick={onFlipH} />
        <DockButton icon={FlipVertical2} title="垂直镜像翻转 (V)" onClick={onFlipV} />

        <Divider />

        {/* 配套 P 图功能入口 */}
        <DockButton
          icon={Crop}
          label="裁剪旋转"
          title="裁剪与自由角度校准 (C)"
          active={activeTab === "crop"}
          onClick={() => toggleTab("crop")}
        />
        <DockButton
          icon={Scaling}
          label="尺寸"
          title="调整图像尺寸"
          active={activeTab === "resize"}
          onClick={() => toggleTab("resize")}
        />
        <DockButton
          icon={Sparkles}
          label="变高清"
          title="极速清晰化 / AI 超分辨率 (U)"
          active={activeTab === "enhance"}
          highlight
          onClick={() => toggleTab("enhance")}
        />
        <DockButton
          icon={Download}
          label="导出"
          title="格式转换与压缩保存 (Ctrl+S)"
          active={activeTab === "export"}
          onClick={() => toggleTab("export")}
        />

        <Divider />

        {/* 编辑历史 */}
        <DockButton
          icon={Undo2}
          title="撤销 (Ctrl+Z)"
          disabled={!doc.canUndo}
          onClick={onUndo}
        />
        <DockButton
          icon={Redo2}
          title="重做 (Ctrl+Y)"
          disabled={!doc.canRedo}
          onClick={onRedo}
        />
        {doc.isDirty && (
          <DockButton
            icon={RotateCcwSquare}
            title="放弃修改并恢复原图"
            onClick={onResetOriginal}
          />
        )}

        <Divider />

        {/* 辅助视图 */}
        <DockButton
          icon={Film}
          title="显示/隐藏底部缩略图胶片带 (T)"
          active={showFilmstrip}
          onClick={onToggleFilmstrip}
        />
        <DockButton
          icon={Info}
          title="图像属性与 EXIF 信息 (I)"
          active={activeTab === "info"}
          onClick={() => toggleTab("info")}
        />
        <button
          onClick={onToggleFullscreen}
          title="全屏沉浸模式 (F11)"
          className={`h-8 px-2.5 shrink-0 whitespace-nowrap rounded-xl text-[11.5px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
            isFullscreen ? "bg-sky-500/20 text-sky-400" : "hover:bg-white/10"
          }`}
          style={{ color: isFullscreen ? undefined : "var(--text-secondary)" }}
        >
          {isFullscreen ? (
            <Minimize className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Maximize className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{isFullscreen ? "退出" : "全屏"}</span>
        </button>
      </div>
    </div>
  );
};

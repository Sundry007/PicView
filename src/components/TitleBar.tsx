import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  FolderOpen,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Mouse,
  ShieldCheck,
  Sun,
  X,
  Aperture,
} from "lucide-react";
import type { ImageDocument, ThemeMode, WheelBehavior } from "../types";
import { formatBytes } from "../api/tauri";

interface TitleBarProps {
  doc: ImageDocument | null;
  currentIndex: number;
  totalCount: number;
  zoomPercent: number;
  theme: ThemeMode;
  defaultAppRegistered: boolean;
  wheelBehavior: WheelBehavior | null;
  onToggleTheme: () => void;
  onOpenFile: () => void;
  onOpenDefaultApp: () => void;
  onOpenWheelSettings: () => void;
  onResetZoom: () => void;
}

/**
 * 36px 极简暗房无边框自定义标题栏
 * 支持全区域拖拽、双击最大化，右侧原生质感窗口控制按钮
 */
export const TitleBar: React.FC<TitleBarProps> = ({
  doc,
  currentIndex,
  totalCount,
  zoomPercent,
  theme,
  defaultAppRegistered,
  wheelBehavior,
  onToggleTheme,
  onOpenFile,
  onOpenDefaultApp,
  onOpenWheelSettings,
  onResetZoom,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then(setIsMaximized).catch(() => {});
    const unlistenPromise = win.onResized(async () => {
      try {
        setIsMaximized(await win.isMaximized());
      } catch {
        // 忽略窗口关闭瞬间的竞态异常
      }
    });
    return () => {
      unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.detail === 2) {
      getCurrentWindow().toggleMaximize().catch(() => {});
    } else {
      getCurrentWindow().startDragging().catch(() => {});
    }
  };

  return (
    <header
      onMouseDown={handleDragMouseDown}
      className="h-9 shrink-0 flex items-center justify-between px-3 select-none border-b z-30"
      style={{
        background: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* 左侧品牌徽标与快捷打开 */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 pr-1">
          <div className="w-5 h-5 rounded-md bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500 flex items-center justify-center shadow-sm">
            <Aperture className="w-3.5 h-3.5 text-white" strokeWidth={2.2} />
          </div>
          <span className="font-semibold tracking-tight text-[13px] opacity-95">
            PicView
          </span>
        </div>

        <button
          onClick={onOpenFile}
          title="打开图片 (Ctrl+O)"
          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs transition-colors cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>打开</span>
        </button>
      </div>

      {/* 中间当前图片信息胶囊 */}
      <div className="flex items-center gap-2 min-w-0 max-w-[56%] pointer-events-auto">
        {doc ? (
          <>
            <span
              className="truncate font-medium text-[12.5px]"
              title={doc.path}
              style={{ color: "var(--text-primary)" }}
            >
              {doc.fileName}
            </span>
            {doc.isDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                title="有未保存的编辑修改"
              />
            )}
            <span
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-medium uppercase tracking-wide shrink-0"
              style={{
                background: "var(--bg-hover)",
                color: "var(--accent)",
              }}
            >
              {doc.formatLabel}
            </span>
            <span
              className="hidden md:inline text-[11.5px] tabular-nums shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              {doc.width} × {doc.height}
            </span>
            <span
              className="hidden lg:inline text-[11.5px] tabular-nums shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {formatBytes(doc.fileSize)}
            </span>
            {totalCount > 1 && (
              <span
                className="text-[11px] tabular-nums px-1.5 py-0.5 rounded shrink-0"
                style={{
                  background: "var(--bg-hover)",
                  color: "var(--text-secondary)",
                }}
              >
                {currentIndex + 1} / {totalCount}
              </span>
            )}
            <button
              onClick={onResetZoom}
              title="点击切换适应窗口 / 100%"
              className="text-[11px] tabular-nums px-1.5 py-0.5 rounded transition-colors cursor-pointer shrink-0"
              style={{
                background: "var(--bg-hover)",
                color: "var(--text-primary)",
              }}
            >
              {Math.round(zoomPercent)}%
            </button>
          </>
        ) : (
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            拖入图片或文件夹即刻预览
          </span>
        )}
      </div>

      {/* 右侧滚轮偏好、默认应用设置、主题切换与原生风格窗口按钮 */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          onClick={onOpenWheelSettings}
          title="切换鼠标滚轮行为（缩放 / 切换上下张）"
          className="h-7 px-2 rounded-md flex items-center gap-1 text-[11px] transition-colors cursor-pointer mr-0.5"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <Mouse className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden md:inline">
            {wheelBehavior === "navigate"
              ? "滚轮: 切图"
              : wheelBehavior === "zoom"
              ? "滚轮: 缩放"
              : "滚轮设置"}
          </span>
        </button>

        <button
          onClick={onOpenDefaultApp}
          title="默认看图程序与图片格式关联设置"
          className="relative h-7 px-2 rounded-md flex items-center gap-1 text-[11px] transition-colors cursor-pointer mr-0.5"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${defaultAppRegistered ? "text-emerald-400" : "text-sky-400"}`} />
          <span className="hidden sm:inline">默认应用</span>
        </button>

        <button
          onClick={onToggleTheme}
          title={theme === "dark" ? "切换浅色工作室主题" : "切换深色暗房主题"}
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer mr-1"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => getCurrentWindow().minimize().catch(() => {})}
          title="最小化"
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => getCurrentWindow().toggleMaximize().catch(() => {})}
          title={isMaximized ? "还原" : "最大化"}
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          {isMaximized ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          onClick={() => getCurrentWindow().close().catch(() => {})}
          title="关闭"
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:bg-rose-500/90 hover:text-white"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};

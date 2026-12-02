import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Aperture,
  FolderOpen,
  Keyboard,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Mouse,
  ShieldCheck,
  Sun,
  X,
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
  onOpenShortcuts: () => void;
  onResetZoom: () => void;
}

/**
 * 38px 极简现代无边框自定义标题栏
 * 严格语义 Token 驱动，亮/暗双主题对比度对等，所有图标控件均含可访问标签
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
  onOpenShortcuts,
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
      className="h-[38px] shrink-0 flex items-center justify-between px-3 select-none border-b z-30"
      style={{
        background: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* 左侧品牌徽标与快捷打开 */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-2 pr-1">
          <div
            className="w-[22px] h-[22px] rounded-[7px] flex items-center justify-center shadow-sm"
            style={{
              background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 52%, #0891b2 100%)",
            }}
          >
            <Aperture className="w-3.5 h-3.5 text-white" strokeWidth={2} aria-hidden="true" />
          </div>
          <span className="font-semibold tracking-tight text-[13px]">PicView</span>
        </div>

        <button
          onClick={onOpenFile}
          title="打开图片 (Ctrl+O)"
          aria-label="打开图片"
          className="h-7 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>打开</span>
        </button>
      </div>

      {/* 中间当前图像状态胶囊 */}
      <div className="flex items-center gap-2 min-w-0 max-w-[52%] px-2">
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
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: "var(--warning)" }}
                title="有未保存的编辑修改"
                aria-label="文档有未保存修改"
              />
            )}
            <span
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold uppercase tracking-wide shrink-0"
              style={{
                background: "var(--bg-accent-soft)",
                color: "var(--accent)",
              }}
            >
              {doc.formatLabel}
            </span>
            <span
              className="hidden md:inline text-[11.5px] font-mono tabular-nums shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              {doc.width}×{doc.height}
            </span>
            <span
              className="hidden xl:inline text-[11.5px] tabular-nums shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {formatBytes(doc.fileSize)}
            </span>
            {totalCount > 1 && (
              <span
                className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md shrink-0 surface-card"
                style={{ color: "var(--text-secondary)" }}
              >
                {currentIndex + 1}/{totalCount}
              </span>
            )}
            <button
              onClick={onResetZoom}
              title="点击切换适应窗口 / 100% 原始尺寸"
              aria-label={`当前缩放 ${Math.round(zoomPercent)}%，点击切换 100% 或适应窗口`}
              className="text-[11px] font-mono font-medium tabular-nums px-2 py-0.5 rounded-md shrink-0 surface-card interactive-item"
              style={{ color: "var(--text-primary)" }}
            >
              {Math.round(zoomPercent)}%
            </button>
          </>
        ) : (
          <span className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
            拖入图片或文件夹 · 即刻进入沉浸暗房
          </span>
        )}
      </div>

      {/* 右侧偏好工具组与原生风格窗口控制 */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          onClick={onOpenWheelSettings}
          title="切换鼠标滚轮行为（缩放 / 切换上下张）"
          aria-label="鼠标滚轮行为设置"
          className="h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <Mouse className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden lg:inline whitespace-nowrap">
            {wheelBehavior === "navigate"
              ? "滚轮: 切图"
              : wheelBehavior === "zoom"
              ? "滚轮: 缩放"
              : "滚轮设置"}
          </span>
        </button>

        <button
          onClick={onOpenDefaultApp}
          title="默认看图程序与 18 种格式关联设置"
          aria-label="默认看图程序设置"
          className="h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <ShieldCheck
            className="w-3.5 h-3.5"
            style={{ color: defaultAppRegistered ? "var(--success)" : "var(--brand)" }}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="hidden sm:inline whitespace-nowrap">默认应用</span>
        </button>

        <button
          onClick={onOpenShortcuts}
          title="快捷键速查 (?)"
          aria-label="打开快捷键速查面板"
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <Keyboard className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          onClick={onToggleTheme}
          title={theme === "dark" ? "切换浅色工作室主题" : "切换深色暗房主题"}
          aria-label={theme === "dark" ? "切换浅色工作室主题" : "切换深色暗房主题"}
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item mr-1"
          style={{ color: "var(--text-secondary)" }}
        >
          {theme === "dark" ? (
            <Sun className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <div className="w-px h-3.5 mx-0.5" style={{ background: "var(--border-subtle)" }} />

        <button
          onClick={() => getCurrentWindow().minimize().catch(() => {})}
          title="最小化"
          aria-label="最小化窗口"
          className="w-8 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          onClick={() => getCurrentWindow().toggleMaximize().catch(() => {})}
          title={isMaximized ? "还原窗口" : "最大化窗口"}
          aria-label={isMaximized ? "还原窗口" : "最大化窗口"}
          className="w-8 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          {isMaximized ? (
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <button
          onClick={() => getCurrentWindow().close().catch(() => {})}
          title="关闭"
          aria-label="关闭应用"
          className="w-8 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-rose-500 hover:text-white"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};

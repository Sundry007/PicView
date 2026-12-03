import React, { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Aperture,
  Check,
  FolderOpen,
  Keyboard,
  Maximize2,
  Minimize2,
  Minus,
  Mouse,
  Palette,
  ShieldCheck,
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
  showMatrixBackdrop: boolean;
  showPixelPets: boolean;
  defaultAppRegistered: boolean;
  wheelBehavior: WheelBehavior | null;
  onSelectTheme: (theme: ThemeMode) => void;
  onToggleMatrix: () => void;
  onTogglePixelPets: () => void;
  onOpenFile: () => void;
  onOpenDefaultApp: () => void;
  onOpenWheelSettings: () => void;
  onOpenShortcuts: () => void;
  onResetZoom: () => void;
}

const THEME_OPTIONS: {
  id: ThemeMode;
  name: string;
  desc: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "antigravity",
    name: "Antigravity 暗夜极光",
    desc: "极客炭黑 · 三色极光地平线 · 矩阵微纹",
    swatches: ["#07080a", "#34d399", "#fb923c"],
  },
  {
    id: "dark",
    name: "OLED 紫青暗房",
    desc: "专业精修紫 × 光学青蓝 · 深邃高对比",
    swatches: ["#08090d", "#8b5cf6", "#22d3ee"],
  },
  {
    id: "light",
    name: "浅色工作室",
    desc: "柔和灰白画布 · 日间明亮高可读",
    swatches: ["#edf0f5", "#6d28d9", "#0891b2"],
  },
];

/**
 * 38px Antigravity 风格极简无边框标题栏
 * 特色：左侧目录/文件名面包屑、中央深炭微药丸状态胶囊、右侧三皮肤与氛围微调菜单
 */
export const TitleBar: React.FC<TitleBarProps> = ({
  doc,
  currentIndex,
  totalCount,
  zoomPercent,
  theme,
  showMatrixBackdrop,
  showPixelPets,
  defaultAppRegistered,
  wheelBehavior,
  onSelectTheme,
  onToggleMatrix,
  onTogglePixelPets,
  onOpenFile,
  onOpenDefaultApp,
  onOpenWheelSettings,
  onOpenShortcuts,
  onResetZoom,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [skinMenuOpen, setSkinMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  // 点击外部自动收起皮肤菜单
  useEffect(() => {
    if (!skinMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSkinMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSkinMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [skinMenuOpen]);

  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, [data-no-drag='true']")) return;
    if (e.detail === 2) {
      getCurrentWindow().toggleMaximize().catch(() => {});
    } else {
      getCurrentWindow().startDragging().catch(() => {});
    }
  };

  // 提取末级目录名用于 Antigravity 面包屑展示（如 PicViewDemo / 01_aurora_peaks.jpg）
  const folderName = doc?.dirPath
    ? doc.dirPath.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || ""
    : "";

  const isAg = theme === "antigravity";

  return (
    <header
      onMouseDown={handleDragMouseDown}
      className="h-[38px] shrink-0 flex items-center justify-between px-3 select-none border-b z-30 relative"
      style={{
        background: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* 左侧品牌徽标、打开按钮与 Antigravity 面包屑路径 */}
      <div className="flex items-center gap-2 min-w-0 max-w-[36%]">
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="w-[21px] h-[21px] rounded-[6px] flex items-center justify-center"
            style={
              isAg
                ? {
                    background: "rgba(255,255,255,0.08)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    color: "#f4f4f6",
                  }
                : {
                    background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 52%, #0891b2 100%)",
                    color: "#ffffff",
                  }
            }
          >
            <Aperture className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <span className="font-semibold tracking-tight text-[12.5px]">PicView</span>
        </div>

        <button
          onClick={onOpenFile}
          title="打开图片 (Ctrl+O)"
          aria-label="打开图片"
          className="h-6 px-2 rounded-md flex items-center gap-1 text-[11.5px] font-medium interactive-item shrink-0"
          style={{ color: "var(--text-secondary)" }}
        >
          <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>打开</span>
        </button>

        {doc && (
          <div className="hidden md:flex items-center gap-1.5 min-w-0 text-[12px] pl-1 border-l" style={{ borderColor: "var(--border-subtle)" }}>
            {folderName && (
              <>
                <span className="truncate max-w-[110px]" style={{ color: "var(--text-muted)" }}>
                  {folderName}
                </span>
                <span style={{ color: "var(--text-muted)", opacity: 0.6 }}>/</span>
              </>
            )}
            <span
              className="truncate font-medium"
              title={doc.path}
              style={{ color: "var(--text-primary)" }}
            >
              {doc.fileName}
            </span>
            {doc.isDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ background: "var(--warning)" }}
                title="有未保存的编辑修改"
              />
            )}
          </div>
        )}
      </div>

      {/* 中央 Antigravity 标志性深炭状态微药丸胶囊 */}
      <div className="flex items-center justify-center min-w-0 px-2">
        {doc ? (
          <div className="ag-status-pill h-[26px] px-2.5 rounded-full flex items-center gap-2 text-[11.5px] max-w-full">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                background: doc.isDirty ? "var(--warning)" : "var(--success)",
                boxShadow: doc.isDirty
                  ? "0 0 8px rgba(251, 191, 36, 0.7)"
                  : "0 0 8px rgba(52, 211, 153, 0.75)",
              }}
              aria-hidden="true"
            />
            <span
              className="md:hidden truncate max-w-[140px] font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {doc.fileName}
            </span>
            <span
              className="font-mono font-semibold text-[10.5px] uppercase tracking-wider shrink-0"
              style={{ color: "var(--accent)" }}
            >
              {doc.formatLabel}
            </span>
            <span className="text-[11px] font-mono tabular-nums shrink-0" style={{ color: "var(--text-secondary)" }}>
              {doc.width}×{doc.height}
            </span>
            <span className="hidden lg:inline text-[11px] tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
              {formatBytes(doc.fileSize)}
            </span>
            {totalCount > 1 && (
              <span
                className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.2 rounded-full shrink-0"
                style={{
                  background: "var(--bg-hover)",
                  color: "var(--text-secondary)",
                }}
              >
                {currentIndex + 1}/{totalCount}
              </span>
            )}
            <button
              onClick={onResetZoom}
              title="点击切换适应窗口 / 100% 原始尺寸"
              aria-label={`当前缩放 ${Math.round(zoomPercent)}%，点击切换 100% 或适应窗口`}
              className="text-[11px] font-mono font-semibold tabular-nums px-1.5 rounded-full interactive-item shrink-0"
              style={{ color: "var(--text-primary)" }}
            >
              {Math.round(zoomPercent)}%
            </button>
          </div>
        ) : (
          <div className="ag-status-pill h-[25px] px-3 rounded-full flex items-center gap-2 text-[11px]">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: "var(--success)",
                boxShadow: "0 0 6px rgba(52, 211, 153, 0.7)",
              }}
              aria-hidden="true"
            />
            <span style={{ color: "var(--text-secondary)" }}>
              拖入图片或文件夹 · Rust 低内存暗房引擎就绪
            </span>
          </div>
        )}
      </div>

      {/* 右侧极克制工具微按钮 + 皮肤切换菜单 + 原生风格窗口控制 */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          onClick={onOpenWheelSettings}
          title="切换鼠标滚轮行为（缩放 / 切换上下张）"
          aria-label="鼠标滚轮行为设置"
          className="h-7 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <Mouse className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden xl:inline whitespace-nowrap">
            {wheelBehavior === "navigate"
              ? "滚轮: 切图"
              : wheelBehavior === "zoom"
              ? "滚轮: 缩放"
              : "滚轮"}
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
            style={{ color: defaultAppRegistered ? "var(--success)" : "var(--text-secondary)" }}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="hidden xl:inline whitespace-nowrap">默认应用</span>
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

        {/* 三皮肤外观切换弹出菜单 */}
        <div ref={menuRef} data-no-drag="true" className="relative mr-1">
          <button
            onClick={() => setSkinMenuOpen((v) => !v)}
            title="切换外观皮肤（Antigravity 暗夜极光 / OLED 暗房 / 浅色工作室）"
            aria-label="切换外观皮肤"
            aria-expanded={skinMenuOpen}
            className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
            style={{
              color: skinMenuOpen ? "var(--text-primary)" : "var(--text-secondary)",
              background: skinMenuOpen ? "var(--bg-active)" : undefined,
            }}
          >
            <Palette className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {skinMenuOpen && (
            <div
              role="menu"
              aria-label="选择外观皮肤"
              className="absolute right-0 top-9 w-[264px] rounded-2xl glass-modal p-2 z-50 animate-modal-in space-y-1"
            >
              <div
                className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                界面皮肤主题
              </div>
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => onSelectTheme(opt.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                      !active ? "interactive-item" : ""
                    }`}
                    style={
                      active
                        ? {
                            background: "var(--bg-active)",
                            boxShadow: "inset 0 0 0 1px var(--border-accent)",
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center -space-x-1 shrink-0">
                      {opt.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ background: hex }}
                        />
                      ))}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{opt.name}</div>
                      <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                        {opt.desc}
                      </div>
                    </div>
                    {active && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}

              {/* Antigravity 专属氛围微调项 */}
              {theme === "antigravity" && (
                <div
                  className="mt-1 pt-2 px-2 pb-1 border-t space-y-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <label className="flex items-center justify-between text-[11.5px] py-0.5 cursor-pointer select-none">
                    <span style={{ color: "var(--text-secondary)" }}>边缘矩阵微暗纹</span>
                    <input
                      type="checkbox"
                      checked={showMatrixBackdrop}
                      onChange={onToggleMatrix}
                      className="accent-emerald-400 rounded cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-[11.5px] py-0.5 cursor-pointer select-none">
                    <span style={{ color: "var(--text-secondary)" }}>底部像素小精灵</span>
                    <input
                      type="checkbox"
                      checked={showPixelPets}
                      onChange={onTogglePixelPets}
                      className="accent-emerald-400 rounded cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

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

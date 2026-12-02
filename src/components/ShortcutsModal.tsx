import React, { useEffect, useRef } from "react";
import { Keyboard, X } from "lucide-react";

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; desc: string }[];
}[] = [
  {
    title: "浏览与视图",
    items: [
      { keys: ["Ctrl", "O"], desc: "打开图片文件" },
      { keys: ["←", "→"], desc: "上一张 / 下一张" },
      { keys: ["+", "-"], desc: "放大 / 缩小画布" },
      { keys: ["0", "1"], desc: "适应窗口 / 100% 原始尺寸" },
      { keys: ["双击"], desc: "快速切换适应窗口与 1:1" },
      { keys: ["T"], desc: "显示 / 隐藏胶片缩略图带" },
      { keys: ["F11"], desc: "进入 / 退出沉浸全屏" },
    ],
  },
  {
    title: "精修与导出",
    items: [
      { keys: ["L", "R"], desc: "逆时针 / 顺时针旋转 90°" },
      { keys: ["H", "V"], desc: "水平 / 垂直镜像翻转" },
      { keys: ["C"], desc: "打开画布裁剪与自由校准" },
      { keys: ["U"], desc: "打开双引擎图片变高清" },
      { keys: ["I"], desc: "查看 EXIF 与 RGB 直方图" },
      { keys: ["Ctrl", "S"], desc: "格式转换与压缩导出" },
      { keys: ["Ctrl", "Z / Y"], desc: "撤销 / 重做编辑" },
    ],
  },
  {
    title: "鼠标滚轮与辅助",
    items: [
      { keys: ["Ctrl", "滚轮"], desc: "以光标为中心平滑缩放" },
      { keys: ["Shift", "滚轮"], desc: "快速切换上一张 / 下一张" },
      { keys: ["?"], desc: "打开 / 关闭此快捷键面板" },
      { keys: ["Esc"], desc: "关闭弹窗、面板或退出全屏" },
    ],
  },
];

/**
 * 快捷键速查模态面板（支持无障碍 role="dialog"、自动焦点与 Esc 关闭）
 */
export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

  return (
    <div
      onClick={onClose}
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ background: "var(--scrim)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[600px] rounded-2xl glass-modal overflow-hidden animate-modal-in"
      >
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4" style={{ color: "var(--brand)" }} aria-hidden="true" />
            <h2 id="shortcuts-modal-title" className="font-semibold text-[13.5px] m-0">
              快捷键速查
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            onClick={onClose}
            aria-label="关闭快捷键面板"
            className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[72vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group, idx) => (
            <section
              key={group.title}
              className={`rounded-xl p-3.5 surface-card space-y-2 ${
                idx === 2 ? "sm:col-span-2" : ""
              }`}
            >
              <div
                className="text-[11px] font-semibold uppercase tracking-wider pb-1 border-b"
                style={{
                  color: "var(--accent)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {group.title}
              </div>
              <div
                className={
                  idx === 2 ? "grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2" : "space-y-2"
                }
              >
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span style={{ color: "var(--text-secondary)" }}>{item.desc}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd key={k} className="kbd-chip">
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from "react";
import { ArrowLeftRight, Check, Mouse, X, ZoomIn } from "lucide-react";
import type { WheelBehavior } from "../types";

interface WheelModeModalProps {
  isFirstTime: boolean;
  currentMode: WheelBehavior | null;
  onSelect: (mode: WheelBehavior) => void;
  onClose: () => void;
}

/**
 * 鼠标滚轮行为偏好选择弹窗
 * 首次在画布滚动鼠标滚轮时自动询问并持久化记住；完整无障碍 dialog 语义与自动聚焦
 */
export const WheelModeModal: React.FC<WheelModeModalProps> = ({
  isFirstTime,
  currentMode,
  onSelect,
  onClose,
}) => {
  const firstOptionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstOptionRef.current?.focus();
  }, []);

  const options: {
    id: WheelBehavior;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    title: string;
    subtitle: string;
    hint: string;
  }[] = [
    {
      id: "zoom",
      icon: ZoomIn,
      title: "放大 / 缩小图片",
      subtitle: "以鼠标光标为中心无极平滑缩放细节",
      hint: "按住 Shift + 滚轮 或方向键 ← / → 切换图片",
    },
    {
      id: "navigate",
      icon: ArrowLeftRight,
      title: "切换上一张 / 下一张",
      subtitle: "向上滚动看上一张，向下滚动看下一张",
      hint: "按住 Ctrl + 滚轮 随时放大缩小查看细节",
    },
  ];

  return (
    <div
      onClick={onClose}
      role="presentation"
      className="fixed inset-0 z-50 backdrop-blur-sm flex items-center justify-center p-4"
      style={{ background: "var(--scrim)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wheel-mode-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[448px] rounded-2xl glass-modal overflow-hidden animate-modal-in"
      >
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Mouse className="w-4 h-4" style={{ color: "var(--accent)" }} strokeWidth={1.85} aria-hidden="true" />
            <h2 id="wheel-mode-modal-title" className="font-semibold text-[13.5px] m-0">
              {isFirstTime ? "选择你的鼠标滚轮习惯" : "鼠标滚轮行为设置"}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭滚轮设置弹窗"
            className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isFirstTime
              ? "检测到你首次使用鼠标滚轮浏览图片。请选择最顺手的滚轮作用（选择后将自动记住，之后也可随时在顶部标题栏修改）："
              : "选择在主画布滚动鼠标滚轮时的默认操作："}
          </p>

          <div className="space-y-2.5">
            {options.map(({ id, icon: Icon, title, subtitle, hint }, idx) => {
              const selected = currentMode === id;
              return (
                <button
                  key={id}
                  ref={idx === 0 ? firstOptionRef : undefined}
                  onClick={() => onSelect(id)}
                  aria-pressed={selected}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                    !selected ? "interactive-item" : ""
                  }`}
                  style={
                    selected
                      ? {
                          background: "var(--bg-active)",
                          borderColor: "var(--border-accent)",
                          boxShadow: "inset 0 0 0 1px var(--border-accent)",
                        }
                      : {
                          background: "var(--bg-canvas)",
                          borderColor: "var(--border-strong)",
                        }
                  }
                >
                  <div
                    className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center"
                    style={
                      selected
                        ? {
                            background: "linear-gradient(135deg, #7c3aed, #0891b2)",
                            color: "#ffffff",
                          }
                        : {
                            background: "var(--bg-accent-soft)",
                            color: "var(--accent)",
                          }
                    }
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">{title}</span>
                      {selected && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold"
                          style={{ color: "var(--brand)" }}
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                          当前使用
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11.5px] mt-0.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {subtitle}
                    </div>
                    <div
                      className="text-[10.5px] mt-1.5 px-2 py-0.5 rounded-md inline-block surface-card"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

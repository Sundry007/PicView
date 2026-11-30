import React from "react";
import { ArrowLeftRight, Check, Mouse, X, ZoomIn } from "lucide-react";
import type { WheelBehavior } from "../types";

interface WheelModeModalProps {
  /** 是否为首次使用滚轮触发的引导询问 */
  isFirstTime: boolean;
  currentMode: WheelBehavior | null;
  onSelect: (mode: WheelBehavior) => void;
  onClose: () => void;
}

/**
 * 鼠标滚轮行为偏好选择弹窗
 * 首次在画布滚动鼠标滚轮时自动询问，记住用户选择；后续也可通过标题栏按钮随时更改
 */
export const WheelModeModal: React.FC<WheelModeModalProps> = ({
  isFirstTime,
  currentMode,
  onSelect,
  onClose,
}) => {
  const options: {
    id: WheelBehavior;
    icon: React.FC<{ className?: string }>;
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
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-2xl glass-surface border overflow-hidden"
        style={{ borderColor: "var(--border-strong)" }}
      >
        {/* 头部 */}
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Mouse className="w-4 h-4 text-sky-400" />
            <span className="font-semibold text-[13.5px]">
              {isFirstTime ? "选择你的鼠标滚轮习惯" : "鼠标滚轮行为设置"}
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isFirstTime
              ? "检测到你首次使用鼠标滚轮浏览图片。请选择最顺手的滚轮作用（选择后将自动记住，之后也可随时在顶部标题栏修改）："
              : "选择在主画布滚动鼠标滚轮时的默认操作："}
          </p>

          <div className="space-y-2.5">
            {options.map(({ id, icon: Icon, title, subtitle, hint }) => {
              const selected = currentMode === id;
              return (
                <button
                  key={id}
                  onClick={() => onSelect(id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 group ${
                    selected
                      ? "bg-sky-500/15 border-sky-400/60 ring-1 ring-sky-400/30"
                      : "hover:bg-white/8 hover:border-sky-400/40"
                  }`}
                  style={{
                    borderColor: selected ? undefined : "var(--border-strong)",
                    background: selected ? undefined : "var(--bg-canvas)",
                  }}
                >
                  <div
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                      selected
                        ? "bg-sky-500 text-white shadow"
                        : "bg-sky-500/12 text-sky-400 group-hover:bg-sky-500/20"
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">{title}</span>
                      {selected && (
                        <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-sky-400">
                          <Check className="w-3 h-3" />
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
                      className="text-[10.5px] mt-1.5 px-2 py-0.5 rounded-md inline-block"
                      style={{
                        background: "var(--bg-hover)",
                        color: "var(--text-muted)",
                      }}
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

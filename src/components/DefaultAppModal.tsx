import React from "react";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { FileAssocStatus } from "../types";

interface DefaultAppModalProps {
  status: FileAssocStatus | null;
  busy: boolean;
  onRegisterAndOpenSettings: () => void;
  onRegisterOnly: () => void;
  onUnregister: () => void;
  onClose: () => void;
}

/**
 * Windows 默认看图程序与文件格式关联管理弹窗
 * 遵循 Windows 10/11 官方 RegisteredApplications 规范，支持一键直达系统默认应用页
 */
export const DefaultAppModal: React.FC<DefaultAppModalProps> = ({
  status,
  busy,
  onRegisterAndOpenSettings,
  onRegisterOnly,
  onUnregister,
  onClose,
}) => {
  const registered = status?.registered ?? false;
  const exts = status?.extensions ?? [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".avif",
    ".gif",
    ".bmp",
    ".ico",
    ".tif",
    ".tiff",
    ".tga",
    ".qoi",
    ".hdr",
    ".exr",
    ".svg",
    ".psd",
    ".pnm",
    ".ppm",
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl glass-surface border overflow-hidden"
        style={{ borderColor: "var(--border-strong)" }}
      >
        {/* 头部 */}
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <span className="font-semibold text-[13.5px]">默认看图程序与格式关联</span>
          </div>
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* 当前注册状态卡片 */}
          <div
            className="rounded-xl p-3.5 border space-y-1.5"
            style={{
              background: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">系统关联状态</span>
              {registered ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  已注册到 Windows 默认应用
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-400">
                  尚未注册关联
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              注册后，Windows 右键「打开方式」与「设置 → 默认应用 → PicView」将完整列出以下{" "}
              <strong className="text-sky-400">{exts.length}</strong> 种图片格式，你可按需一键设为默认。
            </p>
          </div>

          {/* 18 种支持格式徽章 */}
          <div className="space-y-2">
            <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              支持设为默认的图像格式
            </div>
            <div className="flex flex-wrap gap-1.5">
              {exts.map((ext) => (
                <span
                  key={ext}
                  className="px-2 py-0.5 rounded-md text-[10.5px] font-mono uppercase tracking-wide border"
                  style={{
                    background: "var(--bg-hover)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {ext.replace(/^\./, "")}
                </span>
              ))}
            </div>
          </div>

          {/* 主动作按钮 */}
          <div className="space-y-2 pt-1">
            <button
              onClick={onRegisterAndOpenSettings}
              disabled={busy}
              className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-50 shadow-md cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>注册关联并打开 Windows「默认应用」设置</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onRegisterOnly}
                disabled={busy}
                className="py-2 rounded-xl text-xs font-medium border hover:bg-white/10 disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <Link2 className="w-3.5 h-3.5 text-sky-400" />
                <span>仅刷新格式注册</span>
              </button>

              <button
                onClick={onUnregister}
                disabled={busy || !registered}
                className="py-2 rounded-xl text-xs font-medium border hover:bg-rose-500/12 hover:text-rose-400 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清除本机关联</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

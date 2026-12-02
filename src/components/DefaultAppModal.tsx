import React, { useEffect, useRef } from "react";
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
 * 完整无障碍 dialog 语义 + 自动聚焦 + 双主题语义对比度适配
 */
export const DefaultAppModal: React.FC<DefaultAppModalProps> = ({
  status,
  busy,
  onRegisterAndOpenSettings,
  onRegisterOnly,
  onUnregister,
  onClose,
}) => {
  const primaryBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primaryBtnRef.current?.focus();
  }, []);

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
      role="presentation"
      className="fixed inset-0 z-50 backdrop-blur-sm flex items-center justify-center p-4"
      style={{ background: "var(--scrim)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="default-app-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl glass-modal overflow-hidden animate-modal-in"
      >
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" style={{ color: "var(--brand)" }} strokeWidth={1.85} aria-hidden="true" />
            <h2 id="default-app-modal-title" className="font-semibold text-[13.5px] m-0">
              默认看图程序与格式关联
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭默认应用弹窗"
            className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div
            className="rounded-xl p-3.5 border space-y-1.5"
            style={{
              background: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">系统关联状态</span>
              {registered ? (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background: "var(--success-soft)", color: "var(--success)" }}
                >
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  已注册到 Windows 默认应用
                </span>
              ) : (
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background: "var(--warning-soft)", color: "var(--warning)" }}
                >
                  尚未注册关联
                </span>
              )}
            </div>
            <p className="text-[11.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              注册后，Windows 右键「打开方式」与「设置 → 默认应用 → PicView」将完整列出以下{" "}
              <strong style={{ color: "var(--accent)" }}>{exts.length}</strong> 种图片格式，你可按需一键设为默认。
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              支持设为默认的图像格式
            </div>
            <div className="flex flex-wrap gap-1.5">
              {exts.map((ext) => (
                <span
                  key={ext}
                  className="px-2 py-0.5 rounded-md text-[10.5px] font-mono uppercase tracking-wide surface-card"
                  style={{ color: "var(--text-primary)" }}
                >
                  {ext.replace(/^\./, "")}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <button
              ref={primaryBtnRef}
              onClick={onRegisterAndOpenSettings}
              disabled={busy}
              className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>注册关联并打开 Windows「默认应用」设置</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onRegisterOnly}
                disabled={busy}
                className="py-2 rounded-xl text-xs font-medium btn-secondary flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
                <span>仅刷新格式注册</span>
              </button>

              <button
                onClick={onUnregister}
                disabled={busy || !registered}
                className="py-2 rounded-xl text-xs font-medium btn-secondary flex items-center justify-center gap-1.5"
                style={{ color: registered ? "var(--danger)" : "var(--text-muted)" }}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>清除本机关联</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

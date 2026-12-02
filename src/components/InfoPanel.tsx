import React from "react";
import { Camera, FolderSearch, Image as ImageIcon, X } from "lucide-react";
import type { ImageDocument, ImageExifInfo } from "../types";
import { formatBytes, formatTimestamp } from "../api/tauri";

interface InfoPanelProps {
  doc: ImageDocument;
  info: ImageExifInfo | null;
  loading: boolean;
  onRevealInExplorer: () => void;
  onClose: () => void;
}

/** 渲染 64 档平滑 RGB + 亮度直方图 */
const HistogramChart: React.FC<{ info: ImageExifInfo }> = ({ info }) => {
  const buildPath = (bins: number[]) => {
    if (!bins.length) return "";
    const w = 260;
    const h = 78;
    const step = w / Math.max(1, bins.length - 1);
    const pts = bins.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / 100) * (h - 6)).toFixed(1)}`);
    return `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;
  };

  return (
    <div
      className="rounded-xl p-3 border"
      style={{
        background: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
          RGB 色彩直方图
        </span>
        <div className="flex items-center gap-2 text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
          <span className="flex items-center gap-1">
            <i className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block" />R
          </span>
          <span className="flex items-center gap-1">
            <i className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />G
          </span>
          <span className="flex items-center gap-1">
            <i className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />B
          </span>
        </div>
      </div>
      <svg
        viewBox="0 0 260 78"
        role="img"
        aria-label="当前图像 RGB 三通道与亮度色彩分布直方图"
        className="w-full h-[78px] overflow-visible"
      >
        <path d={buildPath(info.rHistogram)} fill="rgba(244, 63, 94, 0.28)" stroke="rgba(251, 113, 133, 0.72)" strokeWidth="1" />
        <path d={buildPath(info.gHistogram)} fill="rgba(16, 185, 129, 0.25)" stroke="rgba(52, 211, 153, 0.72)" strokeWidth="1" />
        <path d={buildPath(info.bHistogram)} fill="rgba(6, 182, 212, 0.26)" stroke="rgba(34, 211, 238, 0.78)" strokeWidth="1" />
        <path d={buildPath(info.lumaHistogram)} fill="rgba(139, 92, 246, 0.14)" stroke="rgba(167, 139, 250, 0.55)" strokeWidth="1" />
      </svg>
    </div>
  );
};

const InfoRow: React.FC<{ label: string; value?: string }> = ({ label, value }) => {
  if (!value) return null;
  return (
    <div
      className="flex items-start justify-between gap-3 py-1.5 border-b last:border-b-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span className="text-[11.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
        {label}
      </span>
      <span
        className="text-[11.5px] text-right break-all font-medium"
        style={{ color: "var(--text-primary)" }}
      >
        {value}
      </span>
    </div>
  );
};

export const InfoPanel: React.FC<InfoPanelProps> = ({
  doc,
  info,
  loading,
  onRevealInExplorer,
  onClose,
}) => {
  const mp = ((doc.width * doc.height) / 1_000_000).toFixed(2);
  const hasExif =
    info &&
    (info.cameraMake ||
      info.cameraModel ||
      info.lensModel ||
      info.focalLength ||
      info.aperture ||
      info.exposureTime ||
      info.iso ||
      info.dateTaken);

  return (
    <aside
      aria-label="图像属性与 EXIF 信息"
      className="w-[316px] shrink-0 glass-panel flex flex-col h-full z-20 animate-panel-in"
    >
      <div
        className="h-11 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 font-semibold text-xs">
          <ImageIcon className="w-4 h-4" style={{ color: "var(--accent)" }} strokeWidth={1.8} aria-hidden="true" />
          <span>图像属性与 EXIF</span>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭属性面板"
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            正在并行解析图像直方图与元数据…
          </div>
        ) : (
          info && info.lumaHistogram.length > 0 && <HistogramChart info={info} />
        )}

        <section className="rounded-xl p-3.5 surface-card">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            基本信息
          </div>
          <InfoRow label="文件名" value={doc.fileName} />
          <InfoRow
            label="格式"
            value={`${doc.formatLabel}${doc.isAnimated ? " (动图)" : ""}${doc.isVector ? " (矢量)" : ""}`}
          />
          <InfoRow label="尺寸" value={`${doc.width} × ${doc.height} px (${mp} MP)`} />
          <InfoRow label="文件大小" value={formatBytes(doc.fileSize)} />
          <InfoRow label="透明通道" value={doc.hasAlpha ? "支持 Alpha 透明" : "无"} />
          <InfoRow label="色彩空间" value={info?.colorSpace} />
          <InfoRow label="修改时间" value={formatTimestamp(doc.modifiedMs)} />
        </section>

        {hasExif && info && (
          <section className="rounded-xl p-3.5 surface-card">
            <div
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider mb-2"
              style={{ color: "var(--text-secondary)" }}
            >
              <Camera className="w-3.5 h-3.5" style={{ color: "var(--brand)" }} aria-hidden="true" />
              <span>相机 EXIF 参数</span>
            </div>
            <InfoRow label="相机品牌" value={info.cameraMake} />
            <InfoRow label="相机型号" value={info.cameraModel} />
            <InfoRow label="镜头" value={info.lensModel} />
            <InfoRow label="焦距" value={info.focalLength} />
            <InfoRow label="光圈" value={info.aperture} />
            <InfoRow label="快门速度" value={info.exposureTime} />
            <InfoRow label="ISO" value={info.iso} />
            <InfoRow label="拍摄时间" value={info.dateTaken} />
            <InfoRow label="后期软件" value={info.software} />
          </section>
        )}

        <section className="space-y-2">
          <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            文件路径
          </div>
          <div
            className="text-[11px] font-mono p-2.5 rounded-xl break-all border select-text"
            style={{
              background: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {doc.path}
          </div>
          <button
            onClick={onRevealInExplorer}
            className="w-full py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 btn-secondary"
          >
            <FolderSearch className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
            <span>在资源管理器中定位文件</span>
          </button>
        </section>
      </div>
    </aside>
  );
};

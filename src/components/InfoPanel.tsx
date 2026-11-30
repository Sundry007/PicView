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
    const h = 76;
    const step = w / Math.max(1, bins.length - 1);
    const pts = bins.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / 100) * (h - 6)).toFixed(1)}`);
    return `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;
  };

  return (
    <div
      className="rounded-xl p-2.5 border"
      style={{
        background: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
          RGB 色彩直方图
        </span>
        <div className="flex items-center gap-1.5 text-[10px]" style={{ color: "var(--text-muted)" }}>
          <span className="flex items-center gap-0.5"><i className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block" />R</span>
          <span className="flex items-center gap-0.5"><i className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />G</span>
          <span className="flex items-center gap-0.5"><i className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" />B</span>
        </div>
      </div>
      <svg viewBox="0 0 260 76" className="w-full h-[76px] overflow-visible">
        <path d={buildPath(info.rHistogram)} fill="rgba(244, 63, 94, 0.28)" stroke="rgba(251, 113, 133, 0.65)" strokeWidth="1" />
        <path d={buildPath(info.gHistogram)} fill="rgba(16, 185, 129, 0.25)" stroke="rgba(52, 211, 153, 0.65)" strokeWidth="1" />
        <path d={buildPath(info.bHistogram)} fill="rgba(56, 189, 248, 0.25)" stroke="rgba(125, 211, 252, 0.7)" strokeWidth="1" />
        <path d={buildPath(info.lumaHistogram)} fill="rgba(248, 250, 252, 0.14)" stroke="rgba(248, 250, 252, 0.5)" strokeWidth="1" />
      </svg>
    </div>
  );
};

const InfoRow: React.FC<{ label: string; value?: string }> = ({ label, value }) => {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b last:border-b-0" style={{ borderColor: "var(--border-subtle)" }}>
      <span className="text-[11.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
        {label}
      </span>
      <span className="text-[11.5px] text-right break-all font-medium" style={{ color: "var(--text-primary)" }}>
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
    <aside className="w-[310px] shrink-0 glass-panel flex flex-col h-full z-20">
      <div className="h-11 px-4 flex items-center justify-between border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-2 font-medium text-xs">
          <ImageIcon className="w-4 h-4 text-sky-400" />
          <span>图像属性与 EXIF</span>
        </div>
        <button onClick={onClose} className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            正在解析图像直方图与元数据…
          </div>
        ) : (
          info && info.lumaHistogram.length > 0 && <HistogramChart info={info} />
        )}

        {/* 基础文件信息 */}
        <section className="rounded-xl p-3 border" style={{ borderColor: "var(--border-subtle)", background: "var(--bg-hover)" }}>
          <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
            基本信息
          </div>
          <InfoRow label="文件名" value={doc.fileName} />
          <InfoRow label="格式" value={`${doc.formatLabel}${doc.isAnimated ? " (动图)" : ""}${doc.isVector ? " (矢量)" : ""}`} />
          <InfoRow label="尺寸" value={`${doc.width} × ${doc.height} px (${mp} MP)`} />
          <InfoRow label="文件大小" value={formatBytes(doc.fileSize)} />
          <InfoRow label="透明通道" value={doc.hasAlpha ? "支持 Alpha 透明" : "无"} />
          <InfoRow label="色彩空间" value={info?.colorSpace} />
          <InfoRow label="修改时间" value={formatTimestamp(doc.modifiedMs)} />
        </section>

        {/* EXIF 拍摄参数 */}
        {hasExif && info && (
          <section className="rounded-xl p-3 border" style={{ borderColor: "var(--border-subtle)", background: "var(--bg-hover)" }}>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
              <Camera className="w-3.5 h-3.5 text-sky-400" />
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

        {/* 文件所在位置 */}
        <section className="space-y-2">
          <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            文件路径
          </div>
          <div
            className="text-[11px] p-2.5 rounded-xl break-all border select-text"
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
            className="w-full py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer hover:bg-white/10"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <FolderSearch className="w-3.5 h-3.5 text-sky-400" />
            <span>在资源管理器中定位文件</span>
          </button>
        </section>
      </div>
    </aside>
  );
};

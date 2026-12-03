import React, { memo, useEffect, useRef } from "react";
import type { FolderItem } from "../types";
import { getThumbnailUrl } from "../api/tauri";

interface FilmstripProps {
  items: FolderItem[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

interface ThumbCardProps {
  item: FolderItem;
  isActive: boolean;
  onSelect: (index: number) => void;
}

/** 单个胶片缩略图项：使用 React.memo 隔绝画布高频缩放/拖拽触发的无谓重渲染 */
const FilmstripThumb = memo<ThumbCardProps>(({ item, isActive, onSelect }) => (
  <button
    data-thumb-index={item.index}
    onClick={() => onSelect(item.index)}
    title={item.fileName}
    aria-label={`查看第 ${item.index + 1} 张图片：${item.fileName}`}
    aria-current={isActive ? "true" : undefined}
    className={`relative shrink-0 w-[68px] h-[54px] rounded-xl overflow-hidden transition-all cursor-pointer border ${
      isActive ? "opacity-100" : "opacity-65 hover:opacity-100"
    }`}
    style={{
      background: "var(--bg-canvas)",
      borderColor: isActive ? "var(--accent)" : "var(--border-subtle)",
      boxShadow: isActive
        ? "0 0 0 1.5px var(--accent), 0 6px 18px -6px rgba(16, 185, 129, 0.45)"
        : "none",
    }}
  >
    <img
      src={getThumbnailUrl(item.path)}
      alt={item.fileName}
      loading="lazy"
      decoding="async"
      className="w-full h-full object-cover"
    />
    <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/72 text-[9px] font-mono text-white/90 uppercase leading-tight">
      {item.extension}
    </span>
  </button>
));

FilmstripThumb.displayName = "FilmstripThumb";

/**
 * 底部低内存窗口化胶片缩略图带
 * 仅请求 Rust 140px 小图流 + 仅挂载当前索引附近 80 张切片（大文件夹零内存压力）
 */
export const Filmstrip: React.FC<FilmstripProps> = ({
  items,
  currentIndex,
  onSelect,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const windowHalf = 40;
  const start = Math.max(0, currentIndex - windowHalf);
  const end = Math.min(items.length, currentIndex + windowHalf + 1);
  const visibleItems = items.slice(start, end);

  useEffect(() => {
    const activeEl = scrollRef.current?.querySelector<HTMLElement>(
      `[data-thumb-index="${currentIndex}"]`
    );
    activeEl?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [currentIndex]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!scrollRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      scrollRef.current.scrollLeft += e.deltaY * 1.3;
    }
  };

  if (items.length <= 1) return null;

  return (
    <div
      role="region"
      aria-label="当前文件夹图片缩略图列表"
      className="h-[80px] shrink-0 border-t px-3 flex items-center gap-3 z-20"
      style={{
        background: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        className="flex items-center gap-2 overflow-x-auto w-full py-1.5 px-0.5"
      >
        {visibleItems.map((item) => (
          <FilmstripThumb
            key={item.path}
            item={item}
            isActive={item.index === currentIndex}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
};

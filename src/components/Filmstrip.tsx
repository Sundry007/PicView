import React, { useEffect, useRef } from "react";
import type { FolderItem } from "../types";
import { getThumbnailUrl } from "../api/tauri";

interface FilmstripProps {
  items: FolderItem[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

/**
 * 底部低内存懒加载胶片缩略图带
 * 仅请求 Rust 140px 小图流 + 仅渲染当前图附近窗口切片（大文件夹零内存压力）
 */
export const Filmstrip: React.FC<FilmstripProps> = ({
  items,
  currentIndex,
  onSelect,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // 为超大规模文件夹（如上千张照片）做窗口化渲染，最多同时挂载 80 个缩略图 DOM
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
      className="h-[82px] shrink-0 border-t px-3 flex items-center z-20"
      style={{
        background: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        className="flex items-center gap-2 overflow-x-auto w-full py-1.5"
      >
        {visibleItems.map((item) => {
          const isActive = item.index === currentIndex;
          return (
            <button
              key={item.path}
              data-thumb-index={item.index}
              onClick={() => onSelect(item.index)}
              title={item.fileName}
              className={`relative shrink-0 w-16 h-14 rounded-lg overflow-hidden transition-all cursor-pointer border ${
                isActive
                  ? "ring-2 ring-sky-400 border-sky-400 scale-[1.04]"
                  : "border-white/10 opacity-70 hover:opacity-100"
              }`}
              style={{ background: "var(--bg-canvas)" }}
            >
              <img
                src={getThumbnailUrl(item.path)}
                alt={item.fileName}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/65 text-[9px] text-white/85 uppercase">
                {item.extension}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

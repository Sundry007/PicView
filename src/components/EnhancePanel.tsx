import React, { useState } from "react";
import {
  AlertTriangle,
  Cpu,
  DownloadCloud,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import type { AiEngineStatus, FastEnhanceParams, ImageDocument } from "../types";

interface EnhancePanelProps {
  doc: ImageDocument;
  aiStatus: AiEngineStatus | null;
  onRunFastEnhance: (params: FastEnhanceParams) => void;
  onRunAiUpscale: (modelId: string, scale: 2 | 4) => void;
  onDownloadAiEngine: () => void;
  onClose: () => void;
}

const FAST_PRESETS: { label: string; params: FastEnhanceParams }[] = [
  {
    label: "自然高清 2x",
    params: { scale: 2, sharpness: 48, denoise: 22, clarity: 24 },
  },
  {
    label: "文字/截图锐利",
    params: { scale: 2, sharpness: 72, denoise: 10, clarity: 35 },
  },
  {
    label: "原尺寸提清",
    params: { scale: 1, sharpness: 45, denoise: 18, clarity: 28 },
  },
];

/**
 * 双引擎图片变高清工作台（Editor Violet × Filter Cyan 语义视觉）
 */
export const EnhancePanel: React.FC<EnhancePanelProps> = ({
  doc,
  aiStatus,
  onRunFastEnhance,
  onRunAiUpscale,
  onDownloadAiEngine,
  onClose,
}) => {
  const [mode, setMode] = useState<"ai" | "fast">(
    aiStatus?.available ? "ai" : "fast"
  );

  const availableModels = aiStatus?.models.filter((m) => m.available) ?? [];
  const [selectedModel, setSelectedModel] = useState<string>(
    availableModels[0]?.id ?? "realesrgan-x4plus"
  );
  const [aiScale, setAiScale] = useState<2 | 4>(2);

  const [fastParams, setFastParams] = useState<FastEnhanceParams>({
    scale: 2,
    sharpness: 50,
    denoise: 20,
    clarity: 25,
  });

  const targetScale = mode === "ai" ? aiScale : fastParams.scale;
  const outW = doc.width * targetScale;
  const outH = doc.height * targetScale;
  const isHugeOutput = outW * outH > 64_000_000;

  return (
    <aside
      aria-label="图片变高清面板"
      className="w-[316px] shrink-0 glass-panel flex flex-col h-full z-20 animate-panel-in"
    >
      <div
        className="h-11 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 font-semibold text-xs">
          <Sparkles className="w-4 h-4" style={{ color: "var(--brand)" }} strokeWidth={1.8} aria-hidden="true" />
          <span>图片变高清</span>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭变高清面板"
          className="w-7 h-7 rounded-lg flex items-center justify-center interactive-item"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 双引擎 Segmented 切换 */}
        <div
          role="tablist"
          aria-label="选择高清增强引擎"
          className="grid grid-cols-2 p-1 rounded-xl border"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
        >
          <button
            role="tab"
            aria-selected={mode === "ai"}
            onClick={() => setMode("ai")}
            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "ai" ? "btn-brand" : "interactive-item"
            }`}
            style={mode === "ai" ? undefined : { color: "var(--text-secondary)" }}
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>AI 超分 (GPU)</span>
          </button>
          <button
            role="tab"
            aria-selected={mode === "fast"}
            onClick={() => setMode("fast")}
            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "fast" ? "btn-brand" : "interactive-item"
            }`}
            style={mode === "fast" ? undefined : { color: "var(--text-secondary)" }}
          >
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>极速清晰化</span>
          </button>
        </div>

        {/* 输出分辨率预估 */}
        <div className="rounded-xl px-3.5 py-2.5 surface-card flex items-center justify-between text-xs">
          <span style={{ color: "var(--text-muted)" }}>目标分辨率</span>
          <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
            {outW} × {outH} px
          </span>
        </div>

        {isHugeOutput && (
          <div
            className="rounded-xl p-2.5 border flex items-start gap-2 text-[11px]"
            style={{
              background: "var(--warning-soft)",
              borderColor: "var(--warning)",
              color: "var(--warning)",
            }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>输出像素超过 6400 万，耗时与内存会显著增加，建议优先使用 2x 倍率。</span>
          </div>
        )}

        {mode === "ai" ? (
          <div className="space-y-4">
            {/* GPU 与引擎状态卡 */}
            <div
              className="rounded-xl p-3 border space-y-1.5"
              style={{ borderColor: "var(--border-subtle)", background: "var(--bg-canvas)" }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="flex items-center gap-1.5 text-[11px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Cpu className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
                  Vulkan GPU 加速
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                  style={
                    aiStatus?.available
                      ? { background: "var(--success-soft)", color: "var(--success)" }
                      : { background: "var(--warning-soft)", color: "var(--warning)" }
                  }
                >
                  {aiStatus?.available ? "已就绪" : "未安装引擎"}
                </span>
              </div>
              <div className="text-[11.5px] font-medium truncate" style={{ color: "var(--text-primary)" }}>
                {aiStatus?.gpuName || "自动检测本地独立显卡"}
              </div>
            </div>

            {!aiStatus?.available ? (
              <div className="space-y-3 text-center py-3">
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  未检测到本地 Real-ESRGAN Vulkan 引擎。一键下载轻量引擎（约 43MB）即可在本地 GPU 离线实现 2x/4x 真 AI 超清重建。
                </p>
                <button
                  onClick={onDownloadAiEngine}
                  className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
                >
                  <DownloadCloud className="w-4 h-4" aria-hidden="true" />
                  <span>一键配置 AI 超分引擎</span>
                </button>
              </div>
            ) : (
              <>
                <section className="space-y-2">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    选择超分模型
                  </div>
                  <div className="space-y-1.5">
                    {aiStatus.models
                      .filter((m) => m.available)
                      .map((m) => {
                        const active = selectedModel === m.id;
                        return (
                          <button
                            key={m.id}
                            onClick={() => {
                              setSelectedModel(m.id);
                              if (!m.supportedScales.includes(aiScale)) {
                                setAiScale(m.recommendedScale);
                              }
                            }}
                            aria-pressed={active}
                            className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              !active ? "interactive-item" : ""
                            }`}
                            style={
                              active
                                ? {
                                    background: "var(--bg-active)",
                                    borderColor: "var(--border-accent)",
                                  }
                                : {
                                    background: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }
                            }
                          >
                            <div className="text-xs font-semibold">{m.name}</div>
                            <div
                              className="text-[10.5px] mt-0.5 leading-snug"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {m.description}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </section>

                <section className="space-y-2">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    超分放大倍率
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([2, 4] as const).map((s) => {
                      const active = aiScale === s;
                      return (
                        <button
                          key={s}
                          onClick={() => setAiScale(s)}
                          aria-pressed={active}
                          className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            !active ? "interactive-item" : ""
                          }`}
                          style={
                            active
                              ? {
                                  background: "var(--bg-accent-soft)",
                                  color: "var(--accent)",
                                  borderColor: "var(--border-cyan)",
                                }
                              : {
                                  background: "var(--bg-surface)",
                                  color: "var(--text-secondary)",
                                  borderColor: "var(--border-subtle)",
                                }
                          }
                        >
                          {s}x 超清放大
                        </button>
                      );
                    })}
                  </div>
                </section>

                <button
                  onClick={() => onRunAiUpscale(selectedModel, aiScale)}
                  className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>开始 AI 变高清并对比</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5">
              {FAST_PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => setFastParams(p.params)}
                  className="py-1.5 px-1 rounded-lg text-[10.5px] font-medium surface-card interactive-item"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <section className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                分辨率倍率
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 4] as const).map((s) => {
                  const active = fastParams.scale === s;
                  return (
                    <button
                      key={s}
                      onClick={() => setFastParams((prev) => ({ ...prev, scale: s }))}
                      aria-pressed={active}
                      className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        !active ? "interactive-item" : ""
                      }`}
                      style={
                        active
                          ? {
                              background: "var(--bg-accent-soft)",
                              color: "var(--accent)",
                              borderColor: "var(--border-cyan)",
                            }
                          : {
                              background: "var(--bg-surface)",
                              color: "var(--text-secondary)",
                              borderColor: "var(--border-subtle)",
                            }
                      }
                    >
                      {s === 1 ? "1x 原尺寸" : `${s}x 放大`}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3.5">
              {(
                [
                  { key: "sharpness", label: "边缘细节锐化", hint: "自适应限幅防过锐白边" },
                  { key: "denoise", label: "平滑降噪", hint: "抑制暗部与压缩块噪点" },
                  { key: "clarity", label: "微观清晰度", hint: "提升纹理立体与通透感" },
                ] as const
              ).map(({ key, label, hint }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{label}</span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: "var(--accent)" }}
                    >
                      {fastParams[key]}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={label}
                    min={0}
                    max={100}
                    value={fastParams[key]}
                    onChange={(e) =>
                      setFastParams((prev) => ({
                        ...prev,
                        [key]: parseInt(e.target.value, 10),
                      }))
                    }
                    className="studio-slider"
                  />
                  <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {hint}
                  </div>
                </div>
              ))}
            </section>

            <button
              onClick={() => onRunFastEnhance(fastParams)}
              className="w-full py-2.5 rounded-xl text-xs font-semibold btn-brand flex items-center justify-center gap-1.5"
            >
              <Zap className="w-4 h-4" aria-hidden="true" />
              <span>生成高清预览并分屏对比</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

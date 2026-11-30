import React, { useState } from "react";
import {
  Cpu,
  DownloadCloud,
  Sparkles,
  Wand2,
  X,
  Zap,
  AlertTriangle,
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
 * 双引擎图片变高清工作台
 * 模式 1：本地 Real-ESRGAN Vulkan GPU 真 AI 超分辨率
 * 模式 2：纯 Rust SIMD 毫秒级自适应细节清晰化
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

  // AI 超分参数
  const availableModels = aiStatus?.models.filter((m) => m.available) ?? [];
  const [selectedModel, setSelectedModel] = useState<string>(
    availableModels[0]?.id ?? "realesrgan-x4plus"
  );
  const [aiScale, setAiScale] = useState<2 | 4>(2);

  // 极速清晰化参数
  const [fastParams, setFastParams] = useState<FastEnhanceParams>({
    scale: 2,
    sharpness: 50,
    denoise: 20,
    clarity: 25,
  });

  const targetScale = mode === "ai" ? aiScale : fastParams.scale;
  const outW = doc.width * targetScale;
  const outH = doc.height * targetScale;
  const isHugeOutput = outW * outH > 64_000_000; // 超过 6400 万像素时提示

  return (
    <aside className="w-[310px] shrink-0 glass-panel flex flex-col h-full z-20">
      <div className="h-11 px-4 flex items-center justify-between border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-2 font-medium text-xs">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <span>图片变高清</span>
        </div>
        <button onClick={onClose} className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 双引擎模式切换 */}
        <div
          className="grid grid-cols-2 p-1 rounded-xl border"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
        >
          <button
            onClick={() => setMode("ai")}
            className={`py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "ai"
                ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>AI 超分 (GPU)</span>
          </button>
          <button
            onClick={() => setMode("fast")}
            className={`py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "fast"
                ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>极速清晰化</span>
          </button>
        </div>

        {/* 输出分辨率预估 */}
        <div
          className="rounded-xl px-3 py-2.5 border flex items-center justify-between text-xs"
          style={{ borderColor: "var(--border-subtle)", background: "var(--bg-hover)" }}
        >
          <span style={{ color: "var(--text-muted)" }}>目标分辨率</span>
          <span className="font-mono font-semibold text-sky-400 tabular-nums">
            {outW} × {outH} px
          </span>
        </div>

        {isHugeOutput && (
          <div className="rounded-xl p-2.5 bg-amber-500/12 border border-amber-500/30 flex items-start gap-2 text-[11px] text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>输出像素超过 6400 万，处理耗时与内存会显著增加，建议先改用 2x 倍率。</span>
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
                <span className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  <Cpu className="w-3.5 h-3.5 text-sky-400" />
                  Vulkan GPU 加速
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                    aiStatus?.available
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {aiStatus?.available ? "已就绪" : "未安装引擎"}
                </span>
              </div>
              <div className="text-[11px] truncate" style={{ color: "var(--text-primary)" }}>
                {aiStatus?.gpuName || "自动检测本地显卡"}
              </div>
            </div>

            {!aiStatus?.available ? (
              <div className="space-y-3 text-center py-3">
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  未检测到本地 Real-ESRGAN Vulkan 引擎。一键下载轻量引擎（约 43MB）即可在本地 GPU 离线实现 2x/4x 真 AI 超清重建。
                </p>
                <button
                  onClick={onDownloadAiEngine}
                  className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 shadow cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <DownloadCloud className="w-4 h-4" />
                  <span>一键配置 AI 超分引擎</span>
                </button>
              </div>
            ) : (
              <>
                {/* AI 模型选择 */}
                <section className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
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
                            className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                              active ? "bg-sky-500/15 border-sky-400/50" : "hover:bg-white/8"
                            }`}
                            style={{ borderColor: active ? undefined : "var(--border-subtle)" }}
                          >
                            <div className="text-xs font-medium">{m.name}</div>
                            <div className="text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                              {m.description}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </section>

                {/* 倍率选择 */}
                <section className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                    超分放大倍率
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([2, 4] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setAiScale(s)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          aiScale === s
                            ? "bg-sky-500/20 text-sky-400 border-sky-400/50"
                            : "hover:bg-white/10"
                        }`}
                        style={{
                          borderColor: aiScale === s ? undefined : "var(--border-subtle)",
                        }}
                      >
                        {s}x 超清放大
                      </button>
                    ))}
                  </div>
                </section>

                <button
                  onClick={() => onRunAiUpscale(selectedModel, aiScale)}
                  className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 hover:brightness-110 shadow-lg cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>开始 AI 变高清并对比</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* 极速快捷预设 */}
            <div className="grid grid-cols-3 gap-1.5">
              {FAST_PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => setFastParams(p.params)}
                  className="py-1.5 px-1 rounded-lg text-[10.5px] font-medium hover:bg-white/12 transition-colors cursor-pointer"
                  style={{ background: "var(--bg-hover)", color: "var(--text-secondary)" }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* 放大倍率 */}
            <section className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                分辨率倍率
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 4] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setFastParams((prev) => ({ ...prev, scale: s }))}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      fastParams.scale === s
                        ? "bg-sky-500/20 text-sky-400 border-sky-400/50"
                        : "hover:bg-white/10"
                    }`}
                    style={{
                      borderColor: fastParams.scale === s ? undefined : "var(--border-subtle)",
                    }}
                  >
                    {s === 1 ? "1x 原尺寸" : `${s}x 放大`}
                  </button>
                ))}
              </div>
            </section>

            {/* 三参数精调滑块 */}
            <section className="space-y-3.5">
              {(
                [
                  { key: "sharpness", label: "边缘细节锐化", hint: "自适应防过锐白边" },
                  { key: "denoise", label: "平滑降噪", hint: "抑制暗部与压缩噪点" },
                  { key: "clarity", label: "微观清晰度", hint: "提升纹理立体通透感" },
                ] as const
              ).map(({ key, label, hint }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{label}</span>
                    <span className="font-mono text-sky-400 tabular-nums">{fastParams[key]}%</span>
                  </div>
                  <input
                    type="range"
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
                  <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    {hint}
                  </div>
                </div>
              ))}
            </section>

            <button
              onClick={() => onRunFastEnhance(fastParams)}
              className="w-full py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Zap className="w-4 h-4" />
              <span>生成高清预览并分屏对比</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

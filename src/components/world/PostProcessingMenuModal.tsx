import React, { useState } from 'react';
import {
  Aperture,
  ChevronDown,
  ChevronRight,
  Droplets,
  Film,
  Gauge,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  toggleSplitCompare,
  useSplitCompare,
} from '../../three/rendering/splitCompareStore';
import {
  COLOR_GRADING_PRESETS,
  createDefaultPostProcessingConfig,
  resolvePostProcessingConfig,
} from '../../data/postProcessingPresets';
import type { MakerStore } from '../../store/useMakerStore';
import type {
  ColorGradingPresetId,
  PostProcessingConfig,
  TerrainQualityTier,
  ViewportResolutionScale,
  ViewportShadowQuality,
} from '../../types/maker';

interface CinematicBundle {
  id: string;
  label: string;
  sub: string;
  gradient: string;
  patch: Partial<PostProcessingConfig>;
}

const CINEMATIC_BUNDLES: CinematicBundle[] = [
  {
    id: 'blockbuster',
    label: 'Blockbuster',
    sub: 'Teal & Amber · Grounded Depth',
    gradient: 'linear-gradient(135deg, #0EA5E9 0%, #1E293B 48%, #F97316 100%)',
    patch: {
      enabled: true,
      bloomEnabled: true,
      bloomIntensity: 0.54,
      bloomThreshold: 0.72,
      bloomRadius: 0.56,
      lensFlareEnabled: true,
      lensFlareIntensity: 0.62,
      gtaoEnabled: true,
      gtaoIntensity: 0.78,
      gtaoSpecularOcclusion: true,
      ssrStochastic: true,
      colorGradingEnabled: true,
      colorGradingPreset: 'cinematicTealOrange',
      exposure: 1.02,
      contrast: 0.18,
      saturation: 0.08,
      temperature: 0.12,
      tint: -0.05,
      highlightsWarmth: 0.32,
      shadowsCoolness: 0.34,
      vignetteEnabled: true,
      vignette: 0.34,
      vignetteSoftness: 0.52,
    },
  },
  {
    id: 'goldenDream',
    label: 'Golden Dream',
    sub: 'Warm Sunbeams · Soft Halo',
    gradient: 'linear-gradient(135deg, #FBBF24 0%, #EA580C 60%, #7C2D12 100%)',
    patch: {
      enabled: true,
      bloomEnabled: true,
      bloomIntensity: 0.74,
      bloomThreshold: 0.64,
      bloomRadius: 0.7,
      godRaysEnabled: true,
      godRaysIntensity: 0.78,
      lensFlareEnabled: true,
      lensFlareIntensity: 0.82,
      gtaoEnabled: true,
      gtaoIntensity: 0.72,
      gtaoSpecularOcclusion: true,
      colorGradingEnabled: true,
      colorGradingPreset: 'goldenHour',
      exposure: 1.06,
      contrast: 0.1,
      saturation: 0.14,
      temperature: 0.36,
      tint: 0.06,
      highlightsWarmth: 0.28,
      shadowsCoolness: 0.08,
      vignetteEnabled: true,
      vignette: 0.24,
      vignetteSoftness: 0.65,
    },
  },
  {
    id: 'silverNoir',
    label: 'Silver Noir',
    sub: 'Monochrome · Deep Shadows',
    gradient: 'linear-gradient(135deg, #F8FAFC 0%, #52525B 55%, #09090B 100%)',
    patch: {
      enabled: true,
      bloomEnabled: true,
      bloomIntensity: 0.35,
      bloomThreshold: 0.78,
      bloomRadius: 0.48,
      lensFlareEnabled: false,
      gtaoEnabled: true,
      gtaoIntensity: 0.92,
      gtaoSpecularOcclusion: true,
      colorGradingEnabled: true,
      colorGradingPreset: 'noirMono',
      exposure: 1.02,
      contrast: 0.34,
      saturation: -1.0,
      temperature: -0.05,
      tint: 0.0,
      highlightsWarmth: 0.04,
      shadowsCoolness: 0.08,
      vignetteEnabled: true,
      vignette: 0.56,
      vignetteSoftness: 0.44,
    },
  },
  {
    id: 'studioClean',
    label: 'Studio Clean',
    sub: 'Natural Light · Glossy Detail',
    gradient: 'linear-gradient(135deg, #38BDF8 0%, #94A3B8 55%, #E2E8F0 100%)',
    patch: {
      enabled: true,
      bloomEnabled: true,
      bloomIntensity: 0.28,
      bloomThreshold: 0.84,
      bloomRadius: 0.45,
      lensFlareEnabled: true,
      lensFlareIntensity: 0.35,
      gtaoEnabled: true,
      gtaoIntensity: 0.65,
      gtaoSpecularOcclusion: true,
      ssrStochastic: true,
      colorGradingEnabled: true,
      colorGradingPreset: 'neutral',
      exposure: 1.0,
      contrast: 0.04,
      saturation: 0.02,
      temperature: 0.0,
      tint: 0.0,
      highlightsWarmth: 0.0,
      shadowsCoolness: 0.0,
      vignetteEnabled: false,
      vignette: 0.0,
      vignetteSoftness: 0.6,
    },
  },
];

const BLOOM_QUICK_PRESETS: {
  label: string;
  intensity: number;
  threshold: number;
  radius: number;
}[] = [
  { label: 'Subtle', intensity: 0.3, threshold: 0.82, radius: 0.45 },
  { label: 'Cinema', intensity: 0.6, threshold: 0.68, radius: 0.6 },
  { label: 'Dreamy', intensity: 1.05, threshold: 0.52, radius: 0.85 },
];

const VIGNETTE_QUICK_PRESETS: { label: string; value: number; softness: number }[] = [
  { label: 'Off', value: 0, softness: 0.55 },
  { label: 'Subtle', value: 0.22, softness: 0.65 },
  { label: 'Cinema', value: 0.42, softness: 0.52 },
  { label: 'Dramatic', value: 0.68, softness: 0.38 },
];

export function getActivePostFxLabel(cfg?: PostProcessingConfig | null): string | null {
  if (!cfg?.enabled) return null;
  if (cfg.colorGradingEnabled) {
    const preset = COLOR_GRADING_PRESETS.find((p) => p.id === cfg.colorGradingPreset);
    if (preset) return preset.label;
  }
  if (cfg.bloomEnabled) return 'Bloom';
  if ((cfg.vignetteEnabled ?? true) && cfg.vignette > 0.01) return 'Vignette';
  return 'On';
}

const SwitchToggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  accent: string;
  ariaLabel: string;
}> = ({ checked, onChange, accent, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={(e) => {
      e.stopPropagation();
      onChange(!checked);
    }}
    style={{ backgroundColor: checked ? accent : undefined }}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
      checked ? '' : 'bg-[#BAC4BB] dark:bg-[#2C352F]'
    }`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

const EffectSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  accent: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, display, accent, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px] font-semibold">
      <span className="text-[#555F56] dark:text-[#CBD4CC]">{label}</span>
      <span className="tabular-nums font-mono text-[10px] text-[#5F6960] dark:text-[#9CA69D]">
        {display}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ accentColor: accent }}
      className="w-full h-1.5 cursor-pointer"
    />
  </div>
);

export const PostProcessingMenuModal: React.FC<{
  store: MakerStore;
  onClose: () => void;
}> = ({ store, onClose }) => {
  const { currentProject } = store;
  const [showColorBalance, setShowColorBalance] = useState(false);
  const [showBloomTune, setShowBloomTune] = useState(false);
  const [showShadowTune, setShowShadowTune] = useState(false);
  const [showVignetteTune, setShowVignetteTune] = useState(false);
  const [showLensFlare, setShowLensFlare] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const splitCompare = useSplitCompare();

  if (!currentProject) return null;

  const cfg = resolvePostProcessingConfig(currentProject.postProcessing);
  const vignetteEnabled = cfg.vignetteEnabled ?? cfg.vignette > 0.001;
  const vignetteSoftness = cfg.vignetteSoftness ?? 0.55;

  const patchPost = (
    patch: Partial<PostProcessingConfig>,
    opts?: { recordUndo?: boolean; autoEnable?: boolean }
  ) => {
    const autoEnable = opts?.autoEnable ?? true;
    store.updateProject(
      'update post-processing effects',
      (p) => ({
        ...p,
        postProcessing: {
          ...resolvePostProcessingConfig(p.postProcessing),
          ...(autoEnable ? { enabled: true } : {}),
          ...patch,
        },
      }),
      opts?.recordUndo ?? false
    );
  };

  const applyFilterPreset = (presetId: ColorGradingPresetId) => {
    const preset = COLOR_GRADING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    patchPost(
      {
        enabled: true,
        colorGradingEnabled: true,
        colorGradingPreset: presetId,
        exposure: preset.values.exposure,
        contrast: preset.values.contrast,
        saturation: preset.values.saturation,
        temperature: preset.values.temperature,
        tint: preset.values.tint,
        highlightsWarmth: preset.values.highlightsWarmth,
        shadowsCoolness: preset.values.shadowsCoolness,
        vignette: preset.values.vignette,
        vignetteEnabled: preset.values.vignette > 0.001,
      },
      { recordUndo: true }
    );
  };

  const handleReset = () => {
    const defaults = createDefaultPostProcessingConfig();
    patchPost(
      { ...defaults, enabled: cfg.enabled },
      { recordUndo: true, autoEnable: false }
    );
  };

  const formatSignedPct = (v: number) => {
    const pct = Math.round(v * 100);
    return `${pct > 0 ? '+' : ''}${pct}%`;
  };

  return (
    <aside
      aria-label="Scene Look & Visual Effects"
      className="fixed top-16 right-4 bottom-4 w-[368px] max-w-[calc(100vw-2rem)] z-40 flex flex-col rounded-2xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#BAC4BB]/70 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#DEC37E]/18 text-[#856A28] dark:text-[#DEC37E] flex items-center justify-center shrink-0">
            <Film size={16} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold leading-tight truncate text-[#1A201B] dark:text-[#EEF0EC]">
              Visual Look &amp; FX
            </h2>
            <p className="text-[11px] font-semibold text-[#5F6960] dark:text-[#9CA69D] truncate">
              {cfg.enabled
                ? `${getActivePostFxLabel(cfg) ?? 'Active'} · Live Scene Finishing`
                : 'Off · Pick a look or toggle on'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = toggleSplitCompare();
              if (next && !cfg.enabled) {
                patchPost({ enabled: true }, { recordUndo: true, autoEnable: false });
              }
            }}
            aria-pressed={splitCompare.active}
            title="Compare Before / After split preview"
            className={`h-7 px-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
              splitCompare.active
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#DEC37E]'
                : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-transparent text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
            }`}
          >
            <SplitSquareHorizontal size={13} />
            <span>Compare</span>
          </button>
          <SwitchToggle
            checked={cfg.enabled}
            onChange={(next) =>
              patchPost({ enabled: next }, { recordUndo: true, autoEnable: false })
            }
            accent="#DEC37E"
            ariaLabel="Toggle Visual Look Effects"
          />
          <button
            type="button"
            onClick={handleReset}
            title="Reset effects to defaults"
            className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] flex items-center justify-center"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Visual Look & FX"
            className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#5F6960] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] flex items-center justify-center"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-4 space-y-3.5">
        {/* 1. One-Click Visual Looks */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
              One-Click Looks
            </span>
            <span className="text-[10px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
              All levels
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {CINEMATIC_BUNDLES.map((bundle) => {
              const active =
                cfg.enabled &&
                cfg.colorGradingEnabled &&
                cfg.colorGradingPreset === bundle.patch.colorGradingPreset;
              return (
                <button
                  key={bundle.id}
                  type="button"
                  onClick={() => patchPost(bundle.patch, { recordUndo: true })}
                  className={`group flex flex-col justify-end p-2.5 h-16 rounded-xl border text-left relative overflow-hidden transition-transform active:scale-[0.98] ${
                    active
                      ? 'border-[#DEC37E] ring-1 ring-[#DEC37E]/60'
                      : 'border-[#BAC4BB]/70 dark:border-white/[0.1] hover:border-[#856A28] dark:hover:border-white/25'
                  }`}
                  style={{ background: bundle.gradient }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <span className="relative text-xs font-extrabold text-white leading-tight">
                    {bundle.label}
                  </span>
                  <span className="relative text-[10px] font-medium text-white/80 truncate">
                    {bundle.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Light, Depth & Reflections */}
        <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
            Light, Depth &amp; Surface
          </div>

          {/* Bloom Glow */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowBloomTune((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold text-left"
              >
                {showBloomTune ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Sparkles size={13} className="text-[#856A28] dark:text-[#DEC37E]" />
                <span>Soft Bloom Glow</span>
              </button>
              <SwitchToggle
                checked={cfg.enabled && cfg.bloomEnabled}
                onChange={(next) =>
                  patchPost(
                    { bloomEnabled: next },
                    { recordUndo: true, autoEnable: next }
                  )
                }
                accent="#DEC37E"
                ariaLabel="Toggle Soft Bloom Glow"
              />
            </div>

            {cfg.bloomEnabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {BLOOM_QUICK_PRESETS.map((bp) => {
                    const active =
                      cfg.enabled &&
                      cfg.bloomEnabled &&
                      Math.abs(cfg.bloomIntensity - bp.intensity) < 0.08;
                    return (
                      <button
                        key={bp.label}
                        type="button"
                        onClick={() =>
                          patchPost(
                            {
                              bloomEnabled: true,
                              bloomIntensity: bp.intensity,
                              bloomThreshold: bp.threshold,
                              bloomRadius: bp.radius,
                            },
                            { recordUndo: true }
                          )
                        }
                        className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                          active
                            ? 'bg-[#DEC37E] text-[#1B1D19] border-[#DEC37E]'
                            : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                      >
                        {bp.label}
                      </button>
                    );
                  })}
                </div>

                {showBloomTune && (
                  <div className="space-y-2 pt-1">
                    <EffectSlider
                      label="Glow Strength"
                      value={cfg.bloomIntensity}
                      min={0}
                      max={2.2}
                      step={0.02}
                      display={`${Math.round(cfg.bloomIntensity * 100)}%`}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ bloomEnabled: true, bloomIntensity: v })}
                    />
                    <EffectSlider
                      label="Highlight Threshold"
                      value={cfg.bloomThreshold}
                      min={0}
                      max={1.2}
                      step={0.02}
                      display={cfg.bloomThreshold.toFixed(2)}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ bloomEnabled: true, bloomThreshold: v })}
                    />
                    <EffectSlider
                      label="Spread Radius"
                      value={cfg.bloomRadius}
                      min={0}
                      max={1.2}
                      step={0.02}
                      display={cfg.bloomRadius.toFixed(2)}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ bloomEnabled: true, bloomRadius: v })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Grounded Contact Shadows (XeGTAO + Specular Occlusion) */}
          <div className="pt-2.5 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowShadowTune((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold text-left"
              >
                {showShadowTune ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Sparkles size={13} className="text-[#9B86B8]" />
                <span>Grounded Crevice Shadows</span>
              </button>
              <SwitchToggle
                checked={cfg.enabled && (cfg.gtaoEnabled ?? true)}
                onChange={(next) =>
                  patchPost({ gtaoEnabled: next }, { recordUndo: true, autoEnable: next })
                }
                accent="#9B86B8"
                ariaLabel="Toggle Grounded Crevice Shadows"
              />
            </div>

            {(cfg.gtaoEnabled ?? true) && showShadowTune && (
              <div className="space-y-2 pt-0.5">
                <EffectSlider
                  label="Crevice Depth"
                  value={cfg.gtaoIntensity ?? 0.72}
                  min={0}
                  max={1.6}
                  step={0.02}
                  display={`${Math.round((cfg.gtaoIntensity ?? 0.72) * 100)}%`}
                  accent="#9B86B8"
                  onChange={(v) => patchPost({ gtaoEnabled: true, gtaoIntensity: v })}
                />
                <EffectSlider
                  label="Shadow Reach"
                  value={cfg.gtaoRadius ?? 0.85}
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  display={`${(cfg.gtaoRadius ?? 0.85).toFixed(2)}m`}
                  accent="#9B86B8"
                  onChange={(v) => patchPost({ gtaoEnabled: true, gtaoRadius: v })}
                />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold text-[#555F56] dark:text-[#CBD4CC]">
                    Block Glare in Crevices
                  </span>
                  <SwitchToggle
                    checked={cfg.gtaoSpecularOcclusion ?? true}
                    onChange={(next) =>
                      patchPost({ gtaoEnabled: true, gtaoSpecularOcclusion: next }, { recordUndo: true })
                    }
                    accent="#9B86B8"
                    ariaLabel="Toggle Crevice Specular Occlusion"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Soft Glossy Reflections (r188 Stochastic SSR) */}
          <div className="pt-2.5 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Droplets size={13} className="text-[#6398B5]" />
                <span>Surface Reflections</span>
              </div>
              <SwitchToggle
                checked={cfg.enabled && Boolean(cfg.ssrEnabled)}
                onChange={(next) =>
                  patchPost({ ssrEnabled: next }, { recordUndo: true, autoEnable: next })
                }
                accent="#6398B5"
                ariaLabel="Toggle Surface Reflections"
              />
            </div>

            {cfg.ssrEnabled && (
              <div className="space-y-2 pt-0.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchPost({ ssrEnabled: true, ssrStochastic: true }, { recordUndo: true })}
                    className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      (cfg.ssrStochastic ?? true)
                        ? 'bg-[#6398B5] text-white border-[#6398B5]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC]'
                    }`}
                  >
                    Soft Glossy
                  </button>
                  <button
                    type="button"
                    onClick={() => patchPost({ ssrEnabled: true, ssrStochastic: false }, { recordUndo: true })}
                    className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      !(cfg.ssrStochastic ?? true)
                        ? 'bg-[#6398B5] text-white border-[#6398B5]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC]'
                    }`}
                  >
                    Crisp Mirror
                  </button>
                </div>
                <EffectSlider
                  label="Reflection Strength"
                  value={cfg.ssrIntensity ?? 0.65}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={`${Math.round((cfg.ssrIntensity ?? 0.65) * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) => patchPost({ ssrEnabled: true, ssrIntensity: v })}
                />
                <EffectSlider
                  label="Surface Gloss Range"
                  value={cfg.ssrMaxRoughness ?? 0.55}
                  min={0.1}
                  max={0.9}
                  step={0.02}
                  display={`${Math.round((cfg.ssrMaxRoughness ?? 0.55) * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) => patchPost({ ssrEnabled: true, ssrMaxRoughness: v })}
                />
              </div>
            )}
          </div>

          {/* Sunbeams */}
          <div className="pt-2.5 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Sun size={13} className="text-[#856A28] dark:text-[#DEC37E]" />
                <span>Sunbeams</span>
              </div>
              <SwitchToggle
                checked={cfg.enabled && (cfg.godRaysEnabled ?? true)}
                onChange={(next) =>
                  patchPost({ godRaysEnabled: next }, { recordUndo: true, autoEnable: next })
                }
                accent="#DEC37E"
                ariaLabel="Toggle Sunbeams"
              />
            </div>
            {(cfg.godRaysEnabled ?? true) && (
              <EffectSlider
                label="Beam Intensity"
                value={cfg.godRaysIntensity ?? 0.52}
                min={0}
                max={1.4}
                step={0.02}
                display={`${Math.round((cfg.godRaysIntensity ?? 0.52) * 100)}%`}
                accent="#DEC37E"
                onChange={(v) => patchPost({ godRaysEnabled: true, godRaysIntensity: v })}
              />
            )}
          </div>
        </section>

        {/* 3. Color Mood */}
        <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Palette size={14} className="text-[#856A28] dark:text-[#DEC37E]" />
              <span>Color Mood</span>
            </div>
            <SwitchToggle
              checked={cfg.enabled && cfg.colorGradingEnabled}
              onChange={(next) =>
                patchPost(
                  { colorGradingEnabled: next },
                  { recordUndo: true, autoEnable: next }
                )
              }
              accent="#DEC37E"
              ariaLabel="Toggle Color Mood"
            />
          </div>

          {cfg.colorGradingEnabled && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_GRADING_PRESETS.map((preset) => {
                  const active =
                    cfg.enabled &&
                    cfg.colorGradingEnabled &&
                    cfg.colorGradingPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.blurb}
                      onClick={() => applyFilterPreset(preset.id)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[#DEC37E] bg-[#DEC37E]/15 text-[#856A28] dark:text-[#DEC37E]'
                          : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC] hover:border-[#BAC4BB] dark:hover:border-white/15'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                        style={{
                          background: `linear-gradient(135deg, ${preset.swatchA}, ${preset.swatchB})`,
                        }}
                      />
                      <span className="text-[11px] font-bold truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowColorBalance((v) => !v)}
                  className="w-full flex items-center justify-between py-1 text-[11px] font-bold text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]"
                >
                  <span>Fine-Tune Color Balance</span>
                  {showColorBalance ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>

                {showColorBalance && (
                  <div className="space-y-2 pt-2">
                    <EffectSlider
                      label="Exposure"
                      value={cfg.exposure}
                      min={0.5}
                      max={1.8}
                      step={0.02}
                      display={`${cfg.exposure.toFixed(2)}×`}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ colorGradingEnabled: true, exposure: v })}
                    />
                    <EffectSlider
                      label="Contrast"
                      value={cfg.contrast}
                      min={-0.5}
                      max={0.6}
                      step={0.02}
                      display={formatSignedPct(cfg.contrast)}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ colorGradingEnabled: true, contrast: v })}
                    />
                    <EffectSlider
                      label="Saturation"
                      value={cfg.saturation}
                      min={-1.0}
                      max={0.8}
                      step={0.02}
                      display={formatSignedPct(cfg.saturation)}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ colorGradingEnabled: true, saturation: v })}
                    />
                    <EffectSlider
                      label="Temperature"
                      value={cfg.temperature}
                      min={-1.0}
                      max={1.0}
                      step={0.02}
                      display={
                        cfg.temperature > 0.02
                          ? `Warm ${Math.round(cfg.temperature * 100)}%`
                          : cfg.temperature < -0.02
                          ? `Cool ${Math.round(Math.abs(cfg.temperature) * 100)}%`
                          : 'Neutral'
                      }
                      accent={cfg.temperature >= 0 ? '#DEC37E' : '#6398B5'}
                      onChange={(v) => patchPost({ colorGradingEnabled: true, temperature: v })}
                    />
                    <EffectSlider
                      label="Tint"
                      value={cfg.tint}
                      min={-1.0}
                      max={1.0}
                      step={0.02}
                      display={
                        cfg.tint > 0.02
                          ? `Magenta ${Math.round(cfg.tint * 100)}%`
                          : cfg.tint < -0.02
                          ? `Green ${Math.round(Math.abs(cfg.tint) * 100)}%`
                          : 'Neutral'
                      }
                      accent={cfg.tint >= 0 ? '#9B86B8' : '#5A8770'}
                      onChange={(v) => patchPost({ colorGradingEnabled: true, tint: v })}
                    />
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                      <EffectSlider
                        label="Highlights"
                        value={cfg.highlightsWarmth}
                        min={-0.5}
                        max={0.5}
                        step={0.02}
                        display={formatSignedPct(cfg.highlightsWarmth)}
                        accent="#DEC37E"
                        onChange={(v) =>
                          patchPost({ colorGradingEnabled: true, highlightsWarmth: v })
                        }
                      />
                      <EffectSlider
                        label="Shadows"
                        value={cfg.shadowsCoolness}
                        min={-0.5}
                        max={0.5}
                        step={0.02}
                        display={formatSignedPct(cfg.shadowsCoolness)}
                        accent="#6398B5"
                        onChange={(v) =>
                          patchPost({ colorGradingEnabled: true, shadowsCoolness: v })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* 4. Camera Lens & Motion */}
        <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
            Camera Lens &amp; Motion
          </div>

          {/* Cinema Motion Blur (r188) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Wind size={13} className="text-[#6398B5]" />
                <span>Cinema Motion Blur</span>
              </div>
              <SwitchToggle
                checked={cfg.enabled && Boolean(cfg.motionBlurEnabled)}
                onChange={(next) =>
                  patchPost({ motionBlurEnabled: next }, { recordUndo: true, autoEnable: next })
                }
                accent="#6398B5"
                ariaLabel="Toggle Cinema Motion Blur"
              />
            </div>
            {cfg.motionBlurEnabled && (
              <EffectSlider
                label="Shutter Blur"
                value={cfg.motionBlurStrength ?? 0.45}
                min={0.1}
                max={1.2}
                step={0.05}
                display={`${Math.round((cfg.motionBlurStrength ?? 0.45) * 100)}%`}
                accent="#6398B5"
                onChange={(v) => patchPost({ motionBlurEnabled: true, motionBlurStrength: v })}
              />
            )}
          </div>

          {/* Frame Vignette */}
          <div className="pt-2.5 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowVignetteTune((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold text-left"
              >
                {showVignetteTune ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Aperture size={13} className="text-[#9B86B8]" />
                <span>Frame Vignette</span>
              </button>
              <SwitchToggle
                checked={cfg.enabled && vignetteEnabled}
                onChange={(next) =>
                  patchPost(
                    {
                      vignetteEnabled: next,
                      vignette: next && cfg.vignette < 0.05 ? 0.32 : cfg.vignette,
                    },
                    { recordUndo: true, autoEnable: next }
                  )
                }
                accent="#9B86B8"
                ariaLabel="Toggle Frame Vignette"
              />
            </div>

            {vignetteEnabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {VIGNETTE_QUICK_PRESETS.map((vp) => {
                    const active =
                      vp.value === 0
                        ? !vignetteEnabled || cfg.vignette < 0.02
                        : cfg.enabled &&
                          vignetteEnabled &&
                          Math.abs(cfg.vignette - vp.value) < 0.06;
                    return (
                      <button
                        key={vp.label}
                        type="button"
                        onClick={() =>
                          patchPost(
                            {
                              vignetteEnabled: vp.value > 0,
                              vignette: vp.value,
                              vignetteSoftness: vp.softness,
                            },
                            { recordUndo: true, autoEnable: vp.value > 0 }
                          )
                        }
                        className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                          active
                            ? 'bg-[#9B86B8] text-white border-[#9B86B8]'
                            : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                      >
                        {vp.label}
                      </button>
                    );
                  })}
                </div>

                {showVignetteTune && (
                  <div className="space-y-2 pt-0.5">
                    <EffectSlider
                      label="Edge Darkening"
                      value={cfg.vignette}
                      min={0}
                      max={1.0}
                      step={0.02}
                      display={`${Math.round(cfg.vignette * 100)}%`}
                      accent="#9B86B8"
                      onChange={(v) =>
                        patchPost({
                          vignetteEnabled: v > 0.005,
                          vignette: v,
                        })
                      }
                    />
                    <EffectSlider
                      label="Edge Feathering"
                      value={vignetteSoftness}
                      min={0.1}
                      max={1.0}
                      step={0.02}
                      display={`${Math.round(vignetteSoftness * 100)}%`}
                      accent="#9B86B8"
                      onChange={(v) =>
                        patchPost({
                          vignetteEnabled: true,
                          vignetteSoftness: v,
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sun Lens Flare */}
          <div className="pt-2.5 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowLensFlare((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold text-left"
              >
                {showLensFlare ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Sun size={13} className="text-[#6398B5]" />
                <span>Sun Lens Flare</span>
              </button>
              <SwitchToggle
                checked={cfg.enabled && cfg.lensFlareEnabled}
                onChange={(next) =>
                  patchPost(
                    { lensFlareEnabled: next },
                    { recordUndo: true, autoEnable: next }
                  )
                }
                accent="#6398B5"
                ariaLabel="Toggle Sun Lens Flare"
              />
            </div>

            {cfg.lensFlareEnabled && showLensFlare && (
              <div className="space-y-2 pt-0.5">
                <EffectSlider
                  label="Flare Intensity"
                  value={cfg.lensFlareIntensity}
                  min={0}
                  max={2.0}
                  step={0.02}
                  display={`${Math.round(cfg.lensFlareIntensity * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) =>
                    patchPost({ lensFlareEnabled: true, lensFlareIntensity: v })
                  }
                />
                <EffectSlider
                  label="Optical Ghosts"
                  value={cfg.lensFlareGhosts}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={`${Math.round(cfg.lensFlareGhosts * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) =>
                    patchPost({ lensFlareEnabled: true, lensFlareGhosts: v })
                  }
                />
                <EffectSlider
                  label="Halo & Streaks"
                  value={cfg.lensFlareHalo}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={`${Math.round(cfg.lensFlareHalo * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) =>
                    patchPost({ lensFlareEnabled: true, lensFlareHalo: v })
                  }
                />
              </div>
            )}
          </div>
        </section>

        {/* 5. Collapsible Advanced & Performance Drawer */}
        <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              {showAdvanced ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <SlidersHorizontal size={13} className="text-[#3E6450] dark:text-[#7FA992]" />
              <span>Advanced &amp; Performance</span>
            </div>
            <span className="text-[10px] font-mono font-bold text-[#3E6450] dark:text-[#7FA992] tabular-nums">
              {store.viewportResolutionScale}× · {store.viewportShadowQuality.toUpperCase()} ·{' '}
              {(cfg.toneMapping ?? 'agx').toUpperCase()}
            </span>
          </button>

          {showAdvanced && (
            <div className="space-y-3 pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
              {/* Tone Mapper */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#555F56] dark:text-[#CBD4CC]">
                  Filmic Tone Mapper
                </span>
                <div className="inline-flex rounded-lg bg-[#BAC4BB]/45 dark:bg-[#0E110F] p-0.5">
                  {(['agx', 'aces'] as const).map((tm) => {
                    const active = (cfg.toneMapping ?? 'agx') === tm;
                    return (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => patchPost({ toneMapping: tm }, { recordUndo: true })}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase transition-colors ${
                          active
                            ? 'bg-[#DEC37E] text-[#1B1D19]'
                            : 'text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                      >
                        {tm === 'agx' ? 'AgX' : 'ACES'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Anti-Shimmer (TRAA) */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
                    Anti-Shimmer (TRAA)
                  </div>
                  <div className="text-[10px] text-[#5F6960] dark:text-[#9CA69D]">
                    Temporal foliage &amp; edge smoothing
                  </div>
                </div>
                <SwitchToggle
                  checked={cfg.enabled && Boolean(cfg.traaEnabled)}
                  onChange={(next) =>
                    patchPost({ traaEnabled: next }, { recordUndo: true, autoEnable: next })
                  }
                  accent="#5A8770"
                  ariaLabel="Toggle Temporal Anti-Aliasing (TRAA)"
                />
              </div>

              {/* Crisp Detail (RCAS) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
                    Crisp Detail (RCAS)
                  </span>
                  <SwitchToggle
                    checked={cfg.enabled && Boolean(cfg.sharpenEnabled)}
                    onChange={(next) =>
                      patchPost({ sharpenEnabled: next }, { recordUndo: true, autoEnable: next })
                    }
                    accent="#5A8770"
                    ariaLabel="Toggle RCAS Sharpening"
                  />
                </div>
                {Boolean(cfg.sharpenEnabled) && (
                  <EffectSlider
                    label="Sharpness"
                    value={cfg.sharpenStrength ?? 0.38}
                    min={0.05}
                    max={1.0}
                    step={0.05}
                    display={`${Math.round((cfg.sharpenStrength ?? 0.38) * 100)}%`}
                    accent="#5A8770"
                    onChange={(v) => patchPost({ sharpenEnabled: true, sharpenStrength: v })}
                  />
                )}
              </div>

              {/* 3D Cinema LUT & Lens Fringe */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
                    Filmic 3D LUT
                  </span>
                  <SwitchToggle
                    checked={cfg.enabled && (cfg.lutEnabled ?? true)}
                    onChange={(next) =>
                      patchPost({ lutEnabled: next }, { recordUndo: true, autoEnable: next })
                    }
                    accent="#DEC37E"
                    ariaLabel="Toggle Filmic 3D LUT"
                  />
                </div>
                {(cfg.lutEnabled ?? true) && (
                  <EffectSlider
                    label="LUT Blend"
                    value={cfg.lutIntensity ?? 0.38}
                    min={0.05}
                    max={1.0}
                    step={0.05}
                    display={`${Math.round((cfg.lutIntensity ?? 0.38) * 100)}%`}
                    accent="#DEC37E"
                    onChange={(v) => patchPost({ lutEnabled: true, lutIntensity: v })}
                  />
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
                    Lens Fringe (Chromatic)
                  </span>
                  <SwitchToggle
                    checked={cfg.enabled && Boolean(cfg.chromaticAberrationEnabled)}
                    onChange={(next) =>
                      patchPost(
                        { chromaticAberrationEnabled: next },
                        { recordUndo: true, autoEnable: next }
                      )
                    }
                    accent="#DEC37E"
                    ariaLabel="Toggle Chromatic Aberration"
                  />
                </div>
              </div>

              {/* Renderer Quality */}
              <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                  <Gauge size={12} className="text-[#3E6450] dark:text-[#7FA992]" />
                  <span>Renderer Performance</span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#5F6960] dark:text-[#9CA69D]">
                    <span>Resolution Scale</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(store.viewportResolutionScale * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {([0.5, 0.75, 1, 1.25, 1.5] as ViewportResolutionScale[]).map((scale) => {
                      const active = store.viewportResolutionScale === scale;
                      return (
                        <button
                          key={scale}
                          type="button"
                          onClick={() => store.setViewportResolutionScale(scale)}
                          className={`py-1 rounded-lg text-[10px] font-bold tabular-nums border transition-colors ${
                            active
                              ? 'bg-[#5A8770] text-[#F4F7F4] border-[#5A8770]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                          }`}
                        >
                          {scale}×
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#5F6960] dark:text-[#9CA69D]">
                    <span>Shadow Map Quality</span>
                    <span className="font-mono">
                      {store.viewportShadowQuality === 'off'
                        ? 'Disabled'
                        : store.viewportShadowQuality === 'low'
                        ? '512px'
                        : store.viewportShadowQuality === 'medium'
                        ? '1024px'
                        : '2048px'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'off', label: 'Off' },
                        { id: 'low', label: 'Low' },
                        { id: 'medium', label: 'Med' },
                        { id: 'high', label: 'High' },
                      ] as { id: ViewportShadowQuality; label: string }[]
                    ).map((opt) => {
                      const active = store.viewportShadowQuality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => store.setViewportShadowQuality(opt.id)}
                          className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                            active
                              ? 'bg-[#DEC37E] text-[#1B1D19] border-[#DEC37E]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#5F6960] dark:text-[#9CA69D]">
                    <span>Terrain Detail</span>
                    <span className="font-mono capitalize">{store.terrainQuality}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'performance', label: 'Performance' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'ultra', label: 'Ultra' },
                      ] as { id: TerrainQualityTier; label: string }[]
                    ).map((opt) => {
                      const active = store.terrainQuality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => store.setTerrainQuality(opt.id)}
                          className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                            active
                              ? 'bg-[#CF8B57] text-white border-[#CF8B57]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.07] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <div className="shrink-0 px-4 py-2.5 bg-[#E7ECE5] dark:bg-[#0E110F] border-t border-[#BAC4BB]/70 dark:border-white/[0.08] text-[11px] font-semibold text-[#5F6960] dark:text-[#9CA69D]">
        Applies live across both World editing and Play Mode
      </div>
    </aside>
  );
};

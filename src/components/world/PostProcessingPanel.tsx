import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Droplets,
  Gauge,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Wind,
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
import { FieldLabel } from '../ui/MakerUI';

interface TogglePillProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  accent?: string;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<TogglePillProps> = ({
  checked,
  onChange,
  accent = '#DEC37E',
  ariaLabel,
}) => (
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

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  accent: string;
  onChange: (val: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  accent,
  onChange,
}) => (
  <div className="space-y-0.5">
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

export const PostProcessingPanel: React.FC<{ store: MakerStore }> = ({ store }) => {
  const { currentProject } = store;
  const [expanded, setExpanded] = useState(true);
  const [showColorTune, setShowColorTune] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const splitCompare = useSplitCompare();

  if (!currentProject) return null;

  const cfg = resolvePostProcessingConfig(currentProject.postProcessing);

  const patchPost = (patch: Partial<PostProcessingConfig>, recordUndo = false) => {
    store.updateProject(
      'update global post-processing',
      (p) => ({
        ...p,
        postProcessing: {
          ...resolvePostProcessingConfig(p.postProcessing),
          ...patch,
        },
      }),
      recordUndo
    );
  };

  const applyPreset = (presetId: ColorGradingPresetId) => {
    const preset = COLOR_GRADING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    patchPost(
      {
        enabled: true,
        colorGradingEnabled: true,
        colorGradingPreset: presetId,
        ...preset.values,
        vignetteEnabled: preset.values.vignette > 0.001,
      },
      true
    );
  };

  const handleReset = () => {
    const defaults = createDefaultPostProcessingConfig();
    patchPost({ ...defaults, enabled: cfg.enabled }, true);
  };

  const formatSignedPct = (v: number) => {
    const pct = Math.round(v * 100);
    return `${pct > 0 ? '+' : ''}${pct}%`;
  };

  const resolutionOptions: ViewportResolutionScale[] = [0.5, 0.75, 1, 1.25, 1.5];
  const shadowOptions: { id: ViewportShadowQuality; label: string }[] = [
    { id: 'off', label: 'Off' },
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Med' },
    { id: 'high', label: 'High' },
  ];

  return (
    <div className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 min-w-0 text-left group"
        >
          {expanded ? (
            <ChevronDown size={13} className="text-[#5F6960] dark:text-[#9CA69D] shrink-0" />
          ) : (
            <ChevronRight size={13} className="text-[#5F6960] dark:text-[#9CA69D] shrink-0" />
          )}
          <FieldLabel text="Visual Look & FX" />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = toggleSplitCompare();
              if (next && !cfg.enabled) {
                patchPost({ enabled: true }, true);
                setExpanded(true);
              }
            }}
            aria-pressed={splitCompare.active}
            title="Compare Before / After split preview"
            className={`h-6 px-2 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              splitCompare.active
                ? 'bg-[#DEC37E] text-[#1B1D19]'
                : 'bg-[#DCE3DA] dark:bg-[#232925] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
            }`}
          >
            <SplitSquareHorizontal size={11} />
            <span>Compare</span>
          </button>
          {cfg.enabled && expanded && (
            <button
              type="button"
              onClick={handleReset}
              title="Reset visual look to defaults"
              className="p-1 rounded-lg text-[#5F6960] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] hover:bg-[#DCE3DA] dark:hover:bg-[#232925] transition-colors"
            >
              <RotateCcw size={12} />
            </button>
          )}
          <ToggleSwitch
            checked={cfg.enabled}
            onChange={(next) => {
              patchPost({ enabled: next }, true);
              if (next) setExpanded(true);
            }}
            accent="#5A8770"
            ariaLabel="Toggle Global Visual Look"
          />
        </div>
      </div>

      {!cfg.enabled && expanded && (
        <p className="text-[11px] text-[#5F6960] dark:text-[#9CA69D] leading-snug">
          Turn on scene lighting, glossy reflections, grounded shadows, and color moods across your
          world.
        </p>
      )}

      {cfg.enabled && expanded && (
        <div className="space-y-2.5 pt-1 border-t border-[#BAC4BB]/70 dark:border-white/[0.06]">
          {/* 1. Color Mood Presets */}
          <div className="space-y-2.5 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Palette size={13} className="text-[#9B86B8]" />
                <span>Color Mood</span>
              </div>
              <ToggleSwitch
                checked={cfg.colorGradingEnabled}
                onChange={(next) => patchPost({ colorGradingEnabled: next }, true)}
                accent="#9B86B8"
                ariaLabel="Toggle Color Mood"
              />
            </div>

            {cfg.colorGradingEnabled && (
              <div className="space-y-2 pt-0.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_GRADING_PRESETS.map((preset) => {
                    const active = cfg.colorGradingPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.blurb}
                        onClick={() => applyPreset(preset.id)}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-bold border text-left transition-colors ${
                          active
                            ? 'border-[#DEC37E] bg-[#DEC37E]/15 text-[#856A28] dark:text-[#DEC37E]'
                            : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatchA}, ${preset.swatchB})`,
                          }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setShowColorTune((v) => !v)}
                    className="w-full flex items-center justify-between py-0.5 text-[10px] font-bold text-[#5F6960] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]"
                  >
                    <span>Fine-Tune Balance</span>
                    {showColorTune ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>

                  {showColorTune && (
                    <div className="space-y-2 pt-1.5">
                      <SliderControl
                        label="Exposure"
                        value={cfg.exposure}
                        min={0.5}
                        max={1.8}
                        step={0.02}
                        display={`${cfg.exposure.toFixed(2)}×`}
                        accent="#DEC37E"
                        onChange={(v) => patchPost({ exposure: v })}
                      />
                      <SliderControl
                        label="Contrast"
                        value={cfg.contrast}
                        min={-0.5}
                        max={0.6}
                        step={0.02}
                        display={formatSignedPct(cfg.contrast)}
                        accent="#DEC37E"
                        onChange={(v) => patchPost({ contrast: v })}
                      />
                      <SliderControl
                        label="Saturation"
                        value={cfg.saturation}
                        min={-1.0}
                        max={0.8}
                        step={0.02}
                        display={formatSignedPct(cfg.saturation)}
                        accent="#9B86B8"
                        onChange={(v) => patchPost({ saturation: v })}
                      />
                      <SliderControl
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
                        onChange={(v) => patchPost({ temperature: v })}
                      />
                      <SliderControl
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
                        onChange={(v) => patchPost({ tint: v })}
                      />
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <SliderControl
                          label="Highlights"
                          value={cfg.highlightsWarmth}
                          min={-0.5}
                          max={0.5}
                          step={0.02}
                          display={formatSignedPct(cfg.highlightsWarmth)}
                          accent="#DEC37E"
                          onChange={(v) => patchPost({ highlightsWarmth: v })}
                        />
                        <SliderControl
                          label="Shadows"
                          value={cfg.shadowsCoolness}
                          min={-0.5}
                          max={0.5}
                          step={0.02}
                          display={formatSignedPct(cfg.shadowsCoolness)}
                          accent="#6398B5"
                          onChange={(v) => patchPost({ shadowsCoolness: v })}
                        />
                      </div>
                      <SliderControl
                        label="Vignette"
                        value={cfg.vignette}
                        min={0}
                        max={1.0}
                        step={0.02}
                        display={`${Math.round(cfg.vignette * 100)}%`}
                        accent="#9B86B8"
                        onChange={(v) => patchPost({ vignetteEnabled: v > 0.005, vignette: v })}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Soft Bloom Glow */}
          <div className="space-y-2 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Sparkles size={13} className="text-[#DEC37E]" />
                <span>Soft Bloom Glow</span>
              </div>
              <ToggleSwitch
                checked={cfg.bloomEnabled}
                onChange={(next) => patchPost({ bloomEnabled: next }, true)}
                accent="#DEC37E"
                ariaLabel="Toggle Bloom"
              />
            </div>

            {cfg.bloomEnabled && (
              <div className="space-y-2 pt-1">
                <SliderControl
                  label="Glow Strength"
                  value={cfg.bloomIntensity}
                  min={0}
                  max={2.2}
                  step={0.02}
                  display={`${Math.round(cfg.bloomIntensity * 100)}%`}
                  accent="#DEC37E"
                  onChange={(v) => patchPost({ bloomIntensity: v })}
                />
                <SliderControl
                  label="Threshold"
                  value={cfg.bloomThreshold}
                  min={0}
                  max={1.2}
                  step={0.02}
                  display={cfg.bloomThreshold.toFixed(2)}
                  accent="#DEC37E"
                  onChange={(v) => patchPost({ bloomThreshold: v })}
                />
                <SliderControl
                  label="Spread Radius"
                  value={cfg.bloomRadius}
                  min={0}
                  max={1.2}
                  step={0.02}
                  display={cfg.bloomRadius.toFixed(2)}
                  accent="#DEC37E"
                  onChange={(v) => patchPost({ bloomRadius: v })}
                />
              </div>
            )}
          </div>

          {/* 3. Grounded Crevice Shadows (r188 XeGTAO) */}
          <div className="space-y-2 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Sparkles size={13} className="text-[#9B86B8]" />
                <span>Grounded Crevice Shadows</span>
              </div>
              <ToggleSwitch
                checked={cfg.gtaoEnabled ?? true}
                onChange={(next) => patchPost({ gtaoEnabled: next }, true)}
                accent="#9B86B8"
                ariaLabel="Toggle Grounded Crevice Shadows"
              />
            </div>

            {(cfg.gtaoEnabled ?? true) && (
              <div className="space-y-2 pt-1">
                <SliderControl
                  label="Crevice Depth"
                  value={cfg.gtaoIntensity ?? 0.72}
                  min={0}
                  max={1.6}
                  step={0.02}
                  display={`${Math.round((cfg.gtaoIntensity ?? 0.72) * 100)}%`}
                  accent="#9B86B8"
                  onChange={(v) => patchPost({ gtaoIntensity: v })}
                />
                <SliderControl
                  label="Shadow Reach"
                  value={cfg.gtaoRadius ?? 0.85}
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  display={`${(cfg.gtaoRadius ?? 0.85).toFixed(2)}m`}
                  accent="#9B86B8"
                  onChange={(v) => patchPost({ gtaoRadius: v })}
                />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold text-[#555F56] dark:text-[#CBD4CC]">
                    Block Glare in Crevices
                  </span>
                  <ToggleSwitch
                    checked={cfg.gtaoSpecularOcclusion ?? true}
                    onChange={(next) => patchPost({ gtaoSpecularOcclusion: next }, true)}
                    accent="#9B86B8"
                    ariaLabel="Toggle Crevice Specular Occlusion"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Surface Reflections (r188 Stochastic SSR) */}
          <div className="space-y-2 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Droplets size={13} className="text-[#6398B5]" />
                <span>Surface Reflections</span>
              </div>
              <ToggleSwitch
                checked={Boolean(cfg.ssrEnabled)}
                onChange={(next) => patchPost({ ssrEnabled: next }, true)}
                accent="#6398B5"
                ariaLabel="Toggle Surface Reflections"
              />
            </div>

            {cfg.ssrEnabled && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => patchPost({ ssrStochastic: true }, true)}
                    className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      (cfg.ssrStochastic ?? true)
                        ? 'border-[#6398B5] bg-[#6398B5]/15 text-[#3A6882] dark:text-[#78AFC9]'
                        : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D]'
                    }`}
                  >
                    Soft Glossy
                  </button>
                  <button
                    type="button"
                    onClick={() => patchPost({ ssrStochastic: false }, true)}
                    className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      !(cfg.ssrStochastic ?? true)
                        ? 'border-[#6398B5] bg-[#6398B5]/15 text-[#3A6882] dark:text-[#78AFC9]'
                        : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D]'
                    }`}
                  >
                    Crisp Mirror
                  </button>
                </div>
                <SliderControl
                  label="Reflection Strength"
                  value={cfg.ssrIntensity ?? 0.65}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={`${Math.round((cfg.ssrIntensity ?? 0.65) * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) => patchPost({ ssrIntensity: v })}
                />
                <SliderControl
                  label="Surface Gloss Range"
                  value={cfg.ssrMaxRoughness ?? 0.55}
                  min={0.1}
                  max={0.9}
                  step={0.02}
                  display={`${Math.round((cfg.ssrMaxRoughness ?? 0.55) * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) => patchPost({ ssrMaxRoughness: v })}
                />
              </div>
            )}
          </div>

          {/* 5. Sunbeams, Motion Blur & Sun Lens Flare */}
          <div className="space-y-2.5 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
            {/* Sunbeams */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Sun size={13} className="text-[#DEC37E]" />
                  <span>Sunbeams &amp; Air Dust</span>
                </div>
                <ToggleSwitch
                  checked={cfg.godRaysEnabled ?? true}
                  onChange={(next) => patchPost({ godRaysEnabled: next }, true)}
                  accent="#DEC37E"
                  ariaLabel="Toggle Sunbeams"
                />
              </div>

              {(cfg.godRaysEnabled ?? true) && (
                <div className="space-y-2 pt-0.5">
                  <SliderControl
                    label="Beam Intensity"
                    value={cfg.godRaysIntensity ?? 0.52}
                    min={0}
                    max={1.4}
                    step={0.02}
                    display={`${Math.round((cfg.godRaysIntensity ?? 0.52) * 100)}%`}
                    accent="#DEC37E"
                    onChange={(v) => patchPost({ godRaysIntensity: v })}
                  />
                  <SliderControl
                    label="Floating Air Dust"
                    value={cfg.atmosphericDust ?? 0.5}
                    min={0}
                    max={1.0}
                    step={0.05}
                    display={`${Math.round((cfg.atmosphericDust ?? 0.5) * 100)}%`}
                    accent="#DEC37E"
                    onChange={(v) => patchPost({ atmosphericDust: v })}
                  />
                </div>
              )}
            </div>

            {/* Cinema Motion Blur */}
            <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Wind size={13} className="text-[#6398B5]" />
                  <span>Cinema Motion Blur</span>
                </div>
                <ToggleSwitch
                  checked={Boolean(cfg.motionBlurEnabled)}
                  onChange={(next) => patchPost({ motionBlurEnabled: next }, true)}
                  accent="#6398B5"
                  ariaLabel="Toggle Cinema Motion Blur"
                />
              </div>
              {cfg.motionBlurEnabled && (
                <SliderControl
                  label="Shutter Blur"
                  value={cfg.motionBlurStrength ?? 0.45}
                  min={0.1}
                  max={1.2}
                  step={0.05}
                  display={`${Math.round((cfg.motionBlurStrength ?? 0.45) * 100)}%`}
                  accent="#6398B5"
                  onChange={(v) => patchPost({ motionBlurStrength: v })}
                />
              )}
            </div>

            {/* Sun Lens Flare */}
            <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Sun size={13} className="text-[#6398B5]" />
                  <span>Sun Lens Flare</span>
                </div>
                <ToggleSwitch
                  checked={cfg.lensFlareEnabled}
                  onChange={(next) => patchPost({ lensFlareEnabled: next }, true)}
                  accent="#6398B5"
                  ariaLabel="Toggle Sun Lens Flare"
                />
              </div>

              {cfg.lensFlareEnabled && (
                <div className="space-y-2 pt-0.5">
                  <SliderControl
                    label="Flare Intensity"
                    value={cfg.lensFlareIntensity}
                    min={0}
                    max={2.0}
                    step={0.02}
                    display={`${Math.round(cfg.lensFlareIntensity * 100)}%`}
                    accent="#6398B5"
                    onChange={(v) => patchPost({ lensFlareIntensity: v })}
                  />
                  <SliderControl
                    label="Optical Ghosts"
                    value={cfg.lensFlareGhosts}
                    min={0}
                    max={1.5}
                    step={0.02}
                    display={`${Math.round(cfg.lensFlareGhosts * 100)}%`}
                    accent="#6398B5"
                    onChange={(v) => patchPost({ lensFlareGhosts: v })}
                  />
                  <SliderControl
                    label="Halo & Streaks"
                    value={cfg.lensFlareHalo}
                    min={0}
                    max={1.5}
                    step={0.02}
                    display={`${Math.round(cfg.lensFlareHalo * 100)}%`}
                    accent="#6398B5"
                    onChange={(v) => patchPost({ lensFlareHalo: v })}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Advanced & Renderer Performance */}
      <div className="space-y-2 p-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            {showAdvanced ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <SlidersHorizontal size={12} className="text-[#5A8770]" />
            <span>Advanced &amp; Quality</span>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#3E6450] dark:text-[#7FA992] tabular-nums">
            {store.viewportResolutionScale}× · {store.viewportShadowQuality.toUpperCase()} ·{' '}
            {(cfg.toneMapping ?? 'agx').toUpperCase()}
          </span>
        </button>

        {showAdvanced && (
          <div className="space-y-2.5 pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
            {cfg.enabled && (
              <div className="space-y-2 pb-2 border-b border-[#BAC4BB]/60 dark:border-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
                    Tone Mapper
                  </span>
                  <div className="inline-flex rounded-lg bg-[#E7ECE5] dark:bg-[#161A17] p-0.5">
                    {(['agx', 'aces'] as const).map((tm) => {
                      const active = (cfg.toneMapping ?? 'agx') === tm;
                      return (
                        <button
                          key={tm}
                          type="button"
                          onClick={() => patchPost({ toneMapping: tm }, true)}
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

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
                    Anti-Shimmer (TRAA)
                  </span>
                  <ToggleSwitch
                    checked={Boolean(cfg.traaEnabled)}
                    onChange={(next) => patchPost({ traaEnabled: next }, true)}
                    accent="#5A8770"
                    ariaLabel="Toggle Temporal Anti-Aliasing (TRAA)"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
                      Crisp Detail (RCAS)
                    </span>
                    <ToggleSwitch
                      checked={Boolean(cfg.sharpenEnabled)}
                      onChange={(next) => patchPost({ sharpenEnabled: next }, true)}
                      accent="#5A8770"
                      ariaLabel="Toggle RCAS Sharpening"
                    />
                  </div>
                  {Boolean(cfg.sharpenEnabled) && (
                    <SliderControl
                      label="Sharpness"
                      value={cfg.sharpenStrength ?? 0.35}
                      min={0.05}
                      max={1.0}
                      step={0.05}
                      display={`${Math.round((cfg.sharpenStrength ?? 0.35) * 100)}%`}
                      accent="#5A8770"
                      onChange={(v) => patchPost({ sharpenStrength: v })}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
                      Filmic 3D LUT
                    </span>
                    <ToggleSwitch
                      checked={cfg.lutEnabled ?? true}
                      onChange={(next) => patchPost({ lutEnabled: next }, true)}
                      accent="#DEC37E"
                      ariaLabel="Toggle 3D LUT Color Transform"
                    />
                  </div>
                  {(cfg.lutEnabled ?? true) && (
                    <SliderControl
                      label="LUT Blend"
                      value={cfg.lutIntensity ?? 0.36}
                      min={0.05}
                      max={1.0}
                      step={0.05}
                      display={`${Math.round((cfg.lutIntensity ?? 0.36) * 100)}%`}
                      accent="#DEC37E"
                      onChange={(v) => patchPost({ lutIntensity: v })}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
                    Lens Fringe (Chromatic)
                  </span>
                  <ToggleSwitch
                    checked={Boolean(cfg.chromaticAberrationEnabled)}
                    onChange={(next) => patchPost({ chromaticAberrationEnabled: next }, true)}
                    accent="#DEC37E"
                    ariaLabel="Toggle Chromatic Aberration"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
              <Gauge size={12} className="text-[#5A8770]" />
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
                {resolutionOptions.map((scale) => {
                  const active = store.viewportResolutionScale === scale;
                  return (
                    <button
                      key={scale}
                      type="button"
                      onClick={() => store.setViewportResolutionScale(scale)}
                      className={`py-1 rounded-lg text-[10px] font-bold tabular-nums border transition-colors ${
                        active
                          ? 'border-[#5A8770] bg-[#5A8770]/18 text-[#3E6450] dark:text-[#7FA992]'
                          : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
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
                {shadowOptions.map((opt) => {
                  const active = store.viewportShadowQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => store.setViewportShadowQuality(opt.id)}
                      className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                        active
                          ? 'border-[#DEC37E] bg-[#DEC37E]/18 text-[#856A28] dark:text-[#DEC37E]'
                          : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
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
                          ? 'border-[#CF8B57] bg-[#CF8B57]/18 text-[#CF8B57]'
                          : 'border-transparent bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

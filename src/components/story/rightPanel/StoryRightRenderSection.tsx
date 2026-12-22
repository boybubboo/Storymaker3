import React, { useState } from 'react';
import {
  Aperture,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudSun,
  Download,
  Film,
  Focus,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {
  toggleSplitCompare,
  useSplitCompare,
} from '../../../three/rendering/splitCompareStore';
import { LightShaftTunePopover } from '../../shared/LightShaftTunePopover';
import { COLOR_GRADING_PRESETS } from '../../../data/postProcessingPresets';
import {
  createDefaultStoryCinemaRender,
  type StoryCinemaPresetId,
  type StoryCinemaRenderSettings,
  type StoryLookSettings,
  type StorySceneState,
  type StoryShadowQuality,
} from '../../../types/maker';
import {
  computeStoryExportDimensions,
  createDefaultStoryRenderExport,
  downloadBlobUrl,
  estimateExportSizeMb,
  formatDurationCompact,
  formatFileSize,
  resolveExportRange,
  type StoryRenderExportSettings,
  type StoryRenderFormat,
  type StoryRenderMotionBlurSamples,
  type StoryRenderProgress,
  type StoryRenderQualityId,
  type StoryRenderResolutionId,
  type StoryRenderResult,
  type StoryRenderSupersample,
  type StoryStillPreviewResult,
} from '../../../three/story/storyCinemaExport';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  resolveStoryCinemaSettings,
  resolveStoryFrameAspect,
  STORY_CINEMA_PRESETS,
} from '../storyHelpers';
import { STORY_CINEMA_IBL_PRESETS } from '../../../three/story/storyCinemaEnvironment';
import { SliderNumericPair } from './StoryRightShared';

type RenderSubTab = 'lighting' | 'skinAtmo' | 'lens';

const EXPORT_FORMAT_OPTIONS: { id: StoryRenderFormat; label: string }[] = [
  { id: 'webm', label: 'WebM' },
  { id: 'mp4', label: 'MP4' },
  { id: 'pngZip', label: 'PNG Zip' },
];

const EXPORT_RES_OPTIONS: { id: StoryRenderResolutionId; label: string }[] = [
  { id: '720p', label: '720p' },
  { id: '1080p', label: '1080p' },
  { id: '1440p', label: '1440p' },
  { id: '4k', label: '4K' },
];

const EXPORT_FPS_OPTIONS: (24 | 30 | 60)[] = [24, 30, 60];
const EXPORT_SSAA_OPTIONS: { value: StoryRenderSupersample; label: string }[] = [
  { value: 1, label: '1×' },
  { value: 1.5, label: '1.5×' },
  { value: 2, label: '2×' },
];
const EXPORT_MBLUR_OPTIONS: { value: StoryRenderMotionBlurSamples; label: string }[] = [
  { value: 1, label: 'Off' },
  { value: 2, label: '2×' },
  { value: 4, label: '4×' },
];
const EXPORT_QUALITY_OPTIONS: { id: StoryRenderQualityId; label: string; rate: string }[] = [
  { id: 'standard', label: 'Standard', rate: '8M' },
  { id: 'high', label: 'High', rate: '16M' },
  { id: 'master', label: 'Master', rate: '32M' },
];

const RIM_COLOR_SWATCHES = [
  { hex: '#FFE4A8', label: 'Warm Gold' },
  { hex: '#FF9F5A', label: 'Sunset Amber' },
  { hex: '#93C5FD', label: 'Moonlight' },
  { hex: '#A7F3D0', label: 'Forest Mist' },
];

const SSS_TINT_SWATCHES = [
  { hex: '#E86442', label: 'Warm Peach' },
  { hex: '#D94A4A', label: 'Rosy Ear' },
  { hex: '#F28C52', label: 'Golden Fur' },
  { hex: '#C45A72', label: 'Berry Skin' },
];

const BEAM_COLOR_SWATCHES = [
  { hex: '#FFE6A8', label: 'Sun Gold' },
  { hex: '#FFB86C', label: 'Dusk Amber' },
  { hex: '#CFE8FF', label: 'Moonbeam' },
  { hex: '#C8F5D4', label: 'Forest Glade' },
];

const GROUND_BOUNCE_SWATCHES = [
  { hex: '#5B7F3B', label: 'Mossy Glade' },
  { hex: '#8C5B32', label: 'Forest Leaf' },
  { hex: '#C89B6C', label: 'Warm Sand' },
  { hex: '#7FA0B8', label: 'Cool Stone' },
];

const DEPTH_MIST_SWATCHES = [
  { hex: '#9AC2AE', label: 'Forest Mist' },
  { hex: '#AFC8DC', label: 'Blue Ridge' },
  { hex: '#D99E72', label: 'Dusk Haze' },
  { hex: '#CBD5E1', label: 'Studio Air' },
];

const SHADOW_QUALITY_OPTIONS: { id: StoryShadowQuality; label: string; res: string }[] = [
  { id: 'low', label: 'Low', res: '512' },
  { id: 'medium', label: 'Med', res: '1K' },
  { id: 'high', label: 'High', res: '2K' },
  { id: 'ultra', label: 'Ultra', res: '4K' },
];

const CompactSwitch: React.FC<{
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}> = ({ checked, onToggle, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors ${
      checked
        ? 'bg-[#2E7D4F] border-[#52A875]'
        : 'bg-slate-300 dark:bg-[#0B160F] border-slate-400/60 dark:border-[#365B43]'
    }`}
  >
    <span
      className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-[15px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);

const EffectRow: React.FC<{
  label: string;
  enabled: boolean;
  summary?: string;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onToggleEnabled: () => void;
  hasDetails?: boolean;
  resetAction?: {
    onReset: () => void;
    title: string;
    ariaLabel: string;
  };
  children?: React.ReactNode;
}> = ({
  label,
  enabled,
  summary,
  expanded = false,
  onToggleExpand,
  onToggleEnabled,
  resetAction,
  children,
  hasDetails = Boolean(children),
}) => (
  <div className="group/effect py-1.5 first:pt-0 last:pb-0 border-t first:border-t-0 border-[#365B43]/35">
    <div className="flex items-center justify-between gap-2">
      {hasDetails && onToggleExpand ? (
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center gap-1.5 min-w-0 text-left group"
        >
          {expanded && enabled ? (
            <ChevronDown size={12} className="text-emerald-800/70 dark:text-[#9CB0A3] shrink-0" />
          ) : (
            <ChevronRight size={12} className="text-emerald-800/70 dark:text-[#9CB0A3] shrink-0" />
          )}
          <span
            className={`text-[11px] font-extrabold truncate transition-colors ${
              enabled
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-[#9CB0A3] group-hover:text-slate-900 dark:group-hover:text-white'
            }`}
          >
            {label}
          </span>
        </button>
      ) : (
        <span
          className={`text-[11px] font-extrabold truncate pl-[18px] ${
            enabled ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-[#9CB0A3]'
          }`}
        >
          {label}
        </span>
      )}

      <div className="flex items-center gap-1.5 shrink-0">
        {resetAction && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              resetAction.onReset();
            }}
            title={resetAction.title}
            aria-label={resetAction.ariaLabel}
            className="p-0.5 rounded-md text-emerald-900/70 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#F3C454] hover:bg-black/5 dark:hover:bg-white/10 opacity-0 group-hover/effect:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454]/70 transition-opacity duration-150"
          >
            <RotateCcw size={11} />
          </button>
        )}
        {enabled && summary && !expanded && (
          <span className="text-[10px] font-mono tabular-nums text-emerald-900/75 dark:text-[#F3C454]/90 whitespace-nowrap">
            {summary}
          </span>
        )}
        <CompactSwitch
          checked={enabled}
          onToggle={onToggleEnabled}
          ariaLabel={`Toggle ${label}`}
        />
      </div>
    </div>

    {enabled && expanded && children && (
      <div className="mt-2 pl-4 space-y-2">{children}</div>
    )}
  </div>
);

const ColorSwatchRow: React.FC<{
  label: string;
  value: string;
  swatches: { hex: string; label: string }[];
  onChange: (hex: string) => void;
}> = ({ label, value, swatches, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">{label}</span>
    <div className="flex items-center gap-1.5">
      {swatches.map((sw) => (
        <button
          key={sw.hex}
          type="button"
          title={sw.label}
          aria-label={`Set ${label.toLowerCase()} to ${sw.label}`}
          onClick={() => onChange(sw.hex)}
          className={`w-5 h-5 rounded-md border-2 transition-transform hover:scale-110 ${
            value.toLowerCase() === sw.hex.toLowerCase()
              ? 'border-[#F3C454] scale-105'
              : 'border-[#365B43]'
          }`}
          style={{ backgroundColor: sw.hex }}
        />
      ))}
      <input
        type="color"
        aria-label={`Custom ${label.toLowerCase()}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-6 rounded cursor-pointer border border-[#365B43] bg-transparent p-0"
      />
    </div>
  </div>
);

interface StoryRightRenderSectionProps {
  sceneState: StorySceneState;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
  onApplyCinemaPreset: (presetId: StoryCinemaPresetId) => void;
  renderExportSettings?: StoryRenderExportSettings;
  stillPreview?: StoryStillPreviewResult | null;
  isRenderingStill?: boolean;
  renderProgress?: StoryRenderProgress | null;
  renderResult?: StoryRenderResult | null;
  renderError?: string | null;
  onUpdateRenderExportSettings?: (patch: Partial<StoryRenderExportSettings>) => void;
  onPreviewStill?: () => void;
  onClearStillPreview?: () => void;
  onStartVideoRender?: () => void;
  onCancelVideoRender?: () => void;
  onClearRenderResult?: () => void;
}

export const StoryRightRenderSection: React.FC<StoryRightRenderSectionProps> = ({
  sceneState,
  onUpdateLook,
  onApplyCinemaPreset,
  renderExportSettings,
  stillPreview = null,
  isRenderingStill = false,
  renderProgress = null,
  renderResult = null,
  renderError = null,
  onUpdateRenderExportSettings,
  onPreviewStill,
  onClearStillPreview,
  onStartVideoRender,
  onCancelVideoRender,
  onClearRenderResult,
}) => {
  const [activeTab, setActiveTab] = useState<RenderSubTab>('lighting');
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showDomeTune, setShowDomeTune] = useState(false);
  const [showShadowCanopy, setShowShadowCanopy] = useState(false);
  const [showColorTune, setShowColorTune] = useState(false);
  const [showAdvancedOptics, setShowAdvancedOptics] = useState(false);
  const [stillLightboxOpen, setStillLightboxOpen] = useState(false);
  const [showAdvancedExport, setShowAdvancedExport] = useState(false);
  const splitCompare = useSplitCompare();
  const cinema = resolveStoryCinemaSettings(sceneState.look);
  const exportCfg = renderExportSettings ?? createDefaultStoryRenderExport();
  const isVideoBusy = Boolean(renderProgress);
  const isAnyBusy = isVideoBusy || isRenderingStill;

  const targetAspect = resolveStoryFrameAspect(sceneState.look);
  const exportDims = computeStoryExportDimensions(
    exportCfg.resolution,
    targetAspect.ratio,
    16 / 9,
    exportCfg.supersample,
  );
  const exportRange = resolveExportRange(exportCfg, sceneState.duration);
  const estimatedMb = estimateExportSizeMb(exportCfg, sceneState.duration);
  const totalExportFrames = Math.max(1, Math.round(exportRange.durationSec * exportCfg.fps));

  const patchExport = (patch: Partial<StoryRenderExportSettings>) => {
    onUpdateRenderExportSettings?.(patch);
  };

  const patchCinema = (patch: Partial<StoryCinemaRenderSettings>) => {
    onUpdateLook({
      cinema: {
        ...cinema,
        ...patch,
      },
    });
  };

  const toggleRowExpanded = (key: string, isEnabled: boolean, enableIfOff?: () => void) => {
    if (!isEnabled && enableIfOff) {
      enableIfOff();
      setExpandedRows((prev) => ({ ...prev, [key]: true }));
      return;
    }
    setExpandedRows((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleEffectWithAutoExpand = (key: string, current: boolean, applyNext: (next: boolean) => void) => {
    const next = !current;
    applyNext(next);
    if (next) {
      setExpandedRows((prev) => ({ ...prev, [key]: true }));
    }
  };

  const heroPresets = STORY_CINEMA_PRESETS.filter((p) => p.id !== 'standard');
  const isStandard = cinema.presetId === 'standard';
  const shadowQualityLabel =
    SHADOW_QUALITY_OPTIONS.find((o) => o.id === cinema.shadowQuality)?.res ?? '2K';

  return (
    <div className="space-y-3">
      {/* 1. One-Click Cinema Looks + Split Compare */}
      <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] min-w-0">
            <Sparkles size={13} className="shrink-0" />
            <span className="truncate">Cinema Looks</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => toggleSplitCompare()}
              aria-pressed={splitCompare.active}
              title="Compare Before / After split preview"
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                splitCompare.active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <SplitSquareHorizontal size={11} />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={() => onApplyCinemaPreset('standard')}
              title="Switch to lightweight real-time viewport"
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                isStandard ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              Standard
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {heroPresets.map((preset) => {
            const active = cinema.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyCinemaPreset(preset.id)}
                className={`p-2 rounded-xl border-2 text-left space-y-1 transition-colors ${
                  active
                    ? 'bg-[#F3C454]/20 border-[#F3C454]'
                    : 'bg-[#E3EFE0]/70 dark:bg-[#0A150F] border-[#365B43]/80 hover:border-[#F3C454]/70'
                }`}
              >
                <div
                  className="h-3 w-full rounded-md border border-[#365B43]"
                  style={{
                    background: `linear-gradient(120deg, ${preset.swatchA}, ${preset.swatchB})`,
                  }}
                />
                <div className="text-[11px] font-extrabold leading-tight text-slate-900 dark:text-white">
                  {preset.label}
                </div>
                <div className="text-[9px] leading-snug text-slate-600 dark:text-[#9CB0A3] line-clamp-2">
                  {preset.tagline}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Focused Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Render Settings Categories"
        className="grid grid-cols-3 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'lighting'}
          onClick={() => setActiveTab('lighting')}
          className={`py-1.5 px-1.5 rounded-xl text-[10px] font-black flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
            activeTab === 'lighting' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
          }`}
        >
          <Sun size={11} className="shrink-0" />
          <span>Light &amp; Depth</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'skinAtmo'}
          onClick={() => setActiveTab('skinAtmo')}
          className={`py-1.5 px-1.5 rounded-xl text-[10px] font-black flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
            activeTab === 'skinAtmo' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
          }`}
        >
          <CloudSun size={11} className="shrink-0" />
          <span>Skin &amp; Air</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'lens'}
          onClick={() => setActiveTab('lens')}
          className={`py-1.5 px-1.5 rounded-xl text-[10px] font-black flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
            activeTab === 'lens' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
          }`}
        >
          <Aperture size={11} className="shrink-0" />
          <span>Lens &amp; Color</span>
        </button>
      </div>

      {/* TAB 1: LIGHT & DEPTH */}
      {activeTab === 'lighting' && (
        <div className="space-y-2.5">
          {/* Studio Lighting Dome */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                Lighting Dome
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLook({
                      soloLightId: sceneState.look.soloLightId === 'ibl' ? null : 'ibl',
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[9px] font-black uppercase whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    sceneState.look.soloLightId === 'ibl' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                  title="Solo Environment Light / IBL (turn all other lights off)"
                >
                  {sceneState.look.soloLightId === 'ibl' ? 'Solo On' : 'Solo'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {STORY_CINEMA_IBL_PRESETS.map((dome) => {
                const active = cinema.iblPreset === dome.id;
                return (
                  <button
                    key={dome.id}
                    type="button"
                    onClick={() => patchCinema({ iblPreset: dome.id })}
                    className={`p-1.5 rounded-lg border text-left space-y-1 transition-colors ${
                      active
                        ? 'bg-[#F3C454]/20 border-[#F3C454] text-slate-900 dark:text-[#F3C454]'
                        : 'bg-[#E3EFE0]/65 dark:bg-[#0A150F] border-[#365B43] text-slate-700 dark:text-[#DCE8DC] hover:border-[#F3C454]/60'
                    }`}
                  >
                    <div
                      className="h-2.5 w-full rounded-sm border border-black/30"
                      style={{
                        background: `linear-gradient(180deg, ${dome.swatchTop}, ${dome.swatchBottom})`,
                      }}
                    />
                    <div className="text-[9px] font-extrabold truncate whitespace-nowrap">
                      {dome.label}
                    </div>
                  </button>
                );
              })}
            </div>

            <SliderNumericPair
              label="Dome Brightness"
              value={cinema.iblIntensity}
              min={0}
              max={2.2}
              step={0.05}
              onChange={(iblIntensity) => patchCinema({ iblIntensity })}
            />

            <button
              type="button"
              onClick={() => setShowDomeTune((v) => !v)}
              className="w-full flex items-center justify-between pt-1 border-t border-[#365B43]/35 text-[10px] font-bold text-emerald-900/75 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#F3C454]"
            >
              <span>Catchlight Angle</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                {cinema.iblRotationDeg}°
                {showDomeTune ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </span>
            </button>
            {showDomeTune && (
              <SliderNumericPair
                label="Catchlight Rotation"
                value={cinema.iblRotationDeg}
                min={0}
                max={360}
                step={5}
                unit="°"
                onChange={(iblRotationDeg) => patchCinema({ iblRotationDeg })}
              />
            )}
          </section>

          {/* Surface Reflections & Depth Shadows (progressive rows) */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] pb-1">
              Depth, Shadows &amp; Reflections
            </div>

            <EffectRow
              label="Grounded Crevice Shadows"
              enabled={cinema.gtaoEnabled}
              summary={`${Math.round(cinema.gtaoIntensity * 100)}%`}
              expanded={Boolean(expandedRows.gtao)}
              onToggleExpand={() =>
                toggleRowExpanded('gtao', cinema.gtaoEnabled, () =>
                  patchCinema({ gtaoEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('gtao', cinema.gtaoEnabled, (next) =>
                  patchCinema({ gtaoEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Crevice Depth"
                value={cinema.gtaoIntensity}
                min={0.1}
                max={1.6}
                step={0.05}
                onChange={(gtaoIntensity) => patchCinema({ gtaoIntensity })}
              />
              <SliderNumericPair
                label="Shadow Reach"
                value={cinema.gtaoRadius}
                min={0.25}
                max={2.0}
                step={0.05}
                unit="m"
                onChange={(gtaoRadius) => patchCinema({ gtaoRadius })}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                  Block Glare in Crevices
                </span>
                <CompactSwitch
                  checked={cinema.gtaoSpecularOcclusion ?? true}
                  onToggle={() =>
                    patchCinema({
                      gtaoSpecularOcclusion: !(cinema.gtaoSpecularOcclusion ?? true),
                    })
                  }
                  ariaLabel="Toggle Block Glare in Crevices"
                />
              </div>
            </EffectRow>

            <EffectRow
              label="Surface Reflections"
              enabled={cinema.ssrEnabled}
              summary={(cinema.ssrStochastic ?? true) ? 'Soft Glossy' : 'Mirror'}
              expanded={Boolean(expandedRows.ssr)}
              onToggleExpand={() =>
                toggleRowExpanded('ssr', cinema.ssrEnabled, () => patchCinema({ ssrEnabled: true }))
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('ssr', cinema.ssrEnabled, (next) =>
                  patchCinema({ ssrEnabled: next })
                )
              }
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => patchCinema({ ssrStochastic: true })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    (cinema.ssrStochastic ?? true) ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Soft Glossy
                </button>
                <button
                  type="button"
                  onClick={() => patchCinema({ ssrStochastic: false })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    !(cinema.ssrStochastic ?? true) ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Crisp Mirror
                </button>
              </div>
              <SliderNumericPair
                label="Reflection Mix"
                value={cinema.ssrIntensity}
                min={0.1}
                max={1.2}
                step={0.05}
                onChange={(ssrIntensity) => patchCinema({ ssrIntensity })}
              />
            </EffectRow>

            <EffectRow
              label="Global Illumination (Bounce)"
              enabled={cinema.ssgiEnabled}
              summary={`${Math.round(cinema.ssgiIntensity * 100)}%`}
              expanded={Boolean(expandedRows.ssgi)}
              onToggleExpand={() =>
                toggleRowExpanded('ssgi', cinema.ssgiEnabled, () =>
                  patchCinema({ ssgiEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('ssgi', cinema.ssgiEnabled, (next) =>
                  patchCinema({ ssgiEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Bounce Strength"
                value={cinema.ssgiIntensity}
                min={0.1}
                max={1.8}
                step={0.05}
                onChange={(ssgiIntensity) => patchCinema({ ssgiIntensity })}
              />
              <SliderNumericPair
                label="Bounce Radius"
                value={cinema.ssgiRadius}
                min={2.0}
                max={12.0}
                step={0.5}
                unit="m"
                onChange={(ssgiRadius) => patchCinema({ ssgiRadius })}
              />
            </EffectRow>

            <EffectRow
              label="Micro Contact Shadows"
              enabled={cinema.contactShadowsEnabled}
              summary={`${Math.round(cinema.contactShadowIntensity * 100)}%`}
              expanded={Boolean(expandedRows.contactShadows)}
              onToggleExpand={() =>
                toggleRowExpanded('contactShadows', cinema.contactShadowsEnabled, () =>
                  patchCinema({ contactShadowsEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand(
                  'contactShadows',
                  cinema.contactShadowsEnabled,
                  (next) => patchCinema({ contactShadowsEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Contact Strength"
                value={cinema.contactShadowIntensity}
                min={0.1}
                max={1.0}
                step={0.05}
                onChange={(contactShadowIntensity) => patchCinema({ contactShadowIntensity })}
              />
            </EffectRow>
          </section>

          {/* Silhouette Rim Light & Collapsible Shadows/Canopy */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                Silhouette Rim Light
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateLook({
                    soloLightId: sceneState.look.soloLightId === 'rim' ? null : 'rim',
                  })
                }
                className={`px-2 py-0.5 rounded text-[9px] font-black uppercase whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  sceneState.look.soloLightId === 'rim' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
                title="Solo Cinema Rim Light (turn all other lights off)"
              >
                {sceneState.look.soloLightId === 'rim' ? 'Solo On' : 'Solo'}
              </button>
            </div>

            <SliderNumericPair
              label="Rim Strength"
              value={cinema.rimLightIntensity}
              min={0}
              max={2.2}
              step={0.05}
              onChange={(rimLightIntensity) => patchCinema({ rimLightIntensity })}
            />

            <ColorSwatchRow
              label="Rim Tint"
              value={cinema.rimLightColor}
              swatches={RIM_COLOR_SWATCHES}
              onChange={(rimLightColor) => patchCinema({ rimLightColor })}
            />

            <div className="pt-1.5 border-t border-[#365B43]/35">
              <button
                type="button"
                onClick={() => setShowShadowCanopy((v) => !v)}
                className="w-full flex items-center justify-between text-[10px] font-extrabold text-emerald-900/80 dark:text-[#CBE3C8]/85 hover:text-emerald-950 dark:hover:text-[#F3C454]"
              >
                <span className="inline-flex items-center gap-1">
                  {showShadowCanopy ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>Shadow Quality &amp; Leaf Canopy</span>
                </span>
                <span className="font-mono tabular-nums text-[9px] text-emerald-900/70 dark:text-[#F3C454]/85">
                  {shadowQualityLabel}
                  {cinema.canopyGoboEnabled ? ' · Canopy' : ''}
                </span>
              </button>

              {showShadowCanopy && (
                <div className="space-y-2.5 pt-2">
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                      Shadow Map Resolution
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {SHADOW_QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchCinema({ shadowQuality: opt.id })}
                          className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                            cinema.shadowQuality === opt.id
                              ? EMBOSSED_TAB_YELLOW
                              : EMBOSSED_TAB_DARKER
                          }`}
                        >
                          <div>{opt.label}</div>
                          <div className="text-[8px] opacity-75">{opt.res}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <EffectRow
                    label="Dappled Canopy Shadows"
                    enabled={cinema.canopyGoboEnabled}
                    expanded={Boolean(expandedRows.canopyGobo ?? cinema.canopyGoboEnabled)}
                    onToggleExpand={() =>
                      toggleRowExpanded('canopyGobo', cinema.canopyGoboEnabled, () =>
                        patchCinema({ canopyGoboEnabled: true })
                      )
                    }
                    onToggleEnabled={() =>
                      toggleEffectWithAutoExpand(
                        'canopyGobo',
                        cinema.canopyGoboEnabled,
                        (next) => patchCinema({ canopyGoboEnabled: next })
                      )
                    }
                  >
                    <SliderNumericPair
                      label="Leaf Density"
                      value={cinema.canopyGoboDensity}
                      min={0.2}
                      max={0.85}
                      step={0.02}
                      onChange={(canopyGoboDensity) => patchCinema({ canopyGoboDensity })}
                    />
                    <SliderNumericPair
                      label="Shadow Scale"
                      value={cinema.canopyGoboScale}
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      onChange={(canopyGoboScale) => patchCinema({ canopyGoboScale })}
                    />
                    <SliderNumericPair
                      label="Breeze Sway"
                      value={cinema.canopyGoboSway}
                      min={0}
                      max={1.5}
                      step={0.05}
                      onChange={(canopyGoboSway) => patchCinema({ canopyGoboSway })}
                    />
                  </EffectRow>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SKIN, VOLUMETRIC AIR & FOCUS */}
      {activeTab === 'skinAtmo' && (
        <div className="space-y-2.5">
          {/* Character Skin, Fur & Eyes */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] pb-1">
              Character Skin, Fur &amp; Eyes
            </div>

            <EffectRow
              label="Subsurface Skin Glow"
              enabled={cinema.skinSssEnabled}
              summary={`${Math.round(cinema.skinSssStrength * 100)}%`}
              expanded={Boolean(expandedRows.skinSss)}
              onToggleExpand={() =>
                toggleRowExpanded('skinSss', cinema.skinSssEnabled, () =>
                  patchCinema({ skinSssEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('skinSss', cinema.skinSssEnabled, (next) =>
                  patchCinema({ skinSssEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Scatter Strength"
                value={cinema.skinSssStrength}
                min={0.05}
                max={1.5}
                step={0.05}
                onChange={(skinSssStrength) => patchCinema({ skinSssStrength })}
              />
              <SliderNumericPair
                label="Shadow Wrap"
                value={cinema.skinSssWrap}
                min={0.1}
                max={0.9}
                step={0.02}
                onChange={(skinSssWrap) => patchCinema({ skinSssWrap })}
              />
              <ColorSwatchRow
                label="Subsurface Tint"
                value={cinema.skinSssTint}
                swatches={SSS_TINT_SWATCHES}
                onChange={(skinSssTint) => patchCinema({ skinSssTint })}
              />
            </EffectRow>

            <EffectRow
              label="Velvet & Peach-Fuzz Sheen"
              enabled={cinema.velvetSheenEnabled}
              summary={`${Math.round(cinema.velvetSheenStrength * 100)}%`}
              expanded={Boolean(expandedRows.velvet)}
              onToggleExpand={() =>
                toggleRowExpanded('velvet', cinema.velvetSheenEnabled, () =>
                  patchCinema({ velvetSheenEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('velvet', cinema.velvetSheenEnabled, (next) =>
                  patchCinema({ velvetSheenEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Sheen Strength"
                value={cinema.velvetSheenStrength}
                min={0.05}
                max={1.4}
                step={0.05}
                onChange={(velvetSheenStrength) => patchCinema({ velvetSheenStrength })}
              />
            </EffectRow>

            <EffectRow
              label="Wet Cornea Eye Sparkle"
              enabled={cinema.wetEyesEnabled}
              hasDetails={false}
              onToggleEnabled={() => patchCinema({ wetEyesEnabled: !cinema.wetEyesEnabled })}
            />

            <EffectRow
              label="Tactile Felt & Clay Grain"
              enabled={cinema.tactileGrainEnabled}
              summary={`${Math.round(cinema.tactileGrainStrength * 100)}%`}
              expanded={Boolean(expandedRows.tactileGrain)}
              onToggleExpand={() =>
                toggleRowExpanded('tactileGrain', cinema.tactileGrainEnabled, () =>
                  patchCinema({ tactileGrainEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('tactileGrain', cinema.tactileGrainEnabled, (next) =>
                  patchCinema({ tactileGrainEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Micro-Surface Detail"
                value={cinema.tactileGrainStrength}
                min={0.05}
                max={1.5}
                step={0.05}
                onChange={(tactileGrainStrength) => patchCinema({ tactileGrainStrength })}
              />
            </EffectRow>

            <EffectRow
              label="Ground Contact Bounce"
              enabled={cinema.groundBounceEnabled}
              summary={`${Math.round(cinema.groundBounceStrength * 100)}%`}
              expanded={Boolean(expandedRows.groundBounce)}
              onToggleExpand={() =>
                toggleRowExpanded('groundBounce', cinema.groundBounceEnabled, () =>
                  patchCinema({ groundBounceEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('groundBounce', cinema.groundBounceEnabled, (next) =>
                  patchCinema({ groundBounceEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Upward Bounce"
                value={cinema.groundBounceStrength}
                min={0.05}
                max={1.5}
                step={0.05}
                onChange={(groundBounceStrength) => patchCinema({ groundBounceStrength })}
              />
              <ColorSwatchRow
                label="Floor Tint"
                value={cinema.groundBounceColor}
                swatches={GROUND_BOUNCE_SWATCHES}
                onChange={(groundBounceColor) => patchCinema({ groundBounceColor })}
              />
            </EffectRow>
          </section>

          {/* Volumetric Air & Sunbeams */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1">
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                <CloudSun size={12} />
                <span>Atmosphere &amp; Sunbeams</span>
              </div>
              <LightShaftTunePopover
                theme="story"
                preferredSide="left"
                compact
                softness={cinema.volumetricBeamSoftness ?? 0.62}
                defaultSoftness={0.62}
                onChangeSoftness={(volumetricBeamSoftness) =>
                  patchCinema({ volumetricBeamSoftness })
                }
                motesEnabled={cinema.dustMotesEnabled}
                onToggleMotes={(dustMotesEnabled) => patchCinema({ dustMotesEnabled })}
                moteDensity={cinema.dustMotesDensity}
                defaultMoteDensity={0.65}
                moteMin={0.1}
                moteMax={1.5}
                onChangeMoteDensity={(dustMotesDensity) =>
                  patchCinema({ dustMotesDensity })
                }
              />
            </div>

            <EffectRow
              label="3D Volumetric Sunbeams"
              enabled={cinema.volumetricBeamsEnabled}
              summary={`${Math.round(cinema.volumetricBeamIntensity * 100)}%`}
              expanded={Boolean(expandedRows.volBeams)}
              onToggleExpand={() =>
                toggleRowExpanded('volBeams', cinema.volumetricBeamsEnabled, () =>
                  patchCinema({ volumetricBeamsEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand(
                  'volBeams',
                  cinema.volumetricBeamsEnabled,
                  (next) => patchCinema({ volumetricBeamsEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Shaft Intensity"
                value={cinema.volumetricBeamIntensity}
                min={0.05}
                max={1.5}
                step={0.05}
                onChange={(volumetricBeamIntensity) => patchCinema({ volumetricBeamIntensity })}
              />
              <ColorSwatchRow
                label="Beam Color"
                value={cinema.volumetricBeamColor}
                swatches={BEAM_COLOR_SWATCHES}
                onChange={(volumetricBeamColor) => patchCinema({ volumetricBeamColor })}
              />
            </EffectRow>

            <EffectRow
              label="Screen-Space God Rays"
              enabled={Boolean(sceneState.look.godRaysEnabled)}
              summary={`${Math.round((sceneState.look.godRaysIntensity ?? 0.6) * 100)}%`}
              expanded={Boolean(expandedRows.godRays)}
              onToggleExpand={() =>
                toggleRowExpanded('godRays', Boolean(sceneState.look.godRaysEnabled), () =>
                  onUpdateLook({ godRaysEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand(
                  'godRays',
                  Boolean(sceneState.look.godRaysEnabled),
                  (next) => onUpdateLook({ godRaysEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="God Ray Strength"
                value={sceneState.look.godRaysIntensity ?? 0.6}
                min={0.05}
                max={1.5}
                step={0.05}
                onChange={(godRaysIntensity) => onUpdateLook({ godRaysIntensity })}
              />
            </EffectRow>

            {(() => {
              const defCinema = createDefaultStoryCinemaRender();
              const isDepthMistModified =
                Math.abs(cinema.depthMistDensity - defCinema.depthMistDensity) > 0.01 ||
                Math.abs((cinema.depthMistNearStart ?? 3.2) - (defCinema.depthMistNearStart ?? 3.2)) > 0.05 ||
                Math.abs((cinema.depthMistFalloff ?? 1.0) - (defCinema.depthMistFalloff ?? 1.0)) > 0.02 ||
                (cinema.depthMistColor || '#A8C7B8').toLowerCase() !== defCinema.depthMistColor.toLowerCase();
              return (
            <EffectRow
              label="Atmospheric Depth Mist"
              enabled={cinema.depthMistEnabled}
              summary={`${Math.round(cinema.depthMistDensity * 100)}%`}
              expanded={Boolean(expandedRows.depthMist)}
              onToggleExpand={() =>
                toggleRowExpanded('depthMist', cinema.depthMistEnabled, () =>
                  patchCinema({ depthMistEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('depthMist', cinema.depthMistEnabled, (next) =>
                  patchCinema({ depthMistEnabled: next })
                )
              }
              resetAction={
                isDepthMistModified
                  ? {
                      onReset: () =>
                        patchCinema({
                          depthMistDensity: defCinema.depthMistDensity,
                          depthMistNearStart: defCinema.depthMistNearStart,
                          depthMistFalloff: defCinema.depthMistFalloff,
                          depthMistColor: defCinema.depthMistColor,
                        }),
                      title: 'Reset atmospheric depth mist to defaults',
                      ariaLabel: 'Reset atmospheric depth mist to defaults',
                    }
                  : undefined
              }
            >
              <SliderNumericPair
                label="Mist Density"
                value={cinema.depthMistDensity}
                min={0.05}
                max={1.2}
                step={0.04}
                onChange={(depthMistDensity) => patchCinema({ depthMistDensity })}
              />
              <SliderNumericPair
                label="Near Clear Zone"
                value={cinema.depthMistNearStart ?? 3.2}
                min={0}
                max={18}
                step={0.2}
                unit="m"
                onChange={(depthMistNearStart) => patchCinema({ depthMistNearStart })}
              />
              <SliderNumericPair
                label="Backdrop Falloff"
                value={cinema.depthMistFalloff ?? 1.0}
                min={0.25}
                max={2.0}
                step={0.05}
                onChange={(depthMistFalloff) => patchCinema({ depthMistFalloff })}
              />
              <ColorSwatchRow
                label="Mist Tone"
                value={cinema.depthMistColor}
                swatches={DEPTH_MIST_SWATCHES}
                onChange={(depthMistColor) => patchCinema({ depthMistColor })}
              />
            </EffectRow>
              );
            })()}
          </section>

          {/* Cinema Bokeh Focus */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43]">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] pb-1">
              <Focus size={12} />
              <span>Focus &amp; Depth of Field</span>
            </div>

            <EffectRow
              label="Cinema Bokeh Focus"
              enabled={cinema.cinemaDofEnabled}
              summary={cinema.cinemaDofAutoFocus ? 'Auto Hero' : `${cinema.cinemaDofFocusDistance.toFixed(1)}m`}
              expanded={Boolean(expandedRows.dof)}
              onToggleExpand={() =>
                toggleRowExpanded('dof', cinema.cinemaDofEnabled, () =>
                  patchCinema({ cinemaDofEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('dof', cinema.cinemaDofEnabled, (next) =>
                  patchCinema({ cinemaDofEnabled: next })
                )
              }
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => patchCinema({ cinemaDofAutoFocus: true })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    cinema.cinemaDofAutoFocus ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Auto-Focus Hero
                </button>
                <button
                  type="button"
                  onClick={() => patchCinema({ cinemaDofAutoFocus: false })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    !cinema.cinemaDofAutoFocus ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Manual Focus
                </button>
              </div>

              {!cinema.cinemaDofAutoFocus && (
                <SliderNumericPair
                  label="Focus Distance"
                  value={cinema.cinemaDofFocusDistance}
                  min={0.8}
                  max={30.0}
                  step={0.2}
                  unit="m"
                  onChange={(cinemaDofFocusDistance) => patchCinema({ cinemaDofFocusDistance })}
                />
              )}

              <SliderNumericPair
                label="Bokeh Blur (Aperture)"
                value={cinema.cinemaDofAperture}
                min={0.4}
                max={5.5}
                step={0.1}
                onChange={(cinemaDofAperture) => patchCinema({ cinemaDofAperture })}
              />

              <SliderNumericPair
                label="Sharp Focus Depth"
                value={cinema.cinemaDofFocusRange}
                min={0.8}
                max={12.0}
                step={0.2}
                unit="m"
                onChange={(cinemaDofFocusRange) => patchCinema({ cinemaDofFocusRange })}
              />
            </EffectRow>
          </section>
        </div>
      )}

      {/* TAB 3: LENS & COLOR */}
      {activeTab === 'lens' && (
        <div className="space-y-2.5">
          {/* Color Mood Presets + Collapsible Balance */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                Color Mood
              </span>
              <CompactSwitch
                checked={cinema.colorGradingEnabled}
                onToggle={() =>
                  patchCinema({ colorGradingEnabled: !cinema.colorGradingEnabled })
                }
                ariaLabel="Toggle Color Mood"
              />
            </div>

            {cinema.colorGradingEnabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {COLOR_GRADING_PRESETS.slice(0, 8).map((grade) => {
                    const active = cinema.colorGradingPreset === grade.id;
                    return (
                      <button
                        key={grade.id}
                        type="button"
                        onClick={() =>
                          patchCinema({
                            colorGradingEnabled: true,
                            colorGradingPreset: grade.id,
                            saturation: grade.values.saturation,
                            temperature: grade.values.temperature,
                            highlightsWarmth: grade.values.highlightsWarmth,
                            shadowsCoolness: grade.values.shadowsCoolness,
                          })
                        }
                        className={`px-2 py-1 rounded-lg border text-left flex items-center gap-1.5 text-[10px] font-extrabold transition-colors ${
                          active
                            ? 'bg-[#F3C454]/20 border-[#F3C454] text-slate-900 dark:text-[#F3C454]'
                            : 'bg-[#E3EFE0]/65 dark:bg-[#0A150F] border-[#365B43] text-slate-700 dark:text-[#DCE8DC] hover:border-[#F3C454]/60'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-sm shrink-0 border border-black/30"
                          style={{
                            background: `linear-gradient(135deg, ${grade.swatchA}, ${grade.swatchB})`,
                          }}
                        />
                        <span className="truncate">{grade.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowColorTune((v) => !v)}
                  className="w-full flex items-center justify-between pt-1 border-t border-[#365B43]/35 text-[10px] font-bold text-emerald-900/75 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#F3C454]"
                >
                  <span>Fine-Tune Color Balance</span>
                  {showColorTune ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>

                {showColorTune && (
                  <div className="space-y-2 pt-0.5">
                    <SliderNumericPair
                      label="Temperature"
                      value={cinema.temperature}
                      min={-0.6}
                      max={0.6}
                      step={0.02}
                      onChange={(temperature) => patchCinema({ temperature })}
                    />
                    <SliderNumericPair
                      label="Saturation"
                      value={cinema.saturation}
                      min={-0.8}
                      max={0.6}
                      step={0.02}
                      onChange={(saturation) => patchCinema({ saturation })}
                    />
                    <SliderNumericPair
                      label="Warm Highlights"
                      value={cinema.highlightsWarmth}
                      min={-0.5}
                      max={0.5}
                      step={0.02}
                      onChange={(highlightsWarmth) => patchCinema({ highlightsWarmth })}
                    />
                    <SliderNumericPair
                      label="Cool Shadows"
                      value={cinema.shadowsCoolness}
                      min={-0.5}
                      max={0.5}
                      step={0.02}
                      onChange={(shadowsCoolness) => patchCinema({ shadowsCoolness })}
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Camera Motion & Film Finish (clean collapsible rows) */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] pb-1">
              <Film size={12} />
              <span>Camera Motion &amp; Film Feel</span>
            </div>

            <EffectRow
              label="Cinema Motion Blur"
              enabled={Boolean(cinema.motionBlurEnabled)}
              summary={`${Math.round((cinema.motionBlurStrength ?? 0.45) * 100)}%`}
              expanded={Boolean(expandedRows.motionBlur)}
              onToggleExpand={() =>
                toggleRowExpanded('motionBlur', Boolean(cinema.motionBlurEnabled), () =>
                  patchCinema({ motionBlurEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand(
                  'motionBlur',
                  Boolean(cinema.motionBlurEnabled),
                  (next) => patchCinema({ motionBlurEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Shutter Blur"
                value={cinema.motionBlurStrength ?? 0.45}
                min={0.1}
                max={1.2}
                step={0.05}
                onChange={(motionBlurStrength) => patchCinema({ motionBlurStrength })}
              />
            </EffectRow>

            <EffectRow
              label="Soft Bloom Glow"
              enabled={Boolean(sceneState.look.bloomEnabled)}
              hasDetails={false}
              onToggleEnabled={() =>
                onUpdateLook({ bloomEnabled: !(sceneState.look.bloomEnabled ?? false) })
              }
            />

            <EffectRow
              label="Frame Vignette"
              enabled={Boolean(sceneState.look.vignetteEnabled)}
              hasDetails={false}
              onToggleEnabled={() =>
                onUpdateLook({ vignetteEnabled: !(sceneState.look.vignetteEnabled ?? false) })
              }
            />

            <EffectRow
              label="35mm Halation & Pro-Mist"
              enabled={cinema.halationEnabled}
              summary={`${Math.round(cinema.halationIntensity * 100)}%`}
              expanded={Boolean(expandedRows.halation)}
              onToggleExpand={() =>
                toggleRowExpanded('halation', cinema.halationEnabled, () =>
                  patchCinema({ halationEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('halation', cinema.halationEnabled, (next) =>
                  patchCinema({ halationEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Halation Glow"
                value={cinema.halationIntensity}
                min={0.05}
                max={1.2}
                step={0.04}
                onChange={(halationIntensity) => patchCinema({ halationIntensity })}
              />
            </EffectRow>

            <EffectRow
              label="Cinema Film Grain"
              enabled={cinema.filmGrainEnabled}
              summary={`${Math.round(cinema.filmGrainIntensity * 100)}%`}
              expanded={Boolean(expandedRows.filmGrain)}
              onToggleExpand={() =>
                toggleRowExpanded('filmGrain', cinema.filmGrainEnabled, () =>
                  patchCinema({ filmGrainEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('filmGrain', cinema.filmGrainEnabled, (next) =>
                  patchCinema({ filmGrainEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Grain Amount"
                value={cinema.filmGrainIntensity}
                min={0.02}
                max={0.22}
                step={0.01}
                onChange={(filmGrainIntensity) => patchCinema({ filmGrainIntensity })}
              />
            </EffectRow>

            <EffectRow
              label="Handheld Camera Breath"
              enabled={cinema.cameraBreathEnabled}
              summary={`${Math.round(cinema.cameraBreathIntensity * 100)}%`}
              expanded={Boolean(expandedRows.camBreath)}
              onToggleExpand={() =>
                toggleRowExpanded('camBreath', cinema.cameraBreathEnabled, () =>
                  patchCinema({ cameraBreathEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('camBreath', cinema.cameraBreathEnabled, (next) =>
                  patchCinema({ cameraBreathEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Steadicam Sway"
                value={cinema.cameraBreathIntensity}
                min={0.1}
                max={1.5}
                step={0.05}
                onChange={(cameraBreathIntensity) => patchCinema({ cameraBreathIntensity })}
              />
            </EffectRow>

            <EffectRow
              label="Optical Lens Flare"
              enabled={cinema.lensFlareEnabled}
              summary={`${Math.round(cinema.lensFlareIntensity * 100)}%`}
              expanded={Boolean(expandedRows.lensFlare)}
              onToggleExpand={() =>
                toggleRowExpanded('lensFlare', cinema.lensFlareEnabled, () =>
                  patchCinema({ lensFlareEnabled: true })
                )
              }
              onToggleEnabled={() =>
                toggleEffectWithAutoExpand('lensFlare', cinema.lensFlareEnabled, (next) =>
                  patchCinema({ lensFlareEnabled: next })
                )
              }
            >
              <SliderNumericPair
                label="Flare Intensity"
                value={cinema.lensFlareIntensity}
                min={0.05}
                max={1.0}
                step={0.05}
                onChange={(lensFlareIntensity) => patchCinema({ lensFlareIntensity })}
              />
            </EffectRow>
          </section>

          {/* Collapsible Advanced Optics & Tone Mapper */}
          <section className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <button
              type="button"
              onClick={() => setShowAdvancedOptics((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                {showAdvancedOptics ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <SlidersHorizontal size={11} />
                <span>Advanced Optics &amp; Tone</span>
              </span>
              <span className="text-[9px] font-mono font-bold tabular-nums text-emerald-900/70 dark:text-[#CBE3C8]/80 whitespace-nowrap">
                {cinema.toneMapping.toUpperCase()}
                {cinema.traaEnabled ? ' · TRAA' : ''}
              </span>
            </button>

            {showAdvancedOptics && (
              <div className="space-y-2 pt-1.5 border-t border-[#365B43]/35">
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'agx', label: 'AgX Filmic' },
                      { id: 'aces', label: 'ACES Cinema' },
                    ] as const
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() => patchCinema({ toneMapping: tm.id })}
                      className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                        cinema.toneMapping === tm.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>

                <EffectRow
                  label="3D Cinema LUT"
                  enabled={cinema.lutEnabled}
                  summary={`${Math.round(cinema.lutIntensity * 100)}%`}
                  expanded={Boolean(expandedRows.lut)}
                  onToggleExpand={() =>
                    toggleRowExpanded('lut', cinema.lutEnabled, () =>
                      patchCinema({ lutEnabled: true })
                    )
                  }
                  onToggleEnabled={() =>
                    toggleEffectWithAutoExpand('lut', cinema.lutEnabled, (next) =>
                      patchCinema({ lutEnabled: next })
                    )
                  }
                >
                  <SliderNumericPair
                    label="LUT Blend"
                    value={cinema.lutIntensity}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(lutIntensity) => patchCinema({ lutIntensity })}
                  />
                </EffectRow>

                <EffectRow
                  label="Anti-Shimmer (TRAA)"
                  enabled={cinema.traaEnabled}
                  hasDetails={false}
                  onToggleEnabled={() => patchCinema({ traaEnabled: !cinema.traaEnabled })}
                />

                <EffectRow
                  label="Crisp Detail (Sharpen)"
                  enabled={cinema.sharpenEnabled}
                  summary={`${Math.round(cinema.sharpenStrength * 100)}%`}
                  expanded={Boolean(expandedRows.sharpen)}
                  onToggleExpand={() =>
                    toggleRowExpanded('sharpen', cinema.sharpenEnabled, () =>
                      patchCinema({ sharpenEnabled: true })
                    )
                  }
                  onToggleEnabled={() =>
                    toggleEffectWithAutoExpand('sharpen', cinema.sharpenEnabled, (next) =>
                      patchCinema({ sharpenEnabled: next })
                    )
                  }
                >
                  <SliderNumericPair
                    label="Sharpen Strength"
                    value={cinema.sharpenStrength}
                    min={0.05}
                    max={0.8}
                    step={0.02}
                    onChange={(sharpenStrength) => patchCinema({ sharpenStrength })}
                  />
                </EffectRow>

                <EffectRow
                  label="Lens Fringe (Chromatic)"
                  enabled={cinema.chromaticAberrationEnabled}
                  summary={`${Math.round(cinema.chromaticAberrationIntensity * 100)}%`}
                  expanded={Boolean(expandedRows.ca)}
                  onToggleExpand={() =>
                    toggleRowExpanded('ca', cinema.chromaticAberrationEnabled, () =>
                      patchCinema({ chromaticAberrationEnabled: true })
                    )
                  }
                  onToggleEnabled={() =>
                    toggleEffectWithAutoExpand(
                      'ca',
                      cinema.chromaticAberrationEnabled,
                      (next) => patchCinema({ chromaticAberrationEnabled: next })
                    )
                  }
                >
                  <SliderNumericPair
                    label="Fringe Amount"
                    value={cinema.chromaticAberrationIntensity}
                    min={0.04}
                    max={0.5}
                    step={0.02}
                    onChange={(chromaticAberrationIntensity) =>
                      patchCinema({ chromaticAberrationIntensity })
                    }
                  />
                </EffectRow>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. Offline Still Preview & Deterministic Movie Export */}
      <section className="p-2.5 rounded-xl bg-[#D1E2CE]/80 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Film size={13} />
            <span>Export Movie</span>
          </div>
          <span className="text-[10px] font-bold tabular-nums text-emerald-900/75 dark:text-[#CBE3C8]/75 whitespace-nowrap">
            {exportDims.width}×{exportDims.height} · {exportCfg.fps} fps
          </span>
        </div>

        {/* Format */}
        <div className="grid grid-cols-3 gap-1">
          {EXPORT_FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isAnyBusy}
              onClick={() => patchExport({ format: opt.id })}
              className={`py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                exportCfg.format === opt.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Resolution */}
        <div className="grid grid-cols-4 gap-1">
          {EXPORT_RES_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isAnyBusy}
              onClick={() => patchExport({ resolution: opt.id })}
              className={`py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                exportCfg.resolution === opt.id ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* FPS + Range */}
        <div className="grid grid-cols-2 gap-1.5">
          <div className="space-y-1">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-900/70 dark:text-[#CBE3C8]/70">
              Frame Rate
            </span>
            <div className="grid grid-cols-3 gap-1">
              {EXPORT_FPS_OPTIONS.map((fpsVal) => (
                <button
                  key={fpsVal}
                  type="button"
                  disabled={isAnyBusy}
                  onClick={() => patchExport({ fps: fpsVal })}
                  className={`py-1 rounded-md text-[10px] font-extrabold tabular-nums whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    exportCfg.fps === fpsVal ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                  } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {fpsVal}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-900/70 dark:text-[#CBE3C8]/70">
              Range
            </span>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={isAnyBusy}
                onClick={() => patchExport({ rangeMode: 'full' })}
                className={`py-1 rounded-md text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  exportCfg.rangeMode === 'full' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                Full
              </button>
              <button
                type="button"
                disabled={isAnyBusy}
                onClick={() => patchExport({ rangeMode: 'custom' })}
                className={`py-1 rounded-md text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  exportCfg.rangeMode === 'custom' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                In–Out
              </button>
            </div>
          </div>
        </div>

        {exportCfg.rangeMode === 'custom' && (
          <div className="space-y-1.5 pt-0.5">
            <SliderNumericPair
              label="In Point"
              value={Math.round(exportCfg.rangeStart * 100)}
              min={0}
              max={95}
              step={1}
              unit="%"
              onChange={(v) =>
                patchExport({
                  rangeStart: Math.min(v / 100, exportCfg.rangeEnd - 0.02),
                })
              }
            />
            <SliderNumericPair
              label="Out Point"
              value={Math.round(exportCfg.rangeEnd * 100)}
              min={5}
              max={100}
              step={1}
              unit="%"
              onChange={(v) =>
                patchExport({
                  rangeEnd: Math.max(v / 100, exportCfg.rangeStart + 0.02),
                })
              }
            />
          </div>
        )}

        {/* Expandable Cinema Fidelity Controls */}
        <button
          type="button"
          onClick={() => setShowAdvancedExport((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-extrabold text-emerald-900/80 dark:text-[#CBE3C8]/80 hover:text-emerald-950 dark:hover:text-[#F3C454] pt-0.5"
        >
          <span>Cinema Fidelity &amp; Bitrate</span>
          <span>{showAdvancedExport ? 'Hide' : 'Show'}</span>
        </button>

        {showAdvancedExport && (
          <div className="space-y-2 pt-0.5 border-t border-[#365B43]/35">
            <div className="space-y-1 pt-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-900/70 dark:text-[#CBE3C8]/70">
                  Supersampling
                </span>
                <span className="text-[9px] font-bold tabular-nums text-emerald-900/65 dark:text-[#CBE3C8]/65">
                  {exportDims.internalWidth}×{exportDims.internalHeight}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {EXPORT_SSAA_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isAnyBusy}
                    onClick={() => patchExport({ supersample: opt.value })}
                    className={`py-1 rounded-md text-[10px] font-extrabold tabular-nums whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                      exportCfg.supersample === opt.value ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                    } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-900/70 dark:text-[#CBE3C8]/70">
                Motion Blur Sub-Frames
              </span>
              <div className="grid grid-cols-3 gap-1">
                {EXPORT_MBLUR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isAnyBusy}
                    onClick={() => patchExport({ motionBlurSamples: opt.value })}
                    className={`py-1 rounded-md text-[10px] font-extrabold tabular-nums whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                      exportCfg.motionBlurSamples === opt.value
                        ? EMBOSSED_TAB_GREEN
                        : EMBOSSED_TAB_DARK
                    } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {exportCfg.format !== 'pngZip' && (
              <div className="space-y-1">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-900/70 dark:text-[#CBE3C8]/70">
                  Bitrate Quality
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {EXPORT_QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => patchExport({ quality: opt.id })}
                      className={`py-1 rounded-md text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                        exportCfg.quality === opt.id ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                      } ${isAnyBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {opt.label} {opt.rate}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quiet Export Summary Line */}
        <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums text-emerald-900/70 dark:text-[#CBE3C8]/70 pt-0.5">
          <span>
            {totalExportFrames} frames · {formatDurationCompact(exportRange.durationSec)}
          </span>
          <span>~{estimatedMb >= 10 ? estimatedMb.toFixed(0) : estimatedMb.toFixed(1)} MB</span>
        </div>

        {/* Single-Frame Still Preview Card */}
        {stillPreview && (
          <div className="rounded-lg overflow-hidden border-2 border-[#365B43] bg-[#0B140E] space-y-1.5 pb-1.5">
            <div
              className="relative w-full mx-auto bg-black overflow-hidden cursor-pointer group"
              style={{
                aspectRatio: `${stillPreview.width} / ${stillPreview.height}`,
                maxHeight: 170,
              }}
              onClick={() => setStillLightboxOpen(true)}
              title="Click to inspect full-screen still preview"
            >
              <img
                src={stillPreview.dataUrl}
                alt="Rendered single-frame cinema preview"
                className="w-full h-full object-contain block"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStillLightboxOpen(true);
                }}
                aria-label="Expand still preview"
                className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-[#F3C454] hover:bg-black/90 transition-colors"
              >
                <Maximize2 size={12} />
              </button>
            </div>
            <div className="px-2 flex items-center justify-between gap-1.5">
              <span className="text-[9px] font-bold tabular-nums text-[#CBE3C8]/80 truncate">
                {stillPreview.width}×{stillPreview.height} · {(stillPreview.renderMs / 1000).toFixed(1)}s · {stillPreview.playheadSec.toFixed(1)}s
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlobUrl(
                      stillPreview.dataUrl,
                      `story-still-${stillPreview.width}x${stillPreview.height}.png`,
                    )
                  }
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Download size={10} />
                  <span>PNG</span>
                </button>
                {onClearStillPreview && (
                  <button
                    type="button"
                    onClick={onClearStillPreview}
                    aria-label="Dismiss still preview"
                    className={`p-0.5 rounded-md ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Active Video Render Progress */}
        {renderProgress ? (
          <div className="p-2 rounded-lg bg-[#0A140D] border border-[#365B43] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-extrabold text-[#F3C454] tabular-nums">
              <span className="truncate">
                {renderProgress.phase === 'preparing'
                  ? 'Preparing frame…'
                  : renderProgress.phase === 'encoding'
                    ? 'Finalizing video…'
                    : renderProgress.phase === 'zipping'
                      ? 'Packing PNG zip…'
                      : `Frame ${renderProgress.currentFrame} / ${renderProgress.totalFrames}`}
              </span>
              <span>{Math.round(renderProgress.percent)}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#1C3223] overflow-hidden">
              <div
                className="h-full bg-[#F3C454] transition-all duration-150"
                style={{ width: `${Math.max(2, Math.min(100, renderProgress.percent))}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[9px] font-bold tabular-nums text-[#CBE3C8]/75">
              <span>
                Elapsed {formatDurationCompact(renderProgress.elapsedSec)}
                {renderProgress.etaSec > 0 ? ` · ETA ${formatDurationCompact(renderProgress.etaSec)}` : ''}
              </span>
              <button
                type="button"
                onClick={onCancelVideoRender}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Square size={9} />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[auto_1fr] gap-1.5">
            <button
              type="button"
              disabled={!onPreviewStill || isRenderingStill}
              onClick={onPreviewStill}
              title="Render a single offline cinema frame at the current playhead to inspect final quality"
              className={`px-2.5 py-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} ${
                !onPreviewStill || isRenderingStill ? 'opacity-60 cursor-not-allowed' : ''
              }`}
            >
              <Camera size={13} />
              <span>{isRenderingStill ? 'Rendering…' : 'Preview Still'}</span>
            </button>
            <button
              type="button"
              disabled={!onStartVideoRender || isRenderingStill}
              onClick={onStartVideoRender}
              className={`px-3 py-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW} ${
                !onStartVideoRender || isRenderingStill ? 'opacity-60 cursor-not-allowed' : ''
              }`}
            >
              <Film size={13} />
              <span>{exportCfg.format === 'pngZip' ? 'Export Frames' : 'Render Video'}</span>
            </button>
          </div>
        )}

        {renderError && (
          <div className="px-2 py-1.5 rounded-lg bg-[#3A1616] border border-[#8E3232] text-[10px] font-bold text-[#FFD5D5]">
            {renderError}
          </div>
        )}

        {/* Completed Render Card */}
        {renderResult && !renderProgress && (
          <div className="rounded-lg border-2 border-[#4B7E58] bg-[#0B140E] overflow-hidden space-y-1.5 pb-2">
            {renderResult.format !== 'pngZip' && (
              <video
                src={renderResult.url}
                controls
                playsInline
                className="w-full block bg-black"
                style={{ maxHeight: 165 }}
              />
            )}
            <div className="px-2 pt-1 space-y-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1 text-[10px] font-extrabold text-[#B8F2C7] min-w-0">
                  <CheckCircle2 size={12} className="shrink-0" />
                  <span className="truncate">{renderResult.filename}</span>
                </div>
                {onClearRenderResult && (
                  <button
                    type="button"
                    onClick={onClearRenderResult}
                    aria-label="Dismiss render result"
                    className="text-[#CBE3C8]/70 hover:text-white shrink-0"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="text-[9px] font-bold tabular-nums text-[#CBE3C8]/75">
                {renderResult.width}×{renderResult.height} · {renderResult.frameCount}f @ {renderResult.fps} fps · {formatFileSize(renderResult.sizeBytes)} · {formatDurationCompact(renderResult.elapsedSec)}
              </div>
              {renderResult.usedFallbackMime && (
                <div className="text-[9px] font-semibold text-[#F3C454]/90">
                  Saved as WebM because this browser cannot record native MP4.
                </div>
              )}
              <button
                type="button"
                onClick={() => downloadBlobUrl(renderResult.url, renderResult.filename)}
                className={`w-full py-1.5 rounded-lg text-[10px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Download size={12} />
                <span>Download Again</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Reset Cinema Settings */}
      <button
        type="button"
        onClick={() => onUpdateLook({ cinema: createDefaultStoryCinemaRender() })}
        className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
      >
        <RotateCcw size={12} />
        <span>Reset Cinema Settings</span>
      </button>

      {/* Full-Screen Single-Frame Still Lightbox */}
      {stillLightboxOpen && stillPreview && (
        <div
          className="fixed inset-0 z-[120] bg-black/92 flex flex-col items-center justify-center p-4 gap-3"
          onClick={() => setStillLightboxOpen(false)}
        >
          <div
            className="relative max-w-[94vw] max-h-[82vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={stillPreview.dataUrl}
              alt="Full-screen cinema still preview"
              className="max-w-[94vw] max-h-[82vh] object-contain rounded-lg border-2 border-[#365B43] shadow-2xl"
            />
          </div>
          <div
            className="flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0F1C14] border-2 border-[#365B43]"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[11px] font-bold tabular-nums text-[#CBE3C8] whitespace-nowrap">
              {stillPreview.width}×{stillPreview.height}
              {stillPreview.supersample > 1
                ? ` (from ${stillPreview.internalWidth}×${stillPreview.internalHeight})`
                : ''}{' '}
              · {(stillPreview.renderMs / 1000).toFixed(1)}s · Playhead {stillPreview.playheadSec.toFixed(2)}s
            </span>
            <button
              type="button"
              onClick={() =>
                downloadBlobUrl(
                  stillPreview.dataUrl,
                  `story-still-${stillPreview.width}x${stillPreview.height}.png`,
                )
              }
              className={`px-3 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            >
              <Download size={12} />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={() => setStillLightboxOpen(false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <X size={12} />
              <span>Close</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

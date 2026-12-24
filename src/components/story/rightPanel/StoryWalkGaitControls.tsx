import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Footprints,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  CustomClipSlot,
  StoryWalkGaitPresetId,
  StoryWalkGaitSettings,
} from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  getGaitPresetsForCategory,
  loadStoryWalkGaitPresetOverrides,
  normalizeWalkGait,
  saveStoryWalkGaitPresetOverrides,
  STORY_WALK_GAIT_PRESETS,
  type StoryGaitCategory,
  type StoryWalkGaitPresetOverride,
} from '../storyWalkGait';
import { SliderNumericPair } from './StoryRightShared';

interface StoryWalkGaitControlsProps {
  slot?: CustomClipSlot;
  autoTravel: boolean;
  isBackward?: boolean;
  gait?: StoryWalkGaitSettings | null;
  speed?: number;
  onChangeAutoTravel: (next: boolean) => void;
  onChangeGait: (
    next: StoryWalkGaitSettings,
    recommendedSpeed?: number,
    category?: StoryGaitCategory
  ) => void;
  onChangeSpeed?: (nextSpeed: number) => void;
}

const CollapsibleSubGroup: React.FC<{
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, summary, open, onToggle, children }) => (
  <div className="border-t border-[#365B43]/50 first:border-t-0">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full py-1.5 flex items-center justify-between gap-2 text-left text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#C5D8CB] hover:text-amber-800 dark:hover:text-[#F3C454] transition-colors"
    >
      <span className="inline-flex items-center gap-1 min-w-0">
        {open ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
        <span className="truncate">{title}</span>
      </span>
      {summary && (
        <span className="text-[9.5px] font-mono font-semibold normal-case tracking-normal tabular-nums text-slate-500 dark:text-[#8FA797] shrink-0">
          {summary}
        </span>
      )}
    </button>
    {open && <div className="pb-2 pt-0.5 space-y-2">{children}</div>}
  </div>
);

export const StoryWalkGaitControls: React.FC<StoryWalkGaitControlsProps> = ({
  slot,
  autoTravel,
  isBackward = false,
  gait,
  speed,
  onChangeAutoTravel,
  onChangeGait,
  onChangeSpeed,
}) => {
  const defaultCategory: StoryGaitCategory = slot === 'run' ? 'run' : 'walk';
  const [category, setCategory] = useState<StoryGaitCategory>(defaultCategory);
  const [presetsOpen, setPresetsOpen] = useState(true);
  const [controllersOpen, setControllersOpen] = useState(true);
  const [strideOpen, setStrideOpen] = useState(true);
  const [postureOpen, setPostureOpen] = useState(false);
  const [bodyArmsOpen, setBodyArmsOpen] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [presetOverrides, setPresetOverrides] = useState<
    Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>>
  >(() => loadStoryWalkGaitPresetOverrides());
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    setCategory(slot === 'run' ? 'run' : 'walk');
  }, [slot]);

  const current = normalizeWalkGait(gait);
  const categoryPresets = getGaitPresetsForCategory(category, presetOverrides);
  const allPresets = STORY_WALK_GAIT_PRESETS;
  const activePresetBase =
    allPresets.find((p) => p.id === current.styleId) ??
    categoryPresets[0] ??
    allPresets[0];
  const activePresetId = activePresetBase.id;
  const activePresetOverride = presetOverrides[activePresetId];
  const activeEffectivePreset = {
    ...activePresetBase,
    recommendedSpeed:
      activePresetOverride?.recommendedSpeed ?? activePresetBase.recommendedSpeed,
    gait: activePresetOverride
      ? normalizeWalkGait({
          ...activePresetBase.gait,
          ...activePresetOverride.gait,
          styleId: activePresetBase.id,
        })
      : activePresetBase.gait,
  };

  const patchGait = (patch: Partial<StoryWalkGaitSettings>) => {
    onChangeGait(
      normalizeWalkGait({
        ...current,
        ...patch,
      }),
      undefined,
      activePresetBase.category
    );
  };

  const handleSelectCategory = (nextCat: StoryGaitCategory) => {
    setCategory(nextCat);
    if (activePresetBase.category !== nextCat) {
      const nextList = getGaitPresetsForCategory(nextCat, presetOverrides);
      const firstPreset = nextList[0];
      if (firstPreset) {
        onChangeGait(
          normalizeWalkGait({ ...firstPreset.gait }),
          firstPreset.recommendedSpeed,
          nextCat
        );
      }
    }
  };

  const handleSaveOverPreset = () => {
    const nextOverrides: Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>> = {
      ...presetOverrides,
      [activePresetId]: {
        recommendedSpeed: speed ?? activeEffectivePreset.recommendedSpeed,
        gait: normalizeWalkGait({ ...current, styleId: activePresetId }),
      },
    };
    setPresetOverrides(nextOverrides);
    saveStoryWalkGaitPresetOverrides(nextOverrides);
    setSaveFeedback(`Saved over "${activePresetBase.shortLabel}" preset`);
    setTimeout(() => setSaveFeedback(null), 2600);
  };

  const handleResetSinglePreset = () => {
    const nextOverrides = { ...presetOverrides };
    delete nextOverrides[activePresetId];
    setPresetOverrides(nextOverrides);
    saveStoryWalkGaitPresetOverrides(nextOverrides);
    onChangeGait(
      normalizeWalkGait({ ...activePresetBase.gait }),
      activePresetBase.recommendedSpeed,
      activePresetBase.category
    );
    setSaveFeedback(`Reset "${activePresetBase.shortLabel}" to factory default`);
    setTimeout(() => setSaveFeedback(null), 2400);
  };

  const effectiveSpeedDisplay = speed ?? activeEffectivePreset.recommendedSpeed;

  return (
    <div className="space-y-2">
      {/* 1. Walk & Run Presets — Directly below the locked preview */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setPresetsOpen((v) => !v)}
          aria-expanded={presetsOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-emerald-950 dark:text-[#F3C454] min-w-0">
            {presetsOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <Sparkles size={11} className="shrink-0" />
            <span className="truncate">Walk &amp; Run Presets</span>
          </span>
          <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] truncate shrink-0">
            {activePresetBase.shortLabel} · {activePresetBase.category === 'run' ? 'Run' : 'Walk'}
          </span>
        </button>

        {presetsOpen && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#C3D7C0]/60 dark:bg-[#122017] border border-[#365B43]">
              {(['walk', 'run'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`py-1 rounded text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-[#F3C454] text-[#171C18]'
                      : 'text-slate-700 dark:text-[#DCE8DC] hover:text-[#F3C454]'
                  }`}
                >
                  {cat === 'walk' ? 'Walking' : 'Running'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1 max-h-40 overflow-y-auto maker-scroll pr-0.5">
              {categoryPresets.map((preset) => {
                const selected = current.styleId === preset.id;
                const isCustom = Boolean(presetOverrides[preset.id]);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={isCustom ? `${preset.description} (Customized)` : preset.description}
                    onClick={() =>
                      onChangeGait(
                        normalizeWalkGait({ ...preset.gait }),
                        preset.recommendedSpeed,
                        preset.category
                      )
                    }
                    className={`relative py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold text-left truncate ${EMBOSSED_TAB_BASE} ${
                      selected ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    {preset.shortLabel}
                    {isCustom && (
                      <span
                        className={`ml-1 text-[9px] font-mono ${
                          selected ? 'text-[#171C18]/80' : 'text-[#F3C454]'
                        }`}
                        title="Saved custom preset"
                      >
                        *
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
              {activePresetBase.description}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleSaveOverPreset}
                className={`flex-1 py-1 px-2 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454] text-amber-800 dark:text-[#F3C454]`}
                title={`Save your current stride, gait, posture, body motion & speed over "${activePresetBase.shortLabel}"`}
              >
                <Save size={10} />
                <span className="truncate">
                  Save Over &ldquo;{activePresetBase.shortLabel}&rdquo;
                </span>
              </button>
              {activePresetOverride && (
                <button
                  type="button"
                  onClick={handleResetSinglePreset}
                  className={`py-1 px-2 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-rose-400 text-slate-600 dark:text-[#9CB0A3]`}
                  title={`Reset "${activePresetBase.shortLabel}" back to factory default`}
                >
                  <RotateCcw size={10} />
                  <span>Default</span>
                </button>
              )}
            </div>

            {saveFeedback && (
              <div className="text-[9.5px] font-bold text-emerald-900 dark:text-[#F3C454] bg-emerald-500/15 dark:bg-emerald-950/50 px-2 py-1 rounded border border-emerald-500/30 text-center">
                {saveFeedback}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Selected Preset Controllers (with collapsible sub-sections) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setControllersOpen((v) => !v)}
          aria-expanded={controllersOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
            {controllersOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <SlidersHorizontal size={11} className="text-[#F3C454] shrink-0" />
            <span className="truncate">{activePresetBase.label} Controls</span>
          </span>
          <span className="text-[10px] font-mono tabular-nums font-bold text-amber-800 dark:text-[#F3C454] shrink-0">
            {effectiveSpeedDisplay.toFixed(2)}x
          </span>
        </button>

        {controllersOpen && (
          <div className="px-2.5 pb-1.5 pt-1 border-t border-[#365B43]/50">
            <CollapsibleSubGroup
              title="Pace & Stride"
              summary={`${current.stepLength.toFixed(2)}x step`}
              open={strideOpen}
              onToggle={() => setStrideOpen((v) => !v)}
            >
              {onChangeSpeed && speed !== undefined && (
                <SliderNumericPair
                  label="Pace / Speed"
                  value={speed}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  unit="x"
                  defaultValue={activeEffectivePreset.recommendedSpeed}
                  onChange={onChangeSpeed}
                />
              )}
              <SliderNumericPair
                label="Step Length"
                value={current.stepLength}
                min={0.35}
                max={1.65}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.stepLength}
                onChange={(stepLength) => patchGait({ stepLength })}
              />
              <SliderNumericPair
                label="Bounce / Bob"
                value={current.bob}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.bob}
                onChange={(bob) => patchGait({ bob })}
              />
              <SliderNumericPair
                label="Knee Lift"
                value={current.kneeLift}
                min={0.4}
                max={1.7}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.kneeLift}
                onChange={(kneeLift) => patchGait({ kneeLift })}
              />
              <SliderNumericPair
                label="Feet Track (In ↔ Out)"
                value={current.feetSpreadDeg}
                min={-16}
                max={16}
                step={1}
                unit="°"
                defaultValue={activeEffectivePreset.gait.feetSpreadDeg}
                onChange={(feetSpreadDeg) => patchGait({ feetSpreadDeg })}
              />
            </CollapsibleSubGroup>

            <CollapsibleSubGroup
              title="Posture & Head Mood"
              summary={
                current.posture < -0.15
                  ? 'Proud'
                  : current.posture > 0.15
                  ? 'Hunched'
                  : 'Balanced'
              }
              open={postureOpen}
              onToggle={() => setPostureOpen((v) => !v)}
            >
              <SliderNumericPair
                label="Posture (Proud ↔ Hunched)"
                value={current.posture}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.posture}
                onChange={(posture) => patchGait({ posture })}
              />
              <SliderNumericPair
                label="Shoulders Back"
                value={current.shouldersBack}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.shouldersBack}
                onChange={(shouldersBack) => patchGait({ shouldersBack })}
              />
              <SliderNumericPair
                label="Head Tilt (Down ↔ Up)"
                value={current.headTilt}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.headTilt}
                onChange={(headTilt) => patchGait({ headTilt })}
              />
              <SliderNumericPair
                label="Head Sway Rhythm"
                value={current.headSway ?? 0.3}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.headSway ?? 0.3}
                onChange={(headSway) => patchGait({ headSway })}
              />
            </CollapsibleSubGroup>

            <CollapsibleSubGroup
              title="Body Movement & Arms"
              summary={`${current.armSwing.toFixed(1)}x arms`}
              open={bodyArmsOpen}
              onToggle={() => setBodyArmsOpen((v) => !v)}
            >
              <SliderNumericPair
                label="Side-to-Side Sway"
                value={current.sway}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.sway}
                onChange={(sway) => patchGait({ sway })}
              />
              <SliderNumericPair
                label="Torso Twist"
                value={current.torsoTwist ?? 1.0}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.torsoTwist ?? 1.0}
                onChange={(torsoTwist) => patchGait({ torsoTwist })}
              />
              <SliderNumericPair
                label="Drunk / Stagger Wobble"
                value={current.wobble ?? 0}
                min={0}
                max={1.5}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.wobble ?? 0}
                onChange={(wobble) => patchGait({ wobble })}
              />
              <SliderNumericPair
                label="Arm Swing"
                value={current.armSwing}
                min={0}
                max={1.85}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.armSwing}
                onChange={(armSwing) => patchGait({ armSwing })}
              />
              <SliderNumericPair
                label="Arm Height (Tuck ↔ Raise)"
                value={current.armHeight ?? 0}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.armHeight ?? 0}
                onChange={(armHeight) => patchGait({ armHeight })}
              />
            </CollapsibleSubGroup>
          </div>
        )}
      </div>

      {/* 3. Travel & Foot Lock (Collapsible) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setTravelOpen((v) => !v)}
          aria-expanded={travelOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
            {travelOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <Footprints size={11} className="text-[#2BB673] shrink-0" />
            <span className="truncate">Travel &amp; Foot Lock</span>
          </span>
          <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
            {autoTravel ? (isBackward ? 'Auto-Back' : 'Auto-Forward') : 'In-Place'}
          </span>
        </button>

        {travelOpen && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-1.5">
            <button
              type="button"
              onClick={() => onChangeAutoTravel(!autoTravel)}
              className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-between gap-1.5 ${EMBOSSED_TAB_BASE} ${
                autoTravel ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Footprints size={12} />
                <span>{isBackward ? 'Move Backward Automatically' : 'Move Forward Automatically'}</span>
              </span>
              <span className="font-mono text-[10px] uppercase">
                {autoTravel ? 'On' : 'In-Place'}
              </span>
            </button>
            <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-tight">
              {autoTravel
                ? 'Travel speed auto-locks to pace, leg length & step length so feet never slide.'
                : 'Moves in place (treadmill) unless you add transform keyframes.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

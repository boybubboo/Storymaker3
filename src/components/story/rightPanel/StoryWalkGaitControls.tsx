import React, { useState } from 'react';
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

  const current = normalizeWalkGait(gait);
  const walkPresets = getGaitPresetsForCategory('walk', presetOverrides);
  const runPresets = getGaitPresetsForCategory('run', presetOverrides);
  const allPresets = STORY_WALK_GAIT_PRESETS;
  const fallbackCategory: StoryGaitCategory = slot === 'run' ? 'run' : 'walk';
  const activePresetBase =
    allPresets.find((p) => p.id === current.styleId) ??
    (fallbackCategory === 'run' ? runPresets[0] : walkPresets[0]) ??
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

  const handleSelectPresetById = (presetId: StoryWalkGaitPresetId) => {
    const picked =
      walkPresets.find((p) => p.id === presetId) ??
      runPresets.find((p) => p.id === presetId);
    if (!picked) return;
    onChangeGait(
      normalizeWalkGait({ ...picked.gait }),
      picked.recommendedSpeed,
      picked.category
    );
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
    setSaveFeedback('Saved!');
    setTimeout(() => setSaveFeedback(null), 1800);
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
    setSaveFeedback('Reset');
    setTimeout(() => setSaveFeedback(null), 1600);
  };

  const effectiveSpeedDisplay = speed ?? activeEffectivePreset.recommendedSpeed;
  const gaitDropdownGroups: Array<{
    id: StoryGaitCategory;
    label: string;
    presets: typeof walkPresets;
  }> = [
    { id: 'walk', label: 'Walking', presets: walkPresets },
    { id: 'run', label: 'Running', presets: runPresets },
  ];

  return (
    <div className="space-y-1.5">
      {/* 1. Walk & Run Presets — 2 Compact Category Dropdowns Directly Below Viewer */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setPresetsOpen((v) => !v)}
          aria-expanded={presetsOpen}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-950 dark:text-[#F3C454] min-w-0">
            {presetsOpen ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
            <Sparkles size={10.5} className="shrink-0" />
            <span className="truncate">Walk &amp; Run Presets</span>
          </span>
          <span className="text-[10px] font-extrabold text-emerald-900 dark:text-[#DCE8DC] truncate max-w-[140px]">
            {activePresetBase.shortLabel}
            {activePresetOverride ? ' *' : ''}
          </span>
        </button>

        {presetsOpen && (
          <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-1.5">
            {/* 2 Dedicated Category Dropdowns (Walking | Running) */}
            <div className="grid grid-cols-2 gap-1.5">
              {gaitDropdownGroups.map((group) => {
                const isActiveCat = activePresetBase.category === group.id;
                const selectVal = isActiveCat ? activePresetId : '';
                return (
                  <label key={group.id} className="block space-y-0.5 min-w-0">
                    <span
                      className={`block text-[9px] font-black uppercase tracking-wider truncate ${
                        isActiveCat
                          ? 'text-amber-800 dark:text-[#F3C454]'
                          : 'text-slate-600 dark:text-[#8EA696]'
                      }`}
                    >
                      {group.label}
                    </span>
                    <select
                      aria-label={`${group.label} presets`}
                      value={selectVal}
                      onChange={(e) => {
                        const nextId = e.target.value as StoryWalkGaitPresetId;
                        if (nextId) handleSelectPresetById(nextId);
                      }}
                      className={`w-full px-1.5 py-1 rounded-lg text-[11px] font-bold truncate focus:outline-none transition-colors ${
                        isActiveCat
                          ? 'bg-[#E6F0E4] dark:bg-[#172B1F] border border-[#F3C454] text-slate-900 dark:text-[#F4EFE4]'
                          : 'bg-[#E6F0E4]/75 dark:bg-[#122017] border border-[#365B43]/80 text-slate-700 dark:text-[#B5C9BC] hover:border-[#F3C454]/70'
                      }`}
                    >
                      {!isActiveCat && <option value="">Choose {group.label}…</option>}
                      {group.presets.map((preset) => {
                        const isCustom = Boolean(presetOverrides[preset.id]);
                        return (
                          <option key={preset.id} value={preset.id}>
                            {preset.label}
                            {isCustom ? ' *' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                );
              })}
            </div>

            {/* Compact 1-Line Description + Save / Reset */}
            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <span
                className="text-[10px] text-slate-600 dark:text-[#9CB0A3] truncate min-w-0"
                title={activePresetBase.description}
              >
                {activePresetBase.description}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveOverPreset}
                  className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-1 bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-amber-900 dark:text-[#F3C454] whitespace-nowrap"
                  title={`Save your current stride, gait, posture, body motion & speed over "${activePresetBase.shortLabel}"`}
                >
                  <Save size={9.5} />
                  <span>{saveFeedback ?? 'Save'}</span>
                </button>
                {activePresetOverride && (
                  <button
                    type="button"
                    onClick={handleResetSinglePreset}
                    className="p-1 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-rose-400 text-slate-600 dark:text-[#9CB0A3]"
                    title={`Reset "${activePresetBase.shortLabel}" back to factory default`}
                  >
                    <RotateCcw size={9.5} />
                  </button>
                )}
              </div>
            </div>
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
                max={3.0}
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

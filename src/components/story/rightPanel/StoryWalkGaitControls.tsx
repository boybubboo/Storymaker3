import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Footprints,
  RotateCcw,
  Save,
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
  onChangeGait: (next: StoryWalkGaitSettings, recommendedSpeed?: number) => void;
  onChangeSpeed?: (nextSpeed: number) => void;
}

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
  const [showFineSliders, setShowFineSliders] = useState(true);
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
      })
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
    setSaveFeedback(`✓ Saved over "${activePresetBase.shortLabel}" preset`);
    setTimeout(() => setSaveFeedback(null), 2600);
  };

  const handleResetSinglePreset = () => {
    const nextOverrides = { ...presetOverrides };
    delete nextOverrides[activePresetId];
    setPresetOverrides(nextOverrides);
    saveStoryWalkGaitPresetOverrides(nextOverrides);
    onChangeGait(
      normalizeWalkGait({ ...activePresetBase.gait }),
      activePresetBase.recommendedSpeed
    );
    setSaveFeedback(`↺ Reset "${activePresetBase.shortLabel}" to factory default`);
    setTimeout(() => setSaveFeedback(null), 2400);
  };

  return (
    <div className="pt-2 border-t border-[#365B43]/60 space-y-2.5">
      {/* Auto-Forward Foot-Locked Travel Toggle */}
      <div className="space-y-1">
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

      {/* Category Switcher: Walking vs Running Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] inline-flex items-center gap-1">
            <Sparkles size={10} />
            <span>{category === 'run' ? 'Running' : 'Walking'} Style Presets</span>
          </div>
          <span className="text-[9px] font-bold text-slate-500 dark:text-[#8FA797]">
            {categoryPresets.length} styles
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#C3D7C0]/60 dark:bg-[#122017] border border-[#365B43]">
          {(['walk', 'run'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`py-1 rounded text-[10px] font-black uppercase tracking-wider transition-colors ${
                category === cat
                  ? 'bg-[#F3C454] text-[#171C18]'
                  : 'text-slate-700 dark:text-[#DCE8DC] hover:text-[#F3C454]'
              }`}
            >
              {cat === 'walk' ? 'Walking' : 'Running'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto pr-0.5">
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
                    preset.recommendedSpeed
                  )
                }
                className={`relative py-1 px-2 rounded-lg text-[10px] font-extrabold text-left truncate ${EMBOSSED_TAB_BASE} ${
                  selected ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {preset.shortLabel}
                {isCustom && (
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                      selected ? 'bg-[#171C18]' : 'bg-[#F3C454]'
                    }`}
                    title="Saved custom preset"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-tight">
          {activePresetBase.description}
        </div>

        {/* Save Over Preset (Saved Locally Without Committing to Timeline) */}
        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={handleSaveOverPreset}
            className={`flex-1 py-1 px-2 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454] text-amber-800 dark:text-[#F3C454]`}
            title={`Save your current stride, gait, posture, body motion & speed over "${activePresetBase.shortLabel}" without committing anything to the timeline`}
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
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-rose-400 text-slate-600 dark:text-[#9CB0A3]`}
              title={`Reset "${activePresetBase.shortLabel}" back to factory default`}
            >
              <RotateCcw size={10} />
              <span>Default</span>
            </button>
          )}
        </div>

        {saveFeedback && (
          <div className="text-[9.5px] font-bold text-emerald-900 dark:text-[#F3C454] bg-emerald-500/15 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-500/30 text-center">
            {saveFeedback}
          </div>
        )}
      </div>

      {/* Fine Gait, Stride, Posture & Body Movement Sliders */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowFineSliders((s) => !s)}
          className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#DCE8DC] hover:text-[#F3C454]"
        >
          <span>Tailor Stride, Gait & Body Motion</span>
          {showFineSliders ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>

        {showFineSliders && (
          <div className="space-y-2">
            {onChangeSpeed && speed !== undefined && (
              <SliderNumericPair
                label="Pace / Speed"
                value={speed}
                min={0.25}
                max={2.5}
                step={0.05}
                unit="x"
                onChange={onChangeSpeed}
              />
            )}

            <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-[#7E9988] pt-0.5">
              Stride & Feet
            </div>
            <SliderNumericPair
              label="Step Length"
              value={current.stepLength}
              min={0.35}
              max={1.65}
              step={0.05}
              unit="x"
              onChange={(stepLength) => patchGait({ stepLength })}
            />
            <SliderNumericPair
              label="Bounce / Bob"
              value={current.bob}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(bob) => patchGait({ bob })}
            />
            <SliderNumericPair
              label="Knee Lift"
              value={current.kneeLift}
              min={0.4}
              max={1.7}
              step={0.05}
              unit="x"
              onChange={(kneeLift) => patchGait({ kneeLift })}
            />
            <SliderNumericPair
              label="Feet Track (In ↔ Out)"
              value={current.feetSpreadDeg}
              min={-16}
              max={16}
              step={1}
              unit="°"
              onChange={(feetSpreadDeg) => patchGait({ feetSpreadDeg })}
            />

            <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-[#7E9988] pt-1">
              Posture & Head Mood
            </div>
            <SliderNumericPair
              label="Posture (Proud ↔ Hunched)"
              value={current.posture}
              min={-1}
              max={1}
              step={0.05}
              onChange={(posture) => patchGait({ posture })}
            />
            <SliderNumericPair
              label="Shoulders Back"
              value={current.shouldersBack}
              min={-1}
              max={1}
              step={0.05}
              onChange={(shouldersBack) => patchGait({ shouldersBack })}
            />
            <SliderNumericPair
              label="Head Tilt (Down ↔ Up)"
              value={current.headTilt}
              min={-1}
              max={1}
              step={0.05}
              onChange={(headTilt) => patchGait({ headTilt })}
            />
            <SliderNumericPair
              label="Head Sway Rhythm"
              value={current.headSway ?? 0.3}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(headSway) => patchGait({ headSway })}
            />

            <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-[#7E9988] pt-1">
              Body Movement & Arms
            </div>
            <SliderNumericPair
              label="Side-to-Side Sway"
              value={current.sway}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(sway) => patchGait({ sway })}
            />
            <SliderNumericPair
              label="Torso Twist"
              value={current.torsoTwist ?? 1.0}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(torsoTwist) => patchGait({ torsoTwist })}
            />
            <SliderNumericPair
              label="Drunk / Stagger Wobble"
              value={current.wobble ?? 0}
              min={0}
              max={1.5}
              step={0.05}
              unit="x"
              onChange={(wobble) => patchGait({ wobble })}
            />
            <SliderNumericPair
              label="Arm Swing"
              value={current.armSwing}
              min={0}
              max={1.85}
              step={0.05}
              unit="x"
              onChange={(armSwing) => patchGait({ armSwing })}
            />
            <SliderNumericPair
              label="Arm Height (Tuck ↔ Raise)"
              value={current.armHeight ?? 0}
              min={-1}
              max={1}
              step={0.05}
              onChange={(armHeight) => patchGait({ armHeight })}
            />
          </div>
        )}
      </div>
    </div>
  );
};

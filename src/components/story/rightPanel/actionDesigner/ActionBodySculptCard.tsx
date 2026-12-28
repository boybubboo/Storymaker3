import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  FlipHorizontal2,
  Focus,
  Hand,
  KeyRound,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import {
  isSculptDeltaNonZero,
  type ActionDesignerKeyframe,
  type ActionHandPoses,
  type ActionPoseSculptDelta,
  type StoryActionDesignerId,
  type StoryActionDesignerParams,
} from '../../storyActionDesigner';
import type { StoryHandPose } from '../../../../types/maker';
import { STORY_HAND_GESTURE_PRESETS } from '../../storyHelpers';
import {
  StoryHandGripControllerCard,
  normalizeStoryHandGripValue,
  type StoryHandGripValue,
} from '../StoryHandGripControllerCard';
import { INSPECTOR_SURFACE_CLASSES, SliderNumericPair } from '../StoryRightShared';
import {
  ACTION_EXTRA_HAND_SHAPES,
  ARM_SCULPT_FIELDS,
  LEG_SCULPT_FIELDS,
  SCULPT_REGIONS,
  actionAccordionHeaderCls,
  actionAccordionTitleCls,
  type ActionSculptRegion,
} from './actionDesignerHelpers';

interface ActionBodySculptCardProps {
  sculptOpen: boolean;
  setSculptOpen: React.Dispatch<React.SetStateAction<boolean>>;
  sculptRegion: ActionSculptRegion;
  setSculptRegion: React.Dispatch<React.SetStateAction<ActionSculptRegion>>;
  regionHasEdits: Record<ActionSculptRegion, boolean>;
  hasUnsavedDraft: boolean;
  playheadPct: number;
  customKeys: ActionDesignerKeyframe[];
  displayedSculpt: ActionPoseSculptDelta;
  evaluatedSculptAtPlayhead: ActionPoseSculptDelta;
  displayedHandPoses: {
    left: StoryHandPose;
    right: StoryHandPose;
  };
  draftHandPoses: ActionHandPoses | null;
  activeKeyAtPlayhead: ActionDesignerKeyframe | null;
  hasHandKeyframes: boolean;
  hasCustomHandPoses: boolean;
  params: StoryActionDesignerParams;
  activeActionId: StoryActionDesignerId;
  handSide: 'left' | 'right' | 'both';
  setHandSide: React.Dispatch<React.SetStateAction<'left' | 'right' | 'both'>>;
  armSide: 'left' | 'right' | 'both';
  setArmSide: React.Dispatch<React.SetStateAction<'left' | 'right' | 'both'>>;
  legSide: 'left' | 'right' | 'both';
  setLegSide: React.Dispatch<React.SetStateAction<'left' | 'right' | 'both'>>;
  focusHandCamera: boolean;
  setFocusHandCamera: React.Dispatch<React.SetStateAction<boolean>>;
  setStageActive: (next: boolean | ((prev: boolean) => boolean)) => void;
  setDraftDelta: React.Dispatch<React.SetStateAction<ActionPoseSculptDelta | null>>;
  setDraftHandPoses: React.Dispatch<React.SetStateAction<ActionHandPoses | null>>;
  setParams: React.Dispatch<React.SetStateAction<StoryActionDesignerParams>>;
  handleSculptPatch: (patch: Partial<ActionPoseSculptDelta>) => void;
  handleSculptChange: (field: keyof ActionPoseSculptDelta, value: number) => void;
  handleUpdateHandSide: (
    targetSide: 'left' | 'right' | 'both',
    patch: Partial<StoryHandGripValue>
  ) => void;
  handleCopyHandToOpposite: (fromSide: 'left' | 'right') => void;
  handleResetHandSide: (targetSide: 'left' | 'right' | 'both') => void;
  handleApplyHandsToWholeAction: () => void;
  handleResetAllHandsToPreset: () => void;
  handleResetFrameSculpt: () => void;
  handleKeyCurrentPose: () => void;
}

export const ActionBodySculptCard: React.FC<ActionBodySculptCardProps> = ({
  sculptOpen,
  setSculptOpen,
  sculptRegion,
  setSculptRegion,
  regionHasEdits,
  hasUnsavedDraft,
  playheadPct,
  customKeys,
  displayedSculpt,
  evaluatedSculptAtPlayhead,
  displayedHandPoses,
  draftHandPoses,
  activeKeyAtPlayhead,
  hasHandKeyframes,
  hasCustomHandPoses,
  params,
  activeActionId,
  handSide,
  setHandSide,
  armSide,
  setArmSide,
  legSide,
  setLegSide,
  focusHandCamera,
  setFocusHandCamera,
  setStageActive,
  setDraftDelta,
  setDraftHandPoses,
  setParams,
  handleSculptPatch,
  handleSculptChange,
  handleUpdateHandSide,
  handleCopyHandToOpposite,
  handleResetHandSide,
  handleApplyHandsToWholeAction,
  handleResetAllHandsToPreset,
  handleResetFrameSculpt,
  handleKeyCurrentPose,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <div className={sfx.card}>
      <button
        type="button"
        onClick={() => setSculptOpen((v) => !v)}
        aria-expanded={sculptOpen}
        className={actionAccordionHeaderCls(true)}
      >
        <span className={actionAccordionTitleCls(true)}>
          {sculptOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
          <span className="truncate">Body &amp; Hand Sculpt</span>
        </span>
        <span
          className={`text-[10px] font-mono tabular-nums shrink-0 ${
            hasUnsavedDraft
              ? 'font-medium text-[#856A28] dark:text-[#DEC37E]'
              : 'text-slate-500 dark:text-[#9AA39C]'
          }`}
        >
          {hasUnsavedDraft
            ? `${playheadPct}% · Unkeyed`
            : `${playheadPct}% · ${customKeys.length} ${customKeys.length === 1 ? 'key' : 'keys'}`}
        </span>
      </button>

      {sculptOpen && (() => {
        const readLimbVal = (
          sideSel: 'left' | 'right' | 'both',
          suffix: (typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number]
        ): number => {
          const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
          const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
          if (sideSel === 'both') {
            return Math.round((((displayedSculpt[leadKey] ?? 0) + (displayedSculpt[trailKey] ?? 0)) * 0.5) * 10) / 10;
          }
          const isLead = sideSel === params.leadSide;
          return displayedSculpt[isLead ? leadKey : trailKey] ?? 0;
        };

        const writeLimbVal = (
          sideSel: 'left' | 'right' | 'both',
          suffix: (typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number],
          val: number
        ) => {
          const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
          const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
          if (sideSel === 'both') {
            handleSculptPatch({ [leadKey]: val, [trailKey]: val });
          } else {
            const isLead = sideSel === params.leadSide;
            handleSculptPatch({ [isLead ? leadKey : trailKey]: val });
          }
        };

        const resetLimbFields = (
          sideSel: 'left' | 'right' | 'both',
          suffixes: readonly ((typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number])[]
        ) => {
          const patch: Partial<ActionPoseSculptDelta> = {};
          for (const suffix of suffixes) {
            const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
            const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
            if (sideSel === 'both') {
              patch[leadKey] = 0;
              patch[trailKey] = 0;
            } else {
              const isLead = sideSel === params.leadSide;
              patch[isLead ? leadKey : trailKey] = 0;
            }
          }
          handleSculptPatch(patch);
        };

        const mirrorLimbFields = (
          fromSide: 'left' | 'right',
          suffixes: readonly ((typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number])[]
        ) => {
          const fromIsLead = fromSide === params.leadSide;
          const patch: Partial<ActionPoseSculptDelta> = {};
          for (const suffix of suffixes) {
            const srcKey = `${fromIsLead ? 'lead' : 'trail'}${suffix}` as keyof ActionPoseSculptDelta;
            const dstKey = `${fromIsLead ? 'trail' : 'lead'}${suffix}` as keyof ActionPoseSculptDelta;
            patch[dstKey] = displayedSculpt[srcKey] ?? 0;
          }
          handleSculptPatch(patch);
        };

        const activeHandCur =
          handSide === 'left'
            ? displayedHandPoses.left
            : handSide === 'right'
            ? displayedHandPoses.right
            : displayedHandPoses[params.leadSide];
        const cascadeVal = Math.max(
          -0.4,
          Math.min(0.5, (activeHandCur.pinkyBend ?? 0.2) - (activeHandCur.indexBend ?? 0.2))
        );
        const handScopeSummary = draftHandPoses
          ? `Unkeyed hand edit at ${playheadPct}%`
          : activeKeyAtPlayhead?.handPoses?.left || activeKeyAtPlayhead?.handPoses?.right
          ? `Hand keyframed at ${playheadPct}%`
          : hasHandKeyframes
          ? 'Interpolating hand keyframes'
          : params.handPoses?.left || params.handPoses?.right
          ? 'Custom whole-action hands'
          : activeActionId === 'throwObject'
          ? 'Auto throw grip → open release'
          : 'Preset default hands';

        return (
          <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerTop} space-y-2`}>
            {/* Contextual 5-Region Body Bar */}
            <div
              role="tablist"
              aria-label="Body and hand sculpt regions"
              className={`grid grid-cols-5 gap-0.5 rounded-lg p-0.5 ${sfx.segTrackAlt}`}
            >
              {SCULPT_REGIONS.map((reg) => {
                const active = sculptRegion === reg.id;
                const edited = regionHasEdits[reg.id];
                return (
                  <button
                    key={reg.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSculptRegion(reg.id);
                      if (reg.id !== 'hands' && focusHandCamera) {
                        setFocusHandCamera(false);
                      }
                    }}
                    className={`relative px-1 py-1 rounded-md text-[10px] font-extrabold whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-[#DEC37E] text-[#171C18] shadow-sm'
                        : 'text-slate-700 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{reg.label}</span>
                    {edited && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          active ? 'bg-[#171C18]' : 'bg-[#5A8770] dark:bg-[#8BB59D]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* REGION 1: HANDS (Full Wrist, Grip, Pinch, Splay, 5 Fingers, Presets & Cascade) */}
            {sculptRegion === 'hands' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1.5 px-1 text-[10px]">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-[#9AA39C] truncate">
                    <Hand size={10} className="shrink-0 text-[#856A28] dark:text-[#DEC37E]" />
                    <span className="truncate">{handScopeSummary}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setStageActive(true);
                        setFocusHandCamera((v) => !v);
                      }}
                      aria-pressed={focusHandCamera}
                      title={
                        focusHandCamera
                          ? 'Exit close-up hand camera and return to 3/4 view'
                          : `Focus camera close-up on ${handSide === 'both' ? 'both hands' : `${handSide} hand`}`
                      }
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                        focusHandCamera
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44] shadow-sm'
                          : sfx.miniBtn
                      }`}
                    >
                      <Focus size={10} className="shrink-0" />
                      <span>{focusHandCamera ? 'Focused' : 'Focus'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyHandsToWholeAction}
                      title="Hold the current left & right hand pose across the entire action clip"
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold whitespace-nowrap ${sfx.miniBtn}`}
                    >
                      Hold All
                    </button>
                    {hasCustomHandPoses && (
                      <button
                        type="button"
                        onClick={handleResetAllHandsToPreset}
                        title="Revert both hands back to preset automatic hand animation"
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold text-[#9A3C42] dark:text-[#D9888D] hover:border-[#B4535A]/60 whitespace-nowrap ${sfx.miniBtn}`}
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>

                <StoryHandGripControllerCard
                  left={normalizeStoryHandGripValue(displayedHandPoses.left)}
                  right={normalizeStoryHandGripValue(displayedHandPoses.right)}
                  activeSide={handSide}
                  onChangeActiveSide={setHandSide}
                  onUpdateSide={handleUpdateHandSide}
                  onCopyToOpposite={handleCopyHandToOpposite}
                  onResetSide={handleResetHandSide}
                  subtitle={
                    handSide === params.leadSide
                      ? `Lead (${params.leadSide === 'left' ? 'L' : 'R'})`
                      : handSide === 'both'
                      ? 'Synced L+R'
                      : 'Off-hand'
                  }
                />

                {/* Quick Hand Shapes + Natural Finger Cascade / Taper */}
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Hand Shapes</span>
                    <span className="font-mono normal-case tracking-normal opacity-80">
                      {handSide === 'both' ? 'Both' : handSide === 'left' ? 'Left' : 'Right'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {STORY_HAND_GESTURE_PRESETS.map((gp) => {
                      const isMatch = activeHandCur.preset === gp.id;
                      return (
                        <button
                          key={gp.id}
                          type="button"
                          onClick={() => handleUpdateHandSide(handSide, { ...gp.pose })}
                          title={gp.description}
                          className={`px-1 py-1 rounded-md text-[10px] font-extrabold truncate border transition-colors ${
                            isMatch
                              ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]'
                              : sfx.chipIdle
                          }`}
                        >
                          {gp.shortLabel}
                        </button>
                      );
                    })}
                    {ACTION_EXTRA_HAND_SHAPES.map((extra) => (
                      <button
                        key={extra.id}
                        type="button"
                        onClick={() => handleUpdateHandSide(handSide, { ...extra.pose })}
                        className={`px-1 py-1 rounded-md text-[10px] font-extrabold truncate border transition-colors ${sfx.chipIdle}`}
                      >
                        {extra.label}
                      </button>
                    ))}
                  </div>

                  {/* Finger Cascade / Natural Taper */}
                  <div className={`pt-1.5 ${sfx.dividerSub} space-y-0.5`}>
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span>Finger Cascade (Index → Pinky)</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono tabular-nums text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E]">
                          {cascadeVal > 0 ? `+${Math.round(cascadeVal * 100)}` : Math.round(cascadeVal * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const avg =
                              ((activeHandCur.indexBend ?? 0.2) +
                                (activeHandCur.middleBend ?? 0.2) +
                                (activeHandCur.ringBend ?? 0.2) +
                                (activeHandCur.pinkyBend ?? 0.2)) *
                              0.25;
                            handleUpdateHandSide(handSide, {
                              indexBend: avg,
                              middleBend: avg,
                              ringBend: avg,
                              pinkyBend: avg,
                              preset: undefined,
                            });
                          }}
                          className={`px-1 rounded text-[10px] border ${sfx.miniBtn}`}
                        >
                          0
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-0.4}
                      max={0.5}
                      step={0.01}
                      value={cascadeVal}
                      onChange={(e) => {
                        const c = Number(e.target.value);
                        const base = activeHandCur.fingerBend ?? 0.2;
                        const clampF = (v: number) => Math.max(-0.5, Math.min(1, Math.round(v * 100) / 100));
                        handleUpdateHandSide(handSide, {
                          indexBend: clampF(base - c * 0.35),
                          middleBend: clampF(base - c * 0.05),
                          ringBend: clampF(base + c * 0.3),
                          pinkyBend: clampF(base + c * 0.65),
                          preset: undefined,
                        });
                      }}
                      className="w-full accent-[#DEC37E] cursor-pointer h-1 bg-[#BAC4BB] dark:bg-[#2C352F] rounded"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* REGION 2: ARMS (Shoulders/Clavicles, Upper Arms, Elbows/Forearms, Keyed Wrists) */}
            {sculptRegion === 'arms' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {(['left', 'right', 'both'] as const).map((opt) => {
                    const active = armSide === opt;
                    const isLead = opt === params.leadSide;
                    const label =
                      opt === 'left'
                        ? `Left${isLead ? ' · Lead' : ''}`
                        : opt === 'right'
                        ? `Right${isLead ? ' · Lead' : ''}`
                        : 'Both Arms';
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setArmSide(opt)}
                        className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap transition-colors ${EMBOSSED_TAB_BASE} ${
                          active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* Upper Arm & Shoulder */}
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Upper Arm &amp; Shoulder</span>
                    <button
                      type="button"
                      onClick={() =>
                        resetLimbFields(armSide, [
                          'ArmLift',
                          'ArmSpread',
                          'ArmTwist',
                          'ShoulderShrug',
                          'ShoulderFwdBack',
                          'ShoulderTilt',
                        ])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Arm Lift (Fwd / Up)"
                    value={readLimbVal(armSide, 'ArmLift')}
                    min={-110}
                    max={120}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ArmLift', v)}
                  />
                  <SliderNumericPair
                    label="Arm Spread (Out / In)"
                    value={readLimbVal(armSide, 'ArmSpread')}
                    min={-60}
                    max={110}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ArmSpread', v)}
                  />
                  <SliderNumericPair
                    label="Arm Twist"
                    value={readLimbVal(armSide, 'ArmTwist')}
                    min={-90}
                    max={90}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ArmTwist', v)}
                  />
                  <SliderNumericPair
                    label="Shoulder Shrug"
                    value={readLimbVal(armSide, 'ShoulderShrug')}
                    min={-30}
                    max={35}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ShoulderShrug', v)}
                  />
                  <SliderNumericPair
                    label="Shoulder Fwd / Back"
                    value={readLimbVal(armSide, 'ShoulderFwdBack')}
                    min={-35}
                    max={35}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ShoulderFwdBack', v)}
                  />
                  <SliderNumericPair
                    label="Shoulder Tilt"
                    value={readLimbVal(armSide, 'ShoulderTilt')}
                    min={-25}
                    max={25}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ShoulderTilt', v)}
                  />
                </div>

                {/* Elbow & Forearm */}
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Elbow &amp; Forearm</span>
                    <button
                      type="button"
                      onClick={() =>
                        resetLimbFields(armSide, ['ElbowBend', 'ForearmTwist', 'ForearmFlare'])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Elbow Bend"
                    value={readLimbVal(armSide, 'ElbowBend')}
                    min={-40}
                    max={130}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ElbowBend', v)}
                  />
                  <SliderNumericPair
                    label="Forearm Twist (Palm)"
                    value={readLimbVal(armSide, 'ForearmTwist')}
                    min={-110}
                    max={110}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ForearmTwist', v)}
                  />
                  <SliderNumericPair
                    label="Forearm Flare"
                    value={readLimbVal(armSide, 'ForearmFlare')}
                    min={-65}
                    max={65}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'ForearmFlare', v)}
                  />
                </div>

                {/* Wrist Offset */}
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Wrist Offset</span>
                    <button
                      type="button"
                      onClick={() =>
                        resetLimbFields(armSide, ['WristBend', 'WristTwist', 'WristTilt'])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Wrist Bend"
                    value={readLimbVal(armSide, 'WristBend')}
                    min={-90}
                    max={90}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'WristBend', v)}
                  />
                  <SliderNumericPair
                    label="Wrist Twist"
                    value={readLimbVal(armSide, 'WristTwist')}
                    min={-110}
                    max={110}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'WristTwist', v)}
                  />
                  <SliderNumericPair
                    label="Wrist Side Tilt"
                    value={readLimbVal(armSide, 'WristTilt')}
                    min={-60}
                    max={60}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(armSide, 'WristTilt', v)}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {armSide !== 'both' && (
                    <button
                      type="button"
                      onClick={() => mirrorLimbFields(armSide, ARM_SCULPT_FIELDS)}
                      className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    >
                      <FlipHorizontal2 size={10} />
                      <span>Mirror → {armSide === 'left' ? 'Right' : 'Left'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => resetLimbFields(armSide, ARM_SCULPT_FIELDS)}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <RotateCcw size={10} />
                    <span>Reset {armSide === 'both' ? 'Arms' : 'Arm'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* REGION 3: HEAD & NECK */}
            {sculptRegion === 'head' && (
              <div className="space-y-2">
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Head</span>
                    <button
                      type="button"
                      onClick={() => handleSculptPatch({ headPitch: 0, headYaw: 0, headRoll: 0 })}
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Head Nod (Pitch)"
                    value={displayedSculpt.headPitch ?? 0}
                    min={-55}
                    max={55}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('headPitch', v)}
                  />
                  <SliderNumericPair
                    label="Head Turn (Yaw)"
                    value={displayedSculpt.headYaw ?? 0}
                    min={-80}
                    max={80}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('headYaw', v)}
                  />
                  <SliderNumericPair
                    label="Head Side Tilt"
                    value={displayedSculpt.headRoll ?? 0}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('headRoll', v)}
                  />
                </div>

                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Neck</span>
                    <button
                      type="button"
                      onClick={() => handleSculptPatch({ neckPitch: 0, neckYaw: 0, neckRoll: 0 })}
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Neck Pitch"
                    value={displayedSculpt.neckPitch ?? 0}
                    min={-35}
                    max={35}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('neckPitch', v)}
                  />
                  <SliderNumericPair
                    label="Neck Turn"
                    value={displayedSculpt.neckYaw ?? 0}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('neckYaw', v)}
                  />
                  <SliderNumericPair
                    label="Neck Side Tilt"
                    value={displayedSculpt.neckRoll ?? 0}
                    min={-30}
                    max={30}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('neckRoll', v)}
                  />
                </div>
              </div>
            )}

            {/* REGION 4: TORSO & HIPS */}
            {sculptRegion === 'torso' && (
              <div className="space-y-2">
                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Hips &amp; Root</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleSculptPatch({
                          hipsY: 0,
                          rootZ: 0,
                          bodyYaw: 0,
                          hipsPitch: 0,
                          hipsRoll: 0,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Hips Height (Y)"
                    value={displayedSculpt.hipsY ?? 0}
                    min={-0.6}
                    max={0.8}
                    step={0.01}
                    unit="m"
                    onChange={(v) => handleSculptChange('hipsY', v)}
                  />
                  <SliderNumericPair
                    label="Forward / Back (Z)"
                    value={displayedSculpt.rootZ ?? 0}
                    min={-0.8}
                    max={0.8}
                    step={0.01}
                    unit="m"
                    onChange={(v) => handleSculptChange('rootZ', v)}
                  />
                  <SliderNumericPair
                    label="Body Yaw"
                    value={displayedSculpt.bodyYaw ?? 0}
                    min={-180}
                    max={180}
                    step={2}
                    unit="°"
                    onChange={(v) => handleSculptChange('bodyYaw', v)}
                  />
                  <SliderNumericPair
                    label="Hips Tilt (Pitch)"
                    value={displayedSculpt.hipsPitch ?? 0}
                    min={-50}
                    max={50}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('hipsPitch', v)}
                  />
                  <SliderNumericPair
                    label="Hips Side Roll"
                    value={displayedSculpt.hipsRoll ?? 0}
                    min={-40}
                    max={40}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('hipsRoll', v)}
                  />
                </div>

                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Spine &amp; Chest</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleSculptPatch({
                          torsoLean: 0,
                          torsoTwist: 0,
                          torsoSideBend: 0,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Torso Lean"
                    value={displayedSculpt.torsoLean ?? 0}
                    min={-60}
                    max={80}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('torsoLean', v)}
                  />
                  <SliderNumericPair
                    label="Torso Twist"
                    value={displayedSculpt.torsoTwist ?? 0}
                    min={-60}
                    max={60}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('torsoTwist', v)}
                  />
                  <SliderNumericPair
                    label="Torso Side Bend"
                    value={displayedSculpt.torsoSideBend ?? 0}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => handleSculptChange('torsoSideBend', v)}
                  />
                </div>
              </div>
            )}

            {/* REGION 5: LEGS & FEET */}
            {sculptRegion === 'legs' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {(['left', 'right', 'both'] as const).map((opt) => {
                    const active = legSide === opt;
                    const isLead = opt === params.leadSide;
                    const label =
                      opt === 'left'
                        ? `Left${isLead ? ' · Lead' : ''}`
                        : opt === 'right'
                        ? `Right${isLead ? ' · Lead' : ''}`
                        : 'Both Legs';
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setLegSide(opt)}
                        className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap transition-colors ${EMBOSSED_TAB_BASE} ${
                          active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Thigh &amp; Knee</span>
                    <button
                      type="button"
                      onClick={() =>
                        resetLimbFields(legSide, [
                          'ThighLift',
                          'ThighSpread',
                          'ThighTwist',
                          'KneeBend',
                        ])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Thigh Lift"
                    value={readLimbVal(legSide, 'ThighLift')}
                    min={-60}
                    max={95}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'ThighLift', v)}
                  />
                  <SliderNumericPair
                    label="Thigh Spread"
                    value={readLimbVal(legSide, 'ThighSpread')}
                    min={-40}
                    max={75}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'ThighSpread', v)}
                  />
                  <SliderNumericPair
                    label="Thigh Twist"
                    value={readLimbVal(legSide, 'ThighTwist')}
                    min={-55}
                    max={55}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'ThighTwist', v)}
                  />
                  <SliderNumericPair
                    label="Knee Bend"
                    value={readLimbVal(legSide, 'KneeBend')}
                    min={-60}
                    max={110}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'KneeBend', v)}
                  />
                </div>

                <div className={sfx.subCard}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]">
                    <span>Foot &amp; Ankle</span>
                    <button
                      type="button"
                      onClick={() =>
                        resetLimbFields(legSide, ['FootAngle', 'FootTurn', 'FootRoll'])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] ${sfx.miniBtn}`}
                    >
                      0°
                    </button>
                  </div>
                  <SliderNumericPair
                    label="Foot Pitch (Toes)"
                    value={readLimbVal(legSide, 'FootAngle')}
                    min={-50}
                    max={50}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'FootAngle', v)}
                  />
                  <SliderNumericPair
                    label="Foot Turn (Yaw)"
                    value={readLimbVal(legSide, 'FootTurn')}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'FootTurn', v)}
                  />
                  <SliderNumericPair
                    label="Foot Side Roll"
                    value={readLimbVal(legSide, 'FootRoll')}
                    min={-35}
                    max={35}
                    step={1}
                    unit="°"
                    onChange={(v) => writeLimbVal(legSide, 'FootRoll', v)}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {legSide !== 'both' && (
                    <button
                      type="button"
                      onClick={() => mirrorLimbFields(legSide, LEG_SCULPT_FIELDS)}
                      className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    >
                      <FlipHorizontal2 size={10} />
                      <span>Mirror → {legSide === 'left' ? 'Right' : 'Left'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => resetLimbFields(legSide, LEG_SCULPT_FIELDS)}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <RotateCcw size={10} />
                    <span>Reset {legSide === 'both' ? 'Legs' : 'Leg'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Frame Utility Row */}
            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetFrameSculpt}
                  disabled={!hasUnsavedDraft && !isSculptDeltaNonZero(evaluatedSculptAtPlayhead)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${sfx.chipIdle}`}
                >
                  <RotateCcw size={10} />
                  <span>Reset Frame</span>
                </button>
                {customKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftDelta(null);
                      setDraftHandPoses(null);
                      setParams((prev) => ({ ...prev, customKeys: [] }));
                    }}
                    title="Remove all manual pose and hand keyframes"
                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border border-[#B4535A]/40 text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 whitespace-nowrap ${sfx.miniBtn}`}
                  >
                    <Trash2 size={10} />
                    <span>Clear Keys ({customKeys.length})</span>
                  </button>
                )}
              </div>
              {hasUnsavedDraft && (
                <button
                  type="button"
                  onClick={handleKeyCurrentPose}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  <KeyRound size={10} />
                  <span>Key {playheadPct}%</span>
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

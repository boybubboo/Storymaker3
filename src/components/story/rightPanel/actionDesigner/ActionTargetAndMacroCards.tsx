import React from 'react';
import { ChevronDown, ChevronRight, FlipHorizontal2, RefreshCw } from 'lucide-react';
import type { StoryAnimLayerMask, StorySceneItem } from '../../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import type {
  StoryActionDesignerId,
  StoryActionDesignerParams,
  analyzeActionFit,
  getActionPresetById,
} from '../../storyActionDesigner';
import { LAYER_MASK_OPTIONS } from '../../storyLayerCurveHelpers';
import { INSPECTOR_SURFACE_CLASSES, SliderNumericPair } from '../StoryRightShared';
import {
  actionAccordionHeaderCls,
  actionAccordionMetaCls,
  actionAccordionTitleCls,
} from './actionDesignerHelpers';

interface ActionTargetAndMacroCardsProps {
  targetOpen: boolean;
  setTargetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  controllersOpen: boolean;
  setControllersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  entrySubOpen: boolean;
  setEntrySubOpen: React.Dispatch<React.SetStateAction<boolean>>;
  contactSubOpen: boolean;
  setContactSubOpen: React.Dispatch<React.SetStateAction<boolean>>;
  recoverySubOpen: boolean;
  setRecoverySubOpen: React.Dispatch<React.SetStateAction<boolean>>;
  timingOpen: boolean;
  setTimingOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activePresetDef: ReturnType<typeof getActionPresetById>;
  activeActionId: StoryActionDesignerId;
  fit: ReturnType<typeof analyzeActionFit>;
  propHeight: number;
  setPropHeight: React.Dispatch<React.SetStateAction<number>>;
  propDepth: number;
  setPropDepth: React.Dispatch<React.SetStateAction<number>>;
  characters: StorySceneItem[];
  activeCharacter: StorySceneItem | null;
  setSelectedCharId: React.Dispatch<React.SetStateAction<string>>;
  onSelectCharacter?: (characterId: string) => void;
  sceneProps: StorySceneItem[];
  selectedPropItem: StorySceneItem | null;
  selectedPropId: string;
  setSelectedPropId: React.Dispatch<React.SetStateAction<string>>;
  setMeasureNonce: React.Dispatch<React.SetStateAction<number>>;
  handleSelectPreset: (id: StoryActionDesignerId) => void;
  params: StoryActionDesignerParams;
  patchParams: (patch: Partial<StoryActionDesignerParams>) => void;
  showHandPlantSlider: boolean;
  speedLabel: string;
  playbackSpeed: number;
  setPlaybackSpeed: React.Dispatch<React.SetStateAction<number>>;
  blendIn: number;
  setBlendIn: React.Dispatch<React.SetStateAction<number>>;
  blendOut: number;
  setBlendOut: React.Dispatch<React.SetStateAction<number>>;
  bodyMask: StoryAnimLayerMask;
  setBodyMask: React.Dispatch<React.SetStateAction<StoryAnimLayerMask>>;
  mirror: boolean;
  setMirror: React.Dispatch<React.SetStateAction<boolean>>;
}

export const ActionTargetAndMacroCards: React.FC<ActionTargetAndMacroCardsProps> = ({
  targetOpen,
  setTargetOpen,
  controllersOpen,
  setControllersOpen,
  entrySubOpen,
  setEntrySubOpen,
  contactSubOpen,
  setContactSubOpen,
  recoverySubOpen,
  setRecoverySubOpen,
  timingOpen,
  setTimingOpen,
  activePresetDef,
  activeActionId,
  fit,
  propHeight,
  setPropHeight,
  propDepth,
  setPropDepth,
  characters,
  activeCharacter,
  setSelectedCharId,
  onSelectCharacter,
  sceneProps,
  selectedPropItem,
  selectedPropId,
  setSelectedPropId,
  setMeasureNonce,
  handleSelectPreset,
  params,
  patchParams,
  showHandPlantSlider,
  speedLabel,
  playbackSpeed,
  setPlaybackSpeed,
  blendIn,
  setBlendIn,
  blendOut,
  setBlendOut,
  bodyMask,
  setBodyMask,
  mirror,
  setMirror,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <>
      {/* 3. Target & Measurements (Collapsible) */}
      <div className={sfx.card}>
        <button
          type="button"
          onClick={() => setTargetOpen((v) => !v)}
          aria-expanded={targetOpen}
          className={actionAccordionHeaderCls(true)}
        >
          <span className={actionAccordionTitleCls(true)}>
            {targetOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <span className="truncate">Target &amp; Apex</span>
          </span>
          <span className={actionAccordionMetaCls}>
            {activePresetDef.propShape === 'none'
              ? `${fit.legLengthMeters.toFixed(2)}m leg`
              : `${propHeight.toFixed(2)}m · ${fit.heightPctOfLeg}% leg`}
          </span>
        </button>

        {targetOpen && (
          <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold text-slate-700 dark:text-[#DCE2DC]">Character</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-[#9AA39C]">
                  H {fit.characterHeightMeters.toFixed(2)}m · Leg {fit.legLengthMeters.toFixed(2)}m · Hip {fit.hipHeightMeters.toFixed(2)}m
                </span>
              </div>
              {characters.length > 1 ? (
                <select
                  aria-label="Character to animate"
                  value={activeCharacter?.id ?? ''}
                  onChange={(e) => {
                    setSelectedCharId(e.target.value);
                    onSelectCharacter?.(e.target.value);
                  }}
                  className={`w-full px-2 py-1.5 rounded-lg text-xs font-medium ${sfx.input}`}
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                  {activeCharacter?.name ?? 'Standard Humanoid (Preview)'}
                </div>
              )}
            </div>

            {activePresetDef.propShape !== 'none' && (
              <div className={`space-y-2 pt-1.5 ${sfx.dividerSub}`}>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-bold text-slate-700 dark:text-[#DCE2DC]">
                    Object &amp; Apex Pin
                  </span>
                  {selectedPropItem && (
                    <button
                      type="button"
                      onClick={() => setMeasureNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline whitespace-nowrap"
                      title="Re-measure object height and depth from the 3D stage"
                    >
                      <RefreshCw size={10} />
                      <span>Re-Measure</span>
                    </button>
                  )}
                </div>

                <select
                  aria-label="Target scene object"
                  value={selectedPropId}
                  onChange={(e) => setSelectedPropId(e.target.value)}
                  className={`w-full px-2 py-1.5 rounded-lg text-xs font-medium ${sfx.input}`}
                >
                  <option value="">Custom Test Prop (Preview Stage)</option>
                  {sceneProps.map((obj) => (
                    <option key={obj.id} value={obj.id}>
                      {obj.name}
                    </option>
                  ))}
                </select>

                <SliderNumericPair
                  label="Apex / Contact Height"
                  value={propHeight}
                  min={0.08}
                  max={2.2}
                  step={0.02}
                  unit="m"
                  onChange={setPropHeight}
                />

                <SliderNumericPair
                  label="Obstacle Depth"
                  value={propDepth}
                  min={0.14}
                  max={1.4}
                  step={0.02}
                  unit="m"
                  onChange={setPropDepth}
                />

                <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
                  <span
                    className={`font-semibold leading-snug ${
                      fit.status === 'optimal'
                        ? 'text-[#2D4F3E] dark:text-[#8BB59D]'
                        : fit.status === 'tight'
                        ? 'text-[#856A28] dark:text-[#DEC37E]'
                        : 'text-[#9A3C42] dark:text-[#D9888D]'
                    }`}
                  >
                    {fit.summary}
                  </span>
                  {fit.status !== 'optimal' && fit.recommendedActionId !== activeActionId && (
                    <button
                      type="button"
                      onClick={() => handleSelectPreset(fit.recommendedActionId)}
                      className="px-2 py-0.5 rounded-md bg-[#DEC37E]/20 border border-[#A88B44]/55 text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] hover:bg-[#DEC37E]/30 whitespace-nowrap shrink-0"
                    >
                      Use {fit.recommendedLabel}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Macro Preset Controls (Collapsible) */}
      <div className={sfx.card}>
        <button
          type="button"
          onClick={() => setControllersOpen((v) => !v)}
          aria-expanded={controllersOpen}
          className={actionAccordionHeaderCls(false)}
        >
          <span className={actionAccordionTitleCls(false)}>
            {controllersOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <span className="truncate">Macro {activePresetDef.shortLabel} Curve</span>
          </span>
          <span className={actionAccordionMetaCls}>
            Lift {params.clearanceLift.toFixed(2)}x
          </span>
        </button>

        {controllersOpen && (
          <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerTop} space-y-1.5`}>
            {/* Sub-section A: Approach & Entry */}
            <div className={sfx.subCardFlush}>
              <button
                type="button"
                onClick={() => setEntrySubOpen((v) => !v)}
                aria-expanded={entrySubOpen}
                className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]"
              >
                <span className="inline-flex items-center gap-1">
                  {entrySubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  <span>Approach &amp; Entry</span>
                </span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  {params.leadSide === 'left' ? 'Left' : 'Right'} lead
                </span>
              </button>
              {entrySubOpen && (
                <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerSub} space-y-2`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-700 dark:text-[#DCE2DC]">
                      Lead Foot / Hand
                    </span>
                    <div className={`inline-flex rounded-lg p-0.5 ${sfx.segTrackSm}`}>
                      {(['left', 'right'] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => patchParams({ leadSide: side })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold capitalize whitespace-nowrap ${
                            params.leadSide === side
                              ? 'bg-[#DEC37E] text-[#171C18]'
                              : 'text-slate-600 dark:text-[#9AA39C]'
                          }`}
                        >
                          {side}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeActionId === 'pivotTurn' && (
                    <div className="space-y-1">
                      <SliderNumericPair
                        label="Turn Angle"
                        value={params.turnAngleDeg}
                        min={-180}
                        max={180}
                        step={5}
                        unit="°"
                        onChange={(v) => patchParams({ turnAngleDeg: v })}
                      />
                      <div className="grid grid-cols-4 gap-1">
                        {[-90, 90, 135, 180].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => patchParams({ turnAngleDeg: deg })}
                            className={`py-0.5 rounded text-[10px] font-extrabold border ${
                              Math.round(params.turnAngleDeg) === deg
                                ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]'
                                : sfx.chipIdle
                            }`}
                          >
                            {deg > 0 ? `+${deg}°` : `${deg}°`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <SliderNumericPair
                    label="Anticipation Wind-Up"
                    value={params.anticipation}
                    min={0}
                    max={1.5}
                    step={0.05}
                    unit="x"
                    onChange={(v) => patchParams({ anticipation: v })}
                  />
                </div>
              )}
            </div>

            {/* Sub-section B: Contact & Clearance */}
            <div className={sfx.subCardFlush}>
              <button
                type="button"
                onClick={() => setContactSubOpen((v) => !v)}
                aria-expanded={contactSubOpen}
                className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]"
              >
                <span className="inline-flex items-center gap-1">
                  {contactSubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  <span>Contact &amp; Clearance</span>
                </span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  Lift {params.clearanceLift.toFixed(2)}x
                </span>
              </button>
              {contactSubOpen && (
                <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerSub} space-y-2`}>
                  <SliderNumericPair
                    label="Clearance / Knee Lift"
                    value={params.clearanceLift}
                    min={0.5}
                    max={1.7}
                    step={0.05}
                    unit="x"
                    onChange={(v) => patchParams({ clearanceLift: v })}
                  />
                  <SliderNumericPair
                    label="Torso Forward Lean"
                    value={params.torsoLean}
                    min={-0.6}
                    max={1.5}
                    step={0.05}
                    unit="x"
                    onChange={(v) => patchParams({ torsoLean: v })}
                  />
                  {showHandPlantSlider && (
                    <SliderNumericPair
                      label={
                        activeActionId === 'throwObject'
                          ? 'Release Elevation'
                          : 'Hand Reach / Plant Offset'
                      }
                      value={params.handPlantHeight}
                      min={-0.35}
                      max={0.45}
                      step={0.02}
                      unit="m"
                      onChange={(v) => patchParams({ handPlantHeight: v })}
                    />
                  )}
                  <SliderNumericPair
                    label="Arm Balance Spread"
                    value={params.armSpread}
                    min={0}
                    max={1.5}
                    step={0.05}
                    unit="x"
                    onChange={(v) => patchParams({ armSpread: v })}
                  />
                </div>
              )}
            </div>

            {/* Sub-section C: Recovery & Phase Rhythm */}
            <div className={sfx.subCardFlush}>
              <button
                type="button"
                onClick={() => setRecoverySubOpen((v) => !v)}
                aria-expanded={recoverySubOpen}
                className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#9AA39C]"
              >
                <span className="inline-flex items-center gap-1">
                  {recoverySubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  <span>Recovery &amp; Phases</span>
                </span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  {Math.round(params.phaseEntryEnd * 100)}% / {Math.round(params.phasePeakEnd * 100)}%
                </span>
              </button>
              {recoverySubOpen && (
                <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerSub} space-y-2`}>
                  <SliderNumericPair
                    label="Landing / Settle Absorb"
                    value={params.landingAbsorb}
                    min={0}
                    max={1.5}
                    step={0.05}
                    unit="x"
                    onChange={(v) => patchParams({ landingAbsorb: v })}
                  />
                  <SliderNumericPair
                    label="Anticipation End"
                    value={params.phaseEntryEnd}
                    min={0.14}
                    max={0.44}
                    step={0.02}
                    onChange={(v) =>
                      patchParams({
                        phaseEntryEnd: v,
                        phasePeakEnd: Math.max(v + 0.18, params.phasePeakEnd),
                      })
                    }
                  />
                  <SliderNumericPair
                    label="Contact / Peak End"
                    value={params.phasePeakEnd}
                    min={0.38}
                    max={0.86}
                    step={0.02}
                    onChange={(v) =>
                      patchParams({
                        phasePeakEnd: Math.max(params.phaseEntryEnd + 0.18, v),
                      })
                    }
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 5. Speed, Timing & Blending (Collapsible) */}
      <div className={sfx.card}>
        <button
          type="button"
          onClick={() => setTimingOpen((v) => !v)}
          aria-expanded={timingOpen}
          className={actionAccordionHeaderCls(false)}
        >
          <span className={actionAccordionTitleCls(false)}>
            {timingOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <span className="truncate">Speed, Timing &amp; Blending</span>
          </span>
          <span className={actionAccordionMetaCls}>
            {speedLabel} · {params.durationSec.toFixed(2)}s
          </span>
        </button>

        {timingOpen && (
          <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
            <SliderNumericPair
              label="Playback Speed"
              value={playbackSpeed}
              min={0.25}
              max={2.5}
              step={0.05}
              unit="x"
              onChange={setPlaybackSpeed}
            />
            <SliderNumericPair
              label="Action Duration"
              value={params.durationSec}
              min={0.4}
              max={3.5}
              step={0.05}
              unit="s"
              onChange={(v) => patchParams({ durationSec: v })}
            />
            <SliderNumericPair
              label="Blend In"
              value={blendIn}
              min={0}
              max={0.8}
              step={0.05}
              unit="s"
              onChange={setBlendIn}
            />
            <SliderNumericPair
              label="Blend Out"
              value={blendOut}
              min={0}
              max={0.8}
              step={0.05}
              unit="s"
              onChange={setBlendOut}
            />
            <label className="space-y-1 text-[10px] font-bold block">
              <span className="text-slate-600 dark:text-[#9AA39C]">Apply to Body Mask</span>
              <select
                value={bodyMask}
                onChange={(e) => setBodyMask(e.target.value as StoryAnimLayerMask)}
                className={`w-full px-2 py-1.5 rounded-lg text-xs font-medium ${sfx.input}`}
              >
                {LAYER_MASK_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setMirror((m) => !m)}
              className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <FlipHorizontal2 size={12} />
              <span>Mirror L/R {mirror ? '(On)' : ''}</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};

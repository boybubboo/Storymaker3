import React from 'react';
import { Activity, ChevronDown, Crosshair, Smile } from 'lucide-react';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import {
  STORY_GESTURE_CURVE_PRESETS,
  getGestureCurvePresetDef,
  type StoryGestureCurvePresetId,
  type StoryGestureDesignerParams,
  type buildGestureCurvePreviewPoints,
  type resolveGestureCurveFeel,
} from '../../storyGestureDesigner';
import { INSPECTOR_SURFACE_CLASSES, SliderNumericPair } from '../StoryRightShared';
import {
  gestureAccordionHeaderCls,
  gestureAccordionMetaCls,
  gestureAccordionTitleCls,
} from './gestureDesignerHelpers';

interface GestureMotionCurvesCardProps {
  curvesOpen: boolean;
  setCurvesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeCurveFeel: ReturnType<typeof resolveGestureCurveFeel>;
  curveSvgPreview: ReturnType<typeof buildGestureCurvePreviewPoints>;
  timeNorm: number;
  params: StoryGestureDesignerParams;
  setParams: React.Dispatch<React.SetStateAction<StoryGestureDesignerParams>>;
  handleSelectCurvePreset: (presetId: StoryGestureCurvePresetId) => void;
  activePinNames: string[];
  suggestedExpressionLabel: string | null;
}

export const GestureMotionCurvesCard: React.FC<GestureMotionCurvesCardProps> = ({
  curvesOpen,
  setCurvesOpen,
  activeCurveFeel,
  curveSvgPreview,
  timeNorm,
  params,
  setParams,
  handleSelectCurvePreset,
  activePinNames,
  suggestedExpressionLabel,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <div className={sfx.card}>
      <button
        type="button"
        onClick={() => setCurvesOpen((v) => !v)}
        className={gestureAccordionHeaderCls}
      >
        <span className={gestureAccordionTitleCls}>
          <Activity size={12} className="text-slate-500 dark:text-zinc-400" />
          <span>Motion Curves &amp; Feel</span>
        </span>
        <span className={gestureAccordionMetaCls}>
          <span>{getGestureCurvePresetDef(activeCurveFeel.curvePreset).shortLabel}</span>
          <ChevronDown
            size={13}
            className={`transition-transform ${curvesOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {curvesOpen && (
        <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
          <div className={`grid grid-cols-5 gap-1 p-0.5 rounded-lg ${sfx.segTrack}`}>
            {STORY_GESTURE_CURVE_PRESETS.map((cp) => {
              const active = activeCurveFeel.curvePreset === cp.id;
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => handleSelectCurvePreset(cp.id)}
                  title={cp.description}
                  className={`py-1 px-0.5 rounded-md text-[10px] whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  {cp.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg bg-black/[0.03] dark:bg-[#0D0F0E] border border-black/[0.07] dark:border-white/[0.06] px-2 py-1">
            <svg
              viewBox="0 0 180 42"
              className="w-full h-[40px] block overflow-visible"
              aria-label="Motion curve preview"
            >
              <line
                x1="4"
                y1={curveSvgPreview.baselineY}
                x2="176"
                y2={curveSvgPreview.baselineY}
                stroke="currentColor"
                strokeOpacity="0.22"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
              <line
                x1="4"
                y1={curveSvgPreview.peakY}
                x2="176"
                y2={curveSvgPreview.peakY}
                stroke="currentColor"
                strokeOpacity="0.18"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke="#6CA386"
                strokeOpacity="0.7"
                strokeWidth="1.35"
                strokeDasharray="3 2"
                points={curveSvgPreview.wristPoints}
              />
              <polyline
                fill="none"
                stroke="#DEC37E"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={curveSvgPreview.armPoints}
              />
              <line
                x1={4 + timeNorm * 172}
                y1="3"
                x2={4 + timeNorm * 172}
                y2="39"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1"
              />
            </svg>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] mt-0.5">
              <span>
                <span className="text-[#8C702D] dark:text-[#DEC37E]">━</span> Arm Curve
              </span>
              <span>
                <span className="text-[#4F7963] dark:text-[#6CA386]">╌</span> Wrist Lag
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <SliderNumericPair
              label="Anticipation"
              value={Math.round(activeCurveFeel.anticipation * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) =>
                setParams((prev) => ({ ...prev, anticipation: v / 100 }))
              }
            />
            <SliderNumericPair
              label="Snap / Bounce"
              value={Math.round(activeCurveFeel.snapOvershoot * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) =>
                setParams((prev) => ({ ...prev, snapOvershoot: v / 100 }))
              }
            />
            <SliderNumericPair
              label="Follow-Through"
              value={Math.round(activeCurveFeel.followThrough * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) =>
                setParams((prev) => ({ ...prev, followThrough: v / 100 }))
              }
            />
            <SliderNumericPair
              label="Hold Time"
              value={Math.round(activeCurveFeel.holdRatio * 100)}
              min={15}
              max={85}
              step={5}
              unit="%"
              onChange={(v) =>
                setParams((prev) => ({ ...prev, holdRatio: v / 100 }))
              }
            />
          </div>

          <div className={`pt-1.5 ${sfx.dividerTop} grid grid-cols-2 gap-1.5`}>
            {activePinNames.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setParams((prev) => ({
                    ...prev,
                    useCharacterPins: prev.useCharacterPins === false ? true : false,
                  }))
                }
                title="Snap face & body gestures directly to this character's calibrated magnetic pins"
                className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                  params.useCharacterPins !== false
                    ? 'bg-[#5A8770]/20 border-[#5A8770]/60 text-[#2D4F3E] dark:text-[#8BB59D]'
                    : `${sfx.chipIdle} border`
                }`}
              >
                <Crosshair size={10} />
                <span>Use Face Pins</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setParams((prev) => ({
                  ...prev,
                  headLead: prev.headLead === false ? true : false,
                }))
              }
              title="Head leads hand arrival slightly for natural acting (turn off if using Live Face Cam)"
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                activeCurveFeel.headLead
                  ? 'bg-[#5A8770]/20 border-[#5A8770]/60 text-[#2D4F3E] dark:text-[#8BB59D]'
                  : `${sfx.chipIdle} border`
              }`}
            >
              <span>Head Lead</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setParams((prev) => ({
                  ...prev,
                  humanize: prev.humanize === false ? true : false,
                }))
              }
              title="Add subtle 2-3 frame L/R phase offset on two-handed gestures so they feel natural"
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                activeCurveFeel.humanize
                  ? 'bg-[#5A8770]/20 border-[#5A8770]/60 text-[#2D4F3E] dark:text-[#8BB59D]'
                  : `${sfx.chipIdle} border`
              }`}
            >
              <span>Humanize L/R</span>
            </button>
            {suggestedExpressionLabel && (
              <button
                type="button"
                onClick={() =>
                  setParams((prev) => ({
                    ...prev,
                    includeExpression: !prev.includeExpression,
                  }))
                }
                title={`Also apply "${suggestedExpressionLabel}" expression when committing this gesture to the timeline`}
                className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                  params.includeExpression
                    ? 'bg-[#DEC37E]/20 border-[#A88B44]/60 text-[#856A28] dark:text-[#DEC37E]'
                    : `${sfx.chipIdle} border`
                }`}
              >
                <Smile size={10} />
                <span className="truncate">Face: {suggestedExpressionLabel}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

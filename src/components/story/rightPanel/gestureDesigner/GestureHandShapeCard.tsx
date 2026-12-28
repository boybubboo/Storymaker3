import React from 'react';
import { ChevronDown, Hand } from 'lucide-react';
import type { StoryHandPose } from '../../../../types/maker';
import { DEFAULT_HAND_POSE, STORY_HAND_GESTURE_PRESETS } from '../../storyHelpers';
import {
  StoryHandGripControllerCard,
  type StoryHandGripValue,
} from '../StoryHandGripControllerCard';
import { INSPECTOR_SURFACE_CLASSES, SliderNumericPair } from '../StoryRightShared';
import {
  EXTRA_HAND_SHAPE_PRESETS,
  gestureAccordionHeaderCls,
  gestureAccordionMetaCls,
  gestureAccordionTitleCls,
} from './gestureDesignerHelpers';

interface GestureHandShapeCardProps {
  handShapeOpen: boolean;
  setHandShapeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handSide: 'left' | 'right' | 'both';
  setHandSide: React.Dispatch<React.SetStateAction<'left' | 'right' | 'both'>>;
  lHandVal: StoryHandGripValue;
  rHandVal: StoryHandGripValue;
  currentHandForPresets: StoryHandGripValue;
  handleUpdateHandSide: (
    targetSide: 'left' | 'right' | 'both',
    patch: Partial<StoryHandPose>
  ) => void;
}

export const GestureHandShapeCard: React.FC<GestureHandShapeCardProps> = ({
  handShapeOpen,
  setHandShapeOpen,
  handSide,
  setHandSide,
  lHandVal,
  rHandVal,
  currentHandForPresets,
  handleUpdateHandSide,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <div className={sfx.card}>
      <button
        type="button"
        onClick={() => setHandShapeOpen((v) => !v)}
        className={gestureAccordionHeaderCls}
      >
        <span className={gestureAccordionTitleCls}>
          <Hand size={12} className="text-slate-500 dark:text-zinc-400" />
          <span>Hand Shape</span>
        </span>
        <span className={gestureAccordionMetaCls}>
          <span className="capitalize">
            {handSide === 'both'
              ? 'Both Hands'
              : (handSide === 'left' ? lHandVal.preset : rHandVal.preset) ?? 'Custom'}
          </span>
          <ChevronDown
            size={13}
            className={`transition-transform ${handShapeOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {handShapeOpen && (
        <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
          <StoryHandGripControllerCard
            left={lHandVal}
            right={rHandVal}
            activeSide={handSide}
            onChangeActiveSide={setHandSide}
            onUpdateSide={(targetSide, patch) => handleUpdateHandSide(targetSide, patch)}
            onCopyToOpposite={(fromSide) => {
              const src = fromSide === 'left' ? lHandVal : rHandVal;
              const opp = fromSide === 'left' ? 'right' : 'left';
              handleUpdateHandSide(opp, { ...src });
            }}
            onResetSide={(targetSide) => {
              handleUpdateHandSide(targetSide, {
                ...DEFAULT_HAND_POSE,
                wristBendDeg: 0,
                wristRotateDeg: 0,
                wristTiltDeg: 0,
              });
            }}
          />

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
              <span>Hand Shape Presets</span>
              <span className="normal-case font-semibold text-slate-500 dark:text-[#9AA39C]">
                {handSide === 'both' ? 'Both Hands' : handSide === 'left' ? 'Left' : 'Right'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {STORY_HAND_GESTURE_PRESETS.map((gp) => {
                const active = currentHandForPresets.preset === gp.id;
                return (
                  <button
                    key={gp.id}
                    type="button"
                    onClick={() =>
                      handleUpdateHandSide(handSide, {
                        ...gp.pose,
                        preset: gp.id,
                      })
                    }
                    className={`py-1 px-1 rounded-md text-[10px] font-bold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]'
                        : `${sfx.chipIdle} border`
                    }`}
                  >
                    {gp.shortLabel}
                  </button>
                );
              })}
              {EXTRA_HAND_SHAPE_PRESETS.map((ep) => (
                <button
                  key={ep.id}
                  type="button"
                  title={ep.description}
                  onClick={() => handleUpdateHandSide(handSide, { ...ep.pose })}
                  className={`py-1 px-1 rounded-md text-[10px] font-bold border transition-colors whitespace-nowrap ${sfx.chipIdle}`}
                >
                  {ep.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`space-y-1.5 pt-1 ${sfx.dividerSub}`}>
            <SliderNumericPair
              label="Finger Spread / Splay"
              value={Math.round((currentHandForPresets.splay ?? 0) * 100)}
              min={-50}
              max={50}
              step={2}
              unit="%"
              onChange={(pct) => handleUpdateHandSide(handSide, { splay: pct / 100 })}
            />
            <SliderNumericPair
              label="Finger Cascade / Taper"
              value={Math.max(
                -50,
                Math.min(
                  50,
                  Math.round(
                    ((currentHandForPresets.pinkyBend - currentHandForPresets.indexBend) /
                      0.6) *
                      100
                  )
                )
              )}
              min={-50}
              max={50}
              step={2}
              unit="%"
              onChange={(pct) => {
                const t = pct / 100;
                const base = currentHandForPresets.fingerBend;
                const clampB = (x: number) => Math.max(-0.5, Math.min(1, x));
                handleUpdateHandSide(handSide, {
                  indexBend: clampB(base - t * 0.28),
                  middleBend: clampB(base - t * 0.08),
                  ringBend: clampB(base + t * 0.12),
                  pinkyBend: clampB(base + t * 0.32),
                  preset: undefined,
                });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

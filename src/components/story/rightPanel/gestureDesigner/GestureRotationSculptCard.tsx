import React from 'react';
import { ChevronDown, FlipHorizontal2, KeyRound, RotateCcw, Sliders } from 'lucide-react';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import type { GesturePoseSculptDelta } from '../../storyGestureDesigner';
import { INSPECTOR_SURFACE_CLASSES, SliderNumericPair } from '../StoryRightShared';
import {
  LOWER_ARM_KEYS,
  UPPER_ARM_KEYS,
  WRIST_SCULPT_KEYS,
  gestureAccordionHeaderCls,
  gestureAccordionMetaCls,
  gestureAccordionTitleCls,
  type ArmSculptFieldId,
} from './gestureDesignerHelpers';

interface GestureRotationSculptCardProps {
  rotationOpen: boolean;
  setRotationOpen: React.Dispatch<React.SetStateAction<boolean>>;
  sculptKeyCount: number;
  rotationRegion: 'rightArm' | 'leftArm' | 'bothArms' | 'upperBody';
  setRotationRegion: React.Dispatch<
    React.SetStateAction<'rightArm' | 'leftArm' | 'bothArms' | 'upperBody'>
  >;
  effectiveDelta: GesturePoseSculptDelta;
  readArmSculptVal: (
    fieldId: ArmSculptFieldId,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ) => number;
  writeArmSculptVal: (
    fieldId: ArmSculptFieldId,
    val: number,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ) => void;
  handleResetArmKeys: (
    keys: Array<keyof GesturePoseSculptDelta>,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ) => void;
  handleMirrorArmToOpposite: (fromSide: 'rightArm' | 'leftArm') => void;
  handleUpdateSculptField: (key: keyof GesturePoseSculptDelta, val: number) => void;
  handleCommitSculptKey: () => void;
  handleResetSculptAtPlayhead: () => void;
  hasUnsavedDraft: boolean;
  timeNorm: number;
}

export const GestureRotationSculptCard: React.FC<GestureRotationSculptCardProps> = ({
  rotationOpen,
  setRotationOpen,
  sculptKeyCount,
  rotationRegion,
  setRotationRegion,
  effectiveDelta,
  readArmSculptVal,
  writeArmSculptVal,
  handleResetArmKeys,
  handleMirrorArmToOpposite,
  handleUpdateSculptField,
  handleCommitSculptKey,
  handleResetSculptAtPlayhead,
  hasUnsavedDraft,
  timeNorm,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <div className={sfx.card}>
      <button
        type="button"
        onClick={() => setRotationOpen((v) => !v)}
        className={gestureAccordionHeaderCls}
      >
        <span className={gestureAccordionTitleCls}>
          <Sliders size={12} className="text-slate-500 dark:text-zinc-400" />
          <span>Upper &amp; Lower Rotation</span>
        </span>
        <span className={`${gestureAccordionMetaCls} font-mono tabular-nums`}>
          <span>
            {sculptKeyCount > 0 ? `${sculptKeyCount} ${sculptKeyCount === 1 ? 'key' : 'keys'}` : 'Tweak'}
          </span>
          <ChevronDown
            size={13}
            className={`transition-transform ${rotationOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {rotationOpen && (
        <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
          <div className={`grid grid-cols-4 gap-1 p-0.5 rounded-lg ${sfx.segTrack}`}>
            {(
              [
                { id: 'rightArm', label: 'Right' },
                { id: 'leftArm', label: 'Left' },
                { id: 'bothArms', label: 'Both' },
                { id: 'upperBody', label: 'Body' },
              ] as const
            ).map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => setRotationRegion(reg.id)}
                className={`py-1 px-1 rounded-md text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                  rotationRegion === reg.id
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-700 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {reg.label}
              </button>
            ))}
          </div>

          {rotationRegion !== 'upperBody' && (
            <div className="space-y-2">
              {rotationRegion === 'bothArms' && (
                <div className="px-2 py-1 rounded-md bg-[#DEC37E]/12 border border-[#A88B44]/40 flex items-center justify-between text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E]">
                  <span>Editing Both Arms</span>
                  <span className="font-semibold opacity-85">Mirrored L + R</span>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                  <span>Upper Arm &amp; Shoulder</span>
                  <button
                    type="button"
                    onClick={() => handleResetArmKeys(UPPER_ARM_KEYS, rotationRegion)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold normal-case ${sfx.miniBtn}`}
                    title="Zero upper arm & shoulder controls for selected side"
                  >
                    0°
                  </button>
                </div>
                <SliderNumericPair
                  label="Lift Forward / Up"
                  value={readArmSculptVal('upperLift', rotationRegion)}
                  min={-110}
                  max={110}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('upperLift', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="In / Out Spread"
                  value={readArmSculptVal('upperSpread', rotationRegion)}
                  min={-60}
                  max={110}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('upperSpread', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Arm Twist"
                  value={readArmSculptVal('upperTwist', rotationRegion)}
                  min={-90}
                  max={90}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('upperTwist', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Shoulder Shrug Up / Down"
                  value={readArmSculptVal('shoulderShrug', rotationRegion)}
                  min={-30}
                  max={35}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('shoulderShrug', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Shoulder Fwd / Back"
                  value={readArmSculptVal('shoulderFwdBack', rotationRegion)}
                  min={-35}
                  max={35}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('shoulderFwdBack', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Shoulder Tilt Roll"
                  value={readArmSculptVal('shoulderTilt', rotationRegion)}
                  min={-25}
                  max={25}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('shoulderTilt', v, rotationRegion)}
                />
              </div>

              <div className={`pt-1.5 ${sfx.dividerSub} space-y-1.5`}>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                  <span>Lower Arm (Elbow &amp; Forearm)</span>
                  <button
                    type="button"
                    onClick={() => handleResetArmKeys(LOWER_ARM_KEYS, rotationRegion)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold normal-case ${sfx.miniBtn}`}
                    title="Zero elbow & forearm controls for selected side"
                  >
                    0°
                  </button>
                </div>
                <SliderNumericPair
                  label="Elbow Bend"
                  value={readArmSculptVal('elbowBend', rotationRegion)}
                  min={-90}
                  max={130}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('elbowBend', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Forearm Twist (Palm)"
                  value={readArmSculptVal('forearmTwist', rotationRegion)}
                  min={-110}
                  max={110}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('forearmTwist', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Forearm Flare / Swing"
                  value={readArmSculptVal('forearmFlare', rotationRegion)}
                  min={-65}
                  max={65}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('forearmFlare', v, rotationRegion)}
                />
              </div>

              <div className={`pt-1.5 ${sfx.dividerSub} space-y-1.5`}>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                  <span>Wrist &amp; Hand (Keyed)</span>
                  <button
                    type="button"
                    onClick={() => handleResetArmKeys(WRIST_SCULPT_KEYS, rotationRegion)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold normal-case ${sfx.miniBtn}`}
                    title="Zero wrist keyframe controls for selected side"
                  >
                    0°
                  </button>
                </div>
                <SliderNumericPair
                  label="Wrist Bend Back / Fwd"
                  value={readArmSculptVal('wristBend', rotationRegion)}
                  min={-90}
                  max={90}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('wristBend', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Wrist Twist / Roll"
                  value={readArmSculptVal('wristTwist', rotationRegion)}
                  min={-110}
                  max={110}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('wristTwist', v, rotationRegion)}
                />
                <SliderNumericPair
                  label="Wrist Tilt / Side Wave"
                  value={readArmSculptVal('wristTilt', rotationRegion)}
                  min={-60}
                  max={60}
                  step={1}
                  unit="°"
                  onChange={(v) => writeArmSculptVal('wristTilt', v, rotationRegion)}
                />
              </div>

              <div className={`flex items-center gap-1.5 pt-1 ${sfx.dividerSub}`}>
                {rotationRegion !== 'bothArms' ? (
                  <button
                    type="button"
                    onClick={() => handleMirrorArmToOpposite(rotationRegion)}
                    title={`Mirror this ${rotationRegion === 'rightArm' ? 'right' : 'left'} arm's shoulder, elbow, and wrist pose to the opposite side`}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <FlipHorizontal2 size={10} />
                    <span>
                      Mirror → {rotationRegion === 'rightArm' ? 'Left' : 'Right'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      handleResetArmKeys(
                        [...UPPER_ARM_KEYS, ...LOWER_ARM_KEYS, ...WRIST_SCULPT_KEYS],
                        'bothArms'
                      )
                    }
                    title="Zero both arms at current frame while keeping Head & Torso"
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <RotateCcw size={10} />
                    <span>Reset Both Arms</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {rotationRegion === 'upperBody' && (
            <div className="space-y-1.5">
              <SliderNumericPair
                label="Head Nod"
                value={Math.round(effectiveDelta.headRx ?? 0)}
                min={-40}
                max={40}
                step={1}
                unit="°"
                onChange={(v) => handleUpdateSculptField('headRx', v)}
              />
              <SliderNumericPair
                label="Head Turn"
                value={Math.round(effectiveDelta.headRy ?? 0)}
                min={-65}
                max={65}
                step={1}
                unit="°"
                onChange={(v) => handleUpdateSculptField('headRy', v)}
              />
              <SliderNumericPair
                label="Head Tilt"
                value={Math.round(effectiveDelta.headRz ?? 0)}
                min={-35}
                max={35}
                step={1}
                unit="°"
                onChange={(v) => handleUpdateSculptField('headRz', v)}
              />
              <SliderNumericPair
                label="Torso Lean"
                value={Math.round(effectiveDelta.torsoLean ?? 0)}
                min={-35}
                max={40}
                step={1}
                unit="°"
                onChange={(v) => handleUpdateSculptField('torsoLean', v)}
              />
              <SliderNumericPair
                label="Torso Twist"
                value={Math.round(effectiveDelta.torsoTwist ?? 0)}
                min={-45}
                max={45}
                step={1}
                unit="°"
                onChange={(v) => handleUpdateSculptField('torsoTwist', v)}
              />
            </div>
          )}

          <div className={`flex items-center justify-between gap-1.5 pt-1 ${sfx.dividerTop}`}>
            <button
              type="button"
              onClick={handleCommitSculptKey}
              className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                hasUnsavedDraft ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
              }`}
            >
              <KeyRound size={10} />
              <span>Key Pose at {Math.round(timeNorm * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={handleResetSculptAtPlayhead}
              title="Zero all rotation adjustments at current frame"
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={10} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

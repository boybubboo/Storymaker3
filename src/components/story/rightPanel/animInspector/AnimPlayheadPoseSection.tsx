import React from 'react';
import { FlipHorizontal2, RotateCcw } from 'lucide-react';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import { SliderNumericPair } from '../StoryRightShared';
import type { BodyRegionId, PoseScope, SideChoice } from './animInspectorHelpers';

interface AnimPlayheadPoseSectionProps {
  bodyRegion: BodyRegionId;
  armSide: SideChoice;
  setArmSide: React.Dispatch<React.SetStateAction<SideChoice>>;
  handSide: SideChoice;
  setHandSide: React.Dispatch<React.SetStateAction<SideChoice>>;
  legSide: SideChoice;
  setLegSide: React.Dispatch<React.SetStateAction<SideChoice>>;
  setPoseScope: React.Dispatch<React.SetStateAction<PoseScope>>;
  playheadPct: number;
  sampledMiniPose: {
    bones: Partial<Record<string, [number, number, number]>>;
    hipsOffsetY: number;
  };
  getMiniVec: (role: string) => [number, number, number];
  getMiniBoneAngle: (role: string, axis: 0 | 1 | 2) => number;
  setMiniBoneAxis: (role: string, axis: 0 | 1 | 2, deg: number) => void;
  setMiniPoseBonesAndHips: (
    boneUpdates: Partial<Record<string, [number, number, number]>>,
    nextHipsOffsetY?: number
  ) => void;
  resetMiniRegion: (roles: string[], resetHipsY?: boolean) => void;
  regionHasEdits: (region: BodyRegionId) => boolean;
}

export const AnimPlayheadPoseSection: React.FC<AnimPlayheadPoseSectionProps> = ({
  bodyRegion,
  armSide,
  setArmSide,
  handSide,
  setHandSide,
  legSide,
  setLegSide,
  setPoseScope,
  playheadPct,
  sampledMiniPose,
  getMiniVec,
  getMiniBoneAngle,
  setMiniBoneAxis,
  setMiniPoseBonesAndHips,
  resetMiniRegion,
  regionHasEdits,
}) => {
  return (
    <div className="space-y-1.5">
      {bodyRegion === 'quick' && (
        <>
          <SliderNumericPair
            label="Head Turn (L / R)"
            value={getMiniBoneAngle('head', 1)}
            min={-75}
            max={75}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('head', 1, v)}
          />
          <SliderNumericPair
            label="Head Tilt (U / D)"
            value={getMiniBoneAngle('head', 0)}
            min={-45}
            max={45}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('head', 0, v)}
          />
          <SliderNumericPair
            label="Torso Lean (Fwd / Back)"
            value={getMiniBoneAngle('spine', 0)}
            min={-55}
            max={65}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('spine', 0, v)}
          />
          <SliderNumericPair
            label="Arms Raise (Both)"
            value={Math.round(
              (getMiniBoneAngle('leftUpperArm', 0) + getMiniBoneAngle('rightUpperArm', 0)) * 0.5
            )}
            min={-130}
            max={90}
            step={1}
            unit="°"
            onChange={(v) => {
              const l = getMiniVec('leftUpperArm');
              const r = getMiniVec('rightUpperArm');
              setMiniPoseBonesAndHips({
                leftUpperArm: [v, l[1], l[2]],
                rightUpperArm: [v, r[1], r[2]],
              });
            }}
          />
          <SliderNumericPair
            label="Legs Lift (Both)"
            value={Math.round(
              (getMiniBoneAngle('leftUpperLeg', 0) + getMiniBoneAngle('rightUpperLeg', 0)) * 0.5
            )}
            min={-105}
            max={70}
            step={1}
            unit="°"
            onChange={(v) => {
              const l = getMiniVec('leftUpperLeg');
              const r = getMiniVec('rightUpperLeg');
              setMiniPoseBonesAndHips({
                leftUpperLeg: [v, l[1], l[2]],
                rightUpperLeg: [v, r[1], r[2]],
              });
            }}
          />
          <SliderNumericPair
            label="Hips Height (Y)"
            value={sampledMiniPose.hipsOffsetY}
            min={-0.65}
            max={0.65}
            step={0.01}
            unit="m"
            onChange={(v) => setMiniPoseBonesAndHips({}, v)}
          />
        </>
      )}

      {bodyRegion === 'head' && (
        <>
          <SliderNumericPair
            label="Head Nod (Pitch)"
            value={getMiniBoneAngle('head', 0)}
            min={-55}
            max={55}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('head', 0, v)}
          />
          <SliderNumericPair
            label="Head Turn (L / R)"
            value={getMiniBoneAngle('head', 1)}
            min={-80}
            max={80}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('head', 1, v)}
          />
          <SliderNumericPair
            label="Head Side Tilt"
            value={getMiniBoneAngle('head', 2)}
            min={-45}
            max={45}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('head', 2, v)}
          />
          <SliderNumericPair
            label="Neck Pitch"
            value={getMiniBoneAngle('neck', 0)}
            min={-35}
            max={35}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('neck', 0, v)}
          />
          <SliderNumericPair
            label="Neck Turn (L / R)"
            value={getMiniBoneAngle('neck', 1)}
            min={-45}
            max={45}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('neck', 1, v)}
          />
          {regionHasEdits('head') && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => resetMiniRegion(['head', 'neck'])}
                className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
              >
                <RotateCcw size={9} />
                <span>Reset Head at {playheadPct}%</span>
              </button>
            </div>
          )}
        </>
      )}

      {bodyRegion === 'arms' && (() => {
        const lU = getMiniVec('leftUpperArm');
        const rU = getMiniVec('rightUpperArm');
        const lL = getMiniVec('leftLowerArm');
        const rL = getMiniVec('rightLowerArm');
        const liftVal =
          armSide === 'left'
            ? lU[0]
            : armSide === 'right'
            ? rU[0]
            : Math.round((lU[0] + rU[0]) * 0.5);
        const spreadVal =
          armSide === 'left'
            ? lU[2]
            : armSide === 'right'
            ? -rU[2]
            : Math.round((lU[2] - rU[2]) * 0.5);
        const twistVal =
          armSide === 'left'
            ? lU[1]
            : armSide === 'right'
            ? -rU[1]
            : Math.round((lU[1] - rU[1]) * 0.5);
        const elbowVal =
          armSide === 'left'
            ? lL[0]
            : armSide === 'right'
            ? rL[0]
            : Math.round((lL[0] + rL[0]) * 0.5);

        return (
          <>
            <div className="flex items-center gap-1">
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(['left', 'both', 'right'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setArmSide(s)}
                    className={`py-0.5 rounded text-[10px] font-extrabold capitalize ${EMBOSSED_TAB_BASE} ${
                      armSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {armSide !== 'both' && (
                <button
                  type="button"
                  onClick={() => {
                    if (armSide === 'left') {
                      setMiniPoseBonesAndHips({
                        rightUpperArm: [lU[0], -lU[1], -lU[2]],
                        rightLowerArm: [lL[0], -lL[1], -lL[2]],
                      });
                    } else {
                      setMiniPoseBonesAndHips({
                        leftUpperArm: [rU[0], -rU[1], -rU[2]],
                        leftLowerArm: [rL[0], -rL[1], -rL[2]],
                      });
                    }
                  }}
                  title={`Copy ${armSide} arm to opposite side`}
                  className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] hover:border-[#DEC37E] inline-flex items-center gap-0.5 shrink-0"
                >
                  <FlipHorizontal2 size={9} />
                  <span>Match</span>
                </button>
              )}
            </div>
            <SliderNumericPair
              label="Arm Raise / Swing"
              value={liftVal}
              min={-140}
              max={95}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 0, v);
                else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftUpperArm: [v, lU[1], lU[2]],
                    rightUpperArm: [v, rU[1], rU[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Arm Out / In"
              value={spreadVal}
              min={-65}
              max={95}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 2, v);
                else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 2, -v);
                else {
                  setMiniPoseBonesAndHips({
                    leftUpperArm: [lU[0], lU[1], v],
                    rightUpperArm: [rU[0], rU[1], -v],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Upper Arm Twist"
              value={twistVal}
              min={-90}
              max={90}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 1, v);
                else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 1, -v);
                else {
                  setMiniPoseBonesAndHips({
                    leftUpperArm: [lU[0], v, lU[2]],
                    rightUpperArm: [rU[0], -v, rU[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Elbow Bend"
              value={elbowVal}
              min={-130}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setMiniBoneAxis('leftLowerArm', 0, v);
                else if (armSide === 'right') setMiniBoneAxis('rightLowerArm', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftLowerArm: [v, lL[1], lL[2]],
                    rightLowerArm: [v, rL[1], rL[2]],
                  });
                }
              }}
            />
            {regionHasEdits('arms') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    resetMiniRegion([
                      'leftUpperArm',
                      'rightUpperArm',
                      'leftLowerArm',
                      'rightLowerArm',
                    ])
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Arms at {playheadPct}%</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {bodyRegion === 'hands' && (() => {
        const lH = getMiniVec('leftHand');
        const rH = getMiniVec('rightHand');
        const pitch =
          handSide === 'left'
            ? lH[0]
            : handSide === 'right'
            ? rH[0]
            : Math.round((lH[0] + rH[0]) * 0.5);
        const twist =
          handSide === 'left'
            ? lH[1]
            : handSide === 'right'
            ? -rH[1]
            : Math.round((lH[1] - rH[1]) * 0.5);
        const tilt =
          handSide === 'left'
            ? lH[2]
            : handSide === 'right'
            ? -rH[2]
            : Math.round((lH[2] - rH[2]) * 0.5);

        return (
          <>
            <div className="grid grid-cols-3 gap-1">
              {(['left', 'both', 'right'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setHandSide(s)}
                  className={`py-0.5 rounded text-[10px] font-extrabold capitalize ${EMBOSSED_TAB_BASE} ${
                    handSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <SliderNumericPair
              label="Wrist Bend"
              value={pitch}
              min={-75}
              max={75}
              step={1}
              unit="°"
              onChange={(v) => {
                if (handSide === 'left') setMiniBoneAxis('leftHand', 0, v);
                else if (handSide === 'right') setMiniBoneAxis('rightHand', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftHand: [v, lH[1], lH[2]],
                    rightHand: [v, rH[1], rH[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Wrist Twist"
              value={twist}
              min={-90}
              max={90}
              step={1}
              unit="°"
              onChange={(v) => {
                if (handSide === 'left') setMiniBoneAxis('leftHand', 1, v);
                else if (handSide === 'right') setMiniBoneAxis('rightHand', 1, -v);
                else {
                  setMiniPoseBonesAndHips({
                    leftHand: [lH[0], v, lH[2]],
                    rightHand: [rH[0], -v, rH[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Wrist Side Tilt"
              value={tilt}
              min={-55}
              max={55}
              step={1}
              unit="°"
              onChange={(v) => {
                if (handSide === 'left') setMiniBoneAxis('leftHand', 2, v);
                else if (handSide === 'right') setMiniBoneAxis('rightHand', 2, -v);
                else {
                  setMiniPoseBonesAndHips({
                    leftHand: [lH[0], lH[1], v],
                    rightHand: [rH[0], rH[1], -v],
                  });
                }
              }}
            />
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() => setPoseScope('clip')}
                className="text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] hover:underline"
              >
                Edit Finger Grips (Whole Clip) →
              </button>
              {regionHasEdits('hands') && (
                <button
                  type="button"
                  onClick={() => resetMiniRegion(['leftHand', 'rightHand'])}
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </>
        );
      })()}

      {bodyRegion === 'legs' && (() => {
        const lU = getMiniVec('leftUpperLeg');
        const rU = getMiniVec('rightUpperLeg');
        const lK = getMiniVec('leftLowerLeg');
        const rK = getMiniVec('rightLowerLeg');
        const lF = getMiniVec('leftFoot');
        const rF = getMiniVec('rightFoot');

        const thighPitch =
          legSide === 'left'
            ? lU[0]
            : legSide === 'right'
            ? rU[0]
            : Math.round((lU[0] + rU[0]) * 0.5);
        const thighOut =
          legSide === 'left'
            ? lU[2]
            : legSide === 'right'
            ? -rU[2]
            : Math.round((lU[2] - rU[2]) * 0.5);
        const kneeBend =
          legSide === 'left'
            ? lK[0]
            : legSide === 'right'
            ? rK[0]
            : Math.round((lK[0] + rK[0]) * 0.5);
        const anklePitch =
          legSide === 'left'
            ? lF[0]
            : legSide === 'right'
            ? rF[0]
            : Math.round((lF[0] + rF[0]) * 0.5);

        return (
          <>
            <div className="flex items-center gap-1">
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(['left', 'both', 'right'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setLegSide(s)}
                    className={`py-0.5 rounded text-[10px] font-extrabold capitalize ${EMBOSSED_TAB_BASE} ${
                      legSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {legSide !== 'both' && (
                <button
                  type="button"
                  onClick={() => {
                    if (legSide === 'left') {
                      setMiniPoseBonesAndHips({
                        rightUpperLeg: [lU[0], -lU[1], -lU[2]],
                        rightLowerLeg: [lK[0], -lK[1], -lK[2]],
                        rightFoot: [lF[0], -lF[1], -lF[2]],
                      });
                    } else {
                      setMiniPoseBonesAndHips({
                        leftUpperLeg: [rU[0], -rU[1], -rU[2]],
                        leftLowerLeg: [rK[0], -rK[1], -rK[2]],
                        leftFoot: [rF[0], -rF[1], -rF[2]],
                      });
                    }
                  }}
                  title={`Copy ${legSide} leg to opposite side`}
                  className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] hover:border-[#DEC37E] inline-flex items-center gap-0.5 shrink-0"
                >
                  <FlipHorizontal2 size={9} />
                  <span>Match</span>
                </button>
              )}
            </div>
            <SliderNumericPair
              label="Thigh Lift / Back"
              value={thighPitch}
              min={-115}
              max={75}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setMiniBoneAxis('leftUpperLeg', 0, v);
                else if (legSide === 'right') setMiniBoneAxis('rightUpperLeg', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftUpperLeg: [v, lU[1], lU[2]],
                    rightUpperLeg: [v, rU[1], rU[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Thigh Spread Out"
              value={thighOut}
              min={-45}
              max={65}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setMiniBoneAxis('leftUpperLeg', 2, v);
                else if (legSide === 'right') setMiniBoneAxis('rightUpperLeg', 2, -v);
                else {
                  setMiniPoseBonesAndHips({
                    leftUpperLeg: [lU[0], lU[1], v],
                    rightUpperLeg: [rU[0], rU[1], -v],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Knee Bend"
              value={kneeBend}
              min={-25}
              max={135}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setMiniBoneAxis('leftLowerLeg', 0, v);
                else if (legSide === 'right') setMiniBoneAxis('rightLowerLeg', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftLowerLeg: [v, lK[1], lK[2]],
                    rightLowerLeg: [v, rK[1], rK[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Ankle Point / Flex"
              value={anklePitch}
              min={-55}
              max={55}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setMiniBoneAxis('leftFoot', 0, v);
                else if (legSide === 'right') setMiniBoneAxis('rightFoot', 0, v);
                else {
                  setMiniPoseBonesAndHips({
                    leftFoot: [v, lF[1], lF[2]],
                    rightFoot: [v, rF[1], rF[2]],
                  });
                }
              }}
            />
            {regionHasEdits('legs') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    resetMiniRegion([
                      'leftUpperLeg',
                      'rightUpperLeg',
                      'leftLowerLeg',
                      'rightLowerLeg',
                      'leftFoot',
                      'rightFoot',
                    ])
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Legs at {playheadPct}%</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {bodyRegion === 'torso' && (
        <>
          <SliderNumericPair
            label="Spine Lean (Fwd / Back)"
            value={getMiniBoneAngle('spine', 0)}
            min={-55}
            max={65}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('spine', 0, v)}
          />
          <SliderNumericPair
            label="Chest Twist (L / R)"
            value={getMiniBoneAngle('chest', 1)}
            min={-60}
            max={60}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('chest', 1, v)}
          />
          <SliderNumericPair
            label="Chest Side Lean"
            value={getMiniBoneAngle('chest', 2)}
            min={-40}
            max={40}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('chest', 2, v)}
          />
          <SliderNumericPair
            label="Pelvis Tilt (Fwd / Back)"
            value={getMiniBoneAngle('hips', 0)}
            min={-35}
            max={35}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('hips', 0, v)}
          />
          <SliderNumericPair
            label="Pelvis Twist (L / R)"
            value={getMiniBoneAngle('hips', 1)}
            min={-55}
            max={55}
            step={1}
            unit="°"
            onChange={(v) => setMiniBoneAxis('hips', 1, v)}
          />
          <SliderNumericPair
            label="Hips Height (Y)"
            value={sampledMiniPose.hipsOffsetY}
            min={-0.65}
            max={0.65}
            step={0.01}
            unit="m"
            onChange={(v) => setMiniPoseBonesAndHips({}, v)}
          />
          {regionHasEdits('torso') && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => resetMiniRegion(['spine', 'chest', 'hips'], true)}
                className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
              >
                <RotateCcw size={9} />
                <span>Reset Torso at {playheadPct}%</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

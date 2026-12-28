import React from 'react';
import { ChevronDown, ChevronRight, FlipHorizontal2, RotateCcw } from 'lucide-react';
import type { HandPoseState, MotionImportCalibration } from '../../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import {
  normalizeStoryHandGripValue,
  StoryHandGripControllerCard,
} from '../StoryHandGripControllerCard';
import { SliderNumericPair } from '../StoryRightShared';
import {
  JOINT_OFFSET_OPTIONS,
  hasArmCalEdits,
  hasHandCalEdits,
  hasHeadCalEdits,
  hasLegCalEdits,
  hasTorsoCalEdits,
  type BodyRegionId,
  type SideChoice,
} from './animInspectorHelpers';

interface AnimWholeClipOffsetSectionProps {
  bodyRegion: BodyRegionId;
  cal: MotionImportCalibration;
  patchCal: (patch: Partial<MotionImportCalibration>) => void;
  armSide: SideChoice;
  setArmSide: React.Dispatch<React.SetStateAction<SideChoice>>;
  legSide: SideChoice;
  setLegSide: React.Dispatch<React.SetStateAction<SideChoice>>;
  getJointVec: (role: string) => [number, number, number];
  setRoleAxis: (
    role: string,
    axisIdx: 0 | 1 | 2,
    deg: number,
    extraCal?: Partial<MotionImportCalibration>
  ) => void;
  patchJointOffsets: (
    updates: Record<string, [number, number, number] | null>,
    extraCal?: Partial<MotionImportCalibration>
  ) => void;
  openFineJoint: boolean;
  setOpenFineJoint: React.Dispatch<React.SetStateAction<boolean>>;
  selectedJoint: string;
  setSelectedJoint: React.Dispatch<React.SetStateAction<string>>;
  modifiedJointKeys: string[];
  jointRot: [number, number, number];
  jointPos: [number, number, number];
  setJointRotAxis: (axisIdx: 0 | 1 | 2, deg: number) => void;
  setJointPosAxis: (axisIdx: 0 | 1 | 2, meters: number) => void;
}

export const AnimWholeClipOffsetSection: React.FC<AnimWholeClipOffsetSectionProps> = ({
  bodyRegion,
  cal,
  patchCal,
  armSide,
  setArmSide,
  legSide,
  setLegSide,
  getJointVec,
  setRoleAxis,
  patchJointOffsets,
  openFineJoint,
  setOpenFineJoint,
  selectedJoint,
  setSelectedJoint,
  modifiedJointKeys,
  jointRot,
  jointPos,
  setJointRotAxis,
  setJointPosAxis,
}) => {
  return (
    <div className="space-y-1.5">
      {bodyRegion === 'quick' && (
        <>
          <SliderNumericPair
            label="Motion Strength"
            value={Math.round((cal.intensity ?? 1) * 100)}
            min={0}
            max={200}
            step={5}
            unit="%"
            onChange={(pct) => patchCal({ intensity: pct / 100 })}
          />
          <SliderNumericPair
            label="Torso Lean (Fwd / Back)"
            value={cal.torsoLeanDeg ?? 0}
            min={-30}
            max={35}
            step={1}
            unit="°"
            onChange={(torsoLeanDeg) => patchCal({ torsoLeanDeg })}
          />
          <SliderNumericPair
            label="Arms Clearance"
            value={cal.armSpreadDeg ?? 0}
            min={-25}
            max={45}
            step={1}
            unit="°"
            onChange={(armSpreadDeg) => patchCal({ armSpreadDeg })}
          />
          <SliderNumericPair
            label="Shoulder Spread"
            value={cal.shoulderSpreadDeg ?? 0}
            min={-25}
            max={35}
            step={1}
            unit="°"
            onChange={(shoulderSpreadDeg) => patchCal({ shoulderSpreadDeg })}
          />
          <SliderNumericPair
            label="Head Tilt (Nod)"
            value={cal.headTiltDeg ?? 0}
            min={-40}
            max={40}
            step={1}
            unit="°"
            onChange={(headTiltDeg) => patchCal({ headTiltDeg })}
          />
        </>
      )}

      {bodyRegion === 'head' && (() => {
        const headVec = getJointVec('head');
        const neckVec = getJointVec('neck');
        return (
          <>
            <SliderNumericPair
              label="Head Tilt (Nod)"
              value={cal.headTiltDeg ?? 0}
              min={-40}
              max={40}
              step={1}
              unit="°"
              onChange={(headTiltDeg) => patchCal({ headTiltDeg })}
            />
            <SliderNumericPair
              label="Head Turn (L / R)"
              value={headVec[1]}
              min={-75}
              max={75}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('head', 1, v)}
            />
            <SliderNumericPair
              label="Head Side Tilt"
              value={headVec[2]}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('head', 2, v)}
            />
            <SliderNumericPair
              label="Neck Pitch"
              value={neckVec[0]}
              min={-35}
              max={35}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('neck', 0, v)}
            />
            <SliderNumericPair
              label="Neck Turn (L / R)"
              value={neckVec[1]}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('neck', 1, v)}
            />
            {hasHeadCalEdits(cal) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets({ head: null, neck: null }, { headTiltDeg: undefined })
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Head</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {bodyRegion === 'arms' && (() => {
        const lUpper = getJointVec('leftUpperArm');
        const rUpper = getJointVec('rightUpperArm');
        const lLower = getJointVec('leftLowerArm');
        const rLower = getJointVec('rightLowerArm');

        const armOutVal =
          armSide === 'left'
            ? cal.leftArmOutDeg ?? 0
            : armSide === 'right'
            ? cal.rightArmOutDeg ?? 0
            : Math.round(((cal.leftArmOutDeg ?? 0) + (cal.rightArmOutDeg ?? 0)) * 0.5);
        const armFwdVal =
          armSide === 'left'
            ? cal.leftArmFwdDeg ?? 0
            : armSide === 'right'
            ? cal.rightArmFwdDeg ?? 0
            : Math.round(((cal.leftArmFwdDeg ?? 0) + (cal.rightArmFwdDeg ?? 0)) * 0.5);
        const upperTwistVal =
          armSide === 'left'
            ? lUpper[1]
            : armSide === 'right'
            ? -rUpper[1]
            : Math.round((lUpper[1] - rUpper[1]) * 0.5);
        const elbowBendVal =
          armSide === 'left'
            ? lLower[0]
            : armSide === 'right'
            ? rLower[0]
            : Math.round((lLower[0] + rLower[0]) * 0.5);
        const forearmTwistVal =
          armSide === 'left'
            ? lLower[1]
            : armSide === 'right'
            ? -rLower[1]
            : Math.round((lLower[1] - rLower[1]) * 0.5);

        return (
          <>
            <SliderNumericPair
              label="Both Arms Clearance"
              value={cal.armSpreadDeg ?? 0}
              min={-25}
              max={45}
              step={1}
              unit="°"
              onChange={(armSpreadDeg) => patchCal({ armSpreadDeg })}
            />
            <SliderNumericPair
              label="Shoulder Spread"
              value={cal.shoulderSpreadDeg ?? 0}
              min={-25}
              max={35}
              step={1}
              unit="°"
              onChange={(shoulderSpreadDeg) => patchCal({ shoulderSpreadDeg })}
            />
            <div className="flex items-center gap-1 pt-0.5">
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
                      patchJointOffsets(
                        {
                          rightUpperArm: [lUpper[0], -lUpper[1], -lUpper[2]],
                          rightLowerArm: [lLower[0], -lLower[1], -lLower[2]],
                        },
                        {
                          rightArmOutDeg: cal.leftArmOutDeg,
                          rightArmFwdDeg: cal.leftArmFwdDeg,
                        }
                      );
                    } else {
                      patchJointOffsets(
                        {
                          leftUpperArm: [rUpper[0], -rUpper[1], -rUpper[2]],
                          leftLowerArm: [rLower[0], -rLower[1], -rLower[2]],
                        },
                        {
                          leftArmOutDeg: cal.rightArmOutDeg,
                          leftArmFwdDeg: cal.rightArmFwdDeg,
                        }
                      );
                    }
                  }}
                  title={`Mirror ${armSide} arm to opposite side`}
                  className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] hover:border-[#DEC37E] inline-flex items-center gap-0.5 shrink-0"
                >
                  <FlipHorizontal2 size={9} />
                  <span>Match</span>
                </button>
              )}
            </div>
            <SliderNumericPair
              label="Upper Arm Out / Lift"
              value={armOutVal}
              min={-35}
              max={65}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') patchCal({ leftArmOutDeg: v });
                else if (armSide === 'right') patchCal({ rightArmOutDeg: v });
                else patchCal({ leftArmOutDeg: v, rightArmOutDeg: v });
              }}
            />
            <SliderNumericPair
              label="Upper Arm Fwd / Back"
              value={armFwdVal}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') patchCal({ leftArmFwdDeg: v });
                else if (armSide === 'right') patchCal({ rightArmFwdDeg: v });
                else patchCal({ leftArmFwdDeg: v, rightArmFwdDeg: v });
              }}
            />
            <SliderNumericPair
              label="Upper Arm Twist"
              value={upperTwistVal}
              min={-90}
              max={90}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setRoleAxis('leftUpperArm', 1, v);
                else if (armSide === 'right') setRoleAxis('rightUpperArm', 1, -v);
                else {
                  patchJointOffsets({
                    leftUpperArm: [lUpper[0], v, lUpper[2]],
                    rightUpperArm: [rUpper[0], -v, rUpper[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Elbow Bend"
              value={elbowBendVal}
              min={-120}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setRoleAxis('leftLowerArm', 0, v);
                else if (armSide === 'right') setRoleAxis('rightLowerArm', 0, v);
                else {
                  patchJointOffsets({
                    leftLowerArm: [v, lLower[1], lLower[2]],
                    rightLowerArm: [v, rLower[1], rLower[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Forearm Twist"
              value={forearmTwistVal}
              min={-110}
              max={110}
              step={1}
              unit="°"
              onChange={(v) => {
                if (armSide === 'left') setRoleAxis('leftLowerArm', 1, v);
                else if (armSide === 'right') setRoleAxis('rightLowerArm', 1, -v);
                else {
                  patchJointOffsets({
                    leftLowerArm: [lLower[0], v, lLower[2]],
                    rightLowerArm: [rLower[0], -v, rLower[2]],
                  });
                }
              }}
            />
            {hasArmCalEdits(cal) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets(
                      {
                        leftUpperArm: null,
                        rightUpperArm: null,
                        leftLowerArm: null,
                        rightLowerArm: null,
                      },
                      {
                        armSpreadDeg: undefined,
                        shoulderSpreadDeg: undefined,
                        leftArmOutDeg: undefined,
                        rightArmOutDeg: undefined,
                        leftArmFwdDeg: undefined,
                        rightArmFwdDeg: undefined,
                      }
                    )
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Arms</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {bodyRegion === 'hands' && (() => {
        const leftVal = normalizeStoryHandGripValue({
          ...(cal.handPoses?.left ?? {}),
          wristBendDeg: cal.leftWristBendDeg ?? 0,
          wristRotateDeg: cal.leftWristRotateDeg ?? 0,
        });
        const rightVal = normalizeStoryHandGripValue({
          ...(cal.handPoses?.right ?? {}),
          wristBendDeg: cal.rightWristBendDeg ?? 0,
          wristRotateDeg: cal.rightWristRotateDeg ?? 0,
        });
        const toCalHandState = (val: ReturnType<typeof normalizeStoryHandGripValue>): HandPoseState => ({
          fingerBend: val.fingerBend,
          thumbBend: val.thumbBend,
          indexBend: val.indexBend,
          middleBend: val.middleBend,
          ringBend: val.ringBend,
          pinkyBend: val.pinkyBend,
          preset: val.preset,
        });
        const hasFingerChange = (patch: Partial<ReturnType<typeof normalizeStoryHandGripValue>>) =>
          patch.fingerBend !== undefined ||
          patch.thumbBend !== undefined ||
          patch.indexBend !== undefined ||
          patch.middleBend !== undefined ||
          patch.ringBend !== undefined ||
          patch.pinkyBend !== undefined;

        return (
          <StoryHandGripControllerCard
            left={leftVal}
            right={rightVal}
            collapsible={false}
            editedLabel={hasHandCalEdits(cal) ? 'Tweaked' : undefined}
            subtitle="Wrist bend, twist & finger grip"
            onUpdateSide={(targetSide, patch) => {
              const nextCal: Partial<MotionImportCalibration> = {};
              const nextHands = { ...(cal.handPoses ?? {}) };
              if (targetSide === 'left' || targetSide === 'both') {
                const merged = normalizeStoryHandGripValue({ ...leftVal, ...patch });
                if (patch.wristBendDeg !== undefined) {
                  nextCal.leftWristBendDeg = Math.abs(merged.wristBendDeg) < 0.05 ? undefined : merged.wristBendDeg;
                }
                if (patch.wristRotateDeg !== undefined) {
                  nextCal.leftWristRotateDeg = Math.abs(merged.wristRotateDeg) < 0.05 ? undefined : merged.wristRotateDeg;
                }
                if (hasFingerChange(patch) || cal.handPoses?.left) {
                  nextHands.left = toCalHandState(merged);
                }
              }
              if (targetSide === 'right' || targetSide === 'both') {
                const merged = normalizeStoryHandGripValue({ ...rightVal, ...patch });
                if (patch.wristBendDeg !== undefined) {
                  nextCal.rightWristBendDeg = Math.abs(merged.wristBendDeg) < 0.05 ? undefined : merged.wristBendDeg;
                }
                if (patch.wristRotateDeg !== undefined) {
                  nextCal.rightWristRotateDeg = Math.abs(merged.wristRotateDeg) < 0.05 ? undefined : merged.wristRotateDeg;
                }
                if (hasFingerChange(patch) || cal.handPoses?.right) {
                  nextHands.right = toCalHandState(merged);
                }
              }
              nextCal.handPoses = Object.keys(nextHands).length > 0 ? nextHands : undefined;
              patchCal(nextCal);
            }}
            onCopyToOpposite={(fromSide) => {
              const src = fromSide === 'left' ? leftVal : rightVal;
              const opp = fromSide === 'left' ? 'right' : 'left';
              const nextHands = { ...(cal.handPoses ?? {}), [opp]: toCalHandState(src) };
              patchCal({
                ...(opp === 'left'
                  ? {
                      leftWristBendDeg: Math.abs(src.wristBendDeg) < 0.05 ? undefined : src.wristBendDeg,
                      leftWristRotateDeg: Math.abs(src.wristRotateDeg) < 0.05 ? undefined : src.wristRotateDeg,
                    }
                  : {
                      rightWristBendDeg: Math.abs(src.wristBendDeg) < 0.05 ? undefined : src.wristBendDeg,
                      rightWristRotateDeg: Math.abs(src.wristRotateDeg) < 0.05 ? undefined : src.wristRotateDeg,
                    }),
                handPoses: nextHands,
              });
            }}
            onResetSide={(targetSide) => {
              const nextHands = { ...(cal.handPoses ?? {}) };
              const nextCal: Partial<MotionImportCalibration> = {};
              if (targetSide === 'left' || targetSide === 'both') {
                nextCal.leftWristBendDeg = undefined;
                nextCal.leftWristRotateDeg = undefined;
                delete nextHands.left;
              }
              if (targetSide === 'right' || targetSide === 'both') {
                nextCal.rightWristBendDeg = undefined;
                nextCal.rightWristRotateDeg = undefined;
                delete nextHands.right;
              }
              nextCal.handPoses = Object.keys(nextHands).length > 0 ? nextHands : undefined;
              patchCal(nextCal);
            }}
          />
        );
      })()}

      {bodyRegion === 'legs' && (() => {
        const lUpper = getJointVec('leftUpperLeg');
        const rUpper = getJointVec('rightUpperLeg');
        const lKnee = getJointVec('leftLowerLeg');
        const rKnee = getJointVec('rightLowerLeg');
        const lFoot = getJointVec('leftFoot');
        const rFoot = getJointVec('rightFoot');

        const thighPitchVal =
          legSide === 'left'
            ? lUpper[0]
            : legSide === 'right'
            ? rUpper[0]
            : Math.round((lUpper[0] + rUpper[0]) * 0.5);
        const thighOutVal =
          legSide === 'left'
            ? lUpper[2]
            : legSide === 'right'
            ? -rUpper[2]
            : Math.round((lUpper[2] - rUpper[2]) * 0.5);
        const kneeBendVal =
          legSide === 'left'
            ? lKnee[0]
            : legSide === 'right'
            ? rKnee[0]
            : Math.round((lKnee[0] + rKnee[0]) * 0.5);
        const anklePitchVal =
          legSide === 'left'
            ? lFoot[0]
            : legSide === 'right'
            ? rFoot[0]
            : Math.round((lFoot[0] + rFoot[0]) * 0.5);
        const footTurnOutVal =
          legSide === 'left'
            ? lFoot[1]
            : legSide === 'right'
            ? -rFoot[1]
            : Math.round((lFoot[1] - rFoot[1]) * 0.5);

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
                      patchJointOffsets({
                        rightUpperLeg: [lUpper[0], -lUpper[1], -lUpper[2]],
                        rightLowerLeg: [lKnee[0], -lKnee[1], -lKnee[2]],
                        rightFoot: [lFoot[0], -lFoot[1], -lFoot[2]],
                      });
                    } else {
                      patchJointOffsets({
                        leftUpperLeg: [rUpper[0], -rUpper[1], -rUpper[2]],
                        leftLowerLeg: [rKnee[0], -rKnee[1], -rKnee[2]],
                        leftFoot: [rFoot[0], -rFoot[1], -rFoot[2]],
                      });
                    }
                  }}
                  title={`Mirror ${legSide} leg to opposite side`}
                  className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] hover:border-[#DEC37E] inline-flex items-center gap-0.5 shrink-0"
                >
                  <FlipHorizontal2 size={9} />
                  <span>Match</span>
                </button>
              )}
            </div>
            <SliderNumericPair
              label="Thigh Lift / Back"
              value={thighPitchVal}
              min={-85}
              max={65}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setRoleAxis('leftUpperLeg', 0, v);
                else if (legSide === 'right') setRoleAxis('rightUpperLeg', 0, v);
                else {
                  patchJointOffsets({
                    leftUpperLeg: [v, lUpper[1], lUpper[2]],
                    rightUpperLeg: [v, rUpper[1], rUpper[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Thigh Spread Out"
              value={thighOutVal}
              min={-40}
              max={60}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setRoleAxis('leftUpperLeg', 2, v);
                else if (legSide === 'right') setRoleAxis('rightUpperLeg', 2, -v);
                else {
                  patchJointOffsets({
                    leftUpperLeg: [lUpper[0], lUpper[1], v],
                    rightUpperLeg: [rUpper[0], rUpper[1], -v],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Knee Bend"
              value={kneeBendVal}
              min={-30}
              max={120}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setRoleAxis('leftLowerLeg', 0, v);
                else if (legSide === 'right') setRoleAxis('rightLowerLeg', 0, v);
                else {
                  patchJointOffsets({
                    leftLowerLeg: [v, lKnee[1], lKnee[2]],
                    rightLowerLeg: [v, rKnee[1], rKnee[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Ankle Pitch (Point / Flex)"
              value={anklePitchVal}
              min={-55}
              max={55}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setRoleAxis('leftFoot', 0, v);
                else if (legSide === 'right') setRoleAxis('rightFoot', 0, v);
                else {
                  patchJointOffsets({
                    leftFoot: [v, lFoot[1], lFoot[2]],
                    rightFoot: [v, rFoot[1], rFoot[2]],
                  });
                }
              }}
            />
            <SliderNumericPair
              label="Foot Toe Out / In"
              value={footTurnOutVal}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => {
                if (legSide === 'left') setRoleAxis('leftFoot', 1, v);
                else if (legSide === 'right') setRoleAxis('rightFoot', 1, -v);
                else {
                  patchJointOffsets({
                    leftFoot: [lFoot[0], v, lFoot[2]],
                    rightFoot: [rFoot[0], -v, rFoot[2]],
                  });
                }
              }}
            />
            {hasLegCalEdits(cal) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets({
                      leftUpperLeg: null,
                      rightUpperLeg: null,
                      leftLowerLeg: null,
                      rightLowerLeg: null,
                      leftFoot: null,
                      rightFoot: null,
                    })
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Legs</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {bodyRegion === 'torso' && (() => {
        const chestVec = getJointVec('chest');
        const spineVec = getJointVec('spine');
        const hipsVec = getJointVec('hips');
        return (
          <>
            <SliderNumericPair
              label="Torso Lean (Fwd / Back)"
              value={cal.torsoLeanDeg ?? 0}
              min={-30}
              max={35}
              step={1}
              unit="°"
              onChange={(torsoLeanDeg) => patchCal({ torsoLeanDeg })}
            />
            <SliderNumericPair
              label="Chest Twist (L / R)"
              value={chestVec[1]}
              min={-55}
              max={55}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('chest', 1, v)}
            />
            <SliderNumericPair
              label="Chest Side Lean"
              value={chestVec[2]}
              min={-35}
              max={35}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('chest', 2, v)}
            />
            <SliderNumericPair
              label="Spine Twist (Mid)"
              value={spineVec[1]}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('spine', 1, v)}
            />
            <SliderNumericPair
              label="Pelvis Tilt (Fwd / Back)"
              value={hipsVec[0]}
              min={-30}
              max={30}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('hips', 0, v)}
            />
            <SliderNumericPair
              label="Pelvis Twist (L / R)"
              value={hipsVec[1]}
              min={-45}
              max={45}
              step={1}
              unit="°"
              onChange={(v) => setRoleAxis('hips', 1, v)}
            />
            {hasTorsoCalEdits(cal) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets(
                      { chest: null, spine: null, hips: null },
                      { torsoLeanDeg: undefined, intensity: undefined }
                    )
                  }
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Reset Torso</span>
                </button>
              </div>
            )}
          </>
        );
      })()}

      {/* Fine Per-Joint XYZ Push (Collapsed by default inside Whole Clip) */}
      <div className="pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
        <button
          type="button"
          onClick={() => setOpenFineJoint((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E] py-0.5"
        >
          <span>
            Fine Joint Offset &amp; Push{modifiedJointKeys.length > 0 ? ` (${modifiedJointKeys.length})` : ''}
          </span>
          {openFineJoint ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        </button>
        {openFineJoint && (
          <div className="pt-1.5 space-y-1.5">
            <select
              value={selectedJoint}
              onChange={(e) => setSelectedJoint(e.target.value)}
              className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
            >
              {JOINT_OFFSET_OPTIONS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>
            <SliderNumericPair label="Rotate Pitch X" value={jointRot[0]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(0, v)} />
            <SliderNumericPair label="Rotate Yaw Y" value={jointRot[1]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(1, v)} />
            <SliderNumericPair label="Rotate Roll Z" value={jointRot[2]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(2, v)} />
            <SliderNumericPair label="Push Side X" value={jointPos[0]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(0, v)} />
            <SliderNumericPair label="Push Up/Down Y" value={jointPos[1]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(1, v)} />
            <SliderNumericPair label="Push Fwd/Back Z" value={jointPos[2]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(2, v)} />
          </div>
        )}
      </div>
    </div>
  );
};

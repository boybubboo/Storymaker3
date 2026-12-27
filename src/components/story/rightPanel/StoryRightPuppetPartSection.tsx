import React from 'react';
import { FlipHorizontal2, Hand, Lock, Pin, RotateCcw, Unlock } from 'lucide-react';
import type {
  StoryHandPose,
  StoryLimbPinId,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import type { StoryTransformTool } from '../../../types/story';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
} from '../../world/DrawnWorldIcons';
import {
  DEFAULT_HAND_POSE,
  EMPTY_PUPPET_JOINT_POSE,
  STORY_HAND_GESTURE_PRESETS,
  STORY_PUPPET_PARTS,
} from '../storyHelpers';
import {
  evaluateLayeredCharacterMotionAndFace,
  evaluateLimbPinsAtTime,
  getActiveTargetLayer,
} from '../storyLayerCurveHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  normalizeStoryHandGripValue,
  StoryHandGripControllerCard,
} from './StoryHandGripControllerCard';
import { StoryTorsoContactBar } from './StoryTorsoContactBar';
import { isPuppetPoseSeatedOrReclined } from '../../../three/story/storySmartSnap';
import type { StoryMirrorSideScope } from '../../../three/story/storyMarionetteRig';

interface StoryRightPuppetPartSectionProps {
  sceneState: StorySceneState;
  itemId: string;
  part: StoryPuppetPartId;
  playhead?: number;
  activeCharacter: StorySceneItem | null;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onSelectPuppetPart: (part: StoryPuppetPartId | null) => void;
  onUpdatePuppetJoint: (
    itemId: string,
    part: StoryPuppetPartId,
    patch: Partial<StoryPuppetJointPose>,
    mirrorToOpposite?: boolean
  ) => void;
  onCopyPuppetPoseSide?: (
    charId: string,
    fromSide: 'left' | 'right',
    scope?: StoryMirrorSideScope
  ) => void;
  onResetPuppetJoint: (itemId: string, part: StoryPuppetPartId) => void;
  onResetCharacterToNeutral?: (itemId: string) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    pose: Partial<StoryHandPose>,
    mirrorOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  transformTool?: StoryTransformTool;
  onChangeTransformTool?: (tool: StoryTransformTool) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  onSetLimbPinsBatch?: (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => void;
  hideBackLink?: boolean;
}

const PART_TO_LIMB_PIN: Partial<Record<StoryPuppetPartId, { pinId: StoryLimbPinId; limbLabel: string; poleLabel: string }>> = {
  leftFoot: { pinId: 'leftFoot', limbLabel: 'Left Foot', poleLabel: 'Left Knee Aim' },
  leftLowerLeg: { pinId: 'leftFoot', limbLabel: 'Left Foot', poleLabel: 'Left Knee Aim' },
  leftLeg: { pinId: 'leftFoot', limbLabel: 'Left Foot', poleLabel: 'Left Knee Aim' },
  rightFoot: { pinId: 'rightFoot', limbLabel: 'Right Foot', poleLabel: 'Right Knee Aim' },
  rightLowerLeg: { pinId: 'rightFoot', limbLabel: 'Right Foot', poleLabel: 'Right Knee Aim' },
  rightLeg: { pinId: 'rightFoot', limbLabel: 'Right Foot', poleLabel: 'Right Knee Aim' },
  leftHand: { pinId: 'leftHand', limbLabel: 'Left Hand', poleLabel: 'Left Elbow Aim' },
  leftLowerArm: { pinId: 'leftHand', limbLabel: 'Left Hand', poleLabel: 'Left Elbow Aim' },
  leftArm: { pinId: 'leftHand', limbLabel: 'Left Hand', poleLabel: 'Left Elbow Aim' },
  rightHand: { pinId: 'rightHand', limbLabel: 'Right Hand', poleLabel: 'Right Elbow Aim' },
  rightLowerArm: { pinId: 'rightHand', limbLabel: 'Right Hand', poleLabel: 'Right Elbow Aim' },
  rightArm: { pinId: 'rightHand', limbLabel: 'Right Hand', poleLabel: 'Right Elbow Aim' },
};

export const StoryRightPuppetPartSection: React.FC<StoryRightPuppetPartSectionProps> = ({
  sceneState,
  itemId,
  part,
  playhead = 0,
  activeCharacter,
  onUpdateSceneItem,
  onSelectPuppetPart,
  onUpdatePuppetJoint,
  onCopyPuppetPoseSide,
  onResetPuppetJoint,
  onResetCharacterToNeutral,
  onUpdateHandPose,
  transformTool,
  onChangeTransformTool,
  onToggleLimbPin,
  onSetLimbPinsBatch,
  hideBackLink = false,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [handEditBoth, setHandEditBoth] = React.useState(false);
  const targetChar =
    sceneState.items.find((i) => i.id === itemId) ?? activeCharacter;
  const partDef =
    STORY_PUPPET_PARTS.find((p) => p.id === part) ?? STORY_PUPPET_PARTS[0];
  const activeLayer = targetChar ? getActiveTargetLayer(targetChar) : null;
  const liveEvaluatedHands = targetChar
    ? evaluateLayeredCharacterMotionAndFace(targetChar, playhead, sceneState.duration).handPoses
    : undefined;
  const resolvedHandSource =
    liveEvaluatedHands ?? activeLayer?.handPoses ?? targetChar?.handPoses;
  const jointPose: StoryPuppetJointPose =
    activeLayer?.puppetPose?.[partDef.id] ?? EMPTY_PUPPET_JOINT_POSE;
  const clamped = targetChar?.puppetClamp ?? true;
  const rxBounds = clamped ? partDef.limitsDeg.rx : ([-180, 180] as [number, number]);
  const ryBounds = clamped ? partDef.limitsDeg.ry : ([-180, 180] as [number, number]);
  const rzBounds = clamped ? partDef.limitsDeg.rz : ([-180, 180] as [number, number]);

  if (!targetChar) {
    return (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs text-slate-600 dark:text-[#9CB0A3]">
        Add or select a character to pose its body joints.
      </div>
    );
  }

  return (
    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {!hideBackLink && (
              <button
                type="button"
                onClick={() => onSelectPuppetPart(null)}
                className="text-[10px] font-black text-emerald-800 dark:text-[#F3C454] hover:underline flex items-center gap-1 mb-0.5"
                title="Return to character motion & properties inspector"
              >
                ← Character Inspector
              </button>
            )}
            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              {partDef.label}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-[#9CB0A3] truncate">
              {targetChar.name} · {targetChar.puppetMode ?? 'FK'} Mode
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSelectPuppetPart('leftHand')}
              title="Pose Left Hand & Fingers"
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors inline-flex items-center gap-1 ${
                partDef.id === 'leftHand'
                  ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]'
              }`}
            >
              <Hand size={10} />
              <span>L Hand</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectPuppetPart('rightHand')}
              title="Pose Right Hand & Fingers"
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors inline-flex items-center gap-1 ${
                partDef.id === 'rightHand'
                  ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]'
              }`}
            >
              <Hand size={10} />
              <span>R Hand</span>
            </button>
          </div>
        </div>
        <select
          aria-label="Select Body Joint"
          value={partDef.id}
          onChange={(e) => onSelectPuppetPart(e.target.value as StoryPuppetPartId)}
          className="w-full px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold text-slate-900 dark:text-[#F4EFE4] focus:outline-none focus:border-[#F3C454] cursor-pointer"
        >
          {STORY_PUPPET_PARTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* Hand & Grip Controller prominently placed at the top when L/R Hand is selected */}
      {(partDef.id === 'leftHand' || partDef.id === 'rightHand') && onUpdateHandPose && (() => {
        const side: 'left' | 'right' = partDef.id === 'leftHand' ? 'left' : 'right';
        const effectiveSide: 'left' | 'right' | 'both' = handEditBoth ? 'both' : side;
        const leftVal = normalizeStoryHandGripValue(resolvedHandSource?.left);
        const rightVal = normalizeStoryHandGripValue(resolvedHandSource?.right);
        return (
          <StoryHandGripControllerCard
            left={leftVal}
            right={rightVal}
            activeSide={effectiveSide}
            onChangeActiveSide={(nextSide) => {
              if (nextSide === 'both') {
                setHandEditBoth(true);
              } else {
                setHandEditBoth(false);
                if (nextSide === 'left') onSelectPuppetPart('leftHand');
                else if (nextSide === 'right') onSelectPuppetPart('rightHand');
              }
            }}
            onUpdateSide={(targetSide, patch) => {
              onUpdateHandPose(targetChar.id, targetSide, patch, false);
            }}
            onCopyToOpposite={(fromSide) => {
              const src = fromSide === 'left' ? leftVal : rightVal;
              const opp = fromSide === 'left' ? 'right' : 'left';
              onUpdateHandPose(targetChar.id, opp, { ...src }, false, { ignoreSymmetry: true });
            }}
            onResetSide={(targetSide) => {
              const resetPose = { ...DEFAULT_HAND_POSE, wristBendDeg: 0, wristRotateDeg: 0 };
              onUpdateHandPose(targetChar.id, targetSide, resetPose, false, {
                ignoreSymmetry: targetSide === 'both',
              });
            }}
          />
        );
      })()}

      {/* Contextual Body Lift & Contact Lock bar when Torso or Hips is selected */}
      {(partDef.id === 'torso' || partDef.id === 'hips') && (
        <StoryTorsoContactBar
          character={targetChar}
          playhead={playhead}
          transformTool={transformTool}
          onChangeTransformTool={onChangeTransformTool}
          onSetLimbPinsBatch={onSetLimbPinsBatch}
          onToggleLimbPin={onToggleLimbPin}
        />
      )}

      {/* Axis-by-Axis Rotation Controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
          <span>Target Axis Rotation (Deg)</span>
          <span className="font-mono text-slate-500">Individual Reset</span>
        </div>

        {/* X Axis */}
        <div className="space-y-1 bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-2 rounded-xl border border-[#365B43]/70">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-500 text-[10px] font-black border border-rose-500/40">
                X
              </span>
              <span>Tilt / Pitch</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {jointPose.rxDeg}°
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePuppetJoint(targetChar.id, partDef.id, { rxDeg: 0 })
                }
                className="px-1.5 py-0.5 rounded text-[10px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                title="Reset X to 0°"
              >
                0°
              </button>
            </div>
          </div>
          <input
            type="range"
            min={rxBounds[0]}
            max={rxBounds[1]}
            step={1}
            value={jointPose.rxDeg}
            onChange={(e) =>
              onUpdatePuppetJoint(targetChar.id, partDef.id, {
                rxDeg: Number(e.target.value),
              })
            }
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
        </div>

        {/* Y Axis */}
        <div className="space-y-1 bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-2 rounded-xl border border-[#365B43]/70">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-500 text-[10px] font-black border border-emerald-500/40">
                Y
              </span>
              <span>Twist / Yaw</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {jointPose.ryDeg}°
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePuppetJoint(targetChar.id, partDef.id, { ryDeg: 0 })
                }
                className="px-1.5 py-0.5 rounded text-[10px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                title="Reset Y to 0°"
              >
                0°
              </button>
            </div>
          </div>
          <input
            type="range"
            min={ryBounds[0]}
            max={ryBounds[1]}
            step={1}
            value={jointPose.ryDeg}
            onChange={(e) =>
              onUpdatePuppetJoint(targetChar.id, partDef.id, {
                ryDeg: Number(e.target.value),
              })
            }
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
        </div>

        {/* Z Axis */}
        <div className="space-y-1 bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-2 rounded-xl border border-[#365B43]/70">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-500 text-[10px] font-black border border-sky-500/40">
                Z
              </span>
              <span>Roll / Lean</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {jointPose.rzDeg}°
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePuppetJoint(targetChar.id, partDef.id, { rzDeg: 0 })
                }
                className="px-1.5 py-0.5 rounded text-[10px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                title="Reset Z to 0°"
              >
                0°
              </button>
            </div>
          </div>
          <input
            type="range"
            min={rzBounds[0]}
            max={rzBounds[1]}
            step={1}
            value={jointPose.rzDeg}
            onChange={(e) =>
              onUpdatePuppetJoint(targetChar.id, partDef.id, {
                rzDeg: Number(e.target.value),
              })
            }
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
        </div>
      </div>

      {/* Axis-by-Axis Position Offset Controls — contextual to root body joints only */}
      {(partDef.id === 'torso' || partDef.id === 'hips') && (
        <div className="space-y-2 pt-1 border-t border-[#365B43]/60">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
            <span>Position Offset</span>
            <span className="font-mono text-[10px]">Meters</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(() => {
              const offsetLimit = 1.0;
              return (
                <>
                  <div className="bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-1.5 rounded-lg border border-[#365B43]/70 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-rose-500 font-black">X</span>
                      <span className="font-mono text-[10px]">
                        {jointPose.offsetX.toFixed(2)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-offsetLimit}
                      max={offsetLimit}
                      step={0.01}
                      value={jointPose.offsetX}
                      onChange={(e) =>
                        onUpdatePuppetJoint(targetChar.id, partDef.id, {
                          offsetX: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
                    />
                  </div>

                  <div className="bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-1.5 rounded-lg border border-[#365B43]/70 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-emerald-500 font-black">Y</span>
                      <span className="font-mono text-[10px]">
                        {jointPose.offsetY.toFixed(2)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-offsetLimit}
                      max={offsetLimit}
                      step={0.01}
                      value={jointPose.offsetY}
                      onChange={(e) =>
                        onUpdatePuppetJoint(targetChar.id, partDef.id, {
                          offsetY: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
                    />
                  </div>

                  <div className="bg-[#E6F0E4]/60 dark:bg-[#15251B]/80 p-1.5 rounded-lg border border-[#365B43]/70 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-sky-500 font-black">Z</span>
                      <span className="font-mono text-[10px]">
                        {jointPose.offsetZ.toFixed(2)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-offsetLimit}
                      max={offsetLimit}
                      step={0.01}
                      value={jointPose.offsetZ}
                      onChange={(e) =>
                        onUpdatePuppetJoint(targetChar.id, partDef.id, {
                          offsetZ: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
                    />
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Hand Gesture Presets & Splay (when Left Hand or Right Hand is selected) */}
      {(partDef.id === 'leftHand' || partDef.id === 'rightHand') && (() => {
        const side: 'left' | 'right' = partDef.id === 'leftHand' ? 'left' : 'right';
        const effectiveTarget: 'left' | 'right' | 'both' = handEditBoth ? 'both' : side;
        const handPose: StoryHandPose =
          (side === 'left' ? resolvedHandSource?.left : resolvedHandSource?.right) ??
          DEFAULT_HAND_POSE;

        return (
          <div className="pt-2 border-t border-[#365B43]/60 space-y-2.5">

            {/* Hand Gesture Presets */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#DCE8DC] flex items-center justify-between">
                <span>Hand Gesture Presets</span>
                <span className="text-[10px] font-normal text-slate-500">Quick 1-Click Pose</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {STORY_HAND_GESTURE_PRESETS.map((gp) => {
                  const active = handPose.preset === gp.id;
                  return (
                    <button
                      key={gp.id}
                      type="button"
                      onClick={() => {
                        if (onUpdateHandPose) {
                          onUpdateHandPose(targetChar.id, effectiveTarget, { ...gp.pose, preset: gp.id });
                        }
                      }}
                      title={gp.description}
                      className={`flex-[1_1_29%] min-w-0 py-1.5 px-1 rounded-lg text-[10px] font-black border transition-colors flex flex-col justify-between ${
                        active
                          ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                          : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                      }`}
                    >
                      <span className="truncate w-full text-center">{gp.shortLabel}</span>
                      <span className="text-[8px] opacity-75 truncate w-full text-center">{gp.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Finger Spacing (Together <-> Spread) */}
            <div className="p-2 rounded-xl bg-[#D1E2CE]/80 dark:bg-[#0F1C14] border border-[#365B43] space-y-1">
              <div className="flex items-center justify-between gap-1 text-xs font-bold">
                <span>Fingers Together / Spread</span>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-[10.5px] text-[#D99B26] dark:text-[#F3C454]">
                    {(handPose.splay ?? 0) <= -0.05
                      ? `Together ${Math.round(Math.abs(handPose.splay ?? 0) * 200)}%`
                      : `${Math.round((handPose.splay ?? 0) * 200)}%`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateHandPose?.(targetChar.id, effectiveTarget, { splay: -0.5 });
                    }}
                    title="Press fingers close together (no gaps)"
                    className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition-colors ${
                      (handPose.splay ?? 0) <= -0.4
                        ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                        : 'bg-[#C3D7C0]/60 dark:bg-[#13241A] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    Together
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateHandPose?.(targetChar.id, effectiveTarget, { splay: 0 });
                    }}
                    title="Reset finger spacing to 0"
                    className="px-1.5 py-0.2 rounded text-[10px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
                  >
                    0
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.01}
                value={handPose.splay ?? 0}
                onChange={(e) => {
                  if (onUpdateHandPose) {
                    onUpdateHandPose(targetChar.id, effectiveTarget, {
                      splay: Number(e.target.value),
                    });
                  }
                }}
                className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
              />
              <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
                <span>Together</span>
                <span>Spread Wide</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Contextual World Pin + Pole Aim for limb chains */}
      {(() => {
        const limbMeta = PART_TO_LIMB_PIN[partDef.id];
        if (!limbMeta) return null;
        const liveLimbPins = evaluateLimbPinsAtTime(targetChar, playhead);
        const isPinned = Boolean(liveLimbPins[limbMeta.pinId]?.pinned);
        const poleVal = targetChar.poseAssist?.poleTwistDeg?.[limbMeta.pinId] ?? 0;
        return (
          <div className="p-2 rounded-lg bg-[#C3D7C0]/55 dark:bg-[#13241A] border border-[#365B43]/80 space-y-2">
            {onToggleLimbPin && (
              <button
                type="button"
                {...hoverBind('poseLimbPins')}
                onClick={() => onToggleLimbPin(targetChar.id, limbMeta.pinId)}
                title={
                  isPinned
                    ? `Unpin ${limbMeta.limbLabel} from world space`
                    : `Lock ${limbMeta.limbLabel} at its current world spot so hips and torso pivot around it`
                }
                className={`w-full py-1.5 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                  isPinned ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                <Pin size={11} className={isPinned ? 'rotate-45' : ''} />
                <span>{isPinned ? `${limbMeta.limbLabel} Pinned in World` : `Pin ${limbMeta.limbLabel} in World`}</span>
              </button>
            )}
            <div {...hoverBind('posePoleTwist')} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                <span className="text-slate-700 dark:text-[#DCE8DC]">{limbMeta.poleLabel}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[#D99B26] dark:text-[#F3C454]">
                    {poleVal > 0 ? `+${Math.round(poleVal)}°` : `${Math.round(poleVal)}°`}
                  </span>
                  {(() => {
                    const oppMap: Record<StoryLimbPinId, StoryLimbPinId> = {
                      leftFoot: 'rightFoot',
                      rightFoot: 'leftFoot',
                      leftHand: 'rightHand',
                      rightHand: 'leftHand',
                    };
                    const oppPinId = oppMap[limbMeta.pinId];
                    const oppLabel = limbMeta.pinId.startsWith('left') ? 'R' : 'L';
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSceneItem(targetChar.id, {
                            poseAssist: {
                              ...(targetChar.poseAssist ?? {}),
                              poleTwistDeg: {
                                ...(targetChar.poseAssist?.poleTwistDeg ?? {}),
                                [oppPinId]: -poleVal,
                              },
                            },
                          })
                        }
                        title={`Apply Mirror aim angle to opposite (${oppLabel}) side`}
                        className="px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[9px] font-extrabold inline-flex items-center gap-0.5"
                      >
                        <FlipHorizontal2 size={8.5} />
                        <span>→ {oppLabel}</span>
                      </button>
                    );
                  })()}
                </div>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                step={5}
                value={poleVal}
                onChange={(e) =>
                  onUpdateSceneItem(targetChar.id, {
                    poseAssist: {
                      ...(targetChar.poseAssist ?? {}),
                      poleTwistDeg: {
                        ...(targetChar.poseAssist?.poleTwistDeg ?? {}),
                        [limbMeta.pinId]: Number(e.target.value),
                      },
                    },
                  })
                }
                className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
              />
            </div>
          </div>
        );
      })()}

      <div className="space-y-1.5 pt-1 border-t border-[#365B43]/60">
        <button
          type="button"
          {...hoverBind('poseJointLimits')}
          onClick={() =>
            onUpdateSceneItem(targetChar.id, { puppetClamp: !clamped })
          }
          title="Switch between natural anatomical bipedal limits and unrestricted rotation"
          className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
            clamped ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
          }`}
        >
          {clamped ? <Lock size={11} /> : <Unlock size={11} />}
          <span>Joint Limits: {clamped ? 'Natural (Bipedal)' : 'Free (Unlocked)'}</span>
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          {(() => {
            const fromSide: 'left' | 'right' = partDef.id.startsWith('left') ? 'left' : 'right';
            const oppDir = fromSide === 'left' ? 'R' : 'L';
            const isArmPart = /Shoulder|Arm|Hand/.test(partDef.id);
            const isLegPart = /Leg|Foot/.test(partDef.id);
            const canMirrorFullLimb = Boolean(
              partDef.oppositeId && onCopyPuppetPoseSide && (isArmPart || isLegPart)
            );
            const limbScope: StoryMirrorSideScope = isArmPart ? 'arms' : isLegPart ? 'legs' : 'all';
            return (
              <button
                type="button"
                disabled={!partDef.oppositeId}
                onClick={() => {
                  if (canMirrorFullLimb && onCopyPuppetPoseSide) {
                    onCopyPuppetPoseSide(targetChar.id, fromSide, limbScope);
                  } else {
                    onUpdatePuppetJoint(targetChar.id, partDef.id, jointPose, true);
                  }
                }}
                title={
                  !partDef.oppositeId
                    ? 'Center joint has no opposite side'
                    : canMirrorFullLimb
                    ? `Mirror full ${fromSide === 'left' ? 'Left' : 'Right'} ${isArmPart ? 'arm & hand' : 'leg'} pose symmetrically to the ${fromSide === 'left' ? 'Right' : 'Left'} side`
                    : `Mirror this joint's rotation & position symmetrically to the ${fromSide === 'left' ? 'Right' : 'Left'} side`
                }
                className={`py-1.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <FlipHorizontal2 size={11} />
                <span>
                  {partDef.oppositeId
                    ? canMirrorFullLimb
                      ? `Mirror ${isArmPart ? 'Arm' : 'Leg'} → ${oppDir}`
                      : `Apply Mirror → ${oppDir}`
                    : 'Apply Mirror'}
                </span>
              </button>
            );
          })()}
          <button
            type="button"
            onClick={() => onResetPuppetJoint(targetChar.id, partDef.id)}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <RotateCcw size={11} />
            <span>Reset Joint</span>
          </button>
        </div>
        {onResetCharacterToNeutral && (
          <button
            type="button"
            onClick={() => onResetCharacterToNeutral(targetChar.id)}
            title="Clear all bone rotations & offsets, hand/finger poses, head tilt, expression, and active clip pose back to neutral idle"
            className={`w-full py-1.5 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454] text-emerald-900 dark:text-[#F3C454]`}
          >
            <RotateCcw size={11} />
            <span>Reset All Bones to Neutral</span>
          </button>
        )}
        {(() => {
          const isRelaxedGrounded = isPuppetPoseSeatedOrReclined(
            getActiveTargetLayer(targetChar).puppetPose ?? targetChar.puppetPose
          );
          const feetOn = targetChar.keepFeetPlanted !== false;
          return (
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                {...hoverBind('poseFeetPlanted')}
                onClick={() =>
                  onUpdateSceneItem(targetChar.id, {
                    keepFeetPlanted: !(targetChar.keepFeetPlanted ?? true),
                  })
                }
                title={
                  isRelaxedGrounded && feetOn
                    ? 'Standing foot-lock pauses automatically while sitting or lying down so legs stay relaxed'
                    : 'Keep feet planted while standing or squatting'
                }
                className={`py-1.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                  isRelaxedGrounded && feetOn
                    ? `${EMBOSSED_TAB_DARK} text-[#9CC7AA]`
                    : feetOn
                    ? EMBOSSED_TAB_GREEN
                    : EMBOSSED_TAB_DARK
                }`}
              >
                {isRelaxedGrounded && feetOn
                  ? 'Grounded'
                  : `Feet Planted: ${feetOn ? 'On' : 'Off'}`}
              </button>
              <button
                type="button"
                {...hoverBind('poseAutoBalance')}
                onClick={() =>
                  onUpdateSceneItem(targetChar.id, {
                    autoBalance: !(targetChar.autoBalance ?? true),
                  })
                }
                title={
                  isRelaxedGrounded
                    ? 'Paused automatically while sitting or lying down; resumes when standing'
                    : 'Counter-balance upper torso over the support base'
                }
                className={`py-1.5 rounded-lg text-[10px] font-extrabold transition-opacity ${EMBOSSED_TAB_BASE} ${
                  isRelaxedGrounded
                    ? `${EMBOSSED_TAB_DARK} opacity-55`
                    : targetChar.autoBalance !== false
                    ? EMBOSSED_TAB_GREEN
                    : EMBOSSED_TAB_DARK
                }`}
              >
                Auto-Balance: {isRelaxedGrounded ? 'Grounded' : targetChar.autoBalance !== false ? 'On' : 'Off'}
              </button>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

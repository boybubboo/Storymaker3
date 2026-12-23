import React from 'react';
import { Footprints, Hand, Lock, Move, RotateCw, Unlock } from 'lucide-react';
import type { StoryLimbPinId, StorySceneItem } from '../../../types/maker';
import type { StoryTransformTool } from '../../../types/story';
import { evaluateLimbPinsAtTime } from '../storyLayerCurveHelpers';

interface StoryTorsoContactBarProps {
  character: StorySceneItem;
  playhead: number;
  transformTool?: StoryTransformTool;
  onChangeTransformTool?: (tool: StoryTransformTool) => void;
  onSetLimbPinsBatch?: (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
}

/**
 * Compact contextual staging bar shown only when Torso or Hips is selected.
 * Gives immediate Move/Rotate gizmo access plus one-click Both Hands / Both Feet
 * contact locks so users can lift & settle the body onto props without jumping panels.
 */
export const StoryTorsoContactBar: React.FC<StoryTorsoContactBarProps> = ({
  character,
  playhead,
  transformTool,
  onChangeTransformTool,
  onSetLimbPinsBatch,
  onToggleLimbPin,
}) => {
  const livePins = evaluateLimbPinsAtTime(character, playhead);
  const leftHandLocked = Boolean(livePins.leftHand?.pinned);
  const rightHandLocked = Boolean(livePins.rightHand?.pinned);
  const leftFootLocked = Boolean(livePins.leftFoot?.pinned);
  const rightFootLocked = Boolean(livePins.rightFoot?.pinned);

  const handsLockedCount = (leftHandLocked ? 1 : 0) + (rightHandLocked ? 1 : 0);
  const feetLockedCount = (leftFootLocked ? 1 : 0) + (rightFootLocked ? 1 : 0);
  const bothHandsLocked = handsLockedCount === 2;
  const bothFeetLocked = feetLockedCount === 2;

  const togglePair = (ids: [StoryLimbPinId, StoryLimbPinId], currentlyBothLocked: boolean) => {
    const nextPinned = !currentlyBothLocked;
    if (onSetLimbPinsBatch) {
      onSetLimbPinsBatch(character.id, ids, nextPinned);
      return;
    }
    if (!onToggleLimbPin) return;
    for (const pid of ids) {
      const isCurrentlyPinned = Boolean(livePins[pid]?.pinned);
      if (isCurrentlyPinned !== nextPinned) {
        onToggleLimbPin(character.id, pid);
      }
    }
  };

  const canLockLimbs = Boolean(onSetLimbPinsBatch || onToggleLimbPin);
  const isMoveMode = transformTool === 'move';

  return (
    <div className="p-2 rounded-xl bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]/80 space-y-1.5">
      {onChangeTransformTool && (
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onChangeTransformTool('move')}
            title="Lift or shift the full body in 3D space"
            className={`py-1 px-2 rounded-lg text-[10.5px] font-extrabold border transition-colors inline-flex items-center justify-center gap-1.5 ${
              isMoveMode
                ? 'bg-[#F3C454] text-[#171C18] border-[#171C18] shadow-sm'
                : 'bg-[#E6F0E4] dark:bg-[#0F1C14] text-slate-700 dark:text-[#CFE0D4] border-[#365B43]/80 hover:border-[#F3C454]'
            }`}
          >
            <Move size={11} />
            <span>Move Body</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTransformTool('rotate')}
            title="Tilt, lean, or twist the torso"
            className={`py-1 px-2 rounded-lg text-[10.5px] font-extrabold border transition-colors inline-flex items-center justify-center gap-1.5 ${
              !isMoveMode
                ? 'bg-[#F3C454] text-[#171C18] border-[#171C18] shadow-sm'
                : 'bg-[#E6F0E4] dark:bg-[#0F1C14] text-slate-700 dark:text-[#CFE0D4] border-[#365B43]/80 hover:border-[#F3C454]'
            }`}
          >
            <RotateCw size={11} />
            <span>Tilt / Twist</span>
          </button>
        </div>
      )}

      {canLockLimbs && (
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => togglePair(['leftHand', 'rightHand'], bothHandsLocked)}
            title={
              bothHandsLocked
                ? 'Unlock both hands so they move freely with the torso'
                : 'Lock both hands in place so arms support the body while you lift or shift the torso'
            }
            className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border transition-colors inline-flex items-center justify-center gap-1 ${
              bothHandsLocked
                ? 'bg-emerald-600 text-white border-emerald-800 shadow-sm'
                : handsLockedCount === 1
                ? 'bg-amber-500/20 text-amber-800 dark:text-[#F3C454] border-amber-500/70'
                : 'bg-[#E6F0E4] dark:bg-[#0F1C14] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-emerald-500'
            }`}
          >
            {bothHandsLocked ? <Lock size={10} /> : <Unlock size={10} />}
            <Hand size={10} />
            <span>
              {bothHandsLocked
                ? 'Hands Locked'
                : handsLockedCount === 1
                ? 'Lock Hands (1/2)'
                : 'Lock Both Hands'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => togglePair(['leftFoot', 'rightFoot'], bothFeetLocked)}
            title={
              bothFeetLocked
                ? 'Unlock both feet so legs lift off the ground with the torso'
                : 'Lock both feet to the ground so knees bend as you move the torso'
            }
            className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border transition-colors inline-flex items-center justify-center gap-1 ${
              bothFeetLocked
                ? 'bg-emerald-600 text-white border-emerald-800 shadow-sm'
                : feetLockedCount === 1
                ? 'bg-amber-500/20 text-amber-800 dark:text-[#F3C454] border-amber-500/70'
                : 'bg-[#E6F0E4] dark:bg-[#0F1C14] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-emerald-500'
            }`}
          >
            {bothFeetLocked ? <Lock size={10} /> : <Unlock size={10} />}
            <Footprints size={10} />
            <span>
              {bothFeetLocked
                ? 'Feet Locked'
                : feetLockedCount === 1
                ? 'Lock Feet (1/2)'
                : 'Lock Both Feet'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

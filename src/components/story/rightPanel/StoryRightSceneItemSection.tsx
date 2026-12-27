import React, { useState } from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ChevronDown,
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  Move,
  Music,
  Palette,
  Pin,
  Repeat,
  RotateCcw,
  Save,
  Smile,
  Unlock,
  User,
  Wind,
} from 'lucide-react';
import {
  createDefaultLivingLife,
  type AudioClipMeta,
  type StoryAttachJoint,
  type StoryHandPose,
  type StoryLimbPinId,
  type StoryLivingLifeSettings,
  type StoryMotionChainStep,
  type StoryPbrChannelPreview,
  type StoryPbrMaterialSlot,
  type StoryPuppetJointPose,
  type StoryPuppetPartId,
  type StorySceneItem,
  type StorySceneState,
  type StorySecondaryMotionSettings,
} from '../../../types/maker';
import type { StoryTransformTool } from '../../../types/story';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { DEFAULT_FACE } from '../../../three/animation/voiceDirector';
import {
  clampNum,
  estimateDialogueDurationSec,
  STORY_EXPRESSION_PRESETS,
  STORY_PUPPET_PARTS,
  STORY_VISEME_CHART,
} from '../storyHelpers';
import {
  evaluateLayeredCharacterMotionAndFace,
  evaluateLimbPinsAtTime,
} from '../storyLayerCurveHelpers';
import { StoryBodyCollisionCard } from './StoryBodyCollisionCard';
import { StoryPoseAssistCard } from './StoryPoseAssistCard';
import { StoryRightFxSection } from './StoryRightFxSection';
import { StoryRightObjectSection } from './StoryRightObjectSection';
import {
  SliderNumericPair,
  Vec3Inputs,
} from './StoryRightShared';
import { StoryRightTexturePanel } from './StoryRightTexturePanel';

interface StoryRightSceneItemSectionProps {
  sceneState: StorySceneState;
  sceneItem: StorySceneItem;
  playhead?: number;
  characters: StorySceneItem[];
  nonAudioTargets: StorySceneItem[];
  audioClips: AudioClipMeta[];
  smoothStrength: number;
  onChangeSmoothStrength: (next: number) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onKeyAttachObject?: (
    itemId: string,
    parentItemId: string,
    attachJoint: StoryAttachJoint,
    fitOverride?: {
      localPosition?: [number, number, number];
      localRotationDeg?: [number, number, number];
      scale?: [number, number, number];
    }
  ) => void;
  onDetachObjectAtPlayhead?: (itemId: string, opts?: { withPhysicsThrow?: boolean }) => void;
  onUpdateAttachmentOffset?: (
    itemId: string,
    patch: {
      localPosition?: [number, number, number];
      localRotationDeg?: [number, number, number];
      scale?: [number, number, number];
    }
  ) => void;
  onDeleteAttachmentKey?: (itemId: string, attachKeyId: string) => void;
  onKeyItemTransform?: (itemId: string) => void;
  onJumpToTime?: (tNorm: number) => void;
  onSelectCharacterExpression?: (charId: string, expressionId: string) => void;
  onResetFaceToNeutral?: (charId: string) => void;
  onSelectPuppetPart: (part: StoryPuppetPartId | null) => void;
  onUpdatePuppetJoint?: (
    itemId: string,
    part: StoryPuppetPartId,
    patch: Partial<StoryPuppetJointPose>,
    mirrorToOpposite?: boolean
  ) => void;
  onResetPuppetJoint?: (itemId: string, part: StoryPuppetPartId) => void;
  onResetCharacterToNeutral?: (itemId: string) => void;
  onSaveCharacterDefaults?: (itemId: string) => void;
  onRevertCharacterToZero?: (itemId: string) => void;
  savedCharacterDefaultInfo?: { hasDefault: boolean; savedDate: string | null };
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
  onKeyLimbPins?: (charId: string) => void;
  onUnpinAllLimbs?: (charId: string) => void;
  onCaptureRagdollPose?: (charId: string) => void;
  onBakePropPhysics: (itemId: string) => void;
  onSmoothItemPath: (itemId: string, strength: number) => void;
  onDropItemToSurface?: (itemId: string) => void;
  onQuickWalkToTarget?: (charId: string, targetId: string) => void;
  onQuickSitOnProp?: (charId: string, propId: string, faceTargetId?: string | null) => void;
  onQuickConverseOverlay?: (charId: string, listenerId: string) => void;
  onOpenPinPathPlanner?: (charId: string, targetPropId?: string | null) => void;
  onUpdateMotionStep?: (
    itemId: string,
    stepId: string,
    patch: Partial<StoryMotionChainStep>
  ) => void;
  onApplyPoseToClip?: (itemId: string, stepId: string) => void;
  inspectItemPbrChannels?: (itemId: string) => StoryPbrChannelPreview[];
  inspectItemPbrMaterials?: (itemId: string) => StoryPbrMaterialSlot[];
}

type CharacterSectionKey =
  | 'neutral'
  | 'livingLife'
  | 'poseAssist'
  | 'bodyCollision'
  | 'followThrough';

const DEFAULT_CHARACTER_SECTIONS_OPEN: Record<CharacterSectionKey, boolean> = {
  neutral: true,
  livingLife: false,
  poseAssist: false,
  bodyCollision: false,
  followThrough: false,
};

const FOLLOW_THROUGH_PRESETS: ReadonlyArray<{
  id: 'subtle' | 'natural' | 'cartoon';
  label: string;
  bounciness: number;
  damping: number;
  drag: number;
}> = [
  { id: 'subtle', label: 'Subtle', bounciness: 0.25, damping: 0.72, drag: 0.25 },
  { id: 'natural', label: 'Natural', bounciness: 0.45, damping: 0.55, drag: 0.35 },
  { id: 'cartoon', label: 'Cartoon', bounciness: 0.8, damping: 0.28, drag: 0.65 },
];

const CharacterAccordionCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  readout?: string | null;
  readoutTitle?: string;
  readoutTone?: 'muted' | 'active' | 'amber';
  active?: boolean;
  open: boolean;
  onToggle: () => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  title,
  icon,
  readout,
  readoutTitle,
  readoutTone,
  active = false,
  open,
  onToggle,
  rightSlot,
  children,
}) => {
  const toneClass =
    readoutTone === 'amber'
      ? 'text-amber-700 dark:text-[#F3C454]'
      : readoutTone === 'active' || (readoutTone === undefined && active)
      ? 'text-emerald-700 dark:text-[#6EE7B7]'
      : 'text-slate-500 dark:text-[#869B8D]';
  return (
  <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
    <div className="px-2.5 py-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onToggle}
        className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
      >
        <span className="text-emerald-800 dark:text-[#F3C454] shrink-0">{icon}</span>
        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
          {title}
        </span>
      </button>
      <div className="flex items-center gap-1.5 shrink-0">
        {readout && (
          <span
            title={readoutTitle}
            className={`text-[10px] font-bold truncate max-w-[125px] ${toneClass}`}
          >
            {readout}
          </span>
        )}
        {rightSlot}
        <button
          type="button"
          onClick={onToggle}
          className="text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454] transition-colors p-0.5"
          aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
        >
          <ChevronDown
            size={13}
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>
    </div>
    {open && (
      <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2.5">
        {children}
      </div>
    )}
  </div>
  );
};

export const StoryRightSceneItemSection: React.FC<StoryRightSceneItemSectionProps> = ({
  sceneState,
  sceneItem,
  playhead = 0,
  characters,
  nonAudioTargets,
  audioClips,
  smoothStrength,
  onChangeSmoothStrength,
  onUpdateSceneItem,
  onKeyAttachObject,
  onDetachObjectAtPlayhead,
  onUpdateAttachmentOffset,
  onDeleteAttachmentKey,
  onKeyItemTransform,
  onJumpToTime,
  onResetFaceToNeutral,
  onResetCharacterToNeutral,
  onSaveCharacterDefaults,
  onRevertCharacterToZero,
  savedCharacterDefaultInfo,
  onUpdateHandPose,
  onToggleLimbPin,
  onKeyLimbPins,
  onUnpinAllLimbs,
  onCaptureRagdollPose,
  onBakePropPhysics,
  onSmoothItemPath,
  onDropItemToSurface,
  inspectItemPbrChannels,
  inspectItemPbrMaterials,
}) => {
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'texture'>('properties');
  const [openSections, setOpenSections] = useState<Record<CharacterSectionKey, boolean>>(
    DEFAULT_CHARACTER_SECTIONS_OPEN
  );
  const [transformOpen, setTransformOpen] = useState(false);
  const [eyelidsOpen, setEyelidsOpen] = useState(false);
  const [defaultSavedFlash, setDefaultSavedFlash] = useState(false);
  const [zeroedFlash, setZeroedFlash] = useState(false);

  const toggleSection = (key: CharacterSectionKey) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  const setSectionOpen = (key: CharacterSectionKey, next: boolean) =>
    setOpenSections((prev) => (prev[key] === next ? prev : { ...prev, [key]: next }));

  if (sceneItem.kind === 'fx') {
    return (
      <StoryRightFxSection
        sceneState={sceneState}
        sceneItem={sceneItem}
        playhead={playhead}
        onUpdateSceneItem={onUpdateSceneItem}
        onDropItemToSurface={onDropItemToSurface}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Top Tab Bar: Properties vs Texture */}
      {sceneItem.kind !== 'audio' && (
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B1710] border border-[#365B43]">
          <button
            type="button"
            onClick={() => setInspectorTab('properties')}
            className={`py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors ${
              inspectorTab === 'properties'
                ? 'bg-[#2BB673] text-[#07140C]'
                : 'text-[#9CB0A3] hover:text-white'
            }`}
          >
            Properties
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('texture')}
            className={`py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1 transition-colors ${
              inspectorTab === 'texture'
                ? 'bg-[#F3C454] text-[#07140C]'
                : 'text-[#9CB0A3] hover:text-white'
            }`}
          >
            <Palette size={12} />
            <span>Texture</span>
          </button>
        </div>
      )}

      {sceneItem.kind !== 'audio' && inspectorTab === 'texture' ? (
        <StoryRightTexturePanel
          sceneItem={sceneItem}
          inspectItemPbrChannels={inspectItemPbrChannels}
          inspectItemPbrMaterials={inspectItemPbrMaterials}
          onUpdateSceneItem={onUpdateSceneItem}
        />
      ) : sceneItem.kind === 'object' ? (
        <StoryRightObjectSection
          sceneState={sceneState}
          sceneItem={sceneItem}
          playhead={playhead}
          characters={characters}
          nonAudioTargets={nonAudioTargets}
          audioClips={audioClips}
          smoothStrength={smoothStrength}
          onChangeSmoothStrength={onChangeSmoothStrength}
          onUpdateSceneItem={onUpdateSceneItem}
          onKeyAttachObject={onKeyAttachObject}
          onDetachObjectAtPlayhead={onDetachObjectAtPlayhead}
          onUpdateAttachmentOffset={onUpdateAttachmentOffset}
          onDeleteAttachmentKey={onDeleteAttachmentKey}
          onKeyItemTransform={onKeyItemTransform}
          onJumpToTime={onJumpToTime}
          onUpdateHandPose={onUpdateHandPose}
          onBakePropPhysics={onBakePropPhysics}
          onSmoothItemPath={onSmoothItemPath}
          onDropItemToSurface={onDropItemToSurface}
        />
      ) : (
        <>
          {/* Compact Name + Eye + Lock Identity Header */}
          <div className="px-2.5 py-2 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43]">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={sceneItem.name}
                onChange={(e) => onUpdateSceneItem(sceneItem.id, { name: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-xs font-extrabold border-b border-[#365B43]/60 focus:border-[#F3C454] focus:outline-none py-0.5"
              />
              <button
                type="button"
                onClick={() => onUpdateSceneItem(sceneItem.id, { visible: !sceneItem.visible })}
                title={sceneItem.visible ? 'Hide' : 'Show'}
                className="p-1.5 rounded-lg bg-[#15251B] border border-[#365B43] text-[#F3C454]"
              >
                {sceneItem.visible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSceneItem(sceneItem.id, { locked: !sceneItem.locked })}
                title={sceneItem.locked ? 'Unlock' : 'Lock'}
                className={`p-1.5 rounded-lg border border-[#365B43] ${
                  sceneItem.locked
                    ? 'bg-[#3C2C0E] text-[#F3C454]'
                    : 'bg-[#15251B] text-[#9CB0A3]'
                }`}
              >
                {sceneItem.locked ? <Lock size={12} /> : <Unlock size={12} />}
              </button>
            </div>
          </div>

          {sceneItem.kind === 'character' && (
            <>
              {/* 1) NEUTRAL & PLACEMENT */}
              {(() => {
                const transformEdited =
                  Math.abs(sceneItem.position[0]) > 0.01 ||
                  Math.abs(sceneItem.position[1]) > 0.01 ||
                  Math.abs(sceneItem.position[2]) > 0.01 ||
                  Math.abs(sceneItem.rotationDeg[0]) > 0.5 ||
                  Math.abs(sceneItem.rotationDeg[1]) > 0.5 ||
                  Math.abs(sceneItem.rotationDeg[2]) > 0.5 ||
                  Math.abs(sceneItem.scale[0] - 1) > 0.01 ||
                  Math.abs(sceneItem.scale[1] - 1) > 0.01 ||
                  Math.abs(sceneItem.scale[2] - 1) > 0.01;
                const handleSnapGround = () =>
                  onDropItemToSurface
                    ? onDropItemToSurface(sceneItem.id)
                    : onUpdateSceneItem(sceneItem.id, {
                        position: [sceneItem.position[0], 0, sceneItem.position[2]],
                      });
                const handleSnapCenter = () =>
                  onUpdateSceneItem(sceneItem.id, {
                    position: [0, 0, 0],
                    rotationDeg: [0, 0, 0],
                  });
                const handleNeutralPose = () => {
                  if (onResetCharacterToNeutral) {
                    onResetCharacterToNeutral(sceneItem.id);
                  } else {
                    onUpdateSceneItem(sceneItem.id, {
                      puppetPose: undefined,
                      handPoses: undefined,
                    });
                  }
                };
                const handleNeutralFace = () => {
                  if (onResetFaceToNeutral) {
                    onResetFaceToNeutral(sceneItem.id);
                  } else {
                    onUpdateSceneItem(sceneItem.id, {
                      expressionId: 'neutral',
                      visemeId: 'rest',
                      faceParams: undefined,
                      faceHeadPose: undefined,
                    });
                  }
                };
                const handleNeutralIdle = () => {
                  onUpdateSceneItem(sceneItem.id, {
                    animSlot: 'idle',
                    animSpeed: 1,
                    animMirror: false,
                  });
                };

                const evalMotion = evaluateLayeredCharacterMotionAndFace(
                  sceneItem,
                  playhead,
                  sceneState.duration || 8
                );
                const posedJointLabels: string[] = [];
                if (evalMotion.puppetPose) {
                  for (const partDef of STORY_PUPPET_PARTS) {
                    const jPose = evalMotion.puppetPose[partDef.id];
                    if (!jPose) continue;
                    const isEdited =
                      Math.abs(jPose.rxDeg) > 0.05 ||
                      Math.abs(jPose.ryDeg) > 0.05 ||
                      Math.abs(jPose.rzDeg) > 0.05 ||
                      Math.abs(jPose.offsetX) > 0.002 ||
                      Math.abs(jPose.offsetY) > 0.002 ||
                      Math.abs(jPose.offsetZ) > 0.002;
                    if (isEdited) {
                      posedJointLabels.push(partDef.shortLabel || partDef.label);
                    }
                  }
                }
                const posedCount = posedJointLabels.length;
                const posedSummary =
                  posedCount === 1 ? '1 joint posed' : `${posedCount} joints posed`;
                const posedListText = posedJointLabels.join(', ');
                const faceOverrideLabels: string[] = [];
                if (evalMotion.expressionId && evalMotion.expressionId !== 'neutral') {
                  const exprLabel =
                    STORY_EXPRESSION_PRESETS.find((p) => p.id === evalMotion.expressionId)?.label ??
                    evalMotion.expressionId;
                  faceOverrideLabels.push(exprLabel);
                }
                if (evalMotion.visemeId && evalMotion.visemeId !== 'rest') {
                  const visLabel =
                    STORY_VISEME_CHART.find((v) => v.id === evalMotion.visemeId)?.label ??
                    evalMotion.visemeId;
                  faceOverrideLabels.push(`Mouth: ${visLabel}`);
                }
                if (evalMotion.faceHeadPose) {
                  const hp = evalMotion.faceHeadPose;
                  if (
                    Math.abs(hp.tiltLRDeg ?? 0) > 0.2 ||
                    Math.abs(hp.tiltFBDeg ?? 0) > 0.2 ||
                    Math.abs(hp.turnLRDeg ?? 0) > 0.2 ||
                    Math.abs(hp.shiftFB ?? 0) > 0.002 ||
                    Math.abs(hp.shiftLR ?? 0) > 0.002
                  ) {
                    faceOverrideLabels.push('Head tilt');
                  }
                }
                if (evalMotion.faceParams) {
                  const defaultBase = sceneItem.defaultFaceParams;
                  const hasFaceParamOverride = Object.entries(evalMotion.faceParams).some(
                    ([key, val]) => {
                      if (typeof val !== 'number' || !Number.isFinite(val)) return false;
                      const customRef = defaultBase?.[key as keyof typeof defaultBase];
                      const fallbackRef = DEFAULT_FACE[key as keyof typeof DEFAULT_FACE];
                      const refVal =
                        typeof customRef === 'number'
                          ? customRef
                          : typeof fallbackRef === 'number'
                          ? fallbackRef
                          : 0;
                      return Math.abs(val - refVal) > 0.02;
                    }
                  );
                  if (hasFaceParamOverride) {
                    faceOverrideLabels.push('Face tweaks');
                  }
                }
                const hasFaceOverrides = faceOverrideLabels.length > 0;
                const faceOverrideText = faceOverrideLabels.join(', ');

                const idleOverrideLabels: string[] = [];
                if (sceneItem.animSlot !== 'idle') {
                  idleOverrideLabels.push(sceneItem.animSlot);
                }
                const speedVal = sceneItem.animSpeed ?? 1;
                if (Math.abs(speedVal - 1) > 0.01) {
                  idleOverrideLabels.push(`${Number(speedVal.toFixed(2))}x`);
                }
                if (sceneItem.animMirror) {
                  idleOverrideLabels.push('mirrored');
                }
                const hasIdleOverrides = idleOverrideLabels.length > 0;
                const idleOverrideText = idleOverrideLabels.join(' · ');

                const neutralReadout =
                  posedCount > 0
                    ? sceneItem.animSlot !== 'idle'
                      ? `${sceneItem.animSlot} · ${posedCount} posed`
                      : posedSummary
                    : hasIdleOverrides
                    ? idleOverrideText
                    : 'Idle';
                const neutralReadoutTitle =
                  posedCount > 0
                    ? `Posed joints: ${posedListText}`
                    : hasIdleOverrides
                    ? `Active motion: ${idleOverrideText}`
                    : undefined;

                return (
                  <CharacterAccordionCard
                    title="Neutral"
                    icon={<RotateCcw size={12} />}
                    readout={neutralReadout}
                    readoutTitle={neutralReadoutTitle}
                    readoutTone={
                      posedCount > 0
                        ? 'amber'
                        : !hasIdleOverrides
                        ? 'active'
                        : 'muted'
                    }
                    active={!hasIdleOverrides}
                    open={openSections.neutral}
                    onToggle={() => toggleSection('neutral')}
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={handleSnapGround}
                        title="Drop character flush onto the floor or surface below"
                        className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454]`}
                      >
                        <ArrowDownToLine size={11} className="text-[#4ADE80] shrink-0" />
                        <span>Snap to Ground</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSnapCenter}
                        title="Move character to stage center (0, 0, 0) facing forward"
                        className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454]`}
                      >
                        <Crosshair size={11} className="text-[#F3C454] shrink-0" />
                        <span>Snap to Center</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={handleNeutralPose}
                        title={
                          posedCount > 0
                            ? `Clear ${posedSummary} (${posedListText}) and hand poses back to neutral`
                            : 'Reset all body bones and hand poses back to neutral (keeps placement)'
                        }
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          posedCount > 0 ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        } hover:border-[#F3C454]`}
                      >
                        <User size={10.5} className="shrink-0" />
                        <span>Neutral Pose</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNeutralFace}
                        title={
                          hasFaceOverrides
                            ? `Clear ${faceOverrideText} back to Neutral`
                            : 'Reset expression, mouth shapes, and face overrides to Neutral'
                        }
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          hasFaceOverrides ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        } hover:border-[#F3C454]`}
                      >
                        <Smile size={10.5} className="shrink-0" />
                        <span>Neutral Face</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNeutralIdle}
                        title={
                          hasIdleOverrides
                            ? `Return ${idleOverrideText} back to calm 1x Idle`
                            : 'Already at calm 1x Idle'
                        }
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          hasIdleOverrides ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        } hover:border-[#F3C454]`}
                      >
                        <span>Neutral Idle</span>
                      </button>
                    </div>

                    {/* Compact collapsible Transform (Position / Rotation / Scale) */}
                    <div className="pt-1 border-t border-[#365B43]/45">
                      <button
                        type="button"
                        onClick={() => setTransformOpen((v) => !v)}
                        className="w-full py-1 flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4]"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Move size={10.5} />
                          <span>Position · Rotation · Scale</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[9.5px]">
                          <span>
                            {transformEdited
                              ? `${sceneItem.position[0].toFixed(1)}, ${sceneItem.position[2].toFixed(1)}`
                              : 'Origin'}
                          </span>
                          <ChevronDown
                            size={11}
                            className={`transition-transform ${transformOpen ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>
                      {transformOpen && (
                        <div className="pt-2 space-y-2">
                          <Vec3Inputs
                            label="Position"
                            value={sceneItem.position}
                            step={0.1}
                            onPlaceAtCenter={handleSnapCenter}
                            onSnapToGround={handleSnapGround}
                            onChange={(position) => onUpdateSceneItem(sceneItem.id, { position })}
                          />
                          <Vec3Inputs
                            label="Rotation (Deg)"
                            value={sceneItem.rotationDeg}
                            step={5}
                            onChange={(rotationDeg) =>
                              onUpdateSceneItem(sceneItem.id, { rotationDeg })
                            }
                          />
                          <Vec3Inputs
                            label="Scale"
                            value={sceneItem.scale}
                            step={0.05}
                            min={0.05}
                            max={10}
                            onChange={(scale) => onUpdateSceneItem(sceneItem.id, { scale })}
                          />
                        </div>
                      )}
                    </div>
                  </CharacterAccordionCard>
                );
              })()}

              {/* 2) LIVING LIFE & EYELINE */}
              {(() => {
                const life: StoryLivingLifeSettings = {
                  ...createDefaultLivingLife(),
                  ...(sceneItem.livingLife ?? {}),
                };
                const updateLife = (patch: Partial<StoryLivingLifeSettings>) =>
                  onUpdateSceneItem(sceneItem.id, { livingLife: { ...life, ...patch } });
                const lookTargets = nonAudioTargets.filter((t) => t.id !== sceneItem.id);
                const dur = Math.max(1, sceneState.duration);
                const hasDialogue = Boolean(
                  sceneItem.dialogueText?.trim() || sceneItem.speechAudioClipId
                );
                const dlgStartNorm = clampNum(sceneItem.dialogueStartNorm ?? 0, 0, 0.96);
                const defaultDlgDurNorm = clampNum(
                  estimateDialogueDurationSec(sceneItem.dialogueText ?? '') / dur,
                  0.04,
                  1 - dlgStartNorm
                );
                const dlgDurNorm = clampNum(
                  sceneItem.dialogueDurationNorm ?? defaultDlgDurNorm,
                  0.04,
                  1 - dlgStartNorm
                );

                const defFace = sceneItem.defaultFaceParams ?? {};
                const upperLid = defFace.upperLidOpen ?? 1;
                const lowerLid = defFace.lowerLidOpen ?? 1;
                const lidsCustomized =
                  Math.abs(upperLid - 1) > 0.01 || Math.abs(lowerLid - 1) > 0.01;

                const updateDefaultLids = (patch: {
                  upperLidOpen?: number;
                  lowerLidOpen?: number;
                }) => {
                  const nextDefault = {
                    ...(sceneItem.defaultFaceParams ?? {}),
                    ...patch,
                  };
                  const nextFaceParams = sceneItem.faceParams
                    ? { ...sceneItem.faceParams }
                    : undefined;
                  if (nextFaceParams) {
                    if ('upperLidOpen' in patch) delete nextFaceParams.upperLidOpen;
                    if ('lowerLidOpen' in patch) delete nextFaceParams.lowerLidOpen;
                  }
                  onUpdateSceneItem(sceneItem.id, {
                    defaultFaceParams: nextDefault,
                    ...(nextFaceParams
                      ? {
                          faceParams:
                            Object.keys(nextFaceParams).length > 0
                              ? nextFaceParams
                              : undefined,
                        }
                      : {}),
                  });
                };

                const lookReadout =
                  life.lookAtTargetId === 'camera'
                    ? 'Look: Cam'
                    : life.lookAtTargetId
                    ? `Look: ${lookTargets.find((t) => t.id === life.lookAtTargetId)?.name ?? 'Target'}`
                    : lidsCustomized
                    ? 'Custom Lids'
                    : null;

                return (
                  <CharacterAccordionCard
                    title="Living Life & Eyeline"
                    icon={<Eye size={12} />}
                    readout={lookReadout}
                    active={Boolean(life.lookAtTargetId || lidsCustomized)}
                    open={openSections.livingLife}
                    onToggle={() => toggleSection('livingLife')}
                  >
                    <label className="space-y-1 text-[10px] font-bold block">
                      <span className="text-slate-600 dark:text-[#9CB0A3]">Look-At Target</span>
                      <select
                        value={life.lookAtTargetId ?? ''}
                        onChange={(e) =>
                          updateLife({
                            lookAtTargetId: e.target.value || null,
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
                      >
                        <option value="">None (Forward)</option>
                        <option value="camera">Active Camera</option>
                        {lookTargets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {life.lookAtTargetId && (
                      <div className="space-y-1.5 pt-1 border-t border-[#365B43]/40">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateLife({ headFollow: false })}
                            className={`py-1 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                              life.headFollow === false ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                            }`}
                          >
                            Eyes Only
                          </button>
                          <button
                            type="button"
                            onClick={() => updateLife({ headFollow: true })}
                            className={`py-1 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                              life.headFollow !== false ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                            }`}
                          >
                            Head &amp; Body
                          </button>
                        </div>
                        {life.headFollow !== false && (
                          <SliderNumericPair
                            label="Shoulder Twist"
                            value={Math.round((life.headFollowTorso ?? 0.75) * 100)}
                            min={0}
                            max={100}
                            step={5}
                            unit="%"
                            onChange={(pct) => updateLife({ headFollowTorso: pct / 100 })}
                          />
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateLife({ autoBlink: !life.autoBlink })}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          life.autoBlink ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        Auto-Blink: {life.autoBlink ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLife({ eyeSaccades: !life.eyeSaccades })}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          life.eyeSaccades ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        Eye Saccades: {life.eyeSaccades ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLife({ breathing: !life.breathing })}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          life.breathing ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        Breathing: {life.breathing ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLife({ dialogueHeadMotion: !life.dialogueHeadMotion })}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          life.dialogueHeadMotion ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        Speech Acting: {life.dialogueHeadMotion ? 'On' : 'Off'}
                      </button>
                    </div>

                    {/* Resting Eyelids calibration tucked cleanly inside Living Life */}
                    <div className="pt-1 border-t border-[#365B43]/45">
                      <button
                        type="button"
                        onClick={() => setEyelidsOpen((v) => !v)}
                        className="w-full py-1 flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4]"
                      >
                        <span>Default Resting Eyelids</span>
                        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[9.5px]">
                          <span>{lidsCustomized ? `${upperLid.toFixed(2)} / ${lowerLid.toFixed(2)}` : 'Default'}</span>
                          <ChevronDown
                            size={11}
                            className={`transition-transform ${eyelidsOpen ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>
                      {eyelidsOpen && (
                        <div className="pt-1.5 space-y-1.5">
                          <SliderNumericPair
                            label="Upper Eyelid"
                            value={upperLid}
                            min={0}
                            max={1.5}
                            step={0.02}
                            onChange={(val) =>
                              updateDefaultLids({ upperLidOpen: Number(val.toFixed(2)) })
                            }
                          />
                          <SliderNumericPair
                            label="Lower Eyelid"
                            value={lowerLid}
                            min={0}
                            max={1.5}
                            step={0.02}
                            onChange={(val) =>
                              updateDefaultLids({ lowerLidOpen: Number(val.toFixed(2)) })
                            }
                          />
                          {lidsCustomized && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextDefault = { ...(sceneItem.defaultFaceParams ?? {}) };
                                delete nextDefault.upperLidOpen;
                                delete nextDefault.lowerLidOpen;
                                onUpdateSceneItem(sceneItem.id, {
                                  defaultFaceParams:
                                    Object.keys(nextDefault).length > 0
                                      ? nextDefault
                                      : undefined,
                                });
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454]"
                            >
                              <RotateCcw size={10} />
                              <span>Reset Eyelids</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {hasDialogue && (
                      <div className="space-y-2 pt-1.5 border-t border-[#365B43]/60">
                        <SliderNumericPair
                          label="Dialogue Start"
                          value={dlgStartNorm * dur}
                          min={0}
                          max={Math.max(0.2, dur - 0.3)}
                          step={0.05}
                          unit="s"
                          onChange={(sec) => {
                            const nextStart = clampNum(sec / dur, 0, 0.96);
                            onUpdateSceneItem(sceneItem.id, {
                              dialogueStartNorm: nextStart,
                              dialogueDurationNorm: clampNum(dlgDurNorm, 0.04, 1 - nextStart),
                            });
                          }}
                        />
                        <SliderNumericPair
                          label="Dialogue Length"
                          value={dlgDurNorm * dur}
                          min={0.3}
                          max={Math.max(0.4, dur * (1 - dlgStartNorm))}
                          step={0.05}
                          unit="s"
                          onChange={(sec) =>
                            onUpdateSceneItem(sceneItem.id, {
                              dialogueDurationNorm: clampNum(sec / dur, 0.04, 1 - dlgStartNorm),
                            })
                          }
                        />
                      </div>
                    )}
                  </CharacterAccordionCard>
                );
              })()}

              {/* 3) POSE ASSIST */}
              {(() => {
                const pa = sceneItem.poseAssist ?? {};
                const livePaPins = evaluateLimbPinsAtTime(sceneItem, playhead);
                const paPins = (['leftFoot', 'rightFoot', 'leftHand', 'rightHand'] as StoryLimbPinId[]).filter(
                  (pid) => Boolean(livePaPins[pid]?.pinned)
                ).length;
                const paReadout =
                  (pa.physicsMode ?? 'off') === 'ragdoll'
                    ? 'Ragdoll'
                    : paPins > 0
                    ? `${paPins} pinned`
                    : (pa.intent ?? 'neutral') !== 'neutral'
                    ? pa.intent
                    : null;
                return (
                  <CharacterAccordionCard
                    title="Pose Assist"
                    icon={<Anchor size={12} />}
                    readout={paReadout}
                    active={Boolean(paReadout)}
                    open={openSections.poseAssist}
                    onToggle={() => toggleSection('poseAssist')}
                  >
                    <StoryPoseAssistCard
                      embedded
                      character={sceneItem}
                      sceneItems={sceneState.items}
                      playhead={playhead}
                      onUpdateSceneItem={onUpdateSceneItem}
                      onToggleLimbPin={(charId, pinId) => onToggleLimbPin?.(charId, pinId)}
                      onKeyLimbPins={onKeyLimbPins}
                      onUnpinAllLimbs={(charId) => onUnpinAllLimbs?.(charId)}
                      onCaptureRagdollPose={(charId) => onCaptureRagdollPose?.(charId)}
                    />
                  </CharacterAccordionCard>
                );
              })()}

              {/* 4) BODY COLLISION */}
              <StoryBodyCollisionCard
                character={sceneItem}
                onUpdateSceneItem={onUpdateSceneItem}
                isOpen={openSections.bodyCollision}
                onToggleOpen={() => toggleSection('bodyCollision')}
              />

              {/* 5) FOLLOW-THROUGH (MOMENTUM) */}
              {(() => {
                const sec: StorySecondaryMotionSettings = sceneItem.secondaryMotion ?? {
                  enabled: false,
                  bounciness: 0.45,
                  damping: 0.55,
                  drag: 0.35,
                };
                const updateSec = (patch: Partial<StorySecondaryMotionSettings>) =>
                  onUpdateSceneItem(sceneItem.id, { secondaryMotion: { ...sec, ...patch } });
                const activePresetId = FOLLOW_THROUGH_PRESETS.find(
                  (p) =>
                    Math.abs(p.bounciness - sec.bounciness) < 0.03 &&
                    Math.abs(p.damping - sec.damping) < 0.03 &&
                    Math.abs(p.drag - sec.drag) < 0.03
                )?.id;

                return (
                  <CharacterAccordionCard
                    title="Follow-Through"
                    icon={<Wind size={12} />}
                    readout={sec.enabled ? 'On' : 'Off'}
                    active={sec.enabled}
                    open={openSections.followThrough}
                    onToggle={() => toggleSection('followThrough')}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => {
                          const next = !sec.enabled;
                          updateSec({ enabled: next });
                          if (next) setSectionOpen('followThrough', true);
                        }}
                        className={`px-2 py-0.5 rounded text-[9.5px] font-black whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          sec.enabled ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {sec.enabled ? 'On' : 'Off'}
                      </button>
                    }
                  >
                    <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9CB0A3]">
                      Adds natural weight &amp; soft settle to the character&apos;s head and arms
                      whenever they start, stop, or turn.
                    </p>

                    <div className="grid grid-cols-3 gap-1">
                      {FOLLOW_THROUGH_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            updateSec({
                              enabled: true,
                              bounciness: preset.bounciness,
                              damping: preset.damping,
                              drag: preset.drag,
                            })
                          }
                          className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                            sec.enabled && activePresetId === preset.id
                              ? EMBOSSED_TAB_YELLOW
                              : EMBOSSED_TAB_DARK
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <SliderNumericPair
                        label="Snap / Bounce"
                        value={sec.bounciness}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(bounciness) => updateSec({ enabled: true, bounciness })}
                      />
                      <SliderNumericPair
                        label="Settle Speed"
                        value={sec.damping}
                        min={0.05}
                        max={1}
                        step={0.05}
                        onChange={(damping) => updateSec({ enabled: true, damping })}
                      />
                      <SliderNumericPair
                        label="Weight / Lag"
                        value={sec.drag}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(drag) => updateSec({ enabled: true, drag })}
                      />
                    </div>
                  </CharacterAccordionCard>
                );
              })()}

              {/* 6) SAVE AS DEFAULT */}
              {(onSaveCharacterDefaults || onRevertCharacterToZero) &&
                (() => {
                  const defaultCardPins = evaluateLimbPinsAtTime(sceneItem, playhead);
                  const activePinCount = (
                    ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'] as StoryLimbPinId[]
                  ).filter((pid) => Boolean(defaultCardPins[pid]?.pinned)).length;
                  return (
                    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                          Character Default
                        </span>
                        <span className="text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] whitespace-nowrap">
                          {defaultSavedFlash
                            ? 'Saved'
                            : savedCharacterDefaultInfo?.hasDefault
                            ? savedCharacterDefaultInfo.savedDate
                              ? `Saved · ${savedCharacterDefaultInfo.savedDate}`
                              : 'Saved'
                            : 'Not saved yet'}
                        </span>
                      </div>

                      {activePinCount > 0 && (
                        <div className="flex items-center gap-1.5 text-[9.5px] font-semibold text-emerald-900/75 dark:text-[#9CB0A3]">
                          <Pin size={10} className="shrink-0 rotate-45 text-[#2BB673]" />
                          <span>Pins aren&apos;t included in defaults</span>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        {onSaveCharacterDefaults && (
                          <button
                            type="button"
                            onClick={() => {
                              onSaveCharacterDefaults(sceneItem.id);
                              setDefaultSavedFlash(true);
                              setZeroedFlash(false);
                              window.setTimeout(() => setDefaultSavedFlash(false), 2200);
                            }}
                            title="Save current Living Life, Pose Assist preferences (excluding limb pins), Body Collision, Follow-Through, and resting eyelid settings as this character's default."
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                          >
                            <Save size={12} />
                            <span>{defaultSavedFlash ? 'Saved Default' : 'Save as Default'}</span>
                          </button>
                        )}
                        {onRevertCharacterToZero && (
                          <button
                            type="button"
                            onClick={() => {
                              onRevertCharacterToZero(sceneItem.id);
                              setZeroedFlash(true);
                              setDefaultSavedFlash(false);
                              window.setTimeout(() => setZeroedFlash(false), 2200);
                            }}
                            title="Reset all customized character defaults back to clean factory values (undoable with Ctrl+Z)."
                            className={`py-1.5 px-2.5 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1 shrink-0 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                          >
                            <RotateCcw size={11} />
                            <span>{zeroedFlash ? 'Reset' : 'Revert'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
            </>
          )}

          {/* Audio Item */}
          {sceneItem.kind === 'audio' && (
            <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                <Music size={12} />
                <span>Audio Clip Timing</span>
              </div>
              <SliderNumericPair
                label="Start Time"
                value={sceneItem.clipStart * sceneState.duration}
                min={0}
                max={Math.max(0.5, sceneState.duration * (1 - sceneItem.clipDuration))}
                step={0.05}
                unit="s"
                onChange={(sec) =>
                  onUpdateSceneItem(sceneItem.id, {
                    clipStart: clampNum(
                      sec / Math.max(0.5, sceneState.duration),
                      0,
                      1 - sceneItem.clipDuration
                    ),
                  })
                }
              />
              <SliderNumericPair
                label="Clip Duration"
                value={sceneItem.clipDuration * sceneState.duration}
                min={0.2}
                max={sceneState.duration * (1 - sceneItem.clipStart)}
                step={0.05}
                unit="s"
                onChange={(sec) =>
                  onUpdateSceneItem(sceneItem.id, {
                    clipDuration: clampNum(
                      sec / Math.max(0.5, sceneState.duration),
                      0.04,
                      1 - sceneItem.clipStart
                    ),
                  })
                }
              />
              <SliderNumericPair
                label="Trim Start Offset"
                value={Math.round((sceneItem.clipTrimStart ?? 0) * 100)}
                min={0}
                max={85}
                step={1}
                unit="%"
                onChange={(pct) =>
                  onUpdateSceneItem(sceneItem.id, { clipTrimStart: pct / 100 })
                }
              />
              <SliderNumericPair
                label="Clip Volume"
                value={Math.round(sceneItem.volume * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onUpdateSceneItem(sceneItem.id, { volume: v / 100 })}
              />
              <button
                type="button"
                onClick={() => onUpdateSceneItem(sceneItem.id, { loop: !sceneItem.loop })}
                className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  sceneItem.loop ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                <Repeat size={11} />
                <span>Loop Audio: {sceneItem.loop ? 'On' : 'Off'}</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

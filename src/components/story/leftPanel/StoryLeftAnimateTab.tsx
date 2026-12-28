import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Footprints,
  GripVertical,
  Hand,
  Mic,
  MousePointer2,
  PenTool,
  Play,
  RotateCcw,
  Route,
  Scale,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  Wind,
} from 'lucide-react';
import type {
  AudioClipMeta,
  StoryAnimationLayer,
  StoryHandPose,
  StoryLimbPinId,
  StoryMotionChainStep,
  StoryPinPathPlan,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneState,
  StoryVoiceSourceKind,
} from '../../../types/maker';
import { StoryMannequinPoser } from '../StoryMannequinPoser';
import type { CharacterPinMetrics, TargetPropBounds } from '../storyPinPathPlanner';
import { StoryLeftPinPathTab } from './StoryLeftPinPathTab';
import type { StageSenseScannedTarget } from '../storyStageSense';
import {
  StoryFaceMannequinPicker,
  type StoryFaceRegion,
} from './StoryFaceMannequinPicker';
import { getActiveTargetLayer } from '../storyLayerCurveHelpers';
import {
  detectPreferredMirrorSourceSide,
  type StoryMirrorSideScope,
} from '../../../three/story/storyMarionetteRig';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  STORY_EXPRESSION_PRESETS,
  STORY_MOTION_PRESETS,
  STORY_VISEME_CHART,
  type StoryModifyContext,
  type StoryMotionPresetDef,
} from '../storyHelpers';
import {
  STORY_ACTION_CATEGORIES,
  STORY_ACTION_DESIGNER_PRESETS,
  type StoryActionDesignerId,
} from '../storyActionDesigner';
import {
  STORY_GESTURE_CATEGORIES,
  STORY_GESTURE_PRESETS,
  type StoryGestureId,
} from '../storyGestureDesigner';
import type { HeadPuppetSettings } from '../rightPanel/StoryRightFaceStudio';
import { PlantedFeetIcon, VisemeMouthGlyph } from './StoryLeftShared';

export type StoryAnimateSubTab = 'mannequin' | 'motion' | 'pinPath' | 'face';

export interface StoryLeftAnimateTabProps {
  sceneState?: StorySceneState;
  activeCharacter: StorySceneItem | null;
  modifyContext: StoryModifyContext;
  audioClips: AudioClipMeta[];
  animateSubTab?: StoryAnimateSubTab;
  onChangeAnimateSubTab?: (sub: StoryAnimateSubTab) => void;
  onImportFiles: (files: FileList | null, tieToSpeech?: boolean) => Promise<void>;
  onSelectMotionPreset: (preset: StoryMotionPresetDef) => void;
  onOpenActionDesigner?: (opts?: {
    actionId?: StoryActionDesignerId;
    characterId?: string;
    targetPropId?: string | null;
    returnToPinPath?: boolean;
  }) => void;
  onOpenGestureDesigner?: (opts?: {
    gestureId?: StoryGestureId;
    characterId?: string;
  }) => void;
  onOpenHeadPuppeteer?: (characterId?: string) => void;
  headPuppet?: HeadPuppetSettings;
  onOpenWalkDesignerFromPinPath?: (charId: string) => void;
  onOpenActionDesignerFromPinPath?: (
    charId: string,
    opts: { actionId?: StoryActionDesignerId; targetPropId?: string | null }
  ) => void;
  onReorderMotionChain: (fromIdx: number, toIdx: number) => void;
  onRemoveMotionChainStep: (stepId: string) => void;
  onToggleMotionChainLoop: () => void;
  isPlayingChain: boolean;
  onTogglePlayMotionChain: () => void;
  onSelectExpression: (expressionId: string) => void;
  onSelectViseme: (visemeId: string) => void;
  isExpressionPresetMode?: boolean;
  onTurnExpressionOff?: () => void;
  selectedFaceRegion?: StoryFaceRegion | null;
  onSelectFaceRegion?: (region: StoryFaceRegion) => void;
  onOpenVoiceStudio?: (mode: StoryVoiceSourceKind, charId: string) => void;
  onOpenRigFaceStudio?: (section: 'rig' | 'voice', charId?: string) => void;
  onSelectCharacterForVoice?: (charId: string) => void;
  onChangeDialogueText: (text: string) => void;
  onChangeSpeechAudioClip: (clipId: string) => void;
  onPreviewSpeech: () => void;
  isSpeakingPreview: boolean;
  onSelectPuppetPart: (part: StoryPuppetPartId | null) => void;
  marionetteMode?: boolean;
  onToggleMarionetteMode?: () => void;
  onTogglePuppetMode: () => void;
  onTogglePuppetSymmetry: () => void;
  onToggleKeepFeetPlanted: () => void;
  onToggleAutoBalance: () => void;
  onResetPuppetPose: () => void;
  onUpdatePuppetJoint?: (
    charId: string,
    partId: StoryPuppetPartId,
    pose: Partial<StoryPuppetJointPose>,
    mirrorOpposite?: boolean
  ) => void;
  onCopyPuppetPoseSide?: (
    charId: string,
    fromSide: 'left' | 'right',
    scope?: StoryMirrorSideScope
  ) => void;
  onResetPuppetJoint?: (charId: string, partId: StoryPuppetPartId) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    pose: Partial<StoryHandPose>,
    mirrorOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  pinClickMode?: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd';
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onInitOrUpdatePinPlan?: (charId: string, patch?: Partial<StoryPinPathPlan>) => void;
  onDeletePinPlan?: (charId: string) => void;
  onSetPinClickMode?: (mode: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd') => void;
  onSnapRedToPropTop?: (charId: string, propId: string) => void;
  onMatchRedFrontToCamera?: (charId: string) => void;
  onProcessPinPath?: (charId: string) => void;
  onPreviewSeatContact?: (charId: string) => void;
  measureCharacterPinMetrics?: (charId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
  getSurfaceHeightBelow?: (x: number, z: number, startY?: number, excludeId?: string) => number;
  springBoneDrawMode?: boolean;
  springBoneDrawSegments?: number;
  onChangeSpringBoneDrawSegments?: (segments: number) => void;
  onToggleSpringBoneDrawMode?: () => void;
  onSelectSpringBoneChain?: (charId: string, chainId: string) => void;
  onToggleSpringBoneVisibility?: (charId: string, chainId: string) => void;
  onDeleteSpringBoneChain?: (charId: string, chainId: string) => void;
  onCloseSpringBonesSection?: () => void;
  stageSenseTargets?: StageSenseScannedTarget[];
}

export const StoryLeftAnimateTab: React.FC<StoryLeftAnimateTabProps> = ({
  sceneState,
  activeCharacter,
  modifyContext,
  audioClips,
  animateSubTab: controlledSubTab,
  onChangeAnimateSubTab,
  onImportFiles,
  onSelectMotionPreset,
  onOpenActionDesigner,
  onOpenGestureDesigner,
  onOpenHeadPuppeteer,
  headPuppet,
  onOpenWalkDesignerFromPinPath,
  onOpenActionDesignerFromPinPath,
  onReorderMotionChain,
  onRemoveMotionChainStep,
  onToggleMotionChainLoop,
  isPlayingChain,
  onTogglePlayMotionChain,
  onSelectExpression,
  onSelectViseme,
  isExpressionPresetMode = false,
  onTurnExpressionOff,
  selectedFaceRegion = null,
  onSelectFaceRegion,
  onOpenVoiceStudio,
  onOpenRigFaceStudio,
  onSelectCharacterForVoice,
  onChangeDialogueText: _onChangeDialogueText,
  onChangeSpeechAudioClip: _onChangeSpeechAudioClip,
  onPreviewSpeech: _onPreviewSpeech,
  isSpeakingPreview: _isSpeakingPreview,
  onSelectPuppetPart,
  marionetteMode = false,
  onToggleMarionetteMode,
  onTogglePuppetMode,
  onTogglePuppetSymmetry,
  onToggleKeepFeetPlanted,
  onToggleAutoBalance,
  onResetPuppetPose,
  onUpdatePuppetJoint,
  onCopyPuppetPoseSide,
  onResetPuppetJoint,
  onUpdateHandPose,
  onToggleLimbPin,
  pinClickMode = 'none',
  selectedPinTarget = 'none',
  onSelectPinTarget,
  onInitOrUpdatePinPlan,
  onDeletePinPlan,
  onSetPinClickMode,
  onSnapRedToPropTop,
  onMatchRedFrontToCamera,
  onProcessPinPath,
  onPreviewSeatContact,
  measureCharacterPinMetrics,
  measureItemBounds,
  getSurfaceHeightBelow,
  springBoneDrawMode = false,
  springBoneDrawSegments = 4,
  onChangeSpringBoneDrawSegments,
  onToggleSpringBoneDrawMode,
  onSelectSpringBoneChain,
  onToggleSpringBoneVisibility,
  onDeleteSpringBoneChain,
  onCloseSpringBonesSection,
  stageSenseTargets = [],
}) => {
  const [localSubTab, setLocalSubTab] = useState<StoryAnimateSubTab>('mannequin');
  const [springAccordionOpen, setSpringAccordionOpen] = useState<boolean>(false);
  useEffect(() => {
    if (springBoneDrawMode || modifyContext?.kind === 'springBoneChain') {
      setSpringAccordionOpen(true);
    }
  }, [springBoneDrawMode, modifyContext?.kind]);
  const animateSubTab = controlledSubTab ?? localSubTab;
  const setAnimateSubTab = (sub: StoryAnimateSubTab) => {
    if (springBoneDrawMode || modifyContext?.kind === 'springBoneChain') {
      setSpringAccordionOpen(false);
      onCloseSpringBonesSection?.();
    }
    setLocalSubTab(sub);
    onChangeAnimateSubTab?.(sub);
  };
  const [motionChainOpen, setMotionChainOpen] = useState(false);
  const [dragChainIdx, setDragChainIdx] = useState<number | null>(null);
  const visemeTileRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const sceneCharacters = useMemo(
    () => (sceneState?.items ?? []).filter((i) => i.kind === 'character'),
    [sceneState?.items]
  );

  useEffect(() => {
    if (modifyContext?.kind === 'viseme' && animateSubTab === 'face') {
      const btn = visemeTileRefs.current[modifyContext.visemeId];
      if (btn) {
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [modifyContext, animateSubTab]);

  const walkDesignerPreset = useMemo(
    () => STORY_MOTION_PRESETS.find((p) => p.id === 'mot_walk') ?? STORY_MOTION_PRESETS[0],
    []
  );

  const activeAnimLayer: StoryAnimationLayer | null = useMemo(
    () => (activeCharacter ? getActiveTargetLayer(activeCharacter) : null),
    [activeCharacter]
  );

  const activeCharacterForLayer = useMemo((): StorySceneItem | null => {
    if (!activeCharacter || !activeAnimLayer || activeAnimLayer.isBase) {
      return activeCharacter;
    }
    return {
      ...activeCharacter,
      puppetPose: activeAnimLayer.puppetPose,
      handPoses: activeAnimLayer.handPoses,
      expressionId: activeAnimLayer.expressionId ?? activeCharacter.expressionId,
      visemeId: activeAnimLayer.visemeId ?? activeCharacter.visemeId,
    };
  }, [activeCharacter, activeAnimLayer]);

  const activeChain: StoryMotionChainStep[] = activeCharacter?.motionChain ?? [];
  const activeExpressionId = activeCharacterForLayer?.expressionId ?? 'neutral';
  const activeVisemeId =
    modifyContext?.kind === 'viseme'
      ? modifyContext.visemeId
      : activeCharacterForLayer?.visemeId ?? 'rest';
  const activePuppetPart: StoryPuppetPartId | null =
    modifyContext?.kind === 'puppetPart' ? modifyContext.part : null;

  return (
    <div className="space-y-3">
      {/* 3 Sub-Tabs at Top of ANIMATE: Pose, Motion, Facial */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[#D3E3D0] dark:bg-[#0F1C14] rounded-xl border border-[#365B43]">
        {(
          [
            { id: 'mannequin', label: 'Pose', icon: User },
            { id: 'motion', label: 'Motion', icon: Play },
            { id: 'face', label: 'Facial', icon: Mic },
          ] as const
        ).map((sub) => {
          const active =
            sub.id === 'motion'
              ? animateSubTab === 'motion' || animateSubTab === 'pinPath'
              : animateSubTab === sub.id;
          const Icon = sub.icon;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setAnimateSubTab(sub.id)}
              className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black uppercase inline-flex items-center justify-center gap-1 transition-colors ${EMBOSSED_TAB_BASE} ${
                active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
            >
              <Icon size={11} />
              <span className="truncate">{sub.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Poser / Mannequin */}
      {animateSubTab === 'mannequin' && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          {/* Compressed Single-Row Icon Toolbar */}
          <div className="flex items-center gap-1 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#C3D7C0]/70 dark:bg-[#13241A] border border-[#365B43]">
              <button
                type="button"
                onClick={() => {
                  if (activePuppetPart === 'leftHand' || activePuppetPart === 'rightHand') {
                    onSelectPuppetPart('hips');
                  }
                }}
                title="Body Mannequin"
                aria-label="Body Mannequin"
                className={`p-1.5 rounded-md transition-colors ${
                  activePuppetPart !== 'leftHand' && activePuppetPart !== 'rightHand'
                    ? 'bg-[#F3C454] text-[#171C18] shadow-sm'
                    : 'text-slate-700 dark:text-[#DCE8DC] hover:text-[#F3C454]'
                }`}
              >
                <User size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activePuppetPart !== 'leftHand' && activePuppetPart !== 'rightHand') {
                    onSelectPuppetPart('rightHand');
                  }
                }}
                title="Hand & Fingers"
                aria-label="Hand & Fingers"
                className={`p-1.5 rounded-md transition-colors ${
                  activePuppetPart === 'leftHand' || activePuppetPart === 'rightHand'
                    ? 'bg-[#F3C454] text-[#171C18] shadow-sm'
                    : 'text-slate-700 dark:text-[#DCE8DC] hover:text-[#F3C454]'
                }`}
              >
                <Hand size={13} />
              </button>
            </div>

            {onToggleMarionetteMode && (
              <button
                type="button"
                onClick={onToggleMarionetteMode}
                title={
                  marionetteMode
                    ? 'Exit Live Poser (restore Move/Rotate 3D controllers)'
                    : 'Live Poser — drag floating joint dots directly on the character with full-body reach'
                }
                className={`px-2 py-1 rounded-lg text-[10px] font-black whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                  marionetteMode ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {marionetteMode ? 'Live Poser On' : 'Live Poser'}
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePuppetMode}
              title={
                activeCharacter?.puppetMode === 'IK'
                  ? 'IK Mode (click for FK)'
                  : 'FK Mode (click for IK)'
              }
              className={`px-2 py-1 rounded-lg text-[10px] font-black ${EMBOSSED_TAB_BASE} ${
                activeCharacter?.puppetMode === 'IK' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              {activeCharacter?.puppetMode === 'IK' ? 'IK' : 'FK'}
            </button>

            <button
              type="button"
              onClick={onToggleKeepFeetPlanted}
              title="Keep Feet Planted"
              aria-label="Keep Feet Planted"
              className={`p-1.5 rounded-lg inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${
                activeCharacter?.keepFeetPlanted !== false
                  ? EMBOSSED_TAB_GREEN
                  : EMBOSSED_TAB_DARK
              }`}
            >
              <PlantedFeetIcon size={13} />
            </button>

            <button
              type="button"
              onClick={onToggleAutoBalance}
              title="Auto-Balance"
              aria-label="Auto-Balance"
              className={`p-1.5 rounded-lg inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${
                activeCharacter?.autoBalance !== false
                  ? EMBOSSED_TAB_GREEN
                  : EMBOSSED_TAB_DARK
              }`}
            >
              <Scale size={13} />
            </button>

            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={onTogglePuppetSymmetry}
                title={
                  activeCharacter?.puppetSymmetry
                    ? 'Live Symmetry ON — dragging mirrors the opposite side in real time'
                    : 'Live Symmetry OFF — turn on to mirror both sides as you pose'
                }
                aria-label="Live Symmetry"
                aria-pressed={Boolean(activeCharacter?.puppetSymmetry)}
                className={`px-1.5 py-1 rounded-lg text-[9.5px] font-black inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${
                  activeCharacter?.puppetSymmetry ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                Sym
              </button>

              {onCopyPuppetPoseSide && activeCharacter && (() => {
                const preferredFrom = detectPreferredMirrorSourceSide(
                  activeCharacterForLayer?.puppetPose,
                  activeCharacterForLayer?.handPoses,
                  activePuppetPart
                );
                return (
                  <button
                    type="button"
                    onClick={() => onCopyPuppetPoseSide(activeCharacter.id, preferredFrom)}
                    title={`Mirror posed ${preferredFrom === 'left' ? 'Left' : 'Right'} arm, hand & leg to the ${preferredFrom === 'left' ? 'Right' : 'Left'} side`}
                    aria-label="Mirror Pose"
                    className={`p-1.5 rounded-lg inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:text-[#F3C454]`}
                  >
                    <FlipHorizontal2 size={13} />
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={onResetPuppetPose}
                title="Reset Pose"
                aria-label="Reset Pose"
                className={`p-1.5 rounded-lg inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          {/* Interactive Mannequin Poser Component */}
          {activeAnimLayer && !activeAnimLayer.isBase && (
            <div className="px-2 py-1 rounded-lg bg-[#F3C454]/15 border border-[#F3C454]/60 text-[10px] font-extrabold text-[#8B5E00] dark:text-[#F3C454] flex items-center justify-between gap-2">
              <span className="truncate">Recording Layer: {activeAnimLayer.name}</span>
              <span className="uppercase text-[9px] shrink-0">{activeAnimLayer.blendMode}</span>
            </div>
          )}
          <StoryMannequinPoser
            character={activeCharacterForLayer}
            activePartId={activePuppetPart}
            onSelectPart={onSelectPuppetPart}
            onUpdatePuppetJoint={(charId, partId, pose, mirror) => {
              if (onUpdatePuppetJoint) {
                onUpdatePuppetJoint(charId, partId, pose, mirror);
              }
            }}
            onCopyPuppetPoseSide={onCopyPuppetPoseSide}
            onResetPuppetJoint={(charId, partId) => {
              if (onResetPuppetJoint) {
                onResetPuppetJoint(charId, partId);
              }
            }}
            onUpdateHandPose={onUpdateHandPose}
            onToggleLimbPin={onToggleLimbPin}
            onResetAllPuppetJoints={onResetPuppetPose}
          />
        </div>
      )}

      {/* Sub-Tab 2: Motion — 3-Pillar Macro Motion Studio */}
      {animateSubTab === 'motion' && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          {/* Pillar 1: Walk Designer (A to B locomotion) */}
          {(() => {
            const walkActive =
              modifyContext?.kind === 'motionPreset' &&
              modifyContext.preset.id === walkDesignerPreset.id;
            return (
              <button
                type="button"
                onClick={() => onSelectMotionPreset(walkDesignerPreset)}
                className={`w-full p-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2.5 ${
                  walkActive
                    ? 'bg-[#F3C454]/20 border-[#F3C454]'
                    : 'bg-[#E6F0E4]/85 dark:bg-[#15251B] border-[#365B43] hover:border-[#F3C454]/75'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0 mt-0.5">
                    <Footprints size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                      Walk Designer
                    </div>
                    <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] leading-snug mt-0.5">
                      Getting from A to B · All walks, jogs &amp; runs
                    </div>
                  </div>
                </div>
                <ArrowRight
                  size={14}
                  className={`shrink-0 transition-transform ${
                    walkActive
                      ? 'text-[#D99B26] dark:text-[#F3C454] translate-x-0.5'
                      : 'text-slate-500 dark:text-[#9CB0A3]'
                  }`}
                />
              </button>
            );
          })()}

          {/* Pillar 2: Action Designer (Before, during & after travel) */}
          {(() => {
            const actionActive = modifyContext?.kind === 'actionDesigner';
            return (
              <div
                className={`rounded-xl border-2 overflow-hidden transition-all ${
                  actionActive
                    ? 'bg-[#F3C454]/15 border-[#F3C454]'
                    : 'bg-[#E6F0E4]/85 dark:bg-[#15251B] border-[#365B43] hover:border-[#F3C454]/75'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onOpenActionDesigner?.({
                      characterId: activeCharacter?.id,
                    })
                  }
                  className="w-full p-2.5 text-left flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0 mt-0.5">
                      <Sparkles size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                        Action Designer
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] leading-snug mt-0.5">
                        Obstacles, sit &amp; rest, pick up &amp; turns
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={14}
                    className={`shrink-0 transition-transform ${
                      actionActive
                        ? 'text-[#D99B26] dark:text-[#F3C454] translate-x-0.5'
                        : 'text-slate-500 dark:text-[#9CB0A3]'
                    }`}
                  />
                </button>

                {/* Quick-launch category shortcuts */}
                <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 grid grid-cols-4 gap-1">
                  {STORY_ACTION_CATEGORIES.map((cat) => {
                    const firstPreset = STORY_ACTION_DESIGNER_PRESETS.find(
                      (p) => p.category === cat.id
                    );
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          onOpenActionDesigner?.({
                            actionId: firstPreset?.id,
                            characterId: activeCharacter?.id,
                          })
                        }
                        title={cat.hint}
                        className="py-1 px-1 rounded-lg text-[9.5px] font-black text-center whitespace-nowrap bg-[#D1E2CE]/80 dark:bg-[#0B1710] border border-[#365B43]/70 text-slate-800 dark:text-[#DCE8DC] hover:border-[#F3C454] hover:text-emerald-950 dark:hover:text-[#F3C454] transition-colors"
                      >
                        {cat.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Pillar 3: Gesture Designer (Acting, reactions, social & thinking gestures) */}
          {(() => {
            const gestureActive = modifyContext?.kind === 'gestureDesigner';
            return (
              <div
                className={`rounded-xl border-2 overflow-hidden transition-all ${
                  gestureActive
                    ? 'bg-[#F3C454]/15 border-[#F3C454]'
                    : 'bg-[#E6F0E4]/85 dark:bg-[#15251B] border-[#365B43] hover:border-[#F3C454]/75'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onOpenGestureDesigner?.({
                      characterId: activeCharacter?.id,
                    })
                  }
                  className="w-full p-2.5 text-left flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0 mt-0.5">
                      <Hand size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                        Gesture Designer
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] leading-snug mt-0.5">
                        Acting, reactions, hands &amp; upper-body beats
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={14}
                    className={`shrink-0 transition-transform ${
                      gestureActive
                        ? 'text-[#D99B26] dark:text-[#F3C454] translate-x-0.5'
                        : 'text-slate-500 dark:text-[#9CB0A3]'
                    }`}
                  />
                </button>

                <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 grid grid-cols-4 gap-1">
                  {STORY_GESTURE_CATEGORIES.map((cat) => {
                    const firstPreset = STORY_GESTURE_PRESETS.find(
                      (p) => p.category === cat.id
                    );
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          onOpenGestureDesigner?.({
                            gestureId: firstPreset?.id,
                            characterId: activeCharacter?.id,
                          })
                        }
                        title={cat.hint}
                        className="py-1 px-1 rounded-lg text-[9.5px] font-black text-center whitespace-nowrap bg-[#D1E2CE]/80 dark:bg-[#0B1710] border border-[#365B43]/70 text-slate-800 dark:text-[#DCE8DC] hover:border-[#F3C454] hover:text-emerald-950 dark:hover:text-[#F3C454] transition-colors"
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Pillar 4: Action Chain (Journey blocking, object capabilities & obstacle crossings) */}
          <button
            type="button"
            onClick={() => setAnimateSubTab('pinPath')}
            className="w-full p-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2.5 bg-[#E6F0E4]/85 dark:bg-[#15251B] border-[#365B43] hover:border-[#F3C454]/75"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#4ADE80] shrink-0 mt-0.5">
                <Route size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                  Action Chain
                </div>
                <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] leading-snug mt-0.5">
                  Block routes, capabilities &amp; obstacle crossings
                </div>
              </div>
            </div>
            <ArrowRight size={14} className="shrink-0 text-slate-500 dark:text-[#9CB0A3]" />
          </button>

          {/* Pillar 5: Head Puppeteer (Live mouse head performance on a separate layer) */}
          {(() => {
            const headActive = modifyContext?.kind === 'headPuppeteer';
            const isRecording = headPuppet?.mode === 'record';
            const isArmed = headPuppet?.mode === 'armed';
            const headKeyCount =
              (activeCharacter?.animationLayers ?? []).find(
                (l) => l.id === 'layer_head_puppet'
              )?.keyframes?.length ?? 0;
            return (
              <button
                type="button"
                onClick={() => onOpenHeadPuppeteer?.(activeCharacter?.id)}
                className={`w-full p-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2.5 ${
                  isRecording
                    ? 'bg-[#EF4444]/15 border-[#EF4444]'
                    : headActive || isArmed
                    ? 'bg-[#F3C454]/20 border-[#F3C454]'
                    : 'bg-[#E6F0E4]/85 dark:bg-[#15251B] border-[#365B43] hover:border-[#F3C454]/75'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0 mt-0.5">
                    <MousePointer2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                        Head Puppeteer
                      </span>
                      {isRecording ? (
                        <span className="text-[9px] font-black uppercase text-[#F87171]">
                          REC
                        </span>
                      ) : isArmed ? (
                        <span className="text-[9px] font-black uppercase text-[#F3C454]">
                          ARMED
                        </span>
                      ) : headKeyCount > 0 ? (
                        <span className="text-[9px] font-mono font-bold text-emerald-700 dark:text-[#4ADE80]">
                          {headKeyCount}k
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] leading-snug mt-0.5">
                      Record head turns &amp; nods live with cursor
                    </div>
                  </div>
                </div>
                <ArrowRight
                  size={14}
                  className={`shrink-0 transition-transform ${
                    headActive
                      ? 'text-[#D99B26] dark:text-[#F3C454] translate-x-0.5'
                      : 'text-slate-500 dark:text-[#9CB0A3]'
                  }`}
                />
              </button>
            );
          })()}

          {/* Quiet 1-line Collapsed Motion Chain Drawer */}
          <div className="rounded-xl bg-[#E6F0E4]/55 dark:bg-[#0B1710]/70 border border-[#365B43]/70 overflow-hidden">
            <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMotionChainOpen((v) => !v)}
                aria-expanded={motionChainOpen}
                className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4] min-w-0"
              >
                {motionChainOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span className="truncate">Motion Chain ({activeChain.length})</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {activeChain.length > 0 && (
                  <button
                    type="button"
                    onClick={onToggleMotionChainLoop}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold border ${
                      activeCharacter?.motionChainLoop !== false
                        ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                        : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                    }`}
                  >
                    Loop
                  </button>
                )}
                <button
                  type="button"
                  disabled={activeChain.length === 0}
                  onClick={onTogglePlayMotionChain}
                  className={`px-2 py-0.5 rounded text-[9.5px] font-black inline-flex items-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${
                    isPlayingChain ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                  }`}
                >
                  {isPlayingChain ? <Square size={8.5} /> : <Play size={8.5} />}
                  <span>{isPlayingChain ? 'Stop' : 'Play'}</span>
                </button>
              </div>
            </div>

            {motionChainOpen && (
              <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 space-y-1">
                {activeChain.length === 0 ? (
                  <div className="text-[10.5px] text-slate-600 dark:text-[#9CB0A3] px-1 py-0.5">
                    Committed clips from Walk, Action, or Gesture Designer appear here in sequence.
                  </div>
                ) : (
                  activeChain.map((step, idx) => (
                    <div
                      key={step.id}
                      draggable
                      onDragStart={() => setDragChainIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragChainIdx !== null && dragChainIdx !== idx) {
                          onReorderMotionChain(dragChainIdx, idx);
                        }
                        setDragChainIdx(null);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] flex items-center gap-1.5 text-xs"
                    >
                      <GripVertical size={12} className="text-slate-500 cursor-grab shrink-0" />
                      <span className="font-mono text-[10px] text-[#D99B26] dark:text-[#F3C454] shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="font-bold truncate flex-1">{step.label}</span>
                      {step.bodyMask && step.bodyMask !== 'fullBody' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[9px] font-black text-[#7DD3FC] uppercase shrink-0">
                          {step.bodyMask === 'upperBody'
                            ? 'Upper'
                            : step.bodyMask === 'armsOnly'
                            ? 'Arms'
                            : step.bodyMask === 'headFace'
                            ? 'Head'
                            : 'Legs'}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-500 dark:text-[#9CB0A3]">
                        {step.speed.toFixed(1)}x
                      </span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderMotionChain(idx, idx - 1)}
                        className="p-0.5 disabled:opacity-30 hover:text-[#F3C454]"
                        title="Move up"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeChain.length - 1}
                        onClick={() => onReorderMotionChain(idx, idx + 1)}
                        className="p-0.5 disabled:opacity-30 hover:text-[#F3C454]"
                        title="Move down"
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveMotionChainStep(step.id)}
                        className="p-0.5 hover:text-[#F2545B]"
                        title="Remove from chain"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Motion Pillar 3 View: Action Chain (lives inside Motion, with breadcrumb back to Motion Studio) */}
      {animateSubTab === 'pinPath' && sceneState && onInitOrUpdatePinPlan && onDeletePinPlan && onSetPinClickMode && onSnapRedToPropTop && onMatchRedFrontToCamera && onProcessPinPath && onPreviewSeatContact && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => setAnimateSubTab('motion')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#D1E2CE]/80 dark:bg-[#0F1C14] border border-[#365B43] text-[10px] font-black text-emerald-950 dark:text-[#F3C454] hover:border-[#F3C454] whitespace-nowrap transition-colors"
            >
              <ArrowLeft size={11} />
              <span>Motion Studio</span>
            </button>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1">
              <Route size={11} className="text-emerald-700 dark:text-[#4ADE80]" />
              <span>Action Chain</span>
            </span>
          </div>
          <StoryLeftPinPathTab
            sceneState={sceneState}
            activeCharacter={activeCharacter}
            pinPlan={activeCharacter ? sceneState.pinPathPlans?.[activeCharacter.id] ?? null : null}
            pinClickMode={pinClickMode}
            selectedPinTarget={selectedPinTarget}
            onSelectPinTarget={onSelectPinTarget}
            onInitOrUpdatePlan={onInitOrUpdatePinPlan}
            onDeletePlan={onDeletePinPlan}
            onSetPinClickMode={onSetPinClickMode}
            onSnapRedToPropTop={onSnapRedToPropTop}
            onMatchRedFrontToCamera={onMatchRedFrontToCamera}
            onProcessPinPath={onProcessPinPath}
            onPreviewSeatContact={onPreviewSeatContact}
            measureCharacterPinMetrics={measureCharacterPinMetrics}
            measureItemBounds={measureItemBounds}
            getSurfaceHeightBelow={getSurfaceHeightBelow}
            onOpenWalkDesigner={onOpenWalkDesignerFromPinPath}
            onOpenActionDesigner={onOpenActionDesignerFromPinPath}
            stageSenseTargets={stageSenseTargets}
          />
        </div>
      )}

      {/* Sub-Tab 4: Facial */}
      {animateSubTab === 'face' && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
          {/* Interactive Face Mannequin Picker (above Expression Presets & Viseme Chart) */}
          <StoryFaceMannequinPicker
            selectedRegion={selectedFaceRegion}
            onSelectRegion={(region) => {
              onSelectFaceRegion?.(region);
              if (region === 'tongue') {
                onSelectViseme(activeVisemeId && activeVisemeId !== 'rest' ? activeVisemeId : 'th');
              }
            }}
          />

          {/* Expression Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                Expression Presets
              </span>
              {onTurnExpressionOff && (
                <button
                  type="button"
                  onClick={onTurnExpressionOff}
                  className={`px-2 py-0.5 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    !isExpressionPresetMode && activeExpressionId === 'neutral'
                      ? EMBOSSED_TAB_GREEN
                      : EMBOSSED_TAB_DARK
                  }`}
                  title="Turn expression presets off (pure face mannequin mode)"
                >
                  {!isExpressionPresetMode && activeExpressionId === 'neutral' ? 'Off ✓' : 'Turn Off'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {STORY_EXPRESSION_PRESETS.map((exp) => {
                const active = isExpressionPresetMode && activeExpressionId === exp.id;
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => onSelectExpression(exp.id)}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold truncate ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {exp.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Voice & Dialogue — Clean 3-Studio Contextual Launcher */}
          <div className="space-y-2 pt-2 border-t border-[#365B43]/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC]">
                Voice &amp; Dialogue
              </span>
              {activeCharacter && (activeCharacter.speechClips?.length ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#2BB673]/20 border border-[#2BB673]/50 text-[9px] font-black text-emerald-900 dark:text-[#86EFAC]">
                  {activeCharacter.speechClips!.length} on timeline
                </span>
              )}
            </div>

            {/* Step 1: Select Character to attach voice to */}
            {sceneCharacters.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <User size={12} className="text-[#F3C454] shrink-0" />
                <select
                  aria-label="Select character for voice"
                  value={activeCharacter?.id ?? ''}
                  onChange={(e) => {
                    if (e.target.value) onSelectCharacterForVoice?.(e.target.value);
                  }}
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-extrabold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
                >
                  {!activeCharacter && (
                    <option value="">Select character first...</option>
                  )}
                  {sceneCharacters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="px-2 py-1.5 rounded-lg bg-[#E6F0E4]/65 dark:bg-[#15251B] border border-dashed border-[#365B43] text-[10px] text-slate-600 dark:text-[#9CB0A3]">
                Add &amp; select a character in the scene to attach voice lip-sync.
              </div>
            )}

            {/* Step 2: Three focused Voice Studio buttons opening contextual controls on the right */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'record', label: 'Record Voice', icon: Mic },
                  { id: 'upload', label: 'Upload Voice', icon: Upload },
                  { id: 'tts', label: 'TTS', icon: Sparkles },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const isActive =
                  modifyContext?.kind === 'voiceStudio' && modifyContext.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!activeCharacter}
                    onClick={() => {
                      if (activeCharacter) {
                        onOpenVoiceStudio?.(opt.id, activeCharacter.id);
                      }
                    }}
                    title={
                      activeCharacter
                        ? `Open ${opt.label} studio for ${activeCharacter.name}`
                        : 'Select a character first'
                    }
                    className={`py-2 px-1 rounded-xl text-[9.5px] font-black flex flex-col items-center justify-center gap-1 disabled:opacity-40 transition-all ${EMBOSSED_TAB_BASE} ${
                      isActive ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <Icon size={13} />
                    <span className="leading-tight text-center">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Phoneme / Viseme Chart */}
          <div className="space-y-1.5 pt-2 border-t border-[#365B43]/60">
            {onOpenRigFaceStudio && (
              <div className="grid grid-cols-2 gap-1.5 pb-1">
                <button
                  type="button"
                  disabled={!activeCharacter}
                  onClick={() => onOpenRigFaceStudio('rig', activeCharacter?.id)}
                  title="Calibrate procedural eyes, eyelids, teeth, jaw close, bones & hand rig"
                  className={`py-1.5 px-2 rounded-lg text-[9.5px] font-black uppercase tracking-wide disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  Face &amp; Rig Setup
                </button>
                <button
                  type="button"
                  disabled={!activeCharacter}
                  onClick={() => onOpenRigFaceStudio('voice', activeCharacter?.id)}
                  title="Open full viseme chart, expression morph lab & speech calibration"
                  className={`py-1.5 px-2 rounded-lg text-[9.5px] font-black uppercase tracking-wide disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  Viseme &amp; Chart Lab
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                Phoneme / Viseme Chart
              </span>
              {modifyContext?.kind === 'viseme' && (
                <span className="text-[9px] font-black uppercase text-[#D99B26] dark:text-[#F3C454]">
                  {STORY_VISEME_CHART.find((v) => v.id === activeVisemeId)?.label}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {STORY_VISEME_CHART.map((vis) => {
                const isSelected = activeVisemeId === vis.id && modifyContext?.kind === 'viseme';
                const hasCustomDefault = Boolean(
                  activeCharacter?.characterVisemeDefaults?.[vis.id]
                );
                return (
                  <button
                    key={vis.id}
                    ref={(el) => {
                      visemeTileRefs.current[vis.id] = el;
                    }}
                    type="button"
                    onClick={() => onSelectViseme(vis.id)}
                    title={`${vis.label} — ${vis.examples}${hasCustomDefault ? ' (Custom character default saved)' : ''}`}
                    className={`relative p-1.5 rounded-xl border-2 flex flex-col items-center gap-1 transition-colors ${
                      isSelected
                        ? 'bg-[#F3C454]/25 border-[#F3C454] ring-1 ring-[#F3C454]/60'
                        : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] border-[#365B43]/80 hover:border-[#F3C454]/70'
                    }`}
                  >
                    {hasCustomDefault && (
                      <span
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#2BB673]"
                        title="Custom default saved for this character"
                      />
                    )}
                    <VisemeMouthGlyph
                      width={vis.mouthWidth}
                      height={vis.mouthHeight}
                      roundness={vis.roundness}
                    />
                    <span className="text-[10px] font-extrabold truncate max-w-full">
                      {vis.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Spring Bones Accordion (inside existing ANIMATE panel — no extra tab) */}
      <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            if (springAccordionOpen) {
              setSpringAccordionOpen(false);
              onCloseSpringBonesSection?.();
            } else {
              setSpringAccordionOpen(true);
            }
          }}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#1E3527]/40 transition"
        >
          <div className="flex items-center gap-1.5">
            {springAccordionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <Wind size={12} className="text-[#38BDF8]" />
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC]">
              Spring Bones
            </span>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-[#15251B] border border-[#365B43] text-[9px] font-black text-[#38BDF8]">
            {(activeCharacter?.springBoneChains ?? []).length}
          </span>
        </button>

        {springAccordionOpen && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#365B43]/60 space-y-2">
            {/* Segments Slider + Stepper (2..12, default 4) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-700 dark:text-[#9CB0A3]">
                  Segments
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={springBoneDrawSegments <= 2}
                    onClick={() =>
                      onChangeSpringBoneDrawSegments?.(Math.max(2, springBoneDrawSegments - 1))
                    }
                    className="px-2 py-0.5 rounded bg-[#15251B] border border-[#365B43] text-xs font-black text-[#9CB0A3] hover:text-white disabled:opacity-30"
                    aria-label="Decrease segments"
                  >
                    -
                  </button>
                  <span className="w-6 text-center text-xs font-mono font-black text-[#F3C454]">
                    {springBoneDrawSegments}
                  </span>
                  <button
                    type="button"
                    disabled={springBoneDrawSegments >= 12}
                    onClick={() =>
                      onChangeSpringBoneDrawSegments?.(Math.min(12, springBoneDrawSegments + 1))
                    }
                    className="px-2 py-0.5 rounded bg-[#15251B] border border-[#365B43] text-xs font-black text-[#9CB0A3] hover:text-white disabled:opacity-30"
                    aria-label="Increase segments"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                type="range"
                aria-label="Spring bone segment count"
                min={2}
                max={12}
                step={1}
                value={springBoneDrawSegments}
                onChange={(e) => onChangeSpringBoneDrawSegments?.(Number(e.target.value))}
                className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
              />
            </div>

            {/* Draw Spring Bone Toggle */}
            <button
              type="button"
              disabled={!activeCharacter}
              onClick={() => onToggleSpringBoneDrawMode?.()}
              className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                springBoneDrawMode ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
              }`}
            >
              <PenTool size={12} />
              <span>{springBoneDrawMode ? 'Drawing... (Drag Root → Tip · Esc)' : 'Draw Spring Bone'}</span>
            </button>

            {springBoneDrawMode && (
              <p className="text-[9px] text-[#F3C454] leading-snug">
                Click and drag from root to tip across {activeCharacter?.name ?? 'the character'} in the 3D viewport. Auto-centers inside mesh volume. Press Esc to cancel.
              </p>
            )}

            {/* Existing Chains List */}
            {(activeCharacter?.springBoneChains ?? []).length > 0 ? (
              <div className="space-y-1 pt-1">
                {(activeCharacter?.springBoneChains ?? []).map((chain) => {
                  const isSel =
                    modifyContext?.kind === 'springBoneChain' &&
                    modifyContext.chainId === chain.id;
                  return (
                    <div
                      key={chain.id}
                      onClick={() =>
                        activeCharacter && onSelectSpringBoneChain?.(activeCharacter.id, chain.id)
                      }
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 cursor-pointer transition ${
                        isSel
                          ? 'bg-[#0C4A6E]/50 border-[#38BDF8] text-white'
                          : 'bg-[#E6F0E4]/70 dark:bg-[#15251B] border-[#365B43] text-slate-800 dark:text-[#DCE8DC] hover:border-[#38BDF8]/60'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" />
                        <span className="text-[11px] font-bold truncate">{chain.name}</span>
                        <span className="text-[9px] font-mono text-[#9CB0A3] shrink-0">
                          {chain.segments}s
                        </span>
                      </div>
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            activeCharacter &&
                            onToggleSpringBoneVisibility?.(activeCharacter.id, chain.id)
                          }
                          className="p-0.5 text-[#9CB0A3] hover:text-white"
                          title={chain.visible ? 'Hide overlay' : 'Show overlay'}
                        >
                          {chain.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            activeCharacter &&
                            onDeleteSpringBoneChain?.(activeCharacter.id, chain.id)
                          }
                          className="p-0.5 text-[#9CB0A3] hover:text-[#F2545B]"
                          title="Delete chain"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-slate-600 dark:text-[#9CB0A3]">
                No spring chains yet. Draw one on a tail, ear, mane, or cape!
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

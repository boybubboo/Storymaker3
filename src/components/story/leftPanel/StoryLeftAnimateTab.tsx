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
      <div className="grid grid-cols-3 gap-1 p-1 bg-[#DCE3DA] dark:bg-[#0E110F] rounded-xl border border-[#BAC4BB] dark:border-[#2C352F]">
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
              className={`py-1.5 px-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors ${EMBOSSED_TAB_BASE} ${
                active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
            >
              <Icon size={12} />
              <span className="truncate">{sub.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Poser / Mannequin */}
      {animateSubTab === 'mannequin' && (
        <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
          {/* Compressed Single-Row Icon Toolbar */}
          <div className="flex items-center gap-1 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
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
                    ? 'bg-[#DEC37E] text-[#1A160B] shadow-sm'
                    : 'text-slate-700 dark:text-[#CDD4CE] hover:text-[#DEC37E]'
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
                    ? 'bg-[#DEC37E] text-[#1A160B] shadow-sm'
                    : 'text-slate-700 dark:text-[#CDD4CE] hover:text-[#DEC37E]'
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
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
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
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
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
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${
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
                    className={`p-1.5 rounded-lg inline-flex items-center justify-center ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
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
            <div className="px-2.5 py-1.5 rounded-xl bg-[#DEC37E]/15 border border-[#DEC37E]/60 text-[11px] font-extrabold text-[#735A1F] dark:text-[#DEC37E] flex items-center justify-between gap-2">
              <span className="truncate">Recording Layer: {activeAnimLayer.name}</span>
              <span className="uppercase text-[10px] shrink-0">{activeAnimLayer.blendMode}</span>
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
        <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
          {/* Pillar 1: Walk Designer (A to B locomotion) */}
          {(() => {
            const walkActive =
              modifyContext?.kind === 'motionPreset' &&
              modifyContext.preset.id === walkDesignerPreset.id;
            return (
              <button
                type="button"
                onClick={() => onSelectMotionPreset(walkDesignerPreset)}
                className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                  walkActive
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#262E29] hover:border-[#DEC37E]/70'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#DCE3DA] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center text-[#856A28] dark:text-[#DEC37E] shrink-0 mt-0.5">
                    <Footprints size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-extrabold text-slate-900 dark:text-[#ECEFEB] leading-tight">
                      Walk Designer
                    </div>
                    <div className="text-[10px] font-medium text-slate-600 dark:text-[#96A299] leading-snug mt-0.5">
                      Getting from A to B · All walks, jogs &amp; runs
                    </div>
                  </div>
                </div>
                <ArrowRight
                  size={14}
                  className={`shrink-0 transition-transform ${
                    walkActive
                      ? 'text-[#856A28] dark:text-[#DEC37E] translate-x-0.5'
                      : 'text-slate-500 dark:text-[#96A299]'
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
                className={`rounded-xl border overflow-hidden transition-all ${
                  actionActive
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#262E29] hover:border-[#DEC37E]/70'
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
                    <div className="w-8 h-8 rounded-lg bg-[#DCE3DA] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center text-[#856A28] dark:text-[#DEC37E] shrink-0 mt-0.5">
                      <Sparkles size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-display font-extrabold text-slate-900 dark:text-[#ECEFEB] leading-tight">
                        Action Designer
                      </div>
                      <div className="text-[10px] font-medium text-slate-600 dark:text-[#96A299] leading-snug mt-0.5">
                        Obstacles, sit &amp; rest, pick up &amp; turns
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={14}
                    className={`shrink-0 transition-transform ${
                      actionActive
                        ? 'text-[#856A28] dark:text-[#DEC37E] translate-x-0.5'
                        : 'text-slate-500 dark:text-[#96A299]'
                    }`}
                  />
                </button>

                {/* Quick-launch category shortcuts */}
                <div className="px-2 pb-2 pt-1.5 border-t border-[#BAC4BB]/50 dark:border-[#262E29] grid grid-cols-4 gap-1">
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
                        className="py-1 px-1 rounded-lg text-[10px] font-bold text-center whitespace-nowrap bg-[#F3F5F2] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#C5CFC7] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E] transition-colors"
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
                className={`rounded-xl border overflow-hidden transition-all ${
                  gestureActive
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#262E29] hover:border-[#DEC37E]/70'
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
                    <div className="w-8 h-8 rounded-lg bg-[#DCE3DA] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center text-[#856A28] dark:text-[#DEC37E] shrink-0 mt-0.5">
                      <Hand size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-display font-extrabold text-slate-900 dark:text-[#ECEFEB] leading-tight">
                        Gesture Designer
                      </div>
                      <div className="text-[10px] font-medium text-slate-600 dark:text-[#96A299] leading-snug mt-0.5">
                        Acting, reactions, hands &amp; upper-body beats
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={14}
                    className={`shrink-0 transition-transform ${
                      gestureActive
                        ? 'text-[#856A28] dark:text-[#DEC37E] translate-x-0.5'
                        : 'text-slate-500 dark:text-[#96A299]'
                    }`}
                  />
                </button>

                <div className="px-2 pb-2 pt-1.5 border-t border-[#BAC4BB]/50 dark:border-[#262E29] grid grid-cols-4 gap-1">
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
                        className="py-1 px-1 rounded-lg text-[10px] font-bold text-center whitespace-nowrap bg-[#F3F5F2] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#C5CFC7] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E] transition-colors"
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
            className="w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#262E29] hover:border-[#DEC37E]/70"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#DCE3DA] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center text-[#2D4F3E] dark:text-[#8BB59D] shrink-0 mt-0.5">
                <Route size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-display font-extrabold text-slate-900 dark:text-[#ECEFEB] leading-tight">
                  Action Chain
                </div>
                <div className="text-[10px] font-medium text-slate-600 dark:text-[#96A299] leading-snug mt-0.5">
                  Block routes, capabilities &amp; obstacle crossings
                </div>
              </div>
            </div>
            <ArrowRight size={14} className="shrink-0 text-slate-500 dark:text-[#96A299]" />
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
                className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                  isRecording
                    ? 'bg-[#B4535A]/15 border-[#B4535A]'
                    : headActive || isArmed
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#262E29] hover:border-[#DEC37E]/70'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#DCE3DA] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center text-[#856A28] dark:text-[#DEC37E] shrink-0 mt-0.5">
                    <MousePointer2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-display font-extrabold text-slate-900 dark:text-[#ECEFEB] leading-tight">
                        Head Puppeteer
                      </span>
                      {isRecording ? (
                        <span className="text-[10px] font-bold uppercase text-[#9A3C42] dark:text-[#D9888D]">
                          REC
                        </span>
                      ) : isArmed ? (
                        <span className="text-[10px] font-bold uppercase text-[#856A28] dark:text-[#DEC37E]">
                          ARMED
                        </span>
                      ) : headKeyCount > 0 ? (
                        <span className="text-[10px] font-mono font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
                          {headKeyCount}k
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] font-medium text-slate-600 dark:text-[#96A299] leading-snug mt-0.5">
                      Record head turns &amp; nods live with cursor
                    </div>
                  </div>
                </div>
                <ArrowRight
                  size={14}
                  className={`shrink-0 transition-transform ${
                    headActive
                      ? 'text-[#856A28] dark:text-[#DEC37E] translate-x-0.5'
                      : 'text-slate-500 dark:text-[#96A299]'
                  }`}
                />
              </button>
            );
          })()}

          {/* Quiet 1-line Collapsed Motion Chain Drawer */}
          <div className="rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMotionChainOpen((v) => !v)}
                aria-expanded={motionChainOpen}
                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-[#96A299] hover:text-slate-900 dark:hover:text-[#ECEFEB] min-w-0"
              >
                {motionChainOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span className="truncate">Motion Chain ({activeChain.length})</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {activeChain.length > 0 && (
                  <button
                    type="button"
                    onClick={onToggleMotionChainLoop}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                      activeCharacter?.motionChainLoop !== false
                        ? 'bg-[#DEC37E] text-[#171B18] border-[#C4A65E]'
                        : 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-700 dark:text-[#C5CFC7] border-[#BAC4BB] dark:border-[#2C352F]'
                    }`}
                  >
                    Loop
                  </button>
                )}
                <button
                  type="button"
                  disabled={activeChain.length === 0}
                  onClick={onTogglePlayMotionChain}
                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${
                    isPlayingChain ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                  }`}
                >
                  {isPlayingChain ? <Square size={9} /> : <Play size={9} />}
                  <span>{isPlayingChain ? 'Stop' : 'Play'}</span>
                </button>
              </div>
            </div>

            {motionChainOpen && (
              <div className="px-2 pb-2 pt-1.5 border-t border-[#BAC4BB]/50 dark:border-[#262E29] space-y-1">
                {activeChain.length === 0 ? (
                  <div className="text-[10px] text-slate-600 dark:text-[#96A299] px-1 py-0.5">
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
                      className="px-2 py-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center gap-1.5 text-xs"
                    >
                      <GripVertical size={12} className="text-slate-500 cursor-grab shrink-0" />
                      <span className="font-mono text-[10px] text-[#856A28] dark:text-[#DEC37E] shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="font-bold truncate flex-1">{step.label}</span>
                      {step.bodyMask && step.bodyMask !== 'fullBody' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#6398B5]/15 border border-[#6398B5]/40 text-[10px] font-bold text-[#3F6B82] dark:text-[#8EB6CD] uppercase shrink-0">
                          {step.bodyMask === 'upperBody'
                            ? 'Upper'
                            : step.bodyMask === 'armsOnly'
                            ? 'Arms'
                            : step.bodyMask === 'headFace'
                            ? 'Head'
                            : 'Legs'}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-500 dark:text-[#96A299]">
                        {step.speed.toFixed(1)}x
                      </span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderMotionChain(idx, idx - 1)}
                        className="p-0.5 disabled:opacity-30 hover:text-[#DEC37E]"
                        title="Move up"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeChain.length - 1}
                        onClick={() => onReorderMotionChain(idx, idx + 1)}
                        className="p-0.5 disabled:opacity-30 hover:text-[#DEC37E]"
                        title="Move down"
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveMotionChainStep(step.id)}
                        className="p-0.5 hover:text-[#B4535A]"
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E7ECE5] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] hover:border-[#DEC37E] whitespace-nowrap transition-colors"
            >
              <ArrowLeft size={11} />
              <span>Motion Studio</span>
            </button>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-[#96A299] inline-flex items-center gap-1">
              <Route size={11} className="text-[#2D4F3E] dark:text-[#8BB59D]" />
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
        <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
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
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#C5CFC7]">
                Expression Presets
              </span>
              {onTurnExpressionOff && (
                <button
                  type="button"
                  onClick={onTurnExpressionOff}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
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
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-bold truncate ${EMBOSSED_TAB_BASE} ${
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
          <div className="space-y-2 pt-2.5 border-t border-[#BAC4BB]/60 dark:border-[#262E29]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                Voice &amp; Dialogue
              </span>
              {activeCharacter && (activeCharacter.speechClips?.length ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#5A8770]/15 border border-[#5A8770]/40 text-[10px] font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
                  {activeCharacter.speechClips!.length} on timeline
                </span>
              )}
            </div>

            {/* Step 1: Select Character to attach voice to */}
            {sceneCharacters.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <User size={12} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
                <select
                  aria-label="Select character for voice"
                  value={activeCharacter?.id ?? ''}
                  onChange={(e) => {
                    if (e.target.value) onSelectCharacterForVoice?.(e.target.value);
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEB] focus:outline-none focus:border-[#DEC37E]"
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
              <div className="px-2.5 py-1.5 rounded-lg bg-[#DCE3DA]/55 dark:bg-[#101311] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-[10px] text-slate-600 dark:text-[#96A299]">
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
                    className={`py-2 px-1 rounded-xl text-[10px] font-bold flex flex-col items-center justify-center gap-1 disabled:opacity-40 transition-all ${EMBOSSED_TAB_BASE} ${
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
          <div className="space-y-1.5 pt-2.5 border-t border-[#BAC4BB]/60 dark:border-[#262E29]">
            {onOpenRigFaceStudio && (
              <div className="grid grid-cols-2 gap-1.5 pb-1">
                <button
                  type="button"
                  disabled={!activeCharacter}
                  onClick={() => onOpenRigFaceStudio('rig', activeCharacter?.id)}
                  title="Calibrate procedural eyes, eyelids, teeth, jaw close, bones & hand rig"
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-bold uppercase tracking-wide disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  Face &amp; Rig Setup
                </button>
                <button
                  type="button"
                  disabled={!activeCharacter}
                  onClick={() => onOpenRigFaceStudio('voice', activeCharacter?.id)}
                  title="Open full viseme chart, expression morph lab & speech calibration"
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-bold uppercase tracking-wide disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  Viseme &amp; Chart Lab
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#C5CFC7]">
                Phoneme / Viseme Chart
              </span>
              {modifyContext?.kind === 'viseme' && (
                <span className="text-[10px] font-bold uppercase text-[#856A28] dark:text-[#DEC37E]">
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
                    className={`relative p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-colors ${
                      isSelected
                        ? 'bg-[#DEC37E]/20 border-[#DEC37E] ring-1 ring-[#DEC37E]/50'
                        : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70'
                    }`}
                  >
                    {hasCustomDefault && (
                      <span
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#5A8770]"
                        title="Custom default saved for this character"
                      />
                    )}
                    <VisemeMouthGlyph
                      width={vis.mouthWidth}
                      height={vis.mouthHeight}
                      roundness={vis.roundness}
                    />
                    <span className="text-[10px] font-bold truncate max-w-full">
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
      <div className="rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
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
          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#DCE3DA]/50 dark:hover:bg-[#1C221E] transition"
        >
          <div className="flex items-center gap-1.5">
            {springAccordionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <Wind size={12} className="text-[#3F6B82] dark:text-[#8EB6CD]" />
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#ECEFEB]">
              Spring Bones
            </span>
          </div>
          <span className="px-1.5 py-0.5 rounded-md bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-[#3F6B82] dark:text-[#8EB6CD]">
            {(activeCharacter?.springBoneChains ?? []).length}
          </span>
        </button>

        {springAccordionOpen && (
          <div className="px-3 pb-3 pt-2 border-t border-[#BAC4BB]/60 dark:border-[#262E29] space-y-2">
            {/* Segments Slider + Stepper (2..12, default 4) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-700 dark:text-[#96A299]">
                  Segments
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={springBoneDrawSegments <= 2}
                    onClick={() =>
                      onChangeSpringBoneDrawSegments?.(Math.max(2, springBoneDrawSegments - 1))
                    }
                    className="px-2 py-0.5 rounded-lg bg-[#F3F5F2] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-700 dark:text-[#96A299] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                    aria-label="Decrease segments"
                  >
                    -
                  </button>
                  <span className="w-6 text-center text-xs font-mono font-bold text-[#856A28] dark:text-[#DEC37E]">
                    {springBoneDrawSegments}
                  </span>
                  <button
                    type="button"
                    disabled={springBoneDrawSegments >= 12}
                    onClick={() =>
                      onChangeSpringBoneDrawSegments?.(Math.min(12, springBoneDrawSegments + 1))
                    }
                    className="px-2 py-0.5 rounded-lg bg-[#F3F5F2] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-700 dark:text-[#96A299] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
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
                className="w-full h-1.5 accent-[#6398B5] cursor-pointer"
              />
            </div>

            {/* Draw Spring Bone Toggle */}
            <button
              type="button"
              disabled={!activeCharacter}
              onClick={() => onToggleSpringBoneDrawMode?.()}
              className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                springBoneDrawMode ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
              }`}
            >
              <PenTool size={12} />
              <span>{springBoneDrawMode ? 'Drawing... (Drag Root → Tip · Esc)' : 'Draw Spring Bone'}</span>
            </button>

            {springBoneDrawMode && (
              <p className="text-[10px] text-[#856A28] dark:text-[#DEC37E] leading-snug">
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
                      className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-1.5 cursor-pointer transition ${
                        isSel
                          ? 'bg-[#6398B5]/20 border-[#6398B5] text-slate-900 dark:text-[#ECEFEB]'
                          : 'bg-[#DCE3DA]/60 dark:bg-[#101311] border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#C5CFC7] hover:border-[#6398B5]/60'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#6398B5] shrink-0" />
                        <span className="text-[11px] font-bold truncate">{chain.name}</span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-[#96A299] shrink-0">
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
                          className="p-0.5 text-slate-500 dark:text-[#96A299] hover:text-slate-900 dark:hover:text-white"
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
                          className="p-0.5 text-slate-500 dark:text-[#96A299] hover:text-[#B4535A]"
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
              <p className="text-[10px] text-slate-600 dark:text-[#96A299]">
                No spring chains yet. Draw one on a tail, ear, mane, or cape!
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

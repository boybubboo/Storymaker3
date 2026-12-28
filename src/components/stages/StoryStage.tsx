import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildContactBeatKeyframes,
  CONTACT_BEAT_BY_ID,
  extractBeatPeakActingDelta,
  resolveBeatContactRequest,
  type StoryContactBeatId,
} from '../../three/story/storyContactBeats';
import {
  buildPosturePosePatch,
  buildUpdatedAnchorOffsetsMap,
  clearCustomJoinsForAnchor,
  getCustomJoinKey,
  isFacialContactAnchorId,
  mirrorCustomSmartSnapJoin,
  normalizeAnchorOffsetsMap,
  normalizeSmartSnapSettings,
  type StoryPosturePresetId,
} from '../../three/story/storySmartSnap';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryCustomSmartSnapJoin,
  StoryOrthoViewLockMode,
} from '../../types/story';
import {
  BODY_MAP_ZONE_BY_ID,
  buildUpdatedCharacterBodyMap,
  resetCharacterBodyMapZone,
  resolveEffectiveCharacterBodyMap,
} from '../../three/story/storyBodyMap';
import type { CharacterBodyMapUIContext } from '../story/rightPanel/StorySmartSnapCard';
import JSZip from 'jszip';
import { Pause, Play, X } from 'lucide-react';
import {
  requestOpenContextualAiModal,
  useRegisterStudioAiBridge,
} from '../../ai/studioBridge';
import { sanitizeAndApplyStoryDirectorResult } from '../../ai/appliers/storyDirector';
import { isLocomotionSlot } from '../story/storyWalkGait';
import type { MakerStore } from '../../store/useMakerStore';
import {
  computeEnvelope,
  saveLibraryAsDefault,
  serializePhonemeLibrary,
  type DialogueWord,
  type MouthShape,
} from '../../three/animation/voiceDirector';
import {
  buildNativeStoryAnimationLibrary,
  inferMotionCategory,
} from '../../data/motionLibrary';
import { cloneStoryFxLayers } from '../../data/storyFxCatalog';
import {
  createDefaultLivingLife,
  createDefaultStoryLightShaft,
  createDefaultStoryLights,
  createDefaultStoryLook,
  createDefaultStoryScene,
  type CustomMotionPreset,
  type MotionImportCalibration,
  type MotionLibraryCategory,
  type MotionMixConfig,
  type StoryAnimationFormatBadge,
  type StoryAnimationLayer,
  type StoryAnimLayerMask,
  type StoryAttachJoint,
  type StoryAttachmentKeyframe,
  type StoryBeatMarker,
  type StoryCameraItem,
  type StoryCameraLookCue,
  type StoryCinemaPresetId,
  type StoryFps,
  type StoryHandPose,
  type StoryLeftTab,
  type StoryLightItem,
  type StoryLimbPinId,
  type StoryLightShaft,
  type StoryLookSettings,
  type StoryMotionChainStep,
  type StoryPinPathPlan,
  type StoryPuppetJointPose,
  type StoryPuppetPartId,
  type StorySavedSetPreset,
  type StorySceneItem,
  type StorySceneKeyframe,
  type StorySceneState,
  type StorySpeechTrackClip,
  type StoryTransformTool,
  type StoryViewAngle,
  type StoryViewportStats,
  type StoryVoiceSourceKind,
} from '../../types/maker';
import { AudioEngine } from '../../utils/audio/audio';
import { upgradeDefaultStorySceneWithCharacter } from '../../utils/storage/bundledDefaultCharacter';
import { resolveStoryItemLinkedAssetId } from '../../utils/storySync';
import { uid } from '../../utils/terrain';
import { hasOpenWorldLandMass } from '../../utils/world/worldMap';
import { StoryLeftPanel } from '../story/StoryLeftPanel';
import type { StoryDesignerPreviewConfig } from '../story/storyDesignerPreview';
import {
  cloneSpringBoneChains,
  suggestSpringChainName,
  type AnchorBoneBinding,
} from '../story/springBones/SpringBoneManager';
import type { StoryAnimateSubTab } from '../story/leftPanel/StoryLeftAnimateTab';
import type { StoryFaceRegion } from '../story/leftPanel/StoryFaceMannequinPicker';
import type { HeadPuppetSettings } from '../story/rightPanel/StoryRightFaceStudio';
import type {
  RecordedLiveFaceFrame,
  RecordedLiveFaceVoice,
} from '../story/StoryLiveFaceCamOverlay';
import {
  loadLiveFaceCalibration,
  loadLiveFaceRigTuning,
  saveLiveFaceCalibration,
  saveLiveFaceRigTuning,
  type LiveFaceCalibrationProfile,
  type LiveFaceCaptureFrame,
  type LiveFaceRigTuning,
} from '../../three/facialRig/gnmFaceTracker';
import type { StoryAnimPreviewState } from '../story/rightPanel/StoryAnimationImportInspector';
import type {
  StoryMixPreviewState,
  StoryMotionMixerCatalogItem,
} from '../story/rightPanel/StoryMotionMixerPanel';
import { compileStoryboardToScene } from '../story/storyStoryboarder';
import { MotionBrowserPanel } from '../motion/MotionBrowserPanel';
import {
  inferUnifiedCoreCategory,
  mapCoreCategoryToLegacyCategory,
  sortMotionLibraryWithAi,
} from '../project/motionAiClassifier';
import { CoreMotionChartLoader } from '../project/CoreMotionChartLoader';
import {
  bakeSingleStoryboardShotToScene,
  compileStoryboardStateMachine,
  stageCharacterForFirstStoryboardShot,
} from '../story/storyStoryboardCompiler';
import {
  createDefaultPinPathPlan,
  synthesizePinPathAnimation,
  type TargetPropBounds,
} from '../story/storyPinPathPlanner';
import {
  resolveEffectivePropSetup,
  resolveSeatSpotLocalX,
} from '../story/storyPropDefaults';
import {
  regroundStoryItemsForWorldToggle,
  resolvePlantedWorldY,
  sampleStoryWorldGroundY,
  shiftStoryCamerasForWorldToggle,
  type StoryWorldBridgeItem,
} from '../story/storyTerrainGround';
import {
  DEFAULT_STAGE_SENSE_CONFIG,
  type StageSenseScannedTarget,
} from '../story/storyStageSense';
import {
  buildPromotedSceneItemFromStageSense,
  findStageSenseObstaclesAlongPath,
  findStageSenseTargetByName,
  resolveStageSenseDirectActionPlan,
  setLatestStageSenseSnapshot,
  stageSenseTargetToBounds,
  type StageSenseDirectActionId,
} from '../story/storyStageSenseBridge';
import type {
  StoryStageSenseConfig,
  StoryStageSenseOverride,
} from '../../types/story';
import {
  buildRevertCharacterToZeroPatch,
  buildStoryCharacterDefaultsPatch,
  extractStoryCharacterDefaults,
  formatSavedDefaultDate,
  mergeCharacterCalibrationIntoDefaults,
  resolveLinkedCustomAssetId,
  resolveStoryCharacterDefaults,
  saveLocalStoryCharacterDefaults,
} from '../story/storyCharacterDefaults';
import type { JawCalibrationPreviewState } from '../story/rightPanel/StoryJawCalibrationBar';
import { StoryRightPanel } from '../story/StoryRightPanel';
import {
  StoryTimeline,
  type StorySeamLoopWindow,
  type TimelineSelectionTarget,
} from '../story/StoryTimeline';
import {
  applyBatchDeleteTimelineTargets,
  applyBatchMoveTimelineTargets,
  applyPasteTimelineClipboard,
  clipboardItemCount,
  type StoryTimelineClipboard,
  type TimelineBatchMoveOrigin,
  type TimelineSelectableTarget,
} from '../story/storyTimelineClipboard';
import {
  MaybeMobileDrawer,
  MaybeMobileTimelineDock,
  MaybeMobileTopBar,
} from '../story/StoryMobileShell';
import { StoryToolbar } from '../story/StoryToolbar';
import { useIsPhoneViewport } from '../../hooks/useIsPhoneViewport';
import {
  StoryHoverHelpOverlay,
  StoryToolHelpProvider,
} from '../story/StoryToolHelpContext';
import {
  StoryViewport3D,
  type StoryViewportActions,
} from '../story/StoryViewport3D';
import {
  buildStoryExportFilename,
  createDefaultStoryRenderExport,
  downloadBlobUrl,
  getVideoBitrate,
  pickSupportedVideoMime,
  resolveExportRange,
  type StoryRenderExportSettings,
  type StoryRenderProgress,
  type StoryRenderResult,
  type StoryStillPreviewResult,
} from '../../three/story/storyCinemaExport';
import { puppetPartToLimbPin } from '../../three/story/storyFullBodyIK';
import {
  copyPuppetPoseSideToOpposite,
  mirrorFullPuppetPose,
  smoothPuppetKeyframes,
  type MarionetteOnionMode,
  type StoryMirrorSideScope,
} from '../../three/story/storyMarionetteRig';
import {
  buildStorySavedPosePreset,
  cloneStoryHandPoses,
  cloneStoryPuppetPose,
  extractLiveStoryPoseForSave,
  mirrorStorySavedPose,
  removeSavedPoseFromList,
  resolveCharacterSavedPoses,
  saveLocalStorySavedPoses,
  upsertSavedPoseInList,
} from '../story/storySavedPoses';
import type { MotionActorTarget, SavedPosePreset } from '../../types/maker';
import {
  bakePropPhysicsKeyframes,
  buildCharacterPhonemeLibrary,
  buildDialoguePerformanceTrack,
  clampNum,
  DEFAULT_HAND_POSE,
  EMPTY_PUPPET_JOINT_POSE,
  estimateDialogueDurationSec,
  evaluateDialoguePerformanceAtSec,
  evaluateItemAttachmentAtTime,
  formatFrameTimecode,
  getStoryCharacterVoiceKey,
  getStoryMotionPresetDefault,
  hasActiveCinemaPostEffects,
  resolveAnimationFormatBadge,
  resolveBaseClipInsertWindow,
  resolveMotionChainSpans,
  resolveStoryCinemaSettings,
  smoothKeyframesPath,
  stepTimelineFrame,
  STORY_ATTACH_JOINTS,
  STORY_BACKDROPS,
  STORY_CINEMA_PRESETS,
  STORY_LOOK_PRESETS,
  STORY_MOTION_PRESETS,
  STORY_PUPPET_PARTS,
  type StoryAssetPreviewTarget,
  type StoryCameraFramingPreset,
  type StoryLightShaftHandleMode,
  type StoryModifyContext,
  type StoryMotionPresetDef,
} from '../story/storyHelpers';
import {
  bakeAllLayersToBase,
  BASE_LAYER_ID,
  commitLayerPatchToItem,
  countLimbPinKeyframes,
  createDefaultBaseLayerMeta,
  evaluateLayeredCharacterMotionAndFace,
  evaluateLayeredCharacterPoseAndFace,
  evaluateLayeredItemTransform,
  evaluateLimbPinsAtTime,
  getActiveTargetLayer,
  getNormalizedItemLayers,
  mergeLayerDown,
} from '../story/storyLayerCurveHelpers';
import {
  splitMotionChainStepsAtPlayhead,
} from '../story/storyMotionSplit';
import {
  buildVocalReactionsForClip,
  deleteSpeechPhonemeChip,
  generateVocalReactionKeyframes,
  playStoryAudioScrubGrain,
  splitSpeechPhonemeChip,
  stopAudioScrubGrain,
} from '../story/storySpeechEnhancements';

function normalizeStorySceneState(
  raw: StorySceneState | undefined,
  bundledDefaultCharacter?: import('../../types/maker').CustomAssetMeta | null
): StorySceneState {
  const defaultBase = createDefaultStoryScene();
  const base = bundledDefaultCharacter
    ? upgradeDefaultStorySceneWithCharacter(defaultBase, bundledDefaultCharacter)
    : defaultBase;
  if (!raw) return base;
  const normalized: StorySceneState = {
    ...base,
    ...raw,
    lights: raw.lights && raw.lights.length > 0 ? raw.lights : createDefaultStoryLights(),
    look: { ...createDefaultStoryLook(), ...(raw.look ?? {}) },
    cameras: raw.cameras ?? base.cameras,
    items: raw.items ?? base.items,
    fps: raw.fps ?? 30,
    autoKey: Boolean(raw.autoKey),
    timelineZoom: raw.timelineZoom ?? 1,
    smoothPathStrength: raw.smoothPathStrength ?? 0.35,
    cameraLookCues: raw.cameraLookCues ?? [],
    beats: raw.beats ?? base.beats ?? [],
    customVisemeOverrides: raw.customVisemeOverrides ?? {},
    pinPathPlans: raw.pinPathPlans ?? {},
  };
  return bundledDefaultCharacter
    ? upgradeDefaultStorySceneWithCharacter(normalized, bundledDefaultCharacter)
    : normalized;
}

export const StoryStage: React.FC<{ store: MakerStore }> = ({ store }) => {
  const { currentProject, currentLevel, customAssets, bundledDefaultCharacterId } = store;

  const bundledDefaultCharacter = useMemo(
    () =>
      bundledDefaultCharacterId
        ? customAssets.find((a) => a.id === bundledDefaultCharacterId) ?? null
        : null,
    [bundledDefaultCharacterId, customAssets]
  );

  const sceneState: StorySceneState = useMemo(
    () => normalizeStorySceneState(currentProject?.storyScene, bundledDefaultCharacter),
    [currentProject?.storyScene, bundledDefaultCharacter]
  );

  const updateStoryScene = useCallback(
    (
      updater: (prev: StorySceneState) => StorySceneState,
      undoOpt:
        | boolean
        | {
            recordUndo?: boolean;
            label?: string;
            coalesceKey?: string;
            coalesceWindowMs?: number;
          } = true
    ) => {
      const label =
        typeof undoOpt === 'object' && undoOpt.label ? undoOpt.label : 'Story Scene Edit';
      store.updateProject(
        label,
        (p) => ({
          ...p,
          storyScene: updater(normalizeStorySceneState(p.storyScene, bundledDefaultCharacter)),
        }),
        undoOpt
      );
    },
    [store, bundledDefaultCharacter]
  );

  const [leftTab, setLeftTab] = useState<StoryLeftTab>('scene');
  const [animateSubTab, setAnimateSubTab] = useState<StoryAnimateSubTab>('mannequin');
  const [audioScrubEnabled, setAudioScrubEnabled] = useState<boolean>(true);
  const [pinClickMode, setPinClickMode] = useState<'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd'>('none');
  const [selectedPinTarget, setSelectedPinTarget] = useState<'none' | 'green' | 'red'>('none');
  const [selectedFaceRegion, setSelectedFaceRegion] = useState<StoryFaceRegion | null>(null);
  const [isExpressionPresetMode, setIsExpressionPresetMode] = useState<boolean>(false);
  const [selectedStoryboardShotId, setSelectedStoryboardShotId] = useState<string | null>(null);
  const [isPreviewingStoryboardShot, setIsPreviewingStoryboardShot] = useState<boolean>(false);
  const [loopStoryboardShotPreview, setLoopStoryboardShotPreview] = useState<boolean>(false);
  const [previewShotProgress, setPreviewShotProgress] = useState<number>(0);
  const [viewportPreviewSource, setViewportPreviewSource] = useState<'main' | 'shot'>('main');
  const [springBoneDrawMode, setSpringBoneDrawMode] = useState<boolean>(false);
  const [marionetteMode, setMarionetteMode] = useState<boolean>(false);
  const [smartSnapPinAdjustActive, setSmartSnapPinAdjustActive] = useState<boolean>(false);
  const [smartSnapPinMirrorPaired, setSmartSnapPinMirrorPaired] = useState<boolean>(true);
  const [smartSnapPinPalmPreview, setSmartSnapPinPalmPreview] = useState<boolean>(true);
  const [smartSnapPinZone, setSmartSnapPinZone] = useState<StoryBodyMapZoneId | 'all'>('headFace');
  const [smartSnapPinSurfaceConform, setSmartSnapPinSurfaceConform] = useState<boolean>(true);
  const [orthoLockMode, setOrthoLockMode] = useState<StoryOrthoViewLockMode>('off');
  const isPhone = useIsPhoneViewport();
  const [mobileTopMenuOpen, setMobileTopMenuOpen] = useState<boolean>(false);
  const [mobileLeftOpen, setMobileLeftOpen] = useState<boolean>(false);
  const [mobileRightOpen, setMobileRightOpen] = useState<boolean>(false);
  const [mobileTimelineOpen, setMobileTimelineOpen] = useState<boolean>(false);
  const [mobileFrameMode, setMobileFrameMode] = useState<'full' | '9:16'>('full');
  const [marionetteFullBodyReach, setMarionetteFullBodyReach] = useState<boolean>(true);
  const [marionetteOnionMode, setMarionetteOnionMode] = useState<MarionetteOnionMode>('drag');
  const [marionetteShowTrail, setMarionetteShowTrail] = useState<boolean>(true);
  const [selectedSpringJointIndex, setSelectedSpringJointIndex] = useState<number | null>(null);
  const [springBoneDrawSegments, setSpringBoneDrawSegments] = useState<number>(4);
  const [springResetNonce, setSpringResetNonce] = useState<number>(0);
  const [shaftDrawState, setShaftDrawState] = useState<{
    shaftId: string;
    step: 'target' | 'source';
    targetPos?: [number, number, number];
  } | null>(null);
  const [shaftHandleMode, setShaftHandleMode] = useState<StoryLightShaftHandleMode>('whole');
  const [storyAnimPreview, setStoryAnimPreview] = useState<StoryAnimPreviewState | null>(null);
  const [storyMixPreview, setStoryMixPreview] = useState<StoryMixPreviewState | null>(null);
  const [mixerTarget, setMixerTarget] = useState<{
    preset: CustomMotionPreset;
    formatBadge: StoryAnimationFormatBadge;
    sourceAssetId?: string;
  } | null>(null);
  const [mixerExternalSlotB, setMixerExternalSlotB] = useState<{
    preset: CustomMotionPreset;
    formatBadge: StoryAnimationFormatBadge;
    sourceAssetId?: string;
    nonce: number;
  } | null>(null);
  const [isPickingMixSlotB, setIsPickingMixSlotB] = useState(false);
  const [savedPoseVersion, setSavedPoseVersion] = useState(0);
  const [openPosesInAssetsNonce, setOpenPosesInAssetsNonce] = useState(0);

  // Press Esc to cleanly exit Spring Bone Draw Mode or Light Shaft Draw Mode
  useEffect(() => {
    if (!springBoneDrawMode && !shaftDrawState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSpringBoneDrawMode(false);
        setShaftDrawState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [springBoneDrawMode, shaftDrawState]);

  const handleAddLightShaftForCharacter = useCallback(
    (charId: string) => {
      const charItem = sceneState.items.find((i) => i.id === charId);
      const basePos: [number, number, number] = charItem
        ? [charItem.position[0], charItem.position[1], charItem.position[2]]
        : [0, 0, 0];
      const existingCount = (sceneState.lightShafts ?? []).filter(
        (s) => s.anchorItemId === charId
      ).length;
      const newShaft = createDefaultStoryLightShaft({
        id: `shaft_${uid()}`,
        name: existingCount === 0 ? 'Light Shaft' : `Light Shaft ${existingCount + 1}`,
        anchorItemId: charId,
        sourceMode: 'sun',
        targetPos: basePos,
        sourcePos: [basePos[0] + 3.2, basePos[1] + 7.5, basePos[2] + 2.8],
      });
      updateStoryScene(
        (prev) => ({
          ...prev,
          lightShafts: [...(prev.lightShafts ?? []), newShaft],
        }),
        { label: 'Add Light Shaft' }
      );
      setSelectedIds([newShaft.id]);
      setModifyContext({ kind: 'lightShaft', shaftId: newShaft.id });
      setShaftHandleMode('whole');
      setTransformTool((prev) => (prev === 'select' ? 'move' : prev));
    },
    [sceneState.items, sceneState.lightShafts, updateStoryScene]
  );

  const handleAddStandaloneLightShaft = useCallback(() => {
    const firstChar = sceneState.items.find((i) => i.kind === 'character');
    const basePos: [number, number, number] = firstChar
      ? [firstChar.position[0], firstChar.position[1], firstChar.position[2]]
      : [0, 0, 0];
    const existingCount = (sceneState.lightShafts ?? []).length;
    const newShaft = createDefaultStoryLightShaft({
      id: `shaft_${uid()}`,
      name: existingCount === 0 ? 'Light Shaft' : `Light Shaft ${existingCount + 1}`,
      anchorItemId: null,
      sourceMode: 'sun',
      targetPos: basePos,
      sourcePos: [basePos[0] + 3.2, basePos[1] + 7.5, basePos[2] + 2.8],
    });
    updateStoryScene(
      (prev) => ({
        ...prev,
        lightShafts: [...(prev.lightShafts ?? []), newShaft],
      }),
      { label: 'Add Light Shaft' }
    );
    setSelectedIds([newShaft.id]);
    setModifyContext({ kind: 'lightShaft', shaftId: newShaft.id });
    setShaftHandleMode('whole');
    setTransformTool((prev) => (prev === 'select' ? 'move' : prev));
    setLeftTab('scene');
  }, [sceneState.items, sceneState.lightShafts, updateStoryScene]);

  const handleUpdateLightShaft = useCallback(
    (id: string, patch: Partial<StoryLightShaft>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          lightShafts: (prev.lightShafts ?? []).map((s) =>
            s.id === id ? { ...s, ...patch } : s
          ),
        }),
        { label: 'Edit Light Shaft', coalesceKey: `story:shaft:${id}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteLightShaft = useCallback(
    (id: string) => {
      setShaftDrawState((prev) => (prev?.shaftId === id ? null : prev));
      updateStoryScene(
        (prev) => ({
          ...prev,
          lightShafts: (prev.lightShafts ?? []).filter((s) => s.id !== id),
        }),
        { label: 'Delete Light Shaft' }
      );
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setModifyContext((prev) =>
        prev?.kind === 'lightShaft' && prev.shaftId === id ? null : prev
      );
    },
    [updateStoryScene]
  );

  const handlePickShaftDrawPoint = useCallback(
    (point: [number, number, number]) => {
      setShaftDrawState((prev) => {
        if (!prev) return null;
        if (prev.step === 'target') {
          handleUpdateLightShaft(prev.shaftId, {
            sourceMode: 'customLine',
            targetPos: point,
          });
          return { shaftId: prev.shaftId, step: 'source', targetPos: point };
        }
        handleUpdateLightShaft(prev.shaftId, {
          sourceMode: 'customLine',
          targetPos: prev.targetPos ?? point,
          sourcePos: point,
          enabled: true,
        });
        return null;
      });
    },
    [handleUpdateLightShaft]
  );

  const handleCreateSpringBoneChain = useCallback(
    (
      charId: string,
      jointsLocal: [number, number, number][],
      anchorBinding?: AnchorBoneBinding
    ) => {
      const chainId = `spring_${uid()}`;
      setSpringBoneDrawMode(false);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const existing = it.springBoneChains ?? [];
            const suggestedName = suggestSpringChainName(
              anchorBinding?.anchorBoneName,
              existing.map((c) => c.name)
            );
            const nextChain = {
              id: chainId,
              name: suggestedName,
              visible: true,
              segments: Math.max(2, jointsLocal.length - 1),
              jointsLocal,
              initialJointsLocal: jointsLocal.map((j) => [...j] as [number, number, number]),
              anchorBoneName: anchorBinding?.anchorBoneName ?? null,
              anchorRestLocalMat: anchorBinding?.anchorRestLocalMat ?? null,
              influenceRadius: 0.28,
              stiffness: 0.36,
              damping: 0.32,
              gravity: 0.38,
              windDrag: 0.22,
              falloffCurve: 'tipWhip' as const,
              presetId: 'flowingTail' as const,
            };
            return { ...it, springBoneChains: [...existing, nextChain] };
          }),
        }),
        { label: 'Create Spring Bone Chain' }
      );
      setSelectedIds([charId]);
      setModifyContext({ kind: 'springBoneChain', itemId: charId, chainId });
      setSelectedSpringJointIndex(null);
    },
    [updateStoryScene]
  );

  const handleSelectSpringBoneChain = useCallback((charId: string, chainId: string) => {
    setSpringBoneDrawMode(false);
    setSelectedIds([charId]);
    setModifyContext({ kind: 'springBoneChain', itemId: charId, chainId });
    setSelectedSpringJointIndex(null);
  }, []);

  const handleUpdateSpringBoneChain = useCallback(
    (
      charId: string,
      chainId: string,
      patch: Partial<NonNullable<StorySceneItem['springBoneChains']>[number]>
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  springBoneChains: (it.springBoneChains ?? []).map((c) =>
                    c.id === chainId ? { ...c, ...patch } : c
                  ),
                }
              : it
          ),
        }),
        { label: 'Edit Spring Bone', coalesceKey: `spring:${chainId}`, coalesceWindowMs: 600 }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateSpringBoneJoint = useCallback(
    (
      charId: string,
      chainId: string,
      jointIndex: number,
      nextLocalPos: [number, number, number],
      anchorBinding?: AnchorBoneBinding
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  springBoneChains: (it.springBoneChains ?? []).map((c) => {
                    if (c.id !== chainId) return c;
                    const nextJoints = c.jointsLocal.map((j, idx) =>
                      idx === jointIndex ? nextLocalPos : j
                    );
                    const anchorPatch =
                      jointIndex === 0 && anchorBinding
                        ? {
                            anchorBoneName: anchorBinding.anchorBoneName,
                            anchorRestLocalMat: anchorBinding.anchorRestLocalMat,
                          }
                        : {};
                    return { ...c, jointsLocal: nextJoints, ...anchorPatch };
                  }),
                }
              : it
          ),
        }),
        { label: 'Move Spring Joint', coalesceKey: `springJoint:${chainId}:${jointIndex}`, coalesceWindowMs: 600 }
      );
    },
    [updateStoryScene]
  );

  const handleToggleSpringBoneVisibility = useCallback(
    (charId: string, chainId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  springBoneChains: (it.springBoneChains ?? []).map((c) =>
                    c.id === chainId ? { ...c, visible: !c.visible } : c
                  ),
                }
              : it
          ),
        }),
        { label: 'Toggle Spring Bone Visibility' }
      );
    },
    [updateStoryScene]
  );

  const handleResetSpringBoneChain = useCallback((_charId: string, _chainId: string) => {
    setSpringResetNonce((n) => n + 1);
  }, []);

  const handleDeleteSpringBoneChain = useCallback(
    (charId: string, chainId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  springBoneChains: (it.springBoneChains ?? []).filter((c) => c.id !== chainId),
                }
              : it
          ),
        }),
        { label: 'Delete Spring Bone Chain' }
      );
      setModifyContext((prev) =>
        prev?.kind === 'springBoneChain' && prev.chainId === chainId
          ? { kind: 'sceneItem', itemId: charId }
          : prev
      );
      setSpringResetNonce((n) => n + 1);
    },
    [updateStoryScene]
  );

  const handleExitSpringBoneEdit = useCallback(() => {
    setSpringBoneDrawMode(false);
    setSelectedSpringJointIndex(null);
    setModifyContext((prev) =>
      prev?.kind === 'springBoneChain' ? { kind: 'sceneItem', itemId: prev.itemId } : prev
    );
  }, []);

  useEffect(() => {
    if (leftTab !== 'animate') {
      handleExitSpringBoneEdit();
    }
  }, [leftTab, handleExitSpringBoneEdit]);
  const storyboardDraft = sceneState.storyboardDraft ?? { scriptText: '', shots: [] };
  const activeStoryboardShot =
    leftTab === 'storyboard' && selectedStoryboardShotId
      ? storyboardDraft.shots.find((s) => s.id === selectedStoryboardShotId) ?? null
      : null;

  const viewportActionsRef = useRef<StoryViewportActions | null>(null);

  // Unified WYSIWYG Shot Preview: compiles Shots 1..N in memory so Shot N always starts
  // from Shot N-1's exact world position, facing, and posture for EVERY motion type.
  const compiledShotPreview = useMemo(() => {
    if (
      viewportPreviewSource !== 'shot' ||
      !activeStoryboardShot ||
      storyboardDraft.shots.length === 0
    ) {
      return null;
    }
    try {
      const shots = storyboardDraft.shots;
      const shotIdx = shots.findIndex((s) => s.id === activeStoryboardShot.id);
      if (shotIdx < 0) return null;
      const { nextScene } = compileStoryboardStateMachine(shots, sceneState, {
        measureItemBounds: (id) => viewportActionsRef.current?.measureItemBounds(id) ?? null,
        sampleGroundY: (x, z, excludePropId) =>
          viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
        coreMotionBindings: currentProject?.coreMotionBindings,
        customMotionLibrary: currentProject?.customMotionLibrary,
      });
      const totalDur = Math.max(0.5, nextScene.duration);
      let startSec = 0;
      for (let i = 0; i < shotIdx; i++) {
        startSec += Math.max(1.0, shots[i].durationSec);
      }
      const durSec = Math.max(1.0, shots[shotIdx].durationSec);
      return {
        previewScene: nextScene,
        shotStartNorm: Math.max(0, Math.min(1, startSec / totalDur)),
        shotEndNorm: Math.max(0, Math.min(1, (startSec + durSec) / totalDur)),
      };
    } catch (err) {
      console.error('Shot preview compile failed:', err);
      return null;
    }
  }, [
    viewportPreviewSource,
    activeStoryboardShot?.id,
    storyboardDraft.shots,
    sceneState.items,
    sceneState.cameras,
    sceneState.pinPathPlans,
    currentProject?.coreMotionBindings,
    currentProject?.customMotionLibrary,
  ]);

  useEffect(() => {
    if (!isPreviewingStoryboardShot || !activeStoryboardShot) return;
    const durSec = Math.max(0.5, activeStoryboardShot.durationSec || 2.5);
    let rafId = 0;
    let lastMs = performance.now();
    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      let hitEnd = false;
      setPreviewShotProgress((prev) => {
        const next = prev + dtSec / durSec;
        if (next >= 1) {
          if (loopStoryboardShotPreview) {
            return next - Math.floor(next);
          }
          hitEnd = true;
          return 1;
        }
        return next;
      });
      if (hitEnd) {
        setIsPreviewingStoryboardShot(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPreviewingStoryboardShot,
    loopStoryboardShotPreview,
    activeStoryboardShot?.id,
    activeStoryboardShot?.durationSec,
  ]);

  const handleSelectStoryboardShot = useCallback(
    (shotId: string) => {
      setSelectedStoryboardShotId(shotId);
      setIsPreviewingStoryboardShot(false);
      setPreviewShotProgress(0);
      setViewportPreviewSource('shot');
      setModifyContext({ kind: 'storyboardShot', shotId });
      const shot = (sceneState.storyboardDraft?.shots ?? []).find((s) => s.id === shotId);
      if (shot) {
        if (shot.characterId) {
          setSelectedIds([shot.characterId]);
        }
        viewportActionsRef.current?.frameCameraPreset(shot.cameraFraming);
      }
    },
    [sceneState.storyboardDraft]
  );

  const [showMotionChartModal, setShowMotionChartModal] = useState(false);
  const [showFullMotionBrowser, setShowFullMotionBrowser] = useState(false);
  const nativeStoryLibrary = useMemo(() => buildNativeStoryAnimationLibrary(), []);
  const [autoStageOnGenerate, setAutoStageOnGenerate] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('story_auto_stage_on_generate') !== '0';
    } catch {
      return true;
    }
  });
  const handleToggleAutoStageOnGenerate = useCallback(() => {
    setAutoStageOnGenerate((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('story_auto_stage_on_generate', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleFocusCamLookTimeline = useCallback(() => {
    setIsPlaying(false);
    setPlayhead(0);
    lastCueSyncPlayheadRef.current = 0;
    const firstCue = (sceneState.cameraLookCues ?? [])
      .filter((c) => c.kind === 'camera')
      .sort((a, b) => a.time - b.time)[0];
    if (firstCue) {
      setModifyContext({ kind: 'cameraLookCue', cueId: firstCue.id });
    }
    if (firstCue?.cameraId) {
      activeCameraIdRef.current = firstCue.cameraId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    }
    updateStoryScene(
      (prev) => ({
        ...prev,
        timelineZoom: 1,
        timelineVisibleTracks: {
          ...(prev.timelineVisibleTracks ?? {}),
          camLook: true,
        },
        ...(firstCue?.cameraId ? { activeCameraId: firstCue.cameraId } : {}),
      }),
      false
    );
  }, [sceneState.cameraLookCues, updateStoryScene]);

  const [stageSenseTargets, setStageSenseTargets] = useState<StageSenseScannedTarget[]>([]);

  useEffect(() => {
    setLatestStageSenseSnapshot(stageSenseTargets);
  }, [stageSenseTargets]);

  const handleAndActionStoryboard = useCallback(() => {
    const shots = sceneState.storyboardDraft?.shots ?? [];
    if (shots.length === 0) return;
    setIsPreviewingStoryboardShot(false);
    setViewportPreviewSource('main');
    updateStoryScene(
      (prev) => {
        // Auto-promote any World Scatter / World Entity referenced by name in storyboard shots
        // so Board AI shots can pick up, throw, sit on, or step over scanned Stage Sense objects.
        let workingScene = prev;
        if (stageSenseTargets.length > 0) {
          const existingPropNames = new Set(
            prev.items
              .filter((i) => i.kind === 'object')
              .map((i) => i.name.trim().toLowerCase())
          );
          const promotedItems: StorySceneItem[] = [];
          const nextOverrides: Record<string, StoryStageSenseOverride> = {
            ...(prev.stageSense?.overrides ?? {}),
          };
          const promotedTargetIds = new Set<string>();

          for (const shot of shots) {
            const refName = shot.targetPropName?.trim();
            if (!refName) continue;
            if (existingPropNames.has(refName.toLowerCase())) continue;
            const matched = findStageSenseTargetByName(refName, stageSenseTargets);
            if (
              !matched ||
              matched.sourceKind === 'sceneItem' ||
              matched.sourceKind === 'worldTerrainCliff' ||
              promotedTargetIds.has(matched.id)
            ) {
              continue;
            }
            promotedTargetIds.add(matched.id);
            existingPropNames.add(matched.name.trim().toLowerCase());
            const newId = `prop_${uid()}`;
            const promoted = buildPromotedSceneItemFromStageSense(matched, newId);
            promotedItems.push(promoted);
            nextOverrides[matched.id] = {
              ...(nextOverrides[matched.id] ?? {}),
              disabled: true,
            };
            nextOverrides[`ss_item_${newId}`] = {
              ...(nextOverrides[matched.id] ?? {}),
              disabled: false,
              tags: [...matched.tags],
              physicsReady: matched.physicsReady,
            };
          }

          if (promotedItems.length > 0) {
            workingScene = {
              ...prev,
              items: [...prev.items, ...promotedItems],
              stageSense: {
                ...DEFAULT_STAGE_SENSE_CONFIG,
                ...(prev.stageSense ?? {}),
                overrides: nextOverrides,
              },
            };
          }
        }

        const compiled = compileStoryboardToScene(shots, workingScene, {
          measureItemBounds: (id) =>
            viewportActionsRef.current?.measureItemBounds(id) ?? null,
          sampleGroundY: (x, z, excludePropId) =>
            viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
          coreMotionBindings: currentProject?.coreMotionBindings,
          customMotionLibrary: currentProject?.customMotionLibrary,
        }).nextScene;
        return {
          ...compiled,
          timelineZoom: 1,
          timelineVisibleTracks: {
            ...(compiled.timelineVisibleTracks ?? {}),
            camLook: true,
          },
        };
      },
      { label: 'AND ACTION! (Compile Storyboard)' }
    );
    setPlayhead(0);
    setIsPlaying(true);
  }, [
    sceneState.storyboardDraft,
    stageSenseTargets,
    updateStoryScene,
    currentProject?.coreMotionBindings,
    currentProject?.customMotionLibrary,
  ]);

  const handleAddStoryboardShotToTimeline = useCallback(
    (shotId: string) => {
      const shots = sceneState.storyboardDraft?.shots ?? [];
      if (shots.length === 0) return;
      setIsPreviewingStoryboardShot(false);
      setViewportPreviewSource('main');
      let startNorm = 0;
      updateStoryScene(
        (prev) => {
          const res = bakeSingleStoryboardShotToScene(shotId, shots, prev, {
            measureItemBounds: (id) =>
              viewportActionsRef.current?.measureItemBounds(id) ?? null,
            sampleGroundY: (x, z, excludePropId) =>
              viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
          });
          startNorm = res.shotStartNorm;
          return res.nextScene;
        },
        { label: 'Add Shot to Timeline' }
      );
      setPlayhead(startNorm);
    },
    [sceneState.storyboardDraft, updateStoryScene]
  );
  const [headPuppet, setHeadPuppet] = useState<HeadPuppetSettings>({
    mode: 'off',
    smoothing: 0.16,
    range: 1.0,
    lockTilt: false,
    lockTurn: false,
  });
  const [liveFaceCamOpen, setLiveFaceCamOpen] = useState(false);
  const [liveFaceTuning, setLiveFaceTuning] = useState<LiveFaceRigTuning>(() =>
    loadLiveFaceRigTuning()
  );
  const [liveFaceCalibration, setLiveFaceCalibration] =
    useState<LiveFaceCalibrationProfile | null>(() => loadLiveFaceCalibration());
  const [liveFaceRecenterNonce, setLiveFaceRecenterNonce] = useState(0);
  const [lastLiveFaceTake, setLastLiveFaceTake] = useState<{
    charId: string;
    charName: string;
    startTimeNorm: number;
    frameCount: number;
    hasVoice: boolean;
  } | null>(null);
  const liveFaceCaptureRef = useRef<LiveFaceCaptureFrame | null>(null);
  const [previewTeethOpenCharId, setPreviewTeethOpenCharId] = useState<string | null>(null);
  const [jawCalibrationPreview, setJawCalibrationPreview] =
    useState<JawCalibrationPreviewState | null>(null);

  useEffect(() => {
    saveLiveFaceRigTuning(liveFaceTuning);
  }, [liveFaceTuning]);

  useEffect(() => {
    saveLiveFaceCalibration(liveFaceCalibration);
  }, [liveFaceCalibration]);

  useEffect(() => {
    if (leftTab === 'animate' && animateSubTab === 'face') {
      setActiveViewAngle('H');
      const raf = requestAnimationFrame(() => {
        viewportActionsRef.current?.snapViewAngle('H');
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [leftTab, animateSubTab]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const first = sceneState.items[0]?.id;
    return first ? [first] : [];
  });
  const [modifyContext, setModifyContext] = useState<StoryModifyContext>(() => {
    const first = sceneState.items[0]?.id;
    return first ? { kind: 'sceneItem', itemId: first } : null;
  });

  // Stop animation preview automatically when leaving the animation asset inspector
  useEffect(() => {
    const isAnimAsset =
      modifyContext?.kind === 'asset' && modifyContext.asset.kind === 'animation';
    if (!isAnimAsset) {
      setStoryAnimPreview((prev) => (prev ? null : prev));
    }
  }, [modifyContext]);

  const [transformTool, setTransformTool] = useState<StoryTransformTool>('select');
  const [panMode, setPanMode] = useState(false);
  const [viewLocked, setViewLocked] = useState(false);
  const [activeViewAngle, setActiveViewAngle] = useState<StoryViewAngle | null>(null);
  const [viewportStats, setViewportStats] = useState<StoryViewportStats>({
    totalTriangles: 0,
    selectedTriangles: 0,
    vramMb: 0,
    cpuPct: 0,
  });

  const handleUpdateStageSense = useCallback(
    (patch: Partial<StoryStageSenseConfig>) => {
      updateStoryScene((prev) => ({
        ...prev,
        stageSense: {
          ...DEFAULT_STAGE_SENSE_CONFIG,
          ...(prev.stageSense ?? {}),
          ...patch,
          overrides: {
            ...(prev.stageSense?.overrides ?? {}),
            ...(patch.overrides ?? {}),
          },
        },
      }));
    },
    [updateStoryScene]
  );

  const handleUpdateStageSenseOverride = useCallback(
    (targetId: string, patch: Partial<StoryStageSenseOverride>) => {
      updateStoryScene(
        (prev) => {
          const base = {
            ...DEFAULT_STAGE_SENSE_CONFIG,
            ...(prev.stageSense ?? {}),
          };
          const prevOverride = base.overrides?.[targetId] ?? {};
          return {
            ...prev,
            stageSense: {
              ...base,
              overrides: {
                ...(base.overrides ?? {}),
                [targetId]: {
                  ...prevOverride,
                  ...patch,
                },
              },
            },
          };
        },
        { label: 'Update Stage Sense Object' }
      );
    },
    [updateStoryScene]
  );

  const handleResetStageSenseOverride = useCallback(
    (targetId: string) => {
      updateStoryScene(
        (prev) => {
          const base = {
            ...DEFAULT_STAGE_SENSE_CONFIG,
            ...(prev.stageSense ?? {}),
          };
          const nextOverrides = { ...(base.overrides ?? {}) };
          delete nextOverrides[targetId];
          return {
            ...prev,
            stageSense: {
              ...base,
              overrides: nextOverrides,
            },
          };
        },
        { label: 'Reset Stage Sense Object' }
      );
    },
    [updateStoryScene]
  );

  const handlePromoteStageSenseTarget = useCallback(
    (target: StageSenseScannedTarget) => {
      if (target.sourceKind === 'sceneItem') {
        setSelectedIds([target.sourceId]);
        setModifyContext({ kind: 'sceneItem', itemId: target.sourceId });
        return;
      }
      if (target.sourceKind === 'worldTerrainCliff') return;

      const newId = `prop_${uid()}`;
      const newItem = buildPromotedSceneItemFromStageSense(target, newId);

      updateStoryScene(
        (prev) => {
          const baseSense = {
            ...DEFAULT_STAGE_SENSE_CONFIG,
            ...(prev.stageSense ?? {}),
          };
          const prevOverride = baseSense.overrides?.[target.id];
          const nextOverrides: Record<string, StoryStageSenseOverride> = {
            ...(baseSense.overrides ?? {}),
            [target.id]: {
              ...(prevOverride ?? {}),
              disabled: true,
            },
            [`ss_item_${newId}`]: {
              ...(prevOverride ?? {}),
              disabled: false,
              tags: [...target.tags],
              physicsReady: target.physicsReady,
            },
          };
          return {
            ...prev,
            items: [...prev.items, newItem],
            stageSense: {
              ...baseSense,
              overrides: nextOverrides,
            },
          };
        },
        { label: `Promote ${target.name} to Scene Prop` }
      );
      setSelectedIds([newId]);
      setModifyContext({ kind: 'sceneItem', itemId: newId });
    },
    [updateStoryScene]
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [seamLoopWindow, setSeamLoopWindow] = useState<StorySeamLoopWindow | null>(null);
  const seamLoopWindowRef = useRef<StorySeamLoopWindow | null>(null);
  seamLoopWindowRef.current = seamLoopWindow;
  const [activeViewportFov, setActiveViewportFov] = useState(45);
  const [cameraPoseDirty, setCameraPoseDirty] = useState(false);
  const [switchLiveOnAdd, setSwitchLiveOnAdd] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('story_switch_live_on_add') === '1';
    } catch {
      return false;
    }
  });
  const handleToggleSwitchLiveOnAdd = useCallback(() => {
    setSwitchLiveOnAdd((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('story_switch_live_on_add', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Live Puppet Record state
  const [isRecording, setIsRecording] = useState(false);
  const [recordCountdown, setRecordCountdown] = useState<number | null>(null);
  const [useCountdown, setUseCountdown] = useState(true);

  // One-click Fullscreen Preview ("Play Show")
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  // Live Main-Viewport Designer Preview (Walk/Run, Action, Gesture Designers)
  const [designerPreview, setDesignerPreview] = useState<StoryDesignerPreviewConfig | null>(null);
  const [designerSlowMo, setDesignerSlowMo] = useState<number>(1);
  const [designerSoloStage, setDesignerSoloStage] = useState<boolean>(false);
  const [designerStageActive, setDesignerStageActive] = useState<boolean>(true);

  useEffect(() => {
    const isDesignerContext =
      modifyContext?.kind === 'motionPreset' ||
      modifyContext?.kind === 'actionDesigner' ||
      modifyContext?.kind === 'gestureDesigner';
    if (isDesignerContext) {
      setDesignerStageActive(true);
    } else {
      setDesignerPreview((prev) => (prev ? null : prev));
    }
  }, [modifyContext?.kind]);

  useEffect(() => {
    if (isPreviewMode) {
      setDesignerPreview((prev) => (prev ? null : prev));
    }
  }, [isPreviewMode]);

  // Motion chain & speech preview live playback state
  const [isPlayingChain, setIsPlayingChain] = useState(false);

  useEffect(() => {
    if (isPlaying || isPlayingChain) {
      setSpringBoneDrawMode(false);
    }
  }, [isPlaying, isPlayingChain]);
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [speakingTargetId, setSpeakingTargetId] = useState<string | null>(null);
  const [speakingMouth, setSpeakingMouth] = useState<Partial<MouthShape> | null>(null);
  const [speakingMeta, setSpeakingMeta] = useState<{
    energy: number;
    headPitchMod: number;
    headYawMod: number;
    headRollMod: number;
    browRaiseMod: number;
  } | null>(null);

  const draggingAssetRef = useRef<StoryAssetPreviewTarget | null>(null);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const triggeredAudioThisLoopRef = useRef<Set<string>>(new Set());
  const speechAudioRef = useRef<AudioBufferSourceNode | null>(null);
  const speechTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const playheadRef = useRef(0);
  playheadRef.current = playhead;

  // Register contextual Story Director AI bridge
  useRegisterStudioAiBridge({
    id: 'story-director',
    context: 'story',
    title: 'Story Director AI',
    subtitle: 'Turns scripts or stage notes into blocked motion layers, eye-lines, dialogue timing, and camera cuts.',
    saveLabel: 'Apply to Story Timeline',
    getSnapshot: () => ({
      durationSec: sceneState.duration,
      lookPresetId: sceneState.look.presetId,
      activeCameraId: sceneState.activeCameraId,
      characters: sceneState.items
        .filter((i) => i.kind === 'character')
        .map((c) => ({
          id: c.id,
          name: c.name,
          position: c.position,
          rotationDeg: c.rotationDeg,
          expressionId: c.expressionId,
          dialogueText: c.dialogueText,
          motionChainCount: (c.motionChain ?? []).length,
        })),
      objects: sceneState.items
        .filter((i) => i.kind === 'object')
        .map((o) => ({ id: o.id, name: o.name, position: o.position })),
      cameras: sceneState.cameras.map((cam) => ({
        id: cam.id,
        name: cam.name,
        position: cam.position,
      })),
    }),
    applyResult: (rawData, options) => {
      const { nextScene, summary } = sanitizeAndApplyStoryDirectorResult(sceneState, rawData, {
        modifyExisting: options?.modifyExisting ?? true,
      });
      updateStoryScene(() => nextScene, { label: 'AI Direct Scene' });
      return summary;
    },
  });

  const activeCharacter = useMemo(() => {
    const primaryId = selectedIds[0];
    if (primaryId) {
      const exact = sceneState.items.find(
        (i) => i.id === primaryId && i.kind === 'character'
      );
      if (exact) return exact;
      const prop = sceneState.items.find((i) => i.id === primaryId);
      if (prop?.parentItemId) {
        const parent = sceneState.items.find(
          (i) => i.id === prop.parentItemId && i.kind === 'character'
        );
        if (parent) return parent;
      }
    }
    return sceneState.items.find((i) => i.kind === 'character') ?? null;
  }, [selectedIds, sceneState.items]);

  const setActiveStoryActorTarget = store.setActiveStoryActorTarget;
  useEffect(() => {
    setActiveStoryActorTarget(activeCharacter?.actorTarget ?? null);
  }, [activeCharacter?.actorTarget, setActiveStoryActorTarget]);

  const selectedCharacterName = useMemo(() => {
    const selectedChar = sceneState.items.find(
      (i) => selectedIds.includes(i.id) && i.kind === 'character'
    );
    if (selectedChar) return selectedChar.name;
    const primaryItem = selectedIds[0]
      ? sceneState.items.find((i) => i.id === selectedIds[0])
      : null;
    if (primaryItem?.parentItemId) {
      const parentChar = sceneState.items.find(
        (i) => i.id === primaryItem.parentItemId && i.kind === 'character'
      );
      if (parentChar) return parentChar.name;
    }
    return 'None';
  }, [selectedIds, sceneState.items]);

  useEffect(() => {
    const validIds = new Set([
      ...sceneState.items.map((i) => i.id),
      ...sceneState.lights.map((l) => l.id),
      ...sceneState.cameras.map((c) => c.id),
    ]);
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length !== prev.length ? next : prev;
    });
  }, [currentProject?.id, sceneState.items, sceneState.lights, sceneState.cameras]);

  useEffect(() => {
    if (sceneState.activeCameraId === 'studio') {
      setActiveViewportFov(45);
    } else {
      const cam = sceneState.cameras.find((c) => c.id === sceneState.activeCameraId);
      if (cam) setActiveViewportFov(cam.fov);
    }
  }, [sceneState.activeCameraId, sceneState.cameras]);

  // Esc exits Play Show fullscreen preview cleanly
  useEffect(() => {
    if (!isPreviewMode) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsPreviewMode(false);
        setIsPlaying(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPreviewMode]);

  const handleStoryUndo = useCallback(() => {
    if (!store.canUndo) return;
    viewportActionsRef.current?.clearCameraPoseOverride();
    setCameraPoseDirty(false);
    store.undo();
  }, [store]);

  const handleStoryRedo = useCallback(() => {
    if (!store.canRedo) return;
    viewportActionsRef.current?.clearCameraPoseOverride();
    setCameraPoseDirty(false);
    store.redo();
  }, [store]);

  const storyUndoStateRef = useRef({
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    handleStoryUndo,
    handleStoryRedo,
  });
  storyUndoStateRef.current = {
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    handleStoryUndo,
    handleStoryRedo,
  };

  // Global Story section keyboard Undo / Redo shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || !(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          const inputType = (target as HTMLInputElement).type;
          if (
            tag !== 'INPUT' ||
            (inputType !== 'range' &&
              inputType !== 'checkbox' &&
              inputType !== 'button' &&
              inputType !== 'color')
          ) {
            return;
          }
        }
      }
      const cur = storyUndoStateRef.current;
      const key = ev.key.toLowerCase();
      if (key === 'z') {
        if (ev.shiftKey) {
          if (cur.canRedo) {
            ev.preventDefault();
            cur.handleStoryRedo();
          }
        } else if (cur.canUndo) {
          ev.preventDefault();
          cur.handleStoryUndo();
        }
      } else if (key === 'y') {
        if (cur.canRedo) {
          ev.preventDefault();
          cur.handleStoryRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const stopSpeechPreview = useCallback(() => {
    if (speechTimerRef.current !== null) {
      window.clearInterval(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    if (speechAudioRef.current) {
      try {
        speechAudioRef.current.stop();
      } catch {
        // ignore
      }
      speechAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeakingPreview(false);
    setSpeakingTargetId(null);
    setSpeakingMouth(null);
    setSpeakingMeta(null);
  }, []);

  useEffect(
    () => () => {
      stopSpeechPreview();
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
    },
    [stopSpeechPreview]
  );

  const stopAllSceneAudio = useCallback(() => {
    for (const node of activeAudioNodesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    activeAudioNodesRef.current = [];
    triggeredAudioThisLoopRef.current.clear();
  }, []);

  const handleApplyLookPreset = useCallback(
    (presetId: string, recordUndo = true) => {
      const preset = STORY_LOOK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const rad = ((preset.patch.sunAngleDeg ?? 42) * Math.PI) / 180;
      const keyPos: [number, number, number] = [
        Number((Math.cos(rad) * 8).toFixed(2)),
        8.5,
        Number((Math.sin(rad) * 8).toFixed(2)),
      ];
      const bd = preset.patch.backdropId
        ? STORY_BACKDROPS.find((b) => b.id === preset.patch.backdropId)
        : undefined;
      updateStoryScene(
        (prev) => {
          const nextWorldImported = bd ? Boolean(bd.worldImported) : prev.worldImported;
          const nextItems = regroundStoryItemsForWorldToggle(
            prev.items,
            prev.worldImported,
            nextWorldImported,
            currentLevel
          );
          const nextCameras = shiftStoryCamerasForWorldToggle(
            prev.cameras,
            prev.worldImported,
            nextWorldImported,
            currentLevel
          );
          const matchedCinema = STORY_CINEMA_PRESETS.find((c) => c.id === preset.id);
          return {
            ...prev,
            worldImported: nextWorldImported,
            items: nextItems,
            cameras: nextCameras,
            look: {
              ...prev.look,
              ...preset.patch,
              presetId: preset.id,
              ...(matchedCinema ? { cinema: { ...matchedCinema.cinema } } : {}),
            },
            lights: prev.lights.map((l, idx) =>
              idx === 0 || l.id === 'light_key_sun' || l.id === 'key_light'
                ? {
                    ...l,
                    color: preset.keyColor,
                    intensity: preset.keyIntensity,
                    position: keyPos,
                  }
                : l
            ),
          };
        },
        recordUndo ? { label: `Apply Look: ${preset.label}` } : false
      );
    },
    [currentLevel, updateStoryScene]
  );

  const handleApplyCinemaPreset = useCallback(
    (presetId: StoryCinemaPresetId) => {
      const def = STORY_CINEMA_PRESETS.find((p) => p.id === presetId);
      if (!def) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          look: {
            ...prev.look,
            ...(def.lookExtras ?? {}),
            cinema: { ...def.cinema },
          },
        }),
        { label: `Cinema Look: ${def.label}` }
      );
    },
    [updateStoryScene]
  );

  // Phase 4: Offline Single-Frame Still Preview & Deterministic Cinema Video Export
  const [renderExportSettings, setRenderExportSettings] = useState<StoryRenderExportSettings>(
    () => createDefaultStoryRenderExport(),
  );
  const [stillPreview, setStillPreview] = useState<StoryStillPreviewResult | null>(null);
  const [isRenderingStill, setIsRenderingStill] = useState(false);
  const [renderProgress, setRenderProgress] = useState<StoryRenderProgress | null>(null);
  const [renderResult, setRenderResult] = useState<StoryRenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const cancelVideoRenderRef = useRef(false);
  const renderResultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    renderResultUrlRef.current = renderResult?.url ?? null;
  }, [renderResult]);

  useEffect(() => {
    return () => {
      cancelVideoRenderRef.current = true;
      if (renderResultUrlRef.current) {
        URL.revokeObjectURL(renderResultUrlRef.current);
      }
    };
  }, []);

  const handleUpdateRenderExportSettings = useCallback(
    (patch: Partial<StoryRenderExportSettings>) => {
      setRenderExportSettings((prev) => ({ ...prev, ...patch }));
      setRenderError(null);
    },
    [],
  );

  const handleClearRenderResult = useCallback(() => {
    setRenderResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handlePreviewStill = useCallback(async () => {
    const actions = viewportActionsRef.current;
    if (!actions || isRenderingStill || renderProgress) return;
    setIsPlaying(false);
    setRenderError(null);
    setIsRenderingStill(true);
    try {
      const result = await actions.renderCinemaStill(renderExportSettings, playheadRef.current);
      if (!result) {
        setRenderError('Viewport is still warming up. Please try again in a moment.');
        return;
      }
      setStillPreview(result);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Failed to render still preview.');
    } finally {
      setIsRenderingStill(false);
    }
  }, [isRenderingStill, renderExportSettings, renderProgress]);

  const handleCancelVideoRender = useCallback(() => {
    cancelVideoRenderRef.current = true;
  }, []);

  const handleStartVideoRender = useCallback(async () => {
    const actions = viewportActionsRef.current;
    if (!actions || isRenderingStill || renderProgress) return;

    setIsPlaying(false);
    setRenderError(null);
    cancelVideoRenderRef.current = false;

    const settings = renderExportSettings;
    const savedPlayhead = playheadRef.current;
    const clipDuration = Math.max(0.25, sceneState.duration || 5);
    const range = resolveExportRange(settings, clipDuration);
    const fps = settings.fps;
    const totalFrames = Math.max(1, Math.round(range.durationSec * fps));
    const dtSec = 1 / fps;
    const shutterSpanNorm = (dtSec * 0.5) / clipDuration;
    const startedAt = performance.now();

    const session = actions.beginOfflineRenderSession(settings);
    if (!session) {
      setRenderError('Viewport is busy or not ready yet. Please try again in a moment.');
      return;
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = session.width;
    exportCanvas.height = session.height;

    const baseTitle = sceneState.activeCameraId && sceneState.activeCameraId !== 'studio'
      ? sceneState.cameras.find((c) => c.id === sceneState.activeCameraId)?.name ?? 'story-movie'
      : 'story-movie';

    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;

    setRenderProgress({
      phase: 'preparing',
      currentFrame: 0,
      totalFrames,
      percent: 1,
      elapsedSec: 0,
      etaSec: 0,
      width: session.width,
      height: session.height,
    });

    try {
      if (settings.format === 'pngZip') {
        const zip = new JSZip();
        const folder = zip.folder('frames') ?? zip;
        const padLen = Math.max(4, String(totalFrames).length);

        for (let i = 0; i < totalFrames; i++) {
          if (cancelVideoRenderRef.current) break;
          const tSec = range.startSec + i * dtSec;
          const tNorm = Math.max(0, Math.min(1, tSec / clipDuration));

          await session.renderFrame({
            playheadNorm: tNorm,
            targetCanvas: exportCanvas,
            durationSec: clipDuration,
            dtSec,
            samples: settings.motionBlurSamples,
            shutterSpanNorm,
            warmupFrames: i === 0 ? 2 : 0,
            allowCameraBreath: true,
          });

          const blob = await new Promise<Blob | null>((resolve) =>
            exportCanvas.toBlob(resolve, 'image/png'),
          );
          if (blob) {
            folder.file(`frame_${String(i + 1).padStart(padLen, '0')}.png`, blob);
          }

          const elapsedSec = (performance.now() - startedAt) / 1000;
          const avgPerFrame = elapsedSec / (i + 1);
          const etaSec = Math.max(0, avgPerFrame * (totalFrames - (i + 1)));
          setRenderProgress({
            phase: 'rendering',
            currentFrame: i + 1,
            totalFrames,
            percent: ((i + 1) / totalFrames) * 90,
            elapsedSec,
            etaSec,
            width: session.width,
            height: session.height,
          });
          setPlayhead(tNorm);
        }

        if (cancelVideoRenderRef.current) return;

        setRenderProgress({
          phase: 'zipping',
          currentFrame: totalFrames,
          totalFrames,
          percent: 94,
          elapsedSec: (performance.now() - startedAt) / 1000,
          etaSec: 0,
          width: session.width,
          height: session.height,
        });

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(zipBlob);
        const filename = buildStoryExportFilename(baseTitle, 'zip');
        setRenderResult((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            url,
            filename,
            format: 'pngZip',
            mimeType: 'application/zip',
            width: session.width,
            height: session.height,
            fps,
            frameCount: totalFrames,
            durationSec: range.durationSec,
            sizeBytes: zipBlob.size,
            elapsedSec: (performance.now() - startedAt) / 1000,
          };
        });
        downloadBlobUrl(url, filename);
      } else {
        const mimeInfo = pickSupportedVideoMime(settings.format);
        const bitrate = getVideoBitrate(settings.quality);

        // Zero-frame-drop captureStream(0) + manual requestFrame() per rendered frame
        stream = exportCanvas.captureStream(0);
        const videoTrack = stream.getVideoTracks()[0] as MediaStreamTrack & {
          requestFrame?: () => void;
        };
        const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';
        if (!supportsManualFrame) {
          stream.getTracks().forEach((t) => t.stop());
          stream = exportCanvas.captureStream(fps);
        }

        const chunks: Blob[] = [];
        try {
          recorder = new MediaRecorder(stream, {
            mimeType: mimeInfo.mimeType,
            videoBitsPerSecond: bitrate,
          });
        } catch {
          recorder = new MediaRecorder(stream);
        }

        const stoppedPromise = new Promise<void>((resolve) => {
          if (!recorder) return resolve();
          recorder.onstop = () => resolve();
        });

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.start(Math.max(100, Math.round(1000 / Math.max(1, fps))));

        for (let i = 0; i < totalFrames; i++) {
          if (cancelVideoRenderRef.current) break;
          const tSec = range.startSec + i * dtSec;
          const tNorm = Math.max(0, Math.min(1, tSec / clipDuration));

          await session.renderFrame({
            playheadNorm: tNorm,
            targetCanvas: exportCanvas,
            durationSec: clipDuration,
            dtSec,
            samples: settings.motionBlurSamples,
            shutterSpanNorm,
            warmupFrames: i === 0 ? 2 : 0,
            allowCameraBreath: true,
          });

          if (supportsManualFrame) {
            videoTrack.requestFrame?.();
            // Brief yield so the encoder consumes each frame cleanly without dropping
            await new Promise<void>((resolve) => setTimeout(resolve, Math.round(1000 / fps)));
          } else {
            await new Promise<void>((resolve) => setTimeout(resolve, Math.round(1000 / fps)));
          }

          const elapsedSec = (performance.now() - startedAt) / 1000;
          const avgPerFrame = elapsedSec / (i + 1);
          const etaSec = Math.max(0, avgPerFrame * (totalFrames - (i + 1)));
          setRenderProgress({
            phase: 'rendering',
            currentFrame: i + 1,
            totalFrames,
            percent: ((i + 1) / totalFrames) * 95,
            elapsedSec,
            etaSec,
            width: session.width,
            height: session.height,
          });
          setPlayhead(tNorm);
        }

        setRenderProgress({
          phase: 'encoding',
          currentFrame: totalFrames,
          totalFrames,
          percent: 98,
          elapsedSec: (performance.now() - startedAt) / 1000,
          etaSec: 0,
          width: session.width,
          height: session.height,
        });

        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        await stoppedPromise;

        if (cancelVideoRenderRef.current) return;

        const outMime = recorder.mimeType || mimeInfo.mimeType;
        const blob = new Blob(chunks, { type: outMime });
        const url = URL.createObjectURL(blob);
        const filename = buildStoryExportFilename(baseTitle, mimeInfo.extension);
        setRenderResult((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            url,
            filename,
            format: mimeInfo.extension,
            mimeType: outMime,
            width: session.width,
            height: session.height,
            fps,
            frameCount: totalFrames,
            durationSec: range.durationSec,
            sizeBytes: blob.size,
            elapsedSec: (performance.now() - startedAt) / 1000,
            usedFallbackMime: mimeInfo.usedFallback,
          };
        });
        downloadBlobUrl(url, filename);
      }
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stream?.getTracks().forEach((t) => t.stop());
      session.dispose();
      setPlayhead(savedPlayhead);
      setRenderProgress(null);
      cancelVideoRenderRef.current = false;
    }
  }, [
    isRenderingStill,
    renderExportSettings,
    renderProgress,
    sceneState.activeCameraId,
    sceneState.cameras,
    sceneState.duration,
  ]);

  const sceneStateRef = useRef(sceneState);
  sceneStateRef.current = sceneState;
  const activeCameraIdRef = useRef(sceneState.activeCameraId);
  activeCameraIdRef.current = sceneState.activeCameraId;
  const lastCueSyncPlayheadRef = useRef(playhead);

  const handleSelectActiveCamera = useCallback(
    (camId: string) => {
      setActiveViewAngle(null);
      lastCueSyncPlayheadRef.current = playheadRef.current;
      activeCameraIdRef.current = camId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
      updateStoryScene(
        (prev) => (prev.activeCameraId === camId ? prev : { ...prev, activeCameraId: camId }),
        false
      );
    },
    [updateStoryScene]
  );

  // Timeline playback loop + multi-track audio triggers + Camera/Look Cues
  useEffect(() => {
    if (!isPlaying) {
      stopAllSceneAudio();
      return;
    }
    setJawCalibrationPreview(null);

    let active = true;
    let rafId = 0;
    let lastTs = performance.now();
    let curNorm = playheadRef.current;

    const triggerAudioItem = async (item: StorySceneItem) => {
      if (!item.audioClipId || !item.visible) return;
      const res = await AudioEngine.getClipBuffer(item.audioClipId);
      if (!active || !res.buffer) return;
      const ctx = AudioEngine.getContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = clampNum(item.volume, 0, 1);
      src.buffer = res.buffer;
      src.connect(gain);
      gain.connect(ctx.destination);

      const trimStart = clampNum(item.clipTrimStart ?? 0, 0, 0.85);
      const offsetSec = trimStart * res.buffer.duration;
      const playDurSec = Math.max(0.05, item.clipDuration * sceneState.duration);
      src.loop = Boolean(item.loop);
      if (src.loop) {
        src.start(0, offsetSec);
      } else {
        const remaining = Math.max(0.05, res.buffer.duration - offsetSec);
        src.start(0, offsetSec, Math.min(playDurSec, remaining));
      }
      activeAudioNodesRef.current.push(src);
    };

    const triggerSpeechClipAudio = async (
      clip: StorySpeechTrackClip,
      initialOffsetSec = 0
    ) => {
      if (!clip.audioClipId || clip.muted) return;
      const res = await AudioEngine.getClipBuffer(clip.audioClipId);
      if (!active || !res.buffer) return;
      const ctx = AudioEngine.getContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const offset = clampNum(initialOffsetSec, 0, Math.max(0, res.buffer.duration - 0.02));
      const remaining = Math.max(0.04, Math.min(clip.durationSec - offset, res.buffer.duration - offset));
      if (remaining <= 0.03) return;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = clampNum(clip.volume ?? 1, 0, 1);
      src.buffer = res.buffer;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0, offset, remaining);
      activeAudioNodesRef.current.push(src);
    };

    // If starting playback mid-way through any speech clip, start its audio at the exact playhead offset
    const startTimeSec = curNorm * Math.max(0.5, sceneState.duration);
    for (const item of sceneState.items) {
      if (!item.visible || item.kind !== 'character' || !item.speechClips?.length) continue;
      for (const sc of item.speechClips) {
        if (!sc.audioClipId || sc.muted) continue;
        const scStartSec = clampNum(sc.startTimeNorm, 0, 0.99) * Math.max(0.5, sceneState.duration);
        const scEndSec = scStartSec + Math.max(0.25, sc.durationSec);
        if (startTimeSec >= scStartSec && startTimeSec < scEndSec - 0.04) {
          const speechKey = `speechClip:${item.id}:${sc.id}`;
          triggeredAudioThisLoopRef.current.add(speechKey);
          void triggerSpeechClipAudio(sc, startTimeSec - scStartSec);
        }
      }
    }

    let smoothedDt = 1 / 60;
    let hasFirstTick = false;
    const step = (now: number) => {
      if (!active) return;
      if (!hasFirstTick) {
        hasFirstTick = true;
        lastTs = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const rawDt = Math.max(0.001, (now - lastTs) / 1000);
      lastTs = now;
      // Gently damp sudden frame hitches (e.g. shader compile / GC pause) while staying frame-accurate
      const clampedDt = Math.min(0.045, rawDt);
      smoothedDt = rawDt > 0.05 ? smoothedDt * 0.65 + clampedDt * 0.35 : clampedDt;
      const dt = smoothedDt;
      const dur = Math.max(0.5, sceneState.duration);
      const prevNorm = curNorm;
      const activeSeam = !isRecording ? seamLoopWindowRef.current : null;
      const playbackRate = activeSeam ? activeSeam.speed : 1;
      let nextNorm = curNorm + (dt * playbackRate) / dur;

      if (activeSeam) {
        if (nextNorm < activeSeam.startNorm || nextNorm >= activeSeam.endNorm) {
          nextNorm = activeSeam.startNorm;
        }
      } else if (nextNorm >= 1) {
        if (sceneState.loop && !isRecording) {
          nextNorm = nextNorm % 1;
          stopAllSceneAudio();
          triggeredAudioThisLoopRef.current.clear();
        } else {
          nextNorm = 1;
          curNorm = 1;
          setPlayhead(1);
          setIsPlaying(false);
          if (isRecording) setIsRecording(false);
          return;
        }
      }

      // Trigger Audio Clips & Character Speech Audio Clips (muted during slow-mo Seam Loop inspection)
      for (const item of activeSeam ? [] : sceneState.items) {
        if (!item.visible) continue;
        if (item.kind === 'audio' && item.audioClipId) {
          const already = triggeredAudioThisLoopRef.current.has(item.id);
          const crossedStart =
            (prevNorm <= item.clipStart && nextNorm >= item.clipStart) ||
            (nextNorm < prevNorm && item.clipStart <= nextNorm);
          if (!already && crossedStart) {
            triggeredAudioThisLoopRef.current.add(item.id);
            void triggerAudioItem(item);
          }
        } else if (item.kind === 'character') {
          if (item.speechClips && item.speechClips.length > 0) {
            for (const sc of item.speechClips) {
              if (!sc.audioClipId || sc.muted) continue;
              const speechKey = `speechClip:${item.id}:${sc.id}`;
              const already = triggeredAudioThisLoopRef.current.has(speechKey);
              const scStart = clampNum(sc.startTimeNorm, 0, 0.99);
              const crossedStart =
                (prevNorm <= scStart && nextNorm >= scStart) ||
                (nextNorm < prevNorm && scStart <= nextNorm);
              if (!already && crossedStart) {
                triggeredAudioThisLoopRef.current.add(speechKey);
                void triggerSpeechClipAudio(sc, 0);
              }
            }
          } else if (item.speechAudioClipId) {
            const speechKey = `speech:${item.id}`;
            const already = triggeredAudioThisLoopRef.current.has(speechKey);
            const diagStart = clampNum(item.dialogueStartNorm ?? 0.04, 0, 0.94);
            const crossedStart =
              (prevNorm <= diagStart && nextNorm >= diagStart) ||
              (nextNorm < prevNorm && diagStart <= nextNorm);
            if (!already && crossedStart) {
              triggeredAudioThisLoopRef.current.add(speechKey);
              void triggerAudioItem({
                ...item,
                audioClipId: item.speechAudioClipId,
                loop: false,
                clipTrimStart: 0,
                clipDuration: item.dialogueDurationNorm ?? 0.5,
              });
            }
          }
        }
      }

      // Evaluate Camera & Look Cues (handle crossing, loop wrap, and t=0 start cleanly)
      const camCues = (sceneState.cameraLookCues ?? [])
        .filter((c) => c.kind === 'camera' && c.cameraId)
        .sort((a, b) => a.time - b.time);
      if (camCues.length > 0 && activeCameraIdRef.current !== 'studio') {
        let desiredCamId: string | null = null;
        for (const c of camCues) {
          if (c.time <= nextNorm + 0.0005) desiredCamId = c.cameraId!;
        }
        if (desiredCamId && desiredCamId !== activeCameraIdRef.current) {
          activeCameraIdRef.current = desiredCamId;
          updateStoryScene(
            (prev) =>
              prev.activeCameraId === desiredCamId ? prev : { ...prev, activeCameraId: desiredCamId! },
            false
          );
        }
      }
      for (const cue of sceneState.cameraLookCues ?? []) {
        const crossed =
          (prevNorm < cue.time && nextNorm >= cue.time) ||
          (nextNorm < prevNorm && cue.time <= nextNorm);
        if (!crossed) continue;
        if (cue.kind === 'look' && cue.lookPresetId) {
          handleApplyLookPreset(cue.lookPresetId, false);
        }
      }

      curNorm = nextNorm;
      setPlayhead(nextNorm);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stopAllSceneAudio();
    };
  }, [
    isPlaying,
    isRecording,
    sceneState.duration,
    sceneState.loop,
    sceneState.items,
    sceneState.cameraLookCues,
    stopAllSceneAudio,
    updateStoryScene,
    handleApplyLookPreset,
  ]);

  // Sync director camera cuts ONLY when scrubbing the playhead (never override manual camera switching!)
  useEffect(() => {
    const playheadMoved = Math.abs(playhead - lastCueSyncPlayheadRef.current) > 0.0005;
    if (!playheadMoved) return;
    lastCueSyncPlayheadRef.current = playhead;
    if (isPlaying || activeCameraIdRef.current === 'studio') return;
    const camCues = (sceneState.cameraLookCues ?? [])
      .filter((c) => c.kind === 'camera' && c.cameraId)
      .sort((a, b) => a.time - b.time);
    if (camCues.length === 0) return;
    let desiredCamId: string | null = null;
    for (const c of camCues) {
      if (c.time <= playhead + 0.0005) desiredCamId = c.cameraId!;
    }
    if (desiredCamId && desiredCamId !== activeCameraIdRef.current) {
      activeCameraIdRef.current = desiredCamId;
      updateStoryScene(
        (prev) =>
          prev.activeCameraId === desiredCamId ? prev : { ...prev, activeCameraId: desiredCamId! },
        false
      );
    }
  }, [playhead, isPlaying, sceneState.cameraLookCues, updateStoryScene]);

  const handleViewportSelectIds = useCallback(
    (ids: string[]) => {
      setSelectedIds(ids);
      const firstId = ids[0];
      if (!firstId) {
        setModifyContext(null);
        return;
      }
      if (sceneState.items.some((i) => i.id === firstId)) {
        setModifyContext({ kind: 'sceneItem', itemId: firstId });
      } else if (sceneState.lights.some((l) => l.id === firstId)) {
        setModifyContext({ kind: 'light', lightId: firstId });
      } else if ((sceneState.lightShafts ?? []).some((s) => s.id === firstId)) {
        setModifyContext({ kind: 'lightShaft', shaftId: firstId });
      } else if (sceneState.cameras.some((c) => c.id === firstId)) {
        setModifyContext({ kind: 'camera', cameraId: firstId });
      }
    },
    [sceneState.items, sceneState.lights, sceneState.lightShafts, sceneState.cameras]
  );

  const handleSelectAndFocus = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera', shouldFocus = false) => {
      setSelectedIds([id]);
      if (kind === 'sceneItem') setModifyContext({ kind: 'sceneItem', itemId: id });
      else if (kind === 'light') setModifyContext({ kind: 'light', lightId: id });
      else if (kind === 'lightShaft') {
        setModifyContext({ kind: 'lightShaft', shaftId: id });
        setShaftHandleMode('whole');
      } else setModifyContext({ kind: 'camera', cameraId: id });
      if (shouldFocus) {
        viewportActionsRef.current?.focusTarget(id);
      }
    },
    []
  );

  // Upserts a keyframe into a keyframe array at current playhead (used by Auto-Key & Live Puppet Record)
  const upsertKeyframeIntoList = useCallback(
    (
      keyframes: StorySceneKeyframe[],
      payload: {
        position: [number, number, number];
        rotationDeg: [number, number, number];
        scale: [number, number, number];
        puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
        handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
        expressionId?: string;
        visemeId?: string;
        faceParams?: StorySceneKeyframe['faceParams'];
        faceHeadPose?: StorySceneKeyframe['faceHeadPose'];
        limbPins?: StorySceneKeyframe['limbPins'];
      },
      kind: 'transform' | 'pose' | 'face',
      tRaw: number,
      minDelta = 0.015
    ): StorySceneKeyframe[] => {
      const t = clampNum(Math.round(tRaw * 1000) / 1000, 0, 1);
      const nearIdx = keyframes.findIndex(
        (kf) => Math.abs(kf.time - t) < minDelta && (kf.kind ?? 'transform') === kind
      );
      const existing = nearIdx >= 0 ? keyframes[nearIdx] : null;
      const mergedLimbPins =
        payload.limbPins !== undefined
          ? { ...(existing?.limbPins ?? {}), ...payload.limbPins }
          : existing?.limbPins
          ? { ...existing.limbPins }
          : undefined;
      const nextKf: StorySceneKeyframe = {
        id: existing ? existing.id : `kf_${uid()}`,
        time: t,
        kind,
        curvePreset: existing?.curvePreset,
        channelCurves: existing?.channelCurves,
        holdPose: existing?.holdPose,
        position: [...payload.position] as [number, number, number],
        rotationDeg: [...payload.rotationDeg] as [number, number, number],
        scale: [...payload.scale] as [number, number, number],
        puppetPose: payload.puppetPose ? { ...payload.puppetPose } : undefined,
        handPoses: payload.handPoses ? { ...payload.handPoses } : undefined,
        expressionId: payload.expressionId,
        visemeId: payload.visemeId,
        faceParams: payload.faceParams ? { ...payload.faceParams } : undefined,
        faceHeadPose: payload.faceHeadPose ? { ...payload.faceHeadPose } : undefined,
        ...(mergedLimbPins && Object.keys(mergedLimbPins).length > 0
          ? { limbPins: mergedLimbPins }
          : {}),
        ...(kind === 'face' && existing?.mouthShape ? { mouthShape: existing.mouthShape } : {}),
      };
      return nearIdx >= 0
        ? keyframes.map((kf, idx) => (idx === nearIdx ? nextKf : kf))
        : [...keyframes, nextKf].sort((a, b) => a.time - b.time);
    },
    []
  );

  // Backward-compatible wrapper targeting root item fields
  const upsertKeyframeAtCurrentTime = useCallback(
    (
      item: StorySceneItem,
      kind: 'transform' | 'pose' | 'face',
      tRaw: number,
      minDelta = 0.015
    ): StorySceneKeyframe[] =>
      upsertKeyframeIntoList(
        item.keyframes,
        {
          position: item.position,
          rotationDeg: item.rotationDeg,
          scale: item.scale,
          puppetPose: item.puppetPose,
          handPoses: item.handPoses,
          expressionId: item.expressionId,
          visemeId: item.visemeId,
        },
        kind,
        tRaw,
        minDelta
      ),
    [upsertKeyframeIntoList]
  );

  const handleUpdateSceneItem = useCallback(
    (id: string, patch: Partial<StorySceneItem>) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== id) return item;
            const activeLayer = getActiveTargetLayer(item);
            const isTransformEdit = Boolean(patch.position || patch.rotationDeg || patch.scale);
            const isFaceEdit =
              'faceParams' in patch ||
              'faceHeadPose' in patch ||
              'expressionId' in patch ||
              'visemeId' in patch;

            const syncFaceKeyframes = (
              kfs: StorySceneKeyframe[],
              source: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
                puppetPose?: StorySceneItem['puppetPose'];
                handPoses?: StorySceneItem['handPoses'];
                expressionId?: string;
                visemeId?: string;
                faceParams?: StorySceneItem['faceParams'];
                faceHeadPose?: StorySceneItem['faceHeadPose'];
              }
            ): StorySceneKeyframe[] => {
              const faceKfs = kfs.filter(
                (k) =>
                  k.kind === 'face' ||
                  Boolean(k.faceParams) ||
                  Boolean(k.faceHeadPose) ||
                  Boolean(k.expressionId) ||
                  Boolean(k.visemeId) ||
                  Boolean(k.mouthShape)
              );
              const delta = isRecording ? 0.018 : 0.025;
              const hasNearFaceKf = faceKfs.some((k) => Math.abs(k.time - tNow) < delta);
              const targetTime =
                !prev.autoKey && !isRecording && !hasNearFaceKf && faceKfs.length === 1
                  ? faceKfs[0].time
                  : tNow;
              if (!prev.autoKey && !isRecording && faceKfs.length === 0) {
                return kfs;
              }
              return upsertKeyframeIntoList(
                kfs,
                {
                  position: source.position,
                  rotationDeg: source.rotationDeg,
                  scale: source.scale,
                  puppetPose: source.puppetPose,
                  handPoses: source.handPoses,
                  expressionId: source.expressionId,
                  visemeId: source.visemeId,
                  faceParams: source.faceParams,
                  faceHeadPose: source.faceHeadPose,
                },
                'face',
                targetTime,
                delta
              );
            };

            if (!activeLayer.isBase && (isTransformEdit || isFaceEdit)) {
              const nonLayerPatch = { ...patch };
              delete nonLayerPatch.position;
              delete nonLayerPatch.rotationDeg;
              delete nonLayerPatch.scale;
              delete nonLayerPatch.faceParams;
              delete nonLayerPatch.faceHeadPose;
              delete nonLayerPatch.expressionId;
              delete nonLayerPatch.visemeId;

              const withMeta = { ...item, ...nonLayerPatch };
              return commitLayerPatchToItem(withMeta, activeLayer.id, (layer) => {
                let nextLayer: StoryAnimationLayer = {
                  ...layer,
                  ...('expressionId' in patch ? { expressionId: patch.expressionId } : {}),
                  ...('visemeId' in patch ? { visemeId: patch.visemeId } : {}),
                  ...('faceParams' in patch ? { faceParams: patch.faceParams } : {}),
                  ...('faceHeadPose' in patch ? { faceHeadPose: patch.faceHeadPose } : {}),
                };
                if (isTransformEdit) {
                  const baseOnlyItem: StorySceneItem = {
                    ...item,
                    animationLayers: [{ ...createDefaultBaseLayerMeta(), keyframes: [] }],
                  };
                  const baseEval = evaluateLayeredItemTransform(baseOnlyItem, tNow, prev.duration);
                  const targetPos = patch.position ?? item.position;
                  const targetRot = patch.rotationDeg ?? item.rotationDeg;
                  const targetScale = patch.scale ?? item.scale;
                  const layerPos: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetPos[0] - baseEval.position[0]).toFixed(2)),
                          Number((targetPos[1] - baseEval.position[1]).toFixed(2)),
                          Number((targetPos[2] - baseEval.position[2]).toFixed(2)),
                        ]
                      : targetPos;
                  const layerRot: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetRot[0] - baseEval.rotationDeg[0]).toFixed(1)),
                          Number((targetRot[1] - baseEval.rotationDeg[1]).toFixed(1)),
                          Number((targetRot[2] - baseEval.rotationDeg[2]).toFixed(1)),
                        ]
                      : targetRot;
                  const layerScale: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetScale[0] / Math.max(0.05, baseEval.scale[0])).toFixed(2)),
                          Number((targetScale[1] / Math.max(0.05, baseEval.scale[1])).toFixed(2)),
                          Number((targetScale[2] / Math.max(0.05, baseEval.scale[2])).toFixed(2)),
                        ]
                      : targetScale;
                  const isTransformKf = (k: { kind?: string }) => !k.kind || k.kind === 'transform';
                  const layerTransformKfs = nextLayer.keyframes.filter(isTransformKf);
                  const nextKfs =
                    prev.autoKey || isRecording || layerTransformKfs.length > 1 || layerTransformKfs.length === 0
                      ? upsertKeyframeIntoList(
                          nextLayer.keyframes,
                          {
                            position: layerPos,
                            rotationDeg: layerRot,
                            scale: layerScale,
                            puppetPose: nextLayer.puppetPose,
                            handPoses: nextLayer.handPoses,
                            expressionId: nextLayer.expressionId,
                            visemeId: nextLayer.visemeId,
                            faceParams: nextLayer.faceParams,
                            faceHeadPose: nextLayer.faceHeadPose,
                          },
                          'transform',
                          tNow,
                          isRecording ? 0.018 : 0.025
                        )
                      : nextLayer.keyframes.map((k) =>
                          isTransformKf(k)
                            ? {
                                ...k,
                                position: layerPos,
                                rotationDeg: layerRot,
                                scale: layerScale,
                              }
                            : k
                        );
                  nextLayer = { ...nextLayer, keyframes: nextKfs };
                }
                if (isFaceEdit) {
                  nextLayer = {
                    ...nextLayer,
                    keyframes: syncFaceKeyframes(nextLayer.keyframes, {
                      position: [0, 0, 0],
                      rotationDeg: [0, 0, 0],
                      scale: [1, 1, 1],
                      puppetPose: nextLayer.puppetPose,
                      handPoses: nextLayer.handPoses,
                      expressionId: nextLayer.expressionId,
                      visemeId: nextLayer.visemeId,
                      faceParams: nextLayer.faceParams,
                      faceHeadPose: nextLayer.faceHeadPose,
                    }),
                  };
                }
                return nextLayer;
              });
            }

            const updated = { ...item, ...patch };
            if (isTransformEdit) {
              const isTransformKf = (k: { kind?: string }) => !k.kind || k.kind === 'transform';
              const transformKfs = updated.keyframes.filter(isTransformKf);
              if (prev.autoKey || isRecording || transformKfs.length > 1) {
                updated.keyframes = upsertKeyframeAtCurrentTime(
                  updated,
                  'transform',
                  tNow,
                  isRecording ? 0.018 : 0.025
                );
              } else if (transformKfs.length === 1) {
                updated.keyframes = updated.keyframes.map((k) =>
                  isTransformKf(k)
                    ? {
                        ...k,
                        position: updated.position,
                        rotationDeg: updated.rotationDeg,
                        scale: updated.scale,
                      }
                    : k
                );
              } else {
                updated.keyframes = [
                  ...updated.keyframes,
                  {
                    id: `kf_${uid()}`,
                    time: 0,
                    kind: 'transform',
                    position: updated.position,
                    rotationDeg: updated.rotationDeg,
                    scale: updated.scale,
                  },
                ];
              }
            }
            if (isFaceEdit) {
              updated.keyframes = syncFaceKeyframes(updated.keyframes, updated);
            }
            return updated;
          }),
        }),
        {
          label: 'Edit Scene Item',
          coalesceKey: isRecording ? 'story:liveRecord' : `story:item:${id}`,
          coalesceWindowMs: isRecording ? 1500 : 600,
        }
      );

      // Auto-sync character-level jaw calibration, mouth fit, viseme defaults, and teeth config
      // onto the linked character asset so local character exports & reloads always include them.
      if (
        'lipSyncProfile' in patch ||
        'characterVisemeDefaults' in patch ||
        'defaultFaceParams' in patch ||
        'faceTeethConfig' in patch
      ) {
        const curItem = sceneStateRef.current.items.find(
          (it) => it.id === id && it.kind === 'character'
        );
        if (curItem) {
          const nextItem: StorySceneItem = { ...curItem, ...patch };
          const linkedAssetId = resolveLinkedCustomAssetId(
            nextItem.actorTarget,
            store.currentProject?.heroCustomAssetId,
            store.currentLevel?.entities
          );
          const linkedMeta = linkedAssetId
            ? store.customAssets.find((a) => a.id === linkedAssetId)
            : undefined;
          const mergedDefaults = mergeCharacterCalibrationIntoDefaults(
            linkedMeta?.storyDefaults,
            nextItem
          );
          saveLocalStoryCharacterDefaults(nextItem.actorTarget, mergedDefaults);
          if (linkedMeta) {
            void store.updateCustomAssetMeta({
              ...linkedMeta,
              storyDefaults: mergedDefaults,
            });
          }
        }
      }
    },
    [isRecording, store, updateStoryScene, upsertKeyframeAtCurrentTime, upsertKeyframeIntoList]
  );

  const handleUpdateLight = useCallback(
    (id: string, patch: Partial<StoryLightItem>) => {
      updateStoryScene(
        (prev) => {
          const nextLights = prev.lights.map((l) => (l.id === id ? { ...l, ...patch } : l));
          const updated = nextLights.find((l) => l.id === id);
          let nextLook = prev.look;
          if (
            updated &&
            updated.kind === 'directional' &&
            !updated.isolateToTarget &&
            (patch.position || patch.target || patch.kind === 'directional')
          ) {
            const dx = updated.position[0] - updated.target[0];
            const dy = updated.position[1] - updated.target[1];
            const dz = updated.position[2] - updated.target[2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist > 0.2) {
              const azDeg = Math.round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360);
              const elDeg = Math.round(
                Math.max(8, Math.min(85, (Math.asin(Math.max(-1, Math.min(1, dy / dist))) * 180) / Math.PI))
              );
              nextLook = {
                ...prev.look,
                sunAngleDeg: azDeg,
                sunElevationDeg: elDeg,
              };
            }
          }
          return {
            ...prev,
            look: nextLook,
            lights: nextLights,
          };
        },
        { label: 'Edit Light', coalesceKey: `story:light:${id}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateCamera = useCallback(
    (id: string, patch: Partial<StoryCameraItem>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameras: prev.cameras.map((cam) => (cam.id === id ? { ...cam, ...patch } : cam)),
        }),
        { label: 'Edit Camera', coalesceKey: `story:camera:${id}` }
      );
    },
    [updateStoryScene]
  );

  const handleToggleVisibility = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      if (kind === 'sceneItem') {
        updateStoryScene((prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === id ? { ...item, visible: !item.visible } : item
          ),
        }));
      } else if (kind === 'light') {
        updateStoryScene((prev) => ({
          ...prev,
          lights: prev.lights.map((l) =>
            l.id === id ? { ...l, visible: !l.visible } : l
          ),
        }));
      } else if (kind === 'lightShaft') {
        updateStoryScene((prev) => ({
          ...prev,
          lightShafts: (prev.lightShafts ?? []).map((s) =>
            s.id === id ? { ...s, enabled: !s.enabled } : s
          ),
        }));
      } else if (kind === 'camera') {
        updateStoryScene((prev) => ({
          ...prev,
          cameras: prev.cameras.map((c) =>
            c.id === id ? { ...c, visible: c.visible === false ? true : false } : c
          ),
        }));
      }
    },
    [updateStoryScene]
  );

  const handleToggleCameraIcons = useCallback(() => {
    updateStoryScene((prev) => ({
      ...prev,
      showCameraIcons: prev.showCameraIcons === true ? false : true,
    }));
  }, [updateStoryScene]);

  const handleToggleLightIcons = useCallback(() => {
    updateStoryScene((prev) => ({
      ...prev,
      showLightIcons: prev.showLightIcons === false ? true : false,
    }));
  }, [updateStoryScene]);

  const handleToggleLock = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      updateStoryScene((prev) => ({
        ...prev,
        items:
          kind === 'sceneItem'
            ? prev.items.map((i) => (i.id === id ? { ...i, locked: !i.locked } : i))
            : prev.items,
        lights:
          kind === 'light'
            ? prev.lights.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l))
            : prev.lights,
        lightShafts:
          kind === 'lightShaft'
            ? (prev.lightShafts ?? []).map((s) =>
                s.id === id ? { ...s, locked: !s.locked } : s
              )
            : prev.lightShafts,
        cameras:
          kind === 'camera'
            ? prev.cameras.map((c) => (c.id === id ? { ...c, locked: !c.locked } : c))
            : prev.cameras,
      }));
    },
    [updateStoryScene]
  );

  const handleDeleteSceneEntity = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      if (kind === 'lightShaft') {
        setShaftDrawState((prev) => (prev?.shaftId === id ? null : prev));
      }
      updateStoryScene(
        (prev) => ({
          ...prev,
          activeCameraId:
            kind === 'camera' && prev.activeCameraId === id ? 'studio' : prev.activeCameraId,
          cameras: kind === 'camera' ? prev.cameras.filter((c) => c.id !== id) : prev.cameras,
          lights: kind === 'light' ? prev.lights.filter((l) => l.id !== id) : prev.lights,
          lightShafts:
            kind === 'lightShaft'
              ? (prev.lightShafts ?? []).filter((s) => s.id !== id)
              : kind === 'sceneItem'
              ? (prev.lightShafts ?? []).map((s) =>
                  s.anchorItemId === id ? { ...s, anchorItemId: null } : s
                )
              : prev.lightShafts,
          look:
            kind === 'light' && prev.look.soloLightId === id
              ? { ...prev.look, soloLightId: null }
              : prev.look,
          items:
            kind === 'sceneItem'
              ? prev.items
                  .filter((i) => i.id !== id)
                  .map((i) =>
                    i.parentItemId === id
                      ? { ...i, parentItemId: null, attachJoint: undefined }
                      : i
                  )
              : prev.items,
        }),
        true
      );
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setModifyContext((prev) => {
        if (!prev) return null;
        if (prev.kind === 'sceneItem' && prev.itemId === id) return null;
        if (prev.kind === 'light' && prev.lightId === id) return null;
        if (prev.kind === 'lightShaft' && prev.shaftId === id) return null;
        if (prev.kind === 'camera' && prev.cameraId === id) return null;
        return prev;
      });
    },
    [updateStoryScene]
  );

  const handleAttachPropToParent = useCallback(
    (propId: string, parentItemId: string | null, attachJoint?: StoryAttachJoint) => {
      const targetItem = sceneState.items.find((i) => i.id === propId);
      const parentItem = parentItemId
        ? sceneState.items.find((i) => i.id === parentItemId)
        : null;
      const isFx = targetItem?.kind === 'fx';
      const resolvedJoint: StoryAttachJoint | undefined = parentItemId
        ? parentItem?.kind === 'object'
          ? 'root'
          : attachJoint ?? (isFx ? 'head' : 'rightHand')
        : undefined;
      const defaultAttachOffset: [number, number, number] = !parentItemId
        ? [0.8, 0, 0]
        : isFx && resolvedJoint === 'head'
        ? [0, 0.35, 0]
        : [0, 0, 0];
      handleUpdateSceneItem(propId, {
        parentItemId,
        attachJoint: resolvedJoint,
        position: defaultAttachOffset,
      });
    },
    [handleUpdateSceneItem, sceneState.items]
  );

  const handleAddLight = useCallback(
    (kind: 'directional' | 'point' = 'point') => {
      const hasCanonicalSun = sceneState.lights.some((l) => l.id === 'light_key_sun');
      const hasAnySun = sceneState.lights.some((l) => l.kind === 'directional');
      const isSun = kind === 'directional';
      const newId = isSun && !hasCanonicalSun ? 'light_key_sun' : `light_${uid()}`;
      const idx = sceneState.lights.length + 1;
      const newLight: StoryLightItem = isSun
        ? {
            id: newId,
            name: hasAnySun ? `Sun Light ${idx}` : 'Key Sun Light',
            kind: 'directional',
            color: '#FFF5E0',
            intensity: 1.75,
            softness: 0.45,
            castShadow: true,
            position: [6, 10, 7],
            target: [0, 0.8, 0],
            visible: true,
            locked: false,
          }
        : {
            id: newId,
            name: `Studio Light ${idx}`,
            kind: 'point',
            color: '#FFF2C8',
            intensity: 1.4,
            softness: 0.55,
            castShadow: false,
            position: [2.2, 2.8, 2.4],
            target: [0, 0.85, 0],
            visible: true,
            locked: false,
          };
      updateStoryScene(
        (prev) => ({
          ...prev,
          lights: isSun ? [newLight, ...prev.lights] : [...prev.lights, newLight],
        }),
        { label: isSun ? 'Add Key Sun Light' : 'Add Studio Light' }
      );
      setSelectedIds([newId]);
      setModifyContext({ kind: 'light', lightId: newId });
      setLeftTab('scene');
    },
    [sceneState.lights, updateStoryScene]
  );

  const handleUpdateStudioCamera = useCallback(
    (pose: { position: [number, number, number]; target: [number, number, number]; fov: number }) => {
      updateStoryScene((prev) => {
        const cur = prev.studioCamera;
        if (
          cur &&
          cur.position[0] === pose.position[0] &&
          cur.position[1] === pose.position[1] &&
          cur.position[2] === pose.position[2] &&
          cur.target[0] === pose.target[0] &&
          cur.target[1] === pose.target[1] &&
          cur.target[2] === pose.target[2] &&
          (cur.fov ?? 45) === pose.fov
        ) {
          return prev;
        }
        return { ...prev, studioCamera: pose };
      }, false);
    },
    [updateStoryScene]
  );

  const isStudioCameraMoved = useMemo(() => {
    const sc = sceneState.studioCamera;
    if (!sc) return false;
    return (
      Math.hypot(sc.position[0] - 4.8, sc.position[1] - 3.2, sc.position[2] - 6.2) > 0.08 ||
      Math.hypot(sc.target[0], sc.target[1] - 0.85, sc.target[2]) > 0.08 ||
      Math.abs((sc.fov ?? 45) - 45) > 0.5
    );
  }, [sceneState.studioCamera]);

  const handleResetStudioCamera = useCallback(() => {
    setActiveViewAngle(null);
    viewportActionsRef.current?.resetStudioCamera();
    updateStoryScene((prev) => {
      if (!prev.studioCamera) return prev;
      return { ...prev, studioCamera: undefined };
    }, false);
  }, [updateStoryScene]);

  const handleAddCamera = useCallback(() => {
    const pose =
      viewportActionsRef.current?.getStudioCameraPose() ??
      sceneState.studioCamera ??
      viewportActionsRef.current?.getCameraPose();
    const newId = `cam_${uid()}`;
    const idx = sceneState.cameras.length + 1;
    const newCam: StoryCameraItem = {
      id: newId,
      name: `Camera ${idx}`,
      position: pose?.position ?? [4.8, 3.2, 6.2],
      target: pose?.target ?? [0, 0.85, 0],
      fov: pose?.fov ?? 45,
      locked: false,
      dofEnabled: false,
      lookAtItemId: null,
    };
    if (switchLiveOnAdd) {
      setActiveViewAngle(null);
      lastCueSyncPlayheadRef.current = playheadRef.current;
      activeCameraIdRef.current = newId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    }
    updateStoryScene(
      (prev) => ({
        ...prev,
        cameras: [...prev.cameras, newCam],
        ...(switchLiveOnAdd ? { activeCameraId: newId } : {}),
      }),
      true
    );
    setSelectedIds([newId]);
    setModifyContext({ kind: 'camera', cameraId: newId });
    setLeftTab('scene');
  }, [sceneState.cameras.length, sceneState.studioCamera, switchLiveOnAdd, updateStoryScene]);

  const handleMatchCameraToCurrentView = useCallback(
    (camId: string) => {
      const pose = viewportActionsRef.current?.getCameraPose();
      if (!pose) return;
      handleUpdateCamera(camId, {
        position: pose.position,
        target: pose.target,
        fov: pose.fov,
      });
    },
    [handleUpdateCamera]
  );

  const handleApplyBackdrop = useCallback(
    (backdropId: string) => {
      const bd = STORY_BACKDROPS.find((b) => b.id === backdropId);
      if (!bd) return;
      updateStoryScene(
        (prev) => {
          const nextWorldImported = Boolean(bd.worldImported);
          return {
            ...prev,
            worldImported: nextWorldImported,
            items: regroundStoryItemsForWorldToggle(
              prev.items,
              prev.worldImported,
              nextWorldImported,
              currentLevel
            ),
            cameras: shiftStoryCamerasForWorldToggle(
              prev.cameras,
              prev.worldImported,
              nextWorldImported,
              currentLevel
            ),
            look: {
              ...prev.look,
              backdropId: bd.id,
              skyColor: bd.skyColor,
              fogColor: bd.skyColor,
            },
          };
        },
        true
      );
    },
    [currentLevel, updateStoryScene]
  );

  const handleAddAssetToScene = useCallback(
    (asset: StoryAssetPreviewTarget, dropPosition?: [number, number, number]) => {
      if (asset.kind === 'backdrop') {
        handleApplyBackdrop(asset.backdropId);
        return;
      }
      if (asset.kind === 'animation') {
        const targetChar =
          activeCharacter ?? sceneState.items.find((i) => i.kind === 'character') ?? null;
        if (targetChar) {
          const cal = asset.preset.calibration ?? {};
          const mask =
            asset.preset.defaultBodyMask ??
            (asset.preset.upperBodyFriendly ? 'upperBody' : 'fullBody');
          const safeDur = Math.max(1, sceneState.duration);
          const trimStart = Math.max(0, Math.min(0.95, cal.trimStartNorm ?? 0));
          const trimEnd = Math.max(trimStart + 0.05, Math.min(1, cal.trimEndNorm ?? 1));
          const speed = cal.speed ?? 1;
          const srcDur = Math.max(0.25, asset.preset.duration || 1.2);
          const trimmedSec = srcDur * (trimEnd - trimStart);
          const clipNorm = clampNum(trimmedSec / Math.max(0.1, speed) / safeDur, 0.05, 0.92);
          const existing = targetChar.motionChain ?? [];
          const isOverlayMask = mask !== 'fullBody';
          const baseOnly = existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody');
          const baseSpans = resolveMotionChainSpans(baseOnly);
          const { startTime, durationNorm: resolvedDurNorm } = isOverlayMask
            ? {
                startTime: clampNum(playhead, 0, 0.92),
                durationNorm: clampNum(clipNorm, 0.05, Math.max(0.05, 1 - clampNum(playhead, 0, 0.92))),
              }
            : resolveBaseClipInsertWindow(baseSpans, playhead, clipNorm);
          const step: StoryMotionChainStep = {
            id: `mstep_${uid()}`,
            slot: asset.preset.slot,
            label: asset.preset.name,
            presetId: asset.preset.id,
            speed,
            mirror: Boolean(cal.mirror),
            holdPose: false,
            loop: asset.preset.loop,
            blendIn: asset.preset.blendInSec ?? 0.25,
            blendOut: asset.preset.blendOutSec ?? 0.25,
            startTime,
            durationNorm: resolvedDurNorm,
            sourceDurationSec: srcDur,
            trimStartSec: trimStart * srcDur,
            bodyMask: mask,
            autoTravel: isLocomotionSlot(asset.preset.slot) ? !cal.lockRootXZ : undefined,
            mixControl:
              cal.lockRootXZ || cal.lockRootY || cal.hipRotationWeight !== undefined
                ? {
                    lockRootXZ: cal.lockRootXZ,
                    lockRootY: cal.lockRootY,
                    hipRotationWeight: cal.hipRotationWeight,
                  }
                : undefined,
          };
          handleUpdateSceneItem(targetChar.id, {
            motionChain: [...existing, step],
            puppetPose: undefined,
          });
          setSelectedIds([targetChar.id]);
        }
        return;
      }
      const newId = `story_${uid()}`;
      const nonAudioItems = sceneState.items.filter((i) => i.kind !== 'audio');
      const isOccupied = (cx: number, cz: number) =>
        nonAudioItems.some(
          (item) => Math.hypot(item.position[0] - cx, item.position[2] - cz) < 0.65
        );
      const candidateX = [0, -1.25, 1.25, -2.5, 2.5, -3.75, 3.75];
      const freeX = candidateX.find((x) => !isOccupied(x, 0));
      const defaultX =
        freeX !== undefined ? freeX : ((nonAudioItems.length % 5) - 2) * 1.25;
      const spawnX = dropPosition ? dropPosition[0] : defaultX;
      const spawnZ = dropPosition ? dropPosition[2] : 0;
      const defaultTerrainY =
        sceneState.worldImported && currentLevel
          ? Math.round(sampleStoryWorldGroundY(currentLevel, spawnX, spawnZ) * 1000) / 1000
          : 0;
      const spawnY = dropPosition
        ? sceneState.worldImported
          ? dropPosition[1]
          : 0
        : defaultTerrainY;
      const spawnPos: [number, number, number] = [spawnX, spawnY, spawnZ];

      let newItem: StorySceneItem;
      if (asset.kind === 'character') {
        const targetEntityId =
          'entityId' in asset.actorTarget ? asset.actorTarget.entityId : undefined;
        const linkedAssetId =
          asset.actorTarget.kind === 'customAsset'
            ? asset.actorTarget.assetId
            : asset.actorTarget.kind === 'builtInHero'
            ? store.currentProject?.heroCustomAssetId
            : targetEntityId
            ? store.currentLevel?.entities.find((e) => e.id === targetEntityId)?.customAssetId
            : undefined;
        const linkedAssetMeta = linkedAssetId
          ? store.customAssets.find((a) => a.id === linkedAssetId)
          : undefined;
        const inheritedSpringChains = cloneSpringBoneChains(linkedAssetMeta?.springBoneChains);
        const savedDefaults = resolveStoryCharacterDefaults(
          linkedAssetMeta?.storyDefaults,
          asset.actorTarget
        );
        const defaultsPatch = savedDefaults
          ? buildStoryCharacterDefaultsPatch(savedDefaults)
          : undefined;
        newItem = {
          id: newId,
          kind: 'character',
          name: asset.name,
          subtitle: asset.subtitle,
          actorTarget: asset.actorTarget,
          position: spawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          animMirror: false,
          expressionId: 'neutral',
          visemeId: 'rest',
          dialogueText: '',
          puppetMode: 'FK',
          puppetSymmetry: false,
          puppetClamp: true,
          keepFeetPlanted: true,
          autoBalance: true,
          livingLife: createDefaultLivingLife(),
          secondaryMotion: {
            enabled: false,
            bounciness: 0.45,
            damping: 0.55,
            drag: 0.35,
          },
          ...(inheritedSpringChains.length > 0 ? { springBoneChains: inheritedSpringChains } : {}),
          ...(defaultsPatch ?? {}),
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: spawnPos,
              rotationDeg: defaultsPatch?.rotationDeg ?? [0, 0, 0],
              scale: defaultsPatch?.scale ?? [1, 1, 1],
            },
          ],
        };
      } else if (asset.kind === 'fx') {
        const fxSpawnPos: [number, number, number] = [
          spawnPos[0],
          dropPosition ? spawnPos[1] : spawnPos[1] + (asset.fxItem.defaultSpawnHeight ?? 0),
          spawnPos[2],
        ];
        newItem = {
          id: newId,
          kind: 'fx',
          name: asset.name,
          subtitle: asset.subtitle,
          fxCatalogId: asset.fxItem.id,
          fxCategory: asset.fxItem.category,
          fxAccentHex: asset.fxItem.accentHex,
          fxLayers: cloneStoryFxLayers(asset.fxItem.layers),
          fxTiming: {
            mode: 'always',
            startNorm: 0,
            endNorm: 1,
          },
          fxShowBeacon: true,
          position: fxSpawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: fxSpawnPos,
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        };
      } else if (asset.kind === 'audio') {
        newItem = {
          id: newId,
          kind: 'audio',
          name: asset.name,
          subtitle: asset.subtitle,
          audioClipId: asset.audioClip.id,
          position: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: clampNum(playhead, 0, 0.85),
          clipDuration: clampNum(
            asset.audioClip.durationSec / Math.max(1, sceneState.duration),
            0.08,
            1
          ),
          clipTrimStart: 0,
          loop: false,
          volume: 0.85,
          keyframes: [],
        };
      } else {
        const linkedObjMeta = asset.customAssetId
          ? store.customAssets.find((a) => a.id === asset.customAssetId)
          : undefined;
        const inheritedObjSpringChains = cloneSpringBoneChains(linkedObjMeta?.springBoneChains);
        newItem = {
          id: newId,
          kind: 'object',
          name: asset.name,
          subtitle: asset.subtitle,
          customAssetId: asset.customAssetId,
          entityKind: asset.entityKind,
          styleTint: asset.styleTint,
          roughness: 0.65,
          textureStyle: 'default',
          propPhysics: {
            mode: 'static',
            gravityScale: 1.0,
            bounciness: 0.42,
            friction: 0.55,
          },
          ...(inheritedObjSpringChains.length > 0
            ? { springBoneChains: inheritedObjSpringChains }
            : {}),
          position: spawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: spawnPos,
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        };
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: [...prev.items, newItem],
        }),
        true
      );
      setSelectedIds([newId]);
      setModifyContext({ kind: 'sceneItem', itemId: newId });
    },
    [
      handleApplyBackdrop,
      playhead,
      sceneState.duration,
      sceneState.items,
      store.currentLevel?.entities,
      store.currentProject?.heroCustomAssetId,
      store.customAssets,
      updateStoryScene,
    ]
  );

  // Keyframe CRUD (layer-aware: records/edits onto active target layer)
  const handleAddKeyframeForSelected = useCallback(() => {
    const targetIds = selectedIds.filter((id) =>
      sceneState.items.some((i) => i.id === id && i.kind !== 'audio')
    );
    if (targetIds.length === 0) return;
    const t = clampNum(Math.round(playhead * 1000) / 1000, 0, 1);
    updateStoryScene(
      (prev) => ({
        ...prev,
        items: prev.items.map((item) => {
          if (!targetIds.includes(item.id) || item.kind === 'audio') return item;
          const activeLayer = getActiveTargetLayer(item);
          return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
            ...layer,
            keyframes: upsertKeyframeIntoList(
              layer.keyframes,
              {
                position: layer.isBase
                  ? item.position
                  : activeLayer.blendMode === 'additive'
                  ? [0, 0, 0]
                  : item.position,
                rotationDeg: layer.isBase
                  ? item.rotationDeg
                  : activeLayer.blendMode === 'additive'
                  ? [0, 0, 0]
                  : item.rotationDeg,
                scale: layer.isBase
                  ? item.scale
                  : activeLayer.blendMode === 'additive'
                  ? [1, 1, 1]
                  : item.scale,
                puppetPose: layer.puppetPose,
                handPoses: layer.handPoses,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              layer.puppetPose ? 'pose' : 'transform',
              t,
              0.02
            ),
          }));
        }),
      }),
      true
    );
  }, [playhead, sceneState.items, selectedIds, updateStoryScene, upsertKeyframeIntoList]);

  const handleMoveKeyframe = useCallback(
    (itemId: string, kfId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes
                .map((kf) =>
                  kf.id === kfId ? { ...kf, time: clampNum(nextTime, 0, 1) } : kf
                )
                .sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        { label: 'Move Keyframe', coalesceKey: `story:moveKf:${itemId}:${kfId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateKeyframe = useCallback(
    (itemId: string, kfId: string, patch: Partial<StorySceneKeyframe>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes
                .map((kf) => (kf.id === kfId ? { ...kf, ...patch } : kf))
                .sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        { label: 'Edit Keyframe', coalesceKey: `story:editKf:${itemId}:${kfId}` }
      );
    },
    [updateStoryScene]
  );

  const handleToggleHoldKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes.map((kf) =>
                kf.id === kfId
                  ? {
                      ...kf,
                      holdPose: !kf.holdPose,
                      curvePreset: !kf.holdPose ? 'stepped' : 'linear',
                    }
                  : kf
              ),
            }));
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleDuplicateKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      const newKfId = `kf_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const orig = activeLayer.keyframes.find((k) => k.id === kfId);
            if (!orig) return item;
            const copy: StorySceneKeyframe = {
              ...orig,
              id: newKfId,
              time: clampNum(orig.time + 0.06, 0, 1),
            };
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: [...layer.keyframes, copy].sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        true
      );
      setModifyContext({ kind: 'keyframe', itemId, keyframeId: newKfId });
    },
    [updateStoryScene]
  );

  const handleDeleteKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes.filter((kf) => kf.id !== kfId),
            }));
          }),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'keyframe' && prev.keyframeId === kfId
          ? { kind: 'sceneItem', itemId }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleUpdateLayerKeyframes = useCallback(
    (
      itemId: string,
      layerId: string,
      nextKeyframes: StorySceneKeyframe[],
      undoOpt:
        | boolean
        | { recordUndo?: boolean; label?: string; coalesceKey?: string; coalesceWindowMs?: number } = true
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? commitLayerPatchToItem(item, layerId, (layer) => ({
                  ...layer,
                  keyframes: [...nextKeyframes].sort((a, b) => a.time - b.time),
                }))
              : item
          ),
        }),
        typeof undoOpt === 'boolean'
          ? undoOpt
            ? { label: 'Edit Curves', coalesceKey: `story:curves:${itemId}:${layerId}` }
            : false
          : undoOpt
      );
    },
    [updateStoryScene]
  );

  // Animation Layers CRUD (Base + Stacked Upper Layers)
  const handleSelectAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      updateStoryScene((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId ? { ...item, activeLayerId: layerId } : item
        ),
      }));
      setModifyContext({ kind: 'animLayer', itemId, layerId });
    },
    [updateStoryScene]
  );

  const handleAddAnimLayer = useCallback(
    (itemId: string) => {
      const newLayerId = `layer_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upperCount = layers.length - 1;
            const newLayer: StoryAnimationLayer = {
              id: newLayerId,
              name: `Layer ${upperCount + 1}`,
              isBase: false,
              visible: true,
              solo: false,
              weight: 1,
              blendMode: 'override',
              mask: 'fullBody',
              fadeIn: 0,
              fadeOut: 0,
              keyframes: [],
            };
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            return {
              ...item,
              activeLayerId: newLayerId,
              animationLayers: [baseMeta, ...layers.slice(1), newLayer],
            };
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: newLayerId });
    },
    [updateStoryScene]
  );

  const handleDuplicateAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      const newLayerId = `layer_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const idx = layers.findIndex((l) => l.id === layerId);
            const src = layers[idx] ?? layers[0];
            const copy: StoryAnimationLayer = {
              ...src,
              id: newLayerId,
              name: `${src.name} Copy`,
              isBase: false,
              keyframes: src.keyframes.map((k) => ({ ...k, id: `kf_${uid()}` })),
              puppetPose: src.puppetPose ? { ...src.puppetPose } : undefined,
              handPoses: src.handPoses ? { ...src.handPoses } : undefined,
            };
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            const upper = [...layers.slice(1)];
            const insertAt = idx <= 0 ? upper.length : idx;
            upper.splice(insertAt, 0, copy);
            return {
              ...item,
              activeLayerId: newLayerId,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: newLayerId });
    },
    [updateStoryScene]
  );

  const handleUpdateAnimLayer = useCallback(
    (itemId: string, layerId: string, patch: Partial<StoryAnimationLayer>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? commitLayerPatchToItem(item, layerId, (layer) => ({
                  ...layer,
                  ...patch,
                  isBase: layer.isBase,
                  blendMode: layer.isBase ? 'override' : patch.blendMode ?? layer.blendMode,
                }))
              : item
          ),
        }),
        { label: 'Edit Animation Layer', coalesceKey: `story:layer:${itemId}:${layerId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      if (layerId === BASE_LAYER_ID) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upper = layers.slice(1).filter((l) => l.id !== layerId);
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            const nextActive =
              item.activeLayerId === layerId
                ? upper[upper.length - 1]?.id ?? BASE_LAYER_ID
                : item.activeLayerId ?? BASE_LAYER_ID;
            return {
              ...item,
              activeLayerId: nextActive,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'animLayer' && prev.layerId === layerId
          ? { kind: 'animLayer', itemId, layerId: BASE_LAYER_ID }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleReorderAnimLayers = useCallback(
    (itemId: string, fromUpperIdx: number, toUpperIdx: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upper = [...layers.slice(1)];
            if (
              fromUpperIdx < 0 ||
              fromUpperIdx >= upper.length ||
              toUpperIdx < 0 ||
              toUpperIdx >= upper.length
            ) {
              return item;
            }
            const [moved] = upper.splice(fromUpperIdx, 1);
            upper.splice(toUpperIdx, 0, moved);
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            return {
              ...item,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleMergeAnimLayerDown = useCallback(
    (itemId: string, layerId: string) => {
      let targetAfterMerge = BASE_LAYER_ID;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const merged = mergeLayerDown(item, layerId, prev.duration, () => `kf_${uid()}`);
            targetAfterMerge = merged.activeLayerId ?? BASE_LAYER_ID;
            return merged;
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: targetAfterMerge });
    },
    [updateStoryScene]
  );

  const handleFlattenAllAnimLayers = useCallback(
    (itemId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? bakeAllLayersToBase(item, prev.duration, () => `kf_${uid()}`)
              : item
          ),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: BASE_LAYER_ID });
    },
    [updateStoryScene]
  );

  // Motion Preset & Chain Timeline Clips
  const handleApplyMotionToCharacter = useCallback(
    (preset: StoryMotionPresetDef, speed: number, mirror: boolean) => {
      if (!activeCharacter) return;
      const customMatch =
        store.currentProject?.customMotionLibrary?.find((p) => p.id === preset.id) ??
        store.customAssets
          .flatMap((a) => a.customAnimations ?? [])
          .find((p) => p.id === preset.id);
      if (customMatch) {
        const target =
          activeCharacter.actorTarget ?? {
            kind: 'standardHumanoid' as const,
            category: 'hero' as const,
            label: activeCharacter.name,
          };
        const assetMeta =
          target.kind === 'customAsset'
            ? store.customAssets.find((a) => a.id === target.assetId)
            : undefined;
        void store.assignMotionPresetToScope({
          preset: customMatch,
          slot: preset.slot,
          scope: assetMeta ? 'customAsset' : 'heroDefault',
          target,
          customAssetMeta: assetMeta,
        });
      }
      const def =
        getStoryMotionPresetDefault(preset.id) ??
        getStoryMotionPresetDefault(preset.slot);
      handleUpdateSceneItem(activeCharacter.id, {
        animSlot: preset.slot,
        animSpeed: customMatch ? speed : (def?.speed ?? speed),
        animMirror: customMatch ? mirror : (def?.mirror ?? mirror),
        puppetPose: def?.puppetPose ? { ...def.puppetPose } : undefined,
        handPoses:
          def?.handPoses ?? def?.mixControl?.handPoses
            ? { ...(def.handPoses ?? def.mixControl?.handPoses) }
            : undefined,
      });
    },
    [activeCharacter, handleUpdateSceneItem, store]
  );

  const handleAddMotionToChain = useCallback(
    (step: StoryMotionChainStep, targetCharId?: string) => {
      const targetChar =
        (targetCharId
          ? sceneState.items.find((i) => i.id === targetCharId && i.kind === 'character')
          : null) ?? activeCharacter;
      if (!targetChar) return;
      const def =
        getStoryMotionPresetDefault(step.presetId) ??
        getStoryMotionPresetDefault(step.slot);
      const existing = targetChar.motionChain ?? [];
      const isOverlayMask = Boolean(step.bodyMask && step.bodyMask !== 'fullBody');
      const baseOnly = existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody');
      const baseSpans = resolveMotionChainSpans(baseOnly);
      const { startTime, durationNorm } = isOverlayMask
        ? {
            startTime: clampNum(playhead, 0, 0.92),
            durationNorm: clampNum(step.durationNorm ?? 0.25, 0.05, 1 - clampNum(playhead, 0, 0.92)),
          }
        : resolveBaseClipInsertWindow(baseSpans, playhead, step.durationNorm ?? 0.25);
      const safeSceneDur = Math.max(1, sceneState.duration);
      let detectedSourceSec = step.sourceDurationSec;
      const actorTarget = targetChar.actorTarget;
      if (detectedSourceSec === undefined && actorTarget?.kind === 'customAsset') {
        const asset = store.customAssets.find((a) => a.id === actorTarget.assetId);
        const matchingCustom = asset?.customAnimations?.find(
          (p) => p.id === step.presetId || p.slot === step.slot
        );
        if (matchingCustom && matchingCustom.duration > 0.15) {
          detectedSourceSec = matchingCustom.duration;
        }
      }
      const fallbackSourceSec = Math.max(
        0.25,
        durationNorm * safeSceneDur * Math.max(0.25, step.speed)
      );
      const isLoco = isLocomotionSlot(step.slot);
      const withSpan: StoryMotionChainStep = {
        ...step,
        startTime,
        durationNorm,
        speed: def?.speed ?? step.speed,
        blendIn: def?.blendIn ?? step.blendIn,
        blendOut: def?.blendOut ?? step.blendOut,
        mirror: def?.mirror ?? step.mirror,
        loop: def?.loop ?? step.loop,
        holdPose: def?.holdPose ?? step.holdPose,
        puppetPose: def?.puppetPose ? { ...def.puppetPose } : step.puppetPose,
        walkGait: def?.walkGait ?? step.walkGait,
        mixControl: {
          ...(step.mixControl ?? {}),
          ...(def?.mixControl ?? {}),
          handPoses:
            def?.handPoses ?? def?.mixControl?.handPoses ?? step.mixControl?.handPoses,
        },
        sourceDurationSec: Math.max(fallbackSourceSec, detectedSourceSec ?? 0),
        trimStartSec: step.trimStartSec ?? 0,
        autoTravel: isLoco ? (step.autoTravel ?? true) : step.autoTravel,
      };
      handleUpdateSceneItem(targetChar.id, {
        motionChain: [...existing, withSpan],
        puppetPose: def?.puppetPose ? { ...def.puppetPose } : undefined,
        handPoses:
          def?.handPoses ?? def?.mixControl?.handPoses
            ? { ...(def.handPoses ?? def.mixControl?.handPoses) }
            : undefined,
      });
      if (!isOverlayMask) {
        const blendInNorm = Math.min(durationNorm * 0.5, (withSpan.blendIn ?? 0) / safeSceneDur);
        const settledTime = clampNum(
          startTime + Math.min(blendInNorm + 0.005, durationNorm * 0.5),
          0,
          0.999
        );
        if (playhead < startTime + blendInNorm || playhead > startTime + durationNorm) {
          setPlayhead(settledTime);
        }
      }
    },
    [activeCharacter, handleUpdateSceneItem, playhead, sceneState.duration, sceneState.items, store.customAssets]
  );

  const handleCommitAnimToTimeline = useCallback(
    (
      charId: string,
      preset: CustomMotionPreset,
      cal: MotionImportCalibration,
      mask: StoryAnimLayerMask
    ) => {
      const targetChar = sceneState.items.find((i) => i.id === charId);
      if (!targetChar) return;
      const safeDur = Math.max(1, sceneState.duration);
      const trimStart = Math.max(0, Math.min(0.95, cal.trimStartNorm ?? 0));
      const trimEnd = Math.max(trimStart + 0.05, Math.min(1, cal.trimEndNorm ?? 1));
      const speed = cal.speed ?? 1;
      const srcDur = Math.max(0.25, preset.duration || 1.2);
      const trimmedSec = srcDur * (trimEnd - trimStart);
      const clipNorm = clampNum(trimmedSec / Math.max(0.1, speed) / safeDur, 0.05, 0.92);
      const existing = targetChar.motionChain ?? [];
      const isOverlayMask = mask !== 'fullBody';
      const baseOnly = existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody');
      const baseSpans = resolveMotionChainSpans(baseOnly);
      const { startTime, durationNorm: finalDurationNorm } = isOverlayMask
        ? {
            startTime: clampNum(playhead, 0, 0.92),
            durationNorm: clampNum(clipNorm, 0.05, Math.max(0.05, 1 - clampNum(playhead, 0, 0.92))),
          }
        : resolveBaseClipInsertWindow(baseSpans, playhead, clipNorm);
      const hasCalWristL =
        Math.abs(cal.leftWristBendDeg ?? 0) > 0.05 ||
        Math.abs(cal.leftWristRotateDeg ?? 0) > 0.05;
      const hasCalWristR =
        Math.abs(cal.rightWristBendDeg ?? 0) > 0.05 ||
        Math.abs(cal.rightWristRotateDeg ?? 0) > 0.05;
      const hasCalHands = Boolean(
        cal.handPoses?.left || cal.handPoses?.right || hasCalWristL || hasCalWristR
      );
      const mergedHandPoses = hasCalHands
        ? {
            ...(cal.handPoses?.left || hasCalWristL
              ? {
                  left: {
                    ...(cal.handPoses?.left ?? {
                      fingerBend: 0.2,
                      thumbBend: 0.22,
                      indexBend: 0.2,
                      middleBend: 0.2,
                      ringBend: 0.2,
                      pinkyBend: 0.2,
                    }),
                    indexBend: cal.handPoses?.left?.indexBend ?? cal.handPoses?.left?.fingerBend ?? 0.2,
                    middleBend: cal.handPoses?.left?.middleBend ?? cal.handPoses?.left?.fingerBend ?? 0.2,
                    ringBend: cal.handPoses?.left?.ringBend ?? cal.handPoses?.left?.fingerBend ?? 0.2,
                    pinkyBend: cal.handPoses?.left?.pinkyBend ?? cal.handPoses?.left?.fingerBend ?? 0.2,
                    wristBendDeg: cal.leftWristBendDeg ?? 0,
                    wristRotateDeg: cal.leftWristRotateDeg ?? 0,
                  },
                }
              : {}),
            ...(cal.handPoses?.right || hasCalWristR
              ? {
                  right: {
                    ...(cal.handPoses?.right ?? {
                      fingerBend: 0.2,
                      thumbBend: 0.22,
                      indexBend: 0.2,
                      middleBend: 0.2,
                      ringBend: 0.2,
                      pinkyBend: 0.2,
                    }),
                    indexBend: cal.handPoses?.right?.indexBend ?? cal.handPoses?.right?.fingerBend ?? 0.2,
                    middleBend: cal.handPoses?.right?.middleBend ?? cal.handPoses?.right?.fingerBend ?? 0.2,
                    ringBend: cal.handPoses?.right?.ringBend ?? cal.handPoses?.right?.fingerBend ?? 0.2,
                    pinkyBend: cal.handPoses?.right?.pinkyBend ?? cal.handPoses?.right?.fingerBend ?? 0.2,
                    wristBendDeg: cal.rightWristBendDeg ?? 0,
                    wristRotateDeg: cal.rightWristRotateDeg ?? 0,
                  },
                }
              : {}),
          }
        : undefined;

      // Ensure the previewed preset (and any unsaved Modify-panel calibration edits) is available
      // to StoryViewport3D when evaluating the timeline clip so the pose matches the preview.
      const stripUndef = (obj: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
      const cleanCal = stripUndef(cal as Record<string, unknown>) as MotionImportCalibration;
      const origCal = stripUndef((preset.calibration ?? {}) as Record<string, unknown>);
      const hasCalChanges = JSON.stringify(cleanCal) !== JSON.stringify(origCal);
      const existingLibEntry = (store.currentProject?.customMotionLibrary ?? []).find(
        (p) => p.id === preset.id
      );
      const isAlreadyInProjectLib = Boolean(existingLibEntry);
      const hasMetaChanges = Boolean(
        existingLibEntry &&
          (Math.abs((existingLibEntry.duration || 0) - (preset.duration || 0)) > 0.01 ||
            existingLibEntry.name !== preset.name ||
            existingLibEntry.loop !== preset.loop ||
            existingLibEntry.defaultBodyMask !== mask)
      );
      const presetWithCal: CustomMotionPreset = {
        ...preset,
        defaultBodyMask: mask,
        calibration: Object.keys(cleanCal).length > 0 ? cleanCal : undefined,
        updatedAt: new Date().toISOString(),
      };
      const needsLibPersist =
        hasCalChanges ||
        hasMetaChanges ||
        (isAlreadyInProjectLib && preset.sourceType === 'builtin' && preset.defaultBodyMask !== mask) ||
        (!isAlreadyInProjectLib && preset.sourceType !== 'builtin');

      const targetActor = targetChar.actorTarget;
      const charAssetMeta =
        targetActor?.kind === 'customAsset'
          ? store.customAssets.find((a) => a.id === targetActor.assetId)
          : undefined;
      if (
        hasCalChanges &&
        charAssetMeta?.customAnimations?.some((p) => p.id === preset.id)
      ) {
        void store.updateCustomAssetMeta({
          ...charAssetMeta,
          customAnimations: charAssetMeta.customAnimations.map((p) =>
            p.id === preset.id ? presetWithCal : p
          ),
        });
      }

      const step: StoryMotionChainStep = {
        id: `mstep_${uid()}`,
        slot: preset.slot,
        label: preset.name,
        presetId: preset.id,
        speed,
        mirror: Boolean(cal.mirror),
        ...(cal.reverse ? { reverse: true } : {}),
        holdPose: false,
        loop: preset.loop,
        blendIn: preset.blendInSec ?? 0.25,
        blendOut: preset.blendOutSec ?? 0.25,
        startTime,
        durationNorm: finalDurationNorm,
        sourceDurationSec: srcDur,
        trimStartSec: trimStart * srcDur,
        bodyMask: mask,
        autoTravel: isLocomotionSlot(preset.slot) ? !cal.lockRootXZ : undefined,
        ...(isLocomotionSlot(preset.slot) && cal.walkGait ? { walkGait: cal.walkGait } : {}),
        mixControl:
          cal.lockRootXZ ||
          cal.lockRootY ||
          cal.hipRotationWeight !== undefined ||
          mergedHandPoses
            ? {
                lockRootXZ: cal.lockRootXZ,
                lockRootY: cal.lockRootY,
                hipRotationWeight: cal.hipRotationWeight,
                ...(mergedHandPoses ? { handPoses: mergedHandPoses } : {}),
              }
            : undefined,
      };
      store.updateProject(
        `Add "${preset.name}" to Timeline`,
        (p) => {
          const prevScene = normalizeStorySceneState(p.storyScene, bundledDefaultCharacter);
          const nextScene: StorySceneState = {
            ...prevScene,
            items: prevScene.items.map((item) =>
              item.id === charId
                ? {
                    ...item,
                    motionChain: [...(item.motionChain ?? []), step],
                    puppetPose: undefined,
                  }
                : item
            ),
          };
          if (!needsLibPersist) {
            return { ...p, storyScene: nextScene };
          }
          const lib = p.customMotionLibrary ?? [];
          const nextLib = lib.some((entry) => entry.id === presetWithCal.id)
            ? lib.map((entry) => (entry.id === presetWithCal.id ? presetWithCal : entry))
            : [...lib, presetWithCal];
          return {
            ...p,
            storyScene: nextScene,
            customMotionLibrary: nextLib,
          };
        },
        true
      );
      setStoryAnimPreview(null);
      setStoryMixPreview(null);
      if (!isOverlayMask) {
        const blendInNorm = Math.min(finalDurationNorm * 0.5, (step.blendIn ?? 0) / safeDur);
        const settledTime = clampNum(
          startTime + Math.min(blendInNorm + 0.005, finalDurationNorm * 0.5),
          0,
          0.999
        );
        if (playhead < startTime + blendInNorm || playhead > startTime + finalDurationNorm) {
          setPlayhead(settledTime);
        }
      }
      setSelectedIds([charId]);
      setModifyContext({ kind: 'motionClip', itemId: charId, stepId: step.id });
    },
    [
      bundledDefaultCharacter,
      playhead,
      sceneState.duration,
      sceneState.items,
      store,
    ]
  );

  const mixerCatalog = useMemo<StoryMotionMixerCatalogItem[]>(() => {
    const seen = new Set<string>();
    const out: StoryMotionMixerCatalogItem[] = [];
    const pushItem = (p: CustomMotionPreset, sourceAssetId?: string) => {
      if (seen.has(p.id)) return;
      seen.add(p.id);
      const formatBadge = resolveAnimationFormatBadge(p);
      const category = p.category ?? inferMotionCategory(p.slot, p.name);
      out.push({ preset: p, formatBadge, category, sourceAssetId });
    };
    for (const asset of customAssets) {
      for (const p of asset.customAnimations ?? []) pushItem(p, asset.id);
    }
    for (const p of currentProject?.customMotionLibrary ?? []) pushItem(p);
    for (const p of buildNativeStoryAnimationLibrary()) pushItem(p);
    return out;
  }, [customAssets, currentProject?.customMotionLibrary]);

  const handleOpenMixer = useCallback(
    (
      preset: CustomMotionPreset,
      formatBadge: StoryAnimationFormatBadge,
      sourceAssetId?: string
    ) => {
      setStoryAnimPreview(null);
      setIsPlaying(false);
      setMixerExternalSlotB(null);
      setIsPickingMixSlotB(false);
      setMixerTarget({ preset, formatBadge, sourceAssetId });
    },
    []
  );

  const handleCloseMixer = useCallback(() => {
    setMixerTarget(null);
    setIsPickingMixSlotB(false);
    setStoryMixPreview(null);
  }, []);

  const handlePickAnimForMixSlotB = useCallback(
    (
      preset: CustomMotionPreset,
      formatBadge: StoryAnimationFormatBadge,
      sourceAssetId?: string
    ) => {
      setMixerExternalSlotB({
        preset,
        formatBadge,
        sourceAssetId,
        nonce: Date.now() + Math.random(),
      });
      setIsPickingMixSlotB(false);
    },
    []
  );

  const handleBakeMixedMotion = useCallback(
    (
      charId: string,
      mixConfig: MotionMixConfig,
      opts: { id: string; name: string; category: MotionLibraryCategory; loop: boolean }
    ): CustomMotionPreset => {
      const baked = viewportActionsRef.current?.bakeMixedMotionPreset(charId, mixConfig, opts);
      if (baked) return baked;
      const durA =
        Math.max(0.2, mixConfig.slotA.preset.duration || 1) /
        Math.max(0.1, mixConfig.slotA.speed || 1);
      const durB = mixConfig.slotB
        ? Math.max(0.2, mixConfig.slotB.preset.duration || 1) /
          Math.max(0.1, mixConfig.slotB.speed || 1)
        : durA;
      const duration = Number(
        (
          !mixConfig.slotB || mixConfig.durationMode === 'slotA'
            ? durA
            : mixConfig.durationMode === 'slotB'
            ? durB
            : mixConfig.durationMode === 'longest'
            ? Math.max(durA, durB)
            : Math.min(durA, durB)
        ).toFixed(2)
      );
      return {
        ...mixConfig.slotA.preset,
        id: opts.id,
        name: opts.name,
        category: opts.category,
        duration,
        loop: opts.loop,
        autoCloseLoop: opts.loop,
        sourceType: 'custom',
        sourceFormat: 'mixed',
        updatedAt: new Date().toISOString(),
        tags: ['mixed', mixConfig.slotA.preset.slot, mixConfig.slotB?.preset.slot ?? ''].filter(
          Boolean
        ),
      };
    },
    []
  );

  const handleReorderMotionChain = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!activeCharacter) return;
      const list = [...(activeCharacter.motionChain ?? [])];
      if (fromIdx < 0 || fromIdx >= list.length || toIdx < 0 || toIdx >= list.length) {
        return;
      }
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      handleUpdateSceneItem(activeCharacter.id, { motionChain: list });
    },
    [activeCharacter, handleUpdateSceneItem]
  );

  const handleRemoveMotionChainStep = useCallback(
    (stepId: string) => {
      if (!activeCharacter) return;
      const next = (activeCharacter.motionChain ?? []).filter((s) => s.id !== stepId);
      const hasBaseLeft = next.some((s) => !s.bodyMask || s.bodyMask === 'fullBody' || s.bodyMask === 'legsOnly');
      handleUpdateSceneItem(activeCharacter.id, {
        motionChain: next,
        ...(hasBaseLeft ? {} : { animSlot: 'idle', animSpeed: 1, animMirror: false }),
      });
      if (next.length === 0) setIsPlayingChain(false);
    },
    [activeCharacter, handleUpdateSceneItem]
  );

  const handleUpdateMotionStep = useCallback(
    (itemId: string, stepId: string, patch: Partial<StoryMotionChainStep>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            return {
              ...item,
              motionChain: (item.motionChain ?? []).map((st) =>
                st.id === stepId ? { ...st, ...patch } : st
              ),
            };
          }),
        }),
        { label: 'Edit Motion Clip', coalesceKey: `story:motionStep:${itemId}:${stepId}` }
      );
    },
    [updateStoryScene]
  );

  const handleApplyPoseToClip = useCallback(
    (itemId: string, stepId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const curPuppet = activeLayer.puppetPose ? { ...activeLayer.puppetPose } : {};
            const curHands = activeLayer.handPoses
              ? { ...activeLayer.handPoses }
              : activeLayer.isBase && item.handPoses
              ? { ...item.handPoses }
              : undefined;

            const hasPuppet = Object.values(curPuppet).some(
              (p) =>
                p &&
                (Math.abs(p.rxDeg) > 0.01 ||
                  Math.abs(p.ryDeg) > 0.01 ||
                  Math.abs(p.rzDeg) > 0.01 ||
                  Math.abs(p.offsetX) > 0.001 ||
                  Math.abs(p.offsetY) > 0.001 ||
                  Math.abs(p.offsetZ) > 0.001)
            );
            const hasHands = Boolean(curHands && (curHands.left || curHands.right));
            if (!hasPuppet && !hasHands) return item;

            const nextChain = (item.motionChain ?? []).map((st) => {
              if (st.id !== stepId) return st;
              const mergedPuppet = hasPuppet
                ? { ...(st.puppetPose ?? {}), ...curPuppet }
                : st.puppetPose;
              const existingMixHands = (
                st.mixControl as
                  | { handPoses?: { left?: StoryHandPose; right?: StoryHandPose } }
                  | undefined
              )?.handPoses;
              const mergedHands = hasHands
                ? { ...(st.handPoses ?? {}), ...(existingMixHands ?? {}), ...(curHands ?? {}) }
                : st.handPoses ?? existingMixHands;
              return {
                ...st,
                puppetPose: mergedPuppet,
                handPoses: mergedHands,
                mixControl: mergedHands
                  ? {
                      ...(st.mixControl ?? {}),
                      handPoses: mergedHands,
                    }
                  : st.mixControl,
              };
            });

            // Clear global layer pose/hands so the adjustment only lives on this clip
            // and blends cleanly back to neutral when the clip finishes.
            const withChain: StorySceneItem = { ...item, motionChain: nextChain };
            return commitLayerPatchToItem(withChain, activeLayer.id, (layer) => {
              const poseKfs = layer.keyframes.filter((k) => Boolean(k.puppetPose));
              const handKfs = layer.keyframes.filter((k) => Boolean(k.handPoses));
              let nextKfs = layer.keyframes;
              if (hasPuppet && poseKfs.length === 1) {
                const targetId = poseKfs[0].id;
                nextKfs = nextKfs.map((k) =>
                  k.id === targetId ? { ...k, puppetPose: undefined } : k
                );
              }
              if (hasHands && handKfs.length === 1) {
                const targetId = handKfs[0].id;
                nextKfs = nextKfs.map((k) =>
                  k.id === targetId ? { ...k, handPoses: undefined } : k
                );
              }
              return {
                ...layer,
                puppetPose: hasPuppet ? undefined : layer.puppetPose,
                handPoses: hasHands ? undefined : layer.handPoses,
                keyframes: nextKfs,
              };
            });
          }),
        }),
        { label: 'Apply Pose to Clip' }
      );
    },
    [updateStoryScene]
  );

  const handleSplitMotionStep = useCallback(
    (
      itemId: string,
      stepIdOrIds: string | string[],
      splitTimeNorm: number,
      opts?: { fallbackMidpointIfOutside?: boolean }
    ): string[] => {
      const targetIds = Array.isArray(stepIdOrIds) ? stepIdOrIds : [stepIdOrIds];
      const existingItem = sceneState.items.find((i) => i.id === itemId);
      if (!existingItem?.motionChain?.length || targetIds.length === 0) return [];
      const previewSplit = splitMotionChainStepsAtPlayhead(
        existingItem.motionChain,
        targetIds,
        splitTimeNorm,
        sceneState.duration,
        { fallbackMidpointIfOutside: opts?.fallbackMidpointIfOutside }
      );
      if (previewSplit.splitCount === 0) return [];

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId ? { ...item, motionChain: previewSplit.nextChain } : item
          ),
        }),
        {
          label:
            previewSplit.splitCount > 1
              ? `Split ${previewSplit.splitCount} Clips at Playhead`
              : 'Split Motion at Playhead',
        }
      );
      if (previewSplit.createdRightStepIds.length === 1) {
        setModifyContext({
          kind: 'motionClip',
          itemId,
          stepId: previewSplit.createdRightStepIds[0],
        });
      }
      return previewSplit.createdRightStepIds;
    },
    [sceneState.duration, sceneState.items, updateStoryScene]
  );

  const handleDuplicateMotionStep = useCallback(
    (itemId: string, stepId: string) => {
      const newStepId = `chain_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const spans = resolveMotionChainSpans(item.motionChain ?? []);
            const target = spans.find((sp) => sp.step.id === stepId);
            if (!target) return item;
            const startTime = clampNum(target.startTime + target.durationNorm, 0, 0.94);
            const copy: StoryMotionChainStep = {
              ...target.step,
              id: newStepId,
              startTime,
              durationNorm: clampNum(target.durationNorm, 0.04, 1 - startTime),
            };
            return {
              ...item,
              motionChain: [...(item.motionChain ?? []), copy],
            };
          }),
        }),
        true
      );
      setModifyContext({ kind: 'motionClip', itemId, stepId: newStepId });
    },
    [updateStoryScene]
  );

  const handleDeleteMotionStep = useCallback(
    (itemId: string, stepId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const nextChain = (item.motionChain ?? []).filter((st) => st.id !== stepId);
            const hasBaseLeft = nextChain.some(
              (s) => !s.bodyMask || s.bodyMask === 'fullBody' || s.bodyMask === 'legsOnly'
            );
            return {
              ...item,
              motionChain: nextChain,
              ...(hasBaseLeft ? {} : { animSlot: 'idle', animSpeed: 1, animMirror: false }),
            };
          }),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'motionClip' && prev.stepId === stepId
          ? { kind: 'sceneItem', itemId }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleBatchDeleteTimelineTargets = useCallback(
    (targets: TimelineSelectableTarget[], label = 'Delete Timeline Selection') => {
      if (targets.length === 0) return;
      const deletedAudioIds = new Set(
        targets.filter((t) => t.kind === 'audioClip').map((t) => t.itemId)
      );
      const deletedSpeechByChar = new Map<string, Set<string>>();
      for (const t of targets) {
        if (t.kind !== 'speechClip') continue;
        const s = deletedSpeechByChar.get(t.charId) ?? new Set<string>();
        s.add(t.clipId);
        deletedSpeechByChar.set(t.charId, s);
      }
      const deletedSpeechClipIds = new Set(
        targets.filter((t) => t.kind === 'speechClip').map((t) => t.clipId)
      );
      updateStoryScene(
        (prev) => {
          const next = applyBatchDeleteTimelineTargets(prev, targets);
          if (deletedSpeechByChar.size === 0) return next;
          return {
            ...next,
            items: next.items.map((it) => {
              const dropIds = deletedSpeechByChar.get(it.id);
              if (!dropIds || dropIds.size === 0) return it;
              const noSpeechLeft = (it.speechClips?.length ?? 0) === 0;
              const isDropReactKf = (kfId: string) => {
                for (const cid of dropIds) {
                  if (kfId.startsWith(`kf_vreact_${cid}_`)) return true;
                }
                return false;
              };
              const cleanKf = (k: StorySceneKeyframe): StorySceneKeyframe => {
                if (!noSpeechLeft) return k;
                const copy = { ...k };
                if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                delete copy.mouthShape;
                return copy;
              };
              const nextLayers = (it.animationLayers ?? []).map((layer) => ({
                ...layer,
                ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
                keyframes: layer.keyframes
                  .filter((k) => !isDropReactKf(k.id))
                  .map(cleanKf),
              }));
              const nextItemKfs = (it.keyframes ?? [])
                .filter((k) => !isDropReactKf(k.id))
                .map(cleanKf);
              return {
                ...it,
                ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
                keyframes: nextItemKfs,
                animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
              };
            }),
          };
        },
        { label }
      );
      if (deletedAudioIds.size > 0) {
        setSelectedIds((prev) => prev.filter((id) => !deletedAudioIds.has(id)));
      }
      setModifyContext((prev) => {
        if (!prev) return prev;
        if (
          prev.kind === 'viseme' &&
          prev.speechClipId &&
          deletedSpeechClipIds.has(prev.speechClipId)
        ) {
          return prev.characterId ? { kind: 'sceneItem', itemId: prev.characterId } : null;
        }
        if (
          prev.kind === 'motionClip' &&
          targets.some((t) => t.kind === 'motionClip' && t.stepId === prev.stepId)
        ) {
          return { kind: 'sceneItem', itemId: prev.itemId };
        }
        if (
          prev.kind === 'keyframe' &&
          targets.some((t) => t.kind === 'keyframe' && t.keyframeId === prev.keyframeId)
        ) {
          return { kind: 'sceneItem', itemId: prev.itemId };
        }
        if (
          prev.kind === 'sceneItem' &&
          deletedAudioIds.has(prev.itemId)
        ) {
          return null;
        }
        if (
          prev.kind === 'cameraLookCue' &&
          targets.some((t) => t.kind === 'cameraLookCue' && t.cueId === prev.cueId)
        ) {
          return null;
        }
        if (
          prev.kind === 'beat' &&
          targets.some((t) => t.kind === 'beat' && t.beatId === prev.beatId)
        ) {
          return null;
        }
        return prev;
      });
    },
    [updateStoryScene]
  );

  const handlePasteTimelineClipboard = useCallback(
    (
      clipboard: StoryTimelineClipboard,
      pastePlayheadNorm: number,
      preferredMotionItemId: string | null
    ): TimelineSelectableTarget[] => {
      const count = clipboardItemCount(clipboard);
      if (count === 0) return [];
      const fixedIds = Array.from({ length: count + 4 }, () => uid());
      const makeFixedId = () => {
        let i = 0;
        return () => fixedIds[i++] ?? uid();
      };
      const preview = applyPasteTimelineClipboard(
        sceneState,
        clipboard,
        pastePlayheadNorm,
        preferredMotionItemId,
        makeFixedId()
      );
      updateStoryScene(
        (prev) =>
          applyPasteTimelineClipboard(
            prev,
            clipboard,
            pastePlayheadNorm,
            preferredMotionItemId,
            makeFixedId()
          ).nextScene,
        { label: count === 1 ? 'Paste Clip' : `Paste ${count} Clips` }
      );
      const first = preview.pastedTargets[0];
      if (first) {
        if (first.kind === 'audioClip') {
          setSelectedIds([first.itemId]);
          setModifyContext({ kind: 'sceneItem', itemId: first.itemId });
        } else if (first.kind === 'speechClip') {
          setSelectedIds([first.charId]);
          setModifyContext({ kind: 'sceneItem', itemId: first.charId });
        } else {
          setModifyContext(first);
        }
      }
      return preview.pastedTargets;
    },
    [sceneState, updateStoryScene]
  );

  const handleBatchMoveTimelineTargets = useCallback(
    (origins: TimelineBatchMoveOrigin[], dxNorm: number) => {
      if (origins.length === 0) return;
      updateStoryScene(
        (prev) => applyBatchMoveTimelineTargets(prev, origins, dxNorm),
        { label: 'Move Selected Clips', coalesceKey: 'story:batchMoveTimeline' }
      );
    },
    [updateStoryScene]
  );

  const handleDuplicateAudioClip = useCallback(
    (itemId: string) => {
      const copyId = `story_${uid()}`;
      updateStoryScene(
        (prev) => {
          const orig = prev.items.find((i) => i.id === itemId);
          if (!orig) return prev;
          const nextStart = clampNum(orig.clipStart + orig.clipDuration, 0, 0.94);
          const copy: StorySceneItem = {
            ...orig,
            id: copyId,
            name: `${orig.name} Copy`,
            clipStart: nextStart,
            clipDuration: clampNum(orig.clipDuration, 0.04, 1 - nextStart),
          };
          return { ...prev, items: [...prev.items, copy] };
        },
        true
      );
      setSelectedIds([copyId]);
      setModifyContext({ kind: 'sceneItem', itemId: copyId });
    },
    [updateStoryScene]
  );

  // Camera & Look Cues + Story Beats
  const handleAddCameraLookCue = useCallback(
    (kind: 'camera' | 'look') => {
      const cueTime = clampNum(playhead, 0, 1);
      if (kind === 'camera') {
        const activeCamId = sceneState.activeCameraId;
        const cam =
          activeCamId === 'studio'
            ? sceneState.cameras[0]
            : sceneState.cameras.find((c) => c.id === activeCamId);
        const targetCamId = cam?.id ?? 'studio';
        const targetLabel = cam?.name ?? 'Studio Orbit';
        const livePose = viewportActionsRef.current?.getCameraPose() ?? null;
        const posePatch = livePose
          ? {
              position: livePose.position,
              target: livePose.target,
              fov: livePose.fov,
            }
          : cam
          ? {
              position: cam.position,
              target: cam.target,
              fov: cam.fov,
            }
          : {};

        let resultCueId = `cue_${uid()}`;
        updateStoryScene(
          (prev) => {
            const existing = (prev.cameraLookCues ?? []).find(
              (c) =>
                c.kind === 'camera' &&
                c.cameraId === targetCamId &&
                Math.abs(c.time - cueTime) < 0.004
            );
            if (existing) {
              resultCueId = existing.id;
              return {
                ...prev,
                cameraLookCues: (prev.cameraLookCues ?? [])
                  .map((c) =>
                    c.id === existing.id
                      ? { ...c, label: targetLabel, ...posePatch }
                      : c
                  )
                  .sort((a, b) => a.time - b.time),
              };
            }
            const newCue: StoryCameraLookCue = {
              id: resultCueId,
              time: cueTime,
              kind: 'camera',
              label: targetLabel,
              cameraId: targetCamId,
              ease: 'smooth',
              ...posePatch,
            };
            return {
              ...prev,
              cameraLookCues: [...(prev.cameraLookCues ?? []), newCue].sort(
                (a, b) => a.time - b.time
              ),
            };
          },
          { label: 'Key Camera View' }
        );
        viewportActionsRef.current?.clearCameraPoseOverride();
        setCameraPoseDirty(false);
        setModifyContext({ kind: 'cameraLookCue', cueId: resultCueId });
        return;
      }

      const cueId = `cue_${uid()}`;
      const lp =
        STORY_LOOK_PRESETS.find((p) => p.id === sceneState.look.presetId) ??
        STORY_LOOK_PRESETS[0];
      const cue: StoryCameraLookCue = {
        id: cueId,
        time: cueTime,
        kind: 'look',
        label: lp.label,
        lookPresetId: lp.id,
      };
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: [...(prev.cameraLookCues ?? []), cue].sort(
            (a, b) => a.time - b.time
          ),
        }),
        true
      );
      setModifyContext({ kind: 'cameraLookCue', cueId });
    },
    [playhead, sceneState.activeCameraId, sceneState.cameras, sceneState.look.presetId, updateStoryScene]
  );

  const handleUpdateCameraCueFromLive = useCallback(
    (cueId: string) => {
      const livePose = viewportActionsRef.current?.getCameraPose();
      if (!livePose) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? []).map((c) =>
            c.id === cueId && c.kind === 'camera'
              ? {
                  ...c,
                  position: livePose.position,
                  target: livePose.target,
                  fov: livePose.fov,
                }
              : c
          ),
        }),
        { label: 'Update Camera Key' }
      );
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    },
    [updateStoryScene]
  );

  const handleMoveCameraLookCue = useCallback(
    (cueId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? [])
            .map((c) => (c.id === cueId ? { ...c, time: clampNum(nextTime, 0, 1) } : c))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Move Cue', coalesceKey: `story:moveCue:${cueId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateCameraLookCue = useCallback(
    (cueId: string, patch: Partial<StoryCameraLookCue>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? [])
            .map((c) => (c.id === cueId ? { ...c, ...patch } : c))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Edit Cue', coalesceKey: `story:editCue:${cueId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteCameraLookCue = useCallback(
    (cueId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? []).filter((c) => c.id !== cueId),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'cameraLookCue' && prev.cueId === cueId ? null : prev
      );
    },
    [updateStoryScene]
  );

  const handleAddBeatAtPlayhead = useCallback(() => {
    const beatId = `beat_${uid()}`;
    const idx = (sceneState.beats ?? []).length + 1;
    const beat: StoryBeatMarker = {
      id: beatId,
      time: clampNum(playhead, 0, 1),
      name: `Beat ${idx}`,
      cameraId: sceneState.activeCameraId,
      color: '#2BB673',
    };
    updateStoryScene(
      (prev) => ({
        ...prev,
        beats: [...(prev.beats ?? []), beat].sort((a, b) => a.time - b.time),
      }),
      true
    );
    setModifyContext({ kind: 'beat', beatId });
  }, [playhead, sceneState.activeCameraId, sceneState.beats, updateStoryScene]);

  const handleJumpToBeat = useCallback(
    (beat: StoryBeatMarker) => {
      setIsPlaying(false);
      setPlayhead(clampNum(beat.time, 0, 1));
      if (beat.cameraId) {
        updateStoryScene((prev) => ({ ...prev, activeCameraId: beat.cameraId! }));
      }
    },
    [updateStoryScene]
  );

  const handleMoveBeat = useCallback(
    (beatId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? [])
            .map((b) => (b.id === beatId ? { ...b, time: clampNum(nextTime, 0, 1) } : b))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Move Beat', coalesceKey: `story:moveBeat:${beatId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateBeat = useCallback(
    (beatId: string, patch: Partial<StoryBeatMarker>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? [])
            .map((b) => (b.id === beatId ? { ...b, ...patch } : b))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Edit Beat', coalesceKey: `story:editBeat:${beatId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteBeat = useCallback(
    (beatId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? []).filter((b) => b.id !== beatId),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'beat' && prev.beatId === beatId ? null : prev
      );
    },
    [updateStoryScene]
  );

  // Live Puppet Record Mode + Path Smoothing + Physics Bake + Collision Triggers
  const handleToggleRecord = useCallback(() => {
    if (recordCountdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setRecordCountdown(null);
      return;
    }
    if (isRecording) {
      setIsRecording(false);
      setIsPlaying(false);
      return;
    }

    if (!useCountdown) {
      if (playheadRef.current >= 0.98) setPlayhead(0);
      setIsRecording(true);
      setIsPlaying(true);
      return;
    }

    let count = 3;
    setRecordCountdown(count);
    countdownTimerRef.current = window.setInterval(() => {
      count -= 1;
      if (count <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setRecordCountdown(null);
        if (playheadRef.current >= 0.98) setPlayhead(0);
        setIsRecording(true);
        setIsPlaying(true);
      } else {
        setRecordCountdown(count);
      }
    }, 650);
  }, [isRecording, recordCountdown, useCountdown]);

  const handleSmoothItemPath = useCallback(
    (itemId: string, strength: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          smoothPathStrength: strength,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: smoothKeyframesPath(layer.keyframes, strength),
            }));
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleKeyAttachObject = useCallback(
    (
      itemId: string,
      parentItemId: string,
      attachJoint: StoryAttachJoint,
      fitOverride?: {
        localPosition?: [number, number, number];
        localRotationDeg?: [number, number, number];
        scale?: [number, number, number];
      }
    ) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const jointSpec =
        STORY_ATTACH_JOINTS.find((j) => j.id === attachJoint) ?? STORY_ATTACH_JOINTS[0];
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const curAtt = evaluateItemAttachmentAtTime(item, tNow);
            const sameParentJoint =
              curAtt.parentItemId === parentItemId && curAtt.attachJoint === attachJoint;
            const defOff: [number, number, number] = jointSpec.defaultOffset
              ? [jointSpec.defaultOffset[0], jointSpec.defaultOffset[1], jointSpec.defaultOffset[2]]
              : [0, 0, 0];
            const curPos: [number, number, number] = curAtt.localPosition
              ? [curAtt.localPosition[0], curAtt.localPosition[1], curAtt.localPosition[2]]
              : [item.position[0], item.position[1], item.position[2]];
            const curRot: [number, number, number] = curAtt.localRotationDeg
              ? [curAtt.localRotationDeg[0], curAtt.localRotationDeg[1], curAtt.localRotationDeg[2]]
              : [item.rotationDeg[0], item.rotationDeg[1], item.rotationDeg[2]];
            const curScale: [number, number, number] = curAtt.scale
              ? [curAtt.scale[0], curAtt.scale[1], curAtt.scale[2]]
              : [item.scale[0], item.scale[1], item.scale[2]];

            const localPosition: [number, number, number] =
              fitOverride?.localPosition ?? (sameParentJoint ? curPos : defOff);
            const localRotationDeg: [number, number, number] =
              fitOverride?.localRotationDeg ?? (sameParentJoint ? curRot : [0, 0, 0]);
            const nextScale: [number, number, number] =
              fitOverride?.scale ?? (sameParentJoint ? curScale : [item.scale[0], item.scale[1], item.scale[2]]);

            const existingKeys = [...(item.attachmentKeys ?? [])].sort(
              (a, b) => a.time - b.time
            );
            // If statically attached before tNow without keys, preserve initial state at t=0
            if (existingKeys.length === 0 && tNow > 0.01) {
              existingKeys.push({
                id: `att_${uid()}`,
                time: 0,
                parentItemId: item.parentItemId ?? null,
                attachJoint: item.attachJoint ?? 'rightHand',
                localPosition: item.parentItemId ? [...item.position] : [0, 0, 0],
                localRotationDeg: item.parentItemId ? [...item.rotationDeg] : [0, 0, 0],
                scale: [...item.scale],
              });
            }

            const nextKey: StoryAttachmentKeyframe = {
              id: `att_${uid()}`,
              time: tNow,
              parentItemId,
              attachJoint,
              localPosition: [...localPosition],
              localRotationDeg: [...localRotationDeg],
              scale: [...nextScale],
            };

            const nearIdx = existingKeys.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
            const nextKeys =
              nearIdx >= 0
                ? existingKeys.map((k, idx) =>
                    idx === nearIdx ? { ...nextKey, id: k.id } : k
                  )
                : [...existingKeys, nextKey].sort((a, b) => a.time - b.time);

            return {
              ...item,
              parentItemId,
              attachJoint,
              position: [...localPosition],
              rotationDeg: [...localRotationDeg],
              scale: [...nextScale],
              attachmentKeys: nextKeys,
            };
          }),
        }),
        { label: `Attach Object (${jointSpec.shortLabel})` }
      );
    },
    [updateStoryScene]
  );

  const handleDetachObjectAtPlayhead = useCallback(
    (itemId: string, opts?: { withPhysicsThrow?: boolean }) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      const sampleGroundY = (x: number, z: number, y: number): number => {
        const hit = viewportActionsRef.current?.getSurfaceHeightBelow(x, z, y + 1.5, itemId);
        return typeof hit === 'number' && Number.isFinite(hit) ? hit : 0;
      };

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const curAtt = evaluateItemAttachmentAtTime(item, tNow);
            const existingKeys = [...(item.attachmentKeys ?? [])].sort(
              (a, b) => a.time - b.time
            );

            // Preserve prior held state at t=0 if user detaches mid-timeline from a static attachment
            if (existingKeys.length === 0 && curAtt.parentItemId && tNow > 0.01) {
              const prevPos = curAtt.localPosition ?? item.position;
              const prevRot = curAtt.localRotationDeg ?? item.rotationDeg;
              const prevScale = curAtt.scale ?? item.scale;
              existingKeys.push({
                id: `att_${uid()}`,
                time: 0,
                parentItemId: curAtt.parentItemId,
                attachJoint: curAtt.attachJoint,
                localPosition: [prevPos[0], prevPos[1], prevPos[2]],
                localRotationDeg: [prevRot[0], prevRot[1], prevRot[2]],
                scale: [prevScale[0], prevScale[1], prevScale[2]],
              });
            }

            const detachKey: StoryAttachmentKeyframe = {
              id: `att_${uid()}`,
              time: tNow,
              parentItemId: null,
              attachJoint: curAtt.attachJoint,
              localPosition: [0, 0, 0],
              localRotationDeg: [0, 0, 0],
              scale: liveWorld ? [...liveWorld.scale] : [...item.scale],
            };

            const nearIdx = existingKeys.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
            const nextKeys =
              tNow <= 0.01 && existingKeys.length <= 1
                ? []
                : nearIdx >= 0
                ? existingKeys.map((k, idx) =>
                    idx === nearIdx ? { ...detachKey, id: k.id } : k
                  )
                : [...existingKeys, detachKey].sort((a, b) => a.time - b.time);

            const worldPos: [number, number, number] = liveWorld
              ? [...liveWorld.position]
              : [...item.position];
            const worldRot: [number, number, number] = liveWorld
              ? [...liveWorld.rotationDeg]
              : [...item.rotationDeg];
            const worldScale: [number, number, number] = liveWorld
              ? [...liveWorld.scale]
              : [...item.scale];

            if (opts?.withPhysicsThrow) {
              const basePhys = item.propPhysics ?? {
                mode: 'dynamic' as const,
                gravityScale: 1.0,
                bounciness: 0.42,
                friction: 0.52,
                throwSpeed: 4.8,
                throwAngleDeg: 32,
                throwYawDeg: 0,
                spinRate: 180,
              };
              const throwPhys = {
                ...basePhys,
                mode: 'dynamic' as const,
                throwSpeed:
                  basePhys.throwSpeed !== undefined && basePhys.throwSpeed > 0.05
                    ? basePhys.throwSpeed
                    : 4.8,
                throwAngleDeg:
                  basePhys.throwAngleDeg !== undefined ? basePhys.throwAngleDeg : 32,
                spinRate: basePhys.spinRate !== undefined ? basePhys.spinRate : 180,
              };

              const baked = bakePropPhysicsKeyframes(
                item,
                throwPhys,
                tNow,
                prev.duration,
                () => `kf_${uid()}`,
                {
                  startPosition: worldPos,
                  startRotationDeg: worldRot,
                  startScale: worldScale,
                  forwardXZ: liveWorld?.forwardXZ,
                  sampleGroundY,
                }
              );

              const preservedBefore = item.keyframes.filter((k) => k.time < tNow - 0.01);
              return {
                ...item,
                parentItemId: nextKeys.length > 0 ? item.parentItemId : null,
                position: worldPos,
                rotationDeg: worldRot,
                scale: worldScale,
                propPhysics: throwPhys,
                attachmentKeys: nextKeys,
                keyframes: [...preservedBefore, ...baked].sort((a, b) => a.time - b.time),
              };
            }

            // Standard clean detach: stamp exact world transform keyframe at tNow so there is zero pop
            const nextKeyframes = upsertKeyframeIntoList(
              item.keyframes,
              {
                position: worldPos,
                rotationDeg: worldRot,
                scale: worldScale,
              },
              'transform',
              tNow,
              0.015
            );

            return {
              ...item,
              parentItemId: nextKeys.length > 0 ? item.parentItemId : null,
              position: worldPos,
              rotationDeg: worldRot,
              scale: worldScale,
              attachmentKeys: nextKeys,
              keyframes: nextKeyframes,
            };
          }),
        }),
        { label: opts?.withPhysicsThrow ? 'Detach & Throw Object' : 'Detach Object' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleUpdateAttachmentOffset = useCallback(
    (
      itemId: string,
      patch: {
        localPosition?: [number, number, number];
        localRotationDeg?: [number, number, number];
        scale?: [number, number, number];
      }
    ) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const evalAtt = evaluateItemAttachmentAtTime(item, tNow);
            if (evalAtt.activeKey && item.attachmentKeys && item.attachmentKeys.length > 0) {
              const targetKeyId = evalAtt.activeKey.id;
              return {
                ...item,
                position: patch.localPosition ?? item.position,
                rotationDeg: patch.localRotationDeg ?? item.rotationDeg,
                scale: patch.scale ?? item.scale,
                attachmentKeys: item.attachmentKeys.map((k) =>
                  k.id !== targetKeyId
                    ? k
                    : {
                        ...k,
                        localPosition: patch.localPosition ?? k.localPosition,
                        localRotationDeg: patch.localRotationDeg ?? k.localRotationDeg,
                        scale: patch.scale ?? k.scale,
                      }
                ),
              };
            }
            return {
              ...item,
              position: patch.localPosition ?? item.position,
              rotationDeg: patch.localRotationDeg ?? item.rotationDeg,
              scale: patch.scale ?? item.scale,
            };
          }),
        }),
        false
      );
    },
    [updateStoryScene]
  );

  const handleDeleteAttachmentKey = useCallback(
    (itemId: string, attachKeyId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const remaining = (item.attachmentKeys ?? []).filter((k) => k.id !== attachKeyId);
            return {
              ...item,
              attachmentKeys: remaining,
              parentItemId: remaining.length === 0 ? null : item.parentItemId,
            };
          }),
        }),
        { label: 'Delete Attachment Key' }
      );
    },
    [updateStoryScene]
  );

  const handleKeyItemTransform = useCallback(
    (itemId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId || item.kind === 'audio') return item;
            const evalAtt = evaluateItemAttachmentAtTime(item, tNow);
            if (evalAtt.parentItemId) {
              // Key the current bone-local placement if currently attached
              const attPos = evalAtt.localPosition ?? item.position;
              const attRot = evalAtt.localRotationDeg ?? item.rotationDeg;
              const attScale = evalAtt.scale ?? item.scale;
              const nextKey: StoryAttachmentKeyframe = {
                id: `att_${uid()}`,
                time: tNow,
                parentItemId: evalAtt.parentItemId,
                attachJoint: evalAtt.attachJoint,
                localPosition: [attPos[0], attPos[1], attPos[2]],
                localRotationDeg: [attRot[0], attRot[1], attRot[2]],
                scale: [attScale[0], attScale[1], attScale[2]],
              };
              const existing = [...(item.attachmentKeys ?? [])].sort((a, b) => a.time - b.time);
              const nearIdx = existing.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
              const nextKeys =
                nearIdx >= 0
                  ? existing.map((k, idx) => (idx === nearIdx ? { ...nextKey, id: k.id } : k))
                  : [...existing, nextKey].sort((a, b) => a.time - b.time);
              return { ...item, attachmentKeys: nextKeys };
            }
            const pos = liveWorld ? liveWorld.position : item.position;
            const rot = liveWorld ? liveWorld.rotationDeg : item.rotationDeg;
            const scl = liveWorld ? liveWorld.scale : item.scale;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? pos : [0, 0, 0],
                  rotationDeg: layer.isBase ? rot : [0, 0, 0],
                  scale: layer.isBase ? scl : [1, 1, 1],
                },
                'transform',
                tNow,
                0.015
              ),
            }));
          }),
        }),
        { label: 'Key Object Transform' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleBakePropPhysics = useCallback(
    (itemId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const curItem = sceneState.items.find((i) => i.id === itemId);
      if (curItem) {
        const curAtt = evaluateItemAttachmentAtTime(curItem, tNow);
        if (curAtt.parentItemId) {
          handleDetachObjectAtPlayhead(itemId, { withPhysicsThrow: true });
          return;
        }
      }
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      const sampleGroundY = (x: number, z: number, y: number): number => {
        const hit = viewportActionsRef.current?.getSurfaceHeightBelow(x, z, y + 1.5, itemId);
        return typeof hit === 'number' && Number.isFinite(hit) ? hit : 0;
      };
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const phys = {
              mode: 'dynamic' as const,
              gravityScale: item.propPhysics?.gravityScale ?? 1.0,
              bounciness: item.propPhysics?.bounciness ?? 0.42,
              friction: item.propPhysics?.friction ?? 0.55,
              throwSpeed: item.propPhysics?.throwSpeed ?? 0,
              throwAngleDeg: item.propPhysics?.throwAngleDeg ?? 25,
              throwYawDeg: item.propPhysics?.throwYawDeg ?? 0,
              spinRate: item.propPhysics?.spinRate ?? 90,
            };
            const baked = bakePropPhysicsKeyframes(
              item,
              phys,
              tNow,
              prev.duration,
              () => `kf_${uid()}`,
              {
                startPosition: liveWorld?.position,
                startRotationDeg: liveWorld?.rotationDeg,
                startScale: liveWorld?.scale,
                forwardXZ: liveWorld?.forwardXZ,
                sampleGroundY,
              }
            );
            const preservedBefore = item.keyframes.filter((k) => k.time < tNow - 0.01);
            return {
              ...item,
              propPhysics: phys,
              keyframes: [...preservedBefore, ...baked].sort((a, b) => a.time - b.time),
            };
          }),
        }),
        { label: 'Simulate & Bake Prop Physics' }
      );
    },
    [handleDetachObjectAtPlayhead, sceneState.items, updateStoryScene]
  );

  const handleCollisionTriggered = useCallback(
    (sourceItemId: string, ruleId: string) => {
      const srcItem = sceneState.items.find((i) => i.id === sourceItemId);
      const rule = srcItem?.collisionRules?.find((r) => r.id === ruleId);
      if (!rule) return;

      if (rule.actionKind === 'motion' && rule.motionSlot) {
        const targetChar =
          srcItem?.kind === 'character'
            ? srcItem
            : sceneState.items.find((i) => i.id === rule.targetItemId && i.kind === 'character') ??
              activeCharacter;
        if (targetChar) {
          updateStoryScene(
            (prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === targetChar.id ? { ...it, animSlot: rule.motionSlot! } : it
              ),
            }),
            false
          );
        }
      } else if (rule.actionKind === 'expression' && rule.expressionId) {
        const targetChar =
          srcItem?.kind === 'character'
            ? srcItem
            : sceneState.items.find((i) => i.id === rule.targetItemId && i.kind === 'character') ??
              activeCharacter;
        if (targetChar) {
          updateStoryScene(
            (prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === targetChar.id ? { ...it, expressionId: rule.expressionId } : it
              ),
            }),
            false
          );
        }
      } else if (rule.actionKind === 'sound' && rule.audioClipId) {
        void (async () => {
          const res = await AudioEngine.getClipBuffer(rule.audioClipId!);
          if (!res.buffer) return;
          const ctx = AudioEngine.getContext();
          if (!ctx) return;
          if (ctx.state === 'suspended') await ctx.resume();
          const src = ctx.createBufferSource();
          src.buffer = res.buffer;
          src.connect(ctx.destination);
          src.start(0);
        })();
      }
    },
    [activeCharacter, sceneState.items, updateStoryScene]
  );

  const handleSelectTimelineTarget = useCallback(
    (target: TimelineSelectionTarget) => {
      if (!target) {
        setModifyContext((prev) => {
          if (!prev) return prev;
          if (
            prev.kind === 'motionClip' ||
            prev.kind === 'keyframe' ||
            prev.kind === 'cameraLookCue' ||
            prev.kind === 'beat'
          ) {
            return null;
          }
          if (prev.kind === 'sceneItem') {
            const it = sceneState.items.find((i) => i.id === prev.itemId);
            if (it?.kind === 'audio') return null;
          }
          return prev;
        });
        return;
      }
      if (target.kind === 'motionClip') {
        setSelectedIds([target.itemId]);
        setModifyContext({
          kind: 'motionClip',
          itemId: target.itemId,
          stepId: target.stepId,
        });
      } else if (target.kind === 'keyframe') {
        setSelectedIds([target.itemId]);
        setModifyContext({
          kind: 'keyframe',
          itemId: target.itemId,
          keyframeId: target.keyframeId,
        });
      } else if (target.kind === 'audioClip') {
        setSelectedIds([target.itemId]);
        setModifyContext({ kind: 'sceneItem', itemId: target.itemId });
      } else if (target.kind === 'speechClip') {
        setSelectedIds([target.charId]);
      } else if (target.kind === 'cameraLookCue') {
        setModifyContext({ kind: 'cameraLookCue', cueId: target.cueId });
      } else if (target.kind === 'beat') {
        setModifyContext({ kind: 'beat', beatId: target.beatId });
      }
    },
    [sceneState.items]
  );

  // Active Motion Chain sequenced playback loop (from ANIMATE panel quick preview)
  useEffect(() => {
    if (!isPlayingChain || !activeCharacter) return;
    const chain = activeCharacter.motionChain ?? [];
    if (chain.length === 0) {
      setIsPlayingChain(false);
      return;
    }

    let stepIdx = 0;
    const charId = activeCharacter.id;
    const applyStep = (idx: number) => {
      const s = chain[idx];
      if (!s) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  animSlot: s.slot,
                  animSpeed: s.speed,
                  animMirror: s.mirror,
                  puppetPose: undefined,
                }
              : it
          ),
        }),
        false
      );
    };

    applyStep(0);
    const intervalId = window.setInterval(() => {
      stepIdx += 1;
      if (stepIdx >= chain.length) {
        if (activeCharacter.motionChainLoop) {
          stepIdx = 0;
        } else {
          setIsPlayingChain(false);
          return;
        }
      }
      applyStep(stepIdx);
    }, 2200);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    isPlayingChain,
    activeCharacter?.id,
    activeCharacter?.motionChain,
    activeCharacter?.motionChainLoop,
    updateStoryScene,
  ]);

  // Speech / Audio Preview driver (timed word lip-sync + audio envelope head/brow acting)
  const handlePreviewSpeech = useCallback(async () => {
    if (isSpeakingPreview) {
      stopSpeechPreview();
      return;
    }
    if (!activeCharacter) return;
    const targetId = activeCharacter.id;
    const text = activeCharacter.dialogueText?.trim() ?? '';
    const clipId = activeCharacter.speechAudioClipId;
    if (!text && !clipId) return;

    setIsSpeakingPreview(true);
    setSpeakingTargetId(targetId);

    const startPerformanceLoop = (durationMs: number, audioEnv?: Float32Array) => {
      const durationSec = Math.max(0.4, durationMs / 1000);
      const effectiveText = text || 'oh ah m ba la oo ee';
      const track = buildDialoguePerformanceTrack(effectiveText, durationSec, audioEnv);
      const startedAt = performance.now();

      const applyFrame = () => {
        const elapsedSec = (performance.now() - startedAt) / 1000;
        const evalPerf = evaluateDialoguePerformanceAtSec(
          track,
          elapsedSec,
          audioEnv,
          sceneState.customVisemeOverrides
        );
        setSpeakingMouth(evalPerf.mouth);
        setSpeakingMeta({
          energy: evalPerf.energy,
          headPitchMod: evalPerf.headPitchMod,
          headYawMod: evalPerf.headYawMod,
          headRollMod: evalPerf.headRollMod,
          browRaiseMod: evalPerf.browRaiseMod,
        });
        if (elapsedSec * 1000 >= durationMs) {
          stopSpeechPreview();
        }
      };
      applyFrame();
      speechTimerRef.current = window.setInterval(applyFrame, 33);
    };

    if (clipId) {
      const res = await AudioEngine.getClipBuffer(clipId);
      if (res.buffer) {
        const ctx = AudioEngine.getContext();
        if (ctx) {
          if (ctx.state === 'suspended') await ctx.resume();
          const chData = res.buffer.getChannelData(0);
          const audioEnv = computeEnvelope(chData, res.buffer.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = res.buffer;
          src.connect(ctx.destination);
          src.onended = () => stopSpeechPreview();
          src.start(0);
          speechAudioRef.current = src;
          startPerformanceLoop(Math.max(400, res.buffer.duration * 1000), audioEnv);
          return;
        }
      }
    }

    const estMs = Math.max(900, estimateDialogueDurationSec(text) * 1000);
    if (text && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.onend = () => stopSpeechPreview();
        utter.onerror = () => stopSpeechPreview();
        window.speechSynthesis.speak(utter);
        startPerformanceLoop(estMs);
        return;
      } catch {
        // fallback timer below
      }
    }

    startPerformanceLoop(estMs);
  }, [activeCharacter, isSpeakingPreview, sceneState.customVisemeOverrides, stopSpeechPreview]);

  // Voice Studio & Timeline Lip-Sync Clip Handlers
  const handleOpenVoiceStudio = useCallback((mode: StoryVoiceSourceKind, charId: string) => {
    setSelectedIds([charId]);
    setLeftTab('animate');
    setAnimateSubTab('face');
    setModifyContext({ kind: 'voiceStudio', mode, characterId: charId });
  }, []);

  const handleInsertSpeechClip = useCallback(
    (
      charId: string,
      clip: StorySpeechTrackClip,
      insertMode: 'voiceOnly' | 'phonemesOnly' | 'voiceAndPhonemes',
      options?: { autoReactFace?: boolean; audioEnv?: Float32Array | null }
    ) => {
      updateStoryScene(
        (prev) => {
          const curDur = Math.max(1, prev.duration);
          const startSec = clampNum(clip.startTimeNorm, 0, 0.98) * curDur;
          const endSec = startSec + Math.max(0.3, clip.durationSec);
          const nextDuration = endSec > curDur ? Math.ceil(endSec + 0.5) : curDur;
          const adjustedStartNorm = clampNum(startSec / nextDuration, 0, 0.98);
          const placedClip: StorySpeechTrackClip = {
            ...clip,
            startTimeNorm: adjustedStartNorm,
          };

          let addedReactions = false;

          const items = prev.items.map((it) => {
            if (it.id !== charId) return it;
            const existing = [...(it.speechClips ?? [])];
            let effectiveClip = placedClip;
            let nextClips: StorySpeechTrackClip[];

            // If inserting phonemes right where a voice-only clip sits, merge them neatly!
            if (insertMode === 'phonemesOnly') {
              const mergeIdx = existing.findIndex(
                (c) =>
                  c.audioClipId &&
                  c.words.length === 0 &&
                  Math.abs(c.startTimeNorm * curDur - startSec) < 0.45
              );
              if (mergeIdx >= 0) {
                const target = existing[mergeIdx];
                effectiveClip = {
                  ...target,
                  startTimeNorm: clampNum((target.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                  dialogueText: placedClip.dialogueText,
                  words: placedClip.words,
                  durationSec: Math.max(target.durationSec, placedClip.durationSec),
                };
                existing[mergeIdx] = effectiveClip;
                nextClips = existing;
              } else {
                const rescaled =
                  nextDuration !== curDur
                    ? existing.map((c) => ({
                        ...c,
                        startTimeNorm: clampNum((c.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                      }))
                    : existing;
                nextClips = [...rescaled, placedClip];
              }
            } else {
              // If scene duration expanded, rescale existing clip startTimeNorm so they stay at exact timestamps
              const rescaled =
                nextDuration !== curDur
                  ? existing.map((c) => ({
                      ...c,
                      startTimeNorm: clampNum((c.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                    }))
                  : existing;
              nextClips = [...rescaled, placedClip];
            }

            let updatedItem: StorySceneItem = {
              ...it,
              speechClips: nextClips,
            };

            if (options?.autoReactFace) {
              const reactKfs = generateVocalReactionKeyframes({
                clip: effectiveClip,
                sceneDurationSec: nextDuration,
                audioEnv: options.audioEnv,
                baseExpressionId: it.expressionId ?? 'neutral',
                baseFaceParams: it.faceParams,
                baseHeadPose: it.faceHeadPose,
              });
              if (reactKfs.length > 0) {
                addedReactions = true;
                const activeLayer = getActiveTargetLayer(updatedItem);
                const prefix = `kf_vreact_${effectiveClip.id}_`;
                const kept = (activeLayer.keyframes ?? []).filter(
                  (k) => !k.id.startsWith(prefix)
                );
                const mergedKfs = [...kept, ...reactKfs].sort((a, b) => a.time - b.time);
                updatedItem = commitLayerPatchToItem(updatedItem, activeLayer.id, (layer) => ({
                  ...layer,
                  keyframes: mergedKfs,
                }));
              }
            }

            return updatedItem;
          });

          return {
            ...prev,
            duration: nextDuration,
            timelineVisibleTracks: {
              ...(prev.timelineVisibleTracks ?? {}),
              audio: true,
              ...(addedReactions ? { emotions: true } : {}),
            },
            items,
          };
        },
        {
          label:
            insertMode === 'voiceOnly'
              ? 'Insert Voice to Timeline'
              : insertMode === 'phonemesOnly'
              ? 'Insert Phonemes to Timeline'
              : 'Insert Voice & Lip-Sync',
        }
      );
    },
    [updateStoryScene]
  );

  const handleMoveSpeechClip = useCallback(
    (charId: string, clipId: string, nextStartNorm: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id === clipId
                      ? { ...sc, startTimeNorm: clampNum(nextStartNorm, 0, 0.98) }
                      : sc
                  ),
                }
          ),
        }),
        { label: 'Move Speech Clip', coalesceKey: `story:speechMove:${clipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateSpeechClipWords = useCallback(
    (charId: string, clipId: string, nextWords: DialogueWord[]) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id === clipId ? { ...sc, words: nextWords } : sc
                  ),
                }
          ),
        }),
        { label: 'Re-Time Speech Words & Phonemes', coalesceKey: `story:speechTiming:${clipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleGenerateSpeechClipReactions = useCallback(
    (charId: string, clipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      if (!charItem || !clip) return;

      void buildVocalReactionsForClip({
        clip,
        sceneDurationSec: Math.max(0.5, sceneState.duration),
        baseExpressionId: charItem.expressionId ?? 'neutral',
        baseFaceParams: charItem.faceParams,
        baseHeadPose: charItem.faceHeadPose,
      }).then((reactKfs) => {
        if (reactKfs.length === 0) return;
        updateStoryScene(
          (prev) => ({
            ...prev,
            timelineVisibleTracks: {
              ...(prev.timelineVisibleTracks ?? {}),
              emotions: true,
            },
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const activeLayer = getActiveTargetLayer(it);
              const prefix = `kf_vreact_${clipId}_`;
              const kept = (activeLayer.keyframes ?? []).filter((k) => !k.id.startsWith(prefix));
              const mergedKfs = [...kept, ...reactKfs].sort((a, b) => a.time - b.time);
              return commitLayerPatchToItem(it, activeLayer.id, (layer) => ({
                ...layer,
                keyframes: mergedKfs,
              }));
            }),
          }),
          { label: 'Auto-Generate Vocal Expressions' }
        );
      });
    },
    [sceneState.duration, sceneState.items, updateStoryScene]
  );

  const handleApplyCharacterExpression = useCallback(
    (charId: string, expressionId: string) => {
      stopSpeechPreview();
      setSelectedFaceRegion(null);
      setIsExpressionPresetMode(true);
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const activeLayer = getActiveTargetLayer(it);
            const updatedBase = activeLayer.isBase
              ? { ...it, expressionId, visemeId: 'rest', faceParams: undefined }
              : { ...it, expressionId, visemeId: 'rest' };
            return commitLayerPatchToItem(updatedBase, activeLayer.id, (layer) => {
              const hasFaceKfs = layer.keyframes.some(
                (k) =>
                  k.kind === 'face' ||
                  Boolean(k.expressionId) ||
                  Boolean(k.faceParams) ||
                  Boolean(k.visemeId) ||
                  Boolean(k.mouthShape)
              );
              const nextLayer = {
                ...layer,
                expressionId,
                visemeId: 'rest',
                faceParams: undefined,
              };
              if (prev.autoKey || isRecording || hasFaceKfs) {
                nextLayer.keyframes = upsertKeyframeIntoList(
                  layer.keyframes,
                  {
                    position: layer.isBase ? it.position : [0, 0, 0],
                    rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                    scale: layer.isBase ? it.scale : [1, 1, 1],
                    puppetPose: layer.puppetPose,
                    handPoses: layer.handPoses,
                    expressionId,
                    visemeId: 'rest',
                    faceParams: undefined,
                  },
                  'face',
                  tNow,
                  0.025
                );
              }
              return nextLayer;
            });
          }),
        }),
        { label: `Set Expression: ${expressionId}` }
      );
      setSelectedIds([charId]);
      if (modifyContext?.kind === 'viseme') {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [isRecording, modifyContext, stopSpeechPreview, updateStoryScene]
  );

  const handleResetFaceToNeutral = useCallback(
    (charId: string) => {
      stopSpeechPreview();
      setSelectedFaceRegion(null);
      setIsExpressionPresetMode(true);
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const isOpenMouthOverride = (ov?: Partial<MouthShape>) =>
        Boolean(ov && ((ov.openAh ?? 0) > 0.02 || (ov.jawBoneAmount ?? 0) > 0.02));
      updateStoryScene(
        (prev) => {
          const nextSceneVisemes = { ...(prev.customVisemeOverrides ?? {}) };
          if (isOpenMouthOverride(nextSceneVisemes.rest)) {
            delete nextSceneVisemes.rest;
          }
          return {
            ...prev,
            customVisemeOverrides: nextSceneVisemes,
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const noSpeech = (it.speechClips?.length ?? 0) === 0;
              const nextCharDefs = it.characterVisemeDefaults
                ? { ...it.characterVisemeDefaults }
                : undefined;
              if (nextCharDefs && isOpenMouthOverride(nextCharDefs.rest)) {
                delete nextCharDefs.rest;
              }
              const stripFaceFields = (k: StorySceneKeyframe): StorySceneKeyframe => {
                const copy = { ...k };
                delete copy.expressionId;
                delete copy.faceParams;
                delete copy.mouthShape;
                delete copy.faceHeadPose;
                copy.visemeId = 'rest';
                return copy;
              };
              const resetKfs = (list: StorySceneKeyframe[]) => {
                if (noSpeech) {
                  return list
                    .filter((k) => k.kind !== 'face')
                    .map(stripFaceFields);
                }
                const cleaned = list.map((k) => {
                  if (Math.abs(k.time - tNow) <= 0.03 || k.visemeId || k.mouthShape) {
                    const copy = { ...k };
                    delete copy.mouthShape;
                    if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                    return copy;
                  }
                  return k;
                });
                return upsertKeyframeIntoList(
                  cleaned,
                  {
                    position: it.position,
                    rotationDeg: it.rotationDeg,
                    scale: it.scale,
                    puppetPose: it.puppetPose,
                    handPoses: it.handPoses,
                    expressionId: 'neutral',
                    visemeId: 'rest',
                    faceParams: undefined,
                    faceHeadPose: undefined,
                  },
                  'face',
                  tNow,
                  0.025
                );
              };
              const nextLayers = (it.animationLayers ?? []).map((layer) => ({
                ...layer,
                expressionId: 'neutral',
                visemeId: 'rest',
                faceParams: undefined,
                faceHeadPose: undefined,
                keyframes: noSpeech
                  ? layer.keyframes.filter((k) => k.kind !== 'face').map(stripFaceFields)
                  : layer.isBase
                  ? resetKfs(layer.keyframes)
                  : layer.keyframes.map((k) => {
                      const copy = { ...k };
                      delete copy.mouthShape;
                      if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                      return copy;
                    }),
              }));
              return {
                ...it,
                expressionId: 'neutral',
                visemeId: 'rest',
                faceParams: undefined,
                faceHeadPose: undefined,
                ...(nextCharDefs ? { characterVisemeDefaults: nextCharDefs } : {}),
                keyframes: resetKfs(it.keyframes ?? []),
                animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
              };
            }),
          };
        },
        { label: 'Reset Face to Neutral' }
      );
      setSelectedIds([charId]);
      if (modifyContext?.kind === 'viseme') {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [modifyContext, stopSpeechPreview, updateStoryScene]
  );

  const handleDeleteSpeechClip = useCallback(
    (charId: string, clipId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const remainingSpeech = (it.speechClips ?? []).filter((sc) => sc.id !== clipId);
            const noSpeechLeft = remainingSpeech.length === 0;
            const reactPrefix = `kf_vreact_${clipId}_`;
            const cleanKf = (k: StorySceneKeyframe): StorySceneKeyframe => {
              if (!noSpeechLeft) return k;
              const copy = { ...k };
              if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
              delete copy.mouthShape;
              return copy;
            };
            const nextLayers = (it.animationLayers ?? []).map((layer) => ({
              ...layer,
              ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
              keyframes: layer.keyframes
                .filter((k) => !k.id.startsWith(reactPrefix))
                .map(cleanKf),
            }));
            return {
              ...it,
              speechClips: remainingSpeech,
              ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
              keyframes: (it.keyframes ?? [])
                .filter((k) => !k.id.startsWith(reactPrefix))
                .map(cleanKf),
              animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
            };
          }),
        }),
        { label: 'Remove Speech Clip' }
      );
      if (modifyContext?.kind === 'viseme' && modifyContext.speechClipId === clipId) {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [modifyContext, updateStoryScene]
  );

  const handleSelectTimelinePhoneme = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      phonemeId: string,
      centerTimeNorm: number
    ) => {
      setIsPlaying(false);
      setPlayhead(centerTimeNorm);
      if (audioScrubEnabled) {
        playStoryAudioScrubGrain(sceneState, centerTimeNorm);
      }
      setSelectedIds([charId]);
      setLeftTab('animate');
      setAnimateSubTab('face');
      setModifyContext({
        kind: 'viseme',
        visemeId: phonemeId,
        characterId: charId,
        speechClipId: clipId,
        wordId,
        chipId,
      });
    },
    [audioScrubEnabled, sceneState]
  );

  const handleUpdateTimelineChipPhoneme = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      nextPhonemeId: string
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId
                      ? sc
                      : {
                          ...sc,
                          words: sc.words.map((w) =>
                            w.id !== wordId
                              ? w
                              : {
                                  ...w,
                                  chips: w.chips.map((c) =>
                                    c.id !== chipId
                                      ? c
                                      : { ...c, phoneme: nextPhonemeId, custom: undefined }
                                  ),
                                }
                          ),
                        }
                  ),
                }
          ),
        }),
        { label: 'Change Timeline Phoneme' }
      );
      setModifyContext((prev) =>
        prev?.kind === 'viseme' && prev.chipId === chipId
          ? { ...prev, visemeId: nextPhonemeId }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleUpdateTimelineChipShape = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      patch: Partial<MouthShape>
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const charLib = buildCharacterPhonemeLibrary(it, prev.customVisemeOverrides);
            return {
              ...it,
              speechClips: (it.speechClips ?? []).map((sc) =>
                sc.id !== clipId
                  ? sc
                  : {
                      ...sc,
                      words: sc.words.map((w) =>
                        w.id !== wordId
                          ? w
                          : {
                              ...w,
                              chips: w.chips.map((c) => {
                                if (c.id !== chipId) return c;
                                const baseShape =
                                  charLib.find((p) => p.id === c.phoneme)?.shape ??
                                  charLib[0].shape;
                                return {
                                  ...c,
                                  custom: {
                                    ...baseShape,
                                    ...(c.custom ?? {}),
                                    ...patch,
                                  },
                                };
                              }),
                            }
                      ),
                    }
              ),
            };
          }),
        }),
        { label: 'Edit Timeline Phoneme Mouth', coalesceKey: `story:chipShape:${chipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleResetTimelineChipShape = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId
                      ? sc
                      : {
                          ...sc,
                          words: sc.words.map((w) =>
                            w.id !== wordId
                              ? w
                              : {
                                  ...w,
                                  chips: w.chips.map((c) =>
                                    c.id !== chipId ? c : { ...c, custom: undefined }
                                  ),
                                }
                          ),
                        }
                  ),
                }
          ),
        }),
        { label: 'Reset Timeline Phoneme Mouth' }
      );
    },
    [updateStoryScene]
  );

  const handleSplitTimelineChip = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      const word = clip?.words.find((w) => w.id === wordId);
      const chip = word?.chips.find((c) => c.id === chipId);
      if (!clip || !word || !chip) return;
      const res = splitSpeechPhonemeChip(clip.words, wordId, chipId);
      if (!res.newChipId) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId ? sc : { ...sc, words: res.words }
                  ),
                }
          ),
        }),
        { label: 'Split Timeline Phoneme' }
      );
      const dur = Math.max(0.5, sceneState.duration);
      const centerSec = word.start + res.centerFrac * Math.max(0.02, word.end - word.start);
      const centerNorm = clampNum(clip.startTimeNorm + centerSec / dur, 0, 1);
      handleSelectTimelinePhoneme(charId, clipId, wordId, res.newChipId, chip.phoneme, centerNorm);
    },
    [handleSelectTimelinePhoneme, sceneState.duration, sceneState.items, updateStoryScene]
  );

  const handleDeleteTimelineChip = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      const word = clip?.words.find((w) => w.id === wordId);
      if (!clip || !word || word.chips.length <= 1) return;
      const res = deleteSpeechPhonemeChip(clip.words, wordId, chipId);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId ? sc : { ...sc, words: res.words }
                  ),
                }
          ),
        }),
        { label: 'Delete Timeline Phoneme' }
      );
      if (res.fallbackChipId && res.fallbackPhoneme) {
        const dur = Math.max(0.5, sceneState.duration);
        const midSec = (word.start + word.end) * 0.5;
        handleSelectTimelinePhoneme(
          charId,
          clipId,
          wordId,
          res.fallbackChipId,
          res.fallbackPhoneme,
          clampNum(clip.startTimeNorm + midSec / dur, 0, 1)
        );
      }
    },
    [handleSelectTimelinePhoneme, sceneState.duration, sceneState.items, updateStoryScene]
  );

  // Sync live puppet pose with active target layer & its pose keyframes when auto-key is off
  const syncPuppetPoseInLayer = useCallback(
    (
      item: StorySceneItem,
      nextPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined,
      autoKeyEnabled: boolean,
      tNow: number
    ): StorySceneItem => {
      const activeLayer = getActiveTargetLayer(item);
      return commitLayerPatchToItem(item, activeLayer.id, (layer) => {
        const updatedLayer: StoryAnimationLayer = { ...layer, puppetPose: nextPose };
        const defaultPos: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.position : [0, 0, 0];
        const defaultRot: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.rotationDeg : [0, 0, 0];
        const defaultScale: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.scale : [1, 1, 1];

        if (autoKeyEnabled || isRecording) {
          if (nextPose) {
            updatedLayer.keyframes = upsertKeyframeIntoList(
              layer.keyframes,
              {
                position: defaultPos,
                rotationDeg: defaultRot,
                scale: defaultScale,
                puppetPose: nextPose,
                handPoses: layer.handPoses,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              'pose',
              tNow,
              isRecording ? 0.018 : 0.025
            );
          }
          return updatedLayer;
        }
        const poseKfs = layer.keyframes.filter((k) => Boolean(k.puppetPose));
        if (poseKfs.length === 1) {
          const targetId = poseKfs[0].id;
          updatedLayer.keyframes = layer.keyframes.map((k) =>
            k.id === targetId
              ? { ...k, puppetPose: nextPose ? { ...nextPose } : undefined }
              : k
          );
        } else if (poseKfs.length > 1) {
          if (nextPose) {
            updatedLayer.keyframes = upsertKeyframeIntoList(
              layer.keyframes,
              {
                position: defaultPos,
                rotationDeg: defaultRot,
                scale: defaultScale,
                puppetPose: nextPose,
                handPoses: layer.handPoses,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              'pose',
              tNow,
              0.03
            );
          } else {
            updatedLayer.keyframes = layer.keyframes.map((k) =>
              k.puppetPose ? { ...k, puppetPose: undefined } : k
            );
          }
        }
        return updatedLayer;
      });
    },
    [isRecording, upsertKeyframeIntoList]
  );

  // Sync both puppetPose AND handPoses into the active layer & pose/hand keyframes
  // (works even when Auto-Key is off and existing beats/keyframes are on the timeline).
  const syncPuppetPoseAndHandsInLayer = useCallback(
    (
      item: StorySceneItem,
      nextPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined,
      nextHands: { left?: StoryHandPose; right?: StoryHandPose } | undefined,
      autoKeyEnabled: boolean,
      tNow: number
    ): StorySceneItem => {
      const activeLayer = getActiveTargetLayer(item);
      return commitLayerPatchToItem(item, activeLayer.id, (layer) => {
        const resolvedHands = nextHands ?? layer.handPoses;
        const updatedLayer: StoryAnimationLayer = {
          ...layer,
          puppetPose: nextPose,
          ...(nextHands !== undefined ? { handPoses: nextHands } : {}),
        };
        const defaultPos: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.position : [0, 0, 0];
        const defaultRot: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.rotationDeg : [0, 0, 0];
        const defaultScale: [number, number, number] =
          layer.isBase || layer.blendMode === 'override' ? item.scale : [1, 1, 1];
        const tol = isRecording ? 0.018 : 0.025;

        if (autoKeyEnabled || isRecording) {
          if (nextPose || nextHands !== undefined) {
            updatedLayer.keyframes = upsertKeyframeIntoList(
              layer.keyframes,
              {
                position: defaultPos,
                rotationDeg: defaultRot,
                scale: defaultScale,
                puppetPose: nextPose,
                handPoses: resolvedHands,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              'pose',
              tNow,
              tol
            );
          }
          return updatedLayer;
        }

        let kfs = layer.keyframes;
        const poseKfs = kfs.filter((k) => Boolean(k.puppetPose));
        if (poseKfs.length === 1) {
          const targetId = poseKfs[0].id;
          kfs = kfs.map((k) =>
            k.id === targetId
              ? {
                  ...k,
                  puppetPose: nextPose ? { ...nextPose } : undefined,
                  ...(nextHands !== undefined ? { handPoses: { ...nextHands } } : {}),
                }
              : k
          );
        } else if (poseKfs.length > 1) {
          if (nextPose) {
            kfs = upsertKeyframeIntoList(
              kfs,
              {
                position: defaultPos,
                rotationDeg: defaultRot,
                scale: defaultScale,
                puppetPose: nextPose,
                handPoses: resolvedHands,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              'pose',
              tNow,
              0.03
            );
          } else {
            kfs = kfs.map((k) =>
              k.puppetPose
                ? {
                    ...k,
                    puppetPose: undefined,
                    ...(nextHands !== undefined ? { handPoses: { ...nextHands } } : {}),
                  }
                : k
            );
          }
        } else if (nextHands !== undefined) {
          const handKfs = kfs.filter((k) => Boolean(k.handPoses));
          if (handKfs.length === 1) {
            const targetId = handKfs[0].id;
            kfs = kfs.map((k) =>
              k.id === targetId ? { ...k, handPoses: { ...nextHands } } : k
            );
          } else if (handKfs.length > 1) {
            kfs = upsertKeyframeIntoList(
              kfs,
              {
                position: defaultPos,
                rotationDeg: defaultRot,
                scale: defaultScale,
                puppetPose: nextPose,
                handPoses: resolvedHands,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              'pose',
              tNow,
              0.03
            );
          }
        }
        updatedLayer.keyframes = kfs;
        return updatedLayer;
      });
    },
    [isRecording, upsertKeyframeIntoList]
  );

  // Puppet Joint Edits (respects Auto-Key, Live Record, and Active Target Layer!)
  const handleUpdatePuppetJoint = useCallback(
    (
      itemId: string,
      part: StoryPuppetPartId,
      patch: Partial<StoryPuppetJointPose>,
      mirrorToOpposite = false
    ) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const prevPose = activeLayer.puppetPose ?? {};
            const curJoint = prevPose[part] ?? { ...EMPTY_PUPPET_JOINT_POSE };
            const nextJoint = { ...curJoint, ...patch };
            const nextPose = { ...prevPose, [part]: nextJoint };

            const partDef = STORY_PUPPET_PARTS.find((p) => p.id === part);
            if ((mirrorToOpposite || item.puppetSymmetry) && partDef?.oppositeId) {
              nextPose[partDef.oppositeId] = {
                rxDeg: nextJoint.rxDeg,
                ryDeg: -nextJoint.ryDeg,
                rzDeg: -nextJoint.rzDeg,
                offsetX: -nextJoint.offsetX,
                offsetY: nextJoint.offsetY,
                offsetZ: nextJoint.offsetZ,
              };
            }
            return syncPuppetPoseInLayer(item, nextPose, Boolean(prev.autoKey), tNow);
          }),
        }),
        {
          label: 'Pose Joint',
          coalesceKey: isRecording ? 'story:liveRecord' : `story:joint:${itemId}:${part}`,
          coalesceWindowMs: isRecording ? 1500 : 600,
        }
      );
    },
    [isRecording, syncPuppetPoseInLayer, updateStoryScene]
  );

  const handleBatchUpdatePuppetJoints = useCallback(
    (
      itemId: string,
      updates: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>,
      mirrorToOpposite = false,
      ignoreSymmetry = false
    ) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const nextPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
              ...(activeLayer.puppetPose ?? {}),
            };
            for (const [rawPart, patch] of Object.entries(updates) as [
              StoryPuppetPartId,
              Partial<StoryPuppetJointPose> | undefined,
            ][]) {
              if (!patch) continue;
              const curJoint = nextPose[rawPart] ?? { ...EMPTY_PUPPET_JOINT_POSE };
              const nextJoint = { ...curJoint, ...patch };
              nextPose[rawPart] = nextJoint;
              const partDef = STORY_PUPPET_PARTS.find((p) => p.id === rawPart);
              if (!ignoreSymmetry && (mirrorToOpposite || item.puppetSymmetry) && partDef?.oppositeId) {
                nextPose[partDef.oppositeId] = {
                  rxDeg: nextJoint.rxDeg,
                  ryDeg: -nextJoint.ryDeg,
                  rzDeg: -nextJoint.rzDeg,
                  offsetX: -nextJoint.offsetX,
                  offsetY: nextJoint.offsetY,
                  offsetZ: nextJoint.offsetZ,
                };
              }
            }
            return syncPuppetPoseInLayer(item, nextPose, Boolean(prev.autoKey), tNow);
          }),
        }),
        {
          label: 'Pose Limb IK',
          coalesceKey: isRecording ? 'story:liveRecord' : `story:ik:${itemId}`,
          coalesceWindowMs: isRecording ? 1500 : 600,
        }
      );
    },
    [isRecording, syncPuppetPoseInLayer, updateStoryScene]
  );

  const handleJoinSmartSnapAnchor = useCallback(
    (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
      opts?: {
        contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
      }
    ): boolean => {
      return (
        viewportActionsRef.current?.joinSmartSnapAnchor(charId, anchorId, limbChoice, opts) ?? false
      );
    },
    []
  );

  const handleSaveCustomSmartSnapJoin = useCallback(
    (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
    ): boolean => {
      const captured =
        viewportActionsRef.current?.captureCustomSmartSnapJoin(charId, anchorId, limbChoice) ?? [];
      if (captured.length === 0) return false;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const prevSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            const nextCustom: Record<string, StoryCustomSmartSnapJoin> = {
              ...(prevSnap.customJoins ?? {}),
            };
            for (const entry of captured) {
              nextCustom[getCustomJoinKey(entry.anchorId, entry.limbId)] = entry;
            }
            return {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...prevSnap,
                  customJoins: nextCustom,
                },
              },
            };
          }),
        }),
        { label: 'Save Custom Smart Snap Join' }
      );
      return true;
    },
    [updateStoryScene]
  );

  const handleMirrorCustomSmartSnapJoin = useCallback(
    (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice: 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot'
    ): StoryCustomSmartSnapJoin | null => {
      const existingItem = sceneStateRef.current.items.find((i) => i.id === charId);
      if (!existingItem) return null;
      const prevSnap = normalizeSmartSnapSettings(existingItem.poseAssist?.smartSnap);
      const existingSaved = prevSnap.customJoins?.[getCustomJoinKey(anchorId, limbChoice)] ?? null;

      // Use the already-saved join if it has full limb + hand data; otherwise capture the current
      // live manual pose first so the user can save & mirror (or upgrade a legacy join) in one click.
      const isHandLimb = limbChoice === 'leftHand' || limbChoice === 'rightHand';
      const hasFullSavedData = Boolean(
        existingSaved?.savedLimbJoints && (!isHandLimb || existingSaved?.savedHandPose)
      );
      const sourceJoin = hasFullSavedData
        ? existingSaved
        : viewportActionsRef.current?.captureCustomSmartSnapJoin(charId, anchorId, limbChoice)?.[0] ??
          existingSaved ??
          null;
      if (!sourceJoin) return null;

      const mirrored = mirrorCustomSmartSnapJoin(sourceJoin);
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const curSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            const nextCustom: Record<string, StoryCustomSmartSnapJoin> = {
              ...(curSnap.customJoins ?? {}),
              [getCustomJoinKey(sourceJoin.anchorId, sourceJoin.limbId)]: sourceJoin,
              [getCustomJoinKey(mirrored.anchorId, mirrored.limbId)]: mirrored,
            };
            const withCustom: StorySceneItem = {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...curSnap,
                  customJoins: nextCustom,
                },
              },
            };

            // Also immediately apply the mirrored limb & hand pose onto the 3D character
            const activeLayer = getActiveTargetLayer(withCustom);
            const evaluated = activeLayer.isBase
              ? evaluateLayeredCharacterMotionAndFace(
                  withCustom,
                  tNow,
                  Math.max(1, prev.duration || 12)
                )
              : null;
            const livePose = evaluated?.puppetPose ?? activeLayer.puppetPose;
            const liveHands = evaluated?.handPoses ?? activeLayer.handPoses ?? withCustom.handPoses;
            const oppLimb = mirrored.limbId;
            const oppSide: 'left' | 'right' = oppLimb.startsWith('left') ? 'left' : 'right';
            const srcSide: 'left' | 'right' = oppSide === 'left' ? 'right' : 'left';
            const isArm = oppLimb === 'leftHand' || oppLimb === 'rightHand';

            let nextPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
            if (mirrored.savedLimbJoints) {
              nextPose = { ...(livePose ?? {}) };
              const upperPart: StoryPuppetPartId = isArm
                ? (`${oppSide}Arm` as StoryPuppetPartId)
                : (`${oppSide}Leg` as StoryPuppetPartId);
              const lowerPart: StoryPuppetPartId = isArm
                ? (`${oppSide}LowerArm` as StoryPuppetPartId)
                : (`${oppSide}LowerLeg` as StoryPuppetPartId);
              if (isArm && mirrored.savedLimbJoints.shoulder) {
                const shoulderPart: StoryPuppetPartId =
                  oppSide === 'left' ? 'leftShoulder' : 'rightShoulder';
                nextPose[shoulderPart] = {
                  ...EMPTY_PUPPET_JOINT_POSE,
                  ...mirrored.savedLimbJoints.shoulder,
                };
              }
              nextPose[upperPart] = {
                ...EMPTY_PUPPET_JOINT_POSE,
                ...mirrored.savedLimbJoints.upper,
              };
              nextPose[lowerPart] = {
                ...EMPTY_PUPPET_JOINT_POSE,
                ...mirrored.savedLimbJoints.lower,
              };
              nextPose[oppLimb] = {
                ...EMPTY_PUPPET_JOINT_POSE,
                ...mirrored.savedLimbJoints.end,
              };
            } else {
              nextPose = copyPuppetPoseSideToOpposite(
                livePose,
                srcSide,
                isArm ? 'arms' : 'legs'
              );
            }

            let nextHands = liveHands;
            if (isArm && mirrored.savedHandPose) {
              nextHands = {
                ...(liveHands ?? {}),
                [oppSide]: { ...mirrored.savedHandPose },
              };
            }

            return syncPuppetPoseAndHandsInLayer(
              withCustom,
              nextPose,
              nextHands,
              Boolean(prev.autoKey),
              tNow
            );
          }),
        }),
        { label: 'Mirror Custom Smart Snap Join' }
      );
      return mirrored;
    },
    [syncPuppetPoseAndHandsInLayer, updateStoryScene]
  );

  const handleSelectSmartSnapAnchor = useCallback(
    (charId: string, anchorId: StoryContactAnchorId) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const prevSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            if (prevSnap.targetAnchor === anchorId) return item;
            return {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...prevSnap,
                  targetAnchor: anchorId,
                },
              },
            };
          }),
        }),
        { label: 'Select Smart Snap Pin', recordUndo: false }
      );
    },
    [updateStoryScene]
  );

  const bodyMapPersistTimersRef = useRef<Map<string, number>>(new Map());
  const bodyMapPendingUpdatersRef = useRef<
    Map<
      string,
      Array<
        (
          prev: import('../../types/maker').CharacterBodyMapSettings | undefined
        ) => import('../../types/maker').CharacterBodyMapSettings
      >
    >
  >(new Map());

  const flushPendingBodyMapPersist = useCallback(
    (assetId: string) => {
      const existingTimer = bodyMapPersistTimersRef.current.get(assetId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        bodyMapPersistTimersRef.current.delete(assetId);
      }
      const queued = bodyMapPendingUpdatersRef.current.get(assetId);
      if (!queued || queued.length === 0) return;
      bodyMapPendingUpdatersRef.current.delete(assetId);
      void store.patchCustomAssetMeta(assetId, (current) => {
        let nextBodyMap = current.rigSettings?.bodyMap;
        for (const fn of queued) {
          nextBodyMap = fn(nextBodyMap);
        }
        return {
          ...current,
          rigSettings: {
            mode: 'procedural',
            boneMap: {},
            limbSwingAxis: 'x',
            armRelaxAngle: 0,
            armSpreadAngle: 0,
            idleArmSpreadAngle: 0,
            mirrorArmRelax: true,
            mirrorLimbSwing: true,
            motionStrength: 1,
            headMotion: 1,
            facingOffsetDeg: 0,
            ...(current.rigSettings ?? {}),
            bodyMap: nextBodyMap,
          },
        };
      });
    },
    [store]
  );

  const enqueueBodyMapAssetUpdate = useCallback(
    (
      assetId: string,
      updater: (
        prev: import('../../types/maker').CharacterBodyMapSettings | undefined
      ) => import('../../types/maker').CharacterBodyMapSettings,
      immediate = false
    ) => {
      const list = bodyMapPendingUpdatersRef.current.get(assetId) ?? [];
      list.push(updater);
      bodyMapPendingUpdatersRef.current.set(assetId, list);
      if (immediate) {
        flushPendingBodyMapPersist(assetId);
        return;
      }
      const existingTimer = bodyMapPersistTimersRef.current.get(assetId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(() => {
        flushPendingBodyMapPersist(assetId);
      }, 220);
      bodyMapPersistTimersRef.current.set(assetId, timer);
    },
    [flushPendingBodyMapPersist]
  );

  useEffect(() => {
    const timersMap = bodyMapPersistTimersRef.current;
    return () => {
      for (const timer of timersMap.values()) {
        window.clearTimeout(timer);
      }
      timersMap.clear();
    };
  }, []);

  const resolveLinkedAssetIdForCharacter = useCallback(
    (charItem: StorySceneItem | undefined | null): string | null => {
      if (!charItem) return null;
      if (charItem.customAssetId) return charItem.customAssetId;
      return (
        resolveLinkedCustomAssetId(
          charItem.actorTarget,
          store.currentProject?.heroCustomAssetId,
          store.currentLevel?.entities
        ) ?? null
      );
    },
    [store.currentLevel?.entities, store.currentProject?.heroCustomAssetId]
  );

  const handleUpdateSmartSnapAnchorOffset = useCallback(
    (
      charId: string,
      anchorId: StoryContactAnchorId,
      offset: [number, number, number] | null,
      mirrorPaired = smartSnapPinMirrorPaired,
      normal?: [number, number, number] | null
    ) => {
      const targetItem = sceneStateRef.current.items.find((it) => it.id === charId);
      const linkedAssetId = resolveLinkedAssetIdForCharacter(targetItem);

      if (linkedAssetId) {
        enqueueBodyMapAssetUpdate(
          linkedAssetId,
          (prevMap) =>
            buildUpdatedCharacterBodyMap(prevMap, anchorId, offset, {
              nextNormal: normal,
              mirrorPaired,
            }),
          offset === null || Boolean(normal)
        );
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const prevSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            const nextOffsets = buildUpdatedAnchorOffsetsMap(
              prevSnap.anchorOffsets,
              anchorId,
              offset,
              mirrorPaired
            );
            const nextCustomJoins = clearCustomJoinsForAnchor(
              prevSnap.customJoins,
              anchorId,
              mirrorPaired
            );
            return {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...prevSnap,
                  anchorOffsets: nextOffsets,
                  customJoins: nextCustomJoins,
                },
              },
            };
          }),
        }),
        {
          label: 'Adjust Body Map Pin',
          coalesceKey: `story:pinOffset:${charId}:${anchorId}`,
          coalesceWindowMs: 500,
        }
      );
    },
    [
      enqueueBodyMapAssetUpdate,
      resolveLinkedAssetIdForCharacter,
      smartSnapPinMirrorPaired,
      updateStoryScene,
    ]
  );

  const handleResetBodyMapZone = useCallback(
    (charId: string, zoneId: StoryBodyMapZoneId | null) => {
      const targetItem = sceneStateRef.current.items.find((it) => it.id === charId);
      const linkedAssetId = resolveLinkedAssetIdForCharacter(targetItem);
      const zoneAnchorSet = zoneId ? new Set(BODY_MAP_ZONE_BY_ID[zoneId]?.anchorIds ?? []) : null;

      if (linkedAssetId) {
        enqueueBodyMapAssetUpdate(
          linkedAssetId,
          (prevMap) => resetCharacterBodyMapZone(prevMap, zoneId),
          true
        );
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const prevSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            if (!prevSnap.anchorOffsets) return item;
            const nextOffsets: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
            let nextCustomJoins = prevSnap.customJoins;
            for (const [k, v] of Object.entries(prevSnap.anchorOffsets)) {
              const id = k as StoryContactAnchorId;
              const shouldClear = zoneAnchorSet
                ? zoneAnchorSet.has(id) || (zoneId === 'headFace' && isFacialContactAnchorId(id))
                : true;
              if (!shouldClear && v) {
                nextOffsets[id] = v;
              } else if (shouldClear) {
                nextCustomJoins = clearCustomJoinsForAnchor(nextCustomJoins, id, false);
              }
            }
            return {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...prevSnap,
                  anchorOffsets: normalizeAnchorOffsetsMap(nextOffsets),
                  customJoins: nextCustomJoins,
                },
              },
            };
          }),
        }),
        { label: zoneId ? 'Reset Body Map Zone' : 'Reset Body Map' }
      );
    },
    [enqueueBodyMapAssetUpdate, resolveLinkedAssetIdForCharacter, updateStoryScene]
  );

  const handleResetFacialAnchorOffsets = useCallback(
    (charId: string) => {
      handleResetBodyMapZone(charId, 'headFace');
    },
    [handleResetBodyMapZone]
  );

  const handleSnapBodyMapPinToMesh = useCallback(
    (charId: string, anchorId: StoryContactAnchorId): boolean => {
      const hit = viewportActionsRef.current?.snapBodyMapPinToMesh(charId, anchorId) ?? null;
      if (!hit) return false;
      handleUpdateSmartSnapAnchorOffset(
        charId,
        anchorId,
        hit.offset,
        smartSnapPinMirrorPaired,
        hit.normal
      );
      return true;
    },
    [handleUpdateSmartSnapAnchorOffset, smartSnapPinMirrorPaired]
  );

  const handleSnapBodyMapZoneToMesh = useCallback(
    (charId: string, zoneId: StoryBodyMapZoneId): number => {
      const hits = viewportActionsRef.current?.snapBodyMapZoneToMesh(charId, zoneId) ?? {};
      const entries = Object.entries(hits) as Array<
        [StoryContactAnchorId, { offset: [number, number, number]; normal: [number, number, number] }]
      >;
      if (entries.length === 0) return 0;

      const targetItem = sceneStateRef.current.items.find((it) => it.id === charId);
      const linkedAssetId = resolveLinkedAssetIdForCharacter(targetItem);

      if (linkedAssetId) {
        enqueueBodyMapAssetUpdate(
          linkedAssetId,
          (prevMap) => {
            let next = prevMap;
            for (const [id, hit] of entries) {
              next = buildUpdatedCharacterBodyMap(next, id, hit.offset, {
                nextNormal: hit.normal,
                mirrorPaired: false,
              });
            }
            return next!;
          },
          true
        );
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const prevSnap = normalizeSmartSnapSettings(prevAssist.smartSnap);
            let nextOffsets = prevSnap.anchorOffsets;
            let nextCustomJoins = prevSnap.customJoins;
            for (const [id, hit] of entries) {
              nextOffsets = buildUpdatedAnchorOffsetsMap(nextOffsets, id, hit.offset, false);
              nextCustomJoins = clearCustomJoinsForAnchor(nextCustomJoins, id, false);
            }
            return {
              ...item,
              poseAssist: {
                ...prevAssist,
                smartSnap: {
                  ...prevSnap,
                  anchorOffsets: nextOffsets,
                  customJoins: nextCustomJoins,
                },
              },
            };
          }),
        }),
        { label: 'Snap Body Map Zone to Skin' }
      );
      return entries.length;
    },
    [enqueueBodyMapAssetUpdate, resolveLinkedAssetIdForCharacter, updateStoryScene]
  );

  const getCharacterBodyMapContext = useCallback(
    (charItem: StorySceneItem): CharacterBodyMapUIContext => {
      const linkedAssetId = resolveLinkedAssetIdForCharacter(charItem);
      const linkedMeta = linkedAssetId
        ? store.customAssets.find((a) => a.id === linkedAssetId) ?? null
        : null;
      const faceRig = linkedMeta?.rigSettings?.proceduralFaceRig ?? null;
      const resolved = resolveEffectiveCharacterBodyMap({
        assetBodyMap: linkedMeta?.rigSettings?.bodyMap ?? null,
        sceneAnchorOffsets: charItem.poseAssist?.smartSnap?.anchorOffsets,
        faceRig,
      });
      return {
        effectiveOffsets: resolved.anchorOffsets ?? {},
        effectiveNormals: resolved.anchorNormals ?? {},
        bridgedIds: resolved.bridgedIds,
        assetSavedIds: resolved.assetSavedIds,
        hasLinkedAsset: Boolean(linkedMeta),
        assetName: linkedMeta?.name ?? null,
        hasFaceRig: Boolean(faceRig?.enabled),
      };
    },
    [resolveLinkedAssetIdForCharacter, store.customAssets]
  );

  const handleApplyPosturePreset = useCallback(
    (charId: string, preset: StoryPosturePresetId) => {
      const patch = buildPosturePosePatch(preset);
      handleBatchUpdatePuppetJoints(charId, patch, false, true);
    },
    [handleBatchUpdatePuppetJoints]
  );

  const contactBeatPreviewRafRef = useRef<number | null>(null);
  const stopContactBeatPreview = useCallback(() => {
    if (contactBeatPreviewRafRef.current !== null) {
      window.cancelAnimationFrame(contactBeatPreviewRafRef.current);
      contactBeatPreviewRafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopContactBeatPreview(), [stopContactBeatPreview]);
  useEffect(() => {
    if (isPlaying) stopContactBeatPreview();
  }, [isPlaying, stopContactBeatPreview]);

  const handleInsertContactBeat = useCallback(
    (charId: string, beatId: StoryContactBeatId, autoPreview = true) => {
      const tNow = playheadRef.current;
      const beatMeta = CONTACT_BEAT_BY_ID[beatId];
      const existingItem = sceneStateRef.current.items.find((i) => i.id === charId);
      const req = existingItem
        ? resolveBeatContactRequest(beatId, existingItem.poseAssist?.smartSnap?.targetAnchor)
        : null;
      const actingDelta = req
        ? extractBeatPeakActingDelta(beatId, req.mirroredActing)
        : undefined;
      const resolvedContact = req
        ? viewportActionsRef.current?.solveSmartSnapJoinPose(
            charId,
            req.anchorId,
            req.limbChoice,
            { allowMirrorFallback: true, actingDelta }
          ) ?? null
        : null;

      let previewWindow: { startTime: number; endTime: number; durationMs: number } | null = null;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const evaluatedBase = activeLayer.isBase
              ? evaluateLayeredCharacterMotionAndFace(
                  item,
                  tNow,
                  Math.max(1, prev.duration || 10)
                )
              : null;
            const built = buildContactBeatKeyframes({
              beatId,
              startTimeNorm: tNow,
              sceneDurationSec: prev.duration || 10,
              basePose: evaluatedBase?.puppetPose ?? activeLayer.puppetPose,
              baseHandPoses: evaluatedBase?.handPoses ?? activeLayer.handPoses ?? item.handPoses,
              resolvedContact,
              mirroredActing: req?.mirroredActing ?? false,
              position:
                activeLayer.isBase || activeLayer.blendMode === 'override'
                  ? item.position
                  : [0, 0, 0],
              rotationDeg:
                activeLayer.isBase || activeLayer.blendMode === 'override'
                  ? item.rotationDeg
                  : [0, 0, 0],
              scale:
                activeLayer.isBase || activeLayer.blendMode === 'override'
                  ? item.scale
                  : [1, 1, 1],
            });
            previewWindow = {
              startTime: built.startTime,
              endTime: built.endTime,
              durationMs: Math.max(400, built.beat.durationSec * 1000),
            };
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => {
              const outside = layer.keyframes.filter(
                (k) => k.time < built.startTime - 0.004 || k.time > built.endTime + 0.004
              );
              const merged = [...outside, ...built.keyframes].sort((a, b) => a.time - b.time);
              return {
                ...layer,
                keyframes: merged,
              };
            });
          }),
        }),
        { label: `Add ${beatMeta.label}` }
      );

      stopContactBeatPreview();
      if (autoPreview && previewWindow && !isPlaying) {
        const win = previewWindow as { startTime: number; endTime: number; durationMs: number };
        const t0 = performance.now();
        const step = (now: number) => {
          const elapsed = now - t0;
          const u = Math.min(1, elapsed / win.durationMs);
          if (u < 1) {
            const nextT = win.startTime + (win.endTime - win.startTime) * u;
            playheadRef.current = nextT;
            setPlayhead(nextT);
            contactBeatPreviewRafRef.current = window.requestAnimationFrame(step);
          } else {
            // Return playhead cleanly to where the beat starts so tweaking or re-clicking feels effortless
            playheadRef.current = win.startTime;
            setPlayhead(win.startTime);
            contactBeatPreviewRafRef.current = null;
          }
        };
        playheadRef.current = win.startTime;
        setPlayhead(win.startTime);
        contactBeatPreviewRafRef.current = window.requestAnimationFrame(step);
      }
    },
    [isPlaying, stopContactBeatPreview, updateStoryScene]
  );

  const selectedPuppetPart: StoryPuppetPartId | null =
    modifyContext?.kind === 'puppetPart' ? modifyContext.part : null;

  const handleSelectPuppetPart = useCallback(
    (part: StoryPuppetPartId | null, explicitItemId?: string) => {
      const targetId = explicitItemId ?? activeCharacter?.id ?? selectedIds[0];
      if (!targetId) return;
      setSelectedIds([targetId]);
      if (part) {
        setModifyContext({ kind: 'puppetPart', itemId: targetId, part });
        if (part === 'torso' || part === 'hips') {
          setTransformTool('move');
        }
      } else {
        setModifyContext({ kind: 'sceneItem', itemId: targetId });
      }
    },
    [activeCharacter?.id, selectedIds]
  );

  const handleResetPuppetJoint = useCallback(
    (itemId: string, part: StoryPuppetPartId) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const nextPose = { ...(activeLayer.puppetPose ?? {}) };
            delete nextPose[part];
            const normalized = Object.keys(nextPose).length > 0 ? nextPose : undefined;
            return syncPuppetPoseInLayer(item, normalized, Boolean(prev.autoKey), tNow);
          }),
        }),
        { label: 'Reset Joint' }
      );
    },
    [syncPuppetPoseInLayer, updateStoryScene]
  );

  const handleToggleLimbPin = useCallback(
    (charId: string, pinId: StoryLimbPinId) => {
      const liveWorldPos = viewportActionsRef.current?.getCharacterLimbWorldPos(charId, pinId) ?? null;
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const livePins = evaluateLimbPinsAtTime(item, tNow);
            const prevPin = livePins[pinId] ?? prevAssist.pins?.[pinId];
            const nextPinned = !prevPin?.pinned;
            const nextPinState = nextPinned
              ? {
                  pinned: true,
                  worldPos:
                    liveWorldPos ??
                    prevPin?.worldPos ??
                    [item.position[0], item.position[1], item.position[2]],
                  poleTwistDeg: prevPin?.poleTwistDeg ?? prevAssist.poleTwistDeg?.[pinId] ?? 0,
                }
              : {
                  ...prevPin,
                  pinned: false,
                };
            const nextStaticPins = {
              ...(prevAssist.pins ?? {}),
              [pinId]: nextPinState,
            };
            const shouldKey = Boolean(prev.autoKey || countLimbPinKeyframes(item) > 0);
            if (!shouldKey) {
              return {
                ...item,
                poseAssist: {
                  ...prevAssist,
                  pins: nextStaticPins,
                },
              };
            }
            const activeLayer = getActiveTargetLayer(item);
            const withKeyedPin = commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? item.position : [0, 0, 0],
                  rotationDeg: layer.isBase ? item.rotationDeg : [0, 0, 0],
                  scale: layer.isBase ? item.scale : [1, 1, 1],
                  puppetPose: layer.puppetPose,
                  handPoses: layer.handPoses,
                  expressionId: layer.expressionId,
                  visemeId: layer.visemeId,
                  limbPins: { [pinId]: nextPinState },
                },
                'pose',
                tNow,
                0.008
              ),
            }));
            return {
              ...withKeyedPin,
              poseAssist: {
                ...prevAssist,
                pins: nextStaticPins,
              },
            };
          }),
        }),
        { label: 'Toggle Limb Pin' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleSetLimbPinsBatch = useCallback(
    (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => {
      if (pinIds.length === 0) return;
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveWorldMap: Partial<Record<StoryLimbPinId, [number, number, number] | null>> = {};
      for (const pid of pinIds) {
        liveWorldMap[pid] = viewportActionsRef.current?.getCharacterLimbWorldPos(charId, pid) ?? null;
      }
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const livePins = evaluateLimbPinsAtTime(item, tNow);
            const nextStaticPins = { ...(prevAssist.pins ?? {}) };
            const keyedPatch: Partial<Record<StoryLimbPinId, NonNullable<typeof nextStaticPins[StoryLimbPinId]>>> = {};
            for (const pid of pinIds) {
              const prevPin = livePins[pid] ?? prevAssist.pins?.[pid];
              const nextPinState = pinned
                ? {
                    pinned: true,
                    worldPos:
                      liveWorldMap[pid] ??
                      prevPin?.worldPos ??
                      [item.position[0], item.position[1], item.position[2]],
                    poleTwistDeg: prevPin?.poleTwistDeg ?? prevAssist.poleTwistDeg?.[pid] ?? 0,
                  }
                : {
                    ...prevPin,
                    pinned: false,
                  };
              nextStaticPins[pid] = nextPinState;
              keyedPatch[pid] = nextPinState;
            }
            const shouldKey = Boolean(prev.autoKey || countLimbPinKeyframes(item) > 0);
            if (!shouldKey) {
              return {
                ...item,
                poseAssist: {
                  ...prevAssist,
                  pins: nextStaticPins,
                },
              };
            }
            const activeLayer = getActiveTargetLayer(item);
            const withKeyedPins = commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? item.position : [0, 0, 0],
                  rotationDeg: layer.isBase ? item.rotationDeg : [0, 0, 0],
                  scale: layer.isBase ? item.scale : [1, 1, 1],
                  puppetPose: layer.puppetPose,
                  handPoses: layer.handPoses,
                  expressionId: layer.expressionId,
                  visemeId: layer.visemeId,
                  limbPins: keyedPatch,
                },
                'pose',
                tNow,
                0.008
              ),
            }));
            return {
              ...withKeyedPins,
              poseAssist: {
                ...prevAssist,
                pins: nextStaticPins,
              },
            };
          }),
        }),
        { label: pinned ? 'Lock Limb Pair' : 'Unlock Limb Pair' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleSwapPlantedFoot = useCallback(
    (charId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveLeft = viewportActionsRef.current?.getCharacterLimbWorldPos(charId, 'leftFoot') ?? null;
      const liveRight = viewportActionsRef.current?.getCharacterLimbWorldPos(charId, 'rightFoot') ?? null;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const livePins = evaluateLimbPinsAtTime(item, tNow);
            const leftPrev = livePins.leftFoot ?? prevAssist.pins?.leftFoot;
            const rightPrev = livePins.rightFoot ?? prevAssist.pins?.rightFoot;
            const leftWasPinned = Boolean(leftPrev?.pinned);
            const rightWasPinned = Boolean(rightPrev?.pinned);
            if (leftWasPinned === rightWasPinned) return item;

            const pinLeftNext = !leftWasPinned;
            const nextLeft = pinLeftNext
              ? {
                  pinned: true,
                  worldPos:
                    liveLeft ??
                    leftPrev?.worldPos ??
                    [item.position[0], item.position[1], item.position[2]],
                  poleTwistDeg: leftPrev?.poleTwistDeg ?? prevAssist.poleTwistDeg?.leftFoot ?? 0,
                }
              : {
                  ...leftPrev,
                  pinned: false,
                };
            const nextRight = !pinLeftNext
              ? {
                  pinned: true,
                  worldPos:
                    liveRight ??
                    rightPrev?.worldPos ??
                    [item.position[0], item.position[1], item.position[2]],
                  poleTwistDeg: rightPrev?.poleTwistDeg ?? prevAssist.poleTwistDeg?.rightFoot ?? 0,
                }
              : {
                  ...rightPrev,
                  pinned: false,
                };

            const nextStaticPins = {
              ...(prevAssist.pins ?? {}),
              leftFoot: nextLeft,
              rightFoot: nextRight,
            };
            const shouldKey = Boolean(prev.autoKey || countLimbPinKeyframes(item) > 0);
            if (!shouldKey) {
              return {
                ...item,
                poseAssist: {
                  ...prevAssist,
                  pins: nextStaticPins,
                },
              };
            }
            const activeLayer = getActiveTargetLayer(item);
            const withKeyedPins = commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? item.position : [0, 0, 0],
                  rotationDeg: layer.isBase ? item.rotationDeg : [0, 0, 0],
                  scale: layer.isBase ? item.scale : [1, 1, 1],
                  puppetPose: layer.puppetPose,
                  handPoses: layer.handPoses,
                  expressionId: layer.expressionId,
                  visemeId: layer.visemeId,
                  limbPins: {
                    leftFoot: nextLeft,
                    rightFoot: nextRight,
                  },
                },
                'pose',
                tNow,
                0.008
              ),
            }));
            return {
              ...withKeyedPins,
              poseAssist: {
                ...prevAssist,
                pins: nextStaticPins,
              },
            };
          }),
        }),
        { label: 'Swap Planted Foot' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleKeyLimbPins = useCallback(
    (charId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const allIds: StoryLimbPinId[] = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'];
      const liveWorldMap: Partial<Record<StoryLimbPinId, [number, number, number] | null>> = {};
      for (const pid of allIds) {
        liveWorldMap[pid] = viewportActionsRef.current?.getCharacterLimbWorldPos(charId, pid) ?? null;
      }
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const prevAssist = item.poseAssist ?? {};
            const curPins = evaluateLimbPinsAtTime(item, tNow);
            const snapshotPins: Partial<Record<StoryLimbPinId, { pinned: boolean; worldPos?: [number, number, number]; poleTwistDeg?: number }>> = {};
            for (const pid of allIds) {
              const st = curPins[pid];
              if (st?.pinned) {
                snapshotPins[pid] = {
                  pinned: true,
                  worldPos:
                    liveWorldMap[pid] ??
                    st.worldPos ??
                    [item.position[0], item.position[1], item.position[2]],
                  poleTwistDeg: st.poleTwistDeg ?? prevAssist.poleTwistDeg?.[pid] ?? 0,
                };
              } else {
                snapshotPins[pid] = { pinned: false };
              }
            }
            const activeLayer = getActiveTargetLayer(item);
            const withKeyed = commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? item.position : [0, 0, 0],
                  rotationDeg: layer.isBase ? item.rotationDeg : [0, 0, 0],
                  scale: layer.isBase ? item.scale : [1, 1, 1],
                  puppetPose: layer.puppetPose,
                  handPoses: layer.handPoses,
                  expressionId: layer.expressionId,
                  visemeId: layer.visemeId,
                  limbPins: snapshotPins,
                },
                'pose',
                tNow,
                0.008
              ),
            }));
            return {
              ...withKeyed,
              poseAssist: {
                ...prevAssist,
                pins: snapshotPins,
              },
            };
          }),
        }),
        { label: 'Key Limb Locks' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleUnpinAllLimbs = useCallback(
    (charId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const releasedPins = {
        leftFoot: { pinned: false },
        rightFoot: { pinned: false },
        leftHand: { pinned: false },
        rightHand: { pinned: false },
      };
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const hasKeys = countLimbPinKeyframes(item) > 0;
            const baseNext: StorySceneItem = {
              ...item,
              poseAssist: {
                ...(item.poseAssist ?? {}),
                pins: {},
              },
            };
            if (!prev.autoKey && !hasKeys) return baseNext;
            const activeLayer = getActiveTargetLayer(baseNext);
            return commitLayerPatchToItem(baseNext, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? item.position : [0, 0, 0],
                  rotationDeg: layer.isBase ? item.rotationDeg : [0, 0, 0],
                  scale: layer.isBase ? item.scale : [1, 1, 1],
                  puppetPose: layer.puppetPose,
                  handPoses: layer.handPoses,
                  expressionId: layer.expressionId,
                  visemeId: layer.visemeId,
                  limbPins: releasedPins,
                },
                'pose',
                tNow,
                0.008
              ),
            }));
          }),
        }),
        { label: 'Unpin All Limbs' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleMirrorFullPuppetPose = useCallback(
    (charId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const evaluated = activeLayer.isBase
              ? evaluateLayeredCharacterMotionAndFace(
                  item,
                  tNow,
                  Math.max(1, prev.duration || 12)
                )
              : null;
            const livePose = evaluated?.puppetPose ?? activeLayer.puppetPose;
            const mirrored = mirrorFullPuppetPose(livePose);
            const liveHands = evaluated?.handPoses ?? activeLayer.handPoses ?? item.handPoses;
            const hasHands = Boolean(liveHands?.left || liveHands?.right);
            if (Object.keys(mirrored).length === 0 && !hasHands) return item;
            const swappedHands = hasHands
              ? {
                  left: liveHands?.right ? { ...liveHands.right } : { ...DEFAULT_HAND_POSE },
                  right: liveHands?.left ? { ...liveHands.left } : { ...DEFAULT_HAND_POSE },
                }
              : undefined;
            const nextPose = Object.keys(mirrored).length > 0 ? mirrored : livePose;
            return syncPuppetPoseAndHandsInLayer(
              item,
              nextPose,
              swappedHands,
              Boolean(prev.autoKey),
              tNow
            );
          }),
        }),
        { label: 'Mirror Full Pose' }
      );
    },
    [syncPuppetPoseAndHandsInLayer, updateStoryScene]
  );

  const handleCopyPuppetPoseSide = useCallback(
    (charId: string, fromSide: 'left' | 'right', scope: StoryMirrorSideScope = 'all') => {
      const toSide: 'left' | 'right' = fromSide === 'left' ? 'right' : 'left';
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const evaluated = activeLayer.isBase
              ? evaluateLayeredCharacterMotionAndFace(
                  item,
                  tNow,
                  Math.max(1, prev.duration || 12)
                )
              : null;
            const livePose = evaluated?.puppetPose ?? activeLayer.puppetPose;
            const matchedPose = copyPuppetPoseSideToOpposite(livePose, fromSide, scope);
            const liveHands = evaluated?.handPoses ?? activeLayer.handPoses ?? item.handPoses;
            let nextHands = liveHands;
            if (scope !== 'legs') {
              const srcHand = liveHands?.[fromSide];
              if (srcHand) {
                nextHands = {
                  ...(liveHands ?? {}),
                  [fromSide]: { ...srcHand },
                  [toSide]: { ...srcHand },
                };
              } else if (liveHands?.[toSide]) {
                nextHands = {
                  ...(liveHands ?? {}),
                  [toSide]: { ...DEFAULT_HAND_POSE },
                };
              }
            }
            return syncPuppetPoseAndHandsInLayer(
              item,
              matchedPose,
              nextHands,
              Boolean(prev.autoKey),
              tNow
            );
          }),
        }),
        {
          label:
            scope === 'arms'
              ? fromSide === 'left'
                ? 'Mirror Left Arm & Hand to Right'
                : 'Mirror Right Arm & Hand to Left'
              : scope === 'legs'
              ? fromSide === 'left'
                ? 'Mirror Left Leg to Right'
                : 'Mirror Right Leg to Left'
              : fromSide === 'left'
              ? 'Match Left to Right'
              : 'Match Right to Left',
        }
      );
    },
    [syncPuppetPoseAndHandsInLayer, updateStoryScene]
  );

  const handleSmoothPuppetKeyframes = useCallback(
    (charId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const smoothed = smoothPuppetKeyframes(activeLayer.keyframes, 1);
            if (smoothed === activeLayer.keyframes) return item;
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: smoothed,
            }));
          }),
        }),
        { label: 'Smooth Pose Keyframes' }
      );
    },
    [updateStoryScene]
  );

  // Single-key Pose Assist limb pin shortcut:
  // Press P to pin/unpin the currently selected arm/leg chain; Shift+P to unpin all limbs.
  useEffect(() => {
    if (isPreviewMode || springBoneDrawMode || shaftDrawState) return;
    const onPinKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key.toLowerCase() !== 'p') return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (!activeCharacter) return;
      if (ev.shiftKey) {
        const pins = activeCharacter.poseAssist?.pins;
        const hasAnyPin = Boolean(
          pins &&
            (pins.leftFoot?.pinned ||
              pins.rightFoot?.pinned ||
              pins.leftHand?.pinned ||
              pins.rightHand?.pinned)
        );
        if (hasAnyPin) {
          ev.preventDefault();
          handleUnpinAllLimbs(activeCharacter.id);
        }
        return;
      }
      const pinId = puppetPartToLimbPin(selectedPuppetPart);
      if (!pinId) return;
      ev.preventDefault();
      handleToggleLimbPin(activeCharacter.id, pinId);
    };
    window.addEventListener('keydown', onPinKeyDown);
    return () => window.removeEventListener('keydown', onPinKeyDown);
  }, [
    activeCharacter,
    handleToggleLimbPin,
    handleUnpinAllLimbs,
    isPreviewMode,
    selectedPuppetPart,
    shaftDrawState,
    springBoneDrawMode,
  ]);

  // ArrowLeft / ArrowRight step the main timeline frame by frame (Shift + Arrow jumps 10 frames)
  useEffect(() => {
    if (isRenderingStill || renderProgress) return;
    const onFrameStepKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      ev.preventDefault();
      const step = (ev.key === 'ArrowRight' ? 1 : -1) * (ev.shiftKey ? 10 : 1);
      const nextNorm = stepTimelineFrame(
        playheadRef.current,
        sceneState.duration,
        sceneState.fps ?? 30,
        step
      );
      playheadRef.current = nextNorm;
      setIsPreviewingStoryboardShot(false);
      setViewportPreviewSource('main');
      setIsPlaying(false);
      setPlayhead(nextNorm);
      if (audioScrubEnabled) {
        playStoryAudioScrubGrain(sceneState, nextNorm);
      }
    };
    window.addEventListener('keydown', onFrameStepKeyDown);
    return () => window.removeEventListener('keydown', onFrameStepKeyDown);
  }, [
    audioScrubEnabled,
    isRenderingStill,
    renderProgress,
    sceneState,
  ]);

  const handleCaptureRagdollPose = useCallback(
    (charId: string) => {
      const snapshot = viewportActionsRef.current?.captureCharacterRagdollPose(charId);
      if (snapshot) {
        handleBatchUpdatePuppetJoints(charId, snapshot, false);
      }
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id !== charId
              ? item
              : {
                  ...item,
                  poseAssist: {
                    ...(item.poseAssist ?? {}),
                    physicsMode: 'off',
                  },
                }
          ),
        }),
        { label: 'Capture Ragdoll Pose' }
      );
    },
    [handleBatchUpdatePuppetJoints, updateStoryScene]
  );

  const handleSaveCharacterDefaults = useCallback(
    (itemId: string) => {
      const charItem = sceneState.items.find((i) => i.id === itemId && i.kind === 'character');
      if (!charItem) return;
      const pendingVisemes = sceneState.customVisemeOverrides ?? {};
      const mergedVisemes =
        Object.keys(pendingVisemes).length > 0
          ? { ...(charItem.characterVisemeDefaults ?? {}), ...pendingVisemes }
          : charItem.characterVisemeDefaults;
      const enrichedItem: StorySceneItem =
        mergedVisemes && Object.keys(mergedVisemes).length > 0
          ? { ...charItem, characterVisemeDefaults: mergedVisemes }
          : charItem;
      const defaults = extractStoryCharacterDefaults(enrichedItem);
      // Always mirror to localStorage fallback so even built-in heroes remember defaults.
      saveLocalStoryCharacterDefaults(enrichedItem.actorTarget, defaults);
      const updatedLib = buildCharacterPhonemeLibrary(enrichedItem);
      const serializedLib = serializePhonemeLibrary(updatedLib);
      const charKey = getStoryCharacterVoiceKey(enrichedItem);
      saveLibraryAsDefault(updatedLib, charKey, enrichedItem.name);
      if (Object.keys(pendingVisemes).length > 0) {
        updateStoryScene(
          (prev) => ({
            ...prev,
            customVisemeOverrides: {},
            items: prev.items.map((it) =>
              it.id === itemId && mergedVisemes
                ? { ...it, characterVisemeDefaults: mergedVisemes }
                : it
            ),
          }),
          false
        );
      }
      const linkedAssetId =
        enrichedItem.customAssetId ??
        resolveLinkedCustomAssetId(
          enrichedItem.actorTarget,
          store.currentProject?.heroCustomAssetId,
          store.currentLevel?.entities
        );
      if (linkedAssetId) {
        saveLibraryAsDefault(updatedLib, `customAsset:${linkedAssetId}`, enrichedItem.name);
        saveLibraryAsDefault(updatedLib, `asset:${linkedAssetId}`, enrichedItem.name);
      }
      const linkedMeta = linkedAssetId
        ? store.customAssets.find((a) => a.id === linkedAssetId)
        : undefined;
      if (linkedMeta) {
        void store.updateCustomAssetMeta({
          ...linkedMeta,
          storyDefaults: defaults,
          ...(linkedMeta.rigSettings
            ? {
                rigSettings: {
                  ...linkedMeta.rigSettings,
                  visemeLibrary: serializedLib,
                  ...(typeof enrichedItem.lipSyncProfile?.strength === 'number'
                    ? { visemeMouthIntensity: enrichedItem.lipSyncProfile.strength }
                    : {}),
                },
              }
            : {}),
          ...(enrichedItem.springBoneChains && enrichedItem.springBoneChains.length > 0
            ? { springBoneChains: cloneSpringBoneChains(enrichedItem.springBoneChains) }
            : {}),
        });
      }
    },
    [sceneState.customVisemeOverrides, sceneState.items, store, updateStoryScene]
  );

  const getCharacterSavedPoses = useCallback(
    (charItem: StorySceneItem | null | undefined): SavedPosePreset[] => {
      if (!charItem || charItem.kind !== 'character') return [];
      const linkedAssetId = resolveLinkedCustomAssetId(
        charItem.actorTarget,
        store.currentProject?.heroCustomAssetId,
        store.currentLevel?.entities
      );
      const linkedMeta = linkedAssetId
        ? store.customAssets.find((a) => a.id === linkedAssetId)
        : undefined;
      return resolveCharacterSavedPoses(linkedMeta?.savedPoses, charItem.actorTarget);
    },
    [store.currentLevel?.entities, store.currentProject?.heroCustomAssetId, store.customAssets]
  );

  const persistSavedPosesForTarget = useCallback(
    (actorTarget: MotionActorTarget | undefined | null, nextStoryPoses: SavedPosePreset[]) => {
      if (!actorTarget) return;
      saveLocalStorySavedPoses(actorTarget, nextStoryPoses);
      const linkedAssetId = resolveLinkedCustomAssetId(
        actorTarget,
        store.currentProject?.heroCustomAssetId,
        store.currentLevel?.entities
      );
      const linkedMeta = linkedAssetId
        ? store.customAssets.find((a) => a.id === linkedAssetId)
        : undefined;
      if (linkedMeta) {
        const storyIds = new Set(nextStoryPoses.map((p) => p.id));
        const existingNonStory = (linkedMeta.savedPoses ?? []).filter(
          (p) =>
            !storyIds.has(p.id) &&
            !p.storyPuppetPose &&
            !p.storyHandPoses &&
            Object.keys(p.bones ?? {}).length > 0
        );
        void store.updateCustomAssetMeta({
          ...linkedMeta,
          savedPoses: [...nextStoryPoses, ...existingNonStory],
        });
      }
      setSavedPoseVersion((v) => v + 1);
    },
    [store]
  );

  const handleResetCharacterPose = useCallback(
    (charId: string) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId || item.kind !== 'character') return item;
            const activeLayer = getActiveTargetLayer(item);
            const clearedItem = commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              puppetPose: undefined,
              handPoses: undefined,
              keyframes: layer.keyframes.map((k) =>
                k.puppetPose || k.handPoses
                  ? { ...k, puppetPose: undefined, handPoses: undefined }
                  : k
              ),
            }));

            let nextMotionChain = clearedItem.motionChain;
            if (activeLayer.isBase && clearedItem.motionChain && clearedItem.motionChain.length > 0) {
              const spans = resolveMotionChainSpans(clearedItem.motionChain);
              const activeStepIds = new Set(
                spans
                  .filter((s) => tNow >= s.startTime && tNow <= s.startTime + s.durationNorm)
                  .map((s) => s.step.id)
              );
              if (activeStepIds.size > 0) {
                nextMotionChain = clearedItem.motionChain.map((step) =>
                  activeStepIds.has(step.id)
                    ? {
                        ...step,
                        puppetPose: undefined,
                        handPoses: undefined,
                        mixControl: step.mixControl
                          ? { ...step.mixControl, handPoses: undefined }
                          : undefined,
                      }
                    : step
                );
              }
            }

            const nextPoseAssist = clearedItem.poseAssist
              ? { ...clearedItem.poseAssist, pins: undefined }
              : undefined;

            return {
              ...clearedItem,
              ...(activeLayer.isBase ? { puppetPose: undefined, handPoses: undefined } : {}),
              motionChain: nextMotionChain,
              poseAssist: nextPoseAssist,
            };
          }),
        }),
        { label: 'Reset Pose' }
      );
    },
    [updateStoryScene]
  );

  const handleSaveCharacterPose = useCallback(
    (charId: string, rawName: string): SavedPosePreset | null => {
      const charItem = sceneState.items.find((i) => i.id === charId && i.kind === 'character');
      if (!charItem) return null;
      const existing = getCharacterSavedPoses(charItem);
      const poseName = rawName.trim() || `Pose ${existing.length + 1}`;
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const { puppetPose, handPoses } = extractLiveStoryPoseForSave(
        charItem,
        tNow,
        sceneState.duration
      );
      const thumbnailDataUrl = viewportActionsRef.current?.captureThumbnail() ?? undefined;
      const newPose = buildStorySavedPosePreset({
        name: poseName,
        puppetPose,
        handPoses,
        thumbnailDataUrl,
      });
      const nextList = upsertSavedPoseInList(existing, newPose);
      persistSavedPosesForTarget(charItem.actorTarget, nextList);
      return newPose;
    },
    [getCharacterSavedPoses, persistSavedPosesForTarget, sceneState.duration, sceneState.items]
  );

  const handleOverwriteSavedCharacterPose = useCallback(
    (charId: string, poseId: string): SavedPosePreset | null => {
      const charItem = sceneState.items.find((i) => i.id === charId && i.kind === 'character');
      if (!charItem) return null;
      const existing = getCharacterSavedPoses(charItem);
      const target = existing.find((p) => p.id === poseId);
      if (!target) return null;
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const { puppetPose, handPoses } = extractLiveStoryPoseForSave(
        charItem,
        tNow,
        sceneState.duration
      );
      const thumbnailDataUrl =
        viewportActionsRef.current?.captureThumbnail() ?? target.thumbnailDataUrl;
      const updated = buildStorySavedPosePreset({
        id: target.id,
        name: target.name,
        puppetPose,
        handPoses,
        thumbnailDataUrl,
        createdAt: target.createdAt,
      });
      const nextList = upsertSavedPoseInList(existing, updated);
      persistSavedPosesForTarget(charItem.actorTarget, nextList);
      return updated;
    },
    [getCharacterSavedPoses, persistSavedPosesForTarget, sceneState.duration, sceneState.items]
  );

  const handleDeleteSavedPoseByTarget = useCallback(
    (actorTarget: MotionActorTarget, poseId: string) => {
      const linkedAssetId = resolveLinkedCustomAssetId(
        actorTarget,
        store.currentProject?.heroCustomAssetId,
        store.currentLevel?.entities
      );
      const linkedMeta = linkedAssetId
        ? store.customAssets.find((a) => a.id === linkedAssetId)
        : undefined;
      const existing = resolveCharacterSavedPoses(linkedMeta?.savedPoses, actorTarget);
      const nextList = removeSavedPoseFromList(existing, poseId);
      persistSavedPosesForTarget(actorTarget, nextList);
    },
    [
      persistSavedPosesForTarget,
      store.currentLevel?.entities,
      store.currentProject?.heroCustomAssetId,
      store.customAssets,
    ]
  );

  const handleApplySavedCharacterPose = useCallback(
    (charId: string, pose: SavedPosePreset, opts?: { mirror?: boolean }) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const resolved = opts?.mirror
        ? mirrorStorySavedPose(pose)
        : {
            puppetPose: cloneStoryPuppetPose(pose.storyPuppetPose),
            handPoses: cloneStoryHandPoses(pose.storyHandPoses),
          };
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => {
              const nextLayer: StoryAnimationLayer = {
                ...layer,
                puppetPose: resolved.puppetPose,
                handPoses: resolved.handPoses,
              };
              const defaultPos: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.position : [0, 0, 0];
              const defaultRot: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.rotationDeg : [0, 0, 0];
              const defaultScale: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.scale : [1, 1, 1];
              const poseKfs = layer.keyframes.filter(
                (k) => Boolean(k.puppetPose || k.handPoses)
              );

              if (prev.autoKey || isRecording) {
                nextLayer.keyframes = upsertKeyframeIntoList(
                  layer.keyframes,
                  {
                    position: defaultPos,
                    rotationDeg: defaultRot,
                    scale: defaultScale,
                    puppetPose: resolved.puppetPose,
                    handPoses: resolved.handPoses,
                    expressionId: layer.expressionId,
                    visemeId: layer.visemeId,
                  },
                  'pose',
                  tNow,
                  isRecording ? 0.018 : 0.025
                );
              } else if (poseKfs.length === 1) {
                const targetId = poseKfs[0].id;
                nextLayer.keyframes = layer.keyframes.map((k) =>
                  k.id === targetId
                    ? {
                        ...k,
                        puppetPose: resolved.puppetPose
                          ? { ...resolved.puppetPose }
                          : undefined,
                        handPoses: resolved.handPoses
                          ? { ...resolved.handPoses }
                          : undefined,
                      }
                    : k
                );
              } else if (poseKfs.length > 1) {
                nextLayer.keyframes = upsertKeyframeIntoList(
                  layer.keyframes,
                  {
                    position: defaultPos,
                    rotationDeg: defaultRot,
                    scale: defaultScale,
                    puppetPose: resolved.puppetPose,
                    handPoses: resolved.handPoses,
                    expressionId: layer.expressionId,
                    visemeId: layer.visemeId,
                  },
                  'pose',
                  tNow,
                  0.03
                );
              }
              return nextLayer;
            });
          }),
        }),
        { label: opts?.mirror ? `Load Mirrored Pose: ${pose.name}` : `Load Pose: ${pose.name}` }
      );
    },
    [isRecording, updateStoryScene, upsertKeyframeIntoList]
  );

  const handleRevertCharacterToZero = useCallback(
    (itemId: string) => {
      const charItem = sceneState.items.find((i) => i.id === itemId && i.kind === 'character');
      if (!charItem) return;
      const zeroPatch = buildRevertCharacterToZeroPatch(charItem);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId ? { ...item, ...zeroPatch } : item
          ),
        }),
        { label: 'Revert Character to Zero' }
      );
    },
    [sceneState.items, updateStoryScene]
  );

  const handleResetCharacterToNeutral = useCallback(
    (itemId: string) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const neutralFaceParams = item.defaultFaceParams
              ? { ...item.defaultFaceParams }
              : undefined;

            // Clear any pose baked onto motionChain clips that cover the current playhead.
            const spans =
              item.motionChain && item.motionChain.length > 0
                ? resolveMotionChainSpans(item.motionChain)
                : [];
            const activeStepIds = new Set(
              spans
                .filter((s) => tNow >= s.startTime && tNow <= s.startTime + s.durationNorm)
                .map((s) => s.step.id)
            );
            const nextMotionChain =
              item.motionChain && activeStepIds.size > 0
                ? item.motionChain.map((step) =>
                    activeStepIds.has(step.id)
                      ? {
                          ...step,
                          puppetPose: undefined,
                          handPoses: undefined,
                          mixControl: step.mixControl
                            ? { ...step.mixControl, handPoses: undefined }
                            : undefined,
                        }
                      : step
                  )
                : item.motionChain;

            const nextKeyframes = item.keyframes.map((k) =>
              k.puppetPose || k.handPoses || k.faceHeadPose
                ? {
                    ...k,
                    puppetPose: undefined,
                    handPoses: undefined,
                    faceHeadPose: undefined,
                  }
                : k
            );

            const nextLayers = item.animationLayers?.map((layer) => ({
              ...layer,
              puppetPose: undefined,
              handPoses: undefined,
              faceHeadPose: undefined,
              expressionId: 'neutral',
              visemeId: 'rest',
              faceParams: neutralFaceParams,
              keyframes: layer.keyframes.map((k) =>
                k.puppetPose || k.handPoses || k.faceHeadPose
                  ? {
                      ...k,
                      puppetPose: undefined,
                      handPoses: undefined,
                      faceHeadPose: undefined,
                    }
                  : k
              ),
            }));

            return {
              ...item,
              animSlot: 'idle',
              puppetPose: undefined,
              handPoses: undefined,
              faceHeadPose: undefined,
              expressionId: 'neutral',
              visemeId: 'rest',
              faceParams: neutralFaceParams,
              motionChain: nextMotionChain,
              keyframes: nextKeyframes,
              ...(nextLayers ? { animationLayers: nextLayers } : {}),
            };
          }),
        }),
        { label: 'Reset Character to Neutral' }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateHandPose = useCallback(
    (
      itemId: string,
      side: 'left' | 'right' | 'both',
      posePatch: Partial<StoryHandPose>,
      mirrorToOpposite = false,
      options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
    ) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const layerEvalHands = evaluateLayeredCharacterPoseAndFace(
              item,
              tNow,
              prev.duration
            ).handPoses;
            const visibleHands = evaluateLayeredCharacterMotionAndFace(
              item,
              tNow,
              prev.duration
            ).handPoses;
            const prevHands: { left?: StoryHandPose; right?: StoryHandPose } = {
              ...(activeLayer.handPoses ?? {}),
              ...(layerEvalHands?.left ? { left: layerEvalHands.left } : {}),
              ...(layerEvalHands?.right ? { right: layerEvalHands.right } : {}),
            };
            const nextHands: { left?: StoryHandPose; right?: StoryHandPose } = {
              ...prevHands,
            };
            if (side === 'both') {
              const curLeft = prevHands.left ?? visibleHands?.left ?? { ...DEFAULT_HAND_POSE };
              const curRight = prevHands.right ?? visibleHands?.right ?? { ...DEFAULT_HAND_POSE };
              nextHands.left = { ...curLeft, ...posePatch };
              nextHands.right = { ...curRight, ...posePatch };
            } else {
              const curSidePose = prevHands[side] ?? visibleHands?.[side] ?? { ...DEFAULT_HAND_POSE };
              const nextSidePose: StoryHandPose = { ...curSidePose, ...posePatch };
              nextHands[side] = nextSidePose;
              if ((mirrorToOpposite || item.puppetSymmetry) && !options?.ignoreSymmetry) {
                const oppSide = side === 'left' ? 'right' : 'left';
                nextHands[oppSide] = { ...nextSidePose };
              }
            }
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => {
              const nextLayer: StoryAnimationLayer = { ...layer, handPoses: nextHands };
              const defaultPos: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.position : [0, 0, 0];
              const defaultRot: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.rotationDeg : [0, 0, 0];
              const defaultScale: [number, number, number] =
                layer.isBase || layer.blendMode === 'override' ? item.scale : [1, 1, 1];
              const tol = isRecording ? 0.018 : 0.025;
              const existingNearPoseKf = layer.keyframes.find(
                (kf) => Math.abs(kf.time - tNow) < tol && (kf.kind ?? 'transform') === 'pose'
              );
              const preservedPuppetPose = existingNearPoseKf?.puppetPose;

              if (prev.autoKey || isRecording || options?.forceKey) {
                let baseKfs = layer.keyframes;
                // If force-keying a hand grab/release mid-timeline with no prior hand keyframes,
                // preserve the prior hand pose at t=0 so the hand transitions naturally.
                if (
                  options?.forceKey &&
                  tNow > 0.015 &&
                  !baseKfs.some((k) => k.handPoses !== undefined)
                ) {
                  const existingAtZero = baseKfs.find(
                    (kf) => Math.abs(kf.time) < 0.015 && (kf.kind ?? 'transform') === 'pose'
                  );
                  baseKfs = upsertKeyframeIntoList(
                    baseKfs,
                    {
                      position: defaultPos,
                      rotationDeg: defaultRot,
                      scale: defaultScale,
                      puppetPose: existingAtZero?.puppetPose,
                      handPoses: prevHands,
                      expressionId: layer.expressionId,
                      visemeId: layer.visemeId,
                    },
                    'pose',
                    0,
                    0.015
                  );
                }
                nextLayer.keyframes = upsertKeyframeIntoList(
                  baseKfs,
                  {
                    position: defaultPos,
                    rotationDeg: defaultRot,
                    scale: defaultScale,
                    puppetPose: preservedPuppetPose,
                    handPoses: nextHands,
                    expressionId: layer.expressionId,
                    visemeId: layer.visemeId,
                  },
                  'pose',
                  tNow,
                  tol
                );
              } else {
                const handKfs = layer.keyframes.filter((k) => Boolean(k.handPoses));
                if (handKfs.length === 1) {
                  const targetId = handKfs[0].id;
                  nextLayer.keyframes = layer.keyframes.map((k) =>
                    k.id === targetId ? { ...k, handPoses: { ...nextHands } } : k
                  );
                } else if (handKfs.length > 1) {
                  nextLayer.keyframes = upsertKeyframeIntoList(
                    layer.keyframes,
                    {
                      position: defaultPos,
                      rotationDeg: defaultRot,
                      scale: defaultScale,
                      puppetPose: preservedPuppetPose,
                      handPoses: nextHands,
                      expressionId: layer.expressionId,
                      visemeId: layer.visemeId,
                    },
                    'pose',
                    tNow,
                    0.025
                  );
                }
              }
              return nextLayer;
            });
          }),
        }),
        {
          label: options?.forceKey ? 'Wrap Hand Grip' : 'Pose Hand',
          coalesceKey: isRecording ? 'story:liveRecord' : `story:hand:${itemId}:${side}`,
          coalesceWindowMs: isRecording ? 1500 : 600,
        }
      );
    },
    [isRecording, updateStoryScene, upsertKeyframeIntoList]
  );

  const handleUpdateLook = useCallback(
    (patch: Partial<StoryLookSettings>) => {
      updateStoryScene(
        (prev) => {
          const nextLook = { ...prev.look, ...patch };
          let nextLights = prev.lights;
          if (
            typeof patch.sunAngleDeg === 'number' ||
            typeof patch.sunElevationDeg === 'number'
          ) {
            const keyIdx = prev.lights.findIndex((l) => l.id === 'light_key_sun');
            const fallbackDirIdx = prev.lights.findIndex((l) => l.kind === 'directional');
            const targetIdx = keyIdx >= 0 ? keyIdx : fallbackDirIdx;
            if (targetIdx >= 0) {
              const targetLight = prev.lights[targetIdx];
              const azRad = ((nextLook.sunAngleDeg ?? 42) * Math.PI) / 180;
              const elRad = (Math.max(8, Math.min(85, nextLook.sunElevationDeg ?? 46)) * Math.PI) / 180;
              const dist = prev.worldImported ? 18 : 12;
              const horiz = Math.cos(elRad) * dist;
              const t = targetLight.target ?? [0, 0.8, 0];
              const keyPos: [number, number, number] = [
                Number((t[0] + Math.sin(azRad) * horiz).toFixed(2)),
                Number((t[1] + Math.sin(elRad) * dist).toFixed(2)),
                Number((t[2] + Math.cos(azRad) * horiz).toFixed(2)),
              ];
              nextLights = prev.lights.map((l, i) =>
                i === targetIdx ? { ...l, position: keyPos } : l
              );
            }
          }
          return { ...prev, look: nextLook, lights: nextLights };
        },
        { label: 'Edit Scene Look', coalesceKey: 'story:look' }
      );
    },
    [updateStoryScene]
  );

  const handleApplySunPreset = useCallback(
    (azimuthDeg: number, elevationDeg: number) => {
      updateStoryScene(
        (prev) => {
          const charItem =
            prev.items.find((it) => it.kind === 'character' && selectedIds.includes(it.id)) ??
            prev.items.find((it) => it.kind === 'character' && it.visible);
          const center: [number, number, number] = charItem
            ? [charItem.position[0], charItem.position[1] + 0.9, charItem.position[2]]
            : [0, 0.8, 0];
          const rotRad = charItem ? (charItem.rotationDeg[1] * Math.PI) / 180 : 0;
          const worldAzDeg = azimuthDeg + (charItem ? charItem.rotationDeg[1] : 0);
          const normAz = ((worldAzDeg % 360) + 360) % 360;
          const azRad = (normAz * Math.PI) / 180;
          const elRad = (Math.max(8, Math.min(85, elevationDeg)) * Math.PI) / 180;
          const dist = prev.worldImported ? 18 : 12;
          const horiz = Math.cos(elRad) * dist;
          void rotRad;
          const keyPos: [number, number, number] = [
            Number((center[0] + Math.sin(azRad) * horiz).toFixed(2)),
            Number((center[1] + Math.sin(elRad) * dist).toFixed(2)),
            Number((center[2] + Math.cos(azRad) * horiz).toFixed(2)),
          ];
          const keyIdx = prev.lights.findIndex((l) => l.id === 'light_key_sun');
          const fallbackDirIdx = prev.lights.findIndex((l) => l.kind === 'directional');
          const targetIdx = keyIdx >= 0 ? keyIdx : fallbackDirIdx;
          const nextLights =
            targetIdx >= 0
              ? prev.lights.map((l, i) =>
                  i === targetIdx ? { ...l, position: keyPos, target: center, visible: true } : l
                )
              : prev.lights;
          return {
            ...prev,
            look: {
              ...prev.look,
              sunAngleDeg: Math.round(normAz),
              sunElevationDeg: Math.round(elevationDeg),
            },
            lights: nextLights,
          };
        },
        { label: 'Set Key Sun Angle' }
      );
    },
    [selectedIds, updateStoryScene]
  );

  const handleApplyCameraFraming = useCallback(
    (preset: StoryCameraFramingPreset) => {
      const targetFov = preset === 'closeup' ? 32 : preset === 'wide' ? 52 : 42;
      setActiveViewportFov(targetFov);
      viewportActionsRef.current?.frameCameraPreset(preset, targetFov);
      if (sceneState.activeCameraId !== 'studio') {
        handleUpdateCamera(sceneState.activeCameraId, { fov: targetFov });
      }
    },
    [handleUpdateCamera, sceneState.activeCameraId]
  );

  const handleChangeActiveFov = useCallback(
    (fov: number) => {
      setActiveViewportFov(fov);
      viewportActionsRef.current?.setActiveFov(fov);
      if (sceneState.activeCameraId !== 'studio') {
        handleUpdateCamera(sceneState.activeCameraId, { fov });
      }
    },
    [handleUpdateCamera, sceneState.activeCameraId]
  );

  const handleChangeOrthoLockMode = useCallback((mode: StoryOrthoViewLockMode) => {
    setOrthoLockMode(mode);
    setActiveViewAngle(
      mode === 'front'
        ? 'F'
        : mode === 'left'
        ? 'L'
        : mode === 'right'
        ? 'R'
        : mode === 'top'
        ? 'T'
        : null
    );
  }, []);

  const handleTogglePreviewMode = useCallback(() => {
    setIsPreviewMode((prev) => {
      const next = !prev;
      if (next) {
        setOrthoLockMode('off');
        setIsRecording(false);
        setPlayhead(0);
        setIsPlaying(true);
      } else {
        setIsPlaying(false);
      }
      return next;
    });
  }, []);

  // Quick Scene Blocking Actions (Drop Flush / Walk To / Sit On Prop / Converse Overlay)
  const handleDropItemToSurface = useCallback(
    (itemId: string) => {
      const item = sceneState.items.find((i) => i.id === itemId);
      if (!item || item.kind === 'audio' || item.parentItemId) return;
      const cur = evaluateLayeredItemTransform(item, playheadRef.current, sceneState.duration);
      const groundY =
        viewportActionsRef.current?.getSurfaceHeightBelow(
          cur.position[0],
          cur.position[2],
          Math.max(cur.position[1] + 5, 60),
          itemId
        ) ??
        (sceneState.worldImported && currentLevel
          ? sampleStoryWorldGroundY(currentLevel, cur.position[0], cur.position[2])
          : 0);
      handleUpdateSceneItem(itemId, {
        position: [cur.position[0], Number(groundY.toFixed(3)), cur.position[2]],
      });
    },
    [currentLevel, handleUpdateSceneItem, sceneState.duration, sceneState.items, sceneState.worldImported]
  );

  const handleQuickWalkToTarget = useCallback(
    (charId: string, targetId: string) => {
      const charItem = sceneState.items.find(
        (i) => i.id === charId && i.kind === 'character'
      );
      const targetItem = sceneState.items.find(
        (i) => i.id === targetId && i.kind !== 'audio'
      );
      if (!charItem || !targetItem) return;

      const tNow = clampNum(playheadRef.current, 0, 0.85);
      const curXform = evaluateLayeredItemTransform(charItem, tNow, sceneState.duration);
      const tgtXform = evaluateLayeredItemTransform(targetItem, tNow, sceneState.duration);
      const bounds = viewportActionsRef.current?.measureItemBounds(targetId);

      let dx = curXform.position[0] - tgtXform.position[0];
      let dz = curXform.position[2] - tgtXform.position[2];
      let dist = Math.hypot(dx, dz);
      if (dist < 0.05) {
        dx = 0;
        dz = 1;
        dist = 1;
      }
      const radiusXZ = bounds ? Math.max(bounds.size[0], bounds.size[2]) * 0.5 : 0.45;
      const standDist = radiusXZ + 0.65;
      const destX = Number((tgtXform.position[0] + (dx / dist) * standDist).toFixed(3));
      const destZ = Number((tgtXform.position[2] + (dz / dist) * standDist).toFixed(3));
      const destY = Number(
        (
          viewportActionsRef.current?.getSurfaceHeightBelow(
            destX,
            destZ,
            tgtXform.position[1] + 3,
            charId
          ) ?? tgtXform.position[1]
        ).toFixed(3)
      );
      const yawDeg = Number(
        ((Math.atan2(tgtXform.position[0] - destX, tgtXform.position[2] - destZ) * 180) / Math.PI).toFixed(1)
      );
      const walkDurNorm = clampNum(2.2 / Math.max(1, sceneState.duration), 0.1, 1 - tNow);
      const endT = clampNum(tNow + walkDurNorm, 0.05, 1);

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const existing = item.motionChain ?? [];
            const overlays = existing.filter((s) => s.bodyMask && s.bodyMask !== 'fullBody');
            const priorFull = resolveMotionChainSpans(
              existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody')
            )
              .filter((sp) => sp.startTime < tNow - 0.02)
              .map((sp) => ({
                ...sp.step,
                startTime: sp.startTime,
                durationNorm: clampNum(
                  Math.min(sp.durationNorm, tNow - sp.startTime),
                  0.04,
                  1 - sp.startTime
                ),
              }));

            const walkStep: StoryMotionChainStep = {
              id: `chain_${uid()}`,
              presetId: 'mot_walk',
              label: 'Casual Walk',
              slot: 'walk',
              bodyMask: 'fullBody',
              speed: 1,
              blendIn: 0.25,
              blendOut: 0.25,
              mirror: false,
              loop: true,
              startTime: tNow,
              durationNorm: walkDurNorm,
            };

            const nextChain: StoryMotionChainStep[] = [...priorFull, walkStep, ...overlays];
            if (endT < 0.96) {
              nextChain.push({
                id: `chain_${uid()}`,
                presetId: 'mot_idle',
                label: 'Balanced Idle',
                slot: 'idle',
                bodyMask: 'fullBody',
                speed: 1,
                blendIn: 0.3,
                blendOut: 0.2,
                mirror: false,
                loop: true,
                startTime: endT,
                durationNorm: clampNum(1 - endT, 0.04, 1 - endT),
              });
            }

            let nextKfs = upsertKeyframeIntoList(
              item.keyframes,
              {
                position: curXform.position,
                rotationDeg: [0, yawDeg, 0],
                scale: item.scale,
                puppetPose: item.puppetPose,
                handPoses: item.handPoses,
                expressionId: item.expressionId,
                visemeId: item.visemeId,
              },
              'transform',
              tNow,
              0.02
            );
            nextKfs = upsertKeyframeIntoList(
              nextKfs,
              {
                position: [destX, destY, destZ],
                rotationDeg: [0, yawDeg, 0],
                scale: item.scale,
                puppetPose: item.puppetPose,
                handPoses: item.handPoses,
                expressionId: item.expressionId,
                visemeId: item.visemeId,
              },
              'transform',
              endT,
              0.02
            );

            return {
              ...item,
              position: endT <= 0.05 ? [destX, destY, destZ] : item.position,
              rotationDeg: [0, yawDeg, 0],
              keepFeetPlanted: true,
              puppetPose: undefined,
              motionChain: nextChain,
              keyframes: nextKfs,
              livingLife: {
                ...createDefaultLivingLife(),
                ...(item.livingLife ?? {}),
                lookAtTargetId: targetId,
              },
            };
          }),
        }),
        { label: `Walk ${charItem.name} to ${targetItem.name}` }
      );
      setPlayhead(endT);
    },
    [sceneState.duration, sceneState.items, updateStoryScene, upsertKeyframeIntoList]
  );

  const handleQuickSitOnProp = useCallback(
    (charId: string, propId: string, faceTargetId?: string | null) => {
      const charItem = sceneState.items.find(
        (i) => i.id === charId && i.kind === 'character'
      );
      const propItem = sceneState.items.find(
        (i) => i.id === propId && i.kind !== 'audio'
      );
      if (!charItem || !propItem) return;

      const tNow = clampNum(playheadRef.current, 0, 0.92);
      const bounds = viewportActionsRef.current?.measureItemBounds(propId);
      const propPos = evaluateLayeredItemTransform(propItem, tNow, sceneState.duration).position;
      const seatX = Number((bounds ? bounds.center[0] : propPos[0]).toFixed(3));
      const seatZ = Number((bounds ? bounds.center[2] : propPos[2]).toFixed(3));
      const rawTopY = bounds ? bounds.max[1] : propPos[1] + 0.52;
      const seatY = Number(Math.max(0, rawTopY - 0.12).toFixed(3));

      let seatYaw = propItem.rotationDeg[1];
      if (faceTargetId && faceTargetId !== 'camera') {
        const faceItem = sceneState.items.find(
          (i) => i.id === faceTargetId && i.kind !== 'audio'
        );
        if (faceItem) {
          const facePos = evaluateLayeredItemTransform(faceItem, tNow, sceneState.duration).position;
          seatYaw = Number(
            ((Math.atan2(facePos[0] - seatX, facePos[2] - seatZ) * 180) / Math.PI).toFixed(1)
          );
        }
      } else if (faceTargetId === 'camera') {
        const camPose = viewportActionsRef.current?.getCameraPose();
        if (camPose) {
          seatYaw = Number(
            ((Math.atan2(camPose.position[0] - seatX, camPose.position[2] - seatZ) * 180) / Math.PI).toFixed(1)
          );
        }
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const existing = item.motionChain ?? [];
            const overlays = existing.filter((s) => s.bodyMask && s.bodyMask !== 'fullBody');
            const priorFull = resolveMotionChainSpans(
              existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody')
            )
              .filter((sp) => sp.startTime < tNow - 0.02)
              .map((sp) => ({
                ...sp.step,
                startTime: sp.startTime,
                durationNorm: clampNum(
                  Math.min(sp.durationNorm, tNow - sp.startTime),
                  0.04,
                  1 - sp.startTime
                ),
              }));

            const sitStep: StoryMotionChainStep = {
              id: `chain_${uid()}`,
              presetId: 'mot_sit',
              label: 'Seated Idle',
              slot: 'sit',
              bodyMask: 'fullBody',
              speed: 0.9,
              blendIn: 0.3,
              blendOut: 0.25,
              mirror: false,
              loop: true,
              startTime: tNow,
              durationNorm: clampNum(1 - tNow, 0.08, 1 - tNow),
            };

            const nextKfs =
              prev.autoKey || item.keyframes.length > 1
                ? upsertKeyframeIntoList(
                    item.keyframes,
                    {
                      position: [seatX, seatY, seatZ],
                      rotationDeg: [0, seatYaw, 0],
                      scale: item.scale,
                      puppetPose: item.puppetPose,
                      handPoses: item.handPoses,
                      expressionId: item.expressionId,
                      visemeId: item.visemeId,
                    },
                    'transform',
                    tNow,
                    0.02
                  )
                : [
                    {
                      id: item.keyframes[0]?.id ?? `kf_${uid()}`,
                      time: item.keyframes[0]?.time ?? 0,
                      kind: 'transform' as const,
                      position: [seatX, seatY, seatZ] as [number, number, number],
                      rotationDeg: [0, seatYaw, 0] as [number, number, number],
                      scale: item.scale,
                    },
                  ];

            return {
              ...item,
              position: [seatX, seatY, seatZ],
              rotationDeg: [0, seatYaw, 0],
              animSlot: 'sit',
              keepFeetPlanted: false,
              puppetPose: undefined,
              motionChain: [...priorFull, sitStep, ...overlays],
              keyframes: nextKfs,
              livingLife: {
                ...createDefaultLivingLife(),
                ...(item.livingLife ?? {}),
                lookAtTargetId: faceTargetId ?? item.livingLife?.lookAtTargetId ?? null,
              },
            };
          }),
        }),
        { label: `Sit ${charItem.name} on ${propItem.name}` }
      );
    },
    [sceneState.duration, sceneState.items, updateStoryScene, upsertKeyframeIntoList]
  );

  const handleQuickConverseOverlay = useCallback(
    (charId: string, listenerId: string) => {
      const tNow = clampNum(playheadRef.current, 0, 0.92);
      const durNorm = clampNum(2.8 / Math.max(1, sceneState.duration), 0.1, 1 - tNow);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== charId) return item;
            const talkOverlay: StoryMotionChainStep = {
              id: `chain_${uid()}`,
              presetId: 'mot_talk',
              label: 'Converse / Talk',
              slot: 'talk',
              bodyMask: 'upperBody',
              speed: 1.0,
              blendIn: 0.25,
              blendOut: 0.25,
              mirror: false,
              loop: true,
              startTime: tNow,
              durationNorm: durNorm,
            };
            return {
              ...item,
              motionChain: [...(item.motionChain ?? []), talkOverlay],
              livingLife: {
                ...createDefaultLivingLife(),
                ...(item.livingLife ?? {}),
                lookAtTargetId: listenerId,
              },
            };
          }),
        }),
        { label: 'Add Converse Overlay' }
      );
    },
    [sceneState.duration, updateStoryScene]
  );

  // Contact Pinning & Path Blocking (Green Character Pin -> Red Target Pin)
  useEffect(() => {
    if (leftTab !== 'animate' || animateSubTab !== 'pinPath' || isPreviewMode) {
      setPinClickMode('none');
    }
  }, [animateSubTab, isPreviewMode, leftTab]);

  const buildInitialPinPlan = useCallback(
    (prev: StorySceneState, charId: string, explicitPropId?: string | null): StoryPinPathPlan | null => {
      const charItem = prev.items.find((i) => i.id === charId && i.kind === 'character');
      if (!charItem) return null;

      const seatProp =
        (explicitPropId
          ? prev.items.find((i) => i.id === explicitPropId && i.kind !== 'audio')
          : null) ??
        prev.items.find(
          (i) =>
            i.kind === 'object' &&
            i.visible &&
            /log|bench|chair|seat|stump|crate|sofa|couch/i.test(i.name)
        ) ??
        prev.items.find((i) => i.kind === 'object' && i.visible) ??
        null;

      let redTargetPos: [number, number, number] | undefined;
      let redTargetItemId: string | null = seatProp?.id ?? null;
      if (seatProp) {
        const bounds = viewportActionsRef.current?.measureItemBounds(seatProp.id);
        if (bounds) {
          redTargetPos = [
            Number(bounds.center[0].toFixed(3)),
            Number(bounds.max[1].toFixed(3)),
            Number(bounds.center[2].toFixed(3)),
          ];
        } else {
          const propXform = evaluateLayeredItemTransform(
            seatProp,
            playheadRef.current,
            prev.duration
          );
          redTargetPos = [
            Number(propXform.position[0].toFixed(3)),
            Number((propXform.position[1] + 0.45).toFixed(3)),
            Number(propXform.position[2].toFixed(3)),
          ];
        }
      }

      const targetRef = redTargetPos ?? [
        Number((charItem.position[0] + 1.8).toFixed(3)),
        0.42,
        Number((charItem.position[2] - 1.4).toFixed(3)),
      ];
      const camPose = viewportActionsRef.current?.getCameraPose();
      const redTargetYawDeg = camPose
        ? Number(
            (
              (Math.atan2(
                camPose.position[0] - targetRef[0],
                camPose.position[2] - targetRef[2]
              ) *
                180) /
              Math.PI
            ).toFixed(1)
          )
        : charItem.rotationDeg[1];

      return createDefaultPinPathPlan({
        charItem,
        redTargetPos: targetRef,
        redTargetYawDeg,
        redTargetItemId,
        startTimeNorm: clampNum(playheadRef.current, 0, 0.78),
      });
    },
    []
  );

  const handleInitOrUpdatePinPlan = useCallback(
    (charId: string, patch?: Partial<StoryPinPathPlan>) => {
      updateStoryScene(
        (prev) => {
          const existing = prev.pinPathPlans?.[charId];
          const basePlan = existing ?? buildInitialPinPlan(prev, charId);
          if (!basePlan) return prev;
          const nextPlan: StoryPinPathPlan = {
            ...basePlan,
            ...(patch ?? {}),
            charId,
            enabled: true,
          };
          // When switching endAction to Pick Up or Throw without an explicit custom yaw,
          // align the target facing with the natural forward approach direction (character -> prop).
          if (
            (patch?.endAction === 'pickUp' || patch?.endAction === 'throw') &&
            patch.redTargetYawDeg === undefined
          ) {
            const charItem = prev.items.find((i) => i.id === charId);
            if (charItem) {
              const dx = nextPlan.redTargetPos[0] - charItem.position[0];
              const dz = nextPlan.redTargetPos[2] - charItem.position[2];
              if (Math.hypot(dx, dz) > 0.15) {
                nextPlan.redTargetYawDeg = Number(
                  ((Math.atan2(dx, dz) * 180) / Math.PI).toFixed(1)
                );
              } else {
                nextPlan.redTargetYawDeg = charItem.rotationDeg[1] ?? 0;
              }
            }
          }
          return {
            ...prev,
            pinPathPlans: {
              ...(prev.pinPathPlans ?? {}),
              [charId]: nextPlan,
            },
          };
        },
        {
          label: 'Adjust Contact Pin',
          coalesceKey: `story:pin:${charId}`,
          coalesceWindowMs: 450,
        }
      );
    },
    [buildInitialPinPlan, updateStoryScene]
  );

  const handleDeletePinPlan = useCallback(
    (charId: string) => {
      setPinClickMode('none');
      updateStoryScene(
        (prev) => {
          const next = { ...(prev.pinPathPlans ?? {}) };
          delete next[charId];
          return { ...prev, pinPathPlans: next };
        },
        { label: 'Clear Contact Pin' }
      );
    },
    [updateStoryScene]
  );

  const handleSnapRedToPropTop = useCallback(
    (charId: string, propId: string) => {
      const propItem = sceneState.items.find((i) => i.id === propId && i.kind !== 'audio');
      if (!propItem) return;
      const bounds = viewportActionsRef.current?.measureItemBounds(propId);
      const propPos = evaluateLayeredItemTransform(
        propItem,
        playheadRef.current,
        sceneState.duration
      ).position;
      const propSetup = resolveEffectivePropSetup(propItem);
      const seatOffset = propSetup?.seatOffset ?? [0, 0, 0];
      const spotLocalX =
        seatOffset[0] !== 0
          ? seatOffset[0]
          : resolveSeatSpotLocalX(propSetup?.seatSpotPreset, bounds?.size[0] ?? 1.6);
      const basePos: [number, number, number] = bounds
        ? [bounds.center[0], bounds.max[1], bounds.center[2]]
        : [propPos[0], propPos[1] + 0.45, propPos[2]];
      const nextRedPos: [number, number, number] = [
        Number(basePos[0].toFixed(3)),
        Number((basePos[1] + seatOffset[1]).toFixed(3)),
        Number((basePos[2] + seatOffset[2]).toFixed(3)),
      ];
      const propYawDeg = evaluateLayeredItemTransform(
        propItem,
        playheadRef.current,
        sceneState.duration
      ).rotationDeg[1];
      handleInitOrUpdatePinPlan(charId, {
        redTargetPos: nextRedPos,
        redTargetItemId: propId,
        seatSpotPreset: propSetup?.seatSpotPreset ?? 'center',
        seatShiftX: spotLocalX,
        ...(typeof propSetup?.seatYawOffsetDeg === 'number'
          ? { redTargetYawDeg: Number((propYawDeg + propSetup.seatYawOffsetDeg).toFixed(1)) }
          : {}),
        ...(typeof propSetup?.pickupHeight === 'string'
          ? { pickupHeight: propSetup.pickupHeight }
          : {}),
        ...(typeof propSetup?.throwDistance === 'number'
          ? { throwDistance: propSetup.throwDistance }
          : {}),
        showInViewport: true,
      });
    },
    [handleInitOrUpdatePinPlan, sceneState.duration, sceneState.items]
  );

  const handleMatchRedFrontToCamera = useCallback(
    (charId: string) => {
      const camPose = viewportActionsRef.current?.getCameraPose();
      if (!camPose) return;
      updateStoryScene(
        (prev) => {
          const plan = prev.pinPathPlans?.[charId] ?? buildInitialPinPlan(prev, charId);
          if (!plan) return prev;
          const yaw = Number(
            (
              (Math.atan2(
                camPose.position[0] - plan.redTargetPos[0],
                camPose.position[2] - plan.redTargetPos[2]
              ) *
                180) /
              Math.PI
            ).toFixed(1)
          );
          return {
            ...prev,
            pinPathPlans: {
              ...(prev.pinPathPlans ?? {}),
              [charId]: { ...plan, redTargetYawDeg: yaw },
            },
          };
        },
        { label: 'Face Red Marker to Camera' }
      );
    },
    [buildInitialPinPlan, updateStoryScene]
  );

  const handleProcessPinPath = useCallback(
    (
      charId: string,
      jumpToEnd = false,
      options?: {
        planOverride?: StoryPinPathPlan;
        targetBoundsOverride?: TargetPropBounds | null;
        promotedItem?: StorySceneItem | null;
        promotedFromStageSenseTarget?: StageSenseScannedTarget | null;
      }
    ) => {
      const charItem = sceneState.items.find((i) => i.id === charId && i.kind === 'character');
      if (!charItem) return;
      const plan =
        options?.planOverride ??
        sceneState.pinPathPlans?.[charId] ??
        buildInitialPinPlan(sceneState, charId);
      if (!plan) return;

      const startNorm = clampNum(plan.startTimeNorm, 0, 0.85);
      const startTr = evaluateLayeredItemTransform(charItem, startNorm, sceneState.duration);
      const metrics = viewportActionsRef.current?.measureCharacterPinMetrics(charId);
      const targetBounds =
        options?.targetBoundsOverride ??
        (plan.redTargetItemId
          ? viewportActionsRef.current?.measureItemBounds(plan.redTargetItemId) ?? null
          : null);
      const manualObstacles = (plan.stepOverItemIds ?? [])
        .map((obsId) => viewportActionsRef.current?.measureItemBounds(obsId) ?? null)
        .filter((b): b is NonNullable<typeof b> => Boolean(b));

      // Automatically include Stage Sense `stepOver` / `climb` objects crossed by the walk path
      const excludeSceneItemIds = new Set<string>(plan.stepOverItemIds ?? []);
      if (plan.redTargetItemId) excludeSceneItemIds.add(plan.redTargetItemId);
      const excludeTargetIds = new Set<string>();
      if (options?.promotedFromStageSenseTarget) {
        excludeTargetIds.add(options.promotedFromStageSenseTarget.id);
      }
      const autoStageSenseObstacles = findStageSenseObstaclesAlongPath({
        startXZ: [startTr.position[0], startTr.position[2]],
        endXZ: [plan.redTargetPos[0], plan.redTargetPos[2]],
        waypointsXZ: plan.waypoints ?? [],
        stageSenseTargets,
        excludeSceneItemIds,
        excludeTargetIds,
      });
      const stepOverObstacles = [
        ...manualObstacles,
        ...autoStageSenseObstacles.map((o) => o.bounds),
      ];

      const targetPropItem =
        options?.promotedItem ??
        (plan.redTargetItemId
          ? sceneState.items.find((i) => i.id === plan.redTargetItemId) ?? null
          : null);
      const targetPropSetup = resolveEffectivePropSetup(targetPropItem);
      const maxObstacleSavedClearance = (plan.stepOverItemIds ?? []).reduce((acc, obsId) => {
        const obsItem = sceneState.items.find((i) => i.id === obsId);
        const saved = resolveEffectivePropSetup(obsItem)?.stepOverClearance ?? 0;
        return Math.max(acc, saved);
      }, 0);
      const effectivePlan: StoryPinPathPlan = {
        ...plan,
        obstacleActionMode:
          plan.obstacleActionMode ??
          (autoStageSenseObstacles[0]?.recommendedMode ?? undefined),
        seatShiftX:
          plan.seatShiftX !== undefined
            ? plan.seatShiftX
            : targetPropSetup
            ? targetPropSetup.seatOffset?.[0] ||
              resolveSeatSpotLocalX(targetPropSetup.seatSpotPreset, targetBounds?.size[0] ?? 1.6)
            : undefined,
        pickupHeight: plan.pickupHeight ?? targetPropSetup?.pickupHeight,
        throwDistance: plan.throwDistance ?? targetPropSetup?.throwDistance,
        obstacleClearance:
          plan.obstacleClearance !== undefined
            ? plan.obstacleClearance
            : maxObstacleSavedClearance > 0
            ? maxObstacleSavedClearance
            : undefined,
      };

      const obstacleCapabilities: Record<
        string,
        {
          capability?: import('../../types/maker').StoryObjectInteractionCapability;
          capabilityActive?: boolean;
        }
      > = {};
      for (const obsId of effectivePlan.stepOverItemIds ?? []) {
        const obsItem = sceneState.items.find((i) => i.id === obsId);
        const obsSetup = resolveEffectivePropSetup(obsItem);
        if (obsSetup?.capability) {
          obstacleCapabilities[obsId] = {
            capability: obsSetup.capability,
            capabilityActive: obsSetup.capabilityActive,
          };
        }
      }

      const baked = synthesizePinPathAnimation({
        item: charItem,
        plan: effectivePlan,
        startPos: startTr.position,
        startYawDeg: startTr.rotationDeg[1],
        sceneDurationSec: sceneState.duration,
        metrics,
        targetBounds,
        stepOverObstacles,
        obstacleCapabilities,
        sampleGroundY: viewportActionsRef.current
          ? (x, z) => viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, charId) ?? 0
          : undefined,
      });

      const oldDur = Math.max(0.5, sceneState.duration);
      const newDur = Math.max(oldDur, baked.computed.recommendedSceneDurationSec);
      const timeScale = oldDur / newDur;

      // For pickUp / throw Pin & Path actions targeting a prop, wire real hand attachment
      // and (for throw) gravity + bounce parabolic physics right on release!
      const interactedPropId =
        (effectivePlan.endAction === 'pickUp' || effectivePlan.endAction === 'throw') &&
        effectivePlan.redTargetItemId
          ? effectivePlan.redTargetItemId
          : null;
      const actionSpan = Math.max(
        0.04,
        baked.computed.settleEndNorm - baked.computed.walkEndNorm
      );
      // Use exact synchronized grasp & release timeline milestones from the Pick Up / Throw motion planner
      const grabNorm = clampNum(
        baked.computed.pickUpGrabNorm ?? baked.computed.walkEndNorm + actionSpan * 0.36,
        0.01,
        0.95
      );
      const releaseNorm = clampNum(
        baked.computed.throwReleaseNorm ?? baked.computed.walkEndNorm + actionSpan * 0.72,
        Math.min(0.97, grabNorm + 0.02),
        0.98
      );

      updateStoryScene(
        (prev) => {
          const baseItems = options?.promotedItem
            ? [...prev.items, options.promotedItem]
            : prev.items;

          let nextStageSense = prev.stageSense;
          if (options?.promotedItem && options?.promotedFromStageSenseTarget) {
            const srcTarget = options.promotedFromStageSenseTarget;
            const baseSense = {
              ...DEFAULT_STAGE_SENSE_CONFIG,
              ...(prev.stageSense ?? {}),
            };
            const prevOv = baseSense.overrides?.[srcTarget.id];
            nextStageSense = {
              ...baseSense,
              overrides: {
                ...(baseSense.overrides ?? {}),
                [srcTarget.id]: {
                  ...(prevOv ?? {}),
                  disabled: true,
                },
                [`ss_item_${options.promotedItem.id}`]: {
                  ...(prevOv ?? {}),
                  disabled: false,
                  tags: [...srcTarget.tags],
                  physicsReady:
                    effectivePlan.endAction === 'throw' ? true : srcTarget.physicsReady,
                },
              },
            };
          }

          return {
            ...prev,
            duration: newDur,
            stageSense: nextStageSense,
            beats:
              timeScale < 0.999
                ? (prev.beats ?? []).map((b) => ({
                    ...b,
                    time: clampNum(b.time * timeScale, 0, 1),
                  }))
                : prev.beats,
            cameraLookCues:
              timeScale < 0.999
                ? (prev.cameraLookCues ?? []).map((c) => ({
                    ...c,
                    time: clampNum(c.time * timeScale, 0, 1),
                  }))
                : prev.cameraLookCues,
            pinPathPlans: {
              ...(prev.pinPathPlans ?? {}),
              [charId]: { ...plan },
            },
            items: baseItems.map((it) => {
              if (it.id === charId) {
                const scaledUpperLayers = (it.animationLayers ?? [])
                  .filter((l) => !l.isBase && l.id !== BASE_LAYER_ID)
                  .map((l) => ({
                    ...l,
                    keyframes:
                      timeScale < 0.999
                        ? l.keyframes.map((k) => ({ ...k, time: clampNum(k.time * timeScale, 0, 1) }))
                        : l.keyframes,
                  }));
                const hasBase = (it.animationLayers ?? []).some(
                  (l) => l.isBase || l.id === BASE_LAYER_ID
                );
                const nextLayers = hasBase
                  ? (it.animationLayers ?? []).map((l) =>
                      l.isBase || l.id === BASE_LAYER_ID
                        ? { ...l, keyframes: baked.keyframes, puppetPose: undefined }
                        : {
                            ...l,
                            keyframes:
                              timeScale < 0.999
                                ? l.keyframes.map((k) => ({
                                    ...k,
                                    time: clampNum(k.time * timeScale, 0, 1),
                                  }))
                                : l.keyframes,
                          }
                    )
                  : scaledUpperLayers.length > 0
                  ? scaledUpperLayers
                  : it.animationLayers;

                return {
                  ...it,
                  position: baked.position,
                  rotationDeg: baked.rotationDeg,
                  animSlot: baked.computed.slot,
                  keepFeetPlanted: baked.keepFeetPlanted,
                  puppetPose: undefined,
                  keyframes: baked.keyframes,
                  motionChain: baked.motionChain,
                  animationLayers: nextLayers,
                };
              }

              // Attach & optionally throw the targeted pickup prop with real gravity/bounce physics
              if (interactedPropId && it.id === interactedPropId) {
                const scaledKfs =
                  timeScale < 0.999
                    ? (it.keyframes ?? []).map((k) => ({
                        ...k,
                        time: clampNum(k.time * timeScale, 0, 1),
                      }))
                    : [...(it.keyframes ?? [])];
                const existingAtt = (it.attachmentKeys ?? [])
                  .map((a) => ({
                    ...a,
                    time: timeScale < 0.999 ? clampNum(a.time * timeScale, 0, 1) : a.time,
                  }))
                  .filter((a) => a.time < grabNorm - 0.01);

                // Keep the prop 100% motionless on its resting spot until the exact hand-contact grabNorm!
                // (Prevents transform keyframes for the later throw from lifting/floating the rock early.)
                const preGrabKfs = scaledKfs.filter((k) => k.time < grabNorm - 0.004);
                const restTr =
                  preGrabKfs.length > 0
                    ? evaluateLayeredItemTransform(it, baked.computed.startTimeNorm, oldDur)
                    : {
                        position: [...it.position] as [number, number, number],
                        rotationDeg: [...it.rotationDeg] as [number, number, number],
                        scale: [...it.scale] as [number, number, number],
                      };
                const groundedPreGrabKfs = [...preGrabKfs];
                if (groundedPreGrabKfs.length === 0) {
                  groundedPreGrabKfs.push({
                    id: `kf_${uid()}`,
                    time: 0,
                    kind: 'transform',
                    curvePreset: 'linear',
                    position: [...restTr.position],
                    rotationDeg: [...restTr.rotationDeg],
                    scale: [...restTr.scale],
                  });
                }
                const holdTime = Math.max(0.001, Number((grabNorm - 0.002).toFixed(4)));
                groundedPreGrabKfs.push({
                  id: `kf_${uid()}`,
                  time: holdTime,
                  kind: 'transform',
                  curvePreset: 'linear',
                  position: [...restTr.position],
                  rotationDeg: [...restTr.rotationDeg],
                  scale: [...restTr.scale],
                });

                const handJoint =
                  baked.computed.actionHand === 'left'
                    ? ('leftHand' as const)
                    : ('rightHand' as const);
                const grabKey = {
                  id: `att_${uid()}`,
                  time: grabNorm,
                  parentItemId: charId,
                  attachJoint: handJoint,
                  localPosition: [0, -0.02, 0.045] as [number, number, number],
                  localRotationDeg: [0, 0, 0] as [number, number, number],
                  scale: it.scale,
                };

                if (effectivePlan.endAction === 'throw') {
                  const detachKey = {
                    id: `att_${uid()}`,
                    time: releaseNorm,
                    parentItemId: null,
                  };
                  const tp = baked.computed.throwPhysics;
                  const yawRad = ((baked.computed.finalYawDeg ?? baked.rotationDeg[1] ?? 0) * Math.PI) / 180;
                  const fwdX = tp ? tp.forwardXZ[0] : Math.sin(yawRad);
                  const fwdZ = tp ? tp.forwardXZ[1] : Math.cos(yawRad);
                  const releasePos: [number, number, number] = tp
                    ? tp.fromPos
                    : [
                        baked.computed.finalRootPos[0] + fwdX * 0.42,
                        baked.computed.finalRootPos[1] + 1.32,
                        baked.computed.finalRootPos[2] + fwdZ * 0.42,
                      ];
                  const throwAngleDeg = tp
                    ? tp.launchAngleDeg
                    : baked.computed.throwArcHeightDeg || 32;
                  const throwSpeed = tp
                    ? clampNum(tp.speedMps, 1.5, 18.0)
                    : clampNum(
                        Math.sqrt(
                          ((baked.computed.throwDistance || 5.5) * 9.81) /
                            Math.max(0.25, Math.sin((2 * throwAngleDeg * Math.PI) / 180))
                        ),
                        2.5,
                        13.5
                      );
                  const phys = {
                    mode: 'dynamic' as const,
                    gravityScale: it.propPhysics?.gravityScale ?? 1.0,
                    bounciness: it.propPhysics?.bounciness ?? 0.38,
                    friction: it.propPhysics?.friction ?? 0.58,
                    throwSpeed,
                    throwAngleDeg,
                    throwYawDeg: 0,
                    spinRate: it.propPhysics?.spinRate ?? 150,
                  };
                  const throwKfs = bakePropPhysicsKeyframes(
                    it,
                    phys,
                    releaseNorm,
                    newDur,
                    () => `kf_${uid()}`,
                    {
                      startPosition: releasePos,
                      startRotationDeg: restTr.rotationDeg,
                      startScale: restTr.scale,
                      forwardXZ: [fwdX, fwdZ],
                      sampleGroundY: (x, z, y) => {
                        const hit = viewportActionsRef.current?.getSurfaceHeightBelow(
                          x,
                          z,
                          y + 1.5,
                          it.id
                        );
                        return typeof hit === 'number' && Number.isFinite(hit) ? hit : 0;
                      },
                    }
                  );
                  return {
                    ...it,
                    propPhysics: phys,
                    attachmentKeys: [...existingAtt, grabKey, detachKey].sort(
                      (a, b) => a.time - b.time
                    ),
                    keyframes: [...groundedPreGrabKfs, ...throwKfs].sort((a, b) => a.time - b.time),
                  };
                }

                return {
                  ...it,
                  attachmentKeys: [...existingAtt, grabKey].sort((a, b) => a.time - b.time),
                  keyframes: groundedPreGrabKfs.sort((a, b) => a.time - b.time),
                };
              }

              if (timeScale >= 0.999) return it;
              return {
                ...it,
                clipStart: clampNum(it.clipStart * timeScale, 0, 1),
                clipDuration: clampNum(it.clipDuration * timeScale, 0.02, 1),
                dialogueStartNorm:
                  typeof it.dialogueStartNorm === 'number'
                    ? clampNum(it.dialogueStartNorm * timeScale, 0, 1)
                    : it.dialogueStartNorm,
                dialogueDurationNorm:
                  typeof it.dialogueDurationNorm === 'number'
                    ? clampNum(it.dialogueDurationNorm * timeScale, 0.02, 1)
                    : it.dialogueDurationNorm,
                keyframes: (it.keyframes ?? []).map((k) => ({
                  ...k,
                  time: clampNum(k.time * timeScale, 0, 1),
                })),
                motionChain: (it.motionChain ?? []).map((st) => ({
                  ...st,
                  startTime:
                    typeof st.startTime === 'number'
                      ? clampNum(st.startTime * timeScale, 0, 1)
                      : st.startTime,
                  durationNorm:
                    typeof st.durationNorm === 'number'
                      ? clampNum(st.durationNorm * timeScale, 0.02, 1)
                      : st.durationNorm,
                })),
              };
            }),
          };
        },
        { label: `Process Pinned Path (${charItem.name})` }
      );

      setPinClickMode('none');
      setIsPlaying(false);
      setPlayhead(jumpToEnd ? baked.computed.settleEndNorm : baked.computed.startTimeNorm);
    },
    [buildInitialPinPlan, sceneState, stageSenseTargets, updateStoryScene]
  );

  const handleDirectStageSenseAction = useCallback(
    (target: StageSenseScannedTarget, actionId: StageSenseDirectActionId) => {
      if (!activeCharacter) return;
      const charId = activeCharacter.id;
      const camPose = viewportActionsRef.current?.getCameraPose() ?? null;
      const startTimeNorm = clampNum(playheadRef.current, 0, 0.78);

      // Promote World Scatter / World Entity on demand when picking up or throwing
      let promotedItem: StorySceneItem | null = null;
      let resolvedSceneItemId: string | null =
        target.sourceKind === 'sceneItem' ? target.sourceId : null;

      if (
        (actionId === 'walkPickUp' || actionId === 'pickUpThrow') &&
        !resolvedSceneItemId &&
        target.sourceKind !== 'worldTerrainCliff'
      ) {
        const newId = `prop_${uid()}`;
        promotedItem = buildPromotedSceneItemFromStageSense(
          target,
          newId,
          actionId === 'pickUpThrow' || target.physicsReady
        );
        resolvedSceneItemId = newId;
      }

      const resolved = resolveStageSenseDirectActionPlan({
        actionId,
        target,
        resolvedSceneItemId,
        cameraPosition: camPose?.position ?? null,
        characterPosition: activeCharacter.position,
        characterYawDeg: activeCharacter.rotationDeg[1] ?? 0,
        startTimeNorm,
      });

      if (resolved.mode === 'pinPath' && resolved.pinPatch) {
        const existingPlan =
          sceneState.pinPathPlans?.[charId] ?? buildInitialPinPlan(sceneState, charId);
        if (!existingPlan) return;
        const nextPlan: StoryPinPathPlan = {
          ...existingPlan,
          ...resolved.pinPatch,
          charId,
          enabled: true,
        };
        setLeftTab('animate');
        setAnimateSubTab('pinPath');
        handleProcessPinPath(charId, false, {
          planOverride: nextPlan,
          targetBoundsOverride: stageSenseTargetToBounds(target),
          promotedItem,
          promotedFromStageSenseTarget: promotedItem ? target : null,
        });
        setSelectedIds([charId]);
        return;
      }

      if (resolved.mode === 'actionDesigner' && resolved.actionDesignerOpts) {
        setLeftTab('animate');
        setAnimateSubTab('motion');
        setModifyContext({
          kind: 'actionDesigner',
          actionId: resolved.actionDesignerOpts.actionId,
          characterId: charId,
          targetPropId: resolvedSceneItemId,
        });
      }
    },
    [activeCharacter, buildInitialPinPlan, handleProcessPinPath, sceneState]
  );

  const handlePreviewSeatContact = useCallback(
    (charId: string) => {
      handleProcessPinPath(charId, true);
    },
    [handleProcessPinPath]
  );

  const handleOpenPinPathPlanner = useCallback(
    (charId: string, targetPropId?: string | null) => {
      setLeftTab('animate');
      setAnimateSubTab('pinPath');
      setSelectedIds([charId]);
      setModifyContext({ kind: 'sceneItem', itemId: charId });
      updateStoryScene(
        (prev) => {
          const existing = prev.pinPathPlans?.[charId];
          if (existing && !targetPropId) {
            return {
              ...prev,
              pinPathPlans: {
                ...(prev.pinPathPlans ?? {}),
                [charId]: { ...existing, enabled: true, showInViewport: true },
              },
            };
          }
          const base = existing ?? buildInitialPinPlan(prev, charId, targetPropId);
          if (!base) return prev;
          if (targetPropId) {
            const prop = prev.items.find((i) => i.id === targetPropId);
            const bounds = viewportActionsRef.current?.measureItemBounds(targetPropId);
            const nextPos: [number, number, number] = bounds
              ? [
                  Number(bounds.center[0].toFixed(3)),
                  Number(bounds.max[1].toFixed(3)),
                  Number(bounds.center[2].toFixed(3)),
                ]
              : prop
              ? [
                  Number(prop.position[0].toFixed(3)),
                  Number((prop.position[1] + 0.45).toFixed(3)),
                  Number(prop.position[2].toFixed(3)),
                ]
              : base.redTargetPos;
            return {
              ...prev,
              pinPathPlans: {
                ...(prev.pinPathPlans ?? {}),
                [charId]: {
                  ...base,
                  enabled: true,
                  showInViewport: true,
                  redTargetItemId: targetPropId,
                  redTargetPos: nextPos,
                },
              },
            };
          }
          return {
            ...prev,
            pinPathPlans: {
              ...(prev.pinPathPlans ?? {}),
              [charId]: base,
            },
          };
        },
        { label: 'Open Action Chain' }
      );
    },
    [buildInitialPinPlan, updateStoryScene]
  );

  // Saved Recurring Sets & Cast Library + New Episode Reset
  const handleSaveStorySet = useCallback(
    (name: string) => {
      const thumb = viewportActionsRef.current?.captureThumbnail() ?? undefined;
      const cloned: StorySavedSetPreset = {
        id: `set_${uid()}`,
        name: name.trim() || 'Saved Set',
        createdAt: new Date().toISOString(),
        thumbnailDataUrl: thumb,
        cameras: JSON.parse(JSON.stringify(sceneState.cameras)),
        lights: JSON.parse(JSON.stringify(sceneState.lights)),
        activeCameraId: sceneState.activeCameraId,
        items: JSON.parse(JSON.stringify(sceneState.items)),
        look: JSON.parse(JSON.stringify(sceneState.look)),
        worldImported: sceneState.worldImported,
        duration: sceneState.duration,
        visemeStrength: sceneState.visemeStrength,
        customVisemeOverrides: sceneState.customVisemeOverrides
          ? JSON.parse(JSON.stringify(sceneState.customVisemeOverrides))
          : undefined,
      };
      store.updateProject('Save Story Set', (p) => ({
        ...p,
        savedStorySets: [cloned, ...(p.savedStorySets ?? [])],
      }));
    },
    [sceneState, store]
  );

  const handleLoadStorySet = useCallback(
    (setId: string, clearAnimation = false) => {
      const preset = (currentProject?.savedStorySets ?? []).find((s) => s.id === setId);
      if (!preset) return;
      setIsPlaying(false);
      setIsRecording(false);
      setPlayhead(0);

      const clonedItems: StorySceneItem[] = JSON.parse(JSON.stringify(preset.items));
      const nextItems = clearAnimation
        ? clonedItems
            .filter((it) => it.kind !== 'audio')
            .map((it) => ({
              ...it,
              animSlot: (it.kind === 'character' ? 'idle' : it.animSlot) as StorySceneItem['animSlot'],
              motionChain: [],
              dialogueText: '',
              speechAudioClipId: undefined,
              dialogueStartNorm: undefined,
              dialogueDurationNorm: undefined,
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: 'neutral',
              visemeId: 'rest',
              animationLayers: undefined,
              activeLayerId: undefined,
              keyframes: [
                {
                  id: `kf_${uid()}`,
                  time: 0,
                  kind: 'transform' as const,
                  position: [...it.position] as [number, number, number],
                  rotationDeg: [...it.rotationDeg] as [number, number, number],
                  scale: [...it.scale] as [number, number, number],
                },
              ],
            }))
        : clonedItems;

      updateStoryScene(
        (prev) => ({
          ...prev,
          cameras: JSON.parse(JSON.stringify(preset.cameras)),
          lights: JSON.parse(JSON.stringify(preset.lights)),
          activeCameraId: preset.activeCameraId,
          items: nextItems,
          look: JSON.parse(JSON.stringify(preset.look)),
          worldImported: preset.worldImported,
          duration: preset.duration,
          visemeStrength: preset.visemeStrength ?? prev.visemeStrength,
          customVisemeOverrides: preset.customVisemeOverrides
            ? JSON.parse(JSON.stringify(preset.customVisemeOverrides))
            : prev.customVisemeOverrides,
          beats: clearAnimation ? [] : prev.beats,
          cameraLookCues: clearAnimation ? [] : prev.cameraLookCues,
        }),
        { label: clearAnimation ? `Load Blank Episode (${preset.name})` : `Load Set (${preset.name})` }
      );
      const firstId = nextItems[0]?.id;
      setSelectedIds(firstId ? [firstId] : []);
      setModifyContext(firstId ? { kind: 'sceneItem', itemId: firstId } : null);
    },
    [currentProject?.savedStorySets, updateStoryScene]
  );

  const handleDeleteStorySet = useCallback(
    (setId: string) => {
      store.updateProject('Delete Story Set', (p) => ({
        ...p,
        savedStorySets: (p.savedStorySets ?? []).filter((s) => s.id !== setId),
      }));
    },
    [store]
  );

  const handleResetAnimationKeepSet = useCallback(() => {
    setIsPlaying(false);
    setIsRecording(false);
    setPlayhead(0);
    updateStoryScene(
      (prev) => ({
        ...prev,
        beats: [],
        cameraLookCues: [],
        items: prev.items
          .filter((it) => it.kind !== 'audio')
          .map((it) => ({
            ...it,
            animSlot: (it.kind === 'character' ? 'idle' : it.animSlot) as StorySceneItem['animSlot'],
            motionChain: [],
            dialogueText: '',
            speechAudioClipId: undefined,
            dialogueStartNorm: undefined,
            dialogueDurationNorm: undefined,
            puppetPose: undefined,
            handPoses: undefined,
            expressionId: 'neutral',
            visemeId: 'rest',
            animationLayers: undefined,
            activeLayerId: undefined,
            keyframes: [
              {
                id: `kf_${uid()}`,
                time: 0,
                kind: 'transform' as const,
                position: [...it.position] as [number, number, number],
                rotationDeg: [...it.rotationDeg] as [number, number, number],
                scale: [...it.scale] as [number, number, number],
              },
            ],
          })),
      }),
      { label: 'New Episode (Keep Set)' }
    );
  }, [updateStoryScene]);

  const handleEnterWorldFromStory = useCallback(
    (opts?: { ensureMovieSet?: boolean }): boolean => {
      const shouldEnsureMovieSet = opts?.ensureMovieSet !== false;
      let targetLevel = currentLevel ?? currentProject?.levels[0] ?? null;
      let regionCode: number | null =
        targetLevel && currentProject?.worldMap
          ? currentProject.worldMap.regions.find((r) => r.levelId === targetLevel?.id)?.code ??
            null
          : null;

      if (shouldEnsureMovieSet) {
        const ensured = store.ensureMovieSetWorldForStory();
        targetLevel = ensured.level;
        regionCode = ensured.regionCode;
      } else {
        const env = targetLevel?.environmentType ?? 'openWorld';
        const hasLand = Boolean(
          targetLevel &&
            (env !== 'openWorld' || hasOpenWorldLandMass(targetLevel, currentProject?.worldMap))
        );
        if (!hasLand) {
          if (!sceneState.worldImported) {
            return false;
          }
          const ensured = store.ensureMovieSetWorldForStory();
          targetLevel = ensured.level;
          regionCode = ensured.regionCode;
        }
      }
      if (!targetLevel) return false;

      const livePose = viewportActionsRef.current?.getCameraPose();
      const activeCam =
        sceneState.activeCameraId !== 'studio'
          ? sceneState.cameras.find((c) => c.id === sceneState.activeCameraId)
          : undefined;
      const rawCamPos: [number, number, number] = livePose?.position ??
        activeCam?.position ?? [4.8, 3.2, 6.2];
      const rawCamTarget: [number, number, number] = livePose?.target ??
        activeCam?.target ?? [0, 1.0, 0];
      const camFov = livePose?.fov ?? activeCam?.fov ?? 45;

      const refTerrainY = sampleStoryWorldGroundY(
        targetLevel,
        rawCamTarget[0],
        rawCamTarget[2]
      );
      const wasWorldImported = sceneState.worldImported;
      const switchedLevel = Boolean(currentLevel && targetLevel.id !== currentLevel.id);
      const prevGroundY = wasWorldImported
        ? sampleStoryWorldGroundY(currentLevel, rawCamTarget[0], rawCamTarget[2])
        : 0;
      const verticalShiftY =
        !wasWorldImported || switchedLevel ? refTerrainY - prevGroundY : 0;
      const camPos: [number, number, number] = [
        rawCamPos[0],
        Math.round((rawCamPos[1] + verticalShiftY) * 1000) / 1000,
        rawCamPos[2],
      ];
      const camTarget: [number, number, number] = [
        rawCamTarget[0],
        Math.round((rawCamTarget[1] + verticalShiftY) * 1000) / 1000,
        rawCamTarget[2],
      ];

      const normalizeItemsToTargetLevel = (items: typeof sceneState.items) => {
        if (!wasWorldImported) {
          return regroundStoryItemsForWorldToggle(items, false, true, targetLevel);
        }
        if (switchedLevel) {
          const flatItems = regroundStoryItemsForWorldToggle(
            items,
            true,
            false,
            currentLevel
          );
          return regroundStoryItemsForWorldToggle(flatItems, false, true, targetLevel);
        }
        return items;
      };

      const normalizeCamerasToTargetLevel = (cams: typeof sceneState.cameras) => {
        if (!wasWorldImported) {
          return shiftStoryCamerasForWorldToggle(cams, false, true, targetLevel);
        }
        if (switchedLevel) {
          const flatCams = shiftStoryCamerasForWorldToggle(
            cams,
            true,
            false,
            currentLevel
          );
          return shiftStoryCamerasForWorldToggle(flatCams, false, true, targetLevel);
        }
        return cams;
      };

      const effectiveItems = normalizeItemsToTargetLevel(sceneState.items);

      if ((shouldEnsureMovieSet && !wasWorldImported) || (wasWorldImported && switchedLevel)) {
        updateStoryScene(
          (prev) => ({
            ...prev,
            worldImported: true,
            items: normalizeItemsToTargetLevel(prev.items),
            cameras: normalizeCamerasToTargetLevel(prev.cameras),
          }),
          true
        );
      }

      const bridgeItems: StoryWorldBridgeItem[] = [];
      for (const item of effectiveItems) {
        if (item.kind === 'audio' || item.kind === 'fx' || !item.visible || item.parentItemId) continue;
        const tr = evaluateLayeredItemTransform(item, playhead, sceneState.duration);
        const keepFeetPlanted =
          item.kind === 'character' ? item.keepFeetPlanted !== false : true;
        const plantedY = resolvePlantedWorldY({
          worldImported: true,
          level: targetLevel,
          baseX: tr.position[0],
          baseY: tr.position[1],
          baseZ: tr.position[2],
          worldX: tr.position[0],
          worldZ: tr.position[2],
          keepFeetPlanted,
        });
        const gndY = sampleStoryWorldGroundY(
          targetLevel,
          tr.position[0],
          tr.position[2],
          plantedY
        );
        const elevationAboveTerrain = Math.max(0, plantedY - gndY);
        const evalMotion =
          item.kind === 'character'
            ? evaluateLayeredCharacterMotionAndFace(
                item,
                playhead,
                sceneState.duration
              )
            : null;
        bridgeItems.push({
          id: item.id,
          name: item.name,
          subtitle: item.subtitle,
          kind: item.kind,
          position: [tr.position[0], plantedY, tr.position[2]],
          rotationDeg: [...tr.rotationDeg] as [number, number, number],
          scale: [...tr.scale] as [number, number, number],
          keepFeetPlanted,
          elevationAboveTerrain,
          animSlot:
            item.kind === 'character'
              ? evalMotion?.slot ?? item.animSlot
              : undefined,
          puppetPose:
            item.kind === 'character'
              ? evalMotion?.puppetPose ?? item.puppetPose
              : undefined,
          actorTarget: item.actorTarget,
          customAssetId: item.customAssetId,
          entityKind: item.entityKind,
          styleTint: item.styleTint,
        });
      }

      store.openWorldFromStory({
        levelId: targetLevel.id,
        regionCode,
        camera: {
          position: camPos,
          target: camTarget,
          fov: camFov,
          refTerrainY,
        },
        items: bridgeItems,
      });
      return true;
    },
    [currentLevel, currentProject, playhead, sceneState, store, updateStoryScene]
  );

  const handleEditCharacterFromStory = useCallback(() => {
    const targetChar = activeCharacter;
    if (!targetChar) return;
    const actor = targetChar.actorTarget;
    if (actor?.kind === 'monsterBlueprint') {
      const ent = actor.entityId
        ? currentLevel?.entities.find((e) => e.id === actor.entityId)
        : undefined;
      store.openMonsterMaker({
        entityId: actor.entityId ?? null,
        blueprint: ent?.monsterConfig ?? null,
      });
      return;
    }
    const linkedAssetId = resolveStoryItemLinkedAssetId(
      targetChar,
      currentProject,
      currentLevel
    );
    const isBuiltInHero =
      actor?.kind === 'builtInHero' || actor?.kind === 'standardHumanoid';
    const entityId =
      actor && 'entityId' in actor ? (actor.entityId ?? null) : null;
    store.openCharacterMaker(linkedAssetId ?? undefined, {
      storyItemId: targetChar.id,
      itemName: targetChar.name,
      initialAssetId: linkedAssetId,
      isBuiltInHero,
      entityId,
      defaultPresetId: 'stylizedHumanoid',
    });
  }, [activeCharacter, currentLevel, currentProject, store]);

  useEffect(() => {
    store.registerStoryWorldBridgeHandler(() =>
      handleEnterWorldFromStory({ ensureMovieSet: false })
    );
    return () => {
      store.registerStoryWorldBridgeHandler(null);
    };
  }, [store, handleEnterWorldFromStory]);

  return (
    <StoryToolHelpProvider>
    <div
      className={
        isPreviewMode
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0A160E] overflow-hidden'
          : 'h-full min-h-0 flex flex-col bg-[#B7D0B2] dark:bg-[#0A160E] overflow-hidden'
      }
    >
      {/* Top Symbol Tool Strip + Telemetry HUD + Play Show Button */}
      {!isPreviewMode && (
        <MaybeMobileTopBar
          enabled={isPhone}
          leftTabLabel={
            leftTab === 'storyboard'
              ? 'Board'
              : leftTab.charAt(0).toUpperCase() + leftTab.slice(1)
          }
          leftOpen={mobileLeftOpen}
          onToggleLeft={() => {
            setMobileRightOpen(false);
            setMobileTopMenuOpen(false);
            setMobileLeftOpen((v) => !v);
          }}
          toolsOpen={mobileTopMenuOpen}
          onToggleTools={() => setMobileTopMenuOpen((v) => !v)}
          rightOpen={mobileRightOpen}
          hasSelection={selectedIds.length > 0}
          onToggleRight={() => {
            setMobileLeftOpen(false);
            setMobileTopMenuOpen(false);
            setMobileRightOpen((v) => !v);
          }}
          frameMode={mobileFrameMode}
          onChangeFrameMode={setMobileFrameMode}
        >
        <StoryToolbar
          isPhoneViewport={isPhone}
          transformTool={transformTool}
          onSelectTransformTool={setTransformTool}
          activeViewAngle={activeViewAngle}
          onSnapViewAngle={(angle) => {
            setActiveViewAngle(angle);
            if (orthoLockMode !== 'off') {
              if (angle === 'F') {
                setOrthoLockMode('front');
              } else if (angle === 'L') {
                setOrthoLockMode('left');
              } else if (angle === 'R') {
                setOrthoLockMode('right');
              } else if (angle === 'T') {
                setOrthoLockMode('top');
              } else {
                setOrthoLockMode('off');
                viewportActionsRef.current?.snapViewAngle(angle);
              }
            } else {
              viewportActionsRef.current?.snapViewAngle(angle);
            }
          }}
          viewLocked={viewLocked}
          onToggleViewLocked={() => setViewLocked((v) => !v)}
          orthoLockMode={orthoLockMode}
          onToggleOrthoLock={() => {
            if (orthoLockMode !== 'off') {
              handleChangeOrthoLockMode('off');
            } else if (activeViewAngle === 'L') {
              handleChangeOrthoLockMode('left');
            } else if (activeViewAngle === 'R') {
              handleChangeOrthoLockMode('right');
            } else if (activeViewAngle === 'T') {
              handleChangeOrthoLockMode('top');
            } else {
              handleChangeOrthoLockMode('front');
            }
          }}
          onFocusSelected={() => viewportActionsRef.current?.focusSelected()}
          hasSelection={selectedIds.length > 0}
          onAddCamera={handleAddCamera}
          cameras={sceneState.cameras}
          activeCameraId={sceneState.activeCameraId}
          onSelectCamera={handleSelectActiveCamera}
          studioCameraMoved={isStudioCameraMoved}
          onResetStudioCamera={handleResetStudioCamera}
          worldImported={sceneState.worldImported}
          onToggleWorldImport={() =>
            updateStoryScene(
              (prev) => {
                const nextWorldImported = !prev.worldImported;
                return {
                  ...prev,
                  worldImported: nextWorldImported,
                  items: regroundStoryItemsForWorldToggle(
                    prev.items,
                    prev.worldImported,
                    nextWorldImported,
                    currentLevel
                  ),
                  cameras: shiftStoryCamerasForWorldToggle(
                    prev.cameras,
                    prev.worldImported,
                    nextWorldImported,
                    currentLevel
                  ),
                };
              },
              true
            )
          }
          onEditWorldFromStory={() => {
            handleEnterWorldFromStory({ ensureMovieSet: true });
          }}
          onEditCharacterFromStory={handleEditCharacterFromStory}
          selectedCharacterLabel={activeCharacter?.name ?? null}
          canEditSelectedCharacter={Boolean(activeCharacter)}
          showGrid={sceneState.showGrid}
          onToggleGrid={() =>
            updateStoryScene((prev) => ({ ...prev, showGrid: !prev.showGrid }))
          }
          showCameraIcons={sceneState.showCameraIcons === true}
          onToggleCameraIcons={handleToggleCameraIcons}
          showLightIcons={sceneState.showLightIcons !== false}
          onToggleLightIcons={handleToggleLightIcons}
          panMode={panMode}
          onTogglePanMode={() => setPanMode((p) => !p)}
          onZoomIn={() => viewportActionsRef.current?.zoomBy(0.8)}
          onZoomOut={() => viewportActionsRef.current?.zoomBy(1.25)}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          undoLabel={store.undoLabel}
          redoLabel={store.redoLabel}
          onUndo={handleStoryUndo}
          onRedo={handleStoryRedo}
          onOpenAiDirector={() => requestOpenContextualAiModal('story')}
          isRenderPanelOpen={modifyContext?.kind === 'renderSettings'}
          cinemaActive={hasActiveCinemaPostEffects(resolveStoryCinemaSettings(sceneState.look))}
          onToggleRenderPanel={() =>
            setModifyContext((prev) =>
              prev?.kind === 'renderSettings' ? null : { kind: 'renderSettings' }
            )
          }
          isPreviewMode={isPreviewMode}
          onTogglePreviewMode={handleTogglePreviewMode}
          stageSenseConfig={sceneState.stageSense}
          stageSenseTargets={stageSenseTargets}
          onChangeStageSense={handleUpdateStageSense}
          onRescanStageSense={() => {
            const scanned = viewportActionsRef.current?.rescanStageSense?.();
            if (scanned) setStageSenseTargets(scanned);
          }}
        />
        </MaybeMobileTopBar>
      )}

      {/* Core Left Dock · Center 3D Viewport · Right MODIFY Dock + Bottom Timeline */}
      <div
        className={
          isPreviewMode
            ? 'flex-1 min-h-0 flex flex-col relative overflow-hidden'
            : isPhone
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 min-h-0 p-2 sm:p-2.5 flex flex-col gap-2 overflow-hidden'
        }
      >
        <div
          className={
            isPreviewMode
              ? 'flex-1 min-h-0 flex overflow-hidden'
              : isPhone
              ? 'relative flex-1 min-h-0 flex overflow-hidden'
              : 'relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2 sm:gap-2.5 overflow-hidden'
          }
        >
          {!isPreviewMode && (
            <MaybeMobileDrawer
              enabled={isPhone}
              side="left"
              title="Studio Panel"
              open={mobileLeftOpen}
              onClose={() => setMobileLeftOpen(false)}
            >
            <StoryLeftPanel
              mobileDrawerMode={isPhone}
              store={store}
              activeTab={leftTab}
              onChangeTab={setLeftTab}
              sceneState={sceneState}
              selectedIds={selectedIds}
              modifyContext={modifyContext}
              activeCharacter={activeCharacter}
              transformTool={transformTool}
              onSelectTransformTool={setTransformTool}
              onSelectAndFocus={handleSelectAndFocus}
              onToggleVisibility={handleToggleVisibility}
              onToggleShowCameraIcons={handleToggleCameraIcons}
              onToggleShowLightIcons={handleToggleLightIcons}
              onToggleLock={handleToggleLock}
              onDeleteSceneEntity={handleDeleteSceneEntity}
              onAttachPropToParent={handleAttachPropToParent}
              onAddLight={handleAddLight}
              onAddLightShaft={handleAddStandaloneLightShaft}
              onAddCamera={handleAddCamera}
              onSwitchToCamera={handleSelectActiveCamera}
              onResetStudioCamera={handleResetStudioCamera}
              switchLiveOnAdd={switchLiveOnAdd}
              onToggleSwitchLiveOnAdd={handleToggleSwitchLiveOnAdd}
              onSelectAsset={(asset) => setModifyContext({ kind: 'asset', asset })}
              onAddAssetToScene={(asset, pos) => handleAddAssetToScene(asset, pos)}
              onStartDragAsset={(asset) => {
                draggingAssetRef.current = asset;
              }}
              onSelectMotionPreset={(preset) =>
                setModifyContext({ kind: 'motionPreset', preset })
              }
              onOpenActionDesigner={(opts) =>
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts?.actionId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                  targetPropId: opts?.targetPropId ?? null,
                  returnToPinPath: opts?.returnToPinPath,
                })
              }
              onOpenGestureDesigner={(opts) =>
                setModifyContext({
                  kind: 'gestureDesigner',
                  gestureId: opts?.gestureId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                })
              }
              onOpenHeadPuppeteer={(charId) =>
                setModifyContext({
                  kind: 'headPuppeteer',
                  characterId: charId ?? activeCharacter?.id,
                })
              }
              headPuppet={headPuppet}
              onOpenWalkDesignerFromPinPath={(charId) => {
                setSelectedIds([charId]);
                const walkPreset =
                  STORY_MOTION_PRESETS.find((p) => p.id === 'mot_walk') ??
                  STORY_MOTION_PRESETS[0];
                setModifyContext({
                  kind: 'motionPreset',
                  preset: walkPreset,
                  returnToPinPath: true,
                });
              }}
              onOpenActionDesignerFromPinPath={(charId, opts) => {
                setSelectedIds([charId]);
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts.actionId,
                  characterId: charId,
                  targetPropId: opts.targetPropId ?? null,
                  returnToPinPath: true,
                });
              }}
              onReorderMotionChain={handleReorderMotionChain}
              onRemoveMotionChainStep={handleRemoveMotionChainStep}
              onToggleMotionChainLoop={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  motionChainLoop: !activeCharacter.motionChainLoop,
                });
              }}
              isPlayingChain={isPlayingChain}
              onTogglePlayMotionChain={() => setIsPlayingChain((p) => !p)}
              onSelectExpression={(expressionId) => {
                if (activeCharacter) {
                  if (expressionId === 'neutral') {
                    handleResetFaceToNeutral(activeCharacter.id);
                  } else {
                    handleApplyCharacterExpression(activeCharacter.id, expressionId);
                  }
                } else {
                  setSelectedFaceRegion(null);
                  setIsExpressionPresetMode(true);
                }
              }}
              isExpressionPresetMode={isExpressionPresetMode}
              onTurnExpressionOff={() => {
                if (activeCharacter) {
                  handleResetFaceToNeutral(activeCharacter.id);
                } else {
                  setIsExpressionPresetMode(false);
                }
              }}
              selectedFaceRegion={selectedFaceRegion}
              onSelectFaceRegion={(region) => {
                setSelectedFaceRegion(region);
                setIsExpressionPresetMode(false);
                if (region !== 'tongue' && activeCharacter && modifyContext?.kind === 'viseme') {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                }
              }}
              onOpenVoiceStudio={handleOpenVoiceStudio}
              onOpenRigFaceStudio={(section, charId) => {
                const targetItem = sceneState.items.find((i) => i.id === (charId ?? activeCharacter?.id));
                if (targetItem?.customAssetId) {
                  store.openMotionStudio(targetItem.customAssetId, section);
                } else if (targetItem?.actorTarget) {
                  store.openMotionStudioForTarget(targetItem.actorTarget, undefined, section);
                } else {
                  store.openMotionStudio(undefined, section);
                }
              }}
              onSelectViseme={(visemeId) => {
                if (activeCharacter) {
                  updateStoryScene((prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== activeCharacter.id) return it;
                      const activeLayer = getActiveTargetLayer(it);
                      return commitLayerPatchToItem(it, activeLayer.id, (layer) => {
                        const nextLayer = { ...layer, visemeId };
                        if (prev.autoKey || isRecording) {
                          nextLayer.keyframes = upsertKeyframeIntoList(
                            layer.keyframes,
                            {
                              position: layer.isBase ? it.position : [0, 0, 0],
                              rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                              scale: layer.isBase ? it.scale : [1, 1, 1],
                              puppetPose: layer.puppetPose,
                              handPoses: layer.handPoses,
                              expressionId: layer.expressionId,
                              visemeId,
                            },
                            'face',
                            playheadRef.current,
                            0.02
                          );
                        }
                        return nextLayer;
                      });
                    }),
                  }));
                }
                setModifyContext({
                  kind: 'viseme',
                  visemeId,
                  expressionId: activeCharacter?.expressionId,
                  characterId: activeCharacter?.id,
                });
              }}
              onChangeDialogueText={(dialogueText) => {
                if (activeCharacter) {
                  handleUpdateSceneItem(activeCharacter.id, { dialogueText });
                }
              }}
              onChangeSpeechAudioClip={(speechAudioClipId) => {
                if (activeCharacter) {
                  handleUpdateSceneItem(activeCharacter.id, {
                    speechAudioClipId: speechAudioClipId || undefined,
                  });
                }
              }}
              onPreviewSpeech={() => {
                void handlePreviewSpeech();
              }}
              isSpeakingPreview={isSpeakingPreview}
              onSelectPuppetPart={(part) => handleSelectPuppetPart(part)}
              marionetteMode={marionetteMode}
              onToggleMarionetteMode={() => {
                setMarionetteMode((prev) => {
                  const next = !prev;
                  if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                    handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                  }
                  return next;
                });
              }}
              onTogglePuppetMode={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  puppetMode: activeCharacter.puppetMode === 'IK' ? 'FK' : 'IK',
                });
              }}
              onTogglePuppetSymmetry={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  puppetSymmetry: !activeCharacter.puppetSymmetry,
                });
              }}
              onToggleKeepFeetPlanted={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  keepFeetPlanted: !(activeCharacter.keepFeetPlanted ?? true),
                });
              }}
              onToggleAutoBalance={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  autoBalance: !(activeCharacter.autoBalance ?? true),
                });
              }}
              onResetPuppetPose={() => {
                if (!activeCharacter) return;
                updateStoryScene((prev) => ({
                  ...prev,
                  items: prev.items.map((item) => {
                    if (item.id !== activeCharacter.id) return item;
                    const activeLayer = getActiveTargetLayer(item);
                    return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
                      ...layer,
                      puppetPose: undefined,
                      keyframes: layer.keyframes.map((k) =>
                        k.puppetPose ? { ...k, puppetPose: undefined } : k
                      ),
                    }));
                  }),
                }));
              }}
              onUpdatePuppetJoint={handleUpdatePuppetJoint}
              onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
              onResetPuppetJoint={handleResetPuppetJoint}
              onUpdateHandPose={handleUpdateHandPose}
              onToggleLimbPin={handleToggleLimbPin}
              onApplyLookPreset={handleApplyLookPreset}
              onUpdateLook={handleUpdateLook}
              onUpdateLight={handleUpdateLight}
              onApplySunPreset={handleApplySunPreset}
              onApplyCameraFraming={handleApplyCameraFraming}
              onChangeActiveFov={handleChangeActiveFov}
              activeViewportFov={activeViewportFov}
              onAddBeatAtPlayhead={handleAddBeatAtPlayhead}
              onJumpToBeat={handleJumpToBeat}
              onSelectBeat={(beatId) => setModifyContext({ kind: 'beat', beatId })}
              onSelectAnimLayer={handleSelectAnimLayer}
              onAddAnimLayer={handleAddAnimLayer}
              onDuplicateAnimLayer={handleDuplicateAnimLayer}
              onMergeAnimLayerDown={handleMergeAnimLayerDown}
              onFlattenAllAnimLayers={handleFlattenAllAnimLayers}
              onDeleteAnimLayer={handleDeleteAnimLayer}
              onUpdateAnimLayer={handleUpdateAnimLayer}
              onReorderAnimLayers={handleReorderAnimLayers}
              savedSets={currentProject?.savedStorySets ?? []}
              onSaveStorySet={handleSaveStorySet}
              onLoadStorySet={handleLoadStorySet}
              onDeleteStorySet={handleDeleteStorySet}
              onResetAnimationKeepSet={handleResetAnimationKeepSet}
              animateSubTab={animateSubTab}
              onChangeAnimateSubTab={(sub) => {
                setAnimateSubTab(sub);
                if (sub === 'face') {
                  setActiveViewAngle('H');
                  viewportActionsRef.current?.snapViewAngle('H');
                }
              }}
              pinClickMode={pinClickMode}
              selectedPinTarget={selectedPinTarget}
              onSelectPinTarget={setSelectedPinTarget}
              onInitOrUpdatePinPlan={handleInitOrUpdatePinPlan}
              onDeletePinPlan={handleDeletePinPlan}
              onSetPinClickMode={setPinClickMode}
              onSnapRedToPropTop={handleSnapRedToPropTop}
              onMatchRedFrontToCamera={handleMatchRedFrontToCamera}
              onProcessPinPath={(charId) => handleProcessPinPath(charId, false)}
              onPreviewSeatContact={handlePreviewSeatContact}
              measureCharacterPinMetrics={(charId) =>
                viewportActionsRef.current?.measureCharacterPinMetrics(charId) ?? {
                  standingHipsY: 0.84,
                  standingButtLocal: [0, 0.77, -0.09],
                  sittingButtLocal: [0, 0.115, -0.025],
                  legLengthMeters: 0.78,
                  scaleY: 1,
                }
              }
              measureItemBounds={(itemId) =>
                viewportActionsRef.current?.measureItemBounds(itemId) ?? null
              }
              getSurfaceHeightBelow={(x, z, startY, excludeId) =>
                viewportActionsRef.current?.getSurfaceHeightBelow(x, z, startY, excludeId) ?? 0
              }
              openPosesInAssetsNonce={openPosesInAssetsNonce}
              savedPoseVersion={savedPoseVersion}
              onSaveCharacterPose={handleSaveCharacterPose}
              onApplySavedCharacterPose={handleApplySavedCharacterPose}
              onOverwriteSavedCharacterPose={handleOverwriteSavedCharacterPose}
              onDeleteSavedPoseByTarget={handleDeleteSavedPoseByTarget}
              storyboardDraft={storyboardDraft}
              selectedStoryboardShotId={selectedStoryboardShotId}
              onUpdateStoryboardDraft={(nextDraft) =>
                updateStoryScene(
                  (prev) => {
                    const prevFirstId = prev.storyboardDraft?.shots?.[0]?.id ?? null;
                    const nextFirst = nextDraft.shots[0] ?? null;
                    let updated: StorySceneState = { ...prev, storyboardDraft: nextDraft };
                    if (autoStageOnGenerate && nextFirst && nextFirst.id !== prevFirstId) {
                      updated = stageCharacterForFirstStoryboardShot(nextFirst, updated, {
                        measureItemBounds: (id) =>
                          viewportActionsRef.current?.measureItemBounds(id) ?? null,
                        sampleGroundY: (x, z, excludePropId) =>
                          viewportActionsRef.current?.getSurfaceHeightBelow(
                            x,
                            z,
                            20,
                            excludePropId
                          ) ?? 0,
                      });
                    }
                    return updated;
                  },
                  { label: 'Edit Storyboard', coalesceKey: 'story:storyboard', coalesceWindowMs: 500 }
                )
              }
              onSelectStoryboardShot={handleSelectStoryboardShot}
              onAndActionStoryboard={handleAndActionStoryboard}
              autoStageOnGenerate={autoStageOnGenerate}
              onToggleAutoStageOnGenerate={handleToggleAutoStageOnGenerate}
              onFocusCamLookTimeline={handleFocusCamLookTimeline}
              onOpenMotionChart={() => setShowMotionChartModal(true)}
              onOpenFullVisualBrowser={() => setShowFullMotionBrowser(true)}
              springBoneDrawMode={springBoneDrawMode}
              springBoneDrawSegments={springBoneDrawSegments}
              onChangeSpringBoneDrawSegments={setSpringBoneDrawSegments}
              onToggleSpringBoneDrawMode={() => setSpringBoneDrawMode((m) => !m)}
              onSelectSpringBoneChain={handleSelectSpringBoneChain}
              onToggleSpringBoneVisibility={handleToggleSpringBoneVisibility}
              onDeleteSpringBoneChain={handleDeleteSpringBoneChain}
              onCloseSpringBonesSection={handleExitSpringBoneEdit}
              isPickingMixSlotB={isPickingMixSlotB}
              onPickAnimForMixSlotB={handlePickAnimForMixSlotB}
              onOpenSkyAtmosphere={() => setModifyContext({ kind: 'skyAtmosphere' })}
              stageSenseTargets={stageSenseTargets}
            />
            </MaybeMobileDrawer>
          )}

          <StoryViewport3D
            isPhoneViewport={isPhone}
            mobileForcePortraitFrame={isPhone && mobileFrameMode === '9:16'}
            project={currentProject}
            currentLevel={currentLevel}
            customAssets={customAssets}
            sceneState={sceneState}
            syncNonce={store.storySyncNonce}
            selectedIds={selectedIds}
            transformTool={transformTool}
            panMode={panMode}
            viewLocked={viewLocked}
            isPlaying={isPlaying || isPlayingChain}
            isPreviewMode={isPreviewMode}
            isAnimateMode={leftTab === 'animate'}
            playhead={playhead}
            speakingTargetId={speakingTargetId}
            speakingMouth={speakingMouth}
            speakingMeta={speakingMeta}
            previewVisemeTarget={
              !isPlaying &&
              !isPlayingChain &&
              !isRecording &&
              modifyContext?.kind === 'viseme' &&
              !modifyContext.chipId
                ? {
                    characterId: modifyContext.characterId ?? activeCharacter?.id,
                    visemeId: modifyContext.visemeId,
                  }
                : null
            }
            draggingAssetRef={draggingAssetRef}
            viewportActionsRef={viewportActionsRef}
            initialCameraPose={store.pendingStoryCameraPose}
            onConsumeInitialCameraPose={store.consumePendingStoryCameraPose}
            onCameraPoseChange={store.setLastStoryCameraPose}
            onSelectIds={handleViewportSelectIds}
            onUpdateSceneItem={handleUpdateSceneItem}
            onUpdateLight={handleUpdateLight}
            onUpdateLightShaft={handleUpdateLightShaft}
            onUpdateCamera={handleUpdateCamera}
            onUpdateStudioCamera={handleUpdateStudioCamera}
            onCameraPoseDirtyChange={setCameraPoseDirty}
            onUserOrbitStart={() => setActiveViewAngle(null)}
            onStatsChange={setViewportStats}
            viewportStats={viewportStats}
            selectedCharacterName={selectedCharacterName}
            selectedPuppetPart={selectedPuppetPart}
            onSelectPuppetPart={handleSelectPuppetPart}
            onUpdatePuppetJoint={handleUpdatePuppetJoint}
            onBatchUpdatePuppetJoints={handleBatchUpdatePuppetJoints}
            onUpdateHandPose={handleUpdateHandPose}
            onToggleLimbPin={handleToggleLimbPin}
            onSetLimbPinsBatch={handleSetLimbPinsBatch}
            onSwapPlantedFoot={handleSwapPlantedFoot}
            onKeyLimbPins={handleKeyLimbPins}
            onUnpinAllLimbs={handleUnpinAllLimbs}
            onCaptureRagdollPose={handleCaptureRagdollPose}
            marionetteMode={marionetteMode}
            smartSnapPinAdjustActive={smartSnapPinAdjustActive}
            smartSnapPinMirrorPaired={smartSnapPinMirrorPaired}
            smartSnapPinPalmPreview={smartSnapPinPalmPreview}
            smartSnapPinZone={smartSnapPinZone}
            smartSnapPinSurfaceConform={smartSnapPinSurfaceConform}
            orthoLockMode={orthoLockMode}
            onChangeOrthoLockMode={handleChangeOrthoLockMode}
            onSelectSmartSnapAnchor={handleSelectSmartSnapAnchor}
            onUpdateSmartSnapAnchorOffset={handleUpdateSmartSnapAnchorOffset}
            onToggleMarionetteMode={() => {
              setMarionetteMode((prev) => {
                const next = !prev;
                if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                  handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                }
                return next;
              });
            }}
            marionetteFullBodyReach={marionetteFullBodyReach}
            onToggleMarionetteFullBodyReach={() => setMarionetteFullBodyReach((v) => !v)}
            marionetteOnionMode={marionetteOnionMode}
            onCycleMarionetteOnionMode={() =>
              setMarionetteOnionMode((prev) =>
                prev === 'drag' ? 'always' : prev === 'always' ? 'off' : 'drag'
              )
            }
            marionetteShowTrail={marionetteShowTrail}
            onToggleMarionetteShowTrail={() => setMarionetteShowTrail((v) => !v)}
            onMirrorFullPuppetPose={handleMirrorFullPuppetPose}
            onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
            onSmoothPuppetKeyframes={handleSmoothPuppetKeyframes}
            activeCharacterSavedPoseCount={getCharacterSavedPoses(activeCharacter).length}
            onSaveCharacterPose={handleSaveCharacterPose}
            onResetCharacterPose={handleResetCharacterPose}
            onOpenPosesInAssets={() => {
              setLeftTab('assets');
              setOpenPosesInAssetsNonce((n) => n + 1);
            }}
            onDropAssetAt={(asset, pos) => handleAddAssetToScene(asset, pos)}
            onCollisionTriggered={handleCollisionTriggered}
            activePinCharId={activeCharacter?.id ?? null}
            pinClickMode={pinClickMode}
            selectedPinTarget={selectedPinTarget}
            onSelectPinTarget={setSelectedPinTarget}
            onUpdatePinPathPlan={handleInitOrUpdatePinPlan}
            onFinishPinClickMode={() => setPinClickMode('none')}
            headPuppet={headPuppet}
            headPuppetCharId={activeCharacter?.id ?? null}
            previewStoryboardShot={
              viewportPreviewSource === 'shot' ? activeStoryboardShot : null
            }
            isPreviewingStoryboardShot={
              viewportPreviewSource === 'shot' && isPreviewingStoryboardShot
            }
            previewShotProgress={previewShotProgress}
            previewCompiledScene={compiledShotPreview?.previewScene ?? null}
            previewShotStartNorm={compiledShotPreview?.shotStartNorm ?? 0}
            previewShotEndNorm={compiledShotPreview?.shotEndNorm ?? 1}
            springBoneDrawMode={springBoneDrawMode}
            springBoneDrawSegments={springBoneDrawSegments}
            selectedSpringChainId={
              modifyContext?.kind === 'springBoneChain' ? modifyContext.chainId : null
            }
            selectedSpringJointIndex={selectedSpringJointIndex}
            springResetNonce={springResetNonce}
            onCreateSpringBoneChain={handleCreateSpringBoneChain}
            onSelectSpringBoneChain={handleSelectSpringBoneChain}
            onSelectSpringBoneJoint={setSelectedSpringJointIndex}
            onUpdateSpringBoneJoint={handleUpdateSpringBoneJoint}
            onCancelSpringBoneDrawMode={() => setSpringBoneDrawMode(false)}
            shaftDrawState={shaftDrawState}
            shaftHandleMode={shaftHandleMode}
            onChangeShaftHandleMode={setShaftHandleMode}
            onChangeTransformTool={setTransformTool}
            onToggleSoloLight={(lightId) => {
              const turningOn = sceneState.look.soloLightId !== lightId;
              const target = sceneState.lights.find((l) => l.id === lightId);
              if (turningOn && target && !target.visible) {
                handleUpdateLight(lightId, { visible: true });
              }
              handleUpdateLook({ soloLightId: turningOn ? lightId : null });
            }}
            onToggleLightIcons={handleToggleLightIcons}
            storyAnimPreview={storyAnimPreview}
            storyMixPreview={storyMixPreview}
            onPickShaftDrawPoint={handlePickShaftDrawPoint}
            onCancelShaftDraw={() => setShaftDrawState(null)}
            onHeadPuppetViewportClick={(action) => {
              if (action === 'start') {
                setHeadPuppet((prev) => ({ ...prev, mode: 'record' }));
                setIsPlaying(true);
              } else {
                setHeadPuppet((prev) => ({ ...prev, mode: 'off' }));
                setIsPlaying(false);
              }
            }}
            onCommitHeadPuppetFrames={(charId, frames) => {
              if (frames.length === 0) return;
              const HEAD_LAYER_ID = 'layer_head_puppet';
              updateStoryScene(
                (prev) => ({
                  ...prev,
                  items: prev.items.map((it) => {
                    if (it.id !== charId) return it;
                    const layers = getNormalizedItemLayers(it);
                    const hasHeadLayer = layers.some((l) => l.id === HEAD_LAYER_ID);
                    const nextKfs = frames.map((f) => ({
                      id: `kf_${uid()}`,
                      time: clampNum(f.time, 0, 1),
                      kind: 'face' as const,
                      position: [0, 0, 0] as [number, number, number],
                      rotationDeg: [0, 0, 0] as [number, number, number],
                      scale: [1, 1, 1] as [number, number, number],
                      faceHeadPose: f.faceHeadPose,
                    }));
                    const updatedLayers = hasHeadLayer
                      ? layers
                      : [
                          ...layers,
                          {
                            id: HEAD_LAYER_ID,
                            name: 'Head Puppet',
                            isBase: false,
                            visible: true,
                            solo: false,
                            weight: 1,
                            blendMode: 'override' as const,
                            mask: 'headFace' as const,
                            fadeIn: 0.1,
                            fadeOut: 0.1,
                            keyframes: [],
                          },
                        ];
                    const baseSerialized = {
                      ...updatedLayers[0],
                      keyframes: [],
                      puppetPose: undefined,
                      handPoses: undefined,
                      expressionId: undefined,
                      visemeId: undefined,
                      faceParams: undefined,
                      faceHeadPose: undefined,
                    };
                    const upperSerialized = updatedLayers.slice(1).map((l) =>
                      l.id === HEAD_LAYER_ID
                        ? { ...l, visible: true, mask: 'headFace' as const, keyframes: nextKfs }
                        : l
                    );
                    return {
                      ...it,
                      animationLayers: [baseSerialized, ...upperSerialized],
                    };
                  }),
                }),
                { label: 'Record Head Puppet Layer' }
              );
            }}
            liveFaceCamOpen={liveFaceCamOpen}
            liveFaceCharId={activeCharacter?.id ?? null}
            liveFaceCharName={activeCharacter?.name ?? 'Character'}
            liveFacePlayheadRef={playheadRef}
            liveFaceCaptureRef={liveFaceCaptureRef}
            previewTeethOpenCharId={previewTeethOpenCharId}
            jawCalibrationPreview={jawCalibrationPreview}
            liveFaceTuning={liveFaceTuning}
            liveFaceCalibration={liveFaceCalibration}
            liveFaceRecenterNonce={liveFaceRecenterNonce}
            onZeroLiveFaceNeutral={(baselines) => {
              setLiveFaceCalibration((prev) => ({
                baselines: { ...(prev?.baselines ?? {}), ...baselines },
                peaks: { ...(prev?.peaks ?? {}) },
                completedSteps: Array.from(new Set([...(prev?.completedSteps ?? []), 'neutral'])),
                updatedAt: new Date().toISOString(),
              }));
            }}
            onToggleLiveFaceLowLight={() =>
              setLiveFaceTuning((prev) => ({
                ...prev,
                lowLightBoost: !prev.lowLightBoost,
              }))
            }
            onSetLiveFaceIsPlaying={setIsPlaying}
            onCloseLiveFaceCam={() => setLiveFaceCamOpen(false)}
            onCommitLiveFaceFrames={(
              charId: string,
              frames: RecordedLiveFaceFrame[],
              voiceRecording?: RecordedLiveFaceVoice
            ) => {
              if (frames.length === 0 && !voiceRecording) return;
              const LIVE_FACE_LAYER_ID = 'layer_live_face_cam';
              const LIVE_FACE_VOICE_ITEM_ID = `live_face_voice_${charId}`;
              updateStoryScene(
                (prev) => {
                  const updatedItems =
                    frames.length > 0
                      ? prev.items.map((it) => {
                          if (it.id !== charId) return it;
                          const layers = getNormalizedItemLayers(it);
                          const hasLayer = layers.some((l) => l.id === LIVE_FACE_LAYER_ID);
                          const nextKfs = frames.map((f) => ({
                            id: `kf_${uid()}`,
                            time: clampNum(f.time, 0, 1),
                            kind: 'face' as const,
                            position: [0, 0, 0] as [number, number, number],
                            rotationDeg: [0, 0, 0] as [number, number, number],
                            scale: [1, 1, 1] as [number, number, number],
                            faceParams: f.faceParams,
                            mouthShape: f.mouthShape,
                            faceHeadPose: f.faceHeadPose,
                          }));
                          const updatedLayers = hasLayer
                            ? layers
                            : [
                                ...layers,
                                {
                                  id: LIVE_FACE_LAYER_ID,
                                  name: 'Live Face Cam',
                                  isBase: false,
                                  visible: true,
                                  solo: false,
                                  weight: 1,
                                  blendMode: 'override' as const,
                                  mask: 'headFace' as const,
                                  fadeIn: 0.08,
                                  fadeOut: 0.08,
                                  keyframes: [],
                                },
                              ];
                          const baseSerialized = {
                            ...updatedLayers[0],
                            keyframes: [],
                            puppetPose: undefined,
                            handPoses: undefined,
                            expressionId: undefined,
                            visemeId: undefined,
                            faceParams: undefined,
                            faceHeadPose: undefined,
                          };
                          const upperSerialized = updatedLayers.slice(1).map((l) =>
                            l.id === LIVE_FACE_LAYER_ID
                              ? { ...l, visible: true, mask: 'headFace' as const, keyframes: nextKfs }
                              : l
                          );
                          return {
                            ...it,
                            animationLayers: [baseSerialized, ...upperSerialized],
                          };
                        })
                      : prev.items;

                  if (!voiceRecording) {
                    return { ...prev, items: updatedItems };
                  }

                  const voiceItem: StorySceneItem = {
                    id: LIVE_FACE_VOICE_ITEM_ID,
                    kind: 'audio',
                    name: voiceRecording.name,
                    subtitle: 'Live Face Cam Voice',
                    audioClipId: voiceRecording.audioClipId,
                    position: [0, 0, 0],
                    rotationDeg: [0, 0, 0],
                    scale: [1, 1, 1],
                    visible: true,
                    locked: false,
                    animSlot: 'idle',
                    animSpeed: 1,
                    clipStart: clampNum(voiceRecording.startTimeNorm, 0, 0.96),
                    clipDuration: clampNum(
                      voiceRecording.durationSec / Math.max(1, prev.duration),
                      0.04,
                      1
                    ),
                    clipTrimStart: 0,
                    loop: false,
                    volume: 1,
                    keyframes: [],
                  };

                  const hasExistingVoice = updatedItems.some(
                    (it) => it.id === LIVE_FACE_VOICE_ITEM_ID
                  );
                  return {
                    ...prev,
                    items: hasExistingVoice
                      ? updatedItems.map((it) =>
                          it.id === LIVE_FACE_VOICE_ITEM_ID ? voiceItem : it
                        )
                      : [...updatedItems, voiceItem],
                  };
                },
                {
                  label: voiceRecording
                    ? 'Record Live Face Cam + Voice'
                    : 'Record Live Face Cam Layer',
                }
              );

              // Cue playhead back to the start of the recorded take so pressing Play previews it immediately
              const cueTime = voiceRecording
                ? clampNum(voiceRecording.startTimeNorm, 0, 0.98)
                : frames.length > 0
                ? clampNum(frames[0].time, 0, 0.98)
                : playheadRef.current;
              playheadRef.current = cueTime;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(cueTime);
              const targetCharName =
                sceneState.items.find((it) => it.id === charId)?.name ??
                activeCharacter?.name ??
                'Character';
              setLastLiveFaceTake({
                charId,
                charName: targetCharName,
                startTimeNorm: cueTime,
                frameCount: frames.length,
                hasVoice: Boolean(voiceRecording),
              });
            }}
            liveFaceReviewTake={lastLiveFaceTake}
            onPlayLiveFaceReviewTake={() => {
              if (!lastLiveFaceTake) return;
              if (isPlaying) {
                setIsPlaying(false);
                playheadRef.current = lastLiveFaceTake.startTimeNorm;
                triggeredAudioThisLoopRef.current.clear();
                setPlayhead(lastLiveFaceTake.startTimeNorm);
                return;
              }
              playheadRef.current = lastLiveFaceTake.startTimeNorm;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(lastLiveFaceTake.startTimeNorm);
              setIsPlaying(true);
            }}
            onRetakeLiveFaceTake={() => {
              if (!lastLiveFaceTake) return;
              setIsPlaying(false);
              playheadRef.current = lastLiveFaceTake.startTimeNorm;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(lastLiveFaceTake.startTimeNorm);
              setSelectedIds([lastLiveFaceTake.charId]);
              setModifyContext({ kind: 'sceneItem', itemId: lastLiveFaceTake.charId });
              setLastLiveFaceTake(null);
              setLiveFaceCamOpen(true);
            }}
            onDismissLiveFaceReviewTake={() => setLastLiveFaceTake(null)}
            selectedStageSenseTargetId={
              modifyContext?.kind === 'stageSenseTarget' ? modifyContext.targetId : null
            }
            onSelectStageSenseTarget={(targetId) => {
              if (!targetId) {
                setModifyContext((prev) => (prev?.kind === 'stageSenseTarget' ? null : prev));
                return;
              }
              setModifyContext({ kind: 'stageSenseTarget', targetId });
            }}
            onStageSenseTargetsChange={setStageSenseTargets}
            designerPreview={!isPreviewMode && designerStageActive ? designerPreview : null}
            onChangeDesignerSlowMo={setDesignerSlowMo}
            onToggleDesignerSoloStage={() => setDesignerSoloStage((v) => !v)}
            onExitDesignerPreview={() => setDesignerStageActive(false)}
          />

          {!isPreviewMode && (
            <MaybeMobileDrawer
              enabled={isPhone}
              side="right"
              title="Modify Inspector"
              open={mobileRightOpen}
              onClose={() => setMobileRightOpen(false)}
            >
            <StoryRightPanel
              mobileDrawerMode={isPhone}
              store={store}
              sceneState={sceneState}
              selectedIds={selectedIds}
              modifyContext={modifyContext}
              activeCharacter={activeCharacter}
              playhead={playhead}
              isFaceTabActive={leftTab === 'animate' && animateSubTab === 'face'}
              isExpressionPresetMode={isExpressionPresetMode}
              selectedFaceRegion={selectedFaceRegion}
              headPuppet={headPuppet}
              onChangeHeadPuppet={(patch) =>
                setHeadPuppet((prev) => ({ ...prev, ...patch }))
              }
              onToggleRecordHeadPuppet={() => {
                setHeadPuppet((prev) => {
                  if (prev.mode === 'armed' || prev.mode === 'record') {
                    setIsPlaying(false);
                    return { ...prev, mode: 'off' };
                  }
                  return { ...prev, mode: 'armed' };
                });
              }}
              onClearHeadPuppetLayer={(charId) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== charId) return it;
                      const nextLayers = (it.animationLayers ?? []).filter(
                        (l) => l.id !== 'layer_head_puppet'
                      );
                      return {
                        ...it,
                        activeLayerId:
                          it.activeLayerId === 'layer_head_puppet'
                            ? undefined
                            : it.activeLayerId,
                        animationLayers: nextLayers,
                      };
                    }),
                  }),
                  { label: 'Delete Head Puppet Recording' }
                );
              }}
              stageSenseTargets={stageSenseTargets}
              onSelectStageSenseTarget={(targetId) =>
                setModifyContext({ kind: 'stageSenseTarget', targetId })
              }
              onUpdateStageSenseOverride={handleUpdateStageSenseOverride}
              onResetStageSenseOverride={handleResetStageSenseOverride}
              onPromoteStageSenseTarget={handlePromoteStageSenseTarget}
              onSelectSceneItemFromStageSense={(itemId) => {
                setSelectedIds([itemId]);
                setModifyContext({ kind: 'sceneItem', itemId });
              }}
              onRescanStageSense={() => {
                const scanned = viewportActionsRef.current?.rescanStageSense?.();
                if (scanned) setStageSenseTargets(scanned);
              }}
              onDirectStageSenseAction={handleDirectStageSenseAction}
              liveFaceCamOpen={liveFaceCamOpen}
              liveFaceCaptureRef={liveFaceCaptureRef}
              previewTeethOpenCharId={previewTeethOpenCharId}
              onChangePreviewTeethOpenCharId={setPreviewTeethOpenCharId}
              jawCalibrationPreview={jawCalibrationPreview}
              onChangeJawCalibrationPreview={setJawCalibrationPreview}
              liveFaceTuning={liveFaceTuning}
              liveFaceCalibration={liveFaceCalibration}
              onChangeLiveFaceTuning={setLiveFaceTuning}
              onChangeLiveFaceCalibration={setLiveFaceCalibration}
              onOpenLiveFaceCam={() => setLiveFaceCamOpen(true)}
              onRecenterLiveFaceHead={() => setLiveFaceRecenterNonce((n) => n + 1)}
              onToggleLiveFaceCam={() => setLiveFaceCamOpen((open) => !open)}
              onClearLiveFaceCamLayer={(charId) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== charId) return it;
                      const nextLayers = (it.animationLayers ?? []).filter(
                        (l) => l.id !== 'layer_live_face_cam'
                      );
                      return {
                        ...it,
                        activeLayerId:
                          it.activeLayerId === 'layer_live_face_cam'
                            ? undefined
                            : it.activeLayerId,
                        animationLayers: nextLayers,
                      };
                    }),
                  }),
                  { label: 'Delete Live Face Cam Recording' }
                );
              }}
              onSelectFaceRegion={setSelectedFaceRegion}
              onExitExpressionPresetMode={() => setIsExpressionPresetMode(false)}
              onSaveExpressionOverride={(expressionId, faceParams, headPose) => {
                updateStoryScene(
                  (prev) => {
                    const nextHeadOverrides = { ...(prev.customExpressionHeadOverrides ?? {}) };
                    if (headPose) {
                      nextHeadOverrides[expressionId] = headPose;
                    } else {
                      delete nextHeadOverrides[expressionId];
                    }
                    return {
                      ...prev,
                      customExpressionOverrides: {
                        ...(prev.customExpressionOverrides ?? {}),
                        [expressionId]: faceParams,
                      },
                      customExpressionHeadOverrides: nextHeadOverrides,
                    };
                  },
                  { label: 'Save Expression Default' }
                );
              }}
              onAddAssetToScene={(asset) => handleAddAssetToScene(asset)}
              onApplyBackdrop={handleApplyBackdrop}
              onUpdateSceneItem={handleUpdateSceneItem}
              onToggleLimbPin={handleToggleLimbPin}
              onSetLimbPinsBatch={handleSetLimbPinsBatch}
              onKeyLimbPins={handleKeyLimbPins}
              onUnpinAllLimbs={handleUnpinAllLimbs}
              onCaptureRagdollPose={handleCaptureRagdollPose}
              onSelectCharacterExpression={handleApplyCharacterExpression}
              onResetFaceToNeutral={handleResetFaceToNeutral}
              onKeyFaceExpression={(itemId, expressionId, faceParams) => {
                const t = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== itemId) return it;
                      const activeLayer = getActiveTargetLayer(it);
                      return commitLayerPatchToItem(it, activeLayer.id, (layer) => ({
                        ...layer,
                        expressionId,
                        faceParams,
                        keyframes: upsertKeyframeIntoList(
                          layer.keyframes,
                          {
                            position: layer.isBase ? it.position : [0, 0, 0],
                            rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                            scale: layer.isBase ? it.scale : [1, 1, 1],
                            puppetPose: layer.puppetPose,
                            handPoses: layer.handPoses,
                            expressionId,
                            visemeId: layer.visemeId,
                            faceParams,
                            faceHeadPose: layer.isBase ? it.faceHeadPose : layer.faceHeadPose,
                          },
                          'face',
                          t,
                          0.025
                        ),
                      }));
                    }),
                  }),
                  { label: 'Key Face Expression' }
                );
              }}
              onUpdateLight={handleUpdateLight}
              onUpdateCamera={handleUpdateCamera}
              onSwitchToCamera={handleSelectActiveCamera}
              onMatchCameraToCurrentView={handleMatchCameraToCurrentView}
              onApplyMotionToCharacter={handleApplyMotionToCharacter}
              onAddMotionToChain={handleAddMotionToChain}
              onSelectCharacterForActionDesigner={(charId) => {
                setSelectedIds([charId]);
              }}
              onOpenWalkDesigner={(opts) => {
                const walkPreset =
                  STORY_MOTION_PRESETS.find((p) => p.id === 'mot_walk') ??
                  STORY_MOTION_PRESETS[0];
                setModifyContext({
                  kind: 'motionPreset',
                  preset: walkPreset,
                  returnToPinPath: opts?.returnToPinPath,
                });
              }}
              onOpenActionDesigner={(opts) =>
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts?.actionId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                  targetPropId: opts?.targetPropId ?? null,
                  returnToPinPath: opts?.returnToPinPath,
                })
              }
              onOpenGestureDesigner={(opts) =>
                setModifyContext({
                  kind: 'gestureDesigner',
                  gestureId: opts?.gestureId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                })
              }
              onOpenHeadPuppeteer={(charId) =>
                setModifyContext({
                  kind: 'headPuppeteer',
                  characterId: charId ?? activeCharacter?.id,
                })
              }
              onOpenPinPath={() => {
                setLeftTab('animate');
                setAnimateSubTab('pinPath');
              }}
              onReturnToPinPath={() => {
                setLeftTab('animate');
                setAnimateSubTab('pinPath');
                if (activeCharacter) {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                } else {
                  setModifyContext(null);
                }
              }}
              onApplyActionToPinPath={(payload) => {
                const modeMap: Record<string, 'stepOver' | 'hopOver' | 'vaultOver' | undefined> = {
                  stepOver: 'stepOver',
                  jumpOver: 'hopOver',
                  runningJump: 'hopOver',
                  vaultOver: 'vaultOver',
                  climbOver: 'vaultOver',
                };
                const mappedObstacleMode = modeMap[payload.actionId];
                const patch: Partial<import('../../types/maker').StoryPinPathPlan> = {};
                if (mappedObstacleMode) {
                  patch.obstacleActionMode = mappedObstacleMode;
                  if (mappedObstacleMode === 'stepOver' && typeof payload.approachDistance === 'number') {
                    patch.stepOverStrideMargin = Math.max(0.08, Math.min(0.45, payload.approachDistance));
                  }
                  if (payload.targetPropId) {
                    const existing = sceneState.pinPathPlans?.[payload.characterId]?.stepOverItemIds ?? [];
                    if (!existing.includes(payload.targetPropId)) {
                      patch.stepOverItemIds = [...existing, payload.targetPropId];
                    }
                  }
                } else if (payload.actionId === 'standToSit') {
                  patch.endAction = 'sit';
                  patch.anchorPart = 'butt';
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                } else if (payload.actionId === 'pickUp' || payload.actionId === 'putDown') {
                  patch.endAction = 'pickUp';
                  if (payload.actionSettings.pickupHeight) {
                    patch.pickupHeight = payload.actionSettings.pickupHeight;
                  }
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                } else if (payload.actionId === 'throwObject') {
                  patch.endAction = 'throw';
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                }
                if (Object.keys(patch).length > 0) {
                  handleInitOrUpdatePinPlan(payload.characterId, patch);
                }
                setLeftTab('animate');
                setAnimateSubTab('pinPath');
                setModifyContext({ kind: 'sceneItem', itemId: payload.characterId });
              }}
              onRebakePinPath={(charId) => {
                handleProcessPinPath(charId, false);
              }}
              measureCharacterPinMetrics={(charId) =>
                viewportActionsRef.current?.measureCharacterPinMetrics(charId) ?? {
                  standingHipsY: 0.84,
                  standingButtLocal: [0, 0.77, -0.09],
                  sittingButtLocal: [0, 0.115, -0.025],
                  legLengthMeters: 0.78,
                  scaleY: 1,
                }
              }
              measureItemBounds={(itemId) =>
                viewportActionsRef.current?.measureItemBounds(itemId) ?? null
              }
              onSelectPuppetPart={(part) => handleSelectPuppetPart(part)}
              onUpdatePuppetJoint={handleUpdatePuppetJoint}
              onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
              onResetPuppetJoint={handleResetPuppetJoint}
              marionetteMode={marionetteMode}
              smartSnapPinAdjustActive={smartSnapPinAdjustActive}
              onSetSmartSnapPinAdjustActive={setSmartSnapPinAdjustActive}
              smartSnapPinMirrorPaired={smartSnapPinMirrorPaired}
              onSetSmartSnapPinMirrorPaired={setSmartSnapPinMirrorPaired}
              smartSnapPinPalmPreview={smartSnapPinPalmPreview}
              onSetSmartSnapPinPalmPreview={setSmartSnapPinPalmPreview}
              smartSnapPinZone={smartSnapPinZone}
              onSetSmartSnapPinZone={setSmartSnapPinZone}
              smartSnapPinSurfaceConform={smartSnapPinSurfaceConform}
              onSetSmartSnapPinSurfaceConform={setSmartSnapPinSurfaceConform}
              orthoLockMode={orthoLockMode}
              onChangeOrthoLockMode={handleChangeOrthoLockMode}
              onUpdateSmartSnapAnchorOffset={handleUpdateSmartSnapAnchorOffset}
              onResetFacialAnchorOffsets={handleResetFacialAnchorOffsets}
              onResetBodyMapZone={handleResetBodyMapZone}
              onSnapBodyMapPinToMesh={handleSnapBodyMapPinToMesh}
              onSnapBodyMapZoneToMesh={handleSnapBodyMapZoneToMesh}
              getCharacterBodyMapContext={getCharacterBodyMapContext}
              onSetMarionetteMode={(next) => {
                setMarionetteMode(next);
                if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                  handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                }
              }}
              onInsertContactBeat={handleInsertContactBeat}
              onJoinSmartSnapAnchor={handleJoinSmartSnapAnchor}
              onSaveCustomSmartSnapJoin={handleSaveCustomSmartSnapJoin}
              onMirrorCustomSmartSnapJoin={handleMirrorCustomSmartSnapJoin}
              onApplyPosturePreset={handleApplyPosturePreset}
              onResetCharacterToNeutral={handleResetCharacterToNeutral}
              onSaveCharacterDefaults={handleSaveCharacterDefaults}
              onRevertCharacterToZero={handleRevertCharacterToZero}
              getSavedCharacterDefaultInfo={(charItem) => {
                const linkedAssetId = resolveLinkedCustomAssetId(
                  charItem.actorTarget,
                  store.currentProject?.heroCustomAssetId,
                  store.currentLevel?.entities
                );
                const linkedMeta = linkedAssetId
                  ? store.customAssets.find((a) => a.id === linkedAssetId)
                  : undefined;
                const resolved = resolveStoryCharacterDefaults(
                  linkedMeta?.storyDefaults,
                  charItem.actorTarget
                );
                return {
                  hasDefault: Boolean(resolved),
                  savedDate: formatSavedDefaultDate(resolved?.savedAt),
                };
              }}
              onUpdateHandPose={handleUpdateHandPose}
              onUpdateVisemeOverride={(visemeId, patch) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    customVisemeOverrides: {
                      ...(prev.customVisemeOverrides ?? {}),
                      [visemeId]: {
                        ...(prev.customVisemeOverrides?.[visemeId] ?? {}),
                        ...patch,
                      },
                    },
                  }),
                  { label: 'Edit Mouth Shape', coalesceKey: `story:viseme:${visemeId}` }
                );
              }}
              onResetVisemeOverride={(visemeId) => {
                updateStoryScene(
                  (prev) => {
                    const next = { ...(prev.customVisemeOverrides ?? {}) };
                    delete next[visemeId];
                    const targetCharId =
                      modifyContext?.kind === 'viseme' && modifyContext.characterId
                        ? modifyContext.characterId
                        : activeCharacter?.id;
                    return {
                      ...prev,
                      customVisemeOverrides: next,
                      items: prev.items.map((it) => {
                        if (it.id !== targetCharId || !it.characterVisemeDefaults) return it;
                        const nextCharDef = { ...it.characterVisemeDefaults };
                        delete nextCharDef[visemeId];
                        return { ...it, characterVisemeDefaults: nextCharDef };
                      }),
                    };
                  },
                  { label: 'Reset Mouth Shape' }
                );
              }}
              onChangeVisemeStrength={(visemeStrength) =>
                updateStoryScene(
                  (prev) => ({ ...prev, visemeStrength }),
                  { label: 'Adjust Mouth Intensity', coalesceKey: 'story:visemeStrength' }
                )
              }
              onSaveVisemeOverride={(visemeId, shape) => {
                const targetCharId =
                  modifyContext?.kind === 'viseme' && modifyContext.characterId
                    ? modifyContext.characterId
                    : activeCharacter?.id;
                const targetChar = targetCharId
                  ? sceneState.items.find((i) => i.id === targetCharId) ?? activeCharacter
                  : activeCharacter;
                if (targetChar) {
                  // Save ALL pending customVisemeOverrides together with the active viseme
                  // so editing multiple phonemes (O, E, EE, etc.) never leaves sibling edits unsaved.
                  const nextCharacterVisemeDefaults: Record<string, Partial<MouthShape>> = {
                    ...(targetChar.characterVisemeDefaults ?? {}),
                    ...(sceneState.customVisemeOverrides ?? {}),
                    [visemeId]: { ...shape },
                  };
                  const nextTargetChar: StorySceneItem = {
                    ...targetChar,
                    characterVisemeDefaults: nextCharacterVisemeDefaults,
                  };
                  const updatedLib = buildCharacterPhonemeLibrary(nextTargetChar);
                  const serializedLib = serializePhonemeLibrary(updatedLib);
                  const charKey = getStoryCharacterVoiceKey(targetChar);
                  saveLibraryAsDefault(updatedLib, charKey, targetChar.name);
                  const linkedAssetId =
                    targetChar.customAssetId ??
                    resolveLinkedCustomAssetId(
                      nextTargetChar.actorTarget,
                      store.currentProject?.heroCustomAssetId,
                      store.currentLevel?.entities
                    );
                  if (linkedAssetId) {
                    saveLibraryAsDefault(updatedLib, `customAsset:${linkedAssetId}`, targetChar.name);
                    saveLibraryAsDefault(updatedLib, `asset:${linkedAssetId}`, targetChar.name);
                  }
                  updateStoryScene(
                    (prev) => ({
                      ...prev,
                      customVisemeOverrides: {},
                      items: prev.items.map((it) =>
                        it.id !== targetChar.id
                          ? it
                          : {
                              ...it,
                              characterVisemeDefaults: {
                                ...(it.characterVisemeDefaults ?? {}),
                                ...(prev.customVisemeOverrides ?? {}),
                                [visemeId]: { ...shape },
                              },
                            }
                      ),
                    }),
                    { label: `Save Default Phoneme (${visemeId}) for ${targetChar.name}` }
                  );
                  const linkedMeta = linkedAssetId
                    ? store.customAssets.find((a) => a.id === linkedAssetId)
                    : undefined;
                  const mergedDefaults = mergeCharacterCalibrationIntoDefaults(
                    linkedMeta?.storyDefaults,
                    nextTargetChar
                  );
                  saveLocalStoryCharacterDefaults(nextTargetChar.actorTarget, mergedDefaults);
                  if (linkedMeta) {
                    void store.updateCustomAssetMeta({
                      ...linkedMeta,
                      storyDefaults: mergedDefaults,
                      ...(linkedMeta.rigSettings
                        ? {
                            rigSettings: {
                              ...linkedMeta.rigSettings,
                              visemeLibrary: serializedLib,
                              ...(typeof nextTargetChar.lipSyncProfile?.strength === 'number'
                                ? { visemeMouthIntensity: nextTargetChar.lipSyncProfile.strength }
                                : {}),
                            },
                          }
                        : {}),
                    });
                  }
                } else {
                  updateStoryScene((prev) => ({ ...prev }), { label: 'Save Mouth Shape' });
                }
              }}
              onOpenVoiceStudio={handleOpenVoiceStudio}
              onCloseVoiceStudio={() => {
                if (activeCharacter) {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                } else {
                  setModifyContext(null);
                }
              }}
              onInsertSpeechClip={handleInsertSpeechClip}
              onUpdateTimelineChipPhoneme={handleUpdateTimelineChipPhoneme}
              onUpdateTimelineChipShape={handleUpdateTimelineChipShape}
              onResetTimelineChipShape={handleResetTimelineChipShape}
              onSplitTimelineChip={handleSplitTimelineChip}
              onDeleteTimelineChip={handleDeleteTimelineChip}
              onKeyAttachObject={handleKeyAttachObject}
              onDetachObjectAtPlayhead={handleDetachObjectAtPlayhead}
              onUpdateAttachmentOffset={handleUpdateAttachmentOffset}
              onDeleteAttachmentKey={handleDeleteAttachmentKey}
              onKeyItemTransform={handleKeyItemTransform}
              onBakePropPhysics={handleBakePropPhysics}
              onSmoothItemPath={handleSmoothItemPath}
              onUpdateMotionStep={handleUpdateMotionStep}
              onApplyPoseToClip={handleApplyPoseToClip}
              onSplitMotionStep={handleSplitMotionStep}
              onDuplicateMotionStep={handleDuplicateMotionStep}
              onDeleteMotionStep={handleDeleteMotionStep}
              onUpdateKeyframe={handleUpdateKeyframe}
              onJumpToTime={(t) => {
                setIsPlaying(false);
                setPlayhead(t);
              }}
              onDuplicateKeyframe={handleDuplicateKeyframe}
              onDeleteKeyframe={handleDeleteKeyframe}
              onUpdateCameraLookCue={handleUpdateCameraLookCue}
              onUpdateCameraCueFromLive={handleUpdateCameraCueFromLive}
              onDeleteCameraLookCue={handleDeleteCameraLookCue}
              onUpdateBeat={handleUpdateBeat}
              onJumpToBeat={handleJumpToBeat}
              onDeleteBeat={handleDeleteBeat}
              onUpdateAnimLayer={handleUpdateAnimLayer}
              onSelectAnimLayer={handleSelectAnimLayer}
              onDropItemToSurface={handleDropItemToSurface}
              onQuickWalkToTarget={handleQuickWalkToTarget}
              onQuickSitOnProp={handleQuickSitOnProp}
              onQuickConverseOverlay={handleQuickConverseOverlay}
              onOpenPinPathPlanner={handleOpenPinPathPlanner}
              inspectItemPbrChannels={(itemId: string) =>
                viewportActionsRef.current?.inspectItemPbrChannels(itemId) ?? []
              }
              inspectItemPbrMaterials={(itemId: string) =>
                viewportActionsRef.current?.inspectItemPbrMaterials(itemId) ?? []
              }
              storyboardShots={storyboardDraft.shots}
              isPreviewingStoryboardShot={isPreviewingStoryboardShot}
              loopStoryboardShotPreview={loopStoryboardShotPreview}
              onToggleLoopStoryboardShotPreview={setLoopStoryboardShotPreview}
              previewShotProgress={previewShotProgress}
              onPreviewShotProgressChange={(t) => {
                setViewportPreviewSource('shot');
                setPreviewShotProgress(t);
              }}
              onAddStoryboardShotToTimeline={handleAddStoryboardShotToTimeline}
              transformTool={transformTool}
              onChangeTransformTool={setTransformTool}
              selectedSpringJointIndex={selectedSpringJointIndex}
              onSelectSpringBoneJoint={setSelectedSpringJointIndex}
              onUpdateSpringBoneChain={handleUpdateSpringBoneChain}
              onResetSpringBoneChain={handleResetSpringBoneChain}
              onDeleteSpringBoneChain={handleDeleteSpringBoneChain}
              onDoneEditingSpringBone={handleExitSpringBoneEdit}
              onTogglePreviewStoryboardShot={() => {
                setViewportPreviewSource('shot');
                setIsPreviewingStoryboardShot((p) => {
                  if (!p && previewShotProgress >= 0.99) {
                    setPreviewShotProgress(0);
                  }
                  return !p;
                });
              }}
              onCaptureStoryboardShotThumb={(shotId) => {
                const thumb = viewportActionsRef.current?.captureThumbnail();
                if (!thumb) return;
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) =>
                        s.id === shotId ? { ...s, thumbnailUrl: thumb } : s
                      ),
                    },
                  };
                });
              }}
              onUpdateStoryboardShot={(shotId, patch) => {
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) =>
                        s.id === shotId ? { ...s, ...patch } : s
                      ),
                    },
                  };
                });
                if (patch.cameraFraming) {
                  viewportActionsRef.current?.frameCameraPreset(patch.cameraFraming);
                }
              }}
              onUpdateLook={handleUpdateLook}
              onApplyCinemaPreset={handleApplyCinemaPreset}
              onOpenCinemaRender={() => setModifyContext({ kind: 'renderSettings' })}
              onOpenFullVisualBrowser={() => setShowFullMotionBrowser(true)}
              renderExportSettings={renderExportSettings}
              stillPreview={stillPreview}
              isRenderingStill={isRenderingStill}
              renderProgress={renderProgress}
              renderResult={renderResult}
              renderError={renderError}
              onUpdateRenderExportSettings={handleUpdateRenderExportSettings}
              onPreviewStill={handlePreviewStill}
              onClearStillPreview={() => setStillPreview(null)}
              onStartVideoRender={handleStartVideoRender}
              onCancelVideoRender={handleCancelVideoRender}
              onClearRenderResult={handleClearRenderResult}
              shaftDrawState={shaftDrawState}
              shaftHandleMode={shaftHandleMode}
              onChangeShaftHandleMode={setShaftHandleMode}
              onSelectLightShaft={(shaftId) => handleSelectAndFocus(shaftId, 'lightShaft', true)}
              onAddLightShaftForCharacter={handleAddLightShaftForCharacter}
              onUpdateLightShaft={handleUpdateLightShaft}
              onDeleteLightShaft={handleDeleteLightShaft}
              onStartDrawLightShaft={(shaftId) => {
                handleUpdateLightShaft(shaftId, { sourceMode: 'customLine' });
                setShaftDrawState({ shaftId, step: 'target' });
              }}
              onCancelDrawLightShaft={() => setShaftDrawState(null)}
              storyAnimPreview={storyAnimPreview}
              onChangeStoryAnimPreview={setStoryAnimPreview}
              onRequestAutoGroundAnim={(charId, preset, cal) =>
                viewportActionsRef.current?.computeAutoGroundOffsetY(charId, preset, cal) ?? null
              }
              onCommitAnimToTimeline={handleCommitAnimToTimeline}
              onAnimPresetSaved={(updated, formatBadge, sourceAssetId) => {
                setModifyContext({
                  kind: 'asset',
                  asset: {
                    kind: 'animation',
                    id: `anim_${updated.id}`,
                    name: updated.name,
                    subtitle: `${updated.duration.toFixed(1)}s · ${updated.slot}`,
                    preset: updated,
                    formatBadge,
                    sourceAssetId,
                    imported: formatBadge !== 'NATIVE',
                  },
                });
              }}
              onAnimPresetDeleted={() => {
                setStoryAnimPreview(null);
                setModifyContext(null);
              }}
              mixerTarget={mixerTarget}
              mixerExternalSlotB={mixerExternalSlotB}
              mixerCatalog={mixerCatalog}
              storyMixPreview={storyMixPreview}
              onChangeStoryMixPreview={setStoryMixPreview}
              isPickingMixSlotB={isPickingMixSlotB}
              onTogglePickMixSlotB={(picking) => {
                setIsPickingMixSlotB(picking);
                if (picking) setLeftTab('assets');
              }}
              onOpenMixer={handleOpenMixer}
              onCloseMixer={handleCloseMixer}
              onBakeMixedMotion={handleBakeMixedMotion}
              onSavedMixedMotion={() => {
                setLeftTab('assets');
              }}
              onAddMixedToTimeline={(charId, savedPreset) => {
                handleCommitAnimToTimeline(
                  charId,
                  savedPreset,
                  savedPreset.calibration ?? {},
                  savedPreset.defaultBodyMask ?? 'fullBody'
                );
                handleCloseMixer();
              }}
              designerSlowMo={designerSlowMo}
              onChangeDesignerSlowMo={setDesignerSlowMo}
              designerSoloStage={designerSoloStage}
              onToggleDesignerSoloStage={() => setDesignerSoloStage((v) => !v)}
              designerStageActive={designerStageActive}
              onSetDesignerStageActive={setDesignerStageActive}
              onFocusDesignerAngle={(charId, angle) => {
                viewportActionsRef.current?.focusDesignerAngle?.(charId, angle);
              }}
              onChangeDesignerPreview={setDesignerPreview}
            />
            </MaybeMobileDrawer>
          )}
          {!isPreviewMode && !isPhone && <StoryHoverHelpOverlay />}
        </div>

        {/* Full-Width Drag-Resizable Bottom 3-Track Timeline & Curve Editor */}
        {!isPreviewMode && (
          <MaybeMobileTimelineDock
            enabled={isPhone}
            open={mobileTimelineOpen}
            onToggleOpen={() => setMobileTimelineOpen((v) => !v)}
            isPlaying={isPlaying}
            playhead={playhead}
            durationSec={sceneState.duration}
            fps={sceneState.fps ?? 30}
            onTogglePlay={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (!isPlaying && playhead >= 0.99) setPlayhead(0);
              setIsPlaying((p) => !p);
            }}
            onScrub={(t) => {
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setPlayhead(t);
              if (audioScrubEnabled) {
                playStoryAudioScrubGrain(sceneState, t);
              }
            }}
          >
          <StoryTimeline
            isPhoneViewport={isPhone}
            sceneState={sceneState}
            selectedIds={selectedIds}
            activeCharacter={activeCharacter}
            modifyContext={modifyContext}
            seamLoopWindow={seamLoopWindow}
            onToggleSeamLoop={(seam) => {
              stopAudioScrubGrain();
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (seamLoopWindow?.seamId === seam.seamId) {
                setSeamLoopWindow(null);
                setIsPlaying(false);
                return;
              }
              const dur = Math.max(0.5, sceneState.duration);
              const halfNorm = Math.min(0.45, Math.max(0.015, 0.4 / dur));
              const startNorm = clampNum(seam.seamNorm - halfNorm, 0, 0.98);
              const endNorm = clampNum(seam.seamNorm + halfNorm, startNorm + 0.02, 1);
              setSeamLoopWindow({
                seamId: seam.seamId,
                seamNorm: seam.seamNorm,
                startNorm,
                endNorm,
                speed: 0.35,
                label: seam.label,
              });
              playheadRef.current = startNorm;
              setPlayhead(startNorm);
              setIsPlaying(true);
            }}
            onCycleSeamLoopSpeed={() => {
              setSeamLoopWindow((prev) => {
                if (!prev) return null;
                const nextSpeed = prev.speed < 0.25 ? 0.5 : prev.speed < 0.45 ? 0.2 : 0.35;
                return { ...prev, speed: nextSpeed };
              });
            }}
            onClearSeamLoop={() => {
              setSeamLoopWindow(null);
              setIsPlaying(false);
            }}
            isPlaying={isPlaying}
            playhead={playhead}
            isRecording={isRecording}
            recordCountdown={recordCountdown}
            useCountdown={useCountdown}
            onToggleUseCountdown={() => setUseCountdown((u) => !u)}
            onToggleRecord={handleToggleRecord}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            undoLabel={store.undoLabel}
            redoLabel={store.redoLabel}
            onUndo={handleStoryUndo}
            onRedo={handleStoryRedo}
            onTogglePlay={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (!isPlaying && playhead >= 0.99) setPlayhead(0);
              setIsPlaying((p) => !p);
            }}
            onStop={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setIsRecording(false);
              setPlayhead(0);
            }}
            onScrub={(t) => {
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setPlayhead(t);
              if (
                modifyContext?.kind === 'viseme' &&
                !modifyContext.chipId &&
                sceneState.items.some(
                  (it) => (it.speechClips && it.speechClips.length > 0) || Boolean(it.dialogueText?.trim())
                )
              ) {
                const targetId = modifyContext.characterId ?? activeCharacter?.id;
                setModifyContext(targetId ? { kind: 'sceneItem', itemId: targetId } : null);
              }
              if (audioScrubEnabled) {
                playStoryAudioScrubGrain(sceneState, t);
              }
            }}
            onToggleLoop={() =>
              updateStoryScene((prev) => ({ ...prev, loop: !prev.loop }), { label: 'Toggle Loop' })
            }
            onChangeFps={(fps: StoryFps) =>
              updateStoryScene((prev) => ({ ...prev, fps }), { label: 'Change FPS' })
            }
            onToggleAutoKey={() =>
              updateStoryScene((prev) => ({ ...prev, autoKey: !prev.autoKey }), {
                label: 'Toggle Auto-Key',
              })
            }
            onChangeDuration={(dur) =>
              updateStoryScene((prev) => ({ ...prev, duration: dur }), {
                label: 'Change Duration',
                coalesceKey: 'story:duration',
              })
            }
            onChangeZoom={(timelineZoom) =>
              updateStoryScene((prev) => ({ ...prev, timelineZoom }), false)
            }
            onUpdateVisibleTracks={(timelineVisibleTracks) =>
              updateStoryScene((prev) => ({ ...prev, timelineVisibleTracks }), false)
            }
            onSelectTimelineTarget={handleSelectTimelineTarget}
            onAddKeyframeForSelected={handleAddKeyframeForSelected}
            onMoveKeyframe={handleMoveKeyframe}
            onToggleHoldKeyframe={handleToggleHoldKeyframe}
            onDuplicateKeyframe={handleDuplicateKeyframe}
            onDeleteKeyframe={handleDeleteKeyframe}
            onUpdateMotionStep={handleUpdateMotionStep}
            onSplitMotionStep={handleSplitMotionStep}
            onDuplicateMotionStep={handleDuplicateMotionStep}
            onDeleteMotionStep={handleDeleteMotionStep}
            onBatchDeleteTimelineTargets={handleBatchDeleteTimelineTargets}
            onPasteTimelineClipboard={handlePasteTimelineClipboard}
            onBatchMoveTimelineTargets={handleBatchMoveTimelineTargets}
            onUpdateSceneItem={handleUpdateSceneItem}
            onDeleteSceneItem={(id) => handleDeleteSceneEntity(id, 'sceneItem')}
            onDuplicateAudioClip={handleDuplicateAudioClip}
            onAddCameraLookCue={handleAddCameraLookCue}
            onSelectActiveCamera={handleSelectActiveCamera}
            cameraPoseDirty={cameraPoseDirty}
            onMoveCameraLookCue={handleMoveCameraLookCue}
            onDeleteCameraLookCue={handleDeleteCameraLookCue}
            onAddBeatAtPlayhead={handleAddBeatAtPlayhead}
            onJumpToBeat={handleJumpToBeat}
            onMoveBeat={handleMoveBeat}
            onSmoothRecordedPath={() => {
              const target =
                selectedIds
                  .map((id) => sceneState.items.find((i) => i.id === id))
                  .find((i) => i && i.kind !== 'audio') ?? activeCharacter;
              if (target) {
                handleSmoothItemPath(target.id, sceneState.smoothPathStrength ?? 0.35);
              }
            }}
            onUpdateLayerKeyframes={handleUpdateLayerKeyframes}
            audioScrubEnabled={audioScrubEnabled}
            onToggleAudioScrub={() => {
              setAudioScrubEnabled((prev) => {
                if (prev) stopAudioScrubGrain();
                return !prev;
              });
            }}
            onMoveSpeechClip={handleMoveSpeechClip}
            onDeleteSpeechClip={handleDeleteSpeechClip}
            onUpdateSpeechClipWords={handleUpdateSpeechClipWords}
            onGenerateSpeechClipReactions={handleGenerateSpeechClipReactions}
            onSelectTimelinePhoneme={handleSelectTimelinePhoneme}
          />
          </MaybeMobileTimelineDock>
        )}

        {/* Floating Fullscreen Play Show Controls */}
        {isPreviewMode && (
          <div
            className={
              isPhone
                ? 'pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] flex items-center justify-between'
                : 'pointer-events-none fixed inset-x-0 top-3 z-[60] px-4 flex items-center justify-between'
            }
          >
            <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-[#0B1710]/85 border-2 border-[#365B43] backdrop-blur-sm flex items-center gap-2 text-xs font-mono font-bold text-[#F3C454] shadow-lg">
              <button
                type="button"
                onClick={() => {
                  if (!isPlaying && playhead >= 0.99) setPlayhead(0);
                  setIsPlaying((p) => !p);
                }}
                className="p-1 rounded-lg bg-[#2BB673] text-[#09150E] hover:bg-[#34D085]"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              </button>
              <span>
                {formatFrameTimecode(playhead, sceneState.duration, sceneState.fps ?? 30)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleTogglePreviewMode}
              className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-[#F3C454] text-[#171C18] border-2 border-[#171C18] text-xs font-black uppercase tracking-wide inline-flex items-center gap-1.5 shadow-xl hover:bg-[#F7D37A]"
            >
              <X size={13} strokeWidth={2.8} />
              <span>Edit (Esc)</span>
            </button>
          </div>
        )}

        {/* Core Performance Motion Chart Loader Modal */}
        {showMotionChartModal && (
          <div
            className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-3 sm:p-4"
            onClick={() => setShowMotionChartModal(false)}
          >
            <div
              className="w-full max-w-6xl h-[86dvh] rounded-2xl bg-white dark:bg-[#171A23] border border-slate-200 dark:border-white/[0.1] shadow-2xl p-5 flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-end -mb-1 shrink-0">
                <button
                  type="button"
                  aria-label="Close Core Motion Chart"
                  onClick={() => setShowMotionChartModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <CoreMotionChartLoader
                  store={store}
                  onCloseHost={() => setShowMotionChartModal(false)}
                  onOpenFullVisualBrowser={() => {
                    setShowMotionChartModal(false);
                    setShowFullMotionBrowser(true);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Full-Page Bird's-Eye Visual Motion Library & Sorter */}
        {showFullMotionBrowser && (
          <MotionBrowserPanel
            projectName={currentProject?.name ?? 'Story'}
            customLibrary={currentProject?.customMotionLibrary ?? []}
            savedSequences={currentProject?.motionSequences ?? []}
            builtInChains={[]}
            builtInPresetsOverride={nativeStoryLibrary}
            activePresetId={
              modifyContext?.kind === 'asset' && modifyContext.asset.kind === 'animation'
                ? modifyContext.asset.preset.id
                : null
            }
            activeSlot={activeCharacter?.animSlot ?? 'idle'}
            assignLabel={activeStoryboardShot ? 'Use on Shot' : 'Add to Timeline'}
            chainLabel="Timeline"
            importLabel="Bulk Import / Chart"
            onPreviewPreset={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              setModifyContext({
                kind: 'asset',
                asset: {
                  kind: 'animation',
                  id: `anim_${preset.id}`,
                  name: preset.name,
                  subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                  preset,
                  formatBadge: badge,
                  imported: badge !== 'NATIVE',
                },
              });
            }}
            onAssignPreset={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              if (activeStoryboardShot) {
                const isNative = badge === 'NATIVE';
                const nativeMotionId = isNative
                  ? STORY_MOTION_PRESETS.find((m) => m.slot === preset.slot)?.id
                  : undefined;
                const dur = Math.min(
                  12,
                  Math.max(0.5, Number((preset.duration || 2.0).toFixed(2)))
                );
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) => {
                        if (s.id !== activeStoryboardShot.id) return s;
                        const baseActions =
                          s.actions && s.actions.length > 0
                            ? s.actions
                            : [
                                {
                                  id: `cap_${uid()}`,
                                  motionPresetId: s.motionPresetId,
                                  durationSec: s.durationSec,
                                  speed: s.motionSpeed,
                                  walkDirection: s.walkDirection ?? 'forward',
                                  walkStyle: s.walkStyle ?? 'casual',
                                  autoSyncWalkPace: s.autoSyncWalkPace !== false,
                                },
                              ];
                        const nextActions = baseActions.map((a, idx) =>
                          idx === 0
                            ? {
                                ...a,
                                ...(nativeMotionId ? { motionPresetId: nativeMotionId } : {}),
                                customMotionPresetId: isNative ? undefined : preset.id,
                                durationSec: dur,
                              }
                            : a
                        );
                        return {
                          ...s,
                          ...(nativeMotionId ? { motionPresetId: nativeMotionId } : {}),
                          customMotionPresetId: isNative ? undefined : preset.id,
                          actions: nextActions,
                        };
                      }),
                    },
                  };
                });
              } else {
                handleAddAssetToScene({
                  kind: 'animation',
                  id: `anim_${preset.id}`,
                  name: preset.name,
                  subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                  preset,
                  formatBadge: badge,
                  imported: badge !== 'NATIVE',
                });
              }
            }}
            onAddPresetToChain={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              handleAddAssetToScene({
                kind: 'animation',
                id: `anim_${preset.id}`,
                name: preset.name,
                subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                preset,
                formatBadge: badge,
                imported: badge !== 'NATIVE',
              });
            }}
            onDeletePreset={(presetId) => {
              void store.deleteUniversalMotionPreset(
                presetId,
                activeCharacter?.actorTarget ?? {
                  kind: 'standardHumanoid',
                  category: 'hero',
                  label: 'Standard Humanoid',
                }
              );
            }}
            onUpdatePresetMeta={(presetId, patch) => {
              store.updateMotionPresetMeta(presetId, patch);
            }}
            onAiSortAll={async () => {
              const lib = currentProject?.customMotionLibrary ?? [];
              if (lib.length === 0) return;
              const { presets } = await sortMotionLibraryWithAi(lib);
              const normalized = presets.map((p) => {
                const cc = inferUnifiedCoreCategory(p);
                return {
                  ...p,
                  coreCategory: cc,
                  category: mapCoreCategoryToLegacyCategory(cc),
                };
              });
              store.importMotionPresetsBulk(normalized);
            }}
            onOpenBulkImport={() => {
              setShowFullMotionBrowser(false);
              setShowMotionChartModal(true);
            }}
            onImportMotionPack={(presets, sequences) => {
              store.importMotionPresetsBulk(presets, sequences);
            }}
            onLoadSequence={() => {}}
            onDeleteSequence={(seqId) => store.deleteMotionSequence(seqId)}
            onClose={() => setShowFullMotionBrowser(false)}
          />
        )}
      </div>
    </div>
    </StoryToolHelpProvider>
  );
};

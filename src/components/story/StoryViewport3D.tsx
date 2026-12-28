import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Camera,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Ghost,
  Hand,
  Lightbulb,
  LightbulbOff,
  Lock,
  Magnet,
  MoreHorizontal,
  Move,
  Pause,
  Pin,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  Square,
  Sun,
  Unlock,
  X,
} from 'lucide-react';
import type { SavedPosePreset } from '../../types/maker';
import { StoryViewportPoseControls } from './StoryViewportPoseControls';
import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { attachCursorMagnify } from '../../three/cursorMagnify';
import {
  applyAtmosphere,
  buildIslandMesh,
  createMakerRenderer,
  detectSoftwareGl,
  disposeObject3D,
  ensureSkyDome,
  initMakerRenderer,
  setupSceneEnvironment,
  syncSkyDomeToCamera,
  updateSkyClouds,
  type IslandSceneHandles,
} from '../../three/islandScene';
import type { ComputedAtmosphere, WorldMapRenderContext } from '../../three/island/types';
import {
  PostProcessingPipeline,
  type CinemaOpticsRenderConfig,
  type VolumetricFogRenderConfig,
} from '../../three/rendering/postProcessingPipeline';
import { GpuComputeWeatherSystem } from '../../three/rendering/webgpuComputeSystems';
import { StoryCinemaEnvironmentRig } from '../../three/story/storyCinemaEnvironment';
import { StoryCanopyGoboRig } from '../../three/story/storyCanopyGobo';
import { VolumetricAtmosphereSystem } from '../../three/world/volumetricAtmosphereSystem';
import { FxEmitterRuntime } from '../../three/rendering/fxEmitterRuntime';
import {
  getCachedAssetSync,
  instantiateCustomModel,
  loadCustomAssetToCache,
} from '../../three/rendering/gltfAssetManager';
import {
  getRendererMaxTextureArrayLayers,
  isWebGPUFallbackAdapter,
  sanitizeObjectMorphTargets,
} from '../../three/rendering/webglUtils';
import {
  instantiateStudioActor,
  resolveStudioCustomAnimationsAndDefaults,
  type StudioActorRuntime,
} from '../../three/animation/universalMotionAdapter';
import { applySculptDataToObject } from '../../three/sculpt/sculptEngine';
import { applyVertexPaintStrokesToObject } from '../../three/rendering/vertexPainter';
import {
  DEFAULT_FACE,
  getPhoneme,
  MOOD_PRESETS,
  NEUTRAL_MOUTH,
  type MouthShape,
  type VoiceOverrideFrame,
} from '../../three/animation/voiceDirector';
import {
  applyJawCalibrationToFaceParams,
  applyJawCalibrationToMouthShape,
  hasJawCalibration,
  resolveJawCalibration,
} from '../../three/animation/jawCalibration';
import { buildEntityMesh } from '../../three/proceduralModels';
import { getEntitySpawnGroundY, levelBoardToWorld } from '../../utils/terrain';
import { buildSitBlendPuppetPose } from './storyStoryboardCompiler';
import { resolveSharedPropAnchor } from './storyPropAnchor';
import { getWalkGaitPresetById, normalizeWalkGait } from './storyWalkGait';
import {
  resolvePlantedWorldY,
  resolveReturnedStoryCameraPose,
  sampleStoryWorldGroundY,
  type StoryWorldBridgeCamera,
} from './storyTerrainGround';
import {
  DEFAULT_STAGE_SENSE_CONFIG,
  scanStageSenseTargets,
  type StageSenseScannedTarget,
} from './storyStageSense';
import { StoryStageSenseVisuals } from './storyStageSenseVisuals';
import { computeTerrainFootIkPose } from './storyTerrainFootIk';
import {
  resolveAnchorBoneBinding,
  SpringBoneRuntime,
  type AnchorBoneBinding,
} from './springBones/SpringBoneManager';
import { SpringBoneDrawer } from './springBones/SpringBoneDrawer';
import {
  SpringBoneOverlayManager,
  type SpringJointHandleMeta,
  type SpringOverlayChainEntry,
} from './springBones/SpringBoneOverlay';
import {
  createDefaultLivingLife,
  type BonePoseAngles,
  type CustomAssetMeta,
  type CustomMotionPreset,
  type GameLevel,
  type GameProject,
  type MotionImportCalibration,
  type MotionLibraryCategory,
  type MotionMixConfig,
  type RigBoneRole,
  type StoryCameraItem,
  type StoryFaceHeadPose,
  type StoryLightItem,
  type StoryLimbPinId,
  type StoryLightShaft,
  type StoryMaterialFinish,
  type StoryPbrChannelGrade,
  type StoryPbrChannelId,
  type StoryPbrChannelPreview,
  type StoryPbrMaterialSlot,
  type StoryPinClickMode,
  type StoryPinPathPlan,
  type StoryPuppetJointPose,
  type StoryPuppetPartId,
  type StoryRenderStyle,
  type StorySceneItem,
  type StorySceneState,
  type StoryStoryboardShot,
  type StoryTransformTool,
  type StoryViewAngle,
  type StoryViewportStats,
} from '../../types/maker';
import type { StoryAnimPreviewState } from './rightPanel/StoryAnimationImportInspector';
import type { StoryMixPreviewState } from './rightPanel/StoryMotionMixerPanel';
import {
  applyCharacterLipSyncProfile,
  buildCharacterPhonemeLibrary,
  buildDialoguePerformanceTrack,
  clampNum,
  computeStoryFrameRect,
  DEFAULT_HAND_POSE,
  EMPTY_PUPPET_JOINT_POSE,
  estimateDialogueDurationSec,
  evaluateDialoguePerformanceAtSec,
  evaluateItemAttachmentAtTime,
  evaluateSpeechClipsAtSec,
  hasActiveCinemaPostEffects,
  makeStoryPreviewLevelEntity,
  resolveStoryCinemaSettings,
  resolveStoryFrameAspect,
  STORY_ATTACH_JOINTS,
  STORY_BACKDROPS,
  STORY_EXPRESSION_PRESETS,
  STORY_MOTION_PRESETS,
  STORY_PUPPET_PARTS,
  STORY_SKY_MOOD_PRESETS,
  STORY_VISEME_CHART,
  type StoryAssetPreviewTarget,
  type StoryCameraFramingPreset,
  type StoryDialoguePerformanceTrack,
} from './storyHelpers';
import {
  computeMotionChainYawCarryDeg,
  evaluateLayeredCharacterMotionAndFace,
  evaluateLayeredItemTransform,
  evaluateLimbPinsAtTime,
  getActiveTargetLayer,
} from './storyLayerCurveHelpers';
import { computeMotionChainSeamAlignment } from './storyMotionSeamAlign';
import {
  computeAutoTravelOffsetAtTime,
  computeFootLockedStepMetrics,
  hasExplicitHorizontalKeyframeMotionInSpan,
  isLocomotionSlot,
} from './storyWalkGait';
import type { HeadPuppetSettings } from './rightPanel/StoryRightFaceStudio';
import {
  StoryLiveFaceCamOverlay,
  type RecordedLiveFaceFrame,
  type RecordedLiveFaceVoice,
} from './StoryLiveFaceCamOverlay';
import { SplitCompareOverlay } from '../ui/SplitCompareOverlay';
import type {
  LiveFaceCalibrationProfile,
  LiveFaceCaptureFrame,
  LiveFaceRigTuning,
} from '../../three/facialRig/gnmFaceTracker';
import {
  applyStoryCharacterCinemaPhysicalProps,
  syncStoryCharacterIsolatedLights,
  syncStoryCinemaMaterialUniforms,
  upgradeStoryCharacterCinemaMaterials,
  type StoryIsolatedLightInput,
} from '../../three/story/storyCinemaMaterials';
import {
  resolveStoryLightShaftEndpoints,
  StoryCustomShaftRig,
  StoryVolumetricLightRig,
  type ShaftHandlePart,
} from '../../three/story/storyVolumetricLight';
import type { StoryShaftDrawState } from './rightPanel/StoryLightShaftSection';
import {
  computeStoryExportDimensions,
  type StoryRenderExportSettings,
  type StoryStillPreviewResult,
} from '../../three/story/storyCinemaExport';
import { solveHumanLookAtChain } from '../../three/story/storyLookAtSolver';
import {
  computePinPathPlanPreview,
  computeStepOverPreviewFootprints,
  DEFAULT_CHARACTER_PIN_METRICS,
  normalizeSignedDeg,
  resolvePinAnchorLocals,
  type CharacterPinMetrics,
  type TargetPropBounds,
} from './storyPinPathPlanner';
import {
  cameraHasTimelineCues,
  evaluateCameraCueStateAtTime,
} from './storyCameraTimeline';
import {
  applyGroundedWalkFootLock,
  applyLiveFullBodyAssist,
  applyPathWalkFootLock,
  applyPickUpReachIK,
  applyStepOverStanceFootLock,
  captureRagdollToPuppetPose,
  chooseStepOverLeadSide,
  computeIntentCoupledDragPatch,
  createCharacterPhysicsState,
  evaluatePathWalkFootLockTargets,
  evaluateStepOverFootTargets,
  evaluateWalkFootLockTargets,
  FULL_BODY_LIMB_CHAINS,
  LIMB_PIN_LABELS,
  measureWorldLimbChainLength,
  puppetPartToLimbPin,
  type CharacterPhysicsState,
} from '../../three/story/storyFullBodyIK';
import {
  createPoseAssistVisualRig,
  updateGhostSilhouetteFromKeyframe,
  updateMotionArcFromKeyframes,
  type PoseAssistVisualRig,
} from '../../three/story/storyPoseAssistVisuals';
import {
  computeMarionetteFullBodyReachPatch,
  createMarionetteOverlayRig,
  detectPreferredMirrorSourceSide,
  MARIONETTE_DOT_DEFS,
  pickClosestFacialPinScreenSpace,
  pickClosestMarionetteDotScreenSpace,
  syncFacialPinOverlay,
  syncMarionetteOverlayRig,
  syncSmartSnapPreview,
  updateMarionetteJointTrail,
  type MarionetteOnionMode,
  type MarionetteOverlayRig,
  type StoryMirrorSideScope,
} from '../../three/story/storyMarionetteRig';
import {
  CONTACT_ANCHOR_BY_ID,
  SMART_SNAP_GROUP_COLORS,
  blendHandPose,
  blendJointEulerDeg,
  captureCustomSmartSnapJoin,
  clampPuppetSkeletonAboveFloor,
  computeAdaptiveArmPoleChar,
  computeAdaptiveLegPoleChar,
  computeSmartSnapCounterbalancePatch,
  evaluateLyingShoulderRoll,
  evaluateLyingSitUpContinuum,
  evaluatePostureContinuum,
  evaluateSmartSnapDrag,
  getCustomJoinKey,
  isPuppetPoseSeatedOrReclined,
  lookupCustomJoinWithMirrorFallback,
  mergePuppetPosePatches,
  normalizeAnchorOffsetVec,
  normalizeSmartSnapSettings,
  resolveContactAnchorWorld,
  resolveCustomJoinWorldTarget,
  resolveCustomJoinWristWorldTarget,
  resolveHandPalmCenterWorld,
  resolveHeadCenterWorld,
  resolveNearestPropSurfaceAnchor,
  solveExactTwoBoneCharSpaceAngles,
} from '../../three/story/storySmartSnap';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryCustomSmartSnapJoin,
  StoryHandPose,
  StoryOrthoViewLockMode,
  StoryPostureStage,
} from '../../types/story';
import {
  BODY_MAP_ZONE_BY_ID,
  collectCharacterSkinMeshes,
  raycastScreenPointToCharacterMesh,
  raycastSnapAnchorToCharacterMesh,
  resolveEffectiveCharacterBodyMap,
  type RaycastSnapPinResult,
} from '../../three/story/storyBodyMap';
import {
  applyLiveCharacterBodyCollision,
  createBodyCollisionVisualRig,
  normalizeBodyCollision,
  normalizePropCollider,
  resolvePropColliderWorld,
  updateCharacterCapsuleVisuals,
  updatePropColliderVisual,
  type BodyCollisionVisualRig,
  type ResolvedPropCollider,
} from '../../three/story/storyBodyCollision';
import { sampleMotionPresetToPose } from '../../three/animation/proceduralRigAnimator';
import { evaluateActionDesignerFrame } from './storyActionDesigner';
import {
  composeGestureFrameOverWalkBase,
  evaluateGestureDesignerFrame,
  resolveGestureBodyZones,
  resolveGestureTrimRange,
} from './storyGestureDesigner';
import {
  buildAnchorOffsetsSignature,
  captureGestureRigPinSnapshot,
  type GestureRigPinSnapshot,
} from '../../three/story/storyGesturePinSolver';
import {
  createDesignerStageVisualRig,
  type DesignerStageVisualRig,
} from '../../three/story/storyDesignerStageVisuals';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from './storyDesignerPreview';
import { useStoryToolHelp } from './StoryToolHelpContext';

export interface StoryViewportActions {
  snapViewAngle: (angle: StoryViewAngle) => void;
  focusSelected: () => void;
  focusTarget: (targetId: string) => void;
  focusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  frameCameraPreset: (preset: StoryCameraFramingPreset, fov?: number) => void;
  setActiveFov: (fov: number) => void;
  zoomBy: (factor: number) => void;
  getCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  } | null;
  getStudioCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  } | null;
  resetStudioCamera: () => void;
  clearCameraPoseOverride: () => void;
  measureItemBounds: (itemId: string) => {
    min: [number, number, number];
    max: [number, number, number];
    center: [number, number, number];
    size: [number, number, number];
  } | null;
  getItemWorldTransform: (itemId: string) => {
    position: [number, number, number];
    rotationDeg: [number, number, number];
    scale: [number, number, number];
    forwardXZ: [number, number];
  } | null;
  inspectItemPbrChannels: (itemId: string) => StoryPbrChannelPreview[];
  inspectItemPbrMaterials: (itemId: string) => StoryPbrMaterialSlot[];
  getSurfaceHeightBelow: (
    x: number,
    z: number,
    startY?: number,
    excludeItemId?: string
  ) => number;
  measureCharacterPinMetrics: (charId: string) => CharacterPinMetrics;
  getCharacterLimbWorldPos: (
    charId: string,
    pinId: StoryLimbPinId
  ) => [number, number, number] | null;
  captureCharacterRagdollPose: (
    charId: string
  ) => Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null;
  solveSmartSnapJoinPose: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      allowMirrorFallback?: boolean;
      actingDelta?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
  ) => {
    puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
    handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
    usedCustomJoin: boolean;
  } | null;
  joinSmartSnapAnchor: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
  ) => boolean;
  captureCustomSmartSnapJoin: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
  ) => StoryCustomSmartSnapJoin[];
  snapBodyMapPinToMesh: (
    charId: string,
    anchorId: StoryContactAnchorId
  ) => RaycastSnapPinResult | null;
  snapBodyMapZoneToMesh: (
    charId: string,
    zoneId: StoryBodyMapZoneId
  ) => Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>>;
  computeAutoGroundOffsetY: (
    charId: string,
    preset: CustomMotionPreset,
    cal?: MotionImportCalibration | null
  ) => number | null;
  bakeMixedMotionPreset: (
    charId: string,
    mixConfig: MotionMixConfig,
    opts: { id: string; name: string; category: MotionLibraryCategory; loop: boolean }
  ) => CustomMotionPreset | null;
  captureThumbnail: () => string | null;
  renderCinemaStill: (
    settings: StoryRenderExportSettings,
    playheadNorm: number,
  ) => Promise<StoryStillPreviewResult | null>;
  beginOfflineRenderSession: (settings: StoryRenderExportSettings) => {
    width: number;
    height: number;
    internalWidth: number;
    internalHeight: number;
    clampedByGpu: boolean;
    renderFrame: (options: {
      playheadNorm: number;
      targetCanvas: HTMLCanvasElement;
      durationSec: number;
      dtSec: number;
      samples?: number;
      shutterSpanNorm?: number;
      warmupFrames?: number;
      allowCameraBreath?: boolean;
    }) => Promise<void>;
    dispose: () => void;
  } | null;
  rescanStageSense: () => StageSenseScannedTarget[];
}

interface StoryViewport3DProps {
  project: GameProject | null;
  currentLevel: GameLevel | null;
  customAssets: CustomAssetMeta[];
  sceneState: StorySceneState;
  syncNonce?: number;
  selectedIds: string[];
  transformTool: StoryTransformTool;
  panMode: boolean;
  viewLocked?: boolean;
  isPlaying: boolean;
  isPreviewMode?: boolean;
  isAnimateMode?: boolean;
  playhead: number;
  speakingTargetId: string | null;
  speakingMouth: Partial<MouthShape> | null;
  speakingMeta?: {
    energy: number;
    headPitchMod: number;
    headYawMod: number;
    headRollMod: number;
    browRaiseMod: number;
  } | null;
  draggingAssetRef: React.MutableRefObject<StoryAssetPreviewTarget | null>;
  viewportActionsRef: React.MutableRefObject<StoryViewportActions | null>;
  initialCameraPose?: StoryWorldBridgeCamera | null;
  onConsumeInitialCameraPose?: () => void;
  onCameraPoseChange?: (pose: StoryWorldBridgeCamera) => void;
  onSelectIds: (ids: string[]) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onUpdateLight: (id: string, patch: Partial<StoryLightItem>) => void;
  onUpdateLightShaft?: (id: string, patch: Partial<StoryLightShaft>) => void;
  onUpdateCamera: (id: string, patch: Partial<StoryCameraItem>) => void;
  onUpdateStudioCamera?: (pose: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  }) => void;
  onCameraPoseDirtyChange?: (dirty: boolean) => void;
  onUserOrbitStart?: () => void;
  onStatsChange?: (stats: StoryViewportStats) => void;
  viewportStats?: StoryViewportStats;
  selectedCharacterName?: string;
  selectedPuppetPart?: StoryPuppetPartId | null;
  onSelectPuppetPart?: (part: StoryPuppetPartId | null, itemId?: string) => void;
  onUpdatePuppetJoint?: (
    charId: string,
    partId: StoryPuppetPartId,
    pose: Partial<StoryPuppetJointPose>,
    mirrorOpposite?: boolean
  ) => void;
  onBatchUpdatePuppetJoints?: (
    charId: string,
    updates: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>,
    mirrorOpposite?: boolean,
    ignoreSymmetry?: boolean
  ) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    posePatch: Partial<StoryHandPose>,
    mirrorToOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  onSetLimbPinsBatch?: (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => void;
  onSwapPlantedFoot?: (charId: string) => void;
  onKeyLimbPins?: (charId: string) => void;
  onUnpinAllLimbs?: (charId: string) => void;
  onCaptureRagdollPose?: (charId: string) => void;
  marionetteMode?: boolean;
  onToggleMarionetteMode?: () => void;
  smartSnapPinAdjustActive?: boolean;
  smartSnapPinZone?: StoryBodyMapZoneId | 'all';
  smartSnapPinMirrorPaired?: boolean;
  smartSnapPinPalmPreview?: boolean;
  smartSnapPinSurfaceConform?: boolean;
  orthoLockMode?: StoryOrthoViewLockMode;
  onChangeOrthoLockMode?: (mode: StoryOrthoViewLockMode) => void;
  onSelectSmartSnapAnchor?: (charId: string, anchorId: StoryContactAnchorId) => void;
  onUpdateSmartSnapAnchorOffset?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    offset: [number, number, number] | null,
    mirrorPaired?: boolean,
    normal?: [number, number, number] | null
  ) => void;
  marionetteFullBodyReach?: boolean;
  onToggleMarionetteFullBodyReach?: () => void;
  marionetteOnionMode?: MarionetteOnionMode;
  onCycleMarionetteOnionMode?: () => void;
  marionetteShowTrail?: boolean;
  onToggleMarionetteShowTrail?: () => void;
  onMirrorFullPuppetPose?: (charId: string) => void;
  onCopyPuppetPoseSide?: (
    charId: string,
    fromSide: 'left' | 'right',
    scope?: StoryMirrorSideScope
  ) => void;
  onSmoothPuppetKeyframes?: (charId: string) => void;
  activeCharacterSavedPoseCount?: number;
  onSaveCharacterPose?: (charId: string, name: string) => SavedPosePreset | null;
  onResetCharacterPose?: (charId: string) => void;
  onOpenPosesInAssets?: () => void;
  onDropAssetAt: (asset: StoryAssetPreviewTarget, position: [number, number, number]) => void;
  onCollisionTriggered?: (sourceItemId: string, ruleId: string) => void;
  activePinCharId?: string | null;
  pinClickMode?: StoryPinClickMode;
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onUpdatePinPathPlan?: (charId: string, patch: Partial<StoryPinPathPlan>) => void;
  onFinishPinClickMode?: () => void;
  headPuppet?: HeadPuppetSettings;
  headPuppetCharId?: string | null;
  onHeadPuppetViewportClick?: (action: 'start' | 'stop') => void;
  previewStoryboardShot?: StoryStoryboardShot | null;
  isPreviewingStoryboardShot?: boolean;
  previewShotProgress?: number;
  previewCompiledScene?: StorySceneState | null;
  previewShotStartNorm?: number;
  previewShotEndNorm?: number;
  springBoneDrawMode?: boolean;
  springBoneDrawSegments?: number;
  selectedSpringChainId?: string | null;
  selectedSpringJointIndex?: number | null;
  springResetNonce?: number;
  onCreateSpringBoneChain?: (
    charId: string,
    jointsLocal: [number, number, number][],
    anchorBinding?: AnchorBoneBinding
  ) => void;
  onSelectSpringBoneChain?: (charId: string, chainId: string) => void;
  onSelectSpringBoneJoint?: (jointIndex: number | null) => void;
  onUpdateSpringBoneJoint?: (
    charId: string,
    chainId: string,
    jointIndex: number,
    nextLocalPos: [number, number, number],
    anchorBinding?: AnchorBoneBinding
  ) => void;
  onCancelSpringBoneDrawMode?: () => void;
  shaftDrawState?: StoryShaftDrawState | null;
  onPickShaftDrawPoint?: (point: [number, number, number]) => void;
  onCancelShaftDraw?: () => void;
  shaftHandleMode?: ShaftHandlePart;
  onChangeShaftHandleMode?: (mode: ShaftHandlePart) => void;
  onChangeTransformTool?: (tool: StoryTransformTool) => void;
  onToggleSoloLight?: (lightId: string) => void;
  onToggleLightIcons?: () => void;
  onCommitHeadPuppetFrames?: (
    charId: string,
    frames: { time: number; faceHeadPose: StoryFaceHeadPose }[]
  ) => void;
  liveFaceCamOpen?: boolean;
  liveFaceCharId?: string | null;
  liveFaceCharName?: string;
  liveFacePlayheadRef?: React.MutableRefObject<number>;
  liveFaceCaptureRef?: React.MutableRefObject<LiveFaceCaptureFrame | null>;
  previewTeethOpenCharId?: string | null;
  previewVisemeTarget?: { characterId?: string; visemeId: string } | null;
  jawCalibrationPreview?: { characterId: string; rawJaw: number } | null;
  liveFaceTuning?: LiveFaceRigTuning;
  liveFaceCalibration?: LiveFaceCalibrationProfile | null;
  liveFaceRecenterNonce?: number;
  onZeroLiveFaceNeutral?: (baselines: Record<string, number>) => void;
  onToggleLiveFaceLowLight?: () => void;
  onSetLiveFaceIsPlaying?: (playing: boolean) => void;
  onCommitLiveFaceFrames?: (
    charId: string,
    frames: RecordedLiveFaceFrame[],
    voiceRecording?: RecordedLiveFaceVoice
  ) => void;
  onCloseLiveFaceCam?: () => void;
  liveFaceReviewTake?: {
    charName: string;
    hasVoice: boolean;
    frameCount: number;
  } | null;
  onPlayLiveFaceReviewTake?: () => void;
  onRetakeLiveFaceTake?: () => void;
  onDismissLiveFaceReviewTake?: () => void;
  storyAnimPreview?: StoryAnimPreviewState | null;
  storyMixPreview?: StoryMixPreviewState | null;
  designerPreview?: StoryDesignerPreviewConfig | null;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  onToggleDesignerSoloStage?: () => void;
  onExitDesignerPreview?: () => void;
  selectedStageSenseTargetId?: string | null;
  onSelectStageSenseTarget?: (targetId: string) => void;
  onStageSenseTargetsChange?: (targets: StageSenseScannedTarget[]) => void;
  isPhoneViewport?: boolean;
  mobileForcePortraitFrame?: boolean;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _groundHit = new THREE.Vector3();
const _arcDir = new THREE.Vector3();
const _goalDir = new THREE.Vector3();
const _orbitAxis = new THREE.Vector3();
const _orbitQuat = new THREE.Quaternion();
const _traverseStack: THREE.Object3D[] = [];
const _box = new THREE.Box3();
const _boxCenter = new THREE.Vector3();
const _boxSize = new THREE.Vector3();
const _shaftStart = new THREE.Vector3();
const _shaftEnd = new THREE.Vector3();
const _shaftDir = new THREE.Vector3();
const _shaftDelta = new THREE.Vector3();
const _shaftRotated = new THREE.Vector3();
const _shaftQuat = new THREE.Quaternion();
const _shaftQuatInv = new THREE.Quaternion();
const _shaftUpAxis = new THREE.Vector3(0, 1, 0);
const _camTargetVec = new THREE.Vector3();
const _liveCamPosVec = new THREE.Vector3();
const _camHeadWorldPos = new THREE.Vector3();
const _footLWorld = new THREE.Vector3();
const _handLFocusWorld = new THREE.Vector3();
const _handRFocusWorld = new THREE.Vector3();
const _handFocusForeWorld = new THREE.Vector3();
const _handFocusTarget = new THREE.Vector3();
const _handFocusDir = new THREE.Vector3();
const _handFocusRight = new THREE.Vector3();
const _handFocusFwd = new THREE.Vector3();
const _handFocusQuat = new THREE.Quaternion();
const _handFocusScale = new THREE.Vector3();
const _footRWorld = new THREE.Vector3();
const _charForward = new THREE.Vector3();
const _terrainIkEuler = new THREE.Euler();
const _terrainIkQuat = new THREE.Quaternion();

const TEXTURE_MATERIAL_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'transmissionMap',
  'thicknessMap',
] as const;

function countMeshTriangles(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  if (!geo) return 0;
  const baseTris = geo.index
    ? Math.floor(geo.index.count / 3)
    : geo.attributes?.position
    ? Math.floor(geo.attributes.position.count / 3)
    : 0;
  const instCount = (mesh as THREE.InstancedMesh).isInstancedMesh
    ? Math.max(0, (mesh as THREE.InstancedMesh).count)
    : 1;
  return baseTris * instCount;
}

function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  _traverseStack.length = 0;
  _traverseStack.push(root);
  while (_traverseStack.length > 0) {
    const obj = _traverseStack.pop()!;
    if (!obj.visible) continue;
    if ((obj as THREE.Mesh).isMesh) {
      tris += countMeshTriangles(obj as THREE.Mesh);
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      _traverseStack.push(children[i]);
    }
  }
  return tris;
}

function estimateTextureBytes(tex: THREE.Texture, seen: Set<THREE.Texture>): number {
  if (!tex || seen.has(tex)) return 0;
  seen.add(tex);
  const img = (tex as unknown as { image?: unknown; source?: { data?: unknown } }).image ??
    (tex as unknown as { source?: { data?: unknown } }).source?.data;
  let w = 256;
  let h = 256;
  if (Array.isArray(img) && img[0] && typeof (img[0] as { width?: number }).width === 'number') {
    w = (img[0] as { width: number }).width || 256;
    h = (img[0] as { height?: number }).height || 256;
  } else if (img && typeof (img as { width?: number }).width === 'number') {
    w = (img as { width: number }).width || 256;
    h = (img as { height?: number }).height || 256;
  }
  const faces = (tex as unknown as { isCubeTexture?: boolean }).isCubeTexture ? 6 : 1;
  const mipFactor = tex.generateMipmaps !== false ? 1.333 : 1;
  return w * h * 4 * mipFactor * faces;
}

function estimateGeometryBytes(geo: THREE.BufferGeometry, seen: Set<THREE.BufferGeometry>): number {
  if (!geo || seen.has(geo)) return 0;
  seen.add(geo);
  let bytes = 0;
  if (geo.index?.array) bytes += geo.index.array.byteLength;
  const attrs = geo.attributes;
  for (const key in attrs) {
    const attr = attrs[key] as THREE.BufferAttribute | undefined;
    if (attr?.array) bytes += attr.array.byteLength;
  }
  const morphAttrs = geo.morphAttributes as Record<
    string,
    (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[] | undefined
  >;
  for (const key in morphAttrs) {
    const list = morphAttrs[key];
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const attr = list[i] as THREE.BufferAttribute | undefined;
        if (attr?.array) bytes += attr.array.byteLength;
      }
    }
  }
  return bytes;
}
const _jointWorldPos = new THREE.Vector3();
const _pickProj = new THREE.Vector3();
const _jointWorldQuat = new THREE.Quaternion();
const _charWorldQuat = new THREE.Quaternion();
const _charWorldQuatInv = new THREE.Quaternion();
const _localPos = new THREE.Vector3();
const _localEuler = new THREE.Euler();
const _localQuat = new THREE.Quaternion();
const _boneResultEuler = new THREE.Euler();
const _boneDeltaPos = new THREE.Vector3();
const _ikTargetChar = new THREE.Vector3();
const _ikBasisFwd = new THREE.Vector3();
const _ikBasisBend = new THREE.Vector3();
const _ikMidChar = new THREE.Vector3();
const _ikDirA = new THREE.Vector3();
const _ikDirB = new THREE.Vector3();
const _ikQuatStep = new THREE.Quaternion();
const _ikQuatResult = new THREE.Quaternion();
const _ikEulerOut = new THREE.Euler();
const _lookCharInvQuat = new THREE.Quaternion();
const _lookTargetPos = new THREE.Vector3();
const _lookHeadPos = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _hipsParentInvMat4 = new THREE.Matrix4();
const _hipsCharToParentMat4 = new THREE.Matrix4();
const _hipsOffsetOrigin = new THREE.Vector3();
const _hipsOffsetTarget = new THREE.Vector3();
const _nonSittingBaseSlots = new Set([
  'sit',
  'sitIdle',
  'sitObserve',
  'sleep',
  'sitNodOff',
  'knockdown',
  'dying',
  'die',
  'jump',
  'swim',
  'rideHorse',
]);
const _storySunDir = new THREE.Vector3(0.45, 0.72, 0.42);
const _storySunColor = new THREE.Color('#FFF5E0');
const _storyIsoLightsByChar = new Map<string, StoryIsolatedLightInput[]>();
const _storyEmptyIsoLights: readonly StoryIsolatedLightInput[] = [];
const _storyIsoTempColor = new THREE.Color();
const _storyBlackColor = new THREE.Color(0, 0, 0);
const _storyGrassSunScratch = new THREE.DirectionalLight('#FFF5E0', 1.8);
const _storyCullFrustum = new THREE.Frustum();
const _storyCullProjScreen = new THREE.Matrix4();
const _storyCharSphere = new THREE.Sphere(new THREE.Vector3(), 3.5);
const _storyVolFogColor = new THREE.Color('#132B1E');
const _storyVolInscatter = new THREE.Color('#FFE2A8');
const _storyVolFogCfg: VolumetricFogRenderConfig = {
  enabled: false,
  density: 0.9,
  height: 2.2,
  softness: 8.5,
  sharpness: 0.3,
  noise: 0.85,
  patchiness: 0.45,
  speed: 0.7,
  wind: 0.35,
  fogColor: _storyVolFogColor,
  inscatterColor: _storyVolInscatter,
};
const _storyPostCfg: import('../../types/maker').PostProcessingConfig = {
  enabled: true,
  bloomEnabled: false,
  bloomIntensity: 0.35,
  bloomThreshold: 0.78,
  bloomRadius: 0.52,
  lensFlareEnabled: false,
  lensFlareIntensity: 0.25,
  lensFlareGhosts: 0.3,
  lensFlareHalo: 0.3,
  colorGradingEnabled: false,
  colorGradingPreset: 'neutral',
  exposure: 1.0,
  contrast: 0.0,
  saturation: 0.0,
  temperature: 0.0,
  tint: 0.0,
  highlightsWarmth: 0.0,
  shadowsCoolness: 0.0,
  vignetteEnabled: false,
  vignette: 0.2,
  vignetteSoftness: 0.58,
  ssrEnabled: false,
  ssrIntensity: 0.5,
  ssrMaxRoughness: 0.55,
  toneMapping: 'aces',
  gtaoEnabled: false,
  gtaoIntensity: 0.5,
  gtaoRadius: 0.7,
  godRaysEnabled: false,
  godRaysIntensity: 0.72,
  volumetricFogEnabled: false,
  volumetricFogDensity: 0.8,
  volumetricFogHeight: 2.2,
  volumetricFogSoftness: 8.5,
  volumetricFogSharpness: 0.3,
  volumetricFogNoise: 0.85,
  volumetricFogPatchiness: 0.45,
  volumetricFogSpeed: 0.7,
  atmosphericDust: 0.65,
  traaEnabled: false,
  upscaleMode: 'off',
  upscaleScale: 1.0,
  sharpenEnabled: false,
  sharpenStrength: 0.0,
  ssgiEnabled: false,
  ssgiIntensity: 0.5,
  ssgiRadius: 4.0,
  contactShadowsEnabled: false,
  contactShadowIntensity: 0.4,
  dofEnabled: false,
  dofFocusDistance: 6.0,
  dofFocalLength: 28.0,
  dofBokehScale: 3.0,
  lutEnabled: false,
  lutIntensity: 0.0,
  chromaticAberrationEnabled: false,
  chromaticAberrationIntensity: 0.0,
};
const _storyRimDir = new THREE.Vector3(-0.6, 0.45, -0.55).normalize();
const _storyBeamCenter = new THREE.Vector3(0, 1.0, 0);
const _storyDepthMistColor = new THREE.Color('#A8C7B8');
const _storyCinemaOptics: CinemaOpticsRenderConfig = {
  halationEnabled: false,
  halationIntensity: 0.45,
  depthMistEnabled: false,
  depthMistDensity: 0.35,
  depthMistColor: _storyDepthMistColor,
  depthMistNearStart: 3.2,
  depthMistFalloff: 1.0,
  filmGrainEnabled: false,
  filmGrainIntensity: 0.06,
};
const _storySkyZenith = new THREE.Color('#091A10');
const _storySkyMid = new THREE.Color('#143020');
const _storySkyHorizon = new THREE.Color('#1E402B');
const _storyCloudCol = new THREE.Color('#DCE8DF');
const _storyWeatherFwd = new THREE.Vector3();
const _storyWeatherFocus = new THREE.Vector3();
const _breathSavedPos = new THREE.Vector3();
const _breathSavedQuat = new THREE.Quaternion();
const _breathEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _breathQuat = new THREE.Quaternion();
const _breathRight = new THREE.Vector3();
const _breathUp = new THREE.Vector3();
const _storyAtmoState: ComputedAtmosphere = {
  zenithColor: new THREE.Color('#163526'),
  midColor: new THREE.Color('#224532'),
  horizonColor: new THREE.Color('#3C5840'),
  fogColor: new THREE.Color('#3C5840'),
  sunColor: new THREE.Color('#FFD396'),
  sunIntensity: 1.8,
  sunPos: new THREE.Vector3(45, 32, 35),
  hemiSky: new THREE.Color('#E3F7E9'),
  hemiGround: new THREE.Color('#0B1E13'),
  hemiIntensity: 0.95,
  nightFactor: 0.0,
  envIntensity: 1.0,
  warmGlow: 0.45,
};
const _storyAtmoStubLevel = {
  biome: 'forest',
  sky: 'clear',
  wind: 0.35,
  volumetricFogSpeed: 0.65,
  godRaysEnabled: true,
  godRaysIntensity: 0.8,
  atmosphericDust: 0.68,
} as unknown as GameLevel;
const _downRayOrigin = new THREE.Vector3();
const _downRayDir = new THREE.Vector3(0, -1, 0);
const _downRaycaster = new THREE.Raycaster();
const _downRayTargets: THREE.Object3D[] = [];
const _storyFocusPos = new THREE.Vector3();

interface LimbIkChainSpec {
  upperPart: StoryPuppetPartId;
  lowerPart: StoryPuppetPartId;
  endPart: StoryPuppetPartId;
  upperRole: RigBoneRole;
  lowerRole: RigBoneRole;
  endRole: RigBoneRole;
  poleChar: [number, number, number];
}

const LIMB_IK_CHAINS: Partial<Record<StoryPuppetPartId, LimbIkChainSpec>> = {
  leftHand: {
    upperPart: 'leftArm',
    lowerPart: 'leftLowerArm',
    endPart: 'leftHand',
    upperRole: 'leftUpperArm',
    lowerRole: 'leftLowerArm',
    endRole: 'leftHand',
    poleChar: [0.25, -0.35, -1],
  },
  leftLowerArm: {
    upperPart: 'leftArm',
    lowerPart: 'leftLowerArm',
    endPart: 'leftHand',
    upperRole: 'leftUpperArm',
    lowerRole: 'leftLowerArm',
    endRole: 'leftHand',
    poleChar: [0.25, -0.35, -1],
  },
  rightHand: {
    upperPart: 'rightArm',
    lowerPart: 'rightLowerArm',
    endPart: 'rightHand',
    upperRole: 'rightUpperArm',
    lowerRole: 'rightLowerArm',
    endRole: 'rightHand',
    poleChar: [-0.25, -0.35, -1],
  },
  rightLowerArm: {
    upperPart: 'rightArm',
    lowerPart: 'rightLowerArm',
    endPart: 'rightHand',
    upperRole: 'rightUpperArm',
    lowerRole: 'rightLowerArm',
    endRole: 'rightHand',
    poleChar: [-0.25, -0.35, -1],
  },
  leftFoot: {
    upperPart: 'leftLeg',
    lowerPart: 'leftLowerLeg',
    endPart: 'leftFoot',
    upperRole: 'leftUpperLeg',
    lowerRole: 'leftLowerLeg',
    endRole: 'leftFoot',
    poleChar: [0.05, 0, 1],
  },
  leftLowerLeg: {
    upperPart: 'leftLeg',
    lowerPart: 'leftLowerLeg',
    endPart: 'leftFoot',
    upperRole: 'leftUpperLeg',
    lowerRole: 'leftLowerLeg',
    endRole: 'leftFoot',
    poleChar: [0.05, 0, 1],
  },
  rightFoot: {
    upperPart: 'rightLeg',
    lowerPart: 'rightLowerLeg',
    endPart: 'rightFoot',
    upperRole: 'rightUpperLeg',
    lowerRole: 'rightLowerLeg',
    endRole: 'rightFoot',
    poleChar: [-0.05, 0, 1],
  },
  rightLowerLeg: {
    upperPart: 'rightLeg',
    lowerPart: 'rightLowerLeg',
    endPart: 'rightFoot',
    upperRole: 'rightUpperLeg',
    lowerRole: 'rightLowerLeg',
    endRole: 'rightFoot',
    poleChar: [-0.05, 0, 1],
  },
};

const AIM_CHILD_ROLES: Partial<Record<StoryPuppetPartId, RigBoneRole>> = {
  leftShoulder: 'leftUpperArm',
  rightShoulder: 'rightUpperArm',
  leftArm: 'leftLowerArm',
  rightArm: 'rightLowerArm',
  leftLeg: 'leftLowerLeg',
  rightLeg: 'rightLowerLeg',
  torso: 'chest',
  chest: 'head',
  neck: 'head',
};

function buildStudioCameraMesh(name: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `StoryCamera_${name}`;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#1A2D22',
    roughness: 0.45,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#F3C454',
    roughness: 0.35,
    metalness: 0.25,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.56), bodyMat);
  group.add(body);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 16), bodyMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0, -0.38);
  group.add(lens);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 20), accentMat);
  ring.position.set(0, 0, -0.49);
  group.add(ring);

  const reelA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16), accentMat);
  reelA.rotation.z = Math.PI / 2;
  reelA.position.set(0, 0.22, -0.06);
  group.add(reelA);

  const reelB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16), accentMat);
  reelB.rotation.z = Math.PI / 2;
  reelB.position.set(0, 0.22, 0.19);
  group.add(reelB);

  const frustumGeo = new THREE.ConeGeometry(0.62, 1.35, 4, 1, true);
  frustumGeo.rotateX(-Math.PI / 2);
  frustumGeo.rotateZ(Math.PI / 4);
  const frustumMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    wireframe: true,
    transparent: true,
    opacity: 0.32,
  });
  const frustum = new THREE.Mesh(frustumGeo, frustumMat);
  frustum.position.set(0, 0, -1.16);
  group.add(frustum);

  return group;
}

function buildLightFixtureMesh(lightDef: StoryLightItem): {
  group: THREE.Group;
  light: THREE.DirectionalLight | THREE.PointLight;
  bulbMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  fixtureVisuals: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = `StoryLight_${lightDef.name}`;
  const fixtureVisuals = new THREE.Group();
  group.add(fixtureVisuals);

  const bulbMat = new THREE.MeshBasicMaterial({ color: lightDef.color });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bulbMat);
  fixtureVisuals.add(bulb);

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 24), ringMat);
  halo.rotation.x = Math.PI / 2;
  fixtureVisuals.add(halo);

  let light: THREE.DirectionalLight | THREE.PointLight;
  if (lightDef.kind === 'directional') {
    const dirLight = new THREE.DirectionalLight(lightDef.color, lightDef.intensity);
    dirLight.castShadow = lightDef.castShadow;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.radius = 1 + lightDef.softness * 5;
    dirLight.target.position.set(lightDef.target[0], lightDef.target[1], lightDef.target[2]);
    dirLight.shadow.camera.left = -16;
    dirLight.shadow.camera.right = 16;
    dirLight.shadow.camera.top = 16;
    dirLight.shadow.camera.bottom = -16;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 90;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.035;
    group.add(dirLight);
    // NOTE: dirLight.target MUST live in world space (added to lightsContainer), not inside group,
    // otherwise moving the light moves its target with it and makes the sun point straight up!
    // Directional ray stem
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8),
      ringMat
    );
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.35;
    fixtureVisuals.add(stem);
    light = dirLight;
  } else {
    const ptLight = new THREE.PointLight(lightDef.color, lightDef.intensity * 3.2, 28, 1.4);
    ptLight.castShadow = lightDef.castShadow;
    ptLight.shadow.radius = 1 + lightDef.softness * 4;
    group.add(ptLight);
    light = ptLight;
  }

  return { group, light, bulbMat, ringMat, fixtureVisuals };
}

const PBR_CHANNEL_DEFS: { id: StoryPbrChannelId; label: string; isColor: boolean }[] = [
  { id: 'map', label: 'Albedo / Color', isColor: true },
  { id: 'normalMap', label: 'Normal Map', isColor: false },
  { id: 'bumpMap', label: 'Bump Map', isColor: false },
  { id: 'roughnessMap', label: 'Matte / Roughness', isColor: false },
  { id: 'metalnessMap', label: 'Metalness', isColor: false },
  { id: 'alphaMap', label: 'Alpha Map', isColor: false },
  { id: 'aoMap', label: 'AO Map', isColor: false },
  { id: 'emissiveMap', label: 'Emissive Map', isColor: true },
];

const gradedTextureCache = new Map<string, THREE.CanvasTexture>();

function drawTextureSourceToCanvas(
  tex: THREE.Texture,
  maxSize = 512,
  filterStr?: string
): HTMLCanvasElement | null {
  const img = tex.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number }
    | undefined;
  if (!img) return null;
  const rawW = (img as { width?: number }).width ?? 0;
  const rawH = (img as { height?: number }).height ?? 0;
  if (rawW <= 0 || rawH <= 0) return null;

  const scale = Math.min(1, maxSize / Math.max(rawW, rawH));
  const w = Math.max(1, Math.round(rawW * scale));
  const h = Math.max(1, Math.round(rawH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (filterStr) ctx.filter = filterStr;

  const dataImg = img as { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number };
  if (dataImg.data && dataImg.width && dataImg.height) {
    const tmp = document.createElement('canvas');
    tmp.width = dataImg.width;
    tmp.height = dataImg.height;
    const tctx = tmp.getContext('2d');
    if (!tctx) return null;
    const clamped = new Uint8ClampedArray(dataImg.data);
    tctx.putImageData(new ImageData(clamped, dataImg.width, dataImg.height), 0, 0);
    ctx.drawImage(tmp, 0, 0, w, h);
  } else {
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  }
  return canvas;
}

function buildFilterString(g: StoryPbrChannelGrade): string {
  const b = Math.max(0.05, 1 + (g.brightness ?? 0));
  const c = Math.max(0.05, 1 + (g.contrast ?? 0));
  const h = g.hueDeg ?? 0;
  const s = Math.max(0, 1 + (g.saturation ?? 0));
  return `brightness(${b.toFixed(3)}) contrast(${c.toFixed(3)}) hue-rotate(${h.toFixed(1)}deg) saturate(${s.toFixed(3)})`;
}

function hasNonZeroGrade(g: StoryPbrChannelGrade | undefined): boolean {
  if (!g) return false;
  return (
    Math.abs(g.brightness ?? 0) > 0.005 ||
    Math.abs(g.contrast ?? 0) > 0.005 ||
    Math.abs(g.hueDeg ?? 0) > 0.5 ||
    Math.abs(g.saturation ?? 0) > 0.005
  );
}

function getOrCreateGradedTexture(
  origTex: THREE.Texture,
  grade: StoryPbrChannelGrade,
  isColor: boolean
): THREE.Texture {
  const sig = `${origTex.uuid}|${(grade.brightness ?? 0).toFixed(2)}|${(
    grade.contrast ?? 0
  ).toFixed(2)}|${(grade.hueDeg ?? 0).toFixed(1)}|${(grade.saturation ?? 0).toFixed(2)}`;
  const cached = gradedTextureCache.get(sig);
  if (cached) return cached;

  const canvas = drawTextureSourceToCanvas(origTex, 512, buildFilterString(grade));
  if (!canvas) return origTex;
  const nextTex = new THREE.CanvasTexture(canvas);
  nextTex.flipY = origTex.flipY;
  nextTex.wrapS = origTex.wrapS;
  nextTex.wrapT = origTex.wrapT;
  nextTex.repeat.copy(origTex.repeat);
  nextTex.offset.copy(origTex.offset);
  nextTex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  nextTex.needsUpdate = true;
  gradedTextureCache.set(sig, nextTex);
  return nextTex;
}

function resolveMaterialSlotKeyAndLabel(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  fallbackIdx: number
): { key: string; label: string } {
  const rawName = (mat.name || mesh.name || `Part_${fallbackIdx}`).trim();
  const cleanLabel = rawName
    .replace(/^Procedural_/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  const key = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `part_${fallbackIdx}`;
  return { key, label: cleanLabel || `Part ${fallbackIdx}` };
}

function buildChannelPreviewsForMaterials(
  mats: THREE.MeshStandardMaterial[]
): StoryPbrChannelPreview[] {
  const firstByChannel: Partial<
    Record<StoryPbrChannelId, { tex: THREE.Texture | null; mat: THREE.MeshStandardMaterial }>
  > = {};
  const fallbackMat = mats[0] ?? null;
  for (const mat of mats) {
    const origMaps = (
      mat.userData.__storyOrig as { maps?: Record<StoryPbrChannelId, THREE.Texture | null> } | undefined
    )?.maps;
    for (const ch of PBR_CHANNEL_DEFS) {
      if (firstByChannel[ch.id]?.tex) continue;
      const tex =
        origMaps?.[ch.id] ??
        ((mat as unknown as Record<string, THREE.Texture | null>)[ch.id] ?? null);
      if (tex) {
        firstByChannel[ch.id] = { tex, mat };
      }
    }
  }
  return PBR_CHANNEL_DEFS.map((ch) => {
    const found = firstByChannel[ch.id];
    const tex = found?.tex ?? null;
    const mat = found?.mat ?? fallbackMat;
    let thumbnailUrl: string | undefined;
    if (tex) {
      const c = drawTextureSourceToCanvas(tex, 96);
      if (c) {
        try {
          thumbnailUrl = c.toDataURL('image/png');
        } catch {
          // ignore cross-origin
        }
      }
    }
    let solidHex: string | undefined;
    let valueLabel: string | undefined;
    if (mat) {
      const origColor = (mat.userData.__storyOrig as { color?: THREE.Color | null } | undefined)?.color;
      const col = origColor ?? mat.color;
      if (ch.id === 'map' && col) solidHex = `#${col.getHexString()}`;
      if (ch.id === 'emissiveMap' && mat.emissive) solidHex = `#${mat.emissive.getHexString()}`;
      if (ch.id === 'roughnessMap' && typeof mat.roughness === 'number') {
        valueLabel = `Rough ${mat.roughness.toFixed(2)}`;
      }
      if (ch.id === 'metalnessMap' && typeof mat.metalness === 'number') {
        valueLabel = `Metal ${mat.metalness.toFixed(2)}`;
      }
      if (ch.id === 'alphaMap' && typeof mat.opacity === 'number') {
        valueLabel = `Alpha ${mat.opacity.toFixed(2)}`;
      }
    }
    return {
      id: ch.id,
      label: ch.label,
      hasTexture: Boolean(tex),
      thumbnailUrl,
      solidHex,
      valueLabel,
    };
  });
}

function applyMaterialLookOverrides(
  root: THREE.Object3D,
  item: StorySceneItem,
  renderStyle: StoryRenderStyle
) {
  const finish: StoryMaterialFinish = item.textureStyle ?? 'default';
  const hasExplicitTint = Boolean(item.styleTint);
  const explicitColor = hasExplicitTint ? new THREE.Color(item.styleTint!) : null;
  const woodColor = new THREE.Color('#B7793F');

  let matAutoIdx = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((rawMat) => {
      const mat = rawMat as THREE.MeshStandardMaterial;
      if (!mat || typeof mat !== 'object') return;
      matAutoIdx += 1;
      if (!mat.userData.__storyMatKey) {
        mat.userData.__storyMatKey = resolveMaterialSlotKeyAndLabel(mat, mesh, matAutoIdx).key;
      }
      const slotKey = mat.userData.__storyMatKey as string;
      if (!mat.userData.__storyOrig) {
        mat.userData.__storyOrig = {
          color: mat.color ? mat.color.clone() : null,
          roughness: typeof mat.roughness === 'number' ? mat.roughness : 0.65,
          metalness: typeof mat.metalness === 'number' ? mat.metalness : 0.08,
          envMapIntensity: typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 1,
          opacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
          transparent: Boolean(mat.transparent),
          normalScale: mat.normalScale ? mat.normalScale.clone() : null,
          bumpScale: typeof mat.bumpScale === 'number' ? mat.bumpScale : 1,
          maps: {
            map: mat.map ?? null,
            normalMap: mat.normalMap ?? null,
            bumpMap: mat.bumpMap ?? null,
            roughnessMap: mat.roughnessMap ?? null,
            metalnessMap: mat.metalnessMap ?? null,
            alphaMap: mat.alphaMap ?? null,
            aoMap: mat.aoMap ?? null,
            emissiveMap: mat.emissiveMap ?? null,
          } as Record<StoryPbrChannelId, THREE.Texture | null>,
        };
      }
      const orig = mat.userData.__storyOrig as {
        color: THREE.Color | null;
        roughness: number;
        metalness: number;
        envMapIntensity: number;
        opacity: number;
        transparent: boolean;
        normalScale: THREE.Vector2 | null;
        bumpScale: number;
        maps: Record<StoryPbrChannelId, THREE.Texture | null>;
      };

      const globalGrades = item.pbrChannelGrades ?? {};
      const partGrades = item.pbrMaterialGrades?.[slotKey] ?? {};
      const grades: Partial<Record<StoryPbrChannelId, StoryPbrChannelGrade>> = { ...globalGrades };
      for (const ch of PBR_CHANNEL_DEFS) {
        if (partGrades[ch.id] && hasNonZeroGrade(partGrades[ch.id])) {
          grades[ch.id] = partGrades[ch.id];
        }
      }
      for (const ch of PBR_CHANNEL_DEFS) {
        const origTex = orig.maps[ch.id];
        const chGrade = grades[ch.id];
        if (origTex) {
          (mat as unknown as Record<string, THREE.Texture | null>)[ch.id] = hasNonZeroGrade(chGrade)
            ? getOrCreateGradedTexture(origTex, chGrade!, ch.isColor)
            : origTex;
        }
      }

      if (mat.color && orig.color) {
        if (explicitColor) {
          mat.color.copy(orig.color).lerp(explicitColor, 0.72);
        } else if (finish === 'warmWood') {
          mat.color.copy(orig.color).lerp(woodColor, 0.45);
        } else {
          mat.color.copy(orig.color);
        }
        const mapGrade = grades.map;
        if (!orig.maps.map && hasNonZeroGrade(mapGrade)) {
          const hsl = { h: 0, s: 0, l: 0 };
          mat.color.getHSL(hsl);
          hsl.h = ((hsl.h + (mapGrade?.hueDeg ?? 0) / 360) % 1 + 1) % 1;
          hsl.s = THREE.MathUtils.clamp(hsl.s * (1 + (mapGrade?.saturation ?? 0)), 0, 1);
          const cFac = 1 + (mapGrade?.contrast ?? 0);
          const bOff = (mapGrade?.brightness ?? 0) * 0.45;
          hsl.l = THREE.MathUtils.clamp((hsl.l - 0.5) * cFac + 0.5 + bOff, 0, 1);
          mat.color.setHSL(hsl.h, hsl.s, hsl.l);
        }
      }

      if (typeof mat.roughness === 'number') {
        let targetRough = item.roughness ?? orig.roughness;
        if (!orig.maps.roughnessMap && grades.roughnessMap?.brightness) {
          targetRough = THREE.MathUtils.clamp(
            targetRough + grades.roughnessMap.brightness * 0.5,
            0.04,
            1
          );
        }
        let targetMetal = orig.metalness;
        if (finish === 'matteClay') {
          targetRough = Math.max(targetRough, 0.88);
          targetMetal = 0.03;
        } else if (finish === 'brushedMetal') {
          targetRough = Math.min(targetRough, 0.28);
          targetMetal = 0.82;
        } else if (finish === 'warmWood') {
          targetRough = Math.max(targetRough, 0.72);
          targetMetal = 0.04;
        } else if (finish === 'stone') {
          targetRough = Math.max(targetRough, 0.92);
          targetMetal = 0.02;
        }
        if (renderStyle === 'matte') {
          targetRough = Math.min(1, targetRough + 0.18);
          targetMetal *= 0.4;
        } else if (renderStyle === 'stylized') {
          targetRough = 0.86;
          targetMetal = 0.02;
        }
        mat.roughness = THREE.MathUtils.clamp(targetRough, 0.04, 1);
        if (typeof mat.metalness === 'number') {
          mat.metalness = THREE.MathUtils.clamp(targetMetal, 0, 1);
        }
      }

      if (typeof mat.envMapIntensity === 'number') {
        mat.envMapIntensity =
          renderStyle === 'stylized'
            ? 0.22
            : renderStyle === 'matte'
            ? 0.45
            : orig.envMapIntensity;
      }

      if (mat.normalScale && orig.normalScale) {
        const nBoost = 1 + (grades.normalMap?.contrast ?? 0) * 0.8 + (grades.normalMap?.brightness ?? 0) * 0.5;
        mat.normalScale.copy(orig.normalScale).multiplyScalar(Math.max(0, nBoost));
      }
      if (typeof mat.bumpScale === 'number') {
        const bBoost = 1 + (grades.bumpMap?.contrast ?? 0) * 0.8 + (grades.bumpMap?.brightness ?? 0) * 0.5;
        mat.bumpScale = orig.bumpScale * Math.max(0, bBoost);
      }
      const itemOpacity = THREE.MathUtils.clamp(item.opacity ?? 1, 0, 1);
      if (!orig.maps.alphaMap && grades.alphaMap && hasNonZeroGrade(grades.alphaMap)) {
        const gradedOp = THREE.MathUtils.clamp(orig.opacity + (grades.alphaMap.brightness ?? 0) * 0.85, 0.05, 1);
        mat.opacity = gradedOp * itemOpacity;
        mat.transparent = mat.opacity < 0.99 || orig.transparent;
      } else {
        mat.opacity = orig.opacity * itemOpacity;
        mat.transparent = mat.opacity < 0.99 || orig.transparent;
      }
      mat.needsUpdate = true;
    });
  });
}

function resolveCharacterBoneNode(
  entry: { group: THREE.Group; runtime?: StudioActorRuntime },
  role: RigBoneRole
): THREE.Object3D | null {
  const viaRig = entry.runtime?.instance.proceduralRig?.getRoleBoneNode(role);
  if (viaRig) return viaRig;
  const roleLower = role.toLowerCase();
  let found: THREE.Object3D | null = null;
  entry.group.traverse((obj) => {
    if (found) return;
    if (obj.name && obj.name.toLowerCase() === roleLower) {
      found = obj;
    }
  });
  return found;
}

const PUPPET_ROLE_FALLBACKS: Partial<Record<RigBoneRole, RigBoneRole[]>> = {
  leftShoulder: ['leftUpperArm'],
  rightShoulder: ['rightUpperArm'],
  chest: ['spine', 'hips'],
  neck: ['head', 'chest'],
};

function resolvePuppetPartBoneNode(
  entry: { group: THREE.Group; runtime?: StudioActorRuntime },
  role: RigBoneRole,
  allowFallback = true
): THREE.Object3D | null {
  const direct = resolveCharacterBoneNode(entry, role);
  if (direct || !allowFallback) return direct;
  const fallbacks = PUPPET_ROLE_FALLBACKS[role];
  if (fallbacks) {
    for (const fb of fallbacks) {
      const node = resolveCharacterBoneNode(entry, fb);
      if (node) return node;
    }
  }
  return null;
}

function makePinLabelSprite(letter: string, bgColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 32, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.14, 0.14, 0.14);
  sprite.renderOrder = 998;
  return sprite;
}

function createPinCrossMarkerGroup(variant: 'green' | 'red'): THREE.Group {
  const colorHex = variant === 'green' ? '#22FF66' : '#FF3B4E';
  const badgeBg = variant === 'green' ? '#129A45' : '#C92032';
  const group = new THREE.Group();
  group.name = variant === 'green' ? 'StoryContactPinGreen' : 'StoryContactPinRed';

  const coreMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const armMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false,
  });

  // Glowing center sphere / target puck
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), coreMat);
  core.renderOrder = 997;
  if (variant === 'red') core.userData.isRedPinHandle = true;
  group.add(core);

  // Outer flat orientation halo ring
  const ringGeo = new THREE.RingGeometry(0.13, 0.165, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  ring.renderOrder = 996;
  if (variant === 'red') ring.userData.isRedPinHandle = true;
  group.add(ring);

  // 4-arm directional cross: +Z = F (Front), -Z = B (Back), +X = L (Left), -X = R (Right)
  const fwdArm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.24), armMat);
  fwdArm.position.set(0, 0, 0.14);
  fwdArm.renderOrder = 996;
  group.add(fwdArm);

  const fwdTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 10), coreMat);
  fwdTip.rotation.x = Math.PI / 2;
  fwdTip.position.set(0, 0, 0.28);
  fwdTip.renderOrder = 997;
  group.add(fwdTip);

  const backArm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.18), armMat);
  backArm.position.set(0, 0, -0.11);
  backArm.renderOrder = 996;
  group.add(backArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.022), armMat);
  leftArm.position.set(0.11, 0, 0);
  leftArm.renderOrder = 996;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.022), armMat);
  rightArm.position.set(-0.11, 0, 0);
  rightArm.renderOrder = 996;
  group.add(rightArm);

  const lblF = makePinLabelSprite('F', badgeBg);
  lblF.position.set(0, 0.06, 0.36);
  const lblB = makePinLabelSprite('B', badgeBg);
  lblB.position.set(0, 0.06, -0.25);
  const lblL = makePinLabelSprite('L', badgeBg);
  lblL.position.set(0.25, 0.06, 0);
  const lblR = makePinLabelSprite('R', badgeBg);
  lblR.position.set(-0.25, 0.06, 0);
  group.add(lblF, lblB, lblL, lblR);

  return group;
}

function buildRibbonMeshGeometry(
  pts: [number, number, number][],
  halfWidth = 0.055,
  yOffset = 0.032
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (pts.length < 2) {
    geo.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return geo;
  }
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) {
      dx = 0;
      dz = 1;
    } else {
      dx /= len;
      dz /= len;
    }
    const nx = -dz * halfWidth;
    const nz = dx * halfWidth;
    const py = pts[i][1] + yOffset;
    positions.push(pts[i][0] + nx, py, pts[i][2] + nz);
    positions.push(pts[i][0] - nx, py, pts[i][2] - nz);

    if (i > 0) {
      const base = (i - 1) * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface PinPathVisualRig {
  root: THREE.Group;
  greenCross: THREE.Group;
  redCross: THREE.Group;
  approachRing: THREE.Mesh;
  walkRibbon: THREE.Mesh;
  backupRibbon: THREE.Mesh;
  throwArcLine: THREE.Line;
  throwTargetRing: THREE.Mesh;
  verticalClimbLine: THREE.Line;
  climbStartRing: THREE.Mesh;
  climbEndRing: THREE.Mesh;
  chevronsGroup: THREE.Group;
  waypointsGroup: THREE.Group;
  waypointMeshes: THREE.Mesh[];
  lastPathSig: string;
}

function createPinPathVisualRig(): PinPathVisualRig {
  const root = new THREE.Group();
  root.name = 'StoryPinPathVisualRig';
  root.visible = false;

  const greenCross = createPinCrossMarkerGroup('green');
  const redCross = createPinCrossMarkerGroup('red');

  const approachGeo = new THREE.RingGeometry(0.18, 0.24, 28);
  approachGeo.rotateX(-Math.PI / 2);
  const approachRing = new THREE.Mesh(
    approachGeo,
    new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  approachRing.renderOrder = 994;

  const walkRibbon = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#22D3EE',
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  walkRibbon.renderOrder = 992;

  const backupRibbon = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  backupRibbon.renderOrder = 993;

  const throwArcLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: '#F97316',
      dashSize: 0.16,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    })
  );
  throwArcLine.visible = false;
  throwArcLine.renderOrder = 995;

  const throwTargetGeo = new THREE.RingGeometry(0.16, 0.26, 28);
  throwTargetGeo.rotateX(-Math.PI / 2);
  const throwTargetRing = new THREE.Mesh(
    throwTargetGeo,
    new THREE.MeshBasicMaterial({
      color: '#F97316',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  throwTargetRing.visible = false;
  throwTargetRing.renderOrder = 996;

  const verticalClimbLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: '#A78BFA',
      dashSize: 0.14,
      gapSize: 0.08,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    })
  );
  verticalClimbLine.visible = false;
  verticalClimbLine.renderOrder = 995;

  const climbRingGeo = new THREE.RingGeometry(0.14, 0.22, 24);
  climbRingGeo.rotateX(-Math.PI / 2);
  const climbStartRing = new THREE.Mesh(
    climbRingGeo,
    new THREE.MeshBasicMaterial({
      color: '#60A5FA',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  climbStartRing.visible = false;
  climbStartRing.renderOrder = 996;

  const climbEndRing = new THREE.Mesh(
    climbRingGeo.clone(),
    new THREE.MeshBasicMaterial({
      color: '#A78BFA',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  climbEndRing.visible = false;
  climbEndRing.renderOrder = 996;

  const chevronsGroup = new THREE.Group();
  const waypointsGroup = new THREE.Group();

  root.add(
    walkRibbon,
    backupRibbon,
    throwArcLine,
    throwTargetRing,
    verticalClimbLine,
    climbStartRing,
    climbEndRing,
    chevronsGroup,
    approachRing,
    waypointsGroup,
    greenCross,
    redCross
  );

  return {
    root,
    greenCross,
    redCross,
    approachRing,
    walkRibbon,
    backupRibbon,
    throwArcLine,
    throwTargetRing,
    verticalClimbLine,
    climbStartRing,
    climbEndRing,
    chevronsGroup,
    waypointsGroup,
    waypointMeshes: [],
    lastPathSig: '',
  };
}

function computeWorldUnitsPerPixel(
  cam: THREE.Camera,
  worldPoint: THREE.Vector3,
  viewportHeightPx: number
): number {
  const h = Math.max(1, viewportHeightPx);
  const orthoCam = cam as THREE.OrthographicCamera;
  if (orthoCam.isOrthographicCamera) {
    return (orthoCam.top - orthoCam.bottom) / Math.max(0.05, orthoCam.zoom) / h;
  }
  const perspCam = cam as THREE.PerspectiveCamera;
  const dist = Math.max(0.35, cam.position.distanceTo(worldPoint));
  const fovRad = THREE.MathUtils.degToRad(perspCam.fov || 45);
  return (2 * dist * Math.tan(fovRad / 2)) / h;
}

function updateOrthoCameraFrustum(
  ortho: THREE.OrthographicCamera,
  halfHeight: number,
  width: number,
  height: number
) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const hh = Math.max(0.18, halfHeight);
  ortho.left = -hh * aspect;
  ortho.right = hh * aspect;
  ortho.top = hh;
  ortho.bottom = -hh;
  ortho.updateProjectionMatrix();
}

export const StoryViewport3D: React.FC<StoryViewport3DProps> = ({
  project,
  currentLevel,
  customAssets,
  sceneState,
  syncNonce = 0,
  selectedIds,
  transformTool,
  panMode,
  viewLocked = false,
  isPlaying,
  isPreviewMode = false,
  isAnimateMode = false,
  playhead,
  speakingTargetId,
  speakingMouth,
  speakingMeta = null,
  draggingAssetRef,
  viewportActionsRef,
  initialCameraPose = null,
  onConsumeInitialCameraPose,
  onCameraPoseChange,
  onSelectIds,
  onUpdateSceneItem,
  onUpdateLight,
  onUpdateLightShaft,
  onUpdateCamera,
  onUpdateStudioCamera,
  onCameraPoseDirtyChange,
  onUserOrbitStart,
  onStatsChange,
  viewportStats,
  selectedCharacterName,
  selectedPuppetPart,
  onSelectPuppetPart,
  onUpdatePuppetJoint,
  onBatchUpdatePuppetJoints,
  onUpdateHandPose,
  onToggleLimbPin,
  onSetLimbPinsBatch,
  onSwapPlantedFoot,
  onKeyLimbPins,
  onUnpinAllLimbs,
  onCaptureRagdollPose,
  marionetteMode = false,
  onToggleMarionetteMode,
  smartSnapPinAdjustActive = false,
  smartSnapPinZone = 'headFace',
  smartSnapPinMirrorPaired = true,
  smartSnapPinPalmPreview = true,
  smartSnapPinSurfaceConform = true,
  orthoLockMode = 'off',
  onChangeOrthoLockMode,
  onSelectSmartSnapAnchor,
  onUpdateSmartSnapAnchorOffset,
  marionetteFullBodyReach = true,
  onToggleMarionetteFullBodyReach,
  marionetteOnionMode = 'drag',
  onCycleMarionetteOnionMode,
  marionetteShowTrail = true,
  onToggleMarionetteShowTrail,
  onMirrorFullPuppetPose,
  onCopyPuppetPoseSide,
  onSmoothPuppetKeyframes,
  activeCharacterSavedPoseCount = 0,
  onSaveCharacterPose,
  onResetCharacterPose,
  onOpenPosesInAssets,
  onDropAssetAt,
  onCollisionTriggered,
  activePinCharId = null,
  pinClickMode = 'none',
  selectedPinTarget = 'none',
  onSelectPinTarget,
  onUpdatePinPathPlan,
  onFinishPinClickMode,
  headPuppet,
  headPuppetCharId = null,
  onHeadPuppetViewportClick,
  previewStoryboardShot = null,
  isPreviewingStoryboardShot = false,
  previewShotProgress = 0,
  previewCompiledScene = null,
  previewShotStartNorm = 0,
  previewShotEndNorm = 1,
  springBoneDrawMode = false,
  springBoneDrawSegments = 4,
  selectedSpringChainId = null,
  selectedSpringJointIndex = null,
  springResetNonce = 0,
  onCreateSpringBoneChain,
  onSelectSpringBoneChain,
  onSelectSpringBoneJoint,
  onUpdateSpringBoneJoint,
  onCancelSpringBoneDrawMode,
  shaftDrawState = null,
  onPickShaftDrawPoint,
  onCancelShaftDraw,
  shaftHandleMode = 'whole',
  onChangeShaftHandleMode,
  onChangeTransformTool,
  onToggleSoloLight,
  onToggleLightIcons,
  onCommitHeadPuppetFrames,
  liveFaceCamOpen = false,
  liveFaceCharId = null,
  liveFaceCharName = 'Character',
  liveFacePlayheadRef,
  liveFaceCaptureRef,
  previewTeethOpenCharId = null,
  previewVisemeTarget = null,
  jawCalibrationPreview = null,
  liveFaceTuning,
  liveFaceCalibration = null,
  liveFaceRecenterNonce = 0,
  onZeroLiveFaceNeutral,
  onToggleLiveFaceLowLight,
  onSetLiveFaceIsPlaying,
  onCommitLiveFaceFrames,
  onCloseLiveFaceCam,
  liveFaceReviewTake = null,
  onPlayLiveFaceReviewTake,
  onRetakeLiveFaceTake,
  onDismissLiveFaceReviewTake,
  storyAnimPreview = null,
  storyMixPreview = null,
  designerPreview = null,
  onChangeDesignerSlowMo,
  onToggleDesignerSoloStage,
  onExitDesignerPreview,
  selectedStageSenseTargetId = null,
  onSelectStageSenseTarget,
  onStageSenseTargetsChange,
  isPhoneViewport = false,
  mobileForcePortraitFrame = false,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [marionetteHoverLabel, setMarionetteHoverLabel] = useState<string | null>(null);
  const [marionetteDraggingPart, setMarionetteDraggingPart] = useState<StoryPuppetPartId | null>(null);
  const [marionetteDockCollapsed, setMarionetteDockCollapsed] = useState<boolean>(false);
  const [mirrorMenuOpen, setMirrorMenuOpen] = useState<boolean>(false);
  const [mirrorFeedback, setMirrorFeedback] = useState<string | null>(null);
  const mirrorFeedbackTimerRef = useRef<number | null>(null);
  const mirrorMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobilePoserMoreOpen, setMobilePoserMoreOpen] = useState<boolean>(false);
  const mobilePoserMoreRef = useRef<HTMLDivElement | null>(null);
  const [showControllerDots, setShowControllerDots] = useState<boolean>(true);

  useEffect(() => {
    return () => {
      if (mirrorFeedbackTimerRef.current !== null) {
        window.clearTimeout(mirrorFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mirrorMenuOpen && !mobilePoserMoreOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (mirrorMenuOpen && mirrorMenuRef.current && !mirrorMenuRef.current.contains(target)) {
        setMirrorMenuOpen(false);
      }
      if (
        mobilePoserMoreOpen &&
        mobilePoserMoreRef.current &&
        !mobilePoserMoreRef.current.contains(target)
      ) {
        setMobilePoserMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMirrorMenuOpen(false);
        setMobilePoserMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [mirrorMenuOpen, mobilePoserMoreOpen]);
  const [livePostureStage, setLivePostureStage] = useState<StoryPostureStage | null>(null);
  const livePostureStageRef = useRef<StoryPostureStage | null>(null);
  const emitLivePostureStage = (next: StoryPostureStage | null) => {
    if (livePostureStageRef.current !== next) {
      livePostureStageRef.current = next;
      setLivePostureStage(next);
    }
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const syncSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stateRef = useRef({
    project,
    currentLevel,
    customAssets,
    sceneState,
    selectedIds,
    transformTool,
    panMode,
    viewLocked,
    isPlaying,
    isPreviewMode,
    isAnimateMode,
    playhead,
    speakingTargetId,
    speakingMouth,
    speakingMeta,
    selectedPuppetPart,
    onSelectPuppetPart,
    onUpdatePuppetJoint,
    onBatchUpdatePuppetJoints,
    onUpdateHandPose,
    onToggleLimbPin,
    marionetteMode,
    smartSnapPinAdjustActive,
    smartSnapPinZone,
    smartSnapPinMirrorPaired,
    smartSnapPinPalmPreview,
    smartSnapPinSurfaceConform,
    orthoLockMode,
    onChangeOrthoLockMode,
    onSelectSmartSnapAnchor,
    onUpdateSmartSnapAnchorOffset,
    showControllerDots,
    marionetteFullBodyReach,
    marionetteOnionMode,
    marionetteShowTrail,
    onSelectIds,
    onUpdateSceneItem,
    onUpdateLight,
    onUpdateLightShaft,
    onUpdateCamera,
    onUpdateStudioCamera,
    onCameraPoseDirtyChange,
    onUserOrbitStart,
    onStatsChange,
    onCameraPoseChange,
    onCollisionTriggered,
    activePinCharId,
    pinClickMode,
    selectedPinTarget,
    onSelectPinTarget,
    onUpdatePinPathPlan,
    onFinishPinClickMode,
    headPuppet,
    headPuppetCharId,
    onHeadPuppetViewportClick,
    previewStoryboardShot,
    isPreviewingStoryboardShot,
    previewShotProgress,
    previewCompiledScene,
    previewShotStartNorm,
    previewShotEndNorm,
    springBoneDrawMode,
    springBoneDrawSegments,
    selectedSpringChainId,
    selectedSpringJointIndex,
    springResetNonce,
    onCreateSpringBoneChain,
    onSelectSpringBoneChain,
    onSelectSpringBoneJoint,
    onUpdateSpringBoneJoint,
    onCancelSpringBoneDrawMode,
    shaftDrawState,
    onPickShaftDrawPoint,
    onCancelShaftDraw,
    shaftHandleMode,
    onChangeShaftHandleMode,
    onCommitHeadPuppetFrames,
    liveFaceCamOpen,
    liveFaceCharId,
    liveFaceCaptureRef,
    previewTeethOpenCharId,
    previewVisemeTarget,
    jawCalibrationPreview,
    storyAnimPreview,
    storyMixPreview,
    designerPreview,
    selectedStageSenseTargetId,
    onSelectStageSenseTarget,
    onStageSenseTargetsChange,
  });

  stateRef.current = {
    project,
    currentLevel,
    customAssets,
    sceneState,
    selectedIds,
    transformTool,
    panMode,
    viewLocked,
    isPlaying,
    isPreviewMode,
    isAnimateMode,
    playhead,
    speakingTargetId,
    speakingMouth,
    speakingMeta,
    selectedPuppetPart,
    onSelectPuppetPart,
    onUpdatePuppetJoint,
    onBatchUpdatePuppetJoints,
    onUpdateHandPose,
    onToggleLimbPin,
    marionetteMode,
    smartSnapPinAdjustActive,
    smartSnapPinZone,
    smartSnapPinMirrorPaired,
    smartSnapPinPalmPreview,
    smartSnapPinSurfaceConform,
    orthoLockMode,
    onChangeOrthoLockMode,
    onSelectSmartSnapAnchor,
    onUpdateSmartSnapAnchorOffset,
    showControllerDots,
    marionetteFullBodyReach,
    marionetteOnionMode,
    marionetteShowTrail,
    onSelectIds,
    onUpdateSceneItem,
    onUpdateLight,
    onUpdateLightShaft,
    onUpdateCamera,
    onUpdateStudioCamera,
    onCameraPoseDirtyChange,
    onUserOrbitStart,
    onStatsChange,
    onCameraPoseChange,
    onCollisionTriggered,
    activePinCharId,
    pinClickMode,
    selectedPinTarget,
    onSelectPinTarget,
    onUpdatePinPathPlan,
    onFinishPinClickMode,
    headPuppet,
    headPuppetCharId,
    onHeadPuppetViewportClick,
    previewStoryboardShot,
    isPreviewingStoryboardShot,
    previewShotProgress,
    previewCompiledScene,
    previewShotStartNorm,
    previewShotEndNorm,
    springBoneDrawMode,
    springBoneDrawSegments,
    selectedSpringChainId,
    selectedSpringJointIndex,
    springResetNonce,
    onCreateSpringBoneChain,
    onSelectSpringBoneChain,
    onSelectSpringBoneJoint,
    onUpdateSpringBoneJoint,
    onCancelSpringBoneDrawMode,
    shaftDrawState,
    onPickShaftDrawPoint,
    onCancelShaftDraw,
    shaftHandleMode,
    onChangeShaftHandleMode,
    onCommitHeadPuppetFrames,
    liveFaceCamOpen,
    liveFaceCharId,
    liveFaceCaptureRef,
    previewTeethOpenCharId,
    previewVisemeTarget,
    jawCalibrationPreview,
    storyAnimPreview,
    storyMixPreview,
    designerPreview,
    selectedStageSenseTargetId,
    onSelectStageSenseTarget,
    onStageSenseTargetsChange,
  };

  const headPuppetRuntimeRef = useRef<{
    cursorNx: number;
    cursorNy: number;
    curTiltFB: number;
    curTurnLR: number;
    curTiltLR: number;
    lastMode: string;
    lastRecTime: number;
    recordedCharId: string | null;
    recordedFrames: { time: number; faceHeadPose: StoryFaceHeadPose }[];
  }>({
    cursorNx: 0,
    cursorNy: 0,
    curTiltFB: 0,
    curTurnLR: 0,
    curTiltLR: 0,
    lastMode: 'off',
    lastRecTime: -1,
    recordedCharId: null,
    recordedFrames: [],
  });

  const animPreviewClockRef = useRef<{
    presetId: string;
    lastPlaying: boolean;
    inputTimeNorm: number;
    t: number;
    loopedOnce: boolean;
  }>({ presetId: '', lastPlaying: false, inputTimeNorm: 0, t: 0, loopedOnce: false });

  const mixPreviewClockRef = useRef<{
    sig: string;
    lastPlaying: boolean;
    inputTimeNorm: number;
    t: number;
  }>({ sig: '', lastPlaying: false, inputTimeNorm: 0, t: 0 });

  const designerClockRef = useRef<{
    activeCharId: string | null;
    sig: string;
    lastPlaying: boolean;
    inputTimeNorm: number;
    lastObservedPropTime: number;
    u: number;
    walkTravelDist: number;
    lastSlotApplied: string;
    lastEmitMs: number;
    pinRig: unknown;
    pinSig: string;
    pinSnapshot: GestureRigPinSnapshot | null;
    lastNotifiedPinSig: string;
    lastHandFocusSide: 'left' | 'right' | 'both' | null;
    lastHandFocusSig: string;
  }>({
    activeCharId: null,
    sig: '',
    lastPlaying: false,
    inputTimeNorm: 0,
    lastObservedPropTime: 0,
    u: 0,
    walkTravelDist: 0,
    lastSlotApplied: '',
    lastEmitMs: 0,
    pinRig: null,
    pinSig: '',
    pinSnapshot: null,
    lastNotifiedPinSig: '',
    lastHandFocusSide: null,
    lastHandFocusSig: '',
  });

  const stageRef = useRef<{
    renderer: WebGPURenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    orthoCamera: THREE.OrthographicCamera;
    orthoHalfHeight: number;
    orthoAppliedMode: StoryOrthoViewLockMode;
    applyOrthoMode: (mode: StoryOrthoViewLockMode) => void;
    controls: OrbitControls;
    transformControls: TransformControls;
    gizmoDragging: boolean;
    lastGizmoDragEndMs: number;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    groundMesh: THREE.Mesh;
    groundMat: THREE.MeshStandardMaterial;
    gridHelper: THREE.GridHelper;
    originMarker: THREE.Group;
    itemsContainer: THREE.Group;
    lightsContainer: THREE.Group;
    camerasContainer: THREE.Group;
    worldContainer: THREE.Group;
    worldEntitiesContainer: THREE.Group;
    worldHandles: IslandSceneHandles | null;
    itemGroups: Map<
      string,
      {
        group: THREE.Group;
        kind: 'character' | 'object' | 'audio' | 'fx';
        runtime?: StudioActorRuntime;
        fxRuntimes?: Map<string, FxEmitterRuntime>;
        sig: string;
        rigSig?: string;
        animSig?: string;
        restBonePositions: Map<string, THREE.Vector3>;
        standingHipsLocalY?: number;
        lastAutoTravel?: [number, number];
        lastMatSig: string;
        localCollisionBounds?: {
          sig: string;
          center: THREE.Vector3;
          size: THREE.Vector3;
        };
      }
    >;
    secondaryStates: Map<
      string,
      {
        prevPos: THREE.Vector3;
        vel: THREE.Vector3;
        springEuler: THREE.Vector3;
        initialized: boolean;
      }
    >;
    collisionCooldowns: Map<string, number>;
    lookFollowStates: Map<
      string,
      {
        torsoYaw: number;
        torsoPitch: number;
        torsoRoll: number;
      }
    >;
    lightGroups: Map<
      string,
      {
        group: THREE.Group;
        light: THREE.DirectionalLight | THREE.PointLight;
        bulbMat: THREE.MeshBasicMaterial;
        ringMat: THREE.MeshBasicMaterial;
        fixtureVisuals: THREE.Group;
        kind: 'directional' | 'point';
      }
    >;
    cameraGroups: Map<string, THREE.Group>;
    selectionBox: THREE.BoxHelper;
    jointIndicator: THREE.Group;
    boneProxy: THREE.Object3D;
    shaftProxy: THREE.Object3D;
    pinRig: PinPathVisualRig;
    poseAssistVisuals: PoseAssistVisualRig;
    marionetteOverlay: MarionetteOverlayRig;
    bodyCollisionVisuals: BodyCollisionVisualRig;
    designerStageVisuals: DesignerStageVisualRig;
    characterPhysicsStates: Map<string, CharacterPhysicsState>;
    stepOverLeadSides: Map<string, { side: 'left' | 'right'; lockedFromEntry: boolean }>;
    activeDraggedPin: {
      charId: string;
      pinId: StoryLimbPinId;
      lastWorldPos: THREE.Vector3 | null;
    } | null;
    camGoalPos: THREE.Vector3 | null;
    camGoalTarget: THREE.Vector3 | null;
    camGoalDist: number | null;
    postPipeline: PostProcessingPipeline | null;
    stageVolAtmo: VolumetricAtmosphereSystem | null;
    stageWeather: GpuComputeWeatherSystem | null;
    volumetricLightRig: StoryVolumetricLightRig | null;
    customShaftRig: StoryCustomShaftRig | null;
    isSoftwareGl: boolean;
    rendererReady: boolean;
    syncModKeys: (ctrlHeld: boolean) => void;
    activeCameraIdApplied: string;
    studioOrbitPose: {
      position: THREE.Vector3;
      target: THREE.Vector3;
      fov: number;
    };
    controlsDragging: boolean;
    userAdjustedCamOverride: { cameraId: string; playhead: number } | null;
    lastSelfWrittenCamPoseSig: string | null;
    applyingTimelineCam: boolean;
    lastCameraPoseDirty: boolean;
    offlineRenderBusy: boolean;
    offlinePlayheadNorm: number | null;
    offlineElapsedSec: number | null;
    offlineAllowBreath: boolean;
    liveGrassScale: number;
    springOverlay: SpringBoneOverlayManager | null;
    stageSenseVisuals: StoryStageSenseVisuals;
    stageSenseTargets: StageSenseScannedTarget[];
    lastStageSenseSig: string;
    lastStageSenseScanMs: number;
    terrainFootIkStates: Map<
      string,
      {
        pelvisDropY: number;
        lUpperRx: number;
        lLowerRx: number;
        lFootRx: number;
        rUpperRx: number;
        rLowerRx: number;
        rFootRx: number;
        torsoPitchDeg: number;
      }
    >;
    runStageSenseScan: (forceNotify?: boolean) => StageSenseScannedTarget[];
    solveSmartSnapJoinPose: (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
      opts?: {
        allowMirrorFallback?: boolean;
        actingDelta?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
        contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
      }
    ) => {
      puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
      handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
      usedCustomJoin: boolean;
    } | null;
    joinSmartSnapAnchor: (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
      opts?: {
        contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
      }
    ) => boolean;
    captureCustomSmartSnapJoin: (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
    ) => StoryCustomSmartSnapJoin[];
    snapBodyMapPinToMesh: (
      charId: string,
      anchorId: StoryContactAnchorId
    ) => RaycastSnapPinResult | null;
    snapBodyMapZoneToMesh: (
      charId: string,
      zoneId: StoryBodyMapZoneId
    ) => Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>>;
    executeOfflineFrame: ((dtSec: number, allowBreath: boolean) => void) | null;
  } | null>(null);

  const focusObjectOrId = (targetId?: string) => {
    const refs = stageRef.current;
    if (!refs || stateRef.current.viewLocked) return;
    const id = targetId ?? stateRef.current.selectedIds[0];
    let targetPos = new THREE.Vector3(0, 0.85, 0);
    let focusDist = 5.4;

    if (id) {
      const itemEntry = refs.itemGroups.get(id);
      const lightEntry = refs.lightGroups.get(id);
      const camGroup = refs.cameraGroups.get(id);
      const targetObj = itemEntry?.group ?? lightEntry?.group ?? camGroup;
      if (targetObj) {
        targetObj.updateMatrixWorld(true);
        _box.setFromObject(targetObj);
        if (!_box.isEmpty()) {
          _box.getCenter(_boxCenter);
          _box.getSize(_boxSize);
          targetPos.copy(_boxCenter);
          focusDist = THREE.MathUtils.clamp(
            Math.max(_boxSize.x, _boxSize.y, _boxSize.z) * 2.4,
            2.2,
            16
          );
        } else {
          targetPos.copy(targetObj.position);
        }
      } else {
        const shaftDef = (stateRef.current.sceneState.lightShafts ?? []).find((s) => s.id === id);
        if (shaftDef) {
          const ep = refs.customShaftRig?.getShaftEndpoints(id);
          if (ep) {
            targetPos.copy(ep.start).lerp(ep.end, 0.25);
            const len = ep.start.distanceTo(ep.end);
            focusDist = THREE.MathUtils.clamp(len * 0.72, 3.6, 12);
          } else {
            _shaftStart.set(shaftDef.targetPos[0], shaftDef.targetPos[1], shaftDef.targetPos[2]);
            _shaftEnd.set(shaftDef.sourcePos[0], shaftDef.sourcePos[1], shaftDef.sourcePos[2]);
            targetPos.copy(_shaftStart).lerp(_shaftEnd, 0.25);
            focusDist = THREE.MathUtils.clamp(_shaftStart.distanceTo(_shaftEnd) * 0.72, 3.6, 12);
          }
        }
      }
    }

    if (refs.orthoAppliedMode !== 'off') {
      const viewDir = new THREE.Vector3();
      refs.orthoCamera.getWorldDirection(viewDir);
      const backAxis = viewDir.negate().normalize();
      refs.controls.target.copy(targetPos);
      refs.orthoCamera.position.copy(targetPos).addScaledVector(backAxis, 25);
      refs.orthoCamera.lookAt(targetPos);
      refs.orthoCamera.zoom = THREE.MathUtils.clamp(3.2 / Math.max(0.5, focusDist), 0.2, 16);
      refs.orthoCamera.updateProjectionMatrix();
      refs.orthoCamera.updateMatrixWorld();
      refs.controls.update();
      return;
    }

    _arcDir.subVectors(refs.camera.position, refs.controls.target);
    if (_arcDir.lengthSq() < 1e-4) _arcDir.set(0.55, 0.42, 0.85);
    _arcDir.normalize().multiplyScalar(focusDist);
    refs.camGoalTarget = targetPos;
    refs.camGoalPos = targetPos.clone().add(_arcDir);
    refs.camGoalDist = focusDist;
  };

  // Sync imperative viewport actions
  useEffect(() => {
    viewportActionsRef.current = {
      snapViewAngle: (angle: StoryViewAngle) => {
        const refs = stageRef.current;
        if (!refs) return;
        const curOrtho = stateRef.current.orthoLockMode ?? 'off';
        if (curOrtho !== 'off') {
          if (angle === 'F' || angle === 'L' || angle === 'R' || angle === 'T') {
            const orthoMap: Record<'F' | 'L' | 'R' | 'T', StoryOrthoViewLockMode> = {
              F: 'front',
              L: 'left',
              R: 'right',
              T: 'top',
            };
            const targetOrtho = orthoMap[angle];
            stateRef.current.onChangeOrthoLockMode?.(targetOrtho);
            refs.applyOrthoMode(targetOrtho);
            return;
          }
          // Back / Head-close-up restore perspective 3D view cleanly
          stateRef.current.onChangeOrthoLockMode?.('off');
          refs.applyOrthoMode('off');
        }
        // Clear any leftover OrbitControls damping delta so it cannot pull back against the view snap
        const prevDamp = refs.controls.enableDamping;
        refs.controls.enableDamping = false;
        refs.controls.update();
        refs.controls.enableDamping = prevDamp;

        if (angle === 'H') {
          const cur = stateRef.current;
          const selectedCharId = cur.selectedIds.find((id) => {
            const it = cur.sceneState.items.find((x) => x.id === id);
            return it?.kind === 'character' && refs.itemGroups.has(id);
          });
          const fallbackChar = cur.sceneState.items.find(
            (i) => i.kind === 'character' && refs.itemGroups.has(i.id)
          );
          const charId = selectedCharId ?? fallbackChar?.id;
          const charEntry = charId ? refs.itemGroups.get(charId) : undefined;
          const charItem = charId
            ? cur.sceneState.items.find((i) => i.id === charId)
            : undefined;
          if (charEntry) {
            const scaleY = Math.max(0.35, charItem?.scale[1] ?? 1);
            charEntry.group.updateMatrixWorld(true);
            _box.setFromObject(charEntry.group);
            const headBone = resolveCharacterBoneNode(charEntry, 'head');
            const headTarget = new THREE.Vector3();
            if (headBone) {
              headBone.getWorldPosition(headTarget);
              // headBone sits at the neck/base of the skull; lift target toward the center of the head
              headTarget.y += 0.18 * scaleY;
              if (!_box.isEmpty()) {
                headTarget.y = Math.max(headTarget.y, _box.max.y - 0.2 * scaleY);
              }
            } else if (!_box.isEmpty()) {
              headTarget.set(
                (_box.min.x + _box.max.x) * 0.5,
                _box.max.y - 0.22 * scaleY,
                (_box.min.z + _box.max.z) * 0.5
              );
            } else {
              headTarget.copy(charEntry.group.position);
              headTarget.y += 1.62 * scaleY;
            }
            const fwd = new THREE.Vector3(0, 0, 1)
              .applyQuaternion(charEntry.group.quaternion)
              .setY(0);
            if (fwd.lengthSq() < 1e-5) fwd.set(0, 0, 1);
            fwd.normalize();
            const headDist = 1.45 * scaleY;
            refs.camGoalTarget = headTarget;
            refs.camGoalPos = new THREE.Vector3(
              headTarget.x + fwd.x * headDist,
              headTarget.y + 0.06 * scaleY,
              headTarget.z + fwd.z * headDist
            );
            refs.camGoalDist = headDist;
            return;
          }
        }

        const target = refs.controls.target.clone();
        const dist = Math.max(1.4, refs.camera.position.distanceTo(target));
        let gx = 0;
        let gy = 0;
        let gz = 0;
        if (angle === 'F') {
          gz = dist;
        } else if (angle === 'B') {
          gz = -dist;
        } else if (angle === 'L') {
          gx = -dist;
        } else if (angle === 'R') {
          gx = dist;
        } else {
          const tiltZ = dist * 0.02;
          gy = Math.sqrt(Math.max(1e-4, dist * dist - tiltZ * tiltZ));
          gz = tiltZ;
        }
        refs.camGoalTarget = target;
        refs.camGoalPos = new THREE.Vector3(target.x + gx, target.y + gy, target.z + gz);
        refs.camGoalDist = dist;
      },
      focusSelected: () => focusObjectOrId(),
      focusTarget: (targetId: string) => focusObjectOrId(targetId),
      focusDesignerAngle: (charId: string, angle: StoryDesignerCameraAngle) => {
        const refs = stageRef.current;
        if (!refs || stateRef.current.viewLocked) return;
        const cur = stateRef.current;
        const targetCharId =
          charId ||
          cur.designerPreview?.characterId ||
          cur.sceneState.items.find((i) => i.kind === 'character' && refs.itemGroups.has(i.id))?.id;
        const entry = targetCharId ? refs.itemGroups.get(targetCharId) : undefined;
        if (!entry) return;

        entry.group.updateMatrixWorld(true);
        const charQuat = new THREE.Quaternion();
        const charScale = new THREE.Vector3(1, 1, 1);
        entry.group.getWorldQuaternion(charQuat);
        entry.group.getWorldScale(charScale);
        const scaleY = Math.max(0.3, Math.abs(charScale.y) || 1);
        const charRight = new THREE.Vector3(1, 0, 0).applyQuaternion(charQuat).setY(0).normalize();
        const charForward = new THREE.Vector3(0, 0, 1).applyQuaternion(charQuat).setY(0).normalize();
        if (charRight.lengthSq() < 1e-4) charRight.set(1, 0, 0);
        if (charForward.lengthSq() < 1e-4) charForward.set(0, 0, 1);

        _box.setFromObject(entry.group);
        const isGesture = cur.designerPreview?.kind === 'gesture';
        const target = new THREE.Vector3();
        let focusDist = 2.65 * scaleY;
        if (!_box.isEmpty()) {
          _box.getCenter(target);
          _box.getSize(_boxSize);
          if (isGesture) {
            target.y = _box.max.y - _boxSize.y * 0.28;
            focusDist = THREE.MathUtils.clamp(_boxSize.y * 0.92, 1.15, 2.8);
          } else {
            focusDist = THREE.MathUtils.clamp(_boxSize.y * 1.65, 2.1, 4.8);
          }
        } else {
          target.copy(entry.group.position);
          target.y += (isGesture ? 1.25 : 0.9) * scaleY;
        }

        const dir = new THREE.Vector3();
        if (angle === 'front') {
          dir.copy(charForward).addScaledVector(new THREE.Vector3(0, 1, 0), isGesture ? 0.08 : 0.18);
        } else if (angle === 'side') {
          dir.copy(charRight).addScaledVector(new THREE.Vector3(0, 1, 0), isGesture ? 0.08 : 0.2);
        } else {
          dir
            .copy(charForward)
            .multiplyScalar(0.82)
            .addScaledVector(charRight, 0.56)
            .addScaledVector(new THREE.Vector3(0, 1, 0), isGesture ? 0.16 : 0.28);
        }
        dir.normalize().multiplyScalar(focusDist);

        if (refs.orthoAppliedMode !== 'off') {
          if (angle === 'front') {
            cur.onChangeOrthoLockMode?.('front');
            refs.applyOrthoMode('front');
            return;
          }
          if (angle === 'side') {
            cur.onChangeOrthoLockMode?.('right');
            refs.applyOrthoMode('right');
            return;
          }
          cur.onChangeOrthoLockMode?.('off');
          refs.applyOrthoMode('off');
        }

        const prevDamp = refs.controls.enableDamping;
        refs.controls.enableDamping = false;
        refs.controls.update();
        refs.controls.enableDamping = prevDamp;

        refs.camGoalTarget = target;
        refs.camGoalPos = target.clone().add(dir);
        refs.camGoalDist = focusDist;
      },
      getItemWorldTransform: (itemId: string) => {
        const refs = stageRef.current;
        if (!refs) return null;
        const entry = refs.itemGroups.get(itemId);
        if (!entry) return null;
        entry.group.updateMatrixWorld(true);
        const wPos = new THREE.Vector3();
        const wQuat = new THREE.Quaternion();
        const wScale = new THREE.Vector3();
        entry.group.matrixWorld.decompose(wPos, wQuat, wScale);
        const wEuler = new THREE.Euler().setFromQuaternion(wQuat, 'XYZ');

        // Derive horizontal throw forward direction from parent character if attached, else from item itself
        const cur = stateRef.current;
        const item = cur.sceneState.items.find((i) => i.id === itemId);
        const att = item ? evaluateItemAttachmentAtTime(item, cur.playhead) : null;
        const parentEntry = att?.parentItemId ? refs.itemGroups.get(att.parentItemId) : null;
        const refQuat = parentEntry ? parentEntry.group.quaternion : wQuat;
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(refQuat).setY(0);
        if (fwd.lengthSq() < 1e-5) fwd.set(0, 0, 1);
        fwd.normalize();

        return {
          position: [
            Number(wPos.x.toFixed(3)),
            Number(wPos.y.toFixed(3)),
            Number(wPos.z.toFixed(3)),
          ],
          rotationDeg: [
            Number(THREE.MathUtils.radToDeg(wEuler.x).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(wEuler.y).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(wEuler.z).toFixed(1)),
          ],
          scale: [
            Math.max(0.05, Number(wScale.x.toFixed(2))),
            Math.max(0.05, Number(wScale.y.toFixed(2))),
            Math.max(0.05, Number(wScale.z.toFixed(2))),
          ],
          forwardXZ: [Number(fwd.x.toFixed(3)), Number(fwd.z.toFixed(3))],
        };
      },
      frameCameraPreset: (preset: StoryCameraFramingPreset, fov?: number) => {
        const refs = stageRef.current;
        if (!refs || stateRef.current.viewLocked) return;
        const cur = stateRef.current;
        const selectedItemId = cur.selectedIds.find((id) => refs.itemGroups.has(id));
        const fallbackChar = cur.sceneState.items.find((i) => i.kind === 'character');
        const anchorEntry =
          (selectedItemId ? refs.itemGroups.get(selectedItemId) : undefined) ??
          (fallbackChar ? refs.itemGroups.get(fallbackChar.id) : undefined);

        const basePos = anchorEntry ? anchorEntry.group.position.clone() : new THREE.Vector3(0, 0, 0);
        const target = basePos.clone();
        let offset: THREE.Vector3;

        if (preset === 'establishing') {
          target.y += 1.0;
          offset = new THREE.Vector3(4.8, 3.2, 8.8);
        } else if (preset === 'wide') {
          target.y += 0.9;
          offset = new THREE.Vector3(3.2, 2.1, 6.2);
        } else if (preset === 'medium') {
          target.y += 1.05;
          offset = new THREE.Vector3(1.1, 0.45, 3.2);
        } else if (preset === 'mcu') {
          target.y += 1.38;
          offset = new THREE.Vector3(0.45, 0.14, 2.15);
        } else if (preset === 'closeup') {
          target.y += 1.48;
          offset = new THREE.Vector3(0.28, 0.08, 1.38);
        } else if (preset === 'extremeCloseup') {
          target.y += 1.5;
          offset = new THREE.Vector3(0.14, 0.04, 0.95);
        } else {
          // lowAngle
          target.y += 1.15;
          offset = new THREE.Vector3(1.25, -0.78, 2.95);
        }

        if (typeof fov === 'number') {
          refs.camera.fov = fov;
          refs.camera.updateProjectionMatrix();
        }
        refs.camGoalTarget = target;
        refs.camGoalPos = target.clone().add(offset);
        refs.camGoalDist = offset.length();
      },
      setActiveFov: (fov: number) => {
        const refs = stageRef.current;
        if (!refs) return;
        refs.camera.fov = fov;
        refs.camera.updateProjectionMatrix();
      },
      zoomBy: (factor: number) => {
        const refs = stageRef.current;
        if (!refs || stateRef.current.viewLocked) return;
        if (refs.orthoAppliedMode !== 'off') {
          refs.orthoCamera.zoom = THREE.MathUtils.clamp(
            refs.orthoCamera.zoom / Math.max(0.2, factor),
            0.12,
            28
          );
          refs.orthoCamera.updateProjectionMatrix();
          refs.controls.update();
          return;
        }
        const target = refs.controls.target.clone();
        _arcDir.subVectors(refs.camera.position, target);
        const curDist = Math.max(0.8, _arcDir.length());
        const nextDist = THREE.MathUtils.clamp(curDist * factor, 1.0, 90);
        _arcDir.normalize().multiplyScalar(nextDist);
        refs.camGoalTarget = target;
        refs.camGoalPos = target.clone().add(_arcDir);
        refs.camGoalDist = nextDist;
      },
      getCameraPose: () => {
        const refs = stageRef.current;
        if (!refs) return null;
        const pos = refs.camGoalPos ?? refs.camera.position;
        const tgt = refs.camGoalTarget ?? refs.controls.target;
        return {
          position: [
            Number(pos.x.toFixed(3)),
            Number(pos.y.toFixed(3)),
            Number(pos.z.toFixed(3)),
          ],
          target: [
            Number(tgt.x.toFixed(3)),
            Number(tgt.y.toFixed(3)),
            Number(tgt.z.toFixed(3)),
          ],
          fov: Math.round(refs.camera.fov),
        };
      },
      getStudioCameraPose: () => {
        const refs = stageRef.current;
        if (!refs) return null;
        const isLiveStudio =
          stateRef.current.sceneState.activeCameraId === 'studio' &&
          refs.activeCameraIdApplied === 'studio';
        const pos = isLiveStudio
          ? (refs.camGoalPos ?? refs.camera.position)
          : refs.studioOrbitPose.position;
        const tgt = isLiveStudio
          ? (refs.camGoalTarget ?? refs.controls.target)
          : refs.studioOrbitPose.target;
        const fov = isLiveStudio ? refs.camera.fov : refs.studioOrbitPose.fov;
        return {
          position: [
            Number(pos.x.toFixed(3)),
            Number(pos.y.toFixed(3)),
            Number(pos.z.toFixed(3)),
          ],
          target: [
            Number(tgt.x.toFixed(3)),
            Number(tgt.y.toFixed(3)),
            Number(tgt.z.toFixed(3)),
          ],
          fov: Math.round(fov),
        };
      },
      resetStudioCamera: () => {
        const refs = stageRef.current;
        if (!refs) return;
        refs.studioOrbitPose.position.set(4.8, 3.2, 6.2);
        refs.studioOrbitPose.target.set(0, 0.85, 0);
        refs.studioOrbitPose.fov = 45;
        if (
          stateRef.current.sceneState.activeCameraId === 'studio' &&
          refs.activeCameraIdApplied === 'studio'
        ) {
          refs.camera.fov = 45;
          refs.camera.updateProjectionMatrix();
          refs.camGoalTarget = new THREE.Vector3(0, 0.85, 0);
          refs.camGoalPos = new THREE.Vector3(4.8, 3.2, 6.2);
          refs.camGoalDist = null;
        }
      },
      clearCameraPoseOverride: () => {
        const refs = stageRef.current;
        if (!refs) return;
        refs.userAdjustedCamOverride = null;
        if (refs.lastCameraPoseDirty) {
          refs.lastCameraPoseDirty = false;
          stateRef.current.onCameraPoseDirtyChange?.(false);
        }
      },
      getCharacterLimbWorldPos: (charId: string, pinId: StoryLimbPinId) => {
        const refs = stageRef.current;
        if (!refs) return null;
        const entry = refs.itemGroups.get(charId);
        if (!entry || entry.kind !== 'character') return null;
        entry.group.updateMatrixWorld(true);
        const chain = FULL_BODY_LIMB_CHAINS[pinId];
        const endNode = resolvePuppetPartBoneNode(entry, chain.endRole, true);
        if (!endNode) return null;
        const pos = new THREE.Vector3();
        endNode.getWorldPosition(pos);
        return [
          Number(pos.x.toFixed(3)),
          Number(pos.y.toFixed(3)),
          Number(pos.z.toFixed(3)),
        ];
      },
      captureCharacterRagdollPose: (charId: string) => {
        const refs = stageRef.current;
        if (!refs) return null;
        const phys = refs.characterPhysicsStates.get(charId);
        if (!phys) return null;
        return captureRagdollToPuppetPose(phys);
      },
      measureItemBounds: (itemId: string) => {
        const refs = stageRef.current;
        if (!refs) return null;
        const entry = refs.itemGroups.get(itemId);
        if (!entry) return null;
        entry.group.updateMatrixWorld(true);
        _box.setFromObject(entry.group);
        if (_box.isEmpty()) return null;
        _box.getCenter(_boxCenter);
        _box.getSize(_boxSize);
        const r2 = (n: number) => Math.round(n * 100) / 100;
        const worldMin: [number, number, number] = [r2(_box.min.x), r2(_box.min.y), r2(_box.min.z)];
        const worldMax: [number, number, number] = [r2(_box.max.x), r2(_box.max.y), r2(_box.max.z)];
        const worldCenter: [number, number, number] = [r2(_boxCenter.x), r2(_boxCenter.y), r2(_boxCenter.z)];
        const worldSize: [number, number, number] = [r2(_boxSize.x), r2(_boxSize.y), r2(_boxSize.z)];
        const savedRotY = entry.group.rotation.y;
        let localSize: [number, number, number] = worldSize;
        if (Math.abs(savedRotY) > 0.01) {
          entry.group.rotation.y = 0;
          entry.group.updateMatrixWorld(true);
          _box.setFromObject(entry.group);
          _box.getSize(_boxSize);
          localSize = [r2(_boxSize.x), r2(_boxSize.y), r2(_boxSize.z)];
          entry.group.rotation.y = savedRotY;
          entry.group.updateMatrixWorld(true);
        }
        return {
          min: worldMin,
          max: worldMax,
          center: worldCenter,
          size: worldSize,
          localSize,
        };
      },
      inspectItemPbrMaterials: (itemId: string): StoryPbrMaterialSlot[] => {
        const refs = stageRef.current;
        const entry = refs?.itemGroups.get(itemId);
        if (!entry) return [];
        const allMats: THREE.MeshStandardMaterial[] = [];
        const bySlot = new Map<string, { label: string; mats: THREE.MeshStandardMaterial[] }>();
        let idx = 0;
        entry.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const rawMat of mats) {
            const mat = rawMat as THREE.MeshStandardMaterial;
            if (!mat || typeof mat !== 'object') continue;
            idx += 1;
            allMats.push(mat);
            const info = resolveMaterialSlotKeyAndLabel(mat, mesh, idx);
            const key = (mat.userData.__storyMatKey as string) || info.key;
            mat.userData.__storyMatKey = key;
            const existing = bySlot.get(key);
            if (existing) {
              if (!existing.mats.includes(mat)) existing.mats.push(mat);
            } else {
              bySlot.set(key, { label: info.label, mats: [mat] });
            }
          }
        });
        const slots: StoryPbrMaterialSlot[] = [
          {
            key: '__all__',
            label: `All Parts (${bySlot.size})`,
            channels: buildChannelPreviewsForMaterials(allMats),
          },
        ];
        bySlot.forEach((val, key) => {
          slots.push({
            key,
            label: val.label,
            channels: buildChannelPreviewsForMaterials(val.mats),
          });
        });
        return slots;
      },
      inspectItemPbrChannels: (itemId: string): StoryPbrChannelPreview[] => {
        const refs = stageRef.current;
        const entry = refs?.itemGroups.get(itemId);
        if (!entry) {
          return PBR_CHANNEL_DEFS.map((d) => ({
            id: d.id,
            label: d.label,
            hasTexture: false,
          }));
        }
        const firstMatByChannel: Partial<
          Record<StoryPbrChannelId, { tex: THREE.Texture | null; mat: THREE.MeshStandardMaterial }>
        > = {};
        let fallbackMat: THREE.MeshStandardMaterial | null = null;
        entry.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.material) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const rawMat of mats) {
            const mat = rawMat as THREE.MeshStandardMaterial;
            if (!mat || typeof mat !== 'object') continue;
            if (!fallbackMat) fallbackMat = mat;
            const origMaps = (mat.userData.__storyOrig as { maps?: Record<StoryPbrChannelId, THREE.Texture | null> } | undefined)?.maps;
            for (const ch of PBR_CHANNEL_DEFS) {
              if (firstMatByChannel[ch.id]?.tex) continue;
              const tex = origMaps?.[ch.id] ?? ((mat as unknown as Record<string, THREE.Texture | null>)[ch.id] ?? null);
              if (tex) {
                firstMatByChannel[ch.id] = { tex, mat };
              }
            }
          }
        });

        return PBR_CHANNEL_DEFS.map((ch) => {
          const found = firstMatByChannel[ch.id];
          const tex = found?.tex ?? null;
          const mat = found?.mat ?? fallbackMat;
          let thumbnailUrl: string | undefined;
          if (tex) {
            const c = drawTextureSourceToCanvas(tex, 96);
            if (c) {
              try {
                thumbnailUrl = c.toDataURL('image/png');
              } catch {
                // cross-origin canvas fallback
              }
            }
          }
          let solidHex: string | undefined;
          let valueLabel: string | undefined;
          if (mat) {
            if (ch.id === 'map' && mat.color) solidHex = `#${mat.color.getHexString()}`;
            if (ch.id === 'emissiveMap' && mat.emissive) solidHex = `#${mat.emissive.getHexString()}`;
            if (ch.id === 'roughnessMap' && typeof mat.roughness === 'number') {
              valueLabel = `Rough ${mat.roughness.toFixed(2)}`;
            }
            if (ch.id === 'metalnessMap' && typeof mat.metalness === 'number') {
              valueLabel = `Metal ${mat.metalness.toFixed(2)}`;
            }
            if (ch.id === 'alphaMap' && typeof mat.opacity === 'number') {
              valueLabel = `Alpha ${mat.opacity.toFixed(2)}`;
            }
          }
          return {
            id: ch.id,
            label: ch.label,
            hasTexture: Boolean(tex),
            thumbnailUrl,
            solidHex,
            valueLabel,
          };
        });
      },
      getSurfaceHeightBelow: (x: number, z: number, startY = 20, excludeItemId?: string) => {
        const refs = stageRef.current;
        if (!refs) return 0;
        const cur = stateRef.current;
        const hasImportedWorld = Boolean(cur.sceneState.worldImported && cur.currentLevel);
        const analyticalTerrainY = hasImportedWorld
          ? sampleStoryWorldGroundY(cur.currentLevel, x, z)
          : 0;
        const effectiveStartY = hasImportedWorld
          ? Math.max(startY, analyticalTerrainY + 35)
          : startY;

        _downRayOrigin.set(x, effectiveStartY, z);
        _downRaycaster.set(_downRayOrigin, _downRayDir);
        _downRaycaster.far = Math.max(20, effectiveStartY - analyticalTerrainY + 40);
        _downRayTargets.length = 0;

        if (hasImportedWorld && (refs.worldHandles?.terrainMesh || refs.worldHandles?.group)) {
          _downRayTargets.push(refs.worldHandles.terrainMesh ?? refs.worldHandles.group);
        }
        const excludedIds = new Set<string>();
        if (excludeItemId) {
          excludedIds.add(excludeItemId);
          for (const it of cur.sceneState.items) {
            if (it.parentItemId === excludeItemId) excludedIds.add(it.id);
          }
        }
        refs.itemGroups.forEach((entry, id) => {
          if (!excludedIds.has(id) && entry.group.visible && entry.kind === 'object') {
            _downRayTargets.push(entry.group);
          }
        });

        let bestY = hasImportedWorld ? analyticalTerrainY : 0;
        if (_downRayTargets.length > 0) {
          const hits = _downRaycaster.intersectObjects(_downRayTargets, true);
          for (let i = 0; i < hits.length; i++) {
            const hy = hits[i].point.y;
            if (Number.isFinite(hy) && hy > bestY) {
              bestY = hy;
            }
          }
        }
        _downRayTargets.length = 0;
        const clampedY = hasImportedWorld ? bestY : Math.max(0, bestY);
        return Math.round(clampedY * 100) / 100;
      },
      measureCharacterPinMetrics: (charId: string): CharacterPinMetrics => {
        const refs = stageRef.current;
        if (!refs) return { ...DEFAULT_CHARACTER_PIN_METRICS };
        const entry = refs.itemGroups.get(charId);
        if (!entry || entry.kind !== 'character') return { ...DEFAULT_CHARACTER_PIN_METRICS };
        const scaleY = Math.max(0.2, Math.abs(entry.group.scale.y || 1));
        const scaleZ = Math.max(0.2, Math.abs(entry.group.scale.z || 1));
        const baseHipsY =
          typeof entry.standingHipsLocalY === 'number' && entry.standingHipsLocalY > 0.15
            ? entry.standingHipsLocalY
            : (entry.runtime?.boundsSize.y ?? 1.72) * 0.48;
        const standingHipsY = Number((baseHipsY * scaleY).toFixed(3));
        const legLen = entry.runtime?.instance.getMeasuredLegLengthMeters?.() ?? 0.78;
        return {
          standingHipsY,
          standingButtLocal: [
            0,
            Number((standingHipsY * 0.91).toFixed(3)),
            Number((-0.09 * scaleZ).toFixed(3)),
          ],
          sittingButtLocal: [
            0,
            Number(Math.max(0.035, standingHipsY * 0.145).toFixed(3)),
            Number((-0.025 * scaleZ).toFixed(3)),
          ],
          legLengthMeters: Number(legLen.toFixed(3)),
          scaleY,
        };
      },
      computeAutoGroundOffsetY: (
        charId: string,
        preset: CustomMotionPreset,
        cal?: MotionImportCalibration | null
      ): number | null => {
        const refs = stageRef.current;
        if (!refs) return null;
        const entry = refs.itemGroups.get(charId);
        const inst = entry?.runtime?.instance;
        if (!entry || entry.kind !== 'character' || !inst?.computeAutoGroundOffsetY) return null;
        return inst.computeAutoGroundOffsetY(preset, cal ?? null);
      },
      bakeMixedMotionPreset: (
        charId: string,
        mixConfig: MotionMixConfig,
        opts: { id: string; name: string; category: MotionLibraryCategory; loop: boolean }
      ): CustomMotionPreset | null => {
        const refs = stageRef.current;
        if (!refs) return null;
        const entry = refs.itemGroups.get(charId);
        const inst = entry?.runtime?.instance;
        if (!entry || entry.kind !== 'character' || !inst?.bakeMixedMotionPreset) return null;
        return inst.bakeMixedMotionPreset(mixConfig, opts);
      },
      captureThumbnail: () => {
        const refs = stageRef.current;
        if (!refs) return null;
        try {
          refs.renderer.render(refs.scene, refs.camera);
          const srcCanvas = refs.renderer.domElement;
          const thumbW = 240;
          const thumbH = 135;
          const off = document.createElement('canvas');
          off.width = thumbW;
          off.height = thumbH;
          const ctx2d = off.getContext('2d');
          if (!ctx2d) return null;
          ctx2d.drawImage(srcCanvas, 0, 0, thumbW, thumbH);
          return off.toDataURL('image/jpeg', 0.72);
        } catch {
          return null;
        }
      },
      beginOfflineRenderSession: (settings) => {
        const refs = stageRef.current;
        if (!refs || !refs.rendererReady || !refs.executeOfflineFrame) return null;
        if (refs.offlineRenderBusy) return null;

        const rendererAny = refs.renderer as unknown as {
          backend?: { device?: { limits?: { maxTextureDimension2D?: number } } };
          getContext?: () => WebGL2RenderingContext | WebGLRenderingContext | null;
        };
        let maxTex = 3840;
        const wgpuMax = rendererAny.backend?.device?.limits?.maxTextureDimension2D;
        if (typeof wgpuMax === 'number' && Number.isFinite(wgpuMax) && wgpuMax > 0) {
          maxTex = Math.min(4096, wgpuMax);
        } else {
          try {
            const gl = rendererAny.getContext?.();
            if (gl && typeof gl.getParameter === 'function') {
              const glMax = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
              if (Number.isFinite(glMax) && glMax > 0) {
                maxTex = Math.min(4096, glMax);
              }
            }
          } catch {
            // keep default cap
          }
        }

        const prevSize = new THREE.Vector2();
        refs.renderer.getSize(prevSize);
        const prevPixelRatio = refs.renderer.getPixelRatio();
        const prevAspect = refs.camera.aspect;
        const fallbackAspect =
          prevSize.x > 0 && prevSize.y > 0 ? prevSize.x / prevSize.y : 16 / 9;

        const targetAspect = resolveStoryFrameAspect(stateRef.current.sceneState.look);
        const dims = computeStoryExportDimensions(
          settings.resolution,
          targetAspect.ratio,
          fallbackAspect,
          settings.supersample,
          maxTex,
        );

        const prevGridVis = refs.gridHelper.visible;
        const prevOriginVis = refs.originMarker.visible;
        const prevSelectionVis = refs.selectionBox.visible;
        const prevJointVis = refs.jointIndicator.visible;
        const prevPinVis = refs.pinRig.root.visible;
        const prevCamContainerVis = refs.camerasContainer.visible;
        const prevSpringVis = refs.springOverlay?.rootGroup.visible ?? false;
        const prevShaftPreviewVis = refs.customShaftRig?.previewGroup.visible ?? false;
        const prevShaftHandlesVis = refs.customShaftRig?.handlesGroup.visible ?? false;
        const prevStageSenseVis = refs.stageSenseVisuals.root.visible;
        const gizmoHelper = refs.transformControls?.getHelper?.();
        const prevGizmoVis = gizmoHelper?.visible ?? false;
        const prevFixtureVis = new Map<string, boolean>();
        refs.lightGroups.forEach((lEntry, id) => {
          prevFixtureVis.set(id, lEntry.fixtureVisuals.visible);
        });

        const hideEditorOverlays = () => {
          refs.gridHelper.visible = false;
          refs.originMarker.visible = false;
          refs.selectionBox.visible = false;
          refs.jointIndicator.visible = false;
          refs.pinRig.root.visible = false;
          refs.camerasContainer.visible = false;
          if (refs.springOverlay) refs.springOverlay.rootGroup.visible = false;
          if (refs.customShaftRig) {
            refs.customShaftRig.previewGroup.visible = false;
            refs.customShaftRig.handlesGroup.visible = false;
          }
          refs.stageSenseVisuals.root.visible = false;
          if (gizmoHelper) gizmoHelper.visible = false;
          refs.lightGroups.forEach((lEntry) => {
            lEntry.fixtureVisuals.visible = false;
          });
        };

        const restoreEditorOverlays = () => {
          refs.gridHelper.visible = prevGridVis;
          refs.originMarker.visible = prevOriginVis;
          refs.selectionBox.visible = prevSelectionVis;
          refs.jointIndicator.visible = prevJointVis;
          refs.pinRig.root.visible = prevPinVis;
          refs.camerasContainer.visible = prevCamContainerVis;
          if (refs.springOverlay) refs.springOverlay.rootGroup.visible = prevSpringVis;
          if (refs.customShaftRig) {
            refs.customShaftRig.previewGroup.visible = prevShaftPreviewVis;
            refs.customShaftRig.handlesGroup.visible = prevShaftHandlesVis;
          }
          refs.stageSenseVisuals.root.visible = prevStageSenseVis;
          if (gizmoHelper) gizmoHelper.visible = prevGizmoVis;
          refs.lightGroups.forEach((lEntry, id) => {
            const v = prevFixtureVis.get(id);
            if (typeof v === 'boolean') lEntry.fixtureVisuals.visible = v;
          });
        };

        const yieldFrame = () =>
          new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              resolve();
            };
            requestAnimationFrame(finish);
            window.setTimeout(finish, 120);
          });

        // Tiny 4x4 probe canvas detects cleared/transparent swapchain readbacks without stalling GPU
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = 4;
        probeCanvas.height = 4;
        const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
        const hasVisiblePixels = (canvas: HTMLCanvasElement): boolean => {
          if (!probeCtx || canvas.width <= 0 || canvas.height <= 0) return true;
          try {
            probeCtx.clearRect(0, 0, 4, 4);
            probeCtx.drawImage(canvas, 0, 0, 4, 4);
            const data = probeCtx.getImageData(0, 0, 4, 4).data;
            for (let i = 3; i < data.length; i += 4) {
              if (data[i] > 8) return true;
            }
            return false;
          } catch {
            return true;
          }
        };

        refs.offlineRenderBusy = true;
        try {
          refs.worldHandles?.grassSystem?.setDynamicViewScale(1.0);
          refs.camera.aspect = dims.aspect;
          refs.camera.updateProjectionMatrix();
          refs.renderer.setPixelRatio(1);
          refs.renderer.setSize(dims.internalWidth, dims.internalHeight, false);
          refs.postPipeline?.setSize(dims.internalWidth, dims.internalHeight);
        } catch (err) {
          refs.worldHandles?.grassSystem?.setDynamicViewScale(refs.liveGrassScale);
          refs.offlineRenderBusy = false;
          throw err;
        }

        let disposed = false;

        return {
          width: dims.width,
          height: dims.height,
          internalWidth: dims.internalWidth,
          internalHeight: dims.internalHeight,
          clampedByGpu: dims.clampedByGpu,
          renderFrame: async ({
            playheadNorm,
            targetCanvas,
            durationSec,
            dtSec,
            samples = 1,
            shutterSpanNorm = 0,
            warmupFrames = 0,
            allowCameraBreath = true,
          }) => {
            if (disposed || !refs.executeOfflineFrame) return;
            const ctx2d = targetCanvas.getContext('2d');
            if (!ctx2d) return;
            if (targetCanvas.width !== dims.width || targetCanvas.height !== dims.height) {
              targetCanvas.width = dims.width;
              targetCanvas.height = dims.height;
            }

            const safeSamples = Math.max(1, Math.min(4, Math.round(samples)));
            const safeWarmup = Math.max(0, Math.min(6, Math.round(warmupFrames)));
            const safeDuration = Math.max(0.25, durationSec);
            const srcCanvas = refs.renderer.domElement;

            // Warmup passes settle resized swapchain & temporal buffers (TRAA / SSGI / GTAO / shadows)
            for (let w = 0; w < safeWarmup; w++) {
              refs.offlinePlayheadNorm = playheadNorm;
              refs.offlineElapsedSec = playheadNorm * safeDuration;
              refs.offlineAllowBreath = allowCameraBreath;
              hideEditorOverlays();
              refs.executeOfflineFrame(dtSec, allowCameraBreath);
              await yieldFrame();
            }

            ctx2d.save();
            ctx2d.clearRect(0, 0, dims.width, dims.height);
            ctx2d.imageSmoothingEnabled = true;
            ctx2d.imageSmoothingQuality = 'high';
            ctx2d.globalCompositeOperation = 'source-over';

            for (let s = 0; s < safeSamples; s++) {
              const subOffset =
                safeSamples > 1 && shutterSpanNorm > 0
                  ? (s / safeSamples - 0.5) * shutterSpanNorm
                  : 0;
              const subPlayhead = Math.max(0, Math.min(1, playheadNorm + subOffset));
              refs.offlinePlayheadNorm = subPlayhead;
              refs.offlineElapsedSec = subPlayhead * safeDuration;
              refs.offlineAllowBreath = allowCameraBreath;
              hideEditorOverlays();
              refs.executeOfflineFrame(dtSec / safeSamples, allowCameraBreath);

              // CRITICAL: Copy synchronously in the same JS turn BEFORE any await,
              // otherwise WebGPU swapchain / WebGL (preserveDrawingBuffer: false) clears the buffer.
              ctx2d.globalAlpha = s === 0 ? 1 : 1 / (s + 1);
              ctx2d.drawImage(srcCanvas, 0, 0, dims.width, dims.height);

              // If the post-processing draw produced an empty transparent frame, retry with direct render
              if (s === 0 && !hasVisiblePixels(targetCanvas)) {
                try {
                  if (refs.renderer.getRenderTarget() !== null) {
                    refs.renderer.setRenderTarget(null);
                  }
                  if (refs.renderer.getMRT() !== null) {
                    refs.renderer.setMRT(null);
                  }
                  hideEditorOverlays();
                  refs.renderer.render(refs.scene, refs.camera);
                  ctx2d.globalAlpha = 1;
                  ctx2d.clearRect(0, 0, dims.width, dims.height);
                  ctx2d.drawImage(srcCanvas, 0, 0, dims.width, dims.height);
                } catch {
                  // handled by caller visibility check
                }
              }

              if (s + 1 < safeSamples) {
                await yieldFrame();
              }
            }

            ctx2d.restore();
          },
          dispose: () => {
            if (disposed) return;
            disposed = true;
            try {
              refs.offlinePlayheadNorm = null;
              refs.offlineElapsedSec = null;
              refs.offlineAllowBreath = false;
              restoreEditorOverlays();
              const restoreW = Math.max(1, Math.round(prevSize.x));
              const restoreH = Math.max(1, Math.round(prevSize.y));
              refs.camera.aspect = prevAspect;
              refs.camera.updateProjectionMatrix();
              refs.renderer.setPixelRatio(prevPixelRatio);
              refs.renderer.setSize(restoreW, restoreH, false);
              refs.postPipeline?.setSize(restoreW, restoreH);
              refs.worldHandles?.grassSystem?.setDynamicViewScale(refs.liveGrassScale);
            } finally {
              refs.offlineRenderBusy = false;
            }
          },
        };
      },
      renderCinemaStill: async (settings, playheadNorm) => {
        const refs = stageRef.current;
        if (!refs || !refs.rendererReady || !refs.executeOfflineFrame) return null;

        // Wait briefly if post-processing is currently mid-compile so resize applies immediately
        let waits = 0;
        while (refs.postPipeline?.isPrecompiling() && waits < 18) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 32));
          waits++;
        }

        const startMs = performance.now();
        const actions = viewportActionsRef.current;
        const session = actions?.beginOfflineRenderSession(settings);
        if (!session) return null;

        const outCanvas = document.createElement('canvas');
        outCanvas.width = session.width;
        outCanvas.height = session.height;
        const durationSec = Math.max(0.25, stateRef.current.sceneState.duration || 5);
        try {
          await session.renderFrame({
            playheadNorm: Math.max(0, Math.min(1, playheadNorm)),
            targetCanvas: outCanvas,
            durationSec,
            dtSec: 1 / Math.max(24, settings.fps),
            samples: 1,
            shutterSpanNorm: 0,
            warmupFrames: Math.max(1, settings.stillWarmupFrames ?? 3),
            allowCameraBreath: false,
          });
          const dataUrl = outCanvas.toDataURL('image/png');
          if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
            throw new Error('Could not encode preview image from renderer.');
          }
          return {
            dataUrl,
            width: session.width,
            height: session.height,
            internalWidth: session.internalWidth,
            internalHeight: session.internalHeight,
            renderMs: Math.round(performance.now() - startMs),
            supersample: settings.supersample,
            samples: 1,
            capturedAt: Date.now(),
            playheadSec: Math.max(0, Math.min(1, playheadNorm)) * durationSec,
          };
        } finally {
          session.dispose();
        }
      },
      rescanStageSense: () => stageRef.current?.runStageSenseScan(true) ?? [],
      solveSmartSnapJoinPose: (charId, anchorId, limbChoice, opts) =>
        stageRef.current?.solveSmartSnapJoinPose(charId, anchorId, limbChoice, opts) ?? null,
      joinSmartSnapAnchor: (charId, anchorId, limbChoice, opts) =>
        stageRef.current?.joinSmartSnapAnchor(charId, anchorId, limbChoice, opts) ?? false,
      captureCustomSmartSnapJoin: (charId, anchorId, limbChoice) =>
        stageRef.current?.captureCustomSmartSnapJoin(charId, anchorId, limbChoice) ?? [],
      snapBodyMapPinToMesh: (charId, anchorId) =>
        stageRef.current?.snapBodyMapPinToMesh(charId, anchorId) ?? null,
      snapBodyMapZoneToMesh: (charId, zoneId) =>
        stageRef.current?.snapBodyMapZoneToMesh(charId, zoneId) ?? {},
    };
    return () => {
      viewportActionsRef.current = null;
    };
  }, [viewportActionsRef]);

  // Mount Three.js Viewfinder Stage
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer = createMakerRenderer(isSoftwareGl);
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 520);
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0A1F13');
    let envTex: THREE.Texture | null = null;

    const savedStudio = stateRef.current.sceneState.studioCamera;
    const initStudioPos = new THREE.Vector3(
      savedStudio?.position[0] ?? 4.8,
      savedStudio?.position[1] ?? 3.2,
      savedStudio?.position[2] ?? 6.2
    );
    const initStudioTarget = new THREE.Vector3(
      savedStudio?.target[0] ?? 0,
      savedStudio?.target[1] ?? 0.85,
      savedStudio?.target[2] ?? 0
    );
    const initStudioFov = savedStudio?.fov ?? 45;

    const camera = new THREE.PerspectiveCamera(
      initStudioFov,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 520),
      0.1,
      450
    );
    camera.position.copy(initStudioPos);

    const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 500);
    updateOrthoCameraFrustum(
      orthoCamera,
      1.15,
      container.clientWidth || 800,
      container.clientHeight || 520
    );

    const hemiLight = new THREE.HemisphereLight('#E3F7E9', '#0B1E13', 0.95);
    const rimLight = new THREE.DirectionalLight('#F3C454', 0.45);
    rimLight.position.set(-6, 4.5, -5.5);
    scene.add(hemiLight, rimLight);

    const groundGeo = new THREE.CircleGeometry(65, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#0E2819',
      roughness: 0.94,
      metalness: 0.04,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -0.01;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const gridHelper = new THREE.GridHelper(60, 60, '#E7D26A', '#E7D26A');
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    gridMats.forEach((m, idx) => {
      m.transparent = true;
      m.opacity = idx === 0 ? 0.24 : 0.11;
    });
    gridHelper.position.y = 0.004;
    scene.add(gridHelper);

    const originMarker = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.14, 0.18, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: '#F3C454',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.position.y = 0.008;
    originMarker.add(ringMesh);
    scene.add(originMarker);

    const worldContainer = new THREE.Group();
    const worldEntitiesContainer = new THREE.Group();
    const itemsContainer = new THREE.Group();
    const lightsContainer = new THREE.Group();
    const camerasContainer = new THREE.Group();
    scene.add(
      worldContainer,
      worldEntitiesContainer,
      itemsContainer,
      lightsContainer,
      camerasContainer
    );

    const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), '#F3C454');
    selectionBox.visible = false;
    scene.add(selectionBox);

    const jointIndicator = new THREE.Group();
    jointIndicator.name = 'StoryPuppetJointIndicator';

    // Tiny solid bright green dot so it marks the active joint without obscuring the body part
    const jointCoreMat = new THREE.MeshBasicMaterial({
      color: '#22FF66',
      depthTest: false,
      depthWrite: false,
    });
    const jointCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 12), jointCoreMat);
    jointCoreMesh.renderOrder = 999;
    jointIndicator.add(jointCoreMesh);

    jointIndicator.visible = false;
    scene.add(jointIndicator);

    const boneProxy = new THREE.Object3D();
    boneProxy.name = 'StoryPuppetBoneProxy';
    boneProxy.userData.isBoneProxy = true;
    scene.add(boneProxy);

    const shaftProxy = new THREE.Object3D();
    shaftProxy.name = 'StoryLightShaftProxy';
    shaftProxy.userData.isShaftProxy = true;
    scene.add(shaftProxy);
    let shaftDragStart: {
      shaftId: string;
      handleMode: ShaftHandlePart;
      mode: 'translate' | 'rotate';
      startProxyPos: THREE.Vector3;
      startProxyQuat: THREE.Quaternion;
      startTarget: [number, number, number];
      startSource: [number, number, number];
      startAnchorOffset: [number, number, number];
      startVec: THREE.Vector3;
    } | null = null;

    const pinRig = createPinPathVisualRig();
    scene.add(pinRig.root);

    const poseAssistVisuals = createPoseAssistVisualRig();
    scene.add(poseAssistVisuals.root);

    const marionetteOverlay = createMarionetteOverlayRig();
    scene.add(marionetteOverlay.root);

    const bodyCollisionVisuals = createBodyCollisionVisualRig();
    scene.add(bodyCollisionVisuals.root);

    const designerStageVisuals = createDesignerStageVisualRig();
    scene.add(designerStageVisuals.root);

    // Pre-allocated pool for solid prop colliders each frame (zero per-frame heap churn)
    const propColliderPool: ResolvedPropCollider[] = [];
    const activePropCollidersScratch: ResolvedPropCollider[] = [];
    const singlePropPreviewScratch: ResolvedPropCollider = {
      itemId: '',
      shape: 'box',
      axis: 'y',
      allowSitSurface: true,
      worldMatrix: new THREE.Matrix4(),
      invWorldMatrix: new THREE.Matrix4(),
      halfExtents: new THREE.Vector3(0.5, 0.5, 0.5),
      minWorldY: 0,
      maxWorldY: 1,
    };
    const _colInvRoot = new THREE.Matrix4();
    const _colRelMat = new THREE.Matrix4();
    const _colBox = new THREE.Box3();
    const _colTmpBox = new THREE.Box3();

    const getEntryLocalCollisionBounds = (entry: {
      group: THREE.Group;
      sig: string;
      localCollisionBounds?: { sig: string; center: THREE.Vector3; size: THREE.Vector3 };
    }): { center: THREE.Vector3; size: THREE.Vector3 } => {
      if (entry.localCollisionBounds && entry.localCollisionBounds.sig === entry.sig) {
        return entry.localCollisionBounds;
      }
      entry.group.updateMatrixWorld(true);
      _colInvRoot.copy(entry.group.matrixWorld).invert();
      _colBox.makeEmpty();
      entry.group.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!mesh.geometry.boundingBox) return;
        _colRelMat.multiplyMatrices(_colInvRoot, mesh.matrixWorld);
        _colTmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(_colRelMat);
        _colBox.union(_colTmpBox);
      });
      const center = new THREE.Vector3(0, 0.5, 0);
      const size = new THREE.Vector3(1, 1, 1);
      if (!_colBox.isEmpty()) {
        _colBox.getCenter(center);
        _colBox.getSize(size);
        size.set(Math.max(0.08, size.x), Math.max(0.08, size.y), Math.max(0.08, size.z));
      }
      entry.localCollisionBounds = { sig: entry.sig, center, size };
      return entry.localCollisionBounds;
    };

    const collectActivePropColliders = (items: StorySceneItem[]): ResolvedPropCollider[] => {
      activePropCollidersScratch.length = 0;
      let poolIdx = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind !== 'object' || !it.visible || !it.propCollider?.enabled) continue;
        const pEntry = refs.itemGroups.get(it.id);
        if (!pEntry || !pEntry.group.visible) continue;
        const bounds = getEntryLocalCollisionBounds(pEntry);
        let slot = propColliderPool[poolIdx];
        if (!slot) {
          slot = {
            itemId: '',
            shape: 'box',
            axis: 'y',
            allowSitSurface: true,
            worldMatrix: new THREE.Matrix4(),
            invWorldMatrix: new THREE.Matrix4(),
            halfExtents: new THREE.Vector3(0.5, 0.5, 0.5),
            minWorldY: 0,
            maxWorldY: 1,
          };
          propColliderPool.push(slot);
        }
        poolIdx++;
        const pc = normalizePropCollider(it.propCollider);
        resolvePropColliderWorld(it.id, pEntry.group, bounds.center, bounds.size, pc, slot);
        activePropCollidersScratch.push(slot);
      }
      return activePropCollidersScratch;
    };

    const springOverlay = new SpringBoneOverlayManager();
    scene.add(springOverlay.rootGroup);
    const springDrawer = new SpringBoneDrawer();
    const springJointProxy = new THREE.Object3D();
    springJointProxy.name = 'StorySpringJointProxy';
    springJointProxy.userData.isSpringJointProxy = true;
    scene.add(springJointProxy);
    const springRuntimes = new Map<string, SpringBoneRuntime>();
    let lastSpringResetNonce = 0;
    let lastSpringEvalPlayhead = -1;
    let springSelectedJointIdx: number | null = null;
    let springSelectedCharId: string | null = null;
    let springHoveredHandle: { charId: string; chainId: string; jointIndex: number } | null = null;
    let lastSpringHoverCheckMs = 0;
    let springJointDragState: {
      charId: string;
      chainId: string;
      jointIndex: number;
      dragPlane: THREE.Plane;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    } | null = null;
    const _springInvMat = new THREE.Matrix4();
    const _springChainToWorld = new THREE.Matrix4();
    const _springHitPt = new THREE.Vector3();
    const _springCamDir = new THREE.Vector3();
    const _springScaleVec = new THREE.Vector3();

    let transformControls!: TransformControls;
    let controls!: OrbitControls;

    const stageVolAtmo = new VolumetricAtmosphereSystem(_storyAtmoStubLevel, isSoftwareGl);
    stageVolAtmo.group.visible = false;
    scene.add(stageVolAtmo.group);

    const stageWeather = new GpuComputeWeatherSystem(isSoftwareGl ? 650 : 1500);
    stageWeather.group.visible = false;
    scene.add(stageWeather.group);

    const volumetricLightRig = new StoryVolumetricLightRig();
    scene.add(volumetricLightRig.group);

    const customShaftRig = new StoryCustomShaftRig();
    scene.add(customShaftRig.group);

    const cinemaEnvRig = new StoryCinemaEnvironmentRig();
    const canopyGoboRig = new StoryCanopyGoboRig();
    scene.add(canopyGoboRig.group);

    const stageSenseVisuals = new StoryStageSenseVisuals();
    scene.add(stageSenseVisuals.root);

    const refs = {
      renderer,
      scene,
      camera,
      orthoCamera,
      orthoHalfHeight: 1.15,
      orthoAppliedMode: 'off' as StoryOrthoViewLockMode,
      applyOrthoMode: (_mode: StoryOrthoViewLockMode) => {},
      controls,
      transformControls,
      jointIndicator,
      boneProxy,
      shaftProxy,
      pinRig,
      poseAssistVisuals,
      marionetteOverlay,
      bodyCollisionVisuals,
      designerStageVisuals,
      characterPhysicsStates: new Map<string, CharacterPhysicsState>(),
      stepOverLeadSides: new Map<string, { side: 'left' | 'right'; lockedFromEntry: boolean }>(),
      activeDraggedPin: null as {
        charId: string;
        pinId: StoryLimbPinId;
        lastWorldPos: THREE.Vector3 | null;
      } | null,
      gizmoDragging: false,
      lastGizmoDragEndMs: 0,
      hemiLight,
      rimLight,
      groundMesh,
      groundMat,
      gridHelper,
      originMarker,
      itemsContainer,
      lightsContainer,
      camerasContainer,
      worldContainer,
      worldEntitiesContainer,
      worldHandles: null as IslandSceneHandles | null,
      itemGroups: new Map<
        string,
        {
          group: THREE.Group;
          kind: 'character' | 'object' | 'audio' | 'fx';
          runtime?: StudioActorRuntime;
          fxRuntimes?: Map<string, FxEmitterRuntime>;
          sig: string;
          rigSig?: string;
          animSig?: string;
          restBonePositions: Map<string, THREE.Vector3>;
          standingHipsLocalY?: number;
          lastAutoTravel?: [number, number];
          lastMatSig: string;
        }
      >(),
      secondaryStates: new Map<
        string,
        {
          prevPos: THREE.Vector3;
          vel: THREE.Vector3;
          springEuler: THREE.Vector3;
          initialized: boolean;
        }
      >(),
      collisionCooldowns: new Map<string, number>(),
      lookFollowStates: new Map<
        string,
        {
          torsoYaw: number;
          torsoPitch: number;
          torsoRoll: number;
        }
      >(),
      dialogueTrackCache: new Map<
        string,
        { sig: string; track: StoryDialoguePerformanceTrack }
      >(),
      lightGroups: new Map<
        string,
        {
          group: THREE.Group;
          light: THREE.DirectionalLight | THREE.PointLight;
          bulbMat: THREE.MeshBasicMaterial;
          ringMat: THREE.MeshBasicMaterial;
          fixtureVisuals: THREE.Group;
          kind: 'directional' | 'point';
        }
      >(),
      cameraGroups: new Map<string, THREE.Group>(),
      selectionBox,
      camGoalPos: null as THREE.Vector3 | null,
      camGoalTarget: null as THREE.Vector3 | null,
      camGoalDist: null as number | null,
      postPipeline: null as PostProcessingPipeline | null,
      stageVolAtmo: stageVolAtmo as VolumetricAtmosphereSystem | null,
      stageWeather: stageWeather as GpuComputeWeatherSystem | null,
      volumetricLightRig: volumetricLightRig as StoryVolumetricLightRig | null,
      customShaftRig: customShaftRig as StoryCustomShaftRig | null,
      cinemaEnvRig: cinemaEnvRig as StoryCinemaEnvironmentRig | null,
      canopyGoboRig: canopyGoboRig as StoryCanopyGoboRig | null,
      isSoftwareGl,
      rendererReady: false,
      syncModKeys: (_ctrlHeld: boolean) => {},
      activeCameraIdApplied: 'studio',
      studioOrbitPose: {
        position: initStudioPos.clone(),
        target: initStudioTarget.clone(),
        fov: initStudioFov,
      },
      controlsDragging: false,
      userAdjustedCamOverride: null as { cameraId: string; playhead: number } | null,
      lastSelfWrittenCamPoseSig: null as string | null,
      applyingTimelineCam: false,
      lastCameraPoseDirty: false,
      offlineRenderBusy: false,
      offlinePlayheadNorm: null as number | null,
      offlineElapsedSec: null as number | null,
      offlineAllowBreath: false,
      liveGrassScale: 1.0,
      springOverlay: springOverlay as SpringBoneOverlayManager | null,
      stageSenseVisuals,
      stageSenseTargets: [] as StageSenseScannedTarget[],
      lastStageSenseSig: '',
      lastStageSenseScanMs: 0,
      terrainFootIkStates: new Map<
        string,
        {
          pelvisDropY: number;
          lUpperRx: number;
          lLowerRx: number;
          lFootRx: number;
          rUpperRx: number;
          rLowerRx: number;
          rFootRx: number;
          torsoPitchDeg: number;
        }
      >(),
      runStageSenseScan: (_forceNotify = false): StageSenseScannedTarget[] => [],
      solveSmartSnapJoinPose: (
        _charId: string,
        _anchorId: StoryContactAnchorId,
        _limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
        _opts?: {
          allowMirrorFallback?: boolean;
          actingDelta?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
          contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
        }
      ): {
        puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
        handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
        usedCustomJoin: boolean;
      } | null => null,
      joinSmartSnapAnchor: (
        _charId: string,
        _anchorId: StoryContactAnchorId,
        _limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
        _opts?: {
          contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
        }
      ): boolean => false,
      captureCustomSmartSnapJoin: (
        _charId: string,
        _anchorId: StoryContactAnchorId,
        _limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
      ): StoryCustomSmartSnapJoin[] => [],
      snapBodyMapPinToMesh: (
        _charId: string,
        _anchorId: StoryContactAnchorId
      ): RaycastSnapPinResult | null => null,
      snapBodyMapZoneToMesh: (
        _charId: string,
        _zoneId: StoryBodyMapZoneId
      ): Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>> => ({}),
      executeOfflineFrame: null as ((dtSec: number, allowBreath: boolean) => void) | null,
    };
    refs.runStageSenseScan = (forceNotify = false): StageSenseScannedTarget[] => {
      const cur = stateRef.current;
      const cfg = cur.sceneState.stageSense ?? DEFAULT_STAGE_SENSE_CONFIG;
      const measuredTargets = scanStageSenseTargets({
        cameraPosition: [refs.camera.position.x, refs.camera.position.y, refs.camera.position.z],
        camera: refs.camera,
        scanRadiusMeters: cfg.scanRadiusMeters,
        sceneItems: cur.sceneState.items,
        measureSceneItemBounds: (itemId) => {
          const entry = refs.itemGroups.get(itemId);
          if (!entry || !entry.group.visible) return null;
          entry.group.updateMatrixWorld(true);
          _box.setFromObject(entry.group);
          if (_box.isEmpty()) return null;
          _box.getCenter(_boxCenter);
          _box.getSize(_boxSize);
          return {
            center: [_boxCenter.x, _boxCenter.y, _boxCenter.z],
            size: [_boxSize.x, _boxSize.y, _boxSize.z],
            minY: _box.min.y,
            maxY: _box.max.y,
          };
        },
        worldImported: cur.sceneState.worldImported,
        currentLevel: cur.currentLevel,
        worldHandles: refs.worldHandles,
        overrides: cfg.overrides,
      });
      refs.stageSenseTargets = measuredTargets;
      refs.lastStageSenseScanMs = performance.now();
      refs.stageSenseVisuals.sync(
        measuredTargets,
        cfg.filterMode,
        cur.selectedStageSenseTargetId ?? null,
        Boolean(cur.isPreviewMode)
      );
      if (forceNotify || cur.onStageSenseTargetsChange) {
        cur.onStageSenseTargetsChange?.(measuredTargets);
      }
      return measuredTargets;
    };
    stageRef.current = refs;

    let ctrlHeld = false;
    let downX = 0;
    let downY = 0;
    let wasGizmoDown = false;

    const cancelCamGoal = () => {
      refs.camGoalPos = null;
      refs.camGoalTarget = null;
      refs.camGoalDist = null;
    };

    const syncCursor = (dragging = false) => {
      const domEl = refs.renderer?.domElement;
      if (!domEl) return;
      if (stateRef.current.springBoneDrawMode) {
        domEl.style.cursor = 'crosshair';
        return;
      }
      if (springJointDragState) {
        domEl.style.cursor = 'grabbing';
        return;
      }
      if (springHoveredHandle) {
        domEl.style.cursor = 'grab';
        return;
      }
      if (marionetteDotDragActive || facialPinDragState) {
        domEl.style.cursor = 'grabbing';
        return;
      }
      if (facialPinHoveredAnchor) {
        domEl.style.cursor = 'grab';
        return;
      }
      if (marionetteHoveredPart) {
        domEl.style.cursor = stateRef.current.marionetteMode ? 'grab' : 'pointer';
        return;
      }
      if (stateRef.current.pinClickMode && stateRef.current.pinClickMode !== 'none') {
        domEl.style.cursor = 'crosshair';
        return;
      }
      if (stateRef.current.viewLocked) {
        domEl.style.cursor = 'default';
        return;
      }
      const activePan = stateRef.current.panMode || ctrlHeld;
      domEl.style.cursor = activePan ? (dragging ? 'grabbing' : 'grab') : 'default';
    };

    const getActiveViewportCamera = (): THREE.Camera =>
      refs.orthoAppliedMode !== 'off' ? refs.orthoCamera : refs.camera;

    const syncModKeys = (ctrlIsHeld: boolean) => {
      ctrlHeld = ctrlIsHeld;
      if (refs.controls) {
        const locked = Boolean(stateRef.current.viewLocked);
        const orthoActive =
          (stateRef.current.orthoLockMode ?? 'off') !== 'off' ||
          refs.orthoAppliedMode !== 'off';
        refs.controls.enableRotate = !locked && !orthoActive;
        refs.controls.enablePan = !locked;
        refs.controls.enableZoom = !locked;
        refs.controls.mouseButtons.LEFT =
          stateRef.current.panMode || orthoActive ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
      }
      syncCursor(false);
    };
    refs.syncModKeys = syncModKeys;

    const onKeyDown = (ev: KeyboardEvent) => syncModKeys(ev.ctrlKey);
    const onKeyUp = (ev: KeyboardEvent) => syncModKeys(ev.ctrlKey);
    const onBlur = () => syncModKeys(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    type BoneDragContext = {
      charId: string;
      partId: StoryPuppetPartId;
      startProxyWorldPos: THREE.Vector3;
      startProxyCharPos: THREE.Vector3;
      startProxyWorldQuat: THREE.Quaternion;
      startCharWorldQuat: THREE.Quaternion;
      startOffsetQuat: THREE.Quaternion;
      startPose: StoryPuppetJointPose;
      startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
      startHandPoses?: { left?: StoryHandPose; right?: StoryHandPose };
      charWorldInv: THREE.Matrix4;
      charWorldQuatInv: THREE.Quaternion;
      // Shoulder fallback base angles when clavicle doesn't exist
      fallbackBasePose: StoryPuppetJointPose | null;
      // Aim drag (for upper limbs / head / neck / chest)
      aimCurDirChar: THREE.Vector3 | null;
      aimStartQuat: THREE.Quaternion | null;
      aimFrameQuat: THREE.Quaternion;
      // 2-bone IK drag (for hands / feet / elbows / knees)
      ikSpec: LimbIkChainSpec | null;
      ikUpperPosChar: THREE.Vector3 | null;
      ikUpperLen: number;
      ikLowerLen: number;
      ikUpperCurDirChar: THREE.Vector3 | null;
      ikLowerCurDirChar: THREE.Vector3 | null;
      ikUpperStartQuat: THREE.Quaternion | null;
      ikLowerStartQuat: THREE.Quaternion | null;
      ikPoleDirChar: THREE.Vector3 | null;
      ikAncestorQuat: THREE.Quaternion;
      ikUpperFrameQuat: THREE.Quaternion;
      ikLowerStartFrameQuat: THREE.Quaternion;
      // Palm center offset from wrist pivot when dragging leftHand/rightHand by palm dot
      palmOffsetLen: number;
      palmStartResidualChar: THREE.Vector3 | null;
    };

    let boneDragStart: BoneDragContext | null = null;
    let marionetteHoveredPart: StoryPuppetPartId | null = null;
    let facialPinHoveredAnchor: StoryContactAnchorId | null = null;
    let marionetteDotDragActive = false;
    let controllerDotPickedDown = false;
    let smartSnapDragPreview: {
      visible: boolean;
      position: THREE.Vector3;
      normal: THREE.Vector3;
      proximity: number;
      active: boolean;
      tetherFrom: THREE.Vector3 | null;
      colorHex?: string;
    } | null = null;
    const _ssCharQuat = new THREE.Quaternion();
    const _ssFwd = new THREE.Vector3(0, 0, 1);
    const _ssRight = new THREE.Vector3(1, 0, 0);
    const _ssUp = new THREE.Vector3(0, 1, 0);
    const _ssScale = new THREE.Vector3(1, 1, 1);
    const _ssPreviewPos = new THREE.Vector3();
    const _ssPreviewNorm = new THREE.Vector3();
    const _ssTetherFrom = new THREE.Vector3();
    const _ssGuidePos = new THREE.Vector3();
    const _ssGuideNorm = new THREE.Vector3();
    const _ssSnappedChar = new THREE.Vector3();
    const _ssPalmWorld = new THREE.Vector3();
    const _ssPalmChar = new THREE.Vector3();
    const _ssWristOut = new THREE.Vector3();
    const _ssIkAdjustedTarget = new THREE.Vector3();
    const resolvePalmForEntry = (
      entry: { group: THREE.Group; runtime?: StudioActorRuntime },
      side: 'left' | 'right',
      out: THREE.Vector3
    ): boolean => {
      const hNode = resolvePuppetPartBoneNode(entry, side === 'left' ? 'leftHand' : 'rightHand', true);
      if (!hNode) return false;
      const fNode = resolvePuppetPartBoneNode(
        entry,
        side === 'left' ? 'leftLowerArm' : 'rightLowerArm',
        true
      );
      resolveHandPalmCenterWorld(hNode, fNode, out);
      return true;
    };
    const resolveHeadCenterForEntry = (
      entry: { group: THREE.Group; runtime?: StudioActorRuntime },
      out: THREE.Vector3
    ): boolean => {
      const hNode = resolvePuppetPartBoneNode(entry, 'head', true);
      if (!hNode) return false;
      const nNode =
        resolveCharacterBoneNode(entry, 'neck') ??
        resolvePuppetPartBoneNode(entry, 'chest', true);
      const hipsNode = resolvePuppetPartBoneNode(entry, 'hips', true);
      resolveHeadCenterWorld(hNode, nNode, hipsNode, out);
      return true;
    };
    const _bmHeadOrigin = new THREE.Vector3();
    const _bmHeadCenter = new THREE.Vector3();
    const _bmChestPos = new THREE.Vector3();
    const _bmQuat = new THREE.Quaternion();
    const _bmScale = new THREE.Vector3();
    const _bmRight = new THREE.Vector3();
    const _bmUp = new THREE.Vector3();
    const _bmFwd = new THREE.Vector3();
    const _bmDiff = new THREE.Vector3();
    const resolveEffectiveBodyMapForEntry = (
      sceneItem: StorySceneItem,
      entry: { group: THREE.Group; runtime?: StudioActorRuntime }
    ) => {
      const cur = stateRef.current;
      const assetId =
        sceneItem.customAssetId ||
        (sceneItem.actorTarget?.kind === 'customAsset'
          ? sceneItem.actorTarget.assetId
          : sceneItem.actorTarget?.kind === 'builtInHero'
          ? cur.project?.heroCustomAssetId
          : undefined);
      const assetMeta = assetId ? cur.customAssets.find((a) => a.id === assetId) : undefined;
      const faceRig = assetMeta?.rigSettings?.proceduralFaceRig;
      let headOriginToCenterChar: [number, number, number] | undefined;
      let headRadiusChar: number | undefined;
      if (faceRig?.enabled) {
        const hNode = resolvePuppetPartBoneNode(entry, 'head', true);
        if (hNode) {
          entry.group.getWorldQuaternion(_bmQuat);
          entry.group.getWorldScale(_bmScale);
          const avgS = Math.max(0.25, (_bmScale.x + _bmScale.y + _bmScale.z) / 3);
          _bmRight.set(1, 0, 0).applyQuaternion(_bmQuat).normalize();
          _bmUp.set(0, 1, 0).applyQuaternion(_bmQuat).normalize();
          _bmFwd.set(0, 0, 1).applyQuaternion(_bmQuat).normalize();
          hNode.getWorldPosition(_bmHeadOrigin);
          if (resolveHeadCenterForEntry(entry, _bmHeadCenter)) {
            _bmDiff.subVectors(_bmHeadCenter, _bmHeadOrigin).divideScalar(avgS);
            headOriginToCenterChar = [
              _bmDiff.dot(_bmRight),
              _bmDiff.dot(_bmUp),
              _bmDiff.dot(_bmFwd),
            ];
            const cNode =
              resolvePuppetPartBoneNode(entry, 'chest', true) ??
              resolvePuppetPartBoneNode(entry, 'spine', true);
            if (cNode) {
              cNode.getWorldPosition(_bmChestPos);
              const neckSpan = _bmHeadCenter.distanceTo(_bmChestPos) / avgS;
              if (neckSpan > 0.08 && neckSpan < 1.2) {
                headRadiusChar = THREE.MathUtils.clamp(neckSpan * 0.42, 0.09, 0.28);
              }
            }
          }
        }
      }
      return resolveEffectiveCharacterBodyMap({
        assetBodyMap: assetMeta?.rigSettings?.bodyMap,
        sceneAnchorOffsets: sceneItem.poseAssist?.smartSnap?.anchorOffsets,
        faceRig,
        headOriginToCenterChar,
        headRadiusChar,
      });
    };
    let lastMarionetteHoverCheckMs = 0;
    let dotDragState: {
      charId: string;
      partDef: (typeof STORY_PUPPET_PARTS)[number];
      startClientX: number;
      startClientY: number;
      startPose: StoryPuppetJointPose;
      moved: boolean;
      mode: 'rotate' | 'translate';
      camRight: THREE.Vector3;
      camUp: THREE.Vector3;
      camForward: THREE.Vector3;
      worldUnitsPerPx: number;
      isMarionetteDot?: boolean;
    } | null = null;
    let facialPinDragState: {
      charId: string;
      anchorId: StoryContactAnchorId;
      startClientX: number;
      startClientY: number;
      startBaseOffset: [number, number, number];
      moved: boolean;
      camRight: THREE.Vector3;
      camUp: THREE.Vector3;
      camForward: THREE.Vector3;
      charRight: THREE.Vector3;
      charUp: THREE.Vector3;
      charForward: THREE.Vector3;
      avgScale: number;
      worldUnitsPerPx: number;
      mirrorPaired: boolean;
      anchorBaseWorldPos: THREE.Vector3;
      skinMeshes: THREE.Mesh[];
      lastAppliedOffset: [number, number, number];
    } | null = null;

    const round2 = (n: number) => Math.round(n * 100) / 100;
    const round1 = (n: number) => Math.round(n * 10) / 10;

    const poseToQuat = (p: Partial<StoryPuppetJointPose> | undefined): THREE.Quaternion => {
      const rx = THREE.MathUtils.degToRad(p?.rxDeg ?? 0);
      const ry = THREE.MathUtils.degToRad(p?.ryDeg ?? 0);
      const rz = THREE.MathUtils.degToRad(p?.rzDeg ?? 0);
      return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    };

    const computeLimbAncestorQuat = (
      upperPart: StoryPuppetPartId,
      poseMap: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined
    ): THREE.Quaternion => {
      const q = poseToQuat(poseMap?.hips);
      if (upperPart === 'leftArm' || upperPart === 'rightArm') {
        q.multiply(poseToQuat(poseMap?.torso));
        q.multiply(poseToQuat(poseMap?.chest));
        const shoulderPart: StoryPuppetPartId =
          upperPart === 'leftArm' ? 'leftShoulder' : 'rightShoulder';
        q.multiply(poseToQuat(poseMap?.[shoulderPart]));
      }
      return q;
    };

    const computeBoneLiveFrameQuat = (
      charEntry: { group: THREE.Group; runtime?: StudioActorRuntime },
      charWorldQuatInv: THREE.Quaternion,
      role: RigBoneRole,
      boneNode: THREE.Object3D,
      fallbackQuat: THREE.Quaternion
    ): THREE.Quaternion => {
      const rig = charEntry.runtime?.instance.proceduralRig;
      if (!rig || !boneNode.parent) return fallbackQuat.clone();
      const restParentChar = new THREE.Quaternion();
      if (!rig.getBoneParentCharQuat(role, restParentChar)) {
        return fallbackQuat.clone();
      }
      const liveParentWorld = new THREE.Quaternion();
      boneNode.parent.getWorldQuaternion(liveParentWorld);
      const liveParentChar = charWorldQuatInv.clone().multiply(liveParentWorld);
      return liveParentChar.multiply(restParentChar.invert());
    };

    const clampAnglesForPart = (
      partDef: (typeof STORY_PUPPET_PARTS)[number],
      rx: number,
      ry: number,
      rz: number,
      clamped: boolean
    ): { rxDeg: number; ryDeg: number; rzDeg: number } => ({
      rxDeg: clamped ? clampNum(round1(rx), partDef.limitsDeg.rx[0], partDef.limitsDeg.rx[1]) : round1(rx),
      ryDeg: clamped ? clampNum(round1(ry), partDef.limitsDeg.ry[0], partDef.limitsDeg.ry[1]) : round1(ry),
      rzDeg: clamped ? clampNum(round1(rz), partDef.limitsDeg.rz[0], partDef.limitsDeg.rz[1]) : round1(rz),
    });

    const captureBoneDragContext = (
      sceneItem: StorySceneItem,
      charEntry: { group: THREE.Group; runtime?: StudioActorRuntime },
      partDef: (typeof STORY_PUPPET_PARTS)[number]
    ): BoneDragContext => {
      charEntry.group.updateMatrixWorld(true);
      const charWorldInv = charEntry.group.matrixWorld.clone().invert();
      const charWorldQuat = new THREE.Quaternion();
      charEntry.group.getWorldQuaternion(charWorldQuat);
      const charWorldQuatInv = charWorldQuat.clone().invert();

      const startProxyWorldPos = refs.boneProxy.position.clone();
      const startProxyCharPos = startProxyWorldPos.clone().applyMatrix4(charWorldInv);
      const startProxyWorldQuat = refs.boneProxy.quaternion.clone();
      const startCharWorldQuat = charWorldQuat.clone();
      const targetLayer = getActiveTargetLayer(sceneItem);
      const startLayeredEval = targetLayer.isBase
        ? evaluateLayeredCharacterMotionAndFace(
            sceneItem,
            stateRef.current.playhead,
            Math.max(1, stateRef.current.sceneState.duration || 12)
          )
        : null;
      const activeLayerPose = startLayeredEval?.puppetPose ?? targetLayer.puppetPose;
      const startHandPoses =
        startLayeredEval?.handPoses ?? targetLayer.handPoses ?? sceneItem.handPoses;
      const startPose = { ...(activeLayerPose?.[partDef.id] ?? EMPTY_PUPPET_JOINT_POSE) };
      const startOffsetQuat = poseToQuat(startPose);

      const directNode = resolveCharacterBoneNode(charEntry, partDef.role);
      let fallbackBasePose: StoryPuppetJointPose | null = null;
      if (!directNode) {
        if (partDef.id === 'leftShoulder') {
          fallbackBasePose = { ...(activeLayerPose?.leftArm ?? EMPTY_PUPPET_JOINT_POSE) };
        } else if (partDef.id === 'rightShoulder') {
          fallbackBasePose = { ...(activeLayerPose?.rightArm ?? EMPTY_PUPPET_JOINT_POSE) };
        }
      }

      // Single-bone aim direction & live parent conjugation frame capture
      let aimCurDirChar: THREE.Vector3 | null = null;
      let aimStartQuat: THREE.Quaternion | null = null;
      let aimFrameQuat = new THREE.Quaternion();
      const boneNode = resolvePuppetPartBoneNode(charEntry, partDef.role, true);
      const childRole = AIM_CHILD_ROLES[partDef.id];
      const childNode = childRole ? resolveCharacterBoneNode(charEntry, childRole) : null;
      if (boneNode) {
        const fallbackAimAnc = computeLimbAncestorQuat(
          partDef.id === 'leftArm' || partDef.id === 'leftShoulder'
            ? 'leftArm'
            : partDef.id === 'rightArm' || partDef.id === 'rightShoulder'
            ? 'rightArm'
            : 'leftLeg',
          activeLayerPose
        );
        aimFrameQuat = computeBoneLiveFrameQuat(
          charEntry,
          charWorldQuatInv,
          partDef.role,
          boneNode,
          fallbackAimAnc
        );
        const bPos = new THREE.Vector3();
        boneNode.getWorldPosition(bPos).applyMatrix4(charWorldInv);
        if (childNode && childNode !== boneNode) {
          const cPos = new THREE.Vector3();
          childNode.getWorldPosition(cPos).applyMatrix4(charWorldInv);
          const dir = cPos.sub(bPos);
          if (dir.lengthSq() > 1e-6) {
            aimCurDirChar = dir.normalize();
            aimStartQuat = poseToQuat(startPose);
          }
        } else if (partDef.id === 'head' || partDef.id === 'neck' || partDef.id === 'chest') {
          aimStartQuat = poseToQuat(startPose);
          const liveDir = new THREE.Vector3(0, 1, 0);
          if (partDef.id === 'head') {
            const headCenterWorld = new THREE.Vector3();
            const headAxisWorld = new THREE.Vector3();
            const nNode =
              resolveCharacterBoneNode(charEntry, 'neck') ??
              resolvePuppetPartBoneNode(charEntry, 'chest', true);
            const hNode = resolvePuppetPartBoneNode(charEntry, 'hips', true);
            resolveHeadCenterWorld(boneNode, nNode, hNode, headCenterWorld, headAxisWorld);
            liveDir.copy(headAxisWorld).applyQuaternion(charWorldQuatInv).normalize();
          } else {
            liveDir.applyQuaternion(aimFrameQuat).normalize();
          }
          aimCurDirChar = liveDir;
        }
      }

      // 2-bone limb IK capture
      let ikSpec: LimbIkChainSpec | null = LIMB_IK_CHAINS[partDef.id] ?? null;
      let ikUpperPosChar: THREE.Vector3 | null = null;
      let ikUpperLen = 0.3;
      let ikLowerLen = 0.28;
      let ikUpperCurDirChar: THREE.Vector3 | null = null;
      let ikLowerCurDirChar: THREE.Vector3 | null = null;
      let ikUpperStartQuat: THREE.Quaternion | null = null;
      let ikLowerStartQuat: THREE.Quaternion | null = null;
      let ikPoleDirChar: THREE.Vector3 | null = null;
      let ikAncestorQuat = new THREE.Quaternion();
      let ikUpperFrameQuat = new THREE.Quaternion();
      let ikLowerStartFrameQuat = new THREE.Quaternion();
      let palmOffsetLen = 0;
      let palmStartResidualChar: THREE.Vector3 | null = null;

      if (ikSpec) {
        ikAncestorQuat = computeLimbAncestorQuat(ikSpec.upperPart, activeLayerPose);
        const uNode = resolveCharacterBoneNode(charEntry, ikSpec.upperRole);
        const lNode = resolveCharacterBoneNode(charEntry, ikSpec.lowerRole);
        const eNode = resolveCharacterBoneNode(charEntry, ikSpec.endRole);
        if (uNode && lNode && eNode) {
          const uPos = new THREE.Vector3();
          const lPos = new THREE.Vector3();
          const ePos = new THREE.Vector3();
          uNode.getWorldPosition(uPos).applyMatrix4(charWorldInv);
          lNode.getWorldPosition(lPos).applyMatrix4(charWorldInv);
          eNode.getWorldPosition(ePos).applyMatrix4(charWorldInv);
          const seg1 = lPos.clone().sub(uPos);
          const seg2 = ePos.clone().sub(lPos);
          if (seg1.lengthSq() > 1e-6 && seg2.lengthSq() > 1e-6) {
            ikUpperPosChar = uPos;
            ikUpperLen = seg1.length();
            ikLowerLen = seg2.length();
            ikUpperCurDirChar = seg1.clone().normalize();
            ikLowerCurDirChar = seg2.clone().normalize();
            ikUpperStartQuat = poseToQuat(activeLayerPose?.[ikSpec.upperPart]);
            ikLowerStartQuat = poseToQuat(activeLayerPose?.[ikSpec.lowerPart]);
            ikUpperFrameQuat = computeBoneLiveFrameQuat(
              charEntry,
              charWorldQuatInv,
              ikSpec.upperRole,
              uNode,
              ikAncestorQuat
            );
            ikLowerStartFrameQuat = computeBoneLiveFrameQuat(
              charEntry,
              charWorldQuatInv,
              ikSpec.lowerRole,
              lNode,
              ikAncestorQuat.clone().multiply(ikUpperStartQuat)
            );

            // When dragging a hand by its palm center dot (not the wrist bone pivot),
            // capture the wrist->palm distance so 2-bone IK puts the palm center on the target
            // and leaves the wrist cleanly behind it along the forearm line.
            if (partDef.id === 'leftHand' || partDef.id === 'rightHand') {
              resolveHandPalmCenterWorld(eNode, lNode, _ssPalmWorld);
              _ssPalmChar.copy(_ssPalmWorld).applyMatrix4(charWorldInv);
              const distToPalm = startProxyCharPos.distanceTo(_ssPalmChar);
              const distToWrist = startProxyCharPos.distanceTo(ePos);
              if (distToPalm <= distToWrist + 0.015) {
                const offset = _ssPalmChar.distanceTo(ePos);
                if (offset > 0.005) {
                  palmOffsetLen = offset;
                  const straightPalm = ePos
                    .clone()
                    .addScaledVector(ikLowerCurDirChar, palmOffsetLen);
                  palmStartResidualChar = startProxyCharPos.clone().sub(straightPalm);
                }
              }
            }

            // Preserve existing bend plane if limb is already meaningfully bent, blended with posture-rotated anatomical pole
            const anatPole = new THREE.Vector3(...ikSpec.poleChar)
              .applyQuaternion(ikAncestorQuat)
              .normalize();
            const chord = ePos.clone().sub(uPos);
            if (chord.lengthSq() > 1e-6) {
              const chordDir = chord.normalize();
              const midProj = lPos
                .clone()
                .sub(uPos)
                .sub(chordDir.clone().multiplyScalar(lPos.clone().sub(uPos).dot(chordDir)));
              if (midProj.length() > 0.03) {
                ikPoleDirChar = midProj.normalize().lerp(anatPole, 0.25).normalize();
              } else {
                ikPoleDirChar = anatPole;
              }
            } else {
              ikPoleDirChar = anatPole;
            }
          } else {
            ikSpec = null;
          }
        } else {
          ikSpec = null;
        }
      }

      return {
        charId: sceneItem.id,
        partId: partDef.id,
        startProxyWorldPos,
        startProxyCharPos,
        startProxyWorldQuat,
        startCharWorldQuat,
        startOffsetQuat,
        startPose,
        startPoseMap: activeLayerPose ? { ...activeLayerPose } : undefined,
        startHandPoses: startHandPoses
          ? {
              left: startHandPoses.left ? { ...startHandPoses.left } : undefined,
              right: startHandPoses.right ? { ...startHandPoses.right } : undefined,
            }
          : undefined,
        charWorldInv,
        charWorldQuatInv,
        fallbackBasePose,
        aimCurDirChar,
        aimStartQuat,
        aimFrameQuat,
        ikSpec,
        ikUpperPosChar,
        ikUpperLen,
        ikLowerLen,
        ikUpperCurDirChar,
        ikLowerCurDirChar,
        ikUpperStartQuat,
        ikLowerStartQuat,
        ikPoleDirChar,
        ikAncestorQuat,
        ikUpperFrameQuat,
        ikLowerStartFrameQuat,
        palmOffsetLen,
        palmStartResidualChar,
      };
    };

    const applyBoneTranslateTarget = (
      ctx: BoneDragContext,
      targetWorldPos: THREE.Vector3,
      sceneItem: StorySceneItem,
      partDef: (typeof STORY_PUPPET_PARTS)[number],
      cur: typeof stateRef.current
    ) => {
      if (!cur.onUpdatePuppetJoint) return;
      const clamped = sceneItem.puppetClamp !== false;
      _ikTargetChar.copy(targetWorldPos).applyMatrix4(ctx.charWorldInv);

      // 1) Root / Torso / Hips translation (supports lifting onto props/logs and Stand->Squat->Sit->Lie continuum)
      if (partDef.id === 'hips' || partDef.id === 'torso') {
        _boneDeltaPos.subVectors(_ikTargetChar, ctx.startProxyCharPos);
        const startHips = ctx.startPoseMap?.hips ?? EMPTY_PUPPET_JOINT_POSE;
        const startTorso = ctx.startPoseMap?.torso ?? EMPTY_PUPPET_JOINT_POSE;
        const baseHipX = startHips.offsetX + startTorso.offsetX;
        const baseHipY = startHips.offsetY + startTorso.offsetY;
        const baseHipZ = startHips.offsetZ + startTorso.offsetZ;
        const wasLoweredOrReclined =
          baseHipY < -0.05 || Math.abs(startHips.rxDeg) > 12 || Math.abs(startHips.rzDeg) > 12;

        const offsetX = clampNum(round2(baseHipX + _boneDeltaPos.x), -1.2, 1.2);
        const offsetY = clampNum(round2(baseHipY + _boneDeltaPos.y), -0.92, 1.2);
        const offsetZ = clampNum(round2(baseHipZ + _boneDeltaPos.z), -1.2, 1.2);

        const hipSnapCfg = normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap);
        const postureFlowEnabled =
          (cur.marionetteMode || hipSnapCfg.enabled) && hipSnapCfg.postureFlow !== false;
        if (postureFlowEnabled) {
          const continuum = evaluatePostureContinuum({
            offsetX,
            offsetY,
            offsetZ,
            wasLoweredOrReclined,
            draggedPart: partDef.id,
          });
          emitLivePostureStage(continuum.stage);
          if (cur.onBatchUpdatePuppetJoints && Object.keys(continuum.patch).length > 0) {
            cur.onBatchUpdatePuppetJoints(sceneItem.id, continuum.patch, false, true);
            return;
          }
        } else {
          emitLivePostureStage(null);
        }

        const intent = sceneItem.poseAssist?.intent ?? 'neutral';
        const coupled = computeIntentCoupledDragPatch({
          draggedPart: partDef.id,
          intent,
          hipDeltaY: offsetY,
          autoClavicle: sceneItem.poseAssist?.autoClavicle !== false,
        });
        const mergedTarget = {
          ...(coupled[partDef.id] ?? {}),
          offsetX,
          offsetY,
          offsetZ,
        };
        if (cur.onBatchUpdatePuppetJoints && Object.keys(coupled).length > 0) {
          cur.onBatchUpdatePuppetJoints(
            sceneItem.id,
            {
              ...coupled,
              [partDef.id]: mergedTarget,
            },
            false,
            true
          );
        } else {
          cur.onUpdatePuppetJoint(sceneItem.id, partDef.id, mergedTarget);
        }
        return;
      }

      // 1a) Phase 2 Lying Roll-Over: dragging either shoulder across the body while lying down
      // twists chest first while keeping hips/butt planted, then smoothly rolls pelvis past ~30 deg.
      if (
        (cur.marionetteMode || normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap).enabled) &&
        (partDef.id === 'leftShoulder' || partDef.id === 'rightShoulder')
      ) {
        const shSnapCfg = normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap);
        if (shSnapCfg.postureFlow !== false) {
          _boneDeltaPos.subVectors(_ikTargetChar, ctx.startProxyCharPos);
          const roll = evaluateLyingShoulderRoll({
            draggedPart: partDef.id,
            deltaCharX: _boneDeltaPos.x,
            deltaCharY: _boneDeltaPos.y,
            startPoseMap: ctx.startPoseMap,
          });
          if (roll.active) {
            emitLivePostureStage(roll.stage);
            if (cur.onBatchUpdatePuppetJoints && Object.keys(roll.patch).length > 0) {
              cur.onBatchUpdatePuppetJoints(sceneItem.id, roll.patch, false, true);
              return;
            }
          }
        }
      }

      // 1b) Pulling Head, Neck, or Chest:
      // - While lying on back: pulling UP or UP & TOWARD FEET curls head + upper torso upward first
      //   with the butt staying planted on the ground, then hinges into a full sit-up, and if you
      //   keep pulling up, smoothly stands back up.
      // - While standing/sitting: pulling down (Squat -> Sit) or down & back (Lie Down) moves the body naturally.
      if (partDef.id === 'head' || partDef.id === 'neck' || partDef.id === 'chest') {
        const upperSnapCfg = normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap);
        const postureFlowEnabled =
          (cur.marionetteMode || upperSnapCfg.enabled) && upperSnapCfg.postureFlow !== false;
        if (postureFlowEnabled && cur.onBatchUpdatePuppetJoints) {
          _boneDeltaPos.subVectors(_ikTargetChar, ctx.startProxyCharPos);

          const sitUp = evaluateLyingSitUpContinuum({
            draggedPart: partDef.id,
            deltaCharX: _boneDeltaPos.x,
            deltaCharY: _boneDeltaPos.y,
            deltaCharZ: _boneDeltaPos.z,
            startPoseMap: ctx.startPoseMap,
          });
          if (sitUp.active && Object.keys(sitUp.patch).length > 0) {
            emitLivePostureStage(sitUp.stage);
            cur.onBatchUpdatePuppetJoints(sceneItem.id, sitUp.patch, false, true);
            return;
          }

          const startHips = ctx.startPoseMap?.hips ?? EMPTY_PUPPET_JOINT_POSE;
          const startTorso = ctx.startPoseMap?.torso ?? EMPTY_PUPPET_JOINT_POSE;
          const baseHipX = startHips.offsetX + startTorso.offsetX;
          const baseHipY = startHips.offsetY + startTorso.offsetY;
          const baseHipZ = startHips.offsetZ + startTorso.offsetZ;
          const wasLoweredOrReclined =
            baseHipY < -0.05 || Math.abs(startHips.rxDeg) > 12 || Math.abs(startHips.rzDeg) > 12;

          const pullingDown = _boneDeltaPos.y <= -0.05;
          const pullingBack = _boneDeltaPos.z <= -0.1 && _boneDeltaPos.y <= 0.06;

          if (wasLoweredOrReclined || pullingDown || pullingBack) {
            const backPullMag = Math.max(0, -_boneDeltaPos.z);
            const drivenDeltaY =
              pullingDown || wasLoweredOrReclined
                ? _boneDeltaPos.y
                : -Math.min(0.84, Math.max(0, backPullMag - 0.06) * 1.35);

            const targetHipX = clampNum(round2(baseHipX + _boneDeltaPos.x * 0.35), -0.9, 0.9);
            const targetHipY = clampNum(round2(baseHipY + drivenDeltaY), -0.92, 0.15);
            const targetHipZ = clampNum(round2(baseHipZ + _boneDeltaPos.z), -1.1, 0.8);

            const continuum = evaluatePostureContinuum({
              offsetX: targetHipX,
              offsetY: targetHipY,
              offsetZ: targetHipZ,
              wasLoweredOrReclined,
              draggedPart: partDef.id === 'neck' ? 'head' : partDef.id,
            });
            emitLivePostureStage(continuum.stage);
            if (Object.keys(continuum.patch).length > 0) {
              cur.onBatchUpdatePuppetJoints(sceneItem.id, continuum.patch, false, true);
              return;
            }
          }
        }
      }

      // 1c) Full-Body Marionette Reach for Head, Neck & Chest (fluid spine/neck/chest lean & look)
      if (
        cur.marionetteMode &&
        cur.marionetteFullBodyReach &&
        (partDef.id === 'head' || partDef.id === 'neck' || partDef.id === 'chest')
      ) {
        const fbReach = computeMarionetteFullBodyReachPatch({
          draggedPart: partDef.id,
          targetCharPos: _ikTargetChar,
          startCharPos: ctx.startProxyCharPos,
          startPoseMap: ctx.startPoseMap,
          clamped,
        });
        if (cur.onBatchUpdatePuppetJoints && Object.keys(fbReach.patch).length > 0) {
          cur.onBatchUpdatePuppetJoints(sceneItem.id, fbReach.patch);
          return;
        }
      }

      // 2) 2-Bone IK when dragging Hand or Foot (honors Full-Body Reach, Pole Twist, Auto-Clavicle & Pose Intent)
      if (
        ctx.ikSpec &&
        (partDef.id === ctx.ikSpec.endPart) &&
        ctx.ikUpperPosChar &&
        ctx.ikUpperCurDirChar &&
        ctx.ikLowerCurDirChar &&
        ctx.ikUpperStartQuat &&
        ctx.ikLowerStartQuat &&
        ctx.ikPoleDirChar
      ) {
        const L1 = ctx.ikUpperLen;
        const L2 = ctx.ikLowerLen + ctx.palmOffsetLen;

        // Live Poser / Smart Snap: isolate selected anchor, orient wrist/palm to surface normal,
        // steer elbow/knee pole naturally, and apply scoped counterbalance without touching manual pins.
        const pinId = partDef.id as StoryLimbPinId;
        let effectiveTargetWorld = targetWorldPos;
        let smartSnapMagnetActive = false;
        let smartSnapWristPatch: Partial<StoryPuppetJointPose> | null = null;
        let smartSnapPoleBiasDeg = 0;
        let smartSnapCustomPoleAnc: [number, number, number] | null = null;
        let smartSnapCustomPoleBlend = 0;
        let smartSnapMatchedCustomJoin: StoryCustomSmartSnapJoin | null = null;
        let smartSnapMatchedAnchorId: StoryContactAnchorId | null = null;
        let smartSnapCounterbalancePatch: Partial<
          Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>
        > = {};

        const rawSmartSnap = sceneItem.poseAssist?.smartSnap;
        const smartSnapCfg = normalizeSmartSnapSettings(rawSmartSnap);
        const smartSnapActiveHere =
          cur.marionetteMode &&
          smartSnapCfg.enabled &&
          (partDef.id === 'leftHand' ||
            partDef.id === 'rightHand' ||
            partDef.id === 'leftFoot' ||
            partDef.id === 'rightFoot');

        if (smartSnapActiveHere) {
          const snapCharEntry = refs.itemGroups.get(sceneItem.id);
          if (snapCharEntry && snapCharEntry.kind === 'character') {
            snapCharEntry.group.updateMatrixWorld(true);
            snapCharEntry.group.getWorldQuaternion(_ssCharQuat);
            snapCharEntry.group.getWorldScale(_ssScale);
            _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
            _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
            _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
            const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
            const activeProps = collectActivePropColliders(cur.sceneState.items);

            const effBodyMapDrag = resolveEffectiveBodyMapForEntry(sceneItem, snapCharEntry);
            const snapRes = evaluateSmartSnapDrag({
              draggedPart: pinId,
              rawTargetWorld: targetWorldPos,
              settings: {
                ...smartSnapCfg,
                anchorOffsets: effBodyMapDrag.anchorOffsets,
              },
              resolveBoneWorldPos: (role, out) => {
                if (role === 'head') {
                  return resolveHeadCenterForEntry(snapCharEntry, out);
                }
                const bn = resolvePuppetPartBoneNode(snapCharEntry, role, true);
                if (!bn) return false;
                bn.getWorldPosition(out);
                return true;
              },
              resolvePalmWorldPos: (side, out) => resolvePalmForEntry(snapCharEntry, side, out),
              charForwardWorld: _ssFwd,
              charRightWorld: _ssRight,
              charUpWorld: _ssUp,
              charScale: avgScale,
              propColliders: activeProps,
              startPoseMap: ctx.startPoseMap,
              clamped,
            });

            if (snapRes.magnetActive) {
              smartSnapMagnetActive = true;
              effectiveTargetWorld = snapRes.snappedWorldPos;
              smartSnapWristPatch = snapRes.wristPatch;
              smartSnapPoleBiasDeg = snapRes.poleTwistBiasDeg;
              smartSnapCustomPoleAnc = snapRes.customPoleAncestorLocal;
              smartSnapCustomPoleBlend = snapRes.customPoleBlend;
              smartSnapMatchedCustomJoin = snapRes.matchedCustomJoin;
              smartSnapMatchedAnchorId = snapRes.activeAnchorId;
              _ikTargetChar.copy(effectiveTargetWorld).applyMatrix4(ctx.charWorldInv);
            }

            if (snapRes.preview.visible) {
              const anchorDef = snapRes.activeAnchorId
                ? CONTACT_ANCHOR_BY_ID[snapRes.activeAnchorId]
                : null;
              _ssPreviewPos.copy(snapRes.preview.position);
              _ssPreviewNorm.copy(snapRes.preview.normal);
              if (snapRes.preview.tetherFrom) {
                _ssTetherFrom.copy(snapRes.preview.tetherFrom);
              }
              smartSnapDragPreview = {
                visible: true,
                position: _ssPreviewPos,
                normal: _ssPreviewNorm,
                proximity: snapRes.preview.proximity,
                active: snapRes.preview.active,
                tetherFrom: snapRes.preview.tetherFrom ? _ssTetherFrom : null,
                colorHex: anchorDef ? SMART_SNAP_GROUP_COLORS[anchorDef.group] : '#5EC8F2',
              };
            } else {
              smartSnapDragPreview = null;
            }

            if (smartSnapCfg.autoCounterbalance) {
              _ssSnappedChar.copy(_ikTargetChar);
              smartSnapCounterbalancePatch = computeSmartSnapCounterbalancePatch({
                draggedPart: pinId,
                targetCharPos: _ssSnappedChar,
                startCharPos: ctx.startProxyCharPos,
                startPoseMap: ctx.startPoseMap,
                clamped,
              });
            }
          }
        } else {
          smartSnapDragPreview = null;
        }

        // When standing/walking with Feet Planted ON, keep dragged feet gliding cleanly above
        // the floor plane so hand-animating a walk cycle never pushes feet underground.
        const isGroundedPosture = isPuppetPoseSeatedOrReclined(ctx.startPoseMap);
        if (
          !smartSnapMagnetActive &&
          !isGroundedPosture &&
          sceneItem.keepFeetPlanted !== false &&
          (partDef.id === 'leftFoot' || partDef.id === 'rightFoot')
        ) {
          const footEntry = refs.itemGroups.get(sceneItem.id);
          const worldGroundY =
            cur.sceneState.worldImported && cur.currentLevel && footEntry
              ? sampleStoryWorldGroundY(
                  cur.currentLevel,
                  footEntry.group.position.x,
                  footEntry.group.position.z
                )
              : 0;
          const charBaseY = footEntry ? Math.max(worldGroundY, footEntry.group.position.y) : worldGroundY;
          const minAllowedY = Math.min(
            ctx.startProxyWorldPos.y,
            charBaseY + 0.045 * Math.max(0.25, sceneItem.scale[1] || 1)
          );
          if (effectiveTargetWorld.y < minAllowedY) {
            effectiveTargetWorld = effectiveTargetWorld.clone();
            effectiveTargetWorld.y = minAllowedY;
            _ikTargetChar.copy(effectiveTargetWorld).applyMatrix4(ctx.charWorldInv);
          }
        }

        // Preserve exact pointer-down pose if the wrist began bent, fading smoothly to zero
        // as the palm drags away or locks onto a magnetic contact anchor.
        _ssIkAdjustedTarget.copy(_ikTargetChar);
        if (ctx.palmOffsetLen > 0.005 && ctx.palmStartResidualChar && !smartSnapMagnetActive) {
          const dragDist = _ikTargetChar.distanceTo(ctx.startProxyCharPos);
          const residualFade = THREE.MathUtils.clamp(1 - dragDist / 0.14, 0, 1);
          if (residualFade > 0.001) {
            _ssIkAdjustedTarget.addScaledVector(ctx.palmStartResidualChar, -residualFade);
          }
        }

        // Optional Full-Body Reach coupling for Hands: lets clavicle, chest, torso, and hips flow into the reach!
        let fbReachPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
        const effectiveUpperPosChar = ctx.ikUpperPosChar.clone();
        if (
          cur.marionetteMode &&
          cur.marionetteFullBodyReach &&
          !sceneItem.puppetSymmetry &&
          (partDef.id === 'leftHand' || partDef.id === 'rightHand')
        ) {
          const fbReach = computeMarionetteFullBodyReachPatch({
            draggedPart: partDef.id,
            targetCharPos: _ssIkAdjustedTarget,
            startCharPos: ctx.startProxyCharPos,
            shoulderCharPos: ctx.ikUpperPosChar,
            maxArmReach: L1 + L2,
            startPoseMap: ctx.startPoseMap,
            clamped,
          });
          fbReachPatch = fbReach.patch;
          effectiveUpperPosChar.add(fbReach.shoulderShiftChar);
        }

        const pinState = sceneItem.poseAssist?.pins?.[pinId];
        const poseIntent = sceneItem.poseAssist?.intent ?? 'neutral';

        // Apply optional per-limb Pole Twist around target ray (plus natural Smart Snap elbow/knee bias)
        const poleTwistDeg =
          (pinState?.poleTwistDeg ?? sceneItem.poseAssist?.poleTwistDeg?.[pinId] ?? 0) +
          smartSnapPoleBiasDeg;
        const basePole =
          partDef.id === 'leftHand' || partDef.id === 'rightHand'
            ? computeAdaptiveArmPoleChar(
                partDef.id === 'leftHand' ? 'left' : 'right',
                effectiveUpperPosChar,
                _ssIkAdjustedTarget,
                ctx.ikAncestorQuat,
                new THREE.Vector3()
              )
            : computeAdaptiveLegPoleChar(
                partDef.id === 'leftFoot' ? 'left' : 'right',
                effectiveUpperPosChar,
                _ssIkAdjustedTarget,
                ctx.ikAncestorQuat,
                new THREE.Vector3(),
                poseIntent
              );

        // Smoothly steer elbow/knee toward the user's saved manual join arc when magnetizing
        if (smartSnapCustomPoleAnc && smartSnapCustomPoleBlend > 0.01) {
          const savedPoleChar = new THREE.Vector3(
            smartSnapCustomPoleAnc[0],
            smartSnapCustomPoleAnc[1],
            smartSnapCustomPoleAnc[2]
          )
            .applyQuaternion(ctx.ikAncestorQuat)
            .normalize();
          basePole.lerp(savedPoleChar, smartSnapCustomPoleBlend).normalize();
        }

        const solvedIk = solveExactTwoBoneCharSpaceAngles({
          upperPosChar: effectiveUpperPosChar,
          upperCurDirChar: ctx.ikUpperCurDirChar,
          lowerCurDirChar: ctx.ikLowerCurDirChar,
          upperLen: L1,
          lowerLen: ctx.ikLowerLen,
          palmOffsetLen: ctx.palmOffsetLen,
          targetChar: _ssIkAdjustedTarget,
          poleDirChar: basePole,
          poleTwistDeg,
          upperFrameQuat: ctx.ikUpperFrameQuat,
          lowerStartFrameQuat: ctx.ikLowerStartFrameQuat,
          upperStartQuat: ctx.ikUpperStartQuat,
          lowerStartQuat: ctx.ikLowerStartQuat,
        });
        if (!solvedIk) return;

        _ikMidChar.copy(solvedIk.midChar);
        _ikDirA.copy(solvedIk.dirA);
        _ikDirB.copy(solvedIk.dirB);

        if (pinState?.pinned) {
          const pinCharEntry = refs.itemGroups.get(sceneItem.id);
          if (ctx.palmOffsetLen > 0.005 && pinCharEntry) {
            // Convert the solved wrist pivot (elbow + dirB * ikLowerLen) back to world space for the pin anchor
            _ssWristOut
              .copy(_ikMidChar)
              .addScaledVector(_ikDirB, ctx.ikLowerLen)
              .applyMatrix4(pinCharEntry.group.matrixWorld);
            refs.activeDraggedPin = {
              charId: sceneItem.id,
              pinId,
              lastWorldPos: _ssWristOut.clone(),
            };
          } else {
            refs.activeDraggedPin = {
              charId: sceneItem.id,
              pinId,
              lastWorldPos: effectiveTargetWorld.clone(),
            };
          }
        }

        let upperAngles = solvedIk.upperAngles;
        let lowerAngles = solvedIk.lowerAngles;
        let customShoulderBlendPatch:
          | Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>
          | undefined;

        // When magnetizing into a user-saved custom join that has a captured full limb chain,
        // quaternion-slerp upper/lower/shoulder/wrist smoothly toward the exact saved join pose
        // so hover-snap reproduces the saved forearm axial twist, elbow arc, and palm cup 1:1.
        if (
          smartSnapMatchedCustomJoin?.savedLimbJoints &&
          smartSnapMatchedAnchorId &&
          smartSnapMatchedAnchorId !== 'propSurface' &&
          smartSnapCustomPoleBlend > 0.01
        ) {
          const snapCharEntry = refs.itemGroups.get(sceneItem.id);
          if (snapCharEntry && snapCharEntry.kind === 'character') {
            snapCharEntry.group.updateMatrixWorld(true);
            snapCharEntry.group.getWorldQuaternion(_ssCharQuat);
            snapCharEntry.group.getWorldScale(_ssScale);
            _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
            _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
            _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
            const snapAvgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
            const liveBaseAnchor = new THREE.Vector3();
            const liveBaseNorm = new THREE.Vector3();
            const okBase = resolveContactAnchorWorld(
              smartSnapMatchedAnchorId,
              (role, out) => {
                if (role === 'head') return resolveHeadCenterForEntry(snapCharEntry, out);
                const bn = resolvePuppetPartBoneNode(snapCharEntry, role, true);
                if (!bn) return false;
                bn.getWorldPosition(out);
                return true;
              },
              _ssFwd,
              _ssRight,
              _ssUp,
              snapAvgScale,
              liveBaseAnchor,
              liveBaseNorm,
              (side, out) => resolvePalmForEntry(snapCharEntry, side, out),
              smartSnapCfg.anchorOffsets
            );
            if (okBase) {
              const liveLayer = getActiveTargetLayer(sceneItem);
              const liveLayerPose = liveLayer.isBase
                ? evaluateLayeredCharacterMotionAndFace(
                    sceneItem,
                    cur.playhead,
                    Math.max(1, cur.sceneState.duration || 12)
                  ).puppetPose ?? liveLayer.puppetPose
                : liveLayer.puppetPose;
              const customBatch = solveCustomJoinLimbBatch({
                charEntry: snapCharEntry,
                limbId: pinId,
                customJoin: smartSnapMatchedCustomJoin,
                baseAnchorWorld: liveBaseAnchor,
                charWorldInv: snapCharEntry.group.matrixWorld.clone().invert(),
                charWorldQuatInv: _ssCharQuat.clone().invert(),
                charRightWorld: _ssRight,
                charUpWorld: _ssUp,
                charForwardWorld: _ssFwd,
                avgScale: snapAvgScale,
                activeLayerPose: liveLayerPose,
              });
              if (customBatch) {
                const tBlend = smartSnapCustomPoleBlend;
                const tgtUpper = customBatch[ctx.ikSpec.upperPart];
                const tgtLower = customBatch[ctx.ikSpec.lowerPart];
                const tgtEnd = customBatch[pinId];
                if (tgtUpper) {
                  upperAngles = blendJointEulerDeg(
                    upperAngles,
                    {
                      rxDeg: tgtUpper.rxDeg ?? 0,
                      ryDeg: tgtUpper.ryDeg ?? 0,
                      rzDeg: tgtUpper.rzDeg ?? 0,
                    },
                    tBlend
                  );
                }
                if (tgtLower) {
                  lowerAngles = blendJointEulerDeg(
                    lowerAngles,
                    {
                      rxDeg: tgtLower.rxDeg ?? 0,
                      ryDeg: tgtLower.ryDeg ?? 0,
                      rzDeg: tgtLower.rzDeg ?? 0,
                    },
                    tBlend
                  );
                }
                if (tgtEnd) {
                  const baseW = ctx.startPoseMap?.[partDef.id] ?? EMPTY_PUPPET_JOINT_POSE;
                  smartSnapWristPatch = blendJointEulerDeg(
                    { rxDeg: baseW.rxDeg, ryDeg: baseW.ryDeg, rzDeg: baseW.rzDeg },
                    {
                      rxDeg: tgtEnd.rxDeg ?? 0,
                      ryDeg: tgtEnd.ryDeg ?? 0,
                      rzDeg: tgtEnd.rzDeg ?? 0,
                    },
                    tBlend
                  );
                }
                const shoulderPart: StoryPuppetPartId | null =
                  pinId === 'leftHand'
                    ? 'leftShoulder'
                    : pinId === 'rightHand'
                    ? 'rightShoulder'
                    : null;
                const tgtShoulder = shoulderPart ? customBatch[shoulderPart] : undefined;
                if (shoulderPart && tgtShoulder) {
                  const baseS = ctx.startPoseMap?.[shoulderPart] ?? EMPTY_PUPPET_JOINT_POSE;
                  customShoulderBlendPatch = {
                    [shoulderPart]: blendJointEulerDeg(
                      { rxDeg: baseS.rxDeg, ryDeg: baseS.ryDeg, rzDeg: baseS.rzDeg },
                      {
                        rxDeg: tgtShoulder.rxDeg ?? 0,
                        ryDeg: tgtShoulder.ryDeg ?? 0,
                        rzDeg: tgtShoulder.rzDeg ?? 0,
                      },
                      tBlend
                    ),
                  };
                }
              }
            }
          }
        }

        // Avoid shifting the shoulder/chest post-IK when magnetized to an exact Smart Snap
        // anchor or when Full-Body Reach already drives the shoulder chain.
        const allowCoupledClavicle =
          !smartSnapMagnetActive &&
          !fbReachPatch.leftShoulder &&
          !fbReachPatch.rightShoulder &&
          sceneItem.poseAssist?.autoClavicle !== false;
        const coupled = isGroundedPosture
          ? {}
          : computeIntentCoupledDragPatch({
              draggedPart: partDef.id,
              intent: poseIntent,
              strideDeltaZ: _ikTargetChar.z - ctx.startProxyCharPos.z,
              handLiftY: _ikTargetChar.y - ctx.ikUpperPosChar.y,
              autoClavicle: allowCoupledClavicle,
              existingPose: ctx.startPoseMap,
            });

        const mergedBatch = mergePuppetPosePatches(
          smartSnapCounterbalancePatch,
          coupled,
          fbReachPatch,
          customShoulderBlendPatch,
          {
            [ctx.ikSpec.upperPart]: upperAngles,
            [ctx.ikSpec.lowerPart]: lowerAngles,
          },
          smartSnapWristPatch ? { [partDef.id]: smartSnapWristPatch } : undefined
        );

        if (cur.onBatchUpdatePuppetJoints) {
          cur.onBatchUpdatePuppetJoints(
            sceneItem.id,
            mergedBatch,
            false,
            smartSnapMagnetActive
          );
        } else {
          cur.onUpdatePuppetJoint(sceneItem.id, ctx.ikSpec.upperPart, upperAngles);
          cur.onUpdatePuppetJoint(sceneItem.id, ctx.ikSpec.lowerPart, lowerAngles);
          if (smartSnapWristPatch) {
            cur.onUpdatePuppetJoint(sceneItem.id, partDef.id, smartSnapWristPatch);
          }
        }
        if (
          cur.onUpdateHandPose &&
          smartSnapMatchedCustomJoin?.savedHandPose &&
          smartSnapCustomPoleBlend > 0.01 &&
          (partDef.id === 'leftHand' || partDef.id === 'rightHand')
        ) {
          const handSide: 'left' | 'right' = partDef.id === 'leftHand' ? 'left' : 'right';
          const fromHand = ctx.startHandPoses?.[handSide] ?? DEFAULT_HAND_POSE;
          const blendedHand = blendHandPose(
            fromHand,
            smartSnapMatchedCustomJoin.savedHandPose,
            smartSnapCustomPoleBlend
          );
          cur.onUpdateHandPose(sceneItem.id, handSide, blendedHand, false, {
            ignoreSymmetry: true,
          });
        }
        return;
      }

      // 3) Dragging Elbow / Knee Aims the Upper Bone (Shoulder / Hip) toward dragged position
      if (
        ctx.ikSpec &&
        partDef.id === ctx.ikSpec.lowerPart &&
        ctx.ikUpperPosChar &&
        ctx.ikUpperCurDirChar &&
        ctx.ikUpperStartQuat
      ) {
        const aimVec = _ikTargetChar.clone().sub(ctx.ikUpperPosChar);
        if (aimVec.lengthSq() > 1e-5) {
          aimVec.normalize();
          const frameQuat = ctx.ikUpperFrameQuat;
          const frameInv = frameQuat.clone().invert();
          _ikQuatStep.setFromUnitVectors(ctx.ikUpperCurDirChar, aimVec);
          const aimStepInFrame = frameInv.multiply(_ikQuatStep).multiply(frameQuat);
          _ikQuatResult.copy(aimStepInFrame).multiply(ctx.ikUpperStartQuat);
          _ikEulerOut.setFromQuaternion(_ikQuatResult, 'XYZ');
          const upperPartDef = STORY_PUPPET_PARTS.find((p) => p.id === ctx.ikSpec!.upperPart);
          if (upperPartDef) {
            const angles = clampAnglesForPart(
              upperPartDef,
              THREE.MathUtils.radToDeg(_ikEulerOut.x),
              THREE.MathUtils.radToDeg(_ikEulerOut.y),
              THREE.MathUtils.radToDeg(_ikEulerOut.z),
              clamped
            );
            cur.onUpdatePuppetJoint(sceneItem.id, upperPartDef.id, angles);
            return;
          }
        }
      }

      // 4) Lever-Arm Aim for Upper Arm / Thigh / Head / Neck / Chest / Shoulder
      if (ctx.aimCurDirChar && ctx.aimStartQuat) {
        _boneDeltaPos.subVectors(_ikTargetChar, ctx.startProxyCharPos);
        const leverAim = ctx.aimCurDirChar.clone().multiplyScalar(0.35).add(_boneDeltaPos);
        if (leverAim.lengthSq() > 1e-5) {
          leverAim.normalize();
          const frameQuat = ctx.aimFrameQuat;
          const frameInv = frameQuat.clone().invert();
          _ikQuatStep.setFromUnitVectors(ctx.aimCurDirChar, leverAim);
          const aimStepInFrame = frameInv.multiply(_ikQuatStep).multiply(frameQuat);
          _ikQuatResult.copy(aimStepInFrame).multiply(ctx.aimStartQuat);
          _ikEulerOut.setFromQuaternion(_ikQuatResult, 'XYZ');
          const angles = clampAnglesForPart(
            partDef,
            THREE.MathUtils.radToDeg(_ikEulerOut.x),
            THREE.MathUtils.radToDeg(_ikEulerOut.y),
            THREE.MathUtils.radToDeg(_ikEulerOut.z),
            clamped
          );
          cur.onUpdatePuppetJoint(sceneItem.id, partDef.id, angles);
          return;
        }
      }

      // Fallback translation offset
      _boneDeltaPos.subVectors(_ikTargetChar, ctx.startProxyCharPos);
      const offsetX = clampNum(round2(ctx.startPose.offsetX + _boneDeltaPos.x), -0.35, 0.35);
      const offsetY = clampNum(round2(ctx.startPose.offsetY + _boneDeltaPos.y), -0.35, 0.35);
      const offsetZ = clampNum(round2(ctx.startPose.offsetZ + _boneDeltaPos.z), -0.35, 0.35);
      cur.onUpdatePuppetJoint(sceneItem.id, partDef.id, { offsetX, offsetY, offsetZ });
    };

    /**
     * Replays a user-saved custom Smart Snap join with zero holonomy twist loss:
     * 1) Temporarily poses the limb's live skeleton into `savedLimbJoints` (restored in `finally`).
     * 2) If the wrist/palm lands within 1.5cm of the live custom target (true whenever the character
     *    moved, turned, scaled, or reset their arm), returns `savedLimbJoints` verbatim (pixel-identical!).
     * 3) If the head/torso tilted or rotated since saving, runs a minimal corrective 2-bone IK swing
     *    starting FROM `savedLimbJoints` so humeral/forearm axial twist, shoulder lift, and palm cup
     *    remain 100% intact while tracking the moved anchor.
     */
    const solveCustomJoinLimbBatch = (params: {
      charEntry: { group: THREE.Group; runtime?: StudioActorRuntime };
      limbId: StoryLimbPinId;
      customJoin: StoryCustomSmartSnapJoin;
      baseAnchorWorld: THREE.Vector3;
      charWorldInv: THREE.Matrix4;
      charWorldQuatInv: THREE.Quaternion;
      charRightWorld: THREE.Vector3;
      charUpWorld: THREE.Vector3;
      charForwardWorld: THREE.Vector3;
      avgScale: number;
      activeLayerPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined;
    }): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> | null => {
      const {
        charEntry,
        limbId,
        customJoin,
        baseAnchorWorld,
        charWorldInv,
        charWorldQuatInv,
        charRightWorld,
        charUpWorld,
        charForwardWorld,
        avgScale,
        activeLayerPose,
      } = params;
      const saved = customJoin.savedLimbJoints;
      if (!saved) return null;

      const ikSpec = LIMB_IK_CHAINS[limbId];
      if (!ikSpec) return null;
      const uNode = resolveCharacterBoneNode(charEntry, ikSpec.upperRole);
      const lNode = resolveCharacterBoneNode(charEntry, ikSpec.lowerRole);
      const eNode = resolveCharacterBoneNode(charEntry, ikSpec.endRole);
      if (!uNode || !lNode || !eNode) return null;

      const shoulderPart: StoryPuppetPartId | null =
        limbId === 'leftHand'
          ? 'leftShoulder'
          : limbId === 'rightHand'
          ? 'rightShoulder'
          : null;
      const shoulderRole: RigBoneRole | null =
        limbId === 'leftHand'
          ? 'leftShoulder'
          : limbId === 'rightHand'
          ? 'rightShoulder'
          : null;
      const sNode = shoulderRole ? resolveCharacterBoneNode(charEntry, shoulderRole) : null;

      const rig = charEntry.runtime?.instance.proceduralRig;
      const savedQuats: Array<{ node: THREE.Object3D; quat: THREE.Quaternion }> = [];
      const backupNode = (n: THREE.Object3D | null) => {
        if (n) savedQuats.push({ node: n, quat: n.quaternion.clone() });
      };
      backupNode(sNode);
      backupNode(uNode);
      backupNode(lNode);
      backupNode(eNode);

      const replaceBoneAdditive = (
        role: RigBoneRole,
        node: THREE.Object3D,
        curPose: Partial<StoryPuppetJointPose> | undefined,
        targetAngles: { rxDeg: number; ryDeg: number; rzDeg: number }
      ) => {
        const qCur = poseToQuat(curPose);
        const qTarget = poseToQuat(targetAngles);
        const rEff = new THREE.Quaternion();
        if (rig && rig.getBoneParentCharQuat(role, rEff)) {
          const qDeltaChar = qTarget.clone().multiply(qCur.clone().invert());
          const qLocal = rEff.clone().invert().multiply(qDeltaChar).multiply(rEff);
          node.quaternion.premultiply(qLocal);
        } else {
          node.quaternion.multiply(qCur.clone().invert()).multiply(qTarget);
        }
      };

      try {
        if (sNode && shoulderRole && shoulderPart && saved.shoulder) {
          replaceBoneAdditive(shoulderRole, sNode, activeLayerPose?.[shoulderPart], saved.shoulder);
        }
        replaceBoneAdditive(ikSpec.upperRole, uNode, activeLayerPose?.[ikSpec.upperPart], saved.upper);
        replaceBoneAdditive(ikSpec.lowerRole, lNode, activeLayerPose?.[ikSpec.lowerPart], saved.lower);
        replaceBoneAdditive(ikSpec.endRole, eNode, activeLayerPose?.[limbId], saved.end);
        charEntry.group.updateMatrixWorld(true);

        const useWristPivot = Boolean(customJoin.wristOffsetCharLocal);
        const targetWorld = new THREE.Vector3();
        const actualWorld = new THREE.Vector3();
        if (useWristPivot) {
          resolveCustomJoinWristWorldTarget(
            baseAnchorWorld,
            customJoin,
            charRightWorld,
            charUpWorld,
            charForwardWorld,
            avgScale,
            targetWorld
          );
          eNode.getWorldPosition(actualWorld);
        } else {
          resolveCustomJoinWorldTarget(
            baseAnchorWorld,
            customJoin,
            charRightWorld,
            charUpWorld,
            charForwardWorld,
            avgScale,
            targetWorld
          );
          if (limbId === 'leftHand' || limbId === 'rightHand') {
            resolveHandPalmCenterWorld(eNode, lNode, actualWorld);
          } else {
            eNode.getWorldPosition(actualWorld);
          }
        }

        const errMeters = actualWorld.distanceTo(targetWorld);
        const outBatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {
          [ikSpec.upperPart]: { ...saved.upper },
          [ikSpec.lowerPart]: { ...saved.lower },
          [limbId]: { ...saved.end },
        };
        if (shoulderPart && saved.shoulder) {
          outBatch[shoulderPart] = { ...saved.shoulder };
        }
        if (errMeters < 0.015 * avgScale) {
          return outBatch;
        }

        // Head or torso shifted since saving: run minimal corrective 2-bone IK starting FROM
        // `savedLimbJoints` so forearm axial twist, elbow plane, and wrist cup stay intact!
        const uPos = new THREE.Vector3();
        const lPos = new THREE.Vector3();
        const ePos = new THREE.Vector3();
        uNode.getWorldPosition(uPos).applyMatrix4(charWorldInv);
        lNode.getWorldPosition(lPos).applyMatrix4(charWorldInv);
        eNode.getWorldPosition(ePos).applyMatrix4(charWorldInv);
        const seg1 = lPos.clone().sub(uPos);
        const seg2 = ePos.clone().sub(lPos);
        if (seg1.lengthSq() < 1e-6 || seg2.lengthSq() < 1e-6) {
          return outBatch;
        }

        let palmOffsetLen = 0;
        if (!useWristPivot && (limbId === 'leftHand' || limbId === 'rightHand')) {
          resolveHandPalmCenterWorld(eNode, lNode, _ssPalmWorld);
          _ssPalmChar.copy(_ssPalmWorld).applyMatrix4(charWorldInv);
          palmOffsetLen = _ssPalmChar.distanceTo(ePos);
        }

        const posedPoseMap: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
          ...(activeLayerPose ?? {}),
          [ikSpec.upperPart]: { ...EMPTY_PUPPET_JOINT_POSE, ...saved.upper },
          [ikSpec.lowerPart]: { ...EMPTY_PUPPET_JOINT_POSE, ...saved.lower },
          [limbId]: { ...EMPTY_PUPPET_JOINT_POSE, ...saved.end },
        };
        if (shoulderPart && saved.shoulder) {
          posedPoseMap[shoulderPart] = { ...EMPTY_PUPPET_JOINT_POSE, ...saved.shoulder };
        }

        const joinAncQuat = computeLimbAncestorQuat(ikSpec.upperPart, posedPoseMap);
        const uStartQuat = poseToQuat(saved.upper);
        const lStartQuat = poseToQuat(saved.lower);
        const uFrameQuat = computeBoneLiveFrameQuat(
          charEntry,
          charWorldQuatInv,
          ikSpec.upperRole,
          uNode,
          joinAncQuat
        );
        const lStartFrameQuat = computeBoneLiveFrameQuat(
          charEntry,
          charWorldQuatInv,
          ikSpec.lowerRole,
          lNode,
          joinAncQuat.clone().multiply(uStartQuat)
        );
        const basePole = new THREE.Vector3(
          customJoin.poleAncestorLocal[0],
          customJoin.poleAncestorLocal[1],
          customJoin.poleAncestorLocal[2]
        )
          .applyQuaternion(joinAncQuat)
          .normalize();
        const targetChar = targetWorld.clone().applyMatrix4(charWorldInv);

        const refined = solveExactTwoBoneCharSpaceAngles({
          upperPosChar: uPos,
          upperCurDirChar: seg1.clone().normalize(),
          lowerCurDirChar: seg2.clone().normalize(),
          upperLen: seg1.length(),
          lowerLen: seg2.length(),
          palmOffsetLen,
          targetChar,
          poleDirChar: basePole,
          poleTwistDeg: 0,
          upperFrameQuat: uFrameQuat,
          lowerStartFrameQuat: lStartFrameQuat,
          upperStartQuat: uStartQuat,
          lowerStartQuat: lStartQuat,
        });
        if (!refined) return outBatch;

        outBatch[ikSpec.upperPart] = refined.upperAngles;
        outBatch[ikSpec.lowerPart] = refined.lowerAngles;
        return outBatch;
      } finally {
        for (const item of savedQuats) {
          item.node.quaternion.copy(item.quat);
        }
        charEntry.group.updateMatrixWorld(true);
      }
    };

    const solveSmartSnapJoinResult = (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
      opts?: {
        allowMirrorFallback?: boolean;
        actingDelta?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
        contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
      }
    ): {
      puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
      handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
      usedCustomJoin: boolean;
    } | null => {
      const cur = stateRef.current;
      const sceneItem = cur.sceneState.items.find((i) => i.id === charId);
      const charEntry = refs.itemGroups.get(charId);
      if (!sceneItem || sceneItem.kind !== 'character' || !charEntry) {
        return null;
      }
      const def = CONTACT_ANCHOR_BY_ID[anchorId];
      if (!def) return null;

      const rig = charEntry.runtime?.instance.proceduralRig;
      const targetLayer = getActiveTargetLayer(sceneItem);
      const activeLayerPose = targetLayer.isBase
        ? evaluateLayeredCharacterMotionAndFace(
            sceneItem,
            cur.playhead,
            Math.max(1, cur.sceneState.duration || 12)
          ).puppetPose ?? targetLayer.puppetPose
        : targetLayer.puppetPose;

      // Temporarily layer any Quick Beat upper-body acting delta (torso, chest, neck, head, hips)
      // BEFORE measuring anchor / shoulder world positions so contact IK hits the actual leaned pose!
      const actingQuatBackups: Array<{ node: THREE.Object3D; quat: THREE.Quaternion }> = [];
      let effectiveLayerPose = activeLayerPose;
      if (opts?.actingDelta && Object.keys(opts.actingDelta).length > 0) {
        const nextPoseMap: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
          ...(activeLayerPose ?? {}),
        };
        const actingPartToRole: Partial<Record<StoryPuppetPartId, RigBoneRole>> = {
          hips: 'hips',
          torso: 'spine',
          chest: 'chest',
          neck: 'neck',
          head: 'head',
        };
        for (const [rawPart, d] of Object.entries(opts.actingDelta) as [
          StoryPuppetPartId,
          Partial<StoryPuppetJointPose> | undefined,
        ][]) {
          if (!d) continue;
          const baseJ = nextPoseMap[rawPart] ?? EMPTY_PUPPET_JOINT_POSE;
          nextPoseMap[rawPart] = {
            rxDeg: baseJ.rxDeg + (d.rxDeg ?? 0),
            ryDeg: baseJ.ryDeg + (d.ryDeg ?? 0),
            rzDeg: baseJ.rzDeg + (d.rzDeg ?? 0),
            offsetX: baseJ.offsetX + (d.offsetX ?? 0),
            offsetY: baseJ.offsetY + (d.offsetY ?? 0),
            offsetZ: baseJ.offsetZ + (d.offsetZ ?? 0),
          };
          const role = actingPartToRole[rawPart];
          if (role) {
            const bn = resolveCharacterBoneNode(charEntry, role);
            if (bn) {
              actingQuatBackups.push({ node: bn, quat: bn.quaternion.clone() });
              const qDeltaChar = poseToQuat(d);
              const rEff = new THREE.Quaternion();
              if (rig && rig.getBoneParentCharQuat(role, rEff)) {
                const qLocal = rEff.clone().invert().multiply(qDeltaChar).multiply(rEff);
                bn.quaternion.premultiply(qLocal);
              } else {
                bn.quaternion.multiply(qDeltaChar);
              }
            }
          }
        }
        effectiveLayerPose = nextPoseMap;
      }

      try {
        charEntry.group.updateMatrixWorld(true);
        const charWorldInv = charEntry.group.matrixWorld.clone().invert();
        charEntry.group.getWorldQuaternion(_ssCharQuat);
        charEntry.group.getWorldScale(_ssScale);
        _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
        _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
        _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
        const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);

        const resolveBoneWorld = (role: RigBoneRole, out: THREE.Vector3): boolean => {
          if (role === 'head') {
            return resolveHeadCenterForEntry(charEntry, out);
          }
          const bn = resolvePuppetPartBoneNode(charEntry, role, true);
          if (!bn) return false;
          bn.getWorldPosition(out);
          return true;
        };
        const resolvePalmWorld = (side: 'left' | 'right', out: THREE.Vector3): boolean =>
          resolvePalmForEntry(charEntry, side, out);

        // Decide which limb(s) should join the chosen anchor
        let limbs: StoryLimbPinId[];
        if (limbChoice === 'bothHands') {
          limbs = ['leftHand', 'rightHand'];
        } else if (limbChoice) {
          limbs = [limbChoice];
        } else if (anchorId === 'leftPalm') {
          limbs = ['rightHand'];
        } else if (anchorId === 'rightPalm') {
          limbs = ['leftHand'];
        } else if (def.side === 'left' && def.compatibleLimbs.includes('leftHand')) {
          limbs = ['leftHand'];
        } else if (def.side === 'right' && def.compatibleLimbs.includes('rightHand')) {
          limbs = ['rightHand'];
        } else if (def.compatibleLimbs.includes('rightHand')) {
          limbs = ['rightHand'];
        } else {
          limbs = [def.compatibleLimbs[0]];
        }

        const smartSnapCfgForJoin = normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap);
        const effBodyMapJoin = resolveEffectiveBodyMapForEntry(sceneItem, charEntry);
        const anchorPosWorld = new THREE.Vector3();
        const anchorNormWorld = new THREE.Vector3();

        if (anchorId === 'propSurface') {
          const activeProps = collectActivePropColliders(cur.sceneState.items);
          const refLimb = limbs[0];
          const refPos = new THREE.Vector3();
          if (refLimb === 'leftHand' || refLimb === 'rightHand') {
            if (!resolvePalmWorld(refLimb === 'leftHand' ? 'left' : 'right', refPos)) return null;
          } else {
            if (!resolveBoneWorld(refLimb, refPos)) return null;
          }
          const hit = resolveNearestPropSurfaceAnchor(
            refPos,
            activeProps,
            3.2 * avgScale,
            anchorPosWorld,
            anchorNormWorld
          );
          if (!hit) return null;
        } else {
          const ok = resolveContactAnchorWorld(
            anchorId,
            resolveBoneWorld,
            _ssFwd,
            _ssRight,
            _ssUp,
            avgScale,
            anchorPosWorld,
            anchorNormWorld,
            resolvePalmWorld,
            effBodyMapJoin.anchorOffsets,
            effBodyMapJoin.anchorNormals
          );
          if (!ok) return null;
        }

        // If joining BOTH palms together, meet comfortably & symmetrically at chest front
        const chestWorld = new THREE.Vector3();
        const useClapMid =
          limbChoice === 'bothHands' && (anchorId === 'leftPalm' || anchorId === 'rightPalm');
        if (useClapMid && (resolveBoneWorld('chest', chestWorld) || resolveBoneWorld('spine', chestWorld))) {
          anchorPosWorld
            .copy(chestWorld)
            .addScaledVector(_ssFwd, 0.34 * avgScale)
            .addScaledVector(_ssUp, -0.02 * avgScale);
          anchorNormWorld.copy(_ssRight);
        }

        const mergedBatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
        const handPoseUpdates: Partial<Record<'left' | 'right', StoryHandPose>> = {};
        let solvedAny = false;
        let usedCustomJoin = false;

        for (const limbId of limbs) {
          const ikSpec = LIMB_IK_CHAINS[limbId];
          if (!ikSpec) continue;
          const uNode = resolveCharacterBoneNode(charEntry, ikSpec.upperRole);
          const lNode = resolveCharacterBoneNode(charEntry, ikSpec.lowerRole);
          const eNode = resolveCharacterBoneNode(charEntry, ikSpec.endRole);
          if (!uNode || !lNode || !eNode) continue;

          const uPos = new THREE.Vector3();
          const lPos = new THREE.Vector3();
          const ePos = new THREE.Vector3();
          uNode.getWorldPosition(uPos).applyMatrix4(charWorldInv);
          lNode.getWorldPosition(lPos).applyMatrix4(charWorldInv);
          eNode.getWorldPosition(ePos).applyMatrix4(charWorldInv);

          const seg1 = lPos.clone().sub(uPos);
          const seg2 = ePos.clone().sub(lPos);
          if (seg1.lengthSq() < 1e-6 || seg2.lengthSq() < 1e-6) continue;

          const L1 = seg1.length();
          let palmOffsetLen = 0;
          if (limbId === 'leftHand' || limbId === 'rightHand') {
            resolveHandPalmCenterWorld(eNode, lNode, _ssPalmWorld);
            _ssPalmChar.copy(_ssPalmWorld).applyMatrix4(charWorldInv);
            palmOffsetLen = _ssPalmChar.distanceTo(ePos);
          }

          const isFaceWideBoth =
            limbChoice === 'bothHands' && (anchorId === 'leftCheek' || anchorId === 'rightCheek');
          const effectiveAnchorId: StoryContactAnchorId = useClapMid
            ? limbId === 'leftHand'
              ? 'rightPalm'
              : 'leftPalm'
            : isFaceWideBoth
            ? limbId === 'leftHand'
              ? 'leftCheek'
              : 'rightCheek'
            : anchorId;
          const effectiveDef = CONTACT_ANCHOR_BY_ID[effectiveAnchorId] ?? def;

          // For two-handed clap/pray, never replay saved stationary-palm limb joints (they point at a side-lowered palm);
          // only inherit saved finger curl/hand pose if the user customized leftPalm/rightPalm.
          const rawCustomJoin =
            effectiveAnchorId !== 'propSurface'
              ? opts?.allowMirrorFallback
                ? lookupCustomJoinWithMirrorFallback(
                    smartSnapCfgForJoin.customJoins,
                    effectiveAnchorId,
                    limbId
                  )?.join ?? null
                : smartSnapCfgForJoin.customJoins?.[getCustomJoinKey(effectiveAnchorId, limbId)] ??
                  null
              : null;
          if (useClapMid && rawCustomJoin?.savedHandPose && (limbId === 'leftHand' || limbId === 'rightHand')) {
            handPoseUpdates[limbId === 'leftHand' ? 'left' : 'right'] = {
              ...rawCustomJoin.savedHandPose,
            };
          }
          const customJoin = useClapMid ? null : rawCustomJoin;

          const targetWorld = anchorPosWorld.clone();
          if (customJoin) {
            usedCustomJoin = true;
            if (customJoin.savedHandPose && (limbId === 'leftHand' || limbId === 'rightHand')) {
              handPoseUpdates[limbId === 'leftHand' ? 'left' : 'right'] = {
                ...customJoin.savedHandPose,
              };
            }
            const baseForCustom = anchorPosWorld.clone();
            if (isFaceWideBoth) {
              resolveContactAnchorWorld(
                effectiveAnchorId,
                resolveBoneWorld,
                _ssFwd,
                _ssRight,
                _ssUp,
                avgScale,
                baseForCustom,
                anchorNormWorld,
                resolvePalmWorld,
                effBodyMapJoin.anchorOffsets,
                effBodyMapJoin.anchorNormals
              );
            }

            // Prefer exact saved-limb replay (preserves humeral/forearm axial twist, shoulder lift,
            // and bent-wrist palm cup 1:1 while automatically refining if head/torso moved!).
            if (customJoin.savedLimbJoints) {
              const exactBatch = solveCustomJoinLimbBatch({
                charEntry,
                limbId,
                customJoin,
                baseAnchorWorld: baseForCustom,
                charWorldInv,
                charWorldQuatInv: _ssCharQuat.clone().invert(),
                charRightWorld: _ssRight,
                charUpWorld: _ssUp,
                charForwardWorld: _ssFwd,
                avgScale,
                activeLayerPose: effectiveLayerPose,
              });
              if (exactBatch) {
                Object.assign(mergedBatch, exactBatch);
                solvedAny = true;
                continue;
              }
            }

            if (customJoin.wristOffsetCharLocal) {
              resolveCustomJoinWristWorldTarget(
                baseForCustom,
                customJoin,
                _ssRight,
                _ssUp,
                _ssFwd,
                avgScale,
                targetWorld
              );
              palmOffsetLen = 0;
            } else {
              resolveCustomJoinWorldTarget(
                baseForCustom,
                customJoin,
                _ssRight,
                _ssUp,
                _ssFwd,
                avgScale,
                targetWorld
              );
            }
          } else if (useClapMid) {
            const sign = limbId === 'leftHand' ? 1 : -1;
            targetWorld.addScaledVector(_ssRight, sign * 0.022 * avgScale);
          } else if (limbChoice === 'bothHands') {
            if (isFaceWideBoth) {
              resolveContactAnchorWorld(
                effectiveAnchorId,
                resolveBoneWorld,
                _ssFwd,
                _ssRight,
                _ssUp,
                avgScale,
                targetWorld,
                anchorNormWorld,
                resolvePalmWorld,
                smartSnapCfgForJoin.anchorOffsets
              );
              targetWorld.addScaledVector(
                anchorNormWorld,
                effectiveDef.clearanceMeters * avgScale
              );
            } else {
              const sign = limbId === 'leftHand' ? 1 : -1;
              targetWorld.addScaledVector(_ssRight, sign * 0.055 * avgScale);
              targetWorld.addScaledVector(anchorNormWorld, effectiveDef.clearanceMeters * avgScale);
            }
          } else {
            targetWorld.addScaledVector(anchorNormWorld, effectiveDef.clearanceMeters * avgScale);
          }

          const targetChar = targetWorld.applyMatrix4(charWorldInv);
          const charWorldQuatInv = _ssCharQuat.clone().invert();
          const joinAncQuat = computeLimbAncestorQuat(ikSpec.upperPart, effectiveLayerPose);
          const uStartQuat = poseToQuat(effectiveLayerPose?.[ikSpec.upperPart]);
          const lStartQuat = poseToQuat(effectiveLayerPose?.[ikSpec.lowerPart]);

          const uFrameQuat = computeBoneLiveFrameQuat(
            charEntry,
            charWorldQuatInv,
            ikSpec.upperRole,
            uNode,
            joinAncQuat
          );
          const lStartFrameQuat = computeBoneLiveFrameQuat(
            charEntry,
            charWorldQuatInv,
            ikSpec.lowerRole,
            lNode,
            joinAncQuat.clone().multiply(uStartQuat)
          );

          const basePole = customJoin
            ? new THREE.Vector3(
                customJoin.poleAncestorLocal[0],
                customJoin.poleAncestorLocal[1],
                customJoin.poleAncestorLocal[2]
              )
                .applyQuaternion(joinAncQuat)
                .normalize()
            : limbId === 'leftHand' || limbId === 'rightHand'
            ? computeAdaptiveArmPoleChar(
                limbId === 'leftHand' ? 'left' : 'right',
                uPos,
                targetChar,
                joinAncQuat,
                new THREE.Vector3()
              )
            : computeAdaptiveLegPoleChar(
                limbId === 'leftFoot' ? 'left' : 'right',
                uPos,
                targetChar,
                joinAncQuat,
                new THREE.Vector3(),
                sceneItem.poseAssist?.intent ?? 'neutral'
              );
          const poleBiasDeg = customJoin ? 0 : effectiveDef.poleTwistBiasDeg?.[limbId] ?? 0;

          let solvedJoin = solveExactTwoBoneCharSpaceAngles({
            upperPosChar: uPos,
            upperCurDirChar: seg1.clone().normalize(),
            lowerCurDirChar: seg2.clone().normalize(),
            upperLen: L1,
            lowerLen: seg2.length(),
            palmOffsetLen,
            targetChar,
            poleDirChar: basePole,
            poleTwistDeg: poleBiasDeg,
            upperFrameQuat: uFrameQuat,
            lowerStartFrameQuat: lStartFrameQuat,
            upperStartQuat: uStartQuat,
            lowerStartQuat: lStartQuat,
          });
          if (!solvedJoin) continue;

          if (customJoin) {
            mergedBatch[ikSpec.upperPart] = solvedJoin.upperAngles;
            mergedBatch[ikSpec.lowerPart] = solvedJoin.lowerAngles;
            mergedBatch[limbId] = { ...customJoin.wristPose };
          } else if (limbId === 'leftHand' || limbId === 'rightHand') {
            const baseWristHint = effectiveDef.orientationHintDeg?.[limbId];
            const surface = opts?.contactSurface ?? 'palm';
            const wristHint =
              surface === 'backOfHand'
                ? {
                    rxDeg: baseWristHint?.rxDeg ?? 18,
                    ryDeg: (baseWristHint?.ryDeg ?? 0) + (limbId === 'rightHand' ? -155 : 155),
                    rzDeg: baseWristHint?.rzDeg ?? 0,
                  }
                : surface === 'fingertips'
                ? {
                    rxDeg: (baseWristHint?.rxDeg ?? 14) + 12,
                    ryDeg: baseWristHint?.ryDeg ?? 0,
                    rzDeg: baseWristHint?.rzDeg ?? 0,
                  }
                : baseWristHint;
            if (
              wristHint &&
              (Math.abs(wristHint.rxDeg) > 0.1 ||
                Math.abs(wristHint.ryDeg) > 0.1 ||
                Math.abs(wristHint.rzDeg) > 0.1)
            ) {
              // 2-pass wrist-pivot compensation: apply orientationHintDeg onto a temporary copy of
              // the limb, measure where the rotated palm center lands relative to the wrist joint,
              // and re-solve the wrist directly to `targetChar - (palm - wrist)` with palmOffsetLen=0.
              const limbBackups: Array<{ node: THREE.Object3D; quat: THREE.Quaternion }> = [
                { node: uNode, quat: uNode.quaternion.clone() },
                { node: lNode, quat: lNode.quaternion.clone() },
                { node: eNode, quat: eNode.quaternion.clone() },
              ];
              const replaceLimbBone = (
                role: RigBoneRole,
                node: THREE.Object3D,
                curPose: Partial<StoryPuppetJointPose> | undefined,
                targetAngles: { rxDeg: number; ryDeg: number; rzDeg: number }
              ) => {
                const qCur = poseToQuat(curPose);
                const qTarget = poseToQuat(targetAngles);
                const rEff = new THREE.Quaternion();
                if (rig && rig.getBoneParentCharQuat(role, rEff)) {
                  const qDeltaChar = qTarget.clone().multiply(qCur.clone().invert());
                  const qLocal = rEff.clone().invert().multiply(qDeltaChar).multiply(rEff);
                  node.quaternion.premultiply(qLocal);
                } else {
                  node.quaternion.multiply(qCur.clone().invert()).multiply(qTarget);
                }
              };
              const compensatedWristChar = targetChar.clone();
              let hasComp = false;
              try {
                replaceLimbBone(
                  ikSpec.upperRole,
                  uNode,
                  effectiveLayerPose?.[ikSpec.upperPart],
                  solvedJoin.upperAngles
                );
                replaceLimbBone(
                  ikSpec.lowerRole,
                  lNode,
                  effectiveLayerPose?.[ikSpec.lowerPart],
                  solvedJoin.lowerAngles
                );
                replaceLimbBone(
                  ikSpec.endRole,
                  eNode,
                  effectiveLayerPose?.[limbId],
                  wristHint
                );
                charEntry.group.updateMatrixWorld(true);
                const wristAfterChar = new THREE.Vector3();
                const palmAfterWorld = new THREE.Vector3();
                const palmAfterChar = new THREE.Vector3();
                eNode.getWorldPosition(wristAfterChar).applyMatrix4(charWorldInv);
                if (resolveHandPalmCenterWorld(eNode, lNode, palmAfterWorld)) {
                  palmAfterChar.copy(palmAfterWorld).applyMatrix4(charWorldInv);
                  compensatedWristChar.sub(palmAfterChar.sub(wristAfterChar));
                  hasComp = true;
                }
              } finally {
                for (const b of limbBackups) {
                  b.node.quaternion.copy(b.quat);
                }
                charEntry.group.updateMatrixWorld(true);
              }

              if (hasComp) {
                const pass2 = solveExactTwoBoneCharSpaceAngles({
                  upperPosChar: uPos,
                  upperCurDirChar: seg1.clone().normalize(),
                  lowerCurDirChar: seg2.clone().normalize(),
                  upperLen: L1,
                  lowerLen: seg2.length(),
                  palmOffsetLen: 0,
                  targetChar: compensatedWristChar,
                  poleDirChar: basePole,
                  poleTwistDeg: poleBiasDeg,
                  upperFrameQuat: uFrameQuat,
                  lowerStartFrameQuat: lStartFrameQuat,
                  upperStartQuat: uStartQuat,
                  lowerStartQuat: lStartQuat,
                });
                if (pass2) {
                  solvedJoin = pass2;
                }
              }
              mergedBatch[ikSpec.upperPart] = solvedJoin.upperAngles;
              mergedBatch[ikSpec.lowerPart] = solvedJoin.lowerAngles;
              mergedBatch[limbId] = { ...wristHint };
            } else {
              mergedBatch[ikSpec.upperPart] = solvedJoin.upperAngles;
              mergedBatch[ikSpec.lowerPart] = solvedJoin.lowerAngles;
              mergedBatch[limbId] = { rxDeg: 0, ryDeg: 0, rzDeg: 0 };
            }
          } else {
            mergedBatch[ikSpec.upperPart] = solvedJoin.upperAngles;
            mergedBatch[ikSpec.lowerPart] = solvedJoin.lowerAngles;
          }
          solvedAny = true;
        }

        if (!solvedAny) return null;
        return {
          puppetPatch: mergedBatch,
          handPoses:
            handPoseUpdates.left || handPoseUpdates.right ? handPoseUpdates : undefined,
          usedCustomJoin,
        };
      } finally {
        if (actingQuatBackups.length > 0) {
          for (const b of actingQuatBackups) {
            b.node.quaternion.copy(b.quat);
          }
          charEntry.group.updateMatrixWorld(true);
        }
      }
    };

    refs.solveSmartSnapJoinPose = (charId, anchorId, limbChoice, opts) =>
      solveSmartSnapJoinResult(charId, anchorId, limbChoice, opts);

    refs.joinSmartSnapAnchor = (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
      opts?: {
        contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
      }
    ): boolean => {
      const cur = stateRef.current;
      if (!cur.onBatchUpdatePuppetJoints) return false;
      const result = solveSmartSnapJoinResult(charId, anchorId, limbChoice, opts);
      if (!result) return false;
      cur.onBatchUpdatePuppetJoints(charId, result.puppetPatch, false, true);
      if (cur.onUpdateHandPose && result.handPoses) {
        if (result.handPoses.left) {
          cur.onUpdateHandPose(charId, 'left', result.handPoses.left, false, {
            ignoreSymmetry: true,
          });
        }
        if (result.handPoses.right) {
          cur.onUpdateHandPose(charId, 'right', result.handPoses.right, false, {
            ignoreSymmetry: true,
          });
        }
      }
      return true;
    };

    refs.snapBodyMapPinToMesh = (
      charId: string,
      anchorId: StoryContactAnchorId
    ): RaycastSnapPinResult | null => {
      const cur = stateRef.current;
      const sceneItem = cur.sceneState.items.find((i) => i.id === charId);
      const charEntry = refs.itemGroups.get(charId);
      if (!sceneItem || sceneItem.kind !== 'character' || !charEntry) return null;
      charEntry.group.updateMatrixWorld(true);
      charEntry.group.getWorldQuaternion(_ssCharQuat);
      charEntry.group.getWorldScale(_ssScale);
      _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
      _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
      _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
      const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
      const eff = resolveEffectiveBodyMapForEntry(sceneItem, charEntry);
      return raycastSnapAnchorToCharacterMesh({
        anchorId,
        characterRoot: charEntry.group,
        resolveBoneWorldPos: (role, out) => {
          if (role === 'head') return resolveHeadCenterForEntry(charEntry, out);
          const bn = resolvePuppetPartBoneNode(charEntry, role, true);
          if (!bn) return false;
          bn.getWorldPosition(out);
          return true;
        },
        resolvePalmWorldPos: (side, out) => resolvePalmForEntry(charEntry, side, out),
        charForwardWorld: _ssFwd,
        charRightWorld: _ssRight,
        charUpWorld: _ssUp,
        charScale: avgScale,
        currentOffsets: eff.anchorOffsets,
      });
    };

    refs.snapBodyMapZoneToMesh = (
      charId: string,
      zoneId: StoryBodyMapZoneId
    ): Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>> => {
      const cur = stateRef.current;
      const sceneItem = cur.sceneState.items.find((i) => i.id === charId);
      const charEntry = refs.itemGroups.get(charId);
      if (!sceneItem || sceneItem.kind !== 'character' || !charEntry) return {};
      const zoneDef = BODY_MAP_ZONE_BY_ID[zoneId];
      if (!zoneDef) return {};
      charEntry.group.updateMatrixWorld(true);
      charEntry.group.getWorldQuaternion(_ssCharQuat);
      charEntry.group.getWorldScale(_ssScale);
      _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
      _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
      _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
      const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
      const eff = resolveEffectiveBodyMapForEntry(sceneItem, charEntry);
      const skinMeshes = collectCharacterSkinMeshes(charEntry.group);
      if (skinMeshes.length === 0) return {};
      const results: Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>> = {};
      for (const anchorId of zoneDef.anchorIds) {
        const hit = raycastSnapAnchorToCharacterMesh({
          anchorId,
          characterRoot: charEntry.group,
          skinMeshes,
          resolveBoneWorldPos: (role, out) => {
            if (role === 'head') return resolveHeadCenterForEntry(charEntry, out);
            const bn = resolvePuppetPartBoneNode(charEntry, role, true);
            if (!bn) return false;
            bn.getWorldPosition(out);
            return true;
          },
          resolvePalmWorldPos: (side, out) => resolvePalmForEntry(charEntry, side, out),
          charForwardWorld: _ssFwd,
          charRightWorld: _ssRight,
          charUpWorld: _ssUp,
          charScale: avgScale,
          currentOffsets: eff.anchorOffsets,
        });
        if (hit) results[anchorId] = hit;
      }
      return results;
    };

    refs.captureCustomSmartSnapJoin = (
      charId: string,
      anchorId: StoryContactAnchorId,
      limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
    ): StoryCustomSmartSnapJoin[] => {
      const cur = stateRef.current;
      const sceneItem = cur.sceneState.items.find((i) => i.id === charId);
      const charEntry = refs.itemGroups.get(charId);
      if (!sceneItem || sceneItem.kind !== 'character' || !charEntry) return [];
      const def = CONTACT_ANCHOR_BY_ID[anchorId];
      if (!def || anchorId === 'propSurface') return [];

      charEntry.group.updateMatrixWorld(true);
      const charWorldInv = charEntry.group.matrixWorld.clone().invert();
      charEntry.group.getWorldQuaternion(_ssCharQuat);
      charEntry.group.getWorldScale(_ssScale);
      _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
      _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
      _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
      const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);

      const targetLayer = getActiveTargetLayer(sceneItem);
      const layeredEval = targetLayer.isBase
        ? evaluateLayeredCharacterMotionAndFace(
            sceneItem,
            cur.playhead,
            Math.max(1, cur.sceneState.duration || 12)
          )
        : null;
      const activeLayerPose = layeredEval?.puppetPose ?? targetLayer.puppetPose;
      const activeHandPoses =
        layeredEval?.handPoses ?? targetLayer.handPoses ?? sceneItem.handPoses;

      const resolveBoneWorld = (role: RigBoneRole, out: THREE.Vector3): boolean => {
        if (role === 'head') return resolveHeadCenterForEntry(charEntry, out);
        const bn = resolvePuppetPartBoneNode(charEntry, role, true);
        if (!bn) return false;
        bn.getWorldPosition(out);
        return true;
      };
      const resolvePalmWorld = (side: 'left' | 'right', out: THREE.Vector3): boolean =>
        resolvePalmForEntry(charEntry, side, out);

      let limbs: StoryLimbPinId[];
      if (limbChoice === 'bothHands') {
        limbs = ['leftHand', 'rightHand'];
      } else if (limbChoice) {
        limbs = [limbChoice];
      } else if (anchorId === 'leftPalm') {
        limbs = ['rightHand'];
      } else if (anchorId === 'rightPalm') {
        limbs = ['leftHand'];
      } else if (def.side === 'left' && def.compatibleLimbs.includes('leftHand')) {
        limbs = ['leftHand'];
      } else if (def.side === 'right' && def.compatibleLimbs.includes('rightHand')) {
        limbs = ['rightHand'];
      } else if (def.compatibleLimbs.includes('rightHand')) {
        limbs = ['rightHand'];
      } else {
        limbs = [def.compatibleLimbs[0]];
      }

      const smartSnapCfgForCapture = normalizeSmartSnapSettings(sceneItem.poseAssist?.smartSnap);
      const captured: StoryCustomSmartSnapJoin[] = [];
      const baseAnchorWorld = new THREE.Vector3();
      const baseAnchorNorm = new THREE.Vector3();

      for (const limbId of limbs) {
        const ikSpec = LIMB_IK_CHAINS[limbId];
        if (!ikSpec) continue;
        const uNode = resolveCharacterBoneNode(charEntry, ikSpec.upperRole);
        const lNode = resolveCharacterBoneNode(charEntry, ikSpec.lowerRole);
        const eNode = resolveCharacterBoneNode(charEntry, ikSpec.endRole);
        if (!uNode || !lNode || !eNode) continue;

        const effectiveAnchorId: StoryContactAnchorId =
          limbChoice === 'bothHands' && (anchorId === 'leftCheek' || anchorId === 'rightCheek')
            ? limbId === 'leftHand'
              ? 'leftCheek'
              : 'rightCheek'
            : anchorId;

        const effBodyMapCapture = resolveEffectiveBodyMapForEntry(sceneItem, charEntry);
        const ok = resolveContactAnchorWorld(
          effectiveAnchorId,
          resolveBoneWorld,
          _ssFwd,
          _ssRight,
          _ssUp,
          avgScale,
          baseAnchorWorld,
          baseAnchorNorm,
          resolvePalmWorld,
          effBodyMapCapture.anchorOffsets,
          effBodyMapCapture.anchorNormals
        );
        if (!ok) continue;

        const liveEndWorld = new THREE.Vector3();
        const liveWristWorld = new THREE.Vector3();
        eNode.getWorldPosition(liveWristWorld);
        if (limbId === 'leftHand' || limbId === 'rightHand') {
          resolveHandPalmCenterWorld(eNode, lNode, liveEndWorld);
        } else {
          liveEndWorld.copy(liveWristWorld);
        }

        const uPosChar = new THREE.Vector3();
        const lPosChar = new THREE.Vector3();
        const ePosChar = new THREE.Vector3();
        const wristPosChar = new THREE.Vector3();
        uNode.getWorldPosition(uPosChar).applyMatrix4(charWorldInv);
        lNode.getWorldPosition(lPosChar).applyMatrix4(charWorldInv);
        ePosChar.copy(liveEndWorld).applyMatrix4(charWorldInv);
        wristPosChar.copy(liveWristWorld).applyMatrix4(charWorldInv);

        const ancQuat = computeLimbAncestorQuat(ikSpec.upperPart, activeLayerPose);
        const shoulderPart: StoryPuppetPartId | null =
          limbId === 'leftHand'
            ? 'leftShoulder'
            : limbId === 'rightHand'
            ? 'rightShoulder'
            : null;
        const wristPose = activeLayerPose?.[limbId];

        captured.push(
          captureCustomSmartSnapJoin({
            anchorId: effectiveAnchorId,
            limbId,
            baseAnchorPosWorld: baseAnchorWorld,
            liveEndPosWorld: liveEndWorld,
            liveWristPosWorld: liveWristWorld,
            upperPosChar: uPosChar,
            lowerPosChar: lPosChar,
            endPosChar: ePosChar,
            wristPosChar,
            ancestorQuat: ancQuat,
            charRightWorld: _ssRight,
            charUpWorld: _ssUp,
            charForwardWorld: _ssFwd,
            charScale: avgScale,
            wristPose,
            savedLimbJoints: {
              shoulder: shoulderPart ? activeLayerPose?.[shoulderPart] ?? null : undefined,
              upper: activeLayerPose?.[ikSpec.upperPart] ?? null,
              lower: activeLayerPose?.[ikSpec.lowerPart] ?? null,
              end: wristPose ?? null,
            },
            savedHandPose:
              limbId === 'leftHand' || limbId === 'rightHand'
                ? {
                    ...(activeHandPoses?.[limbId === 'leftHand' ? 'left' : 'right'] ??
                      DEFAULT_HAND_POSE),
                  }
                : undefined,
          })
        );
      }

      return captured;
    };

    const commitDraggedPinAnchor = () => {
      const dragged = refs.activeDraggedPin;
      refs.activeDraggedPin = null;
      if (!dragged || !dragged.lastWorldPos) return;
      const cur = stateRef.current;
      const item = cur.sceneState.items.find((i) => i.id === dragged.charId);
      const prevPin = item?.poseAssist?.pins?.[dragged.pinId];
      if (!item || !prevPin?.pinned) return;
      cur.onUpdateSceneItem(item.id, {
        poseAssist: {
          ...(item.poseAssist ?? {}),
          pins: {
            ...(item.poseAssist?.pins ?? {}),
            [dragged.pinId]: {
              ...prevPin,
              worldPos: [
                Number(dragged.lastWorldPos.x.toFixed(3)),
                Number(dragged.lastWorldPos.y.toFixed(3)),
                Number(dragged.lastWorldPos.z.toFixed(3)),
              ],
            },
          },
        },
      });
    };

    const onGizmoDraggingChanged = (e: { value: unknown }) => {
      const dragging = Boolean(e.value);
      refs.gizmoDragging = dragging;
      if (!dragging) {
        refs.lastGizmoDragEndMs = performance.now();
        commitDraggedPinAnchor();
        boneDragStart = null;
        shaftDragStart = null;
      } else if (refs.transformControls.object?.userData.isBoneProxy) {
        const cur = stateRef.current;
        const primaryId = cur.selectedIds[0];
        const partId = cur.selectedPuppetPart;
        const sceneItem = primaryId
          ? cur.sceneState.items.find((i) => i.id === primaryId)
          : undefined;
        const charEntry = primaryId ? refs.itemGroups.get(primaryId) : undefined;
        const partDef = partId ? STORY_PUPPET_PARTS.find((p) => p.id === partId) : undefined;
        if (sceneItem && charEntry && partDef) {
          boneDragStart = captureBoneDragContext(sceneItem, charEntry, partDef);
        }
      } else if (refs.transformControls.object?.userData.isShaftProxy) {
        const cur = stateRef.current;
        const primaryId = cur.selectedIds[0];
        const shaftDef = primaryId
          ? (cur.sceneState.lightShafts ?? []).find((s) => s.id === primaryId)
          : undefined;
        if (shaftDef) {
          const ep = refs.customShaftRig?.getShaftEndpoints(shaftDef.id);
          if (ep) {
            _shaftStart.copy(ep.start);
            _shaftEnd.copy(ep.end);
          } else {
            resolveStoryLightShaftEndpoints(
              shaftDef,
              refs.itemGroups,
              _storySunDir,
              _shaftStart,
              _shaftEnd
            );
          }
          const startTarget: [number, number, number] = [
            round2(_shaftStart.x),
            round2(_shaftStart.y),
            round2(_shaftStart.z),
          ];
          const startSource: [number, number, number] = [
            round2(_shaftEnd.x),
            round2(_shaftEnd.y),
            round2(_shaftEnd.z),
          ];
          const ao = shaftDef.anchorOffset;
          const startAnchorOffset: [number, number, number] = ao ? [ao[0], ao[1], ao[2]] : [0, 0, 0];
          shaftDragStart = {
            shaftId: shaftDef.id,
            handleMode: cur.shaftHandleMode ?? 'whole',
            mode: refs.transformControls.mode === 'rotate' ? 'rotate' : 'translate',
            startProxyPos: refs.shaftProxy.position.clone(),
            startProxyQuat: refs.shaftProxy.quaternion.clone(),
            startTarget,
            startSource,
            startAnchorOffset,
            startVec: new THREE.Vector3().subVectors(_shaftEnd, _shaftStart),
          };
        }
      }
      if (refs.controls) refs.controls.enabled = !dragging;
    };

    const onGizmoObjectChange = () => {
      const obj = refs.transformControls.object;
      if (!obj) return;
      const cur = stateRef.current;
      const itemId = obj.userData.storyItemId as string | undefined;
      const lightId = obj.userData.storyLightId as string | undefined;
      const camId = obj.userData.storyCameraId as string | undefined;

      if (obj === refs.pinRig.redCross && cur.onUpdatePinPathPlan) {
        const pinCharId =
          cur.activePinCharId ??
          cur.selectedIds.find((id) => Boolean(cur.sceneState.pinPathPlans?.[id])) ??
          null;
        if (!pinCharId) return;
        cur.onUpdatePinPathPlan(pinCharId, {
          redTargetPos: [
            round2(obj.position.x),
            Math.max(0, round2(obj.position.y)),
            round2(obj.position.z),
          ],
          redTargetYawDeg: round1(
            normalizeSignedDeg(THREE.MathUtils.radToDeg(obj.rotation.y))
          ),
        });
        return;
      }

      if (obj === refs.pinRig.greenCross && cur.onUpdatePinPathPlan) {
        const pinCharId =
          cur.activePinCharId ??
          cur.selectedIds.find((id) => Boolean(cur.sceneState.pinPathPlans?.[id])) ??
          null;
        const plan = pinCharId ? cur.sceneState.pinPathPlans?.[pinCharId] : undefined;
        const pinCharEntry = pinCharId ? refs.itemGroups.get(pinCharId) : undefined;
        if (!pinCharId || !plan || !pinCharEntry) return;
        if (refs.transformControls.mode === 'rotate') {
          const greenYawOffsetDeg = round1(
            normalizeSignedDeg(
              THREE.MathUtils.radToDeg(obj.rotation.y - pinCharEntry.group.rotation.y)
            )
          );
          cur.onUpdatePinPathPlan(pinCharId, { greenYawOffsetDeg });
        } else {
          // Compute delta relative to base standing anchor in character-local space
          const baseWorld = obj.userData.baseAnchorWorld as THREE.Vector3 | undefined;
          if (baseWorld) {
            _localPos.copy(obj.position).sub(baseWorld);
            _charWorldQuatInv.copy(pinCharEntry.group.quaternion).invert();
            _localPos.applyQuaternion(_charWorldQuatInv);
            cur.onUpdatePinPathPlan(pinCharId, {
              greenLocalOffset: [
                round2(_localPos.x),
                round2(_localPos.y),
                round2(_localPos.z),
              ],
            });
          }
        }
        return;
      }

      if (obj.userData.isSpringJointProxy && cur.selectedSpringChainId && cur.onUpdateSpringBoneJoint) {
        const charId = springSelectedCharId ?? cur.selectedIds[0];
        const jIdx = springSelectedJointIdx;
        if (!charId || jIdx === null) return;
        const charEntry = refs.itemGroups.get(charId);
        const charItem = cur.sceneState.items.find((i) => i.id === charId);
        const chain = charItem?.springBoneChains?.find((c) => c.id === cur.selectedSpringChainId);
        if (!charEntry || !chain) return;

        charEntry.group.updateMatrixWorld(true);
        const rt = springRuntimes.get(charId);
        if (rt && jIdx > 0) {
          rt.computeChainToWorldMatrix(chain, charEntry.group, _springChainToWorld);
          _springInvMat.copy(_springChainToWorld).invert();
        } else {
          _springInvMat.copy(charEntry.group.matrixWorld).invert();
        }
        _springHitPt.copy(obj.position).applyMatrix4(_springInvMat);
        const nextAnchor =
          jIdx === 0 ? resolveAnchorBoneBinding(charEntry.group, obj.position) : undefined;
        cur.onUpdateSpringBoneJoint(
          charId,
          chain.id,
          jIdx,
          [
            Number(_springHitPt.x.toFixed(3)),
            Number(_springHitPt.y.toFixed(3)),
            Number(_springHitPt.z.toFixed(3)),
          ],
          nextAnchor
        );
        return;
      }

      if (obj.userData.isBoneProxy && cur.selectedPuppetPart) {
        const primaryId = cur.selectedIds[0];
        if (!primaryId) return;
        const sceneItem = cur.sceneState.items.find((i) => i.id === primaryId);
        if (!sceneItem || sceneItem.locked) return;
        const partDef = STORY_PUPPET_PARTS.find((p) => p.id === cur.selectedPuppetPart);
        if (!partDef || !cur.onUpdatePuppetJoint) return;
        const charEntry = refs.itemGroups.get(primaryId);
        if (!charEntry) return;

        if (refs.transformControls.mode === 'rotate') {
          const ctx = boneDragStart ?? captureBoneDragContext(sceneItem, charEntry, partDef);
          // deltaWorld = obj.quaternion * ctx.startProxyWorldQuat^-1
          _charWorldQuatInv.copy(ctx.startProxyWorldQuat).invert();
          _localQuat.copy(obj.quaternion).multiply(_charWorldQuatInv);
          // Convert world delta into character-root space and compose onto startOffsetQuat
          _localQuat.premultiply(ctx.charWorldQuatInv).multiply(ctx.startCharWorldQuat);
          _localQuat.multiply(ctx.startOffsetQuat);
          _boneResultEuler.setFromQuaternion(_localQuat, 'XYZ');
          const rawRx = THREE.MathUtils.radToDeg(_boneResultEuler.x);
          const rawRy = THREE.MathUtils.radToDeg(_boneResultEuler.y);
          const rawRz = THREE.MathUtils.radToDeg(_boneResultEuler.z);
          const angles = clampAnglesForPart(
            partDef,
            rawRx,
            rawRy,
            rawRz,
            sceneItem.puppetClamp !== false
          );
          cur.onUpdatePuppetJoint(primaryId, partDef.id, angles);
        } else if (refs.transformControls.mode === 'translate') {
          const ctx = boneDragStart ?? captureBoneDragContext(sceneItem, charEntry, partDef);
          applyBoneTranslateTarget(ctx, obj.position, sceneItem, partDef, cur);
        }
        return;
      }

      if (obj.userData.isShaftProxy && cur.onUpdateLightShaft && shaftDragStart) {
        const shaftDef = (cur.sceneState.lightShafts ?? []).find(
          (s) => s.id === shaftDragStart!.shaftId
        );
        if (!shaftDef || shaftDef.locked) return;
        if (shaftDragStart.mode === 'rotate') {
          _shaftQuatInv.copy(shaftDragStart.startProxyQuat).invert();
          _shaftQuat.copy(obj.quaternion).multiply(_shaftQuatInv);
          _shaftRotated.copy(shaftDragStart.startVec).applyQuaternion(_shaftQuat);
          cur.onUpdateLightShaft(shaftDef.id, {
            sourceMode: 'customLine',
            targetPos: shaftDragStart.startTarget,
            sourcePos: [
              round2(shaftDragStart.startTarget[0] + _shaftRotated.x),
              round2(shaftDragStart.startTarget[1] + _shaftRotated.y),
              round2(shaftDragStart.startTarget[2] + _shaftRotated.z),
            ],
          });
        } else {
          _shaftDelta.subVectors(obj.position, shaftDragStart.startProxyPos);
          const anchoredSun = Boolean(
            shaftDef.sourceMode === 'sun' &&
              shaftDef.anchorItemId &&
              refs.itemGroups.has(shaftDef.anchorItemId)
          );
          if (shaftDragStart.handleMode === 'whole') {
            if (anchoredSun) {
              cur.onUpdateLightShaft(shaftDef.id, {
                anchorOffset: [
                  round2(shaftDragStart.startAnchorOffset[0] + _shaftDelta.x),
                  round2(shaftDragStart.startAnchorOffset[1] + _shaftDelta.y),
                  round2(shaftDragStart.startAnchorOffset[2] + _shaftDelta.z),
                ],
              });
            } else {
              cur.onUpdateLightShaft(shaftDef.id, {
                targetPos: [
                  round2(shaftDragStart.startTarget[0] + _shaftDelta.x),
                  round2(shaftDragStart.startTarget[1] + _shaftDelta.y),
                  round2(shaftDragStart.startTarget[2] + _shaftDelta.z),
                ],
                sourcePos: [
                  round2(shaftDragStart.startSource[0] + _shaftDelta.x),
                  round2(shaftDragStart.startSource[1] + _shaftDelta.y),
                  round2(shaftDragStart.startSource[2] + _shaftDelta.z),
                ],
              });
            }
          } else if (shaftDragStart.handleMode === 'target') {
            if (anchoredSun) {
              cur.onUpdateLightShaft(shaftDef.id, {
                anchorOffset: [
                  round2(shaftDragStart.startAnchorOffset[0] + _shaftDelta.x),
                  round2(shaftDragStart.startAnchorOffset[1] + _shaftDelta.y),
                  round2(shaftDragStart.startAnchorOffset[2] + _shaftDelta.z),
                ],
              });
            } else {
              cur.onUpdateLightShaft(shaftDef.id, {
                targetPos: [
                  round2(obj.position.x),
                  round2(obj.position.y),
                  round2(obj.position.z),
                ],
              });
            }
          } else if (shaftDragStart.handleMode === 'source') {
            cur.onUpdateLightShaft(shaftDef.id, {
              sourceMode: 'customLine',
              targetPos: shaftDragStart.startTarget,
              sourcePos: [
                round2(obj.position.x),
                round2(obj.position.y),
                round2(obj.position.z),
              ],
            });
          }
        }
        return;
      }

      if (itemId) {
        const sceneItem = cur.sceneState.items.find((i) => i.id === itemId);
        if (sceneItem?.locked) return;

        // If this object or Particle FX is attached to a character bone / prop at the current playhead, convert gizmo world transform into local fit offset!
        const activeAttach =
          sceneItem && (sceneItem.kind === 'object' || sceneItem.kind === 'fx')
            ? evaluateItemAttachmentAtTime(sceneItem, cur.playhead)
            : null;
        if (sceneItem && activeAttach?.parentItemId) {
          const parentEntry = refs.itemGroups.get(activeAttach.parentItemId);
          if (parentEntry) {
            parentEntry.group.updateMatrixWorld(true);
            const jointSpec = STORY_ATTACH_JOINTS.find((j) => j.id === activeAttach.attachJoint);
            const targetNode = jointSpec?.role
              ? resolvePuppetPartBoneNode(parentEntry, jointSpec.role, true) ?? parentEntry.group
              : parentEntry.group;
            targetNode.getWorldPosition(_jointWorldPos);
            targetNode.getWorldQuaternion(_jointWorldQuat);
            _charWorldQuatInv.copy(_jointWorldQuat).invert();
            _localPos.copy(obj.position).sub(_jointWorldPos).applyQuaternion(_charWorldQuatInv);
            _localQuat.copy(_charWorldQuatInv).multiply(obj.quaternion);
            _localEuler.setFromQuaternion(_localQuat, 'XYZ');

            const nextLocalPos: [number, number, number] = [
              Number(_localPos.x.toFixed(3)),
              Number(_localPos.y.toFixed(3)),
              Number(_localPos.z.toFixed(3)),
            ];
            const nextLocalRot: [number, number, number] = [
              round1(THREE.MathUtils.radToDeg(_localEuler.x)),
              round1(THREE.MathUtils.radToDeg(_localEuler.y)),
              round1(THREE.MathUtils.radToDeg(_localEuler.z)),
            ];
            const nextScale: [number, number, number] = [
              Math.max(0.05, round2(obj.scale.x)),
              Math.max(0.05, round2(obj.scale.y)),
              Math.max(0.05, round2(obj.scale.z)),
            ];

            if (activeAttach.activeKey && sceneItem.attachmentKeys) {
              const activeKeyId = activeAttach.activeKey.id;
              cur.onUpdateSceneItem(itemId, {
                attachmentKeys: sceneItem.attachmentKeys.map((k) =>
                  k.id === activeKeyId
                    ? {
                        ...k,
                        localPosition: nextLocalPos,
                        localRotationDeg: nextLocalRot,
                        scale: nextScale,
                      }
                    : k
                ),
                scale: nextScale,
              });
            } else {
              cur.onUpdateSceneItem(itemId, {
                position: nextLocalPos,
                rotationDeg: nextLocalRot,
                scale: nextScale,
              });
            }
            return;
          }
        }

        if (
          sceneItem &&
          cur.sceneState.worldImported &&
          cur.currentLevel &&
          refs.transformControls.mode === 'translate'
        ) {
          const axis = refs.transformControls.axis;
          const isHorizontalDrag = axis === 'X' || axis === 'Z' || axis === 'XZ';
          const terrainY = sampleStoryWorldGroundY(
            cur.currentLevel,
            obj.position.x,
            obj.position.z,
            obj.position.y
          );
          if (sceneItem.kind === 'character' && sceneItem.keepFeetPlanted !== false) {
            if (isHorizontalDrag) {
              const prevTerrainY = sampleStoryWorldGroundY(
                cur.currentLevel,
                sceneItem.position[0],
                sceneItem.position[2],
                sceneItem.position[1]
              );
              const elevAbove = Math.max(0, sceneItem.position[1] - prevTerrainY);
              obj.position.y = elevAbove <= 0.15 ? terrainY : Math.max(terrainY, obj.position.y);
            } else if (obj.position.y < terrainY) {
              obj.position.y = terrainY;
            }
          } else if (sceneItem.kind === 'object' && isHorizontalDrag) {
            const prevTerrainY = sampleStoryWorldGroundY(
              cur.currentLevel,
              sceneItem.position[0],
              sceneItem.position[2]
            );
            if (Math.abs(sceneItem.position[1] - prevTerrainY) <= 0.15) {
              obj.position.y = terrainY;
            }
          }
        }
        const itemEntryForTravel = refs.itemGroups.get(itemId);
        const autoTravelX = itemEntryForTravel?.lastAutoTravel?.[0] ?? 0;
        const autoTravelZ = itemEntryForTravel?.lastAutoTravel?.[1] ?? 0;
        cur.onUpdateSceneItem(itemId, {
          position: [
            round2(obj.position.x - autoTravelX),
            round2(obj.position.y),
            round2(obj.position.z - autoTravelZ),
          ],
          rotationDeg: [
            round1(THREE.MathUtils.radToDeg(obj.rotation.x)),
            round1(THREE.MathUtils.radToDeg(obj.rotation.y)),
            round1(THREE.MathUtils.radToDeg(obj.rotation.z)),
          ],
          scale: [
            Math.max(0.05, round2(obj.scale.x)),
            Math.max(0.05, round2(obj.scale.y)),
            Math.max(0.05, round2(obj.scale.z)),
          ],
        });
      } else if (lightId) {
        const sceneLight = cur.sceneState.lights.find((l) => l.id === lightId);
        if (sceneLight?.locked) return;
        const nextPos: [number, number, number] = [
          round2(obj.position.x),
          round2(obj.position.y),
          round2(obj.position.z),
        ];
        if (sceneLight?.assignedItemId) {
          const targetEntry = refs.itemGroups.get(sceneLight.assignedItemId);
          if (targetEntry) {
            const scaleY = Math.max(0.25, Math.abs(targetEntry.group.scale.y || 1));
            const dx = obj.position.x - targetEntry.group.position.x;
            const dy = obj.position.y - (targetEntry.group.position.y + 1.0 * scaleY);
            const dz = obj.position.z - targetEntry.group.position.z;
            const dist = Math.max(0.8, Math.min(18, Math.hypot(dx, dy, dz)));
            const elDeg = THREE.MathUtils.clamp(
              THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(dy / dist, -1, 1))),
              -25,
              85
            );
            const worldAzDeg = THREE.MathUtils.radToDeg(Math.atan2(dx, dz));
            const relAzDeg =
              (((worldAzDeg - THREE.MathUtils.radToDeg(targetEntry.group.rotation.y)) % 360) +
                360) %
              360;
            cur.onUpdateLight(lightId, {
              position: nextPos,
              orbitAzimuthDeg: round1(relAzDeg),
              orbitElevationDeg: round1(elDeg),
              orbitDistance: round2(dist),
            });
            return;
          }
        }
        cur.onUpdateLight(lightId, {
          position: nextPos,
        });
      } else if (camId) {
        const sceneCam = cur.sceneState.cameras.find((c) => c.id === camId);
        if (sceneCam?.locked) return;
        cur.onUpdateCamera(camId, {
          position: [round2(obj.position.x), round2(obj.position.y), round2(obj.position.z)],
        });
      }
    };

    let pinDragState:
      | {
          kind: 'waypoint';
          charId: string;
          waypointIdx: number;
          isAutoPromote: boolean;
          virtualJoints?: [number, number][];
        }
      | {
          kind: 'redPin';
          charId: string;
        }
      | null = null;

    const raycastPinSurface = (
      clientX: number,
      clientY: number
    ): { point: [number, number, number]; targetItemId: string | null } | null => {
      const rect = refs.renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_ndc, getActiveViewportCamera());

      const surfaceTargets: THREE.Object3D[] = [];
      refs.itemGroups.forEach((entry) => {
        if (entry.group.visible && entry.kind === 'object') {
          surfaceTargets.push(entry.group);
        }
      });
      if (
        stateRef.current.sceneState.worldImported &&
        (refs.worldHandles?.terrainMesh || refs.worldHandles?.group)
      ) {
        surfaceTargets.push(refs.worldHandles.terrainMesh ?? refs.worldHandles.group);
      }

      if (surfaceTargets.length > 0) {
        const surfHits = _raycaster.intersectObjects(surfaceTargets, true);
        if (surfHits.length > 0) {
          const hit = surfHits[0];
          let hitItemId: string | null = null;
          let obj: THREE.Object3D | null = hit.object;
          while (obj) {
            if (typeof obj.userData.storyItemId === 'string') {
              hitItemId = obj.userData.storyItemId;
              break;
            }
            obj = obj.parent;
          }
          const r3 = (n: number) => Math.round(n * 1000) / 1000;
          const clampedHitY = stateRef.current.sceneState.worldImported
            ? hit.point.y
            : Math.max(0, hit.point.y);
          return {
            point: [r3(hit.point.x), r3(clampedHitY), r3(hit.point.z)],
            targetItemId: hitItemId,
          };
        }
      }

      if (_raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
        const r3 = (n: number) => Math.round(n * 1000) / 1000;
        return {
          point: [
            r3(THREE.MathUtils.clamp(_groundHit.x, -30, 30)),
            0,
            r3(THREE.MathUtils.clamp(_groundHit.z, -30, 30)),
          ],
          targetItemId: null,
        };
      }
      return null;
    };

    const _shaftCamForward = new THREE.Vector3();
    const _shaftAirPlane = new THREE.Plane();
    const _shaftAirAnchor = new THREE.Vector3();
    const _shaftAirHit = new THREE.Vector3();

    const raycastShaftDrawPoint = (
      clientX: number,
      clientY: number,
      drawState: StoryShaftDrawState
    ): [number, number, number] | null => {
      const hitSurf = raycastPinSurface(clientX, clientY);
      if (drawState.step === 'target' && hitSurf) {
        return hitSurf.point;
      }
      if (drawState.step === 'source') {
        if (hitSurf && drawState.targetPos) {
          const dy = hitSurf.point[1] - drawState.targetPos[1];
          const dist = Math.hypot(
            hitSurf.point[0] - drawState.targetPos[0],
            dy,
            hitSurf.point[2] - drawState.targetPos[2]
          );
          if (dist > 0.6 && dy > 0.25) {
            return hitSurf.point;
          }
        }
        // Fallback: intersect a vertical camera-facing plane through the target so users can aim upwards into open sky/windows/bulbs!
        const activeCam = getActiveViewportCamera();
        const rect = refs.renderer.domElement.getBoundingClientRect();
        _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        _raycaster.setFromCamera(_ndc, activeCam);
        const tgt = drawState.targetPos ?? [0, 0.2, 0];
        _shaftAirAnchor.set(tgt[0], tgt[1], tgt[2]);
        activeCam.getWorldDirection(_shaftCamForward);
        _shaftCamForward.y = 0;
        if (_shaftCamForward.lengthSq() < 0.001) _shaftCamForward.set(0, 0, -1);
        _shaftCamForward.normalize();
        _shaftAirPlane.setFromNormalAndCoplanarPoint(_shaftCamForward, _shaftAirAnchor);
        if (_raycaster.ray.intersectPlane(_shaftAirPlane, _shaftAirHit)) {
          return [
            round2(THREE.MathUtils.clamp(_shaftAirHit.x, -40, 40)),
            round2(THREE.MathUtils.clamp(_shaftAirHit.y, -5, 36)),
            round2(THREE.MathUtils.clamp(_shaftAirHit.z, -40, 40)),
          ];
        }
      }
      return hitSurf?.point ?? null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
      wasGizmoDown = refs.gizmoDragging;
      ctrlHeld = ev.ctrlKey;
      const hasOrbitMod = ev.ctrlKey || ev.metaKey || ev.shiftKey;
      const wantsPan = stateRef.current.panMode || ev.ctrlKey;
      const cur = stateRef.current;
      if (ev.button === 0 && cur.headPuppet?.mode === 'armed') {
        ev.stopPropagation();
        ev.preventDefault();
        cur.onHeadPuppetViewportClick?.('start');
        return;
      }
      if (ev.button === 0 && cur.headPuppet?.mode === 'record') {
        ev.stopPropagation();
        ev.preventDefault();
        cur.onHeadPuppetViewportClick?.('stop');
        return;
      }

      const gizmoAxisPre = (refs.transformControls as unknown as { axis?: string | null })?.axis;

      // Step A: Volume-Aware Spline Drawing for Spring Bones (Root -> Tip drag)
      if (
        ev.button === 0 &&
        cur.springBoneDrawMode &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode
      ) {
        const rect = refs.renderer.domElement.getBoundingClientRect();
        // Prefer the currently selected character, or fall back to any visible character under cursor / first character
        let targetChar =
          cur.sceneState.items.find(
            (i) => i.kind === 'character' && i.visible && cur.selectedIds.includes(i.id)
          ) ?? cur.sceneState.items.find((i) => i.kind === 'character' && i.visible);

        const activeCam = getActiveViewportCamera();
        // If multiple characters are visible, check if user clicked directly on a specific character's mesh
        const visibleChars = cur.sceneState.items.filter((i) => i.kind === 'character' && i.visible);
        if (visibleChars.length > 1) {
          _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndc, activeCam);
          let bestDist = Infinity;
          for (const vc of visibleChars) {
            const cEntry = refs.itemGroups.get(vc.id);
            if (!cEntry) continue;
            const cHits = _raycaster.intersectObject(cEntry.group, true);
            if (cHits.length > 0 && cHits[0].distance < bestDist) {
              bestDist = cHits[0].distance;
              targetChar = vc;
            }
          }
        }

        const charEntry = targetChar ? refs.itemGroups.get(targetChar.id) : null;
        if (targetChar && charEntry) {
          const started = springDrawer.beginStroke(
            targetChar.id,
            charEntry.group,
            ev.clientX,
            ev.clientY,
            rect,
            activeCam
          );
          if (started) {
            springOverlay.setDrawPreviewPoints(
              springDrawer.worldPoints,
              springDrawer.getPreviewJointsWorld(cur.springBoneDrawSegments ?? 4)
            );
            refs.gizmoDragging = true;
            if (refs.controls) refs.controls.enabled = false;
            ev.stopPropagation();
            ev.preventDefault();
            return;
          }
        }
      }

      // Step B: Direct 3D Handle Tweaking for Spring Bone joints (only when Spring Bone overlay is actively shown)
      if (
        ev.button === 0 &&
        !cur.springBoneDrawMode &&
        Boolean(cur.selectedSpringChainId) &&
        !cur.isPlaying &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode &&
        !gizmoAxisPre
      ) {
        const handleMeshes = springOverlay.getAllHandleMeshes();
        if (handleMeshes.length > 0) {
          const activeCam = getActiveViewportCamera();
          const rect = refs.renderer.domElement.getBoundingClientRect();
          _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndc, activeCam);
          const jHits = _raycaster.intersectObjects(handleMeshes, false);
          if (jHits.length > 0) {
            const meta = jHits[0].object.userData as Partial<SpringJointHandleMeta>;
            if (meta.isSpringJointHandle && meta.charId && meta.chainId && typeof meta.jointIndex === 'number') {
              springSelectedCharId = meta.charId;
              springSelectedJointIdx = meta.jointIndex;
              cur.onSelectSpringBoneChain?.(meta.charId, meta.chainId);
              cur.onSelectSpringBoneJoint?.(meta.jointIndex);
              activeCam.getWorldDirection(_springCamDir);
              const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
                _springCamDir,
                jHits[0].object.position
              );
              springJointDragState = {
                charId: meta.charId,
                chainId: meta.chainId,
                jointIndex: meta.jointIndex,
                dragPlane,
                startClientX: ev.clientX,
                startClientY: ev.clientY,
                moved: false,
              };
              refs.gizmoDragging = true;
              if (refs.controls) refs.controls.enabled = false;
              syncCursor(true);
              ev.stopPropagation();
              ev.preventDefault();
              return;
            }
          }
        }
      }
      const gizmoAxis = (refs.transformControls as unknown as { axis?: string | null })?.axis;

      // Dragging Red Target Pin or Waypoint Handle in 3D Viewport
      if (
        ev.button === 0 &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode &&
        cur.pinClickMode === 'none' &&
        refs.pinRig.root.visible &&
        !refs.gizmoDragging &&
        !gizmoAxis &&
        cur.onUpdatePinPathPlan
      ) {
        const pinCharId =
          cur.activePinCharId ??
          cur.selectedIds.find((id) => Boolean(cur.sceneState.pinPathPlans?.[id])) ??
          null;
        const plan = pinCharId ? cur.sceneState.pinPathPlans?.[pinCharId] : undefined;
        if (pinCharId && plan && plan.enabled && plan.showInViewport) {
          const rect = refs.renderer.domElement.getBoundingClientRect();
          _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndc, getActiveViewportCamera());

          if (refs.pinRig.waypointMeshes.length > 0) {
            const wpHits = _raycaster.intersectObjects(refs.pinRig.waypointMeshes, false);
            if (wpHits.length > 0) {
              const hitMesh = wpHits[0].object;
              const wpIdx = typeof hitMesh.userData.pinWaypointIdx === 'number'
                ? hitMesh.userData.pinWaypointIdx
                : -1;
              if (wpIdx >= 0) {
                pinDragState = {
                  kind: 'waypoint',
                  charId: pinCharId,
                  waypointIdx: wpIdx,
                  isAutoPromote: Boolean(hitMesh.userData.isAutoDetour),
                  virtualJoints: Array.isArray(hitMesh.userData.virtualJoints)
                    ? (hitMesh.userData.virtualJoints as [number, number][])
                    : undefined,
                };
                refs.gizmoDragging = true;
                if (refs.controls) refs.controls.enabled = false;
                ev.stopPropagation();
                return;
              }
            }
          }

          const greenHits = _raycaster.intersectObject(refs.pinRig.greenCross, true);
          if (greenHits.length > 0 && cur.onSelectPinTarget) {
            cur.onSelectPinTarget(cur.selectedPinTarget === 'green' ? 'none' : 'green');
            ev.stopPropagation();
            return;
          }

          const redHits = _raycaster.intersectObject(refs.pinRig.redCross, true);
          if (redHits.length > 0) {
            cur.onSelectPinTarget?.('red');
            pinDragState = {
              kind: 'redPin',
              charId: pinCharId,
            };
            refs.gizmoDragging = true;
            if (refs.controls) refs.controls.enabled = false;
            ev.stopPropagation();
            return;
          }
        }
      }

      // Facial Smart Snap Pin Adjust Mode: allow direct 3D dragging of Body Map / Facial pins
      if (
        ev.button === 0 &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode &&
        cur.marionetteMode &&
        cur.smartSnapPinAdjustActive &&
        refs.marionetteOverlay.root.visible &&
        refs.marionetteOverlay.facialPinsGroup.visible &&
        !refs.gizmoDragging &&
        cur.selectedIds[0]
      ) {
        const primaryId = cur.selectedIds[0];
        const sceneItem = cur.sceneState.items.find((i) => i.id === primaryId);
        const charEntry = refs.itemGroups.get(primaryId);
        if (sceneItem && sceneItem.kind === 'character' && !sceneItem.locked && charEntry) {
          const activeCam = getActiveViewportCamera();
          const rect = refs.renderer.domElement.getBoundingClientRect();
          const hitAnchor = pickClosestFacialPinScreenSpace(
            ev.clientX,
            ev.clientY,
            rect,
            activeCam,
            refs.marionetteOverlay,
            24
          );
          const pinVis = hitAnchor ? refs.marionetteOverlay.facialPins.get(hitAnchor) : undefined;
          if (hitAnchor && pinVis && pinVis.visible) {
            cur.onSelectSmartSnapAnchor?.(primaryId, hitAnchor);
            charEntry.group.updateMatrixWorld(true);
            const charQuat = new THREE.Quaternion();
            const charScale = new THREE.Vector3();
            charEntry.group.getWorldQuaternion(charQuat);
            charEntry.group.getWorldScale(charScale);
            const charRight = new THREE.Vector3(1, 0, 0).applyQuaternion(charQuat).normalize();
            const charUp = new THREE.Vector3(0, 1, 0).applyQuaternion(charQuat).normalize();
            const charForward = new THREE.Vector3(0, 0, 1).applyQuaternion(charQuat).normalize();
            const avgScale = Math.max(0.25, (charScale.x + charScale.y + charScale.z) / 3);
            const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(activeCam.quaternion);
            const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(activeCam.quaternion);
            const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(activeCam.quaternion);
            const worldUnitsPerPx = computeWorldUnitsPerPixel(activeCam, pinVis.worldPos, rect.height);
            const effBodyMapClick = resolveEffectiveBodyMapForEntry(sceneItem, charEntry);
            const startOff = effBodyMapClick.anchorOffsets?.[hitAnchor] ?? [0, 0, 0];
            const anchorBaseWorldPos = pinVis.worldPos
              .clone()
              .addScaledVector(charRight, -startOff[0] * avgScale)
              .addScaledVector(charUp, -startOff[1] * avgScale)
              .addScaledVector(charForward, -startOff[2] * avgScale);
            const skinMeshes = collectCharacterSkinMeshes(charEntry.group);
            facialPinDragState = {
              charId: primaryId,
              anchorId: hitAnchor,
              startClientX: ev.clientX,
              startClientY: ev.clientY,
              startBaseOffset: [startOff[0], startOff[1], startOff[2]],
              moved: false,
              camRight,
              camUp,
              camForward,
              charRight,
              charUp,
              charForward,
              avgScale,
              worldUnitsPerPx,
              mirrorPaired: Boolean(cur.smartSnapPinMirrorPaired ?? true),
              anchorBaseWorldPos,
              skinMeshes,
              lastAppliedOffset: [startOff[0], startOff[1], startOff[2]],
            };
            refs.gizmoDragging = true;
            if (refs.controls) refs.controls.enabled = false;
            syncCursor(true);
            ev.stopPropagation();
            return;
          }
        }
      }

      // Marionette Puppet Mode OR Controller Posing faint joint dots: accurate screen-space dot pick
      if (
        ev.button === 0 &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode &&
        (cur.marionetteMode || cur.showControllerDots) &&
        refs.marionetteOverlay.root.visible &&
        !refs.gizmoDragging &&
        (cur.marionetteMode || !gizmoAxis) &&
        cur.selectedIds[0]
      ) {
        const primaryId = cur.selectedIds[0];
        const sceneItem = cur.sceneState.items.find((i) => i.id === primaryId);
        const charEntry = refs.itemGroups.get(primaryId);
        if (sceneItem && sceneItem.kind === 'character' && !sceneItem.locked && charEntry) {
          const activeCam = getActiveViewportCamera();
          const rect = refs.renderer.domElement.getBoundingClientRect();
          const hitPartId = pickClosestMarionetteDotScreenSpace(
            ev.clientX,
            ev.clientY,
            rect,
            activeCam,
            refs.marionetteOverlay,
            cur.marionetteMode ? 24 : 18
          );
          const partDef = hitPartId
            ? STORY_PUPPET_PARTS.find((p) => p.id === hitPartId)
            : undefined;
          const dotVis = hitPartId ? refs.marionetteOverlay.dots.get(hitPartId) : undefined;
          if (partDef && dotVis && dotVis.visible) {
            if (!cur.marionetteMode) {
              // Controller Posing mode: clicking a faint joint dot immediately selects that exact joint
              // and brings up the 3D Rotate/Move controller gizmo on it.
              cur.onSelectPuppetPart?.(partDef.id, primaryId);
              controllerDotPickedDown = true;
              ev.stopPropagation();
              return;
            }
            // Live Poser (Marionette) mode: sync boneProxy to exact clicked joint & begin direct drag
            refs.boneProxy.position.copy(dotVis.worldPos);
            const boneNode = resolvePuppetPartBoneNode(charEntry, partDef.role, true);
            if (boneNode) {
              boneNode.getWorldQuaternion(_jointWorldQuat);
              refs.boneProxy.quaternion.copy(_jointWorldQuat);
            }
            cur.onSelectPuppetPart?.(partDef.id, primaryId);
            boneDragStart = captureBoneDragContext(sceneItem, charEntry, partDef);
            const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(activeCam.quaternion);
            const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(activeCam.quaternion);
            const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(activeCam.quaternion);
            const worldUnitsPerPx = computeWorldUnitsPerPixel(activeCam, dotVis.worldPos, rect.height);

            dotDragState = {
              charId: primaryId,
              partDef,
              startClientX: ev.clientX,
              startClientY: ev.clientY,
              startPose: {
                ...(getActiveTargetLayer(sceneItem).puppetPose?.[partDef.id] ??
                  EMPTY_PUPPET_JOINT_POSE),
              },
              moved: false,
              mode: ev.altKey ? 'rotate' : 'translate',
              camRight,
              camUp,
              camForward,
              worldUnitsPerPx,
              isMarionetteDot: true,
            };
            marionetteDotDragActive = true;
            setMarionetteDraggingPart(partDef.id);
            refs.gizmoDragging = true;
            if (refs.controls) refs.controls.enabled = false;
            syncCursor(true);
            ev.stopPropagation();
            return;
          }
        }
      }

      // Direct drag on the glowing selected joint dot when not clicking a gizmo handle
      if (
        ev.button === 0 &&
        !hasOrbitMod &&
        !wantsPan &&
        !cur.isPreviewMode &&
        refs.jointIndicator.visible &&
        !refs.gizmoDragging &&
        !gizmoAxis &&
        cur.selectedIds[0] &&
        cur.selectedPuppetPart
      ) {
        const primaryId = cur.selectedIds[0];
        const sceneItem = cur.sceneState.items.find((i) => i.id === primaryId);
        const charEntry = refs.itemGroups.get(primaryId);
        const partDef = STORY_PUPPET_PARTS.find((p) => p.id === cur.selectedPuppetPart);
        if (sceneItem && !sceneItem.locked && charEntry && partDef) {
          const activeCam = getActiveViewportCamera();
          const rect = refs.renderer.domElement.getBoundingClientRect();
          _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndc, activeCam);
          const indicatorHits = _raycaster.intersectObject(refs.jointIndicator, true);
          if (indicatorHits.length > 0) {
            boneDragStart = captureBoneDragContext(sceneItem, charEntry, partDef);
            const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(activeCam.quaternion);
            const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(activeCam.quaternion);
            const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(activeCam.quaternion);
            const worldUnitsPerPx = computeWorldUnitsPerPixel(
              activeCam,
              refs.jointIndicator.position,
              rect.height
            );

            dotDragState = {
              charId: primaryId,
              partDef,
              startClientX: ev.clientX,
              startClientY: ev.clientY,
              startPose: {
                ...(getActiveTargetLayer(sceneItem).puppetPose?.[partDef.id] ??
                  EMPTY_PUPPET_JOINT_POSE),
              },
              moved: false,
              mode: cur.transformTool === 'move' ? 'translate' : 'rotate',
              camRight,
              camUp,
              camForward,
              worldUnitsPerPx,
            };
            refs.gizmoDragging = true;
            if (refs.controls) refs.controls.enabled = false;
            ev.stopPropagation();
            return;
          }
        }
      }

      if (refs.controls) {
        const orthoActive = (cur.orthoLockMode ?? 'off') !== 'off' || refs.orthoAppliedMode !== 'off';
        refs.controls.mouseButtons.LEFT = orthoActive
          ? THREE.MOUSE.PAN
          : wantsPan
          ? hasOrbitMod
            ? THREE.MOUSE.ROTATE
            : THREE.MOUSE.PAN
          : hasOrbitMod
          ? THREE.MOUSE.PAN
          : THREE.MOUSE.ROTATE;
      }
      syncCursor((wantsPan || (cur.orthoLockMode ?? 'off') !== 'off') && ev.button === 0);
    };

    const onWindowPointerMove = (ev: PointerEvent) => {
      if (stateRef.current.headPuppet && stateRef.current.headPuppet.mode !== 'off') {
        const rect = refs.renderer.domElement.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const halfW = Math.max(120, rect.width * 0.5);
        const halfH = Math.max(120, rect.height * 0.5);
        headPuppetRuntimeRef.current.cursorNx = THREE.MathUtils.clamp((ev.clientX - cx) / halfW, -1, 1);
        headPuppetRuntimeRef.current.cursorNy = THREE.MathUtils.clamp((ev.clientY - cy) / halfH, -1, 1);
      }

      if (springDrawer.isDrawing) {
        const rect = refs.renderer.domElement.getBoundingClientRect();
        const cur = stateRef.current;
        if (springDrawer.updateStroke(ev.clientX, ev.clientY, rect, getActiveViewportCamera())) {
          springOverlay.setDrawPreviewPoints(
            springDrawer.worldPoints,
            springDrawer.getPreviewJointsWorld(cur.springBoneDrawSegments ?? 4)
          );
        }
        return;
      }

      if (springJointDragState) {
        const dx = ev.clientX - springJointDragState.startClientX;
        const dy = ev.clientY - springJointDragState.startClientY;
        if (!springJointDragState.moved && Math.hypot(dx, dy) < 3) return;
        springJointDragState.moved = true;

        const cur = stateRef.current;
        const charEntry = refs.itemGroups.get(springJointDragState.charId);
        const charItem = cur.sceneState.items.find((i) => i.id === springJointDragState!.charId);
        const chain = charItem?.springBoneChains?.find(
          (c) => c.id === springJointDragState!.chainId
        );
        if (!charEntry || !chain || !cur.onUpdateSpringBoneJoint) return;

        const rect = refs.renderer.domElement.getBoundingClientRect();
        _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        _raycaster.setFromCamera(_ndc, getActiveViewportCamera());
        if (_raycaster.ray.intersectPlane(springJointDragState.dragPlane, _springHitPt)) {
          const hitWorld = _springHitPt.clone();
          charEntry.group.updateMatrixWorld(true);
          const rt = springRuntimes.get(springJointDragState.charId);
          if (rt && springJointDragState.jointIndex > 0) {
            rt.computeChainToWorldMatrix(chain, charEntry.group, _springChainToWorld);
            _springInvMat.copy(_springChainToWorld).invert();
          } else {
            _springInvMat.copy(charEntry.group.matrixWorld).invert();
          }
          _springHitPt.applyMatrix4(_springInvMat);
          const nextAnchor =
            springJointDragState.jointIndex === 0
              ? resolveAnchorBoneBinding(charEntry.group, hitWorld)
              : undefined;
          cur.onUpdateSpringBoneJoint(
            springJointDragState.charId,
            springJointDragState.chainId,
            springJointDragState.jointIndex,
            [
              Number(_springHitPt.x.toFixed(3)),
              Number(_springHitPt.y.toFixed(3)),
              Number(_springHitPt.z.toFixed(3)),
            ],
            nextAnchor
          );
        }
        return;
      }

      // Throttled hover highlight over Spring Bone joint handles (only when actively editing a chain)
      if (
        !refs.gizmoDragging &&
        !refs.controlsDragging &&
        !stateRef.current.springBoneDrawMode &&
        Boolean(stateRef.current.selectedSpringChainId) &&
        !stateRef.current.isPlaying &&
        !stateRef.current.isPreviewMode
      ) {
        const nowHoverMs = performance.now();
        if (nowHoverMs - lastSpringHoverCheckMs >= 40) {
          lastSpringHoverCheckMs = nowHoverMs;
          const handles = springOverlay.getAllHandleMeshes();
          if (handles.length > 0) {
            const rect = refs.renderer.domElement.getBoundingClientRect();
            if (
              ev.clientX >= rect.left &&
              ev.clientX <= rect.right &&
              ev.clientY >= rect.top &&
              ev.clientY <= rect.bottom
            ) {
              _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
              _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
              _raycaster.setFromCamera(_ndc, getActiveViewportCamera());
              const hHits = _raycaster.intersectObjects(handles, false);
              if (hHits.length > 0) {
                const meta = hHits[0].object.userData as Partial<SpringJointHandleMeta>;
                if (
                  meta.isSpringJointHandle &&
                  meta.charId &&
                  meta.chainId &&
                  typeof meta.jointIndex === 'number'
                ) {
                  springHoveredHandle = {
                    charId: meta.charId,
                    chainId: meta.chainId,
                    jointIndex: meta.jointIndex,
                  };
                  syncCursor(false);
                }
              } else if (springHoveredHandle) {
                springHoveredHandle = null;
                syncCursor(false);
              }
            } else if (springHoveredHandle) {
              springHoveredHandle = null;
              syncCursor(false);
            }
          } else if (springHoveredHandle) {
            springHoveredHandle = null;
            syncCursor(false);
          }
        }
      }

      if (pinDragState) {
        const cur = stateRef.current;
        const plan = cur.sceneState.pinPathPlans?.[pinDragState.charId];
        if (!plan || !cur.onUpdatePinPathPlan) return;
        if (pinDragState.kind === 'waypoint') {
          const rect = refs.renderer.domElement.getBoundingClientRect();
          _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndc, getActiveViewportCamera());
          if (_raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
            const wx = Number(THREE.MathUtils.clamp(_groundHit.x, -30, 30).toFixed(2));
            const wz = Number(THREE.MathUtils.clamp(_groundHit.z, -30, 30).toFixed(2));
            const nextWaypoints = [...plan.waypoints];
            if (pinDragState.isAutoPromote && nextWaypoints.length === 0) {
              if (pinDragState.virtualJoints && pinDragState.virtualJoints.length > 0) {
                for (const vj of pinDragState.virtualJoints) {
                  nextWaypoints.push([vj[0], vj[1]]);
                }
                const targetIdx = clampNum(pinDragState.waypointIdx, 0, nextWaypoints.length - 1);
                nextWaypoints[targetIdx] = [wx, wz];
                pinDragState.waypointIdx = targetIdx;
              } else {
                nextWaypoints.push([wx, wz]);
                pinDragState.waypointIdx = 0;
              }
              pinDragState.isAutoPromote = false;
            } else if (pinDragState.waypointIdx >= 0 && pinDragState.waypointIdx < nextWaypoints.length) {
              nextWaypoints[pinDragState.waypointIdx] = [wx, wz];
            }
            cur.onUpdatePinPathPlan(pinDragState.charId, { waypoints: nextWaypoints });
          }
        } else if (pinDragState.kind === 'redPin') {
          const hitSurf = raycastPinSurface(ev.clientX, ev.clientY);
          if (hitSurf) {
            cur.onUpdatePinPathPlan(pinDragState.charId, {
              redTargetPos: hitSurf.point,
              redTargetItemId: hitSurf.targetItemId,
            });
          }
        }
        return;
      }

      const curShaft = stateRef.current;
      if (!curShaft.isPreviewMode && curShaft.shaftDrawState && refs.customShaftRig) {
        const hitPt = raycastShaftDrawPoint(ev.clientX, ev.clientY, curShaft.shaftDrawState);
        if (hitPt) {
          refs.customShaftRig.updateDrawPreview({
            active: true,
            step: curShaft.shaftDrawState.step,
            targetPos: curShaft.shaftDrawState.targetPos,
            hoverPos: hitPt,
          });
        }
        return;
      }

      if (facialPinDragState) {
        const dx = ev.clientX - facialPinDragState.startClientX;
        const dy = ev.clientY - facialPinDragState.startClientY;
        if (!facialPinDragState.moved && Math.hypot(dx, dy) < 2) return;
        facialPinDragState.moved = true;
        const cur = stateRef.current;
        if (!cur.onUpdateSmartSnapAnchorOffset) return;

        const activeCam = getActiveViewportCamera();
        const useMeshConform =
          cur.smartSnapPinSurfaceConform !== false &&
          !ev.shiftKey &&
          facialPinDragState.skinMeshes.length > 0;
        let meshHit: RaycastSnapPinResult | null = null;
        if (useMeshConform) {
          const rect = refs.renderer.domElement.getBoundingClientRect();
          const ndcX = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          const ndcY = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          meshHit = raycastScreenPointToCharacterMesh({
            ndcX,
            ndcY,
            camera: activeCam,
            skinMeshes: facialPinDragState.skinMeshes,
            anchorBaseWorldPos: facialPinDragState.anchorBaseWorldPos,
            charForwardWorld: facialPinDragState.charForward,
            charRightWorld: facialPinDragState.charRight,
            charUpWorld: facialPinDragState.charUp,
            charScale: facialPinDragState.avgScale,
          });
        }

        if (meshHit) {
          facialPinDragState.lastAppliedOffset = meshHit.offset;
          facialPinDragState.startBaseOffset = meshHit.offset;
          facialPinDragState.startClientX = ev.clientX;
          facialPinDragState.startClientY = ev.clientY;
          cur.onUpdateSmartSnapAnchorOffset(
            facialPinDragState.charId,
            facialPinDragState.anchorId,
            meshHit.offset,
            facialPinDragState.mirrorPaired,
            meshHit.normal
          );
          return;
        }

        const deltaWorld = new THREE.Vector3()
          .addScaledVector(facialPinDragState.camRight, dx * facialPinDragState.worldUnitsPerPx)
          .addScaledVector(
            ev.shiftKey ? facialPinDragState.camForward : facialPinDragState.camUp,
            -dy * facialPinDragState.worldUnitsPerPx
          );
        const invScale = 1 / facialPinDragState.avgScale;
        const rawOff: [number, number, number] = [
          facialPinDragState.startBaseOffset[0] +
            deltaWorld.dot(facialPinDragState.charRight) * invScale,
          facialPinDragState.startBaseOffset[1] +
            deltaWorld.dot(facialPinDragState.charUp) * invScale,
          facialPinDragState.startBaseOffset[2] +
            deltaWorld.dot(facialPinDragState.charForward) * invScale,
        ];
        const nextOff = normalizeAnchorOffsetVec(rawOff);
        if (nextOff) {
          facialPinDragState.lastAppliedOffset = nextOff;
        }
        cur.onUpdateSmartSnapAnchorOffset(
          facialPinDragState.charId,
          facialPinDragState.anchorId,
          nextOff,
          facialPinDragState.mirrorPaired
        );
        return;
      }

      // Throttled hover highlight over Facial Magnetic Pins (Adjust Pins mode) & Live Poser joint dots
      if (
        !dotDragState &&
        !refs.gizmoDragging &&
        !refs.controlsDragging &&
        stateRef.current.marionetteMode &&
        stateRef.current.smartSnapPinAdjustActive &&
        refs.marionetteOverlay.root.visible &&
        refs.marionetteOverlay.facialPinsGroup.visible &&
        !stateRef.current.isPreviewMode &&
        !stateRef.current.isPlaying
      ) {
        const nowPinHoverMs = performance.now();
        if (nowPinHoverMs - lastMarionetteHoverCheckMs >= 32) {
          lastMarionetteHoverCheckMs = nowPinHoverMs;
          const rect = refs.renderer.domElement.getBoundingClientRect();
          if (
            ev.clientX >= rect.left &&
            ev.clientX <= rect.right &&
            ev.clientY >= rect.top &&
            ev.clientY <= rect.bottom
          ) {
            const nextPin = pickClosestFacialPinScreenSpace(
              ev.clientX,
              ev.clientY,
              rect,
              getActiveViewportCamera(),
              refs.marionetteOverlay,
              24
            );
            if (nextPin !== facialPinHoveredAnchor) {
              facialPinHoveredAnchor = nextPin;
              const anchorDef = nextPin ? CONTACT_ANCHOR_BY_ID[nextPin] : null;
              setMarionetteHoverLabel(anchorDef ? `${anchorDef.label} Pin` : null);
              syncCursor(false);
            }
          } else if (facialPinHoveredAnchor) {
            facialPinHoveredAnchor = null;
            setMarionetteHoverLabel(null);
            syncCursor(false);
          }
        }
      } else if (facialPinHoveredAnchor) {
        facialPinHoveredAnchor = null;
        if (!marionetteHoveredPart) setMarionetteHoverLabel(null);
        syncCursor(false);
      }

      // Throttled hover highlight over Live Poser / faint Controller 3D joint dots
      if (
        !dotDragState &&
        !facialPinHoveredAnchor &&
        !refs.gizmoDragging &&
        !refs.controlsDragging &&
        (stateRef.current.marionetteMode || stateRef.current.showControllerDots) &&
        refs.marionetteOverlay.root.visible &&
        !stateRef.current.isPreviewMode &&
        !stateRef.current.isPlaying
      ) {
        const nowHoverMs = performance.now();
        if (nowHoverMs - lastMarionetteHoverCheckMs >= 32) {
          lastMarionetteHoverCheckMs = nowHoverMs;
          const rect = refs.renderer.domElement.getBoundingClientRect();
          if (
            ev.clientX >= rect.left &&
            ev.clientX <= rect.right &&
            ev.clientY >= rect.top &&
            ev.clientY <= rect.bottom
          ) {
            const nextPart = pickClosestMarionetteDotScreenSpace(
              ev.clientX,
              ev.clientY,
              rect,
              getActiveViewportCamera(),
              refs.marionetteOverlay,
              stateRef.current.marionetteMode ? 24 : 18
            );
            if (nextPart !== marionetteHoveredPart) {
              marionetteHoveredPart = nextPart;
              const def = nextPart
                ? MARIONETTE_DOT_DEFS.find((d) => d.partId === nextPart) ?? null
                : null;
              setMarionetteHoverLabel(def ? def.label : null);
              syncCursor(false);
            }
          } else if (marionetteHoveredPart) {
            marionetteHoveredPart = null;
            setMarionetteHoverLabel(null);
            syncCursor(false);
          }
        }
      } else if (marionetteHoveredPart && !dotDragState && !facialPinHoveredAnchor) {
        marionetteHoveredPart = null;
        setMarionetteHoverLabel(null);
        syncCursor(false);
      }

      if (!dotDragState) return;
      const dx = ev.clientX - dotDragState.startClientX;
      const dy = ev.clientY - dotDragState.startClientY;
      if (!dotDragState.moved && Math.hypot(dx, dy) < 4) return;
      dotDragState.moved = true;

      const cur = stateRef.current;
      const sceneItem = cur.sceneState.items.find((i) => i.id === dotDragState!.charId);
      if (!sceneItem || sceneItem.locked || !cur.onUpdatePuppetJoint) return;

      if (dotDragState.mode === 'translate' && boneDragStart) {
        const targetWorld = boneDragStart.startProxyWorldPos.clone();
        if (ev.shiftKey && dotDragState.isMarionetteDot) {
          // Hold Shift while dragging a Marionette dot to push/pull depth along camera view axis
          targetWorld
            .addScaledVector(dotDragState.camRight, dx * dotDragState.worldUnitsPerPx)
            .addScaledVector(dotDragState.camForward, -dy * dotDragState.worldUnitsPerPx);
        } else {
          targetWorld
            .addScaledVector(dotDragState.camRight, dx * dotDragState.worldUnitsPerPx)
            .addScaledVector(dotDragState.camUp, -dy * dotDragState.worldUnitsPerPx);
        }
        applyBoneTranslateTarget(boneDragStart, targetWorld, sceneItem, dotDragState.partDef, cur);
      } else {
        const sens = 1.1;
        const rawRx = dotDragState.startPose.rxDeg + dy * sens;
        const rawRy = ev.altKey
          ? dotDragState.startPose.ryDeg + dx * sens
          : dotDragState.startPose.ryDeg;
        const rawRz = ev.altKey
          ? dotDragState.startPose.rzDeg
          : dotDragState.startPose.rzDeg + dx * sens;
        const angles = clampAnglesForPart(
          dotDragState.partDef,
          rawRx,
          rawRy,
          rawRz,
          sceneItem.puppetClamp !== false
        );
        cur.onUpdatePuppetJoint(sceneItem.id, dotDragState.partDef.id, angles);
      }
    };

    const finishDotDrag = () => {
      if (springDrawer.isDrawing) {
        const cur = stateRef.current;
        const completed = springDrawer.finishStroke(cur.springBoneDrawSegments ?? 4);
        springOverlay.setDrawPreviewPoints([]);
        refs.gizmoDragging = false;
        refs.lastGizmoDragEndMs = performance.now();
        if (refs.controls) refs.controls.enabled = true;
        syncCursor(false);

        if (completed && cur.onCreateSpringBoneChain) {
          springSelectedCharId = completed.charId;
          springSelectedJointIdx = null;
          cur.onCreateSpringBoneChain(
            completed.charId,
            completed.jointsLocal,
            completed.anchorBinding
          );
        }
        return true;
      }
      if (springJointDragState) {
        springJointDragState = null;
        refs.gizmoDragging = false;
        refs.lastGizmoDragEndMs = performance.now();
        if (refs.controls) refs.controls.enabled = true;
        syncCursor(false);
        return true;
      }
      if (pinDragState) {
        pinDragState = null;
        refs.gizmoDragging = false;
        refs.lastGizmoDragEndMs = performance.now();
        if (refs.controls) refs.controls.enabled = true;
        return true;
      }
      if (facialPinDragState) {
        const hadMovedPin = facialPinDragState.moved;
        facialPinDragState = null;
        refs.gizmoDragging = false;
        if (hadMovedPin) {
          refs.lastGizmoDragEndMs = performance.now();
        }
        if (refs.controls) refs.controls.enabled = true;
        syncCursor(false);
        return true;
      }
      if (!dotDragState) return false;
      const hadMoved = dotDragState.moved;
      const wasMarionetteDot = Boolean(dotDragState.isMarionetteDot);
      commitDraggedPinAnchor();
      dotDragState = null;
      boneDragStart = null;
      smartSnapDragPreview = null;
      emitLivePostureStage(null);
      if (marionetteDotDragActive) {
        marionetteDotDragActive = false;
        setMarionetteDraggingPart(null);
      }
      refs.gizmoDragging = false;
      if (hadMoved) {
        refs.lastGizmoDragEndMs = performance.now();
      }
      if (refs.controls) refs.controls.enabled = true;
      syncCursor(false);
      return hadMoved || wasMarionetteDot;
    };

    const onPointerUp = (ev: PointerEvent) => {
      syncModKeys(ev.ctrlKey);
      if (controllerDotPickedDown) {
        controllerDotPickedDown = false;
        return;
      }
      if (finishDotDrag()) return;
      if (wasGizmoDown || performance.now() - refs.lastGizmoDragEndMs < 120) return;
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
      if (ev.button !== 0) return;

      const cur = stateRef.current;
      // Armed 2-click Volumetric Light Shaft line drawing (Target -> Source)
      if (!cur.isPreviewMode && cur.shaftDrawState && cur.onPickShaftDrawPoint) {
        const hitPt = raycastShaftDrawPoint(ev.clientX, ev.clientY, cur.shaftDrawState);
        if (hitPt) {
          cur.onPickShaftDrawPoint(hitPt);
          return;
        }
      }
      // Armed 3D Click-to-Place Red Marker or Ground Waypoint
      if (!cur.isPreviewMode && cur.pinClickMode && cur.pinClickMode !== 'none' && cur.onUpdatePinPathPlan) {
        const pinCharId =
          cur.activePinCharId ??
          cur.selectedIds.find((id) => cur.sceneState.items.some((i) => i.id === id && i.kind === 'character')) ??
          cur.sceneState.items.find((i) => i.kind === 'character')?.id ??
          null;
        if (pinCharId) {
          if (cur.pinClickMode === 'placeRed') {
            const hitSurf = raycastPinSurface(ev.clientX, ev.clientY);
            if (hitSurf) {
              cur.onUpdatePinPathPlan(pinCharId, {
                enabled: true,
                showInViewport: true,
                redTargetPos: hitSurf.point,
                redTargetItemId: hitSurf.targetItemId,
              });
              cur.onFinishPinClickMode?.();
              return;
            }
          } else if (cur.pinClickMode === 'placeThrowTarget') {
            const hitSurf = raycastPinSurface(ev.clientX, ev.clientY);
            if (hitSurf) {
              cur.onUpdatePinPathPlan(pinCharId, {
                enabled: true,
                showInViewport: true,
                endAction: 'throw',
                throwTargetPos: hitSurf.point,
              });
              cur.onFinishPinClickMode?.();
              return;
            }
          } else if (cur.pinClickMode === 'placeClimbStart' || cur.pinClickMode === 'placeClimbEnd') {
            const hitSurf = raycastPinSurface(ev.clientX, ev.clientY);
            if (hitSurf) {
              const plan = cur.sceneState.pinPathPlans?.[pinCharId];
              const existing = plan?.verticalConnector ?? {
                enabled: true,
                kind: 'ladder' as const,
                startPoint: hitSurf.point,
                endPoint: [hitSurf.point[0], Number((hitSurf.point[1] + 2.2).toFixed(2)), hitSurf.point[2]] as [number, number, number],
                mantleOntoTop: true,
                pauseBeforeClimbSec: 0.15,
              };
              const nextConn =
                cur.pinClickMode === 'placeClimbStart'
                  ? { ...existing, enabled: true, startPoint: hitSurf.point }
                  : { ...existing, enabled: true, endPoint: hitSurf.point };
              cur.onUpdatePinPathPlan(pinCharId, {
                enabled: true,
                showInViewport: true,
                verticalConnector: nextConn,
              });
              cur.onFinishPinClickMode?.();
              return;
            }
          } else if (cur.pinClickMode === 'addWaypoint') {
            const rect = refs.renderer.domElement.getBoundingClientRect();
            _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
            _raycaster.setFromCamera(_ndc, getActiveViewportCamera());
            if (_raycaster.ray.intersectPlane(_groundPlane, _groundHit)) {
              const plan = cur.sceneState.pinPathPlans?.[pinCharId];
              const wx = Number(THREE.MathUtils.clamp(_groundHit.x, -30, 30).toFixed(2));
              const wz = Number(THREE.MathUtils.clamp(_groundHit.z, -30, 30).toFixed(2));
              cur.onUpdatePinPathPlan(pinCharId, {
                enabled: true,
                showInViewport: true,
                waypoints: [...(plan?.waypoints ?? []), [wx, wz]],
              });
              cur.onFinishPinClickMode?.();
              return;
            }
          }
        }
      }

      const activePickCam = getActiveViewportCamera();
      const rect = refs.renderer.domElement.getBoundingClientRect();
      _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_ndc, activePickCam);

      const pickTargets: THREE.Object3D[] = [];
      const stageSenseFilter = cur.sceneState.stageSense?.filterMode ?? 'off';
      if (!cur.isPreviewMode && stageSenseFilter !== 'off') {
        const ssTargets = refs.stageSenseVisuals.getPickTargets();
        for (let i = 0; i < ssTargets.length; i++) {
          pickTargets.push(ssTargets[i]);
        }
      }
      if (!cur.isPreviewMode && refs.customShaftRig) {
        const shaftTargets = refs.customShaftRig.getPickTargets();
        for (let i = 0; i < shaftTargets.length; i++) {
          pickTargets.push(shaftTargets[i]);
        }
      }
      refs.itemGroups.forEach((entry) => {
        if (entry.group.visible) pickTargets.push(entry.group);
      });
      refs.lightGroups.forEach((entry) => {
        if (entry.group.visible && entry.fixtureVisuals.visible) {
          pickTargets.push(entry.group);
        }
      });
      refs.cameraGroups.forEach((grp) => {
        if (grp.visible) pickTargets.push(grp);
      });

      const hits = _raycaster.intersectObjects(pickTargets, true);
      let pickedId: string | null = null;
      let pickedShaftPart: ShaftHandlePart | null = null;
      let pickedStageSenseId: string | null = null;
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (typeof obj.userData.stageSenseTargetId === 'string') {
            pickedStageSenseId = obj.userData.stageSenseTargetId;
            break;
          }
          if (typeof obj.userData.storyLightShaftId === 'string') {
            pickedId = obj.userData.storyLightShaftId;
            if (
              obj.userData.shaftHandlePart === 'whole' ||
              obj.userData.shaftHandlePart === 'target' ||
              obj.userData.shaftHandlePart === 'source'
            ) {
              pickedShaftPart = obj.userData.shaftHandlePart;
            }
            break;
          }
          if (typeof obj.userData.storyItemId === 'string') {
            pickedId = obj.userData.storyItemId;
            break;
          }
          if (typeof obj.userData.storyLightId === 'string') {
            pickedId = obj.userData.storyLightId;
            break;
          }
          if (typeof obj.userData.storyCameraId === 'string') {
            pickedId = obj.userData.storyCameraId;
            break;
          }
          obj = obj.parent;
        }
      }

      if (pickedStageSenseId) {
        cur.onSelectStageSenseTarget?.(pickedStageSenseId);
        return;
      }

      if (!pickedId) {
        if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
          cur.onSelectIds([]);
        }
        return;
      }

      if (pickedShaftPart) {
        cur.onSelectIds([pickedId]);
        cur.onChangeShaftHandleMode?.(pickedShaftPart);
        return;
      }

      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) {
        if (cur.selectedIds.includes(pickedId)) {
          cur.onSelectIds(cur.selectedIds.filter((x) => x !== pickedId));
        } else {
          cur.onSelectIds([...cur.selectedIds, pickedId]);
        }
      } else {
        const charEntry = refs.itemGroups.get(pickedId);
        const allowJointPick = Boolean(
          cur.onSelectPuppetPart &&
            (cur.isAnimateMode ||
              cur.selectedPuppetPart != null ||
              cur.selectedIds[0] === pickedId)
        );
        let closestPart: StoryPuppetPartId | null = null;
        if (allowJointPick && charEntry && charEntry.kind === 'character' && hits.length > 0) {
          charEntry.group.updateMatrixWorld(true);
          const pickMaxPx = 140;
          let bestScore = pickMaxPx;
          for (const def of MARIONETTE_DOT_DEFS) {
            let resolved = false;
            let isDirect = true;
            if (def.role === 'leftHand' || def.role === 'rightHand') {
              resolved = resolvePalmForEntry(
                charEntry,
                def.role === 'leftHand' ? 'left' : 'right',
                _jointWorldPos
              );
            } else if (def.role === 'head') {
              resolved = resolveHeadCenterForEntry(charEntry, _jointWorldPos);
            } else {
              const directNode = resolvePuppetPartBoneNode(charEntry, def.role, false);
              const bNode = directNode ?? resolvePuppetPartBoneNode(charEntry, def.role, true);
              isDirect = Boolean(directNode);
              if (bNode) {
                bNode.getWorldPosition(_jointWorldPos);
                resolved = true;
              }
            }
            if (!resolved) continue;
            _pickProj.copy(_jointWorldPos).project(activePickCam);
            if (_pickProj.z < -1 || _pickProj.z > 1) continue;
            const sx = rect.left + (_pickProj.x * 0.5 + 0.5) * rect.width;
            const sy = rect.top + (-_pickProj.y * 0.5 + 0.5) * rect.height;
            const pxDist = Math.hypot(sx - ev.clientX, sy - ev.clientY);
            const fallbackPenalty = isDirect ? 0 : 8;
            const score = pxDist + (_pickProj.z + 1) * 2.5 + fallbackPenalty;
            if (pxDist <= pickMaxPx && score < bestScore) {
              bestScore = score;
              closestPart = def.partId;
            }
          }
        }
        if (closestPart) {
          cur.onSelectPuppetPart?.(closestPart, pickedId);
        } else {
          cur.onSelectIds([pickedId]);
        }
      }
    };

    // Double-click directly on a character's hand/foot/limb, selected limb joint dot,
    // or visible 3D pin anchor diamond to toggle its world-space IK pin on the spot.
    const onDoubleClick = (ev: MouseEvent) => {
      const cur = stateRef.current;
      if (
        !cur.onToggleLimbPin ||
        cur.isPreviewMode ||
        cur.isPlaying ||
        cur.springBoneDrawMode ||
        cur.shaftDrawState ||
        (cur.pinClickMode && cur.pinClickMode !== 'none')
      ) {
        return;
      }
      const activeDblCam = getActiveViewportCamera();
      const rect = refs.renderer.domElement.getBoundingClientRect();
      _ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_ndc, activeDblCam);

      const primaryId = cur.selectedIds[0] ?? null;
      const primaryEntry = primaryId ? refs.itemGroups.get(primaryId) : null;

      // 1. Direct double-click on a visible 3D pin anchor diamond unpins that limb immediately
      if (primaryId && primaryEntry?.kind === 'character' && refs.poseAssistVisuals) {
        const visiblePinMeshes: THREE.Object3D[] = [];
        const pinIds: StoryLimbPinId[] = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'];
        for (const pid of pinIds) {
          const marker = refs.poseAssistVisuals.pinMarkers[pid];
          if (marker && marker.visible) {
            visiblePinMeshes.push(marker);
          }
        }
        if (visiblePinMeshes.length > 0) {
          const pinHits = _raycaster.intersectObjects(visiblePinMeshes, true);
          if (pinHits.length > 0) {
            let obj: THREE.Object3D | null = pinHits[0].object;
            while (obj) {
              const hitPinId = obj.userData.storyLimbPinId as StoryLimbPinId | undefined;
              if (hitPinId) {
                ev.preventDefault();
                cur.onToggleLimbPin(primaryId, hitPinId);
                return;
              }
              obj = obj.parent;
            }
          }
        }
      }

      // 1b. Double-click on a Live Poser or faint Controller hand/foot dot toggles that limb's world pin immediately
      if (
        primaryId &&
        primaryEntry?.kind === 'character' &&
        (cur.marionetteMode || cur.showControllerDots) &&
        refs.marionetteOverlay.root.visible
      ) {
        const hitPartId = pickClosestMarionetteDotScreenSpace(
          ev.clientX,
          ev.clientY,
          rect,
          activeDblCam,
          refs.marionetteOverlay,
          cur.marionetteMode ? 24 : 18
        );
        const pinId = puppetPartToLimbPin(hitPartId ?? undefined);
        if (pinId) {
          ev.preventDefault();
          cur.onToggleLimbPin(primaryId, pinId);
          return;
        }
      }

      // 2. Double-click on the active selected limb joint dot toggles that limb's pin
      if (
        primaryId &&
        primaryEntry?.kind === 'character' &&
        refs.jointIndicator.visible &&
        cur.selectedPuppetPart
      ) {
        const activePinId = puppetPartToLimbPin(cur.selectedPuppetPart);
        if (activePinId && _raycaster.intersectObject(refs.jointIndicator, true).length > 0) {
          ev.preventDefault();
          cur.onToggleLimbPin(primaryId, activePinId);
          return;
        }
      }

      // 3. Double-click on any visible character's arm or leg chain pins/unpins that extremity
      const charTargets: THREE.Object3D[] = [];
      refs.itemGroups.forEach((entry) => {
        if (entry.kind === 'character' && entry.group.visible) {
          charTargets.push(entry.group);
        }
      });
      if (charTargets.length === 0) return;
      const charHits = _raycaster.intersectObjects(charTargets, true);
      if (charHits.length === 0) return;

      let pickedCharId: string | null = null;
      let obj: THREE.Object3D | null = charHits[0].object;
      while (obj) {
        if (typeof obj.userData.storyItemId === 'string') {
          pickedCharId = obj.userData.storyItemId;
          break;
        }
        obj = obj.parent;
      }
      if (!pickedCharId) return;
      const charEntry = refs.itemGroups.get(pickedCharId);
      if (!charEntry || charEntry.kind !== 'character') return;

      charEntry.group.updateMatrixWorld(true);
      let closestPart: StoryPuppetPartId | null = null;
      let bestScore = 140;
      for (const def of MARIONETTE_DOT_DEFS) {
        let resolved = false;
        if (def.role === 'leftHand' || def.role === 'rightHand') {
          resolved = resolvePalmForEntry(
            charEntry,
            def.role === 'leftHand' ? 'left' : 'right',
            _jointWorldPos
          );
        } else if (def.role === 'head') {
          resolved = resolveHeadCenterForEntry(charEntry, _jointWorldPos);
        } else {
          const bNode = resolvePuppetPartBoneNode(charEntry, def.role, true);
          if (bNode) {
            bNode.getWorldPosition(_jointWorldPos);
            resolved = true;
          }
        }
        if (!resolved) continue;
        _pickProj.copy(_jointWorldPos).project(activeDblCam);
        if (_pickProj.z < -1 || _pickProj.z > 1) continue;
        const sx = rect.left + (_pickProj.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-_pickProj.y * 0.5 + 0.5) * rect.height;
        const pxDist = Math.hypot(sx - ev.clientX, sy - ev.clientY);
        const score = pxDist + (_pickProj.z + 1) * 2.5;
        if (pxDist <= 140 && score < bestScore) {
          bestScore = score;
          closestPart = def.partId;
        }
      }
      const pinId = puppetPartToLimbPin(closestPart);
      if (!pinId) return;

      ev.preventDefault();
      if (cur.onSelectPuppetPart && (cur.selectedIds[0] !== pickedCharId || cur.selectedPuppetPart !== closestPart)) {
        cur.onSelectPuppetPart(closestPart, pickedCharId);
      }
      cur.onToggleLimbPin(pickedCharId, pinId);
    };

    const setCameraPoseDirty = (dirty: boolean) => {
      if (refs.lastCameraPoseDirty === dirty) return;
      refs.lastCameraPoseDirty = dirty;
      stateRef.current.onCameraPoseDirtyChange?.(dirty);
    };

    const onViewportWheel = () => {
      const cur = stateRef.current;
      const activeCamId = cur.sceneState.activeCameraId;
      if (activeCamId === 'studio' || cur.viewLocked || cur.isPlaying) return;
      refs.userAdjustedCamOverride = { cameraId: activeCamId, playhead: cur.playhead };
      setCameraPoseDirty(true);
    };

    const onControlsEnd = () => {
      refs.controlsDragging = false;
      if (refs.orthoAppliedMode !== 'off') {
        // Orthographic profile panning & magnification must never overwrite saved 3D camera cues
        return;
      }
      const cur = stateRef.current;
      const activeCamId = cur.sceneState.activeCameraId;
      if (activeCamId !== 'studio') {
        refs.userAdjustedCamOverride = { cameraId: activeCamId, playhead: cur.playhead };
        setCameraPoseDirty(true);
        const hasCues = cameraHasTimelineCues(cur.sceneState.cameraLookCues, activeCamId);
        // Protect keyed camera presets & earlier keys — only auto-write base camera pose when unkeyed
        if (hasCues) return;

        const activeCamDef = cur.sceneState.cameras.find((c) => c.id === activeCamId);
        let updatedFollowOffset: [number, number, number] | undefined;
        if (activeCamDef?.followItemId && activeCamDef.followOffset) {
          const fEntry = refs.itemGroups.get(activeCamDef.followItemId);
          if (fEntry) {
            const yaw = activeCamDef.id.startsWith('cam_ai_') ? 0 : fEntry.group.rotation.y;
            const fwdX = Math.sin(yaw);
            const fwdZ = Math.cos(yaw);
            const rightX = Math.cos(yaw);
            const rightZ = -Math.sin(yaw);
            let baseX = fEntry.group.position.x;
            let baseY = fEntry.group.position.y;
            let baseZ = fEntry.group.position.z;
            if (fEntry.kind === 'character' && activeCamDef.lookAtBone === 'head') {
              const scaleY = Math.max(0.2, Math.abs(fEntry.group.scale.y || 1));
              const rt = fEntry.runtime;
              const charH = rt ? Math.max(0.55, rt.boundsSize.y * scaleY) : 1.75 * scaleY;
              const crownLocalY = rt
                ? (rt.boundsCenter.y + rt.boundsSize.y * 0.5) * scaleY
                : 1.75 * scaleY;
              baseY = fEntry.group.position.y + crownLocalY - charH * 0.17;
              const headNode = resolveCharacterBoneNode(fEntry, 'head');
              if (headNode && activeCamDef.followItemId === activeCamDef.lookAtItemId) {
                headNode.getWorldPosition(_camHeadWorldPos);
                baseX = _camHeadWorldPos.x;
                baseZ = _camHeadWorldPos.z;
              }
            }
            const dx = camera.position.x - baseX;
            const dy = camera.position.y - baseY;
            const dz = camera.position.z - baseZ;
            updatedFollowOffset = [
              round2(dx * rightX + dz * rightZ),
              round2(dy),
              round2(dx * fwdX + dz * fwdZ),
            ];
          }
        }
        const nextCamPos: [number, number, number] = [
          round2(camera.position.x),
          round2(camera.position.y),
          round2(camera.position.z),
        ];
        const nextCamTgt: [number, number, number] = [
          round2(refs.controls.target.x),
          round2(refs.controls.target.y),
          round2(refs.controls.target.z),
        ];
        refs.lastSelfWrittenCamPoseSig = `${activeCamId}:${nextCamPos.join(',')}:${nextCamTgt.join(',')}:${round2(activeCamDef?.fov ?? camera.fov)}`;
        cur.onUpdateCamera(activeCamId, {
          position: nextCamPos,
          target: nextCamTgt,
          ...(updatedFollowOffset ? { followOffset: updatedFollowOffset } : {}),
        });
      } else {
        refs.studioOrbitPose.position.copy(camera.position);
        refs.studioOrbitPose.target.copy(refs.controls.target);
        refs.studioOrbitPose.fov = camera.fov;
        cur.onUpdateStudioCamera?.({
          position: [
            Number(camera.position.x.toFixed(3)),
            Number(camera.position.y.toFixed(3)),
            Number(camera.position.z.toFixed(3)),
          ],
          target: [
            Number(refs.controls.target.x.toFixed(3)),
            Number(refs.controls.target.y.toFixed(3)),
            Number(refs.controls.target.z.toFixed(3)),
          ],
          fov: Math.round(camera.fov),
        });
      }
    };

    const bindDomControls = (domEl: HTMLElement, targetVec = new THREE.Vector3(0, 0.85, 0)) => {
      transformControls = new TransformControls(camera, domEl);
      transformControls.setSize(0.85);
      const gizmoHelper = transformControls.getHelper();
      gizmoHelper.renderOrder = 1000;
      scene.add(gizmoHelper);
      transformControls.addEventListener('dragging-changed', onGizmoDraggingChanged);
      transformControls.addEventListener('objectChange', onGizmoObjectChange);

      controls = new OrbitControls(camera, domEl);
      controls.target.copy(targetVec);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 0.8;
      controls.maxDistance = 120;
      controls.screenSpacePanning = true;
      const handleControlsStart = () => {
        refs.controlsDragging = true;
        cancelCamGoal();
        if (!stateRef.current.viewLocked) {
          stateRef.current.onUserOrbitStart?.();
        }
      };
      attachCursorMagnify(controls, camera, domEl, { onMagnifyStart: handleControlsStart });
      controls.update();
      controls.addEventListener('start', handleControlsStart);
      controls.addEventListener('end', onControlsEnd);

      domEl.addEventListener('pointerdown', onPointerDown, { capture: true });
      domEl.addEventListener('pointerup', onPointerUp);
      domEl.addEventListener('dblclick', onDoubleClick);
      domEl.addEventListener('wheel', onViewportWheel, { passive: true });
      window.addEventListener('pointermove', onWindowPointerMove);
      window.addEventListener('pointerup', finishDotDrag);

      refs.transformControls = transformControls;
      refs.controls = controls;
      if (refs.orthoAppliedMode !== 'off') {
        controls.object = refs.orthoCamera;
        controls.minZoom = 0.12;
        controls.maxZoom = 28;
        (transformControls as unknown as { camera: THREE.Camera }).camera = refs.orthoCamera;
      }
      syncModKeys(ctrlHeld);
    };

    const unbindDomControls = () => {
      const domEl = refs.renderer.domElement;
      domEl.removeEventListener('pointerdown', onPointerDown, { capture: true });
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('dblclick', onDoubleClick);
      domEl.removeEventListener('wheel', onViewportWheel);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', finishDotDrag);
      if (refs.transformControls) {
        refs.transformControls.removeEventListener('dragging-changed', onGizmoDraggingChanged);
        refs.transformControls.removeEventListener('objectChange', onGizmoObjectChange);
        scene.remove(refs.transformControls.getHelper());
        refs.transformControls.detach();
        refs.transformControls.dispose();
      }
      if (refs.controls) {
        refs.controls.removeEventListener('start', cancelCamGoal);
        refs.controls.removeEventListener('end', onControlsEnd);
        refs.controls.dispose();
      }
    };

    const applyOrthoMode = (nextMode: StoryOrthoViewLockMode) => {
      if (refs.orthoAppliedMode === nextMode) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      if (nextMode === 'off') {
        refs.orthoAppliedMode = 'off';
        refs.orthoCamera.up.set(0, 1, 0);
        refs.camera.up.set(0, 1, 0);
        const visHalfH = refs.orthoHalfHeight / Math.max(0.12, refs.orthoCamera.zoom || 1);
        const halfFovRad = THREE.MathUtils.degToRad(Math.max(12, refs.camera.fov || 45) * 0.5);
        const matchDist = THREE.MathUtils.clamp(
          visHalfH / Math.max(0.05, Math.tan(halfFovRad)),
          0.9,
          65
        );
        _arcDir.subVectors(refs.orthoCamera.position, refs.controls.target);
        const orthoLen = _arcDir.length();
        if (orthoLen < 1e-4 || Math.abs(_arcDir.y) > 0.96 * orthoLen) {
          _arcDir.set(0.35, 0.42, 0.88).normalize();
        } else {
          _arcDir.normalize();
        }
        refs.camera.position.copy(refs.controls.target).addScaledVector(_arcDir, matchDist);
        refs.camera.lookAt(refs.controls.target);
        refs.camera.updateMatrixWorld();

        if (refs.controls) {
          refs.controls.object = refs.camera;
          refs.controls.minDistance = 0.8;
          refs.controls.maxDistance = 120;
          const prevDamp = refs.controls.enableDamping;
          refs.controls.enableDamping = false;
          refs.controls.update();
          refs.controls.enableDamping = prevDamp;
        }
        if (refs.transformControls) {
          (refs.transformControls as unknown as { camera: THREE.Camera }).camera = refs.camera;
        }
        refs.camGoalPos = null;
        refs.camGoalTarget = null;
        refs.camGoalDist = null;
        syncModKeys(ctrlHeld);
        return;
      }

      const wasOff = refs.orthoAppliedMode === 'off';
      refs.orthoAppliedMode = nextMode;

      const cur = stateRef.current;
      const selCharId =
        cur.selectedIds.find((id) => {
          const it = cur.sceneState.items.find((x) => x.id === id);
          return it?.kind === 'character' && refs.itemGroups.has(id);
        }) ??
        cur.sceneState.items.find((i) => i.kind === 'character' && refs.itemGroups.has(i.id))?.id;
      const charEntry = selCharId ? refs.itemGroups.get(selCharId) : undefined;
      const charQuat = new THREE.Quaternion();
      const charScale = new THREE.Vector3(1, 1, 1);
      if (charEntry) {
        charEntry.group.updateMatrixWorld(true);
        charEntry.group.getWorldQuaternion(charQuat);
        charEntry.group.getWorldScale(charScale);
      }
      const charRight = new THREE.Vector3(1, 0, 0).applyQuaternion(charQuat).normalize();
      const charUp = new THREE.Vector3(0, 1, 0).applyQuaternion(charQuat).normalize();
      const charForward = new THREE.Vector3(0, 0, 1).applyQuaternion(charQuat).normalize();
      const avgScale = Math.max(0.25, (charScale.x + charScale.y + charScale.z) / 3);

      if (wasOff) {
        const nextTarget = refs.controls.target.clone();
        let nextHalfHeight = 1.2;
        if (charEntry) {
          const focusHead = Boolean(
            cur.smartSnapPinAdjustActive && (cur.smartSnapPinZone ?? 'headFace') === 'headFace'
          );
          if (focusHead && resolveHeadCenterForEntry(charEntry, _bmHeadCenter)) {
            nextTarget.copy(_bmHeadCenter);
            nextHalfHeight = THREE.MathUtils.clamp(0.32 * avgScale, 0.22, 1.4);
          } else {
            _box.setFromObject(charEntry.group);
            if (!_box.isEmpty()) {
              _box.getCenter(nextTarget);
              _box.getSize(_boxSize);
              nextHalfHeight = THREE.MathUtils.clamp(_boxSize.y * 0.58, 0.32, 3.2);
            } else {
              nextTarget.copy(charEntry.group.position).addScaledVector(charUp, 0.9 * avgScale);
              nextHalfHeight = THREE.MathUtils.clamp(1.05 * avgScale, 0.32, 3.2);
            }
          }
        }
        refs.orthoHalfHeight = nextHalfHeight;
        refs.orthoCamera.zoom = 1;
        refs.controls.target.copy(nextTarget);
      }

      const axisDir = new THREE.Vector3();
      const upDir = new THREE.Vector3();
      if (nextMode === 'front') {
        axisDir.copy(charForward);
        upDir.copy(charUp);
      } else if (nextMode === 'left') {
        axisDir.copy(charRight).negate();
        upDir.copy(charUp);
      } else if (nextMode === 'right') {
        axisDir.copy(charRight);
        upDir.copy(charUp);
      } else {
        // Top view: cam.up = -charForward avoids gimbal lock and keeps Left/Right unmirrored
        axisDir.copy(charUp);
        upDir.copy(charForward).negate();
      }

      updateOrthoCameraFrustum(refs.orthoCamera, refs.orthoHalfHeight, w, h);
      refs.orthoCamera.position.copy(refs.controls.target).addScaledVector(axisDir, 25);
      refs.orthoCamera.up.copy(upDir);
      refs.orthoCamera.lookAt(refs.controls.target);
      refs.orthoCamera.updateMatrixWorld();

      if (refs.controls) {
        refs.controls.object = refs.orthoCamera;
        refs.controls.minZoom = 0.12;
        refs.controls.maxZoom = 28;
        const prevDamp = refs.controls.enableDamping;
        refs.controls.enableDamping = false;
        refs.controls.update();
        refs.controls.enableDamping = prevDamp;
      }
      if (refs.transformControls) {
        (refs.transformControls as unknown as { camera: THREE.Camera }).camera = refs.orthoCamera;
      }
      refs.camGoalPos = null;
      refs.camGoalTarget = null;
      refs.camGoalDist = null;
      syncModKeys(ctrlHeld);
    };
    refs.applyOrthoMode = applyOrthoMode;

    bindDomControls(renderer.domElement, initStudioTarget);
    if ((stateRef.current.orthoLockMode ?? 'off') !== 'off') {
      applyOrthoMode(stateRef.current.orthoLockMode!);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (refs.offlineRenderBusy) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      updateOrthoCameraFrustum(refs.orthoCamera, refs.orthoHalfHeight, w, h);
      refs.renderer.setSize(w, h);
      refs.postPipeline?.setSize(w, h);
    });
    resizeObserver.observe(container);

    let active = true;
    let frameId = 0;
    let lastTime = performance.now();
    let lastStatsEmitMs = 0;
    let lastStatsSelKey = '';
    let cpuWorkAccMs = 0;
    let cpuWindowStartMs = lastTime;
    let govFrames = 0;
    let govWindowStartMs = lastTime;
    let govLowStreak = 0;
    let govHighStreak = 0;
    let lastCullCamId = refs.activeCameraIdApplied;
    let lastEvalPlayhead = -1;
    let lastWasPlaying = false;
    let lastCamPoseEmitMs = 0;

    function afterDraw(cb: () => void) {
      const activeRenderer = refs.renderer;
      const gl =
        typeof activeRenderer.getContext === 'function'
          ? (activeRenderer.getContext() as Partial<WebGL2RenderingContext> | null)
          : null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 65);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE ?? 0x9117, 0);
      gl.flush?.();
      const poll = () => {
        if (!active) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        const status = sync ? gl.clientWaitSync?.(sync, 0, 0) : gl.ALREADY_SIGNALED;
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          if (sync) gl.deleteSync?.(sync);
          cb();
        } else {
          frameId = window.setTimeout(poll, 14);
        }
      };
      frameId = window.setTimeout(poll, 14);
    }

    const emitTelemetryIfDue = (cur: typeof stateRef.current, nowMs: number) => {
      if (!cur.onStatsChange) return;
      const selKey = cur.selectedIds.join(',');
      if (nowMs - lastStatsEmitMs < 450 && selKey === lastStatsSelKey) return;

      const gizmoHelper = refs.transformControls?.getHelper();
      let totalTriangles = 0;
      const seenGeos = new Set<THREE.BufferGeometry>();
      const seenTexs = new Set<THREE.Texture>();
      let vramBytes = 0;

      // Visible scene triangles (excluding editor gizmos/helpers)
      _traverseStack.length = 0;
      _traverseStack.push(scene);
      while (_traverseStack.length > 0) {
        const obj = _traverseStack.pop()!;
        if (
          obj === gizmoHelper ||
          obj === refs.selectionBox ||
          obj === refs.gridHelper ||
          obj === refs.originMarker ||
          obj === refs.jointIndicator ||
          obj === refs.boneProxy ||
          obj === refs.shaftProxy ||
          obj === refs.customShaftRig?.handlesGroup ||
          obj === refs.customShaftRig?.previewGroup ||
          obj === refs.pinRig.root ||
          obj === refs.designerStageVisuals.root
        ) {
          continue;
        }
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) {
            vramBytes += estimateGeometryBytes(mesh.geometry, seenGeos);
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (let mIdx = 0; mIdx < mats.length; mIdx++) {
            const mat = mats[mIdx] as unknown as Record<string, unknown> | null | undefined;
            if (!mat) continue;
            for (let kIdx = 0; kIdx < TEXTURE_MATERIAL_KEYS.length; kIdx++) {
              const t = mat[TEXTURE_MATERIAL_KEYS[kIdx]] as THREE.Texture | undefined;
              if (t && (t as unknown as { isTexture?: boolean }).isTexture) {
                vramBytes += estimateTextureBytes(t, seenTexs);
              }
            }
          }
        }
        const children = obj.children;
        for (let i = 0; i < children.length; i++) {
          _traverseStack.push(children[i]);
        }
      }

      // Count visible scene triangles cleanly (pruning hidden branches)
      _traverseStack.length = 0;
      _traverseStack.push(scene);
      while (_traverseStack.length > 0) {
        const obj = _traverseStack.pop()!;
        if (
          !obj.visible ||
          obj === gizmoHelper ||
          obj === refs.selectionBox ||
          obj === refs.gridHelper ||
          obj === refs.originMarker ||
          obj === refs.jointIndicator ||
          obj === refs.boneProxy ||
          obj === refs.shaftProxy ||
          obj === refs.customShaftRig?.handlesGroup ||
          obj === refs.customShaftRig?.previewGroup ||
          obj === refs.pinRig.root ||
          obj === refs.poseAssistVisuals.root ||
          obj === refs.marionetteOverlay.root ||
          obj === refs.bodyCollisionVisuals.root ||
          obj === refs.designerStageVisuals.root
        ) {
          continue;
        }
        if ((obj as THREE.Mesh).isMesh) {
          totalTriangles += countMeshTriangles(obj as THREE.Mesh);
        }
        const children = obj.children;
        for (let i = 0; i < children.length; i++) {
          _traverseStack.push(children[i]);
        }
      }

      if (scene.environment && (scene.environment as unknown as { isTexture?: boolean }).isTexture) {
        vramBytes += estimateTextureBytes(scene.environment, seenTexs);
      }
      if (scene.background && (scene.background as unknown as { isTexture?: boolean }).isTexture) {
        vramBytes += estimateTextureBytes(scene.background as THREE.Texture, seenTexs);
      }
      const domEl = refs.renderer.domElement;
      if (domEl && domEl.width > 0 && domEl.height > 0) {
        vramBytes += domEl.width * domEl.height * 8;
      }

      let selectedTriangles = 0;
      for (let i = 0; i < cur.selectedIds.length; i++) {
        const id = cur.selectedIds[i];
        const selObj =
          refs.itemGroups.get(id)?.group ??
          refs.lightGroups.get(id)?.group ??
          refs.cameraGroups.get(id);
        if (selObj) {
          selectedTriangles += countObjectTriangles(selObj);
        }
      }

      const elapsedWindow = Math.max(1, nowMs - cpuWindowStartMs);
      const cpuPct =
        nowMs - lastStatsEmitMs >= 450
          ? Math.min(100, Math.max(0, Math.round((cpuWorkAccMs / elapsedWindow) * 100)))
          : Math.min(100, Math.max(0, Math.round((cpuWorkAccMs / elapsedWindow) * 100)));

      if (nowMs - lastStatsEmitMs >= 450) {
        cpuWorkAccMs = 0;
        cpuWindowStartMs = nowMs;
        lastStatsEmitMs = nowMs;
      }
      lastStatsSelKey = selKey;

      cur.onStatsChange({
        totalTriangles,
        selectedTriangles,
        vramMb: Math.round((vramBytes / (1024 * 1024)) * 10) / 10,
        cpuPct,
      });
    };

    const executeFrame = (
      now: number,
      dt: number,
      isOffline: boolean,
      allowOfflineBreath: boolean,
    ) => {
      const effElapsedSec =
        isOffline && refs.offlineElapsedSec !== null ? refs.offlineElapsedSec : now * 0.001;
      const liveViewCam: THREE.Camera = isOffline ? refs.camera : getActiveViewportCamera();
      const isOrthoLive = !isOffline && (liveViewCam as THREE.OrthographicCamera).isOrthographicCamera;
      try {
        const cur = stateRef.current;
        const look = cur.sceneState.look;

        // Environment / Atmosphere / Backdrop / Exposure
        const backdropDef =
          STORY_BACKDROPS.find((b) => b.id === look.backdropId) ?? STORY_BACKDROPS[0];
        if (!cur.sceneState.worldImported) {
          const desiredBg = look.skyColor || backdropDef.skyColor;
          if ((refs.scene.background as THREE.Color | null)?.getHexString) {
            refs.scene.background = new THREE.Color(desiredBg);
          }
          refs.groundMat.color.set(backdropDef.groundColor);
        }

        if (look.fogDensity > 0.005) {
          const fogHex = look.fogColor || backdropDef.skyColor;
          if (!refs.scene.fog || !(refs.scene.fog instanceof THREE.FogExp2)) {
            refs.scene.fog = new THREE.FogExp2(fogHex, look.fogDensity * 0.06);
          } else {
            refs.scene.fog.color.set(fogHex);
            refs.scene.fog.density = look.fogDensity * 0.06;
          }
        } else if (!cur.sceneState.worldImported) {
          refs.scene.fog = null;
        }

        if (cur.sceneState.worldImported && cur.currentLevel) {
          const skyDome =
            (refs.scene.userData.__makerSkyDome as THREE.Mesh | undefined) ??
            (refs.scene.getObjectByName('maker-skydome') as THREE.Mesh | undefined);
          if (skyDome) {
            skyDome.visible = true;
            skyDome.scale.setScalar(1);
            if (look.skyDomeEnabled) {
              const moodDef =
                STORY_SKY_MOOD_PRESETS.find((m) => m.id === (look.skyMoodId ?? 'clear')) ??
                STORY_SKY_MOOD_PRESETS[1];
              const skyU = skyDome.userData?.skyUniforms as
                | {
                    uZenith?: { value: THREE.Color };
                    uMidSky?: { value: THREE.Color };
                    uHorizon?: { value: THREE.Color };
                    uHorizonBand?: { value: number };
                    uHorizonContrast?: { value: number };
                    uSkyVignette?: { value: number };
                    uCloudDensity?: { value: number };
                    uCloudOpacity?: { value: number };
                    uCloudSoftness?: { value: number };
                    uCloudSeparation?: { value: number };
                    uCloudEdgeDetail?: { value: number };
                    uCloudHeightNorm?: { value: number };
                    uCloudScale?: { value: number };
                    uCloudColor?: { value: THREE.Color };
                    uCloudTopLight?: { value: number };
                    uCloudShadowColor?: { value: THREE.Color };
                    uCloudShadowOverride?: { value: number };
                    uCloudShadowDepth?: { value: number };
                    uStormFactor?: { value: number };
                  }
                | undefined;
              const stormActive = Boolean(look.stormClouds || look.weatherKind === 'storm');
              const stormVal = stormActive
                ? THREE.MathUtils.clamp(look.stormIntensity ?? 0.75, 0, 1)
                : 0;
              refs.scene.userData.__makerCloudSpeed = THREE.MathUtils.clamp(
                look.cloudSpeed ?? 0.85,
                0,
                3
              );
              refs.scene.userData.__makerStormFactor = stormVal;
              refs.scene.userData.__makerStormLightning = stormActive;
              if (skyU) {
                if (look.skyMoodId && look.skyMoodId !== 'studio') {
                  skyU.uZenith?.value.set(look.skyZenithColor || moodDef.zenithColor);
                  skyU.uMidSky?.value.set(look.skyMidColor || moodDef.midColor);
                  skyU.uHorizon?.value.set(look.skyColor || moodDef.horizonColor);
                } else {
                  if (look.skyZenithColor) skyU.uZenith?.value.set(look.skyZenithColor);
                  if (look.skyMidColor) skyU.uMidSky?.value.set(look.skyMidColor);
                  if (look.skyColor) skyU.uHorizon?.value.set(look.skyColor);
                }
                if (skyU.uHorizonBand) {
                  skyU.uHorizonBand.value = THREE.MathUtils.clamp(look.skyHorizonBand ?? 0.34, 0.1, 0.9);
                }
                if (skyU.uHorizonContrast) {
                  skyU.uHorizonContrast.value = THREE.MathUtils.clamp(look.skyHorizonContrast ?? 1.0, 0.55, 1.65);
                }
                if (skyU.uSkyVignette) {
                  skyU.uSkyVignette.value = THREE.MathUtils.clamp(look.skyVignette ?? 0.0, 0, 1);
                }
                if (skyU.uCloudDensity) {
                  skyU.uCloudDensity.value = THREE.MathUtils.clamp(
                    look.cloudDensity ?? moodDef.defaultCloudDensity,
                    0,
                    1
                  );
                }
                if (skyU.uCloudOpacity) {
                  skyU.uCloudOpacity.value = THREE.MathUtils.clamp(look.cloudOpacity ?? 0.85, 0, 1);
                }
                if (skyU.uCloudSoftness) {
                  skyU.uCloudSoftness.value = THREE.MathUtils.clamp(look.cloudSoftness ?? 0.62, 0.05, 1.0);
                }
                if (skyU.uCloudSeparation) {
                  skyU.uCloudSeparation.value = THREE.MathUtils.clamp(look.cloudSeparation ?? 0.0, 0, 1);
                }
                if (skyU.uCloudEdgeDetail) {
                  skyU.uCloudEdgeDetail.value = THREE.MathUtils.clamp(look.cloudEdgeDetail ?? 0.65, 0, 1);
                }
                if (skyU.uCloudScale) {
                  skyU.uCloudScale.value = THREE.MathUtils.clamp(look.cloudScale ?? 1.0, 0.5, 2.0);
                }
                if (skyU.uCloudHeightNorm) {
                  skyU.uCloudHeightNorm.value = THREE.MathUtils.clamp(
                    ((look.cloudHeight ?? 0) + 20) / 80,
                    0,
                    1
                  );
                }
                if (skyU.uStormFactor) skyU.uStormFactor.value = stormVal;
                if (skyU.uCloudColor) {
                  skyU.uCloudColor.value
                    .set(look.cloudTopColor || moodDef.cloudColor)
                    .lerp(_storyCloudCol.set('#4D5868'), stormVal * 0.65);
                }
                if (skyU.uCloudTopLight) {
                  skyU.uCloudTopLight.value = THREE.MathUtils.clamp(look.cloudTopLight ?? 1.05, 0.35, 1.9);
                }
                if (skyU.uCloudShadowOverride) {
                  skyU.uCloudShadowOverride.value = look.cloudShadowColor ? 1.0 : 0.0;
                }
                if (skyU.uCloudShadowColor && look.cloudShadowColor) {
                  skyU.uCloudShadowColor.value.set(look.cloudShadowColor);
                }
                if (skyU.uCloudShadowDepth) {
                  skyU.uCloudShadowDepth.value = THREE.MathUtils.clamp(look.cloudShadowDepth ?? 0.55, 0, 1.5);
                }
              }
            }
          }
          const starsObj =
            (refs.scene.userData.__makerStars as THREE.Object3D | undefined) ??
            refs.scene.getObjectByName('maker-stars');
          if (starsObj) starsObj.scale.setScalar(1);
          syncSkyDomeToCamera(refs.scene, liveViewCam.position);
          updateSkyClouds(
            refs.scene,
            effElapsedSec,
            look.skyDomeEnabled ? (look.weatherWind ?? 0.4) : (cur.currentLevel.wind ?? 0.4)
          );
        } else if (look.skyDomeEnabled) {
          ensureSkyDome(refs.scene);
          const skyDome =
            (refs.scene.userData.__makerSkyDome as THREE.Mesh | undefined) ??
            (refs.scene.getObjectByName('maker-skydome') as THREE.Mesh | undefined);
          const starsObj =
            (refs.scene.userData.__makerStars as THREE.Points | undefined) ??
            (refs.scene.getObjectByName('maker-stars') as THREE.Points | undefined);
          const cloudsObj =
            (refs.scene.userData.__makerClouds as THREE.Object3D | undefined) ??
            refs.scene.getObjectByName('maker-clouds');
          if (cloudsObj) cloudsObj.visible = false;
          const moodDef =
            STORY_SKY_MOOD_PRESETS.find((m) => m.id === (look.skyMoodId ?? 'clear')) ??
            STORY_SKY_MOOD_PRESETS[1];
          const stormActive = Boolean(look.stormClouds || look.weatherKind === 'storm');
          const stormVal = stormActive
            ? THREE.MathUtils.clamp(look.stormIntensity ?? 0.75, 0, 1)
            : 0;
          const sunAzRad = ((look.sunAngleDeg ?? 42) * Math.PI) / 180;
          const sunElRad = (THREE.MathUtils.clamp(look.sunElevationDeg ?? 46, 5, 85) * Math.PI) / 180;
          const keyLightDefSky =
            cur.sceneState.lights.find(
              (l) => l.kind === 'directional' && l.visible && !l.isolateToTarget
            ) ?? cur.sceneState.lights.find((l) => l.kind === 'directional');
          refs.scene.userData.__makerCloudSpeed = THREE.MathUtils.clamp(
            look.cloudSpeed ?? 0.85,
            0,
            3
          );
          refs.scene.userData.__makerStormFactor = stormVal;
          refs.scene.userData.__makerStormLightning = stormActive;
          if (skyDome) {
            skyDome.visible = true;
            // Fit inside Studio 450m far plane while keeping crisp depth precision for DoF & Mist
            skyDome.scale.setScalar(0.14);
            const skyU = skyDome.userData?.skyUniforms as
              | {
                  uZenith?: { value: THREE.Color };
                  uMidSky?: { value: THREE.Color };
                  uHorizon?: { value: THREE.Color };
                  uHorizonBand?: { value: number };
                  uHorizonContrast?: { value: number };
                  uSkyVignette?: { value: number };
                  uSunDir?: { value: THREE.Vector3 };
                  uSunColor?: { value: THREE.Color };
                  uSunVisible?: { value: number };
                  uWarmGlow?: { value: number };
                  uMoonVis?: { value: number };
                  uCloudDensity?: { value: number };
                  uCloudOpacity?: { value: number };
                  uCloudSoftness?: { value: number };
                  uCloudSeparation?: { value: number };
                  uCloudEdgeDetail?: { value: number };
                  uCloudHeightNorm?: { value: number };
                  uCloudScale?: { value: number };
                  uCloudColor?: { value: THREE.Color };
                  uCloudTopLight?: { value: number };
                  uCloudShadowColor?: { value: THREE.Color };
                  uCloudShadowOverride?: { value: number };
                  uCloudShadowDepth?: { value: number };
                  uStormFactor?: { value: number };
                  uLightningFlash?: { value: number };
                }
              | undefined;
            if (skyU) {
              _storySkyZenith.set(look.skyZenithColor || moodDef.zenithColor);
              _storySkyMid.set(look.skyMidColor || moodDef.midColor);
              _storySkyHorizon.set(look.skyColor || moodDef.horizonColor);
              if (stormVal > 0.01) {
                _storySkyZenith.lerp(_storyCloudCol.set('#161D28'), stormVal * 0.72);
                _storySkyHorizon.lerp(_storyCloudCol.set('#4D5A6B'), stormVal * 0.65);
              }
              skyU.uZenith?.value.copy(_storySkyZenith);
              skyU.uMidSky?.value.copy(_storySkyMid);
              skyU.uHorizon?.value.copy(_storySkyHorizon);
              if (skyU.uHorizonBand) {
                skyU.uHorizonBand.value = THREE.MathUtils.clamp(look.skyHorizonBand ?? 0.34, 0.1, 0.9);
              }
              if (skyU.uHorizonContrast) {
                skyU.uHorizonContrast.value = THREE.MathUtils.clamp(look.skyHorizonContrast ?? 1.0, 0.55, 1.65);
              }
              if (skyU.uSkyVignette) {
                skyU.uSkyVignette.value = THREE.MathUtils.clamp(look.skyVignette ?? 0.0, 0, 1);
              }
              skyU.uSunDir?.value
                .set(
                  Math.cos(sunAzRad) * Math.cos(sunElRad),
                  Math.sin(sunElRad),
                  Math.sin(sunAzRad) * Math.cos(sunElRad)
                )
                .normalize();
              skyU.uSunColor?.value.set(keyLightDefSky?.color ?? '#FFF2CC');
              if (skyU.uSunVisible) {
                skyU.uSunVisible.value = moodDef.sunVisible && !stormActive ? 1.0 : 0.0;
              }
              if (skyU.uWarmGlow) skyU.uWarmGlow.value = moodDef.warmGlow;
              if (skyU.uMoonVis) skyU.uMoonVis.value = moodDef.nightFactor > 0.4 ? 0.9 : 0.0;
              if (skyU.uCloudDensity) {
                skyU.uCloudDensity.value = THREE.MathUtils.clamp(
                  look.cloudDensity ?? moodDef.defaultCloudDensity,
                  0,
                  1
                );
              }
              if (skyU.uCloudOpacity) {
                skyU.uCloudOpacity.value = THREE.MathUtils.clamp(look.cloudOpacity ?? 0.85, 0, 1);
              }
              if (skyU.uCloudSoftness) {
                skyU.uCloudSoftness.value = THREE.MathUtils.clamp(look.cloudSoftness ?? 0.62, 0.05, 1.0);
              }
              if (skyU.uCloudSeparation) {
                skyU.uCloudSeparation.value = THREE.MathUtils.clamp(look.cloudSeparation ?? 0.0, 0, 1);
              }
              if (skyU.uCloudEdgeDetail) {
                skyU.uCloudEdgeDetail.value = THREE.MathUtils.clamp(look.cloudEdgeDetail ?? 0.65, 0, 1);
              }
              if (skyU.uCloudHeightNorm) {
                skyU.uCloudHeightNorm.value = THREE.MathUtils.clamp(
                  ((look.cloudHeight ?? 0) + 20) / 80,
                  0,
                  1
                );
              }
              if (skyU.uCloudScale) {
                skyU.uCloudScale.value = THREE.MathUtils.clamp(look.cloudScale ?? 1.0, 0.5, 2.0);
              }
              if (skyU.uCloudColor) {
                skyU.uCloudColor.value
                  .set(look.cloudTopColor || moodDef.cloudColor)
                  .lerp(_storyCloudCol.set('#4D5868'), stormVal * 0.68);
              }
              if (skyU.uCloudTopLight) {
                skyU.uCloudTopLight.value = THREE.MathUtils.clamp(look.cloudTopLight ?? 1.05, 0.35, 1.9);
              }
              if (skyU.uCloudShadowOverride) {
                skyU.uCloudShadowOverride.value = look.cloudShadowColor ? 1.0 : 0.0;
              }
              if (skyU.uCloudShadowColor && look.cloudShadowColor) {
                skyU.uCloudShadowColor.value.set(look.cloudShadowColor);
              }
              if (skyU.uCloudShadowDepth) {
                skyU.uCloudShadowDepth.value = THREE.MathUtils.clamp(look.cloudShadowDepth ?? 0.55, 0, 1.5);
              }
              if (skyU.uStormFactor) skyU.uStormFactor.value = stormVal;
              if (!stormActive && skyU.uLightningFlash) skyU.uLightningFlash.value = 0;
            }
          }
          if (starsObj) {
            starsObj.scale.setScalar(0.14);
            starsObj.visible = moodDef.nightFactor > 0.35;
            starsObj.userData.baseOpacity = THREE.MathUtils.clamp(
              moodDef.nightFactor * 0.92 * (1 - (look.cloudDensity ?? 0.4) * 0.55),
              0,
              1
            );
          }
          syncSkyDomeToCamera(refs.scene, liveViewCam.position);
          updateSkyClouds(refs.scene, effElapsedSec, look.weatherWind ?? 0.4);
        } else {
          const skyDome =
            (refs.scene.userData.__makerSkyDome as THREE.Mesh | undefined) ??
            (refs.scene.getObjectByName('maker-skydome') as THREE.Mesh | undefined);
          if (skyDome) skyDome.visible = false;
          const starsObj =
            (refs.scene.userData.__makerStars as THREE.Object3D | undefined) ??
            refs.scene.getObjectByName('maker-stars');
          if (starsObj) starsObj.visible = false;
          const cloudsObj =
            (refs.scene.userData.__makerClouds as THREE.Object3D | undefined) ??
            refs.scene.getObjectByName('maker-clouds');
          if (cloudsObj) cloudsObj.visible = false;
        }

        const cinema = resolveStoryCinemaSettings(look);
        const targetTm =
          cinema.toneMapping === 'aces'
            ? THREE.ACESFilmicToneMapping
            : THREE.AgXToneMapping;
        if (refs.renderer.toneMapping !== targetTm) {
          refs.renderer.toneMapping = targetTm;
        }
        refs.renderer.toneMappingExposure = THREE.MathUtils.clamp(look.exposure, 0.35, 2.2);
        const soloLightId = look.soloLightId || null;
        const allowAmbientLight = !soloLightId || soloLightId === 'ambient';
        const allowRimLight = !soloLightId || soloLightId === 'rim';
        const allowIblLight = !soloLightId || soloLightId === 'ibl';
        refs.hemiLight.intensity = allowAmbientLight
          ? Math.max(0, look.ambientFill / Math.max(0.65, look.contrast))
          : 0;
        refs.rimLight.intensity = allowRimLight
          ? Math.max(0, cinema.rimLightIntensity) * look.contrast
          : 0;
        refs.rimLight.color.set(cinema.rimLightColor || '#F3C454');

        const targetShadowRes = refs.isSoftwareGl
          ? 512
          : cinema.shadowQuality === 'ultra'
          ? 4096
          : cinema.shadowQuality === 'high'
          ? 2048
          : cinema.shadowQuality === 'low'
          ? 512
          : 1024;

        // Sync Lights
        for (const lDef of cur.sceneState.lights) {
          const lEntry = refs.lightGroups.get(lDef.id);
          if (!lEntry) continue;
          const isSoloed = Boolean(soloLightId && soloLightId === lDef.id);
          const effectiveVisible = lDef.visible || isSoloed;
          const isLinked = Boolean(lDef.assignedItemId && refs.itemGroups.has(lDef.assignedItemId));
          const isIsolated = Boolean(effectiveVisible && lDef.isolateToTarget && isLinked);
          const mutedBySolo = Boolean(soloLightId && soloLightId !== lDef.id);
          lEntry.group.visible = effectiveVisible;
          lEntry.fixtureVisuals.visible =
            !cur.isPreviewMode &&
            cur.sceneState.showLightIcons !== false &&
            cur.selectedIds.includes(lDef.id);
          if (!isLinked && (!refs.gizmoDragging || cur.selectedIds[0] !== lDef.id)) {
            lEntry.group.position.set(lDef.position[0], lDef.position[1], lDef.position[2]);
          }
          lEntry.bulbMat.color.set(lDef.color);
          lEntry.light.color.set(lDef.color);
          const contrastScale = lDef.kind === 'directional' ? look.contrast : 1;
          lEntry.light.intensity =
            isIsolated || mutedBySolo
              ? 0
              : (lDef.kind === 'point' ? lDef.intensity * 3.2 : lDef.intensity) * contrastScale;
          lEntry.light.castShadow = isIsolated || mutedBySolo ? false : lDef.castShadow;
          if (lEntry.light instanceof THREE.PointLight) {
            const ptDist = Math.max(1, lDef.falloffDistance ?? 18);
            lEntry.light.distance = ptDist;
            lEntry.light.shadow.bias = -0.0008;
            lEntry.light.shadow.normalBias = 0.03;
            if (Math.abs(lEntry.light.shadow.camera.far - ptDist) > 0.5) {
              lEntry.light.shadow.camera.far = Math.max(6, ptDist);
              lEntry.light.shadow.camera.updateProjectionMatrix();
            }
          }
          if (lEntry.light instanceof THREE.DirectionalLight) {
            if (!isLinked) {
              lEntry.light.target.position.set(lDef.target[0], lDef.target[1], lDef.target[2]);
              lEntry.light.target.updateMatrixWorld();
              lEntry.fixtureVisuals.lookAt(lDef.target[0], lDef.target[1], lDef.target[2]);
            }
            lEntry.light.shadow.radius = 1 + lDef.softness * 5;
            const spread = THREE.MathUtils.clamp(
              look.shadowSpread ?? (cur.sceneState.worldImported ? 22 : 10),
              4,
              60
            );
            const sc = lEntry.light.shadow.camera;
            if (
              sc.left !== -spread ||
              sc.right !== spread ||
              sc.top !== spread ||
              sc.bottom !== -spread
            ) {
              sc.left = -spread;
              sc.right = spread;
              sc.top = spread;
              sc.bottom = -spread;
              sc.near = 0.5;
              sc.far = Math.max(95, spread * 4.5);
              sc.updateProjectionMatrix();
              lEntry.light.shadow.needsUpdate = true;
            }
            lEntry.light.shadow.bias = -0.0005;
            lEntry.light.shadow.normalBias = cur.sceneState.worldImported ? 0.04 : 0.025;
            if (lEntry.light.shadow.mapSize.x !== targetShadowRes) {
              lEntry.light.shadow.map?.dispose();
              lEntry.light.shadow.map = null;
              lEntry.light.shadow.mapSize.set(targetShadowRes, targetShadowRes);
              lEntry.light.shadow.needsUpdate = true;
            }
          }
        }

        // Grid visibility
        refs.gridHelper.visible = cur.sceneState.showGrid && !cur.isPreviewMode;
        refs.originMarker.visible = cur.sceneState.showGrid && !cur.isPreviewMode;
        refs.groundMesh.visible = !cur.sceneState.worldImported;

        // Pass 1: Update Characters & Unparented Props
        const camSwitchedThisFrame = lastCullCamId !== cur.sceneState.activeCameraId;
        lastCullCamId = cur.sceneState.activeCameraId;
        let hasLiveCullFrustum = false;
        if (!isOffline && !camSwitchedThisFrame) {
          _storyCullProjScreen.multiplyMatrices(
            liveViewCam.projectionMatrix,
            liveViewCam.matrixWorldInverse
          );
          const camWithDepth = liveViewCam as THREE.PerspectiveCamera & { reversedDepth?: boolean };
          _storyCullFrustum.setFromProjectionMatrix(
            _storyCullProjScreen,
            liveViewCam.coordinateSystem,
            camWithDepth.reversedDepth
          );
          hasLiveCullFrustum = true;
        }
        const useShotCompiled = Boolean(cur.previewCompiledScene && !cur.isPlaying && !isOffline);
        const evalPlayhead = useShotCompiled
          ? (cur.previewShotStartNorm ?? 0) +
            Math.max(0, Math.min(1, cur.previewShotProgress ?? 0)) *
              Math.max(0.0001, (cur.previewShotEndNorm ?? 1) - (cur.previewShotStartNorm ?? 0))
          : isOffline && refs.offlinePlayheadNorm !== null
          ? refs.offlinePlayheadNorm
          : cur.playhead;
        const evalDuration = useShotCompiled
          ? cur.previewCompiledScene!.duration
          : cur.sceneState.duration;
        const playheadJumpThreshold = Math.max(0.035, 0.25 / Math.max(0.5, evalDuration));
        const storyCutThisFrame =
          camSwitchedThisFrame ||
          lastWasPlaying !== cur.isPlaying ||
          (lastEvalPlayhead >= 0 && Math.abs(evalPlayhead - lastEvalPlayhead) > playheadJumpThreshold);
        lastEvalPlayhead = evalPlayhead;
        lastWasPlaying = cur.isPlaying;
        if (!cur.storyAnimPreview?.active) {
          animPreviewClockRef.current.presetId = '';
        }
        if (!cur.storyMixPreview?.active) {
          mixPreviewClockRef.current.sig = '';
        }

        const activeDesignerCfg =
          !isOffline &&
          !cur.isPreviewMode &&
          !cur.previewStoryboardShot &&
          !cur.liveFaceCamOpen &&
          cur.designerPreview?.active
            ? cur.designerPreview
            : null;
        if (
          designerClockRef.current.activeCharId &&
          (!activeDesignerCfg || designerClockRef.current.activeCharId !== activeDesignerCfg.characterId)
        ) {
          const prevEntry = refs.itemGroups.get(designerClockRef.current.activeCharId);
          if (prevEntry?.runtime) {
            prevEntry.runtime.instance.setWalkGaitOverride?.(null);
            prevEntry.runtime.instance.setTestOverride(null);
            prevEntry.runtime.instance.proceduralRig?.setHandTestOverride(null);
          }
          designerClockRef.current.activeCharId = null;
          designerClockRef.current.sig = '';
          designerClockRef.current.walkTravelDist = 0;
          designerClockRef.current.lastSlotApplied = '';
          designerClockRef.current.pinRig = null;
          designerClockRef.current.pinSig = '';
          designerClockRef.current.pinSnapshot = null;
          designerClockRef.current.lastNotifiedPinSig = '';
          designerClockRef.current.lastHandFocusSide = null;
          designerClockRef.current.lastHandFocusSig = '';
          designerStageVisuals.hideAll();
        }
        let designerActionVisualsUpdated = false;
        let designerGestureVisualsUpdated = false;

        for (const rawItem of cur.sceneState.items) {
          if (rawItem.kind === 'audio') continue;
          const item =
            useShotCompiled && rawItem.kind === 'character'
              ? cur.previewCompiledScene!.items.find((x) => x.id === rawItem.id) ?? rawItem
              : rawItem;
          const entry = refs.itemGroups.get(item.id);
          if (!entry) continue;
          entry.group.visible = item.visible;
          if (!item.visible) continue;
          if (
            activeDesignerCfg &&
            activeDesignerCfg.soloStage &&
            item.id !== activeDesignerCfg.characterId
          ) {
            entry.group.visible = false;
            continue;
          }

          // Update surface material overrides if needed
          if (item.kind === 'object') {
            const matSig = `${item.styleTint ?? ''}|${item.roughness ?? ''}|${item.textureStyle ?? ''}|${item.opacity ?? 1}|${look.renderStyle}|${JSON.stringify(item.pbrChannelGrades ?? null)}|${JSON.stringify(item.pbrMaterialGrades ?? null)}`;
            if (entry.lastMatSig !== matSig) {
              applyMaterialLookOverrides(entry.group, item, look.renderStyle);
              entry.lastMatSig = matSig;
            }
          } else if (item.kind === 'character') {
            const cinemaMatSig = `${cinema.velvetSheenEnabled ? 1 : 0}|${cinema.velvetSheenStrength.toFixed(2)}|${cinema.wetEyesEnabled ? 1 : 0}|${cinema.skinSssTint}`;
            if (entry.lastMatSig !== cinemaMatSig) {
              applyStoryCharacterCinemaPhysicalProps(entry.group, cinema);
              entry.lastMatSig = cinemaMatSig;
            }
          }

          const activeAttachPass1 =
            item.kind === 'object' || item.kind === 'fx'
              ? evaluateItemAttachmentAtTime(item, evalPlayhead)
              : null;

          const isDraggingThisRoot = Boolean(
            refs.gizmoDragging && refs.transformControls.object === entry.group
          );
          if (!activeAttachPass1?.parentItemId) {
            if (!isDraggingThisRoot) {
              const evalTr = evaluateLayeredItemTransform(
                item,
                evalPlayhead,
                evalDuration
              );
              let travelX = 0;
              let travelZ = 0;
              if (item.kind === 'character' && (item.motionChain?.length ?? 0) > 0) {
                const inst = entry.runtime?.instance;
                const rig = inst?.proceduralRig;
                const rigSettings = rig?.getRigSettings?.();
                const measuredLegLen = inst?.getMeasuredLegLengthMeters?.() ?? 0.78;
                const resolvePreset = (
                  presetId: string | null | undefined,
                  slot: Parameters<NonNullable<typeof rig>['resolveMotionPresetForPlayback']>[1]
                ) => rig?.resolveMotionPresetForPlayback(presetId, slot) ?? null;
                const [tx, tz] = computeAutoTravelOffsetAtTime({
                  item,
                  timeNorm: evalPlayhead,
                  durationSec: evalDuration,
                  legLengthMeters: measuredLegLen,
                  evaluateYawDegAtTime: (tNorm) => {
                    const baseYaw = evaluateLayeredItemTransform(item, tNorm, evalDuration)
                      .rotationDeg[1];
                    const carry = computeMotionChainYawCarryDeg(
                      item,
                      tNorm,
                      evalDuration,
                      resolvePreset
                    ).carryYawDeg;
                    const seam = computeMotionChainSeamAlignment(
                      item,
                      tNorm,
                      evalDuration,
                      resolvePreset
                    ).seamYawDeg;
                    return baseYaw + carry + seam;
                  },
                  motionStrength: rigSettings?.motionStrength ?? 1.0,
                  slotTuningBySlot: rigSettings?.slotTuning
                    ? {
                        walk: rigSettings.slotTuning.walk,
                        run: rigSettings.slotTuning.run,
                      }
                    : undefined,
                  isStepReversed: (step) =>
                    Boolean(step.reverse || resolvePreset(step.presetId, step.slot)?.calibration?.reverse),
                });
                travelX = tx;
                travelZ = tz;
              }
              entry.lastAutoTravel = [travelX, travelZ];
              const worldX = evalTr.position[0] + travelX;
              const worldZ = evalTr.position[2] + travelZ;
              const plantedY =
                item.kind === 'character'
                  ? resolvePlantedWorldY({
                      worldImported: Boolean(cur.sceneState.worldImported),
                      level: cur.currentLevel,
                      baseX: evalTr.position[0],
                      baseY: evalTr.position[1],
                      baseZ: evalTr.position[2],
                      worldX,
                      worldZ,
                      keepFeetPlanted: item.keepFeetPlanted !== false,
                    })
                  : evalTr.position[1];
              entry.group.position.set(worldX, plantedY, worldZ);
              entry.group.rotation.set(
                THREE.MathUtils.degToRad(evalTr.rotationDeg[0]),
                THREE.MathUtils.degToRad(evalTr.rotationDeg[1]),
                THREE.MathUtils.degToRad(evalTr.rotationDeg[2])
              );
              entry.group.scale.set(evalTr.scale[0], evalTr.scale[1], evalTr.scale[2]);
            }
          }

          if (entry.runtime) {
            const inst = entry.runtime.instance;
            const rig = inst.proceduralRig;
            const evalMotion = evaluateLayeredCharacterMotionAndFace(
              item,
              evalPlayhead,
              evalDuration
            );
            const activeShot =
              !useShotCompiled &&
              cur.previewStoryboardShot &&
              (cur.previewStoryboardShot.characterId === item.id ||
                (!cur.previewStoryboardShot.characterId &&
                  cur.sceneState.items.find((x) => x.kind === 'character')?.id === item.id))
                ? cur.previewStoryboardShot
                : null;
            const resolveActivePreset = (
              presetId: string | null | undefined,
              slot: Parameters<NonNullable<typeof rig>['resolveMotionPresetForPlayback']>[1]
            ) => rig?.resolveMotionPresetForPlayback(presetId, slot) ?? null;
            const yawCarry =
              (item.motionChain?.length ?? 0) > 0 && !activeShot
                ? computeMotionChainYawCarryDeg(
                    item,
                    evalPlayhead,
                    evalDuration,
                    resolveActivePreset
                  )
                : null;
            const seamAlign =
              (item.motionChain?.length ?? 0) > 0 && !activeShot
                ? computeMotionChainSeamAlignment(
                    item,
                    evalPlayhead,
                    evalDuration,
                    resolveActivePreset
                  )
                : null;
            const totalCarryYawDeg = (yawCarry?.carryYawDeg ?? 0) + (seamAlign?.seamYawDeg ?? 0);
            if (!isDraggingThisRoot && Math.abs(totalCarryYawDeg) > 0.01) {
              entry.group.rotation.y += THREE.MathUtils.degToRad(totalCarryYawDeg);
            }
            if (activeShot) {
              const sT = Math.max(0, Math.min(1, cur.previewShotProgress ?? 0));
              // Resolve active Action Capsule at sT (if this shot has compartmentalized capsules)
              let activeCap = null as NonNullable<StoryStoryboardShot['actions']>[number] | null;
              let capLocalT = sT;
              if (activeShot.actions && activeShot.actions.length > 0) {
                const totalCapDur = Math.max(
                  0.1,
                  activeShot.actions.reduce((acc, a) => acc + Math.max(0.3, a.durationSec), 0)
                );
                const targetSec = sT * totalCapDur;
                let accSec = 0;
                for (const a of activeShot.actions) {
                  const d = Math.max(0.3, a.durationSec);
                  if (targetSec <= accSec + d + 0.001) {
                    activeCap = a;
                    capLocalT = Math.max(0, Math.min(1, (targetSec - accSec) / d));
                    break;
                  }
                  accSec += d;
                }
                if (!activeCap) activeCap = activeShot.actions[activeShot.actions.length - 1];
              }

              const effectiveMotionId = activeCap?.motionPresetId ?? activeShot.motionPresetId;
              const effectiveCustomPresetId =
                activeCap?.customMotionPresetId ?? activeShot.customMotionPresetId ?? null;
              const effectiveSpeed = activeCap?.speed ?? activeShot.motionSpeed;
              const shotPreset = STORY_MOTION_PRESETS.find((m) => m.id === effectiveMotionId);
              if (shotPreset) {
                evalMotion.slot = shotPreset.slot;
                evalMotion.speed = effectiveSpeed;
              }
              if (effectiveCustomPresetId) {
                evalMotion.activeStep = evalMotion.activeStep
                  ? { ...evalMotion.activeStep, presetId: effectiveCustomPresetId }
                  : {
                      id: 'active_shot_preview',
                      presetId: effectiveCustomPresetId,
                      label: effectiveCustomPresetId,
                      slot: evalMotion.slot,
                      speed: evalMotion.speed,
                      blendIn: 0.2,
                      blendOut: 0.2,
                      mirror: false,
                      loop: true,
                    };
              }

              const sbStart = activeCap?.sitBlendStart ?? activeShot.sitBlendStart;
              const sbEnd = activeCap?.sitBlendEnd ?? activeShot.sitBlendEnd;
              let liveSitBlend =
                typeof sbStart === 'number' || typeof sbEnd === 'number'
                  ? (sbStart ?? 0) + ((sbEnd ?? sbStart ?? 0) - (sbStart ?? 0)) * capLocalT
                  : 0;
              let liveHeadTurn = activeCap?.headTurnLRDeg ?? activeShot.headTurnLRDeg ?? 0;
              let liveHeadTilt = activeCap?.headTiltLRDeg ?? activeShot.headTiltLRDeg ?? 0;
              let liveStepL = activeCap?.stepOverLeft ?? activeShot.stepOverLeft ?? 0;
              let liveStepR = activeCap?.stepOverRight ?? activeShot.stepOverRight ?? 0;
              if (activeShot.shotKeys && activeShot.shotKeys.length > 0) {
                const ks = [...activeShot.shotKeys].sort((a, b) => a.t - b.t);
                const prevK = [...ks].reverse().find((k) => k.t <= sT + 0.001) ?? ks[0];
                const nextK = ks.find((k) => k.t >= sT - 0.001) ?? ks[ks.length - 1];
                const span = Math.max(1e-4, nextK.t - prevK.t);
                const u = prevK === nextK ? 0 : Math.max(0, Math.min(1, (sT - prevK.t) / span));
                if (typeof prevK.sitBlend === 'number' || typeof nextK.sitBlend === 'number') {
                  liveSitBlend = (prevK.sitBlend ?? liveSitBlend) + ((nextK.sitBlend ?? prevK.sitBlend ?? liveSitBlend) - (prevK.sitBlend ?? liveSitBlend)) * u;
                }
                if (typeof prevK.headTurnLRDeg === 'number' || typeof nextK.headTurnLRDeg === 'number') {
                  liveHeadTurn = (prevK.headTurnLRDeg ?? liveHeadTurn) + ((nextK.headTurnLRDeg ?? prevK.headTurnLRDeg ?? liveHeadTurn) - (prevK.headTurnLRDeg ?? liveHeadTurn)) * u;
                }
                if (typeof prevK.headTiltLRDeg === 'number' || typeof nextK.headTiltLRDeg === 'number') {
                  liveHeadTilt = (prevK.headTiltLRDeg ?? liveHeadTilt) + ((nextK.headTiltLRDeg ?? prevK.headTiltLRDeg ?? liveHeadTilt) - (prevK.headTiltLRDeg ?? liveHeadTilt)) * u;
                }
                if (typeof prevK.stepOverLeft === 'number' || typeof nextK.stepOverLeft === 'number') {
                  liveStepL = (prevK.stepOverLeft ?? liveStepL) + ((nextK.stepOverLeft ?? prevK.stepOverLeft ?? liveStepL) - (prevK.stepOverLeft ?? liveStepL)) * u;
                }
                if (typeof prevK.stepOverRight === 'number' || typeof nextK.stepOverRight === 'number') {
                  liveStepR = (prevK.stepOverRight ?? liveStepR) + ((nextK.stepOverRight ?? prevK.stepOverRight ?? liveStepR) - (prevK.stepOverRight ?? liveStepR)) * u;
                }
              }
              const effWalkStyle = activeCap?.walkStyle ?? activeShot.walkStyle;
              const effWalkGait = activeCap?.walkGait ?? activeShot.walkGait;
              if (effWalkStyle || effWalkGait) {
                const gp = effWalkStyle ? getWalkGaitPresetById(effWalkStyle)?.gait : undefined;
                evalMotion.walkGait = normalizeWalkGait({
                  ...(gp ?? {}),
                  ...(effWalkGait ?? {}),
                });
              }
              if (
                effectiveMotionId !== 'mot_sit' &&
                (liveSitBlend > 0.01 || liveStepL > 0.01 || liveStepR > 0.01)
              ) {
                evalMotion.puppetPose = buildSitBlendPuppetPose(liveSitBlend, liveStepL, liveStepR);
              }
              evalMotion.expressionId = activeCap?.expressionId ?? activeShot.expressionId;
              evalMotion.faceHeadPose = {
                tiltLRDeg: liveHeadTilt,
                tiltFBDeg: activeShot.headTiltFBDeg ?? 0,
                turnLRDeg: liveHeadTurn,
              };
              if (activeShot.targetPropId && !cur.isPlaying) {
                const propEntry = refs.itemGroups.get(activeShot.targetPropId);
                if (propEntry) {
                  propEntry.group.updateMatrixWorld(true);
                  _box.setFromObject(propEntry.group);
                  _box.getCenter(_boxCenter);
                  _box.getSize(_boxSize);
                  const rawSide =
                    activeShot.propSide ??
                    (activeShot.motionPresetId === 'mot_sit' ? 'onTop' : 'front');
                  const side =
                    activeShot.motionPresetId !== 'mot_sit' && rawSide === 'onTop'
                      ? 'front'
                      : rawSide;
                  const isSitStandTransition =
                    (typeof sbStart === 'number' && sbStart > 0.1) ||
                    (typeof sbEnd === 'number' && sbEnd > 0.1);
                  const savedPropRotY = propEntry.group.rotation.y;
                  const worldBoundsMin: [number, number, number] = [_box.min.x, _box.min.y, _box.min.z];
                  const worldBoundsMax: [number, number, number] = [_box.max.x, _box.max.y, _box.max.z];
                  const worldBoundsCenter: [number, number, number] = [_boxCenter.x, _boxCenter.y, _boxCenter.z];
                  const worldBoundsSize: [number, number, number] = [_boxSize.x, _boxSize.y, _boxSize.z];
                  let propLocalSize: [number, number, number] = worldBoundsSize;
                  if (Math.abs(savedPropRotY) > 0.01) {
                    propEntry.group.rotation.y = 0;
                    propEntry.group.updateMatrixWorld(true);
                    _box.setFromObject(propEntry.group);
                    _box.getSize(_boxSize);
                    propLocalSize = [_boxSize.x, _boxSize.y, _boxSize.z];
                    propEntry.group.rotation.y = savedPropRotY;
                    propEntry.group.updateMatrixWorld(true);
                  }
                  const anchor = resolveSharedPropAnchor({
                    propPosition: [propEntry.group.position.x, propEntry.group.position.y, propEntry.group.position.z],
                    propYawDeg: (savedPropRotY * 180) / Math.PI,
                    bounds: {
                      min: worldBoundsMin,
                      max: worldBoundsMax,
                      center: worldBoundsCenter,
                      size: worldBoundsSize,
                      localSize: propLocalSize,
                    },
                    side,
                    propOffset: activeShot.propOffset ?? [0, 0, 0],
                    camPosXZ: [camera.position.x, camera.position.z],
                    sampleGroundY: (x, z) =>
                      cur.sceneState.worldImported && cur.currentLevel
                        ? sampleStoryWorldGroundY(cur.currentLevel, x, z)
                        : 0,
                    seatSurfaceBiasY: isSitStandTransition ? 0 : -0.04,
                    turnToLookAtCamera: Boolean(
                      activeShot.turnToLook || activeShot.lookAtTargetName === 'camera'
                    ),
                    sitStandEdgeAlpha:
                      isSitStandTransition && side === 'front'
                        ? 1 - Math.max(0, Math.min(1, liveSitBlend))
                        : undefined,
                  });
                  entry.group.position.set(
                    anchor.targetPos[0],
                    anchor.targetPos[1],
                    anchor.targetPos[2]
                  );
                  entry.group.rotation.y = (anchor.facingYawDeg * Math.PI) / 180;
                }
              }
            }
            const life = item.livingLife ?? createDefaultLivingLife();
            const showTimeSec = cur.playhead * cur.sceneState.duration;

            // Facial expression + Viseme / Dialogue Performance / Living-Life Saccades & Look-At
            if (rig) {
              const nextTeethRef = item.faceTeethConfig ?? null;
              if (entry.group.userData._lastTeethRef !== nextTeethRef) {
                entry.group.userData._lastTeethRef = nextTeethRef;
                const teethSig = JSON.stringify(nextTeethRef);
                if (entry.group.userData._lastTeethSig !== teethSig) {
                  entry.group.userData._lastTeethSig = teethSig;
                  const curRigSettings = rig.getFaceRigSettings();
                if (curRigSettings) {
                  if (!entry.group.userData._baseTeethSettings) {
                    entry.group.userData._baseTeethSettings = {
                      upperTeethStyle: curRigSettings.upperTeethStyle,
                      lowerTeethStyle: curRigSettings.lowerTeethStyle,
                      upperTeethGap: curRigSettings.upperTeethGap,
                      lowerTeethGap: curRigSettings.lowerTeethGap,
                      buckTeethSize: curRigSettings.buckTeethSize,
                      buckTeethTopWidth: curRigSettings.buckTeethTopWidth,
                      buckTeethBottomWidth: curRigSettings.buckTeethBottomWidth,
                      buckTeethFlatness: curRigSettings.buckTeethFlatness,
                      fangSharpness: curRigSettings.fangSharpness,
                      fangSize: curRigSettings.fangSize,
                      lowerBuckTeethSize: curRigSettings.lowerBuckTeethSize,
                      lowerBuckTeethTopWidth: curRigSettings.lowerBuckTeethTopWidth,
                      lowerBuckTeethBottomWidth: curRigSettings.lowerBuckTeethBottomWidth,
                      lowerBuckTeethFlatness: curRigSettings.lowerBuckTeethFlatness,
                      lowerFangSharpness: curRigSettings.lowerFangSharpness,
                      lowerFangSize: curRigSettings.lowerFangSize,
                    };
                  }
                  rig.updateFaceRigSettings({
                    ...entry.group.userData._baseTeethSettings,
                    ...(item.faceTeethConfig ?? {}),
                  });
                }
                }
              }

              const expPreset = STORY_EXPRESSION_PRESETS.find(
                (e) => e.id === evalMotion.expressionId
              );
              const moodDef = MOOD_PRESETS.find(
                (m) => m.id === (expPreset?.moodId ?? 'neutral')
              );
              const expCustomOverride =
                cur.sceneState.customExpressionOverrides?.[evalMotion.expressionId] ?? {};
              const exprBase = {
                ...DEFAULT_FACE,
                ...(moodDef?.face ?? {}),
                ...expCustomOverride,
              };
              const defFace = item.defaultFaceParams;
              const restedUpper =
                defFace?.upperLidOpen !== undefined
                  ? THREE.MathUtils.clamp(
                      (exprBase.upperLidOpen ?? DEFAULT_FACE.upperLidOpen) +
                        (defFace.upperLidOpen - DEFAULT_FACE.upperLidOpen),
                      0,
                      1.5
                    )
                  : exprBase.upperLidOpen;
              const restedLower =
                defFace?.lowerLidOpen !== undefined
                  ? THREE.MathUtils.clamp(
                      (exprBase.lowerLidOpen ?? DEFAULT_FACE.lowerLidOpen) +
                        (defFace.lowerLidOpen - DEFAULT_FACE.lowerLidOpen),
                      0,
                      1.5
                    )
                  : exprBase.lowerLidOpen;
              const rawCalPreview =
                cur.jawCalibrationPreview && cur.jawCalibrationPreview.characterId === item.id
                  ? cur.jawCalibrationPreview
                  : null;
              const charJawCal = rawCalPreview ? undefined : item.lipSyncProfile?.jawCalibration;
              const jawCalActive = hasJawCalibration(charJawCal);
              const resolvedJawCal = resolveJawCalibration(charJawCal);

              const baseFaceParams = {
                ...exprBase,
                ...(restedUpper !== undefined ? { upperLidOpen: restedUpper } : {}),
                ...(restedLower !== undefined ? { lowerLidOpen: restedLower } : {}),
                ...(evalMotion.faceParams ?? item.faceParams ?? {}),
              };
              const faceParams = jawCalActive
                ? applyJawCalibrationToFaceParams(baseFaceParams, charJawCal)
                : baseFaceParams;

              let mouthShape: MouthShape = { ...NEUTRAL_MOUTH };
              let isSpeaking = false;
              let mouthAlreadyCalibrated = false;
              let speechHeadPitch = 0;
              let speechHeadYaw = 0;
              let speechHeadRoll = 0;
              let speechBrowMod = 0;

              const charPhonemeLib = buildCharacterPhonemeLibrary(
                item,
                cur.sceneState.customVisemeOverrides
              );
              const activeSpeechEval =
                item.speechClips && item.speechClips.length > 0
                  ? evaluateSpeechClipsAtSec(
                      item.speechClips,
                      showTimeSec,
                      cur.sceneState.duration,
                      charPhonemeLib,
                      item.lipSyncProfile
                    )
                  : null;

              const chartPreviewVisemeId =
                !cur.isPlaying &&
                !isOffline &&
                !cur.isPreviewMode &&
                cur.previewVisemeTarget &&
                (!cur.previewVisemeTarget.characterId ||
                  cur.previewVisemeTarget.characterId === item.id)
                  ? cur.previewVisemeTarget.visemeId
                  : null;

              if (cur.speakingTargetId === item.id && cur.speakingMouth) {
                mouthShape = jawCalActive
                  ? applyJawCalibrationToMouthShape({ ...NEUTRAL_MOUTH, ...cur.speakingMouth }, charJawCal)
                  : { ...NEUTRAL_MOUTH, ...cur.speakingMouth };
                mouthAlreadyCalibrated = jawCalActive;
                isSpeaking = true;
                if (life.enabled && life.dialogueHeadMotion && cur.speakingMeta) {
                  speechHeadPitch = cur.speakingMeta.headPitchMod;
                  speechHeadYaw = cur.speakingMeta.headYawMod;
                  speechHeadRoll = cur.speakingMeta.headRollMod;
                  speechBrowMod = cur.speakingMeta.browRaiseMod;
                }
              } else if (chartPreviewVisemeId) {
                if (chartPreviewVisemeId !== 'rest') {
                  const vDef = STORY_VISEME_CHART.find((v) => v.id === chartPreviewVisemeId);
                  const targetPhonemeId = vDef?.phonemeId ?? chartPreviewVisemeId;
                  const fromLib =
                    charPhonemeLib.find((p) => p.id === targetPhonemeId)?.shape ??
                    getPhoneme(targetPhonemeId).shape;
                  mouthShape = applyCharacterLipSyncProfile(
                    { ...NEUTRAL_MOUTH, ...fromLib },
                    item.lipSyncProfile
                  );
                  mouthAlreadyCalibrated = jawCalActive;
                  isSpeaking = true;
                }
              } else if (activeSpeechEval && activeSpeechEval.speaking) {
                mouthShape = activeSpeechEval.mouth;
                mouthAlreadyCalibrated = jawCalActive;
                isSpeaking = true;
                if (life.enabled && life.dialogueHeadMotion && cur.isPlaying) {
                  speechHeadPitch = activeSpeechEval.headPitchMod;
                  speechHeadYaw = activeSpeechEval.headYawMod;
                  speechHeadRoll = activeSpeechEval.headRollMod;
                  speechBrowMod = activeSpeechEval.browRaiseMod;
                }
              } else if (evalMotion.visemeId && evalMotion.visemeId !== 'rest') {
                const vDef = STORY_VISEME_CHART.find((v) => v.id === evalMotion.visemeId);
                const fromLib = vDef
                  ? charPhonemeLib.find((p) => p.id === vDef.phonemeId)?.shape ??
                    getPhoneme(vDef.phonemeId).shape
                  : NEUTRAL_MOUTH;
                mouthShape = applyCharacterLipSyncProfile(
                  { ...NEUTRAL_MOUTH, ...fromLib },
                  item.lipSyncProfile
                );
                mouthAlreadyCalibrated = jawCalActive;
                isSpeaking = true;
              } else if (evalMotion.mouthShape) {
                mouthShape = applyCharacterLipSyncProfile(
                  { ...NEUTRAL_MOUTH, ...evalMotion.mouthShape },
                  item.lipSyncProfile
                );
                mouthAlreadyCalibrated = jawCalActive;
                isSpeaking =
                  (mouthShape.jawBoneAmount ?? 0) > 0.015 ||
                  Math.abs(mouthShape.openAh ?? 0) > 0.015 ||
                  (mouthShape.close ?? 0) > 0.015 ||
                  (mouthShape.roundOo ?? 0) > 0.15 ||
                  (mouthShape.pursed ?? 0) > 0.15 ||
                  (mouthShape.tongueOut ?? 0) > 0.05;
              } else if (item.dialogueText && item.dialogueText.trim()) {
                const diagStartNorm = item.dialogueStartNorm ?? 0.04;
                const diagDurSec =
                  item.dialogueDurationNorm && item.dialogueDurationNorm > 0.01
                    ? item.dialogueDurationNorm * cur.sceneState.duration
                    : estimateDialogueDurationSec(item.dialogueText);
                const diagSig = `${item.dialogueText}|${diagDurSec.toFixed(3)}`;
                let cached = refs.dialogueTrackCache.get(item.id);
                if (!cached || cached.sig !== diagSig) {
                  cached = {
                    sig: diagSig,
                    track: buildDialoguePerformanceTrack(item.dialogueText, diagDurSec),
                  };
                  refs.dialogueTrackCache.set(item.id, cached);
                }
                const localDiagSec = showTimeSec - diagStartNorm * cur.sceneState.duration;
                if (localDiagSec >= 0 && localDiagSec <= cached.track.durationSec + 0.12) {
                  const perf = evaluateDialoguePerformanceAtSec(
                    cached.track,
                    localDiagSec,
                    undefined,
                    cur.sceneState.customVisemeOverrides
                  );
                  if (perf.speaking) {
                    mouthShape = applyCharacterLipSyncProfile(perf.mouth, item.lipSyncProfile);
                    mouthAlreadyCalibrated = jawCalActive;
                    isSpeaking = true;
                    if (life.enabled && life.dialogueHeadMotion && cur.isPlaying) {
                      speechHeadPitch = perf.headPitchMod;
                      speechHeadYaw = perf.headYawMod;
                      speechHeadRoll = perf.headRollMod;
                      speechBrowMod = perf.browRaiseMod;
                    }
                  }
                }
              }

              if (!isSpeaking) {
                const restFromLib = charPhonemeLib.find((p) => p.id === 'rest')?.shape;
                if (restFromLib) {
                  mouthShape = { ...NEUTRAL_MOUTH, ...restFromLib };
                } else if (cur.sceneState.customVisemeOverrides?.rest) {
                  mouthShape = {
                    ...NEUTRAL_MOUTH,
                    ...cur.sceneState.customVisemeOverrides.rest,
                  };
                }
                if (jawCalActive && !mouthAlreadyCalibrated) {
                  mouthShape = applyJawCalibrationToMouthShape(mouthShape, charJawCal);
                  mouthAlreadyCalibrated = true;
                }
                if (faceParams.attachMouth !== false) {
                  const rawJawAmt = THREE.MathUtils.clamp(faceParams.mouthOpen ?? 0, -1, 1.3);
                  const openAmt = Math.max(0, rawJawAmt);
                  const jawCloseAmt = rawJawAmt < 0 ? Math.min(1, -rawJawAmt) : 0;
                  const closeAmt = Math.max(
                    THREE.MathUtils.clamp(faceParams.mouthClose ?? 0, 0, 1),
                    jawCloseAmt
                  );
                  const hasExprMouthSculpt =
                    Math.abs(rawJawAmt) > 0.005 ||
                    closeAmt > 0.005 ||
                    Math.abs(faceParams.upperLipRoll ?? 0) > 0.005 ||
                    Math.abs(faceParams.lowerLipRoll ?? 0) > 0.005 ||
                    (faceParams.lipFlatten ?? 0) > 0.005 ||
                    (faceParams.upperLipPurse ?? 0) > 0.005 ||
                    (faceParams.lowerLipPurse ?? 0) > 0.005 ||
                    (faceParams.mouthPursed ?? 0) > 0.005 ||
                    (faceParams.mouthFunnelO ?? 0) > 0.005 ||
                    Math.abs(faceParams.upperMouthCurve ?? 0) > 0.005 ||
                    Math.abs(faceParams.jawForward ?? 0) > 0.005 ||
                    Math.abs(faceParams.mouthSize ?? 0) > 0.005;
                  if (hasExprMouthSculpt) {
                    const libCloseYield =
                      openAmt > 0.005 ? (mouthShape.close ?? 0) * Math.max(0, 1 - openAmt) : (mouthShape.close ?? 0);
                    mouthShape = {
                      ...mouthShape,
                      openAh:
                        jawCloseAmt > 0.005
                          ? rawJawAmt
                          : closeAmt >= 0.99 && openAmt <= 0.005
                          ? 0
                          : Math.max(mouthShape.openAh ?? 0, openAmt),
                      close: Math.max(libCloseYield, closeAmt),
                      ...(Math.abs(faceParams.upperLipRoll ?? 0) > 0.005
                        ? { upperLipRoll: faceParams.upperLipRoll }
                        : {}),
                      ...(Math.abs(faceParams.lowerLipRoll ?? 0) > 0.005
                        ? { lowerLipRoll: faceParams.lowerLipRoll }
                        : {}),
                      ...((faceParams.lipFlatten ?? 0) > 0.005
                        ? { lipFlatten: Math.max(mouthShape.lipFlatten ?? 0, faceParams.lipFlatten!) }
                        : {}),
                      ...((faceParams.upperLipPurse ?? 0) > 0.005
                        ? { upperLipPurse: Math.max(mouthShape.upperLipPurse ?? 0, faceParams.upperLipPurse!) }
                        : {}),
                      ...((faceParams.lowerLipPurse ?? 0) > 0.005
                        ? { lowerLipPurse: Math.max(mouthShape.lowerLipPurse ?? 0, faceParams.lowerLipPurse!) }
                        : {}),
                      ...((faceParams.mouthPursed ?? 0) > 0.005
                        ? { pursed: Math.max(mouthShape.pursed ?? 0, faceParams.mouthPursed!) }
                        : {}),
                      ...((faceParams.mouthFunnelO ?? 0) > 0.005
                        ? { mouthFunnelO: Math.max(mouthShape.mouthFunnelO ?? 0, faceParams.mouthFunnelO!) }
                        : {}),
                      ...(Math.abs(faceParams.upperMouthCurve ?? 0) > 0.005
                        ? { upperMouthCurve: faceParams.upperMouthCurve }
                        : {}),
                      ...(Math.abs(faceParams.jawForward ?? 0) > 0.005
                        ? { jawForward: faceParams.jawForward }
                        : {}),
                      ...(Math.abs(faceParams.mouthSize ?? 0) > 0.005
                        ? { mouthSize: faceParams.mouthSize }
                        : {}),
                    };
                  }
                }
                if (cur.previewTeethOpenCharId === item.id) {
                  faceParams.attachMouth = true;
                  faceParams.mouthClose = 0;
                  faceParams.lowerLipDrop = Math.max(faceParams.lowerLipDrop ?? 0, 0.52);
                  faceParams.upperLipLift = Math.max(faceParams.upperLipLift ?? 0, 0.28);
                  mouthShape = {
                    ...mouthShape,
                    close: 0,
                    openAh: Math.max(mouthShape.openAh ?? 0, 0.36),
                  };
                }
              } else if (cur.previewTeethOpenCharId === item.id) {
                faceParams.attachMouth = true;
                faceParams.mouthClose = 0;
                faceParams.lowerLipDrop = Math.max(faceParams.lowerLipDrop ?? 0, 0.52);
                faceParams.upperLipLift = Math.max(faceParams.upperLipLift ?? 0, 0.28);
                mouthShape = {
                  ...mouthShape,
                  close: 0,
                  openAh: Math.max(mouthShape.openAh ?? 0, 0.36),
                };
              }

              // Raw live preview while calibrating Close / Rest / Max Open jaw limits
              if (rawCalPreview) {
                const rawJ = THREE.MathUtils.clamp(rawCalPreview.rawJaw, -1, 1.4);
                const rawClose = rawJ < 0 ? Math.min(1, -rawJ) : 0;
                const partingLips = cur.previewTeethOpenCharId === item.id;
                faceParams.attachMouth = true;
                faceParams.mouthOpen = rawJ;
                faceParams.mouthClose = partingLips ? 0 : rawClose;
                mouthShape = {
                  ...NEUTRAL_MOUTH,
                  openAh: rawJ,
                  close: partingLips ? 0 : rawClose,
                  ...(partingLips
                    ? {
                        upperLipRaise: 0.42,
                        lowerLipRaise: -0.68,
                      }
                    : {}),
                };
                isSpeaking = true;
              }

              // Subtle deterministic eye saccades (realistic quick fixations)
              let saccadeYaw = 0;
              let saccadePitch = 0;
              if (life.enabled && life.eyeSaccades) {
                const seed = (item.id.charCodeAt(0) || 1) * 0.37;
                const sacPhase = now * 0.00062 + seed;
                const sacBucket = Math.floor(sacPhase);
                const sacFrac = sacPhase - sacBucket;
                const hA = Math.sin(sacBucket * 12.9898 + 78.233) * 43758.5453;
                const hB = Math.sin((sacBucket + 1) * 12.9898 + 78.233) * 43758.5453;
                const hP = Math.sin(sacBucket * 39.346 + 11.135) * 43758.5453;
                const rA = (hA - Math.floor(hA)) * 2 - 1;
                const rB = (hB - Math.floor(hB)) * 2 - 1;
                const rP = (hP - Math.floor(hP)) * 2 - 1;
                const dartT = THREE.MathUtils.smoothstep(sacFrac, 0, 0.09);
                saccadeYaw = THREE.MathUtils.lerp(rA, rB, dartT) * 0.075;
                saccadePitch = rP * 0.032;
              }

              // Character Eye-Line, Head & Upper-Torso Follow toward Look-At Target
              let lookEyeYaw = 0;
              let lookEyePitch = 0;
              let targetTorsoYaw = 0;
              let targetTorsoPitch = 0;
              let targetTorsoRoll = 0;
              // Skip expensive look-at bone world-matrix walks for unselected characters far outside the camera view
              const skipOffscreenLook =
                hasLiveCullFrustum &&
                !cur.selectedIds.includes(item.id) &&
                (() => {
                  _storyCharSphere.center.set(
                    entry.group.position.x,
                    entry.group.position.y + 1.0,
                    entry.group.position.z
                  );
                  return !_storyCullFrustum.intersectsSphere(_storyCharSphere);
                })();
              if (life.enabled && life.lookAtTargetId && !skipOffscreenLook) {
                let hasTarget = false;
                if (life.lookAtTargetId === 'camera') {
                  _lookTargetPos.copy(refs.camera.position);
                  hasTarget = true;
                } else {
                  const tgtEntry = refs.itemGroups.get(life.lookAtTargetId);
                  if (tgtEntry && tgtEntry.group.visible) {
                    const tgtHead = resolveCharacterBoneNode(tgtEntry, 'head');
                    if (tgtHead) {
                      tgtHead.getWorldPosition(_lookTargetPos);
                    } else {
                      _lookTargetPos.copy(tgtEntry.group.position);
                      if (tgtEntry.kind === 'character') _lookTargetPos.y += 1.25;
                    }
                    hasTarget = true;
                  }
                }
                if (hasTarget) {
                  const headNode = resolveCharacterBoneNode(entry, 'head');
                  if (headNode) {
                    headNode.getWorldPosition(_lookHeadPos);
                  } else {
                    _lookHeadPos.copy(entry.group.position);
                    _lookHeadPos.y += 1.35;
                  }
                  _lookDir.copy(_lookTargetPos).sub(_lookHeadPos);
                  entry.group.getWorldQuaternion(_charWorldQuat);
                  _lookCharInvQuat.copy(_charWorldQuat).invert();
                  _lookDir.applyQuaternion(_lookCharInvQuat);

                  const solved = solveHumanLookAtChain({
                    localDirX: _lookDir.x,
                    localDirY: _lookDir.y,
                    localDirZ: _lookDir.z,
                    headFollow: life.headFollow !== false,
                    torsoStrength: life.headFollowTorso ?? 0.75,
                    isCamera: life.lookAtTargetId === 'camera',
                  });

                  lookEyeYaw = solved.eyeYawNorm;
                  lookEyePitch = solved.eyePitchNorm;
                  targetTorsoYaw = solved.torsoYawRad;
                  targetTorsoPitch = solved.torsoPitchRad;
                  targetTorsoRoll = solved.torsoRollRad;
                  rig.setHeadLookTarget(solved.headYawRad, solved.headPitchRad, solved.headWeight);
                } else {
                  rig.setHeadLookTarget(0, 0, 0);
                }
              } else if (!skipOffscreenLook) {
                rig.setHeadLookTarget(0, 0, 0);
              }

              // Smoothly damp upper-torso twist so crossing behind the shoulder unwinds naturally
              let lfState = refs.lookFollowStates.get(item.id);
              if (!lfState) {
                lfState = { torsoYaw: 0, torsoPitch: 0, torsoRoll: 0 };
                refs.lookFollowStates.set(item.id, lfState);
              }
              if (!skipOffscreenLook) {
                const torsoDamp = 1 - Math.exp(-5.2 * (cur.isPlaying || isOffline ? dt : Math.max(dt, 0.032)));
                lfState.torsoYaw += (targetTorsoYaw - lfState.torsoYaw) * torsoDamp;
                lfState.torsoPitch += (targetTorsoPitch - lfState.torsoPitch) * torsoDamp;
                lfState.torsoRoll += (targetTorsoRoll - lfState.torsoRoll) * torsoDamp;
              }

              faceParams.browRaise = THREE.MathUtils.clamp(
                (faceParams.browRaise ?? 0) + speechBrowMod,
                -1,
                1
              );
              const extraLookYaw = THREE.MathUtils.clamp(
                lookEyeYaw + saccadeYaw,
                -1,
                1
              );
              const extraLookPitch = THREE.MathUtils.clamp(
                lookEyePitch + saccadePitch,
                -1,
                1
              );

              const liveCap =
                cur.liveFaceCaptureRef?.current &&
                cur.liveFaceCaptureRef.current.active &&
                cur.liveFaceCaptureRef.current.hasFace &&
                item.id === cur.liveFaceCharId
                  ? cur.liveFaceCaptureRef.current
                  : null;
              if (liveCap) {
                Object.assign(faceParams, liveCap.faceParams);
                mouthShape = { ...NEUTRAL_MOUTH, ...liveCap.mouthShape };
                isSpeaking =
                  (mouthShape.jawBoneAmount ?? 0) > 0.015 ||
                  Math.abs(mouthShape.openAh ?? 0) > 0.015 ||
                  (mouthShape.close ?? 0) > 0.015 ||
                  (mouthShape.roundOo ?? 0) > 0.15 ||
                  (mouthShape.pursed ?? 0) > 0.15 ||
                  (mouthShape.tongueOut ?? 0) > 0.05;
              }

              const frame: VoiceOverrideFrame = {
                speaking: isSpeaking,
                mouth: mouthShape,
                face: faceParams,
                headPitch: speechHeadPitch,
                headYaw: speechHeadYaw,
                headRoll: speechHeadRoll,
                lookYaw: liveCap ? 0 : extraLookYaw,
                lookPitch: liveCap ? 0 : extraLookPitch,
                autoBlink: liveCap ? false : life.enabled && life.autoBlink,
                mouthIntensity: item.lipSyncProfile
                  ? 1.0
                  : cur.sceneState.visemeStrength ?? 1.0,
                jawOpenLimit: jawCalActive ? resolvedJawCal.maxOpenLimit : undefined,
                jawCloseLimit: jawCalActive ? resolvedJawCal.maxCloseLimit : undefined,
              };
              rig.setVoiceOverride(frame);
            }

            // Restore any cached bone position offsets before evaluating base clip motion
            if (entry.restBonePositions.size > 0) {
              entry.restBonePositions.forEach((restPos, roleKey) => {
                const boneNode = resolveCharacterBoneNode(entry, roleKey as RigBoneRole);
                boneNode?.position.copy(restPos);
              });
            }

            const baseMix = evalMotion.mixControl ?? null;
            const allowHandGrips =
              baseMix?.allowHandGripOverrides !== false &&
              !evalMotion.overlayClips.some((ov) => ov.step.mixControl?.allowHandGripOverrides === false);
            const allowHeadLookAt =
              baseMix?.allowHeadLookAt !== false &&
              !evalMotion.overlayClips.some((ov) => ov.step.mixControl?.allowHeadLookAt === false);
            const allowFaceOverrides =
              baseMix?.allowFaceOverrides !== false &&
              !evalMotion.overlayClips.some((ov) => ov.step.mixControl?.allowFaceOverrides === false);

            inst.proceduralRig?.setHandTestOverride(
              allowHandGrips ? evalMotion.handPoses ?? item.handPoses ?? null : null
            );
            const activeBlendIn = evalMotion.activeStep?.blendIn ?? 0.28;
            const realStepDt = cur.isPlaying ? dt : 0.016;
            const hasMotionChain = (item.motionChain?.length ?? 0) > 0 && !activeShot;
            const activeMixPreview =
              !isOffline &&
              !cur.isPreviewMode &&
              !activeShot &&
              cur.storyMixPreview?.active &&
              cur.storyMixPreview.characterId === item.id &&
              typeof inst.evaluateMixedPresetsPreviewAtTime === 'function'
                ? cur.storyMixPreview
                : null;
            const activeAnimPreview =
              !activeMixPreview &&
              !isOffline &&
              !cur.isPreviewMode &&
              !activeShot &&
              cur.storyAnimPreview?.active &&
              cur.storyAnimPreview.characterId === item.id &&
              typeof inst.evaluatePresetPreviewAtTime === 'function'
                ? cur.storyAnimPreview
                : null;
            const activeDesignerPreview =
              !activeMixPreview &&
              !activeAnimPreview &&
              activeDesignerCfg &&
              activeDesignerCfg.characterId === item.id
                ? activeDesignerCfg
                : null;

            if (activeMixPreview && inst.evaluateMixedPresetsPreviewAtTime) {
              const clk = mixPreviewClockRef.current;
              const mc = activeMixPreview.mixConfig;
              const sig = `${mc.slotA.preset.id}_${mc.slotB?.preset.id ?? 'none'}`;
              const clampedInput = Math.max(0, Math.min(1, activeMixPreview.timeNorm));
              if (clk.sig !== sig) {
                clk.sig = sig;
                clk.t = clampedInput;
                clk.inputTimeNorm = clampedInput;
              } else if (Math.abs(clampedInput - clk.inputTimeNorm) > 1e-4) {
                clk.t = clampedInput;
                clk.inputTimeNorm = clampedInput;
              }
              if (activeMixPreview.playing) {
                if (!clk.lastPlaying && !activeMixPreview.loop && clk.t >= 0.999) {
                  clk.t = 0;
                }
                const durA =
                  Math.max(0.2, mc.slotA.preset.duration || 1) / Math.max(0.1, mc.slotA.speed || 1);
                const durB = mc.slotB
                  ? Math.max(0.2, mc.slotB.preset.duration || 1) / Math.max(0.1, mc.slotB.speed || 1)
                  : durA;
                const totalDur =
                  !mc.slotB || mc.durationMode === 'slotA'
                    ? durA
                    : mc.durationMode === 'slotB'
                    ? durB
                    : mc.durationMode === 'longest'
                    ? Math.max(durA, durB)
                    : Math.min(durA, durB);
                let nextT = clk.t + dt / Math.max(0.2, totalDur);
                if (activeMixPreview.loop) {
                  nextT = ((nextT % 1) + 1) % 1;
                } else {
                  nextT = Math.min(1, nextT);
                }
                clk.t = nextT;
              }
              clk.lastPlaying = activeMixPreview.playing;
              inst.setTestOverride(null);
              inst.proceduralRig?.setHandTestOverride(null);
              inst.evaluateMixedPresetsPreviewAtTime(mc, clk.t);
              inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                allowHeadLookAt: false,
                allowFaceOverrides: true,
              });
            } else if (activeAnimPreview && inst.evaluatePresetPreviewAtTime) {
              const clk = animPreviewClockRef.current;
              const trimStart = Math.max(0, Math.min(0.95, activeAnimPreview.calibration.trimStartNorm ?? 0));
              const trimEnd = Math.max(trimStart + 0.05, Math.min(1, activeAnimPreview.calibration.trimEndNorm ?? 1));
              const clampedInput = Math.max(0, Math.min(1, activeAnimPreview.timeNorm));
              if (clk.presetId !== activeAnimPreview.preset.id) {
                clk.presetId = activeAnimPreview.preset.id;
                clk.t = Math.max(trimStart, Math.min(trimEnd, clampedInput));
                clk.inputTimeNorm = clampedInput;
                clk.loopedOnce = false;
              } else if (Math.abs(clampedInput - clk.inputTimeNorm) > 1e-4) {
                clk.t = clampedInput;
                clk.inputTimeNorm = clampedInput;
                clk.loopedOnce = false;
              }
              const speed = Math.max(0.1, activeAnimPreview.calibration.speed ?? 1);
              const durSec = Math.max(0.25, activeAnimPreview.preset.duration || 1.2) / speed;
              if (activeAnimPreview.playing) {
                if (!clk.lastPlaying && !activeAnimPreview.loop && clk.t >= trimEnd - 1e-3) {
                  clk.t = trimStart;
                  clk.loopedOnce = false;
                }
                let nextT = clk.t + dt / durSec;
                if (activeAnimPreview.loop) {
                  const span = Math.max(0.05, trimEnd - trimStart);
                  if (nextT > trimEnd || nextT < trimStart) {
                    nextT = trimStart + ((((nextT - trimStart) % span) + span) % span);
                    clk.loopedOnce = true;
                  }
                } else {
                  nextT = Math.min(trimEnd, nextT);
                }
                clk.t = nextT;
              }
              clk.lastPlaying = activeAnimPreview.playing;
              const isPreviewLoco =
                activeAnimPreview.preset.slot === 'walk' ||
                activeAnimPreview.preset.slot === 'run';
              const elapsedSec = Math.max(0, clk.t - trimStart) * durSec;
              const previewBlendInSec = Math.min(
                durSec * 0.45,
                Math.max(0.18, activeAnimPreview.preset.blendInSec ?? 0.25)
              );
              const rawIn = previewBlendInSec > 0.01 ? Math.min(1, elapsedSec / previewBlendInSec) : 1;
              const smoothIn = rawIn * rawIn * (3 - 2 * rawIn);

              inst.setTestOverride(null);
              inst.proceduralRig?.setHandTestOverride(null);
              inst.evaluatePresetPreviewAtTime(
                activeAnimPreview.preset,
                clk.t,
                activeAnimPreview.calibration,
                activeAnimPreview.calibration.mirror
              );
              if (isPreviewLoco && !clk.loopedOnce && smoothIn < 0.999) {
                inst.crossfadeScrubFrom?.('idle', 0, 1, false, false, smoothIn, null, true);
              }
              if (isPreviewLoco && !activeAnimPreview.calibration.lockRootXZ && !(refs.gizmoDragging && cur.selectedIds[0] === item.id)) {
                const evalBaseTr = evaluateLayeredItemTransform(item, evalPlayhead, evalDuration);
                const rigSettings = rig?.getRigSettings?.();
                const measuredLegLen = inst.getMeasuredLegLengthMeters?.() ?? 0.78;
                const scaleY = Math.max(0.25, item.scale[1] || 1);
                const effLegWorld = measuredLegLen * scaleY;
                const gait = normalizeWalkGait(activeAnimPreview.calibration.walkGait);
                const slotKey = activeAnimPreview.preset.slot === 'run' ? 'run' : 'walk';
                const metrics = computeFootLockedStepMetrics({
                  slot: activeAnimPreview.preset.slot,
                  speed,
                  stepLengthScale: gait.stepLength,
                  legLengthMeters: effLegWorld,
                  motionStrength: rigSettings?.motionStrength ?? 1.0,
                  slotSpeedMultiplier: rigSettings?.slotTuning?.[slotKey]?.speedMultiplier,
                  slotStrideLength: rigSettings?.slotTuning?.[slotKey]?.strideLength,
                });
                const isReversed = Boolean(activeAnimPreview.calibration.reverse);
                const stepDurSec = Math.PI / Math.max(0.5, metrics.freqRadPerSec);
                const yawRad = THREE.MathUtils.degToRad(
                  evalBaseTr.rotationDeg[1] + (yawCarry?.carryYawDeg ?? 0)
                );
                const originXZ: [number, number] = [entry.group.position.x, entry.group.position.z];
                const originY = entry.group.position.y;
                const groundAtOrigin = resolvePlantedWorldY({
                  worldImported: Boolean(cur.sceneState.worldImported),
                  level: cur.currentLevel,
                  baseX: originXZ[0],
                  baseY: originY,
                  baseZ: originXZ[1],
                  worldX: originXZ[0],
                  worldZ: originXZ[1],
                  keepFeetPlanted: item.keepFeetPlanted !== false,
                });
                const footRest = rig?.getFootRestMetrics?.() ?? null;
                const walkBlend = !clk.loopedOnce ? smoothIn : 1;
                const previewTargets = evaluateWalkFootLockTargets({
                  elapsedSec,
                  stepDurationSec: stepDurSec,
                  stepLengthMeters: metrics.metersPerStep,
                  legLengthMeters: effLegWorld,
                  groundY: groundAtOrigin,
                  leftAnkleRestY: (footRest?.leftAnkleRestY ?? 0.08) * scaleY,
                  rightAnkleRestY: (footRest?.rightAnkleRestY ?? 0.08) * scaleY,
                  yawRad,
                  reverse: isReversed,
                  swayScale: gait.sway,
                  kneeLiftScale: gait.kneeLift,
                  blendWeight: walkBlend,
                });
                const wx = originXZ[0] + previewTargets.dirXZ[0] * previewTargets.hipS;
                const wz = originXZ[1] + previewTargets.dirXZ[1] * previewTargets.hipS;
                const wy = resolvePlantedWorldY({
                  worldImported: Boolean(cur.sceneState.worldImported),
                  level: cur.currentLevel,
                  baseX: originXZ[0],
                  baseY: originY,
                  baseZ: originXZ[1],
                  worldX: wx,
                  worldZ: wz,
                  keepFeetPlanted: item.keepFeetPlanted !== false,
                });
                entry.group.position.set(wx, wy, wz);
                entry.group.rotation.y = yawRad;
                entry.group.updateMatrixWorld(true);
                if (item.keepFeetPlanted !== false && activeAnimPreview.preset.slot === 'walk') {
                  applyGroundedWalkFootLock({
                    resolver: {
                      resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                      applyAdditiveCharAngles: rig
                        ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                        : undefined,
                      charRoot: entry.group,
                    },
                    originWorldXZ: originXZ,
                    yawRad,
                    groundY: wy,
                    elapsedSec,
                    stepDurationSec: stepDurSec,
                    stepLengthMeters: metrics.metersPerStep,
                    legLengthMeters: measuredLegLen,
                    reverse: isReversed,
                    swayScale: gait.sway,
                    kneeLiftScale: gait.kneeLift,
                    blendWeight: walkBlend,
                    footRestMetrics: footRest,
                  });
                }
              }
              inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                allowHeadLookAt: false,
                allowFaceOverrides: true,
              });
            } else if (activeDesignerPreview) {
              const clk = designerClockRef.current;
              clk.activeCharId = item.id;
              const baseX = entry.group.position.x;
              const baseY = entry.group.position.y;
              const baseZ = entry.group.position.z;
              const baseYaw = entry.group.rotation.y;

              if (activeDesignerPreview.kind === 'walk') {
                const dp = activeDesignerPreview;
                const dSig = `walk|${dp.characterId}|${dp.customPresetId ?? dp.presetId}|${dp.slot}`;
                if (clk.sig !== dSig) {
                  clk.sig = dSig;
                  clk.u = THREE.MathUtils.clamp(dp.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                  clk.lastObservedPropTime = dp.timeNorm;
                  clk.walkTravelDist = 0;
                  clk.lastSlotApplied = '';
                } else if (!dp.playing) {
                  clk.u = THREE.MathUtils.clamp(dp.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                  clk.lastObservedPropTime = dp.timeNorm;
                } else if (Math.abs(dp.timeNorm - clk.lastObservedPropTime) > 0.002) {
                  // Only jump clk.u during playback when the user explicitly scrubbed (ignore stale React echo of our own emits)
                  clk.lastObservedPropTime = dp.timeNorm;
                  if (Math.abs(dp.timeNorm - clk.inputTimeNorm) > 0.002) {
                    clk.u = THREE.MathUtils.clamp(dp.timeNorm, 0, 1);
                    clk.inputTimeNorm = clk.u;
                  }
                }

                const defaultPreset = rig?.getDefaultPresetForSlot(dp.slot) ?? null;
                let activeCustomPreset: CustomMotionPreset | null = null;
                if (dp.customPresetId) {
                  activeCustomPreset =
                    (defaultPreset?.id === dp.customPresetId ? defaultPreset : null) ??
                    cur.project?.customMotionLibrary?.find((p) => p.id === dp.customPresetId) ??
                    null;
                  if (!activeCustomPreset) {
                    for (const asset of cur.customAssets) {
                      const found = asset.customAnimations?.find((p) => p.id === dp.customPresetId);
                      if (found) {
                        activeCustomPreset = found;
                        break;
                      }
                    }
                  }
                }
                const fallbackCycleDur =
                  dp.isLocomotion && rig?.getProceduralLocomotionCycleDuration
                    ? rig.getProceduralLocomotionCycleDuration(dp.slot)
                    : dp.slot === 'run'
                    ? (Math.PI * 2) / 7.8
                    : (Math.PI * 2) / 4.8;
                const cycleDur = Math.max(
                  0.25,
                  activeCustomPreset?.duration || defaultPreset?.duration || fallbackCycleDur
                );
                const effSpeed = Math.max(0.05, dp.speed * Math.max(0.05, dp.slowMo));
                if (dp.playing) {
                  if (!clk.lastPlaying && !dp.loop && clk.u >= 0.998) {
                    clk.u = 0;
                  }
                  const stepDt = dt * effSpeed;
                  let nextU = clk.u + stepDt / cycleDur;
                  if (dp.loop) {
                    nextU = ((nextU % 1) + 1) % 1;
                  } else if (nextU >= 1) {
                    nextU = 1;
                    clk.inputTimeNorm = 1;
                    dp.onTimeChange?.(1);
                    dp.onPlayStateChange?.(false);
                  }
                  clk.u = nextU;
                  if (!dp.treadmillInPlace && dp.isLocomotion) {
                    const strideScale = dp.walkGait?.stepLength ?? 1;
                    const travelVel = (dp.slot === 'run' ? 2.6 : 1.35) * effSpeed * strideScale;
                    clk.walkTravelDist = ((clk.walkTravelDist + travelVel * dt + 2.0) % 4.0) - 2.0;
                  } else {
                    clk.walkTravelDist = 0;
                  }
                } else if (dp.treadmillInPlace) {
                  clk.walkTravelDist = 0;
                }
                clk.lastPlaying = dp.playing;

                entry.group.scale.x = Math.abs(entry.group.scale.x);
                if (!dp.treadmillInPlace && dp.isLocomotion && Math.abs(clk.walkTravelDist) > 1e-4) {
                  const fx = Math.sin(baseYaw);
                  const fz = Math.cos(baseYaw);
                  const wx = baseX + fx * clk.walkTravelDist;
                  const wz = baseZ + fz * clk.walkTravelDist;
                  const wy = resolvePlantedWorldY({
                    worldImported: Boolean(cur.sceneState.worldImported),
                    level: cur.currentLevel,
                    baseX,
                    baseY,
                    baseZ,
                    worldX: wx,
                    worldZ: wz,
                    keepFeetPlanted: item.keepFeetPlanted !== false,
                  });
                  entry.group.position.set(wx, wy, wz);
                }

                inst.setWalkGaitOverride?.(dp.isLocomotion ? dp.walkGait : null);
                inst.setTestOverride(null);
                inst.proceduralRig?.setHandTestOverride(null);
                if (activeCustomPreset && inst.evaluatePresetPreviewAtTime) {
                  const mergedCal: MotionImportCalibration = {
                    ...(activeCustomPreset.calibration ?? {}),
                    ...(dp.isLocomotion && dp.walkGait ? { walkGait: dp.walkGait } : {}),
                  };
                  inst.evaluatePresetPreviewAtTime(activeCustomPreset, clk.u, mergedCal, dp.mirror);
                } else if (inst.evaluateDeterministicAtTime) {
                  const scaledSec = clk.u * cycleDur;
                  inst.evaluateDeterministicAtTime(
                    dp.slot,
                    scaledSec,
                    1,
                    false,
                    dp.mirror,
                    dp.loop,
                    dp.playing ? dt : 0.016,
                    dp.isLocomotion ? dp.walkGait : null,
                    null,
                    dp.customPresetId ?? null,
                    0
                  );
                } else {
                  if (clk.lastSlotApplied !== dp.slot) {
                    clk.lastSlotApplied = dp.slot;
                    inst.setAction(dp.slot, 0.12);
                  }
                  const targetPreset = activeCustomPreset ?? defaultPreset;
                  if (targetPreset) {
                    inst.setTestOverride({
                      kind: 'presetPreview',
                      preset: targetPreset,
                      timeNorm: clk.u,
                      playing: false,
                    });
                  }
                  inst.update(0, dp.speed);
                }
                inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                  allowHeadLookAt: false,
                  allowFaceOverrides: true,
                });

                if (dp.isLocomotion) {
                  entry.group.updateMatrixWorld(true);
                  const lFoot = resolveCharacterBoneNode(entry, 'leftFoot');
                  const rFoot = resolveCharacterBoneNode(entry, 'rightFoot');
                  if (lFoot) lFoot.getWorldPosition(_footLWorld);
                  if (rFoot) rFoot.getWorldPosition(_footRWorld);
                  designerStageVisuals.updateWalkFootRings(
                    lFoot ? _footLWorld : null,
                    rFoot ? _footRWorld : null,
                    entry.group.position.y
                  );
                  designerActionVisualsUpdated = true;
                }

                if (dp.playing && now - clk.lastEmitMs > 40) {
                  clk.lastEmitMs = now;
                  clk.inputTimeNorm = clk.u;
                  dp.onTimeChange?.(clk.u);
                }
              } else if (activeDesignerPreview.kind === 'action') {
                const ap = activeDesignerPreview;
                const dSig = `action|${ap.characterId}|${ap.action.actionId}`;
                if (clk.sig !== dSig) {
                  clk.sig = dSig;
                  clk.u = THREE.MathUtils.clamp(ap.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                } else if (!ap.playing || Math.abs(ap.timeNorm - clk.inputTimeNorm) > 0.002) {
                  clk.u = THREE.MathUtils.clamp(ap.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                }

                if (ap.playing) {
                  if (!clk.lastPlaying && !ap.loop && clk.u >= 0.998) {
                    clk.u = 0;
                  }
                  const dur = Math.max(0.35, ap.action.durationSec);
                  clk.u += (dt * Math.max(0.02, ap.speed * Math.max(0.05, ap.slowMo))) / dur;
                  if (clk.u >= 1) {
                    if (ap.loop) {
                      clk.u = clk.u % 1;
                    } else {
                      clk.u = 1;
                      clk.inputTimeNorm = 1;
                      const endFrame = evaluateActionDesignerFrame({
                        action: ap.action,
                        u: 1,
                        metrics: ap.metrics,
                        propHeightMeters: ap.propHeight,
                        propDepthMeters: ap.propDepth,
                        mirror: ap.mirror,
                      });
                      ap.onTimeChange?.(1, endFrame.phaseLabel);
                      ap.onPlayStateChange?.(false);
                    }
                  }
                }
                clk.lastPlaying = ap.playing;

                const frame = evaluateActionDesignerFrame({
                  action: ap.action,
                  u: clk.u,
                  metrics: ap.metrics,
                  propHeightMeters: ap.propHeight,
                  propDepthMeters: ap.propDepth,
                  mirror: ap.mirror,
                  draftSculptDelta: !ap.playing ? ap.draftSculptDelta : null,
                  draftHandPoses: !ap.playing ? ap.draftHandPoses : null,
                });
                entry.group.scale.x = Math.abs(entry.group.scale.x);
                inst.setWalkGaitOverride?.(null);
                inst.setTestOverride({
                  kind: 'poseSnapshot',
                  bones: frame.bones,
                  hipsOffsetY: frame.hipsOffsetY,
                  handPoses: frame.handPoses,
                });
                inst.proceduralRig?.setHandTestOverride(frame.handPoses);
                inst.update(0, 1);
                inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                  allowHeadLookAt: false,
                  allowFaceOverrides: true,
                });

                const cosY = Math.cos(baseYaw);
                const sinY = Math.sin(baseYaw);
                const offZ = frame.rootOffsetZ;
                entry.group.position.set(
                  baseX + sinY * offZ,
                  baseY + frame.rootOffsetY,
                  baseZ + cosY * offZ
                );
                entry.group.rotation.y = baseYaw + THREE.MathUtils.degToRad(frame.rootYawDeg);

                designerStageVisuals.syncActionPropProxy(ap, baseX, baseY, baseZ, baseYaw);
                designerStageVisuals.updateActionOverlays(frame, baseX, baseY, baseZ, baseYaw);
                designerActionVisualsUpdated = true;

                // Contextual close-up hand camera tracking for the Action Designer Hands tab
                const requestedHandFocus =
                  ap.active && !cur.viewLocked ? (ap.focusHandSide ?? null) : null;
                if (requestedHandFocus) {
                  const handFocusSig = `${ap.characterId}|${requestedHandFocus}|${Math.round(clk.u * 100)}`;
                  if (clk.lastHandFocusSig !== handFocusSig) {
                    clk.lastHandFocusSig = handFocusSig;
                    clk.lastHandFocusSide = requestedHandFocus;
                    entry.group.updateMatrixWorld(true);
                    entry.group.getWorldQuaternion(_handFocusQuat);
                    entry.group.getWorldScale(_handFocusScale);
                    const scaleY = Math.max(0.3, Math.abs(_handFocusScale.y) || 1);
                    _handFocusRight.set(1, 0, 0).applyQuaternion(_handFocusQuat).setY(0);
                    if (_handFocusRight.lengthSq() < 1e-4) _handFocusRight.set(1, 0, 0);
                    else _handFocusRight.normalize();
                    _handFocusFwd.set(0, 0, 1).applyQuaternion(_handFocusQuat).setY(0);
                    if (_handFocusFwd.lengthSq() < 1e-4) _handFocusFwd.set(0, 0, 1);
                    else _handFocusFwd.normalize();

                    const lHandNode = resolvePuppetPartBoneNode(entry, 'leftHand', true);
                    const rHandNode = resolvePuppetPartBoneNode(entry, 'rightHand', true);
                    const lForeNode = resolvePuppetPartBoneNode(entry, 'leftLowerArm', true);
                    const rForeNode = resolvePuppetPartBoneNode(entry, 'rightLowerArm', true);

                    let hasL = false;
                    let hasR = false;
                    if (lHandNode) {
                      lHandNode.getWorldPosition(_handLFocusWorld);
                      if (lForeNode) {
                        lForeNode.getWorldPosition(_handFocusForeWorld);
                        _handFocusDir.subVectors(_handLFocusWorld, _handFocusForeWorld);
                        if (_handFocusDir.lengthSq() > 1e-5) {
                          _handFocusDir.normalize();
                          _handLFocusWorld.addScaledVector(_handFocusDir, 0.055 * scaleY);
                        }
                      }
                      hasL = true;
                    }
                    if (rHandNode) {
                      rHandNode.getWorldPosition(_handRFocusWorld);
                      if (rForeNode) {
                        rForeNode.getWorldPosition(_handFocusForeWorld);
                        _handFocusDir.subVectors(_handRFocusWorld, _handFocusForeWorld);
                        if (_handFocusDir.lengthSq() > 1e-5) {
                          _handFocusDir.normalize();
                          _handRFocusWorld.addScaledVector(_handFocusDir, 0.055 * scaleY);
                        }
                      }
                      hasR = true;
                    }

                    let focusDist = 0.48 * scaleY;
                    let targetValid = false;
                    if (requestedHandFocus === 'both' && hasL && hasR) {
                      _handFocusTarget.addVectors(_handLFocusWorld, _handRFocusWorld).multiplyScalar(0.5);
                      const handSpan = _handLFocusWorld.distanceTo(_handRFocusWorld);
                      focusDist = THREE.MathUtils.clamp(Math.max(0.75 * scaleY, handSpan * 1.9 + 0.36), 0.62, 1.9);
                      _handFocusDir
                        .copy(_handFocusFwd)
                        .multiplyScalar(0.92)
                        .addScaledVector(new THREE.Vector3(0, 1, 0), 0.24)
                        .normalize();
                      targetValid = true;
                    } else if (requestedHandFocus === 'left' && hasL) {
                      _handFocusTarget.copy(_handLFocusWorld);
                      _handFocusDir
                        .copy(_handFocusFwd)
                        .multiplyScalar(0.76)
                        .addScaledVector(_handFocusRight, -0.58)
                        .addScaledVector(new THREE.Vector3(0, 1, 0), 0.18)
                        .normalize();
                      targetValid = true;
                    } else if (requestedHandFocus === 'right' && hasR) {
                      _handFocusTarget.copy(_handRFocusWorld);
                      _handFocusDir
                        .copy(_handFocusFwd)
                        .multiplyScalar(0.76)
                        .addScaledVector(_handFocusRight, 0.58)
                        .addScaledVector(new THREE.Vector3(0, 1, 0), 0.18)
                        .normalize();
                      targetValid = true;
                    } else if (hasL || hasR) {
                      _handFocusTarget.copy(hasR ? _handRFocusWorld : _handLFocusWorld);
                      _handFocusDir
                        .copy(_handFocusFwd)
                        .multiplyScalar(0.76)
                        .addScaledVector(_handFocusRight, hasR ? 0.58 : -0.58)
                        .addScaledVector(new THREE.Vector3(0, 1, 0), 0.18)
                        .normalize();
                      targetValid = true;
                    }

                    if (targetValid) {
                      if (refs.orthoAppliedMode !== 'off') {
                        cur.onChangeOrthoLockMode?.('off');
                        refs.applyOrthoMode('off');
                      }
                      refs.camGoalTarget = _handFocusTarget.clone();
                      refs.camGoalPos = _handFocusTarget.clone().addScaledVector(_handFocusDir, focusDist);
                      refs.camGoalDist = focusDist;
                    }
                  }
                } else if (clk.lastHandFocusSide !== null) {
                  clk.lastHandFocusSide = null;
                  clk.lastHandFocusSig = '';
                  if (!cur.viewLocked) {
                    entry.group.updateMatrixWorld(true);
                    entry.group.getWorldQuaternion(_handFocusQuat);
                    entry.group.getWorldScale(_handFocusScale);
                    const scaleY = Math.max(0.3, Math.abs(_handFocusScale.y) || 1);
                    _handFocusRight.set(1, 0, 0).applyQuaternion(_handFocusQuat).setY(0);
                    if (_handFocusRight.lengthSq() < 1e-4) _handFocusRight.set(1, 0, 0);
                    else _handFocusRight.normalize();
                    _handFocusFwd.set(0, 0, 1).applyQuaternion(_handFocusQuat).setY(0);
                    if (_handFocusFwd.lengthSq() < 1e-4) _handFocusFwd.set(0, 0, 1);
                    else _handFocusFwd.normalize();
                    _box.setFromObject(entry.group);
                    let focusDist = 2.65 * scaleY;
                    if (!_box.isEmpty()) {
                      _box.getCenter(_handFocusTarget);
                      _box.getSize(_boxSize);
                      focusDist = THREE.MathUtils.clamp(_boxSize.y * 1.65, 2.1, 4.8);
                    } else {
                      _handFocusTarget.copy(entry.group.position);
                      _handFocusTarget.y += 0.9 * scaleY;
                    }
                    _handFocusDir
                      .copy(_handFocusFwd)
                      .multiplyScalar(0.82)
                      .addScaledVector(_handFocusRight, 0.56)
                      .addScaledVector(new THREE.Vector3(0, 1, 0), 0.28)
                      .normalize();
                    refs.camGoalTarget = _handFocusTarget.clone();
                    refs.camGoalPos = _handFocusTarget.clone().addScaledVector(_handFocusDir, focusDist);
                    refs.camGoalDist = focusDist;
                  }
                }

                if (ap.playing && now - clk.lastEmitMs > 40) {
                  clk.lastEmitMs = now;
                  clk.inputTimeNorm = clk.u;
                  ap.onTimeChange?.(clk.u, frame.phaseLabel);
                }
              } else {
                const gp = activeDesignerPreview;
                const dSig = `gesture|${gp.characterId}|${gp.gesture.gestureId}`;
                if (clk.sig !== dSig) {
                  clk.sig = dSig;
                  clk.u = THREE.MathUtils.clamp(gp.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                }

                const { start: trimStart, end: trimEnd, span: trimSpan } =
                  resolveGestureTrimRange(gp.gesture);
                if (!gp.playing || Math.abs(gp.timeNorm - clk.inputTimeNorm) > 0.002) {
                  clk.u = THREE.MathUtils.clamp(gp.timeNorm, 0, 1);
                  clk.inputTimeNorm = clk.u;
                }

                if (rig) {
                  const linkedAssetId =
                    item.customAssetId ||
                    (item.actorTarget?.kind === 'customAsset'
                      ? item.actorTarget.assetId
                      : item.actorTarget?.kind === 'builtInHero'
                      ? cur.project?.heroCustomAssetId
                      : undefined);
                  const linkedAsset = linkedAssetId
                    ? cur.customAssets.find((a) => a.id === linkedAssetId)
                    : undefined;
                  const assetBodyMap = linkedAsset?.rigSettings?.bodyMap;
                  const faceRig = linkedAsset?.rigSettings?.proceduralFaceRig;
                  const bodyMapStamp = `${linkedAsset?.id ?? 'none'}:${assetBodyMap?.updatedAt ?? 0}:${faceRig?.enabled ? 'fr1' : 'fr0'}:${faceRig?.eyeL?.position?.join(',') ?? ''}:${faceRig?.landmarks?.nostrilL?.position?.join(',') ?? ''}:${faceRig?.landmarks?.upperLipMid?.position?.join(',') ?? ''}`;
                  const pinSig = `${buildAnchorOffsetsSignature(
                    gp.characterId,
                    gp.anchorOffsets,
                    gp.anchorNormals
                  )}|bm:${bodyMapStamp}`;
                  if (rig !== clk.pinRig || pinSig !== clk.pinSig) {
                    clk.pinRig = rig;
                    clk.pinSig = pinSig;
                    clk.pinSnapshot = captureGestureRigPinSnapshot({
                      rig,
                      group: inst.group,
                      characterKey: gp.characterId,
                      anchorOffsets: gp.anchorOffsets,
                      anchorNormals: gp.anchorNormals,
                      assetBodyMap,
                      faceRig,
                    });
                    if (clk.lastNotifiedPinSig !== pinSig) {
                      clk.lastNotifiedPinSig = pinSig;
                      gp.onPinSnapshotReady?.(clk.pinSnapshot);
                    }
                  }
                }

                const activeZones = resolveGestureBodyZones(gp.gesture, gp.bodyZones);
                if (gp.playing) {
                  if (clk.u < trimStart - 0.001 || clk.u > trimEnd + 0.001) {
                    clk.u = trimStart;
                  }
                  const dur = Math.max(0.4, gp.gesture.durationSec);
                  clk.u += (dt * Math.max(0.02, gp.speed * Math.max(0.05, gp.slowMo))) / dur;
                  if (clk.u >= trimEnd) {
                    if (gp.loop) {
                      clk.u = trimStart + ((clk.u - trimStart) % trimSpan);
                    } else {
                      clk.u = trimEnd;
                      clk.inputTimeNorm = trimEnd;
                      const endFrame = evaluateGestureDesignerFrame({
                        params: gp.gesture,
                        u: trimEnd,
                        mirror: gp.mirror,
                        pinSnapshot: clk.pinSnapshot,
                        bodyZones: activeZones,
                      });
                      gp.onTimeChange?.(trimEnd, endFrame.phaseLabel);
                      gp.onPlayStateChange?.(false);
                    }
                  }
                }
                clk.lastPlaying = gp.playing;

                const frame = evaluateGestureDesignerFrame({
                  params: gp.gesture,
                  u: clk.u,
                  mirror: gp.mirror,
                  draftSculptDelta: !gp.playing ? gp.draftSculptDelta : null,
                  pinSnapshot: clk.pinSnapshot,
                  bodyZones: activeZones,
                });
                const uploaded = gp.gesture.uploadedMotion;
                let previewBones = frame.bones;
                let previewHipsOffsetY = frame.hipsOffsetY;
                let previewHandPoses = frame.handPoses;
                const walkBasePreset =
                  gp.previewBaseMode === 'walk'
                    ? rig?.getDefaultPresetForSlot('walk') ?? null
                    : null;
                if (walkBasePreset) {
                  const walkDur = Math.max(0.4, walkBasePreset.duration || 1.05);
                  const gestureDur = Math.max(0.4, gp.gesture.durationSec);
                  const walkU = ((clk.u * gestureDur) / walkDur) % 1;
                  const walkPose = sampleMotionPresetToPose(walkBasePreset, walkU);
                  const composed = composeGestureFrameOverWalkBase({
                    gestureFrame: frame,
                    walkBones: walkPose.bones,
                    walkHipsOffsetY: walkPose.hipsOffsetY,
                    walkHandPoses: walkPose.handPoses,
                    zones: activeZones,
                  });
                  previewBones = composed.bones;
                  previewHipsOffsetY = composed.hipsOffsetY;
                  previewHandPoses = composed.handPoses;
                }
                entry.group.scale.x = Math.abs(entry.group.scale.x);
                inst.setWalkGaitOverride?.(null);
                inst.setTestOverride({
                  kind: 'poseSnapshot',
                  bones: previewBones,
                  hipsOffsetY: previewHipsOffsetY,
                  hipsHeightRef: uploaded?.hipsHeightRef,
                  canonicalArmRestDeg: uploaded ? uploaded.canonicalArmRestDeg ?? 0 : 0,
                  isMixamoSource: Boolean(uploaded),
                  armFrameVersion: uploaded ? uploaded.armFrameVersion ?? 2 : 2,
                  handPoses: previewHandPoses,
                });
                inst.proceduralRig?.setHandTestOverride(previewHandPoses);
                inst.update(0, 1);
                inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                  allowHeadLookAt: false,
                  allowFaceOverrides: true,
                });

                inst.group.updateMatrixWorld(true);
                designerStageVisuals.updateGestureOverlay({
                  show: gp.showPinOverlay !== false,
                  snapshot: clk.pinSnapshot,
                  charMatrixWorld: inst.group.matrixWorld,
                  gesture: gp.gesture,
                  customPresets: gp.customPresets,
                  u: clk.u,
                  mirror: Boolean(gp.mirror),
                  bones: previewBones,
                  hipsOffsetY: previewHipsOffsetY,
                });
                designerGestureVisualsUpdated = true;

                if (gp.playing && now - clk.lastEmitMs > 40) {
                  clk.lastEmitMs = now;
                  clk.inputTimeNorm = clk.u;
                  gp.onTimeChange?.(clk.u, frame.phaseLabel);
                }
              }
            } else if (activeShot && inst.evaluateDeterministicAtTime) {
              // Deterministic live evaluation for BOTH Shot Timeline scrubbing and Preview Shot playback!
              const shotLocalTimeSec =
                Math.max(0, Math.min(1, cur.previewShotProgress ?? 0)) *
                Math.max(0.5, activeShot.durationSec || 2.5);
              inst.setTestOverride(null);
              inst.evaluateDeterministicAtTime(
                evalMotion.slot,
                shotLocalTimeSec,
                evalMotion.speed,
                false,
                false,
                true,
                realStepDt,
                evalMotion.walkGait,
                baseMix,
                evalMotion.activeStep?.presetId ?? null
              );
              inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                allowHeadLookAt,
                allowFaceOverrides,
              });
            } else if (hasMotionChain && inst.evaluateDeterministicAtTime) {
              // Deterministic evaluation for Motion Chain clips during BOTH Play and Scrub:
              // keeps walk gait, Speed/Loop/Size edits, crossfades, and foot-locked travel in 100% sync
              // while preserving smooth blinks, eye-line look-at, and speech head motion afterwards.
              inst.setTestOverride(null);
              inst.evaluateDeterministicAtTime(
                evalMotion.slot,
                evalMotion.activeLocalTimeSec,
                evalMotion.speed,
                evalMotion.holdPose,
                evalMotion.mirror,
                evalMotion.loop,
                realStepDt,
                evalMotion.walkGait,
                baseMix,
                evalMotion.activeStep?.presetId ?? null,
                yawCarry?.activeCancelHipsYawDeg ?? 0
              );

              // Smooth base crossfade across adjacent motion steps during BOTH Play and Scrub
              // (including transitions into Hold Pose clips so stopping never jerks the head/body)
              if (evalMotion.outgoingBase) {
                const out = evalMotion.outgoingBase;
                inst.crossfadeScrubFrom?.(
                  out.slot,
                  out.localTimeSec,
                  out.speed,
                  out.holdPose,
                  Boolean(out.mirror),
                  out.blendAlpha,
                  out.walkGait,
                  out.loop,
                  out.mixControl ?? null,
                  out.presetId ?? null,
                  yawCarry?.outgoingCancelHipsYawDeg ?? 0
                );
              }

              // Layer overlapping masked clips (upperBody / armsOnly / headFace / legsOnly + per-joint weights)
              if (evalMotion.overlayClips.length > 0) {
                for (let oi = 0; oi < evalMotion.overlayClips.length; oi++) {
                  const ov = evalMotion.overlayClips[oi];
                  inst.evaluateMaskedOverlay?.(
                    ov.step.slot,
                    ov.localTimeSec,
                    ov.step.speed,
                    ov.mask,
                    ov.weight,
                    Boolean(ov.step.mirror),
                    ov.step.holdPose,
                    ov.step.walkGait ?? null,
                    ov.step.mixControl ?? null,
                    ov.step.presetId ?? null
                  );
                }
              }

              // Apply blinks, facial expressions, speech head motion & damped head look-at
              // AFTER base + crossfade + overlays so head transitions never snap or glitch.
              inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                allowHeadLookAt,
                allowFaceOverrides,
              });
            } else if (inst.evaluateDeterministicAtTime) {
              // Deterministic live scrubbing & playback on main timeline even without a motionChain
              const clipTimeSec = cur.playhead * Math.max(0.5, cur.sceneState.duration || 8);
              inst.setTestOverride(null);
              inst.evaluateDeterministicAtTime(
                evalMotion.slot,
                clipTimeSec,
                evalMotion.speed,
                evalMotion.holdPose,
                evalMotion.mirror,
                evalMotion.loop,
                realStepDt,
                evalMotion.walkGait,
                baseMix
              );
              inst.applyStoryPostPoseFaceAndLook?.(realStepDt, {
                allowHeadLookAt,
                allowFaceOverrides,
              });
            } else {
              inst.setWalkGaitOverride?.(null);
              if (inst.currentSlot !== evalMotion.slot) {
                inst.setAction(evalMotion.slot, activeBlendIn);
              }
              if (evalMotion.holdPose) {
                const preset = inst.proceduralRig?.getDefaultPresetForSlot(evalMotion.slot);
                if (preset) {
                  inst.setTestOverride({
                    kind: 'presetPreview',
                    preset,
                    timeNorm: 1,
                    playing: false,
                  });
                } else {
                  inst.setTestOverride(null);
                }
                inst.update(0, evalMotion.speed);
              } else if (cur.isPlaying || (activeShot && cur.isPreviewingStoryboardShot)) {
                inst.setTestOverride(null);
                const withinClip =
                  Boolean(activeShot && cur.isPreviewingStoryboardShot) ||
                  (cur.playhead >= item.clipStart &&
                    cur.playhead <= item.clipStart + item.clipDuration);
                inst.update(withinClip ? dt : 0, evalMotion.speed);
              } else {
                const preset = inst.proceduralRig?.getDefaultPresetForSlot(evalMotion.slot);
                if (preset) {
                  inst.setTestOverride({
                    kind: 'presetPreview',
                    preset,
                    timeNorm: cur.playhead,
                    playing: false,
                  });
                } else {
                  inst.setTestOverride(null);
                }
                inst.update(0, evalMotion.speed);
              }
            }

            // Layer manual or keyframed Puppet Pose edits additively on top of live clip motion
            // so untouched joints keep their current pose instead of snapping to A-pose.
            const activePuppetPose = activeDesignerPreview ? undefined : evalMotion.puppetPose;
            const hasPuppetEdits = Object.values(activePuppetPose ?? {}).some((pose) => {
              if (!pose) return false;
              return (
                Math.abs(pose.rxDeg) > 0.01 ||
                Math.abs(pose.ryDeg) > 0.01 ||
                Math.abs(pose.rzDeg) > 0.01 ||
                Math.abs(pose.offsetX) > 0.001 ||
                Math.abs(pose.offsetY) > 0.001 ||
                Math.abs(pose.offsetZ) > 0.001
              );
            });

            if (hasPuppetEdits && activePuppetPose) {
              const additiveBones: Record<string, BonePoseAngles> = {};
              for (const partDef of STORY_PUPPET_PARTS) {
                const jPose = activePuppetPose[partDef.id];
                if (!jPose) continue;
                if (
                  Math.abs(jPose.rxDeg) > 0.01 ||
                  Math.abs(jPose.ryDeg) > 0.01 ||
                  Math.abs(jPose.rzDeg) > 0.01
                ) {
                  let rx = jPose.rxDeg;
                  let ry = jPose.ryDeg;
                  let rz = jPose.rzDeg;
                  if (item.autoBalance !== false && partDef.id === 'torso') {
                    rx *= 0.82;
                    rz *= 0.72;
                  }
                  const directNode = resolveCharacterBoneNode(entry, partDef.role);
                  let targetRole: RigBoneRole | null = directNode ? partDef.role : null;
                  if (!targetRole) {
                    const fallbacks = PUPPET_ROLE_FALLBACKS[partDef.role];
                    if (fallbacks) {
                      for (const fb of fallbacks) {
                        if (resolveCharacterBoneNode(entry, fb)) {
                          targetRole = fb;
                          break;
                        }
                      }
                    }
                  }
                  if (targetRole) {
                    const existing = additiveBones[targetRole];
                    if (existing) {
                      additiveBones[targetRole] = [existing[0] + rx, existing[1] + ry, existing[2] + rz];
                    } else {
                      additiveBones[targetRole] = [rx, ry, rz];
                    }
                  }
                }
              }

              for (const [roleKey, angles] of Object.entries(additiveBones)) {
                if (rig) {
                  rig.applyCharSpaceAdditiveBoneAngles(roleKey, angles);
                } else {
                  const boneNode = resolveCharacterBoneNode(entry, roleKey as RigBoneRole);
                  if (boneNode) {
                    _localEuler.set(
                      THREE.MathUtils.degToRad(angles[0]),
                      THREE.MathUtils.degToRad(angles[1]),
                      THREE.MathUtils.degToRad(angles[2]),
                      'XYZ'
                    );
                    _localQuat.setFromEuler(_localEuler);
                    boneNode.quaternion.multiply(_localQuat);
                  }
                }
              }

              // Apply full-body Torso / Hips translation in character-space meters so lifting UP or
              // shifting onto a prop/log moves the entire body cleanly on procedural, Mixamo, and GLB rigs.
              const rawHipsX =
                (activePuppetPose.torso?.offsetX ?? 0) + (activePuppetPose.hips?.offsetX ?? 0);
              const rawHipsY =
                (activePuppetPose.torso?.offsetY ?? 0) + (activePuppetPose.hips?.offsetY ?? 0);
              const rawHipsZ =
                (activePuppetPose.torso?.offsetZ ?? 0) + (activePuppetPose.hips?.offsetZ ?? 0);
              if (
                Math.abs(rawHipsX) > 0.001 ||
                Math.abs(rawHipsY) > 0.001 ||
                Math.abs(rawHipsZ) > 0.001
              ) {
                const hipsNode =
                  resolveCharacterBoneNode(entry, 'hips') ??
                  resolveCharacterBoneNode(entry, 'spine');
                if (hipsNode) {
                  const hipsRoleKey = resolveCharacterBoneNode(entry, 'hips') ? 'hips' : 'spine';
                  if (!entry.restBonePositions.has(hipsRoleKey)) {
                    entry.restBonePositions.set(hipsRoleKey, hipsNode.position.clone());
                  }
                  const isPoseSeatedOrReclined = isPuppetPoseSeatedOrReclined(activePuppetPose);
                  const effectiveHipsY =
                    !isPoseSeatedOrReclined && item.keepFeetPlanted !== false
                      ? Math.max(-0.72, rawHipsY)
                      : Math.max(-0.98, rawHipsY);
                  entry.group.updateMatrixWorld(true);
                  const parentObj = hipsNode.parent;
                  if (parentObj && parentObj !== entry.group) {
                    _hipsParentInvMat4.copy(parentObj.matrixWorld).invert();
                    _hipsCharToParentMat4.multiplyMatrices(
                      _hipsParentInvMat4,
                      entry.group.matrixWorld
                    );
                    _hipsOffsetOrigin.set(0, 0, 0).applyMatrix4(_hipsCharToParentMat4);
                    _hipsOffsetTarget
                      .set(rawHipsX, effectiveHipsY, rawHipsZ)
                      .applyMatrix4(_hipsCharToParentMat4)
                      .sub(_hipsOffsetOrigin);
                    hipsNode.position.add(_hipsOffsetTarget);
                  } else {
                    hipsNode.position.x += rawHipsX;
                    hipsNode.position.y += effectiveHipsY;
                    hipsNode.position.z += rawHipsZ;
                  }
                }
              }

              for (const partDef of STORY_PUPPET_PARTS) {
                if (partDef.id === 'torso' || partDef.id === 'hips') continue;
                const jPose = activePuppetPose[partDef.id];
                if (!jPose) continue;
                if (
                  Math.abs(jPose.offsetX) <= 0.001 &&
                  Math.abs(jPose.offsetY) <= 0.001 &&
                  Math.abs(jPose.offsetZ) <= 0.001
                ) {
                  continue;
                }
                const boneNode = resolveCharacterBoneNode(entry, partDef.role);
                if (!boneNode) continue;
                if (!entry.restBonePositions.has(partDef.role)) {
                  entry.restBonePositions.set(partDef.role, boneNode.position.clone());
                }
                boneNode.position.x += jPose.offsetX;
                boneNode.position.y += jPose.offsetY;
                boneNode.position.z += jPose.offsetZ;
              }

              // Live floor-contact lift: guarantees feet, knees, butt, back, and head never sink
              // below the character's floor plane on short stylized rigs or tall human rigs.
              const hipsDropNow = rawHipsY < -0.01;
              const hipsTiltedNow =
                Math.abs(activePuppetPose.hips?.rxDeg ?? 0) > 10 ||
                Math.abs(activePuppetPose.hips?.rzDeg ?? 0) > 10;
              const hasDeepSpineOrLegBend =
                Math.abs(activePuppetPose.torso?.rxDeg ?? 0) > 16 ||
                Math.abs(activePuppetPose.chest?.rxDeg ?? 0) > 16 ||
                Math.abs(activePuppetPose.leftLeg?.rxDeg ?? 0) > 16 ||
                Math.abs(activePuppetPose.rightLeg?.rxDeg ?? 0) > 16;
              if (hipsDropNow || hipsTiltedNow || hasDeepSpineOrLegBend) {
                const clampHipsNode =
                  resolveCharacterBoneNode(entry, 'hips') ??
                  resolveCharacterBoneNode(entry, 'spine');
                if (clampHipsNode) {
                  const clampHipsKey = resolveCharacterBoneNode(entry, 'hips') ? 'hips' : 'spine';
                  if (!entry.restBonePositions.has(clampHipsKey)) {
                    entry.restBonePositions.set(clampHipsKey, clampHipsNode.position.clone());
                  }
                  const scaleY = Math.max(0.25, item.scale[1] || 1);
                  const footRest = rig?.getFootRestMetrics?.() ?? null;
                  const anklePad =
                    Math.max(
                      0.035,
                      Math.min(
                        0.14,
                        ((footRest?.leftAnkleRestY ?? 0.08) + (footRest?.rightAnkleRestY ?? 0.08)) * 0.5
                      )
                    ) * scaleY;
                  const worldGroundY =
                    cur.sceneState.worldImported && cur.currentLevel
                      ? sampleStoryWorldGroundY(
                          cur.currentLevel,
                          entry.group.position.x,
                          entry.group.position.z
                        )
                      : 0;
                  const supportFloorY =
                    item.keepFeetPlanted !== false
                      ? Math.max(worldGroundY, entry.group.position.y)
                      : entry.group.position.y;
                  const absHipsRx = Math.abs(activePuppetPose.hips?.rxDeg ?? 0);
                  const lyingBlendNow = THREE.MathUtils.clamp((absHipsRx - 18) / 58, 0, 1);
                  clampPuppetSkeletonAboveFloor({
                    hipsNode: clampHipsNode,
                    charRoot: entry.group,
                    resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                    floorY: supportFloorY,
                    ankleSolePadMeters: anklePad,
                    bodyScale: scaleY,
                    isLyingFlat: absHipsRx >= 52,
                    lyingBlend: lyingBlendNow,
                  });
                }
              }
            }

            // Apply smooth decaying vertical seam height bridge for clips with alignToPrev enabled
            // (works even when the character has zero manual puppet edits).
            const seamBridgeY = seamAlign?.heightBridgeOffsetY ?? 0;
            if (Math.abs(seamBridgeY) > 0.002) {
              const bridgeHipsNode =
                resolveCharacterBoneNode(entry, 'hips') ??
                resolveCharacterBoneNode(entry, 'spine');
              if (bridgeHipsNode) {
                const hipsKey = resolveCharacterBoneNode(entry, 'hips') ? 'hips' : 'spine';
                if (!entry.restBonePositions.has(hipsKey)) {
                  entry.restBonePositions.set(hipsKey, bridgeHipsNode.position.clone());
                }
                entry.group.updateMatrixWorld(true);
                const parentObj = bridgeHipsNode.parent;
                if (parentObj && parentObj !== entry.group) {
                  _hipsParentInvMat4.copy(parentObj.matrixWorld).invert();
                  _hipsCharToParentMat4.multiplyMatrices(
                    _hipsParentInvMat4,
                    entry.group.matrixWorld
                  );
                  _hipsOffsetOrigin.set(0, 0, 0).applyMatrix4(_hipsCharToParentMat4);
                  _hipsOffsetTarget
                    .set(0, seamBridgeY, 0)
                    .applyMatrix4(_hipsCharToParentMat4)
                    .sub(_hipsOffsetOrigin);
                  bridgeHipsNode.position.add(_hipsOffsetTarget);
                } else {
                  bridgeHipsNode.position.y += seamBridgeY;
                }
              }
            }

            // Cascadeur / HumanIK Full-Body Pose Assist (Limb Pins, Floor Squat IK, CoM Auto-Balance, Gaze, Naturalize, Settle/Ragdoll)
            const evaluatedPins = evaluateLimbPinsAtTime(item, evalPlayhead);
            const poseAssist = item.poseAssist
              ? { ...item.poseAssist, pins: evaluatedPins }
              : Object.keys(evaluatedPins).length > 0
              ? { pins: evaluatedPins }
              : undefined;
            const hasFootPin = Boolean(
              evaluatedPins.leftFoot?.pinned || evaluatedPins.rightFoot?.pinned
            );
            const hasAnyPin = Boolean(
              hasFootPin ||
                evaluatedPins.leftHand?.pinned ||
                evaluatedPins.rightHand?.pinned
            );
            const rawHipDropY =
              (activePuppetPose?.torso?.offsetY ?? 0) + (activePuppetPose?.hips?.offsetY ?? 0);
            const activeStepMeta = evalMotion.activeStep;
            const isStepOverActive = Boolean(
              item.keepFeetPlanted !== false &&
                activeStepMeta &&
                activeStepMeta.slot === 'idle' &&
                (activeStepMeta.label === 'Step Over Obstacle' ||
                  typeof activeStepMeta.actionSettings?.stepOverHeight === 'number')
            );
            const walkSpanStart = activeStepMeta?.startTime ?? 0;
            const walkSpanDur = Math.max(0.01, activeStepMeta?.durationNorm ?? 1);
            const walkSpanEnd = Math.min(1, walkSpanStart + walkSpanDur);
            const hasKeyframedWalkMotion = Boolean(
              activeStepMeta &&
                activeStepMeta.slot === 'walk' &&
                hasExplicitHorizontalKeyframeMotionInSpan(item, walkSpanStart, walkSpanEnd)
            );
            const isGroundedWalkActive = Boolean(
              !activeShot &&
                !isStepOverActive &&
                !hasFootPin &&
                item.keepFeetPlanted !== false &&
                activeStepMeta &&
                activeStepMeta.slot === 'walk' &&
                !activeStepMeta.holdPose &&
                !activeStepMeta.mixControl?.lockRootXZ &&
                (activeStepMeta.autoTravel !== false || hasKeyframedWalkMotion) &&
                !(refs.gizmoDragging && cur.selectedIds[0] === item.id)
            );
            const hasOutgoingWalkFade = Boolean(
              !activeShot &&
                !isStepOverActive &&
                !isGroundedWalkActive &&
                !hasFootPin &&
                item.keepFeetPlanted !== false &&
                evalMotion.outgoingBase?.slot === 'walk' &&
                evalMotion.outgoingBase.blendAlpha < 0.99
            );
            const pickTargetWorld = activeStepMeta?.actionSettings?.pickupTargetWorldPos;
            const pickSpanStart = activeStepMeta?.actionSettings?.pickupSpanStartNorm;
            const pickSpanEnd = activeStepMeta?.actionSettings?.pickupSpanEndNorm;
            const isPickUpReachActive = Boolean(
              !activeShot &&
                !isStepOverActive &&
                !isGroundedWalkActive &&
                pickTargetWorld &&
                typeof pickSpanStart === 'number' &&
                typeof pickSpanEnd === 'number' &&
                pickSpanEnd > pickSpanStart + 0.005 &&
                evalPlayhead >= pickSpanStart &&
                evalPlayhead <= pickSpanEnd
            );
            const hasHipDrop =
              rawHipDropY < -0.02 && !isStepOverActive && !isPickUpReachActive;
            const needsFullBodyAssist =
              hasAnyPin ||
              hasHipDrop ||
              isStepOverActive ||
              isPickUpReachActive ||
              isGroundedWalkActive ||
              hasOutgoingWalkFade ||
              item.autoBalance !== false ||
              (poseAssist?.naturalize ?? 0) > 0.01 ||
              (poseAssist?.physicsMode && poseAssist.physicsMode !== 'off') ||
              Boolean(poseAssist?.gazeTargetId && poseAssist.gazeTargetId !== 'none') ||
              Boolean(poseAssist?.showBalanceDot) ||
              Boolean(poseAssist?.onionSkin) ||
              Boolean(poseAssist?.motionArc) ||
              Boolean(cur.marionetteMode && cur.selectedIds[0] === item.id);

            if (
              needsFullBodyAssist &&
              !activeMixPreview &&
              !activeAnimPreview &&
              !activeDesignerPreview
            ) {
              let physState = refs.characterPhysicsStates.get(item.id);
              if (!physState) {
                physState = createCharacterPhysicsState();
                refs.characterPhysicsStates.set(item.id, physState);
              }
              let gazeTargetWorld: THREE.Vector3 | null = null;
              if (poseAssist?.gazeTargetId === 'camera') {
                gazeTargetWorld = camera.position;
              } else if (poseAssist?.gazeTargetId && poseAssist.gazeTargetId !== 'none') {
                const targetEntry = refs.itemGroups.get(poseAssist.gazeTargetId);
                if (targetEntry) {
                  targetEntry.group.updateMatrixWorld(true);
                  const tgtHead =
                    targetEntry.kind === 'character'
                      ? resolveCharacterBoneNode(targetEntry, 'head')
                      : null;
                  if (tgtHead) {
                    tgtHead.getWorldPosition(_jointWorldPos);
                    gazeTargetWorld = _jointWorldPos;
                  } else {
                    _jointWorldPos.copy(targetEntry.group.position);
                    _jointWorldPos.y += targetEntry.kind === 'character' ? 1.35 : 0.45;
                    gazeTargetWorld = _jointWorldPos;
                  }
                }
              }
              const charGroundY =
                cur.sceneState.worldImported && cur.currentLevel
                  ? sampleStoryWorldGroundY(
                      cur.currentLevel,
                      entry.group.position.x,
                      entry.group.position.z
                    )
                  : 0;
              const draggedPinForChar =
                refs.activeDraggedPin?.charId === item.id ? refs.activeDraggedPin.pinId : null;

              const fbResult = applyLiveFullBodyAssist({
                resolver: {
                  resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                  applyAdditiveCharAngles: rig
                    ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                    : undefined,
                  charRoot: entry.group,
                },
                assist: poseAssist,
                autoBalance: item.autoBalance !== false,
                keepFeetPlanted: item.keepFeetPlanted !== false,
                hasHipDrop,
                gazeTargetWorld,
                groundY: charGroundY,
                dt,
                physicsState: physState,
                isDraggingLimb: draggedPinForChar,
                isSeatedOrReclined: isPuppetPoseSeatedOrReclined(activePuppetPose),
              });

              if (
                isPickUpReachActive &&
                pickTargetWorld &&
                typeof pickSpanStart === 'number' &&
                typeof pickSpanEnd === 'number'
              ) {
                const pkHipsNode =
                  resolveCharacterBoneNode(entry, 'hips') ??
                  resolveCharacterBoneNode(entry, 'spine');
                if (pkHipsNode) {
                  const pkHipsRole = resolveCharacterBoneNode(entry, 'hips') ? 'hips' : 'spine';
                  if (!entry.restBonePositions.has(pkHipsRole)) {
                    entry.restBonePositions.set(pkHipsRole, pkHipsNode.position.clone());
                  }
                }
                const pickProgressU = THREE.MathUtils.clamp(
                  (evalPlayhead - pickSpanStart) / Math.max(0.005, pickSpanEnd - pickSpanStart),
                  0,
                  1
                );
                applyPickUpReachIK({
                  resolver: {
                    resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                    applyAdditiveCharAngles: rig
                      ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                      : undefined,
                    charRoot: entry.group,
                  },
                  handSide: activeStepMeta?.actionSettings?.pickupHand ?? 'right',
                  targetWorldPos: pickTargetWorld,
                  progressU: pickProgressU,
                  grabU: activeStepMeta?.actionSettings?.pickupGrabU ?? 0.48,
                  groundY: charGroundY,
                  keepFeetPlanted: item.keepFeetPlanted !== false,
                  autoClavicle: poseAssist?.autoClavicle !== false,
                  footRestMetrics: rig?.getFootRestMetrics?.() ?? null,
                });
              }

              if (isStepOverActive && activeStepMeta) {
                const soHipsNode =
                  resolveCharacterBoneNode(entry, 'hips') ??
                  resolveCharacterBoneNode(entry, 'spine');
                if (soHipsNode) {
                  const soHipsRole = resolveCharacterBoneNode(entry, 'hips') ? 'hips' : 'spine';
                  if (!entry.restBonePositions.has(soHipsRole)) {
                    entry.restBonePositions.set(soHipsRole, soHipsNode.position.clone());
                  }
                }
                const spanStart = activeStepMeta.startTime ?? 0;
                const spanDur = Math.max(0.01, activeStepMeta.durationNorm ?? 0.2);
                const spanProgress = THREE.MathUtils.clamp(
                  (evalPlayhead - spanStart) / spanDur,
                  0,
                  1
                );
                const startTr = evaluateLayeredItemTransform(item, spanStart, evalDuration);
                const plantTime = Math.min(1, spanStart + spanDur * 0.54);
                const plantTr = evaluateLayeredItemTransform(item, plantTime, evalDuration);
                const endTime = Math.min(1, spanStart + spanDur);
                const endTr = evaluateLayeredItemTransform(item, endTime, evalDuration);
                const startGroundY =
                  cur.sceneState.worldImported && cur.currentLevel
                    ? sampleStoryWorldGroundY(
                        cur.currentLevel,
                        startTr.position[0],
                        startTr.position[2]
                      )
                    : 0;
                const plantGroundY =
                  cur.sceneState.worldImported && cur.currentLevel
                    ? sampleStoryWorldGroundY(
                        cur.currentLevel,
                        plantTr.position[0],
                        plantTr.position[2]
                      )
                    : 0;
                const endGroundY =
                  cur.sceneState.worldImported && cur.currentLevel
                    ? sampleStoryWorldGroundY(
                        cur.currentLevel,
                        endTr.position[0],
                        endTr.position[2]
                      )
                    : 0;
                const leadKey = `${item.id}|${activeStepMeta.id ?? 'stepover'}|${spanStart.toFixed(4)}`;
                const plannedLeadSide = activeStepMeta.actionSettings?.stepOverLeadSide;
                const fullChainForStepOver = (item.motionChain ?? []).filter(
                  (s) => !s.bodyMask || s.bodyMask === 'fullBody'
                );
                const stepOverChainExitLocked = fullChainForStepOver.some(
                  (s) =>
                    s.id !== activeStepMeta.id &&
                    s.slot === 'walk' &&
                    (s.startTime ?? 0) <= endTime + 0.025 &&
                    (s.startTime ?? 0) + (s.durationNorm ?? 0) > spanStart
                );
                // Seamless Walk -> Step-Over entry continuity: sample incoming walk's EXACT live swing foot,
                // stance foot, and pelvis using the same world bone-chain length as applyPathWalkFootLock
                // so neither knee nor pelvis EVER snaps in 1 frame (edge-to-edge, overlapped, or speed-tuned!).
                const soResolver = {
                  resolveBone: (role: Parameters<typeof resolveCharacterBoneNode>[1]) =>
                    resolveCharacterBoneNode(entry, role),
                  applyAdditiveCharAngles: rig
                    ? (role: string, angles: [number, number, number]) =>
                        rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                    : undefined,
                  charRoot: entry.group,
                };
                const footRestForStepOver = rig?.getFootRestMetrics?.() ?? null;
                const measuredLegForSo = inst.getMeasuredLegLengthMeters?.() ?? 0.78;
                const scaleYForSo = Math.max(0.25, item.scale[1] || 1);
                const effLegForSo = measuredLegForSo * scaleYForSo;
                const prevWalkForStepOver = fullChainForStepOver
                  .filter((s) => {
                    if (s.id === activeStepMeta.id || s.slot !== 'walk') return false;
                    const ps = s.startTime ?? 0;
                    const pe = ps + Math.max(0.01, s.durationNorm ?? 0);
                    return ps < spanStart && pe >= spanStart - 0.025;
                  })
                  .sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0];

                let leadEntryWorldPos: [number, number, number] | undefined;
                let leadEntryAnklePitchDeg: number | undefined;
                let trailEntryWorldPos: [number, number, number] | undefined;
                let entryWalkHip: { x: number; z: number; upperLegY: number } | undefined;
                let seamWalkLeadSide: 'left' | 'right' | null = null;
                if (prevWalkForStepOver) {
                  const pwStart = prevWalkForStepOver.startTime ?? 0;
                  const pwDur = Math.max(0.01, prevWalkForStepOver.durationNorm ?? 0.2);
                  const pwEnd = Math.min(1, pwStart + pwDur);
                  const pwTotalSec = Math.max(0.05, pwDur * evalDuration);
                  const pwSeamSec = THREE.MathUtils.clamp(
                    (spanStart - pwStart) * evalDuration,
                    0,
                    pwTotalSec
                  );
                  const rigSettingsSo = rig?.getRigSettings?.();
                  const pwPreset =
                    rig?.resolveMotionPresetForPlayback(
                      prevWalkForStepOver.presetId,
                      prevWalkForStepOver.slot
                    ) ?? null;
                  const pwRev = Boolean(
                    prevWalkForStepOver.reverse || pwPreset?.calibration?.reverse
                  );
                  const pwGait = normalizeWalkGait(
                    prevWalkForStepOver.walkGait ?? pwPreset?.calibration?.walkGait
                  );
                  const pwMetrics = computeFootLockedStepMetrics({
                    slot: prevWalkForStepOver.slot,
                    speed: prevWalkForStepOver.speed || 1,
                    stepLengthScale: pwGait.stepLength,
                    legLengthMeters: effLegForSo,
                    motionStrength: rigSettingsSo?.motionStrength ?? 1.0,
                    slotSpeedMultiplier: rigSettingsSo?.slotTuning?.walk?.speedMultiplier,
                    slotStrideLength: rigSettingsSo?.slotTuning?.walk?.strideLength,
                  });
                  const pwStepDur = Math.PI / Math.max(0.5, pwMetrics.freqRadPerSec);
                  const fbAnk = THREE.MathUtils.clamp(effLegForSo * 0.1, 0.03, 0.13);
                  const lAnkY =
                    typeof footRestForStepOver?.leftAnkleRestY === 'number'
                      ? footRestForStepOver.leftAnkleRestY * scaleYForSo
                      : fbAnk;
                  const rAnkY =
                    typeof footRestForStepOver?.rightAnkleRestY === 'number'
                      ? footRestForStepOver.rightAnkleRestY * scaleYForSo
                      : fbAnk;
                  entry.group.updateMatrixWorld(true);
                  const leftIkLenSo = measureWorldLimbChainLength(
                    soResolver,
                    FULL_BODY_LIMB_CHAINS.leftFoot,
                    Math.max(0.2, effLegForSo - lAnkY)
                  );
                  const rightIkLenSo = measureWorldLimbChainLength(
                    soResolver,
                    FULL_BODY_LIMB_CHAINS.rightFoot,
                    Math.max(0.2, effLegForSo - rAnkY)
                  );
                  const pwIkLegLen = Math.min(leftIkLenSo, rightIkLenSo);
                  let halfWSo = THREE.MathUtils.clamp(effLegForSo * 0.13, 0.06, 0.16);
                  const lUpSo = resolveCharacterBoneNode(entry, 'leftUpperLeg');
                  const rUpSo = resolveCharacterBoneNode(entry, 'rightUpperLeg');
                  if (lUpSo && rUpSo) {
                    const pL = new THREE.Vector3();
                    const pR = new THREE.Vector3();
                    lUpSo.getWorldPosition(pL);
                    rUpSo.getWorldPosition(pR);
                    const sp = Math.hypot(pL.x - pR.x, pL.z - pR.z);
                    if (sp > 0.06 && sp < effLegForSo * 0.8) {
                      halfWSo = THREE.MathUtils.clamp(sp * 0.52, 0.055, 0.22);
                    }
                  }
                  const priorStepOverBeforeWalk = fullChainForStepOver
                    .filter((s) => {
                      if (
                        s.id === activeStepMeta.id ||
                        s.id === prevWalkForStepOver.id ||
                        s.slot !== 'idle'
                      ) {
                        return false;
                      }
                      const isSo =
                        s.label === 'Step Over Obstacle' ||
                        typeof s.actionSettings?.stepOverHeight === 'number';
                      if (!isSo) return false;
                      const ps = s.startTime ?? 0;
                      const pe = ps + Math.max(0.01, s.durationNorm ?? 0);
                      return ps < pwStart && pe >= pwStart - 0.025;
                    })
                    .sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0];
                  const priorSoKey = priorStepOverBeforeWalk
                    ? `${item.id}|${priorStepOverBeforeWalk.id ?? 'stepover'}|${(
                        priorStepOverBeforeWalk.startTime ?? 0
                      ).toFixed(4)}`
                    : '';
                  const priorSoLead = priorStepOverBeforeWalk
                    ? refs.stepOverLeadSides.get(priorSoKey)?.side ??
                      priorStepOverBeforeWalk.actionSettings?.stepOverLeadSide
                    : undefined;
                  const pwParityOffset: 0 | 1 = priorSoLead === 'left' ? 1 : 0;

                  if (hasExplicitHorizontalKeyframeMotionInSpan(item, pwStart, pwEnd)) {
                    const prevWalkRes = evaluatePathWalkFootLockTargets({
                      elapsedSec: pwSeamSec,
                      clipTotalSec: pwTotalSec,
                      stepDurationSec: pwStepDur,
                      legLengthMeters: pwIkLegLen,
                      leftAnkleRestY: lAnkY,
                      rightAnkleRestY: rAnkY,
                      halfStanceW: halfWSo,
                      reverse: pwRev,
                      swayScale: pwGait.sway,
                      kneeLiftScale: pwGait.kneeLift,
                      stepParityOffset: pwParityOffset,
                      samplePathAtElapsedSec: (tSec) => {
                        const tN = THREE.MathUtils.clamp(
                          pwStart + tSec / Math.max(0.1, evalDuration),
                          pwStart,
                          pwEnd
                        );
                        const tr = evaluateLayeredItemTransform(item, tN, evalDuration);
                        const gY =
                          cur.sceneState.worldImported && cur.currentLevel
                            ? sampleStoryWorldGroundY(
                                cur.currentLevel,
                                tr.position[0],
                                tr.position[2]
                              )
                            : 0;
                        return {
                          xz: [tr.position[0], tr.position[2]],
                          yawRad: THREE.MathUtils.degToRad(tr.rotationDeg[1]),
                          groundY: gY,
                        };
                      },
                    });
                    // Always continue with the walk's live swinging foot as Step-Over lead (matches plannedLeadSide
                    // on normal stride-fit plans, and prevents a 1-frame bent-to-straight knee snap when clips overlap
                    // or rig speed/stride tuning shifts parity!).
                    seamWalkLeadSide = prevWalkRes.swingFoot === 'leftFoot' ? 'left' : 'right';
                    leadEntryWorldPos = prevWalkRes.swing.worldPos;
                    leadEntryAnklePitchDeg = prevWalkRes.swing.anklePitchDeg;
                    trailEntryWorldPos = prevWalkRes.stance.worldPos;
                    entryWalkHip = {
                      x: prevWalkRes.hipWorldPos[0],
                      z: prevWalkRes.hipWorldPos[2],
                      upperLegY: prevWalkRes.hipWorldPos[1],
                    };
                  } else if (prevWalkForStepOver.autoTravel !== false) {
                    const seamYawRad = THREE.MathUtils.degToRad(startTr.rotationDeg[1]);
                    const autoWalkRes = evaluateWalkFootLockTargets({
                      elapsedSec: pwSeamSec,
                      stepDurationSec: pwStepDur,
                      stepLengthMeters: pwMetrics.metersPerStep,
                      legLengthMeters: pwIkLegLen,
                      groundY: startGroundY,
                      leftAnkleRestY: lAnkY,
                      rightAnkleRestY: rAnkY,
                      yawRad: seamYawRad,
                      reverse: pwRev,
                      swayScale: pwGait.sway,
                      kneeLiftScale: pwGait.kneeLift,
                    });
                    const fwdX = Math.sin(seamYawRad);
                    const fwdZ = Math.cos(seamYawRad);
                    const lftX = Math.cos(seamYawRad);
                    const lftZ = -Math.sin(seamYawRad);
                    const originX = startTr.position[0] - fwdX * autoWalkRes.hipS;
                    const originZ = startTr.position[2] - fwdZ * autoWalkRes.hipS;
                    const stanceSign = autoWalkRes.stanceFoot === 'leftFoot' ? 1 : -1;
                    const swingSign = -stanceSign;
                    seamWalkLeadSide = autoWalkRes.swingFoot === 'leftFoot' ? 'left' : 'right';
                    leadEntryWorldPos = [
                      originX + fwdX * autoWalkRes.swing.s + lftX * swingSign * halfWSo,
                      autoWalkRes.swing.y,
                      originZ + fwdZ * autoWalkRes.swing.s + lftZ * swingSign * halfWSo,
                    ];
                    leadEntryAnklePitchDeg = autoWalkRes.swing.anklePitchDeg;
                    trailEntryWorldPos = [
                      originX + fwdX * autoWalkRes.stance.s + lftX * stanceSign * halfWSo,
                      autoWalkRes.stance.y,
                      originZ + fwdZ * autoWalkRes.stance.s + lftZ * stanceSign * halfWSo,
                    ];
                    entryWalkHip = {
                      x: originX + fwdX * autoWalkRes.hipS + lftX * autoWalkRes.hipLat,
                      z: originZ + fwdZ * autoWalkRes.hipS + lftZ * autoWalkRes.hipLat,
                      upperLegY: startGroundY + autoWalkRes.hipHeightAboveGround,
                    };
                  }
                }

                let cachedLead = refs.stepOverLeadSides.get(leadKey);
                if (seamWalkLeadSide) {
                  if (!cachedLead || cachedLead.side !== seamWalkLeadSide || !cachedLead.lockedFromEntry) {
                    cachedLead = { side: seamWalkLeadSide, lockedFromEntry: true };
                    refs.stepOverLeadSides.set(leadKey, cachedLead);
                  }
                } else if (plannedLeadSide === 'left' || plannedLeadSide === 'right') {
                  if (!cachedLead || cachedLead.side !== plannedLeadSide || !cachedLead.lockedFromEntry) {
                    cachedLead = { side: plannedLeadSide, lockedFromEntry: true };
                    refs.stepOverLeadSides.set(leadKey, cachedLead);
                  }
                } else if (!cachedLead || (!cachedLead.lockedFromEntry && spanProgress <= 0.15)) {
                  const lFootNode = resolveCharacterBoneNode(entry, 'leftFoot');
                  const rFootNode = resolveCharacterBoneNode(entry, 'rightFoot');
                  let crossDx = plantTr.position[0] - startTr.position[0];
                  let crossDz = plantTr.position[2] - startTr.position[2];
                  if (Math.hypot(crossDx, crossDz) < 0.08) {
                    crossDx = endTr.position[0] - startTr.position[0];
                    crossDz = endTr.position[2] - startTr.position[2];
                  }
                  if (Math.hypot(crossDx, crossDz) < 0.08) {
                    const startYaw = THREE.MathUtils.degToRad(startTr.rotationDeg[1]);
                    crossDx = Math.sin(startYaw);
                    crossDz = Math.cos(startYaw);
                  }
                  let pickedSide: 'left' | 'right' = 'left';
                  if (soHipsNode && lFootNode && rFootNode) {
                    entry.group.updateMatrixWorld(true);
                    const hipW = new THREE.Vector3();
                    const lFootW = new THREE.Vector3();
                    const rFootW = new THREE.Vector3();
                    soHipsNode.getWorldPosition(hipW);
                    lFootNode.getWorldPosition(lFootW);
                    rFootNode.getWorldPosition(rFootW);
                    pickedSide = chooseStepOverLeadSide({
                      leftFootXZ: [lFootW.x, lFootW.z],
                      rightFootXZ: [rFootW.x, rFootW.z],
                      hipXZ: [hipW.x, hipW.z],
                      dirXZ: [crossDx, crossDz],
                    });
                  }
                  cachedLead = { side: pickedSide, lockedFromEntry: spanProgress <= 0.15 };
                  refs.stepOverLeadSides.set(leadKey, cachedLead);
                }

                applyStepOverStanceFootLock({
                  resolver: soResolver,
                  groundY: charGroundY,
                  legLengthMeters: measuredLegForSo,
                  spanProgress,
                  startWorldPos: new THREE.Vector3(
                    startTr.position[0],
                    startGroundY,
                    startTr.position[2]
                  ),
                  startYawRad: THREE.MathUtils.degToRad(startTr.rotationDeg[1]),
                  plantWorldPos: new THREE.Vector3(
                    plantTr.position[0],
                    plantGroundY,
                    plantTr.position[2]
                  ),
                  plantYawRad: THREE.MathUtils.degToRad(plantTr.rotationDeg[1]),
                  endWorldPos: new THREE.Vector3(
                    endTr.position[0],
                    endGroundY,
                    endTr.position[2]
                  ),
                  obstacle: activeStepMeta.actionSettings?.stepOverObstacle,
                  fallbackStepOverHeight: activeStepMeta.actionSettings?.stepOverHeight,
                  leadSide: cachedLead.side,
                  chainExitLocked: stepOverChainExitLocked,
                  leadEntryWorldPos,
                  leadEntryAnklePitchDeg,
                  trailEntryWorldPos,
                  entryWalkHip,
                  footRestMetrics: footRestForStepOver,
                });
              } else if (isGroundedWalkActive && activeStepMeta) {
                const rigSettings = rig?.getRigSettings?.();
                const measuredLegLen = inst.getMeasuredLegLengthMeters?.() ?? 0.78;
                const scaleY = Math.max(0.25, item.scale[1] || 1);
                const effLegWorld = measuredLegLen * scaleY;
                const stepPreset = rig?.resolveMotionPresetForPlayback(
                  activeStepMeta.presetId,
                  activeStepMeta.slot
                ) ?? null;
                const isReversed = Boolean(
                  activeStepMeta.reverse || stepPreset?.calibration?.reverse
                );
                const gait = normalizeWalkGait(
                  activeStepMeta.walkGait ?? stepPreset?.calibration?.walkGait
                );
                const metrics = computeFootLockedStepMetrics({
                  slot: activeStepMeta.slot,
                  speed: activeStepMeta.speed || 1,
                  stepLengthScale: gait.stepLength,
                  legLengthMeters: effLegWorld,
                  motionStrength: rigSettings?.motionStrength ?? 1.0,
                  slotSpeedMultiplier: rigSettings?.slotTuning?.walk?.speedMultiplier,
                  slotStrideLength: rigSettings?.slotTuning?.walk?.strideLength,
                });
                const stepDurSec = Math.PI / Math.max(0.5, metrics.freqRadPerSec);
                const rawClipElapsedSec = Math.max(0, (evalPlayhead - walkSpanStart) * evalDuration);
                const clipTotalSec = Math.max(0.05, walkSpanDur * evalDuration);
                const maxPlaySec =
                  !activeStepMeta.loop && activeStepMeta.sourceDurationSec && activeStepMeta.sourceDurationSec > 0.05
                    ? Math.max(
                        0,
                        (activeStepMeta.sourceDurationSec - (activeStepMeta.trimStartSec ?? 0)) /
                          Math.max(0.2, activeStepMeta.speed || 1)
                      )
                    : clipTotalSec;
                const clipElapsedSec = Math.min(rawClipElapsedSec, maxPlaySec);

                // Keep foot lock 100% engaged across walk <-> stepOver / walk <-> walk boundaries (no pre-obstacle unlock slide!)
                const fullChainForWalk = (item.motionChain ?? []).filter(
                  (s) => !s.bodyMask || s.bodyMask === 'fullBody'
                );
                const isStepOverNeighbor = (s: (typeof fullChainForWalk)[number]) =>
                  s.slot === 'idle' &&
                  (s.label === 'Step Over Obstacle' ||
                    typeof s.actionSettings?.stepOverHeight === 'number');
                const prevStepOver = fullChainForWalk
                  .filter((s) => {
                    if (s.id === activeStepMeta.id || !isStepOverNeighbor(s)) return false;
                    const ps = s.startTime ?? 0;
                    const pe = ps + Math.max(0.01, s.durationNorm ?? 0);
                    return ps < walkSpanStart && pe >= walkSpanStart - 0.025;
                  })
                  .sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0];
                const isWalkChainedPrev =
                  Boolean(prevStepOver) ||
                  fullChainForWalk.some((s) => {
                    if (s.id === activeStepMeta.id || s.slot !== 'walk') return false;
                    const ps = s.startTime ?? 0;
                    const pe = ps + Math.max(0.01, s.durationNorm ?? 0);
                    return ps < walkSpanStart && pe >= walkSpanStart - 0.025;
                  });
                const isWalkChainedNext = fullChainForWalk.some((s) => {
                  if (s.id === activeStepMeta.id) return false;
                  if (s.slot !== 'walk' && !isStepOverNeighbor(s)) return false;
                  const ns = s.startTime ?? 0;
                  const ne = ns + Math.max(0.01, s.durationNorm ?? 0);
                  return ns <= walkSpanEnd + 0.025 && ne > walkSpanStart;
                });

                const bIn = Math.min(0.22, Math.max(0.06, activeStepMeta.blendIn ?? 0.16), clipTotalSec * 0.3);
                const bOut = Math.min(0.24, Math.max(0.08, activeStepMeta.blendOut ?? 0.2), clipTotalSec * 0.3);
                const rawEdgeIn = isWalkChainedPrev
                  ? 1
                  : bIn > 0.01
                  ? THREE.MathUtils.clamp(rawClipElapsedSec / bIn, 0, 1)
                  : 1;
                const rawEdgeOut = isWalkChainedNext
                  ? 1
                  : bOut > 0.01
                  ? THREE.MathUtils.clamp((clipTotalSec - rawClipElapsedSec) / bOut, 0, 1)
                  : 1;
                const walkEdgeWeight = Math.min(
                  rawEdgeIn * rawEdgeIn * (3 - 2 * rawEdgeIn),
                  rawEdgeOut * rawEdgeOut * (3 - 2 * rawEdgeOut)
                );
                const footRest = rig?.getFootRestMetrics?.() ?? null;

                if (hasKeyframedWalkMotion) {
                  // Path-aware zero-slide foot-locking for Action Chain & keyframed walks (straight or curved!)
                  const prevSoLeadKey = prevStepOver
                    ? `${item.id}|${prevStepOver.id ?? 'stepover'}|${(
                        prevStepOver.startTime ?? 0
                      ).toFixed(4)}`
                    : '';
                  const resolvedPrevSoLead = prevStepOver
                    ? refs.stepOverLeadSides.get(prevSoLeadKey)?.side ??
                      prevStepOver.actionSettings?.stepOverLeadSide
                    : undefined;
                  const stepParityOffset: 0 | 1 = resolvedPrevSoLead === 'left' ? 1 : 0;

                  // Seamless Step-Over -> Continuing Walk handoff: inherit exact exit footprints so rear foot lifts from leadLandS!
                  let initialStanceFootWorldPos: [number, number, number] | undefined;
                  let initialSwingFootWorldPos: [number, number, number] | undefined;
                  if (prevStepOver && clipElapsedSec <= stepDurSec * 1.6) {
                    const psoStart = prevStepOver.startTime ?? 0;
                    const psoDur = Math.max(0.01, prevStepOver.durationNorm ?? 0.2);
                    const psoPlant = Math.min(1, psoStart + psoDur * 0.54);
                    const psoEnd = Math.min(1, psoStart + psoDur);
                    const psoU = THREE.MathUtils.clamp((walkSpanStart - psoStart) / psoDur, 0, 1);
                    const psoStartTr = evaluateLayeredItemTransform(item, psoStart, evalDuration);
                    const psoPlantTr = evaluateLayeredItemTransform(item, psoPlant, evalDuration);
                    const psoEndTr = evaluateLayeredItemTransform(item, psoEnd, evalDuration);
                    const psoStartGY =
                      cur.sceneState.worldImported && cur.currentLevel
                        ? sampleStoryWorldGroundY(
                            cur.currentLevel,
                            psoStartTr.position[0],
                            psoStartTr.position[2]
                          )
                        : 0;
                    const psoPlantGY =
                      cur.sceneState.worldImported && cur.currentLevel
                        ? sampleStoryWorldGroundY(
                            cur.currentLevel,
                            psoPlantTr.position[0],
                            psoPlantTr.position[2]
                          )
                        : 0;
                    const psoEndGY =
                      cur.sceneState.worldImported && cur.currentLevel
                        ? sampleStoryWorldGroundY(
                            cur.currentLevel,
                            psoEndTr.position[0],
                            psoEndTr.position[2]
                          )
                        : 0;
                    const fbAnkW = THREE.MathUtils.clamp(effLegWorld * 0.1, 0.03, 0.13);
                    const lAnkW =
                      typeof footRest?.leftAnkleRestY === 'number'
                        ? footRest.leftAnkleRestY * scaleY
                        : fbAnkW;
                    const rAnkW =
                      typeof footRest?.rightAnkleRestY === 'number'
                        ? footRest.rightAnkleRestY * scaleY
                        : fbAnkW;
                    const avgAnkW = (lAnkW + rAnkW) * 0.5;
                    const psoObs = prevStepOver.actionSettings?.stepOverObstacle ?? {
                      centerXZ: [
                        (psoStartTr.position[0] + psoPlantTr.position[0]) * 0.5,
                        (psoStartTr.position[2] + psoPlantTr.position[2]) * 0.5,
                      ] as [number, number],
                      topY:
                        psoStartGY +
                        Math.max(0.14, prevStepOver.actionSettings?.stepOverHeight ?? 0.35),
                      halfDepth: 0.22,
                    };
                    const psoExitTargets = evaluateStepOverFootTargets({
                      u: psoU,
                      obstacle: psoObs,
                      startXZ: [psoStartTr.position[0], psoStartTr.position[2]],
                      plantXZ: [psoPlantTr.position[0], psoPlantTr.position[2]],
                      endXZ: [psoEndTr.position[0], psoEndTr.position[2]],
                      startGroundY: psoStartGY,
                      plantGroundY: psoPlantGY,
                      endGroundY: psoEndGY,
                      ankleRestY: avgAnkW,
                      legLengthMeters: effLegWorld,
                      fallbackYawRad: THREE.MathUtils.degToRad(psoStartTr.rotationDeg[1]),
                      chainExitLocked: true,
                    });
                    let halfWW = THREE.MathUtils.clamp(effLegWorld * 0.13, 0.06, 0.16);
                    const lUpW = resolveCharacterBoneNode(entry, 'leftUpperLeg');
                    const rUpW = resolveCharacterBoneNode(entry, 'rightUpperLeg');
                    if (lUpW && rUpW) {
                      const pL = new THREE.Vector3();
                      const pR = new THREE.Vector3();
                      lUpW.getWorldPosition(pL);
                      rUpW.getWorldPosition(pR);
                      const sp = Math.hypot(pL.x - pR.x, pL.z - pR.z);
                      if (sp > 0.06 && sp < effLegWorld * 0.8) {
                        halfWW = THREE.MathUtils.clamp(sp * 0.52, 0.055, 0.22);
                      }
                    }
                    const [dX, dZ] = psoExitTargets.dirXZ;
                    const [lX, lZ] = psoExitTargets.rightXZ;
                    const pathLatC =
                      (psoStartTr.position[0] - psoObs.centerXZ[0]) * lX +
                      (psoStartTr.position[2] - psoObs.centerXZ[1]) * lZ;
                    const prevLeadIsLeft = resolvedPrevSoLead === 'left';
                    const trailSign = prevLeadIsLeft ? -1 : 1; // trail = new stance foot at k=0
                    const leadSign = -trailSign; // lead = new swing foot at k=0
                    const trailLat = pathLatC + trailSign * halfWW;
                    const leadLat = pathLatC + leadSign * halfWW;
                    const trailAnkY = trailSign > 0 ? lAnkW : rAnkW;
                    const leadAnkY = leadSign > 0 ? lAnkW : rAnkW;
                    initialStanceFootWorldPos = [
                      psoObs.centerXZ[0] + dX * psoExitTargets.trail.s + lX * trailLat,
                      psoExitTargets.trail.y - avgAnkW + trailAnkY,
                      psoObs.centerXZ[1] + dZ * psoExitTargets.trail.s + lZ * trailLat,
                    ];
                    initialSwingFootWorldPos = [
                      psoObs.centerXZ[0] + dX * psoExitTargets.lead.s + lX * leadLat,
                      psoExitTargets.lead.y - avgAnkW + leadAnkY,
                      psoObs.centerXZ[1] + dZ * psoExitTargets.lead.s + lZ * leadLat,
                    ];
                  }

                  applyPathWalkFootLock({
                    resolver: {
                      resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                      applyAdditiveCharAngles: rig
                        ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                        : undefined,
                      charRoot: entry.group,
                    },
                    elapsedSec: clipElapsedSec,
                    clipTotalSec,
                    stepDurationSec: stepDurSec,
                    legLengthMeters: measuredLegLen,
                    reverse: isReversed,
                    swayScale: gait.sway,
                    kneeLiftScale: gait.kneeLift,
                    blendWeight: walkEdgeWeight,
                    stepParityOffset,
                    initialStanceFootWorldPos,
                    initialSwingFootWorldPos,
                    footRestMetrics: footRest,
                    samplePathAtElapsedSec: (tSec) => {
                      const tNorm = THREE.MathUtils.clamp(
                        walkSpanStart + tSec / Math.max(0.1, evalDuration),
                        walkSpanStart,
                        walkSpanEnd
                      );
                      const tr = evaluateLayeredItemTransform(item, tNorm, evalDuration);
                      const gY =
                        cur.sceneState.worldImported && cur.currentLevel
                          ? sampleStoryWorldGroundY(
                              cur.currentLevel,
                              tr.position[0],
                              tr.position[2]
                            )
                          : 0;
                      return {
                        xz: [tr.position[0], tr.position[2]],
                        yawRad: THREE.MathUtils.degToRad(tr.rotationDeg[1]),
                        groundY: gY,
                      };
                    },
                  });
                } else {
                  const resolvePresetFn = (
                    presetId: string | null | undefined,
                    slot: Parameters<NonNullable<typeof rig>['resolveMotionPresetForPlayback']>[1]
                  ) => rig?.resolveMotionPresetForPlayback(presetId, slot) ?? null;
                  const evalStartTr = evaluateLayeredItemTransform(item, walkSpanStart, evalDuration);
                  const [startTravelX, startTravelZ] = computeAutoTravelOffsetAtTime({
                    item,
                    timeNorm: walkSpanStart,
                    durationSec: evalDuration,
                    legLengthMeters: measuredLegLen,
                    evaluateYawDegAtTime: (tNorm) => {
                      const baseYaw = evaluateLayeredItemTransform(item, tNorm, evalDuration).rotationDeg[1];
                      const carry = computeMotionChainYawCarryDeg(item, tNorm, evalDuration, resolvePresetFn).carryYawDeg;
                      const seam = computeMotionChainSeamAlignment(item, tNorm, evalDuration, resolvePresetFn).seamYawDeg;
                      return baseYaw + carry + seam;
                    },
                    motionStrength: rigSettings?.motionStrength ?? 1.0,
                    slotTuningBySlot: rigSettings?.slotTuning
                      ? { walk: rigSettings.slotTuning.walk, run: rigSettings.slotTuning.run }
                      : undefined,
                    isStepReversed: (s) =>
                      Boolean(s.reverse || resolvePresetFn(s.presetId, s.slot)?.calibration?.reverse),
                  });
                  const startYawDeg =
                    evalStartTr.rotationDeg[1] +
                    computeMotionChainYawCarryDeg(item, walkSpanStart, evalDuration, resolvePresetFn).carryYawDeg +
                    computeMotionChainSeamAlignment(item, walkSpanStart, evalDuration, resolvePresetFn).seamYawDeg;
                  const walkYawRad = entry.group.rotation.y;
                  const curYawDeg = THREE.MathUtils.radToDeg(walkYawRad);
                  const isStraightWalk = Math.abs(normalizeSignedDeg(curYawDeg - startYawDeg)) <= 4;
                  const straightOriginXZ: [number, number] = [
                    evalStartTr.position[0] + startTravelX,
                    evalStartTr.position[2] + startTravelZ,
                  ];
                  const targetsProbe = evaluateWalkFootLockTargets({
                    elapsedSec: clipElapsedSec,
                    stepDurationSec: stepDurSec,
                    stepLengthMeters: metrics.metersPerStep,
                    legLengthMeters: effLegWorld,
                    groundY: charGroundY,
                    leftAnkleRestY: (footRest?.leftAnkleRestY ?? 0.08) * scaleY,
                    rightAnkleRestY: (footRest?.rightAnkleRestY ?? 0.08) * scaleY,
                    yawRad: walkYawRad,
                    reverse: isReversed,
                    swayScale: gait.sway,
                    kneeLiftScale: gait.kneeLift,
                    blendWeight: walkEdgeWeight,
                  });
                  const walkOriginXZ: [number, number] = isStraightWalk
                    ? straightOriginXZ
                    : [
                        entry.group.position.x - targetsProbe.dirXZ[0] * targetsProbe.hipS,
                        entry.group.position.z - targetsProbe.dirXZ[1] * targetsProbe.hipS,
                      ];
                  if (isStraightWalk && isLocomotionSlot(activeStepMeta.slot)) {
                    const lockedWx = straightOriginXZ[0] + targetsProbe.dirXZ[0] * targetsProbe.hipS;
                    const lockedWz = straightOriginXZ[1] + targetsProbe.dirXZ[1] * targetsProbe.hipS;
                    const smoothOut = rawEdgeOut * rawEdgeOut * (3 - 2 * rawEdgeOut);
                    const wx = THREE.MathUtils.lerp(entry.group.position.x, lockedWx, smoothOut);
                    const wz = THREE.MathUtils.lerp(entry.group.position.z, lockedWz, smoothOut);
                    const wy = resolvePlantedWorldY({
                      worldImported: Boolean(cur.sceneState.worldImported),
                      level: cur.currentLevel,
                      baseX: evalStartTr.position[0],
                      baseY: evalStartTr.position[1],
                      baseZ: evalStartTr.position[2],
                      worldX: wx,
                      worldZ: wz,
                      keepFeetPlanted: item.keepFeetPlanted !== false,
                    });
                    entry.group.position.set(wx, wy, wz);
                    entry.group.updateMatrixWorld(true);
                  }
                  const liveWalkGroundY =
                    cur.sceneState.worldImported && cur.currentLevel
                      ? sampleStoryWorldGroundY(
                          cur.currentLevel,
                          entry.group.position.x,
                          entry.group.position.z
                        )
                      : 0;
                  applyGroundedWalkFootLock({
                    resolver: {
                      resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                      applyAdditiveCharAngles: rig
                        ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                        : undefined,
                      charRoot: entry.group,
                    },
                    originWorldXZ: walkOriginXZ,
                    yawRad: walkYawRad,
                    groundY: liveWalkGroundY,
                    elapsedSec: clipElapsedSec,
                    stepDurationSec: stepDurSec,
                    stepLengthMeters: metrics.metersPerStep,
                    legLengthMeters: measuredLegLen,
                    reverse: isReversed,
                    swayScale: gait.sway,
                    kneeLiftScale: gait.kneeLift,
                    blendWeight: walkEdgeWeight,
                    footRestMetrics: footRest,
                  });
                }
              } else if (
                !activeShot &&
                !hasFootPin &&
                item.keepFeetPlanted !== false &&
                evalMotion.outgoingBase?.slot === 'walk' &&
                evalMotion.outgoingBase.blendAlpha < 0.99 &&
                !(refs.gizmoDragging && cur.selectedIds[0] === item.id)
              ) {
                // Universal seamless Walk -> Any-Clip transition: smoothly release the outgoing walk's
                // foot lock over the exact crossfade window instead of snapping on frame 0!
                const outWeight = THREE.MathUtils.clamp(
                  1 - evalMotion.outgoingBase.blendAlpha,
                  0,
                  1
                );
                const fullChainOut = (item.motionChain ?? []).filter(
                  (s) => !s.bodyMask || s.bodyMask === 'fullBody'
                );
                const outWalkStep = fullChainOut
                  .filter(
                    (s) =>
                      s.slot === 'walk' &&
                      (s.startTime ?? 0) < evalPlayhead &&
                      (s.startTime ?? 0) + Math.max(0.01, s.durationNorm ?? 0) >=
                        evalPlayhead - 0.35
                  )
                  .sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0];
                if (outWalkStep && outWeight > 0.02) {
                  const owStart = outWalkStep.startTime ?? 0;
                  const owDur = Math.max(0.01, outWalkStep.durationNorm ?? 0.2);
                  const owEnd = Math.min(1, owStart + owDur);
                  if (hasExplicitHorizontalKeyframeMotionInSpan(item, owStart, owEnd)) {
                    const rigSettingsOut = rig?.getRigSettings?.();
                    const measuredLegOut = inst.getMeasuredLegLengthMeters?.() ?? 0.78;
                    const scaleYOut = Math.max(0.25, item.scale[1] || 1);
                    const owPreset =
                      rig?.resolveMotionPresetForPlayback(
                        outWalkStep.presetId,
                        outWalkStep.slot
                      ) ?? null;
                    const owRev = Boolean(outWalkStep.reverse || owPreset?.calibration?.reverse);
                    const owGait = normalizeWalkGait(
                      outWalkStep.walkGait ?? owPreset?.calibration?.walkGait
                    );
                    const owMetrics = computeFootLockedStepMetrics({
                      slot: outWalkStep.slot,
                      speed: outWalkStep.speed || 1,
                      stepLengthScale: owGait.stepLength,
                      legLengthMeters: measuredLegOut * scaleYOut,
                      motionStrength: rigSettingsOut?.motionStrength ?? 1.0,
                      slotSpeedMultiplier: rigSettingsOut?.slotTuning?.walk?.speedMultiplier,
                      slotStrideLength: rigSettingsOut?.slotTuning?.walk?.strideLength,
                    });
                    const owStepDur = Math.PI / Math.max(0.5, owMetrics.freqRadPerSec);
                    const owTotalSec = Math.max(0.05, owDur * evalDuration);
                    const owElapsedSec = THREE.MathUtils.clamp(
                      (evalPlayhead - owStart) * evalDuration,
                      0,
                      owTotalSec
                    );
                    applyPathWalkFootLock({
                      resolver: {
                        resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                        applyAdditiveCharAngles: rig
                          ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                          : undefined,
                        charRoot: entry.group,
                      },
                      elapsedSec: owElapsedSec,
                      clipTotalSec: owTotalSec,
                      stepDurationSec: owStepDur,
                      legLengthMeters: measuredLegOut,
                      reverse: owRev,
                      swayScale: owGait.sway,
                      kneeLiftScale: owGait.kneeLift,
                      blendWeight: outWeight,
                      footRestMetrics: rig?.getFootRestMetrics?.() ?? null,
                      samplePathAtElapsedSec: (tSec) => {
                        const tN = THREE.MathUtils.clamp(
                          owStart + tSec / Math.max(0.1, evalDuration),
                          owStart,
                          owEnd
                        );
                        const tr = evaluateLayeredItemTransform(item, tN, evalDuration);
                        const gY =
                          cur.sceneState.worldImported && cur.currentLevel
                            ? sampleStoryWorldGroundY(
                                cur.currentLevel,
                                tr.position[0],
                                tr.position[2]
                              )
                            : 0;
                        return {
                          xz: [tr.position[0], tr.position[2]],
                          yawRad: THREE.MathUtils.degToRad(tr.rotationDeg[1]),
                          groundY: gY,
                        };
                      },
                    });
                  }
                }
              }

              // Live Anatomical Body Self-Collision & Solid Prop Seat/Limb Contact
              const bodyCol = normalizeBodyCollision(item.bodyCollision);
              const wantBodyColPreview =
                cur.selectedIds[0] === item.id &&
                !cur.isPreviewMode &&
                !isOffline &&
                Boolean(bodyCol.showColliders);
              if (bodyCol.enabled || wantBodyColPreview) {
                const propCols =
                  bodyCol.enabled && bodyCol.propCollision
                    ? collectActivePropColliders(cur.sceneState.items)
                    : [];
                const colRes = applyLiveCharacterBodyCollision({
                  resolver: {
                    resolveBone: (role) => resolveCharacterBoneNode(entry, role),
                    applyAdditiveCharAngles: rig
                      ? (role, angles) => rig.applyCharSpaceAdditiveBoneAngles(role, angles)
                      : undefined,
                    charRoot: entry.group,
                  },
                  settings: bodyCol,
                  propColliders: propCols,
                  poleTwistMap: poseAssist?.poleTwistDeg,
                  autoClavicle: poseAssist?.autoClavicle !== false,
                  keepFeetPlanted: item.keepFeetPlanted !== false,
                  groundY: charGroundY,
                  isDraggingLimb: draggedPinForChar,
                });
                if (wantBodyColPreview) {
                  updateCharacterCapsuleVisuals(refs.bodyCollisionVisuals, colRes.capsules);
                  updatePropColliderVisual(refs.bodyCollisionVisuals, null);
                  refs.bodyCollisionVisuals.root.visible = true;
                }
              }

              // Update 3D viewport guides for the primary selected character
              if (
                cur.selectedIds[0] === item.id &&
                !cur.isPreviewMode &&
                !isOffline
              ) {
                const vis = refs.poseAssistVisuals;
                vis.root.visible = true;
                const allPins: StoryLimbPinId[] = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'];
                for (const pid of allPins) {
                  const found = fbResult.activePinWorldPositions.find((p) => p.pinId === pid);
                  const marker = vis.pinMarkers[pid];
                  if (found) {
                    marker.position.copy(found.pos);
                    marker.visible = true;
                  } else {
                    marker.visible = false;
                  }
                }
                const showCom = Boolean(poseAssist?.showBalanceDot);
                if (showCom && fbResult.comFloorWorld && fbResult.supportCenterWorld) {
                  vis.comGroup.position.copy(fbResult.comFloorWorld);
                  const comHex = fbResult.isBalanced ? '#2BB673' : '#F59E0B';
                  vis.comDotMat.color.set(comHex);
                  vis.comRingMat.color.set(comHex);
                  vis.comGroup.visible = true;
                  vis.comTetherPosAttr.setXYZ(
                    0,
                    fbResult.supportCenterWorld.x,
                    fbResult.supportCenterWorld.y,
                    fbResult.supportCenterWorld.z
                  );
                  vis.comTetherPosAttr.setXYZ(
                    1,
                    fbResult.comFloorWorld.x,
                    fbResult.comFloorWorld.y,
                    fbResult.comFloorWorld.z
                  );
                  vis.comTetherPosAttr.needsUpdate = true;
                  vis.comTetherLine.visible = true;
                } else {
                  vis.comGroup.visible = false;
                  vis.comTetherLine.visible = false;
                }

                // 3D Motion Arc curve across keyframes
                if (poseAssist?.motionArc && item.keyframes.length >= 2) {
                  updateMotionArcFromKeyframes(vis, item.keyframes, 0.92);
                } else {
                  vis.motionArcLine.visible = false;
                }

                // 3D Ghost Onion-Skin silhouettes (previous + next keyframe around playhead).
                // In Puppet Mode 'drag' setting, ghosts stay invisible at rest and fade in while dragging.
                const marionetteOnionActive =
                  cur.marionetteMode &&
                  (cur.marionetteOnionMode === 'always' ||
                    (cur.marionetteOnionMode === 'drag' && marionetteDotDragActive));
                const showOnionGhosts = Boolean(poseAssist?.onionSkin || marionetteOnionActive);
                if (showOnionGhosts && item.keyframes.length >= 2) {
                  const sortedKfs = [...item.keyframes].sort((a, b) => a.time - b.time);
                  let prevKf: (typeof sortedKfs)[number] | null = null;
                  let nextKf: (typeof sortedKfs)[number] | null = null;
                  for (const kf of sortedKfs) {
                    if (kf.time < evalPlayhead - 0.004) prevKf = kf;
                    else if (kf.time > evalPlayhead + 0.004 && !nextKf) nextKf = kf;
                  }
                  if (prevKf) {
                    updateGhostSilhouetteFromKeyframe(vis.prevGhostPosAttr, prevKf);
                    vis.prevGhostLine.visible = true;
                  } else {
                    vis.prevGhostLine.visible = false;
                  }
                  if (nextKf) {
                    updateGhostSilhouetteFromKeyframe(vis.nextGhostPosAttr, nextKf);
                    vis.nextGhostLine.visible = true;
                  } else {
                    vis.nextGhostLine.visible = false;
                  }
                } else {
                  vis.prevGhostLine.visible = false;
                  vis.nextGhostLine.visible = false;
                }
              }
            }

            // Apply character/keyframed finger grips, splay, and anatomical wrist bend & rotation
            // after clip crossfades, masked overlays, puppet posing, and full-body IK passes.
            if (!activeMixPreview && !activeAnimPreview && allowHandGrips) {
              const activeHandPoses = evalMotion.handPoses ?? item.handPoses ?? null;
              if (activeHandPoses && (activeHandPoses.left || activeHandPoses.right)) {
                rig?.setHandTestOverride(activeHandPoses);
                rig?.applyLiveHandGripOverride(evalMotion.slot);
              }
              const applyWristFallback = (
                side: 'left' | 'right',
                bendDeg: number,
                rotDeg: number,
                tiltDeg = 0
              ) => {
                if (rig) {
                  rig.applyAdditiveAnatomicalWristPose(side, bendDeg, rotDeg, tiltDeg);
                  return;
                }
                const handNode = resolveCharacterBoneNode(
                  entry,
                  side === 'left' ? 'leftHand' : 'rightHand'
                );
                if (!handNode) return;
                _localEuler.set(
                  THREE.MathUtils.degToRad(-bendDeg),
                  THREE.MathUtils.degToRad(side === 'left' ? rotDeg : -rotDeg),
                  THREE.MathUtils.degToRad(side === 'left' ? tiltDeg : -tiltDeg),
                  'XYZ'
                );
                _localQuat.setFromEuler(_localEuler);
                handNode.quaternion.multiply(_localQuat);
              };
              if (activeHandPoses?.left) {
                const lBend = activeHandPoses.left.wristBendDeg ?? 0;
                const lRot = activeHandPoses.left.wristRotateDeg ?? 0;
                const lTilt = activeHandPoses.left.wristTiltDeg ?? 0;
                if (Math.abs(lBend) > 0.05 || Math.abs(lRot) > 0.05 || Math.abs(lTilt) > 0.05) {
                  applyWristFallback('left', lBend, lRot, lTilt);
                }
              }
              if (activeHandPoses?.right) {
                const rBend = activeHandPoses.right.wristBendDeg ?? 0;
                const rRot = activeHandPoses.right.wristRotateDeg ?? 0;
                const rTilt = activeHandPoses.right.wristTiltDeg ?? 0;
                if (Math.abs(rBend) > 0.05 || Math.abs(rRot) > 0.05 || Math.abs(rTilt) > 0.05) {
                  applyWristFallback('right', rBend, rRot, rTilt);
                }
              }
            }

            // Apply Face Studio / Expression Head Tilt, Turn & Upright Shift (+ Live Head Puppet)
            const exprHeadOverride =
              cur.sceneState.customExpressionHeadOverrides?.[evalMotion.expressionId];
            const fhp = evalMotion.faceHeadPose ?? item.faceHeadPose;
            let tiltFB = fhp?.tiltFBDeg ?? exprHeadOverride?.tiltFBDeg ?? 0;
            let turnLR = fhp?.turnLRDeg ?? exprHeadOverride?.turnLRDeg ?? 0;
            let tiltLR = fhp?.tiltLRDeg ?? exprHeadOverride?.tiltLRDeg ?? 0;
            const shiftFB = fhp?.shiftFB ?? exprHeadOverride?.shiftFB ?? 0;
            const shiftLR = fhp?.shiftLR ?? exprHeadOverride?.shiftLR ?? 0;

            const hpCfg = cur.headPuppet;
            const hpRt = headPuppetRuntimeRef.current;
            if (hpCfg && item.id === cur.headPuppetCharId) {
              if (hpRt.lastMode === 'record' && hpCfg.mode !== 'record') {
                if (hpRt.recordedCharId && hpRt.recordedFrames.length > 0) {
                  const flushed = [...hpRt.recordedFrames];
                  const flushCharId = hpRt.recordedCharId;
                  hpRt.recordedFrames = [];
                  hpRt.recordedCharId = null;
                  hpRt.lastRecTime = -1;
                  queueMicrotask(() => cur.onCommitHeadPuppetFrames?.(flushCharId, flushed));
                }
              }
              if (hpCfg.mode === 'record' && hpRt.lastMode !== 'record') {
                hpRt.recordedFrames = [];
                hpRt.recordedCharId = item.id;
                hpRt.lastRecTime = -1;
              }
              hpRt.lastMode = hpCfg.mode;

              if (hpCfg.mode !== 'off') {
                const targetTurn = hpCfg.lockTurn ? 0 : hpRt.cursorNx * 48 * hpCfg.range;
                const targetTiltFB = hpCfg.lockTilt ? 0 : hpRt.cursorNy * 32 * hpCfg.range;
                const targetTiltLR = hpCfg.lockTilt ? 0 : -hpRt.cursorNx * 12 * hpCfg.range;
                const dampAlpha = 1 - Math.exp(-dt / Math.max(0.02, hpCfg.smoothing));
                hpRt.curTurnLR += (targetTurn - hpRt.curTurnLR) * dampAlpha;
                hpRt.curTiltFB += (targetTiltFB - hpRt.curTiltFB) * dampAlpha;
                hpRt.curTiltLR += (targetTiltLR - hpRt.curTiltLR) * dampAlpha;

                tiltFB += hpRt.curTiltFB;
                turnLR += hpRt.curTurnLR;
                tiltLR += hpRt.curTiltLR;

                if (hpCfg.mode === 'record' && cur.isPlaying) {
                  const recT = Number(cur.playhead.toFixed(3));
                  const secSinceLast =
                    hpRt.lastRecTime < 0
                      ? 999
                      : Math.abs(recT - hpRt.lastRecTime) * Math.max(1, cur.sceneState.duration);
                  if (secSinceLast >= 0.065) {
                    hpRt.lastRecTime = recT;
                    hpRt.recordedFrames.push({
                      time: recT,
                      faceHeadPose: {
                        tiltFBDeg: Number(hpRt.curTiltFB.toFixed(2)),
                        turnLRDeg: Number(hpRt.curTurnLR.toFixed(2)),
                        tiltLRDeg: Number(hpRt.curTiltLR.toFixed(2)),
                      },
                    });
                  }
                }
              }
            }

            const liveCapHead =
              cur.liveFaceCaptureRef?.current &&
              cur.liveFaceCaptureRef.current.active &&
              cur.liveFaceCaptureRef.current.hasFace &&
              item.id === cur.liveFaceCharId
                ? cur.liveFaceCaptureRef.current.headPose
                : null;
            if (liveCapHead) {
              tiltFB += liveCapHead.tiltFBDeg ?? 0;
              turnLR += liveCapHead.turnLRDeg ?? 0;
              tiltLR += liveCapHead.tiltLRDeg ?? 0;
            }

            // Apply damped human over-the-shoulder upper-torso twist (spine 35% + chest 65%)
            const lfApply = refs.lookFollowStates.get(item.id);
            if (
              !activeAnimPreview &&
              !activeMixPreview &&
              rig &&
              lfApply &&
              (Math.abs(lfApply.torsoYaw) > 0.002 ||
                Math.abs(lfApply.torsoPitch) > 0.002 ||
                Math.abs(lfApply.torsoRoll) > 0.002)
            ) {
              const yawDeg = THREE.MathUtils.radToDeg(lfApply.torsoYaw);
              const pitchDeg = THREE.MathUtils.radToDeg(lfApply.torsoPitch);
              const rollDeg = THREE.MathUtils.radToDeg(lfApply.torsoRoll);
              const spineNode = resolveCharacterBoneNode(entry, 'spine');
              const chestNode = resolveCharacterBoneNode(entry, 'chest');
              if (spineNode && chestNode && spineNode !== chestNode) {
                rig.applyCharSpaceAdditiveBoneAngles('spine', [
                  pitchDeg * 0.35,
                  yawDeg * 0.35,
                  rollDeg * 0.35,
                ]);
                rig.applyCharSpaceAdditiveBoneAngles('chest', [
                  pitchDeg * 0.65,
                  yawDeg * 0.65,
                  rollDeg * 0.65,
                ]);
              } else if (chestNode) {
                rig.applyCharSpaceAdditiveBoneAngles('chest', [pitchDeg, yawDeg, rollDeg]);
              } else if (spineNode) {
                rig.applyCharSpaceAdditiveBoneAngles('spine', [pitchDeg, yawDeg, rollDeg]);
              }
            }

            if (
              Math.abs(tiltFB) > 0.01 ||
              Math.abs(turnLR) > 0.01 ||
              Math.abs(tiltLR) > 0.01
            ) {
              if (rig) {
                rig.applyCharSpaceAdditiveBoneAngles('head', [tiltFB, turnLR, tiltLR]);
              } else {
                const headBone = resolveCharacterBoneNode(entry, 'head');
                if (headBone) {
                  _localEuler.set(
                    THREE.MathUtils.degToRad(tiltFB),
                    THREE.MathUtils.degToRad(turnLR),
                    THREE.MathUtils.degToRad(tiltLR),
                    'XYZ'
                  );
                  _localQuat.setFromEuler(_localEuler);
                  headBone.quaternion.multiply(_localQuat);
                }
              }
            }
            if (Math.abs(shiftFB) > 0.0005 || Math.abs(shiftLR) > 0.0005) {
              const headBone = resolveCharacterBoneNode(entry, 'head');
              if (headBone) {
                if (!entry.restBonePositions.has('head')) {
                  entry.restBonePositions.set('head', headBone.position.clone());
                }
                headBone.position.x += shiftLR;
                headBone.position.z += shiftFB;
              }
            }

            // Automatic procedural leg-lift when stepping over selected Pin Path obstacles
            const charPinPlan = cur.sceneState.pinPathPlans?.[item.id];
            if (
              charPinPlan?.enabled &&
              charPinPlan.stepOverItemIds &&
              charPinPlan.stepOverItemIds.length > 0 &&
              (evalMotion.slot === 'walk' ||
                evalMotion.slot === 'run' ||
                evalMotion.slot === 'sneak')
            ) {
              const charX = entry.group.position.x;
              const charZ = entry.group.position.z;
              let maxProx = 0;
              let obsScale = 1;
              for (const obsId of charPinPlan.stepOverItemIds) {
                const obsEntry = refs.itemGroups.get(obsId);
                if (!obsEntry || !obsEntry.group.visible) continue;
                obsEntry.group.updateMatrixWorld(true);
                _box.setFromObject(obsEntry.group);
                if (_box.isEmpty()) continue;
                const dx = Math.max(_box.min.x - charX, 0, charX - _box.max.x);
                const dz = Math.max(_box.min.z - charZ, 0, charZ - _box.max.z);
                const dist = Math.hypot(dx, dz);
                const radius = 0.55;
                if (dist < radius) {
                  const t = 1 - dist / radius;
                  const prox = t * t * (3 - 2 * t);
                  if (prox > maxProx) {
                    maxProx = prox;
                    const obsH = Math.max(0.1, _box.max.y - _box.min.y);
                    obsScale = THREE.MathUtils.clamp(obsH / 0.35, 0.55, 1.45);
                  }
                }
              }

              if (maxProx > 0.01) {
                const lFootNode = resolveCharacterBoneNode(entry, 'leftFoot');
                const rFootNode = resolveCharacterBoneNode(entry, 'rightFoot');
                let leftWeight = 0.5;
                if (lFootNode && rFootNode) {
                  lFootNode.getWorldPosition(_jointWorldPos);
                  const lY = _jointWorldPos.y;
                  rFootNode.getWorldPosition(_jointWorldPos);
                  const rY = _jointWorldPos.y;
                  leftWeight = THREE.MathUtils.clamp((lY - rY) * 16 + 0.5, 0, 1);
                }
                const rightWeight = 1 - leftWeight;
                const applyLegLift = (side: 'left' | 'right', w: number) => {
                  if (w <= 0.02) return;
                  const strength = maxProx * obsScale * w;
                  const upperRole: RigBoneRole = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
                  const lowerRole: RigBoneRole = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
                  const footRole: RigBoneRole = side === 'left' ? 'leftFoot' : 'rightFoot';
                  const pairs: [RigBoneRole, BonePoseAngles][] = [
                    [upperRole, [-46 * strength, 0, 0]],
                    [lowerRole, [74 * strength, 0, 0]],
                    [footRole, [-24 * strength, 0, 0]],
                  ];
                  for (const [roleKey, angles] of pairs) {
                    if (rig) {
                      rig.applyCharSpaceAdditiveBoneAngles(roleKey, angles);
                    } else {
                      const boneNode = resolveCharacterBoneNode(entry, roleKey);
                      if (boneNode) {
                        _localEuler.set(
                          THREE.MathUtils.degToRad(angles[0]),
                          THREE.MathUtils.degToRad(angles[1]),
                          THREE.MathUtils.degToRad(angles[2]),
                          'XYZ'
                        );
                        _localQuat.setFromEuler(_localEuler);
                        boneNode.quaternion.multiply(_localQuat);
                      }
                    }
                  }
                };
                applyLegLift('left', leftWeight);
                applyLegLift('right', rightWeight);
              }
            }

            // Secondary Follow-Through spring on character head & upper arms
            if (item.secondaryMotion?.enabled) {
              let secSt = refs.secondaryStates.get(item.id);
              if (!secSt) {
                secSt = {
                  prevPos: entry.group.position.clone(),
                  vel: new THREE.Vector3(),
                  springEuler: new THREE.Vector3(),
                  initialized: true,
                };
                refs.secondaryStates.set(item.id, secSt);
              } else {
                const instVx = (entry.group.position.x - secSt.prevPos.x) / Math.max(0.008, dt);
                const instVy = (entry.group.position.y - secSt.prevPos.y) / Math.max(0.008, dt);
                const instVz = (entry.group.position.z - secSt.prevPos.z) / Math.max(0.008, dt);
                secSt.prevPos.copy(entry.group.position);

                const sec = item.secondaryMotion;
                const dragScale = 0.05 + sec.drag * 0.22;
                const targetX = THREE.MathUtils.clamp(-instVz * dragScale + instVy * dragScale * 0.5, -0.32, 0.32);
                const targetZ = THREE.MathUtils.clamp(instVx * dragScale, -0.32, 0.32);
                const stiffness = 24 + sec.bounciness * 55;
                const dampCoeff = 3 + sec.damping * 14;

                secSt.vel.x += ((targetX - secSt.springEuler.x) * stiffness - secSt.vel.x * dampCoeff) * dt;
                secSt.vel.z += ((targetZ - secSt.springEuler.z) * stiffness - secSt.vel.z * dampCoeff) * dt;
                secSt.springEuler.x = THREE.MathUtils.clamp(secSt.springEuler.x + secSt.vel.x * dt, -0.32, 0.32);
                secSt.springEuler.z = THREE.MathUtils.clamp(secSt.springEuler.z + secSt.vel.z * dt, -0.32, 0.32);

                const headNode = resolveCharacterBoneNode(entry, 'head');
                const lArm = resolveCharacterBoneNode(entry, 'leftUpperArm');
                const rArm = resolveCharacterBoneNode(entry, 'rightUpperArm');
                if (headNode) {
                  headNode.rotation.x += secSt.springEuler.x * 0.65;
                  headNode.rotation.z += secSt.springEuler.z * 0.65;
                }
                if (lArm) {
                  lArm.rotation.x += secSt.springEuler.x * 0.9;
                  lArm.rotation.z += secSt.springEuler.z * 0.55;
                }
                if (rArm) {
                  rArm.rotation.x += secSt.springEuler.x * 0.9;
                  rArm.rotation.z += secSt.springEuler.z * 0.55;
                }
              }
            }

            // Living-Life subtle breathing (works even during holdPose / static idle)
            if (life.enabled && life.breathing) {
              const breathTime = cur.isPlaying ? showTimeSec : now * 0.001;
              inst.applyBreathing?.(breathTime, evalMotion.holdPose ? 0.95 : 0.65);
            }

            // Prevent foot sliding/sinking on embedded clips when standing and feet-planted is enabled,
            // unless the user intentionally lifted the character via Torso/Hips offset or Character Root Y.
            const rootGroundY =
              cur.sceneState.worldImported && cur.currentLevel
                ? sampleStoryWorldGroundY(
                    cur.currentLevel,
                    entry.group.position.x,
                    entry.group.position.z
                  )
                : 0;
            const liftedUpByUser =
              rawHipDropY > 0.01 || entry.group.position.y > rootGroundY + 0.02;
            if (
              item.keepFeetPlanted !== false &&
              inst.activeDriver === 'clip' &&
              !_nonSittingBaseSlots.has(evalMotion.slot) &&
              item.poseAssist?.physicsMode !== 'ragdoll' &&
              !liftedUpByUser
            ) {
              inst.enforceFootPlanting?.();
            }

            // Independent Left & Right Foot Ground IK + Slope Posture on hilly World terrain
            const terrainAwareOn =
              cur.sceneState.stageSense?.terrainAwarenessEnabled !== false;
            if (
              terrainAwareOn &&
              cur.sceneState.worldImported &&
              cur.currentLevel &&
              item.keepFeetPlanted !== false &&
              !_nonSittingBaseSlots.has(evalMotion.slot) &&
              evalMotion.slot !== 'jump' &&
              item.poseAssist?.physicsMode !== 'ragdoll' &&
              !liftedUpByUser
            ) {
              entry.group.updateMatrixWorld(true);
              const lFootNode = resolveCharacterBoneNode(entry, 'leftFoot');
              const rFootNode = resolveCharacterBoneNode(entry, 'rightFoot');
              if (lFootNode && rFootNode) {
                lFootNode.getWorldPosition(_footLWorld);
                rFootNode.getWorldPosition(_footRWorld);
                _charForward.set(0, 0, 1).applyQuaternion(entry.group.quaternion);
                _charForward.y = 0;
                if (_charForward.lengthSq() < 1e-5) _charForward.set(0, 0, 1);
                else _charForward.normalize();

                const cx = entry.group.position.x;
                const cz = entry.group.position.z;
                const lGroundY = sampleStoryWorldGroundY(
                  cur.currentLevel,
                  _footLWorld.x,
                  _footLWorld.z,
                  entry.group.position.y
                );
                const rGroundY = sampleStoryWorldGroundY(
                  cur.currentLevel,
                  _footRWorld.x,
                  _footRWorld.z,
                  entry.group.position.y
                );
                const aheadY = sampleStoryWorldGroundY(
                  cur.currentLevel,
                  cx + _charForward.x * 0.45,
                  cz + _charForward.z * 0.45,
                  entry.group.position.y
                );
                const behindY = sampleStoryWorldGroundY(
                  cur.currentLevel,
                  cx - _charForward.x * 0.45,
                  cz - _charForward.z * 0.45,
                  entry.group.position.y
                );

                const ikTarget = computeTerrainFootIkPose({
                  rootGroundY,
                  leftFootGroundY: lGroundY,
                  rightFootGroundY: rGroundY,
                  aheadGroundY: aheadY,
                  behindGroundY: behindY,
                  legLength: 0.86 * (item.scale?.[1] ?? 1),
                });

                let ikState = refs.terrainFootIkStates.get(item.id);
                if (!ikState) {
                  ikState = {
                    pelvisDropY: ikTarget.pelvisDropY,
                    lUpperRx: ikTarget.leftUpperLegDeg[0],
                    lLowerRx: ikTarget.leftLowerLegDeg[0],
                    lFootRx: ikTarget.leftFootDeg[0],
                    rUpperRx: ikTarget.rightUpperLegDeg[0],
                    rLowerRx: ikTarget.rightLowerLegDeg[0],
                    rFootRx: ikTarget.rightFootDeg[0],
                    torsoPitchDeg: ikTarget.torsoPitchDeg,
                  };
                  refs.terrainFootIkStates.set(item.id, ikState);
                } else {
                  const dampRate = isOffline ? 60 : 12;
                  ikState.pelvisDropY = THREE.MathUtils.damp(
                    ikState.pelvisDropY,
                    ikTarget.pelvisDropY,
                    dampRate,
                    dt
                  );
                  ikState.lUpperRx = THREE.MathUtils.damp(
                    ikState.lUpperRx,
                    ikTarget.leftUpperLegDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.lLowerRx = THREE.MathUtils.damp(
                    ikState.lLowerRx,
                    ikTarget.leftLowerLegDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.lFootRx = THREE.MathUtils.damp(
                    ikState.lFootRx,
                    ikTarget.leftFootDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.rUpperRx = THREE.MathUtils.damp(
                    ikState.rUpperRx,
                    ikTarget.rightUpperLegDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.rLowerRx = THREE.MathUtils.damp(
                    ikState.rLowerRx,
                    ikTarget.rightLowerLegDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.rFootRx = THREE.MathUtils.damp(
                    ikState.rFootRx,
                    ikTarget.rightFootDeg[0],
                    dampRate,
                    dt
                  );
                  ikState.torsoPitchDeg = THREE.MathUtils.damp(
                    ikState.torsoPitchDeg,
                    ikTarget.torsoPitchDeg,
                    dampRate,
                    dt
                  );
                }

                if (
                  Math.abs(ikState.pelvisDropY) > 0.002 ||
                  Math.abs(ikState.lLowerRx) > 0.4 ||
                  Math.abs(ikState.rLowerRx) > 0.4 ||
                  Math.abs(ikState.torsoPitchDeg) > 0.4
                ) {
                  entry.group.position.y += ikState.pelvisDropY;
                  const ikPairs: [RigBoneRole, BonePoseAngles][] = [
                    ['leftUpperLeg', [ikState.lUpperRx, 0, 0]],
                    ['leftLowerLeg', [ikState.lLowerRx, 0, 0]],
                    ['leftFoot', [ikState.lFootRx, 0, 0]],
                    ['rightUpperLeg', [ikState.rUpperRx, 0, 0]],
                    ['rightLowerLeg', [ikState.rLowerRx, 0, 0]],
                    ['rightFoot', [ikState.rFootRx, 0, 0]],
                    ['spine', [ikState.torsoPitchDeg * 0.55, 0, 0]],
                    ['chest', [ikState.torsoPitchDeg * 0.45, 0, 0]],
                  ];
                  for (let k = 0; k < ikPairs.length; k++) {
                    const [roleKey, ang] = ikPairs[k];
                    if (Math.abs(ang[0]) < 0.25) continue;
                    if (rig) {
                      rig.applyCharSpaceAdditiveBoneAngles(roleKey, ang);
                    } else {
                      const bn = resolveCharacterBoneNode(entry, roleKey);
                      if (bn) {
                        _terrainIkEuler.set(THREE.MathUtils.degToRad(ang[0]), 0, 0, 'XYZ');
                        _terrainIkQuat.setFromEuler(_terrainIkEuler);
                        bn.quaternion.multiply(_terrainIkQuat);
                      }
                    }
                  }
                }
              }
            }
          }
        }

        // Hide pose assist 3D guides when preview mode is active or no character is selected
        const selPrimaryItem = cur.selectedIds[0]
          ? cur.sceneState.items.find((i) => i.id === cur.selectedIds[0])
          : undefined;
        if (
          cur.isPreviewMode ||
          isOffline ||
          !selPrimaryItem ||
          selPrimaryItem.kind !== 'character'
        ) {
          refs.poseAssistVisuals.root.visible = false;
        }

        // Sync floating 3D joint dots: bold interactive dots in Live Poser (Marionette) mode,
        // or very faint selectable joint dots in Controller Posing mode when Joint Dots are enabled.
        if (
          (cur.marionetteMode || cur.showControllerDots) &&
          !cur.isPreviewMode &&
          !isOffline &&
          !cur.isPlaying &&
          !cur.springBoneDrawMode &&
          !cur.shaftDrawState &&
          selPrimaryItem &&
          selPrimaryItem.kind === 'character'
        ) {
          const selCharEntry = refs.itemGroups.get(selPrimaryItem.id);
          if (selCharEntry && selCharEntry.kind === 'character' && selCharEntry.group.visible) {
            selCharEntry.group.updateMatrixWorld(true);
            const activeTrailPart: StoryPuppetPartId =
              (marionetteDotDragActive ? dotDragState?.partDef.id : null) ??
              marionetteHoveredPart ??
              cur.selectedPuppetPart ??
              'hips';
            syncMarionetteOverlayRig({
              rig: refs.marionetteOverlay,
              visible: true,
              camera: liveViewCam,
              resolveBoneWorldPos: (role, out) => {
                if (role === 'leftHand' || role === 'rightHand') {
                  return resolvePalmForEntry(selCharEntry, role === 'leftHand' ? 'left' : 'right', out);
                }
                if (role === 'head') {
                  return resolveHeadCenterForEntry(selCharEntry, out);
                }
                const boneNode = resolvePuppetPartBoneNode(selCharEntry, role, true);
                if (!boneNode) return false;
                boneNode.getWorldPosition(out);
                return true;
              },
              hoveredPart: marionetteHoveredPart,
              selectedPart: cur.selectedPuppetPart ?? null,
              draggingPart: marionetteDotDragActive ? (dotDragState?.partDef.id ?? null) : null,
              pinnedLimbs: selPrimaryItem.poseAssist?.pins ?? {},
              visualStyle: cur.marionetteMode ? 'livePoser' : 'controllerFaint',
            });
            updateMarionetteJointTrail(
              refs.marionetteOverlay,
              selPrimaryItem.keyframes,
              activeTrailPart,
              Boolean(cur.marionetteMode && cur.marionetteShowTrail)
            );
            // Sync Live Poser Smart Snap magnetic target halo & optional Facial Pin adjust overlay
            if (!cur.marionetteMode) {
              refs.marionetteOverlay.facialPinsGroup.visible = false;
              syncSmartSnapPreview(refs.marionetteOverlay, null);
            } else {
              const ssCfg = normalizeSmartSnapSettings(selPrimaryItem.poseAssist?.smartSnap);
              const effBodyMapFrame = resolveEffectiveBodyMapForEntry(selPrimaryItem, selCharEntry);
              if (ssCfg.enabled && cur.smartSnapPinAdjustActive) {
                selCharEntry.group.getWorldQuaternion(_ssCharQuat);
                selCharEntry.group.getWorldScale(_ssScale);
                _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
                _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
                _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
                const pinScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
                syncFacialPinOverlay({
                  rig: refs.marionetteOverlay,
                  visible: true,
                  camera: liveViewCam,
                  resolveBoneWorldPos: (role, out) => {
                    if (role === 'head') {
                      return resolveHeadCenterForEntry(selCharEntry, out);
                    }
                    const bn = resolvePuppetPartBoneNode(selCharEntry, role, true);
                    if (!bn) return false;
                    bn.getWorldPosition(out);
                    return true;
                  },
                  resolvePalmWorldPos: (side, out) => resolvePalmForEntry(selCharEntry, side, out),
                  charForwardWorld: _ssFwd,
                  charRightWorld: _ssRight,
                  charUpWorld: _ssUp,
                  charScale: pinScale,
                  anchorOffsets: effBodyMapFrame.anchorOffsets,
                  anchorNormals: effBodyMapFrame.anchorNormals,
                  bridgedAnchorIds: effBodyMapFrame.bridgedIds,
                  selectedAnchor:
                    ssCfg.targetAnchor && ssCfg.targetAnchor !== 'auto' ? ssCfg.targetAnchor : null,
                  hoveredAnchor: facialPinHoveredAnchor,
                  draggingAnchor: facialPinDragState?.anchorId ?? null,
                  mirrorPaired: Boolean(cur.smartSnapPinMirrorPaired ?? true),
                  showGhostPalmPreview: Boolean(cur.smartSnapPinPalmPreview ?? true),
                  visibleZone: cur.smartSnapPinZone ?? 'headFace',
                });
              } else {
                refs.marionetteOverlay.facialPinsGroup.visible = false;
              }

              if (smartSnapDragPreview && marionetteDotDragActive) {
                syncSmartSnapPreview(refs.marionetteOverlay, smartSnapDragPreview);
              } else if (cur.smartSnapPinAdjustActive) {
                // Keep the separate target bullseye hidden while adjusting Body Map pins
                syncSmartSnapPreview(refs.marionetteOverlay, null);
              } else if (
                ssCfg.enabled &&
                ssCfg.showTargetGuide !== false &&
                ssCfg.targetAnchor &&
                ssCfg.targetAnchor !== 'auto' &&
                ssCfg.targetAnchor !== 'propSurface'
              ) {
                selCharEntry.group.getWorldQuaternion(_ssCharQuat);
                selCharEntry.group.getWorldScale(_ssScale);
                _ssFwd.set(0, 0, 1).applyQuaternion(_ssCharQuat).normalize();
                _ssRight.set(1, 0, 0).applyQuaternion(_ssCharQuat).normalize();
                _ssUp.set(0, 1, 0).applyQuaternion(_ssCharQuat).normalize();
                const avgScale = Math.max(0.25, (_ssScale.x + _ssScale.y + _ssScale.z) / 3);
                const ok = resolveContactAnchorWorld(
                  ssCfg.targetAnchor,
                  (role, out) => {
                    if (role === 'head') {
                      return resolveHeadCenterForEntry(selCharEntry, out);
                    }
                    const bn = resolvePuppetPartBoneNode(selCharEntry, role, true);
                    if (!bn) return false;
                    bn.getWorldPosition(out);
                    return true;
                  },
                  _ssFwd,
                  _ssRight,
                  _ssUp,
                  avgScale,
                  _ssGuidePos,
                  _ssGuideNorm,
                  (side, out) => resolvePalmForEntry(selCharEntry, side, out),
                  effBodyMapFrame.anchorOffsets,
                  effBodyMapFrame.anchorNormals
                );
                if (ok) {
                  const def = CONTACT_ANCHOR_BY_ID[ssCfg.targetAnchor];
                  // If the user saved a custom join for this anchor, show the guide ring right on their saved spot
                  const customForGuide =
                    ssCfg.customJoins?.[
                      getCustomJoinKey(
                        ssCfg.targetAnchor,
                        def?.side === 'left' ? 'leftHand' : 'rightHand'
                      )
                    ] ??
                    ssCfg.customJoins?.[getCustomJoinKey(ssCfg.targetAnchor, 'rightHand')] ??
                    ssCfg.customJoins?.[getCustomJoinKey(ssCfg.targetAnchor, 'leftHand')] ??
                    ssCfg.customJoins?.[getCustomJoinKey(ssCfg.targetAnchor, 'rightFoot')] ??
                    ssCfg.customJoins?.[getCustomJoinKey(ssCfg.targetAnchor, 'leftFoot')];
                  if (customForGuide) {
                    resolveCustomJoinWorldTarget(
                      _ssGuidePos,
                      customForGuide,
                      _ssRight,
                      _ssUp,
                      _ssFwd,
                      avgScale,
                      _ssGuidePos
                    );
                  }
                  syncSmartSnapPreview(refs.marionetteOverlay, {
                    visible: true,
                    position: _ssGuidePos,
                    normal: _ssGuideNorm,
                    proximity: 0,
                    active: false,
                    tetherFrom: null,
                    colorHex: customForGuide
                      ? '#34D399'
                      : def
                      ? SMART_SNAP_GROUP_COLORS[def.group]
                      : '#5EC8F2',
                  });
                } else {
                  syncSmartSnapPreview(refs.marionetteOverlay, null);
                }
              } else {
                syncSmartSnapPreview(refs.marionetteOverlay, null);
              }
            }
          } else {
            refs.marionetteOverlay.facialPinsGroup.visible = false;
            syncSmartSnapPreview(refs.marionetteOverlay, null);
            refs.marionetteOverlay.root.visible = false;
          }
        } else {
          refs.marionetteOverlay.facialPinsGroup.visible = false;
          syncSmartSnapPreview(refs.marionetteOverlay, null);
          refs.marionetteOverlay.root.visible = false;
        }

        // Sync 3D Body / Prop Collider Preview Visibility (always hidden in Preview & Offline Renders)
        if (cur.isPreviewMode || isOffline || !selPrimaryItem) {
          refs.bodyCollisionVisuals.root.visible = false;
          updateCharacterCapsuleVisuals(refs.bodyCollisionVisuals, null);
          updatePropColliderVisual(refs.bodyCollisionVisuals, null);
        } else if (selPrimaryItem.kind === 'object') {
          updateCharacterCapsuleVisuals(refs.bodyCollisionVisuals, null);
          const pc = normalizePropCollider(selPrimaryItem.propCollider);
          const pEntry = refs.itemGroups.get(selPrimaryItem.id);
          if (pc.showCollider && pEntry && pEntry.group.visible) {
            const bounds = getEntryLocalCollisionBounds(pEntry);
            resolvePropColliderWorld(
              selPrimaryItem.id,
              pEntry.group,
              bounds.center,
              bounds.size,
              pc,
              singlePropPreviewScratch
            );
            updatePropColliderVisual(refs.bodyCollisionVisuals, singlePropPreviewScratch);
            refs.bodyCollisionVisuals.root.visible = true;
          } else {
            updatePropColliderVisual(refs.bodyCollisionVisuals, null);
            refs.bodyCollisionVisuals.root.visible = false;
          }
        } else if (selPrimaryItem.kind === 'character') {
          updatePropColliderVisual(refs.bodyCollisionVisuals, null);
          if (!selPrimaryItem.bodyCollision?.showColliders) {
            updateCharacterCapsuleVisuals(refs.bodyCollisionVisuals, null);
            refs.bodyCollisionVisuals.root.visible = false;
          }
        } else {
          refs.bodyCollisionVisuals.root.visible = false;
          updateCharacterCapsuleVisuals(refs.bodyCollisionVisuals, null);
          updatePropColliderVisual(refs.bodyCollisionVisuals, null);
        }

        // Pass 2: Parented Props ("Attach To" Bone/Joint or Character Root — supports timeline-keyed Attach & Detach!)
        for (const item of cur.sceneState.items) {
          if (item.kind === 'audio') continue;
          const attachState = evaluateItemAttachmentAtTime(item, evalPlayhead);
          if (!attachState.parentItemId) continue;
          const entry = refs.itemGroups.get(item.id);
          const parentEntry = refs.itemGroups.get(attachState.parentItemId);
          if (!entry || !parentEntry || !entry.group.visible) continue;

          parentEntry.group.updateMatrixWorld(true);
          const jointSpec = STORY_ATTACH_JOINTS.find((j) => j.id === attachState.attachJoint);
          const targetNode = jointSpec?.role
            ? resolvePuppetPartBoneNode(parentEntry, jointSpec.role, true) ?? parentEntry.group
            : parentEntry.group;

          targetNode.getWorldPosition(_jointWorldPos);
          targetNode.getWorldQuaternion(_jointWorldQuat);

          if (!refs.gizmoDragging || cur.selectedIds[0] !== item.id) {
            const evalPropTr = evaluateLayeredItemTransform(
              item,
              evalPlayhead,
              evalDuration
            );
            const usePos = attachState.localPosition ?? evalPropTr.position;
            const useRot = attachState.localRotationDeg ?? evalPropTr.rotationDeg;
            const useScale = attachState.scale ?? evalPropTr.scale;

            _localPos.set(usePos[0], usePos[1], usePos[2]);
            _localPos.applyQuaternion(_jointWorldQuat);
            entry.group.position.copy(_jointWorldPos).add(_localPos);

            _localEuler.set(
              THREE.MathUtils.degToRad(useRot[0]),
              THREE.MathUtils.degToRad(useRot[1]),
              THREE.MathUtils.degToRad(useRot[2])
            );
            if (item.secondaryMotion?.enabled) {
              let secSt = refs.secondaryStates.get(item.id);
              if (!secSt) {
                secSt = {
                  prevPos: entry.group.position.clone(),
                  vel: new THREE.Vector3(),
                  springEuler: new THREE.Vector3(),
                  initialized: true,
                };
                refs.secondaryStates.set(item.id, secSt);
              } else {
                const vx = (entry.group.position.x - secSt.prevPos.x) / Math.max(0.008, dt);
                const vz = (entry.group.position.z - secSt.prevPos.z) / Math.max(0.008, dt);
                secSt.prevPos.copy(entry.group.position);
                const sec = item.secondaryMotion;
                const dScale = 0.08 + sec.drag * 0.25;
                const tx = THREE.MathUtils.clamp(-vz * dScale, -0.4, 0.4);
                const tz = THREE.MathUtils.clamp(vx * dScale, -0.4, 0.4);
                const stiff = 22 + sec.bounciness * 55;
                const damp = 3 + sec.damping * 14;
                secSt.vel.x += ((tx - secSt.springEuler.x) * stiff - secSt.vel.x * damp) * dt;
                secSt.vel.z += ((tz - secSt.springEuler.z) * stiff - secSt.vel.z * damp) * dt;
                secSt.springEuler.x = THREE.MathUtils.clamp(secSt.springEuler.x + secSt.vel.x * dt, -0.4, 0.4);
                secSt.springEuler.z = THREE.MathUtils.clamp(secSt.springEuler.z + secSt.vel.z * dt, -0.4, 0.4);
                _localEuler.x += secSt.springEuler.x;
                _localEuler.z += secSt.springEuler.z;
              }
            }
            _localQuat.setFromEuler(_localEuler);
            entry.group.quaternion.copy(_jointWorldQuat).multiply(_localQuat);
            entry.group.scale.set(useScale[0], useScale[1], useScale[2]);
          }
        }

        // Pass 2.5: Live Particle FX & Living Wildlife simulation (after attachments so emitters follow bones/props)
        for (const item of cur.sceneState.items) {
          if (item.kind !== 'fx') continue;
          const entry = refs.itemGroups.get(item.id);
          if (!entry || !entry.fxRuntimes || !entry.group.visible) continue;
          const timing = item.fxTiming;
          const inWindow =
            !timing || timing.mode !== 'window'
              ? true
              : evalPlayhead >= timing.startNorm && evalPlayhead <= timing.endNorm;
          const showBeaconNow =
            !cur.isPreviewMode &&
            !isOffline &&
            item.fxShowBeacon !== false &&
            (cur.selectedIds.includes(item.id) || !cur.isPlaying);
          const layers = item.fxLayers ?? [];
          for (let li = 0; li < layers.length; li++) {
            const layer = layers[li];
            const rt = entry.fxRuntimes.get(layer.id);
            if (!rt) continue;
            rt.setExternalEmitEnabled(inWindow && layer.enabled);
            rt.setShowBeacon(li === 0 && showBeaconNow);
            try {
              rt.update(dt, refs.camera);
            } catch {
              // Gracefully isolate runtime particle error to prevent interrupting scene render loop
            }
          }
        }

        if (!designerActionVisualsUpdated) {
          designerStageVisuals.hideActionVisuals();
        }
        if (!designerGestureVisualsUpdated) {
          designerStageVisuals.hideGestureVisuals();
        }

        // Pass 3: Lightweight Collision Trigger Evaluation
        if (cur.isPlaying || refs.gizmoDragging) {
          for (const item of cur.sceneState.items) {
            const rules = item.collisionRules;
            if (!rules || rules.length === 0) continue;
            const srcEntry = refs.itemGroups.get(item.id);
            if (!srcEntry || !srcEntry.group.visible) continue;

            for (const rule of rules) {
              const tgtEntry = refs.itemGroups.get(rule.targetItemId);
              if (!tgtEntry || !tgtEntry.group.visible) continue;
              const dist = srcEntry.group.position.distanceTo(tgtEntry.group.position);
              if (dist < 0.95) {
                const lastFired = refs.collisionCooldowns.get(rule.id) ?? 0;
                if (now - lastFired > 900) {
                  refs.collisionCooldowns.set(rule.id, now);
                  cur.onCollisionTriggered?.(item.id, rule.id);
                }
              }
            }
          }
        }

        // Update Spring Bone Secondary Physics & X-Ray Viewport Overlay
        const springPlayheadJumped =
          lastSpringEvalPlayhead >= 0 &&
          (evalPlayhead <= 0.001 || Math.abs(evalPlayhead - lastSpringEvalPlayhead) > 0.22);
        lastSpringEvalPlayhead = evalPlayhead;

        if ((cur.springResetNonce ?? 0) !== lastSpringResetNonce || springPlayheadJumped) {
          lastSpringResetNonce = cur.springResetNonce ?? 0;
          springRuntimes.forEach((rt) => rt.resetAll());
        }
        const springSimActive =
          (cur.isPlaying || (useShotCompiled && cur.isPreviewingStoryboardShot)) &&
          !springJointDragState &&
          !springDrawer.isDrawing;
        if (!cur.selectedSpringChainId) {
          springSelectedJointIdx = null;
        } else if (
          typeof cur.selectedSpringJointIndex === 'number' &&
          cur.selectedSpringJointIndex >= 0
        ) {
          springSelectedJointIdx = cur.selectedSpringJointIndex;
        } else if (cur.onSelectSpringBoneJoint) {
          springSelectedJointIdx = null;
        }
        const showSpringOverlay = Boolean(
          !cur.isPreviewMode &&
            !springSimActive &&
            (cur.springBoneDrawMode || Boolean(cur.selectedSpringChainId))
        );
        if (!showSpringOverlay) {
          springHoveredHandle = null;
        }
        const overlayEntries: SpringOverlayChainEntry[] = [];

        for (const rawItem of cur.sceneState.items) {
          if (rawItem.kind !== 'character' || !rawItem.visible) continue;
          const entry = refs.itemGroups.get(rawItem.id);
          if (!entry) continue;
          const chains = rawItem.springBoneChains ?? [];
          let rt = springRuntimes.get(rawItem.id);
          if (chains.length === 0) {
            if (rt) {
              rt.restoreAllMeshes();
              springRuntimes.delete(rawItem.id);
            }
            continue;
          }
          if (!rt) {
            rt = new SpringBoneRuntime();
            springRuntimes.set(rawItem.id, rt);
          }
          rt.step(chains, entry.group, dt, springSimActive, (role) =>
            resolveCharacterBoneNode(entry, role as RigBoneRole)
          );
          if (!showSpringOverlay) continue;
          const itemOwnsSelectedChain = Boolean(
            cur.selectedSpringChainId &&
              chains.some((c) => c.id === cur.selectedSpringChainId)
          );
          const showItemChains = cur.springBoneDrawMode
            ? cur.selectedIds.length === 0 || cur.selectedIds.includes(rawItem.id)
            : itemOwnsSelectedChain;
          if (!showItemChains) continue;
          _springScaleVec.setFromMatrixScale(entry.group.matrixWorld);
          const charAvgScale = Math.max(
            0.1,
            (_springScaleVec.x + _springScaleVec.y + _springScaleVec.z) / 3
          );
          for (const chain of chains) {
            const simWorld = rt.getSimulatedWorldPositions(chain.id);
            if (simWorld && simWorld.length >= 2) {
              const isSelectedChain = cur.selectedSpringChainId === chain.id;
              if (isSelectedChain) {
                springSelectedCharId = rawItem.id;
                if (
                  springSelectedJointIdx !== null &&
                  springSelectedJointIdx >= simWorld.length
                ) {
                  springSelectedJointIdx = simWorld.length - 1;
                }
              }
              const hoveredIdx =
                springHoveredHandle &&
                springHoveredHandle.charId === rawItem.id &&
                springHoveredHandle.chainId === chain.id
                  ? springHoveredHandle.jointIndex
                  : null;
              overlayEntries.push({
                charId: rawItem.id,
                chain,
                worldPositions: simWorld,
                isSelectedChain,
                selectedJointIndex: isSelectedChain ? springSelectedJointIdx : null,
                hoveredJointIndex: hoveredIdx,
                worldScale: charAvgScale,
              });
            }
          }
        }
        springOverlay.syncChains(
          overlayEntries,
          showSpringOverlay,
          showSpringOverlay && !springSimActive
        );

        // Update camera rig gizmos, live character-relative follow tracking, and Look-At framing
        for (const camItem of cur.sceneState.cameras) {
          const camGrp = refs.cameraGroups.get(camItem.id);
          const targetPosVec = _camTargetVec.set(
            camItem.target[0],
            camItem.target[1],
            camItem.target[2]
          );
          let resolvedHeadY: number | null = null;
          let resolvedCharH = 1.75;
          if (camItem.lookAtItemId) {
            const lookEntry = refs.itemGroups.get(camItem.lookAtItemId);
            if (lookEntry) {
              lookEntry.group.updateMatrixWorld(true);
              if (lookEntry.kind === 'character' && camItem.lookAtBone === 'head') {
                const scaleY = Math.max(0.2, Math.abs(lookEntry.group.scale.y || 1));
                const rt = lookEntry.runtime;
                resolvedCharH = rt ? Math.max(0.55, rt.boundsSize.y * scaleY) : 1.75 * scaleY;
                const crownLocalY = rt
                  ? (rt.boundsCenter.y + rt.boundsSize.y * 0.5) * scaleY
                  : 1.75 * scaleY;
                const crownWorldY = lookEntry.group.position.y + crownLocalY;
                // Aim at upper-chest/chin zone (~17% below true crown) using stabilized group XZ so breathing/head-bob never shakes cameras
                const headAndShouldersTargetY = crownWorldY - resolvedCharH * 0.17;
                resolvedHeadY = headAndShouldersTargetY;
                targetPosVec.set(
                  lookEntry.group.position.x,
                  headAndShouldersTargetY,
                  lookEntry.group.position.z
                );
              } else if (lookEntry.kind === 'character' && camItem.lookAtBone === 'chest') {
                targetPosVec.set(
                  lookEntry.group.position.x,
                  lookEntry.group.position.y + (camItem.lookAtOffsetY ?? 1.15),
                  lookEntry.group.position.z
                );
              } else {
                targetPosVec.copy(lookEntry.group.position);
                if (lookEntry.kind === 'character') {
                  targetPosVec.y += camItem.lookAtOffsetY ?? 1.0;
                }
              }
            }
          }

          const liveCamPosVec = _liveCamPosVec.set(
            camItem.position[0],
            camItem.position[1],
            camItem.position[2]
          );
          let hasLiveFollow = false;
          if (camItem.followItemId && camItem.followOffset) {
            const followEntry = refs.itemGroups.get(camItem.followItemId);
            if (followEntry) {
              const yaw = camItem.id.startsWith('cam_ai_') ? 0 : followEntry.group.rotation.y;
              const fwdX = Math.sin(yaw);
              const fwdZ = Math.cos(yaw);
              const rightX = Math.cos(yaw);
              const rightZ = -Math.sin(yaw);
              let [ox, oy, oz] = camItem.followOffset;
              let baseX = followEntry.group.position.x;
              let baseY = followEntry.group.position.y;
              let baseZ = followEntry.group.position.z;
              if (followEntry.kind === 'character' && camItem.lookAtBone === 'head') {
                const scaleY = Math.max(0.2, Math.abs(followEntry.group.scale.y || 1));
                const rt = followEntry.runtime;
                const charH = rt ? Math.max(0.55, rt.boundsSize.y * scaleY) : resolvedCharH;
                if (resolvedHeadY !== null && camItem.followItemId === camItem.lookAtItemId) {
                  baseX = targetPosVec.x;
                  baseY = resolvedHeadY;
                  baseZ = targetPosVec.z;
                } else {
                  const crownLocalY = rt
                    ? (rt.boundsCenter.y + rt.boundsSize.y * 0.5) * scaleY
                    : 1.75 * scaleY;
                  baseY = followEntry.group.position.y + crownLocalY - charH * 0.17;
                }
                // Guarantee AI head-and-shoulders close-ups pull back enough for full head + headroom + shoulders + waving arm
                if (camItem.id.startsWith('cam_ai_')) {
                  const fovRad = THREE.MathUtils.degToRad(camItem.fov || 40);
                  const minHeadroomDist = (charH * 0.78) / Math.max(0.2, 2 * Math.tan(fovRad * 0.5));
                  const horizLen = Math.hypot(ox, oz);
                  if (horizLen > 0.05 && horizLen < minHeadroomDist) {
                    const pullScale = minHeadroomDist / horizLen;
                    ox *= pullScale;
                    oz *= pullScale;
                  }
                }
              }
              liveCamPosVec.set(
                baseX + rightX * ox + fwdX * oz,
                Math.max(0.15, baseY + oy),
                baseZ + rightZ * ox + fwdZ * oz
              );
              hasLiveFollow = true;
            }
          }

          if (camGrp) {
            camGrp.visible =
              !cur.isPreviewMode &&
              cur.sceneState.activeCameraId !== camItem.id &&
              cur.sceneState.showCameraIcons === true &&
              cur.selectedIds.includes(camItem.id) &&
              camItem.visible !== false;
            if (!refs.gizmoDragging || cur.selectedIds[0] !== camItem.id) {
              camGrp.position.copy(liveCamPosVec);
            }
            if (camGrp.position.distanceToSquared(targetPosVec) > 0.0025) {
              camGrp.lookAt(targetPosVec);
            }
          }

          if (cur.sceneState.activeCameraId === camItem.id && !refs.controlsDragging && !isOrthoLive) {
            if (hasLiveFollow && cur.isPlaying) {
              camera.position.copy(liveCamPosVec);
              refs.controls.target.copy(targetPosVec);
            } else if (camItem.lookAtItemId && cur.isPlaying) {
              refs.controls.target.copy(targetPosVec);
            }
          }
        }

        // Keyframed camera timeline glide / cut evaluation (leaves Free Studio Orbit and live Ortho locks untouched)
        if (cur.sceneState.activeCameraId !== 'studio' && !isOrthoLive) {
          if (
            refs.userAdjustedCamOverride &&
            (cur.isPlaying ||
              isOffline ||
              refs.userAdjustedCamOverride.cameraId !== cur.sceneState.activeCameraId ||
              Math.abs(evalPlayhead - refs.userAdjustedCamOverride.playhead) > 0.002)
          ) {
            refs.userAdjustedCamOverride = null;
            if (refs.lastCameraPoseDirty) {
              refs.lastCameraPoseDirty = false;
              cur.onCameraPoseDirtyChange?.(false);
            }
          }

          if (!refs.controlsDragging && !refs.userAdjustedCamOverride) {
            const evalCam = evaluateCameraCueStateAtTime(cur.sceneState, evalPlayhead);
            if (
              evalCam &&
              (evalCam.cameraId === cur.sceneState.activeCameraId || cur.isPlaying || isOffline)
            ) {
              refs.applyingTimelineCam = true;
              const prevPosX = camera.position.x;
              const prevPosY = camera.position.y;
              const prevPosZ = camera.position.z;
              const posChanged =
                Math.abs(prevPosX - evalCam.position[0]) > 0.001 ||
                Math.abs(prevPosY - evalCam.position[1]) > 0.001 ||
                Math.abs(prevPosZ - evalCam.position[2]) > 0.001;
              if (posChanged) {
                camera.position.set(
                  evalCam.position[0],
                  evalCam.position[1],
                  evalCam.position[2]
                );
              }
              const lookLocked = Boolean(evalCam.cameraDef?.lookAtItemId);
              if (!lookLocked) {
                const tgtChanged =
                  Math.abs(refs.controls.target.x - evalCam.target[0]) > 0.001 ||
                  Math.abs(refs.controls.target.y - evalCam.target[1]) > 0.001 ||
                  Math.abs(refs.controls.target.z - evalCam.target[2]) > 0.001;
                if (tgtChanged) {
                  refs.controls.target.set(
                    evalCam.target[0],
                    evalCam.target[1],
                    evalCam.target[2]
                  );
                }
              }
              if (Math.abs(camera.fov - evalCam.fov) > 0.05) {
                camera.fov = evalCam.fov;
                camera.updateProjectionMatrix();
              }
              if (isOffline) {
                camera.updateMatrixWorld();
              } else {
                refs.controls.update();
              }
              refs.applyingTimelineCam = false;
            }
          }
        } else if (refs.userAdjustedCamOverride || refs.lastCameraPoseDirty) {
          refs.userAdjustedCamOverride = null;
          if (refs.lastCameraPoseDirty) {
            refs.lastCameraPoseDirty = false;
            cur.onCameraPoseDirtyChange?.(false);
          }
        }

        // Selection highlight & TransformControls (detaches automatically if locked or preview mode!)
        const primaryId = cur.selectedIds[0];
        const primaryObj =
          (primaryId ? refs.itemGroups.get(primaryId)?.group : undefined) ??
          (primaryId ? refs.lightGroups.get(primaryId)?.group : undefined) ??
          (primaryId ? refs.cameraGroups.get(primaryId) : undefined) ??
          null;

        const selectedShaft = primaryId
          ? (cur.sceneState.lightShafts ?? []).find((s) => s.id === primaryId) ?? null
          : null;

        const isLocked = Boolean(
          primaryId &&
            (cur.sceneState.items.find((i) => i.id === primaryId)?.locked ||
              cur.sceneState.lights.find((l) => l.id === primaryId)?.locked ||
              cur.sceneState.cameras.find((c) => c.id === primaryId)?.locked ||
              selectedShaft?.locked)
        );

        const primaryLightEntry = primaryId ? refs.lightGroups.get(primaryId) : undefined;
        const isMarionetteCharActive = Boolean(
          cur.marionetteMode &&
            !cur.isPreviewMode &&
            !cur.springBoneDrawMode &&
            !cur.shaftDrawState &&
            selPrimaryItem?.kind === 'character' &&
            primaryId === selPrimaryItem.id
        );
        const hidePrimarySelectionBox = Boolean(
          (primaryLightEntry && !primaryLightEntry.fixtureVisuals.visible) ||
            isMarionetteCharActive
        );
        if (!cur.isPreviewMode && primaryObj && primaryObj.visible && !hidePrimarySelectionBox) {
          refs.selectionBox.setFromObject(primaryObj);
          refs.selectionBox.visible = true;
        } else {
          refs.selectionBox.visible = false;
        }

        // Puppet Joint Highlight & Bone Proxy Gizmo Attachment
        let activeBoneNode: THREE.Object3D | null = null;
        let activeCharEntry: { group: THREE.Group; runtime?: StudioActorRuntime } | null = null;
        let activePartDef: (typeof STORY_PUPPET_PARTS)[number] | null = null;
        if (primaryId && cur.selectedPuppetPart && !isMarionetteCharActive) {
          const charEntry = refs.itemGroups.get(primaryId);
          if (charEntry && charEntry.kind === 'character') {
            charEntry.group.updateMatrixWorld(true);
            const partDef = STORY_PUPPET_PARTS.find((p) => p.id === cur.selectedPuppetPart);
            if (partDef) {
              activeBoneNode = resolvePuppetPartBoneNode(charEntry, partDef.role, true);
              activeCharEntry = charEntry;
              activePartDef = partDef;
            }
          }
        }

        if (isMarionetteCharActive) {
          refs.jointIndicator.visible = false;
          if (refs.transformControls.object) {
            refs.transformControls.detach();
          }
        } else if (activeBoneNode && activeCharEntry && activePartDef) {
          if (
            cur.transformTool === 'move' &&
            (activePartDef.id === 'leftHand' || activePartDef.id === 'rightHand')
          ) {
            resolvePalmForEntry(
              activeCharEntry,
              activePartDef.id === 'leftHand' ? 'left' : 'right',
              _jointWorldPos
            );
          } else if (cur.transformTool === 'move' && activePartDef.id === 'head') {
            resolveHeadCenterForEntry(activeCharEntry, _jointWorldPos);
          } else {
            activeBoneNode.getWorldPosition(_jointWorldPos);
          }
          refs.jointIndicator.position.copy(_jointWorldPos);
          refs.jointIndicator.scale.setScalar(1);
          refs.jointIndicator.visible = !cur.isPreviewMode;

          if (!(refs.gizmoDragging && refs.transformControls.object === refs.boneProxy)) {
            activeBoneNode.getWorldQuaternion(_jointWorldQuat);
            refs.boneProxy.position.copy(_jointWorldPos);
            refs.boneProxy.quaternion.copy(_jointWorldQuat);
            refs.boneProxy.scale.setScalar(1);
          }

          if (!cur.isPreviewMode && !isLocked) {
            const desiredMode = cur.transformTool === 'move' ? 'translate' : 'rotate';
            if (refs.transformControls.mode !== desiredMode) {
              refs.transformControls.setMode(desiredMode);
            }
            if (refs.transformControls.object !== refs.boneProxy) {
              refs.transformControls.attach(refs.boneProxy);
            }
          } else {
            if (refs.transformControls.object) {
              refs.transformControls.detach();
            }
          }
        } else if (cur.springBoneDrawMode) {
          refs.jointIndicator.visible = false;
          if (refs.transformControls.object) {
            refs.transformControls.detach();
          }
        } else if (
          !cur.isPreviewMode &&
          !springSimActive &&
          cur.selectedSpringChainId &&
          springSelectedCharId &&
          springSelectedJointIdx !== null &&
          springOverlay.getHandleWorldPosition(
            springSelectedCharId,
            cur.selectedSpringChainId,
            springSelectedJointIdx,
            _jointWorldPos
          )
        ) {
          refs.jointIndicator.visible = false;
          if (!(refs.gizmoDragging && refs.transformControls.object === springJointProxy)) {
            springJointProxy.position.copy(_jointWorldPos);
            const charEntry = refs.itemGroups.get(springSelectedCharId);
            if (charEntry) {
              springJointProxy.quaternion.copy(charEntry.group.quaternion);
            } else {
              springJointProxy.quaternion.identity();
            }
            springJointProxy.scale.setScalar(1);
          }
          if (refs.transformControls.mode !== 'translate') {
            refs.transformControls.setMode('translate');
          }
          if (refs.transformControls.object !== springJointProxy) {
            refs.transformControls.attach(springJointProxy);
          }
        } else if (
          !cur.isPreviewMode &&
          cur.selectedPinTarget &&
          cur.selectedPinTarget !== 'none' &&
          refs.pinRig.root.visible
        ) {
          refs.jointIndicator.visible = false;
          const pinObj =
            cur.selectedPinTarget === 'green' ? refs.pinRig.greenCross : refs.pinRig.redCross;
          const desiredMode = cur.transformTool === 'rotate' ? 'rotate' : 'translate';
          if (refs.transformControls.mode !== desiredMode) {
            refs.transformControls.setMode(desiredMode);
          }
          if (refs.transformControls.object !== pinObj) {
            refs.transformControls.attach(pinObj);
          }
        } else if (
          selectedShaft &&
          !cur.isPreviewMode &&
          !isLocked &&
          !cur.shaftDrawState &&
          cur.transformTool !== 'select'
        ) {
          refs.jointIndicator.visible = false;
          const ep = refs.customShaftRig?.getShaftEndpoints(selectedShaft.id);
          if (ep) {
            _shaftStart.copy(ep.start);
            _shaftEnd.copy(ep.end);
          } else {
            resolveStoryLightShaftEndpoints(
              selectedShaft,
              refs.itemGroups,
              _storySunDir,
              _shaftStart,
              _shaftEnd
            );
          }
          _shaftDir.subVectors(_shaftEnd, _shaftStart);
          const shaftLen = Math.max(0.25, _shaftDir.length());
          _shaftDir.divideScalar(shaftLen);

          const desiredMode = cur.transformTool === 'rotate' ? 'rotate' : 'translate';
          const handleMode = cur.shaftHandleMode ?? 'whole';
          if (!(refs.gizmoDragging && refs.transformControls.object === refs.shaftProxy)) {
            if (desiredMode === 'rotate' || handleMode === 'target') {
              refs.shaftProxy.position.copy(_shaftStart);
            } else if (handleMode === 'source') {
              refs.shaftProxy.position.copy(_shaftEnd);
            } else {
              refs.shaftProxy.position
                .copy(_shaftStart)
                .addScaledVector(_shaftDir, Math.min(shaftLen * 0.5, 2.2));
            }
            refs.shaftProxy.quaternion.setFromUnitVectors(_shaftUpAxis, _shaftDir);
            refs.shaftProxy.scale.setScalar(1);
          }
          if (refs.transformControls.mode !== desiredMode) {
            refs.transformControls.setMode(desiredMode);
          }
          if (refs.transformControls.object !== refs.shaftProxy) {
            refs.transformControls.attach(refs.shaftProxy);
          }
        } else {
          refs.jointIndicator.visible = false;
          if (
            cur.isPreviewMode ||
            cur.transformTool === 'select' ||
            !primaryObj ||
            !primaryObj.visible ||
            isLocked
          ) {
            if (refs.transformControls.object) {
              refs.transformControls.detach();
            }
          } else {
            const isLightOrCam =
              Boolean(primaryId && refs.lightGroups.has(primaryId)) ||
              Boolean(primaryId && refs.cameraGroups.has(primaryId));
            const desiredMode = isLightOrCam
              ? 'translate'
              : cur.transformTool === 'move'
              ? 'translate'
              : cur.transformTool === 'rotate'
              ? 'rotate'
              : 'scale';
            if (refs.transformControls.mode !== desiredMode) {
              refs.transformControls.setMode(desiredMode);
            }
            if (refs.transformControls.object !== primaryObj) {
              refs.transformControls.attach(primaryObj);
            }
          }
        }

        // Contact-Pin & Ground Walk Path Viewport Rig (strictly hidden in Play Show / Preview Mode!)
        const activePinCharId =
          cur.activePinCharId ??
          cur.selectedIds.find((id) => Boolean(cur.sceneState.pinPathPlans?.[id])) ??
          null;
        const activePlan = activePinCharId ? cur.sceneState.pinPathPlans?.[activePinCharId] : undefined;
        const pinCharEntry = activePinCharId ? refs.itemGroups.get(activePinCharId) : undefined;
        const pinCharItem = activePinCharId
          ? cur.sceneState.items.find((i) => i.id === activePinCharId && i.kind === 'character')
          : undefined;

        if (
          !cur.isPreviewMode &&
          activePlan &&
          activePlan.enabled &&
          activePlan.showInViewport &&
          pinCharEntry &&
          pinCharItem &&
          pinCharEntry.group.visible
        ) {
          refs.pinRig.root.visible = true;
          pinCharEntry.group.updateMatrixWorld(true);

          const scaleY = Math.max(0.2, Math.abs(pinCharEntry.group.scale.y || 1));
          const scaleZ = Math.max(0.2, Math.abs(pinCharEntry.group.scale.z || 1));
          const baseHipsY =
            typeof pinCharEntry.standingHipsLocalY === 'number' && pinCharEntry.standingHipsLocalY > 0.15
              ? pinCharEntry.standingHipsLocalY
              : (pinCharEntry.runtime?.boundsSize.y ?? 1.72) * 0.48;
          const pinMetrics: CharacterPinMetrics = {
            standingHipsY: baseHipsY * scaleY,
            standingButtLocal: [0, baseHipsY * scaleY * 0.91, -0.09 * scaleZ],
            sittingButtLocal: [0, Math.max(0.035, baseHipsY * scaleY * 0.145), -0.025 * scaleZ],
            legLengthMeters: pinCharEntry.runtime?.instance.getMeasuredLegLengthMeters?.() ?? 0.78,
            scaleY,
          };

          // Place Green Marker dynamically on the character's butt/hips/feet so user sees it stick & land on the Red Marker
          const evalMotionNow = evaluateLayeredCharacterMotionAndFace(
            pinCharItem,
            cur.playhead,
            cur.sceneState.duration
          );
          const { visualStandingLocal, finalPoseContactLocal } = resolvePinAnchorLocals(
            activePlan,
            pinMetrics
          );
          const isDraggingGreenPin =
            refs.gizmoDragging && refs.transformControls.object === refs.pinRig.greenCross;
          const isDraggingRedPin =
            refs.gizmoDragging && refs.transformControls.object === refs.pinRig.redCross;

          const baseStandingLocal = resolvePinAnchorLocals(
            { ...activePlan, greenLocalOffset: [0, 0, 0] },
            pinMetrics
          ).visualStandingLocal;
          _localPos.set(baseStandingLocal[0], baseStandingLocal[1], baseStandingLocal[2]);
          _localPos.applyQuaternion(pinCharEntry.group.quaternion);
          const baseAnchorWorld = pinCharEntry.group.position.clone().add(_localPos);
          refs.pinRig.greenCross.userData.baseAnchorWorld = baseAnchorWorld;

          if (!isDraggingGreenPin) {
            if (activePlan.anchorPart === 'feet') {
              _localPos.set(
                visualStandingLocal[0],
                visualStandingLocal[1],
                visualStandingLocal[2]
              );
              _localPos.applyQuaternion(pinCharEntry.group.quaternion);
              refs.pinRig.greenCross.position.copy(pinCharEntry.group.position).add(_localPos);
            } else {
              const hipsNode = resolveCharacterBoneNode(pinCharEntry, 'hips');
              if (hipsNode) {
                hipsNode.getWorldPosition(_jointWorldPos);
                const isSeated = evalMotionNow.slot === 'sit';
                const offY = isSeated
                  ? -0.05 * scaleY + activePlan.greenLocalOffset[1] + activePlan.seatHeightFineTune
                  : -0.06 * scaleY + activePlan.greenLocalOffset[1];
                const offZ = (isSeated ? -0.025 : -0.09) * scaleZ + activePlan.greenLocalOffset[2];
                _localPos.set(activePlan.greenLocalOffset[0], offY, offZ);
                _localPos.applyQuaternion(pinCharEntry.group.quaternion);
                refs.pinRig.greenCross.position.copy(_jointWorldPos).add(_localPos);
              } else {
                const fallbackLocal = evalMotionNow.slot === 'sit' ? finalPoseContactLocal : visualStandingLocal;
                _localPos.set(fallbackLocal[0], fallbackLocal[1], fallbackLocal[2]);
                _localPos.applyQuaternion(pinCharEntry.group.quaternion);
                refs.pinRig.greenCross.position.copy(pinCharEntry.group.position).add(_localPos);
              }
            }
            refs.pinRig.greenCross.rotation.set(
              0,
              pinCharEntry.group.rotation.y + THREE.MathUtils.degToRad(activePlan.greenYawOffsetDeg),
              0
            );
          }

          // Place Red Target Marker on log / prop / destination (hidden in Quick Move mode)
          refs.pinRig.redCross.visible = (activePlan.inputMode ?? 'pinPath') !== 'quickMove';
          if (!isDraggingRedPin && refs.pinRig.redCross.visible) {
            refs.pinRig.redCross.position.set(
              activePlan.redTargetPos[0],
              activePlan.redTargetPos[1],
              activePlan.redTargetPos[2]
            );
            refs.pinRig.redCross.rotation.set(
              0,
              THREE.MathUtils.degToRad(activePlan.redTargetYawDeg),
              0
            );
          }

          // Measure optional obstacle prop bounds & rebuild ground walk spline preview when changed
          let targetBounds: TargetPropBounds | null = null;
          if (activePlan.redTargetItemId) {
            const tgtEntry = refs.itemGroups.get(activePlan.redTargetItemId);
            if (tgtEntry) {
              tgtEntry.group.updateMatrixWorld(true);
              _box.setFromObject(tgtEntry.group);
              if (!_box.isEmpty()) {
                _box.getCenter(_boxCenter);
                _box.getSize(_boxSize);
                targetBounds = {
                  min: [_box.min.x, _box.min.y, _box.min.z],
                  max: [_box.max.x, _box.max.y, _box.max.z],
                  center: [_boxCenter.x, _boxCenter.y, _boxCenter.z],
                  size: [_boxSize.x, _boxSize.y, _boxSize.z],
                };
              }
            }
          }

          const stepOverObstacles: TargetPropBounds[] = [];
          for (const obsId of activePlan.stepOverItemIds ?? []) {
            const obsEntry = refs.itemGroups.get(obsId);
            if (!obsEntry || !obsEntry.group.visible) continue;
            obsEntry.group.updateMatrixWorld(true);
            _box.setFromObject(obsEntry.group);
            if (!_box.isEmpty()) {
              _box.getCenter(_boxCenter);
              _box.getSize(_boxSize);
              stepOverObstacles.push({
                min: [_box.min.x, _box.min.y, _box.min.z],
                max: [_box.max.x, _box.max.y, _box.max.z],
                center: [_boxCenter.x, _boxCenter.y, _boxCenter.z],
                size: [_boxSize.x, _boxSize.y, _boxSize.z],
              });
            }
          }

          const obstacleCapabilities: Record<
            string,
            {
              capability?: import('../../types/maker').StoryObjectInteractionCapability;
              capabilityActive?: boolean;
            }
          > = {};
          for (const obsId of activePlan.stepOverItemIds ?? []) {
            const obsItem = cur.sceneState.items.find((i) => i.id === obsId);
            const cap = obsItem?.propSetup?.capability;
            if (cap) {
              obstacleCapabilities[obsId] = {
                capability: cap,
                capabilityActive: obsItem?.propSetup?.capabilityActive,
              };
            }
          }

          const startTransform = evaluateLayeredItemTransform(
            pinCharItem,
            clampNum(activePlan.startTimeNorm, 0, 0.85),
            cur.sceneState.duration
          );
          const pathSig = JSON.stringify([
            startTransform.position,
            startTransform.rotationDeg[1],
            activePlan.inputMode ?? 'pinPath',
            activePlan.quickMoveDistanceMeters ?? 2.2,
            activePlan.quickMoveEndTurnDeg ?? 0,
            activePlan.walkDirection ?? 'forward',
            activePlan.redTargetPos,
            activePlan.redTargetYawDeg,
            activePlan.greenYawOffsetDeg,
            activePlan.greenLocalOffset,
            activePlan.anchorPart,
            activePlan.endAction,
            activePlan.waypoints,
            activePlan.stepOverItemIds ?? [],
            activePlan.obstacleActionMode ?? 'stepOver',
            activePlan.obstacleModeOverrides ?? null,
            activePlan.obstacleLeadFootOverrides ?? null,
            obstacleCapabilities,
            activePlan.obstacleClearance ?? 0.16,
            activePlan.stepOverLiftScale ?? 1.0,
            activePlan.stepOverStrideMargin ?? 0.2,
            activePlan.approachDistance,
            activePlan.backupBeforeSit,
            activePlan.seatHeightFineTune,
            activePlan.locomotionStyle,
            activePlan.speedMultiplier,
            activePlan.throwTargetPos ?? null,
            activePlan.throwDistance ?? 4.5,
            activePlan.throwArcHeightDeg ?? 32,
            activePlan.actionHand ?? 'right',
            activePlan.verticalConnector ?? null,
            targetBounds?.center ?? null,
            stepOverObstacles.map((o) => o.center),
          ]);

          if (refs.pinRig.lastPathSig !== pathSig) {
            refs.pinRig.lastPathSig = pathSig;
            const computed = computePinPathPlanPreview({
              plan: activePlan,
              startPos: startTransform.position,
              startYawDeg: startTransform.rotationDeg[1],
              sceneDurationSec: cur.sceneState.duration,
              metrics: pinMetrics,
              targetBounds,
              stepOverObstacles,
              obstacleCapabilities,
              sampleGroundY: (x, z) =>
                viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, pinCharItem.id) ?? 0,
            });

            refs.pinRig.walkRibbon.geometry.dispose();
            refs.pinRig.walkRibbon.geometry = buildRibbonMeshGeometry(
              computed.walkPathPoints,
              0.06,
              0.032
            );

            refs.pinRig.backupRibbon.geometry.dispose();
            if (computed.backupSegment) {
              refs.pinRig.backupRibbon.visible = true;
              refs.pinRig.backupRibbon.geometry = buildRibbonMeshGeometry(
                [computed.backupSegment.from, computed.backupSegment.to],
                0.048,
                0.038
              );
              refs.pinRig.approachRing.visible = true;
              refs.pinRig.approachRing.position.set(
                computed.approachPos[0],
                computed.approachPos[1] + 0.035,
                computed.approachPos[2]
              );
            } else {
              refs.pinRig.backupRibbon.visible = false;
              refs.pinRig.backupRibbon.geometry = new THREE.BufferGeometry();
              refs.pinRig.approachRing.visible = false;
            }

            // Contextual 3D parabolic throw trajectory preview (ONLY shown when endAction is 'throw')
            refs.pinRig.throwArcLine.geometry.dispose();
            if (
              activePlan.endAction === 'throw' &&
              computed.throwPhysics &&
              computed.throwPhysics.sampledArcPoints.length >= 2
            ) {
              const arcPts = computed.throwPhysics.sampledArcPoints.map(
                (p) => new THREE.Vector3(p[0], p[1], p[2])
              );
              const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
              refs.pinRig.throwArcLine.geometry = arcGeo;
              refs.pinRig.throwArcLine.computeLineDistances();
              refs.pinRig.throwArcLine.visible = true;
              refs.pinRig.throwTargetRing.visible = true;
              const tp = computed.throwPhysics.targetPos;
              refs.pinRig.throwTargetRing.position.set(tp[0], tp[1] + 0.045, tp[2]);
            } else {
              refs.pinRig.throwArcLine.geometry = new THREE.BufferGeometry();
              refs.pinRig.throwArcLine.visible = false;
              refs.pinRig.throwTargetRing.visible = false;
            }

            // Contextual 3D 2-point vertical climb connector preview (ONLY shown when enabled)
            refs.pinRig.verticalClimbLine.geometry.dispose();
            if (computed.verticalPlan && computed.verticalPlan.sampledPathPoints.length >= 2) {
              const vp = computed.verticalPlan;
              const cPts = vp.sampledPathPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
              const cGeo = new THREE.BufferGeometry().setFromPoints(cPts);
              refs.pinRig.verticalClimbLine.geometry = cGeo;
              (refs.pinRig.verticalClimbLine.material as THREE.LineDashedMaterial).color.set(
                vp.colorHex
              );
              refs.pinRig.verticalClimbLine.computeLineDistances();
              refs.pinRig.verticalClimbLine.visible = true;

              (refs.pinRig.climbStartRing.material as THREE.MeshBasicMaterial).color.set(
                vp.colorHex
              );
              (refs.pinRig.climbEndRing.material as THREE.MeshBasicMaterial).color.set(
                vp.mantleEndPoint ? '#38BDF8' : vp.colorHex
              );
              refs.pinRig.climbStartRing.visible = true;
              refs.pinRig.climbStartRing.position.set(
                vp.startPoint[0],
                vp.startPoint[1] + 0.04,
                vp.startPoint[2]
              );
              const endRingPos = vp.mantleEndPoint ?? vp.endPoint;
              refs.pinRig.climbEndRing.visible = true;
              refs.pinRig.climbEndRing.position.set(
                endRingPos[0],
                endRingPos[1] + 0.04,
                endRingPos[2]
              );
            } else {
              refs.pinRig.verticalClimbLine.geometry = new THREE.BufferGeometry();
              refs.pinRig.verticalClimbLine.visible = false;
              refs.pinRig.climbStartRing.visible = false;
              refs.pinRig.climbEndRing.visible = false;
            }

            // Directional chevrons along the ground walk path
            disposeObject3D(refs.pinRig.chevronsGroup);
            refs.pinRig.chevronsGroup.clear();
            const wPts = computed.walkPathPoints;
            if (wPts.length >= 4) {
              const strideStep = Math.max(3, Math.floor(wPts.length / 6));
              const chevMat = new THREE.MeshBasicMaterial({
                color: '#A7F3D0',
                transparent: true,
                opacity: 0.9,
                depthTest: false,
                depthWrite: false,
              });
              for (let ci = strideStep; ci < wPts.length - 1; ci += strideStep) {
                const p0 = wPts[ci - 1];
                const p1 = wPts[ci];
                const dx = p1[0] - p0[0];
                const dz = p1[2] - p0[2];
                if (Math.hypot(dx, dz) < 0.02) continue;
                const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 8), chevMat);
                cone.rotation.x = Math.PI / 2;
                const chevWrap = new THREE.Group();
                chevWrap.position.set(p1[0], p1[1] + 0.055, p1[2]);
                chevWrap.rotation.y = Math.atan2(dx, dz);
                cone.renderOrder = 995;
                chevWrap.add(cone);
                refs.pinRig.chevronsGroup.add(chevWrap);
              }
            }

            // Alternating L/R footprint ticks along step-over approaches + lead-foot crest marker
            const footprintTicks = computeStepOverPreviewFootprints(
              computed.walkPathPoints,
              computed.obstacleSpans
            );
            if (footprintTicks.length > 0) {
              const footGeo = new THREE.CapsuleGeometry(0.036, 0.095, 4, 8);
              const leftMat = new THREE.MeshBasicMaterial({
                color: '#38BDF8',
                transparent: true,
                opacity: 0.78,
                depthTest: false,
                depthWrite: false,
              });
              const rightMat = new THREE.MeshBasicMaterial({
                color: '#FACC15',
                transparent: true,
                opacity: 0.78,
                depthTest: false,
                depthWrite: false,
              });
              const ringGeo = new THREE.RingGeometry(0.085, 0.115, 20);
              const leadRingMatL = new THREE.MeshBasicMaterial({
                color: '#38BDF8',
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.92,
                depthTest: false,
                depthWrite: false,
              });
              const leadRingMatR = new THREE.MeshBasicMaterial({
                color: '#FACC15',
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.92,
                depthTest: false,
                depthWrite: false,
              });
              const stanceRingMat = new THREE.MeshBasicMaterial({
                color: '#A7F3D0',
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85,
                depthTest: false,
                depthWrite: false,
              });
              for (const fp of footprintTicks) {
                const tickWrap = new THREE.Group();
                tickWrap.position.set(fp.position[0], fp.position[1] + 0.048, fp.position[2]);
                tickWrap.rotation.y = fp.yawRad;
                const shoe = new THREE.Mesh(footGeo, fp.side === 'left' ? leftMat : rightMat);
                shoe.rotation.x = Math.PI / 2;
                shoe.scale.set(1, 1, 0.25);
                if (fp.isLeadCrossing) {
                  shoe.scale.set(1.22, 1.22, 0.3);
                }
                shoe.renderOrder = 996;
                tickWrap.add(shoe);
                if (fp.isLeadCrossing || fp.isFinalStance) {
                  const ring = new THREE.Mesh(
                    ringGeo,
                    fp.isLeadCrossing
                      ? fp.side === 'left'
                        ? leadRingMatL
                        : leadRingMatR
                      : stanceRingMat
                  );
                  ring.rotation.x = -Math.PI / 2;
                  ring.position.y = -0.004;
                  if (fp.isLeadCrossing) {
                    ring.scale.set(1.18, 1.18, 1);
                  }
                  ring.renderOrder = 995;
                  tickWrap.add(ring);
                }
                refs.pinRig.chevronsGroup.add(tickWrap);
              }
            }

            // Waypoint handles (draggable spheres on ground)
            disposeObject3D(refs.pinRig.waypointsGroup);
            refs.pinRig.waypointsGroup.clear();
            refs.pinRig.waypointMeshes = [];
            const wpList: { pt: [number, number]; idx: number; isAuto: boolean }[] =
              activePlan.waypoints.length > 0
                ? activePlan.waypoints.map((pt, idx) => ({ pt, idx, isAuto: false }))
                : computed.virtualJointsXZ.map((pt, idx) => ({ pt, idx, isAuto: true }));
            for (const wp of wpList) {
              const wpSphere = new THREE.Mesh(
                new THREE.SphereGeometry(0.13, 14, 14),
                new THREE.MeshBasicMaterial({
                  color: wp.isAuto ? '#FDE047' : '#FACC15',
                  transparent: true,
                  opacity: wp.isAuto ? 0.78 : 0.96,
                  depthTest: false,
                  depthWrite: false,
                })
              );
              const wy =
                viewportActionsRef.current?.getSurfaceHeightBelow(
                  wp.pt[0],
                  wp.pt[1],
                  20,
                  pinCharItem.id
                ) ?? 0;
              wpSphere.position.set(wp.pt[0], wy + 0.09, wp.pt[1]);
              wpSphere.renderOrder = 997;
              wpSphere.userData.pinWaypointIdx = wp.idx;
              wpSphere.userData.isAutoDetour = wp.isAuto;
              if (wp.isAuto) {
                wpSphere.userData.virtualJoints = computed.virtualJointsXZ;
              }
              refs.pinRig.waypointsGroup.add(wpSphere);
              refs.pinRig.waypointMeshes.push(wpSphere);
            }
          }
        } else {
          refs.pinRig.root.visible = false;
        }

        // Smooth camera goal interpolation (spherical arc orbit so 180-deg switches never stall)
        const hasCamGoal = Boolean(!isOffline && !isOrthoLive && refs.camGoalPos && refs.camGoalTarget);
        if (!isOffline && !isOrthoLive && refs.camGoalPos && refs.camGoalTarget) {
          const lambda = 12;
          refs.controls.target.x = THREE.MathUtils.damp(
            refs.controls.target.x,
            refs.camGoalTarget.x,
            lambda,
            dt
          );
          refs.controls.target.y = THREE.MathUtils.damp(
            refs.controls.target.y,
            refs.camGoalTarget.y,
            lambda,
            dt
          );
          refs.controls.target.z = THREE.MathUtils.damp(
            refs.controls.target.z,
            refs.camGoalTarget.z,
            lambda,
            dt
          );

          if (refs.camGoalDist !== null) {
            _arcDir.subVectors(camera.position, refs.controls.target);
            const curDist = _arcDir.length();
            if (curDist < 1e-6) _arcDir.set(0, 0, 1);
            else _arcDir.divideScalar(curDist);

            _goalDir.subVectors(refs.camGoalPos, refs.camGoalTarget);
            if (_goalDir.lengthSq() < 1e-8) _goalDir.set(0, 0, 1);
            else _goalDir.normalize();

            const dot = THREE.MathUtils.clamp(_arcDir.dot(_goalDir), -1, 1);
            const totalAngle = Math.acos(dot);
            const nextDist = THREE.MathUtils.damp(curDist, refs.camGoalDist, lambda, dt);
            const stepFactor = 1 - Math.exp(-lambda * dt);

            if (totalAngle > 0.002) {
              _orbitAxis.crossVectors(_arcDir, _goalDir);
              if (_orbitAxis.lengthSq() < 1e-7) {
                if (Math.abs(_arcDir.y) > 0.98) {
                  _orbitAxis.set(1, 0, 0);
                } else {
                  _orbitAxis.set(0, 1, 0);
                }
              } else {
                _orbitAxis.normalize();
              }
              _orbitQuat.setFromAxisAngle(_orbitAxis, totalAngle * stepFactor);
              _arcDir.applyQuaternion(_orbitQuat).normalize();
            } else {
              _arcDir.copy(_goalDir);
            }

            camera.position.copy(refs.controls.target).addScaledVector(_arcDir, nextDist);

            if (
              totalAngle < 0.015 &&
              Math.abs(nextDist - refs.camGoalDist) < 0.02 &&
              refs.controls.target.distanceTo(refs.camGoalTarget) < 0.02
            ) {
              camera.position.copy(refs.camGoalPos);
              refs.controls.target.copy(refs.camGoalTarget);
              refs.camGoalPos = null;
              refs.camGoalTarget = null;
              refs.camGoalDist = null;
              if (cur.sceneState.activeCameraId !== 'studio') {
                cur.onUpdateCamera(cur.sceneState.activeCameraId, {
                  position: [round2(camera.position.x), round2(camera.position.y), round2(camera.position.z)],
                  target: [
                    round2(refs.controls.target.x),
                    round2(refs.controls.target.y),
                    round2(refs.controls.target.z),
                  ],
                });
              } else {
                refs.studioOrbitPose.position.copy(camera.position);
                refs.studioOrbitPose.target.copy(refs.controls.target);
                refs.studioOrbitPose.fov = camera.fov;
                cur.onUpdateStudioCamera?.({
                  position: [
                    Number(camera.position.x.toFixed(3)),
                    Number(camera.position.y.toFixed(3)),
                    Number(camera.position.z.toFixed(3)),
                  ],
                  target: [
                    Number(refs.controls.target.x.toFixed(3)),
                    Number(refs.controls.target.y.toFixed(3)),
                    Number(refs.controls.target.z.toFixed(3)),
                  ],
                  fov: Math.round(camera.fov),
                });
              }
            }
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, refs.camGoalPos.x, lambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, refs.camGoalPos.y, lambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, refs.camGoalPos.z, lambda, dt);
            if (
              camera.position.distanceTo(refs.camGoalPos) < 0.02 &&
              refs.controls.target.distanceTo(refs.camGoalTarget) < 0.02
            ) {
              camera.position.copy(refs.camGoalPos);
              refs.controls.target.copy(refs.camGoalTarget);
              refs.camGoalPos = null;
              refs.camGoalTarget = null;
              refs.camGoalDist = null;
              if (cur.sceneState.activeCameraId === 'studio') {
                refs.studioOrbitPose.position.copy(camera.position);
                refs.studioOrbitPose.target.copy(refs.controls.target);
                refs.studioOrbitPose.fov = camera.fov;
                cur.onUpdateStudioCamera?.({
                  position: [
                    Number(camera.position.x.toFixed(3)),
                    Number(camera.position.y.toFixed(3)),
                    Number(camera.position.z.toFixed(3)),
                  ],
                  target: [
                    Number(refs.controls.target.x.toFixed(3)),
                    Number(refs.controls.target.y.toFixed(3)),
                    Number(refs.controls.target.z.toFixed(3)),
                  ],
                  fov: Math.round(camera.fov),
                });
              }
            }
          }
        }

        if (isOffline) {
          camera.updateMatrixWorld();
        } else if (hasCamGoal) {
          const prevDamp = refs.controls.enableDamping;
          refs.controls.enableDamping = false;
          refs.controls.update();
          refs.controls.enableDamping = prevDamp;
        } else {
          refs.controls.update();
        }

        // Continuously remember exact live Studio Orbit camera pose (covers drags, wheel damping, pans, zooms)
        if (
          !isOffline &&
          !isOrthoLive &&
          cur.sceneState.activeCameraId === 'studio' &&
          refs.activeCameraIdApplied === 'studio'
        ) {
          refs.studioOrbitPose.position.copy(camera.position);
          refs.studioOrbitPose.target.copy(refs.controls.target);
          refs.studioOrbitPose.fov = camera.fov;
        }

        // Volumetric sun shafts & sunlit dust motes for Forest Glade / atmospheric lighting
        const keyLightDef =
          cur.sceneState.lights.find(
            (l) => l.kind === 'directional' && l.visible && !l.isolateToTarget
          ) ??
          cur.sceneState.lights.find((l) => l.kind === 'directional' && l.visible) ??
          cur.sceneState.lights[0];
        const keyLightEntry = keyLightDef ? refs.lightGroups.get(keyLightDef.id) : undefined;
        const dirSunLight =
          keyLightEntry?.light instanceof THREE.DirectionalLight ? keyLightEntry.light : undefined;
        if (keyLightDef) {
          _storySunDir.set(
            keyLightDef.position[0] - keyLightDef.target[0],
            Math.max(1.2, keyLightDef.position[1] - keyLightDef.target[1]),
            keyLightDef.position[2] - keyLightDef.target[2]
          );
          if (_storySunDir.lengthSq() < 0.01) _storySunDir.set(5, 7, 4);
          _storySunColor.set(keyLightDef.color);
        } else {
          const sunRad = ((look.sunAngleDeg ?? 42) * Math.PI) / 180;
          _storySunDir.set(Math.cos(sunRad) * 8, 6.5, Math.sin(sunRad) * 8);
          _storySunColor.set('#FFF5E0');
        }

        const raysOn = Boolean(look.godRaysEnabled);
        const raysStrength = THREE.MathUtils.clamp(look.godRaysIntensity ?? 0.72, 0, 1.5);
        if (refs.stageVolAtmo) {
          refs.stageVolAtmo.group.visible = !cur.sceneState.worldImported && raysOn && raysStrength > 0.02;
          if (refs.stageVolAtmo.group.visible) {
            _storyAtmoState.sunPos.copy(_storySunDir).normalize().multiplyScalar(80);
            _storyAtmoState.sunColor.copy(_storySunColor);
            _storyAtmoState.sunIntensity = keyLightDef?.intensity ?? 1.8;
            _storyAtmoState.horizonColor.set(look.fogColor || look.skyColor || '#264430');
            _storyAtmoState.fogColor.copy(_storyAtmoState.horizonColor);
            refs.stageVolAtmo.applyConfig({
              godRaysEnabled: raysOn,
              godRaysIntensity: raysStrength,
              godRaysSoftness: cinema.volumetricBeamSoftness ?? 0.62,
              atmosphericDust: !cinema.dustMotesEnabled
                ? 0
                : THREE.MathUtils.clamp((cinema.dustMotesDensity ?? 0.65) / 1.15, 0, 1),
            });
            refs.stageVolAtmo.syncAtmosphere(_storyAtmoState, _storyAtmoStubLevel);
            refs.stageVolAtmo.update(camera, dt, effElapsedSec, _storyAtmoState, refs.controls.target);
          }
        }
        if (cur.sceneState.worldImported && refs.worldHandles?.volumetricAtmosphere) {
          refs.worldHandles.volumetricAtmosphere.group.visible = raysOn || Boolean(currentLevel?.godRaysEnabled);
          if (refs.worldHandles.volumetricAtmosphere.group.visible) {
            _storyAtmoState.sunPos.copy(_storySunDir).normalize().multiplyScalar(80);
            _storyAtmoState.sunColor.copy(_storySunColor);
            refs.worldHandles.volumetricAtmosphere.update(
              camera,
              dt,
              effElapsedSec,
              _storyAtmoState,
              refs.controls.target
            );
          }
        }

        // Camera-anchored Rain / Storm / Snow / Fireflies volume (focused on framed foreground/midground)
        if (refs.stageWeather) {
          const activeWeather = look.weatherKind ?? 'none';
          if (activeWeather === 'none') {
            refs.stageWeather.group.visible = false;
          } else {
            camera.getWorldDirection(_storyWeatherFwd);
            const camToTargetDist = camera.position.distanceTo(refs.controls.target);
            const reach = THREE.MathUtils.clamp(camToTargetDist * 0.78, 4.0, 12.0);
            _storyWeatherFocus.copy(camera.position).addScaledVector(_storyWeatherFwd, reach);
            _storyWeatherFocus.y = refs.controls.target.y + 1.4;
            const windRad = ((look.weatherWindAngleDeg ?? 32) * Math.PI) / 180;
            refs.stageWeather.update(
              refs.renderer,
              dt,
              effElapsedSec,
              activeWeather,
              look.weatherWind ?? 0.45,
              look.weatherIntensity ?? 0.65,
              Math.cos(windRad),
              Math.sin(windRad),
              _storyWeatherFocus.x,
              _storyWeatherFocus.y,
              _storyWeatherFocus.z
            );
          }
        }

        // Phase 2: Sync TSL character subsurface scattering / velvet sheen / wet eye uniforms
        _storyRimDir.copy(refs.rimLight.position);
        if (_storyRimDir.lengthSq() < 0.01) _storyRimDir.set(-6, 4.5, -5.5);
        _storyRimDir.normalize();
        const allowKeyCinema = !soloLightId || Boolean(keyLightDef && soloLightId === keyLightDef.id);
        const cinemaForUniforms = soloLightId
          ? {
              ...cinema,
              groundBounceEnabled:
                allowAmbientLight || allowIblLight ? cinema.groundBounceEnabled : false,
              skinSssEnabled: allowKeyCinema || allowRimLight ? cinema.skinSssEnabled : false,
              velvetSheenEnabled: allowKeyCinema || allowRimLight ? cinema.velvetSheenEnabled : false,
              wetEyesEnabled: allowKeyCinema || allowRimLight ? cinema.wetEyesEnabled : false,
            }
          : cinema;
        syncStoryCinemaMaterialUniforms(
          cinemaForUniforms,
          _storySunDir,
          allowKeyCinema ? _storySunColor : _storyBlackColor,
          _storyRimDir,
          allowRimLight ? refs.rimLight.color : _storyBlackColor
        );

        // Zero-lag character-linked lights + true per-character isolated TSL lighting
        for (const list of _storyIsoLightsByChar.values()) {
          list.length = 0;
        }
        for (const lDef of cur.sceneState.lights) {
          const lEntry = refs.lightGroups.get(lDef.id);
          if (!lEntry) continue;
          const targetEntry = lDef.assignedItemId
            ? refs.itemGroups.get(lDef.assignedItemId)
            : undefined;

          let posX = lDef.position[0];
          let posY = lDef.position[1];
          let posZ = lDef.position[2];
          let tgtX = lDef.target[0];
          let tgtY = lDef.target[1];
          let tgtZ = lDef.target[2];

          if (targetEntry) {
            const scaleY = Math.max(0.25, Math.abs(targetEntry.group.scale.y || 1));
            tgtX = targetEntry.group.position.x;
            tgtY = targetEntry.group.position.y + 1.0 * scaleY;
            tgtZ = targetEntry.group.position.z;
            const azRad = THREE.MathUtils.degToRad(
              (lDef.orbitAzimuthDeg ?? 145) + THREE.MathUtils.radToDeg(targetEntry.group.rotation.y)
            );
            const elRad = THREE.MathUtils.degToRad(lDef.orbitElevationDeg ?? 30);
            const dist = Math.max(0.5, lDef.orbitDistance ?? 3.4);
            const cosEl = Math.cos(elRad);
            posX = tgtX + Math.sin(azRad) * cosEl * dist;
            posY = tgtY + Math.sin(elRad) * dist;
            posZ = tgtZ + Math.cos(azRad) * cosEl * dist;

            if (!refs.gizmoDragging || cur.selectedIds[0] !== lDef.id) {
              lEntry.group.position.set(posX, posY, posZ);
            } else {
              posX = lEntry.group.position.x;
              posY = lEntry.group.position.y;
              posZ = lEntry.group.position.z;
            }
            lEntry.fixtureVisuals.lookAt(tgtX, tgtY, tgtZ);
            if (lEntry.light instanceof THREE.DirectionalLight) {
              lEntry.light.target.position.set(tgtX, tgtY, tgtZ);
              lEntry.light.target.updateMatrixWorld();
            }
          }

          const mutedBySolo = Boolean(soloLightId && soloLightId !== lDef.id);
          const effectiveVisible = lDef.visible || Boolean(soloLightId && soloLightId === lDef.id);
          if (
            effectiveVisible &&
            lDef.isolateToTarget &&
            lDef.assignedItemId &&
            targetEntry &&
            !mutedBySolo
          ) {
            lEntry.light.intensity = 0;
            lEntry.light.castShadow = false;
            _storyIsoTempColor.set(lDef.color);
            const isoIntensity =
              lDef.kind === 'directional'
                ? lDef.intensity * look.contrast
                : lDef.intensity * 1.05;
            if (isoIntensity > 0.001) {
              let bucket = _storyIsoLightsByChar.get(lDef.assignedItemId);
              if (!bucket) {
                bucket = [];
                _storyIsoLightsByChar.set(lDef.assignedItemId, bucket);
              }
              bucket.push({
                isDirectional: lDef.kind === 'directional',
                position: [posX, posY, posZ],
                dirToLight: [posX - tgtX, posY - tgtY, posZ - tgtZ],
                colorR: _storyIsoTempColor.r * isoIntensity,
                colorG: _storyIsoTempColor.g * isoIntensity,
                colorB: _storyIsoTempColor.b * isoIntensity,
                falloffDist: Math.max(0.5, lDef.falloffDistance ?? 8),
              });
            }
          }
        }
        for (const [itemId, entry] of refs.itemGroups) {
          if (entry.kind === 'character') {
            syncStoryCharacterIsolatedLights(
              entry.group,
              _storyIsoLightsByChar.get(itemId) ?? _storyEmptyIsoLights
            );
          }
        }

        // Locate primary hero character (selected character -> first visible character) for volumetric shafts & auto-focus DoF
        let heroCharEntry:
          | { group: THREE.Group; kind: 'character' | 'object' | 'audio' | 'fx'; runtime?: StudioActorRuntime }
          | undefined;
        for (const selId of cur.selectedIds) {
          const e = refs.itemGroups.get(selId);
          if (e && e.kind === 'character' && e.group.visible) {
            heroCharEntry = e;
            break;
          }
        }
        if (!heroCharEntry) {
          for (const it of cur.sceneState.items) {
            if (it.kind !== 'character' || !it.visible) continue;
            const e = refs.itemGroups.get(it.id);
            if (e && e.group.visible) {
              heroCharEntry = e;
              break;
            }
          }
        }

        if (heroCharEntry) {
          _storyBeamCenter.copy(heroCharEntry.group.position);
          _storyBeamCenter.y += 1.05;
        } else {
          _storyBeamCenter.copy(refs.controls.target);
        }

        // Sync imported World terrain LOD, shader time, and 3D Stylized Grass System
        // (grass chunks initialize hidden until grassSystem.update() positions & culls them for the active camera)
        if (cur.sceneState.worldImported && refs.worldHandles) {
          const wh = refs.worldHandles;
          if (wh.timeUniform) {
            wh.timeUniform.value = effElapsedSec;
          }
          wh.chunkedTerrain?.updateLOD(camera.position, 'balanced');
          if (wh.grassSystem) {
            let grassSun = dirSunLight;
            if (!grassSun) {
              _storyGrassSunScratch.position.copy(_storySunDir);
              _storyGrassSunScratch.target.position.set(0, 0, 0);
              _storyGrassSunScratch.color.copy(_storySunColor);
              _storyGrassSunScratch.intensity = keyLightDef?.intensity ?? 1.8;
              grassSun = _storyGrassSunScratch;
            }
            wh.grassSystem.update(
              camera,
              grassSun,
              refs.hemiLight,
              refs.scene,
              effElapsedSec,
              wh.windUniform?.value ?? 1.0,
              heroCharEntry?.group.position ?? null
            );
          }
        }

        // Phase 2: Update 3D Volumetric Canopy Light Shafts & Sunlit Woodland Dust Motes
        if (refs.volumetricLightRig && !refs.isSoftwareGl) {
          refs.volumetricLightRig.update(
            cinema,
            camera,
            _storyBeamCenter,
            _storySunDir,
            effElapsedSec
          );
        }
        // Custom shaped volumetric light shafts (sun-linked OR drawn Target -> Source line)
        if (refs.customShaftRig && !refs.isSoftwareGl) {
          const selShaftId =
            cur.selectedIds[0] &&
            (cur.sceneState.lightShafts ?? []).some((s) => s.id === cur.selectedIds[0])
              ? cur.selectedIds[0]
              : null;
          refs.customShaftRig.update(
            cur.sceneState.lightShafts,
            refs.itemGroups,
            camera,
            _storySunDir,
            effElapsedSec,
            {
              showHandles:
                !cur.isPreviewMode &&
                !isOffline &&
                !cur.shaftDrawState &&
                cur.sceneState.showLightIcons !== false,
              selectedShaftId: selShaftId,
              activeHandleMode: cur.shaftHandleMode ?? 'whole',
            }
          );
          if (cur.isPreviewMode || !cur.shaftDrawState) {
            refs.customShaftRig.updateDrawPreview(null);
          }
        }

        // Phase 3: Dynamic Cinema Studio IBL Dome & Dappled Woodland Canopy Shadow Gobo
        if (refs.cinemaEnvRig && refs.rendererReady) {
          refs.cinemaEnvRig.applyToScene(refs.scene, refs.renderer, cinema, envTex);
          if (!allowIblLight && typeof refs.scene.environmentIntensity === 'number') {
            refs.scene.environmentIntensity = 0;
          }
        }
        if (refs.canopyGoboRig && !refs.isSoftwareGl) {
          refs.canopyGoboRig.update(
            cinema,
            dirSunLight ?? null,
            _storyBeamCenter,
            _storySunDir,
            effElapsedSec
          );
        }

        const activeCamDef =
          cur.sceneState.activeCameraId !== 'studio'
            ? cur.sceneState.cameras.find((c) => c.id === cur.sceneState.activeCameraId)
            : undefined;
        const cameraDofWanted = Boolean(activeCamDef?.dofEnabled);
        const cinemaDofWanted = Boolean(cinema.cinemaDofEnabled);
        const dofWanted = cameraDofWanted || cinemaDofWanted;
        const bloomWanted = Boolean(look.bloomEnabled && (look.bloomIntensity ?? 0.35) > 0.02);
        const vignetteWanted = Boolean(look.vignetteEnabled);
        const cinemaPostWanted = hasActiveCinemaPostEffects(cinema);
        const usePost =
          !refs.isSoftwareGl &&
          !isOrthoLive &&
          Boolean(refs.postPipeline) &&
          (dofWanted || raysOn || bloomWanted || vignetteWanted || cinemaPostWanted);

        // Phase 3: Subtle zero-drift handheld Steadicam breathing during Playback / Show Preview / Video Export
        const breathOn =
          !isOrthoLive &&
          Boolean(cinema.cameraBreathEnabled) &&
          (cinema.cameraBreathIntensity ?? 0.45) > 0.01 &&
          (isOffline ? allowOfflineBreath : cur.isPlaying || cur.isPreviewMode) &&
          !refs.controlsDragging &&
          !refs.gizmoDragging;
        if (breathOn) {
          _breathSavedPos.copy(camera.position);
          _breathSavedQuat.copy(camera.quaternion);
          const bt = effElapsedSec;
          const amp = THREE.MathUtils.clamp(cinema.cameraBreathIntensity ?? 0.45, 0.05, 1.5);
          const swayX = (Math.sin(bt * 0.83) * 0.62 + Math.sin(bt * 1.91 + 1.1) * 0.38) * 0.018 * amp;
          const swayY = (Math.cos(bt * 1.14) * 0.68 + Math.sin(bt * 2.37 + 0.5) * 0.32) * 0.015 * amp;
          const pitch = (Math.sin(bt * 0.72 + 0.4) * 0.65 + Math.cos(bt * 1.63) * 0.35) * 0.0032 * amp;
          const yaw = (Math.cos(bt * 0.61 + 1.3) * 0.65 + Math.sin(bt * 1.47) * 0.35) * 0.0036 * amp;
          const roll = Math.sin(bt * 0.54 + 2.1) * 0.0028 * amp;
          _breathRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          _breathUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
          camera.position.addScaledVector(_breathRight, swayX).addScaledVector(_breathUp, swayY);
          _breathEuler.set(pitch, yaw, roll, 'YXZ');
          _breathQuat.setFromEuler(_breathEuler);
          camera.quaternion.multiply(_breathQuat);
          camera.updateMatrixWorld();
        }

        // Guarantee editor overlays are strictly hidden on offline cinema renders
        let restoreOfflineOverlays: (() => void) | null = null;
        if (isOffline) {
          const prevG = refs.gridHelper.visible;
          const prevO = refs.originMarker.visible;
          const prevS = refs.selectionBox.visible;
          const prevJ = refs.jointIndicator.visible;
          const prevP = refs.pinRig.root.visible;
          const prevPa = refs.poseAssistVisuals.root.visible;
          const prevMo = refs.marionetteOverlay.root.visible;
          const prevBc = refs.bodyCollisionVisuals.root.visible;
          const prevC = refs.camerasContainer.visible;
          const prevSp = refs.springOverlay?.rootGroup.visible ?? false;
          const prevSh = refs.customShaftRig?.handlesGroup.visible ?? false;
          const prevShP = refs.customShaftRig?.previewGroup.visible ?? false;
          const gh = refs.transformControls?.getHelper?.();
          const prevGh = gh?.visible ?? false;
          const prevFx: Array<[THREE.Group, boolean]> = [];
          refs.lightGroups.forEach((lEntry) => {
            prevFx.push([lEntry.fixtureVisuals, lEntry.fixtureVisuals.visible]);
            lEntry.fixtureVisuals.visible = false;
          });
          refs.gridHelper.visible = false;
          refs.originMarker.visible = false;
          refs.selectionBox.visible = false;
          refs.jointIndicator.visible = false;
          refs.pinRig.root.visible = false;
          refs.poseAssistVisuals.root.visible = false;
          refs.marionetteOverlay.root.visible = false;
          refs.bodyCollisionVisuals.root.visible = false;
          refs.camerasContainer.visible = false;
          if (refs.springOverlay) refs.springOverlay.rootGroup.visible = false;
          if (refs.customShaftRig) {
            refs.customShaftRig.handlesGroup.visible = false;
            refs.customShaftRig.previewGroup.visible = false;
          }
          if (gh) gh.visible = false;
          restoreOfflineOverlays = () => {
            refs.gridHelper.visible = prevG;
            refs.originMarker.visible = prevO;
            refs.selectionBox.visible = prevS;
            refs.jointIndicator.visible = prevJ;
            refs.pinRig.root.visible = prevP;
            refs.poseAssistVisuals.root.visible = prevPa;
            refs.marionetteOverlay.root.visible = prevMo;
            refs.bodyCollisionVisuals.root.visible = prevBc;
            refs.camerasContainer.visible = prevC;
            if (refs.springOverlay) refs.springOverlay.rootGroup.visible = prevSp;
            if (refs.customShaftRig) {
              refs.customShaftRig.handlesGroup.visible = prevSh;
              refs.customShaftRig.previewGroup.visible = prevShP;
            }
            if (gh) gh.visible = prevGh;
            for (const [fx, vis] of prevFx) fx.visible = vis;
          };
        }

        try {
          if (usePost && refs.postPipeline) {
            let focusDist = cameraDofWanted
              ? activeCamDef?.dofFocusDistance ?? 0
              : cinema.cinemaDofAutoFocus
              ? 0
              : cinema.cinemaDofFocusDistance;

            if (dofWanted && (!focusDist || focusDist <= 0.15)) {
              const focusEntry =
                (activeCamDef?.lookAtItemId ? refs.itemGroups.get(activeCamDef.lookAtItemId) : undefined) ??
                heroCharEntry;
              if (focusEntry) {
                const tgtHead = resolveCharacterBoneNode(focusEntry, 'head');
                if (tgtHead) {
                  tgtHead.getWorldPosition(_storyFocusPos);
                } else {
                  _storyFocusPos.copy(focusEntry.group.position);
                  if (focusEntry.kind === 'character') _storyFocusPos.y += 1.15;
                }
                focusDist = camera.position.distanceTo(_storyFocusPos);
              }
              if (!focusDist || focusDist <= 0.15) {
                focusDist = camera.position.distanceTo(refs.controls.target);
              }
            }

            _storyPostCfg.dofEnabled = dofWanted;
            _storyPostCfg.dofFocalLength = cameraDofWanted
              ? THREE.MathUtils.clamp(120 / Math.max(12, activeCamDef?.dofFocalLength ?? 28), 1.2, 12.0)
              : THREE.MathUtils.clamp(cinema.cinemaDofFocusRange ?? 3.4, 0.8, 12.0);
            _storyPostCfg.dofBokehScale = cameraDofWanted
              ? activeCamDef?.dofBokehScale ?? 3.0
              : THREE.MathUtils.clamp(cinema.cinemaDofAperture ?? 2.4, 0.4, 5.5);
            _storyPostCfg.godRaysEnabled = raysOn;
            _storyPostCfg.godRaysIntensity = raysStrength;
            _storyPostCfg.bloomEnabled = bloomWanted;
            _storyPostCfg.bloomIntensity = look.bloomIntensity ?? 0.35;
            _storyPostCfg.vignetteEnabled = vignetteWanted;
            _storyPostCfg.vignette = vignetteWanted
              ? THREE.MathUtils.clamp(look.vignetteIntensity ?? 0.24, 0, 0.9)
              : 0;
            _storyPostCfg.vignetteSoftness = THREE.MathUtils.clamp(
              look.vignetteSoftness ?? 0.58,
              0.12,
              1.0
            );

            // Phase 1 Cinema Pipeline settings
            _storyPostCfg.toneMapping = cinema.toneMapping;
            _storyPostCfg.ssgiEnabled = cinema.ssgiEnabled;
            _storyPostCfg.ssgiIntensity = cinema.ssgiIntensity;
            _storyPostCfg.ssgiRadius = cinema.ssgiRadius;
            _storyPostCfg.gtaoEnabled = cinema.gtaoEnabled;
            _storyPostCfg.gtaoIntensity = cinema.gtaoIntensity;
            _storyPostCfg.gtaoRadius = cinema.gtaoRadius;
            _storyPostCfg.gtaoSpecularOcclusion = cinema.gtaoSpecularOcclusion ?? true;
            _storyPostCfg.contactShadowsEnabled = cinema.contactShadowsEnabled;
            _storyPostCfg.contactShadowIntensity = cinema.contactShadowIntensity;
            _storyPostCfg.ssrEnabled = cinema.ssrEnabled;
            _storyPostCfg.ssrIntensity = cinema.ssrIntensity;
            _storyPostCfg.ssrStochastic = cinema.ssrStochastic ?? true;
            _storyPostCfg.motionBlurEnabled = Boolean(cinema.motionBlurEnabled);
            _storyPostCfg.motionBlurStrength = cinema.motionBlurStrength ?? 0.45;
            _storyPostCfg.traaEnabled = cinema.traaEnabled;
            _storyPostCfg.sharpenEnabled = cinema.sharpenEnabled;
            _storyPostCfg.sharpenStrength = cinema.sharpenStrength;
            _storyPostCfg.lutEnabled = cinema.lutEnabled;
            _storyPostCfg.lutIntensity = cinema.lutIntensity;
            _storyPostCfg.colorGradingEnabled = cinema.colorGradingEnabled;
            _storyPostCfg.colorGradingPreset = cinema.colorGradingPreset;
            _storyPostCfg.exposure = THREE.MathUtils.clamp(look.exposure, 0.5, 1.8);
            _storyPostCfg.contrast = THREE.MathUtils.clamp((look.contrast - 1.0) * 0.45, -0.4, 0.5);
            _storyPostCfg.saturation = cinema.saturation;
            _storyPostCfg.temperature = cinema.temperature;
            _storyPostCfg.highlightsWarmth = cinema.highlightsWarmth;
            _storyPostCfg.shadowsCoolness = cinema.shadowsCoolness;
            _storyPostCfg.lensFlareEnabled = cinema.lensFlareEnabled;
            _storyPostCfg.lensFlareIntensity = cinema.lensFlareIntensity;
            _storyPostCfg.chromaticAberrationEnabled = cinema.chromaticAberrationEnabled;
            _storyPostCfg.chromaticAberrationIntensity = cinema.chromaticAberrationIntensity;

            _storyVolFogColor.set(look.fogColor || look.skyColor || '#264430');
            _storyVolInscatter.copy(_storyVolFogColor).lerp(_storySunColor, 0.6);
            _storyVolFogCfg.enabled = raysOn && look.fogDensity > 0.05;
            _storyVolFogCfg.density = THREE.MathUtils.clamp(look.fogDensity * 2.2, 0.15, 1.8);

            // Phase 3 Cinema Optics: Film Halation/Pro-Mist, Atmospheric Depth Mist & 35mm Film Grain
            _storyDepthMistColor.set(cinema.depthMistColor || '#A8C7B8');
            _storyCinemaOptics.halationEnabled = Boolean(cinema.halationEnabled);
            _storyCinemaOptics.halationIntensity = cinema.halationIntensity ?? 0.45;
            _storyCinemaOptics.depthMistEnabled = Boolean(cinema.depthMistEnabled);
            _storyCinemaOptics.depthMistDensity = cinema.depthMistDensity ?? 0.35;
            _storyCinemaOptics.depthMistNearStart = cinema.depthMistNearStart ?? 3.2;
            _storyCinemaOptics.depthMistFalloff = cinema.depthMistFalloff ?? 1.0;
            _storyCinemaOptics.filmGrainEnabled = Boolean(cinema.filmGrainEnabled);
            _storyCinemaOptics.filmGrainIntensity = cinema.filmGrainIntensity ?? 0.06;

            refs.postPipeline.render({
              config: _storyPostCfg,
              volumetricFog: _storyVolFogCfg,
              cinemaOptics: _storyCinemaOptics,
              sunLight: dirSunLight,
              dofFocusOverride: dofWanted ? Math.max(1.0, focusDist) : undefined,
              sunPosition: _storySunDir,
              sunColor: _storySunColor,
              sunIntensity: keyLightDef?.intensity ?? 1.8,
              isDungeon: false,
              disableSplitCompare: isOffline,
              cameraCut: storyCutThisFrame,
              dt,
              elapsedTime: effElapsedSec,
            });
          } else {
            refs.renderer.render(scene, liveViewCam);
          }
        } finally {
          if (restoreOfflineOverlays) {
            restoreOfflineOverlays();
          }
          if (breathOn) {
            camera.position.copy(_breathSavedPos);
            camera.quaternion.copy(_breathSavedQuat);
            camera.updateMatrixWorld();
          }
        }
        if (!isOffline) {
          // Keep Stage Sense 3D glow overlays & pins synced cleanly when filter is active
          const ssCfg = cur.sceneState.stageSense ?? DEFAULT_STAGE_SENSE_CONFIG;
          if (cur.isPreviewMode || ssCfg.filterMode === 'off') {
            refs.stageSenseVisuals.root.visible = false;
          } else {
            const camKey = `${Math.round(camera.position.x * 2)},${Math.round(camera.position.y * 2)},${Math.round(camera.position.z * 2)}`;
            const ovKeys = ssCfg.overrides ? JSON.stringify(ssCfg.overrides) : '';
            const ssSig = `${ssCfg.filterMode}|${ssCfg.scanRadiusMeters}|${cur.sceneState.worldImported ? 1 : 0}|${cur.currentLevel?.id ?? ''}|${cur.sceneState.items.length}|${refs.worldHandles?.harvestableScatter?.length ?? 0}|${camKey}|${ovKeys}`;
            if (ssSig !== refs.lastStageSenseSig && now - refs.lastStageSenseScanMs > 280) {
              refs.lastStageSenseSig = ssSig;
              refs.runStageSenseScan(false);
            } else {
              refs.stageSenseVisuals.sync(
                refs.stageSenseTargets,
                ssCfg.filterMode,
                cur.selectedStageSenseTargetId ?? null,
                false
              );
            }
          }

          cpuWorkAccMs += performance.now() - now;
          emitTelemetryIfDue(cur, now);
          // Adaptive live grass view-distance governor (never affects resolution or offline renders)
          if (
            cur.sceneState.worldImported &&
            refs.worldHandles?.grassSystem &&
            !refs.isSoftwareGl &&
            !refs.postPipeline?.isPrecompiling()
          ) {
            govFrames++;
            const govSpan = now - govWindowStartMs;
            if (govSpan >= 650) {
              const liveFps = (govFrames * 1000) / govSpan;
              govFrames = 0;
              govWindowStartMs = now;
              if (liveFps < 40) {
                govLowStreak++;
                govHighStreak = 0;
                if (govLowStreak >= 3 && refs.liveGrassScale > 0.72) {
                  govLowStreak = 0;
                  refs.liveGrassScale = refs.liveGrassScale > 0.88 ? 0.84 : 0.72;
                  refs.worldHandles.grassSystem.setDynamicViewScale(refs.liveGrassScale);
                }
              } else if (liveFps >= 54 && refs.liveGrassScale < 1.0) {
                govHighStreak++;
                govLowStreak = 0;
                if (govHighStreak >= 6) {
                  govHighStreak = 0;
                  refs.liveGrassScale = refs.liveGrassScale < 0.78 ? 0.84 : 1.0;
                  refs.worldHandles.grassSystem.setDynamicViewScale(refs.liveGrassScale);
                }
              } else {
                govLowStreak = Math.max(0, govLowStreak - 1);
              }
            }
          }
          // Continuously report current Story camera pose so World Mode always matches it
          if (cur.onCameraPoseChange && now - lastCamPoseEmitMs >= 160) {
            lastCamPoseEmitMs = now;
            const refTerrainY =
              cur.sceneState.worldImported && cur.currentLevel
                ? sampleStoryWorldGroundY(
                    cur.currentLevel,
                    refs.controls.target.x,
                    refs.controls.target.z
                  )
                : 0;
            cur.onCameraPoseChange({
              position: [
                Number(camera.position.x.toFixed(2)),
                Number(camera.position.y.toFixed(2)),
                Number(camera.position.z.toFixed(2)),
              ],
              target: [
                Number(refs.controls.target.x.toFixed(2)),
                Number(refs.controls.target.y.toFixed(2)),
                Number(refs.controls.target.z.toFixed(2)),
              ],
              fov: Math.round(camera.fov),
              refTerrainY,
            });
          }
        }
      } catch (err) {
        if (isOffline) {
          throw err;
        }
        // keep live animation loop alive
      }
    };

    refs.executeOfflineFrame = (dtSec: number, allowBreath: boolean) => {
      executeFrame(performance.now(), dtSec, true, allowBreath);
    };

    const tick = () => {
      if (!active) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      try {
        if (!refs.offlineRenderBusy) {
          executeFrame(now, dt, false, true);
        }
      } finally {
        if (active) {
          if (isSoftwareGl) afterDraw(tick);
          else frameId = requestAnimationFrame(tick);
        }
      }
    };

    const switchToWebGLFallback = async (): Promise<boolean> => {
      if (!active) return false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      const prevTarget = refs.controls ? refs.controls.target.clone() : new THREE.Vector3(0, 0.85, 0);
      unbindDomControls();
      refs.postPipeline?.dispose();
      refs.postPipeline = null;
      envTex?.dispose();
      envTex = null;
      scene.environment = null;
      refs.rendererReady = false;
      try {
        refs.renderer.dispose();
      } catch {
        // ignore
      }
      renderer = createMakerRenderer(isSoftwareGl, true);
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 520);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      refs.renderer = renderer;
      bindDomControls(renderer.domElement, prevTarget);
      try {
        await initMakerRenderer(renderer);
        if (!active) return false;
        refs.rendererReady = true;
        sanitizeObjectMorphTargets(scene, {
          maxLayers: getRendererMaxTextureArrayLayers(renderer),
          cloneSharedGeometries: true,
        });
        try {
          envTex = setupSceneEnvironment(scene, renderer);
        } catch {
          // ignore
        }
        refs.postPipeline = new PostProcessingPipeline(
          renderer,
          scene,
          camera,
          container.clientWidth || 800,
          container.clientHeight || 520,
          isSoftwareGl
        );
        return true;
      } catch {
        return false;
      }
    };

    void (async () => {
      let ok = false;
      try {
        await initMakerRenderer(renderer);
        if (!active) return;
        if (!isSoftwareGl && isWebGPUFallbackAdapter(renderer)) {
          ok = await switchToWebGLFallback();
        } else {
          ok = true;
        }
      } catch {
        ok = await switchToWebGLFallback();
      }
      if (!active || !ok) return;
      refs.rendererReady = true;
      sanitizeObjectMorphTargets(scene, {
        maxLayers: getRendererMaxTextureArrayLayers(renderer),
        cloneSharedGeometries: true,
      });
      if (!envTex) {
        try {
          envTex = setupSceneEnvironment(scene, renderer);
        } catch {
          // ignore
        }
      }
      if (!refs.postPipeline) {
        refs.postPipeline = new PostProcessingPipeline(
          renderer,
          scene,
          camera,
          container.clientWidth || 800,
          container.clientHeight || 520,
          isSoftwareGl
        );
      }
      tick();
    })();

    return () => {
      active = false;
      refs.executeOfflineFrame = null;
      const latestCur = stateRef.current;
      if (latestCur.onCameraPoseChange) {
        const refTerrainY =
          latestCur.sceneState.worldImported && latestCur.currentLevel
            ? sampleStoryWorldGroundY(
                latestCur.currentLevel,
                refs.controls.target.x,
                refs.controls.target.z
              )
            : 0;
        latestCur.onCameraPoseChange({
          position: [
            Number(refs.camera.position.x.toFixed(2)),
            Number(refs.camera.position.y.toFixed(2)),
            Number(refs.camera.position.z.toFixed(2)),
          ],
          target: [
            Number(refs.controls.target.x.toFixed(2)),
            Number(refs.controls.target.y.toFixed(2)),
            Number(refs.controls.target.z.toFixed(2)),
          ],
          fov: Math.round(refs.camera.fov),
          refTerrainY,
        });
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      resizeObserver.disconnect();
      unbindDomControls();
      refs.postPipeline?.dispose();
      refs.postPipeline = null;
      refs.stageVolAtmo?.dispose();
      refs.stageVolAtmo = null;
      refs.stageWeather?.dispose();
      refs.stageWeather = null;
      refs.volumetricLightRig?.dispose();
      refs.volumetricLightRig = null;
      refs.customShaftRig?.dispose();
      refs.customShaftRig = null;
      refs.cinemaEnvRig?.dispose();
      refs.cinemaEnvRig = null;
      refs.canopyGoboRig?.dispose();
      refs.canopyGoboRig = null;
      refs.worldHandles?.chunkedTerrain?.dispose();
      refs.worldHandles?.grassSystem?.dispose();
      refs.worldHandles?.volumetricAtmosphere?.dispose();
      disposeObject3D(worldContainer);
      disposeObject3D(worldEntitiesContainer);
      refs.itemGroups.forEach((entry) => {
        entry.fxRuntimes?.forEach((rt) => rt.dispose());
        entry.fxRuntimes?.clear();
      });
      disposeObject3D(itemsContainer);
      disposeObject3D(lightsContainer);
      disposeObject3D(camerasContainer);
      springRuntimes.forEach((rt) => rt.restoreAllMeshes());
      springRuntimes.clear();
      springOverlay.dispose();
      disposeObject3D(pinRig.root);
      poseAssistVisuals.dispose();
      marionetteOverlay.dispose();
      bodyCollisionVisuals.dispose();
      designerStageVisuals.dispose();
      stageSenseVisuals.dispose();
      refs.characterPhysicsStates.clear();
      refs.stepOverLeadSides.clear();
      refs.terrainFootIkStates.clear();
      disposeObject3D(groundMesh);
      disposeObject3D(gridHelper);
      disposeObject3D(originMarker);
      envTex?.dispose();
      scene.environment = null;
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.syncModKeys(false);
  }, [panMode, viewLocked, springBoneDrawMode, orthoLockMode]);

  useEffect(() => {
    stageRef.current?.applyOrthoMode(orthoLockMode);
  }, [orthoLockMode]);

  // Sync active camera switcher
  useEffect(() => {
    const refs = stageRef.current;
    if (!refs) return;
    if (sceneState.activeCameraId === 'studio') {
      if (refs.activeCameraIdApplied !== 'studio') {
        refs.activeCameraIdApplied = 'studio';
        refs.userAdjustedCamOverride = null;
        if (refs.lastCameraPoseDirty) {
          refs.lastCameraPoseDirty = false;
          stateRef.current.onCameraPoseDirtyChange?.(false);
        }
        const saved = refs.studioOrbitPose;
        refs.camera.fov = saved.fov;
        refs.camera.updateProjectionMatrix();
        refs.applyingTimelineCam = true;
        refs.camera.position.copy(saved.position);
        refs.controls.target.copy(saved.target);
        refs.camGoalPos = null;
        refs.camGoalTarget = null;
        refs.camGoalDist = null;
        const prevDamp = refs.controls.enableDamping;
        refs.controls.enableDamping = false;
        refs.controls.update();
        refs.controls.enableDamping = prevDamp;
        refs.applyingTimelineCam = false;
      }
      return;
    }
    const targetCam = sceneState.cameras.find((c) => c.id === sceneState.activeCameraId);
    if (targetCam) {
      if (refs.activeCameraIdApplied === 'studio') {
        const leavePos = refs.camGoalPos ?? refs.camera.position;
        const leaveTgt = refs.camGoalTarget ?? refs.controls.target;
        refs.studioOrbitPose.position.copy(leavePos);
        refs.studioOrbitPose.target.copy(leaveTgt);
        refs.studioOrbitPose.fov = refs.camera.fov;
        stateRef.current.onUpdateStudioCamera?.({
          position: [
            Number(leavePos.x.toFixed(3)),
            Number(leavePos.y.toFixed(3)),
            Number(leavePos.z.toFixed(3)),
          ],
          target: [
            Number(leaveTgt.x.toFixed(3)),
            Number(leaveTgt.y.toFixed(3)),
            Number(leaveTgt.z.toFixed(3)),
          ],
          fov: Math.round(refs.camera.fov),
        });
      }
      const switchedCam = refs.activeCameraIdApplied !== targetCam.id;
      refs.activeCameraIdApplied = targetCam.id;
      const camPoseSig = `${targetCam.id}:${targetCam.position.join(',')}:${targetCam.target.join(',')}:${targetCam.fov}`;
      if (switchedCam) {
        refs.userAdjustedCamOverride = null;
        refs.lastSelfWrittenCamPoseSig = null;
        if (refs.lastCameraPoseDirty) {
          refs.lastCameraPoseDirty = false;
          stateRef.current.onCameraPoseDirtyChange?.(false);
        }
      } else if (
        refs.lastSelfWrittenCamPoseSig &&
        refs.lastSelfWrittenCamPoseSig !== camPoseSig &&
        !refs.controlsDragging
      ) {
        refs.userAdjustedCamOverride = null;
        refs.lastSelfWrittenCamPoseSig = null;
        if (refs.lastCameraPoseDirty) {
          refs.lastCameraPoseDirty = false;
          stateRef.current.onCameraPoseDirtyChange?.(false);
        }
      }
      const hasCues = cameraHasTimelineCues(sceneState.cameraLookCues, targetCam.id);
      const evalCam = hasCues
        ? evaluateCameraCueStateAtTime(sceneState, stateRef.current.playhead)
        : null;
      const desiredPose =
        evalCam && evalCam.cameraId === targetCam.id
          ? { position: evalCam.position, target: evalCam.target, fov: evalCam.fov }
          : { position: targetCam.position, target: targetCam.target, fov: targetCam.fov };

      if (switchedCam || (!refs.userAdjustedCamOverride && !hasCues)) {
        if (Math.abs(refs.camera.fov - desiredPose.fov) > 0.05) {
          refs.camera.fov = desiredPose.fov;
          refs.camera.updateProjectionMatrix();
        }
      }
      const posDiff = Math.hypot(
        refs.camera.position.x - desiredPose.position[0],
        refs.camera.position.y - desiredPose.position[1],
        refs.camera.position.z - desiredPose.position[2]
      );
      const tgtDiff = targetCam.lookAtItemId
        ? 0
        : Math.hypot(
            refs.controls.target.x - desiredPose.target[0],
            refs.controls.target.y - desiredPose.target[1],
            refs.controls.target.z - desiredPose.target[2]
          );
      if (
        switchedCam ||
        (!hasCues &&
          !targetCam.followItemId &&
          !refs.controlsDragging &&
          !refs.userAdjustedCamOverride &&
          !refs.camGoalPos &&
          (posDiff > 0.05 || tgtDiff > 0.05))
      ) {
        refs.applyingTimelineCam = true;
        refs.camera.position.set(
          desiredPose.position[0],
          desiredPose.position[1],
          desiredPose.position[2]
        );
        if (!targetCam.lookAtItemId) {
          refs.controls.target.set(
            desiredPose.target[0],
            desiredPose.target[1],
            desiredPose.target[2]
          );
        }
        refs.camGoalPos = null;
        refs.camGoalTarget = null;
        refs.camGoalDist = null;
        refs.controls.update();
        refs.applyingTimelineCam = false;
      }
    }
  }, [sceneState.activeCameraId, sceneState.cameras]);

  // Restore saved Studio Orbit camera pose when switching between Story scenes/levels
  const lastStudioLevelIdRef = useRef<string | null>(currentLevel?.id ?? null);
  useEffect(() => {
    const nextLevelId = currentLevel?.id ?? null;
    if (lastStudioLevelIdRef.current === nextLevelId) return;
    lastStudioLevelIdRef.current = nextLevelId;
    const refs = stageRef.current;
    if (!refs) return;
    const saved = stateRef.current.sceneState.studioCamera;
    if (saved) {
      refs.studioOrbitPose.position.set(saved.position[0], saved.position[1], saved.position[2]);
      refs.studioOrbitPose.target.set(saved.target[0], saved.target[1], saved.target[2]);
      refs.studioOrbitPose.fov = clampNum(saved.fov ?? 45, 18, 100);
    } else {
      refs.studioOrbitPose.position.set(4.8, 3.2, 6.2);
      refs.studioOrbitPose.target.set(0, 0.85, 0);
      refs.studioOrbitPose.fov = 45;
    }
    if (stateRef.current.sceneState.activeCameraId === 'studio') {
      refs.activeCameraIdApplied = 'studio';
      refs.camera.fov = refs.studioOrbitPose.fov;
      refs.camera.updateProjectionMatrix();
      refs.applyingTimelineCam = true;
      refs.camera.position.copy(refs.studioOrbitPose.position);
      refs.controls.target.copy(refs.studioOrbitPose.target);
      refs.camGoalPos = null;
      refs.camGoalTarget = null;
      refs.camGoalDist = null;
      const prevDamp = refs.controls.enableDamping;
      refs.controls.enableDamping = false;
      refs.controls.update();
      refs.controls.enableDamping = prevDamp;
      refs.applyingTimelineCam = false;
    }
  }, [currentLevel?.id]);

  // Sync Lights in Three.js scene
  useEffect(() => {
    const refs = stageRef.current;
    if (!refs) return;
    const desiredIds = new Set(sceneState.lights.map((l) => l.id));
    refs.lightGroups.forEach((entry, id) => {
      const def = sceneState.lights.find((l) => l.id === id);
      if (!desiredIds.has(id) || (def && def.kind !== entry.kind)) {
        if (refs.transformControls.object === entry.group) {
          refs.transformControls.detach();
        }
        if (entry.light instanceof THREE.DirectionalLight) {
          refs.lightsContainer.remove(entry.light.target);
        }
        refs.lightsContainer.remove(entry.group);
        disposeObject3D(entry.group);
        refs.lightGroups.delete(id);
      }
    });
    for (const lDef of sceneState.lights) {
      if (!refs.lightGroups.has(lDef.id)) {
        const built = buildLightFixtureMesh(lDef);
        built.group.userData.storyLightId = lDef.id;
        built.group.position.set(lDef.position[0], lDef.position[1], lDef.position[2]);
        refs.lightsContainer.add(built.group);
        if (built.light instanceof THREE.DirectionalLight) {
          refs.lightsContainer.add(built.light.target);
          built.light.target.position.set(lDef.target[0], lDef.target[1], lDef.target[2]);
          built.light.target.updateMatrixWorld();
          built.fixtureVisuals.lookAt(lDef.target[0], lDef.target[1], lDef.target[2]);
        }
        refs.lightGroups.set(lDef.id, { ...built, kind: lDef.kind });
      }
    }
  }, [sceneState.lights]);

  // Sync scene items (characters, props)
  useEffect(() => {
    const refs = stageRef.current;
    if (!refs) return;
    let cancelled = false;

    const desiredIds = new Set(sceneState.items.map((i) => i.id));
    refs.itemGroups.forEach((entry, id) => {
      if (!desiredIds.has(id)) {
        if (refs.transformControls.object === entry.group) {
          refs.transformControls.detach();
        }
        entry.fxRuntimes?.forEach((rt) => {
          entry.group.remove(rt.group);
          rt.dispose();
        });
        entry.fxRuntimes?.clear();
        refs.itemsContainer.remove(entry.group);
        disposeObject3D(entry.group);
        refs.itemGroups.delete(id);
      }
    });

    const syncItems = async () => {
      for (const item of sceneState.items) {
        if (item.kind === 'audio') continue;
        if (item.kind === 'fx') {
          let existingFx = refs.itemGroups.get(item.id);
          if (!existingFx || existingFx.kind !== 'fx') {
            if (existingFx) {
              existingFx.fxRuntimes?.forEach((rt) => rt.dispose());
              refs.itemsContainer.remove(existingFx.group);
              disposeObject3D(existingFx.group);
              refs.itemGroups.delete(item.id);
            }
            const fxRoot = new THREE.Group();
            fxRoot.userData.storyItemId = item.id;
            fxRoot.position.set(item.position[0], item.position[1], item.position[2]);
            fxRoot.rotation.set(
              THREE.MathUtils.degToRad(item.rotationDeg[0]),
              THREE.MathUtils.degToRad(item.rotationDeg[1]),
              THREE.MathUtils.degToRad(item.rotationDeg[2])
            );
            fxRoot.scale.set(item.scale[0], item.scale[1], item.scale[2]);
            refs.itemsContainer.add(fxRoot);
            existingFx = {
              group: fxRoot,
              kind: 'fx',
              fxRuntimes: new Map(),
              sig: 'fx',
              restBonePositions: new Map(),
              lastMatSig: '',
            };
            refs.itemGroups.set(item.id, existingFx);
          }

          const rtMap = existingFx.fxRuntimes ?? new Map<string, FxEmitterRuntime>();
          existingFx.fxRuntimes = rtMap;
          const layers = item.fxLayers ?? [];
          const desiredLayerIds = new Set(layers.map((l) => l.id));

          // Remove deleted layers cleanly
          rtMap.forEach((rt, lid) => {
            if (!desiredLayerIds.has(lid)) {
              existingFx!.group.remove(rt.group);
              rt.dispose();
              rtMap.delete(lid);
            }
          });

          // Create or update active layers in-place
          for (let li = 0; li < layers.length; li++) {
            const layer = layers[li];
            let rt = rtMap.get(layer.id);
            if (!rt) {
              try {
                rt = new FxEmitterRuntime(layer.config, `${item.id}_${layer.id}`, li === 0);
                rt.group.userData.storyItemId = item.id;
                existingFx.group.add(rt.group);
                rtMap.set(layer.id, rt);
              } catch {
                // Safeguard against particle creation issue
              }
            } else {
              try {
                rt.updateConfig(layer.config);
              } catch {
                // Safeguard against particle update issue
              }
            }
            if (rt) {
              if (layer.offset) {
                rt.group.position.set(layer.offset[0], layer.offset[1], layer.offset[2]);
              } else {
                rt.group.position.set(0, 0, 0);
              }
            }
          }
          continue;
        }
        let assetId: string | undefined;
        if (item.kind === 'character' && item.actorTarget) {
          if (item.actorTarget.kind === 'customAsset') {
            assetId = item.actorTarget.assetId;
          } else if (item.actorTarget.kind === 'builtInHero') {
            assetId = project?.heroCustomAssetId;
          } else if ('entityId' in item.actorTarget && item.actorTarget.entityId) {
            assetId = currentLevel?.entities.find(
              (e) => e.id === (item.actorTarget as { entityId?: string }).entityId
            )?.customAssetId;
          }
        } else {
          assetId = item.customAssetId;
        }
        const exactMeta = assetId ? customAssets.find((a) => a.id === assetId) : undefined;
        let fallbackNameMeta: typeof exactMeta = undefined;
        if (
          !exactMeta &&
          item.kind === 'character' &&
          item.actorTarget?.kind === 'customAsset'
        ) {
          const wantedNames = [item.actorTarget.label, item.name]
            .map((n) => (n ?? '').trim().toLowerCase())
            .filter(Boolean);
          if (wantedNames.length > 0) {
            fallbackNameMeta = customAssets.find(
              (a) =>
                a.category === 'character' &&
                wantedNames.includes((a.name ?? '').trim().toLowerCase())
            );
          }
        }
        const meta = exactMeta ?? fallbackNameMeta;
        const effectiveActorTarget =
          item.kind === 'character' &&
          item.actorTarget?.kind === 'customAsset' &&
          fallbackNameMeta
            ? {
                ...item.actorTarget,
                assetId: fallbackNameMeta.id,
                label: fallbackNameMeta.name,
              }
            : item.actorTarget;
        const resolvedAnimations =
          item.kind === 'character' && effectiveActorTarget
            ? resolveStudioCustomAnimationsAndDefaults(
                effectiveActorTarget,
                project,
                currentLevel,
                customAssets
              )
            : null;
        const effectiveSculpt = meta?.sculptData ?? item.sculptData;
        const sig = `${item.kind}|${JSON.stringify(effectiveActorTarget ?? null)}|${item.customAssetId ?? ''}|${meta?.id ?? assetId ?? ''}|${item.entityKind ?? ''}|${meta?.createdAt ?? ''}|${meta?.updatedAt ?? ''}|${meta?.byteSize ?? ''}|${meta?.defaultScale ?? ''}|${meta?.groundOffset ?? ''}|${effectiveSculpt?.updatedAt ?? ''}|${effectiveSculpt?.layerVisible ?? true}|${effectiveSculpt?.layerStrength ?? 1}`;
        const rigSig = meta?.rigSettings
          ? JSON.stringify(meta.rigSettings)
          : project?.heroHandGesturePresets &&
            (effectiveActorTarget?.kind === 'builtInHero' ||
              effectiveActorTarget?.kind === 'standardHumanoid')
          ? JSON.stringify(project.heroHandGesturePresets)
          : '';
        const animSig = resolvedAnimations
          ? `${JSON.stringify(resolvedAnimations.defaultSlotPresets)}|${resolvedAnimations.customAnimations
              .map((a) => `${a.id}:${a.updatedAt ?? ''}:${a.keyframes.length}`)
              .join(',')}|${meta?.animSpeed ?? ''}`
          : '';
        const existing = refs.itemGroups.get(item.id);
        if (existing && existing.sig === sig) {
          if (existing.runtime && rigSig && existing.rigSig !== rigSig && meta?.rigSettings) {
            existing.runtime.instance.applyRigSettings(meta.rigSettings);
            existing.rigSig = rigSig;
            delete existing.group.userData._baseTeethSettings;
            delete existing.group.userData._lastTeethRef;
            delete existing.group.userData._lastTeethSig;
          }
          if (
            existing.runtime &&
            resolvedAnimations &&
            animSig &&
            existing.animSig !== animSig
          ) {
            existing.runtime.instance.setCustomAnimations(
              resolvedAnimations.customAnimations,
              resolvedAnimations.defaultSlotPresets
            );
            if (typeof meta?.animSpeed === 'number') {
              existing.runtime.instance.setAnimSpeed(meta.animSpeed);
            }
            existing.animSig = animSig;
          }
          continue;
        }

        if (existing) {
          existing.fxRuntimes?.forEach((rt) => rt.dispose());
          refs.itemsContainer.remove(existing.group);
          disposeObject3D(existing.group);
          refs.itemGroups.delete(item.id);
        }

        const root = new THREE.Group();
        root.userData.storyItemId = item.id;
        root.position.set(item.position[0], item.position[1], item.position[2]);
        root.rotation.set(
          THREE.MathUtils.degToRad(item.rotationDeg[0]),
          THREE.MathUtils.degToRad(item.rotationDeg[1]),
          THREE.MathUtils.degToRad(item.rotationDeg[2])
        );
        root.scale.set(item.scale[0], item.scale[1], item.scale[2]);

        let runtime: StudioActorRuntime | undefined;
        let standingHipsLocalY: number | undefined;
        if (item.kind === 'character' && effectiveActorTarget) {
          if (meta && !getCachedAssetSync(meta.id)) {
            await loadCustomAssetToCache(meta.id, meta.category).catch(() => null);
          }
          if (cancelled) return;
          let built = instantiateStudioActor(
            {
              id: item.id,
              label: item.name,
              subtitle: item.subtitle ?? '',
              category: effectiveActorTarget.category,
              archetype: 'humanoid',
              target: effectiveActorTarget,
            },
            project,
            currentLevel,
            customAssets
          );
          if (!built) {
            // Never leave a character as an invisible empty THREE.Group with only a BoxHelper outline.
            console.warn(
              `[StoryViewport3D] Character "${item.name}" (${assetId ?? 'no-asset'}) could not load its 3D mesh; rendering a visible humanoid stand-in.`
            );
            built = instantiateStudioActor(
              {
                id: item.id,
                label: item.name,
                subtitle: 'Missing 3D mesh — re-import character archive',
                category: 'hero',
                archetype: 'humanoid',
                target: {
                  kind: 'standardHumanoid',
                  category: 'hero',
                  label: item.name,
                },
              },
              project,
              currentLevel,
              customAssets
            );
            if (built) {
              root.userData.missingCharacterAsset = true;
            }
          }
          if (built) {
            runtime = built;
            built.instance.setAction('idle', 0);
            built.instance.group.updateMatrixWorld(true);
            const restHips = built.instance.proceduralRig?.getRoleBoneNode('hips');
            if (restHips) {
              const hp = new THREE.Vector3();
              const gp = new THREE.Vector3();
              restHips.getWorldPosition(hp);
              built.instance.group.getWorldPosition(gp);
              standingHipsLocalY = Math.max(0.2, hp.y - gp.y);
            } else {
              standingHipsLocalY = (built.boundsSize?.y ?? 1.72) * 0.48;
            }
            built.instance.setAction(item.animSlot, 0);
            if (meta?.vertexPaintStrokes && meta.vertexPaintStrokes.length > 0) {
              applyVertexPaintStrokesToObject(built.instance.group, meta.vertexPaintStrokes);
            }
            upgradeStoryCharacterCinemaMaterials(built.instance.group);
            if (effectiveSculpt) {
              applySculptDataToObject(built.instance.group, effectiveSculpt);
            }
            root.add(built.instance.group);
          }
        } else if (item.kind === 'object') {
          let objMesh: THREE.Object3D | null = null;
          if (item.customAssetId) {
            const objMeta = customAssets.find((a) => a.id === item.customAssetId);
            if (objMeta && !getCachedAssetSync(objMeta.id)) {
              await loadCustomAssetToCache(objMeta.id, objMeta.category).catch(() => null);
            }
            if (cancelled) return;
            const inst = instantiateCustomModel(item.customAssetId, objMeta);
            if (inst) objMesh = inst.group;
          }
          if (!objMesh) {
            objMesh = buildEntityMesh(
              makeStoryPreviewLevelEntity(
                `story_${item.id}`,
                item.name,
                item.entityKind ?? 'treasure',
                item.styleTint
              )
            );
          }
          if (objMesh) {
            if (effectiveSculpt) {
              applySculptDataToObject(objMesh, effectiveSculpt);
            }
            root.add(objMesh);
          }
        }

        if (cancelled) return;
        // Ensure opaque character & prop meshes cast and receive real directional sun shadows
        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const isTransparentOverlay = mats.some(
            (m) => m && m.transparent && (m.opacity ?? 1) < 0.75
          );
          if (!isTransparentOverlay) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });
        refs.itemsContainer.add(root);
        refs.itemGroups.set(item.id, {
          group: root,
          kind: item.kind,
          runtime,
          sig,
          rigSig,
          animSig,
          restBonePositions: new Map(),
          standingHipsLocalY,
          lastMatSig: '',
        });
      }
      if (refs.rendererReady) {
        sanitizeObjectMorphTargets(refs.scene, {
          maxLayers: getRendererMaxTextureArrayLayers(refs.renderer),
          cloneSharedGeometries: true,
        });
      }
    };

    void syncItems();
    return () => {
      cancelled = true;
    };
  }, [
    sceneState.items,
    project?.id,
    project?.heroCustomAssetId,
    project?.heroMotionSlots,
    project?.customMotionLibrary,
    project?.heroHandGesturePresets,
    currentLevel?.id,
    currentLevel?.entities,
    customAssets,
    syncNonce,
  ]);

  // Sync 3D Camera markers
  useEffect(() => {
    const refs = stageRef.current;
    if (!refs) return;
    const camIds = new Set(sceneState.cameras.map((c) => c.id));
    refs.cameraGroups.forEach((grp, id) => {
      if (!camIds.has(id)) {
        if (refs.transformControls.object === grp) {
          refs.transformControls.detach();
        }
        refs.camerasContainer.remove(grp);
        disposeObject3D(grp);
        refs.cameraGroups.delete(id);
      }
    });
    for (const cam of sceneState.cameras) {
      if (!refs.cameraGroups.has(cam.id)) {
        const mesh = buildStudioCameraMesh(cam.name);
        mesh.userData.storyCameraId = cam.id;
        mesh.position.set(cam.position[0], cam.position[1], cam.position[2]);
        mesh.visible = false;
        refs.camerasContainer.add(mesh);
        refs.cameraGroups.set(cam.id, mesh);
      }
    }
  }, [sceneState.cameras]);

  // Globe World Import Toggle
  useEffect(() => {
    const refs = stageRef.current;
    if (!refs) return;
    const abortController = new AbortController();

    refs.worldHandles?.chunkedTerrain?.dispose();
    refs.worldHandles?.grassSystem?.dispose();
    refs.worldHandles?.volumetricAtmosphere?.dispose();
    refs.worldHandles = null;
    disposeObject3D(refs.worldContainer);
    refs.worldContainer.clear();
    disposeObject3D(refs.worldEntitiesContainer);
    refs.worldEntitiesContainer.clear();

    if (!sceneState.worldImported || !currentLevel) {
      refs.camera.far = 450;
      refs.camera.updateProjectionMatrix();
      const skyDome = refs.scene.getObjectByName('maker-skydome');
      if (skyDome) skyDome.visible = false;
      const clouds = refs.scene.getObjectByName('maker-clouds');
      if (clouds) clouds.visible = false;
      refs.scene.background = new THREE.Color(sceneState.look.skyColor || '#0A1F13');
      return;
    }

    refs.camera.far = 4200;
    refs.camera.updateProjectionMatrix();
    ensureSkyDome(refs.scene);
    const atmoSunScratch = new THREE.DirectionalLight('#FFF5E0', 1.6);
    const atmoHemiScratch = new THREE.HemisphereLight('#B8E4FF', '#5F7844', 0.75);
    applyAtmosphere(refs.scene, atmoSunScratch, atmoHemiScratch, currentLevel, refs.renderer);
    const skyDome = refs.scene.getObjectByName('maker-skydome');
    if (skyDome) skyDome.visible = true;
    const clouds = refs.scene.getObjectByName('maker-clouds');
    if (clouds) {
      clouds.visible = currentLevel.cloudDensity !== 0 && currentLevel.cloudOpacity !== 0;
    }
    syncSkyDomeToCamera(refs.scene, refs.camera.position);

    const wm = project?.worldMap;
    const activeRegion = wm?.regions.find((r) => r.levelId === currentLevel.id);
    const worldMapContext: WorldMapRenderContext | undefined = wm
      ? {
          worldMap: wm,
          mode: 'land',
          activeRegionCode: activeRegion?.code,
          activeRegionOrigin: activeRegion?.origin,
        }
      : undefined;

    const handles = buildIslandMesh(currentLevel, customAssets, refs.isSoftwareGl, {
      deferFoliage: true,
      deferFoliageSignal: abortController.signal,
      terrainQuality: 'balanced',
      worldMapContext,
    });
    refs.worldHandles = handles;
    refs.worldContainer.add(handles.group);

    for (const ent of currentLevel.entities) {
      const [wx, wz] = levelBoardToWorld(currentLevel, ent.position);
      const wy = getEntitySpawnGroundY(currentLevel, ent, wx, wz);
      const mesh = buildEntityMesh(ent);
      mesh.position.set(wx, wy + (ent.elevationY ?? 0), wz);
      refs.worldEntitiesContainer.add(mesh);
    }

    // Keep the viewport orbit camera cleanly above the newly imported terraformed terrain
    // (Skip when restoring a saved Story-World bridge return camera pose.)
    if (!initialCameraPose) {
      const targetTerrainY = sampleStoryWorldGroundY(
        currentLevel,
        refs.controls.target.x,
        refs.controls.target.z
      );
      if (refs.controls.target.y < targetTerrainY + 0.5) {
        const liftY = targetTerrainY + 1.0 - refs.controls.target.y;
        refs.controls.target.y += liftY;
        refs.camera.position.y += liftY;
        refs.controls.update();
      }
    }

    if (refs.rendererReady) {
      sanitizeObjectMorphTargets(refs.scene, {
        maxLayers: getRendererMaxTextureArrayLayers(refs.renderer),
        cloneSharedGeometries: true,
      });
    }

    return () => {
      abortController.abort();
    };
  }, [
    sceneState.worldImported,
    currentLevel,
    currentLevel?.terrain?.revision,
    project?.worldMap,
    project?.worldMap?.revision,
    customAssets,
    syncNonce,
  ]);

  // Restore exact Story camera framing after returning from World Mode live set editing
  useEffect(() => {
    if (!initialCameraPose) return;
    const refs = stageRef.current;
    if (!refs) return;
    const adjusted = resolveReturnedStoryCameraPose(
      initialCameraPose,
      sceneState.worldImported ? currentLevel : null
    );
    refs.camera.position.set(
      adjusted.position[0],
      adjusted.position[1],
      adjusted.position[2]
    );
    refs.controls.target.set(
      adjusted.target[0],
      adjusted.target[1],
      adjusted.target[2]
    );
    refs.camera.fov = clampNum(adjusted.fov || 45, 18, 100);
    refs.camera.updateProjectionMatrix();
    refs.camGoalPos = null;
    refs.camGoalTarget = null;
    refs.camGoalDist = null;
    const prevDamp = refs.controls.enableDamping;
    refs.controls.enableDamping = false;
    refs.controls.update();
    refs.controls.enableDamping = prevDamp;
    if (stateRef.current.sceneState.activeCameraId === 'studio') {
      refs.studioOrbitPose.position.copy(refs.camera.position);
      refs.studioOrbitPose.target.copy(refs.controls.target);
      refs.studioOrbitPose.fov = refs.camera.fov;
      stateRef.current.onUpdateStudioCamera?.({
        position: [
          Number(refs.camera.position.x.toFixed(3)),
          Number(refs.camera.position.y.toFixed(3)),
          Number(refs.camera.position.z.toFixed(3)),
        ],
        target: [
          Number(refs.controls.target.x.toFixed(3)),
          Number(refs.controls.target.y.toFixed(3)),
          Number(refs.controls.target.z.toFixed(3)),
        ],
        fov: Math.round(refs.camera.fov),
      });
    }
    onConsumeInitialCameraPose?.();
  }, [initialCameraPose, currentLevel, sceneState.worldImported, onConsumeInitialCameraPose]);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (
      draggingAssetRef.current ||
      e.dataTransfer.types.includes('application/x-story-asset')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    let asset = draggingAssetRef.current;
    if (!asset) {
      const raw = e.dataTransfer.getData('application/x-story-asset');
      if (raw) {
        try {
          asset = JSON.parse(raw) as StoryAssetPreviewTarget;
        } catch {
          asset = null;
        }
      }
    }
    draggingAssetRef.current = null;
    if (!asset) return;
    e.preventDefault();

    const refs = stageRef.current;
    if (!refs) {
      onDropAssetAt(asset, [0, 0, 0]);
      return;
    }

    const rect = refs.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _raycaster.setFromCamera(_ndc, refs.camera);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    let dropPos: [number, number, number] | null = null;
    const dropTargets: THREE.Object3D[] = [];
    if (
      sceneState.worldImported &&
      (refs.worldHandles?.terrainMesh || refs.worldHandles?.group)
    ) {
      dropTargets.push(refs.worldHandles.terrainMesh ?? refs.worldHandles.group);
    }
    refs.itemGroups.forEach((entry) => {
      if (entry.group.visible && entry.kind === 'object') {
        dropTargets.push(entry.group);
      }
    });
    if (dropTargets.length > 0) {
      const surfaceHits = _raycaster.intersectObjects(dropTargets, true);
      if (surfaceHits.length > 0) {
        const pt = surfaceHits[0].point;
        dropPos = [round2(pt.x), round2(pt.y), round2(pt.z)];
      }
    }
    if (!dropPos) {
      const hit = _raycaster.ray.intersectPlane(_groundPlane, _groundHit);
      const x = hit ? THREE.MathUtils.clamp(round2(hit.x), -25, 25) : 0;
      const z = hit ? THREE.MathUtils.clamp(round2(hit.z), -25, 25) : 0;
      const y =
        sceneState.worldImported && currentLevel
          ? round2(sampleStoryWorldGroundY(currentLevel, x, z))
          : 0;
      dropPos = [x, y, z];
    }
    onDropAssetAt(asset, dropPos);
  };

  const formatHudTriCount = (n: number): string => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 100_000) return `${(n / 1_000).toFixed(1)}k`;
    return n.toLocaleString();
  };

  const activeHudCameraLabel =
    sceneState.activeCameraId === 'studio'
      ? 'Studio Orbit'
      : sceneState.cameras.find((c) => c.id === sceneState.activeCameraId)?.name ?? 'Camera';
  const currentHudSec = playhead * sceneState.duration;
  const hudFps = sceneState.fps ?? 30;
  const resolvedFrameAspect = mobileForcePortraitFrame
    ? { preset: 'instagram' as const, ratio: 9 / 16, label: '9:16' }
    : resolveStoryFrameAspect(sceneState.look);
  const frameRect = computeStoryFrameRect(
    viewportSize.w,
    viewportSize.h,
    resolvedFrameAspect.ratio
  );
  const frameMatteOpacity = isPreviewMode
    ? 1
    : clampNum(sceneState.look.framingMatteOpacity ?? 0.72, 0.25, 1);
  const cinemaSettings = resolveStoryCinemaSettings(sceneState.look);
  const primarySelectedId = selectedIds[0] ?? null;
  const hudSelectedShaft = primarySelectedId
    ? (sceneState.lightShafts ?? []).find((s) => s.id === primarySelectedId) ?? null
    : null;
  const hudSelectedLight =
    !hudSelectedShaft && primarySelectedId
      ? (sceneState.lights ?? []).find((l) => l.id === primarySelectedId) ?? null
      : null;
  const hudSelectedChar =
    !hudSelectedShaft && !hudSelectedLight && primarySelectedId
      ? sceneState.items.find((i) => i.id === primarySelectedId && i.kind === 'character') ?? null
      : null;
  const hudPosePinnedIds: StoryLimbPinId[] = hudSelectedChar
    ? (['leftFoot', 'rightFoot', 'leftHand', 'rightHand'] as StoryLimbPinId[]).filter(
        (pid) => Boolean(hudSelectedChar.poseAssist?.pins?.[pid]?.pinned)
      )
    : [];
  const hudPoseIntent = hudSelectedChar?.poseAssist?.intent ?? 'neutral';
  const hudPosePhysics = hudSelectedChar?.poseAssist?.physicsMode ?? 'off';
  const showMarionetteDock = Boolean(
    !isPreviewMode &&
      !springBoneDrawMode &&
      !shaftDrawState &&
      !liveFaceCamOpen &&
      hudSelectedChar &&
      marionetteMode &&
      onToggleMarionetteMode
  );
  const hudCharHasLivePose = Boolean(
    hudSelectedChar &&
      ((hudSelectedChar.puppetPose && Object.keys(hudSelectedChar.puppetPose).length > 0) ||
        Boolean(hudSelectedChar.handPoses?.left || hudSelectedChar.handPoses?.right) ||
        Boolean(hudSelectedChar.keyframes?.some((k) => Boolean(k.puppetPose || k.handPoses))) ||
        Boolean(
          hudSelectedChar.animationLayers?.some((l) =>
            Boolean(
              (l.puppetPose && Object.keys(l.puppetPose).length > 0) ||
                l.handPoses?.left ||
                l.handPoses?.right
            )
          )
        ))
  );
  const showHudPoseBar = Boolean(
    !isPreviewMode &&
      !springBoneDrawMode &&
      !shaftDrawState &&
      !liveFaceCamOpen &&
      !showMarionetteDock &&
      hudSelectedChar
  );

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      aria-label="Story 3D Viewfinder"
      className={
        isPhoneViewport
          ? 'relative flex-1 min-w-0 min-h-0 bg-[#0A1F13] overflow-hidden select-none'
          : 'relative flex-1 min-w-0 min-h-0 rounded-2xl border-[3px] border-[#365B43] bg-[#0A1F13] overflow-hidden select-none'
      }
    >
      <div ref={mountRef} className="w-full h-full" />
      {cinemaSettings.filmGrainEnabled &&
        cinemaSettings.filmGrainIntensity > 0.005 &&
        viewportSize.w > 0 &&
        viewportSize.h > 0 && (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${viewportSize.w} ${viewportSize.h}`}
            className="pointer-events-none absolute inset-0 w-full h-full z-[7] mix-blend-overlay"
          >
            <defs>
              <filter id="story-cinema-film-grain">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.82"
                  numOctaves="2"
                  stitchTiles="stitch"
                />
                <feColorMatrix type="saturate" values="0" />
              </filter>
            </defs>
            <rect
              x={frameRect ? frameRect.left : 0}
              y={frameRect ? frameRect.top : 0}
              width={frameRect ? frameRect.width : viewportSize.w}
              height={frameRect ? frameRect.height : viewportSize.h}
              filter="url(#story-cinema-film-grain)"
              opacity={clampNum(cinemaSettings.filmGrainIntensity, 0.02, 0.24)}
            />
          </svg>
        )}
      {frameRect && viewportSize.w > 0 && viewportSize.h > 0 && (
        <svg
          aria-label={`Framing Guide ${resolvedFrameAspect.label}`}
          viewBox={`0 0 ${viewportSize.w} ${viewportSize.h}`}
          className="pointer-events-none absolute inset-0 w-full h-full z-[8]"
        >
          <path
            fill="#000000"
            fillOpacity={frameMatteOpacity}
            fillRule="evenodd"
            d={`M0,0 H${viewportSize.w} V${viewportSize.h} H0 Z M${frameRect.left},${frameRect.top} H${frameRect.left + frameRect.width} V${frameRect.top + frameRect.height} H${frameRect.left} Z`}
          />
          {!isPreviewMode && (
            <>
              <rect
                x={frameRect.left + 0.75}
                y={frameRect.top + 0.75}
                width={Math.max(0, frameRect.width - 1.5)}
                height={Math.max(0, frameRect.height - 1.5)}
                fill="none"
                stroke="#F3C454"
                strokeOpacity={0.85}
                strokeWidth={1.5}
              />
              {sceneState.look.framingRuleOfThirds && (
                <g stroke="#FFFFFF" strokeOpacity={0.34} strokeWidth={1} strokeDasharray="4 4">
                  <line
                    x1={frameRect.left + frameRect.width / 3}
                    y1={frameRect.top}
                    x2={frameRect.left + frameRect.width / 3}
                    y2={frameRect.top + frameRect.height}
                  />
                  <line
                    x1={frameRect.left + (frameRect.width * 2) / 3}
                    y1={frameRect.top}
                    x2={frameRect.left + (frameRect.width * 2) / 3}
                    y2={frameRect.top + frameRect.height}
                  />
                  <line
                    x1={frameRect.left}
                    y1={frameRect.top + frameRect.height / 3}
                    x2={frameRect.left + frameRect.width}
                    y2={frameRect.top + frameRect.height / 3}
                  />
                  <line
                    x1={frameRect.left}
                    y1={frameRect.top + (frameRect.height * 2) / 3}
                    x2={frameRect.left + frameRect.width}
                    y2={frameRect.top + (frameRect.height * 2) / 3}
                  />
                </g>
              )}
              <text
                x={frameRect.left + frameRect.width - 8}
                y={frameRect.top + frameRect.height - 8}
                textAnchor="end"
                fill="#F3C454"
                fillOpacity={0.92}
                stroke="#000000"
                strokeOpacity={0.85}
                strokeWidth={2.5}
                paintOrder="stroke"
                fontSize={11}
                fontWeight={800}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {resolvedFrameAspect.label}
              </text>
            </>
          )}
        </svg>
      )}
      {!isPreviewMode && viewportStats && (
        isPhoneViewport ? (
          <div
            aria-label="Viewport Info"
            className="pointer-events-none absolute top-1.5 left-2 right-2 z-10 flex items-center justify-center gap-x-2 text-[10.5px] font-extrabold whitespace-nowrap tabular-nums [text-shadow:0_1px_2px_rgba(0,0,0,0.9),0_0_6px_rgba(0,0,0,0.55)]"
          >
            <span className="text-[#F3C454] font-black max-w-[110px] truncate">
              {selectedCharacterName || 'None'}
            </span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="text-[#38BDF8] font-black max-w-[100px] truncate">
              {activeHudCameraLabel}
            </span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="text-[#34D399] font-black">{currentHudSec.toFixed(2)}s</span>
          </div>
        ) : (
          <div
            aria-label="Viewport Info"
            className="pointer-events-none absolute top-1.5 left-3 right-3 z-10 flex items-center justify-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-extrabold whitespace-nowrap tabular-nums [text-shadow:0_1px_2px_rgba(0,0,0,0.9),0_0_6px_rgba(0,0,0,0.55)]"
          >
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">Char:</span>
              <span className="text-[#F3C454] font-black max-w-[110px] inline-block align-bottom truncate">
                {selectedCharacterName || 'None'}
              </span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">Cam:</span>
              <span className="text-[#38BDF8] font-black max-w-[115px] inline-block align-bottom truncate">
                {activeHudCameraLabel}
              </span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">Tris:</span>
              <span className="text-white font-black">{formatHudTriCount(viewportStats.totalTriangles)}</span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">Sel:</span>
              <span className="text-[#34D399] font-black">{formatHudTriCount(viewportStats.selectedTriangles)}</span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">VRAM:</span>
              <span className="text-[#F3C454] font-black">{viewportStats.vramMb.toFixed(1)} MB</span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span>
              <span className="text-[#B8CEBF] font-bold mr-1">CPU:</span>
              <span className="text-white font-black">{viewportStats.cpuPct}%</span>
            </span>
            <span className="text-white/35" aria-hidden="true">|</span>
            <span title={`Playhead Time: ${currentHudSec.toFixed(2)}s / ${sceneState.duration.toFixed(1)}s @ ${hudFps}fps`}>
              <span className="text-[#B8CEBF] font-bold mr-1">Time:</span>
              <span className="text-[#34D399] font-black">{currentHudSec.toFixed(2)}s</span>
            </span>
          </div>
        )
      )}
      {orthoLockMode !== 'off' && !isPreviewMode && !springBoneDrawMode && !shaftDrawState && (
        <div
          aria-label="Orthographic Profile Lock"
          className="pointer-events-auto absolute top-7 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#F97316]/85 shadow-lg text-[#F3F5FA]"
        >
          <span className="text-[10px] font-black uppercase tracking-wider text-[#FDBA74] whitespace-nowrap">
            Ortho
          </span>
          <div className="inline-flex items-center rounded-lg p-0.5 bg-[#08120C] border border-[#365B43]/80">
            {(
              [
                { id: 'front', label: 'Front' },
                { id: 'left', label: 'Left' },
                { id: 'right', label: 'Right' },
                { id: 'top', label: 'Top' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeOrthoLockMode?.(opt.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black transition-colors whitespace-nowrap ${
                  orthoLockMode === opt.id
                    ? 'bg-[#F97316] text-[#171C18]'
                    : 'text-[#DCE8DC] hover:text-[#FACC15]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {!isPhoneViewport && (
            <span className="text-[10px] font-semibold text-[#9CB0A3] whitespace-nowrap hidden md:inline">
              Drag to Pan · Wheel to Magnify
            </span>
          )}
          <button
            type="button"
            onClick={() => onChangeOrthoLockMode?.('off')}
            title="Exit Orthographic Lock back to free 3D view"
            className="px-2 py-0.5 rounded-md bg-[#1B2F22] border border-[#365B43] text-[10px] font-black text-[#DCE8DC] hover:border-[#FACC15] hover:text-[#FACC15] transition-colors whitespace-nowrap"
          >
            3D
          </button>
        </div>
      )}
      {designerPreview?.active && !isPreviewMode && !springBoneDrawMode && !shaftDrawState && (
        <div
          aria-label="Live Designer Stage Preview Controls"
          className={`pointer-events-auto absolute ${
            orthoLockMode !== 'off' ? 'top-16' : 'top-7'
          } left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#F3C454]/85 shadow-xl text-[#F3F5FA] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
        >
          <span className="inline-flex items-center gap-1.5 pr-1.5 border-r border-[#365B43]/80 shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#F3C454] shadow-[0_0_8px_#F3C454]" />
            <span className="text-[10px] font-black uppercase tracking-wider text-[#F3C454] whitespace-nowrap">
              {designerPreview.kind === 'walk'
                ? 'Walk'
                : designerPreview.kind === 'action'
                ? 'Action'
                : 'Gesture'}
            </span>
            <span className="text-[10.5px] font-bold text-[#DCE8DC] max-w-[110px] truncate hidden sm:inline">
              {designerPreview.label}
            </span>
          </span>

          <button
            type="button"
            onClick={() => designerPreview.onPlayStateChange?.(!designerPreview.playing)}
            title={designerPreview.playing ? 'Pause live preview' : 'Play live preview'}
            className={`px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 shrink-0 transition-colors ${
              designerPreview.playing
                ? 'bg-[#F3C454] text-[#171C18]'
                : 'bg-[#2E7D4F] text-white hover:bg-[#35915B]'
            }`}
          >
            {designerPreview.playing ? <Pause size={10} /> : <Play size={10} />}
            <span>{designerPreview.playing ? 'Pause' : 'Play'}</span>
          </button>

          <div className="inline-flex items-center rounded-lg p-0.5 bg-[#08120C] border border-[#365B43]/80 shrink-0">
            {(
              [
                { id: 'front', label: 'Front' },
                { id: 'side', label: 'Side' },
                { id: 'threeQuarter', label: '3/4' },
              ] as const
            ).map((ang) => (
              <button
                key={ang.id}
                type="button"
                onClick={() =>
                  viewportActionsRef.current?.focusDesignerAngle?.(
                    designerPreview.characterId,
                    ang.id
                  )
                }
                title={`Frame character ${ang.label} view`}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-black text-[#DCE8DC] hover:bg-[#1B2F22] hover:text-[#F3C454] transition-colors whitespace-nowrap"
              >
                {ang.label}
              </button>
            ))}
          </div>

          {onChangeDesignerSlowMo && (
            <div className="inline-flex items-center rounded-lg p-0.5 bg-[#08120C] border border-[#365B43]/80 shrink-0">
              {([1, 0.5, 0.25, 0.1] as const).map((rate) => {
                const activeRate = Math.abs(designerPreview.slowMo - rate) < 0.02;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onChangeDesignerSlowMo(rate)}
                    title={`Preview speed ${rate}x`}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black transition-colors whitespace-nowrap ${
                      activeRate
                        ? 'bg-[#F3C454] text-[#171C18]'
                        : 'text-[#DCE8DC] hover:text-[#F3C454]'
                    }`}
                  >
                    {rate === 1 ? '1x' : `${rate}x`}
                  </button>
                );
              })}
            </div>
          )}

          {onToggleDesignerSoloStage && (
            <button
              type="button"
              onClick={onToggleDesignerSoloStage}
              title={
                designerPreview.soloStage
                  ? 'Show full scene props & actors'
                  : 'Solo preview character cleanly (hides other scene props)'
              }
              className={`px-2 py-0.5 rounded-md text-[10px] font-black border shrink-0 transition-colors whitespace-nowrap ${
                designerPreview.soloStage
                  ? 'bg-[#F97316] text-[#171C18] border-[#FDBA74]'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
              }`}
            >
              Solo
            </button>
          )}

          {onExitDesignerPreview && (
            <button
              type="button"
              onClick={onExitDesignerPreview}
              title="Resume normal scene playback & restore timeline pose"
              className="px-2 py-0.5 rounded-md bg-[#1B2F22] border border-[#365B43] text-[10px] font-black text-[#DCE8DC] hover:border-[#F3C454] hover:text-[#F3C454] inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap"
            >
              <X size={10} />
              <span>Done</span>
            </button>
          )}
        </div>
      )}
      {springBoneDrawMode && !isPreviewMode && (
        <div className="pointer-events-auto absolute top-7 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0D1A12]/95 border-2 border-[#F3C454] shadow-lg text-[#F3F5FA]">
          <span className="text-[11px] font-black tracking-wide text-[#F3C454] uppercase">
            Draw Spring Bone
          </span>
          <span className="text-[11px] font-semibold text-[#DCE8DC]">
            Drag Root → Tip ({springBoneDrawSegments} segments)
          </span>
          <button
            type="button"
            onClick={() => onCancelSpringBoneDrawMode?.()}
            className="px-2 py-0.5 rounded-md bg-[#1B2F22] border border-[#365B43] text-[10px] font-black text-[#DCE8DC] hover:border-[#F3C454] hover:text-[#F3C454] transition-colors"
          >
            Esc
          </button>
        </div>
      )}
      {shaftDrawState && !isPreviewMode && (
        <div className="pointer-events-auto absolute top-7 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0D1A12]/92 backdrop-blur-md border border-[#F3C454] shadow-lg text-[#F3F5FA] whitespace-nowrap">
          <Crosshair size={13} className="text-[#F3C454] shrink-0" />
          <span className="text-[11px] font-bold text-[#F3F5FA]">
            {shaftDrawState.step === 'target'
              ? 'Step 1 · Click where the beam lands'
              : 'Step 2 · Click where the light comes from'}
          </span>
          <button
            type="button"
            onClick={() => onCancelShaftDraw?.()}
            className="px-2 py-0.5 rounded-md bg-[#1B2F22] border border-[#365B43] text-[10px] font-bold text-[#DCE8DC] hover:border-[#F3C454] hover:text-[#F3C454] transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
      {!isPreviewMode && !springBoneDrawMode && !shaftDrawState && hudSelectedShaft && onUpdateLightShaft && (
        <div
          aria-label="Light Shaft Quick Controls"
          className={
            isPhoneViewport
              ? 'pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-16px)] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
              : 'pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1A12]/88 backdrop-blur-md border border-[#365B43] shadow-lg text-[#F3F5FA]'
          }
        >
          <div className="flex items-center gap-1.5 min-w-0 pr-1 border-r border-[#365B43]/80">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
              style={{ backgroundColor: hudSelectedShaft.color }}
            />
            <span className="text-[11px] font-bold truncate max-w-[110px] text-[#F3F5FA]">
              {hudSelectedShaft.name}
            </span>
          </div>

          {!hudSelectedShaft.locked && (
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#08120C] border border-[#2A4735] shrink-0">
              {(
                [
                  { id: 'whole', label: 'Whole' },
                  { id: 'target', label: 'Target' },
                  { id: 'source', label: 'Source' },
                ] as const
              ).map((opt) => {
                const active = shaftHandleMode === opt.id && transformTool !== 'rotate';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeShaftHandleMode?.(opt.id);
                      if (transformTool === 'select' || transformTool === 'rotate') {
                        onChangeTransformTool?.('move');
                      }
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#F3C454] text-[#121A14]'
                        : 'text-[#C6DACB] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {!hudSelectedShaft.locked && onChangeTransformTool && (
            <button
              type="button"
              onClick={() =>
                onChangeTransformTool(transformTool === 'rotate' ? 'move' : 'rotate')
              }
              title={transformTool === 'rotate' ? 'Switch back to Move arrows' : 'Tilt beam angle (E)'}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                transformTool === 'rotate'
                  ? 'bg-[#F3C454] text-[#121A14] border-[#F3C454]'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
              }`}
            >
              {transformTool === 'rotate' ? <Move size={11} /> : <RotateCw size={11} />}
              <span>{transformTool === 'rotate' ? 'Move' : 'Tilt'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateLightShaft(hudSelectedShaft.id, {
                sourceMode: hudSelectedShaft.sourceMode === 'sun' ? 'customLine' : 'sun',
              })
            }
            title={
              hudSelectedShaft.sourceMode === 'sun'
                ? 'Switch to Custom Beam endpoints'
                : 'Lock direction to scene sun'
            }
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
              hudSelectedShaft.sourceMode === 'sun'
                ? 'bg-[#1C3626] text-[#F3C454] border-[#3E6D50] hover:border-[#F3C454]'
                : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
            }`}
          >
            {hudSelectedShaft.sourceMode === 'sun' ? <Sun size={11} /> : <Crosshair size={11} />}
            <span>{hudSelectedShaft.sourceMode === 'sun' ? 'Follow Sun' : 'Custom Beam'}</span>
          </button>

          {onToggleLightIcons && (
            <button
              type="button"
              onClick={onToggleLightIcons}
              title={
                sceneState.showLightIcons === false
                  ? 'Show source & target icons'
                  : 'Hide source & target icons (keeps beam lit)'
              }
              aria-label={
                sceneState.showLightIcons === false
                  ? 'Show light icons'
                  : 'Hide light icons'
              }
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                sceneState.showLightIcons === false
                  ? 'bg-[#F3C454] text-[#121A14] border-[#F3C454]'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
              }`}
            >
              {sceneState.showLightIcons === false ? (
                <>
                  <LightbulbOff size={11} />
                  <span>Icons Off</span>
                </>
              ) : (
                <>
                  <Lightbulb size={11} />
                  <span>Hide Icon</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateLightShaft(hudSelectedShaft.id, { enabled: !hudSelectedShaft.enabled })
            }
            title={hudSelectedShaft.enabled ? 'Turn shaft light off' : 'Turn shaft light on'}
            aria-label={hudSelectedShaft.enabled ? 'Turn shaft light off' : 'Turn shaft light on'}
            className="p-1.5 rounded-lg bg-[#15261B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] hover:text-[#F3C454] transition-colors shrink-0"
          >
            {hudSelectedShaft.enabled ? <Eye size={12} /> : <EyeOff size={12} className="opacity-55" />}
          </button>
        </div>
      )}
      {!isPreviewMode && !springBoneDrawMode && !shaftDrawState && hudSelectedLight && (
        <div
          aria-label="Light Quick Controls"
          className={
            isPhoneViewport
              ? 'pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-16px)] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
              : 'pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0D1A12]/88 backdrop-blur-md border border-[#365B43] shadow-lg text-[#F3F5FA]'
          }
        >
          <div className="flex items-center gap-1.5 min-w-0 pr-1 border-r border-[#365B43]/80">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
              style={{ backgroundColor: hudSelectedLight.color }}
            />
            <span className="text-[11px] font-bold truncate max-w-[115px] text-[#F3F5FA]">
              {hudSelectedLight.name}
            </span>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#08120C] border border-[#2A4735] shrink-0">
            {(
              [
                { id: 'directional', label: 'Directional' },
                { id: 'point', label: 'Point' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateLight(hudSelectedLight.id, { kind: opt.id })}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  hudSelectedLight.kind === opt.id
                    ? 'bg-[#F3C454] text-[#121A14]'
                    : 'text-[#C6DACB] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {onToggleSoloLight && (
            <button
              type="button"
              onClick={() => onToggleSoloLight(hudSelectedLight.id)}
              title={
                sceneState.look.soloLightId === hudSelectedLight.id
                  ? 'Exit solo lighting'
                  : 'Solo this light'
              }
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                sceneState.look.soloLightId === hudSelectedLight.id
                  ? 'bg-[#F3C454] text-[#121A14] border-[#F3C454]'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
              }`}
            >
              {sceneState.look.soloLightId === hudSelectedLight.id ? 'Solo On' : 'Solo'}
            </button>
          )}

          {onToggleLightIcons && (
            <button
              type="button"
              onClick={onToggleLightIcons}
              title={
                sceneState.showLightIcons === false
                  ? 'Show source light icon'
                  : 'Hide source light icon (keeps light on)'
              }
              aria-label={
                sceneState.showLightIcons === false
                  ? 'Show light icons'
                  : 'Hide light icons'
              }
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                sceneState.showLightIcons === false
                  ? 'bg-[#F3C454] text-[#121A14] border-[#F3C454]'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
              }`}
            >
              {sceneState.showLightIcons === false ? (
                <>
                  <LightbulbOff size={11} />
                  <span>Icons Off</span>
                </>
              ) : (
                <>
                  <Lightbulb size={11} />
                  <span>Hide Icon</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateLight(hudSelectedLight.id, { visible: !hudSelectedLight.visible })
            }
            title={hudSelectedLight.visible ? 'Turn light off' : 'Turn light on'}
            aria-label={hudSelectedLight.visible ? 'Turn light off' : 'Turn light on'}
            className="p-1.5 rounded-lg bg-[#15261B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] hover:text-[#F3C454] transition-colors shrink-0"
          >
            {hudSelectedLight.visible ? <Eye size={12} /> : <EyeOff size={12} className="opacity-55" />}
          </button>
        </div>
      )}
      {showHudPoseBar && hudSelectedChar && (() => {
        const selectedLimbPinId = puppetPartToLimbPin(selectedPuppetPart);
        const selectedLimbPinned = Boolean(
          selectedLimbPinId && hudSelectedChar.poseAssist?.pins?.[selectedLimbPinId]?.pinned
        );
        return (
        <div
          aria-label="Pose Assist Quick Controls"
          className="pointer-events-auto absolute bottom-3 left-3 z-20 max-w-[calc(100%-24px)] flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA]"
        >
          {onToggleMarionetteMode && (
            <button
              type="button"
              onClick={() => onToggleMarionetteMode()}
              title="Enter Live Poser — hide heavy gizmos and drag floating joint dots with full-body reach"
              className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 border bg-[#15261B] text-[#F3C454] border-[#365B43] hover:border-[#F3C454] transition-colors whitespace-nowrap"
            >
              <Hand size={10} />
              <span>Live Poser</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowControllerDots((v) => !v)}
            title={
              showControllerDots
                ? 'Hide subtle body-part joint dots in Controller Posing mode'
                : 'Show subtle body-part joint dots so you can click any joint to attach the 3D controller'
            }
            className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
              showControllerDots
                ? 'bg-[#2BB673]/18 text-[#A7F3D0] border-[#2BB673]/60 hover:border-[#2BB673]'
                : 'bg-[#15261B] text-[#8EA594] border-[#365B43]/80 hover:border-[#DCE8DC] hover:text-[#DCE8DC]'
            }`}
          >
            <CircleDot size={10} />
            <span>Joint Dots</span>
          </button>
          {showControllerDots && marionetteHoverLabel && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#15261B] border border-[#F3C454]/40 text-[10px] font-bold text-[#F3C454] whitespace-nowrap">
              {marionetteHoverLabel}
            </span>
          )}
          {selectedLimbPinId && onToggleLimbPin && (
            <button
              type="button"
              {...hoverBind('poseLimbPins')}
              onClick={() => onToggleLimbPin(hudSelectedChar.id, selectedLimbPinId)}
              title={`${selectedLimbPinned ? 'Unpin' : 'Pin'} ${LIMB_PIN_LABELS[selectedLimbPinId]} (Shortcut: P · or double-click limb in 3D)`}
              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
                selectedLimbPinned
                  ? 'bg-[#2BB673]/25 text-[#6EE7B7] border-[#2BB673] hover:bg-[#2BB673]/35'
                  : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
              }`}
            >
              <Pin size={10} className={selectedLimbPinned ? 'rotate-45 text-[#2BB673]' : 'opacity-75'} />
              <span>{selectedLimbPinned ? `${LIMB_PIN_LABELS[selectedLimbPinId]} Pinned` : `Pin ${LIMB_PIN_LABELS[selectedLimbPinId]}`}</span>
              <kbd className="ml-0.5 px-1 py-0 rounded bg-[#0A1710] border border-[#365B43] text-[9px] font-mono text-[#F3C454]">
                P
              </kbd>
            </button>
          )}

          {hudPosePinnedIds.length > 0 &&
            !(hudPosePinnedIds.length === 1 && hudPosePinnedIds[0] === selectedLimbPinId) && (
            <div
              {...hoverBind('poseLimbPins')}
              className="flex items-center gap-1 pr-1.5 border-r border-[#365B43]/80"
            >
              <Pin size={11} className="text-[#2BB673] rotate-45 shrink-0" />
              <span className="text-[10.5px] font-extrabold text-[#DCE8DC] whitespace-nowrap">
                {hudPosePinnedIds.length === 1
                  ? `${LIMB_PIN_LABELS[hudPosePinnedIds[0]]} pinned`
                  : `${hudPosePinnedIds.length} limbs pinned`}
              </span>
              {hudPosePinnedIds.length === 1 && onToggleLimbPin ? (
                <button
                  type="button"
                  onClick={() => onToggleLimbPin(hudSelectedChar.id, hudPosePinnedIds[0])}
                  title="Release this limb pin"
                  className="ml-0.5 px-1.5 py-0.5 rounded-md bg-[#15261B] hover:bg-[#1E3626] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold text-[#F3C454] transition-colors whitespace-nowrap"
                >
                  Unpin
                </button>
              ) : onUnpinAllLimbs ? (
                <button
                  type="button"
                  onClick={() => onUnpinAllLimbs(hudSelectedChar.id)}
                  title="Release all pinned hands & feet (Shift+P)"
                  className="ml-0.5 px-1.5 py-0.5 rounded-md bg-[#15261B] hover:bg-[#1E3626] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold text-[#F3C454] transition-colors whitespace-nowrap"
                >
                  Unpin All
                </button>
              ) : null}
            </div>
          )}

          <button
            type="button"
            {...hoverBind('poseJointLimits')}
            onClick={() =>
              onUpdateSceneItem(hudSelectedChar.id, {
                puppetClamp: !(hudSelectedChar.puppetClamp !== false),
              })
            }
            title={
              hudSelectedChar.puppetClamp !== false
                ? 'Natural Bipedal Limits active — click to unlock Free rotation'
                : 'Free Rotation active — click to restore Natural Bipedal Limits'
            }
            className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
              hudSelectedChar.puppetClamp !== false
                ? 'bg-[#2BB673]/20 text-[#6EE7B7] border-[#2BB673]/70 hover:border-[#2BB673]'
                : 'bg-[#F3C454]/20 text-[#F3C454] border-[#F3C454]/70 hover:border-[#F3C454]'
            }`}
          >
            {hudSelectedChar.puppetClamp !== false ? <Lock size={10} /> : <Unlock size={10} />}
            <span>{hudSelectedChar.puppetClamp !== false ? 'Natural' : 'Free'}</span>
          </button>

          {hudPoseIntent !== 'neutral' && (
            <button
              type="button"
              {...hoverBind('poseIntent')}
              onClick={() =>
                onUpdateSceneItem(hudSelectedChar.id, {
                  poseAssist: {
                    ...(hudSelectedChar.poseAssist ?? {}),
                    intent: 'neutral',
                  },
                })
              }
              title={`Pose Intent: ${hudPoseIntent} — click to reset back to Neutral`}
              className="px-2 py-0.5 rounded-lg bg-[#15261B] hover:bg-[#1E3626] border border-[#365B43] hover:border-[#F3C454] text-[10.5px] font-bold text-[#F3C454] capitalize transition-colors whitespace-nowrap"
            >
              {hudPoseIntent} ×
            </button>
          )}

          {hudPosePhysics === 'ragdoll' && onCaptureRagdollPose && (
            <button
              type="button"
              {...hoverBind('poseCaptureRagdoll')}
              onClick={() => onCaptureRagdollPose(hudSelectedChar.id)}
              title="Snapshot this live Ragdoll collapse into editable joints & keyframes"
              className="px-2 py-0.5 rounded-lg bg-[#F3C454] hover:bg-[#F7D275] text-[#171C18] border border-[#171C18]/40 text-[10.5px] font-black inline-flex items-center gap-1 shadow-sm transition-colors whitespace-nowrap"
            >
              <Camera size={10} />
              <span>Capture Pose</span>
            </button>
          )}

          {onSaveCharacterPose && (
            <StoryViewportPoseControls
              compact
              charId={hudSelectedChar.id}
              charName={hudSelectedChar.name}
              savedPoseCount={activeCharacterSavedPoseCount}
              onSavePose={onSaveCharacterPose}
              onResetPose={onResetCharacterPose}
              onOpenPosesInAssets={onOpenPosesInAssets}
            />
          )}
        </div>
        );
      })()}
      {showMarionetteDock && hudSelectedChar && (() => {
        const handsPinned = Boolean(
          hudSelectedChar.poseAssist?.pins?.leftHand?.pinned &&
            hudSelectedChar.poseAssist?.pins?.rightHand?.pinned
        );
        const leftFootPinned = Boolean(hudSelectedChar.poseAssist?.pins?.leftFoot?.pinned);
        const rightFootPinned = Boolean(hudSelectedChar.poseAssist?.pins?.rightFoot?.pinned);
        const feetPinned = leftFootPinned && rightFootPinned;
        const singleFootPinned = leftFootPinned !== rightFootPinned;
        const activePartDef =
          (marionetteDraggingPart
            ? MARIONETTE_DOT_DEFS.find((d) => d.partId === marionetteDraggingPart)
            : null) ??
          (selectedPuppetPart
            ? MARIONETTE_DOT_DEFS.find((d) => d.partId === selectedPuppetPart)
            : null);
        const activeLabel =
          (marionetteDraggingPart ? activePartDef?.label : null) ??
          marionetteHoverLabel ??
          activePartDef?.label ??
          hudSelectedChar.name;
        const hudTargetLayer = getActiveTargetLayer(hudSelectedChar);
        const hudLiveEval = hudTargetLayer.isBase
          ? evaluateLayeredCharacterMotionAndFace(
              hudSelectedChar,
              playhead,
              Math.max(1, sceneState.duration || 12)
            )
          : null;
        const hudActivePose = hudLiveEval?.puppetPose ?? hudTargetLayer.puppetPose;
        const hudActiveHands =
          hudLiveEval?.handPoses ?? hudTargetLayer.handPoses ?? hudSelectedChar.handPoses;
        const isHudCharGrounded = isPuppetPoseSeatedOrReclined(hudActivePose);
        const canSmooth = hudSelectedChar.keyframes.length >= 3;
        const onionLabel =
          marionetteOnionMode === 'drag'
            ? 'Drag'
            : marionetteOnionMode === 'always'
            ? 'On'
            : 'Off';

        return (
          <div
            aria-label="Live Poser Controls"
            className={
              isPhoneViewport
                ? 'pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-16px)] w-full flex flex-col items-center gap-1'
                : 'pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] flex flex-col items-center gap-1'
            }
          >
            {!marionetteDockCollapsed && !isPhoneViewport && (
              <div className="text-[10.5px] font-semibold text-[#D6E7DB] whitespace-nowrap [text-shadow:0_1px_3px_rgba(0,0,0,0.92)]">
                <span className="text-[#F3C454] font-bold">{activeLabel}</span>
                <span className="mx-1.5 text-white/35">·</span>
                <span>Drag dot to pose</span>
                <span className="mx-1.5 text-white/35">·</span>
                <span>Shift = depth</span>
                <span className="mx-1.5 text-white/35">·</span>
                <span>Double-click hand/foot to pin</span>
              </div>
            )}

            {marionetteDockCollapsed ? (
              <div className="pointer-events-auto flex items-center gap-1 px-2 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA]">
                <button
                  type="button"
                  onClick={() => setMarionetteDockCollapsed(false)}
                  title="Expand Live Poser controls"
                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 text-[#F3C454] hover:bg-[#15261B] transition-colors whitespace-nowrap"
                >
                  <ChevronUp size={11} />
                  <span>Live Poser</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleMarionetteMode?.()}
                  title="Exit Live Poser"
                  className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold text-[#B8CEBF] hover:text-white hover:bg-[#15261B] transition-colors whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            ) : isPhoneViewport ? (
              <div ref={mobilePoserMoreRef} className="pointer-events-auto relative max-w-full flex flex-col items-center">
                {mobilePoserMoreOpen && (
                  <div
                    role="menu"
                    aria-label="More Live Poser Controls"
                    className="absolute bottom-full mb-2 right-0 z-30 w-56 p-2 rounded-2xl bg-[#0D1A12]/98 border-2 border-[#365B43] shadow-2xl flex flex-col gap-1.5 text-[#F3F5FA]"
                  >
                    <div className="px-1.5 pb-1 border-b border-[#243F2F] flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#9CB0A3]">
                      <span>More Controls</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMobilePoserMoreOpen(false);
                          setMarionetteDockCollapsed(true);
                        }}
                        className="text-[#F3C454] hover:text-white inline-flex items-center gap-0.5"
                      >
                        <ChevronDown size={11} />
                        <span>Minimize</span>
                      </button>
                    </div>

                    {hudSelectedChar.poseAssist?.smartSnap?.enabled && (() => {
                      const ssHud = normalizeSmartSnapSettings(hudSelectedChar.poseAssist?.smartSnap);
                      const hudDef =
                        ssHud.targetAnchor && ssHud.targetAnchor !== 'auto'
                          ? CONTACT_ANCHOR_BY_ID[ssHud.targetAnchor]
                          : null;
                      const hudSnapText =
                        ssHud.targetAnchor === 'auto'
                          ? 'Nearest'
                          : hudDef
                          ? hudDef.shortLabel
                          : 'Free';
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSceneItem(hudSelectedChar.id, {
                              poseAssist: {
                                ...(hudSelectedChar.poseAssist ?? {}),
                                smartSnap: { ...ssHud, enabled: false },
                              },
                            });
                            setMobilePoserMoreOpen(false);
                          }}
                          className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#2B2412] border border-[#F3C454]/70 text-[#F3C454] text-[11px] font-bold flex items-center justify-between"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Magnet size={12} />
                            <span>Snap: {hudSnapText}</span>
                          </span>
                          <span className="text-[10px] opacity-80">Turn off</span>
                        </button>
                      );
                    })()}

                    {singleFootPinned && onSwapPlantedFoot && (
                      <button
                        type="button"
                        onClick={() => {
                          onSwapPlantedFoot(hudSelectedChar.id);
                          setMobilePoserMoreOpen(false);
                        }}
                        className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#2BB673]/25 border border-[#2BB673] text-[#6EE7B7] text-[11px] font-bold flex items-center gap-1.5"
                      >
                        <ArrowLeftRight size={12} />
                        <span>Swap Planted Foot</span>
                      </button>
                    )}

                    {hudPosePinnedIds.length > 0 && (onKeyLimbPins || onUnpinAllLimbs) && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {onKeyLimbPins && (
                          <button
                            type="button"
                            onClick={() => {
                              onKeyLimbPins(hudSelectedChar.id);
                              setMobilePoserMoreOpen(false);
                            }}
                            className="min-h-[36px] px-2 rounded-xl bg-[#15261B] border border-[#365B43] text-[#F3C454] text-[11px] font-bold"
                          >
                            Key Pins
                          </button>
                        )}
                        {onUnpinAllLimbs && (
                          <button
                            type="button"
                            onClick={() => {
                              onUnpinAllLimbs(hudSelectedChar.id);
                              setMobilePoserMoreOpen(false);
                            }}
                            className="min-h-[36px] px-2 rounded-xl bg-[#15261B] border border-[#365B43] text-[#DCE8DC] text-[11px] font-bold"
                          >
                            Clear Pins
                          </button>
                        )}
                      </div>
                    )}

                    {onSmoothPuppetKeyframes && (
                      <button
                        type="button"
                        disabled={!canSmooth}
                        onClick={() => {
                          onSmoothPuppetKeyframes(hudSelectedChar.id);
                          setMobilePoserMoreOpen(false);
                        }}
                        className={`w-full min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-between ${
                          canSmooth
                            ? 'bg-[#15261B] border-[#365B43] text-[#DCE8DC]'
                            : 'bg-[#101E15] border-[#243C2D] text-[#607968] cursor-not-allowed'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Activity size={12} />
                          <span>Smooth Keyframes</span>
                        </span>
                      </button>
                    )}

                    {onCycleMarionetteOnionMode && (
                      <button
                        type="button"
                        onClick={onCycleMarionetteOnionMode}
                        className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#15261B] border border-[#365B43] text-[#DCE8DC] text-[11px] font-bold flex items-center justify-between"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Ghost size={12} />
                          <span>Onion-Skin</span>
                        </span>
                        <span className="text-[10px] font-black text-[#F3C454] uppercase">{onionLabel}</span>
                      </button>
                    )}

                    {onToggleMarionetteShowTrail && (
                      <button
                        type="button"
                        onClick={onToggleMarionetteShowTrail}
                        className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#15261B] border border-[#365B43] text-[#DCE8DC] text-[11px] font-bold flex items-center justify-between"
                      >
                        <span>Motion Trail</span>
                        <span className={`text-[10px] font-black uppercase ${marionetteShowTrail ? 'text-[#6EE7B7]' : 'text-[#8EA797]'}`}>
                          {marionetteShowTrail ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {onSaveCharacterPose && (
                      <div className="pt-1.5 border-t border-[#243F2F] flex justify-center">
                        <StoryViewportPoseControls
                          charId={hudSelectedChar.id}
                          charName={hudSelectedChar.name}
                          savedPoseCount={activeCharacterSavedPoseCount}
                          onSavePose={onSaveCharacterPose}
                          onResetPose={onResetCharacterPose}
                          onOpenPosesInAssets={onOpenPosesInAssets}
                        />
                      </div>
                    )}
                  </div>
                )}

                {mirrorMenuOpen && (onMirrorFullPuppetPose || onCopyPuppetPoseSide) && (
                  <div
                    ref={mirrorMenuRef}
                    role="menu"
                    aria-label="Mirror Pose Actions"
                    className="absolute bottom-full mb-2 right-0 z-30 w-44 p-1.5 rounded-xl bg-[#0D1A12]/98 border-2 border-[#365B43] shadow-2xl flex flex-col gap-1"
                  >
                    {onCopyPuppetPoseSide && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMirrorMenuOpen(false);
                            onCopyPuppetPoseSide(hudSelectedChar.id, 'left');
                          }}
                          className="w-full min-h-[36px] px-2.5 rounded-lg text-left text-[11px] font-bold text-[#DCE8DC] flex items-center justify-between"
                        >
                          <span>Match L → R</span>
                          <span className="text-[9.5px] text-[#8EA797]">Copy</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMirrorMenuOpen(false);
                            onCopyPuppetPoseSide(hudSelectedChar.id, 'right');
                          }}
                          className="w-full min-h-[36px] px-2.5 rounded-lg text-left text-[11px] font-bold text-[#DCE8DC] flex items-center justify-between"
                        >
                          <span>Match R → L</span>
                          <span className="text-[9.5px] text-[#8EA797]">Copy</span>
                        </button>
                      </>
                    )}
                    {onMirrorFullPuppetPose && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMirrorMenuOpen(false);
                          onMirrorFullPuppetPose(hudSelectedChar.id);
                        }}
                        className="w-full min-h-[36px] px-2.5 rounded-lg text-left text-[11px] font-bold text-[#DCE8DC] flex items-center justify-between border-t border-[#243F2F]"
                      >
                        <span>Swap L ↔ R</span>
                        <span className="text-[9.5px] text-[#8EA797]">Flip</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1 px-1 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA]">
                  <button
                    type="button"
                    onClick={() => onToggleMarionetteMode?.()}
                    aria-label="Exit Live Poser"
                    className="h-9 px-2 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center bg-[#F3C454] text-[#121A14] border border-[#F3C454] whitespace-nowrap shrink-0"
                  >
                    Done
                  </button>

                  {onToggleMarionetteFullBodyReach && (
                    <button
                      type="button"
                      onClick={onToggleMarionetteFullBodyReach}
                      aria-label="Toggle Full-Body Reach"
                      className={`h-9 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border whitespace-nowrap shrink-0 ${
                        marionetteFullBodyReach
                          ? isHudCharGrounded
                            ? 'bg-[#15261B] text-[#9BC4AA] border-[#365B43]/80'
                            : 'bg-[#1C3626] text-[#86EFAC] border-[#2BB673]/70'
                          : 'bg-[#15261B] text-[#B8CEBF] border-[#365B43]'
                      }`}
                    >
                      <Sparkles size={10} />
                      <span>
                        {marionetteFullBodyReach
                          ? isHudCharGrounded
                            ? 'Ground'
                            : 'Body'
                          : 'Limb'}
                      </span>
                    </button>
                  )}

                  {onSetLimbPinsBatch && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onSetLimbPinsBatch(
                            hudSelectedChar.id,
                            ['leftHand', 'rightHand'],
                            !handsPinned
                          )
                        }
                        aria-label={handsPinned ? 'Release hand pins' : 'Pin both hands'}
                        className={`h-9 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 border whitespace-nowrap shrink-0 ${
                          handsPinned
                            ? 'bg-[#F3C454]/20 text-[#F3C454] border-[#F3C454]/75'
                            : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        <Pin size={10} className={handsPinned ? 'rotate-45' : 'opacity-75'} />
                        <span>H</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSetLimbPinsBatch(
                            hudSelectedChar.id,
                            ['leftFoot', 'rightFoot'],
                            !feetPinned
                          )
                        }
                        aria-label={feetPinned ? 'Release foot pins' : 'Pin both feet'}
                        className={`h-9 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 border whitespace-nowrap shrink-0 ${
                          feetPinned
                            ? 'bg-[#2BB673]/25 text-[#6EE7B7] border-[#2BB673]'
                            : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        <Pin size={10} className={feetPinned ? 'rotate-45' : 'opacity-75'} />
                        <span>F</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSceneItem(hudSelectedChar.id, {
                        puppetSymmetry: !hudSelectedChar.puppetSymmetry,
                      })
                    }
                    aria-label="Live Symmetry"
                    aria-pressed={Boolean(hudSelectedChar.puppetSymmetry)}
                    className={`w-9 h-9 rounded-lg inline-flex items-center justify-center border shrink-0 ${
                      hudSelectedChar.puppetSymmetry
                        ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
                        : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                    }`}
                  >
                    <FlipHorizontal2 size={13} />
                  </button>

                  {(onMirrorFullPuppetPose || onCopyPuppetPoseSide) && (() => {
                    const preferredFrom = detectPreferredMirrorSourceSide(
                      hudActivePose,
                      hudActiveHands,
                      selectedPuppetPart ?? null
                    );
                    const dirText = preferredFrom === 'left' ? 'L → R' : 'R → L';
                    return (
                      <div className="inline-flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setMirrorMenuOpen(false);
                            setMobilePoserMoreOpen(false);
                            if (onCopyPuppetPoseSide) {
                              onCopyPuppetPoseSide(hudSelectedChar.id, preferredFrom);
                            } else {
                              onMirrorFullPuppetPose?.(hudSelectedChar.id);
                            }
                            setMirrorFeedback(dirText);
                            if (mirrorFeedbackTimerRef.current !== null) {
                              window.clearTimeout(mirrorFeedbackTimerRef.current);
                            }
                            mirrorFeedbackTimerRef.current = window.setTimeout(() => {
                              setMirrorFeedback(null);
                              mirrorFeedbackTimerRef.current = null;
                            }, 1400);
                          }}
                          className={`h-9 pl-1.5 pr-1 rounded-l-lg text-[10px] font-bold inline-flex items-center border border-r-0 whitespace-nowrap shrink-0 ${
                            mirrorFeedback
                              ? 'bg-[#2BB673]/30 text-[#6EE7B7] border-[#2BB673]'
                              : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                          }`}
                        >
                          <span>{mirrorFeedback ?? 'Mirror'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobilePoserMoreOpen(false);
                            setMirrorMenuOpen((v) => !v);
                          }}
                          aria-label="Mirror options"
                          aria-expanded={mirrorMenuOpen}
                          className={`h-9 px-1 rounded-r-lg inline-flex items-center border shrink-0 ${
                            mirrorMenuOpen
                              ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
                              : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                          }`}
                        >
                          <ChevronUp size={10} />
                        </button>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => {
                      setMirrorMenuOpen(false);
                      setMobilePoserMoreOpen((v) => !v);
                    }}
                    aria-label="More Live Poser controls"
                    aria-expanded={mobilePoserMoreOpen}
                    className={`w-9 h-9 rounded-lg inline-flex items-center justify-center border shrink-0 ${
                      mobilePoserMoreOpen
                        ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
                        : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43]'
                    }`}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-1 px-2 py-1 rounded-xl bg-[#0D1A12]/95 border border-[#365B43] shadow-lg text-[#F3F5FA]">
                <button
                  type="button"
                  onClick={() => onToggleMarionetteMode?.()}
                  title="Exit Live Poser and restore standard 3D controllers"
                  className="px-2 py-1 rounded-lg text-[10.5px] font-black inline-flex items-center gap-1 bg-[#F3C454] text-[#121A14] border border-[#F3C454] hover:bg-[#F7D275] transition-colors whitespace-nowrap shrink-0"
                >
                  <Hand size={11} />
                  <span>Live Poser</span>
                </button>

                {onToggleMarionetteFullBodyReach && (
                  <button
                    type="button"
                    onClick={onToggleMarionetteFullBodyReach}
                    title={
                      marionetteFullBodyReach
                        ? isHudCharGrounded
                          ? 'Grounded — torso & hips stay planted while seated or lying down so dragging hands or feet never lifts the body (click to switch to Limb IK only)'
                          : 'Full-Body Reach ON — dragging hands or head pulls shoulders, chest, and hips naturally'
                        : 'Limb IK only — dragging a dot moves only that limb chain'
                    }
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                      marionetteFullBodyReach
                        ? isHudCharGrounded
                          ? 'bg-[#15261B] text-[#9BC4AA] border-[#365B43]/80 hover:border-[#86EFAC]/60'
                          : 'bg-[#1C3626] text-[#86EFAC] border-[#2BB673]/70 hover:border-[#2BB673]'
                        : 'bg-[#15261B] text-[#B8CEBF] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    <Sparkles size={10} />
                    <span>
                      {marionetteFullBodyReach
                        ? isHudCharGrounded
                          ? 'Grounded'
                          : 'Full-Body'
                        : 'Limb IK'}
                    </span>
                  </button>
                )}

                {hudSelectedChar.poseAssist?.smartSnap?.enabled && (() => {
                  const ssHud = normalizeSmartSnapSettings(hudSelectedChar.poseAssist?.smartSnap);
                  const hudDef =
                    ssHud.targetAnchor && ssHud.targetAnchor !== 'auto'
                      ? CONTACT_ANCHOR_BY_ID[ssHud.targetAnchor]
                      : null;
                  const hudSnapText =
                    ssHud.targetAnchor === 'auto'
                      ? 'Nearest'
                      : hudDef
                      ? hudDef.shortLabel
                      : 'Free';
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSceneItem(hudSelectedChar.id, {
                          poseAssist: {
                            ...(hudSelectedChar.poseAssist ?? {}),
                            smartSnap: { ...ssHud, enabled: false },
                          },
                        })
                      }
                      title="Live Poser Smart Snap active — click to turn off"
                      className="px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border bg-[#2B2412] text-[#F3C454] border-[#F3C454]/70 hover:bg-[#3A3016] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Magnet size={10} />
                      <span>Snap: {hudSnapText}</span>
                    </button>
                  );
                })()}

                {livePostureStage && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="px-2 py-1 rounded-lg bg-[#112117] border border-[#365B43] inline-flex items-center gap-1.5 text-[9.5px] font-black tracking-wide whitespace-nowrap shrink-0"
                  >
                    {livePostureStage === 'roll' ? (
                      <>
                        <span className="text-[#8FA897]">Lie</span>
                        <span className="text-[#456350]">·</span>
                        <span className="text-[#F3C454]">Roll</span>
                      </>
                    ) : (
                      (['stand', 'squat', 'sit', 'lie'] as const).map((st, idx) => (
                        <React.Fragment key={st}>
                          {idx > 0 && <span className="text-[#456350]">·</span>}
                          <span
                            className={
                              livePostureStage === st ? 'text-[#F3C454]' : 'text-[#6E8A77]'
                            }
                          >
                            {st.charAt(0).toUpperCase() + st.slice(1)}
                          </span>
                        </React.Fragment>
                      ))
                    )}
                  </div>
                )}

                <span className="h-4 w-px bg-[#2C4B38] mx-0.5 shrink-0" aria-hidden="true" />

                {onSetLimbPinsBatch && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onSetLimbPinsBatch(
                          hudSelectedChar.id,
                          ['leftHand', 'rightHand'],
                          !handsPinned
                        )
                      }
                      title={handsPinned ? 'Release both hand pins' : 'Pin both hands in world space'}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                        handsPinned
                          ? 'bg-[#F3C454]/20 text-[#F3C454] border-[#F3C454]/75'
                          : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                      }`}
                    >
                      <Pin size={10} className={handsPinned ? 'rotate-45' : 'opacity-75'} />
                      <span>Hands</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetLimbPinsBatch(
                          hudSelectedChar.id,
                          ['leftFoot', 'rightFoot'],
                          !feetPinned
                        )
                      }
                      title={feetPinned ? 'Release both foot pins' : 'Pin both feet to the floor'}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                        feetPinned
                          ? 'bg-[#2BB673]/25 text-[#6EE7B7] border-[#2BB673]'
                          : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                      }`}
                    >
                      <Pin size={10} className={feetPinned ? 'rotate-45' : 'opacity-75'} />
                      <span>Feet</span>
                    </button>
                    {singleFootPinned && onSwapPlantedFoot && (
                      <button
                        type="button"
                        onClick={() => onSwapPlantedFoot(hudSelectedChar.id)}
                        title={
                          leftFootPinned
                            ? 'Unpin Left Foot and plant Right Foot at its current floor spot for the next walk step'
                            : 'Unpin Right Foot and plant Left Foot at its current floor spot for the next walk step'
                        }
                        className="px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border bg-[#2BB673]/25 hover:bg-[#2BB673]/35 text-[#6EE7B7] border-[#2BB673] transition-colors whitespace-nowrap shrink-0"
                      >
                        <ArrowLeftRight size={10} />
                        <span>Swap Foot</span>
                      </button>
                    )}
                  </>
                )}

                {hudPosePinnedIds.length > 0 && onKeyLimbPins && (
                  <button
                    type="button"
                    onClick={() => onKeyLimbPins(hudSelectedChar.id)}
                    title="Save active pin locks at the current playhead time"
                    className="px-2 py-1 rounded-lg text-[10.5px] font-bold bg-[#15261B] hover:bg-[#1E3626] text-[#F3C454] border border-[#365B43] hover:border-[#F3C454] transition-colors whitespace-nowrap shrink-0"
                  >
                    Key Pins
                  </button>
                )}

                {hudPosePinnedIds.length > 0 && onUnpinAllLimbs && (
                  <button
                    type="button"
                    onClick={() => onUnpinAllLimbs(hudSelectedChar.id)}
                    title="Unpin all hands & feet"
                    className="px-1.5 py-1 rounded-lg text-[10.5px] font-bold bg-[#15261B] hover:bg-[#1E3626] text-[#B8CEBF] hover:text-[#F3C454] border border-[#365B43] transition-colors whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}

                <span className="h-4 w-px bg-[#2C4B38] mx-0.5 shrink-0" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSceneItem(hudSelectedChar.id, {
                      puppetSymmetry: !hudSelectedChar.puppetSymmetry,
                    })
                  }
                  aria-label="Live Symmetry"
                  aria-pressed={Boolean(hudSelectedChar.puppetSymmetry)}
                  title={
                    hudSelectedChar.puppetSymmetry
                      ? 'Live Symmetry ON — moving either arm, hand, leg, or foot mirrors the other side in real time'
                      : 'Live Symmetry OFF — turn on to mirror both sides while dragging'
                  }
                  className={`p-1.5 rounded-lg inline-flex items-center justify-center border transition-colors shrink-0 ${
                    hudSelectedChar.puppetSymmetry
                      ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
                      : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
                  }`}
                >
                  <FlipHorizontal2 size={12} />
                </button>

                {(onMirrorFullPuppetPose || onCopyPuppetPoseSide) && (() => {
                  const preferredFrom = detectPreferredMirrorSourceSide(
                    hudActivePose,
                    hudActiveHands,
                    selectedPuppetPart ?? null
                  );
                  const dirText = preferredFrom === 'left' ? 'L → R' : 'R → L';
                  return (
                    <div ref={mirrorMenuRef} className="relative inline-flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setMirrorMenuOpen(false);
                          if (onCopyPuppetPoseSide) {
                            onCopyPuppetPoseSide(hudSelectedChar.id, preferredFrom);
                          } else {
                            onMirrorFullPuppetPose?.(hudSelectedChar.id);
                          }
                          setMirrorFeedback(dirText);
                          if (mirrorFeedbackTimerRef.current !== null) {
                            window.clearTimeout(mirrorFeedbackTimerRef.current);
                          }
                          mirrorFeedbackTimerRef.current = window.setTimeout(() => {
                            setMirrorFeedback(null);
                            mirrorFeedbackTimerRef.current = null;
                          }, 1400);
                        }}
                        title={`Mirror posed ${preferredFrom === 'left' ? 'Left' : 'Right'} arm, hand & leg to ${preferredFrom === 'left' ? 'Right' : 'Left'} (${dirText})`}
                        className={`pl-2 pr-1.5 py-1 rounded-l-lg text-[10.5px] font-bold inline-flex items-center gap-1 border border-r-0 transition-colors whitespace-nowrap shrink-0 ${
                          mirrorFeedback
                            ? 'bg-[#2BB673]/30 text-[#6EE7B7] border-[#2BB673]'
                            : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
                        }`}
                      >
                        <span>{mirrorFeedback ?? 'Mirror'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMirrorMenuOpen((v) => !v)}
                        title="Choose mirror direction (Match R → L, Match L → R, or Swap)"
                        aria-label="Mirror options"
                        aria-expanded={mirrorMenuOpen}
                        className={`px-1 py-1 rounded-r-lg text-[10.5px] font-bold inline-flex items-center border transition-colors shrink-0 ${
                          mirrorMenuOpen
                            ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
                            : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
                        }`}
                      >
                        <ChevronUp size={10} />
                      </button>
                      {mirrorMenuOpen && (
                        <div
                          role="menu"
                          aria-label="Mirror Pose Actions"
                          className="absolute bottom-full mb-2 left-0 z-30 w-44 p-1.5 rounded-xl bg-[#0D1A12]/98 border border-[#365B43] shadow-2xl flex flex-col gap-1"
                        >
                          {onCopyPuppetPoseSide && (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMirrorMenuOpen(false);
                                  onCopyPuppetPoseSide(hudSelectedChar.id, 'left');
                                }}
                                title="Copy Left arm, hand & leg pose onto Right side"
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[10.5px] font-bold text-[#DCE8DC] hover:bg-[#1E3B29] hover:text-[#F3C454] flex items-center justify-between transition-colors"
                              >
                                <span>Match L → R</span>
                                <span className="text-[9px] text-[#8EA797]">Copy</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMirrorMenuOpen(false);
                                  onCopyPuppetPoseSide(hudSelectedChar.id, 'right');
                                }}
                                title="Copy Right arm, hand & leg pose onto Left side"
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[10.5px] font-bold text-[#DCE8DC] hover:bg-[#1E3B29] hover:text-[#F3C454] flex items-center justify-between transition-colors"
                              >
                                <span>Match R → L</span>
                                <span className="text-[9px] text-[#8EA797]">Copy</span>
                              </button>
                            </>
                          )}
                          {onMirrorFullPuppetPose && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMirrorMenuOpen(false);
                                onMirrorFullPuppetPose(hudSelectedChar.id);
                              }}
                              title="Swap full body and hand pose Left ↔ Right"
                              className="w-full px-2.5 py-1.5 rounded-lg text-left text-[10.5px] font-bold text-[#DCE8DC] hover:bg-[#1E3B29] hover:text-[#F3C454] flex items-center justify-between transition-colors border-t border-[#243F2F] pt-1.5"
                            >
                              <span>Swap L ↔ R</span>
                              <span className="text-[9px] text-[#8EA797]">Flip</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {onSmoothPuppetKeyframes && (
                  <button
                    type="button"
                    disabled={!canSmooth}
                    onClick={() => onSmoothPuppetKeyframes(hudSelectedChar.id)}
                    title={
                      canSmooth
                        ? 'Smooth interior pose keyframes (keeps first & last pose anchored)'
                        : 'Add at least 3 keyframes to smooth motion'
                    }
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                      canSmooth
                        ? 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
                        : 'bg-[#101E15] text-[#607968] border-[#243C2D] cursor-not-allowed'
                    }`}
                  >
                    <Activity size={10} />
                    <span>Smooth</span>
                  </button>
                )}

                {onCycleMarionetteOnionMode && (
                  <button
                    type="button"
                    onClick={onCycleMarionetteOnionMode}
                    title={`Onion-skin ghosts: ${onionLabel} — click to cycle Drag / On / Off`}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                      marionetteOnionMode !== 'off'
                        ? 'bg-[#1C3626] text-[#DCE8DC] border-[#3E6D50] hover:border-[#F3C454]'
                        : 'bg-[#15261B] text-[#8EA797] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    <Ghost size={10} />
                    <span>{onionLabel}</span>
                  </button>
                )}

                {onToggleMarionetteShowTrail && (
                  <button
                    type="button"
                    onClick={onToggleMarionetteShowTrail}
                    title={
                      marionetteShowTrail
                        ? 'Hide active joint 3D motion trail'
                        : 'Show active joint 3D motion trail'
                    }
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors whitespace-nowrap shrink-0 ${
                      marionetteShowTrail
                        ? 'bg-[#1C3626] text-[#F3C454] border-[#3E6D50] hover:border-[#F3C454]'
                        : 'bg-[#15261B] text-[#8EA797] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    Trail
                  </button>
                )}

                {onSaveCharacterPose && (
                  <>
                    <span className="h-4 w-px bg-[#2C4B38] mx-0.5 shrink-0" aria-hidden="true" />
                    <StoryViewportPoseControls
                      charId={hudSelectedChar.id}
                      charName={hudSelectedChar.name}
                      savedPoseCount={activeCharacterSavedPoseCount}
                      onSavePose={onSaveCharacterPose}
                      onResetPose={onResetCharacterPose}
                      onOpenPosesInAssets={onOpenPosesInAssets}
                    />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setMarionetteDockCollapsed(true)}
                  title="Minimize Puppet dock"
                  aria-label="Minimize Puppet dock"
                  className="p-1 rounded-lg text-[#9CB7A5] hover:text-white hover:bg-[#15261B] transition-colors shrink-0"
                >
                  <ChevronDown size={12} />
                </button>
              </div>
            )}
          </div>
        );
      })()}
      {!isPreviewMode &&
        liveFaceCamOpen &&
        liveFaceCharId &&
        liveFacePlayheadRef &&
        liveFaceCaptureRef &&
        onSetLiveFaceIsPlaying &&
        onCommitLiveFaceFrames &&
        onCloseLiveFaceCam && (
          <StoryLiveFaceCamOverlay
            characterId={liveFaceCharId}
            characterName={liveFaceCharName}
            playheadRef={liveFacePlayheadRef}
            sceneDuration={sceneState.duration}
            isPlaying={isPlaying}
            liveFaceCaptureRef={liveFaceCaptureRef}
            onSetIsPlaying={onSetLiveFaceIsPlaying}
            onCommitRecordedFrames={onCommitLiveFaceFrames}
            tuning={liveFaceTuning}
            calibration={liveFaceCalibration}
            recenterRequestNonce={liveFaceRecenterNonce}
            onZeroNeutralFace={onZeroLiveFaceNeutral}
            onToggleLowLightBoost={onToggleLiveFaceLowLight}
            onClose={onCloseLiveFaceCam}
          />
        )}
      {!isPreviewMode && !liveFaceCamOpen && liveFaceReviewTake && (
        <div
          aria-label="Review Live Face Take"
          className={`pointer-events-auto absolute ${
            hudSelectedShaft || hudSelectedLight || showMarionetteDock ? 'bottom-16' : 'bottom-3'
          } left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0A1710]/95 border border-[#387551] shadow-[0_10px_28px_rgba(0,0,0,0.48)] text-[#F3F5FA]`}
        >
          <span className="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E] shrink-0" />
          <span className="text-[11px] font-bold text-[#E7F4EB] whitespace-nowrap">
            {liveFaceReviewTake.charName} ·{' '}
            <span className="text-[#86EFAC]">
              {liveFaceReviewTake.hasVoice ? 'Face + Voice saved' : 'Face take saved'}
            </span>
          </span>

          {onPlayLiveFaceReviewTake && (
            <button
              type="button"
              onClick={onPlayLiveFaceReviewTake}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-[#EF4444] hover:bg-[#DC2626] text-white border-[#FCA5A5]'
                  : 'bg-[#22C55E] hover:bg-[#16A34A] text-[#052010] border-[#86EFAC]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square size={10} fill="currentColor" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play size={10} fill="currentColor" />
                  <span>Play Take</span>
                </>
              )}
            </button>
          )}

          {onRetakeLiveFaceTake && (
            <button
              type="button"
              onClick={onRetakeLiveFaceTake}
              title="Reopen Live Face Cam at the start of this take"
              className="h-7 px-2.5 rounded-lg bg-[#14291D] hover:bg-[#1C3828] border border-[#365B43] hover:border-[#F3C454] text-[#F3C454] text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw size={11} />
              <span>Retake</span>
            </button>
          )}

          {onDismissLiveFaceReviewTake && (
            <button
              type="button"
              onClick={onDismissLiveFaceReviewTake}
              title="Dismiss"
              aria-label="Dismiss review take bar"
              className="p-1 rounded-md text-[#8FB39C] hover:text-white hover:bg-[#1A3525] transition-colors shrink-0"
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}
      {!isPreviewMode && (
        <SplitCompareOverlay
          beforeLabel="Original"
          afterLabel="Cinema Look"
          bottomOffsetClass={
            hudSelectedShaft || hudSelectedLight || liveFaceReviewTake || showMarionetteDock
              ? 'bottom-20'
              : 'bottom-4'
          }
          inactiveEffectsHint={
            !hasActiveCinemaPostEffects(resolveStoryCinemaSettings(sceneState.look))
              ? 'Pick a Cinema Look to compare'
              : undefined
          }
        />
      )}
    </div>
  );
};

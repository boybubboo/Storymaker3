import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { StoryContactBeatId } from '../../three/story/storyContactBeats';
import {
  normalizeSmartSnapSettings,
  type StoryPosturePresetId,
} from '../../three/story/storySmartSnap';
import type { StoryBodyMapZoneId, StoryContactAnchorId } from '../../types/story';
import { ArrowLeft, ArrowRight, CircleDot, Hand, SlidersHorizontal, User } from 'lucide-react';
import type { MakerStore } from '../../store/useMakerStore';
import type { FaceParams, MouthShape } from '../../three/animation/voiceDirector';
import type {
  LiveFaceCalibrationProfile,
  LiveFaceCaptureFrame,
  LiveFaceRigTuning,
} from '../../three/facialRig/gnmFaceTracker';
import {
  FACE_REGION_META,
  type StoryFaceRegion,
} from './leftPanel/StoryFaceMannequinPicker';
import {
  StoryRightFaceStudio,
  type HeadPuppetSettings,
} from './rightPanel/StoryRightFaceStudio';
import { StoryRightStoryboardShotSection } from './rightPanel/StoryRightStoryboardShotSection';
import { StoryRightVoiceStudio } from './rightPanel/StoryRightVoiceStudio';
import { SpringBoneModifyInspector } from './springBones/SpringBoneModifyInspector';
import type {
  CustomMotionPreset,
  MotionImportCalibration,
  MotionLibraryCategory,
  MotionMixConfig,
  StoryAnimationFormatBadge,
  StoryAnimationLayer,
  StoryAnimLayerMask,
  StoryAttachJoint,
  StoryBeatMarker,
  StoryCameraItem,
  StoryCameraLookCue,
  StoryCinemaPresetId,
  StoryFaceHeadPose,
  StoryHandPose,
  StoryLightItem,
  StoryLimbPinId,
  StoryLightShaft,
  StoryLookSettings,
  StoryMotionChainStep,
  StoryPbrChannelPreview,
  StoryPbrMaterialSlot,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneKeyframe,
  StorySceneState,
  StorySpeechTrackClip,
  StorySpringBoneChain,
  StoryStageSenseOverride,
  StoryStoryboardShot,
  StoryTransformTool,
  StoryVoiceSourceKind,
} from '../../types/maker';
import { useAudioLibrary } from '../../utils/audio/useAudioLibrary';
import { EMBOSSED_PANEL_CLASS } from '../world/DrawnWorldIcons';
import {
  STORY_PUPPET_PARTS,
  STORY_VISEME_CHART,
  type StoryAssetPreviewTarget,
  type StoryLightShaftHandleMode,
  type StoryModifyContext,
  type StoryMotionPresetDef,
} from './storyHelpers';
import { getNormalizedItemLayers } from './storyLayerCurveHelpers';
import {
  StoryRightCameraSection,
  StoryRightLightSection,
} from './rightPanel/StoryRightCameraLightSection';
import {
  StoryRightAssetPreviewSection,
  StoryRightMotionPresetSection,
  StoryRightVisemeSection,
} from './rightPanel/StoryRightMediaAndFaceSection';
import { StoryRightActionDesignerSection } from './rightPanel/StoryRightActionDesignerSection';
import { StoryRightGestureDesignerSection } from './rightPanel/StoryRightGestureDesignerSection';
import { StoryRightHeadPuppeteerSection } from './rightPanel/StoryRightHeadPuppeteerSection';
import type { StoryActionDesignerId } from './storyActionDesigner';
import type { StoryGestureId } from './storyGestureDesigner';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from './storyDesignerPreview';
import type { CharacterPinMetrics, TargetPropBounds } from './storyPinPathPlanner';
import type { StoryPropActionSettings } from '../../types/maker';
import type { JawCalibrationPreviewState } from './rightPanel/StoryJawCalibrationBar';
import { StoryRightPuppetPartSection } from './rightPanel/StoryRightPuppetPartSection';
import { StoryRightRenderSection } from './rightPanel/StoryRightRenderSection';
import { StoryRightSkyAtmosphereSection } from './rightPanel/StoryRightSkyAtmosphereSection';
import { StoryRightStageSenseSection } from './rightPanel/StoryRightStageSenseSection';
import type { StageSenseScannedTarget } from './storyStageSense';
import type { StageSenseDirectActionId } from './storyStageSenseBridge';
import type {
  StoryRenderExportSettings,
  StoryRenderProgress,
  StoryRenderResult,
  StoryStillPreviewResult,
} from '../../three/story/storyCinemaExport';
import { StoryRightSceneItemSection } from './rightPanel/StoryRightSceneItemSection';
import {
  StorySmartSnapCard,
  type CharacterBodyMapUIContext,
} from './rightPanel/StorySmartSnapCard';
import {
  StoryLightShaftSection,
  StoryRightLightShaftInspector,
  type StoryShaftDrawState,
} from './rightPanel/StoryLightShaftSection';
import {
  StoryAnimationImportInspector,
  type StoryAnimPreviewState,
} from './rightPanel/StoryAnimationImportInspector';
import {
  StoryMotionMixerPanel,
  type StoryMixPreviewState,
  type StoryMotionMixerCatalogItem,
} from './rightPanel/StoryMotionMixerPanel';
import {
  StoryRightAnimLayerSection,
  StoryRightBeatSection,
  StoryRightCameraLookCueSection,
  StoryRightKeyframeSection,
  StoryRightMotionClipSection,
} from './rightPanel/StoryRightTimelineItemsSection';
import type { StoryMirrorSideScope } from '../../three/story/storyMarionetteRig';

interface StoryRightPanelProps {
  store: MakerStore;
  sceneState: StorySceneState;
  selectedIds: string[];
  modifyContext: StoryModifyContext;
  activeCharacter: StorySceneItem | null;
  playhead: number;
  isFaceTabActive?: boolean;
  isExpressionPresetMode?: boolean;
  selectedFaceRegion?: StoryFaceRegion | null;
  headPuppet?: HeadPuppetSettings;
  onChangeHeadPuppet?: (patch: Partial<HeadPuppetSettings>) => void;
  onToggleRecordHeadPuppet?: () => void;
  onClearHeadPuppetLayer?: (charId: string) => void;
  onSelectFaceRegion?: (region: StoryFaceRegion | null) => void;
  onExitExpressionPresetMode?: () => void;
  onSaveExpressionOverride?: (
    expressionId: string,
    faceParams: Partial<FaceParams>,
    headPose?: Partial<StoryFaceHeadPose> | null
  ) => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onApplyBackdrop: (backdropId: string) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onSelectCharacterExpression?: (charId: string, expressionId: string) => void;
  onResetFaceToNeutral?: (charId: string) => void;
  onKeyFaceExpression?: (
    itemId: string,
    expressionId: string,
    faceParams: Partial<FaceParams>
  ) => void;
  onUpdateLight: (id: string, patch: Partial<StoryLightItem>) => void;
  onUpdateCamera: (id: string, patch: Partial<StoryCameraItem>) => void;
  onSwitchToCamera: (id: string) => void;
  onMatchCameraToCurrentView: (camId: string) => void;
  onApplyMotionToCharacter: (preset: StoryMotionPresetDef, speed: number, mirror: boolean) => void;
  onAddMotionToChain: (step: StoryMotionChainStep, targetCharId?: string) => void;
  onSelectCharacterForActionDesigner?: (charId: string) => void;
  onOpenWalkDesigner?: (opts?: { returnToPinPath?: boolean }) => void;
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
  onOpenPinPath?: () => void;
  onReturnToPinPath?: () => void;
  onApplyActionToPinPath?: (payload: {
    characterId: string;
    actionId: StoryActionDesignerId;
    targetPropId: string | null;
    propHeightMeters: number;
    propDepthMeters: number;
    approachDistance: number;
    bakedPresetId: string;
    bakedPresetLabel: string;
    actionSettings: StoryPropActionSettings;
  }) => void;
  onRebakePinPath?: (characterId: string) => void;
  measureCharacterPinMetrics?: (charId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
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
  onSaveCharacterDefaults?: (itemId: string) => void;
  onRevertCharacterToZero?: (itemId: string) => void;
  getSavedCharacterDefaultInfo?: (charItem: StorySceneItem) => {
    hasDefault: boolean;
    savedDate: string | null;
  };
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    pose: Partial<StoryHandPose>,
    mirrorOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  onSetLimbPinsBatch?: (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => void;
  onKeyLimbPins?: (charId: string) => void;
  onUnpinAllLimbs?: (charId: string) => void;
  onCaptureRagdollPose?: (charId: string) => void;
  marionetteMode?: boolean;
  onSetMarionetteMode?: (next: boolean) => void;
  smartSnapPinAdjustActive?: boolean;
  onSetSmartSnapPinAdjustActive?: (next: boolean) => void;
  smartSnapPinMirrorPaired?: boolean;
  onSetSmartSnapPinMirrorPaired?: (next: boolean) => void;
  smartSnapPinPalmPreview?: boolean;
  onSetSmartSnapPinPalmPreview?: (next: boolean) => void;
  smartSnapPinZone?: StoryBodyMapZoneId | 'all';
  onSetSmartSnapPinZone?: (zone: StoryBodyMapZoneId | 'all') => void;
  smartSnapPinSurfaceConform?: boolean;
  onSetSmartSnapPinSurfaceConform?: (next: boolean) => void;
  orthoLockMode?: import('../../types/story').StoryOrthoViewLockMode;
  onChangeOrthoLockMode?: (mode: import('../../types/story').StoryOrthoViewLockMode) => void;
  mobileDrawerMode?: boolean;
  onUpdateSmartSnapAnchorOffset?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    offset: [number, number, number] | null,
    mirrorPaired?: boolean,
    normal?: [number, number, number] | null
  ) => void;
  onResetFacialAnchorOffsets?: (charId: string) => void;
  onResetBodyMapZone?: (charId: string, zoneId: StoryBodyMapZoneId | null) => void;
  onSnapBodyMapPinToMesh?: (charId: string, anchorId: StoryContactAnchorId) => boolean;
  onSnapBodyMapZoneToMesh?: (charId: string, zoneId: StoryBodyMapZoneId) => number;
  getCharacterBodyMapContext?: (charItem: StorySceneItem) => CharacterBodyMapUIContext;
  onInsertContactBeat?: (charId: string, beatId: StoryContactBeatId, autoPreview?: boolean) => void;
  onJoinSmartSnapAnchor?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
  ) => boolean;
  onSaveCustomSmartSnapJoin?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
  ) => boolean;
  onMirrorCustomSmartSnapJoin?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice: 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot'
  ) => { anchorId: StoryContactAnchorId; limbId: StoryLimbPinId } | null;
  onApplyPosturePreset?: (charId: string, preset: StoryPosturePresetId) => void;
  onUpdateVisemeOverride: (visemeId: string, patch: Partial<MouthShape>) => void;
  onResetVisemeOverride: (visemeId: string) => void;
  onChangeVisemeStrength: (strength: number) => void;
  onSaveVisemeOverride: (visemeId: string, shape: MouthShape) => void;
  onOpenVoiceStudio?: (mode: StoryVoiceSourceKind, charId: string) => void;
  onCloseVoiceStudio?: () => void;
  onInsertSpeechClip?: (
    charId: string,
    clip: StorySpeechTrackClip,
    mode: 'voiceOnly' | 'phonemesOnly' | 'voiceAndPhonemes',
    options?: { autoReactFace?: boolean; audioEnv?: Float32Array | null }
  ) => void;
  onUpdateTimelineChipPhoneme?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string,
    nextPhonemeId: string
  ) => void;
  onUpdateTimelineChipShape?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string,
    patch: Partial<MouthShape>
  ) => void;
  onResetTimelineChipShape?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
  onSplitTimelineChip?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
  onDeleteTimelineChip?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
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
  onBakePropPhysics: (itemId: string) => void;
  onSmoothItemPath: (itemId: string, strength: number) => void;
  onUpdateMotionStep: (
    itemId: string,
    stepId: string,
    patch: Partial<StoryMotionChainStep>
  ) => void;
  onApplyPoseToClip?: (itemId: string, stepId: string) => void;
  onSplitMotionStep: (
    itemId: string,
    stepIdOrIds: string | string[],
    splitTimeNorm: number,
    opts?: { fallbackMidpointIfOutside?: boolean }
  ) => string[] | void;
  onDuplicateMotionStep: (itemId: string, stepId: string) => void;
  onDeleteMotionStep: (itemId: string, stepId: string) => void;
  onUpdateKeyframe: (
    itemId: string,
    kfId: string,
    patch: Partial<StorySceneKeyframe>
  ) => void;
  onJumpToTime: (t: number) => void;
  onDuplicateKeyframe: (itemId: string, kfId: string) => void;
  onDeleteKeyframe: (itemId: string, kfId: string) => void;
  onUpdateCameraLookCue: (cueId: string, patch: Partial<StoryCameraLookCue>) => void;
  onUpdateCameraCueFromLive?: (cueId: string) => void;
  onDeleteCameraLookCue: (cueId: string) => void;
  onUpdateBeat: (beatId: string, patch: Partial<StoryBeatMarker>) => void;
  onJumpToBeat: (beat: StoryBeatMarker) => void;
  onDeleteBeat: (beatId: string) => void;
  onUpdateAnimLayer: (
    itemId: string,
    layerId: string,
    patch: Partial<StoryAnimationLayer>
  ) => void;
  onSelectAnimLayer: (itemId: string, layerId: string) => void;
  onDropItemToSurface?: (itemId: string) => void;
  onQuickWalkToTarget?: (charId: string, targetId: string) => void;
  onQuickSitOnProp?: (charId: string, propId: string, faceTargetId?: string | null) => void;
  onQuickConverseOverlay?: (charId: string, listenerId: string) => void;
  onOpenPinPathPlanner?: (charId: string, targetPropId?: string | null) => void;
  inspectItemPbrChannels?: (itemId: string) => StoryPbrChannelPreview[];
  inspectItemPbrMaterials?: (itemId: string) => StoryPbrMaterialSlot[];
  storyboardShots?: StoryStoryboardShot[];
  isPreviewingStoryboardShot?: boolean;
  loopStoryboardShotPreview?: boolean;
  onToggleLoopStoryboardShotPreview?: (loop: boolean) => void;
  onTogglePreviewStoryboardShot?: () => void;
  onCaptureStoryboardShotThumb?: (shotId: string) => void;
  onUpdateStoryboardShot?: (shotId: string, patch: Partial<StoryStoryboardShot>) => void;
  onAddStoryboardShotToTimeline?: (shotId: string) => void;
  previewShotProgress?: number;
  onPreviewShotProgressChange?: (t: number) => void;
  transformTool?: StoryTransformTool;
  onChangeTransformTool?: (tool: StoryTransformTool) => void;
  selectedSpringJointIndex?: number | null;
  onSelectSpringBoneJoint?: (jointIndex: number | null) => void;
  onUpdateSpringBoneChain?: (charId: string, chainId: string, patch: Partial<StorySpringBoneChain>) => void;
  onResetSpringBoneChain?: (charId: string, chainId: string) => void;
  onDeleteSpringBoneChain?: (charId: string, chainId: string) => void;
  onDoneEditingSpringBone?: () => void;
  onUpdateLook?: (patch: Partial<StoryLookSettings>) => void;
  onApplyCinemaPreset?: (presetId: StoryCinemaPresetId) => void;
  renderExportSettings?: StoryRenderExportSettings;
  stillPreview?: StoryStillPreviewResult | null;
  isRenderingStill?: boolean;
  renderProgress?: StoryRenderProgress | null;
  renderResult?: StoryRenderResult | null;
  renderError?: string | null;
  onUpdateRenderExportSettings?: (patch: Partial<StoryRenderExportSettings>) => void;
  onPreviewStill?: () => void;
  onClearStillPreview?: () => void;
  onStartVideoRender?: () => void;
  onCancelVideoRender?: () => void;
  onClearRenderResult?: () => void;
  shaftDrawState?: StoryShaftDrawState | null;
  shaftHandleMode?: StoryLightShaftHandleMode;
  onChangeShaftHandleMode?: (mode: StoryLightShaftHandleMode) => void;
  liveFaceCamOpen?: boolean;
  liveFaceCaptureRef?: React.MutableRefObject<LiveFaceCaptureFrame | null>;
  previewTeethOpenCharId?: string | null;
  onChangePreviewTeethOpenCharId?: (charId: string | null) => void;
  jawCalibrationPreview?: JawCalibrationPreviewState | null;
  onChangeJawCalibrationPreview?: (next: JawCalibrationPreviewState | null) => void;
  liveFaceTuning?: LiveFaceRigTuning;
  liveFaceCalibration?: LiveFaceCalibrationProfile | null;
  onChangeLiveFaceTuning?: (next: LiveFaceRigTuning) => void;
  onChangeLiveFaceCalibration?: (next: LiveFaceCalibrationProfile | null) => void;
  onOpenLiveFaceCam?: () => void;
  onRecenterLiveFaceHead?: () => void;
  onToggleLiveFaceCam?: () => void;
  onClearLiveFaceCamLayer?: (charId: string) => void;
  onSelectLightShaft?: (shaftId: string) => void;
  onAddLightShaftForCharacter?: (charId: string) => void;
  onUpdateLightShaft?: (id: string, patch: Partial<StoryLightShaft>) => void;
  onDeleteLightShaft?: (id: string) => void;
  onStartDrawLightShaft?: (shaftId: string) => void;
  onCancelDrawLightShaft?: () => void;
  storyAnimPreview?: StoryAnimPreviewState | null;
  onChangeStoryAnimPreview?: (next: StoryAnimPreviewState | null) => void;
  onRequestAutoGroundAnim?: (
    charId: string,
    preset: CustomMotionPreset,
    cal: MotionImportCalibration
  ) => number | null;
  onCommitAnimToTimeline?: (
    charId: string,
    preset: CustomMotionPreset,
    cal: MotionImportCalibration,
    mask: StoryAnimLayerMask
  ) => void;
  onAnimPresetSaved?: (
    updated: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  onAnimPresetDeleted?: (presetId: string) => void;
  mixerTarget?: {
    preset: CustomMotionPreset;
    formatBadge: StoryAnimationFormatBadge;
    sourceAssetId?: string;
  } | null;
  mixerExternalSlotB?: {
    preset: CustomMotionPreset;
    formatBadge: StoryAnimationFormatBadge;
    sourceAssetId?: string;
    nonce: number;
  } | null;
  mixerCatalog?: StoryMotionMixerCatalogItem[];
  storyMixPreview?: StoryMixPreviewState | null;
  onChangeStoryMixPreview?: (next: StoryMixPreviewState | null) => void;
  isPickingMixSlotB?: boolean;
  onTogglePickMixSlotB?: (picking: boolean) => void;
  onOpenMixer?: (
    preset: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  onCloseMixer?: () => void;
  onBakeMixedMotion?: (
    charId: string,
    mixConfig: MotionMixConfig,
    opts: { id: string; name: string; category: MotionLibraryCategory; loop: boolean }
  ) => CustomMotionPreset;
  onSavedMixedMotion?: (preset: CustomMotionPreset) => void;
  onAddMixedToTimeline?: (charId: string, preset: CustomMotionPreset) => void;
  onOpenFullVisualBrowser?: () => void;
  onOpenCinemaRender?: () => void;
  stageSenseTargets?: StageSenseScannedTarget[];
  onSelectStageSenseTarget?: (targetId: string) => void;
  onUpdateStageSenseOverride?: (
    targetId: string,
    patch: Partial<StoryStageSenseOverride>
  ) => void;
  onResetStageSenseOverride?: (targetId: string) => void;
  onPromoteStageSenseTarget?: (target: StageSenseScannedTarget) => void;
  onSelectSceneItemFromStageSense?: (itemId: string) => void;
  onRescanStageSense?: () => void;
  onDirectStageSenseAction?: (
    target: StageSenseScannedTarget,
    actionId: StageSenseDirectActionId
  ) => void;
  designerSlowMo?: number;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  designerSoloStage?: boolean;
  onToggleDesignerSoloStage?: () => void;
  designerStageActive?: boolean;
  onSetDesignerStageActive?: (active: boolean) => void;
  onFocusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  onChangeDesignerPreview?: (next: StoryDesignerPreviewConfig | null) => void;
}

export const StoryRightPanel: React.FC<StoryRightPanelProps> = ({
  store,
  sceneState,
  selectedIds,
  modifyContext,
  activeCharacter,
  playhead,
  isFaceTabActive = false,
  isExpressionPresetMode = false,
  selectedFaceRegion = null,
  headPuppet,
  onChangeHeadPuppet,
  onToggleRecordHeadPuppet,
  onClearHeadPuppetLayer,
  onSelectFaceRegion,
  onExitExpressionPresetMode,
  onSaveExpressionOverride,
  onAddAssetToScene,
  onApplyBackdrop,
  onUpdateSceneItem,
  onSelectCharacterExpression,
  onResetFaceToNeutral,
  onKeyFaceExpression,
  onUpdateLight,
  onUpdateCamera,
  onSwitchToCamera,
  onMatchCameraToCurrentView,
  onApplyMotionToCharacter,
  onAddMotionToChain,
  onSelectCharacterForActionDesigner,
  onOpenWalkDesigner,
  onOpenActionDesigner,
  onOpenGestureDesigner,
  onOpenHeadPuppeteer,
  onOpenPinPath,
  onReturnToPinPath,
  onApplyActionToPinPath,
  onRebakePinPath,
  measureCharacterPinMetrics,
  measureItemBounds,
  onSelectPuppetPart,
  onUpdatePuppetJoint,
  onCopyPuppetPoseSide,
  onResetPuppetJoint,
  onResetCharacterToNeutral,
  onSaveCharacterDefaults,
  onRevertCharacterToZero,
  getSavedCharacterDefaultInfo,
  onUpdateHandPose,
  onToggleLimbPin,
  onSetLimbPinsBatch,
  onKeyLimbPins,
  onUnpinAllLimbs,
  onCaptureRagdollPose,
  marionetteMode = false,
  onSetMarionetteMode,
  smartSnapPinAdjustActive = false,
  onSetSmartSnapPinAdjustActive,
  smartSnapPinMirrorPaired = true,
  onSetSmartSnapPinMirrorPaired,
  smartSnapPinPalmPreview = true,
  onSetSmartSnapPinPalmPreview,
  smartSnapPinZone = 'headFace',
  onSetSmartSnapPinZone,
  smartSnapPinSurfaceConform = true,
  onSetSmartSnapPinSurfaceConform,
  orthoLockMode = 'off',
  onChangeOrthoLockMode,
  mobileDrawerMode = false,
  onUpdateSmartSnapAnchorOffset,
  onResetFacialAnchorOffsets,
  onResetBodyMapZone,
  onSnapBodyMapPinToMesh,
  onSnapBodyMapZoneToMesh,
  getCharacterBodyMapContext,
  onInsertContactBeat,
  onJoinSmartSnapAnchor,
  onSaveCustomSmartSnapJoin,
  onMirrorCustomSmartSnapJoin,
  onApplyPosturePreset,
  onUpdateVisemeOverride,
  onResetVisemeOverride,
  onChangeVisemeStrength,
  onSaveVisemeOverride,
  onOpenVoiceStudio,
  onCloseVoiceStudio,
  onInsertSpeechClip,
  onUpdateTimelineChipPhoneme,
  onUpdateTimelineChipShape,
  onResetTimelineChipShape,
  onSplitTimelineChip,
  onDeleteTimelineChip,
  onKeyAttachObject,
  onDetachObjectAtPlayhead,
  onUpdateAttachmentOffset,
  onDeleteAttachmentKey,
  onKeyItemTransform,
  onBakePropPhysics,
  onSmoothItemPath,
  onUpdateMotionStep,
  onApplyPoseToClip,
  onSplitMotionStep,
  onDuplicateMotionStep,
  onDeleteMotionStep,
  onUpdateKeyframe,
  onJumpToTime,
  onDuplicateKeyframe,
  onDeleteKeyframe,
  onUpdateCameraLookCue,
  onUpdateCameraCueFromLive,
  onDeleteCameraLookCue,
  onUpdateBeat,
  onJumpToBeat,
  onDeleteBeat,
  onUpdateAnimLayer,
  onSelectAnimLayer,
  onDropItemToSurface,
  onQuickWalkToTarget,
  onQuickSitOnProp,
  onQuickConverseOverlay,
  onOpenPinPathPlanner,
  inspectItemPbrChannels,
  inspectItemPbrMaterials,
  storyboardShots = [],
  isPreviewingStoryboardShot = false,
  loopStoryboardShotPreview = false,
  onToggleLoopStoryboardShotPreview,
  onTogglePreviewStoryboardShot,
  onCaptureStoryboardShotThumb,
  onUpdateStoryboardShot,
  onAddStoryboardShotToTimeline,
  previewShotProgress = 0,
  onPreviewShotProgressChange,
  transformTool = 'move',
  onChangeTransformTool,
  selectedSpringJointIndex = null,
  onSelectSpringBoneJoint,
  onUpdateSpringBoneChain,
  onResetSpringBoneChain,
  onDeleteSpringBoneChain,
  onDoneEditingSpringBone,
  onUpdateLook,
  onApplyCinemaPreset,
  onOpenCinemaRender,
  onOpenFullVisualBrowser,
  renderExportSettings,
  stillPreview,
  isRenderingStill,
  renderProgress,
  renderResult,
  renderError,
  onUpdateRenderExportSettings,
  onPreviewStill,
  onClearStillPreview,
  onStartVideoRender,
  onCancelVideoRender,
  onClearRenderResult,
  shaftDrawState = null,
  shaftHandleMode = 'whole',
  onChangeShaftHandleMode,
  liveFaceCamOpen = false,
  liveFaceCaptureRef,
  previewTeethOpenCharId = null,
  onChangePreviewTeethOpenCharId,
  jawCalibrationPreview = null,
  onChangeJawCalibrationPreview,
  liveFaceTuning,
  liveFaceCalibration = null,
  onChangeLiveFaceTuning,
  onChangeLiveFaceCalibration,
  onOpenLiveFaceCam,
  onRecenterLiveFaceHead,
  onToggleLiveFaceCam,
  onClearLiveFaceCamLayer,
  onSelectLightShaft,
  onAddLightShaftForCharacter,
  onUpdateLightShaft,
  onDeleteLightShaft,
  onStartDrawLightShaft,
  onCancelDrawLightShaft,
  storyAnimPreview = null,
  onChangeStoryAnimPreview,
  onRequestAutoGroundAnim,
  onCommitAnimToTimeline,
  onAnimPresetSaved,
  onAnimPresetDeleted,
  mixerTarget = null,
  mixerExternalSlotB = null,
  mixerCatalog = [],
  storyMixPreview = null,
  onChangeStoryMixPreview,
  isPickingMixSlotB = false,
  onTogglePickMixSlotB,
  onOpenMixer,
  onCloseMixer,
  onBakeMixedMotion,
  onSavedMixedMotion,
  onAddMixedToTimeline,
  stageSenseTargets = [],
  onSelectStageSenseTarget,
  onUpdateStageSenseOverride,
  onResetStageSenseOverride,
  onPromoteStageSenseTarget,
  onSelectSceneItemFromStageSense,
  onRescanStageSense,
  onDirectStageSenseAction,
  designerSlowMo = 1,
  onChangeDesignerSlowMo,
  designerSoloStage = false,
  onToggleDesignerSoloStage,
  designerStageActive,
  onSetDesignerStageActive,
  onFocusDesignerAngle,
  onChangeDesignerPreview,
}) => {
  const { clips: audioClips } = useAudioLibrary();
  const [smoothStrength, setSmoothStrength] = useState(
    sceneState.smoothPathStrength ?? 0.35
  );

  const resolvedContext = useMemo((): StoryModifyContext => {
    if (modifyContext) return modifyContext;
    const primaryId = selectedIds[0];
    if (!primaryId) return null;
    if (sceneState.items.some((i) => i.id === primaryId)) {
      return { kind: 'sceneItem', itemId: primaryId };
    }
    if (sceneState.lights.some((l) => l.id === primaryId)) {
      return { kind: 'light', lightId: primaryId };
    }
    if ((sceneState.lightShafts ?? []).some((s) => s.id === primaryId)) {
      return { kind: 'lightShaft', shaftId: primaryId };
    }
    if (sceneState.cameras.some((c) => c.id === primaryId)) {
      return { kind: 'camera', cameraId: primaryId };
    }
    return null;
  }, [
    modifyContext,
    selectedIds,
    sceneState.items,
    sceneState.lights,
    sceneState.lightShafts,
    sceneState.cameras,
  ]);

  const sceneItem =
    resolvedContext?.kind === 'sceneItem'
      ? sceneState.items.find((i) => i.id === resolvedContext.itemId) ?? null
      : null;

  const sceneLight =
    resolvedContext?.kind === 'light'
      ? sceneState.lights.find((l) => l.id === resolvedContext.lightId) ?? null
      : null;

  const sceneLightShaft =
    resolvedContext?.kind === 'lightShaft'
      ? (sceneState.lightShafts ?? []).find((s) => s.id === resolvedContext.shaftId) ?? null
      : null;

  const sceneCamera =
    resolvedContext?.kind === 'camera'
      ? sceneState.cameras.find((c) => c.id === resolvedContext.cameraId) ?? null
      : null;

  const characters = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'character'),
    [sceneState.items]
  );

  const nonAudioTargets = useMemo(
    () => sceneState.items.filter((i) => i.kind !== 'audio'),
    [sceneState.items]
  );

  const buildPreviewTargetForCharacter = useMemo(
    () => (char: StorySceneItem | null): StoryAssetPreviewTarget => {
      if (char?.actorTarget) {
        return {
          kind: 'character',
          id: `motion_preview_${char.id}`,
          name: char.name,
          subtitle: 'Active Character',
          actorTarget: char.actorTarget,
        };
      }
      return {
        kind: 'character',
        id: 'motion_preview_mannequin',
        name: 'Neutral Mannequin',
        subtitle: 'Studio Preview Rig',
        actorTarget: {
          kind: 'standardHumanoid',
          category: 'hero',
          label: 'Standard Humanoid',
        },
      };
    },
    []
  );

  const previewTargetForMotion = useMemo<StoryAssetPreviewTarget>(
    () => buildPreviewTargetForCharacter(activeCharacter),
    [buildPreviewTargetForCharacter, activeCharacter]
  );

  const faceStudioActive =
    isFaceTabActive &&
    Boolean(activeCharacter) &&
    resolvedContext?.kind !== 'viseme' &&
    resolvedContext?.kind !== 'voiceStudio' &&
    resolvedContext?.kind !== 'skyAtmosphere' &&
    resolvedContext?.kind !== 'renderSettings' &&
    resolvedContext?.kind !== 'stageSenseTarget';

  const inspectorChar = useMemo<StorySceneItem | null>(() => {
    if (faceStudioActive) return null;
    if (resolvedContext?.kind === 'sceneItem' && sceneItem?.kind === 'character') {
      return sceneItem;
    }
    if (resolvedContext?.kind === 'puppetPart') {
      const found = sceneState.items.find(
        (i) => i.id === resolvedContext.itemId && i.kind === 'character'
      );
      return found ?? (activeCharacter?.kind === 'character' ? activeCharacter : null);
    }
    return null;
  }, [faceStudioActive, resolvedContext, sceneItem, sceneState.items, activeCharacter]);

  type CharacterInspectorTab = 'character' | 'livePoser' | 'joint';
  const [charInspectorTab, setCharInspectorTab] = useState<CharacterInspectorTab>('character');
  const lastPuppetPartRef = useRef<StoryPuppetPartId>('hips');
  const prevMarionetteRef = useRef<boolean>(Boolean(marionetteMode));

  const activePuppetPart: StoryPuppetPartId =
    resolvedContext?.kind === 'puppetPart'
      ? resolvedContext.part
      : lastPuppetPartRef.current;

  useEffect(() => {
    if (resolvedContext?.kind === 'puppetPart') {
      lastPuppetPartRef.current = resolvedContext.part;
    }
  }, [resolvedContext]);

  useEffect(() => {
    const nextMarionette = Boolean(marionetteMode);
    const prevMarionette = prevMarionetteRef.current;
    prevMarionetteRef.current = nextMarionette;
    if (!inspectorChar) return;
    if (nextMarionette && !prevMarionette) {
      setCharInspectorTab('livePoser');
    } else if (!nextMarionette && prevMarionette) {
      setCharInspectorTab((cur) =>
        cur === 'livePoser'
          ? resolvedContext?.kind === 'puppetPart'
            ? 'joint'
            : 'character'
          : cur
      );
    }
  }, [marionetteMode, inspectorChar, resolvedContext?.kind]);

  useEffect(() => {
    if (!inspectorChar) return;
    if (resolvedContext?.kind === 'puppetPart') {
      if (!marionetteMode) {
        setCharInspectorTab('joint');
      } else {
        setCharInspectorTab((cur) => (cur === 'character' ? 'livePoser' : cur));
      }
    } else if (resolvedContext?.kind === 'sceneItem') {
      setCharInspectorTab((cur) =>
        cur === 'joint' ? (marionetteMode ? 'livePoser' : 'character') : cur
      );
    }
  }, [resolvedContext, inspectorChar, marionetteMode]);

  const handleSwitchCharTab = (nextTab: CharacterInspectorTab) => {
    if (!inspectorChar) return;
    setCharInspectorTab(nextTab);
    if (nextTab === 'character') {
      if (marionetteMode) onSetMarionetteMode?.(false);
      onSelectPuppetPart(null);
      return;
    }
    if (nextTab === 'livePoser') {
      if (!marionetteMode) onSetMarionetteMode?.(true);
      if (!inspectorChar.poseAssist?.smartSnap?.enabled) {
        onUpdateSceneItem(inspectorChar.id, {
          poseAssist: {
            ...(inspectorChar.poseAssist ?? {}),
            smartSnap: {
              ...normalizeSmartSnapSettings(inspectorChar.poseAssist?.smartSnap),
              enabled: true,
            },
          },
        });
      }
      return;
    }
    if (nextTab === 'joint') {
      if (marionetteMode) onSetMarionetteMode?.(false);
      if (resolvedContext?.kind !== 'puppetPart') {
        onSelectPuppetPart(lastPuppetPartRef.current);
      }
    }
  };

  const contextHeaderLabel = useMemo((): { name: string; type: string } => {
    if (faceStudioActive) {
      return {
        name: selectedFaceRegion
          ? `${activeCharacter?.name ?? 'Character'} · ${FACE_REGION_META[selectedFaceRegion].label}`
          : activeCharacter?.name ?? 'Character Face',
        type: 'Face Rig',
      };
    }
    if (inspectorChar) {
      if (charInspectorTab === 'livePoser') {
        return { name: inspectorChar.name, type: 'Live Poser' };
      }
      if (charInspectorTab === 'joint') {
        const pDef = STORY_PUPPET_PARTS.find((p) => p.id === activePuppetPart);
        return { name: pDef?.label ?? 'Joint', type: 'Joint Rig' };
      }
      return { name: inspectorChar.name, type: 'Character' };
    }
    if (!resolvedContext) return { name: 'Nothing Selected', type: 'Ready' };
    switch (resolvedContext.kind) {
      case 'sceneItem':
        return {
          name: sceneItem?.name ?? 'Scene Item',
          type:
            sceneItem?.kind === 'character'
              ? 'Character'
              : sceneItem?.kind === 'fx'
              ? 'Particle FX'
              : sceneItem?.kind === 'audio'
              ? 'Audio'
              : 'Prop',
        };
      case 'light':
        return { name: sceneLight?.name ?? 'Light', type: 'Light' };
      case 'lightShaft':
        return { name: sceneLightShaft?.name ?? 'Light Shaft', type: 'Light Shaft' };
      case 'camera':
        return { name: sceneCamera?.name ?? 'Camera', type: 'Camera' };
      case 'asset':
        return {
          name: resolvedContext.asset.name,
          type:
            resolvedContext.asset.kind === 'animation'
              ? `${resolvedContext.asset.formatBadge} Animation`
              : resolvedContext.asset.kind === 'fx'
              ? 'Particle FX Preview'
              : 'Asset Preview',
        };
      case 'motionPreset':
        return resolvedContext.preset.id === 'mot_walk'
          ? { name: 'Walk Designer', type: 'Walks & Runs' }
          : { name: resolvedContext.preset.label, type: 'Motion Clip' };
      case 'actionDesigner':
        return { name: 'Action Designer', type: 'Interactions & Obstacles' };
      case 'gestureDesigner':
        return { name: 'Gesture Designer', type: 'Acting & Hand Gestures' };
      case 'headPuppeteer':
        return { name: 'Head Puppeteer', type: 'Mouse Head Recording' };
      case 'viseme': {
        const vDef = STORY_VISEME_CHART.find((v) => v.id === resolvedContext.visemeId);
        return { name: vDef?.label ?? 'Mouth Shape', type: 'Phoneme / Viseme' };
      }
      case 'voiceStudio': {
        const target = sceneState.items.find((i) => i.id === resolvedContext.characterId) ?? activeCharacter;
        const modeLabel =
          resolvedContext.mode === 'record'
            ? 'Record Voice'
            : resolvedContext.mode === 'upload'
            ? 'Upload Voice'
            : 'Google Gemini TTS';
        return { name: target?.name ?? 'Character Voice', type: modeLabel };
      }
      case 'puppetPart': {
        const pDef = STORY_PUPPET_PARTS.find((p) => p.id === resolvedContext.part);
        return { name: pDef?.label ?? 'Joint', type: 'Puppet Rig' };
      }
      case 'motionClip': {
        const item = sceneState.items.find((i) => i.id === resolvedContext.itemId);
        const step = item?.motionChain?.find((s) => s.id === resolvedContext.stepId);
        return { name: step?.label ?? 'Motion Clip', type: 'Timeline Clip' };
      }
      case 'keyframe': {
        const item = sceneState.items.find((i) => i.id === resolvedContext.itemId);
        return { name: item?.name ?? 'Keyframe', type: 'Keyframe' };
      }
      case 'cameraLookCue': {
        const cue = (sceneState.cameraLookCues ?? []).find((c) => c.id === resolvedContext.cueId);
        return { name: cue?.label ?? 'Cue Marker', type: cue?.kind === 'look' ? 'Look Cue' : 'Cam Cut' };
      }
      case 'beat': {
        const beat = (sceneState.beats ?? []).find((b) => b.id === resolvedContext.beatId);
        return { name: beat?.name ?? 'Story Beat', type: 'Story Beat' };
      }
      case 'animLayer': {
        const item = sceneState.items.find((i) => i.id === resolvedContext.itemId);
        const layer = item
          ? getNormalizedItemLayers(item).find((l) => l.id === resolvedContext.layerId)
          : undefined;
        return { name: layer?.name ?? 'Layer', type: 'Anim Layer' };
      }
      case 'storyboardShot': {
        const shot = storyboardShots.find((s) => s.id === resolvedContext.shotId);
        return { name: shot?.title ?? 'Shot', type: 'Storyboard' };
      }
      case 'springBoneChain': {
        const targetChar = sceneState.items.find((i) => i.id === resolvedContext.itemId);
        const chain = targetChar?.springBoneChains?.find((c) => c.id === resolvedContext.chainId);
        return { name: chain?.name ?? 'Spring Chain', type: 'Spring Bone' };
      }
      case 'skyAtmosphere':
        return { name: 'Sky & Atmosphere', type: 'Environment' };
      case 'renderSettings':
        return { name: 'Render Studio', type: 'Cinema Render' };
      case 'stageSenseTarget': {
        const found = stageSenseTargets.find((t) => t.id === resolvedContext.targetId);
        return { name: found?.name ?? 'Interactive Object', type: 'Stage Sense' };
      }
      default:
        return { name: 'Properties', type: 'Inspector' };
    }
  }, [faceStudioActive, selectedFaceRegion, activeCharacter?.name, inspectorChar, charInspectorTab, activePuppetPart, resolvedContext, sceneItem, sceneLight, sceneLightShaft, sceneCamera, sceneState.items, sceneState.cameraLookCues, sceneState.beats, storyboardShots, stageSenseTargets]);

  return (
    <aside
      aria-label="MODIFY Inspector Panel"
      className={
        mobileDrawerMode
          ? `relative w-full flex-1 h-full min-h-0 flex flex-col rounded-xl overflow-hidden ${EMBOSSED_PANEL_CLASS}`
          : `relative w-full lg:w-80 xl:w-[340px] shrink-0 min-h-0 flex flex-col rounded-2xl overflow-hidden ${EMBOSSED_PANEL_CLASS}`
      }
    >
      {/* Clean Contextual MODIFY Header */}
      <div className="px-3.5 py-2.5 border-b-2 border-[#365B43] bg-[#C8DEC4]/85 dark:bg-[#0D1A12] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-900 dark:text-[#F3C454]">
            <SlidersHorizontal size={12} />
            <span className="truncate">MODIFY · {contextHeaderLabel.type}</span>
          </div>
          <div className="flex items-center justify-between gap-1.5 mt-0.5">
            <div className="text-xs font-extrabold truncate text-slate-900 dark:text-white">
              {contextHeaderLabel.name}
            </div>
            {!faceStudioActive &&
              resolvedContext?.kind === 'actionDesigner' &&
              (resolvedContext.returnToPinPath || onOpenPinPath || onOpenWalkDesigner) && (
                <div className="flex items-center gap-1 shrink-0">
                  {resolvedContext.returnToPinPath && onReturnToPinPath ? (
                    <button
                      type="button"
                      onClick={onReturnToPinPath}
                      title="Back to Action Chain"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-0.5 whitespace-nowrap bg-emerald-700/90 hover:bg-emerald-600 text-white border border-emerald-400/50 transition-colors"
                    >
                      <ArrowLeft size={9.5} />
                      <span>Action Chain</span>
                    </button>
                  ) : onOpenPinPath ? (
                    <button
                      type="button"
                      onClick={onOpenPinPath}
                      title="Open Action Chain"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-emerald-900 dark:text-[#A4BFA9] hover:text-slate-900 dark:hover:text-[#F4EFE4] hover:border-emerald-400/60 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Action Chain</span>
                      <ArrowRight size={9.5} />
                    </button>
                  ) : null}
                  {onOpenWalkDesigner && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWalkDesigner({
                          returnToPinPath: resolvedContext.returnToPinPath,
                        })
                      }
                      title="Open Walk Designer"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/15 hover:border-[#F3C454]/70 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Walk Designer</span>
                      <ArrowRight size={9.5} />
                    </button>
                  )}
                </div>
              )}
            {!faceStudioActive &&
              resolvedContext?.kind === 'motionPreset' &&
              (resolvedContext.preset.slot === 'walk' || resolvedContext.preset.slot === 'run') &&
              (resolvedContext.returnToPinPath || onOpenPinPath || onOpenActionDesigner) && (
                <div className="flex items-center gap-1 shrink-0">
                  {resolvedContext.returnToPinPath && onReturnToPinPath ? (
                    <button
                      type="button"
                      onClick={onReturnToPinPath}
                      title="Back to Action Chain"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-0.5 whitespace-nowrap bg-emerald-700/90 hover:bg-emerald-600 text-white border border-emerald-400/50 transition-colors"
                    >
                      <ArrowLeft size={9.5} />
                      <span>Action Chain</span>
                    </button>
                  ) : onOpenPinPath ? (
                    <button
                      type="button"
                      onClick={onOpenPinPath}
                      title="Open Action Chain"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-emerald-900 dark:text-[#A4BFA9] hover:text-slate-900 dark:hover:text-[#F4EFE4] hover:border-emerald-400/60 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Action Chain</span>
                      <ArrowRight size={9.5} />
                    </button>
                  ) : null}
                  {onOpenActionDesigner && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenActionDesigner({
                          characterId: activeCharacter?.id,
                          returnToPinPath: resolvedContext.returnToPinPath,
                        })
                      }
                      title="Open Action Designer"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/15 hover:border-[#F3C454]/70 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Action Designer</span>
                      <ArrowRight size={9.5} />
                    </button>
                  )}
                </div>
              )}
            {!faceStudioActive &&
              resolvedContext?.kind === 'gestureDesigner' &&
              (onOpenActionDesigner || onOpenHeadPuppeteer) && (
                <div className="flex items-center gap-1 shrink-0">
                  {onOpenActionDesigner && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenActionDesigner({
                          characterId: activeCharacter?.id,
                        })
                      }
                      title="Open Action Designer"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-emerald-900 dark:text-[#A4BFA9] hover:text-slate-900 dark:hover:text-[#F4EFE4] hover:border-emerald-400/60 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Actions</span>
                      <ArrowRight size={9.5} />
                    </button>
                  )}
                  {onOpenHeadPuppeteer && (
                    <button
                      type="button"
                      onClick={() => onOpenHeadPuppeteer(activeCharacter?.id)}
                      title="Open Head Puppeteer"
                      className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/15 hover:border-[#F3C454]/70 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      <span>Head Puppet</span>
                      <ArrowRight size={9.5} />
                    </button>
                  )}
                </div>
              )}
            {!faceStudioActive &&
              resolvedContext?.kind === 'headPuppeteer' &&
              onOpenGestureDesigner && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenGestureDesigner({
                        characterId: activeCharacter?.id,
                      })
                    }
                    title="Open Gesture Designer"
                    className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/15 hover:border-[#F3C454]/70 bg-[#D1E2CE]/75 dark:bg-[#13241A] border border-[#365B43]/80 inline-flex items-center gap-0.5 whitespace-nowrap transition-colors"
                  >
                    <span>Gestures</span>
                    <ArrowRight size={9.5} />
                  </button>
                </div>
              )}
          </div>
        </div>
        {selectedIds.length > 1 && resolvedContext?.kind === 'sceneItem' && (
          <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
            {selectedIds.length} selected
          </span>
        )}
      </div>

      {/* Contextual Character Inspector Switcher — jump directly between Character, Live Poser, and Joint */}
      {inspectorChar && (
        <div
          role="tablist"
          aria-label="Character Modify Mode"
          className="px-2.5 py-1.5 border-b border-[#365B43]/80 bg-[#D1E2CE]/70 dark:bg-[#0A150E] grid grid-cols-3 gap-1 shrink-0"
        >
          {(
            [
              { id: 'character', label: 'Character', icon: User },
              { id: 'livePoser', label: 'Live Poser', icon: Hand },
              { id: 'joint', label: 'Joint', icon: CircleDot },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const isActive = charInspectorTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSwitchCharTab(id)}
                className={`px-2 py-1.5 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1 border transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]/70 shadow-sm'
                    : 'bg-[#E6F0E4]/80 dark:bg-[#13241A] text-slate-700 dark:text-[#A4BFA9] border-[#365B43]/70 hover:border-[#F3C454]/70 hover:text-slate-900 dark:hover:text-[#F4EFE4]'
                }`}
              >
                <Icon size={11} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className={
          !faceStudioActive &&
          (resolvedContext?.kind === 'motionPreset' ||
            resolvedContext?.kind === 'actionDesigner' ||
            resolvedContext?.kind === 'gestureDesigner' ||
            (resolvedContext?.kind === 'asset' && resolvedContext.asset.kind === 'animation'))
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-3'
        }
      >
        {faceStudioActive && activeCharacter ? (
          <StoryRightFaceStudio
            sceneItem={activeCharacter}
            playhead={playhead}
            sceneDuration={sceneState.duration}
            selectedFaceRegion={selectedFaceRegion}
            isExpressionPresetMode={isExpressionPresetMode}
            customExpressionOverrides={sceneState.customExpressionOverrides}
            customExpressionHeadOverrides={sceneState.customExpressionHeadOverrides}
            headPuppet={headPuppet}
            onChangeHeadPuppet={onChangeHeadPuppet}
            onToggleRecordHeadPuppet={onToggleRecordHeadPuppet}
            onClearHeadPuppetLayer={onClearHeadPuppetLayer}
            liveFaceCamOpen={liveFaceCamOpen}
            liveFaceCaptureRef={liveFaceCaptureRef}
            previewTeethOpenCharId={previewTeethOpenCharId}
            onChangePreviewTeethOpenCharId={onChangePreviewTeethOpenCharId}
            jawCalibrationPreview={jawCalibrationPreview}
            onChangeJawCalibrationPreview={onChangeJawCalibrationPreview}
            liveFaceTuning={liveFaceTuning}
            liveFaceCalibration={liveFaceCalibration}
            onChangeLiveFaceTuning={onChangeLiveFaceTuning}
            onChangeLiveFaceCalibration={onChangeLiveFaceCalibration}
            onOpenLiveFaceCam={onOpenLiveFaceCam}
            onRecenterLiveFaceHead={onRecenterLiveFaceHead}
            onToggleLiveFaceCam={onToggleLiveFaceCam}
            onClearLiveFaceCamLayer={onClearLiveFaceCamLayer}
            onSelectFaceRegion={onSelectFaceRegion}
            onExitExpressionPresetMode={onExitExpressionPresetMode}
            onUpdateSceneItem={onUpdateSceneItem}
            onKeyFaceExpression={onKeyFaceExpression}
            onSaveExpressionOverride={onSaveExpressionOverride}
            onJumpToTime={onJumpToTime}
          />
        ) : (
          <>
            {!resolvedContext && (
              <div className="p-3.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs text-slate-700 dark:text-[#9CB0A3] leading-relaxed">
                Select any item in <span className="font-bold text-slate-900 dark:text-white">SCENE</span>,{' '}
                <span className="font-bold text-slate-900 dark:text-white">ASSETS</span>,{' '}
                <span className="font-bold text-slate-900 dark:text-white">ANIMATE</span>, or click directly inside the 3D viewport to edit its controls here.
              </div>
            )}

            {inspectorChar && charInspectorTab === 'character' && (
              <>
                <StoryRightSceneItemSection
                  sceneState={sceneState}
                  sceneItem={inspectorChar}
                  playhead={playhead}
                  characters={characters}
                  nonAudioTargets={nonAudioTargets}
                  audioClips={audioClips}
                  smoothStrength={smoothStrength}
                  onChangeSmoothStrength={setSmoothStrength}
                  onUpdateSceneItem={onUpdateSceneItem}
                  onKeyAttachObject={onKeyAttachObject}
                  onDetachObjectAtPlayhead={onDetachObjectAtPlayhead}
                  onUpdateAttachmentOffset={onUpdateAttachmentOffset}
                  onDeleteAttachmentKey={onDeleteAttachmentKey}
                  onKeyItemTransform={onKeyItemTransform}
                  onJumpToTime={onJumpToTime}
                  onSelectCharacterExpression={onSelectCharacterExpression}
                  onResetFaceToNeutral={onResetFaceToNeutral}
                  onSelectPuppetPart={onSelectPuppetPart}
                  onUpdatePuppetJoint={onUpdatePuppetJoint}
                  onResetPuppetJoint={onResetPuppetJoint}
                  onResetCharacterToNeutral={onResetCharacterToNeutral}
                  onSaveCharacterDefaults={onSaveCharacterDefaults}
                  onRevertCharacterToZero={onRevertCharacterToZero}
                  savedCharacterDefaultInfo={
                    getSavedCharacterDefaultInfo
                      ? getSavedCharacterDefaultInfo(inspectorChar)
                      : undefined
                  }
                  onUpdateHandPose={onUpdateHandPose}
                  transformTool={transformTool}
                  onChangeTransformTool={onChangeTransformTool}
                  onToggleLimbPin={onToggleLimbPin}
                  onSetLimbPinsBatch={onSetLimbPinsBatch}
                  onKeyLimbPins={onKeyLimbPins}
                  onUnpinAllLimbs={onUnpinAllLimbs}
                  onCaptureRagdollPose={onCaptureRagdollPose}
                  onUpdateMotionStep={onUpdateMotionStep}
                  onApplyPoseToClip={onApplyPoseToClip}
                  onBakePropPhysics={onBakePropPhysics}
                  onSmoothItemPath={onSmoothItemPath}
                  onDropItemToSurface={onDropItemToSurface}
                  onQuickWalkToTarget={onQuickWalkToTarget}
                  onQuickSitOnProp={onQuickSitOnProp}
                  onQuickConverseOverlay={onQuickConverseOverlay}
                  onOpenPinPathPlanner={onOpenPinPathPlanner}
                  inspectItemPbrChannels={inspectItemPbrChannels}
                  inspectItemPbrMaterials={inspectItemPbrMaterials}
                />
                {onAddLightShaftForCharacter &&
                  onUpdateLightShaft &&
                  onDeleteLightShaft && (
                    <StoryLightShaftSection
                      characterItem={inspectorChar}
                      shafts={sceneState.lightShafts ?? []}
                      onAddShaftForCharacter={onAddLightShaftForCharacter}
                      onUpdateShaft={onUpdateLightShaft}
                      onDeleteShaft={onDeleteLightShaft}
                      onSelectShaft={onSelectLightShaft}
                    />
                  )}
              </>
            )}

            {inspectorChar && charInspectorTab === 'livePoser' && (() => {
              const activePartDef =
                resolvedContext?.kind === 'puppetPart'
                  ? STORY_PUPPET_PARTS.find((p) => p.id === activePuppetPart) ?? null
                  : null;
              return (
                <div className="space-y-2.5">
                  {activePartDef && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border border-[#365B43] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                          Active Dot
                        </div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-[#F4EFE4] truncate">
                          {activePartDef.label}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSwitchCharTab('joint')}
                        className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-extrabold text-slate-800 dark:text-[#F3C454] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                        title="Open exact rotation sliders for the active joint"
                      >
                        <span>Fine-tune</span>
                        <ArrowRight size={10} />
                      </button>
                    </div>
                  )}
                  <StorySmartSnapCard
                    standaloneTab
                    character={inspectorChar}
                    onUpdateSceneItem={onUpdateSceneItem}
                    marionetteMode={marionetteMode}
                    onSetMarionetteMode={onSetMarionetteMode}
                    pinAdjustActive={smartSnapPinAdjustActive}
                    onSetPinAdjustActive={onSetSmartSnapPinAdjustActive}
                    pinMirrorPaired={smartSnapPinMirrorPaired}
                    onSetPinMirrorPaired={onSetSmartSnapPinMirrorPaired}
                    pinPalmPreview={smartSnapPinPalmPreview}
                    onSetPinPalmPreview={onSetSmartSnapPinPalmPreview}
                    pinZone={smartSnapPinZone}
                    onSetPinZone={onSetSmartSnapPinZone}
                    pinSurfaceConform={smartSnapPinSurfaceConform}
                    onSetPinSurfaceConform={onSetSmartSnapPinSurfaceConform}
                    orthoLockMode={orthoLockMode}
                    onChangeOrthoLockMode={onChangeOrthoLockMode}
                    bodyMapContext={getCharacterBodyMapContext?.(inspectorChar)}
                    onUpdateAnchorOffset={onUpdateSmartSnapAnchorOffset}
                    onResetFacialAnchorOffsets={onResetFacialAnchorOffsets}
                    onResetBodyMapZone={onResetBodyMapZone}
                    onSnapBodyMapPinToMesh={onSnapBodyMapPinToMesh}
                    onSnapBodyMapZoneToMesh={onSnapBodyMapZoneToMesh}
                    onInsertContactBeat={onInsertContactBeat}
                    onJoinSmartSnapAnchor={onJoinSmartSnapAnchor}
                    onSaveCustomSmartSnapJoin={onSaveCustomSmartSnapJoin}
                    onMirrorCustomSmartSnapJoin={onMirrorCustomSmartSnapJoin}
                    onApplyPosturePreset={onApplyPosturePreset}
                  />
                </div>
              );
            })()}

            {inspectorChar && charInspectorTab === 'joint' && (
              <StoryRightPuppetPartSection
                sceneState={sceneState}
                itemId={inspectorChar.id}
                part={activePuppetPart}
                playhead={playhead}
                activeCharacter={inspectorChar}
                onUpdateSceneItem={onUpdateSceneItem}
                onSelectPuppetPart={onSelectPuppetPart}
                onUpdatePuppetJoint={onUpdatePuppetJoint}
                onCopyPuppetPoseSide={onCopyPuppetPoseSide}
                onResetPuppetJoint={onResetPuppetJoint}
                onResetCharacterToNeutral={onResetCharacterToNeutral}
                onUpdateHandPose={onUpdateHandPose}
                transformTool={transformTool}
                onChangeTransformTool={onChangeTransformTool}
                onToggleLimbPin={onToggleLimbPin}
                onSetLimbPinsBatch={onSetLimbPinsBatch}
                hideBackLink
              />
            )}

            {!inspectorChar && resolvedContext?.kind === 'sceneItem' && sceneItem && (
              <StoryRightSceneItemSection
                sceneState={sceneState}
                sceneItem={sceneItem}
                playhead={playhead}
                characters={characters}
                nonAudioTargets={nonAudioTargets}
                audioClips={audioClips}
                smoothStrength={smoothStrength}
                onChangeSmoothStrength={setSmoothStrength}
                onUpdateSceneItem={onUpdateSceneItem}
                onKeyAttachObject={onKeyAttachObject}
                onDetachObjectAtPlayhead={onDetachObjectAtPlayhead}
                onUpdateAttachmentOffset={onUpdateAttachmentOffset}
                onDeleteAttachmentKey={onDeleteAttachmentKey}
                onKeyItemTransform={onKeyItemTransform}
                onJumpToTime={onJumpToTime}
                onSelectCharacterExpression={onSelectCharacterExpression}
                onResetFaceToNeutral={onResetFaceToNeutral}
                onSelectPuppetPart={onSelectPuppetPart}
                onUpdatePuppetJoint={onUpdatePuppetJoint}
                onResetPuppetJoint={onResetPuppetJoint}
                onResetCharacterToNeutral={onResetCharacterToNeutral}
                onSaveCharacterDefaults={onSaveCharacterDefaults}
                onRevertCharacterToZero={onRevertCharacterToZero}
                savedCharacterDefaultInfo={undefined}
                onUpdateHandPose={onUpdateHandPose}
                transformTool={transformTool}
                onChangeTransformTool={onChangeTransformTool}
                onToggleLimbPin={onToggleLimbPin}
                onSetLimbPinsBatch={onSetLimbPinsBatch}
                onKeyLimbPins={onKeyLimbPins}
                onUnpinAllLimbs={onUnpinAllLimbs}
                onCaptureRagdollPose={onCaptureRagdollPose}
                onUpdateMotionStep={onUpdateMotionStep}
                onApplyPoseToClip={onApplyPoseToClip}
                onBakePropPhysics={onBakePropPhysics}
                onSmoothItemPath={onSmoothItemPath}
                onDropItemToSurface={onDropItemToSurface}
                onQuickWalkToTarget={onQuickWalkToTarget}
                onQuickSitOnProp={onQuickSitOnProp}
                onQuickConverseOverlay={onQuickConverseOverlay}
                onOpenPinPathPlanner={onOpenPinPathPlanner}
                inspectItemPbrChannels={inspectItemPbrChannels}
                inspectItemPbrMaterials={inspectItemPbrMaterials}
              />
            )}
          </>
        )}

        {!faceStudioActive && resolvedContext?.kind === 'motionPreset' && (
          <StoryRightMotionPresetSection
            store={store}
            preset={resolvedContext.preset}
            previewTargetForMotion={previewTargetForMotion}
            activeCharacter={activeCharacter}
            characters={characters}
            designerSlowMo={designerSlowMo}
            onChangeDesignerSlowMo={onChangeDesignerSlowMo}
            designerSoloStage={designerSoloStage}
            onToggleDesignerSoloStage={onToggleDesignerSoloStage}
            designerStageActive={designerStageActive}
            onSetDesignerStageActive={onSetDesignerStageActive}
            onFocusDesignerAngle={onFocusDesignerAngle}
            onChangeDesignerPreview={onChangeDesignerPreview}
            returnToPinPath={resolvedContext.returnToPinPath}
            onReturnToPinPath={onReturnToPinPath}
            onOpenActionDesigner={
              onOpenActionDesigner
                ? () =>
                    onOpenActionDesigner({
                      characterId: activeCharacter?.id,
                      returnToPinPath: resolvedContext.returnToPinPath,
                    })
                : undefined
            }
            onOpenPinPath={onOpenPinPath}
            onAddAssetToScene={onAddAssetToScene}
            onApplyMotionToCharacter={onApplyMotionToCharacter}
            onAddMotionToChain={onAddMotionToChain}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'actionDesigner' && (
          <StoryRightActionDesignerSection
            store={store}
            sceneState={sceneState}
            initialActionId={resolvedContext.actionId}
            initialCharacterId={resolvedContext.characterId ?? activeCharacter?.id}
            initialTargetPropId={resolvedContext.targetPropId}
            returnToPinPath={resolvedContext.returnToPinPath}
            previewTargetForCharacter={buildPreviewTargetForCharacter}
            onSelectCharacter={onSelectCharacterForActionDesigner}
            onReturnToPinPath={onReturnToPinPath}
            onOpenWalkDesigner={
              onOpenWalkDesigner
                ? () =>
                    onOpenWalkDesigner({
                      returnToPinPath: resolvedContext.returnToPinPath,
                    })
                : undefined
            }
            onOpenPinPath={onOpenPinPath}
            onAddAssetToScene={onAddAssetToScene}
            onAddMotionToChain={onAddMotionToChain}
            onApplyToPinPath={onApplyActionToPinPath}
            onRebakePinPath={onRebakePinPath}
            measureCharacterPinMetrics={measureCharacterPinMetrics}
            measureItemBounds={measureItemBounds}
            designerSlowMo={designerSlowMo}
            onChangeDesignerSlowMo={onChangeDesignerSlowMo}
            designerSoloStage={designerSoloStage}
            onToggleDesignerSoloStage={onToggleDesignerSoloStage}
            designerStageActive={designerStageActive}
            onSetDesignerStageActive={onSetDesignerStageActive}
            onFocusDesignerAngle={onFocusDesignerAngle}
            onChangeDesignerPreview={onChangeDesignerPreview}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'gestureDesigner' && (
          <StoryRightGestureDesignerSection
            store={store}
            sceneState={sceneState}
            initialGestureId={resolvedContext.gestureId}
            initialCharacterId={resolvedContext.characterId ?? activeCharacter?.id}
            previewTargetForCharacter={buildPreviewTargetForCharacter}
            onSelectCharacter={onSelectCharacterForActionDesigner}
            onSelectCharacterExpression={onSelectCharacterExpression}
            onAddAssetToScene={onAddAssetToScene}
            onAddMotionToChain={onAddMotionToChain}
            designerSlowMo={designerSlowMo}
            onChangeDesignerSlowMo={onChangeDesignerSlowMo}
            designerSoloStage={designerSoloStage}
            onToggleDesignerSoloStage={onToggleDesignerSoloStage}
            designerStageActive={designerStageActive}
            onSetDesignerStageActive={onSetDesignerStageActive}
            onFocusDesignerAngle={onFocusDesignerAngle}
            onChangeDesignerPreview={onChangeDesignerPreview}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'headPuppeteer' && (
          <StoryRightHeadPuppeteerSection
            sceneState={sceneState}
            activeCharacter={activeCharacter}
            initialCharacterId={resolvedContext.characterId ?? activeCharacter?.id}
            headPuppet={headPuppet}
            onSelectCharacter={onSelectCharacterForActionDesigner}
            onChangeHeadPuppet={onChangeHeadPuppet}
            onToggleRecordHeadPuppet={onToggleRecordHeadPuppet}
            onClearHeadPuppetLayer={onClearHeadPuppetLayer}
            onUpdateSceneItem={onUpdateSceneItem}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'asset' && (
          resolvedContext.asset.kind === 'animation' ? (
            <StoryAnimationImportInspector
              store={store}
              preset={resolvedContext.asset.preset}
              formatBadge={resolvedContext.asset.formatBadge}
              sourceAssetId={resolvedContext.asset.sourceAssetId}
              characters={characters}
              activeCharacter={activeCharacter}
              previewState={storyAnimPreview}
              onChangePreviewState={(next) => onChangeStoryAnimPreview?.(next)}
              onRequestAutoGround={(charId, preset, cal) =>
                onRequestAutoGroundAnim?.(charId, preset, cal) ?? null
              }
              onCommitToTimeline={(charId, preset, cal, mask) =>
                onCommitAnimToTimeline?.(charId, preset, cal, mask)
              }
              onPresetSaved={(updated, badge, srcAssetId) =>
                onAnimPresetSaved?.(updated, badge, srcAssetId)
              }
              onPresetDeleted={onAnimPresetDeleted}
              onOpenMixer={onOpenMixer}
              previewTargetForCharacter={buildPreviewTargetForCharacter}
              onAddAssetToScene={onAddAssetToScene}
            />
          ) : (
            <StoryRightAssetPreviewSection
              store={store}
              previewAsset={resolvedContext.asset}
              onAddAssetToScene={onAddAssetToScene}
              onApplyBackdrop={onApplyBackdrop}
            />
          )
        )}

        {resolvedContext?.kind === 'voiceStudio' && (() => {
          const voiceChar =
            sceneState.items.find((i) => i.id === resolvedContext.characterId) ?? activeCharacter;
          if (!voiceChar || !onInsertSpeechClip) return null;
          return (
            <StoryRightVoiceStudio
              mode={resolvedContext.mode}
              character={voiceChar}
              playhead={playhead}
              sceneDuration={sceneState.duration}
              onChangeMode={(nextMode) => onOpenVoiceStudio?.(nextMode, voiceChar.id)}
              onCloseToFaceRig={() => onCloseVoiceStudio?.()}
              onUpdateCharacter={onUpdateSceneItem}
              onInsertSpeechClip={onInsertSpeechClip}
            />
          );
        })()}

        {resolvedContext?.kind === 'viseme' && (
          <StoryRightVisemeSection
            sceneState={sceneState}
            visemeId={resolvedContext.visemeId}
            activeCharacter={activeCharacter}
            timelinePhonemeRef={
              resolvedContext.speechClipId &&
              resolvedContext.wordId &&
              resolvedContext.chipId &&
              resolvedContext.characterId
                ? {
                    characterId: resolvedContext.characterId,
                    speechClipId: resolvedContext.speechClipId,
                    wordId: resolvedContext.wordId,
                    chipId: resolvedContext.chipId,
                  }
                : null
            }
            onUpdateVisemeOverride={onUpdateVisemeOverride}
            onResetVisemeOverride={onResetVisemeOverride}
            onChangeVisemeStrength={onChangeVisemeStrength}
            onSaveVisemeOverride={onSaveVisemeOverride}
            onUpdateTimelineChipPhoneme={onUpdateTimelineChipPhoneme}
            onUpdateTimelineChipShape={onUpdateTimelineChipShape}
            onResetTimelineChipShape={onResetTimelineChipShape}
            onSplitTimelineChip={onSplitTimelineChip}
            onDeleteTimelineChip={onDeleteTimelineChip}
            onUpdateSceneItem={onUpdateSceneItem}
            previewTeethOpenCharId={previewTeethOpenCharId}
            onChangePreviewTeethOpenCharId={onChangePreviewTeethOpenCharId}
            jawCalibrationPreview={jawCalibrationPreview}
            onChangeJawCalibrationPreview={onChangeJawCalibrationPreview}
          />
        )}

        {!faceStudioActive && !inspectorChar && resolvedContext?.kind === 'puppetPart' && (
          <StoryRightPuppetPartSection
            sceneState={sceneState}
            itemId={resolvedContext.itemId}
            part={resolvedContext.part}
            playhead={playhead}
            activeCharacter={activeCharacter}
            onUpdateSceneItem={onUpdateSceneItem}
            onSelectPuppetPart={onSelectPuppetPart}
            onUpdatePuppetJoint={onUpdatePuppetJoint}
            onCopyPuppetPoseSide={onCopyPuppetPoseSide}
            onResetPuppetJoint={onResetPuppetJoint}
            onResetCharacterToNeutral={onResetCharacterToNeutral}
            onUpdateHandPose={onUpdateHandPose}
            transformTool={transformTool}
            onChangeTransformTool={onChangeTransformTool}
            onToggleLimbPin={onToggleLimbPin}
            onSetLimbPinsBatch={onSetLimbPinsBatch}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'light' && sceneLight && (
          <StoryRightLightSection
            sceneLight={sceneLight}
            characterItems={characters}
            soloLightId={sceneState.look.soloLightId ?? null}
            onToggleSoloLight={
              onUpdateLook
                ? (lightId) =>
                    onUpdateLook({
                      soloLightId:
                        sceneState.look.soloLightId === lightId ? null : lightId,
                    })
                : undefined
            }
            onUpdateLight={onUpdateLight}
          />
        )}

        {!faceStudioActive &&
          resolvedContext?.kind === 'lightShaft' &&
          sceneLightShaft &&
          onUpdateLightShaft &&
          onDeleteLightShaft &&
          onStartDrawLightShaft &&
          onCancelDrawLightShaft && (
            <StoryRightLightShaftInspector
              shaft={sceneLightShaft}
              characterItems={characters}
              shaftDrawState={shaftDrawState}
              shaftHandleMode={shaftHandleMode}
              onChangeShaftHandleMode={(mode) => onChangeShaftHandleMode?.(mode)}
              onEnsureMoveTool={() => {
                if (transformTool === 'select') {
                  onChangeTransformTool?.('move');
                }
              }}
              onUpdateShaft={onUpdateLightShaft}
              onDeleteShaft={onDeleteLightShaft}
              onStartDrawShaft={onStartDrawLightShaft}
              onCancelDrawShaft={onCancelDrawLightShaft}
            />
          )}

        {!faceStudioActive && resolvedContext?.kind === 'camera' && sceneCamera && (
          <StoryRightCameraSection
            sceneState={sceneState}
            sceneCamera={sceneCamera}
            nonAudioTargets={nonAudioTargets}
            onUpdateCamera={onUpdateCamera}
            onSwitchToCamera={onSwitchToCamera}
            onMatchCameraToCurrentView={onMatchCameraToCurrentView}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'motionClip' && (
          <StoryRightMotionClipSection
            sceneState={sceneState}
            itemId={resolvedContext.itemId}
            stepId={resolvedContext.stepId}
            playhead={playhead}
            store={store}
            onUpdateMotionStep={onUpdateMotionStep}
            onSplitMotionStep={onSplitMotionStep}
            onDuplicateMotionStep={onDuplicateMotionStep}
            onDeleteMotionStep={onDeleteMotionStep}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'keyframe' && (
          <StoryRightKeyframeSection
            sceneState={sceneState}
            itemId={resolvedContext.itemId}
            keyframeId={resolvedContext.keyframeId}
            onUpdateKeyframe={onUpdateKeyframe}
            onJumpToTime={onJumpToTime}
            onDuplicateKeyframe={onDuplicateKeyframe}
            onDeleteKeyframe={onDeleteKeyframe}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'cameraLookCue' && (
          <StoryRightCameraLookCueSection
            sceneState={sceneState}
            cueId={resolvedContext.cueId}
            onUpdateCameraLookCue={onUpdateCameraLookCue}
            onUpdateCameraCueFromLive={onUpdateCameraCueFromLive}
            onDeleteCameraLookCue={onDeleteCameraLookCue}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'beat' && (
          <StoryRightBeatSection
            sceneState={sceneState}
            beatId={resolvedContext.beatId}
            onUpdateBeat={onUpdateBeat}
            onJumpToBeat={onJumpToBeat}
            onDeleteBeat={onDeleteBeat}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'animLayer' && (
          <StoryRightAnimLayerSection
            sceneState={sceneState}
            itemId={resolvedContext.itemId}
            layerId={resolvedContext.layerId}
            onUpdateAnimLayer={onUpdateAnimLayer}
            onSelectAnimLayer={onSelectAnimLayer}
          />
        )}

        {!faceStudioActive && resolvedContext?.kind === 'storyboardShot' && (() => {
          const shot = storyboardShots.find((s) => s.id === resolvedContext.shotId);
          if (!shot || !onUpdateStoryboardShot || !onTogglePreviewStoryboardShot || !onCaptureStoryboardShotThumb) {
            return null;
          }
          return (
            <StoryRightStoryboardShotSection
              sceneState={sceneState}
              shot={shot}
              allShots={storyboardShots}
              characters={characters}
              isPreviewingShot={isPreviewingStoryboardShot}
              loopPreviewShot={loopStoryboardShotPreview}
              onToggleLoopPreviewShot={onToggleLoopStoryboardShotPreview}
              onTogglePreviewShot={onTogglePreviewStoryboardShot}
              onCaptureShotThumb={onCaptureStoryboardShotThumb}
              onUpdateShot={onUpdateStoryboardShot}
              onAddShotToTimeline={onAddStoryboardShotToTimeline}
              previewShotProgress={previewShotProgress}
              onPreviewShotProgressChange={onPreviewShotProgressChange}
              transformTool={transformTool}
              onChangeTransformTool={onChangeTransformTool}
              onOpenPinPathPlanner={onOpenPinPathPlanner}
              coreMotionBindings={store.currentProject?.coreMotionBindings}
              customMotionLibrary={store.currentProject?.customMotionLibrary}
              onOpenFullVisualBrowser={onOpenFullVisualBrowser}
            />
          );
        })()}
        {!faceStudioActive && resolvedContext?.kind === 'springBoneChain' && (() => {
          const targetChar = sceneState.items.find((i) => i.id === resolvedContext.itemId);
          const chain = targetChar?.springBoneChains?.find((c) => c.id === resolvedContext.chainId);
          if (!targetChar || !chain || !onUpdateSpringBoneChain || !onDeleteSpringBoneChain) {
            return null;
          }
          return (
            <SpringBoneModifyInspector
              characterName={targetChar.name}
              chain={chain}
              selectedJointIndex={selectedSpringJointIndex}
              onSelectJointIndex={onSelectSpringBoneJoint}
              onUpdateChain={(patch) => onUpdateSpringBoneChain(targetChar.id, chain.id, patch)}
              onResetRestPose={() => onResetSpringBoneChain?.(targetChar.id, chain.id)}
              onDeleteChain={() => onDeleteSpringBoneChain(targetChar.id, chain.id)}
              onDoneEditing={onDoneEditingSpringBone}
            />
          );
        })()}
        {!faceStudioActive &&
          resolvedContext?.kind === 'skyAtmosphere' &&
          onUpdateLook && (
            <StoryRightSkyAtmosphereSection
              sceneState={sceneState}
              onUpdateLook={onUpdateLook}
              onOpenCinemaRender={onOpenCinemaRender}
              onAddLightShaftForCharacter={onAddLightShaftForCharacter}
              onUpdateLightShaft={onUpdateLightShaft}
              onDeleteLightShaft={onDeleteLightShaft}
              onSelectLightShaft={onSelectLightShaft}
            />
          )}
        {!faceStudioActive &&
          resolvedContext?.kind === 'renderSettings' &&
          onUpdateLook &&
          onApplyCinemaPreset && (
            <StoryRightRenderSection
              sceneState={sceneState}
              onUpdateLook={onUpdateLook}
              onApplyCinemaPreset={onApplyCinemaPreset}
              renderExportSettings={renderExportSettings}
              stillPreview={stillPreview}
              isRenderingStill={isRenderingStill}
              renderProgress={renderProgress}
              renderResult={renderResult}
              renderError={renderError}
              onUpdateRenderExportSettings={onUpdateRenderExportSettings}
              onPreviewStill={onPreviewStill}
              onClearStillPreview={onClearStillPreview}
              onStartVideoRender={onStartVideoRender}
              onCancelVideoRender={onCancelVideoRender}
              onClearRenderResult={onClearRenderResult}
            />
          )}
        {!faceStudioActive &&
          resolvedContext?.kind === 'stageSenseTarget' &&
          onSelectStageSenseTarget &&
          onUpdateStageSenseOverride &&
          onResetStageSenseOverride && (
            <StoryRightStageSenseSection
              target={
                stageSenseTargets.find((t) => t.id === resolvedContext.targetId) ?? null
              }
              override={sceneState.stageSense?.overrides?.[resolvedContext.targetId]}
              allTargets={stageSenseTargets}
              onSelectTarget={onSelectStageSenseTarget}
              onUpdateOverride={onUpdateStageSenseOverride}
              onResetOverride={onResetStageSenseOverride}
              onPromoteToSceneProp={onPromoteStageSenseTarget}
              onSelectSceneItem={onSelectSceneItemFromStageSense}
              onRescanFrame={onRescanStageSense}
              activeCharacterName={activeCharacter?.name ?? null}
              onDirectAction={onDirectStageSenseAction}
            />
          )}
      </div>

      {mixerTarget && onCloseMixer && onBakeMixedMotion && onChangeStoryMixPreview && (
        <StoryMotionMixerPanel
          store={store}
          initialSlotA={mixerTarget}
          externalSlotB={mixerExternalSlotB}
          catalog={mixerCatalog}
          characters={characters}
          activeCharacter={activeCharacter}
          mixPreview={storyMixPreview}
          onChangeMixPreview={onChangeStoryMixPreview}
          isPickingSlotB={isPickingMixSlotB}
          onTogglePickSlotB={(picking) => onTogglePickMixSlotB?.(picking)}
          onBakeMixedMotion={onBakeMixedMotion}
          onSavedMixedMotion={(saved) => onSavedMixedMotion?.(saved)}
          onAddMixedToTimeline={(charId, saved) => onAddMixedToTimeline?.(charId, saved)}
          onClose={onCloseMixer}
        />
      )}
    </aside>
  );
};

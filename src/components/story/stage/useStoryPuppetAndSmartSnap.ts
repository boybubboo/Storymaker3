import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MakerStore } from '../../../store/useMakerStore';
import { saveLibraryAsDefault, serializePhonemeLibrary } from '../../../three/animation/voiceDirector';
import {
  BODY_MAP_ZONE_BY_ID,
  buildUpdatedCharacterBodyMap,
  resetCharacterBodyMapZone,
  resolveEffectiveCharacterBodyMap,
} from '../../../three/story/storyBodyMap';
import {
  buildContactBeatKeyframes,
  CONTACT_BEAT_BY_ID,
  extractBeatPeakActingDelta,
  resolveBeatContactRequest,
  type StoryContactBeatId,
} from '../../../three/story/storyContactBeats';
import { puppetPartToLimbPin } from '../../../three/story/storyFullBodyIK';
import {
  copyPuppetPoseSideToOpposite,
  mirrorFullPuppetPose,
  smoothPuppetKeyframes,
  type StoryMirrorSideScope,
} from '../../../three/story/storyMarionetteRig';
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
} from '../../../three/story/storySmartSnap';
import type {
  CharacterBodyMapSettings,
  MotionActorTarget,
  SavedPosePreset,
  StoryAnimationLayer,
  StoryHandPose,
  StoryLimbPinId,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneState,
  StoryTransformTool,
} from '../../../types/maker';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryCustomSmartSnapJoin,
} from '../../../types/story';
import type { CharacterBodyMapUIContext } from '../rightPanel/StorySmartSnapCard';
import { cloneSpringBoneChains } from '../springBones/SpringBoneManager';
import {
  buildRevertCharacterToZeroPatch,
  extractStoryCharacterDefaults,
  resolveLinkedCustomAssetId,
  saveLocalStoryCharacterDefaults,
} from '../storyCharacterDefaults';
import {
  buildCharacterPhonemeLibrary,
  clampNum,
  DEFAULT_HAND_POSE,
  EMPTY_PUPPET_JOINT_POSE,
  getStoryCharacterVoiceKey,
  resolveMotionChainSpans,
  STORY_PUPPET_PARTS,
  type StoryModifyContext,
} from '../storyHelpers';
import {
  commitLayerPatchToItem,
  countLimbPinKeyframes,
  evaluateLayeredCharacterMotionAndFace,
  evaluateLayeredCharacterPoseAndFace,
  evaluateLimbPinsAtTime,
  getActiveTargetLayer,
} from '../storyLayerCurveHelpers';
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
} from '../storySavedPoses';
import type { StoryViewportActions } from '../StoryViewport3D';
import { upsertKeyframeIntoList, type StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStoryPuppetAndSmartSnapArgs {
  store: MakerStore;
  sceneState: StorySceneState;
  sceneStateRef: React.MutableRefObject<StorySceneState>;
  activeCharacter: StorySceneItem | null;
  selectedIds: string[];
  modifyContext: StoryModifyContext;
  isRecording: boolean;
  isPlaying: boolean;
  isPreviewMode: boolean;
  springBoneDrawMode: boolean;
  shaftDrawState: { shaftId: string; step: 'target' | 'source' } | null;
  playheadRef: React.MutableRefObject<number>;
  viewportActionsRef: React.RefObject<StoryViewportActions | null>;
  updateStoryScene: StoryUpdateSceneFn;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setModifyContext: React.Dispatch<React.SetStateAction<StoryModifyContext>>;
  setTransformTool: React.Dispatch<React.SetStateAction<StoryTransformTool>>;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
}

export function useStoryPuppetAndSmartSnap({
  store,
  sceneState,
  sceneStateRef,
  activeCharacter,
  selectedIds,
  modifyContext,
  isRecording,
  isPlaying,
  isPreviewMode,
  springBoneDrawMode,
  shaftDrawState,
  playheadRef,
  viewportActionsRef,
  updateStoryScene,
  setSelectedIds,
  setModifyContext,
  setTransformTool,
  setPlayhead,
}: UseStoryPuppetAndSmartSnapArgs) {
  const [smartSnapPinAdjustActive, setSmartSnapPinAdjustActive] = useState<boolean>(false);
  const [smartSnapPinMirrorPaired, setSmartSnapPinMirrorPaired] = useState<boolean>(true);
  const [smartSnapPinPalmPreview, setSmartSnapPinPalmPreview] = useState<boolean>(true);
  const [smartSnapPinZone, setSmartSnapPinZone] = useState<StoryBodyMapZoneId | 'all'>('headFace');
  const [smartSnapPinSurfaceConform, setSmartSnapPinSurfaceConform] = useState<boolean>(true);
  const [savedPoseVersion, setSavedPoseVersion] = useState(0);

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
    [isRecording]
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
    [isRecording]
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
    [isRecording, playheadRef, syncPuppetPoseInLayer, updateStoryScene]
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
              if (
                !ignoreSymmetry &&
                (mirrorToOpposite || item.puppetSymmetry) &&
                partDef?.oppositeId
              ) {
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
    [isRecording, playheadRef, syncPuppetPoseInLayer, updateStoryScene]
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
    [viewportActionsRef]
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
    [updateStoryScene, viewportActionsRef]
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
    [playheadRef, sceneStateRef, syncPuppetPoseAndHandsInLayer, updateStoryScene, viewportActionsRef]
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
      Array<(prev: CharacterBodyMapSettings | undefined) => CharacterBodyMapSettings>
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
      updater: (prev: CharacterBodyMapSettings | undefined) => CharacterBodyMapSettings,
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
      sceneStateRef,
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
    [enqueueBodyMapAssetUpdate, resolveLinkedAssetIdForCharacter, sceneStateRef, updateStoryScene]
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
    [handleUpdateSmartSnapAnchorOffset, smartSnapPinMirrorPaired, viewportActionsRef]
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
    [
      enqueueBodyMapAssetUpdate,
      resolveLinkedAssetIdForCharacter,
      sceneStateRef,
      updateStoryScene,
      viewportActionsRef,
    ]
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
    [
      isPlaying,
      playheadRef,
      sceneStateRef,
      setPlayhead,
      stopContactBeatPreview,
      updateStoryScene,
      viewportActionsRef,
    ]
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
    [activeCharacter?.id, selectedIds, setModifyContext, setSelectedIds, setTransformTool]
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
    [playheadRef, syncPuppetPoseInLayer, updateStoryScene]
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
    [playheadRef, updateStoryScene, viewportActionsRef]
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
    [playheadRef, updateStoryScene, viewportActionsRef]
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
    [playheadRef, updateStoryScene, viewportActionsRef]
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
    [playheadRef, updateStoryScene, viewportActionsRef]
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
    [playheadRef, updateStoryScene]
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
    [playheadRef, syncPuppetPoseAndHandsInLayer, updateStoryScene]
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
    [playheadRef, syncPuppetPoseAndHandsInLayer, updateStoryScene]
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
    [handleBatchUpdatePuppetJoints, updateStoryScene, viewportActionsRef]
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
    [playheadRef, updateStoryScene]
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
    [
      getCharacterSavedPoses,
      persistSavedPosesForTarget,
      playheadRef,
      sceneState.duration,
      sceneState.items,
      viewportActionsRef,
    ]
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
    [
      getCharacterSavedPoses,
      persistSavedPosesForTarget,
      playheadRef,
      sceneState.duration,
      sceneState.items,
      viewportActionsRef,
    ]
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
    [isRecording, playheadRef, updateStoryScene]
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
    [playheadRef, updateStoryScene]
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
    [isRecording, playheadRef, updateStoryScene]
  );

  return {
    smartSnapPinAdjustActive,
    setSmartSnapPinAdjustActive,
    smartSnapPinMirrorPaired,
    setSmartSnapPinMirrorPaired,
    smartSnapPinPalmPreview,
    setSmartSnapPinPalmPreview,
    smartSnapPinZone,
    setSmartSnapPinZone,
    smartSnapPinSurfaceConform,
    setSmartSnapPinSurfaceConform,
    savedPoseVersion,
    selectedPuppetPart,
    handleUpdatePuppetJoint,
    handleBatchUpdatePuppetJoints,
    handleJoinSmartSnapAnchor,
    handleSaveCustomSmartSnapJoin,
    handleMirrorCustomSmartSnapJoin,
    handleSelectSmartSnapAnchor,
    handleUpdateSmartSnapAnchorOffset,
    handleResetBodyMapZone,
    handleResetFacialAnchorOffsets,
    handleSnapBodyMapPinToMesh,
    handleSnapBodyMapZoneToMesh,
    getCharacterBodyMapContext,
    handleApplyPosturePreset,
    handleInsertContactBeat,
    handleSelectPuppetPart,
    handleResetPuppetJoint,
    handleToggleLimbPin,
    handleSetLimbPinsBatch,
    handleSwapPlantedFoot,
    handleKeyLimbPins,
    handleUnpinAllLimbs,
    handleMirrorFullPuppetPose,
    handleCopyPuppetPoseSide,
    handleSmoothPuppetKeyframes,
    handleCaptureRagdollPose,
    handleSaveCharacterDefaults,
    getCharacterSavedPoses,
    handleResetCharacterPose,
    handleSaveCharacterPose,
    handleOverwriteSavedCharacterPose,
    handleDeleteSavedPoseByTarget,
    handleApplySavedCharacterPose,
    handleRevertCharacterToZero,
    handleResetCharacterToNeutral,
    handleUpdateHandPose,
  };
}

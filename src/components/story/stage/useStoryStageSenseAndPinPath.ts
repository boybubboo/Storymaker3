import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { MakerStore } from '../../../store/useMakerStore';
import {
  createDefaultLivingLife,
  type GameLevel,
  type GameProject,
  type StoryLeftTab,
  type StoryMotionChainStep,
  type StoryObjectInteractionCapability,
  type StoryPinPathPlan,
  type StorySavedSetPreset,
  type StorySceneItem,
  type StorySceneState,
} from '../../../types/maker';
import type {
  StoryStageSenseConfig,
  StoryStageSenseOverride,
} from '../../../types/story';
import { uid } from '../../../utils/terrain';
import type { StoryAnimateSubTab } from '../leftPanel/StoryLeftAnimateTab';
import { bakePropPhysicsKeyframes, clampNum, resolveMotionChainSpans, type StoryModifyContext } from '../storyHelpers';
import {
  BASE_LAYER_ID,
  evaluateLayeredItemTransform,
} from '../storyLayerCurveHelpers';
import {
  createDefaultPinPathPlan,
  synthesizePinPathAnimation,
  type TargetPropBounds,
} from '../storyPinPathPlanner';
import { resolveEffectivePropSetup, resolveSeatSpotLocalX } from '../storyPropDefaults';
import {
  DEFAULT_STAGE_SENSE_CONFIG,
  type StageSenseScannedTarget,
} from '../storyStageSense';
import {
  buildPromotedSceneItemFromStageSense,
  findStageSenseObstaclesAlongPath,
  resolveStageSenseDirectActionPlan,
  setLatestStageSenseSnapshot,
  stageSenseTargetToBounds,
  type StageSenseDirectActionId,
} from '../storyStageSenseBridge';
import { sampleStoryWorldGroundY } from '../storyTerrainGround';
import type { StoryViewportActions } from '../StoryViewport3D';
import { upsertKeyframeIntoList, type StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStoryStageSenseAndPinPathArgs {
  store: MakerStore;
  currentProject: GameProject | null;
  currentLevel: GameLevel | null;
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  leftTab: StoryLeftTab;
  animateSubTab: StoryAnimateSubTab;
  isPreviewMode: boolean;
  playheadRef: React.RefObject<number>;
  viewportActionsRef: React.RefObject<StoryViewportActions | null>;
  updateStoryScene: StoryUpdateSceneFn;
  handleUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  setLeftTab: React.Dispatch<React.SetStateAction<StoryLeftTab>>;
  setAnimateSubTab: React.Dispatch<React.SetStateAction<StoryAnimateSubTab>>;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setModifyContext: React.Dispatch<React.SetStateAction<StoryModifyContext>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRecording: React.Dispatch<React.SetStateAction<boolean>>;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
}

export function useStoryStageSenseAndPinPath({
  store,
  currentProject,
  currentLevel,
  sceneState,
  activeCharacter,
  leftTab,
  animateSubTab,
  isPreviewMode,
  playheadRef,
  viewportActionsRef,
  updateStoryScene,
  handleUpdateSceneItem,
  setLeftTab,
  setAnimateSubTab,
  setSelectedIds,
  setModifyContext,
  setIsPlaying,
  setIsRecording,
  setPlayhead,
}: UseStoryStageSenseAndPinPathArgs) {
  const [stageSenseTargets, setStageSenseTargets] = useState<StageSenseScannedTarget[]>([]);
  const [pinClickMode, setPinClickMode] = useState<
    'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd'
  >('none');
  const [selectedPinTarget, setSelectedPinTarget] = useState<'none' | 'green' | 'red'>('none');

  useEffect(() => {
    setLatestStageSenseSnapshot(stageSenseTargets);
  }, [stageSenseTargets]);

  useEffect(() => {
    if (leftTab !== 'animate' || animateSubTab !== 'pinPath' || isPreviewMode) {
      setPinClickMode('none');
    }
  }, [animateSubTab, isPreviewMode, leftTab]);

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
    [setModifyContext, setSelectedIds, updateStoryScene]
  );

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
    [
      currentLevel,
      handleUpdateSceneItem,
      playheadRef,
      sceneState.duration,
      sceneState.items,
      sceneState.worldImported,
      viewportActionsRef,
    ]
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
        (
          (Math.atan2(tgtXform.position[0] - destX, tgtXform.position[2] - destZ) * 180) /
          Math.PI
        ).toFixed(1)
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
    [
      playheadRef,
      sceneState.duration,
      sceneState.items,
      setPlayhead,
      updateStoryScene,
      viewportActionsRef,
    ]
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
            (
              (Math.atan2(camPose.position[0] - seatX, camPose.position[2] - seatZ) * 180) /
              Math.PI
            ).toFixed(1)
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
    [playheadRef, sceneState.duration, sceneState.items, updateStoryScene, viewportActionsRef]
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
    [playheadRef, sceneState.duration, updateStoryScene]
  );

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
      const redTargetItemId: string | null = seatProp?.id ?? null;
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
    [playheadRef, viewportActionsRef]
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
    [handleInitOrUpdatePinPlan, playheadRef, sceneState.duration, sceneState.items, viewportActionsRef]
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
    [buildInitialPinPlan, updateStoryScene, viewportActionsRef]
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
          capability?: StoryObjectInteractionCapability;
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
                  const yawRad =
                    ((baked.computed.finalYawDeg ?? baked.rotationDeg[1] ?? 0) * Math.PI) / 180;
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
    [
      buildInitialPinPlan,
      sceneState,
      setIsPlaying,
      setPlayhead,
      stageSenseTargets,
      updateStoryScene,
      viewportActionsRef,
    ]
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
    [
      activeCharacter,
      buildInitialPinPlan,
      handleProcessPinPath,
      playheadRef,
      sceneState,
      setAnimateSubTab,
      setLeftTab,
      setModifyContext,
      setSelectedIds,
      viewportActionsRef,
    ]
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
    [
      buildInitialPinPlan,
      setAnimateSubTab,
      setLeftTab,
      setModifyContext,
      setSelectedIds,
      updateStoryScene,
      viewportActionsRef,
    ]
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
    [sceneState, store, viewportActionsRef]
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
        {
          label: clearAnimation ? `Load Blank Episode (${preset.name})` : `Load Set (${preset.name})`,
        }
      );
      const firstId = nextItems[0]?.id;
      setSelectedIds(firstId ? [firstId] : []);
      setModifyContext(firstId ? { kind: 'sceneItem', itemId: firstId } : null);
    },
    [
      currentProject?.savedStorySets,
      setIsPlaying,
      setIsRecording,
      setModifyContext,
      setPlayhead,
      setSelectedIds,
      updateStoryScene,
    ]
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
  }, [setIsPlaying, setIsRecording, setPlayhead, updateStoryScene]);

  return {
    stageSenseTargets,
    setStageSenseTargets,
    pinClickMode,
    setPinClickMode,
    selectedPinTarget,
    setSelectedPinTarget,
    handleUpdateStageSense,
    handleUpdateStageSenseOverride,
    handleResetStageSenseOverride,
    handlePromoteStageSenseTarget,
    handleDropItemToSurface,
    handleQuickWalkToTarget,
    handleQuickSitOnProp,
    handleQuickConverseOverlay,
    handleInitOrUpdatePinPlan,
    handleDeletePinPlan,
    handleSnapRedToPropTop,
    handleMatchRedFrontToCamera,
    handleProcessPinPath,
    handleDirectStageSenseAction,
    handlePreviewSeatContact,
    handleOpenPinPathPlanner,
    handleSaveStorySet,
    handleLoadStorySet,
    handleDeleteStorySet,
    handleResetAnimationKeepSet,
  };
}

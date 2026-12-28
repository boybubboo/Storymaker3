import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildNativeStoryAnimationLibrary,
  inferMotionCategory,
} from '../../../data/motionLibrary';
import type { MakerStore } from '../../../store/useMakerStore';
import type {
  CustomAssetMeta,
  CustomMotionPreset,
  MotionImportCalibration,
  MotionLibraryCategory,
  MotionMixConfig,
  StoryAnimationFormatBadge,
  StoryAnimLayerMask,
  StoryHandPose,
  StoryMotionChainStep,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import type { StoryAnimPreviewState } from '../rightPanel/StoryAnimationImportInspector';
import type {
  StoryMixPreviewState,
  StoryMotionMixerCatalogItem,
} from '../rightPanel/StoryMotionMixerPanel';
import {
  clampNum,
  getStoryMotionPresetDefault,
  resolveAnimationFormatBadge,
  resolveBaseClipInsertWindow,
  resolveMotionChainSpans,
  type StoryModifyContext,
  type StoryMotionPresetDef,
} from '../storyHelpers';
import { commitLayerPatchToItem, getActiveTargetLayer } from '../storyLayerCurveHelpers';
import { splitMotionChainStepsAtPlayhead } from '../storyMotionSplit';
import { isLocomotionSlot } from '../storyWalkGait';
import type { StoryViewportActions } from '../StoryViewport3D';
import { normalizeStorySceneState, type StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStoryMotionMixerActionsArgs {
  store: MakerStore;
  customAssets: CustomAssetMeta[];
  bundledDefaultCharacter: CustomAssetMeta | null;
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  playhead: number;
  modifyContext: StoryModifyContext;
  viewportActionsRef: React.RefObject<StoryViewportActions | null>;
  updateStoryScene: StoryUpdateSceneFn;
  handleUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPlayingChain: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setModifyContext: React.Dispatch<React.SetStateAction<StoryModifyContext>>;
}

export function useStoryMotionMixerActions({
  store,
  customAssets,
  bundledDefaultCharacter,
  sceneState,
  activeCharacter,
  playhead,
  modifyContext,
  viewportActionsRef,
  updateStoryScene,
  handleUpdateSceneItem,
  setPlayhead,
  setIsPlaying,
  setIsPlayingChain,
  setSelectedIds,
  setModifyContext,
}: UseStoryMotionMixerActionsArgs) {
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

  // Stop animation preview automatically when leaving the animation asset inspector
  useEffect(() => {
    const isAnimAsset =
      modifyContext?.kind === 'asset' && modifyContext.asset.kind === 'animation';
    if (!isAnimAsset) {
      setStoryAnimPreview((prev) => (prev ? null : prev));
    }
  }, [modifyContext]);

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
    [
      activeCharacter,
      handleUpdateSceneItem,
      playhead,
      sceneState.duration,
      sceneState.items,
      setPlayhead,
      store.customAssets,
    ]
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
      setModifyContext,
      setPlayhead,
      setSelectedIds,
      store,
    ]
  );

  const customMotionLibrary = store.currentProject?.customMotionLibrary;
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
    for (const p of customMotionLibrary ?? []) pushItem(p);
    for (const p of buildNativeStoryAnimationLibrary()) pushItem(p);
    return out;
  }, [customAssets, customMotionLibrary]);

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
    [setIsPlaying]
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
    [viewportActionsRef]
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
      const hasBaseLeft = next.some(
        (s) => !s.bodyMask || s.bodyMask === 'fullBody' || s.bodyMask === 'legsOnly'
      );
      handleUpdateSceneItem(activeCharacter.id, {
        motionChain: next,
        ...(hasBaseLeft ? {} : { animSlot: 'idle', animSpeed: 1, animMirror: false }),
      });
      if (next.length === 0) setIsPlayingChain(false);
    },
    [activeCharacter, handleUpdateSceneItem, setIsPlayingChain]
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
    [sceneState.duration, sceneState.items, setModifyContext, updateStoryScene]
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
    [setModifyContext, updateStoryScene]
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
    [setModifyContext, updateStoryScene]
  );

  return {
    storyAnimPreview,
    setStoryAnimPreview,
    storyMixPreview,
    setStoryMixPreview,
    mixerTarget,
    mixerExternalSlotB,
    isPickingMixSlotB,
    setIsPickingMixSlotB,
    mixerCatalog,
    handleApplyMotionToCharacter,
    handleAddMotionToChain,
    handleCommitAnimToTimeline,
    handleOpenMixer,
    handleCloseMixer,
    handlePickAnimForMixSlotB,
    handleBakeMixedMotion,
    handleReorderMotionChain,
    handleRemoveMotionChainStep,
    handleUpdateMotionStep,
    handleApplyPoseToClip,
    handleSplitMotionStep,
    handleDuplicateMotionStep,
    handleDeleteMotionStep,
  };
}

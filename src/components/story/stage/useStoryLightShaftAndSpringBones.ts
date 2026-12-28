import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import {
  createDefaultStoryLightShaft,
  type StoryLeftTab,
  type StoryLightShaft,
  type StorySceneItem,
  type StoryTransformTool,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  suggestSpringChainName,
  type AnchorBoneBinding,
} from '../springBones/SpringBoneManager';
import type { StoryLightShaftHandleMode, StoryModifyContext } from '../storyHelpers';
import type { StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStoryLightShaftAndSpringBonesArgs {
  items: StorySceneItem[];
  lightShafts?: StoryLightShaft[];
  leftTab: StoryLeftTab;
  isPlaying: boolean;
  isPlayingChain: boolean;
  updateStoryScene: StoryUpdateSceneFn;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setModifyContext: React.Dispatch<React.SetStateAction<StoryModifyContext>>;
  setTransformTool: React.Dispatch<React.SetStateAction<StoryTransformTool>>;
  setLeftTab: React.Dispatch<React.SetStateAction<StoryLeftTab>>;
}

export function useStoryLightShaftAndSpringBones({
  items,
  lightShafts,
  leftTab,
  isPlaying,
  isPlayingChain,
  updateStoryScene,
  setSelectedIds,
  setModifyContext,
  setTransformTool,
  setLeftTab,
}: UseStoryLightShaftAndSpringBonesArgs) {
  const [springBoneDrawMode, setSpringBoneDrawMode] = useState<boolean>(false);
  const [selectedSpringJointIndex, setSelectedSpringJointIndex] = useState<number | null>(null);
  const [springBoneDrawSegments, setSpringBoneDrawSegments] = useState<number>(4);
  const [springResetNonce, setSpringResetNonce] = useState<number>(0);
  const [shaftDrawState, setShaftDrawState] = useState<{
    shaftId: string;
    step: 'target' | 'source';
    targetPos?: [number, number, number];
  } | null>(null);
  const [shaftHandleMode, setShaftHandleMode] = useState<StoryLightShaftHandleMode>('whole');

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

  useEffect(() => {
    if (isPlaying || isPlayingChain) {
      setSpringBoneDrawMode(false);
    }
  }, [isPlaying, isPlayingChain]);

  const handleAddLightShaftForCharacter = useCallback(
    (charId: string) => {
      const charItem = items.find((i) => i.id === charId);
      const basePos: [number, number, number] = charItem
        ? [charItem.position[0], charItem.position[1], charItem.position[2]]
        : [0, 0, 0];
      const existingCount = (lightShafts ?? []).filter(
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
    [items, lightShafts, setModifyContext, setSelectedIds, setTransformTool, updateStoryScene]
  );

  const handleAddStandaloneLightShaft = useCallback(() => {
    const firstChar = items.find((i) => i.kind === 'character');
    const basePos: [number, number, number] = firstChar
      ? [firstChar.position[0], firstChar.position[1], firstChar.position[2]]
      : [0, 0, 0];
    const existingCount = (lightShafts ?? []).length;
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
  }, [items, lightShafts, setLeftTab, setModifyContext, setSelectedIds, setTransformTool, updateStoryScene]);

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
    [setModifyContext, setSelectedIds, updateStoryScene]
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
    [setModifyContext, setSelectedIds, updateStoryScene]
  );

  const handleSelectSpringBoneChain = useCallback(
    (charId: string, chainId: string) => {
      setSpringBoneDrawMode(false);
      setSelectedIds([charId]);
      setModifyContext({ kind: 'springBoneChain', itemId: charId, chainId });
      setSelectedSpringJointIndex(null);
    },
    [setModifyContext, setSelectedIds]
  );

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
        {
          label: 'Move Spring Joint',
          coalesceKey: `springJoint:${chainId}:${jointIndex}`,
          coalesceWindowMs: 600,
        }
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
    [setModifyContext, updateStoryScene]
  );

  const handleExitSpringBoneEdit = useCallback(() => {
    setSpringBoneDrawMode(false);
    setSelectedSpringJointIndex(null);
    setModifyContext((prev) =>
      prev?.kind === 'springBoneChain' ? { kind: 'sceneItem', itemId: prev.itemId } : prev
    );
  }, [setModifyContext]);

  useEffect(() => {
    if (leftTab !== 'animate') {
      handleExitSpringBoneEdit();
    }
  }, [leftTab, handleExitSpringBoneEdit]);

  return {
    springBoneDrawMode,
    setSpringBoneDrawMode,
    selectedSpringJointIndex,
    setSelectedSpringJointIndex,
    springBoneDrawSegments,
    setSpringBoneDrawSegments,
    springResetNonce,
    shaftDrawState,
    setShaftDrawState,
    shaftHandleMode,
    setShaftHandleMode,
    handleAddLightShaftForCharacter,
    handleAddStandaloneLightShaft,
    handleUpdateLightShaft,
    handleDeleteLightShaft,
    handlePickShaftDrawPoint,
    handleCreateSpringBoneChain,
    handleSelectSpringBoneChain,
    handleUpdateSpringBoneChain,
    handleUpdateSpringBoneJoint,
    handleToggleSpringBoneVisibility,
    handleResetSpringBoneChain,
    handleDeleteSpringBoneChain,
    handleExitSpringBoneEdit,
  };
}

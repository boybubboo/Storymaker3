import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  KeyRound,
  Lock,
  Package,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { MakerStore } from '../../../store/useMakerStore';
import type {
  CustomMotionPreset,
  StoryAnimLayerMask,
  StoryMotionChainStep,
  StoryPropActionSettings,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from '../storyDesignerPreview';
import {
  STORY_ACTION_CATEGORIES,
  STORY_ACTION_DESIGNER_PRESETS,
  analyzeActionFit,
  bakeActionDesignerToCustomPreset,
  evaluateActionHandPoses,
  evaluateActionSculptDelta,
  getActionPresetById,
  isSculptDeltaNonZero,
  loadStoryActionPresetOverrides,
  resolveLimbPinAnchorForSurface,
  saveStoryActionPresetOverrides,
  type ActionHandPoses,
  type ActionLimbPinSpan,
  type ActionLimbPinTarget,
  type ActionPinSurfaceMode,
  type ActionPoseSculptDelta,
  type ActionPropCarrySpan,
  type StoryActionDesignerId,
  type StoryActionDesignerParams,
} from '../storyActionDesigner';
import { DEFAULT_HAND_POSE, type StoryAssetPreviewTarget } from '../storyHelpers';
import {
  DEFAULT_CHARACTER_PIN_METRICS,
  type CharacterPinMetrics,
  type TargetPropBounds,
} from '../storyPinPathPlanner';
import { DesignerMiniTimelineScrubber } from './DesignerMiniTimelineScrubber';
import type { StoryHandGripValue } from './StoryHandGripControllerCard';
import {
  DesignerMainStageBar,
  INSPECTOR_SURFACE_CLASSES,
  SliderNumericPair,
} from './StoryRightShared';
import { useDesignerClipboardShortcuts } from './designerClipboardUtils';
import {
  ARM_PRIMARY_ACTIONS,
  ARM_SCULPT_FIELDS,
  HEAD_SCULPT_KEYS,
  KEY_SNAP_EPS,
  LEG_SCULPT_FIELDS,
  PIN_PATH_SYNCABLE_ACTIONS,
  TORSO_SCULPT_KEYS,
  cloneActionHandPoses,
  getDefaultHandSideForAction,
  getDefaultSculptRegion,
  sanitizeSculptDelta,
  upsertSculptKeyframe,
  type ActionSculptRegion,
} from './actionDesigner/actionDesignerHelpers';
import { ActionLimbLocksCard } from './actionDesigner/ActionLimbLocksCard';
import { ActionBodySculptCard } from './actionDesigner/ActionBodySculptCard';
import { ActionTargetAndMacroCards } from './actionDesigner/ActionTargetAndMacroCards';

interface StoryRightActionDesignerSectionProps {
  store: MakerStore;
  sceneState: StorySceneState;
  initialActionId?: StoryActionDesignerId;
  initialCharacterId?: string;
  initialTargetPropId?: string | null;
  returnToPinPath?: boolean;
  previewTargetForCharacter: (char: StorySceneItem | null) => StoryAssetPreviewTarget;
  onSelectCharacter?: (characterId: string) => void;
  onReturnToPinPath?: () => void;
  onOpenWalkDesigner?: () => void;
  onOpenPinPath?: () => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onAddMotionToChain: (step: StoryMotionChainStep, targetCharId?: string) => void;
  onApplyToPinPath?: (payload: {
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
  measureCharacterPinMetrics?: (characterId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
  designerSlowMo?: number;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  designerSoloStage?: boolean;
  onToggleDesignerSoloStage?: () => void;
  designerStageActive?: boolean;
  onSetDesignerStageActive?: (active: boolean) => void;
  onFocusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  onChangeDesignerPreview?: (next: StoryDesignerPreviewConfig | null) => void;
}

export const StoryRightActionDesignerSection: React.FC<StoryRightActionDesignerSectionProps> = ({
  store,
  sceneState,
  initialActionId,
  initialCharacterId,
  initialTargetPropId,
  returnToPinPath = false,
  previewTargetForCharacter,
  onSelectCharacter,
  onAddAssetToScene,
  onAddMotionToChain,
  onApplyToPinPath,
  onRebakePinPath,
  measureCharacterPinMetrics,
  measureItemBounds,
  designerSlowMo = 1,
  onChangeDesignerSlowMo,
  designerSoloStage = false,
  onToggleDesignerSoloStage,
  designerStageActive,
  onSetDesignerStageActive,
  onFocusDesignerAngle,
  onChangeDesignerPreview,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;
  const characters = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'character'),
    [sceneState.items]
  );
  const sceneProps = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'object'),
    [sceneState.items]
  );

  const [selectedCharId, setSelectedCharId] = useState<string>(
    () => initialCharacterId ?? characters[0]?.id ?? ''
  );
  const [selectedPropId, setSelectedPropId] = useState<string>(initialTargetPropId ?? '');
  const [savedOverrides, setSavedOverrides] = useState<
    Partial<Record<StoryActionDesignerId, StoryActionDesignerParams>>
  >(() => loadStoryActionPresetOverrides());

  const resolvePresetParams = useCallback(
    (id: StoryActionDesignerId): StoryActionDesignerParams => {
      const saved = savedOverrides[id];
      if (saved) {
        return {
          ...saved,
          actionId: id,
          handPoses: cloneActionHandPoses(saved.handPoses),
          customKeys: saved.customKeys
            ? saved.customKeys.map((k) => ({
                ...k,
                delta: { ...k.delta },
                ...(k.handPoses ? { handPoses: cloneActionHandPoses(k.handPoses) } : {}),
              }))
            : undefined,
          limbPins: saved.limbPins
            ? saved.limbPins.map((p) => ({ ...p, anchor: [...p.anchor] as [number, number, number] }))
            : undefined,
          propCarry: saved.propCarry ? { ...saved.propCarry } : null,
        };
      }
      return { ...getActionPresetById(id).params };
    },
    [savedOverrides]
  );

  const [activeActionId, setActiveActionId] = useState<StoryActionDesignerId>(
    initialActionId ?? 'stepOver'
  );
  const [params, setParams] = useState<StoryActionDesignerParams>(() =>
    resolvePresetParams(initialActionId ?? 'stepOver')
  );

  const activePresetDef = useMemo(() => getActionPresetById(activeActionId), [activeActionId]);

  const [propHeight, setPropHeight] = useState<number>(activePresetDef.defaultPropHeight);
  const [propDepth, setPropDepth] = useState<number>(activePresetDef.defaultPropDepth);
  const [propWidth, setPropWidth] = useState<number>(activePresetDef.defaultPropWidth);
  const [measureNonce, setMeasureNonce] = useState(0);

  // Manual Mini Timeline & Keyframe Sculpting state (paused at 0% & loop OFF by default)
  const [timeNorm, setTimeNorm] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [localStageActive, setLocalStageActive] = useState<boolean>(true);
  const stageActive = designerStageActive ?? localStageActive;
  const setStageActive = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(stageActive) : next;
      if (onSetDesignerStageActive) {
        onSetDesignerStageActive(resolved);
      } else {
        setLocalStageActive(resolved);
      }
    },
    [onSetDesignerStageActive, stageActive]
  );
  const [loop, setLoop] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [autoKey, setAutoKey] = useState<boolean>(false);
  const [draftDelta, setDraftDelta] = useState<ActionPoseSculptDelta | null>(null);
  const [draftHandPoses, setDraftHandPoses] = useState<ActionHandPoses | null>(null);

  // Contextual Full-Body & Hand Sculptor region and side selectors
  const [sculptRegion, setSculptRegion] = useState<ActionSculptRegion>(() =>
    getDefaultSculptRegion(initialActionId ?? 'stepOver')
  );
  const [handSide, setHandSide] = useState<'left' | 'right' | 'both'>(() =>
    getDefaultHandSideForAction(
      initialActionId ?? 'stepOver',
      getActionPresetById(initialActionId ?? 'stepOver').params.leadSide
    )
  );
  const [armSide, setArmSide] = useState<'left' | 'right' | 'both'>(() =>
    ARM_PRIMARY_ACTIONS.has(initialActionId ?? 'stepOver')
      ? 'both'
      : getActionPresetById(initialActionId ?? 'stepOver').params.leadSide
  );
  const [legSide, setLegSide] = useState<'left' | 'right' | 'both'>(
    () => getActionPresetById(initialActionId ?? 'stepOver').params.leadSide
  );
  const [copiedPose, setCopiedPose] = useState<{
    delta: ActionPoseSculptDelta;
    handPoses?: ActionHandPoses;
    sourceTimeNorm: number;
    sourceActionLabel: string;
  } | null>(null);
  const [clipboardFlash, setClipboardFlash] = useState<'copied' | 'pasted' | null>(null);
  const clipboardFlashTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (clipboardFlashTimerRef.current !== null) {
        window.clearTimeout(clipboardFlashTimerRef.current);
      }
    };
  }, []);
  const [focusHandCamera, setFocusHandCamera] = useState<boolean>(false);

  // Blending / Chain options
  const [blendIn, setBlendIn] = useState(0.2);
  const [blendOut, setBlendOut] = useState(0.22);
  const [mirror, setMirror] = useState(false);
  const [bodyMask, setBodyMask] = useState<StoryAnimLayerMask>('fullBody');

  // Limb Contact Lock & Prop Carry UI state
  const [pinSurface, setPinSurface] = useState<ActionPinSurfaceMode>('capture');
  const [carryHand, setCarryHand] = useState<ActionPropCarrySpan['hand']>('rightHand');

  // Collapsible sections — streamlined for manual scrubbing & keyframing
  const [presetsOpen, setPresetsOpen] = useState(true);
  const [locksOpen, setLocksOpen] = useState(false);
  const [sculptOpen, setSculptOpen] = useState(true);
  const [targetOpen, setTargetOpen] = useState(true);
  const [controllersOpen, setControllersOpen] = useState(false);
  const [entrySubOpen, setEntrySubOpen] = useState(true);
  const [contactSubOpen, setContactSubOpen] = useState(true);
  const [recoverySubOpen, setRecoverySubOpen] = useState(false);
  const [timingOpen, setTimingOpen] = useState(false);

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [pendingChainRefresh, setPendingChainRefresh] = useState<boolean>(false);
  const [chainUpdatedNotice, setChainUpdatedNotice] = useState<string | null>(null);

  // Sync incoming context changes (e.g. launching from Pin & Path obstacle or category shortcut)
  useEffect(() => {
    if (initialCharacterId) setSelectedCharId(initialCharacterId);
  }, [initialCharacterId]);

  useEffect(() => {
    setPendingChainRefresh(false);
    setChainUpdatedNotice(null);
  }, [selectedCharId]);

  useEffect(() => {
    if (initialTargetPropId !== undefined) {
      setSelectedPropId(initialTargetPropId ?? '');
    }
  }, [initialTargetPropId]);

  useEffect(() => {
    if (!initialActionId) return;
    const def = getActionPresetById(initialActionId);
    const nextParams = resolvePresetParams(def.id);
    setActiveActionId(def.id);
    setParams(nextParams);
    setTimeNorm(0);
    setIsPlaying(false);
    setDraftDelta(null);
    setDraftHandPoses(null);
    setSculptRegion(getDefaultSculptRegion(def.id));
    setHandSide(getDefaultHandSideForAction(def.id, nextParams.leadSide));
    setArmSide(ARM_PRIMARY_ACTIONS.has(def.id) ? 'both' : nextParams.leadSide);
    setLegSide(nextParams.leadSide);
    if (!initialTargetPropId) {
      setPropHeight(def.defaultPropHeight);
      setPropDepth(def.defaultPropDepth);
      setPropWidth(def.defaultPropWidth);
    }
  }, [initialActionId, initialTargetPropId, resolvePresetParams]);

  const activeCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharId) ?? characters[0] ?? null,
    [characters, selectedCharId]
  );

  const selectedPropItem = useMemo(
    () => sceneProps.find((p) => p.id === selectedPropId) ?? null,
    [sceneProps, selectedPropId]
  );

  const charMetrics = useMemo<CharacterPinMetrics>(() => {
    if (!activeCharacter) return DEFAULT_CHARACTER_PIN_METRICS;
    return measureCharacterPinMetrics
      ? measureCharacterPinMetrics(activeCharacter.id)
      : DEFAULT_CHARACTER_PIN_METRICS;
  }, [activeCharacter, measureCharacterPinMetrics, measureNonce]);

  const measuredPropBounds = useMemo<TargetPropBounds | null>(() => {
    if (!selectedPropItem || !measureItemBounds) return null;
    return measureItemBounds(selectedPropItem.id);
  }, [selectedPropItem, measureItemBounds, measureNonce]);

  // Auto-sync prop height/depth/width whenever a real scene object is chosen or re-measured
  useEffect(() => {
    if (!measuredPropBounds) return;
    const h = Math.max(0.08, Math.min(2.4, measuredPropBounds.size[1]));
    const d = Math.max(0.12, Math.min(1.8, Math.min(measuredPropBounds.size[0], measuredPropBounds.size[2])));
    const w = Math.max(0.24, Math.min(2.4, Math.max(measuredPropBounds.size[0], measuredPropBounds.size[2])));
    setPropHeight(Math.round(h * 100) / 100);
    setPropDepth(Math.round(d * 100) / 100);
    setPropWidth(Math.round(w * 100) / 100);
  }, [measuredPropBounds]);

  const fit = useMemo(
    () =>
      analyzeActionFit({
        actionId: activeActionId,
        metrics: charMetrics,
        propHeightMeters: propHeight,
        propDepthMeters: propDepth,
        propWidthMeters: propWidth,
        propBounds: measuredPropBounds,
      }),
    [activeActionId, charMetrics, propHeight, propDepth, propWidth, measuredPropBounds]
  );

  const customKeys = useMemo(
    () => [...(params.customKeys ?? [])].sort((a, b) => a.time - b.time),
    [params.customKeys]
  );

  const activeKeyAtPlayhead = useMemo(
    () => customKeys.find((k) => Math.abs(k.time - timeNorm) <= KEY_SNAP_EPS) ?? null,
    [customKeys, timeNorm]
  );

  const evaluatedSculptAtPlayhead = useMemo(
    () => evaluateActionSculptDelta(customKeys, timeNorm),
    [customKeys, timeNorm]
  );

  const evaluatedHandPosesAtPlayhead = useMemo(
    () => evaluateActionHandPoses(params, timeNorm, null),
    [params, timeNorm]
  );

  const displayedSculpt = draftDelta ?? evaluatedSculptAtPlayhead;
  const displayedHandPoses = useMemo(
    () => ({
      left: draftHandPoses?.left ?? evaluatedHandPosesAtPlayhead.left,
      right: draftHandPoses?.right ?? evaluatedHandPosesAtPlayhead.right,
    }),
    [draftHandPoses, evaluatedHandPosesAtPlayhead]
  );
  const hasUnsavedDraft = draftDelta !== null || draftHandPoses !== null;
  const hasHandKeyframes = useMemo(
    () => customKeys.some((k) => Boolean(k.handPoses?.left || k.handPoses?.right)),
    [customKeys]
  );
  const hasCustomHandPoses = Boolean(
    draftHandPoses || params.handPoses?.left || params.handPoses?.right || hasHandKeyframes
  );

  const regionHasEdits = useMemo<Record<ActionSculptRegion, boolean>>(() => {
    const hasAny = (keys: (keyof ActionPoseSculptDelta)[]) =>
      keys.some((k) => Math.abs(displayedSculpt[k] ?? 0) > 0.01);
    const armKeys = ARM_SCULPT_FIELDS.flatMap(
      (f) => [`lead${f}`, `trail${f}`] as (keyof ActionPoseSculptDelta)[]
    );
    const legKeys = LEG_SCULPT_FIELDS.flatMap(
      (f) => [`lead${f}`, `trail${f}`] as (keyof ActionPoseSculptDelta)[]
    );
    return {
      hands: hasCustomHandPoses,
      arms: hasAny(armKeys),
      head: hasAny(HEAD_SCULPT_KEYS),
      torso: hasAny(TORSO_SCULPT_KEYS),
      legs: hasAny(legKeys),
    };
  }, [displayedSculpt, hasCustomHandPoses]);

  const limbPins = useMemo(
    () => [...(params.limbPins ?? [])].sort((a, b) => a.lockTime - b.lockTime),
    [params.limbPins]
  );

  const findActivePinForLimb = useCallback(
    (limb: ActionLimbPinTarget): ActionLimbPinSpan | null =>
      limbPins.find((p) => p.limb === limb && timeNorm >= p.lockTime - 0.015 && timeNorm <= p.releaseTime + 0.015) ??
      null,
    [limbPins, timeNorm]
  );

  const handleToggleLimbLock = useCallback(
    (limb: ActionLimbPinTarget, surfaceOverride?: ActionPinSurfaceMode) => {
      setIsPlaying(false);
      const effectiveSurface: ActionPinSurfaceMode =
        surfaceOverride ?? (activePresetDef.propShape === 'none' && pinSurface === 'propApex' ? 'capture' : pinSurface);
      const activePin = findActivePinForLimb(limb);
      if (activePin) {
        if (timeNorm <= activePin.lockTime + 0.025) {
          setParams((prev) => ({
            ...prev,
            limbPins: (prev.limbPins ?? []).filter((p) => p.id !== activePin.id),
          }));
        } else {
          const nextRel = Math.round(timeNorm * 1000) / 1000;
          setParams((prev) => ({
            ...prev,
            limbPins: (prev.limbPins ?? []).map((p) =>
              p.id === activePin.id ? { ...p, releaseTime: nextRel } : p
            ),
          }));
        }
        return;
      }

      const lockT = Math.round(timeNorm * 1000) / 1000;
      const nextPinStart = limbPins
        .filter((p) => p.limb === limb && p.lockTime > lockT + 0.03)
        .reduce((min, p) => Math.min(min, p.lockTime - 0.04), 1);
      const relT = Math.max(lockT + 0.05, Math.min(1, Math.round(nextPinStart * 1000) / 1000));
      const anchor = resolveLimbPinAnchorForSurface({
        action: params,
        u: timeNorm,
        limb,
        surface: effectiveSurface,
        metrics: charMetrics,
        propShape: activePresetDef.propShape,
        propHeightMeters: propHeight,
        propDepthMeters: propDepth,
        propWidthMeters: propWidth,
        mirror,
        draftSculptDelta: draftDelta,
      });

      const newPin: ActionLimbPinSpan = {
        id: `pin_${uid()}`,
        limb,
        lockTime: lockT,
        releaseTime: relT,
        anchor,
        surface: effectiveSurface,
        easeNorm: 0.06,
      };
      setParams((prev) => ({
        ...prev,
        limbPins: [...(prev.limbPins ?? []), newPin].sort((a, b) => a.lockTime - b.lockTime),
      }));
    },
    [
      activePresetDef.propShape,
      pinSurface,
      findActivePinForLimb,
      timeNorm,
      limbPins,
      params,
      charMetrics,
      propHeight,
      propDepth,
      propWidth,
      mirror,
      draftDelta,
    ]
  );

  const handleLockOrReleaseBothHandsToTop = useCallback(() => {
    const leftActive = findActivePinForLimb('leftHand');
    const rightActive = findActivePinForLimb('rightHand');
    if (leftActive && rightActive) {
      handleToggleLimbLock('leftHand', 'propApex');
      handleToggleLimbLock('rightHand', 'propApex');
      return;
    }
    if (!leftActive) handleToggleLimbLock('leftHand', 'propApex');
    if (!rightActive) handleToggleLimbLock('rightHand', 'propApex');
  }, [findActivePinForLimb, handleToggleLimbLock]);

  const handleRemoveLimbPin = useCallback((pinId: string) => {
    setParams((prev) => ({
      ...prev,
      limbPins: (prev.limbPins ?? []).filter((p) => p.id !== pinId),
    }));
  }, []);

  const handleTogglePropCarry = useCallback(() => {
    setIsPlaying(false);
    const cur = params.propCarry;
    if (cur && timeNorm >= cur.grabTime - 0.015 && timeNorm <= cur.releaseTime + 0.015) {
      if (timeNorm <= cur.grabTime + 0.025) {
        setParams((prev) => ({ ...prev, propCarry: null }));
      } else {
        setParams((prev) => ({
          ...prev,
          propCarry: prev.propCarry
            ? { ...prev.propCarry, releaseTime: Math.round(timeNorm * 1000) / 1000 }
            : null,
        }));
      }
      return;
    }
    const grabT = Math.round(timeNorm * 1000) / 1000;
    setParams((prev) => ({
      ...prev,
      propCarry: {
        hand: carryHand,
        grabTime: grabT,
        releaseTime: 1,
      },
    }));
  }, [params.propCarry, timeNorm, carryHand]);

  const handleSelectPreset = (id: StoryActionDesignerId) => {
    const def = getActionPresetById(id);
    const nextParams = resolvePresetParams(id);
    setActiveActionId(id);
    setParams(nextParams);
    setTimeNorm(0);
    setIsPlaying(false);
    setDraftDelta(null);
    setDraftHandPoses(null);
    setSculptRegion(getDefaultSculptRegion(id));
    setHandSide(getDefaultHandSideForAction(id, nextParams.leadSide));
    setArmSide(ARM_PRIMARY_ACTIONS.has(id) ? 'both' : nextParams.leadSide);
    setLegSide(nextParams.leadSide);
    setPendingChainRefresh(false);
    setChainUpdatedNotice(null);
    if (!selectedPropItem) {
      setPropHeight(def.defaultPropHeight);
      setPropDepth(def.defaultPropDepth);
      setPropWidth(def.defaultPropWidth);
    }
  };

  const patchParams = (patch: Partial<StoryActionDesignerParams>) => {
    setStageActive(true);
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleScrubTo = useCallback((nextU: number) => {
    const clamped = Math.max(0, Math.min(1, nextU));
    setStageActive(true);
    setIsPlaying(false);
    setDraftDelta(null);
    setDraftHandPoses(null);
    setTimeNorm(clamped);
  }, [setStageActive]);

  const handleTogglePlay = useCallback(() => {
    setStageActive(true);
    setDraftDelta(null);
    setDraftHandPoses(null);
    setIsPlaying((playing) => {
      if (!playing && timeNorm >= 0.995) {
        setTimeNorm(0);
      }
      return !playing;
    });
  }, [setStageActive, timeNorm]);

  const handleKeyCurrentPose = useCallback(() => {
    const deltaToCommit = draftDelta ?? evaluatedSculptAtPlayhead;
    const mergedHandPoses: ActionHandPoses | undefined = draftHandPoses
      ? {
          ...(activeKeyAtPlayhead?.handPoses ?? {}),
          ...draftHandPoses,
        }
      : activeKeyAtPlayhead?.handPoses;
    setParams((prev) => ({
      ...prev,
      customKeys: upsertSculptKeyframe(
        prev.customKeys,
        timeNorm,
        deltaToCommit,
        mergedHandPoses
      ),
    }));
    setDraftDelta(null);
    setDraftHandPoses(null);
  }, [
    draftDelta,
    draftHandPoses,
    evaluatedSculptAtPlayhead,
    activeKeyAtPlayhead?.handPoses,
    timeNorm,
  ]);

  const handleDeleteCurrentKey = useCallback(() => {
    if (!activeKeyAtPlayhead) return;
    setParams((prev) => ({
      ...prev,
      customKeys: (prev.customKeys ?? []).filter((k) => k.id !== activeKeyAtPlayhead.id),
    }));
    setDraftDelta(null);
    setDraftHandPoses(null);
  }, [activeKeyAtPlayhead]);

  const handleJumpPrevKey = useCallback(() => {
    const prev = [...customKeys].reverse().find((k) => k.time < timeNorm - KEY_SNAP_EPS);
    handleScrubTo(prev ? prev.time : 0);
  }, [customKeys, timeNorm, handleScrubTo]);

  const handleJumpNextKey = useCallback(() => {
    const next = customKeys.find((k) => k.time > timeNorm + KEY_SNAP_EPS);
    handleScrubTo(next ? next.time : 1);
  }, [customKeys, timeNorm, handleScrubTo]);

  const handleSculptPatch = useCallback(
    (patch: Partial<ActionPoseSculptDelta>) => {
      setStageActive(true);
      setIsPlaying(false);
      const base = draftDelta ?? evaluatedSculptAtPlayhead;
      const nextDelta: ActionPoseSculptDelta = {
        ...base,
        ...patch,
      };
      if (autoKey) {
        const mergedHands = draftHandPoses
          ? { ...(activeKeyAtPlayhead?.handPoses ?? {}), ...draftHandPoses }
          : undefined;
        setParams((prev) => ({
          ...prev,
          customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, nextDelta, mergedHands),
        }));
        setDraftDelta(null);
        if (draftHandPoses) setDraftHandPoses(null);
      } else {
        setDraftDelta(nextDelta);
      }
    },
    [
      setStageActive,
      draftDelta,
      draftHandPoses,
      evaluatedSculptAtPlayhead,
      activeKeyAtPlayhead?.handPoses,
      autoKey,
      timeNorm,
    ]
  );

  const handleSculptChange = useCallback(
    (field: keyof ActionPoseSculptDelta, value: number) => {
      handleSculptPatch({ [field]: value });
    },
    [handleSculptPatch]
  );

  const handleUpdateHandSide = useCallback(
    (targetSide: 'left' | 'right' | 'both', patch: Partial<StoryHandGripValue>) => {
      setStageActive(true);
      setIsPlaying(false);
      const nextHands: ActionHandPoses = {
        ...(draftHandPoses ?? {}),
        ...(targetSide === 'left' || targetSide === 'both'
          ? {
              left: {
                ...DEFAULT_HAND_POSE,
                ...displayedHandPoses.left,
                ...patch,
              },
            }
          : {}),
        ...(targetSide === 'right' || targetSide === 'both'
          ? {
              right: {
                ...DEFAULT_HAND_POSE,
                ...displayedHandPoses.right,
                ...patch,
              },
            }
          : {}),
      };
      if (autoKey) {
        const deltaToCommit = draftDelta ?? evaluatedSculptAtPlayhead;
        const mergedHands: ActionHandPoses = {
          ...(activeKeyAtPlayhead?.handPoses ?? {}),
          ...nextHands,
        };
        setParams((prev) => ({
          ...prev,
          customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, deltaToCommit, mergedHands),
        }));
        setDraftDelta(null);
        setDraftHandPoses(null);
      } else {
        setDraftHandPoses(nextHands);
      }
    },
    [
      setStageActive,
      draftHandPoses,
      displayedHandPoses,
      autoKey,
      draftDelta,
      evaluatedSculptAtPlayhead,
      activeKeyAtPlayhead?.handPoses,
      timeNorm,
    ]
  );

  const handleCopyHandToOpposite = useCallback(
    (fromSide: 'left' | 'right') => {
      const src = displayedHandPoses[fromSide];
      const opp: 'left' | 'right' = fromSide === 'left' ? 'right' : 'left';
      handleUpdateHandSide(opp, { ...src });
    },
    [displayedHandPoses, handleUpdateHandSide]
  );

  const handleResetHandSide = useCallback(
    (targetSide: 'left' | 'right' | 'both') => {
      handleUpdateHandSide(targetSide, {
        ...DEFAULT_HAND_POSE,
        wristBendDeg: 0,
        wristRotateDeg: 0,
        wristTiltDeg: 0,
        fingerBend: 0.2,
        thumbBend: 0.22,
        indexBend: 0.2,
        middleBend: 0.2,
        ringBend: 0.2,
        pinkyBend: 0.2,
        splay: 0,
        preset: 'relaxed',
      });
    },
    [handleUpdateHandSide]
  );

  const handleApplyHandsToWholeAction = useCallback(() => {
    setStageActive(true);
    setIsPlaying(false);
    const wholeHands: ActionHandPoses = {
      left: { ...DEFAULT_HAND_POSE, ...displayedHandPoses.left },
      right: { ...DEFAULT_HAND_POSE, ...displayedHandPoses.right },
    };
    setParams((prev) => {
      const cleanedKeys = (prev.customKeys ?? [])
        .map((k) => {
          const next = { ...k };
          delete next.handPoses;
          return next;
        })
        .filter((k) => isSculptDeltaNonZero(k.delta));
      return {
        ...prev,
        handPoses: wholeHands,
        customKeys: cleanedKeys,
      };
    });
    setDraftHandPoses(null);
  }, [setStageActive, displayedHandPoses]);

  const handleResetAllHandsToPreset = useCallback(() => {
    setIsPlaying(false);
    setDraftHandPoses(null);
    setParams((prev) => {
      const cleanedKeys = (prev.customKeys ?? [])
        .map((k) => {
          const next = { ...k };
          delete next.handPoses;
          return next;
        })
        .filter((k) => isSculptDeltaNonZero(k.delta));
      const next: StoryActionDesignerParams = {
        ...prev,
        customKeys: cleanedKeys,
      };
      delete next.handPoses;
      return next;
    });
  }, []);

  const triggerClipboardFlash = useCallback((kind: 'copied' | 'pasted') => {
    setClipboardFlash(kind);
    if (clipboardFlashTimerRef.current !== null) {
      window.clearTimeout(clipboardFlashTimerRef.current);
    }
    clipboardFlashTimerRef.current = window.setTimeout(() => {
      setClipboardFlash(null);
      clipboardFlashTimerRef.current = null;
    }, 1100);
  }, []);

  const handleCopyPose = useCallback(() => {
    setCopiedPose({
      delta: sanitizeSculptDelta(displayedSculpt),
      handPoses: {
        left: { ...displayedHandPoses.left },
        right: { ...displayedHandPoses.right },
      },
      sourceTimeNorm: timeNorm,
      sourceActionLabel: activePresetDef.label,
    });
    triggerClipboardFlash('copied');
  }, [displayedSculpt, displayedHandPoses, timeNorm, activePresetDef.label, triggerClipboardFlash]);

  const handlePastePose = useCallback(() => {
    if (!copiedPose) return;
    setStageActive(true);
    setIsPlaying(false);
    const pastedDelta = { ...copiedPose.delta };
    const pastedHands = cloneActionHandPoses(copiedPose.handPoses);
    setParams((prev) => ({
      ...prev,
      customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, pastedDelta, pastedHands),
    }));
    setDraftDelta(null);
    setDraftHandPoses(null);
    triggerClipboardFlash('pasted');
  }, [copiedPose, setStageActive, timeNorm, triggerClipboardFlash]);

  useDesignerClipboardShortcuts({
    onCopy: handleCopyPose,
    onPaste: handlePastePose,
    canPaste: Boolean(copiedPose),
  });

  const handleResetFrameSculpt = useCallback(() => {
    setIsPlaying(false);
    if (activeKeyAtPlayhead) {
      if (customKeys.length <= 1) {
        setParams((prev) => ({ ...prev, customKeys: [] }));
        setDraftDelta(null);
        setDraftHandPoses(null);
      } else if (autoKey) {
        setParams((prev) => ({
          ...prev,
          customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, {}, null),
        }));
        setDraftDelta(null);
        setDraftHandPoses(null);
      } else {
        setDraftDelta({});
        setDraftHandPoses(null);
      }
    } else if (isSculptDeltaNonZero(evaluatedSculptAtPlayhead)) {
      if (autoKey) {
        setParams((prev) => ({
          ...prev,
          customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, {}, null),
        }));
        setDraftDelta(null);
        setDraftHandPoses(null);
      } else {
        setDraftDelta({});
        setDraftHandPoses(null);
      }
    } else {
      setDraftDelta(null);
      setDraftHandPoses(null);
    }
  }, [activeKeyAtPlayhead, customKeys.length, autoKey, timeNorm, evaluatedSculptAtPlayhead]);

  const backFootLimb: ActionLimbPinTarget = params.leadSide === 'left' ? 'rightFoot' : 'leftFoot';
  const leadFootLimb: ActionLimbPinTarget = params.leadSide === 'left' ? 'leftFoot' : 'rightFoot';
  const isHandPinContext =
    activePresetDef.propShape === 'wall' ||
    activePresetDef.propShape === 'ledge' ||
    activeActionId === 'pushPull';
  const isPickupCarryContext = activePresetDef.propShape === 'pickupBox';

  const isPropCarriedNow = Boolean(
    params.propCarry &&
      timeNorm >= params.propCarry.grabTime - 0.015 &&
      timeNorm <= params.propCarry.releaseTime + 0.015
  );
  const areBothHandsLockedNow = Boolean(
    findActivePinForLimb('leftHand') && findActivePinForLimb('rightHand')
  );
  const isBackFootLockedNow = Boolean(findActivePinForLimb(backFootLimb));
  const isLeadFootLockedNow = Boolean(findActivePinForLimb(leadFootLimb));

  const handleDockQuickLock = useCallback(() => {
    if (isPickupCarryContext) {
      handleTogglePropCarry();
    } else if (isHandPinContext) {
      handleLockOrReleaseBothHandsToTop();
    } else {
      handleToggleLimbLock(backFootLimb, 'floor');
    }
  }, [
    isPickupCarryContext,
    isHandPinContext,
    backFootLimb,
    handleTogglePropCarry,
    handleLockOrReleaseBothHandsToTop,
    handleToggleLimbLock,
  ]);

  const handleDockLeadFootLock = useCallback(() => {
    handleToggleLimbLock(leadFootLimb, 'floor');
  }, [leadFootLimb, handleToggleLimbLock]);

  // Keyboard shortcuts: Space (Play/Pause), K (Key Pose), L (Back Foot/Primary Lock), Shift+L (Lead Foot Lock), Left/Right arrows
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        handleTogglePlay();
      } else if ((e.key === 'k' || e.key === 'K') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleKeyCurrentPose();
      } else if ((e.key === 'l' || e.key === 'L') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (e.shiftKey && !isPickupCarryContext && !isHandPinContext) {
          handleDockLeadFootLock();
        } else {
          handleDockQuickLock();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 0.05 : 0.02;
        handleScrubTo(timeNorm - step);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 0.05 : 0.02;
        handleScrubTo(timeNorm + step);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleKeyCurrentPose,
    handleDockQuickLock,
    handleDockLeadFootLock,
    isPickupCarryContext,
    isHandPinContext,
    handleScrubTo,
    timeNorm,
  ]);

  const handleViewerTimeChange = useCallback((nextU: number) => {
    setTimeNorm(nextU);
  }, []);

  const handleViewerPlayStateChange = useCallback((playing: boolean) => {
    setIsPlaying(playing);
  }, []);

  const previewTarget = useMemo(
    () => previewTargetForCharacter(activeCharacter),
    [previewTargetForCharacter, activeCharacter]
  );

  useEffect(() => {
    if (!onChangeDesignerPreview) return;
    if (!activeCharacter || !stageActive) {
      onChangeDesignerPreview(null);
      return;
    }
    onChangeDesignerPreview({
      kind: 'action',
      active: true,
      characterId: activeCharacter.id,
      label: activePresetDef.label,
      action: params,
      metrics: charMetrics,
      propShape: activePresetDef.propShape,
      propHeight: activePresetDef.propShape === 'none' ? 0 : propHeight,
      propDepth,
      propWidth,
      targetPropId: selectedPropItem?.id ?? null,
      mirror,
      timeNorm,
      playing: isPlaying,
      loop,
      speed: playbackSpeed,
      slowMo: designerSlowMo,
      soloStage: designerSoloStage,
      draftSculptDelta: draftDelta,
      draftHandPoses,
      focusHandSide: sculptRegion === 'hands' && focusHandCamera ? handSide : null,
      onTimeChange: handleViewerTimeChange,
      onPlayStateChange: handleViewerPlayStateChange,
    });
  }, [
    onChangeDesignerPreview,
    activeCharacter,
    stageActive,
    activePresetDef.label,
    activePresetDef.propShape,
    params,
    charMetrics,
    propHeight,
    propDepth,
    propWidth,
    selectedPropItem?.id,
    mirror,
    timeNorm,
    isPlaying,
    loop,
    playbackSpeed,
    designerSlowMo,
    designerSoloStage,
    draftDelta,
    draftHandPoses,
    sculptRegion,
    focusHandCamera,
    handSide,
    handleViewerTimeChange,
    handleViewerPlayStateChange,
  ]);

  useEffect(() => {
    return () => {
      onChangeDesignerPreview?.(null);
    };
  }, [onChangeDesignerPreview]);

  const resolveFinalParams = (): StoryActionDesignerParams => {
    if (!draftDelta && !draftHandPoses) return params;
    const mergedDelta = draftDelta ?? evaluatedSculptAtPlayhead;
    const mergedHands: ActionHandPoses | undefined = draftHandPoses
      ? {
          ...(activeKeyAtPlayhead?.handPoses ?? {}),
          ...draftHandPoses,
        }
      : activeKeyAtPlayhead?.handPoses;
    const mergedKeys = upsertSculptKeyframe(params.customKeys, timeNorm, mergedDelta, mergedHands);
    const nextParams: StoryActionDesignerParams = { ...params, customKeys: mergedKeys };
    setParams(nextParams);
    setDraftDelta(null);
    setDraftHandPoses(null);
    return nextParams;
  };

  const persistBakedPreset = (): {
    preset: CustomMotionPreset;
    actionSettings: StoryPropActionSettings;
  } => {
    const finalParams = resolveFinalParams();
    const labelSuffix = selectedPropItem ? ` · ${selectedPropItem.name}` : '';
    const bakedId = `act_${activeActionId}_${uid()}`;
    const baked = bakeActionDesignerToCustomPreset({
      id: bakedId,
      name: `${activePresetDef.label}${labelSuffix}`,
      action: finalParams,
      metrics: charMetrics,
      propHeightMeters: propHeight,
      propDepthMeters: propDepth,
      mirror,
    });
    store.updateProject(`save action "${baked.preset.name}"`, (proj) => ({
      ...proj,
      customMotionLibrary: [...(proj.customMotionLibrary ?? []), baked.preset],
    }));
    return baked;
  };

  const handleAddToChain = () => {
    const { preset, actionSettings } = persistBakedPreset();
    onAddMotionToChain(
      {
        id: `chain_${uid()}`,
        presetId: preset.id,
        label: preset.name,
        slot: preset.slot,
        speed: playbackSpeed,
        blendIn,
        blendOut,
        mirror,
        loop: false,
        bodyMask,
        ...(selectedPropItem ? { targetItemId: selectedPropItem.id } : {}),
        actionSettings,
      },
      activeCharacter?.id
    );
    setAddedNotice('Committed!');
    setTimeout(() => setAddedNotice(null), 1500);
  };

  const handleApplyPinPath = () => {
    if (!onApplyToPinPath || !activeCharacter) return;
    const { preset, actionSettings } = persistBakedPreset();
    onApplyToPinPath({
      characterId: activeCharacter.id,
      actionId: activeActionId,
      targetPropId: selectedPropItem?.id ?? null,
      propHeightMeters: propHeight,
      propDepthMeters: propDepth,
      approachDistance: params.approachDistance,
      bakedPresetId: preset.id,
      bakedPresetLabel: preset.name,
      actionSettings,
    });
  };

  const hasSavedOverride = Boolean(savedOverrides[activeActionId]);
  const activeCharHasPinPlan = Boolean(
    activeCharacter && sceneState.pinPathPlans?.[activeCharacter.id]
  );
  const canRefreshSceneChain = Boolean(
    onRebakePinPath &&
      activeCharacter &&
      activeCharHasPinPlan &&
      PIN_PATH_SYNCABLE_ACTIONS.has(activeActionId)
  );
  const handleRefreshSceneChain = () => {
    if (!onRebakePinPath || !activeCharacter) return;
    onRebakePinPath(activeCharacter.id);
    setPendingChainRefresh(false);
    setIsPlaying(false);
    setStageActive(false);
    setChainUpdatedNotice('Scene chain updated!');
    setTimeout(() => setChainUpdatedNotice(null), 2200);
  };
  const showHandPlantSlider =
    activeActionId === 'vaultOver' ||
    activeActionId === 'climbOver' ||
    activeActionId === 'reachOpen' ||
    activeActionId === 'pushPull' ||
    activeActionId === 'throwObject';

  const currentSec = timeNorm * params.durationSec;
  const playheadPct = Math.round(timeNorm * 100);
  const speedLabel =
    playbackSpeed % 1 === 0 ? `${playbackSpeed.toFixed(0)}x` : `${playbackSpeed.toFixed(2).replace(/0$/, '')}x`;

  return (
    <div className="h-full min-h-0 flex flex-col">
      {/* Main-Stage Live Preview Control Bar + Ultra-Slim 2-Row Mini Timeline Dock */}
      <div className="shrink-0 p-2 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.07] bg-[#ECEFE9]/60 dark:bg-[#0E110F] space-y-1.5">
        <DesignerMainStageBar
          title={`Action · ${activePresetDef.label}`}
          characterName={activeCharacter?.name}
          stageActive={stageActive}
          onToggleStageActive={() => setStageActive((v) => !v)}
          slowMo={designerSlowMo}
          onChangeSlowMo={onChangeDesignerSlowMo}
          soloStage={designerSoloStage}
          onToggleSoloStage={onToggleDesignerSoloStage}
          onFocusAngle={
            activeCharacter && onFocusDesignerAngle
              ? (ang) => onFocusDesignerAngle(activeCharacter.id, ang)
              : undefined
          }
          emptyActionLabel="Add Character"
          onEmptyAction={() => onAddAssetToScene(previewTarget)}
        />

        {/* Compact 2-Row Mini Timeline + Subtle Key & Pin Controls */}
        <div className="rounded-lg bg-white/60 dark:bg-[#161917] border border-black/[0.08] dark:border-white/[0.07] px-1.5 py-1 space-y-1">
          {/* Row 1: Transport + Quiet Key & Pin Controls + Timecode */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={handleTogglePlay}
                title={isPlaying ? 'Pause preview (Space)' : 'Play once from playhead (Space)'}
                className={`p-1 rounded-md shrink-0 ${EMBOSSED_TAB_BASE} ${
                  isPlaying ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                }`}
              >
                {isPlaying ? <Pause size={10} /> : <Play size={10} />}
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(0)}
                title="Jump to start (0%)"
                className="p-1 rounded-md text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
              >
                <SkipBack size={10} />
              </button>

              <button
                type="button"
                onClick={() => setLoop((v) => !v)}
                title={loop ? 'Loop is On' : 'Loop is Off (plays once)'}
                className={`p-1 rounded-md shrink-0 ${EMBOSSED_TAB_BASE} ${
                  loop
                    ? 'bg-[#DEC37E]/22 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/55 dark:border-[#DEC37E]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : EMBOSSED_TAB_DARKER
                }`}
              >
                <Repeat size={10} />
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(Math.max(0, timeNorm - 0.02))}
                title="Step back 1 frame (←)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
              >
                <ChevronLeft size={11} />
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(Math.min(1, timeNorm + 0.02))}
                title="Step forward 1 frame (→)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
              >
                <ChevronRight size={11} />
              </button>

              <span className="h-3 w-[1px] bg-black/[0.12] dark:bg-white/[0.12] mx-0.5 shrink-0" aria-hidden="true" />

              {customKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpPrevKey}
                  title="Previous keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronLeft size={11} />
                </button>
              )}

              <button
                type="button"
                onClick={handleKeyCurrentPose}
                title="Key current body & hand pose at playhead (Shortcut: K)"
                className={`px-1.5 py-0.5 rounded text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                  hasUnsavedDraft
                    ? EMBOSSED_TAB_YELLOW
                    : activeKeyAtPlayhead
                    ? EMBOSSED_TAB_GREEN
                    : EMBOSSED_TAB_DARKER
                }`}
              >
                <KeyRound size={10} />
                <span>{hasUnsavedDraft ? 'Key*' : 'Key'}</span>
              </button>

              {activeKeyAtPlayhead && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentKey}
                  title="Delete keyframe at playhead"
                  className="p-0.5 rounded text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 shrink-0"
                >
                  <Trash2 size={10} />
                </button>
              )}

              {customKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpNextKey}
                  title="Next keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronRight size={11} />
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyPose}
                title="Copy full body & hand pose at current playhead (Ctrl/Cmd+C)"
                aria-label="Copy pose at playhead"
                className={`p-0.5 rounded transition-colors shrink-0 ${
                  clipboardFlash === 'copied'
                    ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {clipboardFlash === 'copied' ? <Check size={10} /> : <Copy size={10} />}
              </button>

              <button
                type="button"
                onClick={handlePastePose}
                disabled={!copiedPose}
                title={
                  copiedPose
                    ? `Paste body & hand pose from ${Math.round(
                        copiedPose.sourceTimeNorm * 100
                      )}%${
                        copiedPose.sourceActionLabel !== activePresetDef.label
                          ? ` (${copiedPose.sourceActionLabel})`
                          : ''
                      } onto current playhead (Ctrl/Cmd+V)`
                    : 'Paste copied body & hand pose (copy a pose first · Ctrl/Cmd+V)'
                }
                aria-label="Paste copied pose at playhead"
                className={`p-0.5 rounded border transition-colors shrink-0 ${
                  !copiedPose
                    ? 'border-transparent text-slate-400 dark:text-[#4F5952] cursor-not-allowed'
                    : clipboardFlash === 'pasted'
                    ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/50'
                    : 'bg-[#DEC37E]/18 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/45 hover:bg-[#DEC37E]/28'
                }`}
              >
                {clipboardFlash === 'pasted' ? (
                  <Check size={10} />
                ) : (
                  <ClipboardPaste size={10} />
                )}
              </button>

              {isPickupCarryContext || isHandPinContext ? (
                <button
                  type="button"
                  onClick={handleDockQuickLock}
                  title={
                    isPickupCarryContext
                      ? isPropCarriedNow
                        ? 'Drop prop at playhead (Shortcut: L)'
                        : 'Grab & carry prop from playhead (Shortcut: L)'
                      : areBothHandsLockedNow
                      ? 'Release both hands from prop top (Shortcut: L)'
                      : 'Pin both hands onto prop top (Shortcut: L)'
                  }
                  className={`px-1.5 py-0.5 rounded text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                    isPickupCarryContext
                      ? isPropCarriedNow
                        ? EMBOSSED_TAB_YELLOW
                        : EMBOSSED_TAB_DARKER
                      : areBothHandsLockedNow
                      ? 'bg-[#6398B5]/25 text-[#3F6B82] dark:text-[#8EB6CD] border-[#4A7791]/50 font-semibold'
                      : EMBOSSED_TAB_DARKER
                  }`}
                >
                  {isPickupCarryContext ? (
                    <>
                      <Package size={10} />
                      <span>{isPropCarriedNow ? 'Drop' : 'Grab'}</span>
                    </>
                  ) : (
                    <>
                      {areBothHandsLockedNow ? <Unlock size={10} /> : <Lock size={10} />}
                      <span>{areBothHandsLockedNow ? 'Free' : 'Hands'}</span>
                    </>
                  )}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleDockQuickLock}
                    title={
                      isBackFootLockedNow
                        ? 'Release back foot at playhead (Shortcut: L)'
                        : 'Lock back foot to floor at playhead (Shortcut: L)'
                    }
                    className={`px-1 py-0.5 rounded text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                      isBackFootLockedNow ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {isBackFootLockedNow ? <Unlock size={10} /> : <Lock size={10} />}
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDockLeadFootLock}
                    title={
                      isLeadFootLockedNow
                        ? 'Release lead foot at playhead (Shortcut: Shift+L)'
                        : 'Lock lead foot to floor on far side of obstacle (Shortcut: Shift+L)'
                    }
                    className={`px-1 py-0.5 rounded text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                      isLeadFootLockedNow
                        ? 'bg-[#54867E] text-[#F4F7F4] border-[#3B625C] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.2)]'
                        : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {isLeadFootLockedNow ? <Unlock size={10} /> : <Lock size={10} />}
                    <span>Lead</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setAutoKey((v) => !v)}
                title={autoKey ? 'Auto-Key is On' : 'Auto-Key is Off'}
                className={`px-1 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                  autoKey
                    ? 'bg-[#DEC37E]/22 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/55 dark:border-[#DEC37E]/35 font-semibold'
                    : EMBOSSED_TAB_DARKER
                }`}
              >
                Auto
              </button>
            </div>

            <span
              title={`${currentSec.toFixed(2)}s / ${params.durationSec.toFixed(2)}s`}
              className="pl-1.5 text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9AA39C] whitespace-nowrap shrink-0"
            >
              {playheadPct}%
            </span>
          </div>

          {/* Row 2: Fat Scrubbable Mini Timeline Bar + Keyframe Diamond Track */}
          <div className="space-y-1">
            <DesignerMiniTimelineScrubber
              value={timeNorm}
              onChange={handleScrubTo}
              ariaLabel="Action mini timeline scrubber"
              hasUnsavedDraft={hasUnsavedDraft}
              phaseMarkers={[params.phaseEntryEnd, params.phasePeakEnd]}
              keyframes={customKeys.map((ck) => {
                const hasHandPose = Boolean(ck.handPoses?.left || ck.handPoses?.right);
                const hasBodyDelta = isSculptDeltaNonZero(ck.delta);
                const kindLabel =
                  hasHandPose && hasBodyDelta
                    ? 'Body + Hand keyframe'
                    : hasHandPose
                    ? 'Hand pose keyframe'
                    : 'Body keyframe';
                return {
                  id: ck.id,
                  timeNorm: ck.time,
                  selected: activeKeyAtPlayhead?.id === ck.id,
                  hasHandPose,
                  title: `${kindLabel} at ${Math.round(ck.time * 100)}% (${(ck.time * params.durationSec).toFixed(2)}s)`,
                };
              })}
              onSelectKeyframe={(kf) => handleScrubTo(kf.timeNorm)}
              keyframeLayout="below"
            />

            {(limbPins.length > 0 || params.propCarry) && (
              <div className="space-y-0.5">
                {limbPins.map((pin) => {
                  const isFoot = pin.limb === 'leftFoot' || pin.limb === 'rightFoot';
                  const isLeadFootPin = pin.limb === leadFootLimb;
                  const leftPct = Math.min(pin.lockTime, pin.releaseTime) * 100;
                  const widthPct = Math.max(2, Math.abs(pin.releaseTime - pin.lockTime) * 100);
                  const shortName =
                    pin.limb === leadFootLimb
                      ? 'Lead Foot'
                      : pin.limb === backFootLimb
                      ? 'Back Foot'
                      : pin.limb === 'leftHand'
                      ? 'L Hand'
                      : 'R Hand';
                  return (
                    <div key={pin.id} className="relative h-1.5 rounded-full bg-[#DCE3DA] dark:bg-[#0E110F]">
                      <button
                        type="button"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const clickRatio = (e.clientX - rect.left) / Math.max(1, rect.width);
                          handleScrubTo(clickRatio < 0.5 ? pin.lockTime : pin.releaseTime);
                        }}
                        title={`${shortName} Locked ${Math.round(pin.lockTime * 100)}% → ${Math.round(pin.releaseTime * 100)}% (click left/right to jump)`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-0 bottom-0 rounded-full transition-opacity hover:opacity-100 ${
                          isFoot
                            ? isLeadFootPin
                              ? 'bg-[#54867E] dark:bg-[#6CA399]'
                              : 'bg-[#5A8770] dark:bg-[#8BB59D]'
                            : 'bg-[#6398B5] dark:bg-[#8EB6CD]'
                        }`}
                      />
                    </div>
                  );
                })}
                {params.propCarry && (
                  <div className="relative h-1.5 rounded-full bg-[#DCE3DA] dark:bg-[#0E110F]">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (!params.propCarry) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const clickRatio = (e.clientX - rect.left) / Math.max(1, rect.width);
                        handleScrubTo(
                          clickRatio < 0.5 ? params.propCarry.grabTime : params.propCarry.releaseTime
                        );
                      }}
                      title={`Carry Prop ${Math.round(params.propCarry.grabTime * 100)}% → ${Math.round(params.propCarry.releaseTime * 100)}%`}
                      style={{
                        left: `${Math.min(params.propCarry.grabTime, params.propCarry.releaseTime) * 100}%`,
                        width: `${Math.max(2, Math.abs(params.propCarry.releaseTime - params.propCarry.grabTime) * 100)}%`,
                      }}
                      className="absolute top-0 bottom-0 rounded-full bg-[#A88B44] dark:bg-[#DEC37E]"
                    />
                  </div>
                )}
              </div>
            )}

            {(customKeys.length > 0 || hasUnsavedDraft || limbPins.length > 0 || Boolean(params.propCarry)) && (
              <div className="flex items-center justify-end gap-1.5 pt-0.5 text-[10px] font-bold">
                {(customKeys.length > 0 || hasUnsavedDraft) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftDelta(null);
                      setDraftHandPoses(null);
                      setParams((prev) => ({ ...prev, customKeys: [] }));
                    }}
                    title="Clear all manual pose keyframes and unkeyed edits (keeps preset sliders & limb locks)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] hover:bg-[#B4535A]/10 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw size={9.5} />
                    <span>Clear Keys{customKeys.length > 0 ? ` (${customKeys.length})` : ''}</span>
                  </button>
                )}
                {(limbPins.length > 0 || Boolean(params.propCarry)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setParams((prev) => ({ ...prev, limbPins: [], propCarry: null }));
                    }}
                    title="Clear all foot/hand locks and prop carry spans (keeps preset sliders & keyframes)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] hover:bg-[#B4535A]/10 transition-colors whitespace-nowrap"
                  >
                    <Unlock size={9.5} />
                    <span>
                      Clear Locks ({limbPins.length + (params.propCarry ? 1 : 0)})
                    </span>
                  </button>
                )}
                {(customKeys.length > 0 || hasUnsavedDraft) && (limbPins.length > 0 || Boolean(params.propCarry)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftDelta(null);
                      setDraftHandPoses(null);
                      setParams((prev) => {
                        const next: StoryActionDesignerParams = {
                          ...prev,
                          customKeys: [],
                          limbPins: [],
                          propCarry: null,
                        };
                        delete next.handPoses;
                        return next;
                      });
                    }}
                    title="Clear all keyframes, hand poses, and limb locks at once (keeps preset sliders)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 transition-colors whitespace-nowrap"
                  >
                    <Trash2 size={9.5} />
                    <span>Clear All</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Independently Scrollable Controls Below the Locked Viewer */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2 space-y-1.5">
        {/* 1. Action Presets — Compact Category Tabs + Single Active Preset Picker */}
        <div className={sfx.card}>
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setPresetsOpen((v) => !v)}
              aria-expanded={presetsOpen}
              title={activePresetDef.description}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left hover:opacity-85 transition-opacity"
            >
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-900 dark:text-zinc-100 shrink-0">
                {presetsOpen ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
                <span>Action Presets</span>
              </span>
              {!presetsOpen && (
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                  · {activePresetDef.label}
                  {hasSavedOverride ? ' · Custom default' : ''}
                </span>
              )}
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const finalParams = resolveFinalParams();
                  const next = { ...savedOverrides, [activeActionId]: { ...finalParams } };
                  setSavedOverrides(next);
                  saveStoryActionPresetOverrides(next);
                  setSaveNotice('Default Saved!');
                  setTimeout(() => setSaveNotice(null), 2000);
                  if (canRefreshSceneChain) {
                    setChainUpdatedNotice(null);
                    setPendingChainRefresh(true);
                  }
                }}
                title={`Save current poses, locks & timing as the permanent default for "${activePresetDef.label}" across all future Action Chains`}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-1 border text-[#856A28] dark:text-[#DEC37E] whitespace-nowrap ${sfx.miniBtn}`}
              >
                <Save size={10} />
                <span>{saveNotice ?? 'Save Default'}</span>
              </button>
              {(hasSavedOverride || customKeys.length > 0 || limbPins.length > 0 || hasCustomHandPoses) && (
                <button
                  type="button"
                  onClick={() => {
                    const hadOverride = hasSavedOverride;
                    if (hadOverride) {
                      const next = { ...savedOverrides };
                      delete next[activeActionId];
                      setSavedOverrides(next);
                      saveStoryActionPresetOverrides(next);
                    }
                    setParams({ ...activePresetDef.params });
                    setDraftDelta(null);
                    setDraftHandPoses(null);
                    setTimeNorm(0);
                    setIsPlaying(false);
                    if (!selectedPropItem) {
                      setPropHeight(activePresetDef.defaultPropHeight);
                      setPropDepth(activePresetDef.defaultPropDepth);
                      setPropWidth(activePresetDef.defaultPropWidth);
                    }
                    if (hadOverride && canRefreshSceneChain) {
                      setChainUpdatedNotice(null);
                      setPendingChainRefresh(true);
                    }
                  }}
                  title="Reset preset, keyframes, hand poses, and limb locks to factory default"
                  className={`p-1 rounded-md border text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] ${sfx.miniBtn}`}
                >
                  <RotateCcw size={10} />
                </button>
              )}
            </div>
          </div>

          {canRefreshSceneChain && (pendingChainRefresh || chainUpdatedNotice) && (
            <div className={`px-2.5 py-1.5 ${sfx.dividerTop} bg-[#5A8770]/12 dark:bg-[#5A8770]/18 flex items-center justify-between gap-2`}>
              {chainUpdatedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D]">
                  <Check size={11} className="shrink-0" />
                  <span>{chainUpdatedNotice} — ready to play on stage.</span>
                </span>
              ) : (
                <>
                  <span className="text-[10px] font-bold text-slate-800 dark:text-[#DCE2DC] truncate">
                    Refresh {activeCharacter?.name}&apos;s baked chain?
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleRefreshSceneChain}
                      title="Re-bake the character's active Action Chain on the timeline using your new saved default"
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                    >
                      <RefreshCw size={10} />
                      <span>Update Scene Chain</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingChainRefresh(false)}
                      title="Dismiss"
                      className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-slate-800 dark:hover:text-white"
                    >
                      <X size={11} />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {presetsOpen && (
            <div className={`px-2 pb-2 pt-1.5 ${sfx.dividerTop} space-y-1.5`}>
              <div
                role="tablist"
                aria-label="Action preset categories"
                className={`grid grid-cols-4 gap-0.5 rounded-lg p-0.5 ${sfx.segTrackAlt}`}
              >
                {STORY_ACTION_CATEGORIES.map((cat) => {
                  const isActiveCat = activePresetDef.category === cat.id;
                  const firstInCat = STORY_ACTION_DESIGNER_PRESETS.find((p) => p.category === cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActiveCat}
                      onClick={() => {
                        if (!isActiveCat && firstInCat) {
                          handleSelectPreset(firstInCat.id);
                        }
                      }}
                      className={`px-1 py-1 rounded-md text-[10px] truncate ${EMBOSSED_TAB_BASE} ${
                        isActiveCat ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>

              <select
                aria-label={`${activePresetDef.category} presets`}
                value={activeActionId}
                onChange={(e) => {
                  const nextId = e.target.value as StoryActionDesignerId;
                  if (nextId) handleSelectPreset(nextId);
                }}
                className={`w-full px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${sfx.input}`}
              >
                {STORY_ACTION_DESIGNER_PRESETS.filter((p) => p.category === activePresetDef.category).map((p) => {
                  const isSaved = Boolean(savedOverrides[p.id]);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.label}
                      {isSaved ? ' *' : ''}
                    </option>
                  );
                })}
              </select>

              {activePresetDef.propShape !== 'none' && (
                <div className={`pt-1.5 ${sfx.dividerSub}`}>
                  <SliderNumericPair
                    label="Start Distance"
                    value={params.approachDistance}
                    min={activeActionId === 'runningJump' ? 0.14 : 0.08}
                    max={1.6}
                    step={0.02}
                    unit="m"
                    onChange={(v) => patchParams({ approachDistance: v })}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Limb Locks (Pin & Release for Feet, Hands & Prop Carry) */}
        <ActionLimbLocksCard
          locksOpen={locksOpen}
          setLocksOpen={setLocksOpen}
          limbPins={limbPins}
          params={params}
          setParams={setParams}
          activePresetDef={activePresetDef}
          activeActionId={activeActionId}
          pinSurface={pinSurface}
          setPinSurface={setPinSurface}
          carryHand={carryHand}
          setCarryHand={setCarryHand}
          timeNorm={timeNorm}
          playheadPct={playheadPct}
          findActivePinForLimb={findActivePinForLimb}
          handleToggleLimbLock={handleToggleLimbLock}
          handleLockOrReleaseBothHandsToTop={handleLockOrReleaseBothHandsToTop}
          handleRemoveLimbPin={handleRemoveLimbPin}
          handleTogglePropCarry={handleTogglePropCarry}
          handleScrubTo={handleScrubTo}
        />

        {/* 3. Contextual Full-Body & Hand Sculptor at Playhead */}
        <ActionBodySculptCard
          sculptOpen={sculptOpen}
          setSculptOpen={setSculptOpen}
          sculptRegion={sculptRegion}
          setSculptRegion={setSculptRegion}
          regionHasEdits={regionHasEdits}
          hasUnsavedDraft={hasUnsavedDraft}
          playheadPct={playheadPct}
          customKeys={customKeys}
          displayedSculpt={displayedSculpt}
          evaluatedSculptAtPlayhead={evaluatedSculptAtPlayhead}
          displayedHandPoses={displayedHandPoses}
          draftHandPoses={draftHandPoses}
          activeKeyAtPlayhead={activeKeyAtPlayhead}
          hasHandKeyframes={hasHandKeyframes}
          hasCustomHandPoses={hasCustomHandPoses}
          params={params}
          activeActionId={activeActionId}
          handSide={handSide}
          setHandSide={setHandSide}
          armSide={armSide}
          setArmSide={setArmSide}
          legSide={legSide}
          setLegSide={setLegSide}
          focusHandCamera={focusHandCamera}
          setFocusHandCamera={setFocusHandCamera}
          setStageActive={setStageActive}
          setDraftDelta={setDraftDelta}
          setDraftHandPoses={setDraftHandPoses}
          setParams={setParams}
          handleSculptPatch={handleSculptPatch}
          handleSculptChange={handleSculptChange}
          handleUpdateHandSide={handleUpdateHandSide}
          handleCopyHandToOpposite={handleCopyHandToOpposite}
          handleResetHandSide={handleResetHandSide}
          handleApplyHandsToWholeAction={handleApplyHandsToWholeAction}
          handleResetAllHandsToPreset={handleResetAllHandsToPreset}
          handleResetFrameSculpt={handleResetFrameSculpt}
          handleKeyCurrentPose={handleKeyCurrentPose}
        />

        {/* 4 & 5. Target, Macro Curve, Speed & Blending */}
        <ActionTargetAndMacroCards
          targetOpen={targetOpen}
          setTargetOpen={setTargetOpen}
          controllersOpen={controllersOpen}
          setControllersOpen={setControllersOpen}
          entrySubOpen={entrySubOpen}
          setEntrySubOpen={setEntrySubOpen}
          contactSubOpen={contactSubOpen}
          setContactSubOpen={setContactSubOpen}
          recoverySubOpen={recoverySubOpen}
          setRecoverySubOpen={setRecoverySubOpen}
          timingOpen={timingOpen}
          setTimingOpen={setTimingOpen}
          activePresetDef={activePresetDef}
          activeActionId={activeActionId}
          fit={fit}
          propHeight={propHeight}
          setPropHeight={setPropHeight}
          propDepth={propDepth}
          setPropDepth={setPropDepth}
          characters={characters}
          activeCharacter={activeCharacter}
          setSelectedCharId={setSelectedCharId}
          onSelectCharacter={onSelectCharacter}
          sceneProps={sceneProps}
          selectedPropItem={selectedPropItem}
          selectedPropId={selectedPropId}
          setSelectedPropId={setSelectedPropId}
          setMeasureNonce={setMeasureNonce}
          handleSelectPreset={handleSelectPreset}
          params={params}
          patchParams={patchParams}
          showHandPlantSlider={showHandPlantSlider}
          speedLabel={speedLabel}
          playbackSpeed={playbackSpeed}
          setPlaybackSpeed={setPlaybackSpeed}
          blendIn={blendIn}
          setBlendIn={setBlendIn}
          blendOut={blendOut}
          setBlendOut={setBlendOut}
          bodyMask={bodyMask}
          setBodyMask={setBodyMask}
          mirror={mirror}
          setMirror={setMirror}
        />
      </div>

      {/* Pinned Primary Actions Footer */}
      <div className="shrink-0 px-2.5 py-2 border-t border-black/[0.07] dark:border-white/[0.07] bg-[#ECEFE9]/80 dark:bg-[#0E110F] flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleAddToChain}
          className={`flex-1 py-2 px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
            addedNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
          }`}
        >
          {addedNotice ? <Check size={13} /> : <Plus size={13} />}
          <span>{addedNotice ?? 'Commit to Timeline'}</span>
        </button>

        {returnToPinPath && onApplyToPinPath && (
          <button
            type="button"
            onClick={handleApplyPinPath}
            className={`py-2 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Sync this tuned action and height back into Action Chain"
          >
            <Sparkles size={11} />
            <span>Apply to Path</span>
          </button>
        )}
      </div>
    </div>
  );
};

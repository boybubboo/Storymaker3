import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FlipHorizontal2,
  Focus,
  Hand,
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
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from '../storyDesignerPreview';
import {
  ACTION_SCULPT_KEYS,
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
  type ActionDesignerKeyframe,
  type ActionHandPoses,
  type ActionLimbPinSpan,
  type ActionLimbPinTarget,
  type ActionPinSurfaceMode,
  type ActionPoseSculptDelta,
  type ActionPropCarrySpan,
  type StoryActionDesignerId,
  type StoryActionDesignerParams,
} from '../storyActionDesigner';
import {
  DEFAULT_HAND_POSE,
  STORY_HAND_GESTURE_PRESETS,
  type StoryAssetPreviewTarget,
} from '../storyHelpers';
import { LAYER_MASK_OPTIONS } from '../storyLayerCurveHelpers';
import {
  DEFAULT_CHARACTER_PIN_METRICS,
  type CharacterPinMetrics,
  type TargetPropBounds,
} from '../storyPinPathPlanner';
import { DesignerMiniTimelineScrubber } from './DesignerMiniTimelineScrubber';
import {
  StoryHandGripControllerCard,
  type StoryHandGripValue,
} from './StoryHandGripControllerCard';
import { DesignerMainStageBar, SliderNumericPair } from './StoryRightShared';

const KEY_SNAP_EPS = 0.02;

type ActionSculptRegion = 'hands' | 'arms' | 'head' | 'torso' | 'legs';

const SCULPT_REGIONS: { id: ActionSculptRegion; label: string }[] = [
  { id: 'hands', label: 'Hands' },
  { id: 'arms', label: 'Arms' },
  { id: 'head', label: 'Head' },
  { id: 'torso', label: 'Torso' },
  { id: 'legs', label: 'Legs' },
];

const HAND_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>([
  'throwObject',
  'pickUp',
  'putDown',
  'reachOpen',
  'pushPull',
]);

const ARM_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>(['vaultOver', 'climbOver']);

const LEG_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>([
  'stepOver',
  'jumpOver',
  'runningJump',
  'dropDown',
  'kneelCrouch',
]);

function getDefaultSculptRegion(actionId: StoryActionDesignerId): ActionSculptRegion {
  if (HAND_PRIMARY_ACTIONS.has(actionId)) return 'hands';
  if (ARM_PRIMARY_ACTIONS.has(actionId)) return 'arms';
  if (LEG_PRIMARY_ACTIONS.has(actionId)) return 'legs';
  return 'torso';
}

function getDefaultHandSideForAction(
  actionId: StoryActionDesignerId,
  leadSide: 'left' | 'right'
): 'left' | 'right' | 'both' {
  if (actionId === 'pushPull' || actionId === 'vaultOver' || actionId === 'climbOver') {
    return 'both';
  }
  return leadSide;
}

const ACTION_EXTRA_HAND_SHAPES: {
  id: string;
  label: string;
  pose: Partial<StoryHandGripValue>;
}[] = [
  {
    id: 'pinch',
    label: 'Pinch',
    pose: {
      fingerBend: 0.25,
      thumbBend: 0.72,
      indexBend: 0.75,
      middleBend: 0.16,
      ringBend: 0.2,
      pinkyBend: 0.24,
      splay: 0.06,
      preset: undefined,
    },
  },
  {
    id: 'cupped',
    label: 'Cupped',
    pose: {
      fingerBend: 0.42,
      thumbBend: 0.36,
      indexBend: 0.38,
      middleBend: 0.44,
      ringBend: 0.48,
      pinkyBend: 0.52,
      splay: -0.18,
      preset: undefined,
    },
  },
  {
    id: 'claw',
    label: 'Claw',
    pose: {
      fingerBend: 0.62,
      thumbBend: 0.54,
      indexBend: 0.62,
      middleBend: 0.66,
      ringBend: 0.68,
      pinkyBend: 0.7,
      splay: 0.34,
      preset: undefined,
    },
  },
  {
    id: 'stop',
    label: 'Stop',
    pose: {
      wristBendDeg: -54,
      fingerBend: 0,
      thumbBend: 0.1,
      indexBend: 0,
      middleBend: 0,
      ringBend: 0,
      pinkyBend: 0,
      splay: -0.15,
      preset: 'open',
    },
  },
  {
    id: 'wave',
    label: 'Wave',
    pose: {
      wristBendDeg: -10,
      wristTiltDeg: 18,
      fingerBend: 0.04,
      thumbBend: 0.08,
      indexBend: 0.02,
      middleBend: 0.02,
      ringBend: 0.05,
      pinkyBend: 0.08,
      splay: 0.22,
      preset: 'open',
    },
  },
];

const ARM_SCULPT_FIELDS = [
  'ShoulderShrug',
  'ShoulderFwdBack',
  'ShoulderTilt',
  'ArmLift',
  'ArmSpread',
  'ArmTwist',
  'ElbowBend',
  'ForearmTwist',
  'ForearmFlare',
  'WristBend',
  'WristTwist',
  'WristTilt',
] as const;

const LEG_SCULPT_FIELDS = [
  'ThighLift',
  'ThighSpread',
  'ThighTwist',
  'KneeBend',
  'FootAngle',
  'FootTurn',
  'FootRoll',
] as const;

const HEAD_SCULPT_KEYS: (keyof ActionPoseSculptDelta)[] = [
  'headPitch',
  'headYaw',
  'headRoll',
  'neckPitch',
  'neckYaw',
  'neckRoll',
];

const TORSO_SCULPT_KEYS: (keyof ActionPoseSculptDelta)[] = [
  'hipsY',
  'rootZ',
  'bodyYaw',
  'hipsPitch',
  'hipsRoll',
  'torsoLean',
  'torsoTwist',
  'torsoSideBend',
];

const PIN_PATH_SYNCABLE_ACTIONS = new Set<StoryActionDesignerId>([
  'stepOver',
  'jumpOver',
  'runningJump',
  'vaultOver',
  'climbOver',
  'pickUp',
  'throwObject',
  'standToSit',
  'pivotTurn',
]);

function sanitizeSculptDelta(delta: ActionPoseSculptDelta): ActionPoseSculptDelta {
  const clean: ActionPoseSculptDelta = {};
  for (const k of ACTION_SCULPT_KEYS) {
    const val = delta[k];
    if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) > 0.001) {
      clean[k] = Math.round(val * 1000) / 1000;
    }
  }
  return clean;
}

function cloneActionHandPoses(hp?: ActionHandPoses | null): ActionHandPoses | undefined {
  if (!hp || (!hp.left && !hp.right)) return undefined;
  return {
    ...(hp.left ? { left: { ...hp.left } } : {}),
    ...(hp.right ? { right: { ...hp.right } } : {}),
  };
}

function upsertSculptKeyframe(
  existing: ActionDesignerKeyframe[] | undefined,
  timeNorm: number,
  delta: ActionPoseSculptDelta,
  handPoses?: ActionHandPoses | null
): ActionDesignerKeyframe[] {
  const list = [...(existing ?? [])];
  const roundedTime = Math.round(Math.max(0, Math.min(1, timeNorm)) * 1000) / 1000;
  const clean = sanitizeSculptDelta(delta);
  const idx = list.findIndex((k) => Math.abs(k.time - roundedTime) <= KEY_SNAP_EPS);
  const resolvedHandPoses =
    handPoses === null
      ? undefined
      : handPoses !== undefined
      ? cloneActionHandPoses(handPoses)
      : idx >= 0
      ? cloneActionHandPoses(list[idx].handPoses)
      : undefined;
  if (idx >= 0) {
    const nextKf: ActionDesignerKeyframe = { ...list[idx], delta: clean };
    if (resolvedHandPoses) {
      nextKf.handPoses = resolvedHandPoses;
    } else {
      delete nextKf.handPoses;
    }
    list[idx] = nextKf;
  } else {
    const nextKf: ActionDesignerKeyframe = {
      id: `ak_${uid()}`,
      time: roundedTime,
      delta: clean,
      ...(resolvedHandPoses ? { handPoses: resolvedHandPoses } : {}),
    };
    list.push(nextKf);
  }
  return list.sort((a, b) => a.time - b.time);
}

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
  } | null>(null);
  const [copyFlash, setCopyFlash] = useState<boolean>(false);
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
        // If parked right near lockTime, remove the pin; otherwise release at the current playhead!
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

      // Lock limb from current playhead forward (until next existing pin on this limb or 1.0)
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

  const handleCopyPose = useCallback(() => {
    setCopiedPose({
      delta: sanitizeSculptDelta(displayedSculpt),
      handPoses: {
        left: { ...displayedHandPoses.left },
        right: { ...displayedHandPoses.right },
      },
    });
    setCopyFlash(true);
    setTimeout(() => setCopyFlash(false), 1100);
  }, [displayedSculpt, displayedHandPoses]);

  const handlePastePose = useCallback(() => {
    if (!copiedPose) return;
    setStageActive(true);
    setIsPlaying(false);
    const pastedDelta = { ...copiedPose.delta };
    const pastedHands = cloneActionHandPoses(copiedPose.handPoses);
    if (autoKey) {
      setParams((prev) => ({
        ...prev,
        customKeys: upsertSculptKeyframe(prev.customKeys, timeNorm, pastedDelta, pastedHands),
      }));
      setDraftDelta(null);
      setDraftHandPoses(null);
    } else {
      setDraftDelta(pastedDelta);
      setDraftHandPoses(pastedHands ?? null);
    }
  }, [copiedPose, setStageActive, autoKey, timeNorm]);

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

  // Flush any unsaved draft pose & hand pose into params before baking or saving over preset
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
      <div className="shrink-0 p-2 pb-1.5 border-b-2 border-[#365B43]/80 bg-[#C8DEC4]/45 dark:bg-[#0B1710]/85 space-y-1.5">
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
        <div className="rounded-lg bg-[#D1E2CE]/85 dark:bg-[#0F1C14] border border-[#365B43] px-1.5 py-1 space-y-1">
          {/* Row 1: Transport + Quiet Key & Pin Controls + Timecode */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={handleTogglePlay}
                title={isPlaying ? 'Pause preview (Space)' : 'Play once from playhead (Space)'}
                className={`p-1 rounded-md transition-colors shrink-0 ${
                  isPlaying
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : 'bg-[#2E7D4F] text-white hover:bg-[#35915B]'
                }`}
              >
                {isPlaying ? <Pause size={10} /> : <Play size={10} />}
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(0)}
                title="Jump to start (0%)"
                className="p-1 rounded-md text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
              >
                <SkipBack size={10} />
              </button>

              <button
                type="button"
                onClick={() => setLoop((v) => !v)}
                title={loop ? 'Loop is On' : 'Loop is Off (plays once)'}
                className={`p-1 rounded-md transition-colors shrink-0 ${
                  loop
                    ? 'bg-[#F3C454]/25 text-amber-900 dark:text-[#F3C454]'
                    : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Repeat size={10} />
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(Math.max(0, timeNorm - 0.02))}
                title="Step back 1 frame (←)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
              >
                <ChevronLeft size={11} />
              </button>

              <button
                type="button"
                onClick={() => handleScrubTo(Math.min(1, timeNorm + 0.02))}
                title="Step forward 1 frame (→)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
              >
                <ChevronRight size={11} />
              </button>

              <span className="h-3 w-[1px] bg-[#365B43]/40 mx-0.5 shrink-0" aria-hidden="true" />

              {/* Subtle Key Pose cluster */}
              {customKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpPrevKey}
                  title="Previous keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronLeft size={11} />
                </button>
              )}

              <button
                type="button"
                onClick={handleKeyCurrentPose}
                title="Key current body & hand pose at playhead (Shortcut: K)"
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                  hasUnsavedDraft
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : activeKeyAtPlayhead
                    ? 'bg-emerald-600/25 text-emerald-900 dark:text-[#4ADE80]'
                    : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
                }`}
              >
                <KeyRound size={9.5} />
                <span>{hasUnsavedDraft ? 'Key*' : 'Key'}</span>
              </button>

              {activeKeyAtPlayhead && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentKey}
                  title="Delete keyframe at playhead"
                  className="p-0.5 rounded text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 shrink-0"
                >
                  <Trash2 size={9.5} />
                </button>
              )}

              {customKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpNextKey}
                  title="Next keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronRight size={11} />
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyPose}
                title="Copy full body & hand pose at current playhead"
                className={`p-0.5 rounded transition-colors shrink-0 ${
                  copyFlash
                    ? 'bg-emerald-600/25 text-emerald-900 dark:text-[#4ADE80]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:bg-[#365B43]/20 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {copyFlash ? <Check size={9.5} /> : <Copy size={9.5} />}
              </button>

              {copiedPose && (
                <button
                  type="button"
                  onClick={handlePastePose}
                  title="Paste copied body & hand pose onto current playhead"
                  className="p-0.5 rounded text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/20 transition-colors shrink-0"
                >
                  <ClipboardPaste size={9.5} />
                </button>
              )}

              {/* Subtle Contextual Pin Back/Lead Foot OR Hands OR Grab toggles */}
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
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                    isPickupCarryContext
                      ? isPropCarriedNow
                        ? 'bg-[#F3C454]/90 text-[#0E2417]'
                        : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
                      : areBothHandsLockedNow
                      ? 'bg-sky-500/25 text-sky-900 dark:text-[#38BDF8]'
                      : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
                  }`}
                >
                  {isPickupCarryContext ? (
                    <>
                      <Package size={9.5} />
                      <span>{isPropCarriedNow ? 'Drop' : 'Grab'}</span>
                    </>
                  ) : (
                    <>
                      {areBothHandsLockedNow ? <Unlock size={9.5} /> : <Lock size={9.5} />}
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
                    className={`px-1 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                      isBackFootLockedNow
                        ? 'bg-emerald-500/25 text-emerald-900 dark:text-[#4ADE80]'
                        : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
                    }`}
                  >
                    {isBackFootLockedNow ? <Unlock size={9} /> : <Lock size={9} />}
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
                    className={`px-1 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                      isLeadFootLockedNow
                        ? 'bg-teal-500/25 text-teal-900 dark:text-[#2DD4BF]'
                        : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
                    }`}
                  >
                    {isLeadFootLockedNow ? <Unlock size={9} /> : <Lock size={9} />}
                    <span>Lead</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setAutoKey((v) => !v)}
                title={autoKey ? 'Auto-Key is On' : 'Auto-Key is Off'}
                className={`px-1 py-0.5 rounded text-[9px] font-bold whitespace-nowrap transition-colors shrink-0 ${
                  autoKey
                    ? 'bg-[#F3C454]/25 text-amber-900 dark:text-[#F3C454]'
                    : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-800 dark:hover:text-[#C5D8CB]'
                }`}
              >
                Auto
              </button>
            </div>

            <span
              title={`${currentSec.toFixed(2)}s / ${params.durationSec.toFixed(2)}s`}
              className="pl-1.5 text-[9.5px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] whitespace-nowrap shrink-0"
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
                    <div key={pin.id} className="relative h-1.5 rounded-full bg-[#B7CEB4]/55 dark:bg-[#15251B]">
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
                              ? 'bg-teal-500/90 dark:bg-[#2DD4BF]/85'
                              : 'bg-emerald-500/90 dark:bg-[#4ADE80]/85'
                            : 'bg-sky-500/90 dark:bg-[#38BDF8]/85'
                        }`}
                      />
                    </div>
                  );
                })}
                {params.propCarry && (
                  <div className="relative h-1.5 rounded-full bg-[#B7CEB4]/55 dark:bg-[#15251B]">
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
                      className="absolute top-0 bottom-0 rounded-full bg-[#F3C454]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Contextual 1-line Clear strip — appears ONLY when keys or limb locks exist */}
            {(customKeys.length > 0 || hasUnsavedDraft || limbPins.length > 0 || Boolean(params.propCarry)) && (
              <div className="flex items-center justify-end gap-1.5 pt-0.5 text-[9px] font-bold">
                {(customKeys.length > 0 || hasUnsavedDraft) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftDelta(null);
                      setDraftHandPoses(null);
                      setParams((prev) => ({ ...prev, customKeys: [] }));
                    }}
                    title="Clear all manual pose keyframes and unkeyed edits (keeps preset sliders & limb locks)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw size={8.5} />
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
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
                  >
                    <Unlock size={8.5} />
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
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition-colors whitespace-nowrap"
                  >
                    <Trash2 size={8.5} />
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
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setPresetsOpen((v) => !v)}
              aria-expanded={presetsOpen}
              title={activePresetDef.description}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left hover:opacity-85 transition-opacity"
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] shrink-0">
                {presetsOpen ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
                <span>Action Presets</span>
              </span>
              {!presetsOpen && (
                <span className="text-[10px] font-extrabold text-emerald-900 dark:text-[#DCE8DC] truncate">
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
                className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-1 bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-amber-900 dark:text-[#F3C454] whitespace-nowrap"
              >
                <Save size={9.5} />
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
                  className="p-1 rounded-md text-slate-600 dark:text-[#9CB0A3] hover:text-rose-700 dark:hover:text-rose-300 bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70"
                >
                  <RotateCcw size={9.5} />
                </button>
              )}
            </div>
          </div>

          {canRefreshSceneChain && (pendingChainRefresh || chainUpdatedNotice) && (
            <div className="px-2.5 py-1.5 border-t border-[#365B43]/50 bg-emerald-500/12 dark:bg-emerald-950/55 flex items-center justify-between gap-2">
              {chainUpdatedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                  <Check size={11} className="shrink-0" />
                  <span>{chainUpdatedNotice} — ready to play on stage.</span>
                </span>
              ) : (
                <>
                  <span className="text-[10px] font-bold text-slate-800 dark:text-[#DCE8DC] truncate">
                    Refresh {activeCharacter?.name}&apos;s baked chain?
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleRefreshSceneChain}
                      title="Re-bake the character's active Action Chain on the timeline using your new saved default"
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                    >
                      <RefreshCw size={10} />
                      <span>Update Scene Chain</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingChainRefresh(false)}
                      title="Dismiss"
                      className="p-0.5 rounded text-slate-500 dark:text-[#8DA897] hover:text-slate-800 dark:hover:text-white"
                    >
                      <X size={11} />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {presetsOpen && (
            <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-1.5">
              {/* 1-Row Category Tab Strip */}
              <div
                role="tablist"
                aria-label="Action preset categories"
                className="grid grid-cols-4 gap-0.5 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#0A140E] border border-[#365B43]/80 p-0.5"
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
                      className={`px-1 py-1 rounded-md text-[9.5px] font-black truncate transition-colors ${
                        isActiveCat
                          ? 'bg-[#F3C454] text-[#0D1A12] shadow-sm'
                          : 'text-slate-700 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4]'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Single Active Category Preset Picker */}
              <select
                aria-label={`${activePresetDef.category} presets`}
                value={activeActionId}
                onChange={(e) => {
                  const nextId = e.target.value as StoryActionDesignerId;
                  if (nextId) handleSelectPreset(nextId);
                }}
                className="w-full px-2 py-1 rounded-lg text-[11px] font-bold bg-[#E6F0E4] dark:bg-[#172B1F] border border-[#F3C454]/85 text-slate-900 dark:text-[#F4EFE4] focus:outline-none focus:border-[#F3C454] transition-colors"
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

              {/* Universal Start Distance slider (positions character closer/further from obstacle or prop at start of action) */}
              {activePresetDef.propShape !== 'none' && (
                <div className="pt-1.5 border-t border-[#365B43]/35">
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
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setLocksOpen((v) => !v)}
            aria-expanded={locksOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] min-w-0">
              {locksOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">Limb Locks (Pin &amp; Release)</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
              {limbPins.length === 0 && !params.propCarry
                ? 'None'
                : `${limbPins.length} ${limbPins.length === 1 ? 'pin' : 'pins'}${params.propCarry ? ' · Carry' : ''}`}
            </span>
          </button>

          {locksOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
              {/* Surface Mode Selector */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-700 dark:text-[#DCE8DC] whitespace-nowrap">
                  Pin To
                </span>
                <div className="inline-flex rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] p-0.5">
                  {(
                    [
                      { id: 'capture', label: 'Here' },
                      { id: 'floor', label: 'Floor' },
                      ...(activePresetDef.propShape !== 'none'
                        ? [{ id: 'propApex' as const, label: 'Prop Top' }]
                        : []),
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPinSurface(opt.id)}
                      title={
                        opt.id === 'capture'
                          ? 'Lock limb at its exact current 3D position'
                          : opt.id === 'floor'
                          ? 'Pin limb flat onto the floor at its current spot'
                          : 'Pin limb directly onto the obstacle apex / top edge'
                      }
                      className={`px-2 py-0.5 rounded-md text-[9.5px] font-black whitespace-nowrap transition-colors ${
                        pinSurface === opt.id
                          ? 'bg-[#F3C454] text-[#0E2417]'
                          : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2x2 Foot & Hand Lock / Release Grid */}
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      limb: 'leftFoot' as const,
                      label: `L Foot (${params.leadSide === 'left' ? 'Lead' : 'Back'})`,
                      isFoot: true,
                    },
                    {
                      limb: 'rightFoot' as const,
                      label: `R Foot (${params.leadSide === 'right' ? 'Lead' : 'Back'})`,
                      isFoot: true,
                    },
                    { limb: 'leftHand' as const, label: 'L Hand', isFoot: false },
                    { limb: 'rightHand' as const, label: 'R Hand', isFoot: false },
                  ] as const
                ).map(({ limb, label, isFoot }) => {
                  const activePin = findActivePinForLimb(limb);
                  const isLockedNow = Boolean(activePin);
                  return (
                    <button
                      key={limb}
                      type="button"
                      onClick={() => handleToggleLimbLock(limb)}
                      title={
                        isLockedNow
                          ? `Click to Release ${label} at ${playheadPct}%`
                          : `Click to Lock ${label} starting at ${playheadPct}%`
                      }
                      className={`px-2 py-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors border ${
                        isLockedNow
                          ? isFoot
                            ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                            : 'bg-sky-600 text-white border-sky-400 shadow-sm'
                          : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-800 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        {isLockedNow ? <Unlock size={10} className="shrink-0" /> : <Lock size={10} className="shrink-0" />}
                        <span className="truncate">{isLockedNow ? `Release ${label.split(' ')[0]} ${label.split(' ')[1]}` : label}</span>
                      </span>
                      {isLockedNow && activePin && (
                        <span className="text-[9px] font-mono tabular-nums opacity-90 shrink-0">
                          {Math.round(activePin.lockTime * 100)}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Contextual Quick Helpers: Both Hands on Wall/Ledge OR Grab/Drop Prop */}
              {(activePresetDef.propShape === 'wall' ||
                activePresetDef.propShape === 'ledge' ||
                activeActionId === 'pushPull') && (
                <button
                  type="button"
                  onClick={handleLockOrReleaseBothHandsToTop}
                  className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    findActivePinForLimb('leftHand') && findActivePinForLimb('rightHand')
                      ? EMBOSSED_TAB_YELLOW
                      : EMBOSSED_TAB_DARK
                  }`}
                >
                  {findActivePinForLimb('leftHand') && findActivePinForLimb('rightHand') ? (
                    <>
                      <Unlock size={10} />
                      <span>Release Both Hands at {playheadPct}%</span>
                    </>
                  ) : (
                    <>
                      <Lock size={10} />
                      <span>Plant Both Hands on Prop Top ({playheadPct}%)</span>
                    </>
                  )}
                </button>
              )}

              {activePresetDef.propShape === 'pickupBox' && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleTogglePropCarry}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                      params.propCarry &&
                      timeNorm >= params.propCarry.grabTime - 0.015 &&
                      timeNorm <= params.propCarry.releaseTime + 0.015
                        ? EMBOSSED_TAB_YELLOW
                        : EMBOSSED_TAB_GREEN
                    }`}
                  >
                    <Package size={10} />
                    <span>
                      {params.propCarry &&
                      timeNorm >= params.propCarry.grabTime - 0.015 &&
                      timeNorm <= params.propCarry.releaseTime + 0.015
                        ? `Drop Prop at ${playheadPct}%`
                        : `Grab Prop at ${playheadPct}%`}
                    </span>
                  </button>
                  <select
                    aria-label="Hand carrying prop"
                    value={carryHand}
                    onChange={(e) => {
                      const nextHand = e.target.value as ActionPropCarrySpan['hand'];
                      setCarryHand(nextHand);
                      if (params.propCarry) {
                        setParams((prev) => ({
                          ...prev,
                          propCarry: prev.propCarry ? { ...prev.propCarry, hand: nextHand } : null,
                        }));
                      }
                    }}
                    className="px-1.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[10px] font-bold text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="rightHand">R Hand</option>
                    <option value="leftHand">L Hand</option>
                    <option value="bothHands">2 Hands</option>
                  </select>
                </div>
              )}

              {/* Active Lock Spans Summary */}
              {(limbPins.length > 0 || params.propCarry) && (
                <div className="space-y-1 pt-1 border-t border-[#365B43]/40">
                  {limbPins.map((pin) => {
                    const isFoot = pin.limb === 'leftFoot' || pin.limb === 'rightFoot';
                    const limbTitle =
                      pin.limb === 'leftFoot'
                        ? 'L Foot'
                        : pin.limb === 'rightFoot'
                        ? 'R Foot'
                        : pin.limb === 'leftHand'
                        ? 'L Hand'
                        : 'R Hand';
                    const surfLabel =
                      pin.surface === 'floor' ? 'Floor' : pin.surface === 'propApex' ? 'Top' : 'Here';
                    return (
                      <div
                        key={pin.id}
                        className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#0B1710] border border-[#365B43]/50 text-[10px]"
                      >
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-[#DCE8DC] truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isFoot ? 'bg-emerald-500' : 'bg-sky-400'
                            }`}
                          />
                          <span>
                            {limbTitle} · {surfLabel}
                          </span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums font-bold">
                          <button
                            type="button"
                            onClick={() => handleScrubTo(pin.lockTime)}
                            className="px-1 rounded hover:bg-[#365B43]/25 text-slate-700 dark:text-[#A4BFA9]"
                            title="Jump to Lock frame"
                          >
                            {Math.round(pin.lockTime * 100)}%
                          </button>
                          <span className="opacity-50">→</span>
                          <button
                            type="button"
                            onClick={() => handleScrubTo(pin.releaseTime)}
                            className="px-1 rounded hover:bg-[#365B43]/25 text-slate-700 dark:text-[#A4BFA9]"
                            title="Jump to Release frame"
                          >
                            {Math.round(pin.releaseTime * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveLimbPin(pin.id)}
                            title="Remove this limb lock"
                            className="p-0.5 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 rounded"
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {params.propCarry && (
                    <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#0B1710] border border-[#365B43]/50 text-[10px]">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-[#DCE8DC] truncate">
                        <span className="w-2 h-2 rounded-full bg-[#F3C454] shrink-0" />
                        <span>
                          Carry ({params.propCarry.hand === 'bothHands' ? '2 Hands' : params.propCarry.hand === 'leftHand' ? 'L Hand' : 'R Hand'})
                        </span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums font-bold">
                        <button
                          type="button"
                          onClick={() => params.propCarry && handleScrubTo(params.propCarry.grabTime)}
                          className="px-1 rounded hover:bg-[#365B43]/25 text-slate-700 dark:text-[#A4BFA9]"
                        >
                          {Math.round(params.propCarry.grabTime * 100)}%
                        </button>
                        <span className="opacity-50">→</span>
                        <button
                          type="button"
                          onClick={() => params.propCarry && handleScrubTo(params.propCarry.releaseTime)}
                          className="px-1 rounded hover:bg-[#365B43]/25 text-slate-700 dark:text-[#A4BFA9]"
                        >
                          {Math.round(params.propCarry.releaseTime * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setParams((prev) => ({ ...prev, propCarry: null }))}
                          title="Clear prop carry"
                          className="p-0.5 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 rounded"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, limbPins: [], propCarry: null }))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9.5px] font-extrabold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition-colors whitespace-nowrap"
                    >
                      <Trash2 size={9.5} />
                      <span>Clear All Locks</span>
                    </button>
                  </div>
                </div>
              )}

              {limbPins.length === 0 && !params.propCarry && (
                <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
                  Lock a foot or hand where it plants, scrub forward while posing the rest of the body, then click <strong className="text-slate-800 dark:text-[#F3C454]">Release</strong>.
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Contextual Full-Body & Hand Sculptor at Playhead */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setSculptOpen((v) => !v)}
            aria-expanded={sculptOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] min-w-0">
              {sculptOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">Body &amp; Hand Sculpt</span>
            </span>
            <span
              className={`text-[10px] font-mono tabular-nums font-bold shrink-0 ${
                hasUnsavedDraft
                  ? 'text-amber-700 dark:text-[#F3C454]'
                  : 'text-slate-600 dark:text-[#9CB0A3]'
              }`}
            >
              {hasUnsavedDraft
                ? `${playheadPct}% · Unkeyed`
                : `${playheadPct}% · ${customKeys.length} ${customKeys.length === 1 ? 'key' : 'keys'}`}
            </span>
          </button>

          {sculptOpen && (() => {
            const readLimbVal = (
              sideSel: 'left' | 'right' | 'both',
              suffix: (typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number]
            ): number => {
              const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
              const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
              if (sideSel === 'both') {
                return Math.round((((displayedSculpt[leadKey] ?? 0) + (displayedSculpt[trailKey] ?? 0)) * 0.5) * 10) / 10;
              }
              const isLead = sideSel === params.leadSide;
              return displayedSculpt[isLead ? leadKey : trailKey] ?? 0;
            };

            const writeLimbVal = (
              sideSel: 'left' | 'right' | 'both',
              suffix: (typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number],
              val: number
            ) => {
              const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
              const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
              if (sideSel === 'both') {
                handleSculptPatch({ [leadKey]: val, [trailKey]: val });
              } else {
                const isLead = sideSel === params.leadSide;
                handleSculptPatch({ [isLead ? leadKey : trailKey]: val });
              }
            };

            const resetLimbFields = (
              sideSel: 'left' | 'right' | 'both',
              suffixes: readonly ((typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number])[]
            ) => {
              const patch: Partial<ActionPoseSculptDelta> = {};
              for (const suffix of suffixes) {
                const leadKey = `lead${suffix}` as keyof ActionPoseSculptDelta;
                const trailKey = `trail${suffix}` as keyof ActionPoseSculptDelta;
                if (sideSel === 'both') {
                  patch[leadKey] = 0;
                  patch[trailKey] = 0;
                } else {
                  const isLead = sideSel === params.leadSide;
                  patch[isLead ? leadKey : trailKey] = 0;
                }
              }
              handleSculptPatch(patch);
            };

            const mirrorLimbFields = (
              fromSide: 'left' | 'right',
              suffixes: readonly ((typeof ARM_SCULPT_FIELDS)[number] | (typeof LEG_SCULPT_FIELDS)[number])[]
            ) => {
              const fromIsLead = fromSide === params.leadSide;
              const patch: Partial<ActionPoseSculptDelta> = {};
              for (const suffix of suffixes) {
                const srcKey = `${fromIsLead ? 'lead' : 'trail'}${suffix}` as keyof ActionPoseSculptDelta;
                const dstKey = `${fromIsLead ? 'trail' : 'lead'}${suffix}` as keyof ActionPoseSculptDelta;
                patch[dstKey] = displayedSculpt[srcKey] ?? 0;
              }
              handleSculptPatch(patch);
            };

            const activeHandCur =
              handSide === 'left'
                ? displayedHandPoses.left
                : handSide === 'right'
                ? displayedHandPoses.right
                : displayedHandPoses[params.leadSide];
            const cascadeVal = Math.max(
              -0.4,
              Math.min(0.5, (activeHandCur.pinkyBend ?? 0.2) - (activeHandCur.indexBend ?? 0.2))
            );
            const handScopeSummary = draftHandPoses
              ? `Unkeyed hand edit at ${playheadPct}%`
              : activeKeyAtPlayhead?.handPoses?.left || activeKeyAtPlayhead?.handPoses?.right
              ? `Hand keyframed at ${playheadPct}%`
              : hasHandKeyframes
              ? 'Interpolating hand keyframes'
              : params.handPoses?.left || params.handPoses?.right
              ? 'Custom whole-action hands'
              : activeActionId === 'throwObject'
              ? 'Auto throw grip → open release'
              : 'Preset default hands';

            return (
              <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-2">
                {/* Contextual 5-Region Body Bar */}
                <div
                  role="tablist"
                  aria-label="Body and hand sculpt regions"
                  className="grid grid-cols-5 gap-0.5 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#0A140E] border border-[#365B43]/80 p-0.5"
                >
                  {SCULPT_REGIONS.map((reg) => {
                    const active = sculptRegion === reg.id;
                    const edited = regionHasEdits[reg.id];
                    return (
                      <button
                        key={reg.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setSculptRegion(reg.id);
                          if (reg.id !== 'hands' && focusHandCamera) {
                            setFocusHandCamera(false);
                          }
                        }}
                        className={`relative px-1 py-1 rounded-md text-[9.5px] font-black whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1 ${
                          active
                            ? 'bg-[#F3C454] text-[#0D1A12] shadow-sm'
                            : 'text-slate-700 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4]'
                        }`}
                      >
                        <span>{reg.label}</span>
                        {edited && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              active ? 'bg-[#0E2417]' : 'bg-emerald-500 dark:bg-[#4ADE80]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* REGION 1: HANDS (Full Wrist, Grip, Pinch, Splay, 5 Fingers, Presets & Cascade) */}
                {sculptRegion === 'hands' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5 px-1 text-[9.5px]">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-[#9CB0A3] truncate">
                        <Hand size={10} className="shrink-0 text-amber-800 dark:text-[#F3C454]" />
                        <span className="truncate">{handScopeSummary}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setStageActive(true);
                            setFocusHandCamera((v) => !v);
                          }}
                          aria-pressed={focusHandCamera}
                          title={
                            focusHandCamera
                              ? 'Exit close-up hand camera and return to 3/4 view'
                              : `Focus camera close-up on ${handSide === 'both' ? 'both hands' : `${handSide} hand`}`
                          }
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                            focusHandCamera
                              ? 'bg-[#F3C454] text-[#0E2417] border-[#0E2417]/40 shadow-sm'
                              : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/80 hover:border-[#F3C454] text-slate-700 dark:text-[#DCE8DC]'
                          }`}
                        >
                          <Focus size={9.5} className="shrink-0" />
                          <span>{focusHandCamera ? 'Focused' : 'Focus'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyHandsToWholeAction}
                          title="Hold the current left & right hand pose across the entire action clip"
                          className="px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/80 hover:border-[#F3C454] text-[9px] font-extrabold text-slate-700 dark:text-[#DCE8DC] whitespace-nowrap"
                        >
                          Hold All
                        </button>
                        {hasCustomHandPoses && (
                          <button
                            type="button"
                            onClick={handleResetAllHandsToPreset}
                            title="Revert both hands back to preset automatic hand animation"
                            className="px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 hover:border-rose-400 text-[9px] font-extrabold text-rose-700 dark:text-rose-300 whitespace-nowrap"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                    </div>

                    <StoryHandGripControllerCard
                      left={displayedHandPoses.left}
                      right={displayedHandPoses.right}
                      activeSide={handSide}
                      onChangeActiveSide={setHandSide}
                      onUpdateSide={handleUpdateHandSide}
                      onCopyToOpposite={handleCopyHandToOpposite}
                      onResetSide={handleResetHandSide}
                      subtitle={
                        handSide === params.leadSide
                          ? `Lead (${params.leadSide === 'left' ? 'L' : 'R'})`
                          : handSide === 'both'
                          ? 'Synced L+R'
                          : 'Off-hand'
                      }
                    />

                    {/* Quick Hand Shapes + Natural Finger Cascade / Taper */}
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/65 dark:bg-[#15251B]/90 border border-[#365B43]/80 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
                        <span>Hand Shapes</span>
                        <span className="font-mono normal-case tracking-normal opacity-80">
                          {handSide === 'both' ? 'Both' : handSide === 'left' ? 'Left' : 'Right'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {STORY_HAND_GESTURE_PRESETS.map((gp) => {
                          const isMatch = activeHandCur.preset === gp.id;
                          return (
                            <button
                              key={gp.id}
                              type="button"
                              onClick={() => handleUpdateHandSide(handSide, { ...gp.pose })}
                              title={gp.description}
                              className={`px-1 py-1 rounded-md text-[9.5px] font-extrabold truncate border transition-colors ${
                                isMatch
                                  ? 'bg-[#F3C454] text-[#0E2417] border-[#0E2417]/40'
                                  : 'bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-[#365B43]/70 text-slate-800 dark:text-[#DCE8DC] hover:border-[#F3C454]'
                              }`}
                            >
                              {gp.shortLabel}
                            </button>
                          );
                        })}
                        {ACTION_EXTRA_HAND_SHAPES.map((extra) => (
                          <button
                            key={extra.id}
                            type="button"
                            onClick={() => handleUpdateHandSide(handSide, { ...extra.pose })}
                            className="px-1 py-1 rounded-md text-[9.5px] font-extrabold truncate border bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-[#365B43]/70 text-slate-800 dark:text-[#DCE8DC] hover:border-[#F3C454] transition-colors"
                          >
                            {extra.label}
                          </button>
                        ))}
                      </div>

                      {/* Finger Cascade / Natural Taper */}
                      <div className="pt-1.5 border-t border-[#365B43]/40 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span>Finger Cascade (Index → Pinky)</span>
                          <div className="flex items-center gap-1">
                            <span className="font-mono tabular-nums text-[9.5px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                              {cascadeVal > 0 ? `+${Math.round(cascadeVal * 100)}` : Math.round(cascadeVal * 100)}%
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const avg =
                                  ((activeHandCur.indexBend ?? 0.2) +
                                    (activeHandCur.middleBend ?? 0.2) +
                                    (activeHandCur.ringBend ?? 0.2) +
                                    (activeHandCur.pinkyBend ?? 0.2)) *
                                  0.25;
                                handleUpdateHandSide(handSide, {
                                  indexBend: avg,
                                  middleBend: avg,
                                  ringBend: avg,
                                  pinkyBend: avg,
                                  preset: undefined,
                                });
                              }}
                              className="px-1 rounded text-[8.5px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
                            >
                              0
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={-0.4}
                          max={0.5}
                          step={0.01}
                          value={cascadeVal}
                          onChange={(e) => {
                            const c = Number(e.target.value);
                            const base = activeHandCur.fingerBend ?? 0.2;
                            const clampF = (v: number) => Math.max(-0.5, Math.min(1, Math.round(v * 100) / 100));
                            handleUpdateHandSide(handSide, {
                              indexBend: clampF(base - c * 0.35),
                              middleBend: clampF(base - c * 0.05),
                              ringBend: clampF(base + c * 0.3),
                              pinkyBend: clampF(base + c * 0.65),
                              preset: undefined,
                            });
                          }}
                          className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* REGION 2: ARMS (Shoulders/Clavicles, Upper Arms, Elbows/Forearms, Keyed Wrists) */}
                {sculptRegion === 'arms' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-1">
                      {(['left', 'right', 'both'] as const).map((opt) => {
                        const active = armSide === opt;
                        const isLead = opt === params.leadSide;
                        const label =
                          opt === 'left'
                            ? `Left${isLead ? ' · Lead' : ''}`
                            : opt === 'right'
                            ? `Right${isLead ? ' · Lead' : ''}`
                            : 'Both Arms';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setArmSide(opt)}
                            className={`py-1 px-1.5 rounded-lg text-[9.5px] font-extrabold whitespace-nowrap transition-colors ${EMBOSSED_TAB_BASE} ${
                              active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Upper Arm & Shoulder */}
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Upper Arm &amp; Shoulder</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetLimbFields(armSide, [
                              'ArmLift',
                              'ArmSpread',
                              'ArmTwist',
                              'ShoulderShrug',
                              'ShoulderFwdBack',
                              'ShoulderTilt',
                            ])
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Arm Lift (Fwd / Up)"
                        value={readLimbVal(armSide, 'ArmLift')}
                        min={-110}
                        max={120}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ArmLift', v)}
                      />
                      <SliderNumericPair
                        label="Arm Spread (Out / In)"
                        value={readLimbVal(armSide, 'ArmSpread')}
                        min={-60}
                        max={110}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ArmSpread', v)}
                      />
                      <SliderNumericPair
                        label="Arm Twist"
                        value={readLimbVal(armSide, 'ArmTwist')}
                        min={-90}
                        max={90}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ArmTwist', v)}
                      />
                      <SliderNumericPair
                        label="Shoulder Shrug"
                        value={readLimbVal(armSide, 'ShoulderShrug')}
                        min={-30}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ShoulderShrug', v)}
                      />
                      <SliderNumericPair
                        label="Shoulder Fwd / Back"
                        value={readLimbVal(armSide, 'ShoulderFwdBack')}
                        min={-35}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ShoulderFwdBack', v)}
                      />
                      <SliderNumericPair
                        label="Shoulder Tilt"
                        value={readLimbVal(armSide, 'ShoulderTilt')}
                        min={-25}
                        max={25}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ShoulderTilt', v)}
                      />
                    </div>

                    {/* Elbow & Forearm */}
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Elbow &amp; Forearm</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetLimbFields(armSide, ['ElbowBend', 'ForearmTwist', 'ForearmFlare'])
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Elbow Bend"
                        value={readLimbVal(armSide, 'ElbowBend')}
                        min={-40}
                        max={130}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ElbowBend', v)}
                      />
                      <SliderNumericPair
                        label="Forearm Twist (Palm)"
                        value={readLimbVal(armSide, 'ForearmTwist')}
                        min={-110}
                        max={110}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ForearmTwist', v)}
                      />
                      <SliderNumericPair
                        label="Forearm Flare"
                        value={readLimbVal(armSide, 'ForearmFlare')}
                        min={-65}
                        max={65}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'ForearmFlare', v)}
                      />
                    </div>

                    {/* Wrist Offset */}
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Wrist Offset</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetLimbFields(armSide, ['WristBend', 'WristTwist', 'WristTilt'])
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Wrist Bend"
                        value={readLimbVal(armSide, 'WristBend')}
                        min={-90}
                        max={90}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'WristBend', v)}
                      />
                      <SliderNumericPair
                        label="Wrist Twist"
                        value={readLimbVal(armSide, 'WristTwist')}
                        min={-110}
                        max={110}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'WristTwist', v)}
                      />
                      <SliderNumericPair
                        label="Wrist Side Tilt"
                        value={readLimbVal(armSide, 'WristTilt')}
                        min={-60}
                        max={60}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(armSide, 'WristTilt', v)}
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {armSide !== 'both' && (
                        <button
                          type="button"
                          onClick={() => mirrorLimbFields(armSide, ARM_SCULPT_FIELDS)}
                          className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                        >
                          <FlipHorizontal2 size={10} />
                          <span>Mirror → {armSide === 'left' ? 'Right' : 'Left'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => resetLimbFields(armSide, ARM_SCULPT_FIELDS)}
                        className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        <RotateCcw size={10} />
                        <span>Reset {armSide === 'both' ? 'Arms' : 'Arm'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* REGION 3: HEAD & NECK */}
                {sculptRegion === 'head' && (
                  <div className="space-y-2">
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Head</span>
                        <button
                          type="button"
                          onClick={() => handleSculptPatch({ headPitch: 0, headYaw: 0, headRoll: 0 })}
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Head Nod (Pitch)"
                        value={displayedSculpt.headPitch ?? 0}
                        min={-55}
                        max={55}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('headPitch', v)}
                      />
                      <SliderNumericPair
                        label="Head Turn (Yaw)"
                        value={displayedSculpt.headYaw ?? 0}
                        min={-80}
                        max={80}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('headYaw', v)}
                      />
                      <SliderNumericPair
                        label="Head Side Tilt"
                        value={displayedSculpt.headRoll ?? 0}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('headRoll', v)}
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Neck</span>
                        <button
                          type="button"
                          onClick={() => handleSculptPatch({ neckPitch: 0, neckYaw: 0, neckRoll: 0 })}
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Neck Pitch"
                        value={displayedSculpt.neckPitch ?? 0}
                        min={-35}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('neckPitch', v)}
                      />
                      <SliderNumericPair
                        label="Neck Turn"
                        value={displayedSculpt.neckYaw ?? 0}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('neckYaw', v)}
                      />
                      <SliderNumericPair
                        label="Neck Side Tilt"
                        value={displayedSculpt.neckRoll ?? 0}
                        min={-30}
                        max={30}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('neckRoll', v)}
                      />
                    </div>
                  </div>
                )}

                {/* REGION 4: TORSO & HIPS */}
                {sculptRegion === 'torso' && (
                  <div className="space-y-2">
                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Hips &amp; Root</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSculptPatch({
                              hipsY: 0,
                              rootZ: 0,
                              bodyYaw: 0,
                              hipsPitch: 0,
                              hipsRoll: 0,
                            })
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Hips Height (Y)"
                        value={displayedSculpt.hipsY ?? 0}
                        min={-0.6}
                        max={0.8}
                        step={0.01}
                        unit="m"
                        onChange={(v) => handleSculptChange('hipsY', v)}
                      />
                      <SliderNumericPair
                        label="Forward / Back (Z)"
                        value={displayedSculpt.rootZ ?? 0}
                        min={-0.8}
                        max={0.8}
                        step={0.01}
                        unit="m"
                        onChange={(v) => handleSculptChange('rootZ', v)}
                      />
                      <SliderNumericPair
                        label="Body Yaw"
                        value={displayedSculpt.bodyYaw ?? 0}
                        min={-180}
                        max={180}
                        step={2}
                        unit="°"
                        onChange={(v) => handleSculptChange('bodyYaw', v)}
                      />
                      <SliderNumericPair
                        label="Hips Tilt (Pitch)"
                        value={displayedSculpt.hipsPitch ?? 0}
                        min={-50}
                        max={50}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('hipsPitch', v)}
                      />
                      <SliderNumericPair
                        label="Hips Side Roll"
                        value={displayedSculpt.hipsRoll ?? 0}
                        min={-40}
                        max={40}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('hipsRoll', v)}
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Spine &amp; Chest</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSculptPatch({
                              torsoLean: 0,
                              torsoTwist: 0,
                              torsoSideBend: 0,
                            })
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Torso Lean"
                        value={displayedSculpt.torsoLean ?? 0}
                        min={-60}
                        max={80}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('torsoLean', v)}
                      />
                      <SliderNumericPair
                        label="Torso Twist"
                        value={displayedSculpt.torsoTwist ?? 0}
                        min={-60}
                        max={60}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('torsoTwist', v)}
                      />
                      <SliderNumericPair
                        label="Torso Side Bend"
                        value={displayedSculpt.torsoSideBend ?? 0}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => handleSculptChange('torsoSideBend', v)}
                      />
                    </div>
                  </div>
                )}

                {/* REGION 5: LEGS & FEET */}
                {sculptRegion === 'legs' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-1">
                      {(['left', 'right', 'both'] as const).map((opt) => {
                        const active = legSide === opt;
                        const isLead = opt === params.leadSide;
                        const label =
                          opt === 'left'
                            ? `Left${isLead ? ' · Lead' : ''}`
                            : opt === 'right'
                            ? `Right${isLead ? ' · Lead' : ''}`
                            : 'Both Legs';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setLegSide(opt)}
                            className={`py-1 px-1.5 rounded-lg text-[9.5px] font-extrabold whitespace-nowrap transition-colors ${EMBOSSED_TAB_BASE} ${
                              active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Thigh &amp; Knee</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetLimbFields(legSide, [
                              'ThighLift',
                              'ThighSpread',
                              'ThighTwist',
                              'KneeBend',
                            ])
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Thigh Lift"
                        value={readLimbVal(legSide, 'ThighLift')}
                        min={-60}
                        max={95}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'ThighLift', v)}
                      />
                      <SliderNumericPair
                        label="Thigh Spread"
                        value={readLimbVal(legSide, 'ThighSpread')}
                        min={-40}
                        max={75}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'ThighSpread', v)}
                      />
                      <SliderNumericPair
                        label="Thigh Twist"
                        value={readLimbVal(legSide, 'ThighTwist')}
                        min={-55}
                        max={55}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'ThighTwist', v)}
                      />
                      <SliderNumericPair
                        label="Knee Bend"
                        value={readLimbVal(legSide, 'KneeBend')}
                        min={-60}
                        max={110}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'KneeBend', v)}
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 space-y-2">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]">
                        <span>Foot &amp; Ankle</span>
                        <button
                          type="button"
                          onClick={() =>
                            resetLimbFields(legSide, ['FootAngle', 'FootTurn', 'FootRoll'])
                          }
                          className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        >
                          0°
                        </button>
                      </div>
                      <SliderNumericPair
                        label="Foot Pitch (Toes)"
                        value={readLimbVal(legSide, 'FootAngle')}
                        min={-50}
                        max={50}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'FootAngle', v)}
                      />
                      <SliderNumericPair
                        label="Foot Turn (Yaw)"
                        value={readLimbVal(legSide, 'FootTurn')}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'FootTurn', v)}
                      />
                      <SliderNumericPair
                        label="Foot Side Roll"
                        value={readLimbVal(legSide, 'FootRoll')}
                        min={-35}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => writeLimbVal(legSide, 'FootRoll', v)}
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {legSide !== 'both' && (
                        <button
                          type="button"
                          onClick={() => mirrorLimbFields(legSide, LEG_SCULPT_FIELDS)}
                          className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                        >
                          <FlipHorizontal2 size={10} />
                          <span>Mirror → {legSide === 'left' ? 'Right' : 'Left'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => resetLimbFields(legSide, LEG_SCULPT_FIELDS)}
                        className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        <RotateCcw size={10} />
                        <span>Reset {legSide === 'both' ? 'Legs' : 'Leg'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Frame Utility Row */}
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleResetFrameSculpt}
                      disabled={!hasUnsavedDraft && !isSculptDeltaNonZero(evaluatedSculptAtPlayhead)}
                      className="px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-slate-700 dark:text-[#DCE8DC] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <RotateCcw size={10} />
                      <span>Reset Frame</span>
                    </button>
                    {customKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftDelta(null);
                          setDraftHandPoses(null);
                          setParams((prev) => ({ ...prev, customKeys: [] }));
                        }}
                        title="Remove all manual pose and hand keyframes"
                        className="px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 bg-[#E6F0E4] dark:bg-[#15251B] border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 whitespace-nowrap"
                      >
                        <Trash2 size={10} />
                        <span>Clear Keys ({customKeys.length})</span>
                      </button>
                    )}
                  </div>
                  {hasUnsavedDraft && (
                    <button
                      type="button"
                      onClick={handleKeyCurrentPose}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                    >
                      <KeyRound size={10} />
                      <span>Key {playheadPct}%</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* 3. Target & Measurements (Collapsible) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setTargetOpen((v) => !v)}
            aria-expanded={targetOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] min-w-0">
              {targetOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">Target &amp; Apex</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
              {activePresetDef.propShape === 'none'
                ? `${fit.legLengthMeters.toFixed(2)}m leg`
                : `${propHeight.toFixed(2)}m · ${fit.heightPctOfLeg}% leg`}
            </span>
          </button>

          {targetOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-slate-700 dark:text-[#DCE8DC]">Character</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-[#9CB0A3]">
                    H {fit.characterHeightMeters.toFixed(2)}m · Leg {fit.legLengthMeters.toFixed(2)}m · Hip {fit.hipHeightMeters.toFixed(2)}m
                  </span>
                </div>
                {characters.length > 1 ? (
                  <select
                    aria-label="Character to animate"
                    value={activeCharacter?.id ?? ''}
                    onChange={(e) => {
                      setSelectedCharId(e.target.value);
                      onSelectCharacter?.(e.target.value);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] font-extrabold text-slate-900 dark:text-[#F4EFE4] truncate">
                    {activeCharacter?.name ?? 'Standard Humanoid (Preview)'}
                  </div>
                )}
              </div>

              {activePresetDef.propShape !== 'none' && (
                <div className="space-y-2 pt-1.5 border-t border-[#365B43]/40">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                      Object &amp; Apex Pin
                    </span>
                    {selectedPropItem && (
                      <button
                        type="button"
                        onClick={() => setMeasureNonce((n) => n + 1)}
                        className="inline-flex items-center gap-1 text-[9.5px] font-extrabold text-emerald-900 dark:text-[#4ADE80] hover:underline whitespace-nowrap"
                        title="Re-measure object height and depth from the 3D stage"
                      >
                        <RefreshCw size={9} />
                        <span>Re-Measure</span>
                      </button>
                    )}
                  </div>

                  <select
                    aria-label="Target scene object"
                    value={selectedPropId}
                    onChange={(e) => setSelectedPropId(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
                  >
                    <option value="">Custom Test Prop (Preview Stage)</option>
                    {sceneProps.map((obj) => (
                      <option key={obj.id} value={obj.id}>
                        {obj.name}
                      </option>
                    ))}
                  </select>

                  <SliderNumericPair
                    label="Apex / Contact Height"
                    value={propHeight}
                    min={0.08}
                    max={2.2}
                    step={0.02}
                    unit="m"
                    onChange={setPropHeight}
                  />

                  <SliderNumericPair
                    label="Obstacle Depth"
                    value={propDepth}
                    min={0.14}
                    max={1.4}
                    step={0.02}
                    unit="m"
                    onChange={setPropDepth}
                  />

                  <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
                    <span
                      className={`font-semibold leading-snug ${
                        fit.status === 'optimal'
                          ? 'text-emerald-800 dark:text-[#86EFAC]'
                          : fit.status === 'tight'
                          ? 'text-amber-800 dark:text-[#F3C454]'
                          : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {fit.summary}
                    </span>
                    {fit.status !== 'optimal' && fit.recommendedActionId !== activeActionId && (
                      <button
                        type="button"
                        onClick={() => handleSelectPreset(fit.recommendedActionId)}
                        className="px-2 py-0.5 rounded-md bg-[#F3C454]/20 border border-[#F3C454]/60 text-[9.5px] font-black text-amber-900 dark:text-[#F3C454] hover:bg-[#F3C454]/30 whitespace-nowrap shrink-0"
                      >
                        Use {fit.recommendedLabel}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Macro Preset Controls (Collapsible) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setControllersOpen((v) => !v)}
            aria-expanded={controllersOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
              {controllersOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">Macro {activePresetDef.shortLabel} Curve</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
              Lift {params.clearanceLift.toFixed(2)}x
            </span>
          </button>

          {controllersOpen && (
            <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-1.5">
              {/* Sub-section A: Approach & Entry */}
              <div className="rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setEntrySubOpen((v) => !v)}
                  aria-expanded={entrySubOpen}
                  className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]"
                >
                  <span className="inline-flex items-center gap-1">
                    {entrySubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                    <span>Approach &amp; Entry</span>
                  </span>
                  <span className="font-mono tabular-nums text-[9.5px] opacity-80">
                    {params.leadSide === 'left' ? 'Left' : 'Right'} lead
                  </span>
                </button>
                {entrySubOpen && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                        Lead Foot / Hand
                      </span>
                      <div className="inline-flex rounded-lg bg-[#D1E2CE] dark:bg-[#15251B] border border-[#365B43] p-0.5">
                        {(['left', 'right'] as const).map((side) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => patchParams({ leadSide: side })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black capitalize whitespace-nowrap ${
                              params.leadSide === side
                                ? 'bg-[#F3C454] text-[#0E2417]'
                                : 'text-slate-600 dark:text-[#9CB0A3]'
                            }`}
                          >
                            {side}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activeActionId === 'pivotTurn' && (
                      <div className="space-y-1">
                        <SliderNumericPair
                          label="Turn Angle"
                          value={params.turnAngleDeg}
                          min={-180}
                          max={180}
                          step={5}
                          unit="°"
                          onChange={(v) => patchParams({ turnAngleDeg: v })}
                        />
                        <div className="grid grid-cols-4 gap-1">
                          {[-90, 90, 135, 180].map((deg) => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() => patchParams({ turnAngleDeg: deg })}
                              className={`py-0.5 rounded text-[9.5px] font-black border ${
                                Math.round(params.turnAngleDeg) === deg
                                  ? 'bg-[#F3C454] text-[#0E2417] border-[#D99B26]'
                                  : 'bg-[#D1E2CE] dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]'
                              }`}
                            >
                              {deg > 0 ? `+${deg}°` : `${deg}°`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <SliderNumericPair
                      label="Anticipation Wind-Up"
                      value={params.anticipation}
                      min={0}
                      max={1.5}
                      step={0.05}
                      unit="x"
                      onChange={(v) => patchParams({ anticipation: v })}
                    />
                  </div>
                )}
              </div>

              {/* Sub-section B: Contact & Clearance */}
              <div className="rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setContactSubOpen((v) => !v)}
                  aria-expanded={contactSubOpen}
                  className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]"
                >
                  <span className="inline-flex items-center gap-1">
                    {contactSubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                    <span>Contact &amp; Clearance</span>
                  </span>
                  <span className="font-mono tabular-nums text-[9.5px] opacity-80">
                    Lift {params.clearanceLift.toFixed(2)}x
                  </span>
                </button>
                {contactSubOpen && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 space-y-2">
                    <SliderNumericPair
                      label="Clearance / Knee Lift"
                      value={params.clearanceLift}
                      min={0.5}
                      max={1.7}
                      step={0.05}
                      unit="x"
                      onChange={(v) => patchParams({ clearanceLift: v })}
                    />
                    <SliderNumericPair
                      label="Torso Forward Lean"
                      value={params.torsoLean}
                      min={-0.6}
                      max={1.5}
                      step={0.05}
                      unit="x"
                      onChange={(v) => patchParams({ torsoLean: v })}
                    />
                    {showHandPlantSlider && (
                      <SliderNumericPair
                        label={
                          activeActionId === 'throwObject'
                            ? 'Release Elevation'
                            : 'Hand Reach / Plant Offset'
                        }
                        value={params.handPlantHeight}
                        min={-0.35}
                        max={0.45}
                        step={0.02}
                        unit="m"
                        onChange={(v) => patchParams({ handPlantHeight: v })}
                      />
                    )}
                    <SliderNumericPair
                      label="Arm Balance Spread"
                      value={params.armSpread}
                      min={0}
                      max={1.5}
                      step={0.05}
                      unit="x"
                      onChange={(v) => patchParams({ armSpread: v })}
                    />
                  </div>
                )}
              </div>

              {/* Sub-section C: Recovery & Phase Rhythm */}
              <div className="rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/65 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setRecoverySubOpen((v) => !v)}
                  aria-expanded={recoverySubOpen}
                  className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9]"
                >
                  <span className="inline-flex items-center gap-1">
                    {recoverySubOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                    <span>Recovery &amp; Phases</span>
                  </span>
                  <span className="font-mono tabular-nums text-[9.5px] opacity-80">
                    {Math.round(params.phaseEntryEnd * 100)}% / {Math.round(params.phasePeakEnd * 100)}%
                  </span>
                </button>
                {recoverySubOpen && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/40 space-y-2">
                    <SliderNumericPair
                      label="Landing / Settle Absorb"
                      value={params.landingAbsorb}
                      min={0}
                      max={1.5}
                      step={0.05}
                      unit="x"
                      onChange={(v) => patchParams({ landingAbsorb: v })}
                    />
                    <SliderNumericPair
                      label="Anticipation End"
                      value={params.phaseEntryEnd}
                      min={0.14}
                      max={0.44}
                      step={0.02}
                      onChange={(v) =>
                        patchParams({
                          phaseEntryEnd: v,
                          phasePeakEnd: Math.max(v + 0.18, params.phasePeakEnd),
                        })
                      }
                    />
                    <SliderNumericPair
                      label="Contact / Peak End"
                      value={params.phasePeakEnd}
                      min={0.38}
                      max={0.86}
                      step={0.02}
                      onChange={(v) =>
                        patchParams({
                          phasePeakEnd: Math.max(params.phaseEntryEnd + 0.18, v),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 5. Speed, Timing & Blending (Collapsible) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setTimingOpen((v) => !v)}
            aria-expanded={timingOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
              {timingOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">Speed, Timing &amp; Blending</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
              {speedLabel} · {params.durationSec.toFixed(2)}s
            </span>
          </button>

          {timingOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
              <SliderNumericPair
                label="Playback Speed"
                value={playbackSpeed}
                min={0.25}
                max={2.5}
                step={0.05}
                unit="x"
                onChange={setPlaybackSpeed}
              />
              <SliderNumericPair
                label="Action Duration"
                value={params.durationSec}
                min={0.4}
                max={3.5}
                step={0.05}
                unit="s"
                onChange={(v) => patchParams({ durationSec: v })}
              />
              <SliderNumericPair
                label="Blend In"
                value={blendIn}
                min={0}
                max={0.8}
                step={0.05}
                unit="s"
                onChange={setBlendIn}
              />
              <SliderNumericPair
                label="Blend Out"
                value={blendOut}
                min={0}
                max={0.8}
                step={0.05}
                unit="s"
                onChange={setBlendOut}
              />
              <label className="space-y-1 text-[10px] font-bold block">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Apply to Body Mask</span>
                <select
                  value={bodyMask}
                  onChange={(e) => setBodyMask(e.target.value as StoryAnimLayerMask)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                >
                  {LAYER_MASK_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setMirror((m) => !m)}
                className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <FlipHorizontal2 size={12} />
                <span>Mirror L/R {mirror ? '(On)' : ''}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pinned Primary Actions Footer */}
      <div className="shrink-0 px-2.5 py-2 border-t-2 border-[#365B43]/80 bg-[#C8DEC4]/85 dark:bg-[#0D1A12] flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleAddToChain}
          className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
        >
          {addedNotice ? <Check size={13} /> : <Plus size={13} />}
          <span>{addedNotice ?? 'Commit to Timeline'}</span>
        </button>

        {returnToPinPath && onApplyToPinPath && (
          <button
            type="button"
            onClick={handleApplyPinPath}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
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

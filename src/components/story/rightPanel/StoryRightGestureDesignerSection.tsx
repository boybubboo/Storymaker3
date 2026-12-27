import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FlipHorizontal2,
  Hand,
  KeyRound,
  Loader2,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  Scissors,
  SkipBack,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MakerStore } from '../../../store/useMakerStore';
import type {
  CustomMotionPreset,
  StoryAnimLayerMask,
  StoryHandPose,
  StoryMotionChainStep,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  convertClipToMotionPreset,
  parseMotionAssetFile,
} from '../../../three/animation/mixamoMotionImporter';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  StoryAssetSquareViewer,
  type StoryGesturePreviewConfig,
} from '../StoryAssetSquareViewer';
import {
  DEFAULT_HAND_POSE,
  STORY_HAND_GESTURE_PRESETS,
  type StoryAssetPreviewTarget,
} from '../storyHelpers';
import {
  GESTURE_SCULPT_KEYS,
  MIN_GESTURE_TRIM_SPAN,
  STORY_GESTURE_CATEGORIES,
  STORY_GESTURE_PRESETS,
  bakeGestureDesignerToCustomPreset,
  createCustomGesturePreset,
  createDefaultGestureParams,
  evaluateGestureSculptDelta,
  getEffectiveGestureDurationSec,
  getGesturePresetById,
  isBuiltInGestureId,
  isGestureSculptNonZero,
  resolveGestureTrimRange,
  type GestureDesignerKeyframe,
  type GesturePoseSculptDelta,
  type StoryGestureCategory,
  type StoryGestureDesignerParams,
  type StoryGestureId,
  type StoryGesturePresetDef,
} from '../storyGestureDesigner';
import {
  loadStoryGestureVault,
  loadStoryGestureVaultSync,
  saveStoryGestureVault,
} from '../storyGestureVault';
import {
  normalizeStoryHandGripValue,
  StoryHandGripControllerCard,
} from './StoryHandGripControllerCard';
import { SliderNumericPair } from './StoryRightShared';

const KEY_SNAP_EPS = 0.02;

function sanitizeGestureSculptDelta(delta: GesturePoseSculptDelta): GesturePoseSculptDelta {
  const clean: GesturePoseSculptDelta = {};
  for (const k of GESTURE_SCULPT_KEYS) {
    const val = delta[k];
    if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) > 0.05) {
      clean[k] = Math.round(val * 10) / 10;
    }
  }
  return clean;
}

function upsertGestureSculptKey(
  existing: GestureDesignerKeyframe[] | undefined,
  timeNorm: number,
  delta: GesturePoseSculptDelta
): GestureDesignerKeyframe[] {
  const list = [...(existing ?? [])];
  const roundedTime = Math.round(Math.max(0, Math.min(1, timeNorm)) * 1000) / 1000;
  const clean = sanitizeGestureSculptDelta(delta);
  const idx = list.findIndex((k) => Math.abs(k.time - roundedTime) <= KEY_SNAP_EPS);
  if (idx >= 0) {
    list[idx] = { ...list[idx], delta: clean };
  } else {
    list.push({
      id: `gk_${uid()}`,
      time: roundedTime,
      delta: clean,
    });
  }
  return list.sort((a, b) => a.time - b.time);
}

interface ExtraHandShapePreset {
  id: string;
  label: string;
  description: string;
  pose: Partial<StoryHandPose>;
}

const EXTRA_HAND_SHAPE_PRESETS: ExtraHandShapePreset[] = [
  {
    id: 'peace',
    label: 'Peace',
    description: 'Index & middle extended and splayed',
    pose: {
      fingerBend: 0.95,
      thumbBend: 0.85,
      indexBend: -0.05,
      middleBend: -0.05,
      ringBend: 1,
      pinkyBend: 1,
      splay: 0.38,
      wristBendDeg: 0,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'ok',
    label: 'OK',
    description: 'Thumb & index pinched, others relaxed open',
    pose: {
      fingerBend: 0.12,
      thumbBend: 0.68,
      indexBend: 0.72,
      middleBend: 0.08,
      ringBend: 0.04,
      pinkyBend: 0,
      splay: 0.22,
      wristBendDeg: 0,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'rock',
    label: 'Rock',
    description: 'Index & pinky raised, middle two curled',
    pose: {
      fingerBend: 0.95,
      thumbBend: 0.75,
      indexBend: -0.05,
      middleBend: 1,
      ringBend: 1,
      pinkyBend: -0.05,
      splay: 0.25,
      wristBendDeg: 0,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'stop',
    label: 'Stop',
    description: 'Wide open flat palm bent backward at wrist',
    pose: {
      fingerBend: -0.15,
      thumbBend: -0.1,
      indexBend: -0.15,
      middleBend: -0.15,
      ringBend: -0.15,
      pinkyBend: -0.15,
      splay: 0.32,
      wristBendDeg: -34,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'cupped',
    label: 'Cupped',
    description: 'Soft curved palm as if cradling something',
    pose: {
      fingerBend: 0.44,
      thumbBend: 0.36,
      indexBend: 0.42,
      middleBend: 0.44,
      ringBend: 0.48,
      pinkyBend: 0.52,
      splay: -0.18,
      wristBendDeg: 14,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'claw',
    label: 'Claw',
    description: 'Tense arched fingers curled wide',
    pose: {
      fingerBend: 0.66,
      thumbBend: 0.52,
      indexBend: 0.64,
      middleBend: 0.68,
      ringBend: 0.7,
      pinkyBend: 0.72,
      splay: 0.42,
      wristBendDeg: -16,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'callMe',
    label: 'Call Me',
    description: 'Thumb & pinky out, middle fingers curled',
    pose: {
      fingerBend: 0.96,
      thumbBend: -0.25,
      indexBend: 1,
      middleBend: 1,
      ringBend: 1,
      pinkyBend: -0.2,
      splay: 0.32,
      wristBendDeg: 0,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'pinch',
    label: 'Pinch',
    description: 'Thumb & index pinched together, soft trail',
    pose: {
      fingerBend: 0.35,
      thumbBend: 0.78,
      indexBend: 0.82,
      middleBend: 0.38,
      ringBend: 0.46,
      pinkyBend: 0.54,
      splay: -0.12,
      wristBendDeg: 8,
      wristTiltDeg: 0,
      preset: undefined,
    },
  },
  {
    id: 'wave',
    label: 'Wave',
    description: 'Open friendly splayed hand tilted slightly',
    pose: {
      fingerBend: 0.08,
      thumbBend: 0.04,
      indexBend: 0.05,
      middleBend: 0.08,
      ringBend: 0.12,
      pinkyBend: 0.16,
      splay: 0.28,
      wristBendDeg: -12,
      wristTiltDeg: 18,
      preset: undefined,
    },
  },
];

type ArmSculptFieldSpec = {
  rightKey: keyof GesturePoseSculptDelta;
  leftKey: keyof GesturePoseSculptDelta;
  /** Sign applied when converting display value -> right bone delta */
  rightSign: 1 | -1;
  /** Sign applied when converting display value -> left bone delta */
  leftSign: 1 | -1;
};

const ARM_SCULPT_FIELDS = {
  upperLift: { rightKey: 'rightUpperArmRx', leftKey: 'leftUpperArmRx', rightSign: -1, leftSign: -1 },
  upperTwist: { rightKey: 'rightUpperArmRy', leftKey: 'leftUpperArmRy', rightSign: 1, leftSign: -1 },
  upperSpread: { rightKey: 'rightUpperArmRz', leftKey: 'leftUpperArmRz', rightSign: -1, leftSign: 1 },
  shoulderShrug: { rightKey: 'rightShoulderRz', leftKey: 'leftShoulderRz', rightSign: -1, leftSign: 1 },
  shoulderFwdBack: { rightKey: 'rightShoulderRy', leftKey: 'leftShoulderRy', rightSign: 1, leftSign: -1 },
  shoulderTilt: { rightKey: 'rightShoulderRx', leftKey: 'leftShoulderRx', rightSign: 1, leftSign: 1 },
  elbowBend: { rightKey: 'rightLowerArmRx', leftKey: 'leftLowerArmRx', rightSign: -1, leftSign: -1 },
  forearmTwist: { rightKey: 'rightLowerArmRy', leftKey: 'leftLowerArmRy', rightSign: 1, leftSign: -1 },
  forearmFlare: { rightKey: 'rightLowerArmRz', leftKey: 'leftLowerArmRz', rightSign: -1, leftSign: 1 },
  wristBend: { rightKey: 'rightHandRx', leftKey: 'leftHandRx', rightSign: 1, leftSign: 1 },
  wristTwist: { rightKey: 'rightHandRy', leftKey: 'leftHandRy', rightSign: 1, leftSign: -1 },
  wristTilt: { rightKey: 'rightHandRz', leftKey: 'leftHandRz', rightSign: -1, leftSign: 1 },
} as const satisfies Record<string, ArmSculptFieldSpec>;

type ArmSculptFieldId = keyof typeof ARM_SCULPT_FIELDS;

const UPPER_ARM_KEYS: Array<keyof GesturePoseSculptDelta> = [
  'rightShoulderRx',
  'rightShoulderRy',
  'rightShoulderRz',
  'rightUpperArmRx',
  'rightUpperArmRy',
  'rightUpperArmRz',
  'leftShoulderRx',
  'leftShoulderRy',
  'leftShoulderRz',
  'leftUpperArmRx',
  'leftUpperArmRy',
  'leftUpperArmRz',
];

const LOWER_ARM_KEYS: Array<keyof GesturePoseSculptDelta> = [
  'rightLowerArmRx',
  'rightLowerArmRy',
  'rightLowerArmRz',
  'leftLowerArmRx',
  'leftLowerArmRy',
  'leftLowerArmRz',
];

const WRIST_SCULPT_KEYS: Array<keyof GesturePoseSculptDelta> = [
  'rightHandRx',
  'rightHandRy',
  'rightHandRz',
  'leftHandRx',
  'leftHandRy',
  'leftHandRz',
];

interface StoryRightGestureDesignerSectionProps {
  store: MakerStore;
  sceneState: StorySceneState;
  initialGestureId?: StoryGestureId;
  initialCharacterId?: string;
  previewTargetForCharacter: (char: StorySceneItem | null) => StoryAssetPreviewTarget;
  onSelectCharacter?: (characterId: string) => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onAddMotionToChain: (step: StoryMotionChainStep, targetCharId?: string) => void;
}

const MASK_OPTIONS: ReadonlyArray<{ id: StoryAnimLayerMask; label: string }> = [
  { id: 'upperBody', label: 'Upper Body' },
  { id: 'armsOnly', label: 'Arms Only' },
  { id: 'fullBody', label: 'Full Body' },
];

export const StoryRightGestureDesignerSection: React.FC<
  StoryRightGestureDesignerSectionProps
> = ({
  store,
  sceneState,
  initialGestureId,
  initialCharacterId,
  previewTargetForCharacter,
  onSelectCharacter,
  onAddAssetToScene,
  onAddMotionToChain,
}) => {
  const characters = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'character'),
    [sceneState.items]
  );

  const [selectedCharId, setSelectedCharId] = useState<string>(
    () => initialCharacterId ?? characters[0]?.id ?? ''
  );

  const initialVault = useMemo(() => loadStoryGestureVaultSync(), []);
  const [savedOverrides, setSavedOverrides] = useState<
    Partial<Record<StoryGestureId, StoryGestureDesignerParams>>
  >(() => initialVault.overrides);
  const [customPresets, setCustomPresets] = useState<StoryGesturePresetDef[]>(
    () => initialVault.customPresets
  );

  const allPresets = useMemo(
    () => [...STORY_GESTURE_PRESETS, ...customPresets],
    [customPresets]
  );

  const resolveGestureParams = useCallback(
    (
      id: StoryGestureId,
      overridesMap: Partial<Record<StoryGestureId, StoryGestureDesignerParams>> = savedOverrides,
      customList: StoryGesturePresetDef[] = customPresets
    ): StoryGestureDesignerParams => {
      const saved = overridesMap[id];
      if (saved) {
        return {
          ...saved,
          gestureId: id,
          handPoses: saved.handPoses
            ? {
                left: saved.handPoses.left ? { ...saved.handPoses.left } : undefined,
                right: saved.handPoses.right ? { ...saved.handPoses.right } : undefined,
              }
            : undefined,
          customKeys: saved.customKeys
            ? saved.customKeys.map((k) => ({ ...k, delta: { ...k.delta } }))
            : [],
        };
      }
      return createDefaultGestureParams(id, customList);
    },
    [savedOverrides, customPresets]
  );

  const [activeGestureId, setActiveGestureId] = useState<StoryGestureId>(
    initialGestureId ?? 'arguing'
  );
  const [params, setParams] = useState<StoryGestureDesignerParams>(() =>
    resolveGestureParams(initialGestureId ?? 'arguing', initialVault.overrides, initialVault.customPresets)
  );

  const activePresetDef = useMemo(
    () => getGesturePresetById(activeGestureId, customPresets),
    [activeGestureId, customPresets]
  );

  const [activeCategory, setActiveCategory] = useState<StoryGestureCategory>(
    activePresetDef.category
  );

  // Mini-timeline playback state
  const [timeNorm, setTimeNorm] = useState<number>(
    () => resolveGestureTrimRange(params).start
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [loop, setLoop] = useState<boolean>(
    () => params.defaultLoop ?? activePresetDef.defaultLoop
  );
  const [mirror, setMirror] = useState<boolean>(() => params.defaultMirror ?? false);
  const [bodyMask, setBodyMask] = useState<StoryAnimLayerMask>(
    () => params.defaultBodyMask ?? activePresetDef.defaultBodyMask ?? 'upperBody'
  );
  const [autoKey, setAutoKey] = useState<boolean>(false);
  const [draftDelta, setDraftDelta] = useState<GesturePoseSculptDelta | null>(null);

  // Collapsible sections — Hand Shape & Rotation collapsed by default as requested
  const [handShapeOpen, setHandShapeOpen] = useState<boolean>(false);
  const [handSide, setHandSide] = useState<'left' | 'right' | 'both'>('right');
  const [rotationOpen, setRotationOpen] = useState<boolean>(false);
  const [rotationRegion, setRotationRegion] = useState<
    'rightArm' | 'leftArm' | 'bothArms' | 'upperBody'
  >('rightArm');

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<{
    delta: GesturePoseSculptDelta;
    sourceTimeNorm: number;
    sourceGestureName: string;
    isNeutral: boolean;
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

  // Mixamo / FBX / GLB upload state for existing gesture
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingMotion, setIsUploadingMotion] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Inline "+ New Gesture" creator drawer state
  const [newGestureOpen, setNewGestureOpen] = useState<boolean>(false);
  const [newGestureName, setNewGestureName] = useState<string>('');
  const [newGestureCategory, setNewGestureCategory] = useState<StoryGestureCategory>(
    activePresetDef.category
  );
  const [newGestureUpload, setNewGestureUpload] = useState<{
    preset: CustomMotionPreset;
    fileName: string;
  } | null>(null);
  const [isUploadingNewGesture, setIsUploadingNewGesture] = useState<boolean>(false);
  const newGestureFileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDeleteGesture, setConfirmDeleteGesture] = useState<boolean>(false);

  // Hydrate full IndexedDB gesture vault (supports large Mixamo clips without LS quota limits)
  const activeGestureIdRef = useRef<StoryGestureId>(activeGestureId);
  activeGestureIdRef.current = activeGestureId;
  useEffect(() => {
    let cancelled = false;
    void loadStoryGestureVault().then((vault) => {
      if (cancelled) return;
      setSavedOverrides(vault.overrides);
      setCustomPresets(vault.customPresets);
      const curId = activeGestureIdRef.current;
      const hydratedOverride = vault.overrides[curId];
      const hydratedCustom = vault.customPresets.find((p) => p.id === curId);
      if (hydratedOverride || hydratedCustom) {
        const nextParams = resolveGestureParams(curId, vault.overrides, vault.customPresets);
        const def = getGesturePresetById(curId, vault.customPresets);
        setParams(nextParams);
        setLoop(nextParams.defaultLoop ?? def.defaultLoop);
        setMirror(nextParams.defaultMirror ?? false);
        setBodyMask(nextParams.defaultBodyMask ?? def.defaultBodyMask);
        setTimeNorm(resolveGestureTrimRange(nextParams).start);
      }
    });
    return () => {
      cancelled = true;
    };
    // Run once on mount to hydrate IDB state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialCharacterId) setSelectedCharId(initialCharacterId);
  }, [initialCharacterId]);

  useEffect(() => {
    if (!initialGestureId) return;
    const def = getGesturePresetById(initialGestureId, customPresets);
    const nextParams = resolveGestureParams(def.id, savedOverrides, customPresets);
    setActiveGestureId(def.id);
    setActiveCategory(def.category);
    setParams(nextParams);
    setLoop(nextParams.defaultLoop ?? def.defaultLoop);
    setMirror(nextParams.defaultMirror ?? false);
    setBodyMask(nextParams.defaultBodyMask ?? def.defaultBodyMask);
    setTimeNorm(resolveGestureTrimRange(nextParams).start);
    setDraftDelta(null);
    setUploadError(null);
    setIsPlaying(true);
    // Only re-run when initialGestureId prop itself changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGestureId]);

  const activeCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharId) ?? characters[0] ?? null,
    [characters, selectedCharId]
  );

  const previewTarget = useMemo(
    () => previewTargetForCharacter(activeCharacter),
    [previewTargetForCharacter, activeCharacter]
  );

  const categoryPresets = useMemo(
    () => allPresets.filter((p) => p.category === activeCategory),
    [allPresets, activeCategory]
  );

  const handleSelectGesture = (id: StoryGestureId) => {
    const def = getGesturePresetById(id, customPresets);
    const nextParams = resolveGestureParams(def.id, savedOverrides, customPresets);
    setActiveGestureId(def.id);
    setActiveCategory(def.category);
    setParams(nextParams);
    setLoop(nextParams.defaultLoop ?? def.defaultLoop);
    setMirror(nextParams.defaultMirror ?? false);
    setBodyMask(nextParams.defaultBodyMask ?? def.defaultBodyMask);
    setTimeNorm(resolveGestureTrimRange(nextParams).start);
    setDraftDelta(null);
    setUploadError(null);
    setConfirmDeleteGesture(false);
    setIsPlaying(true);
  };

  const handleSelectCategory = (cat: StoryGestureCategory) => {
    setActiveCategory(cat);
    if (activePresetDef.category !== cat) {
      const first = allPresets.find((p) => p.category === cat);
      if (first) handleSelectGesture(first.id);
    }
  };

  const effectiveDelta: GesturePoseSculptDelta = useMemo(
    () => draftDelta ?? evaluateGestureSculptDelta(params.customKeys, timeNorm),
    [draftDelta, params.customKeys, timeNorm]
  );

  const keyAtPlayhead = useMemo(
    () =>
      (params.customKeys ?? []).find((k) => Math.abs(k.time - timeNorm) <= KEY_SNAP_EPS) ??
      null,
    [params.customKeys, timeNorm]
  );

  const handleUpdateSculptPatch = (patch: Partial<GesturePoseSculptDelta>) => {
    setIsPlaying(false);
    const nextDelta: GesturePoseSculptDelta = {
      ...effectiveDelta,
      ...patch,
    };
    if (autoKey) {
      setDraftDelta(null);
      setParams((prev) => ({
        ...prev,
        customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, nextDelta),
      }));
    } else {
      setDraftDelta(nextDelta);
    }
  };

  const handleUpdateSculptField = (key: keyof GesturePoseSculptDelta, val: number) => {
    handleUpdateSculptPatch({ [key]: val });
  };

  const readArmSculptVal = (
    fieldId: ArmSculptFieldId,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ): number => {
    const spec = ARM_SCULPT_FIELDS[fieldId];
    const rDisp = (effectiveDelta[spec.rightKey] ?? 0) * spec.rightSign;
    const lDisp = (effectiveDelta[spec.leftKey] ?? 0) * spec.leftSign;
    if (region === 'rightArm') return Math.round(rDisp);
    if (region === 'leftArm') return Math.round(lDisp);
    return Math.round((rDisp + lDisp) * 0.5);
  };

  const writeArmSculptVal = (
    fieldId: ArmSculptFieldId,
    val: number,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ) => {
    const spec = ARM_SCULPT_FIELDS[fieldId];
    const patch: Partial<GesturePoseSculptDelta> = {};
    if (region === 'rightArm' || region === 'bothArms') {
      patch[spec.rightKey] = val * spec.rightSign;
    }
    if (region === 'leftArm' || region === 'bothArms') {
      patch[spec.leftKey] = val * spec.leftSign;
    }
    handleUpdateSculptPatch(patch);
  };

  const handleResetArmKeys = (
    keys: Array<keyof GesturePoseSculptDelta>,
    region: 'rightArm' | 'leftArm' | 'bothArms'
  ) => {
    const patch: Partial<GesturePoseSculptDelta> = {};
    for (const k of keys) {
      if (region === 'bothArms') {
        patch[k] = 0;
      } else if (region === 'rightArm' && k.startsWith('right')) {
        patch[k] = 0;
      } else if (region === 'leftArm' && k.startsWith('left')) {
        patch[k] = 0;
      }
    }
    handleUpdateSculptPatch(patch);
  };

  const handleMirrorArmToOpposite = (fromSide: 'rightArm' | 'leftArm') => {
    const patch: Partial<GesturePoseSculptDelta> = {};
    for (const spec of Object.values(ARM_SCULPT_FIELDS)) {
      if (fromSide === 'rightArm') {
        const disp = (effectiveDelta[spec.rightKey] ?? 0) * spec.rightSign;
        patch[spec.leftKey] = disp * spec.leftSign;
      } else {
        const disp = (effectiveDelta[spec.leftKey] ?? 0) * spec.leftSign;
        patch[spec.rightKey] = disp * spec.rightSign;
      }
    }
    handleUpdateSculptPatch(patch);
  };

  const handleCommitSculptKey = () => {
    setIsPlaying(false);
    setParams((prev) => ({
      ...prev,
      customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, effectiveDelta),
    }));
    setDraftDelta(null);
  };

  const handleDeleteSculptKeyAtPlayhead = () => {
    if (!keyAtPlayhead) return;
    setParams((prev) => ({
      ...prev,
      customKeys: (prev.customKeys ?? []).filter((k) => k.id !== keyAtPlayhead.id),
    }));
    setDraftDelta(null);
  };

  const handleResetSculptAtPlayhead = () => {
    setDraftDelta({});
    if (autoKey) {
      setParams((prev) => ({
        ...prev,
        customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, {}),
      }));
      setDraftDelta(null);
    }
  };

  const triggerClipboardFlash = (kind: 'copied' | 'pasted') => {
    setClipboardFlash(kind);
    if (clipboardFlashTimerRef.current !== null) {
      window.clearTimeout(clipboardFlashTimerRef.current);
    }
    clipboardFlashTimerRef.current = window.setTimeout(() => {
      setClipboardFlash(null);
      clipboardFlashTimerRef.current = null;
    }, 1100);
  };

  const handleCopySculptKey = () => {
    const cleanDelta = sanitizeGestureSculptDelta(effectiveDelta);
    setCopiedKey({
      delta: cleanDelta,
      sourceTimeNorm: timeNorm,
      sourceGestureName: activePresetDef.label,
      isNeutral: !isGestureSculptNonZero(cleanDelta),
    });
    triggerClipboardFlash('copied');
  };

  const handlePasteSculptKey = () => {
    if (!copiedKey) return;
    setIsPlaying(false);
    setParams((prev) => ({
      ...prev,
      customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, copiedKey.delta),
    }));
    setDraftDelta(null);
    triggerClipboardFlash('pasted');
  };

  const handleTimelineKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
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
    const key = e.key.toLowerCase();
    if (key === 'c') {
      const selectedText = window.getSelection?.()?.toString() ?? '';
      if (selectedText.length > 0) return;
      e.preventDefault();
      handleCopySculptKey();
    } else if (key === 'v' && copiedKey) {
      e.preventDefault();
      handlePasteSculptKey();
    }
  };

  const handleUpdateHandSide = (
    targetSide: 'left' | 'right' | 'both',
    patch: Partial<StoryHandPose>
  ) => {
    setParams((prev) => {
      const curL = prev.handPoses?.left ?? activePresetDef.defaultHands.left;
      const curR = prev.handPoses?.right ?? activePresetDef.defaultHands.right;
      const nextL =
        targetSide === 'left' || targetSide === 'both' ? { ...curL, ...patch } : curL;
      const nextR =
        targetSide === 'right' || targetSide === 'both' ? { ...curR, ...patch } : curR;
      return {
        ...prev,
        handPoses: { left: nextL, right: nextR },
        handPosesEdited: true,
      };
    });
  };

  const selectBestMovingClipIndex = (
    parsed: Awaited<ReturnType<typeof parseMotionAssetFile>>
  ): number => {
    if (parsed.clips.length <= 1) return 0;
    let bestIdx = 0;
    let bestScore = -1;
    parsed.diagnostics.forEach((diag, idx) => {
      const score = (diag.hasMotion ? 1000 : 0) + diag.duration;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const inspectPresetArmMotion = (
    preset: CustomMotionPreset
  ): { boneCount: number; maxArmSpanDeg: number; hasArmBones: boolean; warning: string | null } => {
    const boneSet = new Set<string>();
    for (const kf of preset.keyframes) {
      for (const k of Object.keys(kf.bones)) boneSet.add(k);
    }
    const armRoles = ['leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm'] as const;
    const hasArmBones = armRoles.some((r) => boneSet.has(r));
    if (!hasArmBones) {
      return {
        boneCount: boneSet.size,
        maxArmSpanDeg: 0,
        hasArmBones: false,
        warning:
          'No arm bones were detected in this clip. Try re-uploading from Mixamo with the standard humanoid rig.',
      };
    }
    let maxArmSpanDeg = 0;
    for (const role of armRoles) {
      let minX = Infinity,
        maxX = -Infinity;
      let minY = Infinity,
        maxY = -Infinity;
      let minZ = Infinity,
        maxZ = -Infinity;
      for (const kf of preset.keyframes) {
        const a = kf.bones[role];
        if (!a) continue;
        minX = Math.min(minX, a[0]);
        maxX = Math.max(maxX, a[0]);
        minY = Math.min(minY, a[1]);
        maxY = Math.max(maxY, a[1]);
        minZ = Math.min(minZ, a[2]);
        maxZ = Math.max(maxZ, a[2]);
      }
      if (Number.isFinite(minX)) {
        maxArmSpanDeg = Math.max(maxArmSpanDeg, maxX - minX, maxY - minY, maxZ - minZ);
      }
    }
    if (maxArmSpanDeg < 2) {
      return {
        boneCount: boneSet.size,
        maxArmSpanDeg,
        hasArmBones: true,
        warning:
          'This clip has almost no arm movement across its keyframes. Re-upload the animated take (not a static T-pose).',
      };
    }
    return {
      boneCount: boneSet.size,
      maxArmSpanDeg,
      hasArmBones: true,
      warning: null,
    };
  };

  const getArmMotionWarning = (preset: CustomMotionPreset): string | null =>
    inspectPresetArmMotion(preset).warning;

  const importMixamoFileToPreset = async (
    file: File,
    clipLabel: string,
    targetLoop: boolean,
    targetMask: StoryAnimLayerMask
  ): Promise<{ preset: CustomMotionPreset; warning: string | null }> => {
    const parsed = await parseMotionAssetFile(file);
    const clipIndex = selectBestMovingClipIndex(parsed);
    const converted = convertClipToMotionPreset({
      source: parsed,
      clipIndex,
      name: clipLabel,
      slot: 'talk',
      category: 'social',
      autoCategorize: false,
      targetKeyframes: 28,
      loop: targetLoop,
      fitArmRestPose: true,
      universalLibrary: true,
      clampComfortBounds: true,
      upperBodyFriendly: targetMask !== 'fullBody',
    });
    const warning = converted.warning ?? getArmMotionWarning(converted.preset);
    return { preset: converted.preset, warning };
  };

  const handleUploadMixamoForActiveGesture = async (file: File | null) => {
    if (!file) return;
    setIsUploadingMotion(true);
    setUploadError(null);
    try {
      const { preset, warning } = await importMixamoFileToPreset(
        file,
        activePresetDef.label,
        loop,
        bodyMask
      );
      if (warning) setUploadError(warning);
      const naturalDur = Math.max(0.4, Math.min(12, Math.round(preset.duration * 20) / 20));
      setParams((prev) => ({
        ...prev,
        uploadedMotion: preset,
        uploadedFileName: file.name,
        durationSec: naturalDur,
        intensity: 1,
        handPosesEdited: false,
        customKeys: [],
        trimStart: 0,
        trimEnd: 1,
      }));
      setDraftDelta(null);
      setTimeNorm(0);
      setIsPlaying(true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not import that motion file.'
      );
    } finally {
      setIsUploadingMotion(false);
      if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
    }
  };

  const handleRevertUploadToProcedural = () => {
    if (!isBuiltInGestureId(activeGestureId)) return;
    const fresh = createDefaultGestureParams(activeGestureId, customPresets);
    setParams(fresh);
    setDraftDelta(null);
    setTimeNorm(0);
    setUploadError(null);
    setIsPlaying(true);
  };

  const handleSaveOverride = () => {
    // Commit any unsaved sculpt draft first so nothing the user posed is lost
    let paramsToSave = params;
    if (draftDelta && isGestureSculptNonZero(draftDelta)) {
      paramsToSave = {
        ...params,
        customKeys: upsertGestureSculptKey(params.customKeys, timeNorm, draftDelta),
      };
      setParams(paramsToSave);
      setDraftDelta(null);
    }

    const savedEntry: StoryGestureDesignerParams = {
      ...paramsToSave,
      gestureId: activeGestureId,
      defaultLoop: loop,
      defaultMirror: mirror,
      defaultBodyMask: bodyMask,
      handPoses: paramsToSave.handPoses
        ? {
            left: paramsToSave.handPoses.left ? { ...paramsToSave.handPoses.left } : undefined,
            right: paramsToSave.handPoses.right ? { ...paramsToSave.handPoses.right } : undefined,
          }
        : undefined,
      customKeys: (paramsToSave.customKeys ?? []).map((k) => ({ ...k, delta: { ...k.delta } })),
    };

    const nextOverrides = {
      ...savedOverrides,
      [activeGestureId]: savedEntry,
    };
    setSavedOverrides(nextOverrides);
    saveStoryGestureVault({
      overrides: nextOverrides,
      customPresets,
      updatedAt: new Date().toISOString(),
    });
    setSaveNotice('Saved Default');
    window.setTimeout(() => setSaveNotice(null), 1800);
  };

  const handleResetPresetToFactory = () => {
    const nextOverrides = { ...savedOverrides };
    delete nextOverrides[activeGestureId];
    setSavedOverrides(nextOverrides);
    saveStoryGestureVault({
      overrides: nextOverrides,
      customPresets,
      updatedAt: new Date().toISOString(),
    });
    const fresh = createDefaultGestureParams(activeGestureId, customPresets);
    setParams(fresh);
    setDraftDelta(null);
    setUploadError(null);
    setLoop(activePresetDef.defaultLoop);
    setMirror(false);
    setBodyMask(activePresetDef.defaultBodyMask);
    setTimeNorm(0);
    setIsPlaying(true);
  };

  const handlePickFileForNewGesture = async (file: File | null) => {
    if (!file) return;
    setIsUploadingNewGesture(true);
    setUploadError(null);
    try {
      const cleanName = file.name
        .replace(/\.(fbx|glb|gltf)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      const { preset, warning } = await importMixamoFileToPreset(
        file,
        newGestureName.trim() || cleanName || 'Custom Gesture',
        false,
        'upperBody'
      );
      if (warning) setUploadError(warning);
      setNewGestureUpload({ preset, fileName: file.name });
      if (!newGestureName.trim() && cleanName) {
        setNewGestureName(cleanName);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not import that motion file.'
      );
    } finally {
      setIsUploadingNewGesture(false);
      if (newGestureFileInputRef.current) newGestureFileInputRef.current.value = '';
    }
  };

  const handleCreateNewGesture = () => {
    const label = newGestureName.trim() || 'Custom Gesture';
    const created = createCustomGesturePreset({
      label,
      category: newGestureCategory,
      uploadedMotion: newGestureUpload?.preset,
      uploadedFileName: newGestureUpload?.fileName,
      loop: false,
      bodyMask: 'upperBody',
    });
    const nextCustomPresets = [...customPresets, created];
    setCustomPresets(nextCustomPresets);
    saveStoryGestureVault({
      overrides: savedOverrides,
      customPresets: nextCustomPresets,
      updatedAt: new Date().toISOString(),
    });

    const freshParams = createDefaultGestureParams(created.id, nextCustomPresets);
    setActiveCategory(created.category);
    setActiveGestureId(created.id);
    setParams(freshParams);
    setLoop(created.defaultLoop);
    setMirror(false);
    setBodyMask(created.defaultBodyMask);
    setTimeNorm(0);
    setDraftDelta(null);
    setIsPlaying(true);

    // Close and reset the inline drawer, preserving any arm-motion warning for the new clip
    const nextWarning = newGestureUpload ? getArmMotionWarning(newGestureUpload.preset) : null;
    setNewGestureOpen(false);
    setNewGestureName('');
    setNewGestureUpload(null);
    setUploadError(nextWarning);
  };

  const handleDeleteCustomGesture = () => {
    if (isBuiltInGestureId(activeGestureId)) return;
    const nextCustomPresets = customPresets.filter((p) => p.id !== activeGestureId);
    const nextOverrides = { ...savedOverrides };
    delete nextOverrides[activeGestureId];
    setCustomPresets(nextCustomPresets);
    setSavedOverrides(nextOverrides);
    saveStoryGestureVault({
      overrides: nextOverrides,
      customPresets: nextCustomPresets,
      updatedAt: new Date().toISOString(),
    });
    const fallback =
      [...STORY_GESTURE_PRESETS, ...nextCustomPresets].find(
        (p) => p.category === activeCategory
      ) ?? STORY_GESTURE_PRESETS[0];
    const nextParams = resolveGestureParams(fallback.id, nextOverrides, nextCustomPresets);
    setActiveGestureId(fallback.id);
    setActiveCategory(fallback.category);
    setParams(nextParams);
    setLoop(nextParams.defaultLoop ?? fallback.defaultLoop);
    setMirror(nextParams.defaultMirror ?? false);
    setBodyMask(nextParams.defaultBodyMask ?? fallback.defaultBodyMask);
    setTimeNorm(resolveGestureTrimRange(nextParams).start);
    setDraftDelta(null);
    setConfirmDeleteGesture(false);
    setIsPlaying(true);
  };

  const handleCommitToTimeline = () => {
    // Commit any unsaved sculpt draft first
    let finalParams = params;
    if (draftDelta && isGestureSculptNonZero(draftDelta)) {
      finalParams = {
        ...params,
        customKeys: upsertGestureSculptKey(params.customKeys, timeNorm, draftDelta),
      };
      setParams(finalParams);
      setDraftDelta(null);
    }

    const bakedId = `story_gesture_${activeGestureId}_${uid()}`;
    const baked = bakeGestureDesignerToCustomPreset({
      id: bakedId,
      name: activePresetDef.label,
      params: finalParams,
      loop,
      mirror,
      bodyMask,
      customPresets,
    });
    store.updateProject(`save gesture "${baked.name}"`, (proj) => ({
      ...proj,
      customMotionLibrary: [...(proj.customMotionLibrary ?? []), baked],
    }));

    const sceneDur = Math.max(1, sceneState.duration);
    const durationNorm = Math.max(0.06, Math.min(0.85, baked.duration / sceneDur));

    const step: StoryMotionChainStep = {
      id: `mstep_${uid()}`,
      presetId: baked.id,
      label: activePresetDef.label,
      slot: 'talk',
      speed: 1,
      mirror: false, // Mirror already baked cleanly into bones & handPoses
      blendIn: 0.16,
      blendOut: 0.2,
      loop,
      durationNorm,
      sourceDurationSec: baked.duration,
      bodyMask,
      mixControl: {
        handPoses:
          finalParams.handPoses && (!finalParams.uploadedMotion || finalParams.handPosesEdited)
            ? {
                left: finalParams.handPoses.left,
                right: finalParams.handPoses.right,
              }
            : undefined,
      },
    };
    onAddMotionToChain(step, activeCharacter?.id);
    setAddedNotice(`Added ${activePresetDef.label}`);
    window.setTimeout(() => setAddedNotice(null), 1800);
  };

  const gesturePreviewConfig = useMemo<StoryGesturePreviewConfig>(
    () => ({
      gesture: params,
      mirror,
      timeNorm,
      isPlaying,
      loop,
      speed: 1,
      draftSculptDelta: draftDelta,
      onTimeChange: (u) => setTimeNorm(u),
      onPlayStateChange: (playing) => setIsPlaying(playing),
    }),
    [params, mirror, timeNorm, isPlaying, loop, draftDelta]
  );

  const lHandVal = normalizeStoryHandGripValue(
    params.handPoses?.left ?? activePresetDef.defaultHands.left
  );
  const rHandVal = normalizeStoryHandGripValue(
    params.handPoses?.right ?? activePresetDef.defaultHands.right
  );
  const currentHandForPresets = handSide === 'left' ? lHandVal : rHandVal;
  const hasUnsavedDraft = Boolean(draftDelta && isGestureSculptNonZero(draftDelta));
  const sculptKeyCount = params.customKeys?.length ?? 0;
  const isBuiltIn = isBuiltInGestureId(activeGestureId);
  const hasUploadedMotion = Boolean(params.uploadedMotion);
  const uploadedMotionInfo = useMemo(
    () => (params.uploadedMotion ? inspectPresetArmMotion(params.uploadedMotion) : null),
    [params.uploadedMotion]
  );
  const displayedUploadWarning = uploadError ?? uploadedMotionInfo?.warning ?? null;
  const trimRange = useMemo(() => resolveGestureTrimRange(params), [params]);
  const effectiveDurationSec = useMemo(
    () => getEffectiveGestureDurationSec(params),
    [params]
  );
  const hasCustomOverride = Boolean(
    savedOverrides[activeGestureId] ||
      (isBuiltIn && hasUploadedMotion) ||
      trimRange.isTrimmed ||
      sculptKeyCount > 0 ||
      hasUnsavedDraft ||
      params.handPosesEdited
  );
  const maxDurationSec = Math.min(
    12,
    Math.max(4.0, Math.ceil(Math.max(params.durationSec, params.uploadedMotion?.duration ?? 4) * 2) / 2)
  );
  const currentTimeSec = timeNorm * params.durationSec;

  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const trimDragRef = useRef<'in' | 'out' | null>(null);

  const pointerEventToNorm = useCallback((clientX: number): number => {
    const el = scrubTrackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1) return 0;
    const raw = (clientX - rect.left) / rect.width;
    return Math.round(Math.max(0, Math.min(1, raw)) * 200) / 200;
  }, []);

  const updateTrimEdge = useCallback(
    (edge: 'in' | 'out', nextNorm: number) => {
      setIsPlaying(false);
      setDraftDelta(null);
      setParams((prev) => {
        const cur = resolveGestureTrimRange(prev);
        if (edge === 'in') {
          const clampedStart = Math.max(
            0,
            Math.min(cur.end - MIN_GESTURE_TRIM_SPAN, nextNorm)
          );
          setTimeNorm(clampedStart);
          return { ...prev, trimStart: clampedStart, trimEnd: cur.end };
        }
        const clampedEnd = Math.min(
          1,
          Math.max(cur.start + MIN_GESTURE_TRIM_SPAN, nextNorm)
        );
        setTimeNorm(clampedEnd);
        return { ...prev, trimStart: cur.start, trimEnd: clampedEnd };
      });
    },
    []
  );

  const handleSetTrimAtPlayhead = (edge: 'in' | 'out') => {
    updateTrimEdge(edge, timeNorm);
  };

  const handleResetTrim = () => {
    setParams((prev) => ({ ...prev, trimStart: 0, trimEnd: 1 }));
  };

  const stepFrame = (dir: -1 | 1) => {
    setIsPlaying(false);
    setDraftDelta(null);
    const step = 1 / Math.max(15, Math.round(params.durationSec * 30));
    setTimeNorm((prev) => Math.max(0, Math.min(1, Number((prev + dir * step).toFixed(4)))));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Pinned Top Viewfinder + Slim 2-Row Mini-Timeline */}
      <div className="shrink-0 px-3 pt-2.5 pb-2 border-b border-[#365B43]/70 bg-[#C8DEC4]/60 dark:bg-[#0D1A12]/90 space-y-1.5">
        <StoryAssetSquareViewer
          asset={previewTarget}
          project={store.currentProject}
          currentLevel={store.currentLevel}
          customAssets={store.customAssets}
          onAddAssetToScene={onAddAssetToScene}
          hideInlineControls
          hideHeader
          viewportClassName="aspect-[4/3] max-h-[205px]"
          showCameraAngleButtons
          showSlowMoControls
          defaultCameraAngle="front"
          gesturePreview={gesturePreviewConfig}
        />

        {/* Slim 2-Row Mini-Timeline */}
        <div
          tabIndex={-1}
          onKeyDown={handleTimelineKeyDown}
          className="rounded-lg bg-[#D1E2CE]/90 dark:bg-[#0F1C14] border border-[#365B43] px-2 py-1.5 space-y-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F3C454]/60"
        >
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (
                  !isPlaying &&
                  (timeNorm >= trimRange.end - 0.008 || timeNorm < trimRange.start - 0.008)
                ) {
                  setTimeNorm(trimRange.start);
                }
                setDraftDelta(null);
                setIsPlaying((p) => !p);
              }}
              title={isPlaying ? 'Pause gesture preview' : 'Play gesture preview'}
              className={`p-1 rounded-md transition-colors shrink-0 mr-0.5 ${
                isPlaying
                  ? 'bg-[#F3C454] text-[#0E2417]'
                  : 'bg-[#2E7D4F] text-white hover:bg-[#35915B]'
              }`}
            >
              {isPlaying ? <Pause size={10} /> : <Play size={10} />}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setDraftDelta(null);
                setTimeNorm(trimRange.start);
              }}
              title={trimRange.isTrimmed ? 'Jump to trim In' : 'Jump to start'}
              className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/25 shrink-0"
            >
              <SkipBack size={10.5} />
            </button>
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              title={loop ? 'Loop On' : 'Loop Off (play once)'}
              className={`p-0.5 rounded shrink-0 transition-colors ${
                loop
                  ? 'text-[#D99B26] dark:text-[#F3C454] bg-[#F3C454]/15'
                  : 'text-slate-600 dark:text-[#9CB0A3] hover:text-white'
              }`}
            >
              <Repeat size={10.5} />
            </button>
            <button
              type="button"
              onClick={() => stepFrame(-1)}
              title="Step back 1 frame"
              className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/25 shrink-0"
            >
              <ChevronLeft size={11} />
            </button>
            <button
              type="button"
              onClick={() => stepFrame(1)}
              title="Step forward 1 frame"
              className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/25 shrink-0"
            >
              <ChevronRight size={11} />
            </button>

            <span className="h-3 w-px bg-[#365B43]/60 mx-1 shrink-0" />

            <button
              type="button"
              onClick={handleCommitSculptKey}
              title="Key current arm/body sculpt pose at playhead"
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-black inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors ${
                hasUnsavedDraft
                  ? 'bg-[#F3C454] text-[#0E2417]'
                  : keyAtPlayhead
                  ? 'bg-[#2BB673]/25 text-emerald-900 dark:text-[#86EFAC] border border-[#2BB673]/50'
                  : 'text-slate-700 dark:text-[#DCE8DC] hover:bg-[#365B43]/30'
              }`}
            >
              <KeyRound size={9.5} />
              <span>Key</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoKey((a) => !a)}
              title="Automatically key sculpt slider edits at the playhead"
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                autoKey
                  ? 'bg-[#F3C454]/20 text-amber-900 dark:text-[#F3C454] border border-[#F3C454]/50'
                  : 'text-slate-600 dark:text-[#9CB0A3] hover:text-white'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              onClick={handleCopySculptKey}
              title={
                !isGestureSculptNonZero(effectiveDelta)
                  ? 'Copy neutral pose at playhead (Ctrl/Cmd+C)'
                  : keyAtPlayhead
                  ? 'Copy key pose at playhead (Ctrl/Cmd+C)'
                  : 'Copy pose at playhead (Ctrl/Cmd+C)'
              }
              aria-label="Copy pose at playhead"
              className={`p-0.5 rounded shrink-0 transition-colors ${
                clipboardFlash === 'copied'
                  ? 'text-[#2E7D4F] dark:text-[#4ADE80] bg-[#2BB673]/20'
                  : 'text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/25'
              }`}
            >
              {clipboardFlash === 'copied' ? <Check size={10.5} /> : <Copy size={10.5} />}
            </button>
            {copiedKey && (
              <button
                type="button"
                onClick={handlePasteSculptKey}
                title={`Paste ${copiedKey.isNeutral ? 'neutral ' : ''}pose from ${Math.round(
                  copiedKey.sourceTimeNorm * 100
                )}%${
                  copiedKey.sourceGestureName !== activePresetDef.label
                    ? ` (${copiedKey.sourceGestureName})`
                    : ''
                } (Ctrl/Cmd+V)`}
                aria-label="Paste copied pose at playhead"
                className={`p-0.5 rounded shrink-0 border transition-colors ${
                  clipboardFlash === 'pasted'
                    ? 'bg-[#2BB673]/25 text-emerald-900 dark:text-[#4ADE80] border-[#2BB673]/50'
                    : 'bg-[#F3C454]/15 text-amber-900 dark:text-[#F3C454] border-[#F3C454]/45 hover:bg-[#F3C454]/25'
                }`}
              >
                {clipboardFlash === 'pasted' ? (
                  <Check size={10.5} />
                ) : (
                  <ClipboardPaste size={10.5} />
                )}
              </button>
            )}
            {keyAtPlayhead && (
              <button
                type="button"
                onClick={handleDeleteSculptKeyAtPlayhead}
                title="Delete sculpt keyframe at playhead"
                className="p-0.5 rounded text-rose-500 hover:bg-rose-500/15 shrink-0"
              >
                <Trash2 size={10} />
              </button>
            )}

            <span className="ml-auto text-[9px] font-mono tabular-nums font-bold text-slate-700 dark:text-[#9CB0A3] whitespace-nowrap shrink-0 pl-1">
              {currentTimeSec.toFixed(2)}s · {Math.round(timeNorm * 100)}%
            </span>
          </div>

          {/* Scrub bar + keyframe diamonds + contextual In/Out trim handles */}
          <div ref={scrubTrackRef} className="relative h-4 flex items-center select-none">
            <div className="relative w-full h-1.5 rounded-full bg-[#B7CEB4] dark:bg-[#1A2E21] overflow-hidden">
              {hasUploadedMotion ? (
                <>
                  {/* Active trimmed window */}
                  <div
                    style={{
                      left: `${trimRange.start * 100}%`,
                      width: `${trimRange.span * 100}%`,
                    }}
                    className="absolute inset-y-0 bg-[#2E7D4F]/35 dark:bg-[#4ADE80]/25"
                  />
                  {/* Live playback fill within trim window */}
                  <div
                    style={{
                      left: `${trimRange.start * 100}%`,
                      width: `${Math.max(
                        0,
                        Math.min(trimRange.end, timeNorm) - trimRange.start
                      ) * 100}%`,
                    }}
                    className="absolute inset-y-0 bg-[#2E7D4F] dark:bg-[#4ADE80]"
                  />
                  {/* Muted cropped-out regions */}
                  {trimRange.start > 0.002 && (
                    <div
                      style={{ width: `${trimRange.start * 100}%` }}
                      className="absolute inset-y-0 left-0 bg-slate-900/45 dark:bg-black/55"
                    />
                  )}
                  {trimRange.end < 0.998 && (
                    <div
                      style={{ width: `${(1 - trimRange.end) * 100}%` }}
                      className="absolute inset-y-0 right-0 bg-slate-900/45 dark:bg-black/55"
                    />
                  )}
                </>
              ) : (
                <div
                  style={{ width: `${timeNorm * 100}%` }}
                  className="h-full bg-[#2E7D4F] dark:bg-[#4ADE80]"
                />
              )}
            </div>

            {/* Golden trim bracket frame when an uploaded Mixamo clip is active */}
            {hasUploadedMotion && (
              <div
                aria-hidden="true"
                style={{
                  left: `${trimRange.start * 100}%`,
                  width: `${trimRange.span * 100}%`,
                }}
                className="pointer-events-none absolute h-2.5 border-y border-[#F3C454]/75 rounded-sm z-10"
              />
            )}

            {(params.customKeys ?? []).map((kf) => (
              <button
                key={kf.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setDraftDelta(null);
                  setTimeNorm(kf.time);
                }}
                style={{ left: `calc(${kf.time * 100}% - 4px)` }}
                title={`Jump to sculpt key (${Math.round(kf.time * 100)}%)`}
                className="absolute w-2 h-2 rotate-45 bg-[#F3C454] border border-[#0E2417] z-20"
              />
            ))}

            <input
              type="range"
              aria-label="Gesture preview scrubber"
              min={0}
              max={1}
              step={0.005}
              value={timeNorm}
              onChange={(e) => {
                setIsPlaying(false);
                setDraftDelta(null);
                setTimeNorm(Number(e.target.value));
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
            />

            {/* Playhead indicator */}
            <span
              aria-hidden="true"
              style={{ left: `calc(${timeNorm * 100}% - 3px)` }}
              className="pointer-events-none absolute w-1.5 h-3.5 rounded-sm bg-[#F4EFE4] dark:bg-white border border-[#1C3B29] shadow-sm z-20"
            />

            {/* Contextual Draggable In / Out Trim Handles (uploaded clips only) */}
            {hasUploadedMotion && (
              <>
                <button
                  type="button"
                  aria-label="Trim In handle"
                  title={`Drag to crop In (${(trimRange.start * params.durationSec).toFixed(2)}s)`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    trimDragRef.current = 'in';
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (trimDragRef.current !== 'in') return;
                    e.stopPropagation();
                    updateTrimEdge('in', pointerEventToNorm(e.clientX));
                  }}
                  onPointerUp={(e) => {
                    if (trimDragRef.current === 'in') {
                      trimDragRef.current = null;
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  }}
                  onPointerCancel={() => {
                    trimDragRef.current = null;
                  }}
                  style={{ left: `calc(${trimRange.start * 100}% - 5px)` }}
                  className="absolute top-0 bottom-0 my-auto w-2.5 h-4 rounded-l bg-[#F3C454] hover:bg-[#FFD873] border border-[#0E2417] shadow cursor-ew-resize z-30 flex items-center justify-center touch-none"
                >
                  <span className="w-0.5 h-2 bg-[#0E2417]/70 rounded-full" />
                </button>
                <button
                  type="button"
                  aria-label="Trim Out handle"
                  title={`Drag to crop Out (${(trimRange.end * params.durationSec).toFixed(2)}s)`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    trimDragRef.current = 'out';
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (trimDragRef.current !== 'out') return;
                    e.stopPropagation();
                    updateTrimEdge('out', pointerEventToNorm(e.clientX));
                  }}
                  onPointerUp={(e) => {
                    if (trimDragRef.current === 'out') {
                      trimDragRef.current = null;
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  }}
                  onPointerCancel={() => {
                    trimDragRef.current = null;
                  }}
                  style={{ left: `calc(${trimRange.end * 100}% - 5px)` }}
                  className="absolute top-0 bottom-0 my-auto w-2.5 h-4 rounded-r bg-[#F3C454] hover:bg-[#FFD873] border border-[#0E2417] shadow cursor-ew-resize z-30 flex items-center justify-center touch-none"
                >
                  <span className="w-0.5 h-2 bg-[#0E2417]/70 rounded-full" />
                </button>
              </>
            )}
          </div>

          {/* Contextual 1-Row Trim Strip (only visible when an uploaded Mixamo clip is active) */}
          {hasUploadedMotion && (
            <div className="flex items-center justify-between gap-1.5 pt-0.5 border-t border-[#365B43]/35">
              <span className="inline-flex items-center gap-1 text-[9.5px] font-mono tabular-nums font-bold text-slate-700 dark:text-[#A4BFA9] truncate">
                <Scissors size={9.5} className="text-[#D99B26] dark:text-[#F3C454] shrink-0" />
                {trimRange.isTrimmed ? (
                  <span className="text-amber-900 dark:text-[#F3C454]">
                    {(trimRange.start * params.durationSec).toFixed(2)}s–
                    {(trimRange.end * params.durationSec).toFixed(2)}s ({effectiveDurationSec.toFixed(2)}s)
                  </span>
                ) : (
                  <span>Trim · Full {params.durationSec.toFixed(2)}s</span>
                )}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSetTrimAtPlayhead('in')}
                  title="Crop In to current playhead position"
                  className="px-1.5 py-0.5 rounded bg-[#E6F0E4]/85 dark:bg-[#15251B] border border-[#365B43]/80 hover:border-[#F3C454] text-[9px] font-black text-slate-800 dark:text-[#DCE8DC]"
                >
                  Set In
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTrimAtPlayhead('out')}
                  title="Crop Out to current playhead position"
                  className="px-1.5 py-0.5 rounded bg-[#E6F0E4]/85 dark:bg-[#15251B] border border-[#365B43]/80 hover:border-[#F3C454] text-[9px] font-black text-slate-800 dark:text-[#DCE8DC]"
                >
                  Set Out
                </button>
                {trimRange.isTrimmed && (
                  <button
                    type="button"
                    onClick={handleResetTrim}
                    title="Clear In/Out trim back to full uploaded clip"
                    className="px-1 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454]"
                  >
                    Full
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Middle Controls */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll px-3 py-2.5 space-y-2.5">
        {/* 1) Gesture Presets Card */}
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] inline-flex items-center gap-1.5">
              <Sparkles size={12} />
              <span>Gesture Presets</span>
            </span>
            <div className="flex items-center gap-1">
              {!isBuiltIn && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGesture((v) => !v)}
                  title="Delete this custom gesture"
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 transition-colors ${
                    confirmDeleteGesture
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50'
                      : 'text-slate-600 dark:text-[#9CB0A3] hover:text-rose-400'
                  }`}
                >
                  <Trash2 size={9} />
                  <span>Delete</span>
                </button>
              )}
              {hasCustomOverride && (
                <button
                  type="button"
                  onClick={handleResetPresetToFactory}
                  title={
                    isBuiltIn
                      ? 'Restore built-in procedural default and clear saved Mixamo / sculpt overrides'
                      : 'Reset refined sculpt keys and timing back to original uploaded clip'
                  }
                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454] inline-flex items-center gap-0.5"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveOverride}
                title="Save uploaded Mixamo clip + refined sculpt keys, hand shapes, and timing as this gesture's default"
                className="px-2 py-0.5 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[9.5px] font-extrabold inline-flex items-center gap-1 text-slate-800 dark:text-[#DCE8DC]"
              >
                {saveNotice ? <Check size={9.5} className="text-[#4ADE80]" /> : <Save size={9.5} />}
                <span>{saveNotice ?? 'Save Default'}</span>
              </button>
            </div>
          </div>

          {/* 1-Row 4-Tab Category Strip */}
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#C3D7C0]/70 dark:bg-[#0B1710] border border-[#365B43]/70">
            {STORY_GESTURE_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  title={cat.hint}
                  className={`py-1 px-1 rounded-md text-[10px] font-black whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#F3C454] text-[#0E2417]'
                      : 'text-slate-700 dark:text-[#9CB0A3] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Active Gesture Dropdown + "+ New" Trigger */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Gesture preset"
              value={activeGestureId}
              onChange={(e) => handleSelectGesture(e.target.value as StoryGestureId)}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] focus:border-[#F3C454] text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none"
            >
              {categoryPresets.map((p) => {
                const ov = savedOverrides[p.id];
                const usesMixamo = Boolean(ov?.uploadedMotion || p.uploadedMotion);
                const prefix = p.isCustom ? '★ ' : '';
                const suffix = usesMixamo
                  ? ' (Mixamo)'
                  : ov
                  ? ' (Saved)'
                  : '';
                return (
                  <option key={p.id} value={p.id}>
                    {`${prefix}${p.label}${suffix}`}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => {
                setNewGestureOpen((open) => {
                  const next = !open;
                  if (next) {
                    setNewGestureCategory(activeCategory);
                    setUploadError(null);
                  }
                  return next;
                });
              }}
              title="Add a new custom gesture and upload a Mixamo motion"
              className={`px-2 py-1.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors ${
                newGestureOpen
                  ? 'bg-[#F3C454] text-[#0E2417] border border-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-slate-800 dark:text-[#DCE8DC]'
              }`}
            >
              <Plus size={11} />
              <span>New</span>
            </button>
          </div>

          {/* Contextual Inline Delete Confirmation for Custom Gestures */}
          {!isBuiltIn && confirmDeleteGesture && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-rose-950/55 border border-rose-500/55">
              <span className="text-[10px] font-bold text-rose-100 truncate">
                Delete &ldquo;{activePresetDef.label}&rdquo;?
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleDeleteCustomGesture}
                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-[9.5px] font-black text-white"
                >
                  Delete Gesture
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGesture(false)}
                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-rose-200 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Contextual Inline "+ New Gesture" Creator Drawer */}
          {newGestureOpen && (
            <div className="p-2 rounded-lg bg-[#C3D7C0]/75 dark:bg-[#0B1710] border border-[#F3C454]/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-950 dark:text-[#F3C454]">
                  New Gesture
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewGestureOpen(false);
                    setNewGestureUpload(null);
                    setUploadError(null);
                  }}
                  aria-label="Close new gesture drawer"
                  className="text-slate-600 dark:text-[#9CB0A3] hover:text-white"
                >
                  <X size={12} />
                </button>
              </div>

              <input
                type="text"
                value={newGestureName}
                onChange={(e) => setNewGestureName(e.target.value)}
                placeholder="Gesture name (e.g. Dismissive Wave)"
                className="w-full px-2 py-1.5 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] focus:border-[#F3C454] text-[11px] font-bold text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-[#789180] focus:outline-none"
              />

              <div className="grid grid-cols-4 gap-1">
                {STORY_GESTURE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewGestureCategory(cat.id)}
                    className={`py-1 rounded text-[9.5px] font-extrabold transition-colors ${
                      newGestureCategory === cat.id
                        ? 'bg-[#2BB673] text-[#07140C]'
                        : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#9CB0A3] border border-[#365B43]/60'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <input
                ref={newGestureFileInputRef}
                type="file"
                accept=".fbx,.glb,.gltf"
                className="hidden"
                onChange={(e) => void handlePickFileForNewGesture(e.target.files?.[0] ?? null)}
              />

              <button
                type="button"
                disabled={isUploadingNewGesture}
                onClick={() => newGestureFileInputRef.current?.click()}
                className="w-full py-1.5 px-2 rounded-md border border-dashed border-[#365B43] hover:border-[#F3C454] bg-[#E6F0E4]/70 dark:bg-[#15251B]/80 text-[10.5px] font-bold text-slate-800 dark:text-[#DCE8DC] inline-flex items-center justify-center gap-1.5"
              >
                {isUploadingNewGesture ? (
                  <>
                    <Loader2 size={11} className="animate-spin text-[#F3C454]" />
                    <span>Reading Mixamo clip…</span>
                  </>
                ) : newGestureUpload ? (
                  <>
                    <Check size={11} className="text-[#4ADE80] shrink-0" />
                    <span className="truncate">
                      {newGestureUpload.fileName} ({newGestureUpload.preset.duration.toFixed(1)}s)
                    </span>
                  </>
                ) : (
                  <>
                    <Upload size={11} className="text-[#F3C454]" />
                    <span>Upload Mixamo (.fbx / .glb)</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!newGestureName.trim() && !newGestureUpload}
                  onClick={handleCreateNewGesture}
                  className={`flex-1 py-1 px-2 rounded-md text-[10px] font-black uppercase tracking-wider disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  Create Gesture
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewGestureOpen(false);
                    setNewGestureUpload(null);
                    setUploadError(null);
                  }}
                  className="px-2 py-1 rounded-md text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Contextual Mixamo Motion Source Strip */}
          <input
            ref={replaceFileInputRef}
            type="file"
            accept=".fbx,.glb,.gltf"
            className="hidden"
            onChange={(e) => void handleUploadMixamoForActiveGesture(e.target.files?.[0] ?? null)}
          />
          <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-[#C3D7C0]/60 dark:bg-[#0B1710]/90 border border-[#365B43]/60">
            <div className="min-w-0 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  hasUploadedMotion ? 'bg-[#4ADE80]' : 'bg-[#F3C454]/70'
                }`}
              />
              <span
                className="text-[10px] font-bold text-slate-700 dark:text-[#C4D6C8] truncate"
                title={
                  hasUploadedMotion
                    ? `${params.uploadedFileName ?? 'Uploaded Mixamo clip'}${
                        uploadedMotionInfo
                          ? ` · ${uploadedMotionInfo.boneCount} bones · ${Math.round(
                              uploadedMotionInfo.maxArmSpanDeg
                            )}° arm swing`
                          : ''
                      }`
                    : activePresetDef.summary
                }
              >
                {hasUploadedMotion
                  ? `Mixamo · ${params.uploadedFileName ?? 'Custom clip'}${
                      uploadedMotionInfo ? ` · ${uploadedMotionInfo.boneCount}b` : ''
                    }`
                  : 'Built-in procedural'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {hasUploadedMotion && isBuiltIn && (
                <button
                  type="button"
                  onClick={handleRevertUploadToProcedural}
                  title="Switch back to the built-in procedural motion"
                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454]"
                >
                  Built-in
                </button>
              )}
              <button
                type="button"
                disabled={isUploadingMotion}
                onClick={() => replaceFileInputRef.current?.click()}
                title="Upload a Mixamo .fbx or .glb animation to replace this gesture's motion, then sculpt & Save Default"
                className="px-2 py-0.5 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[9.5px] font-extrabold text-slate-800 dark:text-[#F3C454] inline-flex items-center gap-1 disabled:opacity-50"
              >
                {isUploadingMotion ? (
                  <Loader2 size={9.5} className="animate-spin" />
                ) : (
                  <Upload size={9.5} />
                )}
                <span>{hasUploadedMotion ? 'Replace' : 'Upload Mixamo'}</span>
              </button>
            </div>
          </div>

          {displayedUploadWarning && (
            <div className="px-2 py-1 rounded-md bg-red-950/60 border border-red-500/50 text-[10px] font-semibold text-red-200 leading-snug">
              {displayedUploadWarning}
            </div>
          )}

          <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9CB0A3]">
            {activePresetDef.summary}
          </p>

          {/* Compact Tuning: Energy, Duration, Mirror, Layer Mask */}
          <div className="pt-1.5 border-t border-[#365B43]/45 space-y-2">
            <SliderNumericPair
              label="Energy / Emphasis"
              value={Math.round(params.intensity * 100)}
              min={40}
              max={160}
              step={5}
              unit="%"
              onChange={(pct) => setParams((prev) => ({ ...prev, intensity: pct / 100 }))}
            />
            <SliderNumericPair
              label="Duration"
              value={params.durationSec}
              min={0.4}
              max={maxDurationSec}
              step={0.1}
              unit="s"
              onChange={(durationSec) => setParams((prev) => ({ ...prev, durationSec }))}
            />

            <div className="flex items-center gap-1.5">
              <div className="flex-1 grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#C3D7C0]/70 dark:bg-[#0B1710] border border-[#365B43]/70">
                {MASK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBodyMask(opt.id)}
                    title={
                      opt.id === 'upperBody'
                        ? 'Layer gesture over walking, sitting, or standing legs'
                        : opt.id === 'armsOnly'
                        ? 'Affect arms & hands only, keeping head & spine free'
                        : 'Apply as a full-body clip'
                    }
                    className={`py-1 px-1 rounded-md text-[9.5px] font-extrabold whitespace-nowrap transition-colors ${
                      bodyMask === opt.id
                        ? 'bg-[#2BB673] text-[#07140C]'
                        : 'text-slate-700 dark:text-[#9CB0A3] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMirror((m) => !m)}
                title="Flip gesture left ↔ right"
                className={`px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <FlipHorizontal2 size={10.5} />
                <span>L↔R</span>
              </button>
            </div>
          </div>
        </div>

        {/* 2) Collapsed HAND SHAPE Card */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setHandShapeOpen((v) => !v)}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              <Hand size={12} />
              <span>Hand Shape</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              <span className="capitalize">
                {handSide === 'both'
                  ? 'Both Hands'
                  : (handSide === 'left' ? lHandVal.preset : rHandVal.preset) ?? 'Custom'}
              </span>
              <ChevronDown
                size={13}
                className={`transition-transform ${handShapeOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {handShapeOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
              <StoryHandGripControllerCard
                left={lHandVal}
                right={rHandVal}
                activeSide={handSide}
                onChangeActiveSide={setHandSide}
                onUpdateSide={(targetSide, patch) => handleUpdateHandSide(targetSide, patch)}
                onCopyToOpposite={(fromSide) => {
                  const src = fromSide === 'left' ? lHandVal : rHandVal;
                  const opp = fromSide === 'left' ? 'right' : 'left';
                  handleUpdateHandSide(opp, { ...src });
                }}
                onResetSide={(targetSide) => {
                  handleUpdateHandSide(targetSide, {
                    ...DEFAULT_HAND_POSE,
                    wristBendDeg: 0,
                    wristRotateDeg: 0,
                    wristTiltDeg: 0,
                  });
                }}
              />

              {/* Quick Hand Shape Presets (6 core + 9 expressive acting shapes) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  <span>Hand Shape Presets</span>
                  <span className="normal-case font-semibold text-slate-500 dark:text-[#7E9988]">
                    {handSide === 'both' ? 'Both Hands' : handSide === 'left' ? 'Left' : 'Right'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {STORY_HAND_GESTURE_PRESETS.map((gp) => {
                    const active = currentHandForPresets.preset === gp.id;
                    return (
                      <button
                        key={gp.id}
                        type="button"
                        onClick={() =>
                          handleUpdateHandSide(handSide, {
                            ...gp.pose,
                            preset: gp.id,
                          })
                        }
                        className={`py-1 px-1 rounded-md text-[9.5px] font-bold border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                            : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                        }`}
                      >
                        {gp.shortLabel}
                      </button>
                    );
                  })}
                  {EXTRA_HAND_SHAPE_PRESETS.map((ep) => (
                    <button
                      key={ep.id}
                      type="button"
                      title={ep.description}
                      onClick={() => handleUpdateHandSide(handSide, { ...ep.pose })}
                      className="py-1 px-1 rounded-md text-[9.5px] font-bold border transition-colors whitespace-nowrap bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]"
                    >
                      {ep.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#365B43]/40">
                <SliderNumericPair
                  label="Finger Spread / Splay"
                  value={Math.round((currentHandForPresets.splay ?? 0) * 100)}
                  min={-50}
                  max={50}
                  step={2}
                  unit="%"
                  onChange={(pct) => handleUpdateHandSide(handSide, { splay: pct / 100 })}
                />
                <SliderNumericPair
                  label="Finger Cascade / Taper"
                  value={Math.max(
                    -50,
                    Math.min(
                      50,
                      Math.round(
                        ((currentHandForPresets.pinkyBend - currentHandForPresets.indexBend) /
                          0.6) *
                          100
                      )
                    )
                  )}
                  min={-50}
                  max={50}
                  step={2}
                  unit="%"
                  onChange={(pct) => {
                    const t = pct / 100;
                    const base = currentHandForPresets.fingerBend;
                    const clampB = (x: number) => Math.max(-0.5, Math.min(1, x));
                    handleUpdateHandSide(handSide, {
                      indexBend: clampB(base - t * 0.28),
                      middleBend: clampB(base - t * 0.08),
                      ringBend: clampB(base + t * 0.12),
                      pinkyBend: clampB(base + t * 0.32),
                      preset: undefined,
                    });
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 3) Collapsed UPPER & LOWER ROTATION Sculpt Card */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setRotationOpen((v) => !v)}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              <Sliders size={12} />
              <span>Upper &amp; Lower Rotation</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3]">
              <span>
                {sculptKeyCount > 0 ? `${sculptKeyCount} ${sculptKeyCount === 1 ? 'key' : 'keys'}` : 'Tweak'}
              </span>
              <ChevronDown
                size={13}
                className={`transition-transform ${rotationOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {rotationOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
              <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#C3D7C0]/70 dark:bg-[#0B1710] border border-[#365B43]/70">
                {(
                  [
                    { id: 'rightArm', label: 'Right' },
                    { id: 'leftArm', label: 'Left' },
                    { id: 'bothArms', label: 'Both' },
                    { id: 'upperBody', label: 'Body' },
                  ] as const
                ).map((reg) => (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setRotationRegion(reg.id)}
                    className={`py-1 px-1 rounded-md text-[9.5px] font-black whitespace-nowrap transition-colors ${
                      rotationRegion === reg.id
                        ? 'bg-[#F3C454] text-[#0E2417]'
                        : 'text-slate-700 dark:text-[#9CB0A3] hover:text-white'
                    }`}
                  >
                    {reg.label}
                  </button>
                ))}
              </div>

              {rotationRegion !== 'upperBody' && (
                <div className="space-y-2">
                  {/* Contextual Both-Arms indicator */}
                  {rotationRegion === 'bothArms' && (
                    <div className="px-2 py-1 rounded-md bg-[#F3C454]/12 border border-[#F3C454]/35 flex items-center justify-between text-[9.5px] font-bold text-amber-900 dark:text-[#F3C454]">
                      <span>Editing Both Arms</span>
                      <span className="font-semibold opacity-85">Mirrored L + R</span>
                    </div>
                  )}

                  {/* UPPER ARM & SHOULDER (CLAVICLE) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                      <span>Upper Arm &amp; Shoulder</span>
                      <button
                        type="button"
                        onClick={() => handleResetArmKeys(UPPER_ARM_KEYS, rotationRegion)}
                        className="px-1.5 py-0.2 rounded text-[8.5px] font-bold normal-case bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        title="Zero upper arm & shoulder controls for selected side"
                      >
                        0°
                      </button>
                    </div>
                    <SliderNumericPair
                      label="Lift Forward / Up"
                      value={readArmSculptVal('upperLift', rotationRegion)}
                      min={-110}
                      max={110}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('upperLift', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="In / Out Spread"
                      value={readArmSculptVal('upperSpread', rotationRegion)}
                      min={-60}
                      max={110}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('upperSpread', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Arm Twist"
                      value={readArmSculptVal('upperTwist', rotationRegion)}
                      min={-90}
                      max={90}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('upperTwist', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Shoulder Shrug Up / Down"
                      value={readArmSculptVal('shoulderShrug', rotationRegion)}
                      min={-30}
                      max={35}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('shoulderShrug', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Shoulder Fwd / Back"
                      value={readArmSculptVal('shoulderFwdBack', rotationRegion)}
                      min={-35}
                      max={35}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('shoulderFwdBack', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Shoulder Tilt Roll"
                      value={readArmSculptVal('shoulderTilt', rotationRegion)}
                      min={-25}
                      max={25}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('shoulderTilt', v, rotationRegion)}
                    />
                  </div>

                  {/* LOWER ARM (ELBOW & FOREARM) */}
                  <div className="pt-1.5 border-t border-[#365B43]/40 space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                      <span>Lower Arm (Elbow &amp; Forearm)</span>
                      <button
                        type="button"
                        onClick={() => handleResetArmKeys(LOWER_ARM_KEYS, rotationRegion)}
                        className="px-1.5 py-0.2 rounded text-[8.5px] font-bold normal-case bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        title="Zero elbow & forearm controls for selected side"
                      >
                        0°
                      </button>
                    </div>
                    <SliderNumericPair
                      label="Elbow Bend"
                      value={readArmSculptVal('elbowBend', rotationRegion)}
                      min={-90}
                      max={130}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('elbowBend', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Forearm Twist (Palm)"
                      value={readArmSculptVal('forearmTwist', rotationRegion)}
                      min={-110}
                      max={110}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('forearmTwist', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Forearm Flare / Swing"
                      value={readArmSculptVal('forearmFlare', rotationRegion)}
                      min={-65}
                      max={65}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('forearmFlare', v, rotationRegion)}
                    />
                  </div>

                  {/* WRIST & HAND (KEYFRAMEABLE ON TIMELINE) */}
                  <div className="pt-1.5 border-t border-[#365B43]/40 space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                      <span>Wrist &amp; Hand (Keyed)</span>
                      <button
                        type="button"
                        onClick={() => handleResetArmKeys(WRIST_SCULPT_KEYS, rotationRegion)}
                        className="px-1.5 py-0.2 rounded text-[8.5px] font-bold normal-case bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
                        title="Zero wrist keyframe controls for selected side"
                      >
                        0°
                      </button>
                    </div>
                    <SliderNumericPair
                      label="Wrist Bend Back / Fwd"
                      value={readArmSculptVal('wristBend', rotationRegion)}
                      min={-90}
                      max={90}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('wristBend', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Wrist Twist / Roll"
                      value={readArmSculptVal('wristTwist', rotationRegion)}
                      min={-110}
                      max={110}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('wristTwist', v, rotationRegion)}
                    />
                    <SliderNumericPair
                      label="Wrist Tilt / Side Wave"
                      value={readArmSculptVal('wristTilt', rotationRegion)}
                      min={-60}
                      max={60}
                      step={1}
                      unit="°"
                      onChange={(v) => writeArmSculptVal('wristTilt', v, rotationRegion)}
                    />
                  </div>

                  {/* Quick Mirror / Side-Reset Action Row */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-[#365B43]/40">
                    {rotationRegion !== 'bothArms' ? (
                      <button
                        type="button"
                        onClick={() => handleMirrorArmToOpposite(rotationRegion)}
                        title={`Mirror this ${rotationRegion === 'rightArm' ? 'right' : 'left'} arm's shoulder, elbow, and wrist pose to the opposite side`}
                        className={`flex-1 py-1 px-2 rounded-lg text-[9.5px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        <FlipHorizontal2 size={10} />
                        <span>
                          Mirror → {rotationRegion === 'rightArm' ? 'Left' : 'Right'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          handleResetArmKeys(
                            [...UPPER_ARM_KEYS, ...LOWER_ARM_KEYS, ...WRIST_SCULPT_KEYS],
                            'bothArms'
                          )
                        }
                        title="Zero both arms at current frame while keeping Head & Torso"
                        className={`flex-1 py-1 px-2 rounded-lg text-[9.5px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        <RotateCcw size={10} />
                        <span>Reset Both Arms</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {rotationRegion === 'upperBody' && (
                <div className="space-y-1.5">
                  <SliderNumericPair
                    label="Head Nod"
                    value={Math.round(effectiveDelta.headRx ?? 0)}
                    min={-40}
                    max={40}
                    step={1}
                    unit="°"
                    onChange={(v) => handleUpdateSculptField('headRx', v)}
                  />
                  <SliderNumericPair
                    label="Head Turn"
                    value={Math.round(effectiveDelta.headRy ?? 0)}
                    min={-65}
                    max={65}
                    step={1}
                    unit="°"
                    onChange={(v) => handleUpdateSculptField('headRy', v)}
                  />
                  <SliderNumericPair
                    label="Head Tilt"
                    value={Math.round(effectiveDelta.headRz ?? 0)}
                    min={-35}
                    max={35}
                    step={1}
                    unit="°"
                    onChange={(v) => handleUpdateSculptField('headRz', v)}
                  />
                  <SliderNumericPair
                    label="Torso Lean"
                    value={Math.round(effectiveDelta.torsoLean ?? 0)}
                    min={-35}
                    max={40}
                    step={1}
                    unit="°"
                    onChange={(v) => handleUpdateSculptField('torsoLean', v)}
                  />
                  <SliderNumericPair
                    label="Torso Twist"
                    value={Math.round(effectiveDelta.torsoTwist ?? 0)}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => handleUpdateSculptField('torsoTwist', v)}
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#365B43]/45">
                <button
                  type="button"
                  onClick={handleCommitSculptKey}
                  className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    hasUnsavedDraft ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                  }`}
                >
                  <KeyRound size={10} />
                  <span>Key Pose at {Math.round(timeNorm * 100)}%</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetSculptAtPlayhead}
                  title="Zero all rotation adjustments at current frame"
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Commit Footer */}
      <div className="shrink-0 p-2.5 border-t border-[#365B43]/70 bg-[#C8DEC4]/80 dark:bg-[#0D1A12] space-y-1.5">
        {characters.length > 1 && (
          <select
            aria-label="Target character for gesture"
            value={activeCharacter?.id ?? ''}
            onChange={(e) => {
              setSelectedCharId(e.target.value);
              onSelectCharacter?.(e.target.value);
            }}
            className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                Target: {c.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          disabled={!activeCharacter}
          onClick={handleCommitToTimeline}
          className={`w-full py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${
            addedNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
          }`}
        >
          {addedNotice ? <Check size={14} /> : <Plus size={14} />}
          <span>{addedNotice ?? 'Commit to Timeline'}</span>
        </button>
      </div>
    </div>
  );
};

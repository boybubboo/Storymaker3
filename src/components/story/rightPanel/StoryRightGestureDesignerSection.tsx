import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Crosshair,
  FlipHorizontal2,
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
import { parseMotionAssetFile } from '../../../three/animation/mixamoMotionImporter';
import { PreloadReviewModal } from '../../common/PreloadReviewModal';
import {
  cleanSuggestedClipName,
  type PreloadCandidateItem,
} from '../../../utils/importPreloadReview';
import { CONTACT_ANCHOR_BY_ID } from '../../../three/story/storySmartSnap';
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
import { DesignerMiniTimelineScrubber } from './DesignerMiniTimelineScrubber';
import { BodyZoneFilterControl } from './BodyZoneFilterControl';
import {
  STORY_EXPRESSION_PRESETS,
  type StoryAssetPreviewTarget,
} from '../storyHelpers';
import {
  MIN_GESTURE_TRIM_SPAN,
  STORY_GESTURE_CATEGORIES,
  STORY_GESTURE_PRESETS,
  bakeGestureDesignerToCustomPreset,
  bodyZonesFromMask,
  buildGestureCurvePreviewPoints,
  createCustomGesturePreset,
  createDefaultGestureParams,
  evaluateGestureSculptDelta,
  getEffectiveGestureDurationSec,
  getGestureCurvePresetDef,
  getGesturePresetById,
  isBuiltInGestureId,
  isGestureSculptNonZero,
  maskFromBodyZones,
  mirrorGestureSculptDelta,
  resolveGestureBodyZones,
  resolveGestureCurveFeel,
  resolveGestureTrimRange,
  type GestureBodyZones,
  type GesturePoseSculptDelta,
  type GestureRigPinSnapshot,
  type StoryGestureCategory,
  type StoryGestureCurvePresetId,
  type StoryGestureDesignerParams,
  type StoryGestureId,
  type StoryGesturePresetDef,
} from '../storyGestureDesigner';
import {
  loadStoryGestureVault,
  loadStoryGestureVaultSync,
  saveStoryGestureVault,
} from '../storyGestureVault';
import { normalizeStoryHandGripValue } from './StoryHandGripControllerCard';
import {
  DesignerMainStageBar,
  INSPECTOR_SURFACE_CLASSES,
  SliderNumericPair,
} from './StoryRightShared';
import { useDesignerClipboardShortcuts } from './designerClipboardUtils';
import {
  ARM_SCULPT_FIELDS,
  KEY_SNAP_EPS,
  MASK_OPTIONS,
  PALM_MODE_LABELS,
  convertParsedClipForGesture,
  gestureAccordionTitleCls,
  getArmMotionWarning,
  inspectPresetArmMotion,
  sanitizeGestureSculptDelta,
  selectBestMovingClipIndex,
  upsertGestureSculptKey,
  type ArmSculptFieldId,
} from './gestureDesigner/gestureDesignerHelpers';
import { GestureMotionCurvesCard } from './gestureDesigner/GestureMotionCurvesCard';
import { GestureHandShapeCard } from './gestureDesigner/GestureHandShapeCard';
import { GestureRotationSculptCard } from './gestureDesigner/GestureRotationSculptCard';

interface StoryRightGestureDesignerSectionProps {
  store: MakerStore;
  sceneState: StorySceneState;
  initialGestureId?: StoryGestureId;
  initialCharacterId?: string;
  previewTargetForCharacter: (char: StorySceneItem | null) => StoryAssetPreviewTarget;
  onSelectCharacter?: (characterId: string) => void;
  onSelectCharacterExpression?: (charId: string, expressionId: string) => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onAddMotionToChain: (step: StoryMotionChainStep, targetCharId?: string) => void;
  designerSlowMo?: number;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  designerSoloStage?: boolean;
  onToggleDesignerSoloStage?: () => void;
  designerStageActive?: boolean;
  onSetDesignerStageActive?: (active: boolean) => void;
  onFocusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  onChangeDesignerPreview?: (next: StoryDesignerPreviewConfig | null) => void;
}

export const StoryRightGestureDesignerSection: React.FC<
  StoryRightGestureDesignerSectionProps
> = ({
  store,
  sceneState,
  initialGestureId,
  initialCharacterId,
  previewTargetForCharacter,
  onSelectCharacter,
  onSelectCharacterExpression,
  onAddAssetToScene,
  onAddMotionToChain,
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
  const [loop, setLoop] = useState<boolean>(
    () => params.defaultLoop ?? activePresetDef.defaultLoop
  );
  const [mirror, setMirror] = useState<boolean>(() => params.defaultMirror ?? false);
  const [bodyMask, setBodyMask] = useState<StoryAnimLayerMask>(
    () => params.defaultBodyMask ?? activePresetDef.defaultBodyMask ?? 'upperBody'
  );
  const [bodyZones, setBodyZones] = useState<GestureBodyZones>(() =>
    resolveGestureBodyZones(params, null)
  );
  const [previewBaseMode, setPreviewBaseMode] = useState<'stand' | 'walk'>('stand');
  const [autoKey, setAutoKey] = useState<boolean>(false);
  const [draftDelta, setDraftDelta] = useState<GesturePoseSculptDelta | null>(null);

  // Collapsible sections — Motion Curves open by default; Hand Shape & Rotation collapsed
  const [curvesOpen, setCurvesOpen] = useState<boolean>(true);
  const [handShapeOpen, setHandShapeOpen] = useState<boolean>(false);
  const [handSide, setHandSide] = useState<'left' | 'right' | 'both'>('right');
  const [rotationOpen, setRotationOpen] = useState<boolean>(false);
  const [rotationRegion, setRotationRegion] = useState<
    'rightArm' | 'leftArm' | 'bothArms' | 'upperBody'
  >('rightArm');
  const [pinSnapshot, setPinSnapshot] = useState<GestureRigPinSnapshot | null>(null);
  const [showPinOverlay, setShowPinOverlay] = useState<boolean>(true);
  const handlePinSnapshotReady = useCallback((snap: GestureRigPinSnapshot | null) => {
    setPinSnapshot((prev) => (prev?.signature === snap?.signature ? prev : snap));
  }, []);
  const handleTogglePinOverlay = useCallback(() => {
    setShowPinOverlay((v) => !v);
  }, []);

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<{
    delta: GesturePoseSculptDelta;
    sourceTimeNorm: number;
    sourceGestureName: string;
    isNeutral: boolean;
  } | null>(null);
  const [clipboardFlash, setClipboardFlash] = useState<
    'copied' | 'pasted' | 'pastedMirrored' | null
  >(null);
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
        const nextMask = nextParams.defaultBodyMask ?? def.defaultBodyMask;
        setBodyMask(nextMask);
        setBodyZones(nextParams.bodyZones ?? bodyZonesFromMask(nextMask));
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
    const nextMask = nextParams.defaultBodyMask ?? def.defaultBodyMask;
    setBodyMask(nextMask);
    setBodyZones(nextParams.bodyZones ?? bodyZonesFromMask(nextMask));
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
    const nextMask = nextParams.defaultBodyMask ?? def.defaultBodyMask;
    setBodyMask(nextMask);
    setBodyZones(nextParams.bodyZones ?? bodyZonesFromMask(nextMask));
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

  const triggerClipboardFlash = (kind: 'copied' | 'pasted' | 'pastedMirrored') => {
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
    setStageActive(true);
    setIsPlaying(false);
    setParams((prev) => ({
      ...prev,
      customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, copiedKey.delta),
    }));
    setDraftDelta(null);
    triggerClipboardFlash('pasted');
  };

  const handlePasteMirroredSculptKey = () => {
    if (!copiedKey) return;
    setStageActive(true);
    setIsPlaying(false);
    const mirroredDelta = mirrorGestureSculptDelta(copiedKey.delta);
    setParams((prev) => ({
      ...prev,
      customKeys: upsertGestureSculptKey(prev.customKeys, timeNorm, mirroredDelta),
    }));
    setDraftDelta(null);
    triggerClipboardFlash('pastedMirrored');
  };

  useDesignerClipboardShortcuts({
    onCopy: handleCopySculptKey,
    onPaste: handlePasteSculptKey,
    onPasteMirrored: handlePasteMirroredSculptKey,
    canPaste: Boolean(copiedKey),
  });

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

  type GesturePreloadPayload = {
    mode: 'replaceActive' | 'newGesture';
    source: Awaited<ReturnType<typeof parseMotionAssetFile>>;
    clipIndex: number;
    fileName: string;
  };
  const [pendingGesturePreload, setPendingGesturePreload] = useState<{
    title: string;
    subtitle: string;
    items: PreloadCandidateItem<GesturePreloadPayload>[];
  } | null>(null);
  const [committingGesturePreload, setCommittingGesturePreload] = useState(false);

  const handleUploadMixamoForActiveGesture = async (file: File | null) => {
    if (!file) return;
    setIsUploadingMotion(true);
    setUploadError(null);
    try {
      const parsed = await parseMotionAssetFile(file);
      if (parsed.clips.length === 0) {
        throw new Error(`No animation clips found inside "${file.name}".`);
      }
      const bestIdx = selectBestMovingClipIndex(parsed);
      const candidates: PreloadCandidateItem<GesturePreloadPayload>[] = parsed.clips.map(
        (rawClip, ci) => {
          const suggested =
            ci === bestIdx
              ? activePresetDef.label
              : cleanSuggestedClipName(
                  rawClip.name && !/^mixamo\.com$/i.test(rawClip.name.trim())
                    ? rawClip.name
                    : `${file.name} Clip ${ci + 1}`
                );
          return {
            id: `gest_rep_${ci}`,
            kind: 'gesture',
            selected: ci === bestIdx,
            name: suggested,
            originalName: rawClip.name || file.name,
            detail: ci === bestIdx ? `Replaces "${activePresetDef.label}"` : file.name,
            durationSec: rawClip.duration,
            payload: {
              mode: 'replaceActive',
              source: parsed,
              clipIndex: ci,
              fileName: file.name,
            },
          };
        }
      );
      setPendingGesturePreload({
        title: `Review Gesture Clip for "${activePresetDef.label}"`,
        subtitle:
          'Confirm the clip to apply to this gesture and rename it if desired before loading.',
        items: candidates,
      });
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
      bodyZones: { ...bodyZones },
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
    setBodyZones(bodyZonesFromMask(activePresetDef.defaultBodyMask));
    setTimeNorm(0);
    setIsPlaying(true);
  };

  const handlePickFileForNewGesture = async (file: File | null) => {
    if (!file) return;
    setIsUploadingNewGesture(true);
    setUploadError(null);
    try {
      const parsed = await parseMotionAssetFile(file);
      if (parsed.clips.length === 0) {
        throw new Error(`No animation clips found inside "${file.name}".`);
      }
      const bestIdx = selectBestMovingClipIndex(parsed);
      const fileFallback = cleanSuggestedClipName(file.name);
      const candidates: PreloadCandidateItem<GesturePreloadPayload>[] = parsed.clips.map(
        (rawClip, ci) => {
          const baseName =
            rawClip.name && !/^mixamo\.com$/i.test(rawClip.name.trim())
              ? cleanSuggestedClipName(rawClip.name)
              : parsed.clips.length > 1
              ? `${fileFallback} ${ci + 1}`
              : newGestureName.trim() || fileFallback;
          return {
            id: `gest_new_${ci}`,
            kind: 'gesture',
            selected: parsed.clips.length === 1 || ci === bestIdx,
            name: baseName,
            originalName: rawClip.name || file.name,
            detail: file.name,
            durationSec: rawClip.duration,
            payload: {
              mode: 'newGesture',
              source: parsed,
              clipIndex: ci,
              fileName: file.name,
            },
          };
        }
      );
      setPendingGesturePreload({
        title: 'Review New Gesture Clip(s)',
        subtitle:
          parsed.clips.length > 1
            ? 'Tick one or multiple clips to create gestures, and rename each before loading.'
            : 'Rename or confirm this gesture clip before loading it into Gesture Designer.',
        items: candidates,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not import that motion file.'
      );
    } finally {
      setIsUploadingNewGesture(false);
      if (newGestureFileInputRef.current) newGestureFileInputRef.current.value = '';
    }
  };

  const handleConfirmGesturePreload = async (
    selectedItems: PreloadCandidateItem<GesturePreloadPayload>[]
  ) => {
    if (selectedItems.length === 0) {
      setPendingGesturePreload(null);
      return;
    }
    setCommittingGesturePreload(true);
    try {
      const first = selectedItems[0];
      if (first.payload.mode === 'replaceActive') {
        const { preset, warning } = convertParsedClipForGesture(
          first.payload.source,
          first.payload.clipIndex,
          first.name,
          loop,
          bodyMask
        );
        if (warning) setUploadError(warning);
        const naturalDur = Math.max(0.4, Math.min(12, Math.round(preset.duration * 20) / 20));
        setParams((prev) => ({
          ...prev,
          uploadedMotion: preset,
          uploadedFileName: first.payload.fileName,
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
      } else if (selectedItems.length === 1) {
        const { preset, warning } = convertParsedClipForGesture(
          first.payload.source,
          first.payload.clipIndex,
          first.name,
          false,
          'upperBody'
        );
        if (warning) setUploadError(warning);
        setNewGestureUpload({ preset, fileName: first.payload.fileName });
        setNewGestureName(first.name);
      } else {
        // Batch-create multiple custom gestures directly
        const createdList = selectedItems.map((item) => {
          const { preset, warning } = convertParsedClipForGesture(
            item.payload.source,
            item.payload.clipIndex,
            item.name,
            false,
            'upperBody'
          );
          if (warning) setUploadError(warning);
          return createCustomGesturePreset({
            label: item.name,
            category: newGestureCategory,
            uploadedMotion: preset,
            uploadedFileName: item.payload.fileName,
            loop: false,
            bodyMask: 'upperBody',
          });
        });
        const nextCustomPresets = [...customPresets, ...createdList];
        setCustomPresets(nextCustomPresets);
        saveStoryGestureVault({
          overrides: savedOverrides,
          customPresets: nextCustomPresets,
          updatedAt: new Date().toISOString(),
        });
        const lastCreated = createdList[createdList.length - 1];
        if (lastCreated) {
          const freshParams = createDefaultGestureParams(lastCreated.id, nextCustomPresets);
          setActiveCategory(lastCreated.category);
          setActiveGestureId(lastCreated.id);
          setParams(freshParams);
          setLoop(lastCreated.defaultLoop);
          setMirror(false);
          setBodyMask(lastCreated.defaultBodyMask);
          setBodyZones(bodyZonesFromMask(lastCreated.defaultBodyMask));
          setTimeNorm(0);
          setDraftDelta(null);
          setIsPlaying(true);
        }
        setNewGestureOpen(false);
        setNewGestureUpload(null);
      }
      setPendingGesturePreload(null);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not load selected gesture clip.'
      );
    } finally {
      setCommittingGesturePreload(false);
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
    setBodyZones(bodyZonesFromMask(created.defaultBodyMask));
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
    const nextMask = nextParams.defaultBodyMask ?? fallback.defaultBodyMask;
    setBodyMask(nextMask);
    setBodyZones(nextParams.bodyZones ?? bodyZonesFromMask(nextMask));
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
      bodyZones,
      customPresets,
      pinSnapshot,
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
    if (
      finalParams.includeExpression &&
      activePresetDef.suggestedExpressionId &&
      activeCharacter?.id
    ) {
      onSelectCharacterExpression?.(
        activeCharacter.id,
        activePresetDef.suggestedExpressionId
      );
    }
    setAddedNotice(`Added ${activePresetDef.label}`);
    window.setTimeout(() => setAddedNotice(null), 1800);
  };

  const activeAnchorOffsets = activeCharacter?.poseAssist?.smartSnap?.anchorOffsets;

  useEffect(() => {
    if (!onChangeDesignerPreview) return;
    if (!activeCharacter || !stageActive) {
      onChangeDesignerPreview(null);
      return;
    }
    onChangeDesignerPreview({
      kind: 'gesture',
      active: true,
      characterId: activeCharacter.id,
      label: activePresetDef.label,
      gesture: params,
      customPresets,
      mirror,
      bodyZones,
      previewBaseMode,
      timeNorm,
      playing: isPlaying,
      loop,
      speed: 1,
      slowMo: designerSlowMo,
      soloStage: designerSoloStage,
      draftSculptDelta: draftDelta,
      anchorOffsets: activeAnchorOffsets,
      showPinOverlay,
      onTogglePinOverlay: handleTogglePinOverlay,
      onPinSnapshotReady: handlePinSnapshotReady,
      onTimeChange: (u) => setTimeNorm(u),
      onPlayStateChange: (playing) => setIsPlaying(playing),
    });
  }, [
    onChangeDesignerPreview,
    activeCharacter,
    stageActive,
    activePresetDef.label,
    params,
    customPresets,
    mirror,
    bodyZones,
    previewBaseMode,
    timeNorm,
    isPlaying,
    loop,
    designerSlowMo,
    designerSoloStage,
    draftDelta,
    activeAnchorOffsets,
    showPinOverlay,
    handleTogglePinOverlay,
    handlePinSnapshotReady,
  ]);

  useEffect(() => {
    return () => {
      onChangeDesignerPreview?.(null);
    };
  }, [onChangeDesignerPreview]);

  const activeCurveFeel = useMemo(
    () => resolveGestureCurveFeel(params, activePresetDef),
    [params, activePresetDef]
  );
  const curveSvgPreview = useMemo(
    () => buildGestureCurvePreviewPoints(activeCurveFeel, 180, 42, 36),
    [activeCurveFeel]
  );
  const activePinNames = useMemo(() => {
    const pt = activePresetDef.pinTargets;
    if (!pt) return [] as string[];
    const ids = [pt.left?.anchorId, pt.right?.anchorId].filter(
      (id): id is NonNullable<typeof id> => Boolean(id)
    );
    const unique = Array.from(new Set(ids));
    return unique.map((id) => CONTACT_ANCHOR_BY_ID[id]?.shortLabel ?? id);
  }, [activePresetDef.pinTargets]);
  const suggestedExpressionLabel = useMemo(() => {
    if (!activePresetDef.suggestedExpressionId) return null;
    return (
      STORY_EXPRESSION_PRESETS.find((e) => e.id === activePresetDef.suggestedExpressionId)?.label ??
      activePresetDef.suggestedExpressionId
    );
  }, [activePresetDef.suggestedExpressionId]);

  const handleSelectCurvePreset = (presetId: StoryGestureCurvePresetId) => {
    const cDef = getGestureCurvePresetDef(presetId);
    setParams((prev) => ({
      ...prev,
      curvePreset: cDef.id,
      anticipation: cDef.anticipation,
      snapOvershoot: cDef.snapOvershoot,
      followThrough: cDef.followThrough,
      holdRatio: cDef.holdRatio,
    }));
  };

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
    setStageActive(true);
    setIsPlaying(false);
    setDraftDelta(null);
    const step = 1 / Math.max(15, Math.round(params.durationSec * 30));
    setTimeNorm((prev) => Math.max(0, Math.min(1, Number((prev + dir * step).toFixed(4)))));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Main-Stage Live Preview Control Bar + Slim 2-Row Mini-Timeline */}
      <div className="shrink-0 px-2.5 pt-2 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.07] bg-[#ECEFE9]/60 dark:bg-[#0E110F] space-y-1.5">
        <DesignerMainStageBar
          title={`Gesture · ${activePresetDef.label}`}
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
          extraControls={
            <button
              type="button"
              onClick={handleTogglePinOverlay}
              title={
                showPinOverlay
                  ? 'Hide 3D surface contact pins & muzzle clearance arcs'
                  : 'Show 3D surface contact pins & muzzle clearance arcs'
              }
              className={`px-2 py-0.5 rounded-md text-[10px] inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                showPinOverlay
                  ? 'bg-[#B4535A] text-white border-[#8C3D43] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.25)]'
                  : EMBOSSED_TAB_DARKER
              }`}
            >
              <Crosshair size={10} />
              <span>Pins</span>
            </button>
          }
          emptyActionLabel="Add Character"
          onEmptyAction={() => onAddAssetToScene(previewTarget)}
        />

        {/* Slim 2-Row Mini-Timeline */}
        <div className="rounded-lg bg-white/60 dark:bg-[#161917] border border-black/[0.08] dark:border-white/[0.07] px-2 py-1.5 space-y-1">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setStageActive(true);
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
              className={`p-1 rounded-md shrink-0 mr-0.5 ${EMBOSSED_TAB_BASE} ${
                isPlaying ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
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
              className="p-0.5 rounded text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
            >
              <SkipBack size={10.5} />
            </button>
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              title={loop ? 'Loop On' : 'Loop Off (play once)'}
              className={`p-0.5 rounded shrink-0 ${EMBOSSED_TAB_BASE} ${
                loop
                  ? 'text-[#8C702D] dark:text-[#DEC37E] bg-[#DEC37E]/22 border-[#9B854B]/55 dark:border-[#DEC37E]/35'
                  : EMBOSSED_TAB_DARKER
              }`}
            >
              <Repeat size={10.5} />
            </button>
            <button
              type="button"
              onClick={() => stepFrame(-1)}
              title="Step back 1 frame"
              className="p-0.5 rounded text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
            >
              <ChevronLeft size={11} />
            </button>
            <button
              type="button"
              onClick={() => stepFrame(1)}
              title="Step forward 1 frame"
              className="p-0.5 rounded text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] shrink-0"
            >
              <ChevronRight size={11} />
            </button>

            <span className="h-3 w-px bg-black/[0.12] dark:bg-white/[0.12] mx-1 shrink-0" />

            <button
              type="button"
              onClick={handleCommitSculptKey}
              title="Key current arm/body sculpt pose at playhead"
              className={`px-1.5 py-0.5 rounded text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                hasUnsavedDraft
                  ? EMBOSSED_TAB_YELLOW
                  : keyAtPlayhead
                  ? EMBOSSED_TAB_GREEN
                  : EMBOSSED_TAB_DARKER
              }`}
            >
              <KeyRound size={10} />
              <span>Key</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoKey((a) => !a)}
              title="Automatically key sculpt slider edits at the playhead"
              className={`px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                autoKey
                  ? 'bg-[#DEC37E]/22 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/55 dark:border-[#DEC37E]/35 font-semibold'
                  : EMBOSSED_TAB_DARKER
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
                  ? 'text-[#3F6351] dark:text-[#86B39A] bg-[#5A8770]/22'
                  : 'text-slate-700 dark:text-[#A8B4AB] hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
              }`}
            >
              {clipboardFlash === 'copied' ? <Check size={10.5} /> : <Copy size={10.5} />}
            </button>
            <button
              type="button"
              onClick={handlePasteSculptKey}
              disabled={!copiedKey}
              title={
                copiedKey
                  ? `Paste ${copiedKey.isNeutral ? 'neutral ' : ''}pose from ${Math.round(
                      copiedKey.sourceTimeNorm * 100
                    )}%${
                      copiedKey.sourceGestureName !== activePresetDef.label
                        ? ` (${copiedKey.sourceGestureName})`
                        : ''
                    } (Ctrl/Cmd+V)`
                  : 'Paste copied pose (copy a pose first · Ctrl/Cmd+V)'
              }
              aria-label="Paste copied pose at playhead"
              className={`p-0.5 rounded shrink-0 border transition-colors ${
                !copiedKey
                  ? 'border-transparent text-slate-400 dark:text-[#4F5952] cursor-not-allowed'
                  : clipboardFlash === 'pasted'
                  ? 'bg-[#5A8770]/25 text-emerald-900 dark:text-[#86B39A] border-[#5A8770]/50'
                  : 'bg-[#DEC37E]/18 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/45 hover:bg-[#DEC37E]/28'
              }`}
            >
              {clipboardFlash === 'pasted' ? (
                <Check size={10.5} />
              ) : (
                <ClipboardPaste size={10.5} />
              )}
            </button>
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

            <span className="ml-auto text-[10px] font-mono tabular-nums font-bold text-slate-700 dark:text-[#9AA39C] whitespace-nowrap shrink-0 pl-1">
              {currentTimeSec.toFixed(2)}s · {Math.round(timeNorm * 100)}%
            </span>
          </div>

          {/* Fat Scrub Bar + Keyframe Diamonds + Contextual In/Out Trim Handles */}
          <DesignerMiniTimelineScrubber
            value={timeNorm}
            onChange={(next) => {
              setStageActive(true);
              setIsPlaying(false);
              setDraftDelta(null);
              setTimeNorm(next);
            }}
            ariaLabel="Gesture preview scrubber"
            hasUnsavedDraft={Boolean(draftDelta)}
            trimStart={hasUploadedMotion ? trimRange.start : 0}
            trimEnd={hasUploadedMotion ? trimRange.end : 1}
            showTrimHandles={hasUploadedMotion}
            showTrimFrame={hasUploadedMotion}
            trimStartTitle={`Drag to crop In (${(trimRange.start * params.durationSec).toFixed(2)}s)`}
            trimEndTitle={`Drag to crop Out (${(trimRange.end * params.durationSec).toFixed(2)}s)`}
            onTrimStartChange={
              hasUploadedMotion ? (nextNorm) => updateTrimEdge('in', nextNorm) : undefined
            }
            onTrimEndChange={
              hasUploadedMotion ? (nextNorm) => updateTrimEdge('out', nextNorm) : undefined
            }
            keyframes={(params.customKeys ?? []).map((kf) => ({
              id: kf.id,
              timeNorm: kf.time,
              selected: keyAtPlayhead?.id === kf.id,
              title: `Jump to sculpt key (${Math.round(kf.time * 100)}%)`,
            }))}
            onSelectKeyframe={(kf) => {
              setStageActive(true);
              setIsPlaying(false);
              setDraftDelta(null);
              setTimeNorm(kf.timeNorm);
            }}
            keyframeLayout="inline"
          />

          {/* Contextual 1-Row Clipboard Strip (only visible when a pose is copied) */}
          {copiedKey && (
            <div className="flex items-center justify-between gap-1.5 pt-0.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              <span
                className={`text-[10px] font-mono tabular-nums font-bold truncate transition-colors ${
                  clipboardFlash === 'pasted' || clipboardFlash === 'pastedMirrored'
                    ? 'text-[#2D4F3E] dark:text-[#8BB59D]'
                    : 'text-[#856A28] dark:text-[#DEC37E]'
                }`}
              >
                {clipboardFlash === 'pastedMirrored'
                  ? `Pasted L↔R at ${Math.round(timeNorm * 100)}%`
                  : clipboardFlash === 'pasted'
                  ? `Pasted at ${Math.round(timeNorm * 100)}%`
                  : `Copied ${copiedKey.isNeutral ? 'neutral · ' : ''}${Math.round(
                      copiedKey.sourceTimeNorm * 100
                    )}%${
                      copiedKey.sourceGestureName !== activePresetDef.label
                        ? ` · ${copiedKey.sourceGestureName}`
                        : ''
                    }`}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {!copiedKey.isNeutral && (
                  <button
                    type="button"
                    onClick={handlePasteMirroredSculptKey}
                    title={`Paste mirrored L↔R pose from ${Math.round(
                      copiedKey.sourceTimeNorm * 100
                    )}% (Shift+Ctrl/Cmd+V)`}
                    aria-label="Paste mirrored pose at playhead"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold inline-flex items-center gap-0.5 border transition-colors ${
                      clipboardFlash === 'pastedMirrored'
                        ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/50'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-slate-800 dark:text-[#DCE2DC]'
                    }`}
                  >
                    {clipboardFlash === 'pastedMirrored' ? (
                      <Check size={10} />
                    ) : (
                      <FlipHorizontal2 size={10} />
                    )}
                    <span>Paste L↔R</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCopiedKey(null)}
                  title="Clear copied pose"
                  aria-label="Clear copied pose"
                  className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-slate-800 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                >
                  <X size={10} />
                </button>
              </div>
            </div>
          )}

          {/* Contextual 1-Row Trim Strip (only visible when an uploaded Mixamo clip is active) */}
          {hasUploadedMotion && (
            <div className="flex items-center justify-between gap-1.5 pt-0.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              <span className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums font-bold text-slate-700 dark:text-[#9AA39C] truncate">
                <Scissors size={10} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
                {trimRange.isTrimmed ? (
                  <span className="text-[#856A28] dark:text-[#DEC37E]">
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
                  className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-extrabold text-slate-800 dark:text-[#DCE2DC]"
                >
                  Set In
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTrimAtPlayhead('out')}
                  title="Crop Out to current playhead position"
                  className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-extrabold text-slate-800 dark:text-[#DCE2DC]"
                >
                  Set Out
                </button>
                {trimRange.isTrimmed && (
                  <button
                    type="button"
                    onClick={handleResetTrim}
                    title="Clear In/Out trim back to full uploaded clip"
                    className="px-1 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#DEC37E]"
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
        <div className={sfx.cardPad}>
          <div className="flex items-center justify-between gap-2">
            <span className={gestureAccordionTitleCls}>
              <Sparkles size={12} className="text-slate-500 dark:text-zinc-400" />
              <span>Gesture Presets</span>
            </span>
            <div className="flex items-center gap-1">
              {!isBuiltIn && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGesture((v) => !v)}
                  title="Delete this custom gesture"
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-0.5 transition-colors ${
                    confirmDeleteGesture
                      ? 'bg-[#B4535A]/20 text-[#9A3C42] dark:text-[#D9888D] border border-[#B4535A]/50'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-[#B4535A] dark:hover:text-[#D9888D]'
                  }`}
                >
                  <Trash2 size={10} />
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
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-0.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveOverride}
                title="Save uploaded Mixamo clip + refined sculpt keys, hand shapes, and timing as this gesture's default"
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium inline-flex items-center gap-1 transition-colors border ${sfx.chipIdle}`}
              >
                {saveNotice ? <Check size={10} className="text-[#2D4F3E] dark:text-[#8BB59D]" /> : <Save size={10} />}
                <span>{saveNotice ?? 'Save Default'}</span>
              </button>
            </div>
          </div>

          {/* 1-Row 4-Tab Category Strip */}
          <div className={`grid grid-cols-4 gap-1 p-0.5 rounded-lg ${sfx.segTrack}`}>
            {STORY_GESTURE_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  title={cat.hint}
                  className={`py-1 px-1 rounded-md text-[10px] whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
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
              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-medium ${sfx.input}`}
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
              className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors ${
                newGestureOpen
                  ? 'bg-[#DEC37E] text-[#171C18] border border-[#A88B44]'
                  : `${sfx.chipIdle} border`
              }`}
            >
              <Plus size={11} />
              <span>New</span>
            </button>
          </div>

          {/* Contextual Inline Delete Confirmation for Custom Gestures */}
          {!isBuiltIn && confirmDeleteGesture && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#B4535A]/15 border border-[#B4535A]/45">
              <span className="text-[10px] font-bold text-[#9A3C42] dark:text-[#D9888D] truncate">
                Delete &ldquo;{activePresetDef.label}&rdquo;?
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleDeleteCustomGesture}
                  className="px-2 py-0.5 rounded bg-[#B4535A] hover:bg-[#9E454B] text-[10px] font-extrabold text-white"
                >
                  Delete Gesture
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGesture(false)}
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#9A3C42] dark:text-[#D9888D] hover:text-slate-900 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Contextual Inline "+ New Gesture" Creator Drawer */}
          {newGestureOpen && (
            <div className="p-2 rounded-lg bg-[#DCE3DA]/80 dark:bg-[#0E110F] border border-[#A88B44]/60 dark:border-[#DEC37E]/45 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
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
                  className="text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white"
                >
                  <X size={12} />
                </button>
              </div>

              <input
                type="text"
                value={newGestureName}
                onChange={(e) => setNewGestureName(e.target.value)}
                placeholder="Gesture name (e.g. Dismissive Wave)"
                className={`w-full px-2 py-1.5 rounded-md text-[11px] font-bold ${sfx.input}`}
              />

              <div className="grid grid-cols-4 gap-1">
                {STORY_GESTURE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewGestureCategory(cat.id)}
                    className={`py-1 rounded text-[10px] font-extrabold transition-colors ${
                      newGestureCategory === cat.id
                        ? 'bg-[#5A8770] text-white'
                        : `${sfx.chipIdle} border`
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
                className="w-full py-1.5 px-2 rounded-md border border-dashed border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#A88B44] dark:hover:border-[#DEC37E] bg-[#F3F5F2]/80 dark:bg-[#111412] text-[10.5px] font-bold text-slate-800 dark:text-[#DCE2DC] inline-flex items-center justify-center gap-1.5"
              >
                {isUploadingNewGesture ? (
                  <>
                    <Loader2 size={11} className="animate-spin text-[#856A28] dark:text-[#DEC37E]" />
                    <span>Reading Mixamo clip…</span>
                  </>
                ) : newGestureUpload ? (
                  <>
                    <Check size={11} className="text-[#5A8770] dark:text-[#8BB59D] shrink-0" />
                    <span className="truncate">
                      {newGestureUpload.fileName} ({newGestureUpload.preset.duration.toFixed(1)}s)
                    </span>
                  </>
                ) : (
                  <>
                    <Upload size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                    <span>Upload Mixamo (.fbx / .glb)</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!newGestureName.trim() && !newGestureUpload}
                  onClick={handleCreateNewGesture}
                  className={`flex-1 py-1 px-2 rounded-md text-[10px] font-extrabold uppercase tracking-wider disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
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
                  className="px-2 py-1 rounded-md text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white"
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
          <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
            <div className="min-w-0 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  hasUploadedMotion ? 'bg-[#5A8770] dark:bg-[#8BB59D]' : 'bg-[#A88B44] dark:bg-[#DEC37E]/80'
                }`}
              />
              <span
                className="text-[10px] font-bold text-slate-700 dark:text-[#DCE2DC] truncate"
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
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E]"
                >
                  Built-in
                </button>
              )}
              <button
                type="button"
                disabled={isUploadingMotion}
                onClick={() => replaceFileInputRef.current?.click()}
                title="Upload a Mixamo .fbx or .glb animation to replace this gesture's motion, then sculpt & Save Default"
                className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] inline-flex items-center gap-1 disabled:opacity-50 ${sfx.miniBtn}`}
              >
                {isUploadingMotion ? (
                  <Loader2 size={10} className="animate-spin" />
                ) : (
                  <Upload size={10} />
                )}
                <span>{hasUploadedMotion ? 'Replace' : 'Upload Mixamo'}</span>
              </button>
            </div>
          </div>

          {displayedUploadWarning && (
            <div className="px-2 py-1 rounded-md bg-[#B4535A]/15 border border-[#B4535A]/45 text-[10px] font-semibold text-[#9A3C42] dark:text-[#D9888D] leading-snug">
              {displayedUploadWarning}
            </div>
          )}

          <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9AA39C]">
            {activePresetDef.summary}
          </p>

          {!hasUploadedMotion && (activePinNames.length > 0 || activePresetDef.palmMode) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              {activePinNames.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                    params.useCharacterPins !== false
                      ? 'bg-[#5A8770]/15 border-[#5A8770]/45 text-[#2D4F3E] dark:text-[#8BB59D]'
                      : 'bg-slate-500/10 border-slate-500/30 text-slate-600 dark:text-[#9AA39C]'
                  }`}
                  title="Tracks this character's calibrated magnetic pins"
                >
                  <Crosshair size={10} />
                  <span>
                    {params.useCharacterPins !== false ? 'Pin: ' : 'Pin Off: '}
                    {activePinNames.join(' + ')}
                  </span>
                </span>
              )}
              {activePresetDef.palmMode && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#DCE2DC]">
                  {PALM_MODE_LABELS[activePresetDef.palmMode]}
                </span>
              )}
              {pinSnapshot && pinSnapshot.muzzleProtrusionZ > 0.03 && activePinNames.length > 0 && params.useCharacterPins !== false && (
                <span
                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#DEC37E]/15 border border-[#A88B44]/45 text-[#856A28] dark:text-[#DEC37E]"
                  title="Auto wrist-plane clearance active for protruding snout/muzzle"
                >
                  Muzzle Clear
                </span>
              )}
            </div>
          )}

          {/* Compact Tuning: Energy, Duration, Mirror, Layer Mask */}
          <div className={`pt-1.5 ${sfx.dividerTop} space-y-2`}>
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

            {/* Live Body-Zone Filter + Stand/Walk Base Preview */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#DCE2DC]">
                  Body Filter
                </span>
                <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-md ${sfx.segTrackSm}`}>
                  <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] px-1">
                    Base
                  </span>
                  {(['stand', 'walk'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPreviewBaseMode(mode)}
                      title={
                        mode === 'walk'
                          ? 'Preview this gesture layered live on top of a walking cycle'
                          : 'Preview this gesture while standing'
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold capitalize transition-colors ${
                        previewBaseMode === mode
                          ? 'bg-[#DEC37E] text-[#171C18]'
                          : 'text-slate-700 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className={`flex-1 grid grid-cols-3 gap-0.5 p-0.5 rounded-lg ${sfx.segTrackSm}`}>
                  {MASK_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBodyMask(opt.id);
                        setBodyZones(bodyZonesFromMask(opt.id));
                      }}
                      title={
                        opt.id === 'upperBody'
                          ? 'Include head, torso, and both arms (legs pass through)'
                          : opt.id === 'armsOnly'
                          ? 'Include arms & hands only (head, torso, and legs stay free)'
                          : 'Include the full body'
                      }
                      className={`py-1 px-1 rounded-md text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                        bodyMask === opt.id &&
                        JSON.stringify(bodyZones) === JSON.stringify(bodyZonesFromMask(opt.id))
                          ? 'bg-[#5A8770] text-white'
                          : 'text-slate-700 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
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
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <FlipHorizontal2 size={10.5} />
                  <span>L↔R</span>
                </button>
              </div>

              <BodyZoneFilterControl
                bodyZones={bodyZones}
                previewBaseMode={previewBaseMode}
                onToggleZone={(zoneId) => {
                  setBodyZones((prev) => {
                    const next: GestureBodyZones = { ...prev, [zoneId]: !prev[zoneId] };
                    setBodyMask(maskFromBodyZones(next));
                    return next;
                  });
                }}
              />
              {!bodyZones.head &&
                !bodyZones.torso &&
                !bodyZones.leftArm &&
                !bodyZones.rightArm &&
                !bodyZones.legs && (
                  <p className="text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E]">
                    All zones muted — turn on at least one body part to see this gesture.
                  </p>
                )}
            </div>
          </div>
        </div>

        {!hasUploadedMotion && (
          <GestureMotionCurvesCard
            curvesOpen={curvesOpen}
            setCurvesOpen={setCurvesOpen}
            activeCurveFeel={activeCurveFeel}
            curveSvgPreview={curveSvgPreview}
            timeNorm={timeNorm}
            params={params}
            setParams={setParams}
            handleSelectCurvePreset={handleSelectCurvePreset}
            activePinNames={activePinNames}
            suggestedExpressionLabel={suggestedExpressionLabel}
          />
        )}

        <GestureHandShapeCard
          handShapeOpen={handShapeOpen}
          setHandShapeOpen={setHandShapeOpen}
          handSide={handSide}
          setHandSide={setHandSide}
          lHandVal={lHandVal}
          rHandVal={rHandVal}
          currentHandForPresets={currentHandForPresets}
          handleUpdateHandSide={handleUpdateHandSide}
        />

        <GestureRotationSculptCard
          rotationOpen={rotationOpen}
          setRotationOpen={setRotationOpen}
          sculptKeyCount={sculptKeyCount}
          rotationRegion={rotationRegion}
          setRotationRegion={setRotationRegion}
          effectiveDelta={effectiveDelta}
          readArmSculptVal={readArmSculptVal}
          writeArmSculptVal={writeArmSculptVal}
          handleResetArmKeys={handleResetArmKeys}
          handleMirrorArmToOpposite={handleMirrorArmToOpposite}
          handleUpdateSculptField={handleUpdateSculptField}
          handleCommitSculptKey={handleCommitSculptKey}
          handleResetSculptAtPlayhead={handleResetSculptAtPlayhead}
          hasUnsavedDraft={hasUnsavedDraft}
          timeNorm={timeNorm}
        />
      </div>

      {/* Sticky Bottom Commit Footer */}
      <div className="shrink-0 p-2.5 border-t border-black/[0.07] dark:border-white/[0.07] bg-[#ECEFE9]/80 dark:bg-[#0E110F] space-y-1.5">
        {characters.length > 1 && (
          <select
            aria-label="Target character for gesture"
            value={activeCharacter?.id ?? ''}
            onChange={(e) => {
              setSelectedCharId(e.target.value);
              onSelectCharacter?.(e.target.value);
            }}
            className={`w-full px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${sfx.input}`}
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
          className={`w-full py-2 px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${
            addedNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
          }`}
        >
          {addedNotice ? <Check size={14} /> : <Plus size={14} />}
          <span>{addedNotice ?? 'Commit to Timeline'}</span>
        </button>
      </div>

      {pendingGesturePreload && (
        <PreloadReviewModal
          open
          title={pendingGesturePreload.title}
          subtitle={pendingGesturePreload.subtitle}
          items={pendingGesturePreload.items}
          busy={committingGesturePreload}
          showMotionControls={false}
          confirmLabel="Use Selected"
          onCancel={() => setPendingGesturePreload(null)}
          onConfirm={handleConfirmGesturePreload}
        />
      )}
    </div>
  );
};

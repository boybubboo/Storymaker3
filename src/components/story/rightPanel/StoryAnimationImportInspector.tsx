import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  FlipHorizontal2,
  KeyRound,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  Trash2,
} from 'lucide-react';
import {
  FULL_BODY_POSTURE_SLOTS,
  inferMotionCategory,
} from '../../../data/motionLibrary';
import type { MakerStore } from '../../../store/useMakerStore';
import {
  MOTION_LIBRARY_CATEGORIES,
  type CustomMotionPreset,
  type MotionImportCalibration,
  type MotionLibraryCategory,
  type StoryAnimationFormatBadge,
  type StoryAnimLayerMask,
  type StorySceneItem,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  StoryAssetSquareViewer,
  type StoryCustomAnimPreviewConfig,
} from '../StoryAssetSquareViewer';
import type { StoryAssetPreviewTarget } from '../storyHelpers';
import { LAYER_MASK_OPTIONS, sampleMiniKeyOverlay } from '../storyLayerCurveHelpers';
import { DesignerMiniTimelineScrubber } from './DesignerMiniTimelineScrubber';
import { useDesignerClipboardShortcuts } from './designerClipboardUtils';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  BODY_REGIONS,
  MINI_KEY_SNAP_TOL,
  buildInspectorSignature,
  cleanBonesMap,
  hasAnyCalEdits,
  hasArmCalEdits,
  hasHandCalEdits,
  hasHeadCalEdits,
  hasLegCalEdits,
  hasTorsoCalEdits,
  hasVecEdits,
  mirrorBonesMap,
  round3,
  type BodyRegionId,
  type PoseScope,
  type SideChoice,
  type StoryAnimPreviewState,
} from './animInspector/animInspectorHelpers';
import { AnimPlayheadPoseSection } from './animInspector/AnimPlayheadPoseSection';
import { AnimWholeClipOffsetSection } from './animInspector/AnimWholeClipOffsetSection';
import { AnimMotionAndImportFixSections } from './animInspector/AnimMotionAndImportFixSections';

export type { StoryAnimPreviewState };

interface StoryAnimationImportInspectorProps {
  store: MakerStore;
  preset: CustomMotionPreset;
  formatBadge: StoryAnimationFormatBadge;
  sourceAssetId?: string;
  characters: StorySceneItem[];
  activeCharacter?: StorySceneItem | null;
  previewState: StoryAnimPreviewState | null;
  onChangePreviewState: (next: StoryAnimPreviewState | null) => void;
  onRequestAutoGround: (
    characterId: string,
    preset: CustomMotionPreset,
    calibration: MotionImportCalibration
  ) => number | null;
  onCommitToTimeline: (
    characterId: string,
    preset: CustomMotionPreset,
    calibration: MotionImportCalibration,
    bodyMask: StoryAnimLayerMask
  ) => void;
  onPresetSaved: (
    updated: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  onPresetDeleted?: (presetId: string) => void;
  onOpenMixer?: (
    preset: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  previewTargetForCharacter?: (char: StorySceneItem | null) => StoryAssetPreviewTarget;
  onAddAssetToScene?: (asset: StoryAssetPreviewTarget) => void;
}

export const StoryAnimationImportInspector: React.FC<StoryAnimationImportInspectorProps> = ({
  store,
  preset,
  formatBadge,
  sourceAssetId,
  characters,
  activeCharacter,
  previewState,
  onChangePreviewState,
  onRequestAutoGround,
  onCommitToTimeline,
  onPresetSaved,
  onPresetDeleted,
  onOpenMixer,
  previewTargetForCharacter,
  onAddAssetToScene,
}) => {
  const initialCal = preset.calibration ?? {};
  const initialCategory = preset.category ?? inferMotionCategory(preset.slot, preset.name);
  const resolveInitialBodyMask = (p: CustomMotionPreset): StoryAnimLayerMask => {
    if (FULL_BODY_POSTURE_SLOTS.has(p.slot)) {
      if (p.sourceType === 'builtin' || !p.defaultBodyMask) return 'fullBody';
    }
    return (
      p.defaultBodyMask ??
      (p.upperBodyFriendly && !FULL_BODY_POSTURE_SLOTS.has(p.slot)
        ? 'upperBody'
        : 'fullBody')
    );
  };
  const initialMask: StoryAnimLayerMask = resolveInitialBodyMask(preset);

  const [name, setName] = useState(preset.name);
  const [durationSec, setDurationSec] = useState<number>(Math.max(0.3, preset.duration || 1.2));
  const [category, setCategory] = useState<MotionLibraryCategory>(initialCategory);
  const [targetCharId, setTargetCharId] = useState<string>(
    previewState?.characterId ?? activeCharacter?.id ?? characters[0]?.id ?? ''
  );
  const [defaultMask, setDefaultMask] = useState<StoryAnimLayerMask>(initialMask);
  const [loop, setLoop] = useState<boolean>(preset.loop);
  const [cal, setCal] = useState<MotionImportCalibration>(() => ({ ...initialCal }));

  // Viewfinder playback state (plays immediately in upper-right viewfinder!)
  const [viewerPlaying, setViewerPlaying] = useState<boolean>(true);
  const [miniPlayhead, setMiniPlayhead] = useState<number>(
    previewState?.preset.id === preset.id ? previewState.timeNorm : initialCal.trimStartNorm ?? 0
  );
  const [autoKeyMini, setAutoKeyMini] = useState<boolean>(true);
  const [draftMiniPose, setDraftMiniPose] = useState<{
    bones: Partial<Record<string, [number, number, number]>>;
    hipsOffsetY: number;
  } | null>(null);
  const [measuredMinY, setMeasuredMinY] = useState<number>(0);

  // Unified workflow-ordered sections
  const [poseOpen, setPoseOpen] = useState<boolean>(true);
  const [poseScope, setPoseScope] = useState<PoseScope>('playhead');
  const [bodyRegion, setBodyRegion] = useState<BodyRegionId>('quick');
  const [armSide, setArmSide] = useState<SideChoice>('both');
  const [handSide, setHandSide] = useState<SideChoice>('both');
  const [legSide, setLegSide] = useState<SideChoice>('both');
  const [openFineJoint, setOpenFineJoint] = useState<boolean>(false);
  const [selectedJoint, setSelectedJoint] = useState<string>('rightUpperArm');

  const [motionControlsOpen, setMotionControlsOpen] = useState<boolean>(true);
  const [importFixOpen, setImportFixOpen] = useState<boolean>(false);

  const [comparingOriginal, setComparingOriginal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedMiniKey, setCopiedMiniKey] = useState<{
    bones: Partial<Record<string, [number, number, number]>>;
    hipsOffsetY: number;
    sourceTimeNorm: number;
    sourceClipName: string;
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
  const [savedSignature, setSavedSignature] = useState<string>(() =>
    buildInspectorSignature({
      name: preset.name,
      duration: Math.max(0.3, preset.duration || 1.2),
      category: initialCategory,
      loop: preset.loop,
      defaultMask: initialMask,
      cal: initialCal,
    })
  );

  // Keep local state in sync when user clicks a different animation asset
  const [lastPresetId, setLastPresetId] = useState(preset.id);
  if (preset.id !== lastPresetId) {
    const nextCal = { ...(preset.calibration ?? {}) };
    const nextDur = Math.max(0.3, preset.duration || 1.2);
    const nextCategory = preset.category ?? inferMotionCategory(preset.slot, preset.name);
    const nextMask: StoryAnimLayerMask = resolveInitialBodyMask(preset);
    setLastPresetId(preset.id);
    setName(preset.name);
    setDurationSec(nextDur);
    setCategory(nextCategory);
    setDefaultMask(nextMask);
    setLoop(preset.loop);
    setCal(nextCal);
    setMiniPlayhead(nextCal.trimStartNorm ?? 0);
    setViewerPlaying(true);
    setDraftMiniPose(null);
    setMeasuredMinY(0);
    setComparingOriginal(false);
    setStatusMsg(null);
    setSavedSignature(
      buildInspectorSignature({
        name: preset.name,
        duration: nextDur,
        category: nextCategory,
        loop: preset.loop,
        defaultMask: nextMask,
        cal: nextCal,
      })
    );
  }

  const safeDuration = Math.max(0.3, Math.min(10, Number.isFinite(durationSec) ? durationSec : 1.2));
  const durationChanged = Math.abs(safeDuration - (preset.duration || 1.2)) > 0.01;
  const isWalkOrRunSlot = preset.slot === 'walk' || preset.slot === 'run';

  const trimStart = Math.max(0, Math.min(0.95, cal.trimStartNorm ?? 0));
  const trimEnd = Math.max(trimStart + 0.05, Math.min(1, cal.trimEndNorm ?? 1));
  const hasTrim = trimStart > 0.005 || trimEnd < 0.995;

  const currentSignature = useMemo(
    () => buildInspectorSignature({ name, duration: safeDuration, category, loop, defaultMask, cal }),
    [name, safeDuration, category, loop, defaultMask, cal]
  );
  const hasUnsavedChanges = currentSignature !== savedSignature;

  const resolvedCharId =
    characters.some((c) => c.id === targetCharId)
      ? targetCharId
      : activeCharacter?.id ?? characters[0]?.id ?? '';
  const targetChar = characters.find((c) => c.id === resolvedCharId) ?? null;
  const isStageSynced = Boolean(
    previewState?.active && previewState.preset.id === preset.id
  );
  const anyCalEdits = hasAnyCalEdits(cal);

  const buildPreviewCal = useCallback(
    (
      baseCal: MotionImportCalibration,
      overrideDraft?: { bones: Partial<Record<string, [number, number, number]>>; hipsOffsetY: number } | null
    ): MotionImportCalibration => {
      const draft = overrideDraft !== undefined ? overrideDraft : draftMiniPose;
      if (!draft) return baseCal;
      const existingKeys = baseCal.miniKeys ?? [];
      const merged = [
        ...existingKeys.filter((k) => Math.abs(k.timeNorm - miniPlayhead) > MINI_KEY_SNAP_TOL),
        {
          id: 'draft_mini_preview',
          timeNorm: miniPlayhead,
          bones: draft.bones,
          hipsOffsetY: draft.hipsOffsetY,
        },
      ].sort((a, b) => a.timeNorm - b.timeNorm);
      return {
        ...baseCal,
        miniKeys: merged,
      };
    },
    [draftMiniPose, miniPlayhead]
  );

  const pushStagePreview = useCallback(
    (
      nextCal: MotionImportCalibration,
      opts?: {
        playing?: boolean;
        timeNorm?: number;
        loop?: boolean;
        charId?: string;
        active?: boolean;
        duration?: number;
      }
    ) => {
      const cid = opts?.charId ?? resolvedCharId;
      if (!cid) return;
      const isActive = opts?.active ?? isStageSynced;
      if (!isActive) return;
      onChangePreviewState({
        active: true,
        characterId: cid,
        preset: {
          ...preset,
          name,
          duration: opts?.duration ?? safeDuration,
          loop: opts?.loop ?? loop,
          defaultBodyMask: defaultMask,
        },
        calibration: nextCal,
        playing: opts?.playing ?? viewerPlaying,
        timeNorm: opts?.timeNorm ?? miniPlayhead,
        loop: opts?.loop ?? loop,
      });
    },
    [
      resolvedCharId,
      isStageSynced,
      onChangePreviewState,
      preset,
      name,
      safeDuration,
      loop,
      defaultMask,
      viewerPlaying,
      miniPlayhead,
    ]
  );

  // Release pointer hold on Before/After safely
  useEffect(() => {
    if (!comparingOriginal) return;
    const restorePreview = () => {
      setComparingOriginal(false);
      if (isStageSynced) {
        pushStagePreview(buildPreviewCal(cal));
      }
    };
    window.addEventListener('pointerup', restorePreview);
    window.addEventListener('pointercancel', restorePreview);
    window.addEventListener('blur', restorePreview);
    return () => {
      window.removeEventListener('pointerup', restorePreview);
      window.removeEventListener('pointercancel', restorePreview);
      window.removeEventListener('blur', restorePreview);
    };
  }, [comparingOriginal, isStageSynced, pushStagePreview, buildPreviewCal, cal]);

  const startCompareOriginal = () => {
    if (!anyCalEdits || comparingOriginal) return;
    setComparingOriginal(true);
    if (isStageSynced) pushStagePreview({});
  };

  const endCompareOriginal = () => {
    if (!comparingOriginal) return;
    setComparingOriginal(false);
    if (isStageSynced) pushStagePreview(buildPreviewCal(cal));
  };

  const patchCal = useCallback(
    (patch: Partial<MotionImportCalibration>) => {
      const next = { ...cal, ...patch };
      if (comparingOriginal) setComparingOriginal(false);
      setCal(next);
      if (isStageSynced) pushStagePreview(buildPreviewCal(next));
    },
    [cal, comparingOriginal, isStageSynced, pushStagePreview, buildPreviewCal]
  );

  const handleTrimStartChange = useCallback(
    (ratio: number) => {
      const snapped = Math.round(ratio * 100) / 100;
      const nextStart = Math.min(trimEnd - 0.05, snapped);
      const clampedStart = nextStart <= 0.005 ? undefined : nextStart;
      setCal((prev) => {
        const next = { ...prev, trimStartNorm: clampedStart };
        if (isStageSynced) pushStagePreview(buildPreviewCal(next), { playing: false, timeNorm: nextStart });
        return next;
      });
      setViewerPlaying(false);
      setMiniPlayhead(nextStart);
    },
    [trimEnd, isStageSynced, pushStagePreview, buildPreviewCal]
  );

  const handleTrimEndChange = useCallback(
    (ratio: number) => {
      const snapped = Math.round(ratio * 100) / 100;
      const nextEnd = Math.max(trimStart + 0.05, snapped);
      const clampedEnd = nextEnd >= 0.995 ? undefined : nextEnd;
      setCal((prev) => {
        const next = { ...prev, trimEndNorm: clampedEnd };
        if (isStageSynced) pushStagePreview(buildPreviewCal(next), { playing: false, timeNorm: nextEnd });
        return next;
      });
      setViewerPlaying(false);
      setMiniPlayhead(nextEnd);
    },
    [trimStart, isStageSynced, pushStagePreview, buildPreviewCal]
  );

  const sortedMiniKeys = useMemo(
    () => [...(cal.miniKeys ?? [])].sort((a, b) => a.timeNorm - b.timeNorm),
    [cal.miniKeys]
  );

  const activeMiniKey = useMemo(
    () => sortedMiniKeys.find((k) => Math.abs(k.timeNorm - miniPlayhead) <= MINI_KEY_SNAP_TOL) ?? null,
    [sortedMiniKeys, miniPlayhead]
  );

  const sampledMiniPose = useMemo(() => {
    if (draftMiniPose) return draftMiniPose;
    const sampled = sampleMiniKeyOverlay(sortedMiniKeys, miniPlayhead);
    return sampled ?? { bones: {}, hipsOffsetY: 0 };
  }, [draftMiniPose, sortedMiniKeys, miniPlayhead]);

  const hasUnsavedMiniDraft = Boolean(draftMiniPose);

  const scrubTo = useCallback(
    (nextU: number) => {
      const clamped = Math.max(0, Math.min(1, nextU));
      setViewerPlaying(false);
      setDraftMiniPose(null);
      setMiniPlayhead(clamped);
      if (isStageSynced) {
        pushStagePreview(comparingOriginal ? {} : cal, { playing: false, timeNorm: clamped });
      }
    },
    [isStageSynced, pushStagePreview, comparingOriginal, cal]
  );

  const togglePlay = useCallback(() => {
    setViewerPlaying((prev) => {
      const nextPlaying = !prev;
      let nextU = miniPlayhead;
      if (nextPlaying && !loop && nextU >= trimEnd - 0.005) {
        nextU = trimStart;
        setMiniPlayhead(nextU);
      }
      if (nextPlaying) setDraftMiniPose(null);
      if (isStageSynced) {
        pushStagePreview(comparingOriginal ? {} : cal, { playing: nextPlaying, timeNorm: nextU });
      }
      return nextPlaying;
    });
  }, [miniPlayhead, loop, trimEnd, trimStart, isStageSynced, pushStagePreview, comparingOriginal, cal]);

  const upsertMiniKeyAt = useCallback(
    (
      timeNorm: number,
      bones: Partial<Record<string, [number, number, number]>>,
      hipsOffsetY: number
    ) => {
      const t = round3(Math.max(0, Math.min(1, timeNorm)));
      const cleanBones = cleanBonesMap(bones);
      const cleanHipsY = Math.abs(hipsOffsetY) > 0.001 ? round3(hipsOffsetY) : undefined;
      const existing = sortedMiniKeys.find((k) => Math.abs(k.timeNorm - t) <= MINI_KEY_SNAP_TOL);
      const nextKeys = existing
        ? sortedMiniKeys.map((k) =>
            k.id === existing.id
              ? { ...k, bones: cleanBones, hipsOffsetY: cleanHipsY }
              : k
          )
        : [
            ...sortedMiniKeys,
            { id: `mk_${uid()}`, timeNorm: t, bones: cleanBones, hipsOffsetY: cleanHipsY },
          ].sort((a, b) => a.timeNorm - b.timeNorm);
      const nextCal: MotionImportCalibration = { ...cal, miniKeys: nextKeys };
      setDraftMiniPose(null);
      setViewerPlaying(false);
      setCal(nextCal);
      if (isStageSynced) {
        pushStagePreview(nextCal, { playing: false, timeNorm: t });
      }
    },
    [sortedMiniKeys, cal, isStageSynced, pushStagePreview]
  );

  const handleAddMiniKeyAtPlayhead = useCallback(() => {
    upsertMiniKeyAt(miniPlayhead, sampledMiniPose.bones, sampledMiniPose.hipsOffsetY);
    setStatusMsg(`Keyed pose at ${Math.round(miniPlayhead * 100)}%.`);
  }, [upsertMiniKeyAt, miniPlayhead, sampledMiniPose]);

  const handleDeleteMiniKeyAtPlayhead = () => {
    if (!activeMiniKey) return;
    const nextKeys = sortedMiniKeys.filter((k) => k.id !== activeMiniKey.id);
    const nextCal: MotionImportCalibration = {
      ...cal,
      miniKeys: nextKeys.length > 0 ? nextKeys : undefined,
    };
    setDraftMiniPose(null);
    setCal(nextCal);
    if (isStageSynced) pushStagePreview(nextCal, { playing: false, timeNorm: miniPlayhead });
    setStatusMsg(`Deleted key at ${Math.round(activeMiniKey.timeNorm * 100)}%.`);
  };

  const handleMirrorMiniKeyAtPlayhead = () => {
    const mirrored = mirrorBonesMap(sampledMiniPose.bones);
    if (autoKeyMini || activeMiniKey) {
      upsertMiniKeyAt(miniPlayhead, mirrored, sampledMiniPose.hipsOffsetY);
      setStatusMsg(`Mirrored pose L↔R at ${Math.round(miniPlayhead * 100)}%.`);
    } else {
      const draft = { bones: mirrored, hipsOffsetY: round3(sampledMiniPose.hipsOffsetY) };
      setDraftMiniPose(draft);
      setViewerPlaying(false);
      if (isStageSynced) pushStagePreview(buildPreviewCal(cal, draft), { playing: false, timeNorm: miniPlayhead });
    }
  };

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

  const handleCopyMiniKey = useCallback(() => {
    const cleanBones = cleanBonesMap(sampledMiniPose.bones);
    const cleanHipsY = Math.abs(sampledMiniPose.hipsOffsetY) > 0.001 ? round3(sampledMiniPose.hipsOffsetY) : 0;
    const isNeutral = Object.keys(cleanBones).length === 0 && cleanHipsY === 0;
    setCopiedMiniKey({
      bones: cleanBones,
      hipsOffsetY: cleanHipsY,
      sourceTimeNorm: miniPlayhead,
      sourceClipName: name.trim() || preset.name,
      isNeutral,
    });
    triggerClipboardFlash('copied');
    setStatusMsg(`Copied pose at ${Math.round(miniPlayhead * 100)}%.`);
  }, [sampledMiniPose, miniPlayhead, name, preset.name, triggerClipboardFlash]);

  const handlePasteMiniKey = useCallback(() => {
    if (!copiedMiniKey) return;
    const clonedBones: Partial<Record<string, [number, number, number]>> = {};
    for (const [role, rot] of Object.entries(copiedMiniKey.bones)) {
      if (rot) clonedBones[role] = [rot[0], rot[1], rot[2]];
    }
    upsertMiniKeyAt(miniPlayhead, clonedBones, copiedMiniKey.hipsOffsetY);
    triggerClipboardFlash('pasted');
    setStatusMsg(`Pasted pose at ${Math.round(miniPlayhead * 100)}%.`);
  }, [copiedMiniKey, upsertMiniKeyAt, miniPlayhead, triggerClipboardFlash]);

  useDesignerClipboardShortcuts({
    onCopy: handleCopyMiniKey,
    onPaste: handlePasteMiniKey,
    canPaste: Boolean(copiedMiniKey),
  });

  const handleJumpPrevKey = () => {
    if (sortedMiniKeys.length === 0) return;
    const prev = [...sortedMiniKeys].reverse().find((k) => k.timeNorm < miniPlayhead - MINI_KEY_SNAP_TOL);
    scrubTo(prev ? prev.timeNorm : sortedMiniKeys[sortedMiniKeys.length - 1].timeNorm);
  };

  const handleJumpNextKey = () => {
    if (sortedMiniKeys.length === 0) return;
    const next = sortedMiniKeys.find((k) => k.timeNorm > miniPlayhead + MINI_KEY_SNAP_TOL);
    scrubTo(next ? next.timeNorm : sortedMiniKeys[0].timeNorm);
  };

  // Keyboard shortcuts when editing animation (Space = play/pause, K = key, ←/→ = step 1 frame)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        handleAddMiniKeyAtPlayhead();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrubTo(Math.max(0, miniPlayhead - 0.02));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrubTo(Math.min(1, miniPlayhead + 0.02));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, handleAddMiniKeyAtPlayhead, scrubTo, miniPlayhead]);

  const setMiniPoseBonesAndHips = (
    boneUpdates: Partial<Record<string, [number, number, number]>>,
    nextHipsOffsetY?: number
  ) => {
    const nextBones: Partial<Record<string, [number, number, number]>> = {
      ...sampledMiniPose.bones,
    };
    for (const [role, rot] of Object.entries(boneUpdates)) {
      if (!rot) {
        delete nextBones[role];
      } else {
        nextBones[role] = [rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0];
      }
    }
    const nextHipsY = nextHipsOffsetY !== undefined ? nextHipsOffsetY : sampledMiniPose.hipsOffsetY;
    setViewerPlaying(false);
    if (autoKeyMini) {
      upsertMiniKeyAt(miniPlayhead, nextBones, nextHipsY);
    } else {
      const draft = { bones: cleanBonesMap(nextBones), hipsOffsetY: round3(nextHipsY) };
      setDraftMiniPose(draft);
      if (isStageSynced) {
        pushStagePreview(buildPreviewCal(cal, draft), { playing: false, timeNorm: miniPlayhead });
      }
    }
  };

  const getMiniVec = (role: string): [number, number, number] => {
    const v = sampledMiniPose.bones[role];
    return v ? [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0] : [0, 0, 0];
  };

  const getMiniBoneAngle = (role: string, axis: 0 | 1 | 2): number => {
    return sampledMiniPose.bones[role]?.[axis] ?? 0;
  };

  const setMiniBoneAxis = (role: string, axis: 0 | 1 | 2, deg: number) => {
    const prev = getMiniVec(role);
    const next: [number, number, number] = [prev[0], prev[1], prev[2]];
    next[axis] = deg;
    setMiniPoseBonesAndHips({ [role]: next });
  };

  const resetMiniRegion = (roles: string[], resetHipsY = false) => {
    const updates: Partial<Record<string, [number, number, number]>> = {};
    for (const r of roles) updates[r] = [0, 0, 0];
    setMiniPoseBonesAndHips(updates, resetHipsY ? 0 : undefined);
  };

  const jointRot = cal.jointOffsets?.[selectedJoint] ?? [0, 0, 0];
  const jointPos = cal.jointPosOffsets?.[selectedJoint] ?? [0, 0, 0];

  const setJointRotAxis = (axisIdx: 0 | 1 | 2, deg: number) => {
    const cur: [number, number, number] = [...jointRot];
    cur[axisIdx] = deg;
    const nextOffsets = { ...(cal.jointOffsets ?? {}) };
    if (Math.abs(cur[0]) < 0.05 && Math.abs(cur[1]) < 0.05 && Math.abs(cur[2]) < 0.05) {
      delete nextOffsets[selectedJoint];
    } else {
      nextOffsets[selectedJoint] = cur;
    }
    patchCal({ jointOffsets: Object.keys(nextOffsets).length > 0 ? nextOffsets : undefined });
  };

  const setJointPosAxis = (axisIdx: 0 | 1 | 2, meters: number) => {
    const cur: [number, number, number] = [...jointPos];
    cur[axisIdx] = meters;
    const nextOffsets = { ...(cal.jointPosOffsets ?? {}) };
    if (Math.abs(cur[0]) < 0.001 && Math.abs(cur[1]) < 0.001 && Math.abs(cur[2]) < 0.001) {
      delete nextOffsets[selectedJoint];
    } else {
      nextOffsets[selectedJoint] = cur;
    }
    patchCal({ jointPosOffsets: Object.keys(nextOffsets).length > 0 ? nextOffsets : undefined });
  };

  const getJointVec = (role: string): [number, number, number] => {
    const v = cal.jointOffsets?.[role];
    return v ? [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0] : [0, 0, 0];
  };

  const patchJointOffsets = (
    updates: Record<string, [number, number, number] | null>,
    extraCal?: Partial<MotionImportCalibration>
  ) => {
    const nextOffsets: Partial<Record<string, [number, number, number]>> = {
      ...(cal.jointOffsets ?? {}),
    };
    for (const [role, vec] of Object.entries(updates)) {
      if (!vec || (Math.abs(vec[0]) < 0.05 && Math.abs(vec[1]) < 0.05 && Math.abs(vec[2]) < 0.05)) {
        delete nextOffsets[role];
      } else {
        nextOffsets[role] = [
          Math.round(vec[0] * 10) / 10,
          Math.round(vec[1] * 10) / 10,
          Math.round(vec[2] * 10) / 10,
        ];
      }
    }
    patchCal({
      ...(extraCal ?? {}),
      jointOffsets: Object.keys(nextOffsets).length > 0 ? nextOffsets : undefined,
    });
  };

  const setRoleAxis = (
    role: string,
    axisIdx: 0 | 1 | 2,
    deg: number,
    extraCal?: Partial<MotionImportCalibration>
  ) => {
    const vec = getJointVec(role);
    vec[axisIdx] = deg;
    patchJointOffsets({ [role]: vec }, extraCal);
  };

  const modifiedJointKeys = useMemo(() => {
    const s = new Set<string>();
    for (const k of Object.keys(cal.jointOffsets ?? {})) s.add(k);
    for (const k of Object.keys(cal.jointPosOffsets ?? {})) s.add(k);
    return Array.from(s);
  }, [cal.jointOffsets, cal.jointPosOffsets]);

  const regionHasEdits = (region: BodyRegionId): boolean => {
    if (poseScope === 'playhead') {
      const b = sampledMiniPose.bones;
      if (region === 'quick') {
        return Object.keys(b).length > 0 || Math.abs(sampledMiniPose.hipsOffsetY) > 0.002;
      }
      if (region === 'head') return hasVecEdits(b.head) || hasVecEdits(b.neck);
      if (region === 'arms') {
        return (
          hasVecEdits(b.leftUpperArm) ||
          hasVecEdits(b.rightUpperArm) ||
          hasVecEdits(b.leftLowerArm) ||
          hasVecEdits(b.rightLowerArm)
        );
      }
      if (region === 'hands') return hasVecEdits(b.leftHand) || hasVecEdits(b.rightHand);
      if (region === 'legs') {
        return (
          hasVecEdits(b.leftUpperLeg) ||
          hasVecEdits(b.rightUpperLeg) ||
          hasVecEdits(b.leftLowerLeg) ||
          hasVecEdits(b.rightLowerLeg) ||
          hasVecEdits(b.leftFoot) ||
          hasVecEdits(b.rightFoot)
        );
      }
      return (
        hasVecEdits(b.spine) ||
        hasVecEdits(b.chest) ||
        hasVecEdits(b.hips) ||
        Math.abs(sampledMiniPose.hipsOffsetY) > 0.002
      );
    }
    if (region === 'quick') {
      return (
        hasHeadCalEdits(cal) ||
        hasArmCalEdits(cal) ||
        hasTorsoCalEdits(cal)
      );
    }
    if (region === 'head') return hasHeadCalEdits(cal);
    if (region === 'arms') return hasArmCalEdits(cal);
    if (region === 'hands') return hasHandCalEdits(cal);
    if (region === 'legs') return hasLegCalEdits(cal);
    return hasTorsoCalEdits(cal);
  };

  const resolveFinalCal = (): MotionImportCalibration => {
    if (!draftMiniPose) return cal;
    const merged = buildPreviewCal(cal, draftMiniPose);
    setCal(merged);
    setDraftMiniPose(null);
    return merged;
  };

  const buildResolvedUpdatedPreset = (
    asCopy: boolean,
    categoryOverride?: MotionLibraryCategory,
    calOverride?: MotionImportCalibration
  ): CustomMotionPreset => {
    const cleanCal = { ...(calOverride ?? cal) };
    return {
      ...preset,
      id: asCopy ? `custom_${uid()}` : preset.id,
      name: asCopy ? `${name.trim() || preset.name} (Tuned)` : name.trim() || preset.name,
      duration: safeDuration,
      category: categoryOverride ?? category,
      loop,
      autoCloseLoop: loop,
      defaultBodyMask: defaultMask,
      upperBodyFriendly:
        defaultMask === 'upperBody' || defaultMask === 'armsOnly' || preset.upperBodyFriendly,
      sourceType: asCopy ? 'custom' : preset.sourceType,
      sourcePresetId: asCopy ? preset.id : preset.sourcePresetId,
      sourceFormat:
        preset.sourceFormat ??
        (formatBadge === 'MIXED'
          ? 'mixed'
          : formatBadge === 'FBX'
          ? 'fbx'
          : formatBadge === 'GLTF'
          ? 'gltf'
          : formatBadge === 'GLB'
          ? 'glb'
          : preset.sourceType === 'mixamo'
          ? 'mixamo'
          : 'builtin'),
      calibration: Object.keys(cleanCal).length > 0 ? cleanCal : undefined,
      updatedAt: new Date().toISOString(),
    };
  };

  const persistPreset = async (updated: CustomMotionPreset) => {
    const charTarget = targetChar?.actorTarget;
    const assetMeta =
      charTarget?.kind === 'customAsset'
        ? store.customAssets.find((a) => a.id === charTarget.assetId)
        : sourceAssetId
        ? store.customAssets.find((a) => a.id === sourceAssetId)
        : undefined;
    const actorTarget =
      charTarget ??
      (assetMeta
        ? {
            kind: 'customAsset' as const,
            category: 'hero' as const,
            assetId: assetMeta.id,
            label: assetMeta.name,
          }
        : {
            kind: 'standardHumanoid' as const,
            category: 'hero' as const,
            label: 'Standard Humanoid',
          });

    await store.saveUniversalMotionPreset(updated, actorTarget, assetMeta);
    onPresetSaved(updated, formatBadge, assetMeta?.id ?? sourceAssetId);
  };

  const handleSaveDefault = async (asCopy: boolean) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const finalCal = resolveFinalCal();
      const updated = buildResolvedUpdatedPreset(asCopy, undefined, finalCal);
      await persistPreset(updated);
      if (!asCopy) {
        setSavedSignature(
          buildInspectorSignature({
            name: updated.name,
            duration: updated.duration,
            category: updated.category ?? category,
            loop: updated.loop,
            defaultMask,
            cal: updated.calibration,
          })
        );
      }
      setStatusMsg(asCopy ? `Saved copy "${updated.name}".` : `Saved default tweaks.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectCategory = async (nextCategory: MotionLibraryCategory) => {
    setCategory(nextCategory);
    const finalCal = resolveFinalCal();
    const updated = buildResolvedUpdatedPreset(false, nextCategory, finalCal);
    await persistPreset(updated);
    setSavedSignature(
      buildInspectorSignature({
        name: updated.name,
        duration: updated.duration,
        category: nextCategory,
        loop: updated.loop,
        defaultMask,
        cal: updated.calibration,
      })
    );
    const catMeta = MOTION_LIBRARY_CATEGORIES.find((c) => c.id === nextCategory);
    setStatusMsg(`Category: ${catMeta?.label ?? nextCategory}.`);
  };

  const handleAutoGround = () => {
    let nextOffset: number | null = null;
    if (resolvedCharId && isStageSynced) {
      nextOffset = onRequestAutoGround(resolvedCharId, { ...preset, duration: safeDuration }, cal);
    }
    if (nextOffset === null && Math.abs(measuredMinY) > 0.004) {
      nextOffset = Math.round(((cal.groundOffsetY ?? 0) - measuredMinY) * 1000) / 1000;
    }
    if (nextOffset === null && resolvedCharId) {
      nextOffset = onRequestAutoGround(resolvedCharId, { ...preset, duration: safeDuration }, cal);
    }
    if (nextOffset === null) {
      setStatusMsg('Feet are already flush with the floor.');
      return;
    }
    const clamped = Math.max(-1.5, Math.min(1.5, nextOffset));
    patchCal({ groundOffsetY: clamped });
    setMeasuredMinY(0);
    setStatusMsg(`Grounded feet (${clamped >= 0 ? '+' : ''}${clamped.toFixed(2)}m).`);
  };

  const handleDelete = async () => {
    if (formatBadge === 'NATIVE' && preset.sourceType !== 'custom') return;
    const charTarget = targetChar?.actorTarget;
    const meta =
      sourceAssetId
        ? store.customAssets.find((a) => a.id === sourceAssetId)
        : charTarget?.kind === 'customAsset'
        ? store.customAssets.find((a) => a.id === charTarget.assetId)
        : undefined;
    if (meta?.customAnimations?.some((p) => p.id === preset.id)) {
      await store.updateCustomAssetMeta({
        ...meta,
        customAnimations: meta.customAnimations.filter((p) => p.id !== preset.id),
      });
    }
    if ((store.currentProject?.customMotionLibrary ?? []).some((p) => p.id === preset.id)) {
      store.updateProject('Delete Custom Motion', (proj) => ({
        ...proj,
        customMotionLibrary: (proj.customMotionLibrary ?? []).filter((p) => p.id !== preset.id),
      }));
    }
    if (isStageSynced) onChangePreviewState(null);
    onPresetDeleted?.(preset.id);
    setStatusMsg('Removed animation.');
  };

  const handleCommit = () => {
    if (!resolvedCharId) return;
    const finalCal = resolveFinalCal();
    const hasBuiltinEdits =
      preset.sourceType === 'builtin' &&
      (hasUnsavedChanges ||
        hasAnyCalEdits(finalCal) ||
        durationChanged ||
        name.trim() !== preset.name ||
        loop !== preset.loop ||
        defaultMask !== initialMask);
    const commitPreset: CustomMotionPreset = hasBuiltinEdits
      ? {
          ...preset,
          id: `custom_${uid()}`,
          name:
            name.trim() && name.trim() !== preset.name
              ? name.trim()
              : `${preset.name}${finalCal.reverse ? ' (Backward)' : ' (Custom)'}`,
          duration: safeDuration,
          category,
          loop,
          autoCloseLoop: loop,
          defaultBodyMask: defaultMask,
          upperBodyFriendly:
            defaultMask === 'upperBody' || defaultMask === 'armsOnly' || preset.upperBodyFriendly,
          sourceType: 'custom',
          sourcePresetId: preset.id,
          sourceFormat: 'builtin',
          calibration: Object.keys(finalCal).length > 0 ? { ...finalCal } : undefined,
          updatedAt: new Date().toISOString(),
        }
      : {
          ...preset,
          name: name.trim() || preset.name,
          duration: safeDuration,
          category,
          loop,
          autoCloseLoop: loop,
          defaultBodyMask: defaultMask,
        };
    onCommitToTimeline(resolvedCharId, commitPreset, finalCal, defaultMask);
    setStatusMsg('Added to timeline!');
  };

  const viewerTarget = useMemo<StoryAssetPreviewTarget>(() => {
    if (previewTargetForCharacter) {
      return previewTargetForCharacter(targetChar);
    }
    return {
      kind: 'character',
      id: targetChar?.id ?? 'preview_standard_humanoid',
      name: targetChar?.name ?? 'Standard Humanoid',
      subtitle: 'Character',
      actorTarget: targetChar?.actorTarget ?? {
        kind: 'standardHumanoid',
        category: 'hero',
        label: 'Standard Humanoid',
      },
    };
  }, [previewTargetForCharacter, targetChar]);

  const effectiveViewerCal = useMemo<MotionImportCalibration>(
    () => (comparingOriginal ? {} : buildPreviewCal(cal)),
    [comparingOriginal, buildPreviewCal, cal]
  );

  const viewerPreset = useMemo<CustomMotionPreset>(
    () => ({
      ...preset,
      name,
      duration: safeDuration,
      loop,
      defaultBodyMask: defaultMask,
    }),
    [preset, name, safeDuration, loop, defaultMask]
  );

  const handleViewerTimeChange = useCallback((u: number) => {
    setMiniPlayhead(u);
  }, []);

  const handleViewerPlayStateChange = useCallback((playing: boolean) => {
    setViewerPlaying(playing);
  }, []);

  const handleMeasuredMinY = useCallback((minY: number) => {
    setMeasuredMinY(minY);
  }, []);

  const customAnimPreview = useMemo<StoryCustomAnimPreviewConfig>(
    () => ({
      preset: viewerPreset,
      calibration: effectiveViewerCal,
      timeNorm: miniPlayhead,
      isPlaying: viewerPlaying,
      loop,
      onTimeChange: handleViewerTimeChange,
      onPlayStateChange: handleViewerPlayStateChange,
      onMeasuredMinY: handleMeasuredMinY,
    }),
    [
      viewerPreset,
      effectiveViewerCal,
      miniPlayhead,
      viewerPlaying,
      loop,
      handleViewerTimeChange,
      handleViewerPlayStateChange,
      handleMeasuredMinY,
    ]
  );

  const canDelete = formatBadge !== 'NATIVE' || preset.sourceType === 'custom';
  const displayBadge = preset.sourceType === 'custom' && formatBadge === 'NATIVE' ? 'CUSTOM' : formatBadge;
  const playheadPct = Math.round(miniPlayhead * 100);
  const currentSec = miniPlayhead * safeDuration;
  const needsAutoGround = !comparingOriginal && Math.abs(measuredMinY) > 0.04;
  const activeMaskLabel =
    LAYER_MASK_OPTIONS.find((m) => m.id === defaultMask)?.label ?? 'Full Body';
  const canMirrorAtPlayhead =
    Object.keys(sampledMiniPose.bones).length > 0;

  return (
    <div className="h-full min-h-0 flex flex-col">
      {/* 1. Pinned Top 3D Viewfinder + Slim 2-Row Mini Timeline Dock */}
      <div className="shrink-0 p-2 pb-1.5 border-b border-[#BAC4BB] dark:border-[#2C352F] bg-[#DCE3DA]/55 dark:bg-[#0E110F]/90 space-y-1">
        <StoryAssetSquareViewer
          asset={viewerTarget}
          project={store.currentProject}
          currentLevel={store.currentLevel}
          customAssets={store.customAssets}
          onAddAssetToScene={onAddAssetToScene ?? (() => {})}
          hideInlineControls
          hideHeader
          showCameraAngleButtons
          showSlowMoControls
          defaultCameraAngle="threeQuarter"
          customAnimPreview={customAnimPreview}
          viewportClassName="h-[176px] xl:h-[194px]"
          bottomOverlay={
            <>
              <div className="absolute bottom-2 left-2 flex items-center gap-1">
                {resolvedCharId && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isStageSynced) {
                        onChangePreviewState(null);
                      } else {
                        pushStagePreview(effectiveViewerCal, {
                          active: true,
                          playing: viewerPlaying,
                          timeNorm: miniPlayhead,
                        });
                      }
                    }}
                    title={
                      isStageSynced
                        ? 'Synced onto main 3D stage (click to stop stage preview)'
                        : 'Also preview live on the main 3D stage character'
                    }
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-1 backdrop-blur-sm border transition-colors ${
                      isStageSynced
                        ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                        : 'bg-[#111412]/80 text-[#DCE2DC]/90 hover:text-white border-[#2C352F]'
                    }`}
                  >
                    <MonitorPlay size={10} />
                    <span>Stage</span>
                  </button>
                )}
                {needsAutoGround && (
                  <button
                    type="button"
                    onClick={handleAutoGround}
                    title={`Feet ${measuredMinY > 0 ? 'floating' : 'sinking'} by ${Math.abs(measuredMinY).toFixed(2)}m — click to snap flush to floor`}
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-0.5 bg-[#5A8770]/90 hover:bg-[#4A705C] text-white border border-[#8BB59D]/50 backdrop-blur-sm shadow-sm transition-colors"
                  >
                    <ArrowDownToLine size={10} />
                    <span>Snap Floor</span>
                  </button>
                )}
              </div>

              {anyCalEdits && (
                <button
                  type="button"
                  aria-pressed={comparingOriginal}
                  title="Press & hold to compare with raw original animation"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startCompareOriginal();
                  }}
                  onPointerUp={endCompareOriginal}
                  onPointerLeave={endCompareOriginal}
                  onPointerCancel={endCompareOriginal}
                  onBlur={endCompareOriginal}
                  className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-1 select-none backdrop-blur-sm border transition-colors ${
                    comparingOriginal
                      ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                      : 'bg-[#111412]/80 text-[#DCE2DC]/90 hover:text-white border-[#2C352F]'
                  }`}
                >
                  <Eye size={10} />
                  <span>{comparingOriginal ? 'Raw' : 'Compare'}</span>
                </button>
              )}
            </>
          }
        />

        {/* Compact 2-Row Mini Timeline + Key & Visual Trim Controls */}
        <div className="rounded-lg bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] px-1.5 py-1 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                title={viewerPlaying ? 'Pause preview (Space)' : 'Play preview (Space)'}
                className={`p-1 rounded-md transition-colors shrink-0 ${
                  viewerPlaying
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'bg-[#5A8770] text-white hover:bg-[#4A705C]'
                }`}
              >
                {viewerPlaying ? <Pause size={10} /> : <Play size={10} />}
              </button>

              <button
                type="button"
                onClick={() => scrubTo(trimStart)}
                title="Jump to start"
                className="p-1 rounded-md text-slate-700 dark:text-[#9AA39C] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40 shrink-0"
              >
                <SkipBack size={10} />
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextLoop = !loop;
                  setLoop(nextLoop);
                  if (isStageSynced) pushStagePreview(effectiveViewerCal, { loop: nextLoop });
                }}
                title={loop ? 'Loop is On' : 'Loop is Off (plays once)'}
                className={`p-1 rounded-md transition-colors shrink-0 ${
                  loop
                    ? 'bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E]'
                    : 'text-slate-500 dark:text-[#849088] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Repeat size={10} />
              </button>

              <button
                type="button"
                onClick={() => scrubTo(Math.max(0, miniPlayhead - 0.02))}
                title="Step back 1 frame (←)"
                className="p-0.5 rounded text-slate-700 dark:text-[#9AA39C] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40 shrink-0"
              >
                <ChevronLeft size={11} />
              </button>

              <button
                type="button"
                onClick={() => scrubTo(Math.min(1, miniPlayhead + 0.02))}
                title="Step forward 1 frame (→)"
                className="p-0.5 rounded text-slate-700 dark:text-[#9AA39C] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40 shrink-0"
              >
                <ChevronRight size={11} />
              </button>

              <span className="h-3 w-[1px] bg-[#BAC4BB] dark:bg-[#2C352F] mx-0.5 shrink-0" aria-hidden="true" />

              {sortedMiniKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpPrevKey}
                  title="Previous keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronLeft size={10} />
                </button>
              )}

              <button
                type="button"
                onClick={handleAddMiniKeyAtPlayhead}
                title="Key current pose at playhead (K)"
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                  hasUnsavedMiniDraft
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : activeMiniKey
                    ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D]'
                    : 'text-slate-700 dark:text-[#C4CCC5] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40'
                }`}
              >
                <KeyRound size={9.5} />
                <span>{hasUnsavedMiniDraft ? 'Key*' : 'Key'}</span>
              </button>

              {activeMiniKey && (
                <button
                  type="button"
                  onClick={handleDeleteMiniKeyAtPlayhead}
                  title="Delete keyframe at playhead"
                  className="p-0.5 rounded text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 shrink-0"
                >
                  <Trash2 size={9.5} />
                </button>
              )}

              {canMirrorAtPlayhead && (
                <button
                  type="button"
                  onClick={handleMirrorMiniKeyAtPlayhead}
                  title="Mirror current playhead pose Left ↔ Right"
                  className="p-0.5 rounded text-slate-700 dark:text-[#C4CCC5] hover:text-[#856A28] dark:hover:text-[#DEC37E] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40 shrink-0"
                >
                  <FlipHorizontal2 size={10} />
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyMiniKey}
                title="Copy pose overlay at playhead (Ctrl/Cmd+C)"
                aria-label="Copy pose at playhead"
                className={`p-0.5 rounded transition-colors shrink-0 ${
                  clipboardFlash === 'copied'
                    ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:bg-[#BAC4BB]/25 dark:hover:bg-[#2C352F]/40 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {clipboardFlash === 'copied' ? <Check size={9.5} /> : <Copy size={9.5} />}
              </button>

              <button
                type="button"
                onClick={handlePasteMiniKey}
                disabled={!copiedMiniKey}
                title={
                  copiedMiniKey
                    ? `Paste ${copiedMiniKey.isNeutral ? 'neutral ' : ''}pose from ${Math.round(
                        copiedMiniKey.sourceTimeNorm * 100
                      )}%${
                        copiedMiniKey.sourceClipName !== (name.trim() || preset.name)
                          ? ` (${copiedMiniKey.sourceClipName})`
                          : ''
                      } (Ctrl/Cmd+V)`
                    : 'Paste copied pose (copy a pose first · Ctrl/Cmd+V)'
                }
                aria-label="Paste copied pose at playhead"
                className={`p-0.5 rounded border transition-colors shrink-0 ${
                  !copiedMiniKey
                    ? 'border-transparent text-slate-400 dark:text-[#556159] cursor-not-allowed'
                    : clipboardFlash === 'pasted'
                    ? 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/50'
                    : 'bg-[#DEC37E]/15 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]/45 hover:bg-[#DEC37E]/25'
                }`}
              >
                {clipboardFlash === 'pasted' ? (
                  <Check size={9.5} />
                ) : (
                  <ClipboardPaste size={9.5} />
                )}
              </button>

              {sortedMiniKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpNextKey}
                  title="Next keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronRight size={10} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setAutoKeyMini((v) => !v)}
                title={autoKeyMini ? 'Auto-Key is On' : 'Auto-Key is Off'}
                className={`px-1 py-0.5 rounded text-[10px] font-bold whitespace-nowrap transition-colors shrink-0 ${
                  autoKeyMini
                    ? 'bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E]'
                    : 'text-slate-500 dark:text-[#849088] hover:text-slate-800 dark:hover:text-[#C4CCC5]'
                }`}
              >
                Auto
              </button>
            </div>

            <span
              title={`${currentSec.toFixed(2)}s / ${safeDuration.toFixed(2)}s`}
              className="pl-1 text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9AA39C] whitespace-nowrap shrink-0"
            >
              {playheadPct}%
            </span>
          </div>

          <div className="space-y-1">
            <DesignerMiniTimelineScrubber
              value={miniPlayhead}
              onChange={scrubTo}
              ariaLabel="Animation mini timeline scrubber"
              hasUnsavedDraft={hasUnsavedMiniDraft}
              trimStart={trimStart}
              trimEnd={trimEnd}
              showTrimHandles
              trimStartTitle={`Trim Start: ${Math.round(trimStart * 100)}% (drag to trim clip start)`}
              trimEndTitle={`Trim End: ${Math.round(trimEnd * 100)}% (drag to trim clip end)`}
              onTrimStartChange={handleTrimStartChange}
              onTrimEndChange={handleTrimEndChange}
              keyframes={sortedMiniKeys.map((mk) => ({
                id: mk.id,
                timeNorm: mk.timeNorm,
                selected: activeMiniKey?.id === mk.id,
                title: `Keyframe at ${Math.round(mk.timeNorm * 100)}% (${(mk.timeNorm * safeDuration).toFixed(2)}s)`,
              }))}
              onSelectKeyframe={(kf) => scrubTo(kf.timeNorm)}
              keyframeLayout="below"
            />

            {(sortedMiniKeys.length > 0 || hasUnsavedMiniDraft || hasTrim) && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#849088] font-mono tabular-nums">
                  {hasTrim ? `Trim ${Math.round(trimStart * 100)}%–${Math.round(trimEnd * 100)}%` : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  {hasTrim && (
                    <button
                      type="button"
                      onClick={() => patchCal({ trimStartNorm: undefined, trimEndNorm: undefined })}
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E] transition-colors"
                    >
                      <RotateCcw size={9} />
                      <span>Full Range</span>
                    </button>
                  )}
                  {(sortedMiniKeys.length > 0 || hasUnsavedMiniDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftMiniPose(null);
                        patchCal({ miniKeys: undefined });
                      }}
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-slate-600 dark:text-[#9AA39C] hover:text-[#9A3C42] dark:hover:text-[#D9888D] hover:bg-[#B4535A]/10 transition-colors"
                    >
                      <Trash2 size={9} />
                      <span>Clear Keys ({sortedMiniKeys.length})</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Independently Scrollable Workflow-Ordered Controls */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2 space-y-1.5">
        {/* SECTION A: UNIFIED POSE SCULPT */}
        <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setPoseOpen((v) => !v)}
              aria-expanded={poseOpen}
              className="flex items-center gap-1.5 text-left min-w-0 hover:opacity-85 transition-opacity"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#DEC37E] shrink-0">
                {poseOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span>Pose Sculpt</span>
              </span>
            </button>

            <div className="inline-flex items-center rounded-md bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPoseScope('playhead');
                  setPoseOpen(true);
                }}
                title="Sculpt & keyframe pose at the current mini-timeline playhead"
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                  poseScope === 'playhead'
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                At {playheadPct}%
              </button>
              <button
                type="button"
                onClick={() => {
                  setPoseScope('clip');
                  setPoseOpen(true);
                }}
                title="Apply persistent body offset across the entire animation"
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                  poseScope === 'clip'
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Whole Clip
              </button>
            </div>
          </div>

          {poseOpen && (
            <div className="px-2 pb-2 pt-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2">
              <div
                role="tablist"
                aria-label="Body part regions"
                className="grid grid-cols-6 gap-0.5 rounded-lg bg-[#DCE3DA]/85 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-0.5"
              >
                {BODY_REGIONS.map((reg) => {
                  const isActive = bodyRegion === reg.id;
                  const edited = regionHasEdits(reg.id);
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setBodyRegion(reg.id)}
                      className={`relative px-0.5 py-1 rounded-md text-[10px] font-extrabold truncate transition-colors ${
                        isActive
                          ? 'bg-[#DEC37E] text-[#171C18] shadow-sm'
                          : 'text-slate-700 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#F3F5F2]'
                      }`}
                    >
                      <span>{reg.label}</span>
                      {edited && !isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-[#DEC37E]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {poseScope === 'playhead' && (
                <AnimPlayheadPoseSection
                  bodyRegion={bodyRegion}
                  armSide={armSide}
                  setArmSide={setArmSide}
                  handSide={handSide}
                  setHandSide={setHandSide}
                  legSide={legSide}
                  setLegSide={setLegSide}
                  setPoseScope={setPoseScope}
                  playheadPct={playheadPct}
                  sampledMiniPose={sampledMiniPose}
                  getMiniVec={getMiniVec}
                  getMiniBoneAngle={getMiniBoneAngle}
                  setMiniBoneAxis={setMiniBoneAxis}
                  setMiniPoseBonesAndHips={setMiniPoseBonesAndHips}
                  resetMiniRegion={resetMiniRegion}
                  regionHasEdits={regionHasEdits}
                />
              )}

              {poseScope === 'clip' && (
                <AnimWholeClipOffsetSection
                  bodyRegion={bodyRegion}
                  cal={cal}
                  patchCal={patchCal}
                  armSide={armSide}
                  setArmSide={setArmSide}
                  legSide={legSide}
                  setLegSide={setLegSide}
                  getJointVec={getJointVec}
                  setRoleAxis={setRoleAxis}
                  patchJointOffsets={patchJointOffsets}
                  openFineJoint={openFineJoint}
                  setOpenFineJoint={setOpenFineJoint}
                  selectedJoint={selectedJoint}
                  setSelectedJoint={setSelectedJoint}
                  modifiedJointKeys={modifiedJointKeys}
                  jointRot={jointRot}
                  jointPos={jointPos}
                  setJointRotAxis={setJointRotAxis}
                  setJointPosAxis={setJointPosAxis}
                />
              )}
            </div>
          )}
        </div>

        {/* SECTION B & C: MOTION CONTROLS & IMPORT FIX */}
        <AnimMotionAndImportFixSections
          motionControlsOpen={motionControlsOpen}
          setMotionControlsOpen={setMotionControlsOpen}
          importFixOpen={importFixOpen}
          setImportFixOpen={setImportFixOpen}
          cal={cal}
          patchCal={patchCal}
          preset={preset}
          safeDuration={safeDuration}
          setDurationSec={setDurationSec}
          isStageSynced={isStageSynced}
          pushStagePreview={pushStagePreview}
          effectiveViewerCal={effectiveViewerCal}
          handleAutoGround={handleAutoGround}
          defaultMask={defaultMask}
          setDefaultMask={setDefaultMask}
          activeMaskLabel={activeMaskLabel}
          isWalkOrRunSlot={isWalkOrRunSlot}
          displayBadge={displayBadge}
          formatBadge={formatBadge}
          name={name}
          setName={setName}
          onOpenMixer={onOpenMixer}
          buildResolvedUpdatedPreset={buildResolvedUpdatedPreset}
          resolveFinalCal={resolveFinalCal}
          sourceAssetId={sourceAssetId}
          canDelete={canDelete}
          handleDelete={handleDelete}
          characters={characters}
          resolvedCharId={resolvedCharId}
          setTargetCharId={setTargetCharId}
          category={category}
          handleSelectCategory={handleSelectCategory}
          anyCalEdits={anyCalEdits}
          setDraftMiniPose={setDraftMiniPose}
          setCal={setCal}
          setStatusMsg={setStatusMsg}
        />
      </div>

      {/* 3. Sticky Bottom Commit & Save Footer */}
      <div className="shrink-0 px-2 py-2 border-t border-[#BAC4BB] dark:border-[#2C352F] bg-[#DCE3DA]/80 dark:bg-[#0E110F]/95 space-y-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!resolvedCharId}
            onClick={handleCommit}
            className={`flex-1 min-w-0 py-2 px-2.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW} ${
              !resolvedCharId ? 'opacity-50' : ''
            }`}
          >
            <Plus size={12} className="shrink-0" />
            <span className="truncate">ADD TO TIMELINE</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveDefault(false)}
            title={hasUnsavedChanges ? 'Save tweaks as character default' : 'Saved as default'}
            className={`py-2 px-2.5 rounded-xl text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
              hasUnsavedChanges ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
            }`}
          >
            {hasUnsavedChanges ? <Save size={11} /> : <Check size={11} />}
            <span>{isSaving ? '...' : hasUnsavedChanges ? 'Save' : 'Saved'}</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveDefault(true)}
            title="Save a separate tuned copy in your motion library"
            className={`p-2 rounded-xl shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Copy size={11} />
          </button>
        </div>

        {statusMsg && (
          <div className="text-[10px] font-semibold text-[#2D4F3E] dark:text-[#DEC37E] text-center truncate">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};

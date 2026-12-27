import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FlipHorizontal2,
  KeyRound,
  Layers,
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
  type HandPoseState,
  type MotionImportCalibration,
  type MotionLibraryCategory,
  type MotionMiniTimelineKey,
  type MotionUpAxisFix,
  type StoryAnimationFormatBadge,
  type StoryAnimLayerMask,
  type StorySceneItem,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  StoryAssetSquareViewer,
  type StoryCustomAnimPreviewConfig,
} from '../StoryAssetSquareViewer';
import {
  getFormatBadgeStyle,
  type StoryAssetPreviewTarget,
} from '../storyHelpers';
import { LAYER_MASK_OPTIONS, sampleMiniKeyOverlay } from '../storyLayerCurveHelpers';
import {
  normalizeStoryHandGripValue,
  StoryHandGripControllerCard,
} from './StoryHandGripControllerCard';
import { SliderNumericPair } from './StoryRightShared';
import { StoryWalkGaitControls } from './StoryWalkGaitControls';

export interface StoryAnimPreviewState {
  active: boolean;
  characterId: string;
  preset: CustomMotionPreset;
  calibration: MotionImportCalibration;
  playing: boolean;
  timeNorm: number;
  loop: boolean;
}

type PoseScope = 'playhead' | 'clip';
type BodyRegionId = 'quick' | 'head' | 'arms' | 'hands' | 'legs' | 'torso';
type SideChoice = 'left' | 'both' | 'right';

const BODY_REGIONS: ReadonlyArray<{ id: BodyRegionId; label: string }> = [
  { id: 'quick', label: 'Quick' },
  { id: 'head', label: 'Head' },
  { id: 'arms', label: 'Arms' },
  { id: 'hands', label: 'Hands' },
  { id: 'legs', label: 'Legs' },
  { id: 'torso', label: 'Torso' },
];

const JOINT_OFFSET_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'head', label: 'Head' },
  { id: 'neck', label: 'Neck' },
  { id: 'rightShoulder', label: 'Right Shoulder' },
  { id: 'rightUpperArm', label: 'Right Upper Arm' },
  { id: 'rightLowerArm', label: 'Right Forearm / Elbow' },
  { id: 'rightHand', label: 'Right Hand / Weapon' },
  { id: 'leftShoulder', label: 'Left Shoulder' },
  { id: 'leftUpperArm', label: 'Left Upper Arm' },
  { id: 'leftLowerArm', label: 'Left Forearm / Elbow' },
  { id: 'leftHand', label: 'Left Hand' },
  { id: 'rightUpperLeg', label: 'Right Thigh' },
  { id: 'rightLowerLeg', label: 'Right Shin / Knee' },
  { id: 'rightFoot', label: 'Right Foot / Ankle' },
  { id: 'leftUpperLeg', label: 'Left Thigh' },
  { id: 'leftLowerLeg', label: 'Left Shin / Knee' },
  { id: 'leftFoot', label: 'Left Foot / Ankle' },
  { id: 'chest', label: 'Chest' },
  { id: 'spine', label: 'Spine' },
  { id: 'hips', label: 'Hips / Pelvis' },
];

const UP_AXIS_OPTIONS: Array<{ id: MotionUpAxisFix; label: string }> = [
  { id: 'yUp', label: 'Y-Up' },
  { id: 'zUpNeg90', label: 'Z -90°' },
  { id: 'zUpPos90', label: 'Z +90°' },
  { id: 'flip180', label: 'Flip 180°' },
];

const MIRROR_BONE_PAIRS: ReadonlyArray<[string, string]> = [
  ['leftShoulder', 'rightShoulder'],
  ['leftUpperArm', 'rightUpperArm'],
  ['leftLowerArm', 'rightLowerArm'],
  ['leftHand', 'rightHand'],
  ['leftUpperLeg', 'rightUpperLeg'],
  ['leftLowerLeg', 'rightLowerLeg'],
  ['leftFoot', 'rightFoot'],
];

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

function hasVecEdits(v?: [number, number, number] | null): boolean {
  if (!v) return false;
  return Math.abs(v[0] ?? 0) > 0.05 || Math.abs(v[1] ?? 0) > 0.05 || Math.abs(v[2] ?? 0) > 0.05;
}

function hasHeadCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.headTiltDeg ?? 0) > 0.05 ||
    hasVecEdits(c.jointOffsets?.head) ||
    hasVecEdits(c.jointOffsets?.neck)
  );
}

function hasArmCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.armSpreadDeg ?? 0) > 0.05 ||
    Math.abs(c.shoulderSpreadDeg ?? 0) > 0.05 ||
    Math.abs(c.leftArmOutDeg ?? 0) > 0.05 ||
    Math.abs(c.rightArmOutDeg ?? 0) > 0.05 ||
    Math.abs(c.leftArmFwdDeg ?? 0) > 0.05 ||
    Math.abs(c.rightArmFwdDeg ?? 0) > 0.05 ||
    hasVecEdits(c.jointOffsets?.leftUpperArm) ||
    hasVecEdits(c.jointOffsets?.rightUpperArm) ||
    hasVecEdits(c.jointOffsets?.leftLowerArm) ||
    hasVecEdits(c.jointOffsets?.rightLowerArm)
  );
}

function hasHandCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.leftWristBendDeg ?? 0) > 0.05 ||
    Math.abs(c.leftWristRotateDeg ?? 0) > 0.05 ||
    Math.abs(c.rightWristBendDeg ?? 0) > 0.05 ||
    Math.abs(c.rightWristRotateDeg ?? 0) > 0.05 ||
    Boolean(c.handPoses?.left || c.handPoses?.right)
  );
}

function hasLegCalEdits(c: MotionImportCalibration): boolean {
  return (
    hasVecEdits(c.jointOffsets?.leftUpperLeg) ||
    hasVecEdits(c.jointOffsets?.rightUpperLeg) ||
    hasVecEdits(c.jointOffsets?.leftLowerLeg) ||
    hasVecEdits(c.jointOffsets?.rightLowerLeg) ||
    hasVecEdits(c.jointOffsets?.leftFoot) ||
    hasVecEdits(c.jointOffsets?.rightFoot)
  );
}

function hasTorsoCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.torsoLeanDeg ?? 0) > 0.05 ||
    (c.intensity !== undefined && Math.abs(c.intensity - 1) > 0.01) ||
    hasVecEdits(c.jointOffsets?.chest) ||
    hasVecEdits(c.jointOffsets?.spine) ||
    hasVecEdits(c.jointOffsets?.hips)
  );
}

function hasImportFixEdits(c: MotionImportCalibration): boolean {
  return (
    Boolean(c.upAxisMode && c.upAxisMode !== 'yUp') ||
    Math.abs(c.facingYawDeg ?? 0) > 0.5 ||
    Boolean(c.lockRootXZ) ||
    Boolean(c.lockRootY) ||
    (c.bobScale !== undefined && Math.abs(c.bobScale - 1) > 0.01) ||
    (c.hipRotationWeight !== undefined && Math.abs(c.hipRotationWeight - 1) > 0.01)
  );
}

function hasJointTableEdits(c: MotionImportCalibration): boolean {
  return (
    Object.keys(c.jointOffsets ?? {}).length > 0 ||
    Object.keys(c.jointPosOffsets ?? {}).length > 0
  );
}

function hasAnyCalEdits(c: MotionImportCalibration): boolean {
  return (
    hasHeadCalEdits(c) ||
    hasArmCalEdits(c) ||
    hasHandCalEdits(c) ||
    hasLegCalEdits(c) ||
    hasTorsoCalEdits(c) ||
    hasJointTableEdits(c) ||
    hasImportFixEdits(c) ||
    Boolean(c.mirror) ||
    Boolean(c.reverse) ||
    Boolean(c.walkGait) ||
    Boolean(c.miniKeys && c.miniKeys.length > 0) ||
    (c.speed !== undefined && Math.abs(c.speed - 1) > 0.01) ||
    Math.abs(c.groundOffsetY ?? 0) > 0.002 ||
    (c.trimStartNorm !== undefined && c.trimStartNorm > 0.005) ||
    (c.trimEndNorm !== undefined && c.trimEndNorm < 0.995)
  );
}

function normalizeCalibrationForCompare(
  cal?: MotionImportCalibration | null
): Record<string, unknown> {
  if (!cal) return {};
  const entries = Object.entries(cal)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b));
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    if (k === 'jointOffsets' || k === 'jointPosOffsets') {
      const rec = v as Record<string, unknown>;
      const subEntries = Object.entries(rec)
        .filter(([, sv]) => sv !== undefined && sv !== null)
        .sort(([sa], [sb]) => sa.localeCompare(sb));
      if (subEntries.length > 0) {
        out[k] = Object.fromEntries(subEntries);
      }
    } else if (k === 'handPoses') {
      const hp = v as Record<string, unknown>;
      const sub: Record<string, unknown> = {};
      if (hp.left) sub.left = hp.left;
      if (hp.right) sub.right = hp.right;
      if (Object.keys(sub).length > 0) out[k] = sub;
    } else if (k === 'miniKeys') {
      const arr = v as MotionMiniTimelineKey[];
      if (arr.length > 0) {
        out[k] = [...arr]
          .sort((a, b) => a.timeNorm - b.timeNorm)
          .map((mk) => ({
            timeNorm: Number(mk.timeNorm.toFixed(3)),
            bones: mk.bones,
            hipsOffsetY: mk.hipsOffsetY ?? 0,
          }));
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

function buildInspectorSignature(opts: {
  name: string;
  duration: number;
  category: MotionLibraryCategory;
  loop: boolean;
  defaultMask: StoryAnimLayerMask;
  cal?: MotionImportCalibration | null;
}): string {
  return JSON.stringify({
    name: opts.name.trim(),
    duration: Number(opts.duration.toFixed(2)),
    category: opts.category,
    loop: opts.loop,
    defaultMask: opts.defaultMask,
    cal: normalizeCalibrationForCompare(opts.cal),
  });
}

const MINI_KEY_SNAP_TOL = 0.025;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function cleanBonesMap(
  bones: Partial<Record<string, [number, number, number]>>
): Partial<Record<string, [number, number, number]>> {
  const out: Partial<Record<string, [number, number, number]>> = {};
  for (const [role, rot] of Object.entries(bones)) {
    if (!rot) continue;
    const rx = round1(rot[0] ?? 0);
    const ry = round1(rot[1] ?? 0);
    const rz = round1(rot[2] ?? 0);
    if (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05 || Math.abs(rz) > 0.05) {
      out[role] = [rx, ry, rz];
    }
  }
  return out;
}

function mirrorBonesMap(
  bones: Partial<Record<string, [number, number, number]>>
): Partial<Record<string, [number, number, number]>> {
  const out: Partial<Record<string, [number, number, number]>> = {};
  const paired = new Set<string>();
  for (const [leftRole, rightRole] of MIRROR_BONE_PAIRS) {
    paired.add(leftRole);
    paired.add(rightRole);
    const l = bones[leftRole];
    const r = bones[rightRole];
    if (r) out[leftRole] = [r[0], -r[1], -r[2]];
    if (l) out[rightRole] = [l[0], -l[1], -l[2]];
  }
  for (const [role, rot] of Object.entries(bones)) {
    if (!rot || paired.has(role)) continue;
    out[role] = [rot[0], -rot[1], -rot[2]];
  }
  return cleanBonesMap(out);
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

  // Visual trim handle dragging state on the mini timeline bar
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [draggingTrim, setDraggingTrim] = useState<'start' | 'end' | null>(null);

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

  // Handle dragging visual Trim In / Trim Out brackets directly on the mini timeline bar
  useEffect(() => {
    if (!draggingTrim) return;
    const onMove = (e: PointerEvent) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const snapped = Math.round(ratio * 100) / 100;
      if (draggingTrim === 'start') {
        const nextStart = Math.min(trimEnd - 0.05, snapped);
        const clampedStart = nextStart <= 0.005 ? undefined : nextStart;
        setCal((prev) => {
          const next = { ...prev, trimStartNorm: clampedStart };
          if (isStageSynced) pushStagePreview(buildPreviewCal(next), { playing: false, timeNorm: nextStart });
          return next;
        });
        setViewerPlaying(false);
        setMiniPlayhead(nextStart);
      } else {
        const nextEnd = Math.max(trimStart + 0.05, snapped);
        const clampedEnd = nextEnd >= 0.995 ? undefined : nextEnd;
        setCal((prev) => {
          const next = { ...prev, trimEndNorm: clampedEnd };
          if (isStageSynced) pushStagePreview(buildPreviewCal(next), { playing: false, timeNorm: nextEnd });
          return next;
        });
        setViewerPlaying(false);
        setMiniPlayhead(nextEnd);
      }
    };
    const onUp = () => setDraggingTrim(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingTrim, trimStart, trimEnd, isStageSynced, pushStagePreview, buildPreviewCal]);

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

  // Global (Whole Clip) joint helpers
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

  // Per-region edit dot indicators for current scope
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

  // Flush any unsaved draft pose into cal before saving or committing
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

  // Build viewfinder preview target & customAnimPreview config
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
      <div className="shrink-0 p-2 pb-1.5 border-b-2 border-[#365B43]/80 bg-[#C8DEC4]/45 dark:bg-[#0B1710]/85 space-y-1">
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
              {/* Bottom-left: Stage Sync toggle + Smart Auto-Ground snap badge */}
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
                    className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-1 backdrop-blur-sm border transition-colors ${
                      isStageSynced
                        ? 'bg-[#F3C454] text-[#0E2417] border-[#F3C454]'
                        : 'bg-[#0A1F13]/80 text-[#DCE8DC]/85 hover:text-[#F4EFE4] border-[#365B43]'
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
                    className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-0.5 bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-300/60 backdrop-blur-sm shadow-sm transition-colors"
                  >
                    <ArrowDownToLine size={9.5} />
                    <span>Snap Floor</span>
                  </button>
                )}
              </div>

              {/* Bottom-right: Hold-to-Compare Before/After (appears only once edits exist) */}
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
                  className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-1 select-none backdrop-blur-sm border transition-colors ${
                    comparingOriginal
                      ? 'bg-[#F3C454] text-[#0E2417] border-[#F3C454]'
                      : 'bg-[#0A1F13]/80 text-[#DCE8DC]/90 hover:text-white border-[#365B43]'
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
        <div className="rounded-lg bg-[#D1E2CE]/85 dark:bg-[#0F1C14] border border-[#365B43] px-1.5 py-1 space-y-1">
          {/* Row 1: Transport + Frame Step + Keying + Timecode */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                title={viewerPlaying ? 'Pause preview (Space)' : 'Play preview (Space)'}
                className={`p-1 rounded-md transition-colors shrink-0 ${
                  viewerPlaying
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : 'bg-[#2E7D4F] text-white hover:bg-[#35915B]'
                }`}
              >
                {viewerPlaying ? <Pause size={10} /> : <Play size={10} />}
              </button>

              <button
                type="button"
                onClick={() => scrubTo(trimStart)}
                title="Jump to start"
                className="p-1 rounded-md text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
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
                    ? 'bg-[#F3C454]/25 text-amber-900 dark:text-[#F3C454]'
                    : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Repeat size={10} />
              </button>

              <button
                type="button"
                onClick={() => scrubTo(Math.max(0, miniPlayhead - 0.02))}
                title="Step back 1 frame (←)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
              >
                <ChevronLeft size={11} />
              </button>

              <button
                type="button"
                onClick={() => scrubTo(Math.min(1, miniPlayhead + 0.02))}
                title="Step forward 1 frame (→)"
                className="p-0.5 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
              >
                <ChevronRight size={11} />
              </button>

              <span className="h-3 w-[1px] bg-[#365B43]/40 mx-0.5 shrink-0" aria-hidden="true" />

              {sortedMiniKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpPrevKey}
                  title="Previous keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronLeft size={10} />
                </button>
              )}

              <button
                type="button"
                onClick={handleAddMiniKeyAtPlayhead}
                title="Key current pose at playhead (K)"
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 whitespace-nowrap transition-colors shrink-0 ${
                  hasUnsavedMiniDraft
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : activeMiniKey
                    ? 'bg-emerald-600/25 text-emerald-900 dark:text-[#4ADE80]'
                    : 'text-slate-700 dark:text-[#B8CCB9] hover:bg-[#365B43]/20'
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
                  className="p-0.5 rounded text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 shrink-0"
                >
                  <Trash2 size={9.5} />
                </button>
              )}

              {canMirrorAtPlayhead && (
                <button
                  type="button"
                  onClick={handleMirrorMiniKeyAtPlayhead}
                  title="Mirror current playhead pose Left ↔ Right"
                  className="p-0.5 rounded text-slate-700 dark:text-[#B8CCB9] hover:text-[#F3C454] hover:bg-[#365B43]/20 shrink-0"
                >
                  <FlipHorizontal2 size={10} />
                </button>
              )}

              {sortedMiniKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleJumpNextKey}
                  title="Next keyframe"
                  className="p-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ChevronRight size={10} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setAutoKeyMini((v) => !v)}
                title={autoKeyMini ? 'Auto-Key is On' : 'Auto-Key is Off'}
                className={`px-1 py-0.5 rounded text-[9px] font-bold whitespace-nowrap transition-colors shrink-0 ${
                  autoKeyMini
                    ? 'bg-[#F3C454]/25 text-amber-900 dark:text-[#F3C454]'
                    : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-800 dark:hover:text-[#C5D8CB]'
                }`}
              >
                Auto
              </button>
            </div>

            <span
              title={`${currentSec.toFixed(2)}s / ${safeDuration.toFixed(2)}s`}
              className="pl-1 text-[9.5px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] whitespace-nowrap shrink-0"
            >
              {playheadPct}%
            </span>
          </div>

          {/* Row 2: Scrubbable Bar with Visual Trim In/Out Brackets + Keyframe Diamonds */}
          <div className="space-y-0.5">
            <div ref={trackRef} className="relative h-4 flex items-center select-none">
              {/* Base Track */}
              <div className="w-full h-1.5 rounded-full bg-[#B7CEB4] dark:bg-[#1A2E21] overflow-hidden relative">
                {/* Dimmed trimmed-out left region */}
                {trimStart > 0.005 && (
                  <div
                    style={{ left: 0, width: `${trimStart * 100}%` }}
                    className="absolute top-0 bottom-0 bg-slate-900/45 dark:bg-black/60"
                  />
                )}
                {/* Active range fill up to playhead */}
                <div
                  style={{
                    left: `${trimStart * 100}%`,
                    width: `${Math.max(0, Math.min(trimEnd, miniPlayhead) - trimStart) * 100}%`,
                  }}
                  className="absolute top-0 bottom-0 bg-[#2E7D4F] dark:bg-[#4ADE80]"
                />
                {/* Dimmed trimmed-out right region */}
                {trimEnd < 0.995 && (
                  <div
                    style={{ left: `${trimEnd * 100}%`, right: 0 }}
                    className="absolute top-0 bottom-0 bg-slate-900/45 dark:bg-black/60"
                  />
                )}
              </div>

              {/* Scrubber Range Input */}
              <input
                type="range"
                aria-label="Animation mini timeline scrubber"
                min={0}
                max={1}
                step={0.005}
                value={miniPlayhead}
                onChange={(e) => scrubTo(parseFloat(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
              />

              {/* Visual Trim In Handle */}
              <button
                type="button"
                aria-label="Drag trim start"
                title={`Trim Start: ${Math.round(trimStart * 100)}% (drag to trim clip start)`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingTrim('start');
                }}
                style={{ left: `calc(${trimStart * 100}% - 3px)` }}
                className={`absolute z-20 w-1.5 h-3.5 rounded-l-sm border cursor-ew-resize transition-colors ${
                  draggingTrim === 'start' || trimStart > 0.005
                    ? 'bg-[#F3C454] border-[#0E2417]'
                    : 'bg-[#365B43]/70 border-[#1C3B29] hover:bg-[#F3C454]'
                }`}
              />

              {/* Visual Trim Out Handle */}
              <button
                type="button"
                aria-label="Drag trim end"
                title={`Trim End: ${Math.round(trimEnd * 100)}% (drag to trim clip end)`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingTrim('end');
                }}
                style={{ left: `calc(${trimEnd * 100}% - 3px)` }}
                className={`absolute z-20 w-1.5 h-3.5 rounded-r-sm border cursor-ew-resize transition-colors ${
                  draggingTrim === 'end' || trimEnd < 0.995
                    ? 'bg-[#F3C454] border-[#0E2417]'
                    : 'bg-[#365B43]/70 border-[#1C3B29] hover:bg-[#F3C454]'
                }`}
              />

              {/* Playhead Thumb */}
              <span
                aria-hidden="true"
                style={{ left: `calc(${miniPlayhead * 100}% - 4px)` }}
                className={`pointer-events-none absolute z-10 w-2 h-3 rounded-sm border shadow-sm ${
                  hasUnsavedMiniDraft
                    ? 'bg-[#F3C454] border-[#0E2417]'
                    : 'bg-[#F4EFE4] dark:bg-white border-[#1C3B29]'
                }`}
              />
            </div>

            {/* Keyframe Diamond Track (shown only when keys exist) */}
            {sortedMiniKeys.length > 0 && (
              <div className="relative h-3 flex items-center">
                <div className="w-full h-[1px] bg-[#365B43]/30" />
                <span
                  aria-hidden="true"
                  style={{ left: `${miniPlayhead * 100}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-[1px] bg-[#2E7D4F]/60 dark:bg-[#4ADE80]/50"
                />
                {sortedMiniKeys.map((mk) => {
                  const isSelected = activeMiniKey?.id === mk.id;
                  return (
                    <button
                      key={mk.id}
                      type="button"
                      onClick={() => scrubTo(mk.timeNorm)}
                      title={`Keyframe at ${Math.round(mk.timeNorm * 100)}% (${(mk.timeNorm * safeDuration).toFixed(2)}s)`}
                      style={{ left: `calc(${mk.timeNorm * 100}% - 4.5px)` }}
                      className={`absolute w-2 h-2 rotate-45 transition-transform hover:scale-125 ${
                        isSelected
                          ? 'bg-[#F3C454] ring-1 ring-[#F3C454]/60 border border-[#0E2417] z-10 scale-110'
                          : 'bg-[#E5A92D] border border-[#0E2417]/80 opacity-90'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            {/* Contextual 1-line Reset Strip (appears only when keys or trim exist) */}
            {(sortedMiniKeys.length > 0 || hasUnsavedMiniDraft || hasTrim) && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[9px] font-bold">
                <span className="text-slate-600 dark:text-[#8CA896] font-mono tabular-nums">
                  {hasTrim ? `Trim ${Math.round(trimStart * 100)}%–${Math.round(trimEnd * 100)}%` : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  {hasTrim && (
                    <button
                      type="button"
                      onClick={() => patchCal({ trimStartNorm: undefined, trimEndNorm: undefined })}
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454] transition-colors"
                    >
                      <RotateCcw size={8.5} />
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
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-slate-600 dark:text-[#9CB0A3] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 size={8.5} />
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
        {/* SECTION A: UNIFIED POSE SCULPT (Body-Part Picker + At Playhead vs Whole Clip Scope) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setPoseOpen((v) => !v)}
              aria-expanded={poseOpen}
              className="flex items-center gap-1.5 text-left min-w-0 hover:opacity-85 transition-opacity"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] shrink-0">
                {poseOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span>Pose Sculpt</span>
              </span>
            </button>

            {/* 2-Way Scope Switch: This Moment (Keyed) vs Whole Clip (Offset) */}
            <div className="inline-flex items-center rounded-md bg-[#E6F0E4] dark:bg-[#09120D] border border-[#365B43]/80 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPoseScope('playhead');
                  setPoseOpen(true);
                }}
                title="Sculpt & keyframe pose at the current mini-timeline playhead"
                className={`px-1.5 py-0.5 rounded text-[9px] font-black whitespace-nowrap transition-colors ${
                  poseScope === 'playhead'
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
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
                className={`px-1.5 py-0.5 rounded text-[9px] font-black whitespace-nowrap transition-colors ${
                  poseScope === 'clip'
                    ? 'bg-[#F3C454] text-[#0E2417]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Whole Clip
              </button>
            </div>
          </div>

          {poseOpen && (
            <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-2">
              {/* 1-Row Body-Part Region Picker */}
              <div
                role="tablist"
                aria-label="Body part regions"
                className="grid grid-cols-6 gap-0.5 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#0A140E] border border-[#365B43]/80 p-0.5"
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
                      className={`relative px-0.5 py-1 rounded-md text-[9px] font-black truncate transition-colors ${
                        isActive
                          ? 'bg-[#F3C454] text-[#0D1A12] shadow-sm'
                          : 'text-slate-700 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#F4EFE4]'
                      }`}
                    >
                      <span>{reg.label}</span>
                      {edited && !isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-[#F3C454]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* --- SCOPE 1: AT PLAYHEAD (KEYED POSE) --- */}
              {poseScope === 'playhead' && (
                <div className="space-y-1.5">
                  {bodyRegion === 'quick' && (
                    <>
                      <SliderNumericPair
                        label="Head Turn (L / R)"
                        value={getMiniBoneAngle('head', 1)}
                        min={-75}
                        max={75}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('head', 1, v)}
                      />
                      <SliderNumericPair
                        label="Head Tilt (U / D)"
                        value={getMiniBoneAngle('head', 0)}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('head', 0, v)}
                      />
                      <SliderNumericPair
                        label="Torso Lean (Fwd / Back)"
                        value={getMiniBoneAngle('spine', 0)}
                        min={-55}
                        max={65}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('spine', 0, v)}
                      />
                      <SliderNumericPair
                        label="Arms Raise (Both)"
                        value={Math.round(
                          (getMiniBoneAngle('leftUpperArm', 0) + getMiniBoneAngle('rightUpperArm', 0)) * 0.5
                        )}
                        min={-130}
                        max={90}
                        step={1}
                        unit="°"
                        onChange={(v) => {
                          const l = getMiniVec('leftUpperArm');
                          const r = getMiniVec('rightUpperArm');
                          setMiniPoseBonesAndHips({
                            leftUpperArm: [v, l[1], l[2]],
                            rightUpperArm: [v, r[1], r[2]],
                          });
                        }}
                      />
                      <SliderNumericPair
                        label="Legs Lift (Both)"
                        value={Math.round(
                          (getMiniBoneAngle('leftUpperLeg', 0) + getMiniBoneAngle('rightUpperLeg', 0)) * 0.5
                        )}
                        min={-105}
                        max={70}
                        step={1}
                        unit="°"
                        onChange={(v) => {
                          const l = getMiniVec('leftUpperLeg');
                          const r = getMiniVec('rightUpperLeg');
                          setMiniPoseBonesAndHips({
                            leftUpperLeg: [v, l[1], l[2]],
                            rightUpperLeg: [v, r[1], r[2]],
                          });
                        }}
                      />
                      <SliderNumericPair
                        label="Hips Height (Y)"
                        value={sampledMiniPose.hipsOffsetY}
                        min={-0.65}
                        max={0.65}
                        step={0.01}
                        unit="m"
                        onChange={(v) => setMiniPoseBonesAndHips({}, v)}
                      />
                    </>
                  )}

                  {bodyRegion === 'head' && (
                    <>
                      <SliderNumericPair
                        label="Head Nod (Pitch)"
                        value={getMiniBoneAngle('head', 0)}
                        min={-55}
                        max={55}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('head', 0, v)}
                      />
                      <SliderNumericPair
                        label="Head Turn (L / R)"
                        value={getMiniBoneAngle('head', 1)}
                        min={-80}
                        max={80}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('head', 1, v)}
                      />
                      <SliderNumericPair
                        label="Head Side Tilt"
                        value={getMiniBoneAngle('head', 2)}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('head', 2, v)}
                      />
                      <SliderNumericPair
                        label="Neck Pitch"
                        value={getMiniBoneAngle('neck', 0)}
                        min={-35}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('neck', 0, v)}
                      />
                      <SliderNumericPair
                        label="Neck Turn (L / R)"
                        value={getMiniBoneAngle('neck', 1)}
                        min={-45}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('neck', 1, v)}
                      />
                      {regionHasEdits('head') && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => resetMiniRegion(['head', 'neck'])}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                          >
                            <RotateCcw size={9} />
                            <span>Reset Head at {playheadPct}%</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {bodyRegion === 'arms' && (() => {
                    const lU = getMiniVec('leftUpperArm');
                    const rU = getMiniVec('rightUpperArm');
                    const lL = getMiniVec('leftLowerArm');
                    const rL = getMiniVec('rightLowerArm');
                    const liftVal =
                      armSide === 'left'
                        ? lU[0]
                        : armSide === 'right'
                        ? rU[0]
                        : Math.round((lU[0] + rU[0]) * 0.5);
                    const spreadVal =
                      armSide === 'left'
                        ? lU[2]
                        : armSide === 'right'
                        ? -rU[2]
                        : Math.round((lU[2] - rU[2]) * 0.5);
                    const twistVal =
                      armSide === 'left'
                        ? lU[1]
                        : armSide === 'right'
                        ? -rU[1]
                        : Math.round((lU[1] - rU[1]) * 0.5);
                    const elbowVal =
                      armSide === 'left'
                        ? lL[0]
                        : armSide === 'right'
                        ? rL[0]
                        : Math.round((lL[0] + rL[0]) * 0.5);

                    return (
                      <>
                        <div className="flex items-center gap-1">
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(['left', 'both', 'right'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setArmSide(s)}
                                className={`py-0.5 rounded text-[9px] font-black capitalize ${EMBOSSED_TAB_BASE} ${
                                  armSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                          {armSide !== 'both' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (armSide === 'left') {
                                  setMiniPoseBonesAndHips({
                                    rightUpperArm: [lU[0], -lU[1], -lU[2]],
                                    rightLowerArm: [lL[0], -lL[1], -lL[2]],
                                  });
                                } else {
                                  setMiniPoseBonesAndHips({
                                    leftUpperArm: [rU[0], -rU[1], -rU[2]],
                                    leftLowerArm: [rL[0], -rL[1], -rL[2]],
                                  });
                                }
                              }}
                              title={`Copy ${armSide} arm to opposite side`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#15251B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] inline-flex items-center gap-0.5 shrink-0"
                            >
                              <FlipHorizontal2 size={9} />
                              <span>Match</span>
                            </button>
                          )}
                        </div>
                        <SliderNumericPair
                          label="Arm Raise / Swing"
                          value={liftVal}
                          min={-140}
                          max={95}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 0, v);
                            else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftUpperArm: [v, lU[1], lU[2]],
                                rightUpperArm: [v, rU[1], rU[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Arm Out / In"
                          value={spreadVal}
                          min={-65}
                          max={95}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 2, v);
                            else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 2, -v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftUpperArm: [lU[0], lU[1], v],
                                rightUpperArm: [rU[0], rU[1], -v],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Upper Arm Twist"
                          value={twistVal}
                          min={-90}
                          max={90}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setMiniBoneAxis('leftUpperArm', 1, v);
                            else if (armSide === 'right') setMiniBoneAxis('rightUpperArm', 1, -v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftUpperArm: [lU[0], v, lU[2]],
                                rightUpperArm: [rU[0], -v, rU[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Elbow Bend"
                          value={elbowVal}
                          min={-130}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setMiniBoneAxis('leftLowerArm', 0, v);
                            else if (armSide === 'right') setMiniBoneAxis('rightLowerArm', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftLowerArm: [v, lL[1], lL[2]],
                                rightLowerArm: [v, rL[1], rL[2]],
                              });
                            }
                          }}
                        />
                        {regionHasEdits('arms') && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                resetMiniRegion([
                                  'leftUpperArm',
                                  'rightUpperArm',
                                  'leftLowerArm',
                                  'rightLowerArm',
                                ])
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Arms at {playheadPct}%</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {bodyRegion === 'hands' && (() => {
                    const lH = getMiniVec('leftHand');
                    const rH = getMiniVec('rightHand');
                    const pitch =
                      handSide === 'left'
                        ? lH[0]
                        : handSide === 'right'
                        ? rH[0]
                        : Math.round((lH[0] + rH[0]) * 0.5);
                    const twist =
                      handSide === 'left'
                        ? lH[1]
                        : handSide === 'right'
                        ? -rH[1]
                        : Math.round((lH[1] - rH[1]) * 0.5);
                    const tilt =
                      handSide === 'left'
                        ? lH[2]
                        : handSide === 'right'
                        ? -rH[2]
                        : Math.round((lH[2] - rH[2]) * 0.5);

                    return (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {(['left', 'both', 'right'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setHandSide(s)}
                              className={`py-0.5 rounded text-[9px] font-black capitalize ${EMBOSSED_TAB_BASE} ${
                                handSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                        <SliderNumericPair
                          label="Wrist Bend"
                          value={pitch}
                          min={-75}
                          max={75}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (handSide === 'left') setMiniBoneAxis('leftHand', 0, v);
                            else if (handSide === 'right') setMiniBoneAxis('rightHand', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftHand: [v, lH[1], lH[2]],
                                rightHand: [v, rH[1], rH[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Wrist Twist"
                          value={twist}
                          min={-90}
                          max={90}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (handSide === 'left') setMiniBoneAxis('leftHand', 1, v);
                            else if (handSide === 'right') setMiniBoneAxis('rightHand', 1, -v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftHand: [lH[0], v, lH[2]],
                                rightHand: [rH[0], -v, rH[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Wrist Side Tilt"
                          value={tilt}
                          min={-55}
                          max={55}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (handSide === 'left') setMiniBoneAxis('leftHand', 2, v);
                            else if (handSide === 'right') setMiniBoneAxis('rightHand', 2, -v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftHand: [lH[0], lH[1], v],
                                rightHand: [rH[0], rH[1], -v],
                              });
                            }
                          }}
                        />
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={() => setPoseScope('clip')}
                            className="text-[9.5px] font-bold text-amber-800 dark:text-[#F3C454] hover:underline"
                          >
                            Edit Finger Grips (Whole Clip) →
                          </button>
                          {regionHasEdits('hands') && (
                            <button
                              type="button"
                              onClick={() => resetMiniRegion(['leftHand', 'rightHand'])}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </>
                    );
                  })()}

                  {bodyRegion === 'legs' && (() => {
                    const lU = getMiniVec('leftUpperLeg');
                    const rU = getMiniVec('rightUpperLeg');
                    const lK = getMiniVec('leftLowerLeg');
                    const rK = getMiniVec('rightLowerLeg');
                    const lF = getMiniVec('leftFoot');
                    const rF = getMiniVec('rightFoot');

                    const thighLift =
                      legSide === 'left'
                        ? lU[0]
                        : legSide === 'right'
                        ? rU[0]
                        : Math.round((lU[0] + rU[0]) * 0.5);
                    const thighOut =
                      legSide === 'left'
                        ? lU[2]
                        : legSide === 'right'
                        ? -rU[2]
                        : Math.round((lU[2] - rU[2]) * 0.5);
                    const kneeBend =
                      legSide === 'left'
                        ? lK[0]
                        : legSide === 'right'
                        ? rK[0]
                        : Math.round((lK[0] + rK[0]) * 0.5);
                    const anklePitch =
                      legSide === 'left'
                        ? lF[0]
                        : legSide === 'right'
                        ? rF[0]
                        : Math.round((lF[0] + rF[0]) * 0.5);

                    return (
                      <>
                        <div className="flex items-center gap-1">
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(['left', 'both', 'right'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setLegSide(s)}
                                className={`py-0.5 rounded text-[9px] font-black capitalize ${EMBOSSED_TAB_BASE} ${
                                  legSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                          {legSide !== 'both' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (legSide === 'left') {
                                  setMiniPoseBonesAndHips({
                                    rightUpperLeg: [lU[0], -lU[1], -lU[2]],
                                    rightLowerLeg: [lK[0], -lK[1], -lK[2]],
                                    rightFoot: [lF[0], -lF[1], -lF[2]],
                                  });
                                } else {
                                  setMiniPoseBonesAndHips({
                                    leftUpperLeg: [rU[0], -rU[1], -rU[2]],
                                    leftLowerLeg: [rK[0], -rK[1], -rK[2]],
                                    leftFoot: [rF[0], -rF[1], -rF[2]],
                                  });
                                }
                              }}
                              title={`Copy ${legSide} leg to opposite side`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#15251B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] inline-flex items-center gap-0.5 shrink-0"
                            >
                              <FlipHorizontal2 size={9} />
                              <span>Match</span>
                            </button>
                          )}
                        </div>
                        <SliderNumericPair
                          label="Thigh Lift / Back"
                          value={thighLift}
                          min={-115}
                          max={75}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setMiniBoneAxis('leftUpperLeg', 0, v);
                            else if (legSide === 'right') setMiniBoneAxis('rightUpperLeg', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftUpperLeg: [v, lU[1], lU[2]],
                                rightUpperLeg: [v, rU[1], rU[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Thigh Spread Out"
                          value={thighOut}
                          min={-45}
                          max={65}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setMiniBoneAxis('leftUpperLeg', 2, v);
                            else if (legSide === 'right') setMiniBoneAxis('rightUpperLeg', 2, -v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftUpperLeg: [lU[0], lU[1], v],
                                rightUpperLeg: [rU[0], rU[1], -v],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Knee Bend"
                          value={kneeBend}
                          min={-25}
                          max={135}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setMiniBoneAxis('leftLowerLeg', 0, v);
                            else if (legSide === 'right') setMiniBoneAxis('rightLowerLeg', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftLowerLeg: [v, lK[1], lK[2]],
                                rightLowerLeg: [v, rK[1], rK[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Ankle Point / Flex"
                          value={anklePitch}
                          min={-55}
                          max={55}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setMiniBoneAxis('leftFoot', 0, v);
                            else if (legSide === 'right') setMiniBoneAxis('rightFoot', 0, v);
                            else {
                              setMiniPoseBonesAndHips({
                                leftFoot: [v, lF[1], lF[2]],
                                rightFoot: [v, rF[1], rF[2]],
                              });
                            }
                          }}
                        />
                        {regionHasEdits('legs') && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                resetMiniRegion([
                                  'leftUpperLeg',
                                  'rightUpperLeg',
                                  'leftLowerLeg',
                                  'rightLowerLeg',
                                  'leftFoot',
                                  'rightFoot',
                                ])
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Legs at {playheadPct}%</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {bodyRegion === 'torso' && (
                    <>
                      <SliderNumericPair
                        label="Spine Lean (Fwd / Back)"
                        value={getMiniBoneAngle('spine', 0)}
                        min={-55}
                        max={65}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('spine', 0, v)}
                      />
                      <SliderNumericPair
                        label="Chest Twist (L / R)"
                        value={getMiniBoneAngle('chest', 1)}
                        min={-60}
                        max={60}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('chest', 1, v)}
                      />
                      <SliderNumericPair
                        label="Chest Side Lean"
                        value={getMiniBoneAngle('chest', 2)}
                        min={-40}
                        max={40}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('chest', 2, v)}
                      />
                      <SliderNumericPair
                        label="Pelvis Tilt (Fwd / Back)"
                        value={getMiniBoneAngle('hips', 0)}
                        min={-35}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('hips', 0, v)}
                      />
                      <SliderNumericPair
                        label="Pelvis Twist (L / R)"
                        value={getMiniBoneAngle('hips', 1)}
                        min={-55}
                        max={55}
                        step={1}
                        unit="°"
                        onChange={(v) => setMiniBoneAxis('hips', 1, v)}
                      />
                      <SliderNumericPair
                        label="Hips Height (Y)"
                        value={sampledMiniPose.hipsOffsetY}
                        min={-0.65}
                        max={0.65}
                        step={0.01}
                        unit="m"
                        onChange={(v) => setMiniPoseBonesAndHips({}, v)}
                      />
                      {regionHasEdits('torso') && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => resetMiniRegion(['spine', 'chest', 'hips'], true)}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                          >
                            <RotateCcw size={9} />
                            <span>Reset Torso at {playheadPct}%</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* --- SCOPE 2: WHOLE CLIP (GLOBAL CALIBRATION OFFSET) --- */}
              {poseScope === 'clip' && (
                <div className="space-y-1.5">
                  {bodyRegion === 'quick' && (
                    <>
                      <SliderNumericPair
                        label="Motion Strength"
                        value={Math.round((cal.intensity ?? 1) * 100)}
                        min={0}
                        max={200}
                        step={5}
                        unit="%"
                        onChange={(pct) => patchCal({ intensity: pct / 100 })}
                      />
                      <SliderNumericPair
                        label="Torso Lean (Fwd / Back)"
                        value={cal.torsoLeanDeg ?? 0}
                        min={-30}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(torsoLeanDeg) => patchCal({ torsoLeanDeg })}
                      />
                      <SliderNumericPair
                        label="Arms Clearance"
                        value={cal.armSpreadDeg ?? 0}
                        min={-25}
                        max={45}
                        step={1}
                        unit="°"
                        onChange={(armSpreadDeg) => patchCal({ armSpreadDeg })}
                      />
                      <SliderNumericPair
                        label="Shoulder Spread"
                        value={cal.shoulderSpreadDeg ?? 0}
                        min={-25}
                        max={35}
                        step={1}
                        unit="°"
                        onChange={(shoulderSpreadDeg) => patchCal({ shoulderSpreadDeg })}
                      />
                      <SliderNumericPair
                        label="Head Tilt (Nod)"
                        value={cal.headTiltDeg ?? 0}
                        min={-40}
                        max={40}
                        step={1}
                        unit="°"
                        onChange={(headTiltDeg) => patchCal({ headTiltDeg })}
                      />
                    </>
                  )}

                  {bodyRegion === 'head' && (() => {
                    const headVec = getJointVec('head');
                    const neckVec = getJointVec('neck');
                    return (
                      <>
                        <SliderNumericPair
                          label="Head Tilt (Nod)"
                          value={cal.headTiltDeg ?? 0}
                          min={-40}
                          max={40}
                          step={1}
                          unit="°"
                          onChange={(headTiltDeg) => patchCal({ headTiltDeg })}
                        />
                        <SliderNumericPair
                          label="Head Turn (L / R)"
                          value={headVec[1]}
                          min={-75}
                          max={75}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('head', 1, v)}
                        />
                        <SliderNumericPair
                          label="Head Side Tilt"
                          value={headVec[2]}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('head', 2, v)}
                        />
                        <SliderNumericPair
                          label="Neck Pitch"
                          value={neckVec[0]}
                          min={-35}
                          max={35}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('neck', 0, v)}
                        />
                        <SliderNumericPair
                          label="Neck Turn (L / R)"
                          value={neckVec[1]}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('neck', 1, v)}
                        />
                        {hasHeadCalEdits(cal) && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                patchJointOffsets({ head: null, neck: null }, { headTiltDeg: undefined })
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Head</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {bodyRegion === 'arms' && (() => {
                    const lUpper = getJointVec('leftUpperArm');
                    const rUpper = getJointVec('rightUpperArm');
                    const lLower = getJointVec('leftLowerArm');
                    const rLower = getJointVec('rightLowerArm');

                    const armOutVal =
                      armSide === 'left'
                        ? cal.leftArmOutDeg ?? 0
                        : armSide === 'right'
                        ? cal.rightArmOutDeg ?? 0
                        : Math.round(((cal.leftArmOutDeg ?? 0) + (cal.rightArmOutDeg ?? 0)) * 0.5);
                    const armFwdVal =
                      armSide === 'left'
                        ? cal.leftArmFwdDeg ?? 0
                        : armSide === 'right'
                        ? cal.rightArmFwdDeg ?? 0
                        : Math.round(((cal.leftArmFwdDeg ?? 0) + (cal.rightArmFwdDeg ?? 0)) * 0.5);
                    const upperTwistVal =
                      armSide === 'left'
                        ? lUpper[1]
                        : armSide === 'right'
                        ? -rUpper[1]
                        : Math.round((lUpper[1] - rUpper[1]) * 0.5);
                    const elbowBendVal =
                      armSide === 'left'
                        ? lLower[0]
                        : armSide === 'right'
                        ? rLower[0]
                        : Math.round((lLower[0] + rLower[0]) * 0.5);
                    const forearmTwistVal =
                      armSide === 'left'
                        ? lLower[1]
                        : armSide === 'right'
                        ? -rLower[1]
                        : Math.round((lLower[1] - rLower[1]) * 0.5);

                    return (
                      <>
                        <SliderNumericPair
                          label="Both Arms Clearance"
                          value={cal.armSpreadDeg ?? 0}
                          min={-25}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(armSpreadDeg) => patchCal({ armSpreadDeg })}
                        />
                        <SliderNumericPair
                          label="Shoulder Spread"
                          value={cal.shoulderSpreadDeg ?? 0}
                          min={-25}
                          max={35}
                          step={1}
                          unit="°"
                          onChange={(shoulderSpreadDeg) => patchCal({ shoulderSpreadDeg })}
                        />
                        <div className="flex items-center gap-1 pt-0.5">
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(['left', 'both', 'right'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setArmSide(s)}
                                className={`py-0.5 rounded text-[9px] font-black capitalize ${EMBOSSED_TAB_BASE} ${
                                  armSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                          {armSide !== 'both' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (armSide === 'left') {
                                  patchJointOffsets(
                                    {
                                      rightUpperArm: [lUpper[0], -lUpper[1], -lUpper[2]],
                                      rightLowerArm: [lLower[0], -lLower[1], -lLower[2]],
                                    },
                                    {
                                      rightArmOutDeg: cal.leftArmOutDeg,
                                      rightArmFwdDeg: cal.leftArmFwdDeg,
                                    }
                                  );
                                } else {
                                  patchJointOffsets(
                                    {
                                      leftUpperArm: [rUpper[0], -rUpper[1], -rUpper[2]],
                                      leftLowerArm: [rLower[0], -rLower[1], -rLower[2]],
                                    },
                                    {
                                      leftArmOutDeg: cal.rightArmOutDeg,
                                      leftArmFwdDeg: cal.rightArmFwdDeg,
                                    }
                                  );
                                }
                              }}
                              title={`Mirror ${armSide} arm to opposite side`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#15251B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] inline-flex items-center gap-0.5 shrink-0"
                            >
                              <FlipHorizontal2 size={9} />
                              <span>Match</span>
                            </button>
                          )}
                        </div>
                        <SliderNumericPair
                          label="Upper Arm Out / Lift"
                          value={armOutVal}
                          min={-35}
                          max={65}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') patchCal({ leftArmOutDeg: v });
                            else if (armSide === 'right') patchCal({ rightArmOutDeg: v });
                            else patchCal({ leftArmOutDeg: v, rightArmOutDeg: v });
                          }}
                        />
                        <SliderNumericPair
                          label="Upper Arm Fwd / Back"
                          value={armFwdVal}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') patchCal({ leftArmFwdDeg: v });
                            else if (armSide === 'right') patchCal({ rightArmFwdDeg: v });
                            else patchCal({ leftArmFwdDeg: v, rightArmFwdDeg: v });
                          }}
                        />
                        <SliderNumericPair
                          label="Upper Arm Twist"
                          value={upperTwistVal}
                          min={-90}
                          max={90}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setRoleAxis('leftUpperArm', 1, v);
                            else if (armSide === 'right') setRoleAxis('rightUpperArm', 1, -v);
                            else {
                              patchJointOffsets({
                                leftUpperArm: [lUpper[0], v, lUpper[2]],
                                rightUpperArm: [rUpper[0], -v, rUpper[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Elbow Bend"
                          value={elbowBendVal}
                          min={-120}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setRoleAxis('leftLowerArm', 0, v);
                            else if (armSide === 'right') setRoleAxis('rightLowerArm', 0, v);
                            else {
                              patchJointOffsets({
                                leftLowerArm: [v, lLower[1], lLower[2]],
                                rightLowerArm: [v, rLower[1], rLower[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Forearm Twist"
                          value={forearmTwistVal}
                          min={-110}
                          max={110}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (armSide === 'left') setRoleAxis('leftLowerArm', 1, v);
                            else if (armSide === 'right') setRoleAxis('rightLowerArm', 1, -v);
                            else {
                              patchJointOffsets({
                                leftLowerArm: [lLower[0], v, lLower[2]],
                                rightLowerArm: [rLower[0], -v, rLower[2]],
                              });
                            }
                          }}
                        />
                        {hasArmCalEdits(cal) && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                patchJointOffsets(
                                  {
                                    leftUpperArm: null,
                                    rightUpperArm: null,
                                    leftLowerArm: null,
                                    rightLowerArm: null,
                                  },
                                  {
                                    armSpreadDeg: undefined,
                                    shoulderSpreadDeg: undefined,
                                    leftArmOutDeg: undefined,
                                    rightArmOutDeg: undefined,
                                    leftArmFwdDeg: undefined,
                                    rightArmFwdDeg: undefined,
                                  }
                                )
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Arms</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {bodyRegion === 'hands' && (() => {
                    const leftVal = normalizeStoryHandGripValue({
                      ...(cal.handPoses?.left ?? {}),
                      wristBendDeg: cal.leftWristBendDeg ?? 0,
                      wristRotateDeg: cal.leftWristRotateDeg ?? 0,
                    });
                    const rightVal = normalizeStoryHandGripValue({
                      ...(cal.handPoses?.right ?? {}),
                      wristBendDeg: cal.rightWristBendDeg ?? 0,
                      wristRotateDeg: cal.rightWristRotateDeg ?? 0,
                    });
                    const toCalHandState = (val: ReturnType<typeof normalizeStoryHandGripValue>): HandPoseState => ({
                      fingerBend: val.fingerBend,
                      thumbBend: val.thumbBend,
                      indexBend: val.indexBend,
                      middleBend: val.middleBend,
                      ringBend: val.ringBend,
                      pinkyBend: val.pinkyBend,
                      preset: val.preset,
                    });
                    const hasFingerChange = (patch: Partial<ReturnType<typeof normalizeStoryHandGripValue>>) =>
                      patch.fingerBend !== undefined ||
                      patch.thumbBend !== undefined ||
                      patch.indexBend !== undefined ||
                      patch.middleBend !== undefined ||
                      patch.ringBend !== undefined ||
                      patch.pinkyBend !== undefined;

                    return (
                      <StoryHandGripControllerCard
                        left={leftVal}
                        right={rightVal}
                        collapsible={false}
                        editedLabel={hasHandCalEdits(cal) ? 'Tweaked' : undefined}
                        subtitle="Wrist bend, twist & finger grip"
                        onUpdateSide={(targetSide, patch) => {
                          const nextCal: Partial<MotionImportCalibration> = {};
                          const nextHands = { ...(cal.handPoses ?? {}) };
                          if (targetSide === 'left' || targetSide === 'both') {
                            const merged = normalizeStoryHandGripValue({ ...leftVal, ...patch });
                            if (patch.wristBendDeg !== undefined) {
                              nextCal.leftWristBendDeg = Math.abs(merged.wristBendDeg) < 0.05 ? undefined : merged.wristBendDeg;
                            }
                            if (patch.wristRotateDeg !== undefined) {
                              nextCal.leftWristRotateDeg = Math.abs(merged.wristRotateDeg) < 0.05 ? undefined : merged.wristRotateDeg;
                            }
                            if (hasFingerChange(patch) || cal.handPoses?.left) {
                              nextHands.left = toCalHandState(merged);
                            }
                          }
                          if (targetSide === 'right' || targetSide === 'both') {
                            const merged = normalizeStoryHandGripValue({ ...rightVal, ...patch });
                            if (patch.wristBendDeg !== undefined) {
                              nextCal.rightWristBendDeg = Math.abs(merged.wristBendDeg) < 0.05 ? undefined : merged.wristBendDeg;
                            }
                            if (patch.wristRotateDeg !== undefined) {
                              nextCal.rightWristRotateDeg = Math.abs(merged.wristRotateDeg) < 0.05 ? undefined : merged.wristRotateDeg;
                            }
                            if (hasFingerChange(patch) || cal.handPoses?.right) {
                              nextHands.right = toCalHandState(merged);
                            }
                          }
                          nextCal.handPoses = Object.keys(nextHands).length > 0 ? nextHands : undefined;
                          patchCal(nextCal);
                        }}
                        onCopyToOpposite={(fromSide) => {
                          const src = fromSide === 'left' ? leftVal : rightVal;
                          const opp = fromSide === 'left' ? 'right' : 'left';
                          const nextHands = { ...(cal.handPoses ?? {}), [opp]: toCalHandState(src) };
                          patchCal({
                            ...(opp === 'left'
                              ? {
                                  leftWristBendDeg: Math.abs(src.wristBendDeg) < 0.05 ? undefined : src.wristBendDeg,
                                  leftWristRotateDeg: Math.abs(src.wristRotateDeg) < 0.05 ? undefined : src.wristRotateDeg,
                                }
                              : {
                                  rightWristBendDeg: Math.abs(src.wristBendDeg) < 0.05 ? undefined : src.wristBendDeg,
                                  rightWristRotateDeg: Math.abs(src.wristRotateDeg) < 0.05 ? undefined : src.wristRotateDeg,
                                }),
                            handPoses: nextHands,
                          });
                        }}
                        onResetSide={(targetSide) => {
                          const nextHands = { ...(cal.handPoses ?? {}) };
                          const nextCal: Partial<MotionImportCalibration> = {};
                          if (targetSide === 'left' || targetSide === 'both') {
                            nextCal.leftWristBendDeg = undefined;
                            nextCal.leftWristRotateDeg = undefined;
                            delete nextHands.left;
                          }
                          if (targetSide === 'right' || targetSide === 'both') {
                            nextCal.rightWristBendDeg = undefined;
                            nextCal.rightWristRotateDeg = undefined;
                            delete nextHands.right;
                          }
                          nextCal.handPoses = Object.keys(nextHands).length > 0 ? nextHands : undefined;
                          patchCal(nextCal);
                        }}
                      />
                    );
                  })()}

                  {bodyRegion === 'legs' && (() => {
                    const lUpper = getJointVec('leftUpperLeg');
                    const rUpper = getJointVec('rightUpperLeg');
                    const lKnee = getJointVec('leftLowerLeg');
                    const rKnee = getJointVec('rightLowerLeg');
                    const lFoot = getJointVec('leftFoot');
                    const rFoot = getJointVec('rightFoot');

                    const thighPitchVal =
                      legSide === 'left'
                        ? lUpper[0]
                        : legSide === 'right'
                        ? rUpper[0]
                        : Math.round((lUpper[0] + rUpper[0]) * 0.5);
                    const thighOutVal =
                      legSide === 'left'
                        ? lUpper[2]
                        : legSide === 'right'
                        ? -rUpper[2]
                        : Math.round((lUpper[2] - rUpper[2]) * 0.5);
                    const kneeBendVal =
                      legSide === 'left'
                        ? lKnee[0]
                        : legSide === 'right'
                        ? rKnee[0]
                        : Math.round((lKnee[0] + rKnee[0]) * 0.5);
                    const anklePitchVal =
                      legSide === 'left'
                        ? lFoot[0]
                        : legSide === 'right'
                        ? rFoot[0]
                        : Math.round((lFoot[0] + rFoot[0]) * 0.5);
                    const footTurnOutVal =
                      legSide === 'left'
                        ? lFoot[1]
                        : legSide === 'right'
                        ? -rFoot[1]
                        : Math.round((lFoot[1] - rFoot[1]) * 0.5);

                    return (
                      <>
                        <div className="flex items-center gap-1">
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(['left', 'both', 'right'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setLegSide(s)}
                                className={`py-0.5 rounded text-[9px] font-black capitalize ${EMBOSSED_TAB_BASE} ${
                                  legSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                          {legSide !== 'both' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (legSide === 'left') {
                                  patchJointOffsets({
                                    rightUpperLeg: [lUpper[0], -lUpper[1], -lUpper[2]],
                                    rightLowerLeg: [lKnee[0], -lKnee[1], -lKnee[2]],
                                    rightFoot: [lFoot[0], -lFoot[1], -lFoot[2]],
                                  });
                                } else {
                                  patchJointOffsets({
                                    leftUpperLeg: [rUpper[0], -rUpper[1], -rUpper[2]],
                                    leftLowerLeg: [rKnee[0], -rKnee[1], -rKnee[2]],
                                    leftFoot: [rFoot[0], -rFoot[1], -rFoot[2]],
                                  });
                                }
                              }}
                              title={`Mirror ${legSide} leg to opposite side`}
                              className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#15251B] border border-[#365B43] text-[#DCE8DC] hover:border-[#F3C454] inline-flex items-center gap-0.5 shrink-0"
                            >
                              <FlipHorizontal2 size={9} />
                              <span>Match</span>
                            </button>
                          )}
                        </div>
                        <SliderNumericPair
                          label="Thigh Lift / Back"
                          value={thighPitchVal}
                          min={-85}
                          max={65}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setRoleAxis('leftUpperLeg', 0, v);
                            else if (legSide === 'right') setRoleAxis('rightUpperLeg', 0, v);
                            else {
                              patchJointOffsets({
                                leftUpperLeg: [v, lUpper[1], lUpper[2]],
                                rightUpperLeg: [v, rUpper[1], rUpper[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Thigh Spread Out"
                          value={thighOutVal}
                          min={-40}
                          max={60}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setRoleAxis('leftUpperLeg', 2, v);
                            else if (legSide === 'right') setRoleAxis('rightUpperLeg', 2, -v);
                            else {
                              patchJointOffsets({
                                leftUpperLeg: [lUpper[0], lUpper[1], v],
                                rightUpperLeg: [rUpper[0], rUpper[1], -v],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Knee Bend"
                          value={kneeBendVal}
                          min={-30}
                          max={120}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setRoleAxis('leftLowerLeg', 0, v);
                            else if (legSide === 'right') setRoleAxis('rightLowerLeg', 0, v);
                            else {
                              patchJointOffsets({
                                leftLowerLeg: [v, lKnee[1], lKnee[2]],
                                rightLowerLeg: [v, rKnee[1], rKnee[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Ankle Pitch (Point / Flex)"
                          value={anklePitchVal}
                          min={-55}
                          max={55}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setRoleAxis('leftFoot', 0, v);
                            else if (legSide === 'right') setRoleAxis('rightFoot', 0, v);
                            else {
                              patchJointOffsets({
                                leftFoot: [v, lFoot[1], lFoot[2]],
                                rightFoot: [v, rFoot[1], rFoot[2]],
                              });
                            }
                          }}
                        />
                        <SliderNumericPair
                          label="Foot Toe Out / In"
                          value={footTurnOutVal}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => {
                            if (legSide === 'left') setRoleAxis('leftFoot', 1, v);
                            else if (legSide === 'right') setRoleAxis('rightFoot', 1, -v);
                            else {
                              patchJointOffsets({
                                leftFoot: [lFoot[0], v, lFoot[2]],
                                rightFoot: [rFoot[0], -v, rFoot[2]],
                              });
                            }
                          }}
                        />
                        {hasLegCalEdits(cal) && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                patchJointOffsets({
                                  leftUpperLeg: null,
                                  rightUpperLeg: null,
                                  leftLowerLeg: null,
                                  rightLowerLeg: null,
                                  leftFoot: null,
                                  rightFoot: null,
                                })
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Legs</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {bodyRegion === 'torso' && (() => {
                    const chestVec = getJointVec('chest');
                    const spineVec = getJointVec('spine');
                    const hipsVec = getJointVec('hips');
                    return (
                      <>
                        <SliderNumericPair
                          label="Torso Lean (Fwd / Back)"
                          value={cal.torsoLeanDeg ?? 0}
                          min={-30}
                          max={35}
                          step={1}
                          unit="°"
                          onChange={(torsoLeanDeg) => patchCal({ torsoLeanDeg })}
                        />
                        <SliderNumericPair
                          label="Chest Twist (L / R)"
                          value={chestVec[1]}
                          min={-55}
                          max={55}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('chest', 1, v)}
                        />
                        <SliderNumericPair
                          label="Chest Side Lean"
                          value={chestVec[2]}
                          min={-35}
                          max={35}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('chest', 2, v)}
                        />
                        <SliderNumericPair
                          label="Spine Twist (Mid)"
                          value={spineVec[1]}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('spine', 1, v)}
                        />
                        <SliderNumericPair
                          label="Pelvis Tilt (Fwd / Back)"
                          value={hipsVec[0]}
                          min={-30}
                          max={30}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('hips', 0, v)}
                        />
                        <SliderNumericPair
                          label="Pelvis Twist (L / R)"
                          value={hipsVec[1]}
                          min={-45}
                          max={45}
                          step={1}
                          unit="°"
                          onChange={(v) => setRoleAxis('hips', 1, v)}
                        />
                        {hasTorsoCalEdits(cal) && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                patchJointOffsets(
                                  { chest: null, spine: null, hips: null },
                                  { torsoLeanDeg: undefined, intensity: undefined }
                                )
                              }
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-rose-300 inline-flex items-center gap-1"
                            >
                              <RotateCcw size={9} />
                              <span>Reset Torso</span>
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* Fine Per-Joint XYZ Push (Collapsed by default inside Whole Clip) */}
                  <div className="pt-1 border-t border-[#365B43]/35">
                    <button
                      type="button"
                      onClick={() => setOpenFineJoint((v) => !v)}
                      className="w-full flex items-center justify-between text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454] py-0.5"
                    >
                      <span>
                        Fine Joint Offset &amp; Push{modifiedJointKeys.length > 0 ? ` (${modifiedJointKeys.length})` : ''}
                      </span>
                      {openFineJoint ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                    </button>
                    {openFineJoint && (
                      <div className="pt-1.5 space-y-1.5">
                        <select
                          value={selectedJoint}
                          onChange={(e) => setSelectedJoint(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none"
                        >
                          {JOINT_OFFSET_OPTIONS.map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.label}
                            </option>
                          ))}
                        </select>
                        <SliderNumericPair label="Rotate Pitch X" value={jointRot[0]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(0, v)} />
                        <SliderNumericPair label="Rotate Yaw Y" value={jointRot[1]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(1, v)} />
                        <SliderNumericPair label="Rotate Roll Z" value={jointRot[2]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(2, v)} />
                        <SliderNumericPair label="Push Side X" value={jointPos[0]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(0, v)} />
                        <SliderNumericPair label="Push Up/Down Y" value={jointPos[1]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(1, v)} />
                        <SliderNumericPair label="Push Fwd/Back Z" value={jointPos[2]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(2, v)} />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION B: MAIN MOTION CONTROLS */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setMotionControlsOpen((v) => !v)}
            aria-expanded={motionControlsOpen}
            className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] shrink-0">
              {motionControlsOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              <span>Motion Controls</span>
            </span>
            <span className="text-[9.5px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] truncate">
              {(cal.speed ?? 1).toFixed(2).replace(/0$/, '')}x · {activeMaskLabel}
            </span>
          </button>

          {motionControlsOpen && (
            <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#365B43]/50 space-y-2">
              <SliderNumericPair
                label="Clip Speed"
                value={cal.speed ?? 1}
                min={0.25}
                max={2.5}
                step={0.05}
                unit="x"
                onChange={(speed) => patchCal({ speed })}
              />

              <SliderNumericPair
                label="Duration"
                value={safeDuration}
                min={0.3}
                max={10}
                step={0.1}
                unit="s"
                onChange={(v) => {
                  setDurationSec(v);
                  if (isStageSynced) pushStagePreview(effectiveViewerCal, { duration: v });
                }}
              />

              {/* Quick Motion Toggles: Mirror · Reverse · Auto-Ground */}
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => patchCal({ mirror: !cal.mirror })}
                  className={`py-1 px-1.5 rounded-lg text-[9.5px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    cal.mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <FlipHorizontal2 size={10} />
                  <span>Mirror</span>
                </button>
                <button
                  type="button"
                  onClick={() => patchCal({ reverse: !cal.reverse })}
                  className={`py-1 px-1.5 rounded-lg text-[9.5px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    cal.reverse ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  {cal.reverse ? <ArrowLeft size={10} /> : <ArrowRight size={10} />}
                  <span>{cal.reverse ? 'Reverse' : 'Forward'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutoGround}
                  title="Snap feet flush to the floor"
                  className={`py-1 px-1.5 rounded-lg text-[9.5px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                >
                  <ArrowDownToLine size={10} />
                  <span>Ground</span>
                </button>
              </div>

              <label className="block space-y-0.5 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Body Layer Mask</span>
                <select
                  value={defaultMask}
                  onChange={(e) => setDefaultMask(e.target.value as StoryAnimLayerMask)}
                  className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none focus:border-[#F3C454]"
                >
                  {LAYER_MASK_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <SliderNumericPair
                label="Floor Height Offset"
                value={cal.groundOffsetY ?? 0}
                min={-1.5}
                max={1.5}
                step={0.01}
                unit="m"
                onChange={(groundOffsetY) => patchCal({ groundOffsetY })}
              />

              {/* Walk / Run Gait Controls (Contextual — shown ONLY for Walk & Run clips) */}
              {isWalkOrRunSlot && (
                <div className="pt-1.5 border-t border-[#365B43]/40">
                  <StoryWalkGaitControls
                    slot={preset.slot}
                    autoTravel={!cal.lockRootXZ}
                    isBackward={Boolean(cal.reverse)}
                    gait={cal.walkGait}
                    speed={cal.speed ?? 1}
                    onChangeAutoTravel={(next) => patchCal({ lockRootXZ: !next })}
                    onChangeGait={(nextGait, recSpeed) =>
                      patchCal({
                        walkGait: nextGait,
                        ...(recSpeed !== undefined ? { speed: recSpeed } : {}),
                      })
                    }
                    onChangeSpeed={(nextSpeed) => patchCal({ speed: nextSpeed })}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION C: IMPORT FIX & ASSET INFO (Collapsed by Default!) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setImportFixOpen((v) => !v)}
            aria-expanded={importFixOpen}
            className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC] min-w-0">
              {importFixOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              <span className="truncate">Import Fix &amp; Asset Info</span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              {hasImportFixEdits(cal) && (
                <span className="text-[9px] font-black text-amber-800 dark:text-[#F3C454]">Tweaked</span>
              )}
              <span
                className={`px-1 py-0.2 rounded text-[8.5px] font-black uppercase border ${
                  displayBadge === 'CUSTOM'
                    ? 'bg-[#F3C454]/20 text-[#F3C454] border-[#F3C454]/60'
                    : getFormatBadgeStyle(formatBadge)
                }`}
              >
                {displayBadge}
              </span>
            </span>
          </button>

          {importFixOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2.5">
              {/* Name, Mix & Delete */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-label="Animation name"
                  className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-extrabold focus:border-[#F3C454] focus:outline-none"
                />
                {onOpenMixer && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenMixer(buildResolvedUpdatedPreset(false, undefined, resolveFinalCal()), formatBadge, sourceAssetId)
                    }
                    title="Blend body parts with another animation in Motion Mixer"
                    className="px-2 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white border border-[#7DD3FC]/70 text-[10px] font-black inline-flex items-center gap-1 shrink-0"
                  >
                    <Layers size={10} />
                    <span>Mix</span>
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    title="Remove animation"
                    aria-label="Remove animation"
                    className="p-1.5 rounded-lg border border-[#8A3A3A]/70 bg-[#3C1B1B]/60 text-[#FF9B9B] hover:text-white shrink-0"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>

              {/* Target Character */}
              {characters.length > 0 && (
                <label className="block space-y-0.5 text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9CB0A3]">Preview &amp; Target Character</span>
                  <select
                    value={resolvedCharId}
                    onChange={(e) => {
                      setTargetCharId(e.target.value);
                      if (isStageSynced) pushStagePreview(effectiveViewerCal, { charId: e.target.value });
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Category */}
              <div className="space-y-1">
                <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  Library Category
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {MOTION_LIBRARY_CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => void handleSelectCategory(cat.id)}
                        className={`py-1 px-1 rounded text-[9px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                          active
                            ? 'bg-[#F3C454] text-[#171C18] border-[#171C18] font-black'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.accent }}
                        />
                        <span className="truncate">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Axis & Facing Orientation */}
              <div className="space-y-1.5 pt-1.5 border-t border-[#365B43]/40">
                <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  Axis &amp; Facing Fix
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {UP_AXIS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchCal({ upAxisMode: opt.id })}
                      className={`py-1 px-0.5 rounded text-[9px] font-extrabold leading-tight ${EMBOSSED_TAB_BASE} ${
                        (cal.upAxisMode ?? 'yUp') === opt.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[0, 90, 180, -90].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => patchCal({ facingYawDeg: deg })}
                      className={`py-0.5 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                        Math.abs((cal.facingYawDeg ?? 0) - deg) < 1 ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
                <SliderNumericPair
                  label="Facing Rotation"
                  value={cal.facingYawDeg ?? 0}
                  min={-180}
                  max={180}
                  step={1}
                  unit="°"
                  onChange={(facingYawDeg) => patchCal({ facingYawDeg })}
                />
              </div>

              {/* Root Motion & Bounce */}
              <div className="space-y-1.5 pt-1.5 border-t border-[#365B43]/40">
                <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  Root Motion &amp; Bounce
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchCal({ lockRootXZ: !cal.lockRootXZ })}
                    className={`py-1 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      cal.lockRootXZ ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    Lock XZ: {cal.lockRootXZ ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchCal({ lockRootY: !cal.lockRootY })}
                    className={`py-1 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      cal.lockRootY ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    Lock Y: {cal.lockRootY ? 'On' : 'Off'}
                  </button>
                </div>
                <SliderNumericPair
                  label="Vertical Bob Scale"
                  value={Math.round((cal.bobScale ?? 1) * 100)}
                  min={0}
                  max={200}
                  step={5}
                  unit="%"
                  onChange={(pct) => patchCal({ bobScale: pct / 100 })}
                />
                <SliderNumericPair
                  label="Hip Rotation"
                  value={Math.round((cal.hipRotationWeight ?? 1) * 100)}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(pct) => patchCal({ hipRotationWeight: pct / 100 })}
                />
              </div>

              {/* Reset All Tweaks */}
              {anyCalEdits && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftMiniPose(null);
                    setCal({});
                    if (isStageSynced) pushStagePreview({});
                    setStatusMsg('Reset all animation tweaks.');
                  }}
                  className="w-full py-1 rounded-lg text-[9.5px] font-extrabold text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/35 hover:bg-rose-500/20 inline-flex items-center justify-center gap-1 transition-colors"
                >
                  <RotateCcw size={10} />
                  <span>Reset All Tweaks to Raw Clip</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Sticky Bottom Commit & Save Footer */}
      <div className="shrink-0 px-2 py-2 border-t-2 border-[#365B43]/80 bg-[#C8DEC4]/60 dark:bg-[#0B1710]/95 space-y-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!resolvedCharId}
            onClick={handleCommit}
            className={`flex-1 min-w-0 py-2 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW} ${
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
            className={`py-2 px-2.5 rounded-xl text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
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
          <div className="text-[10px] font-semibold text-emerald-900 dark:text-[#F3C454] text-center truncate">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};

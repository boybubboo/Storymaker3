import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FlipHorizontal2,
  KeyRound,
  Layers,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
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
import { getFormatBadgeStyle } from '../storyHelpers';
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
  { id: 'zUpNeg90', label: 'Z-Up -90°' },
  { id: 'zUpPos90', label: 'Z-Up +90°' },
  { id: 'flip180', label: 'Flip 180°' },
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
    Boolean(c.mirror) ||
    Boolean(c.reverse) ||
    Boolean(c.walkGait) ||
    Boolean(c.miniKeys && c.miniKeys.length > 0) ||
    (c.speed !== undefined && Math.abs(c.speed - 1) > 0.01) ||
    Boolean(c.upAxisMode && c.upAxisMode !== 'yUp') ||
    Math.abs(c.facingYawDeg ?? 0) > 0.5 ||
    Math.abs(c.groundOffsetY ?? 0) > 0.002 ||
    (c.bobScale !== undefined && Math.abs(c.bobScale - 1) > 0.01) ||
    Boolean(c.lockRootXZ) ||
    Boolean(c.lockRootY) ||
    (c.hipRotationWeight !== undefined && Math.abs(c.hipRotationWeight - 1) > 0.01) ||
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
  const [miniPlayhead, setMiniPlayhead] = useState<number>(
    previewState?.preset.id === preset.id ? previewState.timeNorm : 0
  );
  const [autoKeyMini, setAutoKeyMini] = useState<boolean>(true);
  const [openMiniKeys, setOpenMiniKeys] = useState<boolean>(
    () => Boolean(initialCal.miniKeys && initialCal.miniKeys.length > 0) || preset.sourceType === 'custom'
  );
  const [draftMiniPose, setDraftMiniPose] = useState<{
    bones: Partial<Record<string, [number, number, number]>>;
    hipsOffsetY: number;
  } | null>(null);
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
  const [isSaving, setIsSaving] = useState(false);
  const [selectedJoint, setSelectedJoint] = useState<string>('rightUpperArm');
  const [openJoints, setOpenJoints] = useState(() => hasJointTableEdits(initialCal));
  const [openHead, setOpenHead] = useState(() => hasHeadCalEdits(initialCal));
  const [openArms, setOpenArms] = useState(() => hasArmCalEdits(initialCal));
  const [armSide, setArmSide] = useState<'both' | 'left' | 'right'>('both');
  const [openHands, setOpenHands] = useState(() => hasHandCalEdits(initialCal));
  const [openLegs, setOpenLegs] = useState(() => hasLegCalEdits(initialCal));
  const [legSide, setLegSide] = useState<'both' | 'left' | 'right'>('both');
  const [openTorso, setOpenTorso] = useState(() => hasTorsoCalEdits(initialCal));
  const [comparingOriginal, setComparingOriginal] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Keep local state in sync when user clicks a different animation thumbnail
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
    setMiniPlayhead(0);
    setDraftMiniPose(null);
    setOpenMiniKeys(Boolean(nextCal.miniKeys && nextCal.miniKeys.length > 0) || preset.sourceType === 'custom');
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
    setOpenHead(hasHeadCalEdits(nextCal));
    setOpenArms(hasArmCalEdits(nextCal));
    setOpenHands(hasHandCalEdits(nextCal));
    setOpenLegs(hasLegCalEdits(nextCal));
    setOpenTorso(hasTorsoCalEdits(nextCal));
    setOpenJoints(hasJointTableEdits(nextCal));
    setComparingOriginal(false);
    setStatusMsg(null);
  }

  const safeDuration = Math.max(0.3, Math.min(10, Number.isFinite(durationSec) ? durationSec : 1.2));
  const durationChanged = Math.abs(safeDuration - (preset.duration || 1.2)) > 0.01;
  const isWalkOrRunSlot = preset.slot === 'walk' || preset.slot === 'run';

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
  const isPreviewingThis = Boolean(
    previewState?.active && previewState.preset.id === preset.id
  );
  const anyCalEdits = hasAnyCalEdits(cal);
  const canCompareOriginal = isPreviewingThis && anyCalEdits;

  const buildPreviewCal = (
    baseCal: MotionImportCalibration,
    overrideDraft?: { bones: Partial<Record<string, [number, number, number]>>; hipsOffsetY: number } | null
  ): MotionImportCalibration => {
    const draft = overrideDraft !== undefined ? overrideDraft : draftMiniPose;
    if (!draft) return baseCal;
    return {
      ...baseCal,
      miniKeys: [
        {
          id: 'draft_mini_preview',
          timeNorm: miniPlayhead,
          bones: draft.bones,
          hipsOffsetY: draft.hipsOffsetY,
        },
      ],
    };
  };

  const pushPreview = (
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
    const isActive = opts?.active ?? isPreviewingThis;
    if (!isActive) return;
    onChangePreviewState({
      active: true,
      characterId: cid,
      preset: {
        ...preset,
        name,
        duration: opts?.duration ?? safeDuration,
        loop,
        defaultBodyMask: defaultMask,
      },
      calibration: nextCal,
      playing: opts?.playing ?? previewState?.playing ?? true,
      timeNorm: opts?.timeNorm ?? miniPlayhead,
      loop: opts?.loop ?? loop,
    });
  };

  useEffect(() => {
    if (!comparingOriginal) return;
    const restorePreview = () => {
      setComparingOriginal(false);
      if (isPreviewingThis && resolvedCharId) {
        onChangePreviewState({
          active: true,
          characterId: resolvedCharId,
          preset: { ...preset, name, loop, defaultBodyMask: defaultMask },
          calibration: cal,
          playing: previewState?.playing ?? true,
          timeNorm: previewState?.timeNorm ?? 0,
          loop,
        });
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
  }, [
    comparingOriginal,
    isPreviewingThis,
    resolvedCharId,
    cal,
    preset,
    name,
    loop,
    defaultMask,
    previewState?.playing,
    previewState?.timeNorm,
    onChangePreviewState,
  ]);

  const startCompareOriginal = () => {
    if (!canCompareOriginal || comparingOriginal) return;
    setComparingOriginal(true);
    pushPreview({});
  };

  const endCompareOriginal = () => {
    if (!comparingOriginal) return;
    setComparingOriginal(false);
    pushPreview(cal);
  };

  const patchCal = (patch: Partial<MotionImportCalibration>) => {
    const next = { ...cal, ...patch };
    if (comparingOriginal) setComparingOriginal(false);
    setCal(next);
    pushPreview(next);
  };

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

  const upsertMiniKeyAt = (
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
    setCal(nextCal);
    pushPreview(nextCal, { active: true, playing: false, timeNorm: t });
  };

  const handleAddMiniKeyAtPlayhead = () => {
    upsertMiniKeyAt(miniPlayhead, sampledMiniPose.bones, sampledMiniPose.hipsOffsetY);
    setStatusMsg(`Keyed pose at ${(miniPlayhead * safeDuration).toFixed(2)}s.`);
  };

  const handleDeleteMiniKeyAtPlayhead = () => {
    if (!activeMiniKey) return;
    const nextKeys = sortedMiniKeys.filter((k) => k.id !== activeMiniKey.id);
    const nextCal: MotionImportCalibration = {
      ...cal,
      miniKeys: nextKeys.length > 0 ? nextKeys : undefined,
    };
    setDraftMiniPose(null);
    setCal(nextCal);
    pushPreview(nextCal, { active: true, playing: false, timeNorm: miniPlayhead });
    setStatusMsg(`Deleted key at ${(activeMiniKey.timeNorm * safeDuration).toFixed(2)}s.`);
  };

  const setMiniPoseBonesAndHips = (
    boneUpdates: Partial<Record<string, [number, number, number]>>,
    nextHipsOffsetY?: number
  ) => {
    const nextBones: Partial<Record<string, [number, number, number]>> = {
      ...sampledMiniPose.bones,
    };
    for (const [role, rot] of Object.entries(boneUpdates)) {
      if (!rot) continue;
      nextBones[role] = [rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0];
    }
    const nextHipsY = nextHipsOffsetY !== undefined ? nextHipsOffsetY : sampledMiniPose.hipsOffsetY;
    if (autoKeyMini) {
      upsertMiniKeyAt(miniPlayhead, nextBones, nextHipsY);
    } else {
      const draft = { bones: cleanBonesMap(nextBones), hipsOffsetY: round3(nextHipsY) };
      setDraftMiniPose(draft);
      pushPreview(buildPreviewCal(cal, draft), {
        active: true,
        playing: false,
        timeNorm: miniPlayhead,
      });
    }
  };

  const getMiniBoneAngle = (role: string, axis: 0 | 1 | 2): number => {
    return sampledMiniPose.bones[role]?.[axis] ?? 0;
  };

  const setMiniBoneAxis = (role: string, axis: 0 | 1 | 2, deg: number) => {
    const prev = sampledMiniPose.bones[role] ?? [0, 0, 0];
    const next: [number, number, number] = [prev[0] ?? 0, prev[1] ?? 0, prev[2] ?? 0];
    next[axis] = deg;
    setMiniPoseBonesAndHips({ [role]: next });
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

  const buildResolvedUpdatedPreset = (
    asCopy: boolean,
    categoryOverride?: MotionLibraryCategory
  ): CustomMotionPreset => {
    const cleanCal = { ...cal };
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
      const updated = buildResolvedUpdatedPreset(asCopy);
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
      setStatusMsg(asCopy ? `Saved copy "${updated.name}".` : `Saved default tweaks for "${updated.name}".`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectCategory = async (nextCategory: MotionLibraryCategory) => {
    setCategory(nextCategory);
    const updated = buildResolvedUpdatedPreset(false, nextCategory);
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
    setStatusMsg(`Categorized as ${catMeta?.label ?? nextCategory}.`);
  };

  const handleAutoGround = () => {
    if (!resolvedCharId) return;
    const y = onRequestAutoGround(resolvedCharId, { ...preset, duration: safeDuration }, cal);
    if (y === null) {
      setStatusMsg('Start Preview on a character in the scene to measure foot height.');
      return;
    }
    const next = { ...cal, groundOffsetY: y };
    setCal(next);
    pushPreview(next, { active: true });
    setStatusMsg(`Auto-grounded feet (Y offset ${y >= 0 ? '+' : ''}${y.toFixed(3)}m).`);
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
    if (isPreviewingThis) onChangePreviewState(null);
    onPresetDeleted?.(preset.id);
    setStatusMsg('Removed animation.');
  };

  const handleCommit = () => {
    if (!resolvedCharId) return;
    const hasBuiltinEdits =
      preset.sourceType === 'builtin' &&
      (hasUnsavedChanges ||
        anyCalEdits ||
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
              : `${preset.name}${cal.reverse ? ' (Backward)' : ' (Custom)'}`,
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
          calibration: Object.keys(cal).length > 0 ? { ...cal } : undefined,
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
    onCommitToTimeline(resolvedCharId, commitPreset, cal, defaultMask);
  };

  const canDelete = formatBadge !== 'NATIVE' || preset.sourceType === 'custom';
  const displayBadge = preset.sourceType === 'custom' && formatBadge === 'NATIVE' ? 'CUSTOM' : formatBadge;

  return (
    <div className="space-y-3">
      {/* Header Card */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center gap-2">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border shrink-0 ${
              displayBadge === 'CUSTOM'
                ? 'bg-[#F3C454]/20 text-[#F3C454] border-[#F3C454]/60'
                : getFormatBadgeStyle(formatBadge)
            }`}
          >
            {displayBadge}
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-xs font-extrabold border-b border-[#365B43]/60 focus:border-[#F3C454] focus:outline-none"
          />
          {onOpenMixer && (
            <button
              type="button"
              onClick={() => onOpenMixer(buildResolvedUpdatedPreset(false), formatBadge, sourceAssetId)}
              title="Open Motion Mixer to blend body parts with another animation"
              className="px-2 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white border border-[#7DD3FC]/70 text-[10px] font-black inline-flex items-center gap-1 shadow-sm shrink-0"
            >
              <Layers size={11} />
              <span>Mix</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              title="Remove animation"
              aria-label="Remove animation"
              className="p-1 rounded border border-[#8A3A3A]/70 bg-[#3C1B1B]/60 text-[#FF9B9B] hover:text-white shrink-0"
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3]">
          <div className="flex items-center gap-1.5">
            <span>Duration</span>
            <input
              type="number"
              min={0.3}
              max={10}
              step={0.1}
              value={safeDuration}
              onChange={(e) => {
                const v = Math.max(0.3, Math.min(10, Number(e.target.value) || 0.3));
                setDurationSec(v);
                if (isPreviewingThis) pushPreview(cal, { duration: v });
              }}
              aria-label="Motion duration in seconds"
              className="w-14 px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[10px] font-mono font-bold text-slate-900 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454]"
            />
            <span>s</span>
          </div>
          <span>
            {sortedMiniKeys.length} mini-key{sortedMiniKeys.length === 1 ? '' : 's'} · slot{' '}
            <span className="font-bold text-slate-800 dark:text-[#DCE8DC]">{preset.slot}</span>
          </span>
        </div>

        {/* Category Picker */}
        <div className="space-y-1 pt-1 border-t border-[#365B43]/40">
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
            Category
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MOTION_LIBRARY_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => void handleSelectCategory(cat.id)}
                  className={`py-1 px-1.5 rounded text-[9px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-[#F3C454] text-[#171C18] border-[#171C18] font-black'
                      : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.accent }}
                  />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {characters.length > 0 && (
          <label className="block space-y-1 text-[10px] font-bold">
            <span className="text-slate-600 dark:text-[#9CB0A3]">Test / Target Character</span>
            <select
              value={resolvedCharId}
              onChange={(e) => {
                setTargetCharId(e.target.value);
                if (isPreviewingThis) pushPreview(cal, { charId: e.target.value });
              }}
              className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
            >
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Live Preview Transport */}
        <div className="space-y-2 pt-1 border-t border-[#365B43]/50">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!resolvedCharId}
              onClick={() => {
                if (isPreviewingThis) {
                  setComparingOriginal(false);
                  onChangePreviewState(null);
                } else {
                  setComparingOriginal(false);
                  pushPreview(cal, { active: true, playing: true, timeNorm: 0 });
                }
              }}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                isPreviewingThis ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
              } ${!resolvedCharId ? 'opacity-50' : ''}`}
            >
              {isPreviewingThis ? <Pause size={11} /> : <Play size={11} />}
              <span>{isPreviewingThis ? 'Stop Preview' : 'Preview Live'}</span>
            </button>
            <button
              type="button"
              disabled={!canCompareOriginal}
              aria-pressed={comparingOriginal}
              title={
                !isPreviewingThis
                  ? 'Start Preview Live to compare with the original clip'
                  : !anyCalEdits
                  ? 'Make an adjustment to compare before & after'
                  : 'Press & hold to view raw uncalibrated clip'
              }
              onPointerDown={(e) => {
                if (!canCompareOriginal) return;
                e.preventDefault();
                startCompareOriginal();
              }}
              onPointerUp={endCompareOriginal}
              onPointerLeave={endCompareOriginal}
              onPointerCancel={endCompareOriginal}
              onBlur={endCompareOriginal}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  startCompareOriginal();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  endCompareOriginal();
                }
              }}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 select-none whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                comparingOriginal ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              } ${!canCompareOriginal ? 'opacity-50' : ''}`}
            >
              <Eye size={11} />
              <span>{comparingOriginal ? 'Raw Original' : 'Before / After'}</span>
            </button>
          </div>

          {/* Always-Visible Mini-Timeline Scrub & Keyframe Markers */}
          <div className="space-y-1.5 pt-1 border-t border-[#365B43]/40">
            <div className="flex items-center justify-between gap-2 text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!resolvedCharId}
                  onClick={() => {
                    const nextPlaying = isPreviewingThis ? !(previewState?.playing ?? true) : true;
                    pushPreview(comparingOriginal ? {} : buildPreviewCal(cal), {
                      active: true,
                      playing: nextPlaying,
                      timeNorm: miniPlayhead,
                    });
                  }}
                  className={`px-2 py-0.5 rounded text-[9px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  {isPreviewingThis && previewState?.playing ? <Pause size={9} /> : <Play size={9} />}
                  <span>{isPreviewingThis && previewState?.playing ? 'Pause' : 'Play'}</span>
                </button>
                <span className="uppercase tracking-wider">Mini Timeline</span>
              </div>
              <span className="tabular-nums font-mono shrink-0">
                {(miniPlayhead * safeDuration).toFixed(2)}s / {safeDuration.toFixed(2)}s
              </span>
            </div>

            <div className="relative pt-1 pb-2.5">
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={miniPlayhead}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setMiniPlayhead(t);
                  setDraftMiniPose(null);
                  pushPreview(comparingOriginal ? {} : cal, {
                    active: true,
                    playing: false,
                    timeNorm: t,
                  });
                }}
                aria-label="Mini timeline playhead"
                className="w-full accent-[#F3C454] h-1.5 relative z-10"
              />
              {sortedMiniKeys.length > 0 && (
                <div className="absolute left-1.5 right-1.5 bottom-0 h-2.5 pointer-events-none">
                  {sortedMiniKeys.map((k) => {
                    const isActive = Math.abs(k.timeNorm - miniPlayhead) <= MINI_KEY_SNAP_TOL;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        title={`Jump to key at ${(k.timeNorm * safeDuration).toFixed(2)}s`}
                        onClick={() => {
                          setMiniPlayhead(k.timeNorm);
                          setDraftMiniPose(null);
                          pushPreview(comparingOriginal ? {} : cal, {
                            active: true,
                            playing: false,
                            timeNorm: k.timeNorm,
                          });
                        }}
                        style={{ left: `${k.timeNorm * 100}%` }}
                        className={`absolute -translate-x-1/2 top-0 w-2 h-2 rotate-45 border pointer-events-auto transition-transform hover:scale-125 ${
                          isActive
                            ? 'bg-[#F3C454] border-[#171C18] scale-110'
                            : 'bg-[#2BB673] border-[#07150D]'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={!resolvedCharId}
                onClick={handleAddMiniKeyAtPlayhead}
                className={`py-1 px-1.5 rounded text-[9px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <KeyRound size={10} />
                <span>+ Key Pose</span>
              </button>
              <button
                type="button"
                disabled={!activeMiniKey}
                onClick={handleDeleteMiniKeyAtPlayhead}
                className={`py-1 px-1.5 rounded text-[9px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} ${
                  !activeMiniKey ? 'opacity-45 cursor-not-allowed' : ''
                }`}
              >
                <Trash2 size={10} />
                <span>Del Key</span>
              </button>
              <button
                type="button"
                onClick={() => setAutoKeyMini((v) => !v)}
                aria-pressed={autoKeyMini}
                className={`py-1 px-1.5 rounded text-[9px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  autoKeyMini ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <span>Auto-Key: {autoKeyMini ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                const nextLoop = !loop;
                setLoop(nextLoop);
                if (isPreviewingThis) pushPreview(comparingOriginal ? {} : cal, { loop: nextLoop });
              }}
              className={`py-1 rounded text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                loop ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <Repeat size={10} />
              <span>Loop: {loop ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => patchCal({ mirror: !cal.mirror })}
              className={`py-1 rounded text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                cal.mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <FlipHorizontal2 size={10} />
              <span>Mirror L/R</span>
            </button>
          </div>
          <SliderNumericPair
            label="Speed"
            value={cal.speed ?? 1}
            min={0.25}
            max={2.5}
            step={0.05}
            unit="x"
            onChange={(speed) => patchCal({ speed })}
          />
        </div>
      </div>

      {/* Keyframe Pose Sliders (at Mini-Timeline Playhead) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <div className="px-2.5 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenMiniKeys((v) => !v)}
            className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] inline-flex items-center gap-1 truncate">
              <KeyRound size={11} />
              <span>Pose Keys at Playhead</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1 shrink-0 tabular-nums">
              <span>{sortedMiniKeys.length} key{sortedMiniKeys.length === 1 ? '' : 's'}</span>
              {openMiniKeys ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </button>
          {sortedMiniKeys.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDraftMiniPose(null);
                patchCal({ miniKeys: undefined });
                setStatusMsg('Cleared all mini-timeline pose keys.');
              }}
              title="Clear all mini-timeline pose keys"
              className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#1C3325] text-[#B7D0BE] border border-[#365B43] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw size={9} />
              <span>Clear</span>
            </button>
          )}
        </div>
        {openMiniKeys && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
            <div className="text-[9px] font-semibold text-slate-600 dark:text-[#9CB0A3]">
              Scrub Mini Timeline above and adjust sliders to key head turns, spins, lifts, or sitting poses.
              {activeMiniKey ? (
                <span className="ml-1 font-black text-[#F3C454]">
                  Editing key @ {(activeMiniKey.timeNorm * safeDuration).toFixed(2)}s
                </span>
              ) : draftMiniPose ? (
                <span className="ml-1 font-black text-[#F3C454]">Draft (click + Key Pose)</span>
              ) : null}
            </div>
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
              label="Hips Spin (Yaw)"
              value={getMiniBoneAngle('hips', 1)}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(v) => setMiniBoneAxis('hips', 1, v)}
            />
            <SliderNumericPair
              label="Hips Height (Y)"
              value={sampledMiniPose.hipsOffsetY}
              min={-0.6}
              max={0.6}
              step={0.01}
              unit="m"
              onChange={(v) => setMiniPoseBonesAndHips({}, v)}
            />
            <SliderNumericPair
              label="Torso Lean (Fwd / Back)"
              value={getMiniBoneAngle('spine', 0)}
              min={-45}
              max={60}
              step={1}
              unit="°"
              onChange={(v) => setMiniBoneAxis('spine', 0, v)}
            />
            <SliderNumericPair
              label="Legs Lift (Both)"
              value={Math.round((-getMiniBoneAngle('leftUpperLeg', 0) - getMiniBoneAngle('rightUpperLeg', 0)) * 0.5)}
              min={-35}
              max={110}
              step={1}
              unit="°"
              onChange={(v) => {
                const l = sampledMiniPose.bones.leftUpperLeg ?? [0, 0, 0];
                const r = sampledMiniPose.bones.rightUpperLeg ?? [0, 0, 0];
                setMiniPoseBonesAndHips({
                  leftUpperLeg: [-v, l[1] ?? 0, l[2] ?? 0],
                  rightUpperLeg: [-v, r[1] ?? 0, r[2] ?? 0],
                });
              }}
            />
            <SliderNumericPair
              label="Left Leg Lift"
              value={-getMiniBoneAngle('leftUpperLeg', 0)}
              min={-35}
              max={110}
              step={1}
              unit="°"
              onChange={(v) => setMiniBoneAxis('leftUpperLeg', 0, -v)}
            />
            <SliderNumericPair
              label="Right Leg Lift"
              value={-getMiniBoneAngle('rightUpperLeg', 0)}
              min={-35}
              max={110}
              step={1}
              unit="°"
              onChange={(v) => setMiniBoneAxis('rightUpperLeg', 0, -v)}
            />
            <SliderNumericPair
              label="Arms Raise (Both)"
              value={Math.round((-getMiniBoneAngle('leftUpperArm', 0) - getMiniBoneAngle('rightUpperArm', 0)) * 0.5)}
              min={-45}
              max={160}
              step={1}
              unit="°"
              onChange={(v) => {
                const l = sampledMiniPose.bones.leftUpperArm ?? [0, 0, 0];
                const r = sampledMiniPose.bones.rightUpperArm ?? [0, 0, 0];
                setMiniPoseBonesAndHips({
                  leftUpperArm: [-v, l[1] ?? 0, l[2] ?? 0],
                  rightUpperArm: [-v, r[1] ?? 0, r[2] ?? 0],
                });
              }}
            />
          </div>
        )}
      </div>

      {/* Walk / Run Master Controls */}
      {isWalkOrRunSlot && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              {preset.slot === 'run' ? 'Run Master Controls' : 'Walk Master Controls'}
            </span>
            {cal.reverse && (
              <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-[#F3C454]/20 text-[#F3C454] border border-[#F3C454]/60">
                Backward
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => patchCal({ reverse: false })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                !cal.reverse ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <ArrowRight size={11} />
              <span>Forward</span>
            </button>
            <button
              type="button"
              onClick={() => patchCal({ reverse: true })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                cal.reverse ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <ArrowLeft size={11} />
              <span>Backward</span>
            </button>
          </div>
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

      {/* Axis & Orientation Fixer */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          Axis &amp; Orientation Fix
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
              className={`py-1 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                Math.abs((cal.facingYawDeg ?? 0) - deg) < 1 ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              Face {deg}°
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

      {/* Grounding & Root Motion Fixer */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Anchor size={11} />
            <span>Grounding &amp; Root Motion</span>
          </div>
          <button
            type="button"
            onClick={handleAutoGround}
            className={`px-2 py-0.5 rounded text-[9px] font-black inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            <ArrowDownToLine size={10} />
            <span>Auto-Ground</span>
          </button>
        </div>
        <SliderNumericPair
          label="Ground / Height Offset"
          value={cal.groundOffsetY ?? 0}
          min={-1.5}
          max={1.5}
          step={0.01}
          unit="m"
          onChange={(groundOffsetY) => patchCal({ groundOffsetY })}
        />
        <SliderNumericPair
          label="Vertical Bob Scale"
          value={Math.round((cal.bobScale ?? 1) * 100)}
          min={0}
          max={200}
          step={5}
          unit="%"
          onChange={(pct) => patchCal({ bobScale: pct / 100 })}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => patchCal({ lockRootXZ: !cal.lockRootXZ })}
            className={`py-1 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
              cal.lockRootXZ ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            Lock Travel XZ: {cal.lockRootXZ ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => patchCal({ lockRootY: !cal.lockRootY })}
            className={`py-1 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${
              cal.lockRootY ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            Lock Height Y: {cal.lockRootY ? 'On' : 'Off'}
          </button>
        </div>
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

      {/* Ordered Body-Part Pose Capsules: 1. Head -> 2. Arms -> 3. Hands & Grip -> 4. Legs & Feet -> 5. Torso */}
      <div className="flex items-center justify-between px-0.5 pt-0.5">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
          Body Position Adjustments
        </span>
        {Object.keys(cal).length > 0 && (
          <button
            type="button"
            onClick={() => {
              setComparingOriginal(false);
              setCal({});
              pushPreview({});
            }}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white underline underline-offset-2 whitespace-nowrap"
          >
            <RotateCcw size={9} />
            <span>Reset All</span>
          </button>
        )}
      </div>

      {/* 1. Head & Neck Capsule */}
      {(() => {
        const headVec = getJointVec('head');
        const neckVec = getJointVec('neck');
        const headEdited = hasHeadCalEdits(cal);
        return (
          <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOpenHead((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Head &amp; Neck
                </span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                  {headEdited ? <span>Tweaked</span> : null}
                  {openHead ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </span>
              </button>
              {headEdited && (
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets({ head: null, neck: null }, { headTiltDeg: undefined })
                  }
                  title="Reset Head & Neck"
                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#1C3325] text-[#B7D0BE] border border-[#365B43] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {openHead && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
                <SliderNumericPair
                  label="Head Tilt (Nod)"
                  value={cal.headTiltDeg ?? 0}
                  min={-35}
                  max={35}
                  step={1}
                  unit="°"
                  onChange={(headTiltDeg) => patchCal({ headTiltDeg })}
                />
                <SliderNumericPair
                  label="Head Turn (L / R)"
                  value={headVec[1]}
                  min={-65}
                  max={65}
                  step={1}
                  unit="°"
                  onChange={(v) => setRoleAxis('head', 1, v)}
                />
                <SliderNumericPair
                  label="Head Side Tilt"
                  value={headVec[2]}
                  min={-40}
                  max={40}
                  step={1}
                  unit="°"
                  onChange={(v) => setRoleAxis('head', 2, v)}
                />
                <div className="pt-1 border-t border-[#365B43]/35 space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Neck
                  </div>
                  <SliderNumericPair
                    label="Neck Pitch (Fwd / Back)"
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
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 2. Arms (Upper & Lower) Capsule */}
      {(() => {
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
        const forearmFlareVal =
          armSide === 'left'
            ? lLower[2]
            : armSide === 'right'
            ? -rLower[2]
            : Math.round((lLower[2] - rLower[2]) * 0.5);

        const armsEdited = hasArmCalEdits(cal);

        return (
          <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOpenArms((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Arms (Upper &amp; Lower)
                </span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                  {armsEdited ? <span>Tweaked</span> : null}
                  {openArms ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </span>
              </button>
              {armsEdited && (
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
                  title="Reset Arms & Elbows"
                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#1C3325] text-[#B7D0BE] border border-[#365B43] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {openArms && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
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
                  label="Shoulder / Clavicle Spread"
                  value={cal.shoulderSpreadDeg ?? 0}
                  min={-25}
                  max={35}
                  step={1}
                  unit="°"
                  onChange={(shoulderSpreadDeg) => patchCal({ shoulderSpreadDeg })}
                />

                {/* Side Selector */}
                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#365B43]/35">
                  <div className="grid grid-cols-3 gap-1 flex-1">
                    {(['left', 'both', 'right'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setArmSide(s)}
                        className={`py-1 px-1 rounded text-[9px] font-black capitalize whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          armSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {s === 'both' ? 'Both' : s === 'left' ? 'Left' : 'Right'}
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
                      title={`Mirror ${armSide} arm pose to opposite side`}
                      className={`px-2 py-1 rounded text-[9px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    >
                      <FlipHorizontal2 size={9} />
                      <span>Match Opp</span>
                    </button>
                  )}
                </div>

                {/* Upper Arm */}
                <div className="space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Upper Arm ({armSide === 'both' ? 'Both' : armSide === 'left' ? 'Left' : 'Right'})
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
                </div>

                {/* Lower Arm (Elbow & Forearm) */}
                <div className="pt-1 border-t border-[#365B43]/35 space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Lower Arm / Elbow ({armSide === 'both' ? 'Both' : armSide === 'left' ? 'Left' : 'Right'})
                  </div>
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
                  <SliderNumericPair
                    label="Forearm Flare / Roll"
                    value={forearmFlareVal}
                    min={-90}
                    max={90}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (armSide === 'left') setRoleAxis('leftLowerArm', 2, v);
                      else if (armSide === 'right') setRoleAxis('rightLowerArm', 2, -v);
                      else {
                        patchJointOffsets({
                          leftLowerArm: [lLower[0], lLower[1], v],
                          rightLowerArm: [rLower[0], rLower[1], -v],
                        });
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. Hands & Grip Controller */}
      {(() => {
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
            collapsible
            isOpen={openHands}
            onToggleOpen={() => setOpenHands((v) => !v)}
            editedLabel={hasHandCalEdits(cal) ? 'Tweaked' : undefined}
            subtitle="Wrist bend, twist, grip & fingers"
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

      {/* 4. Legs (Upper, Lower & Feet) Capsule */}
      {(() => {
        const lThigh = getJointVec('leftUpperLeg');
        const rThigh = getJointVec('rightUpperLeg');
        const lShin = getJointVec('leftLowerLeg');
        const rShin = getJointVec('rightLowerLeg');
        const lFoot = getJointVec('leftFoot');
        const rFoot = getJointVec('rightFoot');

        const thighFwdVal =
          legSide === 'left'
            ? lThigh[0]
            : legSide === 'right'
            ? rThigh[0]
            : Math.round((lThigh[0] + rThigh[0]) * 0.5);
        const thighTurnVal =
          legSide === 'left'
            ? lThigh[1]
            : legSide === 'right'
            ? -rThigh[1]
            : Math.round((lThigh[1] - rThigh[1]) * 0.5);
        const thighSpreadVal =
          legSide === 'left'
            ? lThigh[2]
            : legSide === 'right'
            ? -rThigh[2]
            : Math.round((lThigh[2] - rThigh[2]) * 0.5);

        const kneeBendVal =
          legSide === 'left'
            ? lShin[0]
            : legSide === 'right'
            ? rShin[0]
            : Math.round((lShin[0] + rShin[0]) * 0.5);
        const shinTwistVal =
          legSide === 'left'
            ? lShin[1]
            : legSide === 'right'
            ? -rShin[1]
            : Math.round((lShin[1] - rShin[1]) * 0.5);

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
        const ankleRollVal =
          legSide === 'left'
            ? lFoot[2]
            : legSide === 'right'
            ? -rFoot[2]
            : Math.round((lFoot[2] - rFoot[2]) * 0.5);

        const legsEdited = hasLegCalEdits(cal);

        return (
          <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOpenLegs((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Legs (Upper, Lower &amp; Feet)
                </span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                  {legsEdited ? <span>Tweaked</span> : null}
                  {openLegs ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </span>
              </button>
              {legsEdited && (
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
                  title="Reset Legs & Feet"
                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#1C3325] text-[#B7D0BE] border border-[#365B43] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {openLegs && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
                {/* Side Selector */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="grid grid-cols-3 gap-1 flex-1">
                    {(['left', 'both', 'right'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setLegSide(s)}
                        className={`py-1 px-1 rounded text-[9px] font-black capitalize whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                          legSide === s ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {s === 'both' ? 'Both' : s === 'left' ? 'Left' : 'Right'}
                      </button>
                    ))}
                  </div>
                  {legSide !== 'both' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (legSide === 'left') {
                          patchJointOffsets({
                            rightUpperLeg: [lThigh[0], -lThigh[1], -lThigh[2]],
                            rightLowerLeg: [lShin[0], -lShin[1], -lShin[2]],
                            rightFoot: [lFoot[0], -lFoot[1], -lFoot[2]],
                          });
                        } else {
                          patchJointOffsets({
                            leftUpperLeg: [rThigh[0], -rThigh[1], -rThigh[2]],
                            leftLowerLeg: [rShin[0], -rShin[1], -rShin[2]],
                            leftFoot: [rFoot[0], -rFoot[1], -rFoot[2]],
                          });
                        }
                      }}
                      title={`Mirror ${legSide} leg & foot pose to opposite side`}
                      className={`px-2 py-1 rounded text-[9px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    >
                      <FlipHorizontal2 size={9} />
                      <span>Match Opp</span>
                    </button>
                  )}
                </div>

                {/* Upper Leg (Thigh) */}
                <div className="space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Upper Leg / Thigh ({legSide === 'both' ? 'Both' : legSide === 'left' ? 'Left' : 'Right'})
                  </div>
                  <SliderNumericPair
                    label="Thigh Fwd / Back"
                    value={thighFwdVal}
                    min={-90}
                    max={90}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftUpperLeg', 0, v);
                      else if (legSide === 'right') setRoleAxis('rightUpperLeg', 0, v);
                      else {
                        patchJointOffsets({
                          leftUpperLeg: [v, lThigh[1], lThigh[2]],
                          rightUpperLeg: [v, rThigh[1], rThigh[2]],
                        });
                      }
                    }}
                  />
                  <SliderNumericPair
                    label="Thigh Turn Out / In"
                    value={thighTurnVal}
                    min={-55}
                    max={55}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftUpperLeg', 1, v);
                      else if (legSide === 'right') setRoleAxis('rightUpperLeg', 1, -v);
                      else {
                        patchJointOffsets({
                          leftUpperLeg: [lThigh[0], v, lThigh[2]],
                          rightUpperLeg: [rThigh[0], -v, rThigh[2]],
                        });
                      }
                    }}
                  />
                  <SliderNumericPair
                    label="Stance / Thigh Spread"
                    value={thighSpreadVal}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftUpperLeg', 2, v);
                      else if (legSide === 'right') setRoleAxis('rightUpperLeg', 2, -v);
                      else {
                        patchJointOffsets({
                          leftUpperLeg: [lThigh[0], lThigh[1], v],
                          rightUpperLeg: [rThigh[0], rThigh[1], -v],
                        });
                      }
                    }}
                  />
                </div>

                {/* Lower Leg (Knee & Shin) */}
                <div className="pt-1 border-t border-[#365B43]/35 space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Lower Leg / Knee ({legSide === 'both' ? 'Both' : legSide === 'left' ? 'Left' : 'Right'})
                  </div>
                  <SliderNumericPair
                    label="Knee Bend"
                    value={kneeBendVal}
                    min={-35}
                    max={125}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftLowerLeg', 0, v);
                      else if (legSide === 'right') setRoleAxis('rightLowerLeg', 0, v);
                      else {
                        patchJointOffsets({
                          leftLowerLeg: [v, lShin[1], lShin[2]],
                          rightLowerLeg: [v, rShin[1], rShin[2]],
                        });
                      }
                    }}
                  />
                  <SliderNumericPair
                    label="Shin Twist"
                    value={shinTwistVal}
                    min={-45}
                    max={45}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftLowerLeg', 1, v);
                      else if (legSide === 'right') setRoleAxis('rightLowerLeg', 1, -v);
                      else {
                        patchJointOffsets({
                          leftLowerLeg: [lShin[0], v, lShin[2]],
                          rightLowerLeg: [rShin[0], -v, rShin[2]],
                        });
                      }
                    }}
                  />
                </div>

                {/* Feet & Ankles */}
                <div className="pt-1 border-t border-[#365B43]/35 space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Feet &amp; Ankles ({legSide === 'both' ? 'Both' : legSide === 'left' ? 'Left' : 'Right'})
                  </div>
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
                  <SliderNumericPair
                    label="Ankle Roll / Tilt"
                    value={ankleRollVal}
                    min={-40}
                    max={40}
                    step={1}
                    unit="°"
                    onChange={(v) => {
                      if (legSide === 'left') setRoleAxis('leftFoot', 2, v);
                      else if (legSide === 'right') setRoleAxis('rightFoot', 2, -v);
                      else {
                        patchJointOffsets({
                          leftFoot: [lFoot[0], lFoot[1], v],
                          rightFoot: [rFoot[0], rFoot[1], -v],
                        });
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 5. Torso & Posture Capsule */}
      {(() => {
        const chestVec = getJointVec('chest');
        const spineVec = getJointVec('spine');
        const hipsVec = getJointVec('hips');
        const torsoEdited = hasTorsoCalEdits(cal);

        return (
          <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOpenTorso((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Torso &amp; Posture
                </span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                  {torsoEdited ? <span>Tweaked</span> : null}
                  {openTorso ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </span>
              </button>
              {torsoEdited && (
                <button
                  type="button"
                  onClick={() =>
                    patchJointOffsets(
                      { chest: null, spine: null, hips: null },
                      { torsoLeanDeg: undefined, intensity: undefined }
                    )
                  }
                  title="Reset Torso & Hips"
                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#1C3325] text-[#B7D0BE] border border-[#365B43] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={9} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {openTorso && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2">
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
                  label="Spine Twist (Mid L / R)"
                  value={spineVec[1]}
                  min={-45}
                  max={45}
                  step={1}
                  unit="°"
                  onChange={(v) => setRoleAxis('spine', 1, v)}
                />
                <SliderNumericPair
                  label="Spine Side Bend"
                  value={spineVec[2]}
                  min={-30}
                  max={30}
                  step={1}
                  unit="°"
                  onChange={(v) => setRoleAxis('spine', 2, v)}
                />
                <div className="pt-1 border-t border-[#365B43]/35 space-y-2">
                  <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Pelvis &amp; Overall Strength
                  </div>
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
                  <SliderNumericPair
                    label="Motion Strength"
                    value={Math.round((cal.intensity ?? 1) * 100)}
                    min={0}
                    max={200}
                    step={5}
                    unit="%"
                    onChange={(pct) => patchCal({ intensity: pct / 100 })}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Per-Joint Rotation & Positional Push Tweaker */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenJoints((v) => !v)}
          className="w-full px-2.5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]"
        >
          <span>Per-Joint Offset ({modifiedJointKeys.length} tweaked)</span>
          {openJoints ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {openJoints && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-[#365B43]/50 space-y-2">
            <select
              value={selectedJoint}
              onChange={(e) => setSelectedJoint(e.target.value)}
              className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
            >
              {JOINT_OFFSET_OPTIONS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>

            <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
              Rotate Offset (deg)
            </div>
            <SliderNumericPair label="Pitch X" value={jointRot[0]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(0, v)} />
            <SliderNumericPair label="Yaw Y" value={jointRot[1]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(1, v)} />
            <SliderNumericPair label="Roll Z" value={jointRot[2]} min={-90} max={90} step={1} unit="°" onChange={(v) => setJointRotAxis(2, v)} />

            <div className="text-[9px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3] pt-1">
              Push Joint Position (m)
            </div>
            <SliderNumericPair label="Push X (Side)" value={jointPos[0]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(0, v)} />
            <SliderNumericPair label="Push Y (Up/Down)" value={jointPos[1]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(1, v)} />
            <SliderNumericPair label="Push Z (Fwd/Back)" value={jointPos[2]} min={-0.6} max={0.6} step={0.01} unit="m" onChange={(v) => setJointPosAxis(2, v)} />

            {modifiedJointKeys.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {modifiedJointKeys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedJoint(k)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                      selectedJoint === k
                        ? 'bg-[#F3C454] text-[#111] border-[#F3C454]'
                        : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Trim & Timeline Default Mask */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          Trim &amp; Timeline Defaults
        </div>
        <SliderNumericPair
          label="Trim Start"
          value={Math.round((cal.trimStartNorm ?? 0) * 100)}
          min={0}
          max={90}
          step={1}
          unit="%"
          onChange={(pct) =>
            patchCal({
              trimStartNorm: Math.min((cal.trimEndNorm ?? 1) - 0.05, pct / 100),
            })
          }
        />
        <SliderNumericPair
          label="Trim End"
          value={Math.round((cal.trimEndNorm ?? 1) * 100)}
          min={10}
          max={100}
          step={1}
          unit="%"
          onChange={(pct) =>
            patchCal({
              trimEndNorm: Math.max((cal.trimStartNorm ?? 0) + 0.05, pct / 100),
            })
          }
        />
        <label className="block space-y-1 text-[10px] font-bold">
          <span className="text-slate-600 dark:text-[#9CB0A3]">Default Body Layer Mask</span>
          <select
            value={defaultMask}
            onChange={(e) => setDefaultMask(e.target.value as StoryAnimLayerMask)}
            className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
          >
            {LAYER_MASK_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Commit / Save Buttons */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveDefault(false)}
            className={`flex-1 min-w-0 py-2 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-opacity ${EMBOSSED_TAB_BASE} ${
              hasUnsavedChanges
                ? EMBOSSED_TAB_YELLOW
                : `${EMBOSSED_TAB_DARK} opacity-65 hover:opacity-95`
            }`}
          >
            <Save size={12} className="shrink-0" />
            <span className="truncate">{isSaving ? 'Saving...' : 'Save as Character Default'}</span>
          </button>
          <span
            className={`text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              hasUnsavedChanges
                ? 'text-[#B45309] dark:text-[#F3C454]'
                : 'text-emerald-800 dark:text-[#9CB0A3]'
            }`}
          >
            {!hasUnsavedChanges && <Check size={11} />}
            <span>{hasUnsavedChanges ? 'Unsaved' : 'Saved'}</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void handleSaveDefault(true)}
            className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Copy size={11} />
            <span>Save As Copy</span>
          </button>
          <button
            type="button"
            disabled={!resolvedCharId}
            onClick={handleCommit}
            className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN} ${
              !resolvedCharId ? 'opacity-50' : ''
            }`}
          >
            <Plus size={11} />
            <span>Add to Timeline</span>
          </button>
        </div>
        {statusMsg && (
          <div className="text-[11px] font-semibold text-emerald-900 dark:text-[#F3C454] text-center">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};

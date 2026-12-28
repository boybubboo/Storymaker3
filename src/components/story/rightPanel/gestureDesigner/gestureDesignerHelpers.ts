import { uid } from '../../../../utils/terrain';
import {
  convertClipToMotionPreset,
  type parseMotionAssetFile,
} from '../../../../three/animation/mixamoMotionImporter';
import type {
  CustomMotionPreset,
  StoryAnimLayerMask,
  StoryHandPose,
} from '../../../../types/maker';
import {
  GESTURE_SCULPT_KEYS,
  type GestureDesignerKeyframe,
  type GesturePalmMode,
  type GesturePoseSculptDelta,
} from '../../storyGestureDesigner';

export const KEY_SNAP_EPS = 0.02;

export function sanitizeGestureSculptDelta(delta: GesturePoseSculptDelta): GesturePoseSculptDelta {
  const clean: GesturePoseSculptDelta = {};
  for (const k of GESTURE_SCULPT_KEYS) {
    const val = delta[k];
    if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) > 0.05) {
      clean[k] = Math.round(val * 10) / 10;
    }
  }
  return clean;
}

export function upsertGestureSculptKey(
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

export interface ExtraHandShapePreset {
  id: string;
  label: string;
  description: string;
  pose: Partial<StoryHandPose>;
}

export const EXTRA_HAND_SHAPE_PRESETS: ExtraHandShapePreset[] = [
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

export type ArmSculptFieldSpec = {
  rightKey: keyof GesturePoseSculptDelta;
  leftKey: keyof GesturePoseSculptDelta;
  rightSign: 1 | -1;
  leftSign: 1 | -1;
};

export const ARM_SCULPT_FIELDS = {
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

export type ArmSculptFieldId = keyof typeof ARM_SCULPT_FIELDS;

export const UPPER_ARM_KEYS: Array<keyof GesturePoseSculptDelta> = [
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

export const LOWER_ARM_KEYS: Array<keyof GesturePoseSculptDelta> = [
  'rightLowerArmRx',
  'rightLowerArmRy',
  'rightLowerArmRz',
  'leftLowerArmRx',
  'leftLowerArmRy',
  'leftLowerArmRz',
];

export const WRIST_SCULPT_KEYS: Array<keyof GesturePoseSculptDelta> = [
  'rightHandRx',
  'rightHandRy',
  'rightHandRz',
  'leftHandRx',
  'leftHandRy',
  'leftHandRz',
];

export const PALM_MODE_LABELS: Record<GesturePalmMode, string> = {
  palmToPin: 'Palm-to-Pin',
  palmInward: 'Palm Inward',
  palmOutward: 'Palm Outward',
  palmUp: 'Palm Up',
  palmDown: 'Palm Down',
};

export const MASK_OPTIONS: ReadonlyArray<{ id: StoryAnimLayerMask; label: string }> = [
  { id: 'upperBody', label: 'Upper Body' },
  { id: 'armsOnly', label: 'Arms Only' },
  { id: 'fullBody', label: 'Full Body' },
];

export const gestureAccordionHeaderCls =
  'w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors';
export const gestureAccordionTitleCls =
  'inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-900 dark:text-zinc-100';
export const gestureAccordionMetaCls =
  'inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-zinc-500';

export function selectBestMovingClipIndex(
  parsed: Awaited<ReturnType<typeof parseMotionAssetFile>>
): number {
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
}

export function inspectPresetArmMotion(
  preset: CustomMotionPreset
): { boneCount: number; maxArmSpanDeg: number; hasArmBones: boolean; warning: string | null } {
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
}

export function getArmMotionWarning(preset: CustomMotionPreset): string | null {
  return inspectPresetArmMotion(preset).warning;
}

export function convertParsedClipForGesture(
  source: Awaited<ReturnType<typeof parseMotionAssetFile>>,
  clipIndex: number,
  clipLabel: string,
  targetLoop: boolean,
  targetMask: StoryAnimLayerMask
): { preset: CustomMotionPreset; warning: string | null } {
  const converted = convertClipToMotionPreset({
    source,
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
}

import { uid } from '../../../../utils/terrain';
import {
  ACTION_SCULPT_KEYS,
  type ActionDesignerKeyframe,
  type ActionHandPoses,
  type ActionPoseSculptDelta,
  type StoryActionDesignerId,
} from '../../storyActionDesigner';
import type { StoryHandGripValue } from '../StoryHandGripControllerCard';

export const KEY_SNAP_EPS = 0.02;

export type ActionSculptRegion = 'hands' | 'arms' | 'head' | 'torso' | 'legs';

export const SCULPT_REGIONS: { id: ActionSculptRegion; label: string }[] = [
  { id: 'hands', label: 'Hands' },
  { id: 'arms', label: 'Arms' },
  { id: 'head', label: 'Head' },
  { id: 'torso', label: 'Torso' },
  { id: 'legs', label: 'Legs' },
];

export const HAND_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>([
  'throwObject',
  'pickUp',
  'putDown',
  'reachOpen',
  'pushPull',
]);

export const ARM_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>(['vaultOver', 'climbOver']);

export const LEG_PRIMARY_ACTIONS = new Set<StoryActionDesignerId>([
  'stepOver',
  'jumpOver',
  'runningJump',
  'dropDown',
  'kneelCrouch',
]);

export function getDefaultSculptRegion(actionId: StoryActionDesignerId): ActionSculptRegion {
  if (HAND_PRIMARY_ACTIONS.has(actionId)) return 'hands';
  if (ARM_PRIMARY_ACTIONS.has(actionId)) return 'arms';
  if (LEG_PRIMARY_ACTIONS.has(actionId)) return 'legs';
  return 'torso';
}

export function getDefaultHandSideForAction(
  actionId: StoryActionDesignerId,
  leadSide: 'left' | 'right'
): 'left' | 'right' | 'both' {
  if (actionId === 'pushPull' || actionId === 'vaultOver' || actionId === 'climbOver') {
    return 'both';
  }
  return leadSide;
}

export const ACTION_EXTRA_HAND_SHAPES: {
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

export const ARM_SCULPT_FIELDS = [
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

export const LEG_SCULPT_FIELDS = [
  'ThighLift',
  'ThighSpread',
  'ThighTwist',
  'KneeBend',
  'FootAngle',
  'FootTurn',
  'FootRoll',
] as const;

export const HEAD_SCULPT_KEYS: (keyof ActionPoseSculptDelta)[] = [
  'headPitch',
  'headYaw',
  'headRoll',
  'neckPitch',
  'neckYaw',
  'neckRoll',
];

export const TORSO_SCULPT_KEYS: (keyof ActionPoseSculptDelta)[] = [
  'hipsY',
  'rootZ',
  'bodyYaw',
  'hipsPitch',
  'hipsRoll',
  'torsoLean',
  'torsoTwist',
  'torsoSideBend',
];

export const PIN_PATH_SYNCABLE_ACTIONS = new Set<StoryActionDesignerId>([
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

export function sanitizeSculptDelta(delta: ActionPoseSculptDelta): ActionPoseSculptDelta {
  const clean: ActionPoseSculptDelta = {};
  for (const k of ACTION_SCULPT_KEYS) {
    const val = delta[k];
    if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) > 0.001) {
      clean[k] = Math.round(val * 1000) / 1000;
    }
  }
  return clean;
}

export function cloneActionHandPoses(hp?: ActionHandPoses | null): ActionHandPoses | undefined {
  if (!hp || (!hp.left && !hp.right)) return undefined;
  return {
    ...(hp.left ? { left: { ...hp.left } } : {}),
    ...(hp.right ? { right: { ...hp.right } } : {}),
  };
}

export function upsertSculptKeyframe(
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

export const actionAccordionHeaderCls = (_accent = false) =>
  'w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors';

export const actionAccordionTitleCls = (accent = false) =>
  `inline-flex items-center gap-1.5 text-[10.5px] font-semibold min-w-0 ${
    accent ? 'text-slate-900 dark:text-zinc-100' : 'text-slate-800 dark:text-zinc-200'
  }`;

export const actionAccordionMetaCls =
  'text-[10px] font-mono tabular-nums text-slate-500 dark:text-zinc-500 shrink-0';

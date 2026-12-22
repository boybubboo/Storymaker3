import type {
  CustomClipSlot,
  StoryAnimLayerMask,
  StoryHandPose,
  StoryMotionChainStep,
  StoryPuppetJointPose,
  StoryPuppetPartId,
} from '../../types/maker';
import { clampNum, DEFAULT_HAND_POSE, EMPTY_PUPPET_JOINT_POSE } from './storyHelpers';

export type StoryGestureOverlayId =
  | 'talkHands'
  | 'explainOpen'
  | 'friendlyWave'
  | 'shrugReact'
  | 'pointOut'
  | 'listenFold'
  | 'handsOnHips'
  | 'holdCupSip';

export interface StoryGestureOverlayPreset {
  id: StoryGestureOverlayId;
  label: string;
  shortLabel: string;
  summary: string;
  slot: CustomClipSlot;
  presetId: string;
  defaultMask: 'armsOnly' | 'upperBody';
  defaultDurationSec: number;
  blendIn: number;
  blendOut: number;
  loop: boolean;
  /** Optional additive arm/shoulder/torso/hand pose layered with smooth blendIn/blendOut */
  puppetPose?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
  /** Optional hand/finger curl poses layered while this gesture overlay is active */
  handPoses?: { left?: Partial<StoryHandPose>; right?: Partial<StoryHandPose> };
}

export const STORY_QUICK_GESTURE_OVERLAYS: StoryGestureOverlayPreset[] = [
  {
    id: 'talkHands',
    label: 'Talk Hands',
    shortLabel: 'Talk',
    summary: 'Conversational upper-body talking motion layered cleanly over idle, walk, or sit.',
    slot: 'talk',
    presetId: 'mot_talk',
    defaultMask: 'upperBody',
    defaultDurationSec: 2.8,
    blendIn: 0.28,
    blendOut: 0.35,
    loop: true,
  },
  {
    id: 'explainOpen',
    label: 'Open Explain',
    shortLabel: 'Explain',
    summary: 'Raised open-palm explaining arms that keep hips and legs locked to your base clip.',
    slot: 'talk',
    presetId: 'mot_talk',
    defaultMask: 'armsOnly',
    defaultDurationSec: 2.6,
    blendIn: 0.25,
    blendOut: 0.35,
    loop: true,
    puppetPose: {
      leftArm: { rxDeg: 22, ryDeg: -10, rzDeg: -18 },
      rightArm: { rxDeg: 22, ryDeg: 10, rzDeg: 18 },
      leftLowerArm: { rxDeg: 44, ryDeg: -18 },
      rightLowerArm: { rxDeg: 44, ryDeg: 18 },
      leftHand: { rxDeg: -12, ryDeg: -14 },
      rightHand: { rxDeg: -12, ryDeg: 14 },
    },
    handPoses: {
      left: { preset: 'open', fingerBend: 0.08, thumbBend: 0.06, splay: 0.35, wristBendDeg: -12 },
      right: { preset: 'open', fingerBend: 0.08, thumbBend: 0.06, splay: 0.35, wristBendDeg: -12 },
    },
  },
  {
    id: 'friendlyWave',
    label: 'Friendly Wave',
    shortLabel: 'Wave',
    summary: 'Warm upper-body wave layered over standing, walking, or sitting.',
    slot: 'wave',
    presetId: 'mot_wave',
    defaultMask: 'upperBody',
    defaultDurationSec: 2.0,
    blendIn: 0.22,
    blendOut: 0.3,
    loop: false,
  },
  {
    id: 'shrugReact',
    label: 'Shrug / React',
    shortLabel: 'Shrug',
    summary: 'Quick shoulders-up, open-palms shrug that smoothly returns to neutral.',
    slot: 'idle',
    presetId: 'mot_shrug',
    defaultMask: 'armsOnly',
    defaultDurationSec: 1.5,
    blendIn: 0.2,
    blendOut: 0.32,
    loop: false,
    puppetPose: {
      leftArm: { rxDeg: 14, ryDeg: -8, rzDeg: -26, offsetY: 0.035 },
      rightArm: { rxDeg: 14, ryDeg: 8, rzDeg: 26, offsetY: 0.035 },
      leftLowerArm: { rxDeg: 58, ryDeg: -26 },
      rightLowerArm: { rxDeg: 58, ryDeg: 26 },
      leftHand: { rxDeg: -24, ryDeg: -22 },
      rightHand: { rxDeg: -24, ryDeg: 22 },
    },
    handPoses: {
      left: { preset: 'open', fingerBend: 0.05, thumbBend: 0.05, splay: 0.45, wristBendDeg: -20 },
      right: { preset: 'open', fingerBend: 0.05, thumbBend: 0.05, splay: 0.45, wristBendDeg: -20 },
    },
  },
  {
    id: 'pointOut',
    label: 'Point Out',
    shortLabel: 'Point',
    summary: 'Extends the right arm and index finger (use Mirror for left hand).',
    slot: 'idle',
    presetId: 'mot_point',
    defaultMask: 'armsOnly',
    defaultDurationSec: 1.7,
    blendIn: 0.18,
    blendOut: 0.3,
    loop: false,
    puppetPose: {
      rightArm: { rxDeg: -56, ryDeg: -10, rzDeg: 12 },
      rightLowerArm: { rxDeg: -8, ryDeg: 0 },
      rightHand: { rxDeg: -4, ryDeg: 0 },
    },
    handPoses: {
      right: {
        preset: 'point',
        fingerBend: 0.65,
        indexBend: 0,
        thumbBend: 0.45,
        middleBend: 0.78,
        ringBend: 0.82,
        pinkyBend: 0.85,
      },
    },
  },
  {
    id: 'listenFold',
    label: 'Folded Listen',
    shortLabel: 'Fold Arms',
    summary: 'Relaxed folded arms across torso for attentive listening beats.',
    slot: 'idle',
    presetId: 'mot_fold',
    defaultMask: 'armsOnly',
    defaultDurationSec: 3.0,
    blendIn: 0.3,
    blendOut: 0.4,
    loop: true,
    puppetPose: {
      leftArm: { rxDeg: 34, ryDeg: 24, rzDeg: -12 },
      rightArm: { rxDeg: 34, ryDeg: -24, rzDeg: 12 },
      leftLowerArm: { rxDeg: 68, ryDeg: -22 },
      rightLowerArm: { rxDeg: 68, ryDeg: 22 },
      leftHand: { rxDeg: 16, ryDeg: -10 },
      rightHand: { rxDeg: 16, ryDeg: 10 },
    },
    handPoses: {
      left: { preset: 'relaxed', fingerBend: 0.34, thumbBend: 0.25 },
      right: { preset: 'relaxed', fingerBend: 0.34, thumbBend: 0.25 },
    },
  },
  {
    id: 'handsOnHips',
    label: 'Hands on Hips',
    shortLabel: 'On Hips',
    summary: 'Confident elbows-out hips pose that holds clean over walking or standing.',
    slot: 'idle',
    presetId: 'mot_hips',
    defaultMask: 'armsOnly',
    defaultDurationSec: 2.6,
    blendIn: 0.25,
    blendOut: 0.35,
    loop: true,
    puppetPose: {
      leftArm: { rxDeg: 16, ryDeg: -24, rzDeg: -38 },
      rightArm: { rxDeg: 16, ryDeg: 24, rzDeg: 38 },
      leftLowerArm: { rxDeg: 78, ryDeg: 28 },
      rightLowerArm: { rxDeg: 78, ryDeg: -28 },
      leftHand: { rxDeg: 24, ryDeg: 0 },
      rightHand: { rxDeg: 24, ryDeg: 0 },
    },
    handPoses: {
      left: { preset: 'relaxed', fingerBend: 0.42, thumbBend: 0.18 },
      right: { preset: 'relaxed', fingerBend: 0.42, thumbBend: 0.18 },
    },
  },
  {
    id: 'holdCupSip',
    label: 'Hold Cup / Sip',
    shortLabel: 'Sip Cup',
    summary: 'Brings one hand gently toward the chest with a relaxed cup grip (use Mirror to switch hand).',
    slot: 'idle',
    presetId: 'mot_sip',
    defaultMask: 'armsOnly',
    defaultDurationSec: 2.8,
    blendIn: 0.28,
    blendOut: 0.38,
    loop: true,
    puppetPose: {
      rightArm: { rxDeg: -22, ryDeg: -14, rzDeg: 10 },
      rightLowerArm: { rxDeg: 76, ryDeg: -18 },
      rightHand: { rxDeg: -8, ryDeg: -14 },
    },
    handPoses: {
      right: {
        preset: 'grip',
        fingerBend: 0.62,
        thumbBend: 0.36,
        indexBend: 0.58,
        middleBend: 0.64,
        ringBend: 0.68,
        pinkyBend: 0.72,
      },
    },
  },
];

const MIRROR_PART_PAIRS: Partial<Record<StoryPuppetPartId, StoryPuppetPartId>> = {
  leftArm: 'rightArm',
  rightArm: 'leftArm',
  leftLowerArm: 'rightLowerArm',
  rightLowerArm: 'leftLowerArm',
  leftHand: 'rightHand',
  rightHand: 'leftHand',
};

function toFullJointPose(
  partial: Partial<StoryPuppetJointPose>,
  strength: number
): StoryPuppetJointPose {
  const k = clampNum(strength, 0.3, 1.5);
  return {
    rxDeg: Number(((partial.rxDeg ?? EMPTY_PUPPET_JOINT_POSE.rxDeg) * k).toFixed(2)),
    ryDeg: Number(((partial.ryDeg ?? EMPTY_PUPPET_JOINT_POSE.ryDeg) * k).toFixed(2)),
    rzDeg: Number(((partial.rzDeg ?? EMPTY_PUPPET_JOINT_POSE.rzDeg) * k).toFixed(2)),
    offsetX: Number(((partial.offsetX ?? 0) * k).toFixed(4)),
    offsetY: Number(((partial.offsetY ?? 0) * k).toFixed(4)),
    offsetZ: Number(((partial.offsetZ ?? 0) * k).toFixed(4)),
  };
}

export function scaleGesturePuppetPose(
  pose: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> | undefined,
  strength = 1,
  mirror = false
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined {
  if (!pose) return undefined;
  const entries = Object.entries(pose) as Array<
    [StoryPuppetPartId, Partial<StoryPuppetJointPose> | undefined]
  >;
  if (entries.length === 0) return undefined;

  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
  for (const [partId, partial] of entries) {
    if (!partial) continue;
    const targetId = mirror ? (MIRROR_PART_PAIRS[partId] ?? partId) : partId;
    const scaled = toFullJointPose(partial, strength);
    if (mirror) {
      scaled.ryDeg = Number((-scaled.ryDeg).toFixed(2));
      scaled.rzDeg = Number((-scaled.rzDeg).toFixed(2));
      scaled.offsetX = Number((-scaled.offsetX).toFixed(4));
    }
    out[targetId] = scaled;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function toFullHandPose(partial: Partial<StoryHandPose> | undefined): StoryHandPose | undefined {
  if (!partial) return undefined;
  return {
    ...DEFAULT_HAND_POSE,
    ...partial,
  };
}

function buildGestureHandPoses(
  hands: StoryGestureOverlayPreset['handPoses'],
  mirror = false
): { left?: StoryHandPose; right?: StoryHandPose } | undefined {
  if (!hands) return undefined;
  const left = toFullHandPose(mirror ? hands.right : hands.left);
  const right = toFullHandPose(mirror ? hands.left : hands.right);
  return left || right ? { ...(left ? { left } : {}), ...(right ? { right } : {}) } : undefined;
}

export interface BuildGestureOverlayOptions {
  id: string;
  playhead: number;
  sceneDurationSec: number;
  durationSec?: number;
  mask?: 'armsOnly' | 'upperBody';
  strength?: number;
  mirror?: boolean;
  speed?: number;
  blendSec?: number;
}

/**
 * Builds a non-destructive masked StoryMotionChainStep for a gesture overlay.
 * Always sets `autoTravel: false` and smooth blendIn/blendOut so legs, root motion,
 * and post-gesture arm recovery remain clean.
 */
export function buildGestureOverlayStep(
  preset: StoryGestureOverlayPreset,
  opts: BuildGestureOverlayOptions
): StoryMotionChainStep {
  const safeDur = Math.max(0.5, opts.sceneDurationSec || 8);
  const startTime = Number(clampNum(opts.playhead, 0, 0.96).toFixed(4));
  const reqSec = Math.max(0.4, opts.durationSec ?? preset.defaultDurationSec);
  const durationNorm = Number(
    clampNum(reqSec / safeDur, 0.04, Math.max(0.04, 1 - startTime)).toFixed(4)
  );
  const mirror = Boolean(opts.mirror);
  const strength = clampNum(opts.strength ?? 1, 0.3, 1.5);
  const maxBlend = Math.max(0.1, (durationNorm * safeDur) * 0.45);
  const blendIn = Number(
    clampNum(opts.blendSec ?? preset.blendIn, 0.1, maxBlend).toFixed(2)
  );
  const blendOut = Number(
    clampNum(opts.blendSec ?? preset.blendOut, 0.12, maxBlend).toFixed(2)
  );
  const puppetPose = scaleGesturePuppetPose(preset.puppetPose, strength, mirror);
  const handPoses = buildGestureHandPoses(preset.handPoses, mirror);

  return {
    id: opts.id,
    presetId: preset.presetId,
    label: mirror ? `${preset.label} (L/R)` : preset.label,
    slot: preset.slot,
    bodyMask: opts.mask ?? preset.defaultMask,
    speed: Number(clampNum(opts.speed ?? 1, 0.4, 2.0).toFixed(2)),
    blendIn,
    blendOut,
    mirror,
    loop: preset.loop,
    autoTravel: false,
    startTime,
    durationNorm,
    ...(puppetPose ? { puppetPose } : {}),
    ...(handPoses ? { handPoses } : {}),
  };
}

/**
 * Returns only upper-body / arms-only gesture overlay clips from a motionChain,
 * sorted chronologically so the UI can manage them separately from base clips.
 */
export function getActiveGestureOverlays(
  motionChain: StoryMotionChainStep[] | undefined
): StoryMotionChainStep[] {
  if (!motionChain || motionChain.length === 0) return [];
  return motionChain
    .filter((step) => {
      const m: StoryAnimLayerMask = step.bodyMask ?? 'fullBody';
      return m === 'upperBody' || m === 'armsOnly';
    })
    .slice()
    .sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));
}

/**
 * Returns true if a proposed overlay span overlaps an existing upperBody/armsOnly overlay.
 */
export function findGestureOverlayOverlap(
  motionChain: StoryMotionChainStep[] | undefined,
  startTime: number,
  durationNorm: number
): StoryMotionChainStep | null {
  const endTime = startTime + durationNorm;
  for (const ov of getActiveGestureOverlays(motionChain)) {
    const s = ov.startTime ?? 0;
    const e = s + (ov.durationNorm ?? 0.25);
    if (startTime < e - 0.01 && endTime > s + 0.01) {
      return ov;
    }
  }
  return null;
}

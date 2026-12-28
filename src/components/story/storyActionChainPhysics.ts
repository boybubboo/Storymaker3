import type {
  StoryActionChainLink,
  StoryHandPose,
  StoryPinPathPlan,
} from '../../types/story';

export const ACTION_CHAIN_COLORS = {
  walk: '#2BB673',
  pickUp: '#4ADE80',
  throw: '#F97316',
  pause: '#9CB0A3',
} as const;

export interface ThrowBallisticsResult {
  fromPos: [number, number, number];
  targetPos: [number, number, number];
  velocity: [number, number, number];
  forwardXZ: [number, number];
  yawDeg: number;
  speedMps: number;
  launchAngleDeg: number;
  flightDurationSec: number;
  horizontalDistMeters: number;
  peakY: number;
  gravity: number;
  /** Estimated throw force in Newtons for a 0.45kg stone/prop over a 0.16s release impulse */
  estimatedForceN: number;
  sampledArcPoints: [number, number, number][];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Computes the character's hand release origin in world space.
 */
export function computeThrowReleaseOrigin(
  rootPos: [number, number, number],
  yawDeg: number,
  handSide: 'right' | 'left' = 'right'
): [number, number, number] {
  const rad = (yawDeg * Math.PI) / 180;
  const fwdX = Math.sin(rad);
  const fwdZ = Math.cos(rad);
  const rightX = -Math.cos(rad);
  const rightZ = Math.sin(rad);
  const sideSign = handSide === 'left' ? -1 : 1;
  return [
    r3(rootPos[0] + fwdX * 0.42 + rightX * 0.24 * sideSign),
    r3(rootPos[1] + 1.32),
    r3(rootPos[2] + fwdZ * 0.42 + rightZ * 0.24 * sideSign),
  ];
}

/**
 * Solves exact parabolic throw ballistics from a hand release point to a pinned target point.
 * Ensures the projectile passes through `targetPos` (including elevated or lower ledges)
 * with realistic launch angle, speed, flight duration, and sampled arc preview points.
 */
export function solveThrowBallistics(params: {
  fromPos: [number, number, number];
  targetPos: [number, number, number];
  arcHeightDeg?: number;
  gravity?: number;
  propMassKg?: number;
  samples?: number;
}): ThrowBallisticsResult {
  const {
    fromPos,
    targetPos,
    arcHeightDeg = 32,
    gravity = 9.81,
    propMassKg = 0.45,
    samples = 24,
  } = params;

  const g = Math.max(1.0, gravity);
  const dx = targetPos[0] - fromPos[0];
  const dy = targetPos[1] - fromPos[1];
  const dz = targetPos[2] - fromPos[2];
  const horizDist = Math.hypot(dx, dz);

  // Direction along XZ (fallback +Z if target is directly above/below)
  const dirX = horizDist > 0.01 ? dx / horizDist : 0;
  const dirZ = horizDist > 0.01 ? dz / horizDist : 1;
  const yawDeg = Math.round(((Math.atan2(dirX, dirZ) * 180) / Math.PI) * 10) / 10;

  // Pick a guaranteed-feasible peak height above BOTH start and target based on desired arc elevation
  const clampedAngleDeg = clamp(arcHeightDeg, 10, 72);
  const angleFactor = Math.tan((clampedAngleDeg * Math.PI) / 180);
  const baseApex = Math.max(fromPos[1], targetPos[1]);
  const desiredArcClearance =
    horizDist > 0.1
      ? clamp(horizDist * angleFactor * 0.34, 0.28, 6.5)
      : Math.max(0.5, dy + 0.6);
  const peakY = baseApex + desiredArcClearance;

  // Exact ballistic time: rise from fromPos.y -> peakY, then fall peakY -> targetPos.y
  const hUp = Math.max(0.05, peakY - fromPos[1]);
  const hDown = Math.max(0.05, peakY - targetPos[1]);
  const vy = Math.sqrt(2 * g * hUp);
  const tUp = vy / g;
  const tDown = Math.sqrt((2 * hDown) / g);
  const flightDurationSec = Math.max(0.18, tUp + tDown);

  const vHoriz = horizDist / flightDurationSec;
  const vx = dirX * vHoriz;
  const vz = dirZ * vHoriz;
  const speedMps = Math.hypot(vx, vy, vz);
  const launchAngleDeg = (Math.atan2(vy, Math.max(1e-4, vHoriz)) * 180) / Math.PI;
  const estimatedForceN = (propMassKg * speedMps) / 0.16;

  const count = Math.max(8, samples);
  const sampledArcPoints: [number, number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * flightDurationSec;
    sampledArcPoints.push([
      r3(fromPos[0] + vx * t),
      r3(fromPos[1] + vy * t - 0.5 * g * t * t),
      r3(fromPos[2] + vz * t),
    ]);
  }

  return {
    fromPos: [r3(fromPos[0]), r3(fromPos[1]), r3(fromPos[2])],
    targetPos: [r3(targetPos[0]), r3(targetPos[1]), r3(targetPos[2])],
    velocity: [r3(vx), r3(vy), r3(vz)],
    forwardXZ: [r3(dirX), r3(dirZ)],
    yawDeg,
    speedMps: Math.round(speedMps * 100) / 100,
    launchAngleDeg: Math.round(launchAngleDeg * 10) / 10,
    flightDurationSec: Math.round(flightDurationSec * 100) / 100,
    horizontalDistMeters: Math.round(horizDist * 100) / 100,
    peakY: r3(peakY),
    gravity: g,
    estimatedForceN: Math.round(estimatedForceN * 10) / 10,
    sampledArcPoints,
  };
}

/**
 * Generates realistic hand grasp poses for the Action Chain:
 * - 'open': wide reaching hand before grasping an object
 * - 'closed': firm power grip closing around a rock/prop
 * - 'release': fingers splaying open cleanly as the object launches
 */
export function buildGraspHandPose(stage: 'open' | 'closed' | 'release'): StoryHandPose {
  if (stage === 'open') {
    return {
      preset: 'open',
      fingerBend: -0.25,
      thumbBend: -0.2,
      indexBend: -0.22,
      middleBend: -0.25,
      ringBend: -0.22,
      pinkyBend: -0.2,
      splay: 0.35,
      wristBendDeg: -10,
      wristRotateDeg: 0,
      wristTiltDeg: 0,
    };
  }
  if (stage === 'closed') {
    return {
      preset: 'fist',
      fingerBend: 0.85,
      thumbBend: 0.72,
      indexBend: 0.82,
      middleBend: 0.88,
      ringBend: 0.9,
      pinkyBend: 0.92,
      splay: -0.2,
      wristBendDeg: 6,
      wristRotateDeg: 0,
      wristTiltDeg: 0,
    };
  }
  // release
  return {
    preset: 'open',
    fingerBend: -0.35,
    thumbBend: -0.3,
    indexBend: -0.38,
    middleBend: -0.35,
    ringBend: -0.32,
    pinkyBend: -0.3,
    splay: 0.45,
    wristBendDeg: 18,
    wristRotateDeg: 0,
    wristTiltDeg: 0,
  };
}

export function resolveActionChainLinks(params: {
  plan: Pick<
    StoryPinPathPlan,
    | 'endAction'
    | 'redTargetItemId'
    | 'actionHand'
    | 'pauseBeforePickUpSec'
    | 'pauseBeforeThrowSec'
    | 'throwTargetPos'
  >;
  walkDurationSec: number;
  pickUpDurationSec?: number;
  throwDurationSec?: number;
  targetPropName?: string | null;
}): StoryActionChainLink[] {
  const {
    plan,
    walkDurationSec,
    pickUpDurationSec = 0.95,
    throwDurationSec = 0.85,
    targetPropName,
  } = params;
  const handSide = plan.actionHand ?? 'right';
  const propLabel = targetPropName ? ` ${targetPropName}` : '';
  const links: StoryActionChainLink[] = [
    {
      id: 'link_walk',
      kind: 'walk',
      label: plan.endAction === 'pickUp' || plan.endAction === 'throw' ? `Walk to${propLabel || ' Spot'}` : 'Walk Path',
      colorHex: ACTION_CHAIN_COLORS.walk,
      durationSec: Math.round(Math.max(0, walkDurationSec) * 100) / 100,
      pauseAfterSec:
        plan.endAction === 'pickUp' || plan.endAction === 'throw'
          ? clamp(plan.pauseBeforePickUpSec ?? 0.2, 0, 3.0)
          : 0,
      targetPropId: plan.redTargetItemId ?? null,
    },
  ];

  if (plan.endAction === 'pickUp' || plan.endAction === 'throw') {
    links.push({
      id: 'link_pickup',
      kind: 'pickUp',
      label: `Pick Up${propLabel}`,
      colorHex: ACTION_CHAIN_COLORS.pickUp,
      durationSec: Math.round(Math.max(0.3, pickUpDurationSec) * 100) / 100,
      pauseAfterSec:
        plan.endAction === 'throw' ? clamp(plan.pauseBeforeThrowSec ?? 0.25, 0, 3.0) : 0,
      handSide,
      targetPropId: plan.redTargetItemId ?? null,
    });
  }

  if (plan.endAction === 'throw') {
    links.push({
      id: 'link_throw',
      kind: 'throw',
      label: `Throw${propLabel}`,
      colorHex: ACTION_CHAIN_COLORS.throw,
      durationSec: Math.round(Math.max(0.3, throwDurationSec) * 100) / 100,
      pauseAfterSec: 0,
      handSide,
      targetPropId: plan.redTargetItemId ?? null,
      targetPoint: plan.throwTargetPos ?? null,
    });
  }

  return links;
}

export function computeActionChainTotalSec(links: ReadonlyArray<StoryActionChainLink>): number {
  return (
    Math.round(
      links.reduce((sum, l) => sum + Math.max(0, l.durationSec) + Math.max(0, l.pauseAfterSec), 0) *
        100
    ) / 100
  );
}

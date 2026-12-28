import type {
  StoryObjectInteractionCapability,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StoryVerticalConnector,
  StoryVerticalConnectorKind,
} from '../../types/story';
import { EMPTY_PUPPET_JOINT_POSE } from './storyHelpers';

export interface VerticalConnectorDef {
  id: StoryVerticalConnectorKind;
  label: string;
  shortLabel: string;
  colorHex: string;
  /** Nominal climb/traversal speed in meters per second */
  baseSpeedMps: number;
  /** Approximate spacing between rungs/steps in meters */
  stepSpacingMeters: number;
  /** Default duration for mantle pull-up onto roof/ledge */
  mantleDurationSec: number;
  defaultMantle: boolean;
  description: string;
}

export const VERTICAL_CONNECTOR_DEFS: Record<StoryVerticalConnectorKind, VerticalConnectorDef> = {
  stairs: {
    id: 'stairs',
    label: 'Stairs (Up / Down)',
    shortLabel: 'Stairs',
    colorHex: '#60A5FA',
    baseSpeedMps: 1.05,
    stepSpacingMeters: 0.22,
    mantleDurationSec: 0,
    defaultMantle: false,
    description: 'Walk up or down a diagonal flight between bottom and top pins.',
  },
  ladder: {
    id: 'ladder',
    label: 'Climb Ladder',
    shortLabel: 'Ladder',
    colorHex: '#A78BFA',
    baseSpeedMps: 0.68,
    stepSpacingMeters: 0.3,
    mantleDurationSec: 0.75,
    defaultMantle: true,
    description: 'Alternating rung-by-rung climb between two vertical pins.',
  },
  rope: {
    id: 'rope',
    label: 'Climb Rope',
    shortLabel: 'Rope',
    colorHex: '#C084FC',
    baseSpeedMps: 0.56,
    stepSpacingMeters: 0.36,
    mantleDurationSec: 0.65,
    defaultMantle: false,
    description: 'Hand-over-hand rope ascent or descent with braced feet.',
  },
  climbWall: {
    id: 'climbWall',
    label: 'Climb Wall / Surface',
    shortLabel: 'Wall',
    colorHex: '#818CF8',
    baseSpeedMps: 0.48,
    stepSpacingMeters: 0.38,
    mantleDurationSec: 0.85,
    defaultMantle: true,
    description: 'Vertical surface climb with optional mantle pull-up onto the roof or ledge.',
  },
};

export interface VerticalConnectorComputedPlan {
  kind: StoryVerticalConnectorKind;
  colorHex: string;
  direction: 'up' | 'down';
  startPoint: [number, number, number];
  endPoint: [number, number, number];
  mantleEndPoint: [number, number, number] | null;
  heightDeltaMeters: number;
  horizontalDistMeters: number;
  climbDistanceMeters: number;
  slopeAngleDeg: number;
  facingYawDeg: number;
  stepCount: number;
  climbDurationSec: number;
  mantleDurationSec: number;
  pauseBeforeClimbSec: number;
  totalDurationSec: number;
  sampledPathPoints: [number, number, number][];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function capabilityToVerticalConnectorKind(
  capability?: StoryObjectInteractionCapability | null
): StoryVerticalConnectorKind | null {
  if (capability === 'stairs') return 'stairs';
  if (capability === 'ladder') return 'ladder';
  if (capability === 'rope') return 'rope';
  if (capability === 'climbVertical' || capability === 'climbOnto') return 'climbWall';
  return null;
}

export function computeVerticalConnectorPlan(
  connector: StoryVerticalConnector,
  fallbackFacingYawDeg = 0
): VerticalConnectorComputedPlan {
  const def = VERTICAL_CONNECTOR_DEFS[connector.kind] ?? VERTICAL_CONNECTOR_DEFS.ladder;
  const startPoint: [number, number, number] = [
    r3(connector.startPoint[0]),
    r3(connector.startPoint[1]),
    r3(connector.startPoint[2]),
  ];
  const endPoint: [number, number, number] = [
    r3(connector.endPoint[0]),
    r3(connector.endPoint[1]),
    r3(connector.endPoint[2]),
  ];

  const dx = endPoint[0] - startPoint[0];
  const dy = endPoint[1] - startPoint[1];
  const dz = endPoint[2] - startPoint[2];
  const horizontalDistMeters = Math.hypot(dx, dz);
  const climbDistanceMeters = Math.max(0.15, Math.hypot(horizontalDistMeters, dy));
  const direction: 'up' | 'down' = dy >= -0.02 ? 'up' : 'down';
  const slopeAngleDeg = (Math.atan2(Math.abs(dy), Math.max(1e-4, horizontalDistMeters)) * 180) / Math.PI;

  const facingYawDeg =
    horizontalDistMeters > 0.04
      ? Math.round(((Math.atan2(dx, dz) * 180) / Math.PI) * 10) / 10
      : Math.round(fallbackFacingYawDeg * 10) / 10;

  const speedMult = clamp(connector.speedMultiplier ?? 1.0, 0.5, 2.0);
  const effectiveSpeed = Math.max(0.25, def.baseSpeedMps * speedMult);
  const climbDurationSec = clamp(climbDistanceMeters / effectiveSpeed, 0.45, 14.0);
  const wantsMantle =
    direction === 'up' && (connector.mantleOntoTop ?? def.defaultMantle) && def.mantleDurationSec > 0;
  const mantleDurationSec = wantsMantle ? clamp(def.mantleDurationSec / speedMult, 0.45, 2.0) : 0;
  const pauseBeforeClimbSec = clamp(connector.pauseBeforeClimbSec ?? 0.15, 0, 3.0);

  let mantleEndPoint: [number, number, number] | null = null;
  if (wantsMantle) {
    const yawRad = (facingYawDeg * Math.PI) / 180;
    const fwdX = Math.sin(yawRad);
    const fwdZ = Math.cos(yawRad);
    mantleEndPoint = [
      r3(endPoint[0] + fwdX * 0.52),
      r3(endPoint[1]),
      r3(endPoint[2] + fwdZ * 0.52),
    ];
  }

  const stepCount = Math.max(1, Math.round(climbDistanceMeters / def.stepSpacingMeters));

  const samples = 14;
  const sampledPathPoints: [number, number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    sampledPathPoints.push([
      r3(startPoint[0] + dx * u),
      r3(startPoint[1] + dy * u),
      r3(startPoint[2] + dz * u),
    ]);
  }
  if (mantleEndPoint) {
    sampledPathPoints.push(mantleEndPoint);
  }

  return {
    kind: connector.kind,
    colorHex: def.colorHex,
    direction,
    startPoint,
    endPoint,
    mantleEndPoint,
    heightDeltaMeters: r3(dy),
    horizontalDistMeters: r3(horizontalDistMeters),
    climbDistanceMeters: r3(climbDistanceMeters),
    slopeAngleDeg: Math.round(slopeAngleDeg * 10) / 10,
    facingYawDeg,
    stepCount,
    climbDurationSec: Math.round(climbDurationSec * 100) / 100,
    mantleDurationSec: Math.round(mantleDurationSec * 100) / 100,
    pauseBeforeClimbSec: Math.round(pauseBeforeClimbSec * 100) / 100,
    totalDurationSec:
      Math.round((pauseBeforeClimbSec + climbDurationSec + mantleDurationSec) * 100) / 100,
    sampledPathPoints,
  };
}

/**
 * Generates clean procedural body poses for alternating climb cycles and roof/ledge mantles.
 */
export function buildVerticalClimbPose(
  kind: StoryVerticalConnectorKind,
  side: 'left' | 'right'
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const full = (p: Partial<StoryPuppetJointPose>): StoryPuppetJointPose => ({
    ...EMPTY_PUPPET_JOINT_POSE,
    ...p,
  });
  const isLeft = side === 'left';

  if (kind === 'stairs') {
    return {
      torso: full({ rxDeg: 10 }),
      leftLeg: full({ rxDeg: isLeft ? -42 : 14 }),
      leftLowerLeg: full({ rxDeg: isLeft ? 54 : 18 }),
      rightLeg: full({ rxDeg: isLeft ? 14 : -42 }),
      rightLowerLeg: full({ rxDeg: isLeft ? 18 : 54 }),
      leftArm: full({ rxDeg: isLeft ? 20 : -22 }),
      rightArm: full({ rxDeg: isLeft ? -22 : 20 }),
    };
  }

  if (kind === 'rope') {
    return {
      torso: full({ rxDeg: 8 }),
      leftArm: full({ rxDeg: isLeft ? -136 : -88, rzDeg: -8 }),
      leftLowerArm: full({ rxDeg: isLeft ? 24 : 78 }),
      rightArm: full({ rxDeg: isLeft ? -88 : -136, rzDeg: 8 }),
      rightLowerArm: full({ rxDeg: isLeft ? 78 : 24 }),
      leftLeg: full({ rxDeg: -26, rzDeg: -10 }),
      leftLowerLeg: full({ rxDeg: 44 }),
      rightLeg: full({ rxDeg: -20, rzDeg: 10 }),
      rightLowerLeg: full({ rxDeg: 38 }),
    };
  }

  // Ladder or Vertical Wall: alternating reaching hand + opposite high knee drive
  const armReach = kind === 'ladder' ? -128 : -134;
  const armPull = kind === 'ladder' ? -72 : -66;
  return {
    torso: full({ rxDeg: kind === 'ladder' ? 6 : 10 }),
    leftArm: full({ rxDeg: isLeft ? armReach : armPull, rzDeg: -10 }),
    leftLowerArm: full({ rxDeg: isLeft ? 28 : 76 }),
    rightArm: full({ rxDeg: isLeft ? armPull : armReach, rzDeg: 10 }),
    rightLowerArm: full({ rxDeg: isLeft ? 76 : 28 }),
    leftLeg: full({ rxDeg: isLeft ? -20 : -58, rzDeg: -6 }),
    leftLowerLeg: full({ rxDeg: isLeft ? 26 : 74 }),
    rightLeg: full({ rxDeg: isLeft ? -58 : -20, rzDeg: 6 }),
    rightLowerLeg: full({ rxDeg: isLeft ? 74 : 26 }),
  };
}

export function buildMantlePose(): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const full = (p: Partial<StoryPuppetJointPose>): StoryPuppetJointPose => ({
    ...EMPTY_PUPPET_JOINT_POSE,
    ...p,
  });
  return {
    torso: full({ rxDeg: 34 }),
    chest: full({ rxDeg: 14 }),
    leftArm: full({ rxDeg: -56, rzDeg: -16 }),
    leftLowerArm: full({ rxDeg: 48 }),
    rightArm: full({ rxDeg: -56, rzDeg: 16 }),
    rightLowerArm: full({ rxDeg: 48 }),
    leftLeg: full({ rxDeg: -64, rzDeg: -8 }),
    leftLowerLeg: full({ rxDeg: 82 }),
    rightLeg: full({ rxDeg: -38, rzDeg: 8 }),
    rightLowerLeg: full({ rxDeg: 58 }),
  };
}

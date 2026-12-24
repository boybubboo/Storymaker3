import type {
  CustomClipSlot,
  StoryHandPose,
  StoryMotionChainStep,
  StoryPinAnchorPart,
  StoryPinAutoSeatedPreset,
  StoryPinEndAction,
  StoryPinLocomotionStyle,
  StoryPinObstacleActionMode,
  StoryPinPathPlan,
  StoryPinTurnStyle,
  StoryPropPickupHeight,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneKeyframe,
  StoryWalkGaitSettings,
} from '../../types/maker';
import { uid } from '../../utils/terrain';
import {
  clampNum,
  DEFAULT_HAND_POSE,
  DEFAULT_QUICK_LIMB_PRESETS,
  EMPTY_PUPPET_JOINT_POSE,
  loadStoryQuickLimbPresetOverrides,
  resolveMotionChainSpans,
} from './storyHelpers';
import {
  computeFootLockedStepMetrics,
  getWalkGaitPresetById,
  normalizeWalkGait,
} from './storyWalkGait';
import {
  assessObstacleClearance,
  buildStepOverFootLockFrames,
  buildTurnStepPoseFrames,
  easeStepOverCrossingProgress,
  resolveEffectiveTurnStepHeight,
  sampleSmoothTurnYawCurve,
  type ObstacleClearanceAssessment,
} from './storyLocomotionMotion';

export interface CharacterPinMetrics {
  /** Height of hips/pelvis above character root when standing */
  standingHipsY: number;
  /** Default butt/pelvis visual anchor local pos in standing pose */
  standingButtLocal: [number, number, number];
  /** Default butt/pelvis contact point in character root space when seated (`sit` slot) */
  sittingButtLocal: [number, number, number];
  /** Measured character leg length in meters (used for foot-locked walk timing) */
  legLengthMeters: number;
  /** Character Y scale */
  scaleY: number;
}

export const DEFAULT_CHARACTER_PIN_METRICS: CharacterPinMetrics = {
  standingHipsY: 0.84,
  standingButtLocal: [0, 0.77, -0.09],
  sittingButtLocal: [0, 0.115, -0.025],
  legLengthMeters: 0.78,
  scaleY: 1,
};

export interface PinLocomotionOption {
  id: StoryPinLocomotionStyle;
  label: string;
  slot: CustomClipSlot;
  gaitId?: string;
  baseSpeed: number;
  description: string;
}

export const PIN_LOCOMOTION_OPTIONS: PinLocomotionOption[] = [
  {
    id: 'natural',
    label: 'Natural Walk',
    slot: 'walk',
    gaitId: 'casual',
    baseSpeed: 1.0,
    description: 'Relaxed everyday stride with foot-locked timing',
  },
  {
    id: 'optimistic',
    label: 'Optimistic / Jaunty',
    slot: 'walk',
    gaitId: 'optimistic',
    baseSpeed: 1.05,
    description: 'Upright shoulders back with cheerful bounce & sway',
  },
  {
    id: 'happy',
    label: 'Happy / Skip-Bounce',
    slot: 'walk',
    gaitId: 'happy',
    baseSpeed: 1.18,
    description: 'Springy joyful stride with lively arm swing',
  },
  {
    id: 'sad',
    label: 'Sad / Slumped',
    slot: 'walk',
    gaitId: 'sad',
    baseSpeed: 0.65,
    description: 'Slow heavy steps with hunched shoulders',
  },
  {
    id: 'babySteps',
    label: 'Baby Steps',
    slot: 'walk',
    gaitId: 'babySteps',
    baseSpeed: 1.32,
    description: 'Tiny quick pitter-patter steps',
  },
  {
    id: 'slow',
    label: 'Slow Stroll',
    slot: 'walk',
    gaitId: 'slow',
    baseSpeed: 0.7,
    description: 'Unhurried calm wander',
  },
  {
    id: 'strut',
    label: 'Confident Strut',
    slot: 'walk',
    gaitId: 'strut',
    baseSpeed: 0.98,
    description: 'Bold swagger sway and long stride',
  },
  {
    id: 'sneaky',
    label: 'Sneaky Tiptoe',
    slot: 'walk',
    gaitId: 'sneaky',
    baseSpeed: 0.8,
    description: 'Careful crouched steps with high knees',
  },
  {
    id: 'crouchSneak',
    label: 'Low Crouch Sneak',
    slot: 'sneak',
    baseSpeed: 0.95,
    description: 'Low-profile stealth creep',
  },
  {
    id: 'run',
    label: 'Steady Run',
    slot: 'run',
    baseSpeed: 1.0,
    description: 'Balanced athletic jog',
  },
  {
    id: 'sprint',
    label: 'Fast Sprint',
    slot: 'run',
    baseSpeed: 1.42,
    description: 'High-tempo sprint to target',
  },
];

export function getPinLocomotionOption(style: StoryPinLocomotionStyle): PinLocomotionOption {
  return PIN_LOCOMOTION_OPTIONS.find((o) => o.id === style) ?? PIN_LOCOMOTION_OPTIONS[0];
}

export function normalizeSignedDeg(deg: number): number {
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

/**
 * Unwraps `nextDeg` relative to `prevDeg` so yaw rotation always takes the shortest angular path
 * without ever spinning 360 degrees the wrong way during keyframe interpolation.
 */
export function unwrapAngleDeg(prevDeg: number, nextDeg: number): number {
  const delta = normalizeSignedDeg(nextDeg - prevDeg);
  return prevDeg + delta;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Computes the local contact anchor offset in character root space for both standing visualization
 * and final seated/standing root alignment.
 */
export function resolvePinAnchorLocals(
  plan: Pick<StoryPinPathPlan, 'anchorPart' | 'greenLocalOffset' | 'seatHeightFineTune'>,
  metrics: CharacterPinMetrics = DEFAULT_CHARACTER_PIN_METRICS
): {
  visualStandingLocal: [number, number, number];
  finalPoseContactLocal: [number, number, number];
} {
  const [ox, oy, oz] = plan.greenLocalOffset;
  if (plan.anchorPart === 'feet') {
    return {
      visualStandingLocal: [ox, Math.max(0.02, 0.03 + oy), oz],
      finalPoseContactLocal: [ox, oy + plan.seatHeightFineTune, oz],
    };
  }
  if (plan.anchorPart === 'hips') {
    const sitHipsY = Math.max(0.05, metrics.sittingButtLocal[1] + 0.05);
    return {
      visualStandingLocal: [ox, metrics.standingHipsY + oy, oz],
      finalPoseContactLocal: [
        ox,
        sitHipsY + oy + plan.seatHeightFineTune,
        oz * 0.5,
      ],
    };
  }
  // 'butt' (default): sits slightly below/behind hips joint for exact mesh seat contact
  return {
    visualStandingLocal: [
      metrics.standingButtLocal[0] + ox,
      metrics.standingButtLocal[1] + oy,
      metrics.standingButtLocal[2] + oz,
    ],
    finalPoseContactLocal: [
      metrics.sittingButtLocal[0] + ox,
      Math.max(0.02, metrics.sittingButtLocal[1] + oy + plan.seatHeightFineTune),
      metrics.sittingButtLocal[2] + oz * 0.45,
    ],
  };
}

/**
 * Rotates a local offset [lx, ly, lz] around world Y by `yawDeg` (Three.js Euler(0, yaw, 0)).
 */
export function rotateLocalOffsetByYaw(
  local: [number, number, number],
  yawDeg: number
): [number, number, number] {
  const rad = (yawDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    local[0] * c + local[2] * s,
    local[1],
    -local[0] * s + local[2] * c,
  ];
}

export interface TargetPropBounds {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  size: [number, number, number];
  /** Unrotated local-space extents [widthX, heightY, depthZ] for rotation-exact prop edge clearance. */
  localSize?: [number, number, number];
}

/**
 * Evaluates a smooth Catmull-Rom spline through 2D XZ points.
 */
export function sampleCatmullRomXZ(
  points: [number, number][],
  samplesPerSegment = 12
): [number, number][] {
  if (points.length === 0) return [];
  if (points.length === 1) return [[points[0][0], points[0][1]]];
  if (points.length === 2) {
    const out: [number, number][] = [];
    const n = Math.max(4, samplesPerSegment);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      out.push([
        points[0][0] + (points[1][0] - points[0][0]) * t,
        points[0][1] + (points[1][1] - points[0][1]) * t,
      ]);
    }
    return out;
  }

  const out: [number, number][] = [];
  for (let seg = 0; seg < points.length - 1; seg++) {
    const p0 = points[Math.max(0, seg - 1)];
    const p1 = points[seg];
    const p2 = points[seg + 1];
    const p3 = points[Math.min(points.length - 1, seg + 2)];
    const steps = Math.max(6, samplesPerSegment);
    const startStep = seg === 0 ? 0 : 1;
    for (let s = startStep; s <= steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  return out;
}

function distPointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; t: number; cx: number; cz: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0, cx: ax, cz: az };
  }
  const t = clampNum(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t, cx, cz };
}

/**
 * If the direct line from start to approach passes across the target log/prop (for example,
 * when starting behind the log), automatically suggests a smooth side-detour waypoint so the
 * character walks cleanly around the log rather than stepping straight through the mesh.
 */
export function suggestObstacleDetourWaypoint(params: {
  startXZ: [number, number];
  approachXZ: [number, number];
  redXZ: [number, number];
  targetBounds?: TargetPropBounds | null;
}): [number, number] | null {
  const { startXZ, approachXZ, redXZ, targetBounds } = params;
  const directDist = Math.hypot(approachXZ[0] - startXZ[0], approachXZ[1] - startXZ[1]);
  if (directDist < 0.35) return null;

  const obsCenterX = targetBounds ? targetBounds.center[0] : redXZ[0];
  const obsCenterZ = targetBounds ? targetBounds.center[2] : redXZ[1];
  const clearance = targetBounds
    ? Math.max(0.45, Math.min(1.6, Math.hypot(targetBounds.size[0], targetBounds.size[2]) * 0.45 + 0.35))
    : 0.65;

  const hit = distPointToSegment2D(
    obsCenterX,
    obsCenterZ,
    startXZ[0],
    startXZ[1],
    approachXZ[0],
    approachXZ[1]
  );

  // Only detour if the straight path actually slices through the obstacle zone between endpoints
  if (hit.t > 0.08 && hit.t < 0.92 && hit.dist < clearance) {
    const dirX = (approachXZ[0] - startXZ[0]) / directDist;
    const dirZ = (approachXZ[1] - startXZ[1]) / directDist;
    // Perpendicular vectors
    const perpLX = -dirZ;
    const perpLZ = dirX;
    // Pick whichever side puts the detour closer to the side of the obstacle the start already favors
    const toStartX = startXZ[0] - obsCenterX;
    const toStartZ = startXZ[1] - obsCenterZ;
    const sideSign = toStartX * perpLX + toStartZ * perpLZ >= 0 ? 1 : -1;
    const pushDist = clearance + 0.35;
    return [
      round3(obsCenterX + perpLX * sideSign * pushDist),
      round3(obsCenterZ + perpLZ * sideSign * pushDist),
    ];
  }
  return null;
}

export interface WalkApproachStrideFit {
  /** Exact arc-length distance from the start of the walk segment to the obstacle front standoff (meters) */
  distanceToFrontMeters: number;
  /** Natural single-footstep length before accommodation (meters) */
  naturalStepMeters: number;
  /** Whole number of footsteps chosen so the final step plants right at the front of the obstacle */
  stepCount: number;
  /** Accommodated walkGait.stepLength multiplier (naturally bounded ~0.82x..1.18x of base) */
  adjustedStepLengthScale: number;
  /** Accommodated clip playback speed so exact integer steps finish at the obstacle front */
  adjustedSpeed: number;
  /** Resulting foot-locked ground speed (m/s) */
  adjustedMetersPerSecond: number;
  /** Front standoff distance from the obstacle's near face to character root (meters) */
  frontStandoffMeters: number;
}

/**
 * Computes exact stride-length and cadence accommodation so a walk/run segment covers
 * `distanceToFrontMeters` in an exact whole number of footsteps, arriving right at the
 * front face of an obstacle with the stance foot planted and zero mid-stride sliding.
 */
export function computeWalkApproachStrideFit(params: {
  distanceToFrontMeters: number;
  segmentDurationSec: number;
  slot: CustomClipSlot;
  baseSpeed: number;
  baseStepLengthScale: number;
  legLengthMeters: number;
  frontStandoffMeters: number;
}): WalkApproachStrideFit {
  const dist = Math.max(0.05, params.distanceToFrontMeters);
  const segDur = Math.max(0.15, params.segmentDurationSec);
  const isRun = params.slot === 'run';
  const freqBase = isRun ? 7.8 : 4.8;
  const baseScale = clampNum(params.baseStepLengthScale || 1, 0.4, 1.65);

  const natural = computeFootLockedStepMetrics({
    slot: params.slot,
    speed: params.baseSpeed,
    stepLengthScale: baseScale,
    legLengthMeters: params.legLengthMeters,
  });
  const naturalStep = Math.max(0.16, natural.metersPerStep);

  // Pick whole footstep count minimizing relative stride stretch/compression
  const rawSteps = dist / naturalStep;
  const floorSteps = Math.max(1, Math.floor(rawSteps));
  const ceilSteps = Math.max(1, Math.ceil(rawSteps));
  const floorErr = Math.abs(dist / (floorSteps * naturalStep) - 1);
  const ceilErr = Math.abs(dist / (ceilSteps * naturalStep) - 1);
  const stepCount = floorErr <= ceilErr ? floorSteps : ceilSteps;

  const neededStepMeters = dist / stepCount;
  const stretchRatio = clampNum(neededStepMeters / naturalStep, 0.82, 1.18);
  const adjustedStepLengthScale = round3(clampNum(baseScale * stretchRatio, 0.42, 1.65));

  // Solve exact playback speed so `stepCount` half-cycles finish precisely at `segDur`
  const exactSpeedForSteps = (stepCount * Math.PI) / (segDur * freqBase);
  const adjustedSpeed = round3(
    clampNum(exactSpeedForSteps, Math.max(0.35, params.baseSpeed * 0.78), Math.min(2.4, params.baseSpeed * 1.25))
  );
  const finalMetrics = computeFootLockedStepMetrics({
    slot: params.slot,
    speed: adjustedSpeed,
    stepLengthScale: adjustedStepLengthScale,
    legLengthMeters: params.legLengthMeters,
  });

  return {
    distanceToFrontMeters: round3(dist),
    naturalStepMeters: round3(naturalStep),
    stepCount,
    adjustedStepLengthScale,
    adjustedSpeed,
    adjustedMetersPerSecond: round3(finalMetrics.metersPerSecond),
    frontStandoffMeters: round3(params.frontStandoffMeters),
  };
}

export interface ObstacleCrossingSpan {
  index: number;
  mode: Exclude<StoryPinObstacleActionMode, 'goAround'>;
  /** Arc-length distance along the walk path where crossing begins/ends */
  startDist: number;
  endDist: number;
  /** Peak Y elevation (meters) above world Y=0 during the arc */
  peakY: number;
  /** Local ground height at the crossing midpoint */
  baseY: number;
  /** Measured height of this obstacle above local ground (meters) */
  propHeightMeters: number;
  /** Measured crossing thickness of this obstacle (meters) */
  propDepthMeters: number;
  /** Obstacle center XZ coordinates in world space */
  centerXZ?: [number, number];
  /** Measured obstacle world-space top Y (meters) */
  topY?: number;
  /** Half crossing thickness of the obstacle along the path (meters) */
  halfDepth?: number;
  /** Exact front standoff clearance from near face of obstacle (meters) */
  frontStandoffMeters?: number;
  /** Stride-accommodated approach math so the preceding walk ends seamlessly at the front of the obstacle */
  approachStrideFit?: WalkApproachStrideFit;
  /** Normalized timeline window (0..1) relative to recommendedSceneDurationSec */
  startNorm: number;
  endNorm: number;
}

export interface PinPathComputedPlan {
  inputMode: 'pinPath' | 'quickMove';
  quickMoveDistanceMeters: number;
  quickMoveEndTurnDeg: number;
  turnStepHeight: number;
  endTurnDurationSec: number;
  endTurnStartNorm: number;
  endTurnEndNorm: number;
  finalYawDeg: number;
  finalRootPos: [number, number, number];
  approachPos: [number, number, number];
  autoDetourWaypoint: [number, number] | null;
  virtualJointsXZ: [number, number][];
  controlPointsXZ: [number, number][];
  walkPathPoints: [number, number, number][];
  backupSegment: { from: [number, number, number]; to: [number, number, number] } | null;
  obstacleActionMode: StoryPinObstacleActionMode;
  obstacleClearance: number;
  obstacleSpans: ObstacleCrossingSpan[];
  obstacleAssessments: ObstacleClearanceAssessment[];
  decelerationActive: boolean;
  decelerationStartNorm: number | null;
  autoSeatedPreset: StoryPinAutoSeatedPreset;
  seatedGroundSlopeDelta: number;
  walkLengthMeters: number;
  walkDurationSec: number;
  pivotBackupSec: number;
  totalActionSec: number;
  recommendedSceneDurationSec: number;
  startTimeNorm: number;
  walkEndNorm: number;
  settleStartNorm: number;
  settleEndNorm: number;
  metersPerSecond: number;
  slot: CustomClipSlot;
  walkGait?: StoryWalkGaitSettings;
  locomotionSpeed: number;
  walkDirection: 'forward' | 'backward';
  turnStyle: StoryPinTurnStyle;
  pickupHeight: StoryPropPickupHeight;
  throwDistance: number;
  throwArcHeightDeg: number;
}

function buildObstacleCrossingPose(
  mode: Exclude<StoryPinObstacleActionMode, 'goAround'>
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const full = (p: Partial<StoryPuppetJointPose>): StoryPuppetJointPose => ({
    ...EMPTY_PUPPET_JOINT_POSE,
    ...p,
  });
  if (mode === 'vaultOver') {
    return {
      torso: full({ rxDeg: 24, ryDeg: 10, rzDeg: 10 }),
      chest: full({ rxDeg: 14, ryDeg: 6 }),
      leftLeg: full({ rxDeg: -68, rzDeg: -10 }),
      leftLowerLeg: full({ rxDeg: 82 }),
      rightLeg: full({ rxDeg: -52, rzDeg: 16 }),
      rightLowerLeg: full({ rxDeg: 78 }),
      leftArm: full({ rxDeg: 42, rzDeg: -18 }),
      leftLowerArm: full({ rxDeg: 18 }),
      rightArm: full({ rxDeg: -22, rzDeg: 26 }),
      rightLowerArm: full({ rxDeg: 34 }),
    };
  }
  if (mode === 'hopOver') {
    return {
      torso: full({ rxDeg: 16 }),
      chest: full({ rxDeg: 8 }),
      leftLeg: full({ rxDeg: -58, rzDeg: -5 }),
      leftLowerLeg: full({ rxDeg: 76 }),
      rightLeg: full({ rxDeg: -42, rzDeg: 5 }),
      rightLowerLeg: full({ rxDeg: 68 }),
      leftArm: full({ rxDeg: -34, rzDeg: -14 }),
      leftLowerArm: full({ rxDeg: 46 }),
      rightArm: full({ rxDeg: -28, rzDeg: 14 }),
      rightLowerArm: full({ rxDeg: 42 }),
    };
  }
  // stepOver: high-knee stride over obstacle
  return {
    torso: full({ rxDeg: 8 }),
    leftLeg: full({ rxDeg: -46 }),
    leftLowerLeg: full({ rxDeg: 58 }),
    rightLeg: full({ rxDeg: -18 }),
    rightLowerLeg: full({ rxDeg: 24 }),
  };
}

function resolveAutoSeatedPresetData(presetKey: StoryPinAutoSeatedPreset): {
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
} {
  if (presetKey === 'none') return {};
  const base = DEFAULT_QUICK_LIMB_PRESETS[presetKey];
  if (!base) return {};
  const overrides = loadStoryQuickLimbPresetOverrides();
  const ov = overrides[presetKey];
  const jointsSource = ov?.joints ?? base.joints;
  const handsSource = ov?.hands ?? base.hands;

  const puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
  for (const [partId, vals] of Object.entries(jointsSource) as [
    StoryPuppetPartId,
    Partial<StoryPuppetJointPose> | undefined,
  ][]) {
    if (!vals) continue;
    puppetPose[partId] = { ...EMPTY_PUPPET_JOINT_POSE, ...vals };
  }

  let handPoses: { left?: StoryHandPose; right?: StoryHandPose } | undefined;
  if (handsSource?.left || handsSource?.right) {
    handPoses = {
      ...(handsSource.left ? { left: { ...DEFAULT_HAND_POSE, ...handsSource.left } } : {}),
      ...(handsSource.right ? { right: { ...DEFAULT_HAND_POSE, ...handsSource.right } } : {}),
    };
  }

  return {
    puppetPose: Object.keys(puppetPose).length > 0 ? puppetPose : undefined,
    handPoses,
  };
}

export function computePinPathPlanPreview(params: {
  plan: StoryPinPathPlan;
  startPos: [number, number, number];
  startYawDeg: number;
  sceneDurationSec: number;
  metrics?: CharacterPinMetrics;
  targetBounds?: TargetPropBounds | null;
  stepOverObstacles?: TargetPropBounds[];
  sampleGroundY?: (x: number, z: number) => number;
}): PinPathComputedPlan {
  const {
    plan,
    startPos,
    startYawDeg,
    sceneDurationSec,
    metrics = DEFAULT_CHARACTER_PIN_METRICS,
    targetBounds,
    stepOverObstacles = [],
    sampleGroundY,
  } = params;

  const safeSceneDur = Math.max(1, sceneDurationSec);
  const groundAt = (x: number, z: number) =>
    sampleGroundY ? Math.max(0, sampleGroundY(x, z)) : 0;

  const inputMode: 'pinPath' | 'quickMove' = plan.inputMode ?? 'pinPath';
  const walkDirection: 'forward' | 'backward' = plan.walkDirection ?? 'forward';
  const quickMoveDistanceMeters =
    inputMode === 'quickMove' ? clampNum(plan.quickMoveDistanceMeters ?? 2.2, 0, 18) : 0;
  const quickMoveEndTurnDeg =
    inputMode === 'quickMove' ? clampNum(plan.quickMoveEndTurnDeg ?? 0, -720, 720) : 0;

  const startYawRad = (startYawDeg * Math.PI) / 180;
  const travelSign = walkDirection === 'backward' ? -1 : 1;
  const quickEndX = round3(startPos[0] + Math.sin(startYawRad) * travelSign * quickMoveDistanceMeters);
  const quickEndZ = round3(startPos[2] + Math.cos(startYawRad) * travelSign * quickMoveDistanceMeters);
  const quickEndY = round3(groundAt(quickEndX, quickEndZ));

  // Match Green Cross 'F' to Red Cross 'F' in pinPath mode; preserve signed cumulative turn in quickMove mode
  const finalYawDeg =
    inputMode === 'quickMove'
      ? round1(startYawDeg + quickMoveEndTurnDeg)
      : normalizeSignedDeg(plan.redTargetYawDeg - plan.greenYawOffsetDeg);
  const finalYawRad = (finalYawDeg * Math.PI) / 180;

  const { finalPoseContactLocal } = resolvePinAnchorLocals(plan, metrics);
  const effectiveContactLocal: [number, number, number] =
    plan.endAction === 'sit'
      ? finalPoseContactLocal
      : [plan.greenLocalOffset[0], plan.greenLocalOffset[1] + plan.seatHeightFineTune, plan.greenLocalOffset[2]];

  const rotatedContact = rotateLocalOffsetByYaw(effectiveContactLocal, finalYawDeg);
  const seatShiftX =
    plan.endAction === 'sit' ? clampNum(plan.seatShiftX ?? 0, -1.2, 1.2) : 0;
  const shiftedSeatOffset =
    Math.abs(seatShiftX) > 0.001
      ? rotateLocalOffsetByYaw([seatShiftX, 0, 0], finalYawDeg)
      : ([0, 0, 0] as [number, number, number]);

  const finalRootPos: [number, number, number] =
    inputMode === 'quickMove'
      ? [quickEndX, quickEndY, quickEndZ]
      : [
          round3(plan.redTargetPos[0] - rotatedContact[0] + shiftedSeatOffset[0]),
          round3(plan.redTargetPos[1] - rotatedContact[1]),
          round3(plan.redTargetPos[2] - rotatedContact[2] + shiftedSeatOffset[2]),
        ];

  const useBackup = inputMode === 'pinPath' && plan.endAction === 'sit' && plan.backupBeforeSit;
  const approachDist = useBackup ? clampNum(plan.approachDistance, 0.25, 1.5) : 0;
  const approachX =
    inputMode === 'quickMove' ? quickEndX : round3(finalRootPos[0] + Math.sin(finalYawRad) * approachDist);
  const approachZ =
    inputMode === 'quickMove' ? quickEndZ : round3(finalRootPos[2] + Math.cos(finalYawRad) * approachDist);
  const approachY = inputMode === 'quickMove' ? quickEndY : round3(groundAt(approachX, approachZ));
  const approachPos: [number, number, number] = [approachX, approachY, approachZ];

  const startXZ: [number, number] = [startPos[0], startPos[2]];
  const approachXZ: [number, number] = [approachX, approachZ];

  const obstacleActionMode: StoryPinObstacleActionMode = plan.obstacleActionMode ?? 'stepOver';
  const obstacleClearance = clampNum(plan.obstacleClearance ?? 0.16, 0.05, 0.65);
  const stepOverLiftScale = clampNum(plan.stepOverLiftScale ?? 1.0, 0.6, 1.5);
  const stepOverStrideMargin = clampNum(plan.stepOverStrideMargin ?? 0.14, 0.08, 0.45);
  const effLegLen = clampNum(metrics.legLengthMeters * Math.max(0.25, metrics.scaleY), 0.28, 1.5);

  const autoSeatedPreset: StoryPinAutoSeatedPreset =
    inputMode === 'pinPath' && plan.endAction === 'sit'
      ? plan.autoSeatedPreset ?? 'handsToLap'
      : 'none';
  const turnStyle: StoryPinTurnStyle = plan.turnStyle ?? 'smooth';
  const pickupHeight: StoryPropPickupHeight = plan.pickupHeight ?? 'waist';
  const throwDistance = clampNum(plan.throwDistance ?? 4.5, 1.0, 12.0);
  const throwArcHeightDeg = clampNum(plan.throwArcHeightDeg ?? 32, 5, 70);

  const autoDetourWaypoint =
    inputMode === 'pinPath' && plan.waypoints.length === 0
      ? obstacleActionMode === 'goAround' && stepOverObstacles.length > 0
        ? suggestObstacleDetourWaypoint({
            startXZ,
            approachXZ,
            redXZ: [stepOverObstacles[0].center[0], stepOverObstacles[0].center[2]],
            targetBounds: stepOverObstacles[0],
          }) ??
          suggestObstacleDetourWaypoint({
            startXZ,
            approachXZ,
            redXZ: [plan.redTargetPos[0], plan.redTargetPos[2]],
            targetBounds,
          })
        : suggestObstacleDetourWaypoint({
            startXZ,
            approachXZ,
            redXZ: [plan.redTargetPos[0], plan.redTargetPos[2]],
            targetBounds,
          })
      : null;

  const activeWaypoints: [number, number][] =
    inputMode === 'quickMove'
      ? []
      : plan.waypoints.length > 0
      ? plan.waypoints
      : autoDetourWaypoint
      ? [autoDetourWaypoint]
      : [];

  const controlPointsXZ: [number, number][] = [startXZ, ...activeWaypoints, approachXZ];
  const crossingObstacles =
    obstacleActionMode === 'goAround' ? [] : stepOverObstacles;
  const samplesPerSeg = crossingObstacles.length > 0 ? 28 : 14;
  const sampledXZ = sampleCatmullRomXZ(controlPointsXZ, samplesPerSeg);

  // Build cumulative arc-length distances along the XZ spline
  const cumDistXZ: number[] = [0];
  for (let i = 1; i < sampledXZ.length; i++) {
    cumDistXZ.push(
      cumDistXZ[i - 1] + Math.hypot(sampledXZ[i][0] - sampledXZ[i - 1][0], sampledXZ[i][1] - sampledXZ[i - 1][1])
    );
  }
  const walkLengthMeters = cumDistXZ[cumDistXZ.length - 1] ?? 0;

  const crossingDirXZ: [number, number] = [
    approachXZ[0] - startXZ[0],
    approachXZ[1] - startXZ[1],
  ];
  const obstacleAssessments: ObstacleClearanceAssessment[] = stepOverObstacles.map((obs, idx) =>
    assessObstacleClearance({
      bounds: obs,
      groundY: groundAt(obs.center[0], obs.center[2]),
      crossingDirXZ,
      legLengthMeters: effLegLen,
      stepOverLiftScale,
      propId: plan.stepOverItemIds?.[idx],
    })
  );

  // Detect continuous crossing spans for each obstacle
  const modePad =
    obstacleActionMode === 'hopOver'
      ? 0.42
      : obstacleActionMode === 'vaultOver'
      ? 0.36
      : clampNum(stepOverStrideMargin, 0.08, 0.45);

  const rawObstacleSpans: Omit<ObstacleCrossingSpan, 'startNorm' | 'endNorm'>[] = [];
  if (crossingObstacles.length > 0 && sampledXZ.length >= 2 && walkLengthMeters > 0.25) {
    crossingObstacles.forEach((obs, obsIdx) => {
      let firstIdx = -1;
      let lastIdx = -1;
      let closestIdx = -1;
      let closestDistSq = Infinity;
      for (let i = 0; i < sampledXZ.length; i++) {
        const [px, pz] = sampledXZ[i];
        if (
          px >= obs.min[0] - modePad &&
          px <= obs.max[0] + modePad &&
          pz >= obs.min[2] - modePad &&
          pz <= obs.max[2] + modePad
        ) {
          if (firstIdx === -1) firstIdx = i;
          lastIdx = i;
          const dSq = (px - obs.center[0]) ** 2 + (pz - obs.center[2]) ** 2;
          if (dSq < closestDistSq) {
            closestDistSq = dSq;
            closestIdx = i;
          }
        }
      }
      if (firstIdx !== -1 && lastIdx >= firstIdx) {
        const midIdx = closestIdx >= 0 ? closestIdx : Math.floor((firstIdx + lastIdx) / 2);
        const midGroundY = groundAt(sampledXZ[midIdx][0], sampledXZ[midIdx][1]);
        const assessment = obstacleAssessments[obsIdx];
        const propHeightMeters = assessment
          ? assessment.propHeightMeters
          : Math.max(0.05, obs.max[1] - midGroundY);
        const propDepthMeters = assessment
          ? assessment.propDepthMeters
          : Math.min(obs.size[0], obs.size[2]);

        const halfDepth = Math.max(0.12, propDepthMeters * 0.5);
        const rawStart = cumDistXZ[firstIdx];
        const rawEnd = cumDistXZ[lastIdx];

        // Exact analytical projection of obstacle center onto the nearest spline segment (sub-mm precision)
        let exactCenterDist = closestIdx >= 0 ? cumDistXZ[closestIdx] : (rawStart + rawEnd) * 0.5;
        let bestSegDist = Infinity;
        const segStart = Math.max(0, firstIdx - 1);
        const segEnd = Math.min(sampledXZ.length - 2, lastIdx);
        for (let i = segStart; i <= segEnd; i++) {
          const hit = distPointToSegment2D(
            obs.center[0],
            obs.center[2],
            sampledXZ[i][0],
            sampledXZ[i][1],
            sampledXZ[i + 1][0],
            sampledXZ[i + 1][1]
          );
          if (hit.dist < bestSegDist) {
            bestSegDist = hit.dist;
            exactCenterDist = cumDistXZ[i] + (cumDistXZ[i + 1] - cumDistXZ[i]) * hit.t;
          }
        }
        const centerDist = exactCenterDist;

        let startDist: number;
        let endDist: number;
        if (obstacleActionMode === 'stepOver') {
          // End the approach walk RIGHT at the front face standoff of the obstacle (`halfDepth + frontStandoff`),
          // so step-over begins cleanly beside the near edge with zero body sliding!
          const frontStandoff = stepOverStrideMargin;
          const farMargin = clampNum(frontStandoff + 0.02, 0.14, 0.45);
          startDist = Math.max(0.05, centerDist - (halfDepth + frontStandoff));
          endDist = Math.min(Math.max(0.1, walkLengthMeters - 0.05), centerDist + (halfDepth + farMargin));
        } else {
          const minArcHalf = obstacleActionMode === 'hopOver' ? 0.48 : 0.42;
          startDist = Math.max(0.05, Math.min(rawStart, centerDist - minArcHalf));
          endDist = Math.min(
            Math.max(0.1, walkLengthMeters - 0.05),
            Math.max(rawEnd, centerDist + minArcHalf)
          );
        }
        const peakY =
          obstacleActionMode === 'hopOver'
            ? Math.max(midGroundY + 0.12, obs.max[1] + obstacleClearance + 0.14)
            : obstacleActionMode === 'vaultOver'
            ? Math.max(midGroundY + 0.12, obs.max[1] + obstacleClearance + 0.08)
            : round3(midGroundY);
        rawObstacleSpans.push({
          index: obsIdx,
          mode: obstacleActionMode === 'goAround' ? 'stepOver' : obstacleActionMode,
          startDist: round3(startDist),
          endDist: round3(Math.max(startDist + 0.18, endDist)),
          peakY: round3(peakY),
          baseY: round3(midGroundY),
          propHeightMeters: round3(propHeightMeters),
          propDepthMeters: round3(propDepthMeters),
          centerXZ: [round3(obs.center[0]), round3(obs.center[2])],
          topY: round3(obs.max[1]),
          halfDepth: round3(halfDepth),
          frontStandoffMeters: round3(stepOverStrideMargin),
        });
      }
    });
  }
  rawObstacleSpans.sort((a, b) => a.startDist - b.startDist);

  const sampleObstacleArcY = (distAlong: number, baseY: number): number => {
    let bestY = baseY;
    for (const span of rawObstacleSpans) {
      if (distAlong >= span.startDist && distAlong <= span.endDist) {
        const u = clampNum((distAlong - span.startDist) / Math.max(0.05, span.endDist - span.startDist), 0, 1);
        const arc = Math.sin(u * Math.PI);
        const shapedArc = span.mode === 'hopOver' ? Math.pow(arc, 0.85) : arc;
        const arcY = baseY + (span.peakY - baseY) * shapedArc;
        bestY = Math.max(bestY, arcY);
      } else if (span.mode === 'hopOver' || span.mode === 'vaultOver') {
        const dipWindow = 0.24;
        if (distAlong >= span.startDist - dipWindow && distAlong < span.startDist) {
          const t = (distAlong - (span.startDist - dipWindow)) / dipWindow;
          bestY = Math.min(bestY, baseY - Math.sin(t * Math.PI) * 0.055);
        } else if (distAlong > span.endDist && distAlong <= span.endDist + dipWindow) {
          const t = (distAlong - span.endDist) / dipWindow;
          bestY = Math.min(bestY, baseY - Math.sin(t * Math.PI) * 0.065);
        }
      }
    }
    return bestY;
  };

  const walkPathPoints: [number, number, number][] = [];
  for (let i = 0; i < sampledXZ.length; i++) {
    const [px, pz] = sampledXZ[i];
    const baseY = i === 0 ? startPos[1] : groundAt(px, pz);
    const py = i === 0 ? startPos[1] : round3(sampleObstacleArcY(cumDistXZ[i], baseY));
    walkPathPoints.push([round3(px), py, round3(pz)]);
  }

  const virtualJointsXZ: [number, number][] = [];
  if (inputMode === 'pinPath' && plan.waypoints.length === 0 && walkPathPoints.length >= 6 && walkLengthMeters > 0.75) {
    if (autoDetourWaypoint) {
      virtualJointsXZ.push(autoDetourWaypoint);
    } else {
      const idx1 = Math.floor(walkPathPoints.length * 0.33);
      const idx2 = Math.floor(walkPathPoints.length * 0.67);
      virtualJointsXZ.push([walkPathPoints[idx1][0], walkPathPoints[idx1][2]]);
      if (walkLengthMeters > 1.8 && idx2 > idx1 + 2) {
        virtualJointsXZ.push([walkPathPoints[idx2][0], walkPathPoints[idx2][2]]);
      }
    }
  }

  const locoOpt = getPinLocomotionOption(plan.locomotionStyle);
  const gaitPreset = locoOpt.gaitId ? getWalkGaitPresetById(locoOpt.gaitId) : undefined;
  const mergedGaitRaw =
    gaitPreset || plan.customGait
      ? { ...(gaitPreset?.gait ?? {}), ...(plan.customGait ?? {}) }
      : undefined;
  const walkGait = mergedGaitRaw ? normalizeWalkGait(mergedGaitRaw) : undefined;
  const locoSpeed = clampNum(
    locoOpt.baseSpeed * clampNum(plan.speedMultiplier, 0.4, 2.0),
    0.35,
    2.4
  );

  let metersPerSecond = 1.25;
  if (locoOpt.slot === 'walk' || locoOpt.slot === 'run') {
    metersPerSecond = computeFootLockedStepMetrics({
      slot: locoOpt.slot,
      speed: locoSpeed,
      stepLengthScale: walkGait?.stepLength ?? 1.0,
      legLengthMeters: effLegLen,
    }).metersPerSecond;
  } else {
    metersPerSecond = 0.72 * locoSpeed;
  }
  metersPerSecond = Math.max(0.28, metersPerSecond);

  const decelerationActive =
    inputMode === 'pinPath' &&
    locoOpt.slot === 'run' &&
    plan.endAction === 'sit' &&
    (plan.autoDecelerateToSit ?? true) &&
    walkLengthMeters > 1.1;

  const baseWalkSec =
    walkLengthMeters > 0.08 ? walkLengthMeters / metersPerSecond : 0;
  const extraHopSec = rawObstacleSpans.reduce(
    (sum, s) => sum + (s.mode === 'hopOver' ? 0.24 : s.mode === 'vaultOver' ? 0.2 : 0.22),
    0
  );
  const extraDecelSec = decelerationActive ? 0.32 : 0;
  const walkDurationSec =
    walkLengthMeters > 0.08 ? clampNum(baseWalkSec + extraHopSec + extraDecelSec, 0.45, 32) : 0;

  let arrivalYawDeg = inputMode === 'quickMove' ? startYawDeg : finalYawDeg;
  if (walkPathPoints.length >= 2 && walkLengthMeters > 0.08) {
    const prevPt = walkPathPoints[Math.max(0, walkPathPoints.length - 3)];
    const lastPt = walkPathPoints[walkPathPoints.length - 1];
    const adx = lastPt[0] - prevPt[0];
    const adz = lastPt[2] - prevPt[2];
    if (Math.hypot(adx, adz) > 0.03) {
      let yaw = (Math.atan2(adx, adz) * 180) / Math.PI;
      if (walkDirection === 'backward') yaw = normalizeSignedDeg(yaw + 180);
      arrivalYawDeg = yaw;
    }
  }

  const endTurnDeltaDeg =
    inputMode === 'quickMove'
      ? quickMoveEndTurnDeg
      : plan.endAction === 'stand' && Math.abs(normalizeSignedDeg(finalYawDeg - arrivalYawDeg)) >= 18
      ? normalizeSignedDeg(finalYawDeg - arrivalYawDeg)
      : 0;
  const turnAngleAbs =
    inputMode === 'quickMove'
      ? Math.abs(quickMoveEndTurnDeg)
      : Math.abs(normalizeSignedDeg(finalYawDeg - arrivalYawDeg));

  const endTurnDurationSec =
    Math.abs(endTurnDeltaDeg) >= 10
      ? clampNum(
          Number(
            (
              (0.55 + Math.abs(endTurnDeltaDeg) / 115) /
              clampNum(plan.speedMultiplier, 0.5, 1.8)
            ).toFixed(2)
          ),
          0.55,
          4.5
        )
      : 0;

  const turnStepHeight = resolveEffectiveTurnStepHeight({
    absDeg: Math.max(45, turnAngleAbs),
    durationSec: Math.max(0.9, endTurnDurationSec || 1.4),
    manualTurnStepHeight: plan.turnStepHeight,
    autoScale: plan.turnStepAutoScale ?? true,
  });

  const pivotBonus = turnStyle === 'pivot' ? 0.3 : turnStyle === 'tight' ? 0.08 : 0;
  const endActionExtraSec =
    inputMode === 'quickMove'
      ? endTurnDurationSec > 0
        ? endTurnDurationSec
        : 0.2
      : plan.endAction === 'pickUp'
      ? pickupHeight === 'floor'
        ? 1.15
        : 0.85
      : plan.endAction === 'throw'
      ? 0.95
      : 0;
  const pivotBackupSec = useBackup
    ? clampNum(0.48 + (turnAngleAbs / 180) * 0.45 + (approachDist / 1.2) * 0.35 + pivotBonus, 0.52, 1.55)
    : inputMode === 'pinPath' && plan.endAction === 'sit'
    ? 0.55 + pivotBonus * 0.5
    : endActionExtraSec > 0
    ? endActionExtraSec
    : turnAngleAbs > 15
    ? Math.max(endTurnDurationSec, clampNum(0.25 + (turnAngleAbs / 180) * 0.35 + pivotBonus, 0.25, 0.85))
    : 0.2;

  const totalActionSec = walkDurationSec + pivotBackupSec;
  const startTimeNorm = clampNum(plan.startTimeNorm, 0, 0.85);
  const startSec = startTimeNorm * safeSceneDur;
  const recommendedSceneDurationSec = Math.max(
    safeSceneDur,
    Math.ceil((startSec + totalActionSec + 1.0) * 2) / 2
  );

  const targetDur = recommendedSceneDurationSec;
  const walkEndSec = startSec + walkDurationSec;
  const settleEndSec = startSec + totalActionSec;
  const sitBlendLeadSec =
    inputMode === 'pinPath' && plan.endAction === 'sit'
      ? Math.min(pivotBackupSec * 0.65, 0.58)
      : 0;
  const settleStartSec = Math.max(startSec, settleEndSec - sitBlendLeadSec);

  const walkEndNorm = clampNum(walkEndSec / targetDur, startTimeNorm, 0.96);
  const settleStartNorm = clampNum(settleStartSec / targetDur, startTimeNorm, 0.96);
  const settleEndNorm = clampNum(settleEndSec / targetDur, Math.max(walkEndNorm, settleStartNorm) + 0.02, 0.98);
  const endTurnStartNorm = walkEndNorm;
  const endTurnEndNorm =
    endTurnDurationSec > 0
      ? clampNum((walkEndSec + endTurnDurationSec) / targetDur, endTurnStartNorm + 0.02, 0.98)
      : walkEndNorm;

  const walkNormSpan = Math.max(0.01, walkEndNorm - startTimeNorm);
  let prevSpanEndDist = 0;
  let prevSpanEndNorm = startTimeNorm;
  const obstacleSpans: ObstacleCrossingSpan[] = rawObstacleSpans.map((span) => {
    const u0 = walkLengthMeters > 0.05 ? clampNum(span.startDist / walkLengthMeters, 0, 0.96) : 0;
    const u1 = walkLengthMeters > 0.05 ? clampNum(span.endDist / walkLengthMeters, u0 + 0.02, 1) : 0.1;
    const startNorm = round3(startTimeNorm + walkNormSpan * u0);
    const endNorm = round3(startTimeNorm + walkNormSpan * u1);
    const distToFront = Math.max(0, span.startDist - prevSpanEndDist);
    const segDurSec = Math.max(0.15, (startNorm - prevSpanEndNorm) * targetDur);
    const approachStrideFit =
      distToFront >= 0.25 && (locoOpt.slot === 'walk' || locoOpt.slot === 'run')
        ? computeWalkApproachStrideFit({
            distanceToFrontMeters: distToFront,
            segmentDurationSec: segDurSec,
            slot: locoOpt.slot,
            baseSpeed: locoSpeed,
            baseStepLengthScale: walkGait?.stepLength ?? 1.0,
            legLengthMeters: effLegLen,
            frontStandoffMeters: span.frontStandoffMeters ?? stepOverStrideMargin,
          })
        : undefined;
    prevSpanEndDist = span.endDist;
    prevSpanEndNorm = endNorm;
    return {
      ...span,
      startNorm,
      endNorm,
      ...(approachStrideFit ? { approachStrideFit } : {}),
    };
  });

  const lastObsEndNorm = obstacleSpans.length > 0 ? obstacleSpans[obstacleSpans.length - 1].endNorm : startTimeNorm;
  const decelerationStartNorm = decelerationActive
    ? round3(
        clampNum(
          Math.max(lastObsEndNorm + 0.01, walkEndNorm - Math.min(walkNormSpan * 0.32, 0.95 / targetDur)),
          startTimeNorm,
          settleStartNorm
        )
      )
    : null;

  const seatGroundY = groundAt(finalRootPos[0], finalRootPos[2]);
  const footWorldX = finalRootPos[0] + Math.sin(finalYawRad) * 0.42;
  const footWorldZ = finalRootPos[2] + Math.cos(finalYawRad) * 0.42;
  const feetGroundY = groundAt(footWorldX, footWorldZ);
  const seatedGroundSlopeDelta = round3(feetGroundY - seatGroundY);

  const backupSegment = useBackup
    ? { from: approachPos, to: finalRootPos }
    : null;

  return {
    inputMode,
    quickMoveDistanceMeters,
    quickMoveEndTurnDeg,
    turnStepHeight: round3(turnStepHeight),
    endTurnDurationSec: round3(endTurnDurationSec),
    endTurnStartNorm: round3(endTurnStartNorm),
    endTurnEndNorm: round3(endTurnEndNorm),
    finalYawDeg,
    finalRootPos,
    approachPos,
    autoDetourWaypoint,
    virtualJointsXZ,
    controlPointsXZ,
    walkPathPoints,
    backupSegment,
    obstacleActionMode,
    obstacleClearance,
    obstacleSpans,
    obstacleAssessments,
    decelerationActive,
    decelerationStartNorm,
    autoSeatedPreset,
    seatedGroundSlopeDelta,
    walkLengthMeters: round3(walkLengthMeters),
    walkDurationSec: round3(walkDurationSec),
    pivotBackupSec: round3(pivotBackupSec),
    totalActionSec: round3(totalActionSec),
    recommendedSceneDurationSec,
    startTimeNorm,
    walkEndNorm,
    settleStartNorm,
    settleEndNorm,
    metersPerSecond: round3(metersPerSecond),
    slot: locoOpt.slot,
    walkGait,
    locomotionSpeed: locoSpeed,
    walkDirection,
    turnStyle,
    pickupHeight,
    throwDistance,
    throwArcHeightDeg,
  };
}

/**
 * Generates explicit, smooth transform keyframes (with unwrapped yaw) and foot-synced motionChain
 * steps for the character to walk/run/sneak along the pinned path, pivot, back up, and settle onto
 * the Red Target Marker with exact height and F/B/L/R alignment.
 */
export function synthesizePinPathAnimation(params: {
  item: StorySceneItem;
  plan: StoryPinPathPlan;
  startPos: [number, number, number];
  startYawDeg: number;
  sceneDurationSec: number;
  metrics?: CharacterPinMetrics;
  targetBounds?: TargetPropBounds | null;
  stepOverObstacles?: TargetPropBounds[];
  sampleGroundY?: (x: number, z: number) => number;
}): {
  computed: PinPathComputedPlan;
  keyframes: StorySceneKeyframe[];
  motionChain: StoryMotionChainStep[];
  keepFeetPlanted: boolean;
  rotationDeg: [number, number, number];
  position: [number, number, number];
} {
  const { item, plan, startPos, startYawDeg } = params;
  const computed = computePinPathPlanPreview(params);
  const targetDur = computed.recommendedSceneDurationSec;
  const oldDur = Math.max(0.5, params.sceneDurationSec);
  const timeScale = oldDur / targetDur;

  // Preserve any transform keyframes strictly before `startTimeNorm` (rescaled if duration expanded)
  const priorKfs: StorySceneKeyframe[] = [...(item.keyframes ?? [])]
    .filter((k) => (!k.kind || k.kind === 'transform') && k.time * timeScale < computed.startTimeNorm - 0.015)
    .map((k) => ({
      ...k,
      time: clampNum(k.time * timeScale, 0, computed.startTimeNorm - 0.015),
    }));
  const nonTransformKfs = [...(item.keyframes ?? [])]
    .filter((k) => k.kind && k.kind !== 'transform')
    .map((k) => ({
      ...k,
      time: clampNum(k.time * timeScale, 0, 1),
    }));

  const generatedKfs: StorySceneKeyframe[] = [];
  let lastYaw = startYawDeg;

  // Compute initial tangent yaw
  const pts = computed.walkPathPoints;
  let initialTangentYaw = computed.finalYawDeg;
  if (pts.length >= 2) {
    const p1 = pts[Math.min(2, pts.length - 1)];
    const dx = p1[0] - pts[0][0];
    const dz = p1[2] - pts[0][2];
    if (Math.hypot(dx, dz) > 0.03) {
      initialTangentYaw = (Math.atan2(dx, dz) * 180) / Math.PI;
    }
  }

  // Start keyframe at t = startTimeNorm
  generatedKfs.push({
    id: `kf_${uid()}`,
    time: round3(computed.startTimeNorm),
    kind: 'transform',
    curvePreset: 'smooth',
    position: [round3(startPos[0]), round3(startPos[1]), round3(startPos[2])],
    rotationDeg: [0, round1(lastYaw), 0],
    scale: [...item.scale] as [number, number, number],
  });

  // Sample walk spline keyframes (with exact stop-at-front-of-obstacle anchors and zero-slide step-over easing!)
  const walkSpanNorm = computed.walkEndNorm - computed.startTimeNorm;
  if (walkSpanNorm > 0.01 && pts.length >= 2) {
    // Cumulative distances along pts for arc-length parameterization (constant ground speed!)
    const cumDist: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      const segLen = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
      cumDist.push(cumDist[i - 1] + segLen);
    }
    const totalLen = Math.max(1e-4, cumDist[cumDist.length - 1]);

    const pushSampleAtDist = (normTime: number, targetDist: number, curveOverride?: 'linear' | 'smooth') => {
      const clampedDist = clampNum(targetDist, 0, totalLen);
      let idx = 1;
      while (idx < cumDist.length - 1 && cumDist[idx] < clampedDist) idx++;
      const d0 = cumDist[idx - 1];
      const d1 = cumDist[idx];
      const localAlpha = d1 > d0 + 1e-5 ? (clampedDist - d0) / (d1 - d0) : 1;
      const px = pts[idx - 1][0] + (pts[idx][0] - pts[idx - 1][0]) * localAlpha;
      const py = pts[idx - 1][1] + (pts[idx][1] - pts[idx - 1][1]) * localAlpha;
      const pz = pts[idx - 1][2] + (pts[idx][2] - pts[idx - 1][2]) * localAlpha;

      const aheadSpan = computed.turnStyle === 'tight' ? 1 : computed.turnStyle === 'pivot' ? 0 : 1;
      const backSpan = computed.turnStyle === 'tight' ? 1 : computed.turnStyle === 'pivot' ? 1 : 2;
      const aheadIdx = Math.min(pts.length - 1, idx + aheadSpan);
      const backIdx = Math.max(0, idx - backSpan);
      const tdx = pts[aheadIdx][0] - pts[backIdx][0];
      const tdz = pts[aheadIdx][2] - pts[backIdx][2];
      let sampleYawRaw = initialTangentYaw;
      if (Math.hypot(tdx, tdz) > 0.02) {
        sampleYawRaw = (Math.atan2(tdx, tdz) * 180) / Math.PI;
      }
      if (computed.walkDirection === 'backward') {
        sampleYawRaw = normalizeSignedDeg(sampleYawRaw + 180);
      }
      lastYaw = unwrapAngleDeg(lastYaw, sampleYawRaw);

      generatedKfs.push({
        id: `kf_${uid()}`,
        time: round3(normTime),
        kind: 'transform',
        curvePreset:
          curveOverride ??
          (computed.turnStyle === 'tight' || computed.turnStyle === 'pivot' ? 'linear' : 'smooth'),
        position: [round3(px), round3(py), round3(pz)],
        rotationDeg: [0, round1(lastYaw), 0],
        scale: [...item.scale] as [number, number, number],
      });
    };

    const stepOverSpans = computed.obstacleSpans.filter((sp) => sp.mode === 'stepOver');
    if (stepOverSpans.length > 0) {
      // Segmented sampling: constant-speed walk segments ending right at each obstacle front standoff,
      // followed by non-sliding pelvis progression across each stepOver span!
      const events: { normTime: number; dist: number; curve?: 'linear' | 'smooth' }[] = [];
      let curDist = 0;
      let curNorm = computed.startTimeNorm;

      const addWalkSubSamples = (dStart: number, dEnd: number, tStart: number, tEnd: number) => {
        const spanD = dEnd - dStart;
        const spanT = tEnd - tStart;
        if (spanT <= 0.004) return;
        const segSec = spanT * targetDur;
        const subCount = clampNum(Math.round(segSec * 3.5), 1, 14);
        for (let s = 1; s <= subCount; s++) {
          const frac = s / subCount;
          events.push({
            normTime: tStart + spanT * frac,
            dist: dStart + spanD * frac,
          });
        }
      };

      for (const sp of stepOverSpans) {
        if (sp.startNorm > curNorm + 0.004) {
          addWalkSubSamples(curDist, sp.startDist, curNorm, sp.startNorm);
        } else {
          events.push({ normTime: sp.startNorm, dist: sp.startDist, curve: 'smooth' });
        }

        // Non-sliding step-over crossing: holds pelvis right behind the near bark while lead foot lifts,
        // then shifts cleanly onto the planted far foot so the back foot can stay locked!
        const crossSpanT = Math.max(0.01, sp.endNorm - sp.startNorm);
        const crossSpanD = Math.max(0.05, sp.endDist - sp.startDist);
        for (const phaseU of [0.22, 0.42, 0.56, 0.76, 1.0]) {
          events.push({
            normTime: sp.startNorm + crossSpanT * phaseU,
            dist: sp.startDist + crossSpanD * easeStepOverCrossingProgress(phaseU),
            curve: 'smooth',
          });
        }
        curDist = sp.endDist;
        curNorm = sp.endNorm;
      }

      if (computed.walkEndNorm > curNorm + 0.004) {
        addWalkSubSamples(curDist, totalLen, curNorm, computed.walkEndNorm);
      }

      events.sort((a, b) => a.normTime - b.normTime);
      for (const ev of events) {
        if (
          generatedKfs.length > 0 &&
          ev.normTime - generatedKfs[generatedKfs.length - 1].time < 0.003
        ) {
          continue;
        }
        pushSampleAtDist(ev.normTime, ev.dist, ev.curve);
      }
    } else {
      const maxSamples = (plan.stepOverItemIds?.length ?? 0) > 0 ? 28 : 18;
      const numSamples = clampNum(Math.round(computed.walkDurationSec * 3.8), 3, maxSamples);
      for (let s = 1; s <= numSamples; s++) {
        const u = s / numSamples;
        pushSampleAtDist(computed.startTimeNorm + walkSpanNorm * u, u * totalLen);
      }
    }
  }

  // Pivot & Back-Up / Sit Settle OR Smooth Quick-Move / Stand End Turn
  const hasQuickEndTurn =
    computed.endTurnDurationSec > 0.2 && Math.abs(computed.quickMoveEndTurnDeg) >= 10;
  const standTurnDelta =
    !hasQuickEndTurn &&
    plan.endAction === 'stand' &&
    computed.endTurnDurationSec > 0.2 &&
    Math.abs(normalizeSignedDeg(computed.finalYawDeg - lastYaw)) >= 18
      ? normalizeSignedDeg(computed.finalYawDeg - lastYaw)
      : 0;
  const activeEndTurnDelta = hasQuickEndTurn ? computed.quickMoveEndTurnDeg : standTurnDelta;
  const unwrappedFinalYaw = hasQuickEndTurn
    ? round1(lastYaw + activeEndTurnDelta)
    : unwrapAngleDeg(lastYaw, computed.finalYawDeg);

  if (Math.abs(activeEndTurnDelta) >= 10 && computed.endTurnDurationSec > 0.2) {
    const turnStartNorm = computed.endTurnStartNorm;
    const turnEndNorm = computed.endTurnEndNorm;
    const turnSpanNorm = Math.max(0.02, turnEndNorm - turnStartNorm);
    const turnPos: [number, number, number] = [...computed.finalRootPos];
    const yawCurve = sampleSmoothTurnYawCurve(lastYaw, activeEndTurnDelta);
    for (const ys of yawCurve) {
      if (ys.u === 0) continue;
      generatedKfs.push({
        id: `kf_${uid()}`,
        time: round3(turnStartNorm + turnSpanNorm * ys.u),
        kind: 'transform',
        curvePreset: ys.curvePreset,
        position: turnPos,
        rotationDeg: [0, ys.yawDeg, 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    const turnPoseFrames = buildTurnStepPoseFrames({
      deltaDeg: activeEndTurnDelta,
      durationSec: computed.endTurnDurationSec,
      turnStepHeight: plan.turnStepHeight,
      autoScale: plan.turnStepAutoScale ?? true,
    });
    for (const pf of turnPoseFrames) {
      nonTransformKfs.push({
        id: `kf_${uid()}`,
        time: round3(turnStartNorm + turnSpanNorm * pf.u),
        kind: 'pose',
        curvePreset: pf.curvePreset,
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        puppetPose: pf.puppetPose,
      });
    }
    lastYaw = round1(lastYaw + activeEndTurnDelta);
  } else if (plan.endAction === 'sit' && plan.backupBeforeSit) {
    // Mid-pivot keyframe: turn toward final facing & take first step back while standing at ground height
    const pivotMidTime = round3(
      computed.walkEndNorm + (computed.settleEndNorm - computed.walkEndNorm) * 0.42
    );
    if (pivotMidTime > computed.walkEndNorm + 0.008 && pivotMidTime < computed.settleEndNorm - 0.008) {
      const midX =
        computed.approachPos[0] + (computed.finalRootPos[0] - computed.approachPos[0]) * 0.35;
      const midZ =
        computed.approachPos[2] + (computed.finalRootPos[2] - computed.approachPos[2]) * 0.35;
      const midY = computed.approachPos[1];
      const midYaw = lastYaw + (unwrappedFinalYaw - lastYaw) * 0.88;
      generatedKfs.push({
        id: `kf_${uid()}`,
        time: pivotMidTime,
        kind: 'transform',
        curvePreset: 'smooth',
        position: [round3(midX), round3(midY), round3(midZ)],
        rotationDeg: [0, round1(midYaw), 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    // Final contact-pinned keyframe (butt lands directly on Red Marker!)
    generatedKfs.push({
      id: `kf_${uid()}`,
      time: round3(computed.settleEndNorm),
      kind: 'transform',
      curvePreset: 'smooth',
      position: [...computed.finalRootPos],
      rotationDeg: [0, round1(unwrappedFinalYaw), 0],
      scale: [...item.scale] as [number, number, number],
    });
  } else {
    generatedKfs.push({
      id: `kf_${uid()}`,
      time: round3(computed.settleEndNorm),
      kind: 'transform',
      curvePreset: 'smooth',
      position: [...computed.finalRootPos],
      rotationDeg: [0, round1(unwrappedFinalYaw), 0],
      scale: [...item.scale] as [number, number, number],
    });
  }

  // Merge and sort keyframes cleanly
  const allKfs = [...priorKfs, ...generatedKfs, ...nonTransformKfs].sort((a, b) => a.time - b.time);

  // Build Motion Chain steps (with autoTravel: false so explicit spline keyframes drive exact XZ)
  const existingChain = item.motionChain ?? [];
  const overlays = existingChain
    .filter((s) => s.bodyMask && s.bodyMask !== 'fullBody')
    .map((s) => ({
      ...s,
      startTime: typeof s.startTime === 'number' ? clampNum(s.startTime * timeScale, 0, 0.96) : s.startTime,
      durationNorm:
        typeof s.durationNorm === 'number' ? clampNum(s.durationNorm * timeScale, 0.04, 1) : s.durationNorm,
    }));

  const priorFull = resolveMotionChainSpans(
    existingChain.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody')
  )
    .filter((sp) => sp.startTime * timeScale < computed.startTimeNorm - 0.015)
    .map((sp) => {
      const st = clampNum(sp.startTime * timeScale, 0, 0.95);
      const dur = clampNum(
        Math.min(sp.durationNorm * timeScale, computed.startTimeNorm - st),
        0.04,
        1 - st
      );
      return {
        ...sp.step,
        startTime: st,
        durationNorm: dur,
      };
    });

  const locoOpt = getPinLocomotionOption(plan.locomotionStyle);
  const nextFullSteps: StoryMotionChainStep[] = [...priorFull];

  // Segment the travel window across obstacle crossings (run/walk -> hop/vault/stepOver -> walk slowdown)
  const hasSeparateEndTurn =
    Math.abs(activeEndTurnDelta) >= 10 && computed.endTurnDurationSec > 0.2;
  const travelStart = computed.startTimeNorm;
  const travelEnd = hasSeparateEndTurn
    ? Math.max(travelStart, computed.endTurnStartNorm)
    : Math.max(travelStart, computed.settleStartNorm);
  const decelStart = computed.decelerationStartNorm;

  const pushLocoStep = (
    segStart: number,
    segEnd: number,
    slotOverride?: CustomClipSlot,
    labelSuffix = '(Pinned Path)',
    speedOverride?: number,
    stepLengthScaleOverride?: number
  ) => {
    const dur = segEnd - segStart;
    if (dur < 0.03) return;
    const slot = slotOverride ?? locoOpt.slot;
    const baseGait = slot === locoOpt.slot ? computed.walkGait : undefined;
    const effectiveGait =
      stepLengthScaleOverride !== undefined && (slot === 'walk' || slot === 'run')
        ? normalizeWalkGait({
            ...(baseGait ?? {}),
            stepLength: stepLengthScaleOverride,
          })
        : baseGait;
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: slot === 'run' ? 'mot_run' : 'mot_walk',
      label: `${slot === 'walk' && locoOpt.slot === 'run' ? 'Slow Walk' : locoOpt.label} ${labelSuffix}`,
      slot,
      bodyMask: 'fullBody',
      speed: Number((speedOverride ?? computed.locomotionSpeed).toFixed(2)),
      blendIn: 0.2,
      blendOut: 0.24,
      mirror: false,
      loop: true,
      autoTravel: false,
      walkGait: effectiveGait,
      actionSettings: {
        stepOverHeight: computed.obstacleClearance,
        turnStyle: computed.turnStyle,
        ...(plan.endAction === 'sit' && plan.seatSpotPreset
          ? { seatSpotPreset: plan.seatSpotPreset }
          : {}),
        ...(plan.endAction === 'pickUp'
          ? { pickupHeight: computed.pickupHeight }
          : {}),
        ...(plan.endAction === 'throw'
          ? { throwDistance: computed.throwDistance }
          : {}),
      },
      startTime: round3(segStart),
      durationNorm: round3(dur),
    });
  };

  if (computed.obstacleSpans.length > 0 && travelEnd - travelStart >= 0.04) {
    const effLegLen = clampNum((params.metrics?.legLengthMeters ?? 0.78) * Math.max(0.25, params.metrics?.scaleY ?? 1), 0.28, 1.5);
    let cursor = travelStart;
    for (const span of computed.obstacleSpans) {
      const sStart = clampNum(span.startNorm, cursor, travelEnd);
      const sEnd = clampNum(span.endNorm, sStart + 0.02, travelEnd);
      if (sStart - cursor >= 0.03) {
        const strideFit = span.approachStrideFit;
        pushLocoStep(
          cursor,
          sStart,
          undefined,
          strideFit ? `(To Obstacle · ${strideFit.stepCount} steps)` : '(Pinned Path)',
          strideFit ? strideFit.adjustedSpeed : undefined,
          strideFit ? strideFit.adjustedStepLengthScale : undefined
        );
      }
      const crossingDur = sEnd - sStart;
      if (crossingDur >= 0.02) {
        const isJumpArc = span.mode === 'hopOver' || span.mode === 'vaultOver';
        if (isJumpArc) {
          const crossingPose = buildObstacleCrossingPose(span.mode);
          nextFullSteps.push({
            id: `chain_${uid()}`,
            presetId: 'mot_jump',
            label: span.mode === 'vaultOver' ? 'Vault Over Obstacle' : 'Hop Over Obstacle',
            slot: 'jump',
            bodyMask: 'fullBody',
            speed: 1.05,
            blendIn: 0.12,
            blendOut: 0.16,
            mirror: false,
            loop: false,
            autoTravel: false,
            puppetPose: crossingPose,
            startTime: round3(sStart),
            durationNorm: round3(crossingDur),
          });
        } else {
          // Grounded 4-phase Foot-Lock Step-Over: rear foot stays pinned while lead foot climbs,
          // ankle tilts toes clear over crest, weight transfers onto far foot, then rear foot pulls over!
          const stepFrames = buildStepOverFootLockFrames({
            propHeightMeters: span.propHeightMeters,
            legLengthMeters: effLegLen,
            liftScale: plan.stepOverLiftScale ?? 1.0,
          });
          for (const sf of stepFrames) {
            allKfs.push({
              id: `kf_${uid()}`,
              time: round3(sStart + crossingDur * sf.u),
              kind: 'pose',
              curvePreset: sf.curvePreset,
              position: [0, 0, 0],
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
              puppetPose: sf.puppetPose,
            });
          }
          nextFullSteps.push({
            id: `chain_${uid()}`,
            presetId: 'mot_idle',
            label: 'Step Over Obstacle',
            slot: 'idle',
            bodyMask: 'fullBody',
            speed: 1.0,
            blendIn: 0.14,
            blendOut: 0.16,
            mirror: false,
            loop: true,
            autoTravel: false,
            actionSettings: {
              stepOverHeight: computed.obstacleClearance,
              ...(span.centerXZ && typeof span.topY === 'number'
                ? {
                    stepOverObstacle: {
                      centerXZ: span.centerXZ,
                      topY: span.topY,
                      halfDepth: span.halfDepth ?? round3(Math.max(0.16, span.propDepthMeters * 0.5)),
                    },
                  }
                : {}),
            },
            startTime: round3(sStart),
            durationNorm: round3(crossingDur),
          });
        }
      }
      cursor = sEnd;
    }
    allKfs.sort((a, b) => a.time - b.time);
    if (decelStart !== null && decelStart > cursor + 0.025 && travelEnd > decelStart + 0.025) {
      pushLocoStep(cursor, decelStart);
      pushLocoStep(decelStart, travelEnd, 'walk', '(Slowdown)', 0.92);
    } else if (travelEnd - cursor >= 0.03) {
      pushLocoStep(
        cursor,
        travelEnd,
        computed.decelerationActive ? 'walk' : undefined,
        computed.decelerationActive ? '(Slowdown)' : '(Pinned Path)',
        computed.decelerationActive ? 0.92 : undefined
      );
    }
  } else if (travelEnd - travelStart >= 0.04) {
    if (decelStart !== null && decelStart > travelStart + 0.04 && travelEnd > decelStart + 0.03) {
      pushLocoStep(travelStart, decelStart);
      pushLocoStep(decelStart, travelEnd, 'walk', '(Slowdown)', 0.92);
    } else {
      pushLocoStep(travelStart, travelEnd);
    }
  }

  const endTurnHandledTrailer =
    hasSeparateEndTurn && (computed.inputMode === 'quickMove' || plan.endAction === 'stand');
  if (hasSeparateEndTurn) {
    const turnClipStart = round3(Math.min(0.96, computed.endTurnStartNorm));
    const turnClipEnd = endTurnHandledTrailer
      ? 1.0
      : round3(Math.min(0.98, computed.endTurnEndNorm));
    const turnClipDur = round3(Math.max(0.03, turnClipEnd - turnClipStart));
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_idle',
      label: `Turn ${activeEndTurnDelta >= 0 ? '+' : ''}${Math.round(activeEndTurnDelta)}°`,
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.0,
      blendIn: 0.16,
      blendOut: 0.18,
      mirror: false,
      loop: true,
      autoTravel: false,
      actionSettings: {
        turnDeltaDeg: Math.round(activeEndTurnDelta),
        turnStepHeight: computed.turnStepHeight,
      },
      startTime: turnClipStart,
      durationNorm: turnClipDur,
    });
  }

  const endClipStart = round3(Math.min(0.96, computed.settleStartNorm));
  const endClipDur = clampNum(1 - endClipStart, 0.04, 1 - endClipStart);
  if (computed.inputMode === 'pinPath' && plan.endAction === 'sit') {
    const lapPoseData = resolveAutoSeatedPresetData(computed.autoSeatedPreset);
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_sit',
      label: 'Seated on Target',
      slot: 'sit',
      bodyMask: 'fullBody',
      speed: 0.85,
      blendIn: 0.36,
      blendOut: 0.25,
      mirror: false,
      loop: true,
      ...(lapPoseData.puppetPose ? { puppetPose: lapPoseData.puppetPose } : {}),
      ...(lapPoseData.handPoses
        ? {
            handPoses: lapPoseData.handPoses,
            mixControl: { handPoses: lapPoseData.handPoses },
          }
        : {}),
      startTime: endClipStart,
      durationNorm: round3(endClipDur),
    });
  } else if (computed.inputMode === 'pinPath' && plan.endAction === 'pickUp') {
    const reachBend =
      computed.pickupHeight === 'floor'
        ? 46
        : computed.pickupHeight === 'table'
        ? 18
        : computed.pickupHeight === 'overhead'
        ? -14
        : 12;
    const armRx =
      computed.pickupHeight === 'overhead'
        ? -138
        : computed.pickupHeight === 'floor'
        ? -62
        : -48;
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_idle',
      label: `Pick Up (${computed.pickupHeight})`,
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.0,
      blendIn: 0.24,
      blendOut: 0.24,
      mirror: false,
      loop: false,
      actionSettings: {
        pickupHeight: computed.pickupHeight,
      },
      puppetPose: {
        torso: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: reachBend },
        rightArm: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: armRx },
        rightLowerArm: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: 28 },
      },
      startTime: endClipStart,
      durationNorm: round3(endClipDur),
    });
  } else if (computed.inputMode === 'pinPath' && plan.endAction === 'throw') {
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_action',
      label: `Throw (${computed.throwDistance.toFixed(1)}m)`,
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.05,
      blendIn: 0.16,
      blendOut: 0.22,
      mirror: false,
      loop: false,
      actionSettings: {
        throwDistance: computed.throwDistance,
      },
      puppetPose: {
        torso: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: 14, ryDeg: -16 },
        rightArm: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: -96, rzDeg: 14 },
        rightLowerArm: { ...EMPTY_PUPPET_JOINT_POSE, rxDeg: 20 },
      },
      startTime: endClipStart,
      durationNorm: round3(endClipDur),
    });
  } else if (!endTurnHandledTrailer) {
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_idle',
      label: 'Balanced Idle',
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.0,
      blendIn: 0.28,
      blendOut: 0.2,
      mirror: false,
      loop: true,
      startTime: endClipStart,
      durationNorm: round3(endClipDur),
    });
  }

  return {
    computed,
    keyframes: allKfs,
    motionChain: [...nextFullSteps, ...overlays],
    keepFeetPlanted: computed.inputMode === 'pinPath' && plan.endAction === 'sit' ? computed.finalRootPos[1] >= 0 : true,
    position: computed.startTimeNorm <= 0.02 ? [...startPos] : item.position,
    rotationDeg: computed.startTimeNorm <= 0.02 ? [0, round1(startYawDeg), 0] : item.rotationDeg,
  };
}

export function createDefaultPinPathPlan(params: {
  charItem: StorySceneItem;
  redTargetPos?: [number, number, number];
  redTargetYawDeg?: number;
  redTargetItemId?: string | null;
  startTimeNorm?: number;
}): StoryPinPathPlan {
  const {
    charItem,
    redTargetPos,
    redTargetYawDeg = 0,
    redTargetItemId = null,
    startTimeNorm = 0.02,
  } = params;

  return {
    id: `pin_${uid()}`,
    charId: charItem.id,
    enabled: true,
    showInViewport: true,
    anchorPart: 'butt' as StoryPinAnchorPart,
    greenLocalOffset: [0, 0, 0],
    greenYawOffsetDeg: 0,
    redTargetPos: redTargetPos ?? [
      round3(charItem.position[0] + 1.8),
      0.42,
      round3(charItem.position[2] - 1.4),
    ],
    redTargetYawDeg: round1(redTargetYawDeg),
    redTargetItemId,
    locomotionStyle: 'natural',
    endAction: 'sit' as StoryPinEndAction,
    waypoints: [],
    obstacleActionMode: 'hopOver',
    obstacleClearance: 0.16,
    autoDecelerateToSit: true,
    autoSeatedPreset: 'handsToLap',
    startTimeNorm: clampNum(startTimeNorm, 0, 0.8),
    approachDistance: 0.56,
    backupBeforeSit: true,
    speedMultiplier: 1.0,
    seatHeightFineTune: 0,
    inputMode: 'pinPath',
    quickMoveDistanceMeters: 2.2,
    quickMoveEndTurnDeg: 0,
    turnStepHeight: 1.0,
    turnStepAutoScale: true,
    stepOverLiftScale: 1.0,
    stepOverStrideMargin: 0.14,
  };
}

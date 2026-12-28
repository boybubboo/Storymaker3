import type {
  CustomClipSlot,
  StoryActionChainLink,
  StoryHandPose,
  StoryMotionChainStep,
  StoryObjectInteractionCapability,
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
  buildPickUpPoseFrames,
  buildStepOverFootLockFrames,
  buildThrowPoseFrames,
  buildTurnStepPoseFrames,
  easeStepOverCrossingProgress,
  PICKUP_GRAB_U,
  resolveEffectiveTurnStepHeight,
  sampleSmoothTurnYawCurve,
  THROW_RELEASE_U,
  type ObstacleClearanceAssessment,
} from './storyLocomotionMotion';
import { resolveObstacleCrossingMode } from './storyObjectCapabilities';
import {
  buildGraspHandPose,
  computeThrowReleaseOrigin,
  resolveActionChainLinks,
  solveThrowBallistics,
  type ThrowBallisticsResult,
} from './storyActionChainPhysics';
import {
  buildTimedPuppetFramesFromActionDesigner,
  loadStoryActionPresetOverrides,
  type StoryActionDesignerId,
  type StoryActionDesignerParams,
} from './storyActionDesigner';
import {
  buildMantlePose,
  buildVerticalClimbPose,
  computeVerticalConnectorPlan,
  VERTICAL_CONNECTOR_DEFS,
  type VerticalConnectorComputedPlan,
} from './storyVerticalConnector';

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
  /** Foot that lands forward and anchors solidly right at the obstacle front */
  stanceSide: 'left' | 'right';
  /** Opposite trailing foot that naturally swings over the obstacle next (zero switch) */
  leadSide: 'left' | 'right';
  /** Exact walk cycle phase (radians) reached at the end of the approach segment */
  endPhaseRad: number;
  /** Residual phase error vs exact integer half-cycle `stepCount * PI` (radians) */
  phaseErrorRad: number;
}

/**
 * Computes exact stride-length and cadence accommodation so a walk/run segment covers
 * `distanceToFrontMeters` in an exact whole number of footsteps, arriving right at the
 * front face of an obstacle with the stance foot planted and the exact opposite foot
 * calculated to lead over the obstacle with zero mid-stride switch or snap.
 */
export function computeWalkApproachStrideFit(params: {
  distanceToFrontMeters: number;
  segmentDurationSec: number;
  slot: CustomClipSlot;
  baseSpeed: number;
  baseStepLengthScale: number;
  legLengthMeters: number;
  frontStandoffMeters: number;
  /** Optional explicit lead foot override ('left' picks odd step counts, 'right' picks even step counts) */
  preferredLeadSide?: 'left' | 'right';
}): WalkApproachStrideFit {
  const dist = Math.max(0.05, params.distanceToFrontMeters);
  const segDur = Math.max(0.15, params.segmentDurationSec);
  const baseScale = clampNum(params.baseStepLengthScale || 1, 0.4, 1.65);

  const natural = computeFootLockedStepMetrics({
    slot: params.slot,
    speed: params.baseSpeed,
    stepLengthScale: baseScale,
    legLengthMeters: params.legLengthMeters,
  });
  const naturalStep = Math.max(0.16, natural.metersPerStep);
  const safeBaseSpeed = Math.max(0.2, params.baseSpeed);
  // Single source of truth for angular cadence (4.8 walk / 7.8 run rad/s at 1.0x speed)
  const freqBase = Math.max(0.5, natural.freqRadPerSec / safeBaseSpeed);

  const minStretch = 0.82;
  const maxStretch = 1.18;
  const minSpeed = Math.max(0.35, safeBaseSpeed * 0.78);
  const maxSpeed = Math.min(2.4, safeBaseSpeed * 1.25);

  // Evaluate neighboring whole step counts so BOTH stride length AND cadence land cleanly
  // inside natural bounds without clamping the final walk phase mid-stride.
  const rawSteps = dist / naturalStep;
  const rawCandidates = new Set<number>([
    Math.max(1, Math.floor(rawSteps) - 2),
    Math.max(1, Math.floor(rawSteps) - 1),
    Math.max(1, Math.floor(rawSteps)),
    Math.max(1, Math.ceil(rawSteps)),
    Math.max(1, Math.ceil(rawSteps) + 1),
    Math.max(1, Math.ceil(rawSteps) + 2),
  ]);
  const preferredParity =
    params.preferredLeadSide === 'left'
      ? 1
      : params.preferredLeadSide === 'right'
      ? 0
      : null;
  const candidates = [...rawCandidates].filter(
    (n) => preferredParity === null || n % 2 === preferredParity
  );
  if (candidates.length === 0) {
    candidates.push(preferredParity === 0 ? 2 : 1);
  }

  let bestStepCount = candidates[0];
  let bestScore = Number.POSITIVE_INFINITY;
  let bestStretchRatio = 1;
  let bestAdjustedSpeed = safeBaseSpeed;

  for (const n of candidates) {
    const rawStretch = dist / (n * naturalStep);
    const clampedStretch = clampNum(rawStretch, minStretch, maxStretch);
    const stretchClampPenalty = Math.abs(rawStretch - clampedStretch);

    const exactSpeed = (n * Math.PI) / (segDur * freqBase);
    const clampedSpeed = clampNum(exactSpeed, minSpeed, maxSpeed);
    const speedClampPenalty = Math.abs(exactSpeed - clampedSpeed) / safeBaseSpeed;

    const strideErr = Math.abs(rawStretch - 1);
    const speedErr = Math.abs(exactSpeed / safeBaseSpeed - 1);
    const score =
      strideErr * 1.0 +
      speedErr * 1.2 +
      stretchClampPenalty * 4.5 +
      speedClampPenalty * 6.0;

    if (score < bestScore) {
      bestScore = score;
      bestStepCount = n;
      bestStretchRatio = clampedStretch;
      bestAdjustedSpeed = clampedSpeed;
    }
  }

  const adjustedStepLengthScale = round3(clampNum(baseScale * bestStretchRatio, 0.42, 1.65));
  const adjustedSpeed = round3(bestAdjustedSpeed);
  const finalMetrics = computeFootLockedStepMetrics({
    slot: params.slot,
    speed: adjustedSpeed,
    stepLengthScale: adjustedStepLengthScale,
    legLengthMeters: params.legLengthMeters,
  });

  // In both ProceduralRigController (phiL = locoPhase, thigh = -cos(phi)*amp) and
  // evaluateWalkFootLockTargets (even k = left stance, odd k = right stance):
  //   - After an EVEN number of steps (N % 2 === 0): LEFT foot just landed forward (stance/anchor),
  //     RIGHT foot is behind and swings over the obstacle next (`leadSide = 'right'`).
  //   - After an ODD number of steps (N % 2 === 1): RIGHT foot just landed forward (stance/anchor),
  //     LEFT foot is behind and swings over the obstacle next (`leadSide = 'left'`).
  const isEvenSteps = bestStepCount % 2 === 0;
  const stanceSide: 'left' | 'right' = isEvenSteps ? 'left' : 'right';
  const leadSide: 'left' | 'right' = isEvenSteps ? 'right' : 'left';
  const endPhaseRad = round3(segDur * finalMetrics.freqRadPerSec);
  const phaseErrorRad = round3(endPhaseRad - bestStepCount * Math.PI);

  return {
    distanceToFrontMeters: round3(dist),
    naturalStepMeters: round3(naturalStep),
    stepCount: bestStepCount,
    adjustedStepLengthScale,
    adjustedSpeed,
    adjustedMetersPerSecond: round3(finalMetrics.metersPerSecond),
    frontStandoffMeters: round3(params.frontStandoffMeters),
    stanceSide,
    leadSide,
    endPhaseRad,
    phaseErrorRad,
  };
}

export interface ObstacleCrossingSpan {
  index: number;
  propId?: string;
  propCapability?: StoryObjectInteractionCapability;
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

export interface StepOverPreviewFootprint {
  position: [number, number, number];
  yawRad: number;
  side: 'left' | 'right';
  isFinalStance: boolean;
  isLeadCrossing: boolean;
}

/**
 * Samples alternating Left / Right footprint preview ticks along each step-over approach
 * segment plus a highlighted lead-foot crossing marker over the obstacle crest so the user
 * can visually verify the exact calculated footfall before baking.
 */
export function computeStepOverPreviewFootprints(
  walkPathPoints: [number, number, number][],
  obstacleSpans: ObstacleCrossingSpan[],
  lateralOffsetMeters = 0.11
): StepOverPreviewFootprint[] {
  if (walkPathPoints.length < 2 || obstacleSpans.length === 0) return [];
  const cumDist: number[] = [0];
  for (let i = 1; i < walkPathPoints.length; i++) {
    const dx = walkPathPoints[i][0] - walkPathPoints[i - 1][0];
    const dz = walkPathPoints[i][2] - walkPathPoints[i - 1][2];
    cumDist.push(cumDist[i - 1] + Math.hypot(dx, dz));
  }
  const totalDist = cumDist[cumDist.length - 1];
  if (totalDist < 0.1) return [];

  const sampleAt = (d: number): { pos: [number, number, number]; dx: number; dz: number } => {
    const target = clampNum(d, 0, totalDist);
    let idx = 1;
    while (idx < cumDist.length - 1 && cumDist[idx] < target) idx++;
    const d0 = cumDist[idx - 1];
    const d1 = cumDist[idx];
    const t = d1 - d0 > 1e-5 ? (target - d0) / (d1 - d0) : 0;
    const p0 = walkPathPoints[idx - 1];
    const p1 = walkPathPoints[idx];
    let dx = p1[0] - p0[0];
    let dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dz);
    if (len > 1e-5) {
      dx /= len;
      dz /= len;
    } else {
      dx = 0;
      dz = 1;
    }
    return {
      pos: [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t],
      dx,
      dz,
    };
  };

  const out: StepOverPreviewFootprint[] = [];
  let prevEndDist = 0;
  for (const span of obstacleSpans) {
    if (span.mode === 'stepOver' && span.approachStrideFit) {
      const fit = span.approachStrideFit;
      const segDist = Math.max(0, span.startDist - prevEndDist);
      if (segDist >= 0.2 && fit.stepCount >= 1) {
        for (let stepIdx = 1; stepIdx <= fit.stepCount; stepIdx++) {
          const d = prevEndDist + (stepIdx / fit.stepCount) * segDist;
          const s = sampleAt(d);
          // Even steps land left, odd steps land right (matches ProceduralRigController & walk foot-lock)
          const side: 'left' | 'right' = stepIdx % 2 === 1 ? 'right' : 'left';
          // In right-handed +Y up: left normal of (dx, 0, dz) is (+dz, 0, -dx)
          const latSign = side === 'left' ? 1 : -1;
          out.push({
            position: [
              s.pos[0] + s.dz * lateralOffsetMeters * latSign,
              s.pos[1],
              s.pos[2] - s.dx * lateralOffsetMeters * latSign,
            ],
            yawRad: Math.atan2(s.dx, s.dz),
            side,
            isFinalStance: stepIdx === fit.stepCount,
            isLeadCrossing: false,
          });
        }
        const crestD = span.startDist + (span.endDist - span.startDist) * 0.52;
        const sc = sampleAt(crestD);
        const leadSign = fit.leadSide === 'left' ? 1 : -1;
        out.push({
          position: [
            sc.pos[0] + sc.dz * lateralOffsetMeters * leadSign,
            sc.pos[1],
            sc.pos[2] - sc.dx * lateralOffsetMeters * leadSign,
          ],
          yawRad: Math.atan2(sc.dx, sc.dz),
          side: fit.leadSide,
          isFinalStance: false,
          isLeadCrossing: true,
        });
      }
    }
    prevEndDist = span.endDist;
  }
  return out;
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
  /** Natural forward facing yaw when arriving at the prop to pick it up */
  pickupApproachYawDeg?: number;
  /** Distance (m) stopped cleanly before the prop's center so the character never stands over it */
  pickupStandoffMeters?: number;
  /** Exact world-space grasp target on the prop for live 2-bone hand reach IK */
  pickupTargetWorldPos?: [number, number, number] | null;
  /** Exact normalized timeline milestones for Pick Up and Throw phases */
  pickUpStartNorm?: number | null;
  pickUpGrabNorm?: number | null;
  pickUpEndNorm?: number | null;
  throwStartNorm?: number | null;
  throwReleaseNorm?: number | null;
  throwEndNorm?: number | null;
  throwDistance: number;
  throwArcHeightDeg: number;
  actionHand: 'right' | 'left';
  throwPhysics: ThrowBallisticsResult | null;
  verticalPlan: VerticalConnectorComputedPlan | null;
  chainLinks: StoryActionChainLink[];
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
  obstacleCapabilities?: Record<
    string,
    { capability?: StoryObjectInteractionCapability; capabilityActive?: boolean }
  >;
  sampleGroundY?: (x: number, z: number) => number;
  /** Optional saved Action Designer overrides (defaults to loadStoryActionPresetOverrides()) */
  actionDesignerOverrides?: Partial<Record<StoryActionDesignerId, StoryActionDesignerParams>>;
}): PinPathComputedPlan {
  const {
    plan,
    startPos,
    startYawDeg,
    sceneDurationSec,
    metrics = DEFAULT_CHARACTER_PIN_METRICS,
    targetBounds,
    stepOverObstacles = [],
    obstacleCapabilities,
    sampleGroundY,
  } = params;
  const actionOverrides = params.actionDesignerOverrides ?? loadStoryActionPresetOverrides();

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

  const effLegLen = clampNum(metrics.legLengthMeters * Math.max(0.25, metrics.scaleY), 0.28, 1.5);
  const isPickOrThrow =
    inputMode === 'pinPath' && (plan.endAction === 'pickUp' || plan.endAction === 'throw');

  // Auto-infer pickup height from measured prop bounds when not explicitly forced
  const propGroundY = groundAt(plan.redTargetPos[0], plan.redTargetPos[2]);
  const measuredPropTopAboveGround = targetBounds
    ? Math.max(0.04, targetBounds.max[1] - propGroundY)
    : Math.max(0.04, plan.redTargetPos[1] - propGroundY);
  const inferredPickupHeight: StoryPropPickupHeight =
    measuredPropTopAboveGround <= 0.48
      ? 'floor'
      : measuredPropTopAboveGround <= 1.02
      ? 'table'
      : measuredPropTopAboveGround <= 1.48
      ? 'waist'
      : 'overhead';
  const pickupHeight: StoryPropPickupHeight =
    plan.pickupHeight ?? (isPickOrThrow ? inferredPickupHeight : 'waist');

  // For Pick Up / Throw: default facing to the natural forward approach direction (character -> prop),
  // and stop cleanly JUST BEFORE the prop's near edge (never standing on top of it!)
  const approachOriginXZ: [number, number] =
    plan.waypoints.length > 0
      ? plan.waypoints[plan.waypoints.length - 1]
      : [startPos[0], startPos[2]];
  const toPropDx = plan.redTargetPos[0] - approachOriginXZ[0];
  const toPropDz = plan.redTargetPos[2] - approachOriginXZ[1];
  const toPropDistXZ = Math.hypot(toPropDx, toPropDz);
  const pickupApproachYawDeg = isPickOrThrow
    ? toPropDistXZ > 0.15
      ? round1(normalizeSignedDeg((Math.atan2(toPropDx, toPropDz) * 180) / Math.PI))
      : round1(normalizeSignedDeg(startYawDeg))
    : undefined;
  const pickupApproachYawRad = ((pickupApproachYawDeg ?? startYawDeg) * Math.PI) / 180;

  const pickupTargetWorldPos: [number, number, number] | null = isPickOrThrow
    ? targetBounds
      ? [
          round3(targetBounds.center[0]),
          round3(
            clampNum(
              targetBounds.center[1] + targetBounds.size[1] * 0.18,
              propGroundY + 0.04,
              targetBounds.max[1]
            )
          ),
          round3(targetBounds.center[2]),
        ]
      : [
          round3(plan.redTargetPos[0]),
          round3(Math.max(propGroundY + 0.08, plan.redTargetPos[1])),
          round3(plan.redTargetPos[2]),
        ]
    : null;

  let pickupStandoffMeters = 0;
  if (isPickOrThrow) {
    const propHalfExtent = targetBounds
      ? clampNum(
          0.5 *
            (Math.abs(Math.sin(pickupApproachYawRad)) * targetBounds.size[0] +
              Math.abs(Math.cos(pickupApproachYawRad)) * targetBounds.size[2]),
          0.1,
          0.9
        )
      : 0.16;
    const legScale = clampNum(effLegLen / 0.78, 0.72, 1.32);
    const reachMargin =
      (pickupHeight === 'floor' ? 0.3 : pickupHeight === 'table' ? 0.32 : 0.28) * legScale;
    const desiredStandoff = clampNum(propHalfExtent + reachMargin, 0.32, 1.15);
    pickupStandoffMeters =
      toPropDistXZ > 0.08 ? round3(Math.min(desiredStandoff, Math.max(0, toPropDistXZ - 0.05))) : 0;
  }

  // Compute root stop position before resolving throw aim yaw
  const pickupRootX = round3(
    plan.redTargetPos[0] - Math.sin(pickupApproachYawRad) * pickupStandoffMeters
  );
  const pickupRootZ = round3(
    plan.redTargetPos[2] - Math.cos(pickupApproachYawRad) * pickupStandoffMeters
  );
  const pickupRootY = round3(groundAt(pickupRootX, pickupRootZ));

  // Match Green Cross 'F' to Red Cross 'F' in pinPath mode; preserve signed cumulative turn in quickMove mode;
  // for Pick Up & Throw, face along the natural forward approach direction (or aim toward explicit throwTargetPos).
  const finalYawDeg =
    inputMode === 'quickMove'
      ? round1(startYawDeg + quickMoveEndTurnDeg)
      : isPickOrThrow
      ? plan.endAction === 'throw' && plan.throwTargetPos
        ? round1(
            normalizeSignedDeg(
              (Math.atan2(
                plan.throwTargetPos[0] - pickupRootX,
                plan.throwTargetPos[2] - pickupRootZ
              ) *
                180) /
                Math.PI
            )
          )
        : (pickupApproachYawDeg ?? round1(normalizeSignedDeg(startYawDeg)))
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
      : isPickOrThrow
      ? [pickupRootX, pickupRootY, pickupRootZ]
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

  const autoSeatedPreset: StoryPinAutoSeatedPreset =
    inputMode === 'pinPath' && plan.endAction === 'sit'
      ? plan.autoSeatedPreset ?? 'handsToLap'
      : 'none';
  const turnStyle: StoryPinTurnStyle = plan.turnStyle ?? 'smooth';
  const throwDistance = clampNum(plan.throwDistance ?? 4.5, 1.0, 12.0);
  const throwArcHeightDeg = clampNum(plan.throwArcHeightDeg ?? 32, 5, 70);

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

  // Resolve each obstacle's crossing mode individually:
  // 1) Explicit per-object override (`plan.obstacleModeOverrides[propId]`)
  // 2) Object's live assigned capability from Object Properties
  // 3) Explicit global `plan.obstacleActionMode` (if set) for full backward compatibility
  // 4) Measured clearance assessment recommendation when no mode was set
  const resolvedObstacleModes: StoryPinObstacleActionMode[] = stepOverObstacles.map((_, idx) => {
    const propId = plan.stepOverItemIds?.[idx];
    const capInfo = propId ? obstacleCapabilities?.[propId] : undefined;
    const hasExplicitOverride = Boolean(propId && plan.obstacleModeOverrides?.[propId]);
    const hasLiveCap = Boolean(capInfo?.capability && capInfo.capabilityActive !== false);
    if (hasExplicitOverride || hasLiveCap || !plan.obstacleActionMode) {
      return resolveObstacleCrossingMode({
        propId,
        overrideMap: plan.obstacleModeOverrides,
        propCapability: capInfo?.capability,
        propCapabilityActive: capInfo?.capabilityActive,
        assessment: obstacleAssessments[idx],
        fallbackMode: obstacleActionMode,
      });
    }
    return obstacleActionMode;
  });

  const firstGoAroundIdx = resolvedObstacleModes.findIndex((m) => m === 'goAround');
  const autoDetourWaypoint =
    inputMode === 'pinPath' && plan.waypoints.length === 0
      ? firstGoAroundIdx >= 0 && stepOverObstacles[firstGoAroundIdx]
        ? suggestObstacleDetourWaypoint({
            startXZ,
            approachXZ,
            redXZ: [
              stepOverObstacles[firstGoAroundIdx].center[0],
              stepOverObstacles[firstGoAroundIdx].center[2],
            ],
            targetBounds: stepOverObstacles[firstGoAroundIdx],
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
  const activeCrossingEntries = stepOverObstacles
    .map((obs, obsIdx) => {
      const propId = plan.stepOverItemIds?.[obsIdx];
      const capInfo = propId ? obstacleCapabilities?.[propId] : undefined;
      return {
        obs,
        obsIdx,
        propId,
        propCapability: capInfo?.capabilityActive === false ? undefined : capInfo?.capability,
        mode: resolvedObstacleModes[obsIdx],
        assessment: obstacleAssessments[obsIdx],
      };
    })
    .filter((entry) => entry.mode !== 'goAround');

  const samplesPerSeg = activeCrossingEntries.length > 0 ? 28 : 14;
  const sampledXZ = sampleCatmullRomXZ(controlPointsXZ, samplesPerSeg);

  // Build cumulative arc-length distances along the XZ spline
  const cumDistXZ: number[] = [0];
  for (let i = 1; i < sampledXZ.length; i++) {
    cumDistXZ.push(
      cumDistXZ[i - 1] + Math.hypot(sampledXZ[i][0] - sampledXZ[i - 1][0], sampledXZ[i][1] - sampledXZ[i - 1][1])
    );
  }
  const walkLengthMeters = cumDistXZ[cumDistXZ.length - 1] ?? 0;

  // Detect continuous crossing spans for each obstacle using its own resolved mode
  const rawObstacleSpans: Omit<ObstacleCrossingSpan, 'startNorm' | 'endNorm'>[] = [];
  if (activeCrossingEntries.length > 0 && sampledXZ.length >= 2 && walkLengthMeters > 0.25) {
    activeCrossingEntries.forEach(({ obs, obsIdx, propId, propCapability, mode: spanMode, assessment }) => {
      const modePad =
        spanMode === 'hopOver'
          ? 0.42
          : spanMode === 'vaultOver'
          ? 0.36
          : clampNum(stepOverStrideMargin, 0.08, 0.45);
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
        if (spanMode === 'stepOver') {
          // End the approach walk RIGHT at the front face standoff of the obstacle (`halfDepth + frontStandoff`),
          // so step-over begins cleanly beside the near edge with zero body sliding!
          const frontStandoff = stepOverStrideMargin;
          const farMargin = clampNum(frontStandoff + 0.02, 0.14, 0.45);
          startDist = Math.max(0.05, centerDist - (halfDepth + frontStandoff));
          endDist = Math.min(Math.max(0.1, walkLengthMeters - 0.05), centerDist + (halfDepth + farMargin));
        } else {
          const minArcHalf = spanMode === 'hopOver' ? 0.48 : 0.42;
          startDist = Math.max(0.05, Math.min(rawStart, centerDist - minArcHalf));
          endDist = Math.min(
            Math.max(0.1, walkLengthMeters - 0.05),
            Math.max(rawEnd, centerDist + minArcHalf)
          );
        }
        const peakY =
          spanMode === 'hopOver'
            ? Math.max(midGroundY + 0.12, obs.max[1] + obstacleClearance + 0.14)
            : spanMode === 'vaultOver'
            ? Math.max(midGroundY + 0.12, obs.max[1] + obstacleClearance + 0.08)
            : round3(midGroundY);
        rawObstacleSpans.push({
          index: obsIdx,
          ...(propId ? { propId } : {}),
          ...(propCapability ? { propCapability } : {}),
          mode: spanMode === 'goAround' ? 'stepOver' : spanMode,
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
  const actionHand: 'right' | 'left' = plan.actionHand ?? 'right';
  const pauseBeforePickUpSec =
    inputMode === 'pinPath' && (plan.endAction === 'pickUp' || plan.endAction === 'throw')
      ? clampNum(plan.pauseBeforePickUpSec ?? 0.2, 0, 3.0)
      : 0;
  const pauseBeforeThrowSec =
    inputMode === 'pinPath' && plan.endAction === 'throw'
      ? clampNum(plan.pauseBeforeThrowSec ?? 0.25, 0, 3.0)
      : 0;
  const savedPickUpOverride = actionOverrides.pickUp;
  const savedThrowOverride = actionOverrides.throwObject;
  const pickUpPhaseSec = savedPickUpOverride
    ? clampNum(savedPickUpOverride.durationSec, 0.45, 4.0)
    : pickupHeight === 'floor'
    ? 1.55
    : 1.15;
  const throwPhaseSec = savedThrowOverride
    ? clampNum(savedThrowOverride.durationSec, 0.45, 3.5)
    : 1.05;
  const effectivePickGrabU = savedPickUpOverride
    ? clampNum(
        savedPickUpOverride.propCarry?.grabTime ??
          (savedPickUpOverride.phaseEntryEnd + savedPickUpOverride.phasePeakEnd) * 0.5,
        0.24,
        0.74
      )
    : PICKUP_GRAB_U;
  const effectiveThrowReleaseU = savedThrowOverride
    ? clampNum(
        savedThrowOverride.propCarry?.releaseTime ?? savedThrowOverride.phasePeakEnd,
        0.24,
        0.84
      )
    : THROW_RELEASE_U;

  // Solve target-pinned parabolic throw ballistics when endAction is 'throw'
  let throwPhysics: ThrowBallisticsResult | null = null;
  let effectiveThrowDistance = throwDistance;
  if (inputMode === 'pinPath' && plan.endAction === 'throw') {
    const releaseOrigin = computeThrowReleaseOrigin(finalRootPos, finalYawDeg, actionHand);
    const targetPt: [number, number, number] = plan.throwTargetPos
      ? [plan.throwTargetPos[0], plan.throwTargetPos[1], plan.throwTargetPos[2]]
      : [
          round3(releaseOrigin[0] + Math.sin(finalYawRad) * throwDistance),
          round3(groundAt(
            releaseOrigin[0] + Math.sin(finalYawRad) * throwDistance,
            releaseOrigin[2] + Math.cos(finalYawRad) * throwDistance
          )),
          round3(releaseOrigin[2] + Math.cos(finalYawRad) * throwDistance),
        ];
    throwPhysics = solveThrowBallistics({
      fromPos: releaseOrigin,
      targetPos: targetPt,
      arcHeightDeg: throwArcHeightDeg,
    });
    if (plan.throwTargetPos) {
      effectiveThrowDistance = clampNum(throwPhysics.horizontalDistMeters, 0.5, 25);
    }
  }

  const endActionExtraSec =
    inputMode === 'quickMove'
      ? endTurnDurationSec > 0
        ? endTurnDurationSec
        : 0.2
      : plan.endAction === 'pickUp'
      ? pauseBeforePickUpSec + pickUpPhaseSec
      : plan.endAction === 'throw'
      ? pauseBeforePickUpSec + pickUpPhaseSec + pauseBeforeThrowSec + throwPhaseSec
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

  const verticalPlan =
    inputMode === 'pinPath' && plan.verticalConnector?.enabled
      ? computeVerticalConnectorPlan(plan.verticalConnector, finalYawDeg)
      : null;

  const baseChainLinks = resolveActionChainLinks({
    plan,
    walkDurationSec,
    pickUpDurationSec: pickUpPhaseSec,
    throwDurationSec: throwPhaseSec,
  });
  const chainLinks: StoryActionChainLink[] = [...baseChainLinks];
  if (verticalPlan) {
    if (chainLinks.length > 0 && verticalPlan.pauseBeforeClimbSec > 0) {
      chainLinks[chainLinks.length - 1] = {
        ...chainLinks[chainLinks.length - 1],
        pauseAfterSec: verticalPlan.pauseBeforeClimbSec,
      };
    }
    const vDef = VERTICAL_CONNECTOR_DEFS[verticalPlan.kind];
    chainLinks.push({
      id: 'link_climb',
      kind: 'climb',
      label: `${vDef.shortLabel} (${verticalPlan.direction === 'up' ? 'Up' : 'Down'})`,
      colorHex: verticalPlan.colorHex,
      durationSec: verticalPlan.climbDurationSec,
      pauseAfterSec: 0,
      targetPoint: verticalPlan.endPoint,
    });
    if (verticalPlan.mantleDurationSec > 0 && verticalPlan.mantleEndPoint) {
      chainLinks.push({
        id: 'link_mantle',
        kind: 'mantle',
        label: 'Mantle onto Top',
        colorHex: '#38BDF8',
        durationSec: verticalPlan.mantleDurationSec,
        pauseAfterSec: 0,
        targetPoint: verticalPlan.mantleEndPoint,
      });
    }
  }

  const totalActionSec =
    walkDurationSec + pivotBackupSec + (verticalPlan ? verticalPlan.totalDurationSec : 0);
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
  // For Pick Up / Throw, walk ends right at walkEndSec so Pick Up begins cleanly at standoff (zero walk overlap!)
  const settleStartSec = isPickOrThrow
    ? walkEndSec
    : Math.max(startSec, settleEndSec - sitBlendLeadSec);

  const walkEndNorm = clampNum(walkEndSec / targetDur, startTimeNorm, 0.96);
  const settleStartNorm = clampNum(settleStartSec / targetDur, startTimeNorm, 0.96);
  const settleEndNorm = clampNum(settleEndSec / targetDur, Math.max(walkEndNorm, settleStartNorm) + 0.02, 0.98);
  const endTurnStartNorm = walkEndNorm;
  const endTurnEndNorm =
    endTurnDurationSec > 0
      ? clampNum((walkEndSec + endTurnDurationSec) / targetDur, endTurnStartNorm + 0.02, 0.98)
      : walkEndNorm;

  // Exact normalized Pick Up & Throw milestones synced between character pose/IK and prop attachment/release
  const pickUpStartSec = walkEndSec + pauseBeforePickUpSec;
  const pickUpEndSec = pickUpStartSec + pickUpPhaseSec;
  const pickUpGrabSec = pickUpStartSec + pickUpPhaseSec * effectivePickGrabU;
  const throwStartSec = pickUpEndSec + pauseBeforeThrowSec;
  const throwEndSec = throwStartSec + throwPhaseSec;
  const throwReleaseSec = throwStartSec + throwPhaseSec * effectiveThrowReleaseU;

  const pickUpStartNorm = isPickOrThrow
    ? round3(clampNum(pickUpStartSec / targetDur, walkEndNorm, 0.92))
    : null;
  const pickUpGrabNorm = isPickOrThrow
    ? round3(clampNum(pickUpGrabSec / targetDur, (pickUpStartNorm ?? walkEndNorm) + 0.012, 0.94))
    : null;
  const pickUpEndNorm = isPickOrThrow
    ? round3(clampNum(pickUpEndSec / targetDur, (pickUpGrabNorm ?? walkEndNorm) + 0.015, 0.96))
    : null;
  const throwStartNorm =
    inputMode === 'pinPath' && plan.endAction === 'throw'
      ? round3(clampNum(throwStartSec / targetDur, pickUpEndNorm ?? walkEndNorm, 0.94))
      : null;
  const throwReleaseNorm =
    inputMode === 'pinPath' && plan.endAction === 'throw'
      ? round3(clampNum(throwReleaseSec / targetDur, (throwStartNorm ?? walkEndNorm) + 0.012, 0.97))
      : null;
  const throwEndNorm =
    inputMode === 'pinPath' && plan.endAction === 'throw'
      ? round3(clampNum(throwEndSec / targetDur, (throwReleaseNorm ?? walkEndNorm) + 0.015, 0.99))
      : null;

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
    const preferredLeadSide = span.propId
      ? plan.obstacleLeadFootOverrides?.[span.propId]
      : undefined;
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
            preferredLeadSide,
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
    pickupApproachYawDeg,
    pickupStandoffMeters,
    pickupTargetWorldPos,
    pickUpStartNorm,
    pickUpGrabNorm,
    pickUpEndNorm,
    throwStartNorm,
    throwReleaseNorm,
    throwEndNorm,
    throwDistance: round3(effectiveThrowDistance),
    throwArcHeightDeg,
    actionHand,
    throwPhysics,
    verticalPlan,
    chainLinks,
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
  obstacleCapabilities?: Record<
    string,
    { capability?: StoryObjectInteractionCapability; capabilityActive?: boolean }
  >;
  sampleGroundY?: (x: number, z: number) => number;
  /** Optional saved Action Designer overrides (defaults to loadStoryActionPresetOverrides()) */
  actionDesignerOverrides?: Partial<Record<StoryActionDesignerId, StoryActionDesignerParams>>;
}): {
  computed: PinPathComputedPlan;
  keyframes: StorySceneKeyframe[];
  motionChain: StoryMotionChainStep[];
  keepFeetPlanted: boolean;
  rotationDeg: [number, number, number];
  position: [number, number, number];
} {
  const { item, plan, startPos, startYawDeg } = params;
  const actionOverrides = params.actionDesignerOverrides ?? loadStoryActionPresetOverrides();
  const effectiveMetrics = params.metrics ?? DEFAULT_CHARACTER_PIN_METRICS;
  const computed = computePinPathPlanPreview({
    ...params,
    actionDesignerOverrides: actionOverrides,
  });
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
    const savedPivotOverride = actionOverrides.pivotTurn;
    const turnPoseFrames = savedPivotOverride
      ? buildTimedPuppetFramesFromActionDesigner({
          action: {
            ...savedPivotOverride,
            turnAngleDeg: activeEndTurnDelta,
          },
          metrics: effectiveMetrics,
          propHeightMeters: 0,
          propDepthMeters: 0.2,
          includeRootOffsetZ: false,
        })
      : buildTurnStepPoseFrames({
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
  } else if (
    computed.inputMode === 'pinPath' &&
    (plan.endAction === 'pickUp' || plan.endAction === 'throw')
  ) {
    // Hold character cleanly planted at pre-prop standoff facing the rock throughout Pick Up,
    // and only pivot toward a custom throw target (if different) after standing back up!
    const pickFaceYaw = unwrapAngleDeg(lastYaw, computed.pickupApproachYawDeg ?? computed.finalYawDeg);
    const holdEndNorm = computed.pickUpEndNorm ?? computed.settleEndNorm;
    if (holdEndNorm > computed.walkEndNorm + 0.004) {
      generatedKfs.push({
        id: `kf_${uid()}`,
        time: round3(holdEndNorm),
        kind: 'transform',
        curvePreset: 'linear',
        position: [...computed.finalRootPos],
        rotationDeg: [0, round1(pickFaceYaw), 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    const throwAimYaw = unwrapAngleDeg(pickFaceYaw, computed.finalYawDeg);
    if (plan.endAction === 'throw' && computed.throwStartNorm && computed.throwEndNorm) {
      // Smooth aim turn during carry-pause / early wind-up if throwing at a custom off-axis target
      const aimDoneNorm = round3(
        Math.min(
          computed.throwReleaseNorm ?? computed.throwEndNorm,
          computed.throwStartNorm + (computed.throwEndNorm - computed.throwStartNorm) * 0.32
        )
      );
      if (aimDoneNorm > holdEndNorm + 0.004) {
        generatedKfs.push({
          id: `kf_${uid()}`,
          time: aimDoneNorm,
          kind: 'transform',
          curvePreset: 'smooth',
          position: [...computed.finalRootPos],
          rotationDeg: [0, round1(throwAimYaw), 0],
          scale: [...item.scale] as [number, number, number],
        });
      }
      generatedKfs.push({
        id: `kf_${uid()}`,
        time: round3(computed.throwEndNorm),
        kind: 'transform',
        curvePreset: 'linear',
        position: [...computed.finalRootPos],
        rotationDeg: [0, round1(throwAimYaw), 0],
        scale: [...item.scale] as [number, number, number],
      });
    } else if (computed.settleEndNorm > holdEndNorm + 0.004) {
      generatedKfs.push({
        id: `kf_${uid()}`,
        time: round3(computed.settleEndNorm),
        kind: 'transform',
        curvePreset: 'linear',
        position: [...computed.finalRootPos],
        rotationDeg: [0, round1(pickFaceYaw), 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    lastYaw = round1(throwAimYaw);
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
      speed: round3(speedOverride ?? computed.locomotionSpeed),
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
      durationNorm: round3(Math.max(0.01, round3(segEnd) - round3(segStart))),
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
          const savedJumpOverride =
            span.mode === 'vaultOver' ? actionOverrides.vaultOver : actionOverrides.jumpOver;
          if (savedJumpOverride) {
            const customArcFrames = buildTimedPuppetFramesFromActionDesigner({
              action: savedJumpOverride,
              metrics: effectiveMetrics,
              propHeightMeters: span.propHeightMeters,
              propDepthMeters: span.propDepthMeters,
              includeRootOffsetZ: false,
              includeRootOffsetY: true,
            });
            for (const cf of customArcFrames) {
              allKfs.push({
                id: `kf_${uid()}`,
                time: round3(sStart + crossingDur * cf.u),
                kind: 'pose',
                curvePreset: cf.curvePreset,
                position: [0, 0, 0],
                rotationDeg: [0, 0, 0],
                scale: [1, 1, 1],
                puppetPose: cf.puppetPose,
              });
            }
          }
          const crossingPose = savedJumpOverride ? undefined : buildObstacleCrossingPose(span.mode);
          nextFullSteps.push({
            id: `chain_${uid()}`,
            presetId: savedJumpOverride ? 'mot_idle' : 'mot_jump',
            label: span.mode === 'vaultOver' ? 'Vault Over Obstacle' : 'Hop Over Obstacle',
            slot: savedJumpOverride ? 'idle' : 'jump',
            bodyMask: 'fullBody',
            speed: 1.05,
            blendIn: 0.12,
            blendOut: 0.16,
            mirror: false,
            loop: Boolean(savedJumpOverride),
            autoTravel: false,
            ...(crossingPose ? { puppetPose: crossingPose } : {}),
            startTime: round3(sStart),
            durationNorm: round3(Math.max(0.01, round3(sEnd) - round3(sStart))),
          });
        } else {
          // Grounded 4-phase Foot-Lock Step-Over: honors saved Action Designer Step Over default if customized
          const plannedLeadSide: 'left' | 'right' = span.approachStrideFit?.leadSide ?? 'left';
          const savedStepOverOverride = actionOverrides.stepOver;
          const stepFrames = savedStepOverOverride
            ? buildTimedPuppetFramesFromActionDesigner({
                action: savedStepOverOverride,
                metrics: effectiveMetrics,
                propHeightMeters: span.propHeightMeters,
                propDepthMeters: span.propDepthMeters,
                leadSideOverride: plannedLeadSide,
                includeRootOffsetZ: false,
              })
            : buildStepOverFootLockFrames({
                propHeightMeters: span.propHeightMeters,
                legLengthMeters: effLegLen,
                liftScale: plan.stepOverLiftScale ?? 1.0,
                leadSide: plannedLeadSide,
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
              stepOverLeadSide: plannedLeadSide,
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
            durationNorm: round3(Math.max(0.01, round3(sEnd) - round3(sStart))),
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
  } else if (
    computed.inputMode === 'pinPath' &&
    (plan.endAction === 'pickUp' || plan.endAction === 'throw')
  ) {
    const isLeft = computed.actionHand === 'left';
    const handKey = isLeft ? 'left' : 'right';
    const effLegLen = clampNum(
      (params.metrics?.legLengthMeters ?? 0.78) * Math.max(0.25, params.metrics?.scaleY ?? 1),
      0.28,
      1.5
    );
    const propGroundY = params.sampleGroundY
      ? Math.max(0, params.sampleGroundY(plan.redTargetPos[0], plan.redTargetPos[2]))
      : 0;
    const propHeightAboveGround = computed.pickupTargetWorldPos
      ? Math.max(0.04, computed.pickupTargetWorldPos[1] - propGroundY)
      : undefined;

    const pickStart = computed.pickUpStartNorm ?? round3(Math.min(0.92, endClipStart));
    const pickGrab = computed.pickUpGrabNorm ?? round3(Math.min(0.94, pickStart + 0.06));
    const pickEnd = computed.pickUpEndNorm ?? round3(Math.min(0.96, pickGrab + 0.06));
    const pickSpanNorm = Math.max(0.025, pickEnd - pickStart);

    // Emit biomechanical 4-phase Pick Up pose keyframes (honoring saved Action Designer Pick Up default if customized)
    const savedPickOverride = actionOverrides.pickUp;
    const effectivePickGrabU = savedPickOverride
      ? clampNum(
          savedPickOverride.propCarry?.grabTime ??
            (savedPickOverride.phaseEntryEnd + savedPickOverride.phasePeakEnd) * 0.5,
          0.24,
          0.74
        )
      : PICKUP_GRAB_U;
    const pickFrames = savedPickOverride
      ? buildTimedPuppetFramesFromActionDesigner({
          action: savedPickOverride,
          metrics: effectiveMetrics,
          propHeightMeters: propHeightAboveGround ?? (computed.pickupHeight === 'floor' ? 0.14 : computed.pickupHeight === 'table' ? 0.72 : computed.pickupHeight === 'overhead' ? 1.65 : 0.92),
          propDepthMeters: params.targetBounds?.size[2] ?? 0.24,
          leadSideOverride: computed.actionHand,
          includeRootOffsetZ: true,
          extraSampleUs: [effectivePickGrabU],
        })
      : buildPickUpPoseFrames({
          pickupHeight: computed.pickupHeight,
          handSide: computed.actionHand,
          legLengthMeters: effLegLen,
          propHeightAboveGround,
        });
    for (const pf of pickFrames) {
      allKfs.push({
        id: `kf_${uid()}`,
        time: round3(pickStart + pickSpanNorm * pf.u),
        kind: 'pose',
        curvePreset: pf.curvePreset,
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        puppetPose: pf.puppetPose,
      });
    }

    const sharedPickActionSettings = {
      pickupHeight: computed.pickupHeight,
      pickupHand: computed.actionHand,
      ...(computed.pickupTargetWorldPos
        ? { pickupTargetWorldPos: computed.pickupTargetWorldPos }
        : {}),
      pickupSpanStartNorm: pickStart,
      pickupSpanEndNorm: pickEnd,
      pickupGrabU: effectivePickGrabU,
    };

    const reachDur = round3(Math.max(0.015, pickGrab - pickStart));
    const standClipEnd = plan.endAction === 'pickUp' ? 1.0 : pickEnd;
    const standDur = round3(Math.max(0.02, standClipEnd - pickGrab));

    // Phase A: Squat / bend down & reach toward prop with OPEN hand
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_idle',
      label: `Reach (${computed.pickupHeight})`,
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.0,
      blendIn: 0.16,
      blendOut: 0.08,
      mirror: false,
      loop: true,
      autoTravel: false,
      actionSettings: sharedPickActionSettings,
      handPoses: { [handKey]: buildGraspHandPose('open') },
      mixControl: { handPoses: { [handKey]: buildGraspHandPose('open') } },
      startTime: pickStart,
      durationNorm: reachDur,
    });

    // Phase B: Close fingers on exact contact & stand back up carrying prop
    nextFullSteps.push({
      id: `chain_${uid()}`,
      presetId: 'mot_idle',
      label: `Pick Up (${computed.pickupHeight})`,
      slot: 'idle',
      bodyMask: 'fullBody',
      speed: 1.0,
      blendIn: 0.08,
      blendOut: 0.16,
      mirror: false,
      loop: true,
      autoTravel: false,
      actionSettings: sharedPickActionSettings,
      handPoses: { [handKey]: buildGraspHandPose('closed') },
      mixControl: { handPoses: { [handKey]: buildGraspHandPose('closed') } },
      startTime: pickGrab,
      durationNorm: standDur,
    });

    if (plan.endAction === 'throw') {
      const throwStart =
        computed.throwStartNorm ?? round3(Math.min(0.94, pickEnd + 0.02));
      const throwRelease =
        computed.throwReleaseNorm ?? round3(Math.min(0.96, throwStart + 0.04));
      const throwEnd =
        computed.throwEndNorm ?? round3(Math.min(0.99, throwRelease + 0.04));
      const throwSpanNorm = Math.max(0.03, throwEnd - throwStart);

      // Emit biomechanical Overhand Throw pose keyframes (honoring saved Action Designer Overhand Throw default if customized!)
      const savedThrowOverride = actionOverrides.throwObject;
      const effectiveThrowRelU = savedThrowOverride
        ? clampNum(
            savedThrowOverride.propCarry?.releaseTime ?? savedThrowOverride.phasePeakEnd,
            0.24,
            0.84
          )
        : THROW_RELEASE_U;
      const throwFrames = savedThrowOverride
        ? buildTimedPuppetFramesFromActionDesigner({
            action: savedThrowOverride,
            metrics: effectiveMetrics,
            propHeightMeters: propHeightAboveGround ?? 0.16,
            propDepthMeters: params.targetBounds?.size[2] ?? 0.18,
            leadSideOverride: computed.actionHand,
            includeRootOffsetZ: true,
            extraSampleUs: [effectiveThrowRelU],
          })
        : buildThrowPoseFrames({
            handSide: computed.actionHand,
            arcHeightDeg: computed.throwArcHeightDeg,
          });
      for (const tf of throwFrames) {
        allKfs.push({
          id: `kf_${uid()}`,
          time: round3(throwStart + throwSpanNorm * tf.u),
          kind: 'pose',
          curvePreset: tf.curvePreset,
          position: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          puppetPose: tf.puppetPose,
        });
      }

      const windUpDur = round3(Math.max(0.015, throwRelease - throwStart));
      const releaseDur = round3(Math.max(0.02, throwEnd - throwRelease));

      // Phase C: Wind-Up coil while keeping fingers tightly closed on the rock
      nextFullSteps.push({
        id: `chain_${uid()}`,
        presetId: 'mot_idle',
        label: 'Wind-Up',
        slot: 'idle',
        bodyMask: 'fullBody',
        speed: 1.0,
        blendIn: 0.12,
        blendOut: 0.06,
        mirror: false,
        loop: true,
        autoTravel: false,
        handPoses: { [handKey]: buildGraspHandPose('closed') },
        mixControl: { handPoses: { [handKey]: buildGraspHandPose('closed') } },
        startTime: throwStart,
        durationNorm: windUpDur,
      });

      // Phase D: Release & follow-through in exact forward throw direction with open release hand
      nextFullSteps.push({
        id: `chain_${uid()}`,
        presetId: 'mot_action',
        label: `Throw (${computed.throwDistance.toFixed(1)}m)`,
        slot: 'idle',
        bodyMask: 'fullBody',
        speed: 1.0,
        blendIn: 0.06,
        blendOut: 0.22,
        mirror: false,
        loop: false,
        autoTravel: false,
        actionSettings: {
          throwDistance: computed.throwDistance,
        },
        handPoses: { [handKey]: buildGraspHandPose('release') },
        mixControl: { handPoses: { [handKey]: buildGraspHandPose('release') } },
        startTime: throwRelease,
        durationNorm: releaseDur,
      });
    }

    allKfs.sort((a, b) => a.time - b.time);
  } else if (computed.verticalPlan) {
    // Phase 3: Walk -> (optional pause) -> 2-point Vertical Climb -> (optional Mantle onto roof/ledge)
    const vp = computed.verticalPlan;
    const climbPauseNorm = vp.pauseBeforeClimbSec / targetDur;
    const climbStartNorm = clampNum(computed.walkEndNorm + climbPauseNorm, 0, 0.94);
    const climbDurNorm = clampNum(vp.climbDurationSec / targetDur, 0.04, 0.65);
    const climbEndNorm = clampNum(climbStartNorm + climbDurNorm, climbStartNorm + 0.03, 0.96);
    const mantleDurNorm =
      vp.mantleDurationSec > 0 ? clampNum(vp.mantleDurationSec / targetDur, 0.03, 0.25) : 0;
    const mantleEndNorm = clampNum(climbEndNorm + mantleDurNorm, climbEndNorm, 0.985);

    // Append climb transform keyframes (smooth linear progression from startPoint -> endPoint)
    const climbSamples = Math.max(4, Math.min(12, vp.stepCount));
    const climbYaw = round1(unwrapAngleDeg(lastYaw, vp.facingYawDeg));
    for (let i = 0; i <= climbSamples; i++) {
      const u = i / climbSamples;
      const tNorm = round3(climbStartNorm + (climbEndNorm - climbStartNorm) * u);
      if (allKfs.length > 0 && tNorm <= allKfs[allKfs.length - 1].time + 0.002) continue;
      allKfs.push({
        id: `kf_${uid()}`,
        time: tNorm,
        kind: 'transform',
        curvePreset: 'linear',
        position: [
          round3(vp.startPoint[0] + (vp.endPoint[0] - vp.startPoint[0]) * u),
          round3(vp.startPoint[1] + (vp.endPoint[1] - vp.startPoint[1]) * u),
          round3(vp.startPoint[2] + (vp.endPoint[2] - vp.startPoint[2]) * u),
        ],
        rotationDeg: [0, climbYaw, 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    if (vp.mantleEndPoint && mantleDurNorm > 0.01) {
      allKfs.push({
        id: `kf_${uid()}`,
        time: round3(mantleEndNorm),
        kind: 'transform',
        curvePreset: 'smooth',
        position: [...vp.mantleEndPoint],
        rotationDeg: [0, climbYaw, 0],
        scale: [...item.scale] as [number, number, number],
      });
    }
    allKfs.sort((a, b) => a.time - b.time);

    // Emit alternating left/right procedural climb clips
    const cycleCount = clampNum(vp.stepCount, 2, 10);
    const stepNormDur = (climbEndNorm - climbStartNorm) / cycleCount;
    const vDef = VERTICAL_CONNECTOR_DEFS[vp.kind];
    for (let s = 0; s < cycleCount; s++) {
      const side = s % 2 === 0 ? 'left' : 'right';
      nextFullSteps.push({
        id: `chain_${uid()}`,
        presetId: 'mot_action',
        label: `${vDef.shortLabel} (${vp.direction === 'up' ? 'Up' : 'Down'})`,
        slot: 'idle',
        bodyMask: 'fullBody',
        speed: 1.0,
        blendIn: 0.14,
        blendOut: 0.14,
        mirror: false,
        loop: false,
        puppetPose: buildVerticalClimbPose(vp.kind, side),
        startTime: round3(climbStartNorm + s * stepNormDur),
        durationNorm: round3(Math.max(0.02, stepNormDur)),
      });
    }
    if (vp.mantleEndPoint && mantleDurNorm > 0.01) {
      nextFullSteps.push({
        id: `chain_${uid()}`,
        presetId: 'mot_action',
        label: 'Mantle onto Top',
        slot: 'idle',
        bodyMask: 'fullBody',
        speed: 1.0,
        blendIn: 0.16,
        blendOut: 0.2,
        mirror: false,
        loop: false,
        puppetPose: buildMantlePose(),
        startTime: round3(climbEndNorm),
        durationNorm: round3(mantleDurNorm),
      });
    }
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
    keepFeetPlanted:
      computed.verticalPlan
        ? false
        : computed.inputMode === 'pinPath' && plan.endAction === 'sit'
        ? computed.finalRootPos[1] >= 0
        : true,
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

import type {
  StoryPinObstacleActionMode,
  StoryPropPickupHeight,
  StoryPuppetJointPose,
  StoryPuppetPartId,
} from '../../types/maker';

export interface ObstacleClearanceBounds {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  size: [number, number, number];
  localSize?: [number, number, number];
}

export interface ObstacleClearanceAssessment {
  propId?: string;
  propHeightMeters: number;
  propDepthMeters: number;
  characterLegLengthMeters: number;
  maxClearableHeightMeters: number;
  maxClearableDepthMeters: number;
  status: 'clearable' | 'tight' | 'tooTall' | 'tooWide';
  recommendedMode: StoryPinObstacleActionMode;
  summary: string;
}

export interface TimedPuppetPoseFrame {
  /** Normalized progress within the motion span (0..1) */
  u: number;
  curvePreset: 'linear' | 'smooth';
  puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
}

function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function round3(val: number): number {
  return Number(val.toFixed(3));
}

function j(
  rxDeg = 0,
  ryDeg = 0,
  rzDeg = 0,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0
): StoryPuppetJointPose {
  return {
    rxDeg: round1(rxDeg),
    ryDeg: round1(ryDeg),
    rzDeg: round1(rzDeg),
    offsetX: round3(offsetX),
    offsetY: round3(offsetY),
    offsetZ: round3(offsetZ),
  };
}

export const NEUTRAL_STEP_PUPPET_POSE: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
  hips: j(0, 0, 0, 0, 0, 0),
  torso: j(0, 0, 0, 0, 0, 0),
  head: j(0, 0, 0, 0, 0, 0),
  leftArm: j(0, 0, 0, 0, 0, 0),
  rightArm: j(0, 0, 0, 0, 0, 0),
  leftLowerArm: j(0, 0, 0, 0, 0, 0),
  rightLowerArm: j(0, 0, 0, 0, 0, 0),
  leftLeg: j(0, 0, 0, 0, 0, 0),
  leftLowerLeg: j(0, 0, 0, 0, 0, 0),
  leftFoot: j(0, 0, 0, 0, 0, 0),
  rightLeg: j(0, 0, 0, 0, 0, 0),
  rightLowerLeg: j(0, 0, 0, 0, 0, 0),
  rightFoot: j(0, 0, 0, 0, 0, 0),
};

/**
 * Shared recognition rules for grounded step-over vs aerial hop/vault-over beats.
 * Exported here so Script Checker, Storyboarder (AI + heuristic), and Compiler stay in sync.
 */
export const STEP_OVER_AERIAL_RE =
  /\b(?:vault(?:s|ed|ing)?|hurdl(?:e|es|ed|ing)|(?:hop(?:s|ped|ping)?|jump(?:s|ed|ing)?|leap(?:s|ed|ing)?)\s+(?:(?:right|straight|high|up)\s+)?(?:over|across))\b/i;

export const STEP_OVER_GROUNDED_RE =
  /\b(?:step(?:s|ped|ping)?[- ]over|(?:step(?:s|ped|ping)?|climb(?:s|ed|ing)?|walk(?:s|ed|ing)?|stride(?:s|d|ing)?|strode|march(?:es|ed|ing)?|cross(?:es|ed|ing)?)\s+(?:(?:right|straight|carefully|slowly|quickly|gently|cleanly|high|up|on|just|easily)\s+(?:and\s+)?){0,3}(?:over|across)|(?:go|goes|going|went|pass(?:es|ed|ing)?|get(?:s|ting)?|got)\s+(?:(?:right|straight|up|on)\s+(?:and\s+)?){0,2}over\s+(?:it|the|a|an|this|that|log|rock|wall|fence|bench|chair|curb|barrier|branch|stump|obstacle|crate|box|rail|bump|gap))\b/i;

export const STEP_OVER_ANY_RE = new RegExp(
  `${STEP_OVER_GROUNDED_RE.source}|${STEP_OVER_AERIAL_RE.source}`,
  'i'
);

/**
 * Measures an obstacle prop's actual vertical height above ground and crossing thickness
 * against the character's measured leg length to tell whether a grounded step-over
 * will comfortably clear or needs a hop/vault/detour.
 */
export function assessObstacleClearance(params: {
  bounds: ObstacleClearanceBounds;
  groundY?: number;
  crossingDirXZ?: [number, number];
  legLengthMeters: number;
  stepOverLiftScale?: number;
  propId?: string;
}): ObstacleClearanceAssessment {
  const {
    bounds,
    groundY = bounds.min[1],
    crossingDirXZ = [0, 1],
    legLengthMeters,
    stepOverLiftScale = 1.0,
    propId,
  } = params;

  const dirLen = Math.hypot(crossingDirXZ[0], crossingDirXZ[1]);
  const dx = dirLen > 1e-4 ? crossingDirXZ[0] / dirLen : 0;
  const dz = dirLen > 1e-4 ? crossingDirXZ[1] / dirLen : 1;

  const propHeightMeters = round3(Math.max(0.03, bounds.max[1] - groundY));
  const rawProj = Math.abs(dx) * bounds.size[0] + Math.abs(dz) * bounds.size[2];
  const minLocalSide = bounds.localSize
    ? Math.min(bounds.localSize[0], bounds.localSize[2])
    : Math.min(bounds.size[0], bounds.size[2]);
  const propDepthMeters = round3(
    clampNum(
      bounds.localSize ? Math.max(minLocalSide, rawProj * 0.72) : rawProj,
      0.12,
      3.5
    )
  );

  const effLeg = clampNum(legLengthMeters, 0.28, 1.5);
  const liftBonus = clampNum(stepOverLiftScale, 0.65, 1.45);
  // A natural high-knee step clears ~62% of leg length cleanly; extreme lifts reach ~72%
  const maxClearableHeightMeters = round3(effLeg * (0.58 + (liftBonus - 1) * 0.22));
  const maxClearableDepthMeters = round3(effLeg * 1.15);

  const heightRatio = propHeightMeters / Math.max(0.1, maxClearableHeightMeters);
  const depthRatio = propDepthMeters / Math.max(0.15, maxClearableDepthMeters);

  if (heightRatio > 1.08) {
    return {
      propId,
      propHeightMeters,
      propDepthMeters,
      characterLegLengthMeters: round3(effLeg),
      maxClearableHeightMeters,
      maxClearableDepthMeters,
      status: 'tooTall',
      recommendedMode: heightRatio > 1.45 ? 'goAround' : 'hopOver',
      summary: `Too tall (${propHeightMeters.toFixed(2)}m vs ~${maxClearableHeightMeters.toFixed(2)}m step reach) — recommend ${heightRatio > 1.45 ? 'Go Around' : 'Hop Over'}`,
    };
  }
  if (depthRatio > 1.08) {
    return {
      propId,
      propHeightMeters,
      propDepthMeters,
      characterLegLengthMeters: round3(effLeg),
      maxClearableHeightMeters,
      maxClearableDepthMeters,
      status: 'tooWide',
      recommendedMode: depthRatio > 1.5 ? 'goAround' : 'vaultOver',
      summary: `Too thick (${propDepthMeters.toFixed(2)}m vs ~${maxClearableDepthMeters.toFixed(2)}m stride) — recommend ${depthRatio > 1.5 ? 'Go Around' : 'Vault'}`,
    };
  }
  if (heightRatio > 0.78 || depthRatio > 0.82) {
    return {
      propId,
      propHeightMeters,
      propDepthMeters,
      characterLegLengthMeters: round3(effLeg),
      maxClearableHeightMeters,
      maxClearableDepthMeters,
      status: 'tight',
      recommendedMode: 'stepOver',
      summary: `Tight step (${propHeightMeters.toFixed(2)}m H × ${propDepthMeters.toFixed(2)}m D) — high-knee step + toe clear active`,
    };
  }
  return {
    propId,
    propHeightMeters,
    propDepthMeters,
    characterLegLengthMeters: round3(effLeg),
    maxClearableHeightMeters,
    maxClearableDepthMeters,
    status: 'clearable',
    recommendedMode: 'stepOver',
    summary: `Clearable (${propHeightMeters.toFixed(2)}m H × ${propDepthMeters.toFixed(2)}m D within ${maxClearableHeightMeters.toFixed(2)}m step reach)`,
  };
}

/**
 * Monotonic XZ root-progress easing curve for a 4-phase grounded step-over crossing (`u: 0..1`).
 * Holds root weight closer to the locked rear foot while the lead leg climbs over the near edge
 * (u 0..0.34), strides firmly onto the planted far foot (u 0.34..0.68), and clears the rear leg (0.68..1).
 */
export function easeStepOverCrossingProgress(u: number): number {
  const t = clampNum(u, 0, 1);
  // Piecewise smooth monotonic anchors aligned with tight 2-bone IK step-over:
  // u=0.00 -> 0.00 (right behind near bark), u=0.22 -> 0.14 (lead climbs beside bark),
  // u=0.54 -> 0.50 (pelvis directly over log crest at lead touchdown — zero rear-foot drag!),
  // u=0.68 -> 0.70 (rear snaps up behind near face as weight shifts to far foot),
  // u=0.86 -> 0.90 (rear sweeps cleanly above crest), u=1.00 -> 1.00
  const knots: [number, number][] = [
    [0.0, 0.0],
    [0.22, 0.14],
    [0.54, 0.5],
    [0.68, 0.7],
    [0.86, 0.9],
    [1.0, 1.0],
  ];
  for (let i = 0; i < knots.length - 1; i++) {
    const [u0, p0] = knots[i];
    const [u1, p1] = knots[i + 1];
    if (t <= u1) {
      const local = clampNum((t - u0) / Math.max(1e-5, u1 - u0), 0, 1);
      const s = local * local * (3 - 2 * local);
      // Mix linear with smoothstep to keep progression continuous without stalling dead
      const eased = local * 0.6 + s * 0.4;
      return p0 + (p1 - p0) * eased;
    }
  }
  return 1.0;
}

/**
 * 4-Phase Biomechanical Step-Over Sequence (always grounded — zero mid-air root/hip levitation):
 * 1) Rear foot plants & anchors solidly behind the near edge while shifting weight onto it
 * 2) Lead thigh & knee climb cleanly past prop height with ankle pitching toes upward to clear crest
 * 3) Lead foot touches down flat on far side & takes weight -> unlocking the rear foot
 * 4) Rear knee folds sharply upward/backward and toes point back to sweep cleanly over top
 */
export function buildStepOverFootLockFrames(params: {
  propHeightMeters: number;
  legLengthMeters: number;
  liftScale?: number;
  leadSide?: 'left' | 'right';
}): TimedPuppetPoseFrame[] {
  const {
    propHeightMeters,
    legLengthMeters,
    liftScale = 1.0,
    leadSide = 'left',
  } = params;

  const effLeg = clampNum(legLengthMeters, 0.28, 1.5);
  const scale = clampNum(liftScale, 0.6, 1.5);
  const heightRatio = clampNum((propHeightMeters / effLeg) * scale, 0.24, 1.15);

  const leadThighClimb = -clampNum(34 + heightRatio * 44, 32, 82);
  const leadKneeClimb = clampNum(56 + heightRatio * 48, 52, 106);
  const leadToeUpDeg = -clampNum(12 + heightRatio * 14, 10, 26);

  const trailPullThigh = -clampNum(22 + heightRatio * 24, 20, 50);
  const trailPullKnee = clampNum(64 + heightRatio * 40, 60, 108);
  const trailToeClearDeg = clampNum(14 + heightRatio * 10, 12, 26);

  // Grounded hip drop stays <= 0 (never lifts pelvis into mid-air!).
  // Slight loading dip keeps the stance leg planted with natural knee softness.
  const climbHipDrop = -clampNum(0.02 + Math.max(0, heightRatio - 0.5) * 0.012, 0.02, 0.028);
  const plantHipDrop = -0.028;
  const pullHipDrop = -clampNum(0.018 + Math.max(0, heightRatio - 0.5) * 0.008, 0.018, 0.024);

  const leadIsLeft = leadSide === 'left';
  const shiftTowardTrailX = leadIsLeft ? -0.026 : 0.026;
  const shiftTowardLeadX = leadIsLeft ? 0.026 : -0.026;

  const mapLegs = (
    leadLeg: StoryPuppetJointPose,
    leadLower: StoryPuppetJointPose,
    leadFoot: StoryPuppetJointPose,
    trailLeg: StoryPuppetJointPose,
    trailLower: StoryPuppetJointPose,
    trailFoot: StoryPuppetJointPose
  ): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> => ({
    leftLeg: leadIsLeft ? leadLeg : trailLeg,
    leftLowerLeg: leadIsLeft ? leadLower : trailLower,
    leftFoot: leadIsLeft ? leadFoot : trailFoot,
    rightLeg: !leadIsLeft ? leadLeg : trailLeg,
    rightLowerLeg: !leadIsLeft ? leadLower : trailLower,
    rightFoot: !leadIsLeft ? leadFoot : trailFoot,
  });

  return [
    // Phase 0: Near edge approach — begin transferring weight onto anchored back foot
    {
      u: 0,
      curvePreset: 'smooth',
      puppetPose: {
        ...NEUTRAL_STEP_PUPPET_POSE,
        hips: j(2, 0, leadIsLeft ? 1.5 : -1.5, shiftTowardTrailX * 0.45, -0.018, 0),
        torso: j(3, 0, 0),
        ...mapLegs(
          j(-12, 0, 0),
          j(24, 0, 0),
          j(-4, 0, 0),
          j(6, 0, 0),
          j(8, 0, 0),
          j(-10, 0, 0)
        ),
      },
    },
    // Phase 2: Lead leg climbs high with toes tilted UP over top edge while rear foot stays locked flat behind
    {
      u: 0.34,
      curvePreset: 'smooth',
      puppetPose: {
        hips: j(4, leadIsLeft ? -4 : 4, leadIsLeft ? 2.0 : -2.0, shiftTowardTrailX, climbHipDrop, 0.012),
        torso: j(8, leadIsLeft ? 4 : -4, 0),
        head: j(-4, 0, 0),
        leftArm: j(leadIsLeft ? 14 : -18, 0, 0),
        rightArm: j(leadIsLeft ? -18 : 14, 0, 0),
        leftLowerArm: j(-22, 0, 0),
        rightLowerArm: j(-22, 0, 0),
        ...mapLegs(
          j(leadThighClimb, 0, leadIsLeft ? 3 : -3),
          j(leadKneeClimb, 0, 0),
          j(leadToeUpDeg, 0, 0),
          j(10, 0, 0),
          j(8, 0, 0),
          j(-14, 0, 0)
        ),
      },
    },
    // Phase 2.5: Lead shin unfolds forward over far edge toward landing spot (rear foot still anchored, heel rolling to push off)
    {
      u: 0.54,
      curvePreset: 'linear',
      puppetPose: {
        hips: j(3, 0, 0, 0, -0.022, 0.02),
        torso: j(6, 0, 0),
        head: j(-3, 0, 0),
        leftArm: j(leadIsLeft ? 8 : -10, 0, 0),
        rightArm: j(leadIsLeft ? -10 : 8, 0, 0),
        leftLowerArm: j(-16, 0, 0),
        rightLowerArm: j(-16, 0, 0),
        ...mapLegs(
          j(leadThighClimb * 0.62, 0, 0),
          j(leadKneeClimb * 0.3, 0, 0),
          j(-10, 0, 0),
          j(14, 0, 0),
          j(12, 0, 0),
          j(12, 0, 0)
        ),
      },
    },
    // Phase 3: Lead foot plants flat on far side & absorbs weight -> triggers rear foot release
    {
      u: 0.68,
      curvePreset: 'smooth',
      puppetPose: {
        hips: j(2, leadIsLeft ? 3 : -3, leadIsLeft ? -2 : 2, shiftTowardLeadX, plantHipDrop, 0.01),
        torso: j(5, leadIsLeft ? -3 : 3, 0),
        head: j(-2, 0, 0),
        leftArm: j(leadIsLeft ? -10 : 10, 0, 0),
        rightArm: j(leadIsLeft ? 10 : -10, 0, 0),
        leftLowerArm: j(-16, 0, 0),
        rightLowerArm: j(-16, 0, 0),
        ...mapLegs(
          j(-10, 0, 0),
          j(14, 0, 0),
          j(-2, 0, 0),
          j(10, 0, 0),
          j(44, 0, 0),
          j(16, 0, 0)
        ),
      },
    },
    // Phase 4: Rear foot bends tightly backward & pulls cleanly over top while lead foot stays planted flat
    {
      u: 0.84,
      curvePreset: 'smooth',
      puppetPose: {
        hips: j(3, 0, leadIsLeft ? -2 : 2, shiftTowardLeadX * 0.85, pullHipDrop, 0),
        torso: j(5, 0, 0),
        head: j(-2, 0, 0),
        leftArm: j(leadIsLeft ? -14 : 12, 0, 0),
        rightArm: j(leadIsLeft ? 12 : -14, 0, 0),
        leftLowerArm: j(-18, 0, 0),
        rightLowerArm: j(-18, 0, 0),
        ...mapLegs(
          j(4, 0, 0),
          j(8, 0, 0),
          j(-10, 0, 0),
          j(trailPullThigh, 0, 0),
          j(trailPullKnee, 0, 0),
          j(trailToeClearDeg, 0, 0)
        ),
      },
    },
    // Phase 5: Both feet clear & settle cleanly back into walking cadence
    {
      u: 1,
      curvePreset: 'smooth',
      puppetPose: NEUTRAL_STEP_PUPPET_POSE,
    },
  ];
}

/**
 * Computes auto-scaled turn step lift when user doesn't specify a manual height:
 * Fast quick turns stay subtle/low (~0.45-0.65x), slow deliberate turns lift higher (~1.1-1.35x).
 */
export function resolveEffectiveTurnStepHeight(params: {
  absDeg: number;
  durationSec: number;
  manualTurnStepHeight?: number;
  autoScale?: boolean;
}): number {
  const { absDeg, durationSec, manualTurnStepHeight, autoScale = true } = params;
  if (!autoScale && typeof manualTurnStepHeight === 'number') {
    return clampNum(manualTurnStepHeight, 0.2, 1.6);
  }
  const degPerSec = absDeg / Math.max(0.25, durationSec);
  // Reference natural speed ~85 deg/s -> 1.0x; 160 deg/s -> ~0.52x; 45 deg/s -> ~1.28x
  const speedFactor = clampNum(1.0 + (85 - degPerSec) / 145, 0.42, 1.35);
  if (typeof manualTurnStepHeight === 'number') {
    return clampNum(manualTurnStepHeight * (autoScale ? clampNum(speedFactor * 0.35 + 0.65, 0.6, 1.25) : 1), 0.2, 1.6);
  }
  return speedFactor;
}

/**
 * C1-continuous cosine-tapered S-curve yaw sampler (unbroken smooth middle glide, zero 45° jerks).
 */
export function sampleSmoothTurnYawCurve(
  startYawDeg: number,
  deltaDeg: number,
  sampleCount?: number
): { u: number; yawDeg: number; curvePreset: 'linear' | 'smooth' }[] {
  const absDeg = Math.abs(deltaDeg);
  const count = sampleCount ?? clampNum(Math.ceil(absDeg / 18), 8, 28);
  const easeTurnSCurve = (u: number): number => {
    const t = clampNum(u, 0, 1);
    const r = 0.18;
    if (t <= r) {
      return (0.5 * t - (r / (2 * Math.PI)) * Math.sin((Math.PI * t) / r)) / (1 - r);
    }
    if (t <= 1 - r) {
      return (0.5 * r + (t - r)) / (1 - r);
    }
    const tail = 1 - t;
    return 1 - (0.5 * tail - (r / (2 * Math.PI)) * Math.sin((Math.PI * tail) / r)) / (1 - r);
  };

  const out: { u: number; yawDeg: number; curvePreset: 'linear' | 'smooth' }[] = [];
  for (let k = 0; k <= count; k++) {
    const u = k / count;
    out.push({
      u,
      yawDeg: round1(startYawDeg + deltaDeg * easeTurnSCurve(u)),
      curvePreset: k < count ? 'linear' : 'smooth',
    });
  }
  return out;
}

/**
 * Generates connected alternating human footstep pose keyframes for any in-place turn,
 * scaled by `turnStepHeight` (`0.2..1.6`) so fast turns stay tight and slow turns step higher.
 */
export function buildTurnStepPoseFrames(params: {
  deltaDeg: number;
  durationSec: number;
  turnStepHeight?: number;
  autoScale?: boolean;
}): TimedPuppetPoseFrame[] {
  const { deltaDeg, durationSec, turnStepHeight, autoScale = true } = params;
  const absDeg = Math.abs(deltaDeg);
  const sign = deltaDeg >= 0 ? 1 : -1;
  const halfStepCount = clampNum(
    Math.max(2, Math.round(absDeg / 45), Math.round(durationSec / 0.5)),
    2,
    10
  );
  const baseAngleScale = clampNum(absDeg / 90, 0.72, 1.05);
  const liftScale = resolveEffectiveTurnStepHeight({
    absDeg,
    durationSec,
    manualTurnStepHeight: turnStepHeight,
    autoScale,
  });

  const computeTurnLeadEnvelope = (u: number): number => {
    const leadIn = clampNum(u / 0.16, 0, 1);
    const leadOut = clampNum((1 - u) / 0.16, 0, 1);
    const sIn = leadIn * leadIn * (3 - 2 * leadIn);
    const sOut = leadOut * leadOut * (3 - 2 * leadOut);
    return Math.min(sIn, sOut);
  };

  const frames: TimedPuppetPoseFrame[] = [
    {
      u: 0,
      curvePreset: 'smooth',
      puppetPose: NEUTRAL_STEP_PUPPET_POSE,
    },
  ];

  for (let s = 0; s < halfStepCount; s++) {
    const isLeftStep = s % 2 === 0 ? sign >= 0 : sign < 0;
    const edgeTaper = s === 0 ? 0.88 : s === halfStepCount - 1 ? 0.84 : 1.0;
    const stepAmp = clampNum(baseAngleScale * edgeTaper, 0.62, 1.08);
    const legLiftAmp = clampNum(stepAmp * liftScale, 0.18, 1.55);
    const bodyAmp = clampNum(stepAmp * clampNum(liftScale * 0.45 + 0.55, 0.5, 1.2), 0.45, 1.25);
    const isLeadTurnFoot = isLeftStep ? sign >= 0 : sign < 0;

    const uPeak = (s + 0.48) / halfStepCount;
    const leadPeak = computeTurnLeadEnvelope(uPeak);
    const stanceXShift = isLeftStep ? -0.022 : 0.022;
    const hipRollSign = isLeftStep ? 2.2 : -2.2;

    const activeLeg = j(
      -28 * legLiftAmp,
      (isLeadTurnFoot ? 11 : -6) * sign * bodyAmp,
      (isLeftStep ? 4 : -4) * bodyAmp
    );
    const activeLower = j(58 * legLiftAmp);
    const activeFoot = j(-8 * legLiftAmp);
    const stanceLeg = j(3 * bodyAmp);
    const stanceLower = j(10 * clampNum(legLiftAmp, 0.5, 1.25));
    const stanceFoot = j(2 * bodyAmp);

    frames.push({
      u: uPeak,
      curvePreset: 'smooth',
      puppetPose: {
        hips: j(
          2,
          7 * sign * leadPeak,
          hipRollSign * bodyAmp,
          stanceXShift * bodyAmp,
          -0.011 * clampNum(liftScale, 0.45, 1.25),
          0
        ),
        torso: j(2.5, 11 * sign * leadPeak, -hipRollSign * 0.65 * bodyAmp),
        head: j(-1, 13 * sign * leadPeak, 0),
        leftArm: j((isLeftStep ? 8 : -11) * bodyAmp),
        rightArm: j((isLeftStep ? -11 : 8) * bodyAmp),
        leftLowerArm: j(-14 * bodyAmp),
        rightLowerArm: j(-14 * bodyAmp),
        leftLeg: isLeftStep ? activeLeg : stanceLeg,
        leftLowerLeg: isLeftStep ? activeLower : stanceLower,
        leftFoot: isLeftStep ? activeFoot : stanceFoot,
        rightLeg: !isLeftStep ? activeLeg : stanceLeg,
        rightLowerLeg: !isLeftStep ? activeLower : stanceLower,
        rightFoot: !isLeftStep ? activeFoot : stanceFoot,
      },
    });

    if (s < halfStepCount - 1) {
      const uPass = (s + 1) / halfStepCount;
      const leadPass = computeTurnLeadEnvelope(uPass);
      frames.push({
        u: uPass,
        curvePreset: 'linear',
        puppetPose: {
          hips: j(
            2,
            6 * sign * leadPass,
            0,
            0,
            -0.022 * clampNum(liftScale, 0.45, 1.25),
            0
          ),
          torso: j(2.5, 10 * sign * leadPass, 0),
          head: j(-1, 12 * sign * leadPass, 0),
          leftArm: j(-1),
          rightArm: j(-1),
          leftLowerArm: j(-12 * bodyAmp),
          rightLowerArm: j(-12 * bodyAmp),
          leftLeg: j(-3, 3 * sign, 0),
          leftLowerLeg: j(11 * clampNum(legLiftAmp, 0.55, 1.2)),
          leftFoot: j(1),
          rightLeg: j(-3, -3 * sign, 0),
          rightLowerLeg: j(11 * clampNum(legLiftAmp, 0.55, 1.2)),
          rightFoot: j(1),
        },
      });
    }
  }

  frames.push({
    u: 1,
    curvePreset: 'smooth',
    puppetPose: NEUTRAL_STEP_PUPPET_POSE,
  });

  return frames;
}

/** Normalized progress within a Pick Up span where fingers close onto the prop */
export const PICKUP_GRAB_U = 0.48;
/** Normalized progress within a Throw span where the prop is released from the hand */
export const THROW_RELEASE_U = 0.54;

/**
 * Generates biomechanical 4-phase Pick Up pose keyframes:
 *  Phase 1 (u=0.00): Upright standing at pre-prop standoff
 *  Phase 2 (u=0.00->0.38): Height-accurate squat / bend down & reach toward prop
 *  Phase 3 (u=0.38->0.56): Contact & grasp closure at u=PICKUP_GRAB_U (0.48)
 *  Phase 4 (u=0.56->1.00): Smooth stand back up carrying the prop at ready height
 */
export function buildPickUpPoseFrames(params: {
  pickupHeight: StoryPropPickupHeight;
  handSide: 'left' | 'right';
  legLengthMeters?: number;
  /** Optional prop height above ground in meters for fine-tuning squat depth */
  propHeightAboveGround?: number;
}): TimedPuppetPoseFrame[] {
  const {
    pickupHeight,
    handSide,
    legLengthMeters = 0.78,
    propHeightAboveGround,
  } = params;
  const isLeft = handSide === 'left';
  const sideSign = isLeft ? -1 : 1;
  const legScale = clampNum(legLengthMeters / 0.78, 0.72, 1.32);

  const reachArm: StoryPuppetPartId = isLeft ? 'leftArm' : 'rightArm';
  const reachForeArm: StoryPuppetPartId = isLeft ? 'leftLowerArm' : 'rightLowerArm';
  const offArm: StoryPuppetPartId = isLeft ? 'rightArm' : 'leftArm';
  const offForeArm: StoryPuppetPartId = isLeft ? 'rightLowerArm' : 'leftLowerArm';
  const leadLeg: StoryPuppetPartId = isLeft ? 'leftLeg' : 'rightLeg';
  const leadLower: StoryPuppetPartId = isLeft ? 'leftLowerLeg' : 'rightLowerLeg';
  const leadFoot: StoryPuppetPartId = isLeft ? 'leftFoot' : 'rightFoot';
  const trailLeg: StoryPuppetPartId = isLeft ? 'rightLeg' : 'leftLeg';
  const trailLower: StoryPuppetPartId = isLeft ? 'rightLowerLeg' : 'leftLowerLeg';
  const trailFoot: StoryPuppetPartId = isLeft ? 'rightFoot' : 'leftFoot';

  // Compute squat/bend depth tuned to prop height above ground
  let hipDrop = 0;
  let hipPitch = 0;
  let torsoPitch = 12;
  let torsoTwist = 10 * sideSign;
  let headPitch = 10;
  let leadLegRx = -6;
  let leadKneeRx = 12;
  let trailLegRx = -4;
  let trailKneeRx = 10;
  let reachArmRx = -48;
  let reachArmRz = 4 * sideSign;
  let reachElbowRx = -30;
  let offArmRx = 10;
  let offArmRz = 10 * sideSign;

  if (pickupHeight === 'floor') {
    // Low rock/ground prop: athletic deep squat/half-lunge so hand genuinely reaches ground level
    const targetH = clampNum(propHeightAboveGround ?? 0.14, 0.04, 0.48);
    const depthScale = clampNum(1.06 - targetH * 0.45, 0.72, 1.05);
    hipDrop = -0.36 * legScale * depthScale;
    hipPitch = 16 * depthScale;
    torsoPitch = 46 * depthScale;
    torsoTwist = 14 * sideSign;
    headPitch = 18;
    leadLegRx = -66 * depthScale;
    leadKneeRx = 98 * depthScale;
    trailLegRx = -54 * depthScale;
    trailKneeRx = 86 * depthScale;
    reachArmRx = -56;
    reachArmRz = 4 * sideSign;
    reachElbowRx = -14;
    offArmRx = 22;
    offArmRz = 16 * sideSign;
  } else if (pickupHeight === 'table') {
    hipDrop = -0.06 * legScale;
    hipPitch = 5;
    torsoPitch = 20;
    torsoTwist = 12 * sideSign;
    headPitch = 12;
    leadLegRx = -18;
    leadKneeRx = 30;
    trailLegRx = -14;
    trailKneeRx = 24;
    reachArmRx = -56;
    reachArmRz = 4 * sideSign;
    reachElbowRx = -22;
    offArmRx = 10;
    offArmRz = 10 * sideSign;
  } else if (pickupHeight === 'overhead') {
    hipDrop = 0.015 * legScale;
    hipPitch = -3;
    torsoPitch = -10;
    torsoTwist = 8 * sideSign;
    headPitch = -18;
    leadLegRx = 4;
    leadKneeRx = 4;
    trailLegRx = 4;
    trailKneeRx = 4;
    reachArmRx = -144;
    reachArmRz = -8 * sideSign;
    reachElbowRx = -16;
    offArmRx = 6;
    offArmRz = 8 * sideSign;
  }

  const makeAtScale = (
    k: number,
    extraReachArmRx = 0,
    extraElbowRx = 0
  ): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> => ({
    hips: j(hipPitch * k, 6 * sideSign * k, -3 * sideSign * k, 0, hipDrop * k, 0.03 * k),
    torso: j(torsoPitch * k, torsoTwist * k, 3 * sideSign * k),
    head: j(headPitch * k, -10 * sideSign * k, 0),
    [reachArm]: j(reachArmRx * k + extraReachArmRx, 4 * sideSign * k, reachArmRz * k),
    [reachForeArm]: j(reachElbowRx * k + extraElbowRx, 0, 0),
    [offArm]: j(offArmRx * k, 0, offArmRz * k),
    [offForeArm]: j(-22 * k, 0, 0),
    [leadLeg]: j(leadLegRx * k, 0, 0),
    [leadLower]: j(leadKneeRx * k, 0, 0),
    [leadFoot]: j(-(leadKneeRx + leadLegRx) * 0.55 * k, 0, 0),
    [trailLeg]: j(trailLegRx * k, 0, 0),
    [trailLower]: j(trailKneeRx * k, 0, 0),
    [trailFoot]: j(-(trailKneeRx + trailLegRx) * 0.55 * k, 0, 0),
  });

  // Natural upright carry pose after standing back up with prop in hand
  const carryPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(0, 0, 0, 0, 0, 0),
    torso: j(3, 4 * sideSign, 0),
    head: j(0, -4 * sideSign, 0),
    [reachArm]: j(-32, 0, -6 * sideSign),
    [reachForeArm]: j(-68, 0, 0),
    [offArm]: j(4, 0, 4 * sideSign),
    [offForeArm]: j(-16, 0, 0),
    [leadLeg]: j(0, 0, 0),
    [leadLower]: j(0, 0, 0),
    [leadFoot]: j(0, 0, 0),
    [trailLeg]: j(0, 0, 0),
    [trailLower]: j(0, 0, 0),
    [trailFoot]: j(0, 0, 0),
  };

  // Mid-rise pose (u=0.76): hips 70% recovered, arm drawing the grasped prop up toward waist/chest
  const midStandPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(hipPitch * 0.3, 2 * sideSign, 0, 0, hipDrop * 0.28, 0.01),
    torso: j(torsoPitch * 0.34 + 2, 6 * sideSign, 0),
    head: j(headPitch * 0.25, -4 * sideSign, 0),
    [reachArm]: j(reachArmRx * 0.35 - 22, 2 * sideSign, -4 * sideSign),
    [reachForeArm]: j(-48, 0, 0),
    [offArm]: j(offArmRx * 0.3, 0, 6 * sideSign),
    [offForeArm]: j(-18, 0, 0),
    [leadLeg]: j(leadLegRx * 0.3, 0, 0),
    [leadLower]: j(leadKneeRx * 0.3, 0, 0),
    [leadFoot]: j(-(leadKneeRx + leadLegRx) * 0.16, 0, 0),
    [trailLeg]: j(trailLegRx * 0.3, 0, 0),
    [trailLower]: j(trailKneeRx * 0.3, 0, 0),
    [trailFoot]: j(-(trailKneeRx + trailLegRx) * 0.16, 0, 0),
  };

  return [
    { u: 0.0, curvePreset: 'smooth', puppetPose: NEUTRAL_STEP_PUPPET_POSE },
    { u: 0.16, curvePreset: 'smooth', puppetPose: makeAtScale(0.42) },
    { u: 0.38, curvePreset: 'smooth', puppetPose: makeAtScale(1.0) },
    // Hold bottom contact steadily through grasp closure (u = PICKUP_GRAB_U = 0.48)
    { u: PICKUP_GRAB_U, curvePreset: 'linear', puppetPose: makeAtScale(1.0) },
    { u: 0.56, curvePreset: 'smooth', puppetPose: makeAtScale(0.92, 4, -10) },
    { u: 0.76, curvePreset: 'smooth', puppetPose: midStandPose },
    { u: 1.0, curvePreset: 'smooth', puppetPose: carryPose },
  ];
}

/**
 * Generates biomechanical 4-phase Overhand Throw pose keyframes (character-space XYZ Euler):
 *  - Character faces +Z, +Y up, +X left (`sideSign = +1` right arm at -X, `-1` left arm at +X).
 *  - LowerArm negative rxDeg bends the elbow forward; UpperArm negative rzDeg*sideSign abducts outward.
 *  Phase 0 (u=0.00): Upright carry pose matching the end of Pick Up
 *  Phase 1 (u=0.00->0.36): Draw arm back & coil torso open to throwing side (hand high & behind shoulder)
 *  Phase 2 (u=0.36->0.54): Explosive forward torso whip & overhand arm extension -> release at u=THROW_RELEASE_U
 *  Phase 3 (u=0.54->1.00): Forward & across-body follow-through & smooth recovery to neutral stance
 */
export function buildThrowPoseFrames(params: {
  handSide: 'left' | 'right';
  arcHeightDeg?: number;
}): TimedPuppetPoseFrame[] {
  const { handSide, arcHeightDeg = 32 } = params;
  const isLeft = handSide === 'left';
  const sideSign = isLeft ? -1 : 1;
  const elevBias = clampNum((arcHeightDeg - 32) * 0.45, -12, 18);

  const throwArm: StoryPuppetPartId = isLeft ? 'leftArm' : 'rightArm';
  const throwForeArm: StoryPuppetPartId = isLeft ? 'leftLowerArm' : 'rightLowerArm';
  const offArm: StoryPuppetPartId = isLeft ? 'rightArm' : 'leftArm';
  const offForeArm: StoryPuppetPartId = isLeft ? 'rightLowerArm' : 'leftLowerArm';
  const strideLeg: StoryPuppetPartId = isLeft ? 'rightLeg' : 'leftLeg';
  const strideLower: StoryPuppetPartId = isLeft ? 'rightLowerLeg' : 'leftLowerLeg';
  const plantLeg: StoryPuppetPartId = isLeft ? 'leftLeg' : 'rightLeg';
  const plantLower: StoryPuppetPartId = isLeft ? 'leftLowerLeg' : 'rightLowerLeg';

  // Match end of Pick Up carry pose seamlessly at u=0
  const startCarryPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(0, 0, 0, 0, 0, 0),
    torso: j(3, 4 * sideSign, 0),
    head: j(0, -4 * sideSign, 0),
    [throwArm]: j(-32, 0, -6 * sideSign),
    [throwForeArm]: j(-68, 0, 0),
    [offArm]: j(4, 0, 4 * sideSign),
    [offForeArm]: j(-16, 0, 0),
    [strideLeg]: j(0, 0, 0),
    [strideLower]: j(0, 0, 0),
    [plantLeg]: j(0, 0, 0),
    [plantLower]: j(0, 0, 0),
  };

  // Phase 1a (u=0.18): Athletic draw-back — hand drops & sweeps behind hip as torso begins coiling open
  const drawBackPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(2, -10 * sideSign, 2 * sideSign, 0, -0.03, -0.02),
    torso: j(-3, -18 * sideSign, 4 * sideSign),
    head: j(2, 20 * sideSign, 0),
    [throwArm]: j(14, -32 * sideSign, -64 * sideSign),
    [throwForeArm]: j(-58, 0, 0),
    [offArm]: j(-34, 8 * sideSign, 10 * sideSign),
    [offForeArm]: j(-24, 0, 0),
    [strideLeg]: j(-10, 0, 0),
    [strideLower]: j(16, 0, 0),
    [plantLeg]: j(6, 0, 0),
    [plantLower]: j(14, 0, 0),
  };

  // Phase 1b (u=0.36): Full overhand wind-up coil — torso open to throwing side, arm cocked high & behind shoulder
  const windUpPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(3, -18 * sideSign, 3 * sideSign, 0, -0.055, -0.04),
    torso: j(-10, -34 * sideSign, 7 * sideSign),
    head: j(4, 38 * sideSign, -3 * sideSign),
    [throwArm]: j(12, -56 * sideSign, -126 * sideSign),
    [throwForeArm]: j(-82, 0, 0),
    [offArm]: j(-60, 14 * sideSign, 16 * sideSign),
    [offForeArm]: j(-30, 0, 0),
    [strideLeg]: j(-18, 0, 0),
    [strideLower]: j(28, 0, 0),
    [plantLeg]: j(10, 0, 0),
    [plantLower]: j(22, 0, 0),
  };

  // Phase 2 (u = THROW_RELEASE_U = 0.54): Explosive forward torso whip, arm whips over top & extends forward
  const releasePose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(8, 14 * sideSign, -4 * sideSign, 0, -0.045, 0.05),
    torso: j(16 - elevBias * 0.25, 24 * sideSign, -6 * sideSign),
    head: j(-6 - elevBias * 0.3, -26 * sideSign, 2 * sideSign),
    [throwArm]: j(-24 - elevBias * 0.55, 62 * sideSign, -104 * sideSign),
    [throwForeArm]: j(-14, 0, 0),
    [offArm]: j(22, -12 * sideSign, 14 * sideSign),
    [offForeArm]: j(-42, 0, 0),
    [strideLeg]: j(-22, 0, 0),
    [strideLower]: j(26, 0, 0),
    [plantLeg]: j(16, 0, 0),
    [plantLower]: j(14, 0, 0),
  };

  // Phase 3 (u=0.74): Athletic follow-through sweeping forward, down & across the front of the body
  const followThroughPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: j(10, 18 * sideSign, -3 * sideSign, 0, -0.04, 0.06),
    torso: j(20, 30 * sideSign, -5 * sideSign),
    head: j(-10, -32 * sideSign, 2 * sideSign),
    [throwArm]: j(-42, 46 * sideSign, 14 * sideSign),
    [throwForeArm]: j(-36, 0, 0),
    [offArm]: j(26, -14 * sideSign, 18 * sideSign),
    [offForeArm]: j(-36, 0, 0),
    [strideLeg]: j(-18, 0, 0),
    [strideLower]: j(22, 0, 0),
    [plantLeg]: j(12, 0, 0),
    [plantLower]: j(12, 0, 0),
  };

  return [
    { u: 0.0, curvePreset: 'smooth', puppetPose: startCarryPose },
    { u: 0.18, curvePreset: 'smooth', puppetPose: drawBackPose },
    { u: 0.36, curvePreset: 'smooth', puppetPose: windUpPose },
    { u: THROW_RELEASE_U, curvePreset: 'linear', puppetPose: releasePose },
    { u: 0.74, curvePreset: 'smooth', puppetPose: followThroughPose },
    { u: 1.0, curvePreset: 'smooth', puppetPose: NEUTRAL_STEP_PUPPET_POSE },
  ];
}

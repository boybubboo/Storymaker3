import * as THREE from 'three';

export interface TerrainFootIkInput {
  /** Terrain height sampled directly beneath the character root */
  rootGroundY: number;
  /** Terrain height sampled directly beneath the left foot world (x, z) */
  leftFootGroundY: number;
  /** Terrain height sampled directly beneath the right foot world (x, z) */
  rightFootGroundY: number;
  /** Terrain height sampled ~0.45m ahead of the character's facing direction */
  aheadGroundY: number;
  /** Terrain height sampled ~0.45m behind the character's facing direction */
  behindGroundY: number;
  /** Approximate leg length of the character in meters (default 0.86) */
  legLength?: number;
  /** Blend factor 0..1 (e.g. lower during jump/flight, 1 when standing/walking) */
  weight?: number;
}

export interface TerrainFootIkPose {
  /** Vertical drop (<= 0) applied to hips/root so the lower foot reaches downhill ground without floating */
  pelvisDropY: number;
  /** Character-space additive Euler degrees [rx, ry, rz] for left upper leg */
  leftUpperLegDeg: [number, number, number];
  /** Character-space additive Euler degrees [rx, ry, rz] for left lower leg (knee bend) */
  leftLowerLegDeg: [number, number, number];
  /** Character-space additive Euler degrees [rx, ry, rz] for left foot ankle pitch */
  leftFootDeg: [number, number, number];
  /** Character-space additive Euler degrees [rx, ry, rz] for right upper leg */
  rightUpperLegDeg: [number, number, number];
  /** Character-space additive Euler degrees [rx, ry, rz] for right lower leg (knee bend) */
  rightLowerLegDeg: [number, number, number];
  /** Character-space additive Euler degrees [rx, ry, rz] for right foot ankle pitch */
  rightFootDeg: [number, number, number];
  /** Spine/torso forward lean in degrees (+ = lean forward uphill, - = lean back downhill) */
  torsoPitchDeg: number;
  /** Measured forward terrain slope angle in degrees (+ uphill, - downhill) */
  forwardSlopeDeg: number;
  /** True when meaningful uneven terrain adjustment is active */
  active: boolean;
}

const ZERO_ANGLES: [number, number, number] = [0, 0, 0];

/**
 * Computes independent Left & Right Foot Terrain IK and natural Slope Posture
 * from ground heights sampled under each foot and ahead/behind the character.
 *
 * Sign convention (matches ProceduralRigAnimator & StoryActionDesigner):
 * - UpperLeg rx < 0 lifts thigh forward/up
 * - LowerLeg rx > 0 bends knee backward (lifting foot upward)
 * - Foot rx < 0 dorsiflexes toe upward (uphill), rx > 0 plantarflexes toe down (downhill)
 * - Spine/Chest rx > 0 leans torso forward
 */
export function computeTerrainFootIkPose(
  input: TerrainFootIkInput
): TerrainFootIkPose {
  const weight = THREE.MathUtils.clamp(input.weight ?? 1, 0, 1);
  if (weight <= 0.001) {
    return {
      pelvisDropY: 0,
      leftUpperLegDeg: ZERO_ANGLES,
      leftLowerLegDeg: ZERO_ANGLES,
      leftFootDeg: ZERO_ANGLES,
      rightUpperLegDeg: ZERO_ANGLES,
      rightLowerLegDeg: ZERO_ANGLES,
      rightFootDeg: ZERO_ANGLES,
      torsoPitchDeg: 0,
      forwardSlopeDeg: 0,
      active: false,
    };
  }

  const legLen = Math.max(0.45, input.legLength ?? 0.86);
  const maxPelvisDrop = Math.min(0.32, legLen * 0.36);

  // Forward slope (+ uphill, - downhill) over a 0.90m baseline
  const slopeRise = input.aheadGroundY - input.behindGroundY;
  const forwardSlopeRad = Math.atan2(slopeRise, 0.9);
  const forwardSlopeDeg = THREE.MathUtils.clamp(
    THREE.MathUtils.radToDeg(forwardSlopeRad),
    -40,
    40
  );

  // Relative height of each foot's terrain compared to the character root ground
  const leftDeltaY = THREE.MathUtils.clamp(
    input.leftFootGroundY - input.rootGroundY,
    -maxPelvisDrop,
    maxPelvisDrop
  );
  const rightDeltaY = THREE.MathUtils.clamp(
    input.rightFootGroundY - input.rootGroundY,
    -maxPelvisDrop,
    maxPelvisDrop
  );

  // Lower pelvis toward whichever foot sits on lower ground so neither foot hovers in mid-air
  const lowestFootDelta = Math.min(0, leftDeltaY, rightDeltaY);
  const pelvisDropY = THREE.MathUtils.clamp(lowestFootDelta, -maxPelvisDrop, 0) * weight;

  // Each leg must shorten/bend by how high its local terrain rises above the dropped pelvis floor
  const leftLiftNeed = Math.max(0, leftDeltaY - lowestFootDelta);
  const rightLiftNeed = Math.max(0, rightDeltaY - lowestFootDelta);

  const solveLegAngles = (
    liftMeters: number
  ): {
    upper: [number, number, number];
    lower: [number, number, number];
    foot: [number, number, number];
  } => {
    const clampedLift = THREE.MathUtils.clamp(liftMeters, 0, legLen * 0.42);
    // Approximate 2-bone knee bend needed to shorten a straight leg by clampedLift:
    // L * (1 - cos(theta)) = lift  =>  cos(theta) = 1 - lift / L
    const cosTheta = THREE.MathUtils.clamp(1 - clampedLift / legLen, 0.45, 1);
    const halfBendDeg = THREE.MathUtils.radToDeg(Math.acos(cosTheta));
    const upperRx = -halfBendDeg * 0.92 * weight;
    const lowerRx = halfBendDeg * 1.85 * weight;

    // Ankle pitch keeps foot sole aligned to terrain slope + neutralizes knee angle
    const ankleSlopeComp = THREE.MathUtils.clamp(-forwardSlopeDeg * 0.65, -24, 24) * weight;
    const ankleKneeComp = -halfBendDeg * 0.35 * weight;
    const footRx = THREE.MathUtils.clamp(ankleSlopeComp + ankleKneeComp, -28, 28);

    return {
      upper: [upperRx, 0, 0],
      lower: [lowerRx, 0, 0],
      foot: [footRx, 0, 0],
    };
  };

  const leftLeg = solveLegAngles(leftLiftNeed);
  const rightLeg = solveLegAngles(rightLiftNeed);

  // Natural slope posture: lean slightly forward uphill, subtly back downhill
  const torsoPitchDeg =
    THREE.MathUtils.clamp(
      forwardSlopeDeg >= 0 ? forwardSlopeDeg * 0.42 : forwardSlopeDeg * 0.25,
      -10,
      18
    ) * weight;

  const active =
    Math.abs(pelvisDropY) > 0.004 ||
    Math.abs(leftLeg.lower[0]) > 0.5 ||
    Math.abs(rightLeg.lower[0]) > 0.5 ||
    Math.abs(forwardSlopeDeg) > 2.5;

  return {
    pelvisDropY,
    leftUpperLegDeg: leftLeg.upper,
    leftLowerLegDeg: leftLeg.lower,
    leftFootDeg: leftLeg.foot,
    rightUpperLegDeg: rightLeg.upper,
    rightLowerLegDeg: rightLeg.lower,
    rightFootDeg: rightLeg.foot,
    torsoPitchDeg,
    forwardSlopeDeg,
    active,
  };
}

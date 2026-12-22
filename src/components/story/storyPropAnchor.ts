import type { StoryStoryboardShot } from '../../types/maker';
import {
  DEFAULT_CHARACTER_PIN_METRICS,
  rotateLocalOffsetByYaw,
  type TargetPropBounds,
} from './storyPinPathPlanner';

export type PropAnchorSide = NonNullable<StoryStoryboardShot['propSide']>;

export interface PropAnchorRequest {
  propPosition: [number, number, number];
  propYawDeg: number;
  bounds: TargetPropBounds | null;
  side: PropAnchorSide;
  propOffset?: [number, number, number];
  /** Optional camera XZ for picking the camera-facing side of symmetrical props on 'onTop'/'front'. */
  camPosXZ?: [number, number] | null;
  /** Optional ground sampler for ground-level sides and standOffPos. */
  sampleGroundY?: (x: number, z: number) => number;
  /** Optional butt-to-root vertical offset tweak for live seat preview vs compiled sit clip. */
  seatSurfaceBiasY?: number;
  /** If true, facing yaw for 'onTop'/'front' aims straight at camPosXZ when available. */
  turnToLookAtCamera?: boolean;
  /** Optional override to blend smoothly between seat center (0) and front edge (1). */
  sitStandEdgeAlpha?: number;
}

export interface PropAnchorResult {
  targetPos: [number, number, number];
  facingYawDeg: number;
  standOffPos: [number, number, number];
  propCenterXZ: [number, number];
  /** Resolved camera-friendly forward yaw of the prop (deg). */
  frontYawDeg: number;
  /** Exact horizontal half-depth from prop center to edge along frontDir. */
  halfDepthAlongFront: number;
  /** Exact horizontal half-width from prop center to edge along rightDir. */
  halfWidthAlongRight: number;
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

/**
 * Estimates a prop's horizontal half-extent along a unit XZ direction vector using its
 * axis-aligned bounds, but corrects for rotation so a long thin prop (e.g. a log rotated
 * 45° or 90°) does not inflate front stand-off distance to the AABB's long diagonal.
 */
function estimateHalfExtentAlongDir(
  bounds: TargetPropBounds | null,
  dirX: number,
  dirZ: number,
  fallback: number
): number {
  if (!bounds) return fallback;
  const ex = Math.max(0.05, bounds.size[0] * 0.5);
  const ez = Math.max(0.05, bounds.size[2] * 0.5);
  const ax = Math.abs(dirX);
  const az = Math.abs(dirZ);

  // When a prop is roughly axis-aligned, standard projection is exact.
  // When rotated ~45°, an AABB expands into a diamond; use the shorter of projection
  // and the inscribed minimum axis to avoid pushing characters 2–4 ft into empty air.
  const projected = ex * ax + ez * az;
  const minAxis = Math.min(ex, ez);
  const maxAxis = Math.max(ex, ez);
  const isDiagonal = ax > 0.25 && az > 0.25;
  if (isDiagonal) {
    // Smoothly avoid the AABB corner bloat while never collapsing inside thin props
    return Math.max(0.18, Math.min(projected, Math.max(minAxis, maxAxis * 0.45)));
  }
  return Math.max(0.18, projected);
}

/**
 * Single source of truth for prop-anchored placement and facing across BOTH:
 * - Storyboard compiler (`storyStoryboardCompiler.ts`)
 * - Live storyboard shot preview (`StoryViewport3D.tsx`)
 *
 * Guarantees that what the user sees on the Board matches what compiles onto the Timeline.
 */
export function resolveSharedPropAnchor(req: PropAnchorRequest): PropAnchorResult {
  const {
    propPosition,
    propYawDeg,
    bounds,
    side,
    propOffset = [0, 0, 0],
    camPosXZ,
    sampleGroundY = () => 0,
    seatSurfaceBiasY = 0,
    turnToLookAtCamera = false,
    sitStandEdgeAlpha,
  } = req;

  const cx = bounds ? bounds.center[0] : propPosition[0];
  const cz = bounds ? bounds.center[2] : propPosition[2];
  const topY = bounds ? bounds.max[1] : propPosition[1] + 0.42;

  // Pick the camera-facing side for symmetrical props (logs, benches, chairs)
  // so characters never sit down or wave facing away from the viewer.
  let frontYawDeg = propYawDeg;
  if (camPosXZ && (side === 'onTop' || side === 'front')) {
    const toCamX = camPosXZ[0] - cx;
    const toCamZ = camPosXZ[1] - cz;
    const fwd = rotateLocalOffsetByYaw([0, 0, 1], propYawDeg);
    if (fwd[0] * toCamX + fwd[2] * toCamZ < 0) {
      frontYawDeg = propYawDeg + 180;
    }
  }

  const frontDir = rotateLocalOffsetByYaw([0, 0, 1], frontYawDeg);
  const rightDir = rotateLocalOffsetByYaw([1, 0, 0], frontYawDeg);

  // Measure actual edge distance along the prop's local axes:
  // prefer true unrotated `localSize` when measured by the viewport (exact at ANY angle 0°..360°),
  // otherwise fall back to projected world AABB extents.
  const halfDepthAlongFront = bounds?.localSize
    ? Math.max(0.18, bounds.localSize[2] * 0.5)
    : estimateHalfExtentAlongDir(bounds, frontDir[0], frontDir[2], 0.34);
  const halfWidthAlongRight = bounds?.localSize
    ? Math.max(0.18, bounds.localSize[0] * 0.5)
    : estimateHalfExtentAlongDir(bounds, rightDir[0], rightDir[2], 0.38);

  // Natural close stand-in-front distance (~14cm off front edge) vs comfortable side clearance (~24cm)
  const frontStandDist = Math.max(0.28, halfDepthAlongFront + 0.14);
  const sideStandDistZ = Math.max(0.36, halfDepthAlongFront + 0.24);
  const sideStandDistX = Math.max(0.36, halfWidthAlongRight + 0.24);

  const frontStandX = cx + frontDir[0] * frontStandDist;
  const frontStandZ = cz + frontDir[2] * frontStandDist;
  const frontGroundY = Math.max(0, sampleGroundY(frontStandX, frontStandZ));
  const standOffPos: [number, number, number] = [
    round3(frontStandX),
    round3(frontGroundY),
    round3(frontStandZ),
  ];

  const buttWorldOff = rotateLocalOffsetByYaw(
    DEFAULT_CHARACTER_PIN_METRICS.sittingButtLocal,
    frontYawDeg
  );
  const seatPos: [number, number, number] = [
    round3(cx - buttWorldOff[0]),
    round3(Math.max(0, topY - buttWorldOff[1] + seatSurfaceBiasY)),
    round3(cz - buttWorldOff[2]),
  ];

  if (side === 'onTop') {
    const sx = seatPos[0] + propOffset[0];
    const sy = Math.max(0, seatPos[1] + propOffset[1]);
    const sz = seatPos[2] + propOffset[2];
    const facingYawDeg =
      turnToLookAtCamera && camPosXZ
        ? (Math.atan2(camPosXZ[0] - sx, camPosXZ[1] - sz) * 180) / Math.PI
        : frontYawDeg;
    return {
      targetPos: [round3(sx), round3(sy), round3(sz)],
      facingYawDeg,
      standOffPos,
      propCenterXZ: [cx, cz],
      frontYawDeg,
      halfDepthAlongFront,
      halfWidthAlongRight,
    };
  }

  // Smooth Sit <-> Stand live interpolation along the camera-facing front axis
  if (typeof sitStandEdgeAlpha === 'number' && side === 'front') {
    const alpha = Math.max(0, Math.min(1, sitStandEdgeAlpha));
    const tx = seatPos[0] * (1 - alpha) + frontStandX * alpha + propOffset[0];
    const tz = seatPos[2] * (1 - alpha) + frontStandZ * alpha + propOffset[2];
    const ty = Math.max(0, seatPos[1] * (1 - alpha) + frontGroundY * alpha + propOffset[1]);
    const facingYawDeg =
      turnToLookAtCamera && camPosXZ
        ? (Math.atan2(camPosXZ[0] - tx, camPosXZ[1] - tz) * 180) / Math.PI
        : frontYawDeg;
    return {
      targetPos: [round3(tx), round3(ty), round3(tz)],
      facingYawDeg,
      standOffPos,
      propCenterXZ: [cx, cz],
      frontYawDeg,
      halfDepthAlongFront,
      halfWidthAlongRight,
    };
  }

  let tx = frontStandX;
  let tz = frontStandZ;
  if (side === 'behind') {
    tx = cx - frontDir[0] * sideStandDistZ;
    tz = cz - frontDir[2] * sideStandDistZ;
  } else if (side === 'left') {
    tx = cx - rightDir[0] * sideStandDistX;
    tz = cz - rightDir[2] * sideStandDistX;
  } else if (side === 'right') {
    tx = cx + rightDir[0] * sideStandDistX;
    tz = cz + rightDir[2] * sideStandDistX;
  }
  tx += propOffset[0];
  tz += propOffset[2];
  const gy = Math.max(0, sampleGroundY(tx, tz) + propOffset[1]);

  const facingYawDeg =
    side === 'front'
      ? turnToLookAtCamera && camPosXZ
        ? (Math.atan2(camPosXZ[0] - tx, camPosXZ[1] - tz) * 180) / Math.PI
        : frontYawDeg
      : (Math.atan2(cx - tx, cz - tz) * 180) / Math.PI;

  return {
    targetPos: [round3(tx), round3(gy), round3(tz)],
    facingYawDeg,
    standOffPos,
    propCenterXZ: [cx, cz],
    frontYawDeg,
    halfDepthAlongFront,
    halfWidthAlongRight,
  };
}

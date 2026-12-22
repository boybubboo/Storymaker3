import * as THREE from 'three';
import type {
  StoryBodyCollisionSettings,
  StoryLimbPinId,
  StoryPropColliderSettings,
  StoryPropColliderShape,
} from '../../types/story';
import {
  FULL_BODY_LIMB_CHAINS,
  solveLiveTwoBoneLimbIK,
  type BoneResolver,
} from './storyFullBodyIK';

/**
 * Zero-GC Real-Time Anatomical Capsule Self-Collision & Solid Prop Contact Engine.
 *
 * 1. Wraps smooth anatomical capsules around a character's Hips/Seat, Belly/Torso,
 *    Chest, Head, and Thighs—auto-scaled to the character's rig proportions and
 *    live-tunable via Modify panel sliders.
 * 2. Prevents hands, wrists, and forearms from clipping into the belly, chest,
 *    head, or thighs (and prevents legs from crossing through each other) by
 *    pushing penetrating targets smoothly onto the capsule surface and feeding
 *    them straight into the 2-bone analytic IK solver.
 * 3. Recognizes collision-enabled scene props (Box, Cylinder/Log, Sphere) so a
 *    character's bottom/seat rests solidly on top of logs, benches, or rocks
 *    instead of sinking through, while hands and feet also respect solid surfaces.
 */

export const DEFAULT_BODY_COLLISION: StoryBodyCollisionSettings = {
  enabled: false,
  selfCollision: true,
  propCollision: true,
  showColliders: false,
  clearance: 0.02,
  bellyScale: 1.0,
  chestScale: 1.0,
  hipsScale: 1.0,
  headScale: 1.0,
  thighScale: 1.0,
  bellyForwardOffset: 0.03,
  seatHeightOffset: 0.0,
};

export const DEFAULT_PROP_COLLIDER: StoryPropColliderSettings = {
  enabled: false,
  shape: 'box',
  showCollider: false,
  sizeScale: [1, 1, 1],
  offset: [0, 0, 0],
  axis: 'y',
  allowSitSurface: true,
};

export function normalizeBodyCollision(
  raw?: Partial<StoryBodyCollisionSettings> | null
): StoryBodyCollisionSettings {
  if (!raw) return { ...DEFAULT_BODY_COLLISION };
  return {
    enabled: Boolean(raw.enabled),
    selfCollision: raw.selfCollision !== false,
    propCollision: raw.propCollision !== false,
    showColliders: Boolean(raw.showColliders),
    clearance: typeof raw.clearance === 'number' ? raw.clearance : DEFAULT_BODY_COLLISION.clearance,
    bellyScale: typeof raw.bellyScale === 'number' ? raw.bellyScale : DEFAULT_BODY_COLLISION.bellyScale,
    chestScale: typeof raw.chestScale === 'number' ? raw.chestScale : DEFAULT_BODY_COLLISION.chestScale,
    hipsScale: typeof raw.hipsScale === 'number' ? raw.hipsScale : DEFAULT_BODY_COLLISION.hipsScale,
    headScale: typeof raw.headScale === 'number' ? raw.headScale : DEFAULT_BODY_COLLISION.headScale,
    thighScale: typeof raw.thighScale === 'number' ? raw.thighScale : DEFAULT_BODY_COLLISION.thighScale,
    bellyForwardOffset:
      typeof raw.bellyForwardOffset === 'number'
        ? raw.bellyForwardOffset
        : DEFAULT_BODY_COLLISION.bellyForwardOffset,
    seatHeightOffset:
      typeof raw.seatHeightOffset === 'number'
        ? raw.seatHeightOffset
        : DEFAULT_BODY_COLLISION.seatHeightOffset,
  };
}

export function normalizePropCollider(
  raw?: Partial<StoryPropColliderSettings> | null
): StoryPropColliderSettings {
  if (!raw) {
    return {
      ...DEFAULT_PROP_COLLIDER,
      sizeScale: [...DEFAULT_PROP_COLLIDER.sizeScale],
      offset: [...DEFAULT_PROP_COLLIDER.offset],
    };
  }
  return {
    enabled: Boolean(raw.enabled),
    shape: raw.shape === 'cylinder' || raw.shape === 'sphere' ? raw.shape : 'box',
    showCollider: Boolean(raw.showCollider),
    sizeScale: [
      raw.sizeScale?.[0] ?? 1,
      raw.sizeScale?.[1] ?? 1,
      raw.sizeScale?.[2] ?? 1,
    ],
    offset: [
      raw.offset?.[0] ?? 0,
      raw.offset?.[1] ?? 0,
      raw.offset?.[2] ?? 0,
    ],
    axis: raw.axis === 'x' || raw.axis === 'z' ? raw.axis : 'y',
    allowSitSurface: raw.allowSitSurface !== false,
  };
}

export type BodyCapsuleZoneId =
  | 'hips'
  | 'belly'
  | 'chest'
  | 'head'
  | 'leftThigh'
  | 'rightThigh';

export interface ResolvedBodyCapsule {
  id: BodyCapsuleZoneId;
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
  active: boolean;
}

export interface ResolvedPropCollider {
  itemId: string;
  shape: StoryPropColliderShape;
  axis: 'x' | 'y' | 'z';
  allowSitSurface: boolean;
  /** World transform from collider-local space (centered at collider origin, unscaled axes) to world */
  worldMatrix: THREE.Matrix4;
  invWorldMatrix: THREE.Matrix4;
  /** Half extents in collider-local space (meters, already scaled by prop scale & sizeScale) */
  halfExtents: THREE.Vector3;
  /** World AABB min/max Y for quick rejection */
  minWorldY: number;
  maxWorldY: number;
}

export interface CharacterCollisionResult {
  /** Number of body capsules resolved (stored in the reusable scratch array) */
  capsules: ResolvedBodyCapsule[];
  /** True if the character's seat/hips rested on a solid prop this frame */
  seatedOnPropId: string | null;
  /** Top support surface Y under the character's hips if a solid prop is underneath */
  propSupportY: number | null;
}

// Pre-allocated zero-GC capsule pool for live frame solving
const BODY_CAPSULE_IDS: BodyCapsuleZoneId[] = [
  'hips',
  'belly',
  'chest',
  'head',
  'leftThigh',
  'rightThigh',
];

const _capsulesPool: ResolvedBodyCapsule[] = BODY_CAPSULE_IDS.map((id) => ({
  id,
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  radius: 0.14,
  active: false,
}));

// Module-scope zero-GC scratch math objects
const _vHips = new THREE.Vector3();
const _vSpine = new THREE.Vector3();
const _vChest = new THREE.Vector3();
const _vHead = new THREE.Vector3();
const _vLThigh = new THREE.Vector3();
const _vLKnee = new THREE.Vector3();
const _vRThigh = new THREE.Vector3();
const _vRKnee = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _qChar = new THREE.Quaternion();
const _vHand = new THREE.Vector3();
const _vElbow = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vClosest = new THREE.Vector3();
const _vDiff = new THREE.Vector3();
const _vAb = new THREE.Vector3();
const _vPush = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vLocal = new THREE.Vector3();
const _vLocalClosest = new THREE.Vector3();
const _vWorldClosest = new THREE.Vector3();
const _vParentDelta = new THREE.Vector3();
const _mParentInv = new THREE.Matrix4();
const _mPropOffset = new THREE.Matrix4();
const _qPropWorld = new THREE.Quaternion();
const _vPropPos = new THREE.Vector3();
const _vPropScale = new THREE.Vector3();
const _vPropCenterWorld = new THREE.Vector3();
const _vCorner = new THREE.Vector3();
const _vUnitY = new THREE.Vector3(0, 1, 0);
const _qAlign = new THREE.Quaternion();
const _vDir = new THREE.Vector3();

/**
 * Build a ResolvedPropCollider from a prop's Three.js group, its unscaled local bounding box,
 * and its StoryPropColliderSettings. Mutates/fills `out` with zero allocations.
 */
export function resolvePropColliderWorld(
  itemId: string,
  group: THREE.Object3D,
  localCenter: THREE.Vector3,
  localSize: THREE.Vector3,
  settings: StoryPropColliderSettings,
  out: ResolvedPropCollider
): ResolvedPropCollider {
  group.updateMatrixWorld(true);
  group.matrixWorld.decompose(_vPropPos, _qPropWorld, _vPropScale);

  const sx = Math.max(0.05, Math.abs(_vPropScale.x));
  const sy = Math.max(0.05, Math.abs(_vPropScale.y));
  const sz = Math.max(0.05, Math.abs(_vPropScale.z));

  const hx = Math.max(0.04, localSize.x * 0.5 * sx * THREE.MathUtils.clamp(settings.sizeScale[0], 0.2, 2.5));
  const hy = Math.max(0.04, localSize.y * 0.5 * sy * THREE.MathUtils.clamp(settings.sizeScale[1], 0.2, 2.5));
  const hz = Math.max(0.04, localSize.z * 0.5 * sz * THREE.MathUtils.clamp(settings.sizeScale[2], 0.2, 2.5));

  // Local center + user offset (scaled into world via group's matrixWorld)
  _vLocal.set(
    localCenter.x + (settings.offset[0] ?? 0) / sx,
    localCenter.y + (settings.offset[1] ?? 0) / sy,
    localCenter.z + (settings.offset[2] ?? 0) / sz
  );
  _vPropCenterWorld.copy(_vLocal).applyMatrix4(group.matrixWorld);

  // Collider world matrix has unit scale + prop rotation + collider world center
  // (halfExtents carry the exact scaled dimensions in meters)
  _mPropOffset.compose(_vPropCenterWorld, _qPropWorld, _vScale.set(1, 1, 1));
  out.itemId = itemId;
  out.shape = settings.shape;
  out.axis = settings.axis ?? 'y';
  out.allowSitSurface = settings.allowSitSurface !== false;
  out.worldMatrix.copy(_mPropOffset);
  out.invWorldMatrix.copy(_mPropOffset).invert();
  out.halfExtents.set(hx, hy, hz);

  // Compute exact world Y min/max of oriented bounding box
  let minY = Infinity;
  let maxY = -Infinity;
  for (let ix = -1; ix <= 1; ix += 2) {
    for (let iy = -1; iy <= 1; iy += 2) {
      for (let iz = -1; iz <= 1; iz += 2) {
        _vCorner.set(ix * hx, iy * hy, iz * hz).applyMatrix4(out.worldMatrix);
        if (_vCorner.y < minY) minY = _vCorner.y;
        if (_vCorner.y > maxY) maxY = _vCorner.y;
      }
    }
  }
  out.minWorldY = minY;
  out.maxWorldY = maxY;
  return out;
}

/** Closest point on segment [a, b] to point p, written into `out`. */
function closestPointOnSegment(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
  out: THREE.Vector3
): THREE.Vector3 {
  _vAb.subVectors(b, a);
  const lenSq = _vAb.lengthSq();
  if (lenSq < 1e-8) {
    return out.copy(a);
  }
  const t = THREE.MathUtils.clamp(_vDiff.subVectors(p, a).dot(_vAb) / lenSq, 0, 1);
  return out.copy(a).addScaledVector(_vAb, t);
}

/**
 * Populate the 6 anatomical body capsules in world space from the character's live bones.
 */
export function resolveCharacterBodyCapsules(
  resolver: BoneResolver,
  settings: StoryBodyCollisionSettings,
  outCapsules: ResolvedBodyCapsule[] = _capsulesPool
): ResolvedBodyCapsule[] {
  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldScale(_vScale);
  resolver.charRoot.getWorldQuaternion(_qChar);

  const charScale = Math.max(0.35, (_vScale.x + _vScale.y + _vScale.z) / 3);
  _vFwd.set(0, 0, 1).applyQuaternion(_qChar).normalize();
  _vUp.set(0, 1, 0).applyQuaternion(_qChar).normalize();

  const hipsNode = resolver.resolveBone('hips');
  const spineNode = resolver.resolveBone('spine');
  const chestNode = resolver.resolveBone('chest');
  const headNode = resolver.resolveBone('head');
  const lUpperLeg = resolver.resolveBone('leftUpperLeg');
  const lLowerLeg = resolver.resolveBone('leftLowerLeg');
  const rUpperLeg = resolver.resolveBone('rightUpperLeg');
  const rLowerLeg = resolver.resolveBone('rightLowerLeg');

  // Clear active flags first
  for (let i = 0; i < outCapsules.length; i++) {
    outCapsules[i].active = false;
  }

  if (!hipsNode) return outCapsules;
  hipsNode.getWorldPosition(_vHips);

  // Estimate torso span from live bones so capsules match stylized & realistic proportions alike
  if (chestNode) {
    chestNode.getWorldPosition(_vChest);
  } else if (spineNode) {
    spineNode.getWorldPosition(_vChest);
    _vChest.addScaledVector(_vUp, 0.16 * charScale);
  } else {
    _vChest.copy(_vHips).addScaledVector(_vUp, 0.36 * charScale);
  }

  if (spineNode) {
    spineNode.getWorldPosition(_vSpine);
  } else {
    _vSpine.copy(_vHips).lerp(_vChest, 0.45);
  }

  const torsoSpan = THREE.MathUtils.clamp(_vHips.distanceTo(_vChest), 0.18 * charScale, 0.72 * charScale);
  const pad = THREE.MathUtils.clamp(settings.clearance, -0.06, 0.18) * charScale;

  // 0: Hips / Seat capsule (also used as bottom contact pad when sitting on logs/benches)
  const hipsCap = outCapsules[0];
  const hipsRadius = Math.max(0.06 * charScale, torsoSpan * 0.40 * settings.hipsScale + pad);
  hipsCap.a.copy(_vHips).addScaledVector(_vUp, (settings.seatHeightOffset - 0.03) * charScale);
  hipsCap.b.copy(_vHips).addScaledVector(_vUp, (settings.seatHeightOffset + 0.05) * charScale);
  hipsCap.radius = hipsRadius;
  hipsCap.active = true;

  // 1: Belly / Lower Torso capsule (forward-shifted slightly for natural torso depth)
  const bellyCap = outCapsules[1];
  const bellyRadius = Math.max(0.06 * charScale, torsoSpan * 0.42 * settings.bellyScale + pad);
  const bellyFwd = THREE.MathUtils.clamp(settings.bellyForwardOffset, -0.15, 0.22) * charScale;
  bellyCap.a.copy(_vHips).lerp(_vSpine, 0.45).addScaledVector(_vFwd, bellyFwd);
  bellyCap.b.copy(_vSpine).lerp(_vChest, 0.55).addScaledVector(_vFwd, bellyFwd);
  bellyCap.radius = bellyRadius;
  bellyCap.active = true;

  // 2: Chest / Upper Torso capsule
  const chestCap = outCapsules[2];
  const chestRadius = Math.max(0.06 * charScale, torsoSpan * 0.41 * settings.chestScale + pad);
  chestCap.a.copy(_vChest).addScaledVector(_vUp, -0.04 * charScale);
  chestCap.b.copy(_vChest).addScaledVector(_vUp, 0.10 * charScale);
  chestCap.radius = chestRadius;
  chestCap.active = true;

  // 3: Head capsule
  const headCap = outCapsules[3];
  if (headNode) {
    headNode.getWorldPosition(_vHead);
    const headRadius = Math.max(0.06 * charScale, torsoSpan * 0.34 * settings.headScale + pad * 0.7);
    headCap.a.copy(_vHead).addScaledVector(_vUp, 0.04 * charScale);
    headCap.b.copy(_vHead).addScaledVector(_vUp, 0.11 * charScale);
    headCap.radius = headRadius;
    headCap.active = true;
  }

  // 4: Left Thigh capsule
  const lThighCap = outCapsules[4];
  if (lUpperLeg && lLowerLeg) {
    lUpperLeg.getWorldPosition(_vLThigh);
    lLowerLeg.getWorldPosition(_vLKnee);
    const thighLen = _vLThigh.distanceTo(_vLKnee);
    if (thighLen > 0.06 * charScale) {
      lThighCap.a.copy(_vLThigh).lerp(_vLKnee, 0.16);
      lThighCap.b.copy(_vLThigh).lerp(_vLKnee, 0.88);
      lThighCap.radius = Math.max(0.045 * charScale, thighLen * 0.23 * settings.thighScale + pad * 0.8);
      lThighCap.active = true;
    }
  }

  // 5: Right Thigh capsule
  const rThighCap = outCapsules[5];
  if (rUpperLeg && rLowerLeg) {
    rUpperLeg.getWorldPosition(_vRThigh);
    rLowerLeg.getWorldPosition(_vRKnee);
    const thighLen = _vRThigh.distanceTo(_vRKnee);
    if (thighLen > 0.06 * charScale) {
      rThighCap.a.copy(_vRThigh).lerp(_vRKnee, 0.16);
      rThighCap.b.copy(_vRThigh).lerp(_vRKnee, 0.88);
      rThighCap.radius = Math.max(0.045 * charScale, thighLen * 0.23 * settings.thighScale + pad * 0.8);
      rThighCap.active = true;
    }
  }

  return outCapsules;
}

/**
 * Test a world-space sphere (point + radius) against a ResolvedPropCollider.
 * If penetrating, writes the pushed-out world-space point into `outPushedWorld` and returns true.
 */
function pushPointOutOfPropCollider(
  worldPt: THREE.Vector3,
  ptRadius: number,
  prop: ResolvedPropCollider,
  preferTopEscape: boolean,
  outPushedWorld: THREE.Vector3
): boolean {
  // Fast vertical reject
  if (worldPt.y - ptRadius > prop.maxWorldY + 0.02 || worldPt.y + ptRadius < prop.minWorldY - 0.02) {
    return false;
  }

  _vLocal.copy(worldPt).applyMatrix4(prop.invWorldMatrix);
  const hx = prop.halfExtents.x;
  const hy = prop.halfExtents.y;
  const hz = prop.halfExtents.z;

  if (prop.shape === 'box') {
    const cx = THREE.MathUtils.clamp(_vLocal.x, -hx, hx);
    const cy = THREE.MathUtils.clamp(_vLocal.y, -hy, hy);
    const cz = THREE.MathUtils.clamp(_vLocal.z, -hz, hz);
    const dx = _vLocal.x - cx;
    const dy = _vLocal.y - cy;
    const dz = _vLocal.z - cz;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq > ptRadius * ptRadius) return false;

    if (distSq > 1e-8) {
      // Sphere center is outside box but shell overlaps
      const dist = Math.sqrt(distSq);
      const push = ptRadius - dist;
      _vLocalClosest.set(
        _vLocal.x + (dx / dist) * push,
        _vLocal.y + (dy / dist) * push,
        _vLocal.z + (dz / dist) * push
      );
    } else {
      // Point is strictly inside box — escape via nearest face (prefer +Y top when near upper half)
      const penX = hx - Math.abs(_vLocal.x);
      const penYTop = hy - _vLocal.y;
      const penYBot = _vLocal.y + hy;
      const penZ = hz - Math.abs(_vLocal.z);
      if (preferTopEscape && penYTop <= Math.min(penX, penZ) * 1.35 + 0.08) {
        _vLocalClosest.set(_vLocal.x, hy + ptRadius, _vLocal.z);
      } else if (penYTop <= penX && penYTop <= penZ && penYTop <= penYBot) {
        _vLocalClosest.set(_vLocal.x, hy + ptRadius, _vLocal.z);
      } else if (penX <= penZ && penX <= penYBot) {
        _vLocalClosest.set(_vLocal.x >= 0 ? hx + ptRadius : -hx - ptRadius, _vLocal.y, _vLocal.z);
      } else if (penZ <= penYBot) {
        _vLocalClosest.set(_vLocal.x, _vLocal.y, _vLocal.z >= 0 ? hz + ptRadius : -hz - ptRadius);
      } else {
        _vLocalClosest.set(_vLocal.x, -hy - ptRadius, _vLocal.z);
      }
    }
    outPushedWorld.copy(_vLocalClosest).applyMatrix4(prop.worldMatrix);
    return true;
  }

  if (prop.shape === 'sphere') {
    // Ellipsoid normalized distance
    const nx = _vLocal.x / Math.max(0.02, hx);
    const ny = _vLocal.y / Math.max(0.02, hy);
    const nz = _vLocal.z / Math.max(0.02, hz);
    const nLen = Math.hypot(nx, ny, nz);
    const avgR = (hx + hy + hz) / 3;
    const expandedRatio = 1 + ptRadius / Math.max(0.05, avgR);
    if (nLen >= expandedRatio) return false;
    if (nLen < 1e-5) {
      _vLocalClosest.set(0, hy + ptRadius, 0);
    } else {
      const s = expandedRatio / nLen;
      _vLocalClosest.set(_vLocal.x * s, _vLocal.y * s, _vLocal.z * s);
    }
    outPushedWorld.copy(_vLocalClosest).applyMatrix4(prop.worldMatrix);
    return true;
  }

  // Cylinder (supports axis 'x' for horizontal logs, 'y' for stumps/barrels, 'z' for depth logs)
  let axial = _vLocal.y;
  let axialHalf = hy;
  let radA = _vLocal.x;
  let radB = _vLocal.z;
  let halfA = hx;
  let halfB = hz;
  if (prop.axis === 'x') {
    axial = _vLocal.x;
    axialHalf = hx;
    radA = _vLocal.y;
    radB = _vLocal.z;
    halfA = hy;
    halfB = hz;
  } else if (prop.axis === 'z') {
    axial = _vLocal.z;
    axialHalf = hz;
    radA = _vLocal.x;
    radB = _vLocal.y;
    halfA = hx;
    halfB = hy;
  }

  if (Math.abs(axial) > axialHalf + ptRadius) return false;
  const rNorm = Math.hypot(radA / Math.max(0.02, halfA), radB / Math.max(0.02, halfB));
  const avgRad = (halfA + halfB) * 0.5;
  const targetRatio = 1 + ptRadius / Math.max(0.04, avgRad);
  if (rNorm >= targetRatio) return false;

  let outAxial = axial;
  let outRadA = radA;
  let outRadB = radB;
  const penAxial = axialHalf + ptRadius - Math.abs(axial);
  const penRadial = (targetRatio - rNorm) * avgRad;

  if (penAxial < penRadial && !preferTopEscape) {
    outAxial = axial >= 0 ? axialHalf + ptRadius : -axialHalf - ptRadius;
  } else if (rNorm < 1e-5) {
    // Push upward in world Y equivalent
    if (prop.axis === 'x') {
      outRadA = halfA + ptRadius;
    } else if (prop.axis === 'z') {
      outRadB = halfB + ptRadius;
    } else {
      outRadA = halfA + ptRadius;
    }
  } else {
    const s = targetRatio / rNorm;
    outRadA = radA * s;
    outRadB = radB * s;
  }

  if (prop.axis === 'x') {
    _vLocalClosest.set(outAxial, outRadA, outRadB);
  } else if (prop.axis === 'z') {
    _vLocalClosest.set(outRadA, outRadB, outAxial);
  } else {
    _vLocalClosest.set(outRadA, outAxial, outRadB);
  }
  outPushedWorld.copy(_vLocalClosest).applyMatrix4(prop.worldMatrix);
  return true;
}

/**
 * Compute the top seat-support world Y of a solid prop directly beneath `seatWorldPos`,
 * or null if `seatWorldPos` is not horizontally over the prop (or is strictly beneath it).
 */
function samplePropTopSupportY(
  seatWorldPos: THREE.Vector3,
  seatRadius: number,
  prop: ResolvedPropCollider
): number | null {
  if (!prop.allowSitSurface) return null;
  // Don't snap characters walking completely underneath a high ceiling/arch
  if (seatWorldPos.y < prop.minWorldY - seatRadius * 0.45) return null;

  _vLocal.copy(seatWorldPos).applyMatrix4(prop.invWorldMatrix);
  const hx = prop.halfExtents.x;
  const hy = prop.halfExtents.y;
  const hz = prop.halfExtents.z;
  const horizMargin = seatRadius * 0.55;

  if (
    Math.abs(_vLocal.x) > hx + horizMargin ||
    Math.abs(_vLocal.z) > hz + horizMargin
  ) {
    return null;
  }

  let localTopY = hy;
  if (prop.shape === 'sphere') {
    const nx = THREE.MathUtils.clamp(_vLocal.x / Math.max(0.02, hx + horizMargin), -0.96, 0.96);
    const nz = THREE.MathUtils.clamp(_vLocal.z / Math.max(0.02, hz + horizMargin), -0.96, 0.96);
    const r2 = nx * nx + nz * nz;
    if (r2 >= 0.98) return null;
    localTopY = Math.sqrt(Math.max(0.04, 1 - r2)) * hy;
  } else if (prop.shape === 'cylinder') {
    if (prop.axis === 'x') {
      if (Math.abs(_vLocal.x) > hx + horizMargin * 0.6) return null;
      const nz = THREE.MathUtils.clamp(_vLocal.z / Math.max(0.02, hz + horizMargin * 0.5), -0.95, 0.95);
      localTopY = Math.sqrt(Math.max(0.08, 1 - nz * nz)) * hy;
    } else if (prop.axis === 'z') {
      if (Math.abs(_vLocal.z) > hz + horizMargin * 0.6) return null;
      const nx = THREE.MathUtils.clamp(_vLocal.x / Math.max(0.02, hx + horizMargin * 0.5), -0.95, 0.95);
      localTopY = Math.sqrt(Math.max(0.08, 1 - nx * nx)) * hy;
    } else {
      const r2 =
        (_vLocal.x / Math.max(0.02, hx + horizMargin * 0.6)) ** 2 +
        (_vLocal.z / Math.max(0.02, hz + horizMargin * 0.6)) ** 2;
      if (r2 >= 1.0) return null;
      localTopY = hy;
    }
  }

  _vWorldClosest.set(_vLocal.x, localTopY, _vLocal.z).applyMatrix4(prop.worldMatrix);
  return _vWorldClosest.y;
}

/**
 * Full per-frame body collision pass for one character:
 * - Resolves anatomical body capsules
 * - Applies solid-prop Seat/Hips support (so sitting on a log/bench stops flush on top!)
 * - Applies Self-Collision (hands & forearms glide smoothly over belly, chest, head & thighs; legs don't cross)
 * - Applies Prop-Collision on hands & feet (hands rest on logs/tables; feet step onto rocks/logs)
 */
export function applyLiveCharacterBodyCollision(params: {
  resolver: BoneResolver;
  settings: StoryBodyCollisionSettings;
  propColliders: ResolvedPropCollider[];
  poleTwistMap?: Partial<Record<StoryLimbPinId, number>>;
  autoClavicle?: boolean;
  keepFeetPlanted?: boolean;
  groundY: number;
  isDraggingLimb?: StoryLimbPinId | null;
}): CharacterCollisionResult {
  const {
    resolver,
    settings,
    propColliders,
    poleTwistMap,
    autoClavicle = true,
    keepFeetPlanted = true,
    groundY,
    isDraggingLimb = null,
  } = params;

  const capsules = resolveCharacterBodyCapsules(resolver, settings, _capsulesPool);
  let seatedOnPropId: string | null = null;
  let propSupportY: number | null = null;

  if (!settings.enabled) {
    return { capsules, seatedOnPropId, propSupportY };
  }

  resolver.charRoot.getWorldScale(_vScale);
  resolver.charRoot.getWorldQuaternion(_qChar);
  const charScale = Math.max(0.35, (_vScale.x + _vScale.y + _vScale.z) / 3);
  _vFwd.set(0, 0, 1).applyQuaternion(_qChar).normalize();

  // 1) Solid Prop Seat / Hips Surface Support ("Sit solidly on a log/bench")
  const hipsNode = resolver.resolveBone('hips');
  const hipsCap = capsules[0];
  if (settings.propCollision && propColliders.length > 0 && hipsNode && hipsCap.active) {
    hipsNode.getWorldPosition(_vHips);
    const seatContactRadius = Math.max(0.05 * charScale, hipsCap.radius * 0.72);
    const seatBottomY = _vHips.y + settings.seatHeightOffset * charScale - seatContactRadius;

    let bestLiftY = 0;
    let bestSupportY: number | null = null;
    let bestPropId: string | null = null;

    for (let i = 0; i < propColliders.length; i++) {
      const prop = propColliders[i];
      const topY = samplePropTopSupportY(_vHips, seatContactRadius, prop);
      if (topY === null) continue;
      if (bestSupportY === null || topY > bestSupportY) {
        bestSupportY = topY;
      }
      const penY = topY - seatBottomY;
      // Only lift when the seat actually reaches down into the prop surface (up to 0.75m penetration)
      if (penY > 0.002 && penY < 0.85 * charScale && penY > bestLiftY) {
        bestLiftY = penY;
        bestPropId = prop.itemId;
      }
    }

    propSupportY = bestSupportY;

    if (bestLiftY > 0.002 && hipsNode.parent) {
      seatedOnPropId = bestPropId;
      // Lift hips cleanly in world +Y by converting into hipsNode.parent local space
      hipsNode.parent.updateMatrixWorld(true);
      _mParentInv.copy(hipsNode.parent.matrixWorld).invert();
      _vTarget.copy(_vHips).setY(_vHips.y + bestLiftY);
      _vParentDelta.copy(_vTarget).applyMatrix4(_mParentInv);
      hipsNode.position.copy(_vParentDelta);
      resolver.charRoot.updateMatrixWorld(true);

      // Recompute capsules after hip lift so self-collision matches the new seated posture!
      resolveCharacterBodyCapsules(resolver, settings, capsules);

      // Keep feet resting naturally on the ground below while seated on the log
      if (keepFeetPlanted) {
        const legPins: StoryLimbPinId[] = ['leftFoot', 'rightFoot'];
        for (const legId of legPins) {
          if (isDraggingLimb === legId) continue;
          const chain = FULL_BODY_LIMB_CHAINS[legId];
          const footNode = resolver.resolveBone(chain.endRole);
          if (!footNode) continue;
          footNode.getWorldPosition(_vHand);
          if (_vHand.y < groundY + 0.075 * charScale) {
            _vTarget.set(_vHand.x, groundY + 0.06 * charScale, _vHand.z);
            solveLiveTwoBoneLimbIK(resolver, chain, _vTarget, {
              poleTwistDeg: poleTwistMap?.[legId] ?? 0,
              weight: 0.92,
            });
          }
        }
      }
    }
  }

  // 2) Self-Collision: Prevent Hands & Forearms from sinking into Belly, Chest, Hips, Head & Thighs
  if (settings.selfCollision) {
    const handRadius = 0.044 * charScale;
    const forearmRadius = 0.036 * charScale;
    const armIds: StoryLimbPinId[] = ['leftHand', 'rightHand'];

    // Two light passes converge cleanly even on deep drags
    for (let pass = 0; pass < 2; pass++) {
      resolver.charRoot.updateMatrixWorld(true);
      for (let aIdx = 0; aIdx < armIds.length; aIdx++) {
        const pinId = armIds[aIdx];
        const chain = FULL_BODY_LIMB_CHAINS[pinId];
        const elbowNode = resolver.resolveBone(chain.lowerRole);
        const handNode = resolver.resolveBone(chain.endRole);
        if (!elbowNode || !handNode) continue;

        elbowNode.getWorldPosition(_vElbow);
        handNode.getWorldPosition(_vHand);
        _vMid.copy(_vElbow).lerp(_vHand, 0.55);

        _vPush.set(0, 0, 0);
        let maxPen = 0;

        for (let cIdx = 0; cIdx < capsules.length; cIdx++) {
          const cap = capsules[cIdx];
          if (!cap.active) continue;

          // Test hand endpoint
          closestPointOnSegment(_vHand, cap.a, cap.b, _vClosest);
          _vDiff.subVectors(_vHand, _vClosest);
          let dist = _vDiff.length();
          const minDistHand = cap.radius + handRadius;
          if (dist < minDistHand) {
            const pen = minDistHand - dist;
            if (dist < 1e-4) {
              // Escape forward & outward to side of arm so hand never pops behind the belly
              _vDiff.copy(_vFwd).multiplyScalar(0.75);
              _vDiff.x += chain.sideSign * 0.55;
              _vDiff.normalize();
            } else {
              _vDiff.divideScalar(dist);
            }
            if (pen > maxPen) maxPen = pen;
            _vPush.addScaledVector(_vDiff, pen);
          }

          // Test mid-forearm against torso/belly/thighs so the forearm doesn't slice through either
          if (cap.id !== 'head') {
            closestPointOnSegment(_vMid, cap.a, cap.b, _vClosest);
            _vDiff.subVectors(_vMid, _vClosest);
            dist = _vDiff.length();
            const minDistArm = cap.radius + forearmRadius;
            if (dist < minDistArm) {
              const pen = (minDistArm - dist) * 0.72;
              if (dist < 1e-4) {
                _vDiff.copy(_vFwd);
              } else {
                _vDiff.divideScalar(dist);
              }
              if (pen > maxPen) maxPen = pen;
              _vPush.addScaledVector(_vDiff, pen);
            }
          }
        }

        if (maxPen > 0.002) {
          // Clamp single-pass push so arms glide smoothly rather than snapping
          const pushLen = _vPush.length();
          const maxStep = 0.28 * charScale;
          if (pushLen > maxStep) {
            _vPush.multiplyScalar(maxStep / pushLen);
          }
          _vTarget.copy(_vHand).add(_vPush);
          solveLiveTwoBoneLimbIK(resolver, chain, _vTarget, {
            poleTwistDeg: poleTwistMap?.[pinId] ?? 0,
            autoClavicle,
            weight: 1.0,
          });
        }
      }
    }

    // Leg cross-collision: prevent left foot/shin from clipping into right thigh & vice versa
    const legPairs: { pinId: StoryLimbPinId; oppCapsuleIdx: number }[] = [
      { pinId: 'leftFoot', oppCapsuleIdx: 5 },
      { pinId: 'rightFoot', oppCapsuleIdx: 4 },
    ];
    const footRadius = 0.055 * charScale;
    resolver.charRoot.updateMatrixWorld(true);
    for (let i = 0; i < legPairs.length; i++) {
      const { pinId, oppCapsuleIdx } = legPairs[i];
      const oppCap = capsules[oppCapsuleIdx];
      if (!oppCap || !oppCap.active) continue;
      const chain = FULL_BODY_LIMB_CHAINS[pinId];
      const footNode = resolver.resolveBone(chain.endRole);
      if (!footNode) continue;
      footNode.getWorldPosition(_vHand);
      closestPointOnSegment(_vHand, oppCap.a, oppCap.b, _vClosest);
      _vDiff.subVectors(_vHand, _vClosest);
      const dist = _vDiff.length();
      const minDist = oppCap.radius + footRadius;
      if (dist < minDist && dist > 1e-5) {
        const pen = minDist - dist;
        _vTarget.copy(_vHand).addScaledVector(_vDiff, pen / dist);
        solveLiveTwoBoneLimbIK(resolver, chain, _vTarget, {
          poleTwistDeg: poleTwistMap?.[pinId] ?? 0,
          weight: 0.9,
        });
      }
    }
  }

  // 3) Solid Prop Contact on Hands & Feet (hands rest on logs/tables; feet step onto rocks/logs)
  if (settings.propCollision && propColliders.length > 0) {
    resolver.charRoot.updateMatrixWorld(true);
    const extremities: { pinId: StoryLimbPinId; radius: number; preferTop: boolean }[] = [
      { pinId: 'leftHand', radius: 0.045 * charScale, preferTop: true },
      { pinId: 'rightHand', radius: 0.045 * charScale, preferTop: true },
      { pinId: 'leftFoot', radius: 0.055 * charScale, preferTop: true },
      { pinId: 'rightFoot', radius: 0.055 * charScale, preferTop: true },
    ];
    for (let eIdx = 0; eIdx < extremities.length; eIdx++) {
      const { pinId, radius, preferTop } = extremities[eIdx];
      const chain = FULL_BODY_LIMB_CHAINS[pinId];
      const endNode = resolver.resolveBone(chain.endRole);
      if (!endNode) continue;
      endNode.getWorldPosition(_vHand);
      let pushed = false;
      _vTarget.copy(_vHand);

      for (let pIdx = 0; pIdx < propColliders.length; pIdx++) {
        if (
          pushPointOutOfPropCollider(_vTarget, radius, propColliders[pIdx], preferTop, _vWorldClosest)
        ) {
          _vTarget.copy(_vWorldClosest);
          pushed = true;
        }
      }

      if (pushed) {
        solveLiveTwoBoneLimbIK(resolver, chain, _vTarget, {
          poleTwistDeg: poleTwistMap?.[pinId] ?? 0,
          autoClavicle: chain.isArm ? autoClavicle : false,
          weight: 0.96,
        });
      }
    }
  }

  return { capsules, seatedOnPropId, propSupportY };
}

/**
 * Lightweight 3D Translucent Collider Visualizer for the Story Viewport:
 * - Shows a character's 6 anatomical collision capsules when "Show Body Shells" is enabled
 * - Shows a prop's solid Box / Cylinder / Sphere collider when "Show Collider" is enabled
 * Automatically hidden in Preview Mode and offline Cinema Renders.
 */
export interface BodyCollisionVisualRig {
  root: THREE.Group;
  charCapsuleGroups: THREE.Group[];
  propGroup: THREE.Group;
  propBoxMesh: THREE.Mesh;
  propCylMesh: THREE.Mesh;
  propSphereMesh: THREE.Mesh;
  dispose: () => void;
}

export function createBodyCollisionVisualRig(): BodyCollisionVisualRig {
  const root = new THREE.Group();
  root.name = 'StoryBodyCollisionVisuals';
  root.userData.isEditorHelper = true;
  root.visible = false;

  // Reusable unit geometries for capsule visualization (1m cylinder + 2 unit hemispheres)
  const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
  const unitSphereGeo = new THREE.SphereGeometry(1, 16, 12);

  const charBodyMat = new THREE.MeshBasicMaterial({
    color: '#2BB673',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const charBodyWireMat = new THREE.MeshBasicMaterial({
    color: '#6EE7B7',
    transparent: true,
    opacity: 0.55,
    wireframe: true,
    depthWrite: false,
  });
  const seatMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const seatWireMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.68,
    wireframe: true,
    depthWrite: false,
  });

  const charCapsuleGroups: THREE.Group[] = [];
  for (let i = 0; i < BODY_CAPSULE_IDS.length; i++) {
    const isSeat = BODY_CAPSULE_IDS[i] === 'hips';
    const g = new THREE.Group();
    g.name = `BodyCapsule_${BODY_CAPSULE_IDS[i]}`;
    const mat = isSeat ? seatMat : charBodyMat;
    const wMat = isSeat ? seatWireMat : charBodyWireMat;

    const cyl = new THREE.Mesh(unitCylGeo, mat);
    cyl.name = 'cyl';
    cyl.renderOrder = 980;
    const capTop = new THREE.Mesh(unitSphereGeo, mat);
    capTop.name = 'top';
    capTop.renderOrder = 980;
    const capBot = new THREE.Mesh(unitSphereGeo, mat);
    capBot.name = 'bot';
    capBot.renderOrder = 980;
    const wire = new THREE.Mesh(unitSphereGeo, wMat);
    wire.name = 'wire';
    wire.renderOrder = 981;

    g.add(cyl, capTop, capBot, wire);
    g.visible = false;
    root.add(g);
    charCapsuleGroups.push(g);
  }

  // Prop collider preview meshes (box, cylinder, sphere)
  const propGroup = new THREE.Group();
  propGroup.name = 'PropColliderPreview';
  const propFillMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const propEdgeMat = new THREE.LineBasicMaterial({
    color: '#7DD3FC',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const boxGeo = new THREE.BoxGeometry(2, 2, 2);
  const propBoxMesh = new THREE.Mesh(boxGeo, propFillMat);
  propBoxMesh.renderOrder = 982;
  const boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), propEdgeMat);
  boxEdges.renderOrder = 983;
  propBoxMesh.add(boxEdges);

  const cylGeo = new THREE.CylinderGeometry(1, 1, 2, 24);
  const propCylMesh = new THREE.Mesh(cylGeo, propFillMat);
  propCylMesh.renderOrder = 982;
  const cylEdges = new THREE.LineSegments(new THREE.EdgesGeometry(cylGeo, 20), propEdgeMat);
  cylEdges.renderOrder = 983;
  propCylMesh.add(cylEdges);

  const sphereGeo = new THREE.SphereGeometry(1, 20, 14);
  const propSphereMesh = new THREE.Mesh(sphereGeo, propFillMat);
  propSphereMesh.renderOrder = 982;
  const sphereWire = new THREE.Mesh(
    sphereGeo,
    new THREE.MeshBasicMaterial({
      color: '#7DD3FC',
      transparent: true,
      opacity: 0.52,
      wireframe: true,
      depthWrite: false,
    })
  );
  sphereWire.renderOrder = 983;
  propSphereMesh.add(sphereWire);

  propGroup.add(propBoxMesh, propCylMesh, propSphereMesh);
  propGroup.visible = false;
  root.add(propGroup);

  const dispose = () => {
    unitCylGeo.dispose();
    unitSphereGeo.dispose();
    boxGeo.dispose();
    cylGeo.dispose();
    sphereGeo.dispose();
    boxEdges.geometry.dispose();
    cylEdges.geometry.dispose();
    charBodyMat.dispose();
    charBodyWireMat.dispose();
    seatMat.dispose();
    seatWireMat.dispose();
    propFillMat.dispose();
    propEdgeMat.dispose();
    (sphereWire.material as THREE.Material).dispose();
  };

  return {
    root,
    charCapsuleGroups,
    propGroup,
    propBoxMesh,
    propCylMesh,
    propSphereMesh,
    dispose,
  };
}

export function updateCharacterCapsuleVisuals(
  rig: BodyCollisionVisualRig,
  capsules: ResolvedBodyCapsule[] | null
): void {
  if (!capsules) {
    for (let i = 0; i < rig.charCapsuleGroups.length; i++) {
      rig.charCapsuleGroups[i].visible = false;
    }
    return;
  }
  for (let i = 0; i < rig.charCapsuleGroups.length; i++) {
    const g = rig.charCapsuleGroups[i];
    const cap = capsules[i];
    if (!cap || !cap.active) {
      g.visible = false;
      continue;
    }
    g.visible = true;
    _vMid.copy(cap.a).add(cap.b).multiplyScalar(0.5);
    _vDir.subVectors(cap.b, cap.a);
    const segLen = _vDir.length();
    g.position.copy(_vMid);
    if (segLen > 1e-4) {
      _vDir.divideScalar(segLen);
      _qAlign.setFromUnitVectors(_vUnitY, _vDir);
      g.quaternion.copy(_qAlign);
    } else {
      g.quaternion.identity();
    }
    const r = cap.radius;
    const cyl = g.children[0];
    const top = g.children[1];
    const bot = g.children[2];
    const wire = g.children[3];
    cyl.visible = segLen > 0.004;
    cyl.scale.set(r, Math.max(0.001, segLen), r);
    top.position.set(0, segLen * 0.5, 0);
    top.scale.set(r, r, r);
    bot.position.set(0, -segLen * 0.5, 0);
    bot.scale.set(r, r, r);
    wire.scale.set(r, r + segLen * 0.5, r);
  }
}

export function updatePropColliderVisual(
  rig: BodyCollisionVisualRig,
  prop: ResolvedPropCollider | null
): void {
  if (!prop) {
    rig.propGroup.visible = false;
    return;
  }
  rig.propGroup.visible = true;
  prop.worldMatrix.decompose(rig.propGroup.position, rig.propGroup.quaternion, _vScale);
  rig.propGroup.scale.set(1, 1, 1);

  const { x: hx, y: hy, z: hz } = prop.halfExtents;
  rig.propBoxMesh.visible = prop.shape === 'box';
  rig.propCylMesh.visible = prop.shape === 'cylinder';
  rig.propSphereMesh.visible = prop.shape === 'sphere';

  if (prop.shape === 'box') {
    rig.propBoxMesh.scale.set(hx, hy, hz);
  } else if (prop.shape === 'sphere') {
    rig.propSphereMesh.scale.set(hx, hy, hz);
  } else {
    // Cylinder default geometry is aligned along Y with height 2 (half-height 1) & radius 1
    if (prop.axis === 'x') {
      rig.propCylMesh.rotation.set(0, 0, Math.PI * 0.5);
      rig.propCylMesh.scale.set(hy, hx, hz);
    } else if (prop.axis === 'z') {
      rig.propCylMesh.rotation.set(Math.PI * 0.5, 0, 0);
      rig.propCylMesh.scale.set(hx, hz, hy);
    } else {
      rig.propCylMesh.rotation.set(0, 0, 0);
      rig.propCylMesh.scale.set(hx, hy, hz);
    }
  }
}

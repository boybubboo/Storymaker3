import * as THREE from 'three';
import type { RigBoneRole } from '../../types/maker';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryCustomSmartSnapJoin,
  StoryHandPose,
  StoryLimbPinId,
  StoryPostureStage,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySmartSnapSettings,
} from '../../types/story';
import { EMPTY_PUPPET_JOINT_POSE, STORY_PUPPET_PARTS } from '../../components/story/storyHelpers';
import type { ResolvedPropCollider } from './storyBodyCollision';

/**
 * Live Poser / Smart Snap — Phase 1:
 * Pure Three.js semantic contact anchor resolver, magnetic surface-normal snap solver,
 * natural wrist/ankle orientation hints, and scoped grounded counterbalance helper.
 *
 * All per-frame helpers reuse module-scope scratch objects to maintain zero GC pressure.
 */

export type ContactAnchorGroup = 'face' | 'head' | 'body' | 'hands' | 'feet' | 'prop';

export interface ContactAnchorDef {
  id: StoryContactAnchorId;
  label: string;
  shortLabel: string;
  group: ContactAnchorGroup;
  /** Anatomical Body Map zone for categorized character pin setup */
  bodyZone?: StoryBodyMapZoneId;
  side?: 'left' | 'right';
  /** Surface clearance offset along outward normal so palms/feet rest cleanly outside skin */
  clearanceMeters: number;
  /** Magnetic capture radius in meters (scaled by character scale) */
  captureRadiusMeters: number;
  /** Extremities allowed to snap onto this target */
  compatibleLimbs: readonly StoryLimbPinId[];
  /** Natural wrist/ankle Euler rotation bias when flush on this anchor (in degrees) */
  orientationHintDeg?: Partial<Record<StoryLimbPinId, { rxDeg: number; ryDeg: number; rzDeg: number }>>;
  /** Optional natural elbow/knee pole swivel bias (degrees) so arms pose cleanly without clipping */
  poleTwistBiasDeg?: Partial<Record<StoryLimbPinId, number>>;
  /** Chart picker layout metadata */
  chartView: 'face' | 'body' | 'quick' | 'bodyMap';
  chartX?: number;
  chartY?: number;
}

export const DEFAULT_SMART_SNAP_SETTINGS: StorySmartSnapSettings = {
  enabled: false,
  targetAnchor: null,
  strength: 0.85,
  autoCounterbalance: true,
  postureFlow: true,
  showTargetGuide: true,
};

export const ANCHOR_OFFSET_MIN = -0.95;
export const ANCHOR_OFFSET_MAX = 0.95;

export function normalizeAnchorOffsetVec(
  raw: readonly number[] | undefined | null
): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const clean = (v: unknown) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
    const clamped = THREE.MathUtils.clamp(n, ANCHOR_OFFSET_MIN, ANCHOR_OFFSET_MAX);
    const rounded = Math.round(clamped * 1000) / 1000;
    return Object.is(rounded, -0) ? 0 : rounded;
  };
  const x = clean(raw[0]);
  const y = clean(raw[1]);
  const z = clean(raw[2]);
  if (Math.abs(x) < 1e-4 && Math.abs(y) < 1e-4 && Math.abs(z) < 1e-4) {
    return null;
  }
  return [x, y, z];
}

export function normalizeAnchorOffsetsMap(
  raw: Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined | null
): Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    const vec = normalizeAnchorOffsetVec(v);
    if (vec) {
      out[k as StoryContactAnchorId] = vec;
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

export function isFacialContactAnchorId(anchorId: StoryContactAnchorId): boolean {
  const def = CONTACT_ANCHOR_BY_ID[anchorId];
  return def?.chartView === 'face' || def?.bodyZone === 'headFace';
}

export function mirrorAnchorOffset(
  offset: readonly [number, number, number]
): [number, number, number] {
  const mx = Math.abs(offset[0]) < 1e-4 ? 0 : -offset[0];
  return [
    Object.is(mx, -0) ? 0 : mx,
    Object.is(offset[1], -0) ? 0 : offset[1],
    Object.is(offset[2], -0) ? 0 : offset[2],
  ];
}

/**
 * Returns an updated `anchorOffsets` map for `anchorId`, optionally mirroring X onto its
 * opposite paired anchor (e.g. `leftEar` <-> `rightEar`, `leftEye` <-> `rightEye`, `leftCheek` <-> `rightCheek`).
 */
export function buildUpdatedAnchorOffsetsMap(
  current: Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined | null,
  anchorId: StoryContactAnchorId,
  nextOffset: readonly [number, number, number] | null,
  mirrorPaired = true
): Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined {
  const next: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {
    ...(current ?? {}),
  };
  const opp = getOppositeContactAnchorId(anchorId);
  const hasOppositePair = opp !== anchorId;
  const norm = normalizeAnchorOffsetVec(nextOffset);
  if (norm) {
    next[anchorId] = norm;
    if (mirrorPaired && hasOppositePair) {
      next[opp] = mirrorAnchorOffset(norm);
    }
  } else {
    delete next[anchorId];
    if (mirrorPaired && hasOppositePair) {
      delete next[opp];
    }
  }
  return normalizeAnchorOffsetsMap(next);
}

export function normalizeSmartSnapSettings(
  raw: StorySmartSnapSettings | undefined | null
): StorySmartSnapSettings {
  if (!raw) return { ...DEFAULT_SMART_SNAP_SETTINGS };
  const normalizedOffsets = normalizeAnchorOffsetsMap(raw.anchorOffsets);
  return {
    enabled: Boolean(raw.enabled),
    targetAnchor: raw.targetAnchor ?? null,
    strength: THREE.MathUtils.clamp(
      typeof raw.strength === 'number' && Number.isFinite(raw.strength) ? raw.strength : 0.85,
      0,
      1
    ),
    autoCounterbalance: raw.autoCounterbalance !== false,
    postureFlow: raw.postureFlow !== false,
    showTargetGuide: raw.showTargetGuide !== false,
    customJoins: raw.customJoins ? { ...raw.customJoins } : undefined,
    ...(normalizedOffsets ? { anchorOffsets: normalizedOffsets } : {}),
  };
}

export function getCustomJoinKey(
  anchorId: StoryContactAnchorId,
  limbId: StoryLimbPinId
): string {
  return `${anchorId}:${limbId}`;
}

export function getOppositeContactAnchorId(
  anchorId: StoryContactAnchorId
): StoryContactAnchorId {
  switch (anchorId) {
    // Head & Face
    case 'leftTemple':
      return 'rightTemple';
    case 'rightTemple':
      return 'leftTemple';
    case 'leftNostril':
      return 'rightNostril';
    case 'rightNostril':
      return 'leftNostril';
    case 'leftCheek':
      return 'rightCheek';
    case 'rightCheek':
      return 'leftCheek';
    case 'leftEye':
      return 'rightEye';
    case 'rightEye':
      return 'leftEye';
    case 'leftEar':
      return 'rightEar';
    case 'rightEar':
      return 'leftEar';
    // Front Torso & Sides
    case 'leftShoulder':
      return 'rightShoulder';
    case 'rightShoulder':
      return 'leftShoulder';
    case 'leftUnderarm':
      return 'rightUnderarm';
    case 'rightUnderarm':
      return 'leftUnderarm';
    case 'leftChest':
      return 'rightChest';
    case 'rightChest':
      return 'leftChest';
    case 'leftHip':
      return 'rightHip';
    case 'rightHip':
      return 'leftHip';
    // Back & Seat
    case 'leftShoulderBlade':
      return 'rightShoulderBlade';
    case 'rightShoulderBlade':
      return 'leftShoulderBlade';
    case 'leftButtock':
      return 'rightButtock';
    case 'rightButtock':
      return 'leftButtock';
    // Arms & Hands
    case 'leftElbow':
      return 'rightElbow';
    case 'rightElbow':
      return 'leftElbow';
    case 'leftForearm':
      return 'rightForearm';
    case 'rightForearm':
      return 'leftForearm';
    case 'leftWrist':
      return 'rightWrist';
    case 'rightWrist':
      return 'leftWrist';
    case 'leftPalm':
      return 'rightPalm';
    case 'rightPalm':
      return 'leftPalm';
    case 'leftBackOfHand':
      return 'rightBackOfHand';
    case 'rightBackOfHand':
      return 'leftBackOfHand';
    case 'leftFingertips':
      return 'rightFingertips';
    case 'rightFingertips':
      return 'leftFingertips';
    // Legs & Feet
    case 'leftOuterThigh':
      return 'rightOuterThigh';
    case 'rightOuterThigh':
      return 'leftOuterThigh';
    case 'leftInnerThigh':
      return 'rightInnerThigh';
    case 'rightInnerThigh':
      return 'leftInnerThigh';
    case 'leftKnee':
      return 'rightKnee';
    case 'rightKnee':
      return 'leftKnee';
    case 'leftShin':
      return 'rightShin';
    case 'rightShin':
      return 'leftShin';
    case 'leftAnkle':
      return 'rightAnkle';
    case 'rightAnkle':
      return 'leftAnkle';
    case 'leftFootTop':
      return 'rightFootTop';
    case 'rightFootTop':
      return 'leftFootTop';
    case 'leftHeel':
      return 'rightHeel';
    case 'rightHeel':
      return 'leftHeel';
    case 'leftFootSole':
      return 'rightFootSole';
    case 'rightFootSole':
      return 'leftFootSole';
    case 'leftToeTip':
      return 'rightToeTip';
    case 'rightToeTip':
      return 'leftToeTip';
    default:
      return anchorId;
  }
}

export function getOppositeLimbPinId(limbId: StoryLimbPinId): StoryLimbPinId {
  switch (limbId) {
    case 'leftHand':
      return 'rightHand';
    case 'rightHand':
      return 'leftHand';
    case 'leftFoot':
      return 'rightFoot';
    case 'rightFoot':
      return 'leftFoot';
  }
}

/**
 * Looks up a saved custom Smart Snap join for `(anchorId, limbId)`.
 * If missing, falls back to mirroring the opposite side's saved join so adaptive Quick Beats
 * automatically benefit from a single saved join on either side.
 */
export function lookupCustomJoinWithMirrorFallback(
  customJoins: Record<string, StoryCustomSmartSnapJoin> | undefined,
  anchorId: StoryContactAnchorId,
  limbId: StoryLimbPinId
): { join: StoryCustomSmartSnapJoin; mirrored: boolean } | null {
  if (!customJoins) return null;
  const exact = customJoins[getCustomJoinKey(anchorId, limbId)];
  if (exact) return { join: exact, mirrored: false };
  const oppAnchor = getOppositeContactAnchorId(anchorId);
  const oppLimb = getOppositeLimbPinId(limbId);
  const opp = customJoins[getCustomJoinKey(oppAnchor, oppLimb)];
  if (opp) return { join: mirrorCustomSmartSnapJoin(opp), mirrored: true };
  return null;
}

/**
 * Removes saved manual `customJoins` attached to `anchorId` (and optionally its left/right
 * mirror pair) so repositioning a magnetic pin immediately lets Auto Join, hover snap, and
 * Quick Beats target the updated pin instead of a stale pre-edit manual offset.
 */
export function clearCustomJoinsForAnchor(
  customJoins: Record<string, StoryCustomSmartSnapJoin> | undefined,
  anchorId: StoryContactAnchorId,
  mirrorPaired = true
): Record<string, StoryCustomSmartSnapJoin> | undefined {
  if (!customJoins) return undefined;
  const prefixes = [`${anchorId}:`];
  if (mirrorPaired) {
    const opp = getOppositeContactAnchorId(anchorId);
    if (opp !== anchorId) prefixes.push(`${opp}:`);
  }
  let changed = false;
  const next: Record<string, StoryCustomSmartSnapJoin> = {};
  for (const [k, v] of Object.entries(customJoins)) {
    if (prefixes.some((p) => k.startsWith(p))) {
      changed = true;
      continue;
    }
    next[k] = v;
  }
  if (!changed) return customJoins;
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Resolves the world-space contact point for a user-saved custom join by layering its
 * scale-normalized character-basis offset onto the anchor's live default world position.
 */
export function resolveCustomJoinWorldTarget(
  baseAnchorPosWorld: THREE.Vector3,
  customJoin: StoryCustomSmartSnapJoin,
  charRightWorld: THREE.Vector3,
  charUpWorld: THREE.Vector3,
  charForwardWorld: THREE.Vector3,
  charScale: number,
  outWorld: THREE.Vector3
): THREE.Vector3 {
  const s = Math.max(0.25, charScale || 1);
  return outWorld
    .copy(baseAnchorPosWorld)
    .addScaledVector(charRightWorld, customJoin.offsetCharLocal[0] * s)
    .addScaledVector(charUpWorld, customJoin.offsetCharLocal[1] * s)
    .addScaledVector(charForwardWorld, customJoin.offsetCharLocal[2] * s);
}

/**
 * Resolves the exact wrist/ankle joint target in world space for a saved custom join.
 * Falls back to `offsetCharLocal` for legacy custom joins that predate `wristOffsetCharLocal`.
 */
export function resolveCustomJoinWristWorldTarget(
  baseAnchorPosWorld: THREE.Vector3,
  customJoin: StoryCustomSmartSnapJoin,
  charRightWorld: THREE.Vector3,
  charUpWorld: THREE.Vector3,
  charForwardWorld: THREE.Vector3,
  charScale: number,
  outWorld: THREE.Vector3
): THREE.Vector3 {
  const s = Math.max(0.25, charScale || 1);
  const off = customJoin.wristOffsetCharLocal ?? customJoin.offsetCharLocal;
  return outWorld
    .copy(baseAnchorPosWorld)
    .addScaledVector(charRightWorld, off[0] * s)
    .addScaledVector(charUpWorld, off[1] * s)
    .addScaledVector(charForwardWorld, off[2] * s);
}

const mirrorTripletDeg = (a: {
  rxDeg: number;
  ryDeg: number;
  rzDeg: number;
}): { rxDeg: number; ryDeg: number; rzDeg: number } => ({
  rxDeg: r1(a.rxDeg),
  ryDeg: r1(-a.ryDeg),
  rzDeg: r1(-a.rzDeg),
});

/**
 * Smoothly blends two character-space Euler joint rotations via shortest-arc quaternion slerp.
 */
export function blendJointEulerDeg(
  fromDeg: { rxDeg: number; ryDeg: number; rzDeg: number },
  toDeg: { rxDeg: number; ryDeg: number; rzDeg: number },
  t: number
): { rxDeg: number; ryDeg: number; rzDeg: number } {
  const alpha = THREE.MathUtils.clamp(t, 0, 1);
  if (alpha <= 0.001) return { rxDeg: r1(fromDeg.rxDeg), ryDeg: r1(fromDeg.ryDeg), rzDeg: r1(fromDeg.rzDeg) };
  if (alpha >= 0.999) return { rxDeg: r1(toDeg.rxDeg), ryDeg: r1(toDeg.ryDeg), rzDeg: r1(toDeg.rzDeg) };
  const qa = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(fromDeg.rxDeg),
      THREE.MathUtils.degToRad(fromDeg.ryDeg),
      THREE.MathUtils.degToRad(fromDeg.rzDeg),
      'XYZ'
    )
  );
  const qb = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(toDeg.rxDeg),
      THREE.MathUtils.degToRad(toDeg.ryDeg),
      THREE.MathUtils.degToRad(toDeg.rzDeg),
      'XYZ'
    )
  );
  qa.slerp(qb, alpha);
  const out = new THREE.Euler().setFromQuaternion(qa, 'XYZ');
  return {
    rxDeg: r1(THREE.MathUtils.radToDeg(out.x)),
    ryDeg: r1(THREE.MathUtils.radToDeg(out.y)),
    rzDeg: r1(THREE.MathUtils.radToDeg(out.z)),
  };
}

/**
 * Smoothly blends two StoryHandPose states (anatomical wrist bend/rotate/tilt + finger curls & splay)
 * for magnetic hover-snap transitions.
 */
export function blendHandPose(
  fromPose: StoryHandPose,
  toPose: StoryHandPose,
  t: number
): StoryHandPose {
  const a = THREE.MathUtils.clamp(t, 0, 1);
  const lerpN = (x: number, y: number, digits = 3) => {
    const v = THREE.MathUtils.lerp(x, y, a);
    const p = 10 ** digits;
    return Math.round(v * p) / p;
  };
  return {
    preset: a >= 0.5 ? toPose.preset : fromPose.preset,
    wristBendDeg: lerpN(fromPose.wristBendDeg ?? 0, toPose.wristBendDeg ?? 0, 1),
    wristRotateDeg: lerpN(fromPose.wristRotateDeg ?? 0, toPose.wristRotateDeg ?? 0, 1),
    wristTiltDeg: lerpN(fromPose.wristTiltDeg ?? 0, toPose.wristTiltDeg ?? 0, 1),
    fingerBend: lerpN(fromPose.fingerBend, toPose.fingerBend, 3),
    thumbBend: lerpN(fromPose.thumbBend, toPose.thumbBend, 3),
    indexBend: lerpN(fromPose.indexBend, toPose.indexBend, 3),
    middleBend: lerpN(fromPose.middleBend, toPose.middleBend, 3),
    ringBend: lerpN(fromPose.ringBend, toPose.ringBend, 3),
    pinkyBend: lerpN(fromPose.pinkyBend, toPose.pinkyBend, 3),
    splay: lerpN(fromPose.splay ?? 0, toPose.splay ?? 0, 3),
  };
}

const cloneCleanHandPose = (hp: StoryHandPose): StoryHandPose => ({
  preset: hp.preset,
  wristBendDeg: r1(hp.wristBendDeg ?? 0),
  wristRotateDeg: r1(hp.wristRotateDeg ?? 0),
  wristTiltDeg: r1(hp.wristTiltDeg ?? 0),
  fingerBend: r3(hp.fingerBend),
  thumbBend: r3(hp.thumbBend),
  indexBend: r3(hp.indexBend),
  middleBend: r3(hp.middleBend),
  ringBend: r3(hp.ringBend),
  pinkyBend: r3(hp.pinkyBend),
  splay: r3(hp.splay ?? 0),
});

/**
 * Mirrors a saved manual Smart Snap join cleanly across the character's Left ↔ Right symmetry
 * plane: swaps limb (L↔R), swaps sided anchor (e.g. R Cheek ↔ L Cheek while keeping midline
 * anchors like Chin), negates X offsets & elbow/knee pole X, mirrors the full limb chain,
 * and preserves the anatomically side-symmetric Hand Poser wrist & finger state.
 */
export function mirrorCustomSmartSnapJoin(
  join: StoryCustomSmartSnapJoin
): StoryCustomSmartSnapJoin {
  return {
    anchorId: getOppositeContactAnchorId(join.anchorId),
    limbId: getOppositeLimbPinId(join.limbId),
    offsetCharLocal: [
      r3(-join.offsetCharLocal[0]),
      r3(join.offsetCharLocal[1]),
      r3(join.offsetCharLocal[2]),
    ],
    wristOffsetCharLocal: join.wristOffsetCharLocal
      ? [
          r3(-join.wristOffsetCharLocal[0]),
          r3(join.wristOffsetCharLocal[1]),
          r3(join.wristOffsetCharLocal[2]),
        ]
      : undefined,
    poleAncestorLocal: [
      r3(-join.poleAncestorLocal[0]),
      r3(join.poleAncestorLocal[1]),
      r3(join.poleAncestorLocal[2]),
    ],
    wristPose: mirrorTripletDeg(join.wristPose),
    savedLimbJoints: join.savedLimbJoints
      ? {
          shoulder: join.savedLimbJoints.shoulder
            ? mirrorTripletDeg(join.savedLimbJoints.shoulder)
            : undefined,
          upper: mirrorTripletDeg(join.savedLimbJoints.upper),
          lower: mirrorTripletDeg(join.savedLimbJoints.lower),
          end: mirrorTripletDeg(join.savedLimbJoints.end),
        }
      : undefined,
    savedHandPose: join.savedHandPose ? cloneCleanHandPose(join.savedHandPose) : undefined,
    savedAt: Date.now(),
  };
}

/**
 * Captures the user's current manually posed limb relative to a contact anchor so future
 * Auto-Join clicks AND magnetic hover-snaps reproduce the exact palm/foot contact point,
 * elbow/knee arc, forearm axial twist, shoulder lift, wrist rotation, and finger pose — even
 * after the character moves, turns, tilts their head, or sits.
 */
export function captureCustomSmartSnapJoin(params: {
  anchorId: StoryContactAnchorId;
  limbId: StoryLimbPinId;
  baseAnchorPosWorld: THREE.Vector3;
  liveEndPosWorld: THREE.Vector3;
  /** Exact wrist/ankle joint world position (distinct from palm center when wrist is bent). */
  liveWristPosWorld?: THREE.Vector3;
  upperPosChar: THREE.Vector3;
  lowerPosChar: THREE.Vector3;
  endPosChar: THREE.Vector3;
  /** Exact wrist/ankle joint char-space position for undistorted 2-bone elbow/knee plane. */
  wristPosChar?: THREE.Vector3;
  ancestorQuat: THREE.Quaternion;
  charRightWorld: THREE.Vector3;
  charUpWorld: THREE.Vector3;
  charForwardWorld: THREE.Vector3;
  charScale: number;
  wristPose?: Partial<StoryPuppetJointPose> | null;
  savedLimbJoints?: {
    shoulder?: Partial<StoryPuppetJointPose> | null;
    upper?: Partial<StoryPuppetJointPose> | null;
    lower?: Partial<StoryPuppetJointPose> | null;
    end?: Partial<StoryPuppetJointPose> | null;
  } | null;
  savedHandPose?: StoryHandPose | null;
}): StoryCustomSmartSnapJoin {
  const {
    anchorId,
    limbId,
    baseAnchorPosWorld,
    liveEndPosWorld,
    liveWristPosWorld,
    upperPosChar,
    lowerPosChar,
    endPosChar,
    wristPosChar,
    ancestorQuat,
    charRightWorld,
    charUpWorld,
    charForwardWorld,
    charScale,
    wristPose,
    savedLimbJoints,
    savedHandPose,
  } = params;
  const s = Math.max(0.25, charScale || 1);
  const deltaWorld = liveEndPosWorld.clone().sub(baseAnchorPosWorld);
  const offsetCharLocal: [number, number, number] = [
    r3(deltaWorld.dot(charRightWorld) / s),
    r3(deltaWorld.dot(charUpWorld) / s),
    r3(deltaWorld.dot(charForwardWorld) / s),
  ];

  let wristOffsetCharLocal: [number, number, number] | undefined;
  if (liveWristPosWorld) {
    const wristDelta = liveWristPosWorld.clone().sub(baseAnchorPosWorld);
    wristOffsetCharLocal = [
      r3(wristDelta.dot(charRightWorld) / s),
      r3(wristDelta.dot(charUpWorld) / s),
      r3(wristDelta.dot(charForwardWorld) / s),
    ];
  }

  // Capture the exact elbow/knee bend plane in ancestor space using the TRUE wrist/ankle joint
  // (never a bent palm center, which would skew the 2-bone triangle!)
  const triangleEndChar = wristPosChar ?? endPosChar;
  const chord = triangleEndChar.clone().sub(upperPosChar);
  const upperToMid = lowerPosChar.clone().sub(upperPosChar);
  const poleChar = new THREE.Vector3();
  let capturedPole = false;
  if (chord.lengthSq() > 1e-5) {
    const chordDir = chord.clone().normalize();
    const proj = upperToMid.clone().addScaledVector(chordDir, -upperToMid.dot(chordDir));
    if (proj.length() > 0.015) {
      poleChar.copy(proj).normalize();
      capturedPole = true;
    }
  }
  if (!capturedPole) {
    if (limbId === 'leftHand' || limbId === 'rightHand') {
      computeAdaptiveArmPoleChar(
        limbId === 'leftHand' ? 'left' : 'right',
        upperPosChar,
        triangleEndChar,
        ancestorQuat,
        poleChar
      );
    } else {
      computeAdaptiveLegPoleChar(
        limbId === 'leftFoot' ? 'left' : 'right',
        upperPosChar,
        triangleEndChar,
        ancestorQuat,
        poleChar
      );
    }
  }
  const poleAnc = poleChar.applyQuaternion(ancestorQuat.clone().invert()).normalize();

  const cleanTriplet = (p?: Partial<StoryPuppetJointPose> | null) => ({
    rxDeg: r1(p?.rxDeg ?? 0),
    ryDeg: r1(p?.ryDeg ?? 0),
    rzDeg: r1(p?.rzDeg ?? 0),
  });

  const normalizedWrist = cleanTriplet(savedLimbJoints?.end ?? wristPose);
  const capturedChain = savedLimbJoints
    ? {
        shoulder: savedLimbJoints.shoulder !== undefined ? cleanTriplet(savedLimbJoints.shoulder) : undefined,
        upper: cleanTriplet(savedLimbJoints.upper),
        lower: cleanTriplet(savedLimbJoints.lower),
        end: normalizedWrist,
      }
    : undefined;

  return {
    anchorId,
    limbId,
    offsetCharLocal,
    wristOffsetCharLocal,
    poleAncestorLocal: [r3(poleAnc.x), r3(poleAnc.y), r3(poleAnc.z)],
    wristPose: normalizedWrist,
    savedLimbJoints: capturedChain,
    savedHandPose: savedHandPose ? cloneCleanHandPose(savedHandPose) : undefined,
    savedAt: Date.now(),
  };
}

const HANDS: readonly StoryLimbPinId[] = ['leftHand', 'rightHand'];
const FEET: readonly StoryLimbPinId[] = ['leftFoot', 'rightFoot'];
const ALL_LIMBS: readonly StoryLimbPinId[] = ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'];

export const CONTACT_ANCHOR_DEFS: readonly ContactAnchorDef[] = [
  // --- FACE (viewed facing the character: character's right is viewer's left, character's left is viewer's right) ---
  {
    id: 'crown',
    label: 'Top of Head',
    shortLabel: 'Crown',
    group: 'head',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 48, ryDeg: -22, rzDeg: 18 },
      rightHand: { rxDeg: 48, ryDeg: 22, rzDeg: -18 },
    },
    poleTwistBiasDeg: { leftHand: -38, rightHand: 38 },
    chartView: 'face',
    chartX: 50,
    chartY: 14,
  },
  {
    id: 'backOfHead',
    label: 'Back of Head',
    shortLabel: 'Back Head',
    group: 'head',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.26,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 58, ryDeg: -42, rzDeg: 24 },
      rightHand: { rxDeg: 58, ryDeg: 42, rzDeg: -24 },
    },
    poleTwistBiasDeg: { leftHand: -58, rightHand: 58 },
    chartView: 'face',
    chartX: 84,
    chartY: 22,
  },
  {
    id: 'rightEar',
    label: 'Right Ear',
    shortLabel: 'R Ear',
    group: 'face',
    side: 'right',
    clearanceMeters: 0.03,
    captureRadiusMeters: 0.2,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 18, ryDeg: 48, rzDeg: -24 },
      leftHand: { rxDeg: 24, ryDeg: 28, rzDeg: -16 },
    },
    poleTwistBiasDeg: { rightHand: 42, leftHand: -28 },
    chartView: 'face',
    chartX: 16,
    chartY: 46,
  },
  {
    id: 'leftEar',
    label: 'Left Ear',
    shortLabel: 'L Ear',
    group: 'face',
    side: 'left',
    clearanceMeters: 0.03,
    captureRadiusMeters: 0.2,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 18, ryDeg: -48, rzDeg: 24 },
      rightHand: { rxDeg: 24, ryDeg: -28, rzDeg: 16 },
    },
    poleTwistBiasDeg: { leftHand: -42, rightHand: 28 },
    chartView: 'face',
    chartX: 84,
    chartY: 46,
  },
  {
    id: 'rightEye',
    label: 'Right Eye',
    shortLabel: 'R Eye',
    group: 'face',
    side: 'right',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.17,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 26, ryDeg: 32, rzDeg: -16 },
      leftHand: { rxDeg: 28, ryDeg: -18, rzDeg: 10 },
    },
    poleTwistBiasDeg: { rightHand: 28, leftHand: -18 },
    chartView: 'face',
    chartX: 37,
    chartY: 41,
  },
  {
    id: 'leftEye',
    label: 'Left Eye',
    shortLabel: 'L Eye',
    group: 'face',
    side: 'left',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.17,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 16 },
      rightHand: { rxDeg: 28, ryDeg: 18, rzDeg: -10 },
    },
    poleTwistBiasDeg: { leftHand: -28, rightHand: 18 },
    chartView: 'face',
    chartX: 63,
    chartY: 41,
  },
  {
    id: 'nose',
    label: 'Nose',
    shortLabel: 'Nose',
    group: 'face',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.16,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 22, ryDeg: -24, rzDeg: 12 },
      rightHand: { rxDeg: 22, ryDeg: 24, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -18, rightHand: 18 },
    chartView: 'face',
    chartX: 50,
    chartY: 50,
  },
  {
    id: 'rightCheek',
    label: 'Right Cheek',
    shortLabel: 'R Cheek',
    group: 'face',
    side: 'right',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.21,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 24, ryDeg: 46, rzDeg: -22 },
      leftHand: { rxDeg: 28, ryDeg: 22, rzDeg: -12 },
    },
    poleTwistBiasDeg: { rightHand: 34, leftHand: -22 },
    chartView: 'face',
    chartX: 28,
    chartY: 57,
  },
  {
    id: 'leftCheek',
    label: 'Left Cheek',
    shortLabel: 'L Cheek',
    group: 'face',
    side: 'left',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.21,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 24, ryDeg: -46, rzDeg: 22 },
      rightHand: { rxDeg: 28, ryDeg: -22, rzDeg: 12 },
    },
    poleTwistBiasDeg: { leftHand: -34, rightHand: 22 },
    chartView: 'face',
    chartX: 72,
    chartY: 57,
  },
  {
    id: 'mouth',
    label: 'Mouth',
    shortLabel: 'Mouth',
    group: 'face',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.18,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 14 },
      rightHand: { rxDeg: 26, ryDeg: 32, rzDeg: -14 },
    },
    poleTwistBiasDeg: { leftHand: -24, rightHand: 24 },
    chartView: 'face',
    chartX: 50,
    chartY: 64,
  },
  {
    id: 'chin',
    label: 'Chin',
    shortLabel: 'Chin',
    group: 'face',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.19,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 38, ryDeg: -28, rzDeg: 18 },
      rightHand: { rxDeg: 38, ryDeg: 28, rzDeg: -18 },
    },
    poleTwistBiasDeg: { leftHand: -20, rightHand: 20 },
    chartView: 'face',
    chartX: 50,
    chartY: 79,
  },

  // --- BODY ---
  {
    id: 'rightShoulder',
    label: 'Right Shoulder',
    shortLabel: 'R Shldr',
    group: 'body',
    side: 'right',
    clearanceMeters: 0.035,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['leftHand'],
    orientationHintDeg: {
      leftHand: { rxDeg: 18, ryDeg: -34, rzDeg: 14 },
    },
    poleTwistBiasDeg: { leftHand: -24 },
    chartView: 'body',
    chartX: 29,
    chartY: 22,
  },
  {
    id: 'leftShoulder',
    label: 'Left Shoulder',
    shortLabel: 'L Shldr',
    group: 'body',
    side: 'left',
    clearanceMeters: 0.035,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['rightHand'],
    orientationHintDeg: {
      rightHand: { rxDeg: 18, ryDeg: 34, rzDeg: -14 },
    },
    poleTwistBiasDeg: { rightHand: 24 },
    chartView: 'body',
    chartX: 71,
    chartY: 22,
  },
  {
    id: 'chest',
    label: 'Chest',
    shortLabel: 'Chest',
    group: 'body',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 16, ryDeg: -42, rzDeg: 14 },
      rightHand: { rxDeg: 16, ryDeg: 42, rzDeg: -14 },
    },
    poleTwistBiasDeg: { leftHand: -18, rightHand: 18 },
    chartView: 'body',
    chartX: 50,
    chartY: 28,
  },
  {
    id: 'belly',
    label: 'Belly',
    shortLabel: 'Belly',
    group: 'body',
    clearanceMeters: 0.04,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 12, ryDeg: -36, rzDeg: 10 },
      rightHand: { rxDeg: 12, ryDeg: 36, rzDeg: -10 },
    },
    poleTwistBiasDeg: { leftHand: -16, rightHand: 16 },
    chartView: 'body',
    chartX: 50,
    chartY: 42,
  },
  {
    id: 'back',
    label: 'Back',
    shortLabel: 'Back',
    group: 'body',
    clearanceMeters: 0.04,
    captureRadiusMeters: 0.26,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: -22, ryDeg: -44, rzDeg: 16 },
      rightHand: { rxDeg: -22, ryDeg: 44, rzDeg: -16 },
    },
    poleTwistBiasDeg: { leftHand: -48, rightHand: 48 },
    chartView: 'body',
    chartX: 86,
    chartY: 26,
  },
  {
    id: 'butt',
    label: 'Seat / Butt',
    shortLabel: 'Seat',
    group: 'body',
    clearanceMeters: 0.042,
    captureRadiusMeters: 0.28,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: -18, ryDeg: -32, rzDeg: 12 },
      rightHand: { rxDeg: -18, ryDeg: 32, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -38, rightHand: 38 },
    chartView: 'body',
    chartX: 62,
    chartY: 56,
  },

  // --- HANDS (clap palm-to-palm!) ---
  {
    id: 'rightPalm',
    label: 'Right Palm',
    shortLabel: 'R Palm',
    group: 'hands',
    side: 'right',
    clearanceMeters: 0.026,
    captureRadiusMeters: 0.26,
    compatibleLimbs: ['leftHand'],
    orientationHintDeg: {
      leftHand: { rxDeg: 14, ryDeg: -56, rzDeg: 10 },
    },
    poleTwistBiasDeg: { leftHand: -22 },
    chartView: 'body',
    chartX: 16,
    chartY: 52,
  },
  {
    id: 'leftPalm',
    label: 'Left Palm',
    shortLabel: 'L Palm',
    group: 'hands',
    side: 'left',
    clearanceMeters: 0.026,
    captureRadiusMeters: 0.26,
    compatibleLimbs: ['rightHand'],
    orientationHintDeg: {
      rightHand: { rxDeg: 14, ryDeg: 56, rzDeg: -10 },
    },
    poleTwistBiasDeg: { rightHand: 22 },
    chartView: 'body',
    chartX: 84,
    chartY: 52,
  },

  // --- FEET ---
  {
    id: 'rightFootSole',
    label: 'Right Foot',
    shortLabel: 'R Foot',
    group: 'feet',
    side: 'right',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['leftFoot', 'rightHand', 'leftHand'],
    chartView: 'body',
    chartX: 37,
    chartY: 88,
  },
  {
    id: 'leftFootSole',
    label: 'Left Foot',
    shortLabel: 'L Foot',
    group: 'feet',
    side: 'left',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['rightFoot', 'leftHand', 'rightHand'],
    chartView: 'body',
    chartX: 63,
    chartY: 88,
  },

  // --- EXTENDED HEAD & FACE PINS (Body Map) ---
  {
    id: 'forehead',
    label: 'Forehead',
    shortLabel: 'Forehead',
    group: 'face',
    bodyZone: 'headFace',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.19,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 32, ryDeg: -22, rzDeg: 14 },
      rightHand: { rxDeg: 32, ryDeg: 22, rzDeg: -14 },
    },
    poleTwistBiasDeg: { leftHand: -24, rightHand: 24 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightTemple',
    label: 'Right Temple',
    shortLabel: 'R Temple',
    group: 'face',
    bodyZone: 'headFace',
    side: 'right',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.18,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 22, ryDeg: 46, rzDeg: -22 },
      leftHand: { rxDeg: 26, ryDeg: 24, rzDeg: -14 },
    },
    poleTwistBiasDeg: { rightHand: 36, leftHand: -24 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftTemple',
    label: 'Left Temple',
    shortLabel: 'L Temple',
    group: 'face',
    bodyZone: 'headFace',
    side: 'left',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.18,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 22, ryDeg: -46, rzDeg: 22 },
      rightHand: { rxDeg: 26, ryDeg: -24, rzDeg: 14 },
    },
    poleTwistBiasDeg: { leftHand: -36, rightHand: 24 },
    chartView: 'bodyMap',
  },
  {
    id: 'noseBridge',
    label: 'Nose Bridge',
    shortLabel: 'Bridge',
    group: 'face',
    bodyZone: 'headFace',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.16,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 24, ryDeg: -24, rzDeg: 12 },
      rightHand: { rxDeg: 24, ryDeg: 24, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -18, rightHand: 18 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightNostril',
    label: 'Right Nostril',
    shortLabel: 'R Nostril',
    group: 'face',
    bodyZone: 'headFace',
    side: 'right',
    clearanceMeters: 0.026,
    captureRadiusMeters: 0.14,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 20, ryDeg: 36, rzDeg: -16 },
      leftHand: { rxDeg: 22, ryDeg: -18, rzDeg: 10 },
    },
    poleTwistBiasDeg: { rightHand: 22, leftHand: -16 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftNostril',
    label: 'Left Nostril',
    shortLabel: 'L Nostril',
    group: 'face',
    bodyZone: 'headFace',
    side: 'left',
    clearanceMeters: 0.026,
    captureRadiusMeters: 0.14,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 20, ryDeg: -36, rzDeg: 16 },
      rightHand: { rxDeg: 22, ryDeg: 18, rzDeg: -10 },
    },
    poleTwistBiasDeg: { leftHand: -22, rightHand: 16 },
    chartView: 'bodyMap',
  },
  {
    id: 'frontNeck',
    label: 'Front Neck / Throat',
    shortLabel: 'Neck',
    group: 'head',
    bodyZone: 'headFace',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.18,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 20, ryDeg: -32, rzDeg: 12 },
      rightHand: { rxDeg: 20, ryDeg: 32, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -20, rightHand: 20 },
    chartView: 'bodyMap',
  },
  {
    id: 'backNeck',
    label: 'Back of Neck / Nape',
    shortLabel: 'Back Neck',
    group: 'head',
    bodyZone: 'headFace',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.2,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 52, ryDeg: -42, rzDeg: 20 },
      rightHand: { rxDeg: 52, ryDeg: 42, rzDeg: -20 },
    },
    poleTwistBiasDeg: { leftHand: -52, rightHand: 52 },
    chartView: 'bodyMap',
  },

  // --- EXTENDED FRONT TORSO & SIDES (Body Map) ---
  {
    id: 'leftChest',
    label: 'Left Chest (Heart)',
    shortLabel: 'L Chest',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'left',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 16, ryDeg: 44, rzDeg: -14 },
      leftHand: { rxDeg: 18, ryDeg: -34, rzDeg: 12 },
    },
    poleTwistBiasDeg: { rightHand: 18, leftHand: -18 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightChest',
    label: 'Right Chest',
    shortLabel: 'R Chest',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'right',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 16, ryDeg: -44, rzDeg: 14 },
      rightHand: { rxDeg: 18, ryDeg: 34, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -18, rightHand: 18 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightUnderarm',
    label: 'Right Underarm',
    shortLabel: 'R Armpit',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'right',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.2,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { leftHand: -20, rightHand: 28 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftUnderarm',
    label: 'Left Underarm',
    shortLabel: 'L Armpit',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'left',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.2,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { rightHand: 20, leftHand: -28 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightHip',
    label: 'Right Hip / Waist',
    shortLabel: 'R Hip',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'right',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      rightHand: { rxDeg: 10, ryDeg: 34, rzDeg: -22 },
      leftHand: { rxDeg: 14, ryDeg: -24, rzDeg: 12 },
    },
    poleTwistBiasDeg: { rightHand: 44, leftHand: -22 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftHip',
    label: 'Left Hip / Waist',
    shortLabel: 'L Hip',
    group: 'body',
    bodyZone: 'torsoFront',
    side: 'left',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    orientationHintDeg: {
      leftHand: { rxDeg: 10, ryDeg: -34, rzDeg: 22 },
      rightHand: { rxDeg: 14, ryDeg: 24, rzDeg: -12 },
    },
    poleTwistBiasDeg: { leftHand: -44, rightHand: 22 },
    chartView: 'bodyMap',
  },

  // --- EXTENDED BACK & SEAT (Body Map) ---
  {
    id: 'rightShoulderBlade',
    label: 'Right Shoulder Blade',
    shortLabel: 'R Wing',
    group: 'body',
    bodyZone: 'torsoBack',
    side: 'right',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { leftHand: -44, rightHand: 48 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftShoulderBlade',
    label: 'Left Shoulder Blade',
    shortLabel: 'L Wing',
    group: 'body',
    bodyZone: 'torsoBack',
    side: 'left',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { rightHand: 44, leftHand: -48 },
    chartView: 'bodyMap',
  },
  {
    id: 'lowerBack',
    label: 'Lower Back',
    shortLabel: 'Low Back',
    group: 'body',
    bodyZone: 'torsoBack',
    clearanceMeters: 0.038,
    captureRadiusMeters: 0.25,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { leftHand: -42, rightHand: 42 },
    chartView: 'bodyMap',
  },
  {
    id: 'rightButtock',
    label: 'Right Buttock',
    shortLabel: 'R Buttock',
    group: 'body',
    bodyZone: 'torsoBack',
    side: 'right',
    clearanceMeters: 0.04,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { rightHand: 36, leftHand: -32 },
    chartView: 'bodyMap',
  },
  {
    id: 'leftButtock',
    label: 'Left Buttock',
    shortLabel: 'L Buttock',
    group: 'body',
    bodyZone: 'torsoBack',
    side: 'left',
    clearanceMeters: 0.04,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    poleTwistBiasDeg: { leftHand: -36, rightHand: 32 },
    chartView: 'bodyMap',
  },

  // --- EXTENDED ARMS & HANDS (Body Map) ---
  {
    id: 'rightElbow',
    label: 'Right Elbow',
    shortLabel: 'R Elbow',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'right',
    clearanceMeters: 0.03,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftElbow',
    label: 'Left Elbow',
    shortLabel: 'L Elbow',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'left',
    clearanceMeters: 0.03,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['rightHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightForearm',
    label: 'Right Forearm',
    shortLabel: 'R Forearm',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'right',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftForearm',
    label: 'Left Forearm',
    shortLabel: 'L Forearm',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'left',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['rightHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightWrist',
    label: 'Right Wrist',
    shortLabel: 'R Wrist',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'right',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.18,
    compatibleLimbs: ['leftHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftWrist',
    label: 'Left Wrist',
    shortLabel: 'L Wrist',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'left',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.18,
    compatibleLimbs: ['rightHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightBackOfHand',
    label: 'Right Back of Hand',
    shortLabel: 'R Back Hand',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'right',
    clearanceMeters: 0.024,
    captureRadiusMeters: 0.18,
    compatibleLimbs: ['leftHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftBackOfHand',
    label: 'Left Back of Hand',
    shortLabel: 'L Back Hand',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'left',
    clearanceMeters: 0.024,
    captureRadiusMeters: 0.18,
    compatibleLimbs: ['rightHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightFingertips',
    label: 'Right Fingertips',
    shortLabel: 'R Fingers',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'right',
    clearanceMeters: 0.02,
    captureRadiusMeters: 0.16,
    compatibleLimbs: ['leftHand'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftFingertips',
    label: 'Left Fingertips',
    shortLabel: 'L Fingers',
    group: 'hands',
    bodyZone: 'armsHands',
    side: 'left',
    clearanceMeters: 0.02,
    captureRadiusMeters: 0.16,
    compatibleLimbs: ['rightHand'],
    chartView: 'bodyMap',
  },

  // --- EXTENDED LEGS & FEET (Body Map) ---
  {
    id: 'rightOuterThigh',
    label: 'Right Outer Thigh',
    shortLabel: 'R Out Thigh',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    chartView: 'bodyMap',
  },
  {
    id: 'leftOuterThigh',
    label: 'Left Outer Thigh',
    shortLabel: 'L Out Thigh',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.036,
    captureRadiusMeters: 0.24,
    compatibleLimbs: HANDS,
    chartView: 'bodyMap',
  },
  {
    id: 'rightInnerThigh',
    label: 'Right Inner Thigh',
    shortLabel: 'R In Thigh',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    chartView: 'bodyMap',
  },
  {
    id: 'leftInnerThigh',
    label: 'Left Inner Thigh',
    shortLabel: 'L In Thigh',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.22,
    compatibleLimbs: HANDS,
    chartView: 'bodyMap',
  },
  {
    id: 'rightKnee',
    label: 'Right Knee',
    shortLabel: 'R Knee',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftKnee',
    label: 'Left Knee',
    shortLabel: 'L Knee',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.034,
    captureRadiusMeters: 0.22,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightShin',
    label: 'Right Shin',
    shortLabel: 'R Shin',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftShin',
    label: 'Left Shin',
    shortLabel: 'L Shin',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.032,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightAnkle',
    label: 'Right Ankle',
    shortLabel: 'R Ankle',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftAnkle',
    label: 'Left Ankle',
    shortLabel: 'L Ankle',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightFootTop',
    label: 'Right Top of Foot',
    shortLabel: 'R Foot Top',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftFootTop',
    label: 'Left Top of Foot',
    shortLabel: 'L Foot Top',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightHeel',
    label: 'Right Heel',
    shortLabel: 'R Heel',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftHeel',
    label: 'Left Heel',
    shortLabel: 'L Heel',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.025,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'rightToeTip',
    label: 'Right Tip of Foot / Toes',
    shortLabel: 'R Toes',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'right',
    clearanceMeters: 0.024,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'leftFoot'],
    chartView: 'bodyMap',
  },
  {
    id: 'leftToeTip',
    label: 'Left Tip of Foot / Toes',
    shortLabel: 'L Toes',
    group: 'feet',
    bodyZone: 'legsFeet',
    side: 'left',
    clearanceMeters: 0.024,
    captureRadiusMeters: 0.2,
    compatibleLimbs: ['leftHand', 'rightHand', 'rightFoot'],
    chartView: 'bodyMap',
  },

  // --- PROPS ---
  {
    id: 'propSurface',
    label: 'Prop Surface',
    shortLabel: 'Prop',
    group: 'prop',
    clearanceMeters: 0.028,
    captureRadiusMeters: 0.34,
    compatibleLimbs: ALL_LIMBS,
    orientationHintDeg: {
      leftHand: { rxDeg: 34, ryDeg: -10, rzDeg: 0 },
      rightHand: { rxDeg: 34, ryDeg: 10, rzDeg: 0 },
      leftFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
      rightFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
    },
    chartView: 'quick',
  },
];

export const CONTACT_ANCHOR_BY_ID: Record<StoryContactAnchorId, ContactAnchorDef> =
  CONTACT_ANCHOR_DEFS.reduce((acc, def) => {
    acc[def.id] = def;
    return acc;
  }, {} as Record<StoryContactAnchorId, ContactAnchorDef>);

export const SMART_SNAP_GROUP_COLORS: Record<ContactAnchorGroup, string> = {
  face: '#FACC15',
  head: '#F97316',
  body: '#EF4444',
  hands: '#FB923C',
  feet: '#F59E0B',
  prop: '#A78BFA',
};

export interface SmartSnapPreview {
  visible: boolean;
  anchorId: StoryContactAnchorId | null;
  label: string;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  /** 0..1 proximity inside capture radius */
  proximity: number;
  /** true while actively dragging and magnetized */
  active: boolean;
  /** Optional world position of the dragged limb end for drawing a subtle magnetic tether */
  tetherFrom: THREE.Vector3 | null;
}

export interface SmartSnapDragInput {
  draggedPart: StoryLimbPinId;
  rawTargetWorld: THREE.Vector3;
  settings: StorySmartSnapSettings;
  resolveBoneWorldPos: (role: RigBoneRole, out: THREE.Vector3) => boolean;
  /** Optional true anatomical palm center resolver so leftPalm/rightPalm use palm center instead of wrist bone */
  resolvePalmWorldPos?: (side: 'left' | 'right', out: THREE.Vector3) => boolean;
  charForwardWorld: THREE.Vector3;
  charRightWorld: THREE.Vector3;
  charUpWorld: THREE.Vector3;
  charScale: number;
  propColliders: readonly ResolvedPropCollider[];
  startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  clamped?: boolean;
}

export interface SmartSnapDragResult {
  snappedWorldPos: THREE.Vector3;
  activeAnchorId: StoryContactAnchorId | null;
  activeLabel: string;
  proximity: number;
  magnetActive: boolean;
  wristPatch: Partial<StoryPuppetJointPose> | null;
  poleTwistBiasDeg: number;
  /** Optional saved custom elbow/knee bend pole in ancestor space */
  customPoleAncestorLocal: [number, number, number] | null;
  /** 0..1 blend weight for customPoleAncestorLocal / matchedCustomJoin */
  customPoleBlend: number;
  /** Active saved custom join matched during hover-snap, if any */
  matchedCustomJoin: StoryCustomSmartSnapJoin | null;
  preview: SmartSnapPreview;
}

// Module-scope zero-GC scratch objects
const _boneA = new THREE.Vector3();
const _boneB = new THREE.Vector3();
const _headPos = new THREE.Vector3();
const _chestPos = new THREE.Vector3();
const _hipsPos = new THREE.Vector3();
const _candPos = new THREE.Vector3();
const _candNorm = new THREE.Vector3();
const _bestPos = new THREE.Vector3();
const _bestNorm = new THREE.Vector3();
const _propLocalPt = new THREE.Vector3();
const _propClosestLocal = new THREE.Vector3();
const _propNormalLocal = new THREE.Vector3();
const _propNormMat = new THREE.Matrix3();
const _outSnapped = new THREE.Vector3();
const _outPreviewPos = new THREE.Vector3();
const _outPreviewNorm = new THREE.Vector3();
const _outTetherFrom = new THREE.Vector3();
const _palmWrist = new THREE.Vector3();
const _palmElbow = new THREE.Vector3();
const _palmAvg = new THREE.Vector3();
const _palmChild = new THREE.Vector3();
const _hcOrigin = new THREE.Vector3();
const _hcRef = new THREE.Vector3();
const _hcSpineDir = new THREE.Vector3();
const _hcChild = new THREE.Vector3();
const _hcAvg = new THREE.Vector3();
const _hcAxis = new THREE.Vector3();
const _hcBestAxis = new THREE.Vector3();
const _hcQuat = new THREE.Quaternion();
const _hcLocalAxes: readonly THREE.Vector3[] = [
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];

/**
 * Computes the true anatomical palm center in world space from a rig's wrist bone (`leftHand`/`rightHand`).
 * - When finger/metacarpal child bones exist (Mixamo/custom GLBs like Nigel), places the palm center
 *   ~55% from wrist toward the base knuckles (middle/index/ring/pinky, excluding thumb).
 * - Otherwise projects distally along the forearm axis (`wrist - elbow`) by ~28% of forearm length.
 * Returns the distance (meters) from wrist pivot to palm center.
 */
export function resolveHandPalmCenterWorld(
  handNode: THREE.Object3D,
  lowerArmNode: THREE.Object3D | null,
  outPalmWorld: THREE.Vector3,
  outDirWorld?: THREE.Vector3
): number {
  handNode.getWorldPosition(_palmWrist);

  let foundCount = 0;
  let middleFound = false;
  _palmAvg.set(0, 0, 0);

  for (let i = 0; i < handNode.children.length; i++) {
    const ch = handNode.children[i];
    const n = (ch.name || '').toLowerCase();
    // Skip thumb / wrist helpers / editor proxies when averaging the palm center
    if (n.includes('thumb') || n.includes('helper') || n.includes('proxy') || n.includes('mesh')) {
      continue;
    }
    ch.getWorldPosition(_palmChild);
    const d = _palmChild.distanceTo(_palmWrist);
    if (d < 0.015 || d > 0.35) continue;

    if (n.includes('middle')) {
      _palmAvg.copy(_palmChild);
      foundCount = 1;
      middleFound = true;
      break;
    }
    if (
      n.includes('index') ||
      n.includes('ring') ||
      n.includes('pinky') ||
      n.includes('little') ||
      n.includes('finger') ||
      n.includes('metacarpal')
    ) {
      _palmAvg.add(_palmChild);
      foundCount++;
    }
  }

  // Fallback: average any reasonable direct Bone child if names are non-standard
  if (foundCount === 0) {
    for (let i = 0; i < handNode.children.length; i++) {
      const ch = handNode.children[i];
      if ((ch as THREE.Bone).isBone !== true) continue;
      ch.getWorldPosition(_palmChild);
      const d = _palmChild.distanceTo(_palmWrist);
      if (d < 0.015 || d > 0.35) continue;
      _palmAvg.add(_palmChild);
      foundCount++;
    }
  }

  if (foundCount > 0) {
    if (!middleFound) _palmAvg.divideScalar(foundCount);
    const span = _palmAvg.distanceTo(_palmWrist);
    const dist = THREE.MathUtils.clamp(span * 0.56, 0.032, 0.14);
    _palmChild.subVectors(_palmAvg, _palmWrist);
    if (_palmChild.lengthSq() > 1e-6) {
      _palmChild.normalize();
      if (outDirWorld) outDirWorld.copy(_palmChild);
      outPalmWorld.copy(_palmWrist).addScaledVector(_palmChild, dist);
      return dist;
    }
  }

  // Forearm axis fallback for rigs without finger bones
  if (lowerArmNode) {
    lowerArmNode.getWorldPosition(_palmElbow);
    _palmChild.subVectors(_palmWrist, _palmElbow);
    const forearmLen = _palmChild.length();
    if (forearmLen > 0.04) {
      _palmChild.divideScalar(forearmLen);
      const dist = THREE.MathUtils.clamp(forearmLen * 0.28, 0.048, 0.11);
      if (outDirWorld) outDirWorld.copy(_palmChild);
      outPalmWorld.copy(_palmWrist).addScaledVector(_palmChild, dist);
      return dist;
    }
  }

  outPalmWorld.copy(_palmWrist);
  if (outDirWorld) outDirWorld.set(0, -1, 0);
  return 0;
}

/**
 * Computes the visual center of a character's actual head/skull in world space,
 * rather than leaving the Head marionette pin down at the neck pivot.
 * - Uses crown/headTop/facial child bones when present in the rig.
 * - Otherwise projects along the head bone's live world-rotated skull axis (matched to the spine
 *   direction so it handles any bone convention and rotates smoothly when nodding/lying down)
 *   by ~40% of the hips-to-head torso span, landing cleanly in the middle/upper head on both
 *   realistic humans and long-necked stylized characters (e.g. Nigel).
 * Returns the distance (meters) from the raw head bone pivot to the resolved head center.
 */
export function resolveHeadCenterWorld(
  headNode: THREE.Object3D,
  neckOrChestNode: THREE.Object3D | null,
  hipsNode: THREE.Object3D | null,
  outHeadWorld: THREE.Vector3,
  outAxisWorld?: THREE.Vector3
): number {
  headNode.getWorldPosition(_hcOrigin);

  // 1) Prefer explicit crown/headTop or facial child bones when the rig provides them
  let foundCount = 0;
  let crownFound = false;
  _hcAvg.set(0, 0, 0);

  for (let i = 0; i < headNode.children.length; i++) {
    const ch = headNode.children[i];
    const n = (ch.name || '').toLowerCase();
    if (n.includes('helper') || n.includes('proxy') || n.includes('mesh') || n.includes('hair')) {
      continue;
    }
    ch.getWorldPosition(_hcChild);
    const d = _hcChild.distanceTo(_hcOrigin);
    if (d < 0.03 || d > 0.55) continue;

    if (
      n.includes('headtop') ||
      n.includes('head_end') ||
      n.includes('headend') ||
      n.includes('crown') ||
      n.includes('skull')
    ) {
      _hcAvg.copy(_hcChild);
      foundCount = 1;
      crownFound = true;
      break;
    }
    if (
      n.includes('eye') ||
      n.includes('ear') ||
      n.includes('nose') ||
      n.includes('snout') ||
      n.includes('muzzle') ||
      n.includes('jaw') ||
      (ch as THREE.Bone).isBone === true
    ) {
      _hcAvg.add(_hcChild);
      foundCount++;
    }
  }

  if (foundCount > 0) {
    if (!crownFound) _hcAvg.divideScalar(foundCount);
    const span = _hcAvg.distanceTo(_hcOrigin);
    const dist = THREE.MathUtils.clamp(span * (crownFound ? 0.58 : 0.72), 0.06, 0.34);
    _hcChild.subVectors(_hcAvg, _hcOrigin);
    if (_hcChild.lengthSq() > 1e-6) {
      _hcChild.normalize();
      if (outAxisWorld) outAxisWorld.copy(_hcChild);
      outHeadWorld.copy(_hcOrigin).addScaledVector(_hcChild, dist);
      return dist;
    }
  }

  // 2) Leaf head bone: resolve skull-up direction from live headNode rotation aligned to spine
  let spineSpan = 0;
  let hasSpineDir = false;
  if (hipsNode) {
    hipsNode.getWorldPosition(_hcRef);
    _hcSpineDir.subVectors(_hcOrigin, _hcRef);
    spineSpan = _hcSpineDir.length();
    if (spineSpan > 0.08) {
      _hcSpineDir.divideScalar(spineSpan);
      hasSpineDir = true;
    }
  }
  if (!hasSpineDir && neckOrChestNode) {
    neckOrChestNode.getWorldPosition(_hcRef);
    _hcSpineDir.subVectors(_hcOrigin, _hcRef);
    const neckSpan = _hcSpineDir.length();
    if (neckSpan > 0.03) {
      _hcSpineDir.divideScalar(neckSpan);
      spineSpan = neckSpan * 2.6;
      hasSpineDir = true;
    }
  }

  headNode.getWorldQuaternion(_hcQuat);
  _hcBestAxis.set(0, 1, 0).applyQuaternion(_hcQuat).normalize();

  if (hasSpineDir) {
    // Pick whichever local bone axis best matches the spine->head direction so Z-up/X-along rigs work too
    let bestDot = _hcBestAxis.dot(_hcSpineDir);
    if (bestDot < 0.35) {
      for (let i = 0; i < _hcLocalAxes.length; i++) {
        _hcAxis.copy(_hcLocalAxes[i]).applyQuaternion(_hcQuat).normalize();
        const dot = _hcAxis.dot(_hcSpineDir);
        if (dot > bestDot) {
          bestDot = dot;
          _hcBestAxis.copy(_hcAxis);
        }
      }
    }
  }

  const dist =
    spineSpan > 0.08
      ? THREE.MathUtils.clamp(spineSpan * 0.4, 0.08, 0.28)
      : 0.16;
  if (outAxisWorld) outAxisWorld.copy(_hcBestAxis);
  outHeadWorld.copy(_hcOrigin).addScaledVector(_hcBestAxis, dist);
  return dist;
}

function smoothstep01(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Resolves a semantic contact anchor's world position & outward unit surface normal
 * from live character bone positions and orientation basis.
 */
export function resolveContactAnchorWorld(
  anchorId: StoryContactAnchorId,
  resolveBoneWorldPos: (role: RigBoneRole, out: THREE.Vector3) => boolean,
  charForwardWorld: THREE.Vector3,
  charRightWorld: THREE.Vector3,
  charUpWorld: THREE.Vector3,
  charScale: number,
  outPos: THREE.Vector3,
  outNormal: THREE.Vector3,
  resolvePalmWorldPos?: (side: 'left' | 'right', out: THREE.Vector3) => boolean,
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>,
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>
): boolean {
  const s = Math.max(0.25, charScale || 1);
  const fwd = charForwardWorld;
  const right = charRightWorld; // character's +X (left side in standard rigFacing +Z)
  const up = charUpWorld;

  const hasHead = resolveBoneWorldPos('head', _headPos);
  const hasChest =
    resolveBoneWorldPos('chest', _chestPos) || resolveBoneWorldPos('spine', _chestPos);
  const hasHips = resolveBoneWorldPos('hips', _hipsPos);

  // Measure head-to-chest span to scale facial offsets gracefully across stylized characters
  let headRadius = 0.135 * s;
  if (hasHead && hasChest) {
    const neckSpan = _headPos.distanceTo(_chestPos);
    if (neckSpan > 0.08 && neckSpan < 1.2) {
      headRadius = THREE.MathUtils.clamp(neckSpan * 0.42, 0.09 * s, 0.28 * s);
    }
  }

  let resolved = false;
  switch (anchorId) {
    // --- HEAD & FACE ---
    case 'crown':
      if (!hasHead) return false;
      outPos.copy(_headPos).addScaledVector(up, headRadius * 1.48);
      outNormal.copy(up).normalize();
      resolved = true;
      break;
    case 'backOfHead':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.65)
        .addScaledVector(fwd, -headRadius * 0.96);
      outNormal.copy(fwd).negate().addScaledVector(up, 0.2).normalize();
      resolved = true;
      break;
    case 'forehead':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.92)
        .addScaledVector(fwd, headRadius * 0.92);
      outNormal.copy(fwd).multiplyScalar(0.92).addScaledVector(up, 0.36).normalize();
      resolved = true;
      break;
    case 'leftTemple':
    case 'rightTemple': {
      if (!hasHead) return false;
      const sign = anchorId === 'leftTemple' ? 1 : -1;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.78)
        .addScaledVector(fwd, headRadius * 0.45)
        .addScaledVector(right, sign * headRadius * 0.82);
      outNormal
        .copy(right)
        .multiplyScalar(sign * 0.88)
        .addScaledVector(fwd, 0.44)
        .normalize();
      resolved = true;
      break;
    }
    case 'leftCheek':
    case 'rightCheek': {
      if (!hasHead) return false;
      const sign = anchorId === 'leftCheek' ? 1 : -1;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.36)
        .addScaledVector(fwd, headRadius * 0.72)
        .addScaledVector(right, sign * headRadius * 0.66);
      outNormal
        .copy(fwd)
        .multiplyScalar(0.68)
        .addScaledVector(right, sign * 0.72)
        .normalize();
      resolved = true;
      break;
    }
    case 'leftEye':
    case 'rightEye': {
      if (!hasHead) return false;
      const sign = anchorId === 'leftEye' ? 1 : -1;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.62)
        .addScaledVector(fwd, headRadius * 0.88)
        .addScaledVector(right, sign * headRadius * 0.32);
      outNormal
        .copy(fwd)
        .multiplyScalar(0.92)
        .addScaledVector(right, sign * 0.28)
        .normalize();
      resolved = true;
      break;
    }
    case 'leftEar':
    case 'rightEar': {
      if (!hasHead) return false;
      const sign = anchorId === 'leftEar' ? 1 : -1;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.56)
        .addScaledVector(right, sign * headRadius * 0.92);
      outNormal.copy(right).multiplyScalar(sign).normalize();
      resolved = true;
      break;
    }
    case 'noseBridge':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.58)
        .addScaledVector(fwd, headRadius * 1.0);
      outNormal.copy(fwd).multiplyScalar(0.94).addScaledVector(up, 0.34).normalize();
      resolved = true;
      break;
    case 'nose':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.48)
        .addScaledVector(fwd, headRadius * 1.08);
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    case 'leftNostril':
    case 'rightNostril': {
      if (!hasHead) return false;
      const sign = anchorId === 'leftNostril' ? 1 : -1;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.43)
        .addScaledVector(fwd, headRadius * 1.04)
        .addScaledVector(right, sign * headRadius * 0.2);
      outNormal
        .copy(fwd)
        .multiplyScalar(0.84)
        .addScaledVector(right, sign * 0.52)
        .addScaledVector(up, -0.14)
        .normalize();
      resolved = true;
      break;
    }
    case 'mouth':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.24)
        .addScaledVector(fwd, headRadius * 1.02);
      outNormal.copy(fwd).addScaledVector(up, -0.06).normalize();
      resolved = true;
      break;
    case 'chin':
      if (!hasHead) return false;
      outPos
        .copy(_headPos)
        .addScaledVector(up, headRadius * 0.04)
        .addScaledVector(fwd, headRadius * 0.94);
      outNormal.copy(fwd).multiplyScalar(0.65).addScaledVector(up, -0.76).normalize();
      resolved = true;
      break;
    case 'frontNeck':
      if (resolveBoneWorldPos('neck', _boneA)) {
        outPos.copy(_boneA).addScaledVector(fwd, 0.065 * s);
      } else if (hasHead && hasChest) {
        outPos.copy(_chestPos).lerp(_headPos, 0.48).addScaledVector(fwd, 0.07 * s);
      } else {
        return false;
      }
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    case 'backNeck':
      if (resolveBoneWorldPos('neck', _boneA)) {
        outPos.copy(_boneA).addScaledVector(fwd, -0.072 * s);
      } else if (hasHead && hasChest) {
        outPos.copy(_chestPos).lerp(_headPos, 0.52).addScaledVector(fwd, -0.075 * s);
      } else {
        return false;
      }
      outNormal.copy(fwd).negate().normalize();
      resolved = true;
      break;

    // --- FRONT TORSO & SIDES ---
    case 'leftShoulder':
    case 'rightShoulder': {
      const sign = anchorId === 'leftShoulder' ? 1 : -1;
      const role: RigBoneRole = anchorId === 'leftShoulder' ? 'leftUpperArm' : 'rightUpperArm';
      if (resolveBoneWorldPos(role, _boneA)) {
        outPos.copy(_boneA).addScaledVector(up, 0.065 * s);
      } else if (hasChest) {
        outPos.copy(_chestPos).addScaledVector(right, sign * 0.19 * s).addScaledVector(up, 0.08 * s);
      } else {
        return false;
      }
      outNormal.copy(up).multiplyScalar(0.75).addScaledVector(right, sign * 0.48).normalize();
      resolved = true;
      break;
    }
    case 'leftUnderarm':
    case 'rightUnderarm': {
      const sign = anchorId === 'leftUnderarm' ? 1 : -1;
      const role: RigBoneRole = anchorId === 'leftUnderarm' ? 'leftUpperArm' : 'rightUpperArm';
      if (resolveBoneWorldPos(role, _boneA)) {
        outPos
          .copy(_boneA)
          .addScaledVector(up, -0.075 * s)
          .addScaledVector(right, -sign * 0.03 * s);
      } else if (hasChest) {
        outPos.copy(_chestPos).addScaledVector(right, sign * 0.15 * s);
      } else {
        return false;
      }
      outNormal.copy(right).multiplyScalar(sign * 0.85).addScaledVector(up, -0.45).normalize();
      resolved = true;
      break;
    }
    case 'chest':
      if (!hasChest) return false;
      outPos.copy(_chestPos).addScaledVector(fwd, 0.145 * s).addScaledVector(up, 0.03 * s);
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    case 'leftChest':
    case 'rightChest': {
      if (!hasChest) return false;
      const sign = anchorId === 'leftChest' ? 1 : -1;
      outPos
        .copy(_chestPos)
        .addScaledVector(fwd, 0.142 * s)
        .addScaledVector(up, 0.035 * s)
        .addScaledVector(right, sign * 0.082 * s);
      outNormal.copy(fwd).multiplyScalar(0.94).addScaledVector(right, sign * 0.28).normalize();
      resolved = true;
      break;
    }
    case 'belly':
      if (hasChest && hasHips) {
        outPos.copy(_hipsPos).lerp(_chestPos, 0.42).addScaledVector(fwd, 0.165 * s);
      } else if (hasHips) {
        outPos.copy(_hipsPos).addScaledVector(up, 0.14 * s).addScaledVector(fwd, 0.165 * s);
      } else {
        return false;
      }
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    case 'leftHip':
    case 'rightHip': {
      if (!hasHips) return false;
      const sign = anchorId === 'leftHip' ? 1 : -1;
      outPos
        .copy(_hipsPos)
        .addScaledVector(right, sign * 0.165 * s)
        .addScaledVector(up, 0.055 * s)
        .addScaledVector(fwd, 0.025 * s);
      outNormal.copy(right).multiplyScalar(sign * 0.92).addScaledVector(fwd, 0.32).normalize();
      resolved = true;
      break;
    }

    // --- BACK & SEAT ---
    case 'leftShoulderBlade':
    case 'rightShoulderBlade': {
      if (!hasChest) return false;
      const sign = anchorId === 'leftShoulderBlade' ? 1 : -1;
      outPos
        .copy(_chestPos)
        .addScaledVector(fwd, -0.135 * s)
        .addScaledVector(up, 0.045 * s)
        .addScaledVector(right, sign * 0.095 * s);
      outNormal.copy(fwd).negate().multiplyScalar(0.9).addScaledVector(right, sign * 0.36).normalize();
      resolved = true;
      break;
    }
    case 'back':
      if (hasChest && hasHips) {
        outPos.copy(_hipsPos).lerp(_chestPos, 0.65).addScaledVector(fwd, -0.135 * s);
      } else if (hasChest) {
        outPos.copy(_chestPos).addScaledVector(fwd, -0.135 * s);
      } else {
        return false;
      }
      outNormal.copy(fwd).negate().normalize();
      resolved = true;
      break;
    case 'lowerBack':
      if (hasChest && hasHips) {
        outPos.copy(_hipsPos).lerp(_chestPos, 0.25).addScaledVector(fwd, -0.13 * s);
      } else if (hasHips) {
        outPos.copy(_hipsPos).addScaledVector(up, 0.09 * s).addScaledVector(fwd, -0.13 * s);
      } else {
        return false;
      }
      outNormal.copy(fwd).negate().normalize();
      resolved = true;
      break;
    case 'butt':
      if (!hasHips) return false;
      outPos.copy(_hipsPos).addScaledVector(fwd, -0.145 * s).addScaledVector(up, -0.06 * s);
      outNormal.copy(fwd).negate().addScaledVector(up, -0.25).normalize();
      resolved = true;
      break;
    case 'leftButtock':
    case 'rightButtock': {
      if (!hasHips) return false;
      const sign = anchorId === 'leftButtock' ? 1 : -1;
      outPos
        .copy(_hipsPos)
        .addScaledVector(fwd, -0.148 * s)
        .addScaledVector(up, -0.065 * s)
        .addScaledVector(right, sign * 0.088 * s);
      outNormal
        .copy(fwd)
        .negate()
        .multiplyScalar(0.88)
        .addScaledVector(right, sign * 0.36)
        .addScaledVector(up, -0.22)
        .normalize();
      resolved = true;
      break;
    }

    // --- ARMS & HANDS ---
    case 'leftElbow':
    case 'rightElbow': {
      const side: 'left' | 'right' = anchorId === 'leftElbow' ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const lowerRole: RigBoneRole = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      if (!resolveBoneWorldPos(lowerRole, _boneA)) return false;
      outPos.copy(_boneA).addScaledVector(fwd, -0.042 * s);
      outNormal.copy(fwd).negate().multiplyScalar(0.82).addScaledVector(right, sign * 0.48).normalize();
      resolved = true;
      break;
    }
    case 'leftForearm':
    case 'rightForearm': {
      const side: 'left' | 'right' = anchorId === 'leftForearm' ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const lowerRole: RigBoneRole = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const handRole: RigBoneRole = side === 'left' ? 'leftHand' : 'rightHand';
      if (!resolveBoneWorldPos(lowerRole, _boneA) || !resolveBoneWorldPos(handRole, _boneB)) {
        return false;
      }
      outPos.copy(_boneA).lerp(_boneB, 0.5).addScaledVector(right, sign * 0.036 * s);
      outNormal.copy(right).multiplyScalar(sign * 0.85).addScaledVector(fwd, 0.4).normalize();
      resolved = true;
      break;
    }
    case 'leftWrist':
    case 'rightWrist': {
      const side: 'left' | 'right' = anchorId === 'leftWrist' ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const handRole: RigBoneRole = side === 'left' ? 'leftHand' : 'rightHand';
      if (!resolveBoneWorldPos(handRole, _boneA)) return false;
      outPos.copy(_boneA);
      outNormal.copy(right).multiplyScalar(sign * 0.72).addScaledVector(fwd, 0.55).normalize();
      resolved = true;
      break;
    }
    case 'leftPalm':
    case 'rightPalm': {
      const side: 'left' | 'right' = anchorId === 'leftPalm' ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const handRole: RigBoneRole = side === 'left' ? 'leftHand' : 'rightHand';
      const gotPalm = resolvePalmWorldPos ? resolvePalmWorldPos(side, _boneA) : false;
      if (!gotPalm && !resolveBoneWorldPos(handRole, _boneA)) return false;
      // Offset slightly inward toward body center plane so real palm centers meet squarely when clapping
      outNormal.copy(right).multiplyScalar(-sign).addScaledVector(fwd, 0.25).normalize();
      outPos.copy(_boneA).addScaledVector(outNormal, 0.012 * s);
      resolved = true;
      break;
    }
    case 'leftBackOfHand':
    case 'rightBackOfHand': {
      const side: 'left' | 'right' = anchorId === 'leftBackOfHand' ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const handRole: RigBoneRole = side === 'left' ? 'leftHand' : 'rightHand';
      const gotPalm = resolvePalmWorldPos ? resolvePalmWorldPos(side, _boneA) : false;
      if (!gotPalm && !resolveBoneWorldPos(handRole, _boneA)) return false;
      outNormal.copy(right).multiplyScalar(sign).addScaledVector(fwd, -0.2).normalize();
      outPos.copy(_boneA).addScaledVector(outNormal, 0.022 * s);
      resolved = true;
      break;
    }
    case 'leftFingertips':
    case 'rightFingertips': {
      const side: 'left' | 'right' = anchorId === 'leftFingertips' ? 'left' : 'right';
      const handRole: RigBoneRole = side === 'left' ? 'leftHand' : 'rightHand';
      const hasWrist = resolveBoneWorldPos(handRole, _boneB);
      const gotPalm = resolvePalmWorldPos ? resolvePalmWorldPos(side, _boneA) : false;
      if (gotPalm && hasWrist) {
        _candPos.subVectors(_boneA, _boneB);
        const palmDist = _candPos.length();
        if (palmDist > 0.015) {
          _candPos.divideScalar(palmDist);
          outPos.copy(_boneA).addScaledVector(_candPos, palmDist * 1.15);
          outNormal.copy(_candPos);
        } else {
          outPos.copy(_boneA).addScaledVector(up, -0.075 * s);
          outNormal.copy(up).negate();
        }
      } else if (hasWrist) {
        outPos.copy(_boneB).addScaledVector(up, -0.14 * s);
        outNormal.copy(up).negate();
      } else {
        return false;
      }
      resolved = true;
      break;
    }

    // --- LEGS & FEET ---
    case 'leftOuterThigh':
    case 'rightOuterThigh':
    case 'leftInnerThigh':
    case 'rightInnerThigh': {
      const isLeft = anchorId === 'leftOuterThigh' || anchorId === 'leftInnerThigh';
      const isOuter = anchorId === 'leftOuterThigh' || anchorId === 'rightOuterThigh';
      const sign = isLeft ? 1 : -1;
      const sideSign = isOuter ? sign : -sign;
      const upperRole: RigBoneRole = isLeft ? 'leftUpperLeg' : 'rightUpperLeg';
      const lowerRole: RigBoneRole = isLeft ? 'leftLowerLeg' : 'rightLowerLeg';
      if (!resolveBoneWorldPos(upperRole, _boneA) || !resolveBoneWorldPos(lowerRole, _boneB)) {
        return false;
      }
      outPos
        .copy(_boneA)
        .lerp(_boneB, 0.46)
        .addScaledVector(right, sideSign * 0.078 * s)
        .addScaledVector(fwd, 0.025 * s);
      outNormal.copy(right).multiplyScalar(sideSign * 0.92).addScaledVector(fwd, 0.32).normalize();
      resolved = true;
      break;
    }
    case 'leftKnee':
    case 'rightKnee': {
      const lowerRole: RigBoneRole = anchorId === 'leftKnee' ? 'leftLowerLeg' : 'rightLowerLeg';
      if (!resolveBoneWorldPos(lowerRole, _boneA)) return false;
      outPos.copy(_boneA).addScaledVector(fwd, 0.068 * s);
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    }
    case 'leftShin':
    case 'rightShin': {
      const lowerRole: RigBoneRole = anchorId === 'leftShin' ? 'leftLowerLeg' : 'rightLowerLeg';
      const footRole: RigBoneRole = anchorId === 'leftShin' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(lowerRole, _boneA) || !resolveBoneWorldPos(footRole, _boneB)) {
        return false;
      }
      outPos.copy(_boneA).lerp(_boneB, 0.5).addScaledVector(fwd, 0.056 * s);
      outNormal.copy(fwd).normalize();
      resolved = true;
      break;
    }
    case 'leftAnkle':
    case 'rightAnkle': {
      const sideSign = anchorId === 'leftAnkle' ? 1 : -1;
      const footRole: RigBoneRole = anchorId === 'leftAnkle' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(footRole, _boneB)) return false;
      outPos.copy(_boneB).addScaledVector(up, 0.045 * s).addScaledVector(right, sideSign * 0.036 * s);
      outNormal.copy(right).multiplyScalar(sideSign * 0.84).addScaledVector(fwd, 0.45).normalize();
      resolved = true;
      break;
    }
    case 'leftFootTop':
    case 'rightFootTop': {
      const footRole: RigBoneRole = anchorId === 'leftFootTop' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(footRole, _boneB)) return false;
      outPos.copy(_boneB).addScaledVector(fwd, 0.075 * s).addScaledVector(up, 0.015 * s);
      outNormal.copy(up).multiplyScalar(0.88).addScaledVector(fwd, 0.44).normalize();
      resolved = true;
      break;
    }
    case 'leftHeel':
    case 'rightHeel': {
      const footRole: RigBoneRole = anchorId === 'leftHeel' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(footRole, _boneB)) return false;
      outPos.copy(_boneB).addScaledVector(fwd, -0.055 * s).addScaledVector(up, -0.018 * s);
      outNormal.copy(fwd).negate().multiplyScalar(0.88).addScaledVector(up, -0.36).normalize();
      resolved = true;
      break;
    }
    case 'leftFootSole':
    case 'rightFootSole': {
      const footRole: RigBoneRole = anchorId === 'leftFootSole' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(footRole, _boneB)) return false;
      outPos.copy(_boneB).addScaledVector(up, -0.02 * s);
      outNormal.copy(up).normalize();
      resolved = true;
      break;
    }
    case 'leftToeTip':
    case 'rightToeTip': {
      const footRole: RigBoneRole = anchorId === 'leftToeTip' ? 'leftFoot' : 'rightFoot';
      if (!resolveBoneWorldPos(footRole, _boneB)) return false;
      outPos.copy(_boneB).addScaledVector(fwd, 0.16 * s).addScaledVector(up, -0.015 * s);
      outNormal.copy(fwd).multiplyScalar(0.92).addScaledVector(up, 0.25).normalize();
      resolved = true;
      break;
    }
    case 'propSurface':
      return false;
  }

  if (resolved && anchorOffsets) {
    const customOff = anchorOffsets[anchorId];
    if (customOff && Array.isArray(customOff) && customOff.length >= 3) {
      const ox = Number.isFinite(customOff[0]) ? customOff[0] : 0;
      const oy = Number.isFinite(customOff[1]) ? customOff[1] : 0;
      const oz = Number.isFinite(customOff[2]) ? customOff[2] : 0;
      if (ox !== 0 || oy !== 0 || oz !== 0) {
        outPos
          .addScaledVector(right, ox * s)
          .addScaledVector(up, oy * s)
          .addScaledVector(fwd, oz * s);
      }
    }
  }
  if (resolved && anchorNormals) {
    const customN = anchorNormals[anchorId];
    if (customN && Array.isArray(customN) && customN.length >= 3) {
      const nx = Number.isFinite(customN[0]) ? customN[0] : 0;
      const ny = Number.isFinite(customN[1]) ? customN[1] : 0;
      const nz = Number.isFinite(customN[2]) ? customN[2] : 0;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-4) {
        outNormal
          .set(0, 0, 0)
          .addScaledVector(right, nx / nLen)
          .addScaledVector(up, ny / nLen)
          .addScaledVector(fwd, nz / nLen)
          .normalize();
      }
    }
  }
  return resolved;
}

/**
 * Finds the closest surface point and outward unit normal on any active prop collider.
 * Supports box, sphere, and oriented cylinder colliders.
 */
export function resolveNearestPropSurfaceAnchor(
  pointWorld: THREE.Vector3,
  propColliders: readonly ResolvedPropCollider[],
  maxDist: number,
  outPos: THREE.Vector3,
  outNormal: THREE.Vector3
): string | null {
  let bestDistSq = maxDist * maxDist;
  let bestId: string | null = null;

  for (let i = 0; i < propColliders.length; i++) {
    const col = propColliders[i];
    _propLocalPt.copy(pointWorld).applyMatrix4(col.invWorldMatrix);
    const hx = Math.max(0.02, col.halfExtents.x);
    const hy = Math.max(0.02, col.halfExtents.y);
    const hz = Math.max(0.02, col.halfExtents.z);

    if (col.shape === 'sphere') {
      const r = Math.max(hx, hy, hz);
      const len = _propLocalPt.length();
      if (len > 1e-4) {
        _propNormalLocal.copy(_propLocalPt).divideScalar(len);
      } else {
        _propNormalLocal.set(0, 1, 0);
      }
      _propClosestLocal.copy(_propNormalLocal).multiplyScalar(r);
    } else if (col.shape === 'cylinder') {
      const axis = col.axis ?? 'y';
      if (axis === 'x') {
        const rad = Math.max(hy, hz);
        const radLen = Math.hypot(_propLocalPt.y, _propLocalPt.z);
        const clampedX = THREE.MathUtils.clamp(_propLocalPt.x, -hx, hx);
        const onCap = Math.abs(_propLocalPt.x) > hx && radLen <= rad;
        if (onCap) {
          _propClosestLocal.set(clampedX, _propLocalPt.y, _propLocalPt.z);
          _propNormalLocal.set(_propLocalPt.x >= 0 ? 1 : -1, 0, 0);
        } else {
          const ny = radLen > 1e-4 ? _propLocalPt.y / radLen : 1;
          const nz = radLen > 1e-4 ? _propLocalPt.z / radLen : 0;
          _propClosestLocal.set(clampedX, ny * rad, nz * rad);
          _propNormalLocal.set(0, ny, nz);
        }
      } else if (axis === 'z') {
        const rad = Math.max(hx, hy);
        const radLen = Math.hypot(_propLocalPt.x, _propLocalPt.y);
        const clampedZ = THREE.MathUtils.clamp(_propLocalPt.z, -hz, hz);
        const onCap = Math.abs(_propLocalPt.z) > hz && radLen <= rad;
        if (onCap) {
          _propClosestLocal.set(_propLocalPt.x, _propLocalPt.y, clampedZ);
          _propNormalLocal.set(0, 0, _propLocalPt.z >= 0 ? 1 : -1);
        } else {
          const nx = radLen > 1e-4 ? _propLocalPt.x / radLen : 0;
          const ny = radLen > 1e-4 ? _propLocalPt.y / radLen : 1;
          _propClosestLocal.set(nx * rad, ny * rad, clampedZ);
          _propNormalLocal.set(nx, ny, 0);
        }
      } else {
        const rad = Math.max(hx, hz);
        const radLen = Math.hypot(_propLocalPt.x, _propLocalPt.z);
        const clampedY = THREE.MathUtils.clamp(_propLocalPt.y, -hy, hy);
        const onCap = Math.abs(_propLocalPt.y) > hy && radLen <= rad;
        if (onCap) {
          _propClosestLocal.set(_propLocalPt.x, clampedY, _propLocalPt.z);
          _propNormalLocal.set(0, _propLocalPt.y >= 0 ? 1 : -1, 0);
        } else {
          const nx = radLen > 1e-4 ? _propLocalPt.x / radLen : 0;
          const nz = radLen > 1e-4 ? _propLocalPt.z / radLen : 1;
          _propClosestLocal.set(nx * rad, clampedY, nz * rad);
          _propNormalLocal.set(nx, 0, nz);
        }
      }
    } else {
      // Box collider: closest point on box shell + outward dominant face normal
      const cx = THREE.MathUtils.clamp(_propLocalPt.x, -hx, hx);
      const cy = THREE.MathUtils.clamp(_propLocalPt.y, -hy, hy);
      const cz = THREE.MathUtils.clamp(_propLocalPt.z, -hz, hz);
      const dx = _propLocalPt.x - cx;
      const dy = _propLocalPt.y - cy;
      const dz = _propLocalPt.z - cz;
      const outsideSq = dx * dx + dy * dy + dz * dz;
      if (outsideSq > 1e-6) {
        _propClosestLocal.set(cx, cy, cz);
        _propNormalLocal.set(dx, dy, dz).normalize();
      } else {
        // Point is inside box: project out along shallowest axis
        const penX = hx - Math.abs(_propLocalPt.x);
        const penY = hy - Math.abs(_propLocalPt.y);
        const penZ = hz - Math.abs(_propLocalPt.z);
        if (penY <= penX && penY <= penZ) {
          const s = _propLocalPt.y >= 0 ? 1 : -1;
          _propClosestLocal.set(cx, s * hy, cz);
          _propNormalLocal.set(0, s, 0);
        } else if (penX <= penZ) {
          const s = _propLocalPt.x >= 0 ? 1 : -1;
          _propClosestLocal.set(s * hx, cy, cz);
          _propNormalLocal.set(s, 0, 0);
        } else {
          const s = _propLocalPt.z >= 0 ? 1 : -1;
          _propClosestLocal.set(cx, cy, s * hz);
          _propNormalLocal.set(0, 0, s);
        }
      }
    }

    _candPos.copy(_propClosestLocal).applyMatrix4(col.worldMatrix);
    const dSq = _candPos.distanceToSquared(pointWorld);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = col.itemId;
      outPos.copy(_candPos);
      _propNormMat.setFromMatrix4(col.worldMatrix);
      outNormal.copy(_propNormalLocal).applyMatrix3(_propNormMat).normalize();
    }
  }

  return bestId;
}

function clampPartEuler(
  partId: StoryPuppetPartId,
  rx: number,
  ry: number,
  rz: number,
  clamped: boolean
): { rxDeg: number; ryDeg: number; rzDeg: number } {
  const def = STORY_PUPPET_PARTS.find((p) => p.id === partId);
  if (!def || !clamped) {
    return { rxDeg: r1(rx), ryDeg: r1(ry), rzDeg: r1(rz) };
  }
  return {
    rxDeg: r1(THREE.MathUtils.clamp(rx, def.limitsDeg.rx[0], def.limitsDeg.rx[1])),
    ryDeg: r1(THREE.MathUtils.clamp(ry, def.limitsDeg.ry[0], def.limitsDeg.ry[1])),
    rzDeg: r1(THREE.MathUtils.clamp(rz, def.limitsDeg.rz[0], def.limitsDeg.rz[1])),
  };
}

/**
 * Evaluates magnetic Smart Snap for a dragged extremity (hand or foot).
 * - When `targetAnchor` is a specific ID, strictly isolates THAT single target (zero magnet fighting).
 * - When `targetAnchor` is `'auto'`, selects the closest compatible anchor inside capture range.
 * - Smoothly blends position, surface-normal wrist/ankle orientation, and elbow/knee pole bias.
 */
export function evaluateSmartSnapDrag(input: SmartSnapDragInput): SmartSnapDragResult {
  const {
    draggedPart,
    rawTargetWorld,
    settings,
    resolveBoneWorldPos,
    resolvePalmWorldPos,
    charForwardWorld,
    charRightWorld,
    charUpWorld,
    charScale,
    propColliders,
    startPoseMap,
    clamped = true,
  } = input;

  _outSnapped.copy(rawTargetWorld);
  const s = Math.max(0.25, charScale || 1);
  const emptyPreview: SmartSnapPreview = {
    visible: false,
    anchorId: null,
    label: '',
    position: _outPreviewPos.set(0, 0, 0),
    normal: _outPreviewNorm.set(0, 1, 0),
    proximity: 0,
    active: false,
    tetherFrom: null,
  };

  if (!settings.enabled || !settings.targetAnchor || settings.strength <= 0.005) {
    return {
      snappedWorldPos: _outSnapped,
      activeAnchorId: null,
      activeLabel: '',
      proximity: 0,
      magnetActive: false,
      wristPatch: null,
      poleTwistBiasDeg: 0,
      customPoleAncestorLocal: null,
      customPoleBlend: 0,
      matchedCustomJoin: null,
      preview: emptyPreview,
    };
  }

  let bestDef: ContactAnchorDef | null = null;
  let bestDist = Infinity;
  let bestCustomJoin: StoryCustomSmartSnapJoin | null = null;

  if (settings.targetAnchor === 'auto') {
    for (let i = 0; i < CONTACT_ANCHOR_DEFS.length; i++) {
      const def = CONTACT_ANCHOR_DEFS[i];
      if (!def.compatibleLimbs.includes(draggedPart)) continue;
      let candCustom: StoryCustomSmartSnapJoin | null = null;
      if (def.id === 'propSurface') {
        const hitProp = resolveNearestPropSurfaceAnchor(
          rawTargetWorld,
          propColliders,
          def.captureRadiusMeters * s * 1.15,
          _candPos,
          _candNorm
        );
        if (!hitProp) continue;
      } else {
        const ok = resolveContactAnchorWorld(
          def.id,
          resolveBoneWorldPos,
          charForwardWorld,
          charRightWorld,
          charUpWorld,
          s,
          _candPos,
          _candNorm,
          resolvePalmWorldPos,
          settings.anchorOffsets
        );
        if (!ok) continue;
        candCustom = settings.customJoins?.[getCustomJoinKey(def.id, draggedPart)] ?? null;
        if (candCustom) {
          resolveCustomJoinWorldTarget(
            _candPos,
            candCustom,
            charRightWorld,
            charUpWorld,
            charForwardWorld,
            s,
            _candPos
          );
        }
      }
      const d = rawTargetWorld.distanceTo(_candPos);
      const radius = def.captureRadiusMeters * s * 1.1;
      if (d < radius && d < bestDist) {
        bestDist = d;
        bestDef = def;
        bestCustomJoin = candCustom;
        _bestPos.copy(_candPos);
        _bestNorm.copy(_candNorm);
      }
    }
  } else {
    const def = CONTACT_ANCHOR_BY_ID[settings.targetAnchor];
    if (def && def.compatibleLimbs.includes(draggedPart)) {
      let ok = false;
      let candCustom: StoryCustomSmartSnapJoin | null = null;
      if (def.id === 'propSurface') {
        ok = Boolean(
          resolveNearestPropSurfaceAnchor(
            rawTargetWorld,
            propColliders,
            Math.max(1.2, def.captureRadiusMeters * s * 4.5),
            _candPos,
            _candNorm
          )
        );
      } else {
        ok = resolveContactAnchorWorld(
          def.id,
          resolveBoneWorldPos,
          charForwardWorld,
          charRightWorld,
          charUpWorld,
          s,
          _candPos,
          _candNorm,
          resolvePalmWorldPos,
          settings.anchorOffsets
        );
        if (ok) {
          candCustom = settings.customJoins?.[getCustomJoinKey(def.id, draggedPart)] ?? null;
          if (candCustom) {
            resolveCustomJoinWorldTarget(
              _candPos,
              candCustom,
              charRightWorld,
              charUpWorld,
              charForwardWorld,
              s,
              _candPos
            );
          }
        }
      }
      if (ok) {
        bestDef = def;
        bestCustomJoin = candCustom;
        bestDist = rawTargetWorld.distanceTo(_candPos);
        _bestPos.copy(_candPos);
        _bestNorm.copy(_candNorm);
      }
    }
  }

  if (!bestDef) {
    return {
      snappedWorldPos: _outSnapped,
      activeAnchorId: null,
      activeLabel: '',
      proximity: 0,
      magnetActive: false,
      wristPatch: null,
      poleTwistBiasDeg: 0,
      customPoleAncestorLocal: null,
      customPoleBlend: 0,
      matchedCustomJoin: null,
      preview: emptyPreview,
    };
  }

  const radius = bestDef.captureRadiusMeters * s;
  const rawProx = radius > 1e-4 ? 1 - bestDist / radius : 1;
  const proximity = smoothstep01(rawProx);
  const blend = proximity * THREE.MathUtils.clamp(settings.strength, 0, 1);

  _outPreviewPos.copy(_bestPos);
  _outPreviewNorm.copy(_bestNorm);

  let wristPatch: Partial<StoryPuppetJointPose> | null = null;
  let poleTwistBiasDeg = 0;
  let customPoleAncestorLocal: [number, number, number] | null = null;
  let customPoleBlend = 0;

  if (blend > 0.01) {
    if (bestCustomJoin) {
      // Saved manual join already encodes the user's exact desired clearance, wrist angle, & elbow/knee arc
      _candPos.copy(_bestPos);
      _outSnapped.lerp(_candPos, blend);

      const base = startPoseMap?.[draggedPart] ?? EMPTY_PUPPET_JOINT_POSE;
      const rx = THREE.MathUtils.lerp(base.rxDeg, bestCustomJoin.wristPose.rxDeg, blend);
      const ry = THREE.MathUtils.lerp(base.ryDeg, bestCustomJoin.wristPose.ryDeg, blend);
      const rz = THREE.MathUtils.lerp(base.rzDeg, bestCustomJoin.wristPose.rzDeg, blend);
      wristPatch = clampPartEuler(draggedPart, rx, ry, rz, clamped);

      customPoleAncestorLocal = bestCustomJoin.poleAncestorLocal;
      customPoleBlend = blend;
      poleTwistBiasDeg = 0;
    } else {
      // Contact point rests cleanly outside skin along the anchor's outward normal
      _candPos.copy(_bestPos).addScaledVector(_bestNorm, bestDef.clearanceMeters * s);
      _outSnapped.lerp(_candPos, blend);

      // Smoothly turn wrist/palm inward to match the target surface normal + anatomical hint
      const hint = bestDef.orientationHintDeg?.[draggedPart];
      if (hint) {
        const base = startPoseMap?.[draggedPart] ?? EMPTY_PUPPET_JOINT_POSE;
        const rx = THREE.MathUtils.lerp(base.rxDeg, hint.rxDeg, blend);
        const ry = THREE.MathUtils.lerp(base.ryDeg, hint.ryDeg, blend);
        const rz = THREE.MathUtils.lerp(base.rzDeg, hint.rzDeg, blend);
        wristPatch = clampPartEuler(draggedPart, rx, ry, rz, clamped);
      }

      const poleHint = bestDef.poleTwistBiasDeg?.[draggedPart] ?? 0;
      poleTwistBiasDeg = r1(poleHint * blend);
    }
  }

  const showPreview =
    settings.showTargetGuide !== false || proximity > 0.02;

  return {
    snappedWorldPos: _outSnapped,
    activeAnchorId: bestDef.id,
    activeLabel: bestDef.shortLabel,
    proximity,
    magnetActive: blend > 0.04,
    wristPatch,
    poleTwistBiasDeg,
    customPoleAncestorLocal,
    customPoleBlend,
    matchedCustomJoin: blend > 0.01 ? bestCustomJoin : null,
    preview: {
      visible: showPreview,
      anchorId: bestDef.id,
      label: bestDef.shortLabel,
      position: _outPreviewPos,
      normal: _outPreviewNorm,
      proximity,
      active: blend > 0.04,
      tetherFrom: blend > 0.04 ? _outTetherFrom.copy(_outSnapped) : null,
    },
  };
}

export interface SmartSnapCounterbalanceInput {
  draggedPart: StoryLimbPinId;
  targetCharPos: THREE.Vector3;
  startCharPos: THREE.Vector3;
  startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  clamped?: boolean;
}

/**
 * Scoped Live Poser grounded counterbalance:
 * - Pulling a hand out subtly counterbalances the chest & opposite shoulder so the character feels alive.
 * - Lifting a foot keeps weight centered over the standing leg (subtle hip sway + opposite leg anchor
 *   compensation) WITHOUT mutating manual limb pins anywhere else in the app.
 */
export function computeSmartSnapCounterbalancePatch(
  input: SmartSnapCounterbalanceInput
): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> {
  const { draggedPart, targetCharPos, startCharPos, startPoseMap, clamped = true } = input;
  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};

  // Standing counterbalance pauses when seated or lying down so grounded hips/spine never snap upright
  if (isPuppetPoseSeatedOrReclined(startPoseMap)) return patch;

  const dx = targetCharPos.x - startCharPos.x;
  const dy = targetCharPos.y - startCharPos.y;
  const dz = targetCharPos.z - startCharPos.z;
  const mag = Math.hypot(dx, dy, dz);
  if (mag < 0.01) return patch;

  const baseOf = (id: StoryPuppetPartId): StoryPuppetJointPose => ({
    ...EMPTY_PUPPET_JOINT_POSE,
    ...(startPoseMap?.[id] ?? {}),
  });

  if (draggedPart === 'leftHand' || draggedPart === 'rightHand') {
    const isLeft = draggedPart === 'leftHand';
    const sideSign = isLeft ? 1 : -1;
    const oppShoulderId: StoryPuppetPartId = isLeft ? 'rightShoulder' : 'leftShoulder';
    const oppBase = baseOf(oppShoulderId);
    const chestBase = baseOf('chest');

    // Subtle opposite shoulder counterbalance + light lean against forward/lateral pull
    const reachAmt = THREE.MathUtils.clamp(mag / 0.45, 0, 1);
    const oppRz = oppBase.rzDeg - THREE.MathUtils.clamp(dy * 18, -10, 12) * sideSign * reachAmt;
    const oppRy = oppBase.ryDeg + THREE.MathUtils.clamp(dz * 14, -10, 10) * sideSign * reachAmt;
    patch[oppShoulderId] = clampPartEuler(oppShoulderId, oppBase.rxDeg, oppRy, oppRz, clamped);

    const counterPitch = THREE.MathUtils.clamp(-dz * 10, -8, 8) * reachAmt;
    const counterRoll = THREE.MathUtils.clamp(dx * 12, -8, 8) * reachAmt;
    patch.chest = clampPartEuler(
      'chest',
      chestBase.rxDeg + counterPitch,
      chestBase.ryDeg,
      chestBase.rzDeg + counterRoll,
      clamped
    );
    return patch;
  }

  // Foot lift -> shift weight naturally over standing leg & gently counteract torso lean
  const isLeftFoot = draggedPart === 'leftFoot';
  const standingSideSign = isLeftFoot ? -1 : 1; // left foot up -> shift right (-X in +Z facing)
  const liftAmt = THREE.MathUtils.clamp(Math.max(0, dy) / 0.35, 0, 1);
  if (liftAmt > 0.02) {
    const hipsBase = baseOf('hips');
    const torsoBase = baseOf('torso');
    const oppLegId: StoryPuppetPartId = isLeftFoot ? 'rightLeg' : 'leftLeg';
    const oppFootId: StoryPuppetPartId = isLeftFoot ? 'rightFoot' : 'leftFoot';
    const oppLegBase = baseOf(oppLegId);
    const oppFootBase = baseOf(oppFootId);

    const hipShiftX = THREE.MathUtils.clamp(standingSideSign * 0.075 * liftAmt, -0.1, 0.1);
    const hipRoll = standingSideSign * 4.5 * liftAmt;
    patch.hips = {
      ...clampPartEuler('hips', hipsBase.rxDeg, hipsBase.ryDeg, hipsBase.rzDeg + hipRoll, clamped),
      offsetX: r3(THREE.MathUtils.clamp(hipsBase.offsetX + hipShiftX, -1.2, 1.2)),
      offsetY: r3(hipsBase.offsetY),
      offsetZ: r3(hipsBase.offsetZ),
    };

    // Counter-tilt upper body upright over the standing foot
    patch.torso = clampPartEuler(
      'torso',
      torsoBase.rxDeg - dz * 12 * liftAmt,
      torsoBase.ryDeg,
      torsoBase.rzDeg - hipRoll * 1.15,
      clamped
    );

    // Keep standing leg rooted perpendicular & sole level on the ground without creating a manual pin
    patch[oppLegId] = clampPartEuler(
      oppLegId,
      oppLegBase.rxDeg,
      oppLegBase.ryDeg,
      oppLegBase.rzDeg - hipRoll * 0.65,
      clamped
    );
    patch[oppFootId] = clampPartEuler(
      oppFootId,
      oppFootBase.rxDeg,
      oppFootBase.ryDeg,
      oppFootBase.rzDeg + hipRoll * 0.25,
      clamped
    );
  }

  return patch;
}

export interface PostureContinuumInput {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  /** True when the drag started from an already lowered/reclined pose so pulling back up restores standing cleanly */
  wasLoweredOrReclined?: boolean;
  /** Optional part being dragged so chest/head pulls add a subtle natural upper-body lead */
  draggedPart?: 'hips' | 'torso' | 'chest' | 'head';
}

export interface PostureContinuumResult {
  stage: StoryPostureStage;
  squatT: number;
  sitT: number;
  lieT: number;
  patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
}

/**
 * Phase 2 — Single-Drag Posture Continuum (Stand -> Squat -> Sit -> Lie Down):
 * Pulling hips, torso, chest, or head straight down smoothly squats then sits with knees folding & soles planted.
 * Pulling down AND backward (or all the way down to the floor) smoothly reclines onto the back with feet tipping back naturally.
 * Pulling back up from a seated or lying pose smoothly restores standing.
 */
export function evaluatePostureContinuum(
  input: PostureContinuumInput
): PostureContinuumResult {
  const { offsetX, offsetY, offsetZ, wasLoweredOrReclined = false, draggedPart = 'hips' } = input;
  const down = Math.max(0, -offsetY);
  const back = Math.max(0, -offsetZ);

  const squatT = smoothstep01((down - 0.04) / 0.24);
  const sitT = smoothstep01((down - 0.24) / 0.24);
  // Allow lying down either by pulling down+back (side/3-quarter view or Shift depth)
  // OR by pulling all the way down past sitting depth (front camera where drag is vertical).
  const lieFromBack =
    smoothstep01((down - 0.2) / 0.26) * smoothstep01((back - 0.05) / 0.24);
  const lieFromDeepDown = smoothstep01((down - 0.56) / 0.26);
  const lieT = Math.max(lieFromBack, lieFromDeepDown);

  const stage: StoryPostureStage =
    lieT > 0.32
      ? 'lie'
      : sitT > 0.45
      ? 'sit'
      : squatT > 0.22
      ? 'squat'
      : 'stand';

  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};

  if (squatT <= 0.005 && sitT <= 0.005 && lieT <= 0.005) {
    if (wasLoweredOrReclined) {
      return {
        stage: 'stand',
        squatT: 0,
        sitT: 0,
        lieT: 0,
        patch: {
          hips: {
            rxDeg: 0,
            ryDeg: 0,
            rzDeg: 0,
            offsetX: r3(offsetX),
            offsetY: r3(Math.max(0, offsetY)),
            offsetZ: r3(offsetZ),
          },
          torso: { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
          chest: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          neck: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          head: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          leftLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          rightLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          leftLowerLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          rightLowerLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          leftFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          rightFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          leftArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          rightArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          leftLowerArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
          rightLowerArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        },
      };
    }
    return { stage, squatT, sitT, lieT, patch };
  }

  // Mutually normalized weights: squat fades into sit, sit fades into lie
  const wStand = 1 - squatT;
  const wSquat = squatT * (1 - sitT) * (1 - lieT);
  const wSit = sitT * (1 - lieT);
  const wLie = lieT;
  const wSum = Math.max(1e-4, wStand + wSquat + wSit + wLie);

  const mix = (stand: number, squat: number, sit: number, lie: number) =>
    r1((stand * wStand + squat * wSquat + sit * wSit + lie * wLie) / wSum);

  // Settle hips smoothly all the way to the floor as the character reclines onto his back
  const targetFloorDrop = (0 * wStand - 0.24 * wSquat - 0.44 * wSit - 0.84 * wLie) / wSum;
  const settledOffsetY = Math.min(offsetY, targetFloorDrop);

  // Hips / pelvis recline seamlessly to true horizontal (-92 deg) when lying on back
  const hipsRx = mix(0, 0, -8, -92);
  patch.hips = {
    rxDeg: hipsRx,
    ryDeg: 0,
    rzDeg: 0,
    offsetX: r3(offsetX),
    offsetY: r3(settledOffsetY),
    offsetZ: r3(offsetZ),
  };

  // Subtle organic upper-body lead while pulling down into squat/sit; fades to 0 when flat on back
  // so the back of the head rests cleanly on the ground instead of lifting upward.
  const headLead = draggedPart === 'head' ? r1(6 * (1 - lieT)) : 0;
  const chestLead = draggedPart === 'chest' ? r1(4 * (1 - lieT)) : 0;

  // Spine / chest / neck / head balance across Stand -> Squat -> Floor Sit -> Flat Lie Back
  patch.torso = {
    rxDeg: mix(0, 18, 10, -4),
    ryDeg: 0,
    rzDeg: 0,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
  };
  patch.chest = { rxDeg: r1(mix(0, 8, 4, -4) + chestLead), ryDeg: 0, rzDeg: 0 };
  patch.neck = { rxDeg: mix(0, -6, -3, -4), ryDeg: 0, rzDeg: 0 };
  patch.head = { rxDeg: r1(mix(0, -12, -6, -6) + headLead), ryDeg: 0, rzDeg: 0 };

  // Legs: fold deeply for squat, extend forward with relaxed knees for floor-sit,
  // and rest level on the ground when lying back (heels softly kissing the floor without lifting bum).
  const thighRx = mix(0, -52, -86, -1);
  const thighSplay = mix(0, 7, 12, 7);
  const kneeRx = mix(0, 86, 18, 6);
  // Ankles: dorsiflex flat on squat, relax upright on floor-sit, tip toes softly outward when lying
  const footRx = mix(0, -32, 14, 24);

  patch.leftLeg = { rxDeg: thighRx, ryDeg: 0, rzDeg: thighSplay };
  patch.rightLeg = { rxDeg: thighRx, ryDeg: 0, rzDeg: -thighSplay };
  patch.leftLowerLeg = { rxDeg: kneeRx, ryDeg: 0, rzDeg: 0 };
  patch.rightLowerLeg = { rxDeg: kneeRx, ryDeg: 0, rzDeg: 0 };
  patch.leftFoot = { rxDeg: footRx, ryDeg: 0, rzDeg: 0 };
  patch.rightFoot = { rxDeg: footRx, ryDeg: 0, rzDeg: 0 };

  // Arms: forward counterbalance on squat, relaxed forward lap rest on sit, outward settle on lie
  const armRx = mix(0, -20, -32, -4);
  const armSplay = mix(0, 6, 10, 18);
  const elbowRx = mix(0, -32, -46, -16);

  patch.leftArm = { rxDeg: armRx, ryDeg: 0, rzDeg: armSplay };
  patch.rightArm = { rxDeg: armRx, ryDeg: 0, rzDeg: -armSplay };
  patch.leftLowerArm = { rxDeg: elbowRx, ryDeg: 0, rzDeg: 0 };
  patch.rightLowerArm = { rxDeg: elbowRx, ryDeg: 0, rzDeg: 0 };

  return { stage, squatT, sitT, lieT, patch };
}

export interface LyingSitUpContinuumInput {
  draggedPart: 'head' | 'neck' | 'chest';
  deltaCharX: number;
  deltaCharY: number;
  deltaCharZ: number;
  startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
}

export interface LyingSitUpContinuumResult {
  active: boolean;
  stage: StoryPostureStage;
  /** 0 = flat on back, 0..0.45 = head/upper-torso crunch (butt planted), 0.45..1.0 = full sit-up (butt planted), 1.0..1.85 = stand up */
  progress: number;
  patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
}

/**
 * Natural Sit-Up & Upper-Torso Curl Continuum from Lying on Back:
 * Pulling the Head, Neck, or Chest upward (or up-and-toward-feet) while lying on the back:
 *  1) First curls the head, neck, chest, and upper torso upward while keeping the butt & legs planted on the ground.
 *  2) Continuing upward/forward hinges smoothly into an upright floor-sit with the butt still planted and thighs resting flat.
 *  3) Continuing upward past sitting smoothly rises through a squat into a full upright standing pose.
 * Pushing back down smoothly uncurls back flat onto the ground.
 */
export function evaluateLyingSitUpContinuum(
  input: LyingSitUpContinuumInput
): LyingSitUpContinuumResult {
  const { draggedPart, deltaCharX, deltaCharY, deltaCharZ, startPoseMap } = input;
  const startHips = startPoseMap?.hips ?? EMPTY_PUPPET_JOINT_POSE;
  const startTorso = startPoseMap?.torso ?? EMPTY_PUPPET_JOINT_POSE;
  const startChest = startPoseMap?.chest ?? EMPTY_PUPPET_JOINT_POSE;
  const startNeck = startPoseMap?.neck ?? EMPTY_PUPPET_JOINT_POSE;
  const startHead = startPoseMap?.head ?? EMPTY_PUPPET_JOINT_POSE;

  // Activate only when supine (lying on back or mid sit-up), not rolled face-down or fully on side
  const isSupine = startHips.rxDeg <= -30 && Math.abs(startHips.rzDeg) < 52;
  if (!isSupine) {
    return { active: false, stage: 'stand', progress: 1, patch: {} };
  }

  // Infer starting progress [0..1] seamlessly so releasing mid-crunch and grabbing again never jumps
  let startProgress = 0;
  if (startHips.rxDeg <= -84) {
    const curlSum =
      startTorso.rxDeg + startChest.rxDeg + startNeck.rxDeg + startHead.rxDeg;
    startProgress = THREE.MathUtils.clamp((curlSum - -18) / (94 - -18), 0, 1) * 0.45;
  } else {
    const hipSitT = THREE.MathUtils.clamp((-92 - startHips.rxDeg) / -84, 0, 1);
    startProgress = 0.45 + hipSitT * 0.55;
  }

  // Pulling up (+Y) and/or toward feet (+Z in char space when lying on back) drives the sit-up
  const driveSensitivity = draggedPart === 'chest' ? 2.45 : 2.15;
  const driveDelta = (deltaCharY + deltaCharZ * 0.65) * driveSensitivity;
  const progress = THREE.MathUtils.clamp(startProgress + driveDelta, 0, 1.85);

  // Subtle organic sideways turn/lean when dragging diagonally
  const sideYaw = THREE.MathUtils.clamp(deltaCharX * 75, -36, 36);
  const sideRoll = THREE.MathUtils.clamp(-deltaCharX * 26, -16, 16);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const baseHipX = startHips.offsetX + startTorso.offsetX;
  const baseHipZ = startHips.offsetZ + startTorso.offsetZ;

  let hipsRx = -92;
  let hipsOffsetY = Math.min(startHips.offsetY, -0.84);
  let torsoRx = -4;
  let chestRx = -4;
  let neckRx = -4;
  let headRx = -6;
  let thighRx = -1;
  let thighSplay = 7;
  let kneeRx = 6;
  let footRx = 24;
  let armRx = -4;
  let armSplay = 18;
  let elbowRx = -16;

  if (progress <= 0.45) {
    // Phase A (0..0.45): Head & Upper Torso Crunch — BUTT & LEGS STAY PLANTED ON GROUND!
    const t = smoothstep01(progress / 0.45);
    // Head/neck lead slightly ahead of mid-torso so the curl peels smoothly off the floor
    const tHead = smoothstep01(progress / 0.34);
    const tUpper = smoothstep01((progress - 0.04) / 0.41);

    hipsRx = -92;
    hipsOffsetY = Math.min(startHips.offsetY, -0.86);
    torsoRx = lerp(-4, 22, tUpper);
    chestRx = lerp(-4, 28, tUpper);
    neckRx = lerp(-4, 20, tHead);
    headRx = lerp(-6, 24, tHead);

    // Legs remain grounded & relaxed
    thighRx = lerp(-1, -4, t);
    thighSplay = lerp(7, 8, t);
    kneeRx = lerp(6, 10, t);
    footRx = lerp(24, 20, t);

    // Arms reach slightly forward with upper torso
    armRx = lerp(-4, -18, t);
    armSplay = lerp(18, 14, t);
    elbowRx = lerp(-16, -28, t);
  } else if (progress <= 1.0) {
    // Phase B (0.45..1.0): Full Sit-Up — Pelvis hinges upright while butt & thighs stay glued to floor!
    // Note: hipsRx + thighRx stays ~ -94 deg across the entire sit-up so legs never lift off the floor.
    const t = smoothstep01((progress - 0.45) / 0.55);

    hipsRx = lerp(-92, -8, t);
    hipsOffsetY = lerp(Math.min(startHips.offsetY, -0.86), -0.58, t);
    torsoRx = lerp(22, 10, t);
    chestRx = lerp(28, 4, t);
    neckRx = lerp(20, -3, t);
    headRx = lerp(24, -6, t);

    thighRx = lerp(-4, -86, t);
    thighSplay = lerp(8, 12, t);
    kneeRx = lerp(10, 18, t);
    footRx = lerp(20, 14, t);

    armRx = lerp(-18, -32, t);
    armSplay = lerp(14, 10, t);
    elbowRx = lerp(-28, -46, t);
  } else {
    // Phase C (1.0..1.85): Keep pulling up -> Rise smoothly through crouch into full standing!
    const t = smoothstep01((progress - 1.0) / 0.85);
    const crouchBell = Math.sin(t * Math.PI);

    hipsRx = lerp(-8, 0, t);
    hipsOffsetY = lerp(-0.58, 0, t);
    torsoRx = lerp(10, 0, t) + crouchBell * 12;
    chestRx = lerp(4, 0, t) + crouchBell * 6;
    neckRx = lerp(-3, 0, t) - crouchBell * 4;
    headRx = lerp(-6, 0, t) - crouchBell * 6;

    thighRx = lerp(-86, 0, t) - crouchBell * 16;
    thighSplay = lerp(12, 0, t);
    kneeRx = lerp(18, 0, t) + crouchBell * 68;
    footRx = lerp(14, 0, t) - crouchBell * 32;

    armRx = lerp(-32, 0, t);
    armSplay = lerp(10, 0, t);
    elbowRx = lerp(-46, 0, t);
  }

  const stage: StoryPostureStage =
    progress >= 1.65 ? 'stand' : progress >= 1.18 ? 'squat' : progress >= 0.55 ? 'sit' : 'lie';

  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {
    hips: {
      rxDeg: r1(hipsRx),
      ryDeg: startHips.ryDeg,
      rzDeg: startHips.rzDeg,
      offsetX: r3(baseHipX),
      offsetY: r3(hipsOffsetY),
      offsetZ: r3(baseHipZ),
    },
    torso: {
      rxDeg: r1(torsoRx),
      ryDeg: r1(sideYaw * 0.18),
      rzDeg: r1(sideRoll * 0.25),
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    },
    chest: {
      rxDeg: r1(chestRx),
      ryDeg: r1(sideYaw * 0.28),
      rzDeg: r1(sideRoll * 0.35),
    },
    neck: {
      rxDeg: r1(neckRx),
      ryDeg: r1(sideYaw * 0.24),
      rzDeg: r1(sideRoll * 0.2),
    },
    head: {
      rxDeg: r1(headRx),
      ryDeg: r1(sideYaw * 0.35),
      rzDeg: r1(sideRoll * 0.2),
    },
    leftLeg: { rxDeg: r1(thighRx), ryDeg: 0, rzDeg: r1(thighSplay) },
    rightLeg: { rxDeg: r1(thighRx), ryDeg: 0, rzDeg: r1(-thighSplay) },
    leftLowerLeg: { rxDeg: r1(kneeRx), ryDeg: 0, rzDeg: 0 },
    rightLowerLeg: { rxDeg: r1(kneeRx), ryDeg: 0, rzDeg: 0 },
    leftFoot: { rxDeg: r1(footRx), ryDeg: 0, rzDeg: 0 },
    rightFoot: { rxDeg: r1(footRx), ryDeg: 0, rzDeg: 0 },
    leftArm: { rxDeg: r1(armRx), ryDeg: 0, rzDeg: r1(armSplay) },
    rightArm: { rxDeg: r1(armRx), ryDeg: 0, rzDeg: r1(-armSplay) },
    leftLowerArm: { rxDeg: r1(elbowRx), ryDeg: 0, rzDeg: 0 },
    rightLowerArm: { rxDeg: r1(elbowRx), ryDeg: 0, rzDeg: 0 },
  };

  return {
    active: true,
    stage,
    progress: r3(progress),
    patch,
  };
}

export interface LyingShoulderRollInput {
  draggedPart: 'leftShoulder' | 'rightShoulder';
  deltaCharX: number;
  deltaCharY: number;
  startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
}

export interface LyingShoulderRollResult {
  active: boolean;
  stage: StoryPostureStage;
  rollDeg: number;
  hipsFollowing: boolean;
  patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
}

/**
 * Phase 2 — Natural Roll-Over when pulling a shoulder while lying down:
 * Keeps hips/butt planted during the initial twist (chest/upper torso leads),
 * then smoothly rolls the hips/pelvis and legs once thoracic twist passes ~30 deg.
 */
export function evaluateLyingShoulderRoll(
  input: LyingShoulderRollInput
): LyingShoulderRollResult {
  const { draggedPart, deltaCharX, deltaCharY, startPoseMap } = input;
  const hipsStart = startPoseMap?.hips ?? EMPTY_PUPPET_JOINT_POSE;
  const isLying = Math.abs(hipsStart.rxDeg) >= 48;
  if (!isLying) {
    return {
      active: false,
      stage: 'stand',
      rollDeg: 0,
      hipsFollowing: false,
      patch: {},
    };
  }

  const isLeft = draggedPart === 'leftShoulder';
  const acrossSign = isLeft ? -1 : 1; // pulling left shoulder right (-X) rolls across body
  const combinedLift = Math.max(0, deltaCharY) * 0.45 * acrossSign;
  const effectiveDelta = deltaCharX + combinedLift;
  const rollDrive = THREE.MathUtils.clamp(effectiveDelta * 220, -108, 108);
  const absRoll = Math.abs(rollDrive);

  if (absRoll < 2) {
    return {
      active: true,
      stage: 'lie',
      rollDeg: 0,
      hipsFollowing: false,
      patch: {},
    };
  }

  const sign = Math.sign(rollDrive);
  const chestStart = startPoseMap?.chest ?? EMPTY_PUPPET_JOINT_POSE;
  const torsoStart = startPoseMap?.torso ?? EMPTY_PUPPET_JOINT_POSE;
  const headStart = startPoseMap?.head ?? EMPTY_PUPPET_JOINT_POSE;

  // Thoracic lead first while hips/butt stay planted on the ground
  const chestRoll = THREE.MathUtils.clamp(rollDrive * 0.52, -32, 32);
  const torsoRoll = THREE.MathUtils.clamp(rollDrive * 0.42, -26, 26);

  // Unlock pelvis/butt only after thoracic twist exceeds natural ~30 deg threshold
  const hipThreshold = 30;
  const hipsFollowing = absRoll > hipThreshold;
  const excess = hipsFollowing ? sign * (absRoll - hipThreshold) : 0;
  const hipRollDelta = THREE.MathUtils.clamp(excess * 1.12, -82, 82);

  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {
    chest: {
      rxDeg: chestStart.rxDeg,
      ryDeg: r1(chestStart.ryDeg + chestRoll * 0.35),
      rzDeg: r1(chestStart.rzDeg + chestRoll),
    },
    torso: {
      rxDeg: torsoStart.rxDeg,
      ryDeg: r1(torsoStart.ryDeg + torsoRoll * 0.3),
      rzDeg: r1(torsoStart.rzDeg + torsoRoll),
    },
    head: {
      rxDeg: headStart.rxDeg,
      ryDeg: r1(headStart.ryDeg + rollDrive * 0.36),
      rzDeg: r1(headStart.rzDeg + chestRoll * 0.25),
    },
    hips: {
      rxDeg: hipsStart.rxDeg,
      ryDeg: r1(hipsStart.ryDeg + hipRollDelta * 0.22),
      rzDeg: r1(hipsStart.rzDeg + hipRollDelta),
      offsetX: hipsStart.offsetX,
      offsetY: hipsStart.offsetY,
      offsetZ: hipsStart.offsetZ,
    },
  };

  // Gentle trailing-knee stagger once the hips start rolling onto the side
  if (hipsFollowing) {
    const legFollow = Math.min(1, Math.abs(excess) / 48);
    const trailLegId: StoryPuppetPartId = isLeft ? 'leftLeg' : 'rightLeg';
    const trailKneeId: StoryPuppetPartId = isLeft ? 'leftLowerLeg' : 'rightLowerLeg';
    const trailLegStart = startPoseMap?.[trailLegId] ?? EMPTY_PUPPET_JOINT_POSE;
    const trailKneeStart = startPoseMap?.[trailKneeId] ?? EMPTY_PUPPET_JOINT_POSE;
    patch[trailLegId] = {
      rxDeg: r1(trailLegStart.rxDeg - 22 * legFollow),
      ryDeg: trailLegStart.ryDeg,
      rzDeg: trailLegStart.rzDeg,
    };
    patch[trailKneeId] = {
      rxDeg: r1(Math.max(trailKneeStart.rxDeg, 14 + 34 * legFollow)),
      ryDeg: trailKneeStart.ryDeg,
      rzDeg: trailKneeStart.rzDeg,
    };
  }

  return {
    active: true,
    stage: hipsFollowing || absRoll > 10 ? 'roll' : 'lie',
    rollDeg: r1(rollDrive),
    hipsFollowing,
    patch,
  };
}

export type StoryPosturePresetId =
  | 'stand'
  | 'squat'
  | 'sit'
  | 'lieBack'
  | 'lieFront'
  | 'onSide';

export interface StoryPosturePresetDef {
  id: StoryPosturePresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export const POSTURE_PRESET_DEFS: readonly StoryPosturePresetDef[] = [
  { id: 'stand', label: 'Stand', shortLabel: 'Stand', description: 'Return body and legs to a natural upright stance.' },
  { id: 'squat', label: 'Squat', shortLabel: 'Squat', description: 'Lower into an athletic crouch with knees folded and feet flat.' },
  { id: 'sit', label: 'Sit', shortLabel: 'Sit', description: 'Seat the character upright with thighs forward and knees bent.' },
  { id: 'lieBack', label: 'Lie Back', shortLabel: 'Lie Back', description: 'Recline flat on the back with relaxed legs and outward toes.' },
  { id: 'lieFront', label: 'Lie Front', shortLabel: 'Stomach', description: 'Lie face down with head softly turned and arms relaxed.' },
  { id: 'onSide', label: 'On Side', shortLabel: 'Side', description: 'Lounge naturally on one side with staggered knees.' },
];

/**
 * Returns true when a character's puppet pose is seated, reclining, lying down, or rolled on a side,
 * so standing floor-squat IK and standing spine auto-balance step aside cleanly.
 */
export function isPuppetPoseSeatedOrReclined(
  pose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined
): boolean {
  if (!pose) return false;
  const hipsRx = Math.abs(pose.hips?.rxDeg ?? 0);
  const hipsRz = Math.abs(pose.hips?.rzDeg ?? 0);
  if (hipsRx >= 28 || hipsRz >= 28) return true;
  const hipDrop = (pose.hips?.offsetY ?? 0) + (pose.torso?.offsetY ?? 0);
  if (hipDrop <= -0.34) return true;
  const thighAvg =
    ((pose.leftLeg?.rxDeg ?? 0) + (pose.rightLeg?.rxDeg ?? 0)) * 0.5;
  if (thighAvg <= -58 && hipDrop <= -0.2) return true;
  return false;
}

/**
 * Builds an anatomically balanced full-body posture patch for one-click Live Poser stance switching.
 * Clears conflicting lower-body/pelvis angles while preserving any unrelated hand curls.
 */
export function buildPosturePosePatch(
  preset: StoryPosturePresetId
): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> {
  const zeroPos = { offsetX: 0, offsetY: 0, offsetZ: 0 };
  switch (preset) {
    case 'stand':
      return {
        hips: { rxDeg: 0, ryDeg: 0, rzDeg: 0, ...zeroPos },
        torso: { rxDeg: 0, ryDeg: 0, rzDeg: 0, ...zeroPos },
        chest: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        neck: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        head: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        leftArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        rightArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        leftLowerArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        rightLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        leftLowerLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
        rightFoot: { rxDeg: 0, ryDeg: 0, rzDeg: 0 },
      };
    case 'squat':
      return {
        hips: { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.28, offsetZ: -0.06 },
        torso: { rxDeg: 18, ryDeg: 0, rzDeg: 0, ...zeroPos },
        chest: { rxDeg: 8, ryDeg: 0, rzDeg: 0 },
        neck: { rxDeg: -8, ryDeg: 0, rzDeg: 0 },
        head: { rxDeg: -12, ryDeg: 0, rzDeg: 0 },
        leftArm: { rxDeg: -22, ryDeg: 0, rzDeg: 8 },
        rightArm: { rxDeg: -22, ryDeg: 0, rzDeg: -8 },
        leftLowerArm: { rxDeg: -36, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -36, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: -52, ryDeg: 0, rzDeg: 7 },
        rightLeg: { rxDeg: -52, ryDeg: 0, rzDeg: -7 },
        leftLowerLeg: { rxDeg: 92, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 92, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: -34, ryDeg: 0, rzDeg: 0 },
        rightFoot: { rxDeg: -34, ryDeg: 0, rzDeg: 0 },
      };
    case 'sit':
      return {
        hips: { rxDeg: -8, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.58, offsetZ: 0 },
        torso: { rxDeg: 10, ryDeg: 0, rzDeg: 0, ...zeroPos },
        chest: { rxDeg: 4, ryDeg: 0, rzDeg: 0 },
        neck: { rxDeg: -3, ryDeg: 0, rzDeg: 0 },
        head: { rxDeg: -6, ryDeg: 0, rzDeg: 0 },
        leftArm: { rxDeg: -32, ryDeg: 6, rzDeg: 10 },
        rightArm: { rxDeg: -32, ryDeg: -6, rzDeg: -10 },
        leftLowerArm: { rxDeg: -46, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -46, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: -86, ryDeg: 0, rzDeg: 12 },
        rightLeg: { rxDeg: -86, ryDeg: 0, rzDeg: -12 },
        leftLowerLeg: { rxDeg: 18, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 18, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: 14, ryDeg: 0, rzDeg: 0 },
        rightFoot: { rxDeg: 14, ryDeg: 0, rzDeg: 0 },
      };
    case 'lieBack':
      return {
        hips: { rxDeg: -92, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.88, offsetZ: -0.1 },
        torso: { rxDeg: -4, ryDeg: 0, rzDeg: 0, ...zeroPos },
        chest: { rxDeg: -4, ryDeg: 0, rzDeg: 0 },
        neck: { rxDeg: -4, ryDeg: 0, rzDeg: 0 },
        head: { rxDeg: -6, ryDeg: 0, rzDeg: 0 },
        leftArm: { rxDeg: -4, ryDeg: 0, rzDeg: 18 },
        rightArm: { rxDeg: -4, ryDeg: 0, rzDeg: -18 },
        leftLowerArm: { rxDeg: -16, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -16, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: -1, ryDeg: 0, rzDeg: 7 },
        rightLeg: { rxDeg: -1, ryDeg: 0, rzDeg: -7 },
        leftLowerLeg: { rxDeg: 6, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 6, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: 24, ryDeg: 0, rzDeg: 8 },
        rightFoot: { rxDeg: 24, ryDeg: 0, rzDeg: -8 },
      };
    case 'lieFront':
      return {
        hips: { rxDeg: 86, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.84, offsetZ: 0.1 },
        torso: { rxDeg: -6, ryDeg: 0, rzDeg: 0, ...zeroPos },
        chest: { rxDeg: -8, ryDeg: 0, rzDeg: 0 },
        neck: { rxDeg: -10, ryDeg: 22, rzDeg: 0 },
        head: { rxDeg: -14, ryDeg: 38, rzDeg: -6 },
        leftArm: { rxDeg: -38, ryDeg: 12, rzDeg: 34 },
        rightArm: { rxDeg: -38, ryDeg: -12, rzDeg: -34 },
        leftLowerArm: { rxDeg: -68, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -68, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: -2, ryDeg: 0, rzDeg: 6 },
        rightLeg: { rxDeg: -2, ryDeg: 0, rzDeg: -6 },
        leftLowerLeg: { rxDeg: 16, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 16, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: 38, ryDeg: 0, rzDeg: 0 },
        rightFoot: { rxDeg: 38, ryDeg: 0, rzDeg: 0 },
      };
    case 'onSide':
      return {
        hips: { rxDeg: -82, ryDeg: 0, rzDeg: 76, offsetX: 0, offsetY: -0.82, offsetZ: -0.08 },
        torso: { rxDeg: 4, ryDeg: 8, rzDeg: -6, ...zeroPos },
        chest: { rxDeg: 2, ryDeg: 8, rzDeg: -6 },
        neck: { rxDeg: 8, ryDeg: -12, rzDeg: -8 },
        head: { rxDeg: 8, ryDeg: -16, rzDeg: -10 },
        leftArm: { rxDeg: -28, ryDeg: 14, rzDeg: 16 },
        rightArm: { rxDeg: -10, ryDeg: -8, rzDeg: -26 },
        leftLowerArm: { rxDeg: -58, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -38, ryDeg: 0, rzDeg: 0 },
        leftLeg: { rxDeg: -26, ryDeg: 0, rzDeg: 8 },
        rightLeg: { rxDeg: -6, ryDeg: 0, rzDeg: -4 },
        leftLowerLeg: { rxDeg: 52, ryDeg: 0, rzDeg: 0 },
        rightLowerLeg: { rxDeg: 24, ryDeg: 0, rzDeg: 0 },
        leftFoot: { rxDeg: 20, ryDeg: 0, rzDeg: 0 },
        rightFoot: { rxDeg: 26, ryDeg: 0, rzDeg: 0 },
      };
  }
}

const _floorBoneWorld = new THREE.Vector3();
const _floorOrigin = new THREE.Vector3();
const _floorLiftVec = new THREE.Vector3();
const _floorParentInv = new THREE.Matrix4();

export interface PuppetFloorClampInput {
  hipsNode: THREE.Object3D;
  charRoot: THREE.Object3D;
  resolveBone: (role: RigBoneRole) => THREE.Object3D | null;
  floorY: number;
  ankleSolePadMeters: number;
  bodyScale: number;
  /** True when lying flat on back/stomach/side so clearance uses lying back/head/heel thickness instead of vertical standing ankle height */
  isLyingFlat?: boolean;
  /** Continuous 0..1 blend between standing/seated pads (0) and flat-lying pads (1) to avoid any height step while sitting up */
  lyingBlend?: number;
}

/**
 * Prevents any body part (feet, knees, pelvis/butt, spine, chest, head, hands) from sinking
 * below the floor surface when squatting, sitting, or lying down — automatically adapting to
 * short stylized characters (e.g. cartoon horses/creatures) as well as tall human rigs.
 * Returns the vertical world-space lift applied in meters.
 */
export function clampPuppetSkeletonAboveFloor(input: PuppetFloorClampInput): number {
  const {
    hipsNode,
    charRoot,
    resolveBone,
    floorY,
    ankleSolePadMeters,
    bodyScale,
    isLyingFlat = false,
    lyingBlend,
  } = input;
  const s = Math.max(0.25, bodyScale || 1);
  const flatT =
    typeof lyingBlend === 'number'
      ? THREE.MathUtils.clamp(lyingBlend, 0, 1)
      : isLyingFlat
      ? 1
      : 0;
  const mixPad = (standVal: number, flatVal: number) => standVal + (flatVal - standVal) * flatT;
  const standFootPad = Math.max(0.035 * s, ankleSolePadMeters);
  // Smoothly transition between vertical standing/seated clearance and flat-lying surface thickness
  const footPad = mixPad(standFootPad, 0.045 * s);
  const kneePad = mixPad(Math.max(0.065 * s, standFootPad * 0.9), 0.055 * s);
  const hipsPad = mixPad(Math.max(0.1 * s, standFootPad * 1.25), 0.08 * s);
  const torsoPad = mixPad(0.1 * s, 0.08 * s);
  const headPad = mixPad(0.095 * s, 0.08 * s);
  const handPad = 0.035 * s;

  charRoot.updateMatrixWorld(true);

  const checks: readonly [RigBoneRole, number][] = [
    ['leftFoot', footPad],
    ['rightFoot', footPad],
    ['leftLowerLeg', kneePad],
    ['rightLowerLeg', kneePad],
    ['hips', hipsPad],
    ['spine', torsoPad],
    ['chest', torsoPad],
    ['head', headPad],
    ['leftHand', handPad],
    ['rightHand', handPad],
  ];

  let maxPenetration = 0;
  for (let i = 0; i < checks.length; i++) {
    const [role, pad] = checks[i];
    const bn = resolveBone(role);
    if (!bn) continue;
    bn.getWorldPosition(_floorBoneWorld);
    const pen = floorY + pad - _floorBoneWorld.y;
    if (pen > maxPenetration) maxPenetration = pen;
  }

  if (maxPenetration <= 0.001) return 0;

  const parentObj = hipsNode.parent;
  if (parentObj) {
    parentObj.updateMatrixWorld(true);
    _floorParentInv.copy(parentObj.matrixWorld).invert();
    _floorOrigin.set(0, 0, 0).applyMatrix4(_floorParentInv);
    _floorLiftVec.set(0, maxPenetration, 0).applyMatrix4(_floorParentInv).sub(_floorOrigin);
    hipsNode.position.add(_floorLiftVec);
  } else {
    hipsNode.position.y += maxPenetration;
  }
  charRoot.updateMatrixWorld(true);
  return maxPenetration;
}

/**
 * Computes a natural anatomical elbow pole vector in character space based on where the hand
 * target sits relative to the shoulder. Reaching up or forward (chin, cheek, mouth, chest)
 * drops the elbow naturally down-outward-slightly-forward instead of cranking it behind the spine.
 */
export function computeAdaptiveArmPoleChar(
  side: 'left' | 'right',
  shoulderChar: THREE.Vector3,
  targetChar: THREE.Vector3,
  ancestorQuat: THREE.Quaternion,
  outPole: THREE.Vector3
): THREE.Vector3 {
  const sideSign = side === 'left' ? 1 : -1;
  const ancInv = ancestorQuat.clone().invert();
  const rel = targetChar.clone().sub(shoulderChar).applyQuaternion(ancInv);

  // Blend smoothly from low/rear reach pole -> natural front/high face-reach pole
  const frontFactor = smoothstep01((rel.z + 0.08) / 0.22);
  const highFactor = smoothstep01((rel.y + 0.24) / 0.28);
  const faceReach = Math.max(frontFactor, highFactor);

  const px = sideSign * THREE.MathUtils.lerp(0.32, 0.48, faceReach);
  const py = THREE.MathUtils.lerp(-0.62, -1.0, faceReach);
  const pz = THREE.MathUtils.lerp(-0.68, 0.14, faceReach);

  return outPole.set(px, py, pz).normalize().applyQuaternion(ancestorQuat).normalize();
}

/**
 * Computes a natural anatomical knee pole vector in character space inside the pelvis/ancestor
 * frame so walking strides, backward push-offs, squats, lunges, seated poses, and lying kicks
 * ALWAYS steer knees cleanly forward and slightly outward — never flipping sideways or backward.
 */
export function computeAdaptiveLegPoleChar(
  side: 'left' | 'right',
  hipChar: THREE.Vector3,
  targetChar: THREE.Vector3,
  ancestorQuat: THREE.Quaternion,
  outPole: THREE.Vector3,
  intent?: 'neutral' | 'walk' | 'action' | 'seated' | 'social'
): THREE.Vector3 {
  const sideSign = side === 'left' ? 1 : -1;
  const ancInv = ancestorQuat.clone().invert();
  const rel = targetChar.clone().sub(hipChar).applyQuaternion(ancInv);

  // Knees point primarily forward (+Z) in pelvis space, with subtle natural outward tracking
  // that widens slightly during athletic squats/high knee lifts and tracks lateral foot placement.
  let px = sideSign * 0.12 + THREE.MathUtils.clamp(rel.x * 0.35, -0.22, 0.22);
  let py = 0.08 + smoothstep01((rel.y + 0.45) / 0.45) * 0.18;
  let pz = 1.0;

  if (intent === 'action') {
    px += sideSign * 0.22;
  } else if (intent === 'seated') {
    px = sideSign * 0.08 + THREE.MathUtils.clamp(rel.x * 0.25, -0.16, 0.16);
    py = 0.12;
    pz = 1.0;
  }

  return outPole.set(px, py, pz).normalize().applyQuaternion(ancestorQuat).normalize();
}

/**
 * Deep-merges partial puppet pose patches per joint so coupled assists (counterbalance,
 * auto-clavicle, intent swing, full-body reach, IK) combine cleanly without clobbering
 * sibling axes or translation offsets on the same bone.
 */
export function mergePuppetPosePatches(
  ...patches: Array<Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> | undefined>
): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> {
  const out: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
  for (let i = 0; i < patches.length; i++) {
    const patch = patches[i];
    if (!patch) continue;
    for (const key of Object.keys(patch) as StoryPuppetPartId[]) {
      const entry = patch[key];
      if (!entry) continue;
      out[key] = out[key] ? { ...out[key], ...entry } : { ...entry };
    }
  }
  return out;
}

export interface ExactTwoBoneCharSpaceInput {
  upperPosChar: THREE.Vector3;
  upperCurDirChar: THREE.Vector3;
  lowerCurDirChar: THREE.Vector3;
  upperLen: number;
  lowerLen: number;
  palmOffsetLen?: number;
  targetChar: THREE.Vector3;
  poleDirChar: THREE.Vector3;
  poleTwistDeg?: number;
  /** Exact live conjugation frame for upper bone: P_{U,live} * R_{P,U}^{-1}. */
  upperFrameQuat: THREE.Quaternion;
  /** Exact live conjugation frame for lower bone BEFORE upper moves: P_{L,start} * R_{P,L}^{-1}. */
  lowerStartFrameQuat: THREE.Quaternion;
  upperStartQuat: THREE.Quaternion;
  lowerStartQuat: THREE.Quaternion;
}

export interface ExactTwoBoneCharSpaceResult {
  upperAngles: { rxDeg: number; ryDeg: number; rzDeg: number };
  lowerAngles: { rxDeg: number; ryDeg: number; rzDeg: number };
  midChar: THREE.Vector3;
  endChar: THREE.Vector3;
  dirA: THREE.Vector3;
  dirB: THREE.Vector3;
}

function quatToRoundedEulerDeg(q: THREE.Quaternion): {
  rxDeg: number;
  ryDeg: number;
  rzDeg: number;
} {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return {
    rxDeg: r1(THREE.MathUtils.radToDeg(e.x)),
    ryDeg: r1(THREE.MathUtils.radToDeg(e.y)),
    rzDeg: r1(THREE.MathUtils.radToDeg(e.z)),
  };
}

function eulerDegToQuat(a: { rxDeg: number; ryDeg: number; rzDeg: number }): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(a.rxDeg),
      THREE.MathUtils.degToRad(a.ryDeg),
      THREE.MathUtils.degToRad(a.rzDeg),
      'XYZ'
    )
  );
}

/**
 * Exact 2-bone IK solver for `ProceduralRigAnimator.applyCharSpaceAdditiveBoneAngles`.
 * Conjugates both upper and lower character-space swing deltas through each bone's EXACT live
 * parent-vs-rest frame (`P_live * R_parent^{-1}`), accounting for idle animations (e.g. T-pose
 * GLB rigs whose idle pose drops arms 75° down) as well as seated/lying postures.
 */
export function solveExactTwoBoneCharSpaceAngles(
  input: ExactTwoBoneCharSpaceInput
): ExactTwoBoneCharSpaceResult | null {
  const {
    upperPosChar,
    upperCurDirChar,
    lowerCurDirChar,
    upperLen,
    lowerLen,
    palmOffsetLen = 0,
    targetChar,
    poleDirChar,
    poleTwistDeg = 0,
    upperFrameQuat,
    lowerStartFrameQuat,
    upperStartQuat,
    lowerStartQuat,
  } = input;

  const L1 = upperLen;
  const L2 = lowerLen + palmOffsetLen;
  const toTarget = targetChar.clone().sub(upperPosChar);
  const rawDist = toTarget.length();
  if (rawDist < 1e-4 || L1 < 1e-4 || L2 < 1e-4) return null;

  const fwd = toTarget.divideScalar(rawDist);
  const minReach = Math.abs(L1 - L2) + 0.012;
  const maxReach = L1 + L2 - 0.004;
  const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

  const pole = poleDirChar.clone().normalize();
  if (Math.abs(poleTwistDeg) > 0.1) {
    pole.applyAxisAngle(fwd, THREE.MathUtils.degToRad(poleTwistDeg));
  }
  const bend = pole.clone().addScaledVector(fwd, -pole.dot(fwd));
  if (bend.lengthSq() < 1e-5) {
    bend.set(0, 0, 1).cross(fwd);
    if (bend.lengthSq() < 1e-5) bend.set(1, 0, 0).cross(fwd);
  }
  bend.normalize();

  const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  const midChar = upperPosChar
    .clone()
    .addScaledVector(fwd, L1 * cosAlpha)
    .addScaledVector(bend, L1 * sinAlpha);
  const endChar = upperPosChar.clone().addScaledVector(fwd, d);
  const dirA = midChar.clone().sub(upperPosChar).normalize();
  const dirB = endChar.clone().sub(midChar).normalize();

  // Upper bone exact conjugation through F_U = P_{U,live} * R_{P,U}^{-1}
  const uFrameInv = upperFrameQuat.clone().invert();
  const uStepChar = new THREE.Quaternion().setFromUnitVectors(
    upperCurDirChar.clone().normalize(),
    dirA
  );
  const uStepLocal = uFrameInv.clone().multiply(uStepChar).multiply(upperFrameQuat);
  const uFinalRaw = uStepLocal.multiply(upperStartQuat);
  const upperAngles = quatToRoundedEulerDeg(uFinalRaw);

  // Compute the ACTUAL character-space delta produced by the rounded upperAngles
  const uFinalApplied = eulerDegToQuat(upperAngles);
  const uDeltaLocal = uFinalApplied.clone().multiply(upperStartQuat.clone().invert());
  const uDeltaChar = upperFrameQuat.clone().multiply(uDeltaLocal).multiply(uFrameInv);

  // Carry lower bone direction and lower bone's parent frame by uDeltaChar
  const carriedLower = lowerCurDirChar.clone().normalize().applyQuaternion(uDeltaChar).normalize();
  const lFrameQuat = uDeltaChar.clone().multiply(lowerStartFrameQuat);
  const lFrameInv = lFrameQuat.clone().invert();

  const lDeltaChar = new THREE.Quaternion().setFromUnitVectors(carriedLower, dirB);
  const lDeltaLocal = lFrameInv.multiply(lDeltaChar).multiply(lFrameQuat);
  const lFinalRaw = lDeltaLocal.multiply(lowerStartQuat);
  const lowerAngles = quatToRoundedEulerDeg(lFinalRaw);

  return {
    upperAngles,
    lowerAngles,
    midChar,
    endChar,
    dirA,
    dirB,
  };
}




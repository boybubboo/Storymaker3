import * as THREE from 'three';
import type {
  BonePoseAngles,
  CharacterBodyMapSettings,
  ProceduralFaceRigSettings,
  RigBoneRole,
} from '../../types/maker';
import type { StoryContactAnchorId } from '../../types/story';
import type { ProceduralRigController } from '../animation/proceduralRigAnimator';
import {
  CONTACT_ANCHOR_BY_ID,
  computeAdaptiveArmPoleChar,
  resolveContactAnchorWorld,
  resolveHandPalmCenterWorld,
  resolveHeadCenterWorld,
  solveExactTwoBoneCharSpaceAngles,
} from './storySmartSnap';
import { resolveEffectiveCharacterBodyMap } from './storyBodyMap';

/**
 * Pin-Anchored IK + Palm Orientation + Muzzle-Avoidance Solver for Story Gesture Designer.
 *
 * Captures a lightweight, serializable snapshot of a character's canonical rest rig &
 * calibrated magnetic pins (`anchorOffsets`) using the exact same `resolveHeadCenterWorld`
 * and `resolveContactAnchorWorld` math as StoryViewport3D's SmartSnap system, so BOTH
 * live preview (`StoryAssetSquareViewer`) AND timeline baking (`bakeGestureDesignerToCustomPreset`)
 * land gestures dead-on calibrated pins (including protruding muzzles and tall ears).
 */

export type GesturePalmMode =
  | 'palmToPin'
  | 'palmInward'
  | 'palmOutward'
  | 'palmUp'
  | 'palmDown';

export type GesturePinMotionKind =
  | 'hold'
  | 'pat'
  | 'rub'
  | 'shake'
  | 'scoop'
  | 'wag'
  | 'sweep'
  | 'scratch';

export interface GesturePinTargetSpec {
  /** Which calibrated magnetic pin this hand targets (e.g. 'mouth', 'leftEye', 'belly', 'leftEar') */
  anchorId: StoryContactAnchorId;
  /** How the palm should orient relative to the pin surface or character body */
  palmMode: GesturePalmMode;
  /** Extra outward clearance along pin normal in meters (added on top of anchor's default clearance) */
  extraClearanceM?: number;
  /** Character-local offset [x, y, z] in meters relative to the pin (positive X = character left) */
  localOffsetM?: [number, number, number];
  /** Optional elbow pole swivel bias in degrees (+ flares outward, - tucks in) */
  poleTwistDeg?: number;
  /** Optional cyclic micro-motion overlaid around the pin during hold */
  motionKind?: GesturePinMotionKind;
  /** Micro-motion amplitude in meters (defaults to 0.025) */
  motionAmpM?: number;
  /** Micro-motion cycle frequency (cycles across gesture duration) */
  motionCycles?: number;
  /** Optional finger-up preference (1 = fingers point up toward crown, 0 = neutral horizontal, -1 = down) */
  fingerUpBias?: number;
  /** Optional wrist roll offset in degrees on top of palm alignment */
  wristRollOffsetDeg?: number;
}

export interface GestureRigArmSnapshot {
  upperPosChar: [number, number, number];
  upperRestDirChar: [number, number, number];
  lowerRestDirChar: [number, number, number];
  upperLen: number;
  lowerLen: number;
  palmOffsetLen: number;
  /** Exact rest vector from wrist joint to palm center in character space (for 2-pass wrist-pivot compensation) */
  palmOffsetVecChar: [number, number, number];
}

export interface GesturePinPointSnapshot {
  posChar: [number, number, number];
  normChar: [number, number, number];
  group: 'face' | 'head' | 'body' | 'hands';
}

export interface GestureRigPinSnapshot {
  /** Stable signature to detect when character or anchorOffsets changed */
  signature: string;
  avgScale: number;
  /** Forward Z protrusion of stylized muzzles (in meters, >= 0) derived from nose/mouth offsets */
  muzzleProtrusionZ: number;
  /** Rest pivot positions in character-local space so pin targets & shoulders follow full FK rotation */
  pivots: {
    hips?: [number, number, number];
    spine?: [number, number, number];
    chest?: [number, number, number];
    neck?: [number, number, number];
    head?: [number, number, number];
    leftShoulder?: [number, number, number];
    rightShoulder?: [number, number, number];
  };
  arms: {
    left?: GestureRigArmSnapshot;
    right?: GestureRigArmSnapshot;
  };
  pins: Partial<Record<StoryContactAnchorId, GesturePinPointSnapshot>>;
}

const CAPTURED_GESTURE_ANCHORS: readonly StoryContactAnchorId[] = [
  'crown',
  'backOfHead',
  'forehead',
  'leftTemple',
  'rightTemple',
  'leftEar',
  'rightEar',
  'leftEye',
  'rightEye',
  'noseBridge',
  'nose',
  'leftNostril',
  'rightNostril',
  'leftCheek',
  'rightCheek',
  'mouth',
  'chin',
  'frontNeck',
  'backNeck',
  'leftShoulder',
  'rightShoulder',
  'leftUnderarm',
  'rightUnderarm',
  'chest',
  'leftChest',
  'rightChest',
  'belly',
  'leftHip',
  'rightHip',
  'leftShoulderBlade',
  'rightShoulderBlade',
  'back',
  'lowerBack',
  'butt',
  'leftButtock',
  'rightButtock',
  'leftPalm',
  'rightPalm',
  'leftKnee',
  'rightKnee',
];

// Reusable module-scope scratch objects (zero per-frame allocations)
const _vU = new THREE.Vector3();
const _vL = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vSeg1 = new THREE.Vector3();
const _vSeg2 = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vCompTarget = new THREE.Vector3();
const _vNorm = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vPivot = new THREE.Vector3();
const _vPalmWorld = new THREE.Vector3();
const _vPalmChar = new THREE.Vector3();
const _vPalmOff = new THREE.Vector3();
const _vDesiredPalm = new THREE.Vector3();
const _vDesiredFinger = new THREE.Vector3();
const _vDesiredThumb = new THREE.Vector3();
const _vRestPalm = new THREE.Vector3();
const _vRestFinger = new THREE.Vector3();
const _vRestThumb = new THREE.Vector3();
const _mCharInv = new THREE.Matrix4();
const _mDesiredBasis = new THREE.Matrix4();
const _mRestBasis = new THREE.Matrix4();
const _qId = new THREE.Quaternion();
const _qUpper = new THREE.Quaternion();
const _qLower = new THREE.Quaternion();
const _qHand = new THREE.Quaternion();
const _qArm = new THREE.Quaternion();
const _qArmInv = new THREE.Quaternion();
const _qArmParent = new THREE.Quaternion();
const _qDesiredHand = new THREE.Quaternion();
const _qRestHand = new THREE.Quaternion();
const _qRestHandInv = new THREE.Quaternion();
const _qHandLocal = new THREE.Quaternion();
const _qHandWorldDelta = new THREE.Quaternion();
const _qHipsRot = new THREE.Quaternion();
const _qSpineRot = new THREE.Quaternion();
const _qChestRot = new THREE.Quaternion();
const _qNeckRot = new THREE.Quaternion();
const _qHeadRot = new THREE.Quaternion();
const _qShoulderRot = new THREE.Quaternion();
const _qPinShoulderRot = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _eScratch = new THREE.Euler(0, 0, 0, 'XYZ');

function toTuple3(v: THREE.Vector3): [number, number, number] {
  return [
    Math.round(v.x * 10000) / 10000,
    Math.round(v.y * 10000) / 10000,
    Math.round(v.z * 10000) / 10000,
  ];
}

function isObjectAncestor(ancestor: THREE.Object3D | null, child: THREE.Object3D | null): boolean {
  if (!ancestor || !child || ancestor === child) return false;
  let cur: THREE.Object3D | null = child.parent;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

export function buildAnchorOffsetsSignature(
  characterKey: string,
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>,
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>
): string {
  const offEntries = anchorOffsets
    ? Object.entries(anchorOffsets)
        .filter(([, v]) => Array.isArray(v) && v.length >= 3)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v![0].toFixed(3)},${v![1].toFixed(3)},${v![2].toFixed(3)}`)
    : [];
  const normEntries = anchorNormals
    ? Object.entries(anchorNormals)
        .filter(([, v]) => Array.isArray(v) && v.length >= 3)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `n:${k}:${v![0].toFixed(2)},${v![1].toFixed(2)},${v![2].toFixed(2)}`)
    : [];
  if (offEntries.length === 0 && normEntries.length === 0) return `${characterKey}|default`;
  return `${characterKey}|${offEntries.join(';')}|${normEntries.join(';')}`;
}

/**
 * Captures the character's canonical arms-down rest arm geometry and calibrated
 * magnetic pin positions (honoring `anchorOffsets`, `anchorNormals`, and `resolveHeadCenterWorld`
 * identically to StoryViewport3D).
 */
export function captureGestureRigPinSnapshot(opts: {
  rig: ProceduralRigController;
  group: THREE.Object3D;
  characterKey: string;
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  assetBodyMap?: CharacterBodyMapSettings | null;
  faceRig?: ProceduralFaceRigSettings | null;
}): GestureRigPinSnapshot | null {
  const { rig, group, characterKey, anchorOffsets, anchorNormals, assetBodyMap, faceRig } = opts;

  // Put rig into canonical arms-down rest pose (exact zero-angle reference for poseSnapshot)
  rig.applyPoseSnapshot({}, 0, undefined, 0, false, 'idle', 2);
  group.updateMatrixWorld(true);

  _mCharInv.copy(group.matrixWorld).invert();

  // Extract character basis in world space
  const charQuat = new THREE.Quaternion();
  const charScale = new THREE.Vector3(1, 1, 1);
  const charPos = new THREE.Vector3();
  group.matrixWorld.decompose(charPos, charQuat, charScale);
  const avgScale = Math.max(0.15, (charScale.x + charScale.y + charScale.z) / 3);

  const worldFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(charQuat).normalize();
  const worldRight = new THREE.Vector3(1, 0, 0).applyQuaternion(charQuat).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(charQuat).normalize();
  const charQuatInv = charQuat.clone().invert();

  const headNode = rig.getRoleBoneNode('head');
  const neckNode = rig.getRoleBoneNode('neck');
  const chestNode = rig.getRoleBoneNode('chest');
  const hipsNode = rig.getRoleBoneNode('hips');

  // Match StoryViewport3D.resolveHeadCenterForEntry verbatim so calibrated facial pin
  // offsets (`anchorOffsets`) land at the exact same skull position as on the main stage!
  const resolveBoneWorld = (role: RigBoneRole, out: THREE.Vector3): boolean => {
    if (role === 'head' && headNode) {
      resolveHeadCenterWorld(headNode, neckNode ?? chestNode, hipsNode, out);
      return true;
    }
    const node = rig.getRoleBoneNode(role);
    if (!node) return false;
    node.getWorldPosition(out);
    return true;
  };

  const resolvePalmWorld = (side: 'left' | 'right', out: THREE.Vector3): boolean => {
    const handNode = rig.getRoleBoneNode(side === 'left' ? 'leftHand' : 'rightHand');
    if (!handNode) return false;
    const lowerNode = rig.getRoleBoneNode(side === 'left' ? 'leftLowerArm' : 'rightLowerArm');
    return resolveHandPalmCenterWorld(handNode, lowerNode, out) > 0;
  };

  const captureArm = (side: 'left' | 'right'): GestureRigArmSnapshot | undefined => {
    const uNode = rig.getRoleBoneNode(side === 'left' ? 'leftUpperArm' : 'rightUpperArm');
    const lNode = rig.getRoleBoneNode(side === 'left' ? 'leftLowerArm' : 'rightLowerArm');
    const eNode = rig.getRoleBoneNode(side === 'left' ? 'leftHand' : 'rightHand');
    if (!uNode || !lNode || !eNode) return undefined;

    uNode.getWorldPosition(_vU).applyMatrix4(_mCharInv);
    lNode.getWorldPosition(_vL).applyMatrix4(_mCharInv);
    eNode.getWorldPosition(_vE).applyMatrix4(_mCharInv);

    _vSeg1.copy(_vL).sub(_vU);
    _vSeg2.copy(_vE).sub(_vL);
    const upperLen = _vSeg1.length();
    const lowerLen = _vSeg2.length();
    if (upperLen < 0.02 || lowerLen < 0.02) return undefined;

    _vSeg1.divideScalar(upperLen);
    _vSeg2.divideScalar(lowerLen);

    let palmOffsetLen = lowerLen * 0.28;
    _vPalmOff.copy(_vSeg2).multiplyScalar(palmOffsetLen);
    if (resolveHandPalmCenterWorld(eNode, lNode, _vPalmWorld) > 0) {
      _vPalmChar.copy(_vPalmWorld).applyMatrix4(_mCharInv);
      _vPalmOff.copy(_vPalmChar).sub(_vE);
      const measured = _vPalmOff.length();
      if (Number.isFinite(measured) && measured > 0.01 && measured < lowerLen * 0.65) {
        palmOffsetLen = measured;
      } else {
        _vPalmOff.copy(_vSeg2).multiplyScalar(palmOffsetLen);
      }
    }

    return {
      upperPosChar: toTuple3(_vU),
      upperRestDirChar: toTuple3(_vSeg1),
      lowerRestDirChar: toTuple3(_vSeg2),
      upperLen: Math.round(upperLen * 10000) / 10000,
      lowerLen: Math.round(lowerLen * 10000) / 10000,
      palmOffsetLen: Math.round(palmOffsetLen * 10000) / 10000,
      palmOffsetVecChar: toTuple3(_vPalmOff),
    };
  };

  const leftArm = captureArm('left');
  const rightArm = captureArm('right');
  if (!leftArm && !rightArm) return null;

  const capturePivot = (role: RigBoneRole): [number, number, number] | undefined => {
    const node = rig.getRoleBoneNode(role);
    if (!node) return undefined;
    node.getWorldPosition(_vPivot).applyMatrix4(_mCharInv);
    return toTuple3(_vPivot);
  };

  // Only capture shoulder/neck pivots if the bone actually exists as a distinct ancestor in the hierarchy
  const lUpperNode = rig.getRoleBoneNode('leftUpperArm');
  const rUpperNode = rig.getRoleBoneNode('rightUpperArm');
  const lShNode = rig.getRoleBoneNode('leftShoulder');
  const rShNode = rig.getRoleBoneNode('rightShoulder');
  const spineNode = rig.getRoleBoneNode('spine');

  // Merge Face Rig auto-bridged landmarks + permanent Asset Body Map + Scene overrides
  let headOriginToCenterChar: [number, number, number] | undefined;
  let headRadiusChar: number | undefined;
  if (faceRig?.enabled && headNode) {
    const hOrigin = new THREE.Vector3();
    const hCenter = new THREE.Vector3();
    headNode.getWorldPosition(hOrigin);
    resolveHeadCenterWorld(headNode, neckNode ?? chestNode, hipsNode, hCenter);
    const diff = hCenter.clone().sub(hOrigin).divideScalar(avgScale);
    headOriginToCenterChar = [
      diff.dot(worldRight),
      diff.dot(worldUp),
      diff.dot(worldFwd),
    ];
    const refChest = chestNode ?? spineNode;
    if (refChest) {
      const cPos = new THREE.Vector3();
      refChest.getWorldPosition(cPos);
      const neckSpan = hCenter.distanceTo(cPos) / avgScale;
      if (neckSpan > 0.08 && neckSpan < 1.2) {
        headRadiusChar = THREE.MathUtils.clamp(neckSpan * 0.42, 0.09, 0.28);
      }
    }
  }
  const effectiveBodyMap = resolveEffectiveCharacterBodyMap({
    assetBodyMap,
    sceneAnchorOffsets: anchorOffsets,
    faceRig,
    headOriginToCenterChar,
    headRadiusChar,
  });
  const mergedOffsets = effectiveBodyMap.anchorOffsets;
  const mergedNormals = anchorNormals
    ? { ...(effectiveBodyMap.anchorNormals ?? {}), ...anchorNormals }
    : effectiveBodyMap.anchorNormals;

  const pins: Partial<Record<StoryContactAnchorId, GesturePinPointSnapshot>> = {};
  const pinPosWorld = new THREE.Vector3();
  const pinNormWorld = new THREE.Vector3();
  const pinPosChar = new THREE.Vector3();
  const pinNormChar = new THREE.Vector3();

  for (const anchorId of CAPTURED_GESTURE_ANCHORS) {
    const def = CONTACT_ANCHOR_BY_ID[anchorId];
    if (!def) continue;
    const ok = resolveContactAnchorWorld(
      anchorId,
      resolveBoneWorld,
      worldFwd,
      worldRight,
      worldUp,
      avgScale,
      pinPosWorld,
      pinNormWorld,
      resolvePalmWorld,
      mergedOffsets,
      mergedNormals
    );
    if (!ok) continue;

    pinPosChar.copy(pinPosWorld).applyMatrix4(_mCharInv);
    pinNormChar.copy(pinNormWorld).applyQuaternion(charQuatInv).normalize();
    const grp =
      def.group === 'face' || def.group === 'head' || def.group === 'hands'
        ? def.group
        : 'body';
    pins[anchorId] = {
      posChar: toTuple3(pinPosChar),
      normChar: toTuple3(pinNormChar),
      group: grp,
    };
  }

  // Detect protruding muzzle depth from nose/mouth/chin/nostril forward Z offsets (e.g. horse / snout rigs)
  const noseZOffset = mergedOffsets?.nose?.[2] ?? 0;
  const mouthZOffset = mergedOffsets?.mouth?.[2] ?? 0;
  const chinZOffset = mergedOffsets?.chin?.[2] ?? 0;
  const nostrilZOffset = Math.max(
    mergedOffsets?.leftNostril?.[2] ?? 0,
    mergedOffsets?.rightNostril?.[2] ?? 0
  );
  let muzzleProtrusionZ = Math.max(0, noseZOffset, mouthZOffset, chinZOffset, nostrilZOffset);
  // Also measure nose/mouth Z protrusion ahead of the eye plane relative to estimated head radius
  const headPivot = capturePivot('head');
  if (pins.nose && pins.leftEye && pins.rightEye && headPivot) {
    const eyePlaneZ = (pins.leftEye.posChar[2] + pins.rightEye.posChar[2]) * 0.5;
    const estHeadRadius = Math.max(0.08, Math.abs(eyePlaneZ - headPivot[2]) / 0.88);
    const snoutFrontZ = Math.max(pins.nose.posChar[2], pins.mouth?.posChar[2] ?? -Infinity);
    const humanSnoutDelta = estHeadRadius * 0.24;
    const extraProtrusion = snoutFrontZ - eyePlaneZ - humanSnoutDelta;
    if (extraProtrusion > 0.03) {
      muzzleProtrusionZ = Math.max(muzzleProtrusionZ, extraProtrusion);
    }
  }

  return {
    signature: buildAnchorOffsetsSignature(characterKey, mergedOffsets, mergedNormals),
    avgScale,
    muzzleProtrusionZ: Math.round(Math.min(0.45, muzzleProtrusionZ) * 1000) / 1000,
    pivots: {
      hips: capturePivot('hips'),
      spine: spineNode && spineNode !== hipsNode ? capturePivot('spine') : undefined,
      chest: chestNode && chestNode !== spineNode ? capturePivot('chest') : undefined,
      neck: neckNode && neckNode !== headNode && isObjectAncestor(neckNode, headNode)
        ? capturePivot('neck')
        : undefined,
      head: headPivot,
      leftShoulder: isObjectAncestor(lShNode, lUpperNode) ? capturePivot('leftShoulder') : undefined,
      rightShoulder: isObjectAncestor(rShNode, rUpperNode) ? capturePivot('rightShoulder') : undefined,
    },
    arms: {
      left: leftArm,
      right: rightArm,
    },
    pins,
  };
}

function anglesToQuat(angles: BonePoseAngles | undefined, out: THREE.Quaternion): THREE.Quaternion {
  if (!angles) return out.identity();
  _eScratch.set(
    THREE.MathUtils.degToRad(angles[0] || 0),
    THREE.MathUtils.degToRad(angles[1] || 0),
    THREE.MathUtils.degToRad(angles[2] || 0),
    'XYZ'
  );
  return out.setFromEuler(_eScratch);
}

function rotatePointAroundPivot(
  pt: THREE.Vector3,
  pivot: [number, number, number] | undefined,
  q: THREE.Quaternion
) {
  if (!pivot) return;
  _vPivot.set(pivot[0], pivot[1], pivot[2]);
  pt.sub(_vPivot).applyQuaternion(q).add(_vPivot);
}

/**
 * Evaluates the live torso/head/shoulder rotation quaternions from `bodyBones`
 * (optionally un-mirroring `bodyBones` when called from a mirrored overlay context).
 */
function loadChainQuats(
  snapshot: GestureRigPinSnapshot,
  bodyBones: Record<string, BonePoseAngles>,
  mirrorUnwind = false
) {
  const prep = (a: BonePoseAngles | undefined): BonePoseAngles | undefined => {
    if (!a) return undefined;
    return mirrorUnwind ? [a[0], -a[1], -a[2]] : a;
  };
  if (snapshot.pivots.hips) anglesToQuat(prep(bodyBones.hips), _qHipsRot);
  else _qHipsRot.identity();
  if (snapshot.pivots.spine) anglesToQuat(prep(bodyBones.spine), _qSpineRot);
  else _qSpineRot.identity();
  if (snapshot.pivots.chest) anglesToQuat(prep(bodyBones.chest), _qChestRot);
  else _qChestRot.identity();
  if (snapshot.pivots.neck) anglesToQuat(prep(bodyBones.neck), _qNeckRot);
  else _qNeckRot.identity();
  if (snapshot.pivots.head) anglesToQuat(prep(bodyBones.head), _qHeadRot);
  else _qHeadRot.identity();
}

/**
 * Transforms a rest pin position & normal through the exact active FK chain
 * (`head -> neck -> chest -> spine -> hips`, or `shoulder -> chest -> spine -> hips`).
 */
function applyPinFKChain(
  snapshot: GestureRigPinSnapshot,
  anchorId: StoryContactAnchorId,
  group: 'face' | 'head' | 'body' | 'hands',
  bodyBones: Record<string, BonePoseAngles>,
  pt: THREE.Vector3,
  norm: THREE.Vector3,
  mirrorUnwind = false
) {
  if (group === 'face' || group === 'head') {
    rotatePointAroundPivot(pt, snapshot.pivots.head, _qHeadRot);
    norm.applyQuaternion(_qHeadRot);
    rotatePointAroundPivot(pt, snapshot.pivots.neck, _qNeckRot);
    norm.applyQuaternion(_qNeckRot);
  }
  if (anchorId === 'leftShoulder' && snapshot.pivots.leftShoulder) {
    const raw = bodyBones.leftShoulder;
    anglesToQuat(raw && mirrorUnwind ? [raw[0], -raw[1], -raw[2]] : raw, _qPinShoulderRot);
    rotatePointAroundPivot(pt, snapshot.pivots.leftShoulder, _qPinShoulderRot);
    norm.applyQuaternion(_qPinShoulderRot);
  } else if (anchorId === 'rightShoulder' && snapshot.pivots.rightShoulder) {
    const raw = bodyBones.rightShoulder;
    anglesToQuat(raw && mirrorUnwind ? [raw[0], -raw[1], -raw[2]] : raw, _qPinShoulderRot);
    rotatePointAroundPivot(pt, snapshot.pivots.rightShoulder, _qPinShoulderRot);
    norm.applyQuaternion(_qPinShoulderRot);
  }
  if (group !== 'hands') {
    rotatePointAroundPivot(pt, snapshot.pivots.chest, _qChestRot);
    norm.applyQuaternion(_qChestRot);
    rotatePointAroundPivot(pt, snapshot.pivots.spine, _qSpineRot);
    norm.applyQuaternion(_qSpineRot);
    rotatePointAroundPivot(pt, snapshot.pivots.hips, _qHipsRot);
    norm.applyQuaternion(_qHipsRot);
  }
  norm.normalize();
}

/**
 * Computes exact character-space wrist rotation angles so the palm aligns cleanly
 * with `palmMode` (palm-to-pin, palm-inward, palm-outward, palm-up, palm-down),
 * accounting for the full parent chain `Q_armParent * Q_U * Q_L`.
 */
function solvePalmWristAngles(opts: {
  side: 'left' | 'right';
  palmMode: GesturePalmMode;
  pinNormChar: THREE.Vector3;
  armParentQuat: THREE.Quaternion;
  upperAngles: { rxDeg: number; ryDeg: number; rzDeg: number };
  lowerAngles: { rxDeg: number; ryDeg: number; rzDeg: number };
  restFingerDirChar?: [number, number, number];
  fingerUpBias?: number;
  wristRollOffsetDeg?: number;
  reachExtendDir?: THREE.Vector3;
  reachExtendBlend?: number;
  outHandQuat?: THREE.Quaternion;
}): BonePoseAngles {
  const {
    side,
    palmMode,
    pinNormChar,
    armParentQuat,
    upperAngles,
    lowerAngles,
    restFingerDirChar,
    fingerUpBias = 0.65,
    wristRollOffsetDeg = 0,
    reachExtendDir,
    reachExtendBlend = 0,
    outHandQuat,
  } = opts;
  const sideSign = side === 'left' ? 1 : -1; // character's +X is left side when facing +Z

  // Rest basis in canonical arms-down pose:
  // - Fingers point along measured rest wrist->palm vector (approx (0, -1, 0))
  // - Palm faces inward toward body midline: left hand (+X) -> -X, right hand (-X) -> +X
  if (restFingerDirChar) {
    _vRestFinger.set(restFingerDirChar[0], restFingerDirChar[1], restFingerDirChar[2]);
    if (_vRestFinger.lengthSq() > 1e-5) {
      _vRestFinger.normalize();
    } else {
      _vRestFinger.set(0, -1, 0);
    }
  } else {
    _vRestFinger.set(0, -1, 0);
  }
  _vRestPalm.set(-sideSign, 0, 0);
  _vRestPalm.addScaledVector(_vRestFinger, -_vRestPalm.dot(_vRestFinger));
  if (_vRestPalm.lengthSq() < 1e-4) _vRestPalm.set(-sideSign, 0, 0);
  _vRestPalm.normalize();
  _vRestThumb.crossVectors(_vRestPalm, _vRestFinger).normalize();
  _mRestBasis.makeBasis(_vRestPalm, _vRestFinger, _vRestThumb);
  _qRestHand.setFromRotationMatrix(_mRestBasis);

  // Desired palm normal in character space
  switch (palmMode) {
    case 'palmToPin':
      // Palm flat against the pin surface (opposite outward pin normal)
      _vDesiredPalm.copy(pinNormChar).negate();
      if (_vDesiredPalm.lengthSq() < 1e-4) _vDesiredPalm.set(0, 0, -1);
      _vDesiredPalm.normalize();
      break;
    case 'palmInward':
      // Palm facing inward toward torso/face midline (classic fist shake, victory, shhh)
      _vDesiredPalm.set(-sideSign * 0.88, -0.05, -0.46).normalize();
      break;
    case 'palmOutward':
      // Palm facing outward toward viewer / target (halt, stop, wave, shoo)
      _vDesiredPalm.set(sideSign * 0.1, 0.08, 0.99).normalize();
      break;
    case 'palmUp':
      // Palm facing up toward sky (shrug IDK, ta-da, blow kiss)
      _vDesiredPalm.set(-sideSign * 0.12, 0.96, 0.24).normalize();
      break;
    case 'palmDown':
      // Palm facing down toward ground (that's enough, calm down, salute)
      _vDesiredPalm.set(-sideSign * 0.08, -0.96, 0.26).normalize();
      break;
  }

  // Desired finger direction (orthogonalized against desired palm normal)
  if (palmMode === 'palmUp' || palmMode === 'palmDown') {
    _vDesiredFinger.set(sideSign * 0.22, 0.1 * fingerUpBias, 0.96).normalize();
  } else {
    _vDesiredFinger.set(
      -sideSign * 0.24 * (1 - Math.abs(fingerUpBias) * 0.5),
      fingerUpBias,
      0.18
    ).normalize();
  }

  // When stretching near full arm extension (e.g. protruding horse snout / tall ears),
  // naturally extend fingers along the reach vector so the palm reaches all the way to the pin!
  if (reachExtendDir && reachExtendBlend > 0.01) {
    const rb = THREE.MathUtils.clamp(reachExtendBlend, 0, 1);
    _vDesiredFinger.lerp(reachExtendDir, rb).normalize();
    // Keep palm normal orthogonal to the extended finger direction (preferring original palm side)
    const dotFP = _vDesiredPalm.dot(_vDesiredFinger);
    _vDesiredPalm.addScaledVector(_vDesiredFinger, -dotFP * rb);
    if (_vDesiredPalm.lengthSq() > 1e-4) _vDesiredPalm.normalize();
  }

  // Gram-Schmidt orthogonalize finger dir against desired palm normal
  const dotPF = _vDesiredFinger.dot(_vDesiredPalm);
  _vDesiredFinger.addScaledVector(_vDesiredPalm, -dotPF);
  if (_vDesiredFinger.lengthSq() < 1e-4) {
    _vDesiredFinger.set(0, 1, 0).addScaledVector(_vDesiredPalm, -_vDesiredPalm.y);
    if (_vDesiredFinger.lengthSq() < 1e-4) {
      _vDesiredFinger.set(1, 0, 0);
    }
  }
  _vDesiredFinger.normalize();

  _vDesiredThumb.crossVectors(_vDesiredPalm, _vDesiredFinger).normalize();
  _mDesiredBasis.makeBasis(_vDesiredPalm, _vDesiredFinger, _vDesiredThumb);
  _qDesiredHand.setFromRotationMatrix(_mDesiredBasis);

  if (Math.abs(wristRollOffsetDeg) > 0.1) {
    _qRoll.setFromAxisAngle(_vDesiredPalm, THREE.MathUtils.degToRad(wristRollOffsetDeg));
    _qDesiredHand.premultiply(_qRoll);
  }

  // Exact residual wrist quaternion:
  // (Q_armParent * Q_U * Q_L * Q_H) * Q_restHand = Q_desiredHand
  // => Q_H = (Q_armParent * Q_U * Q_L)^-1 * Q_desiredHand * Q_restHand^-1
  _eScratch.set(
    THREE.MathUtils.degToRad(upperAngles.rxDeg),
    THREE.MathUtils.degToRad(upperAngles.ryDeg),
    THREE.MathUtils.degToRad(upperAngles.rzDeg),
    'XYZ'
  );
  _qUpper.setFromEuler(_eScratch);
  _eScratch.set(
    THREE.MathUtils.degToRad(lowerAngles.rxDeg),
    THREE.MathUtils.degToRad(lowerAngles.ryDeg),
    THREE.MathUtils.degToRad(lowerAngles.rzDeg),
    'XYZ'
  );
  _qLower.setFromEuler(_eScratch);

  _qArm.copy(armParentQuat).multiply(_qUpper).multiply(_qLower);
  _qArmInv.copy(_qArm).invert();
  _qRestHandInv.copy(_qRestHand).invert();

  _qHandLocal.copy(_qArmInv).multiply(_qDesiredHand).multiply(_qRestHandInv);
  _eScratch.setFromQuaternion(_qHandLocal, 'XYZ');

  const rxDeg = Math.round(THREE.MathUtils.radToDeg(_eScratch.x) * 100) / 100;
  const ryDeg = Math.round(THREE.MathUtils.radToDeg(_eScratch.y) * 100) / 100;
  const rzDeg = Math.round(THREE.MathUtils.radToDeg(_eScratch.z) * 100) / 100;

  if (outHandQuat) {
    _eScratch.set(
      THREE.MathUtils.degToRad(rxDeg),
      THREE.MathUtils.degToRad(ryDeg),
      THREE.MathUtils.degToRad(rzDeg),
      'XYZ'
    );
    outHandQuat.setFromEuler(_eScratch);
  }

  return [rxDeg, ryDeg, rzDeg];
}

export interface SolvedPinArmResult {
  upperArm: BonePoseAngles;
  lowerArm: BonePoseAngles;
  hand: BonePoseAngles;
}

/**
 * Solves exact 2-bone IK + 2-pass wrist-pivot palm compensation + palm orientation
 * for one arm targeting a calibrated character pin, including full hips/spine/chest/
 * clavicle/neck/head FK tracking, cyclic pin micro-motion, and muzzle-clearance arcs.
 */
export function solveGesturePinArmAngles(opts: {
  snapshot: GestureRigPinSnapshot;
  side: 'left' | 'right';
  spec: GesturePinTargetSpec;
  /** 0..1 contact weight (controls smooth blending from rest pose to pin) */
  contactWeight: number;
  /** Raw curve weight (can slightly dip < 0 during anticipation or > 1 during overshoot) */
  armWeight: number;
  /** 0..1 bell peaking mid-travel to swing smoothly around protruding muzzles */
  approachArc: number;
  /** 0..1 normalized gesture time for cyclic micro-motions */
  u: number;
  /** Intensity multiplier (0.4..1.6) */
  amp: number;
  /** Current gesture bone angles for hips/spine/chest/shoulders/neck/head */
  bodyBones: Record<string, BonePoseAngles>;
}): SolvedPinArmResult | null {
  const {
    snapshot,
    side,
    spec,
    contactWeight,
    armWeight,
    approachArc,
    u,
    amp,
    bodyBones,
  } = opts;

  const armSnap = side === 'left' ? snapshot.arms.left : snapshot.arms.right;
  const pinSnap = snapshot.pins[spec.anchorId];
  if (!armSnap || !pinSnap) return null;

  const def = CONTACT_ANCHOR_BY_ID[spec.anchorId];
  const baseClearance = def?.clearanceMeters ?? 0.035;
  const sideSign = side === 'left' ? 1 : -1; // +X is character's left side when facing +Z

  _vTarget.set(pinSnap.posChar[0], pinSnap.posChar[1], pinSnap.posChar[2]);
  _vNorm.set(pinSnap.normChar[0], pinSnap.normChar[1], pinSnap.normChar[2]).normalize();

  // Load full active torso/head/clavicle rotation chain
  loadChainQuats(snapshot, bodyBones, false);
  applyPinFKChain(snapshot, spec.anchorId, pinSnap.group, bodyBones, _vTarget, _vNorm, false);

  // Apply pin clearance + spec local offset (rotated with head/torso so offsets stay face-aligned!)
  const totalClearance = (baseClearance + (spec.extraClearanceM ?? 0.008)) * snapshot.avgScale;
  _vTarget.addScaledVector(_vNorm, totalClearance);
  if (spec.localOffsetM) {
    _vPalmOff.set(
      spec.localOffsetM[0] * snapshot.avgScale,
      spec.localOffsetM[1] * snapshot.avgScale,
      spec.localOffsetM[2] * snapshot.avgScale
    );
    if (pinSnap.group === 'face' || pinSnap.group === 'head') {
      _vPalmOff
        .applyQuaternion(_qHeadRot)
        .applyQuaternion(_qNeckRot)
        .applyQuaternion(_qChestRot)
        .applyQuaternion(_qSpineRot)
        .applyQuaternion(_qHipsRot);
    } else if (pinSnap.group !== 'hands') {
      _vPalmOff
        .applyQuaternion(_qChestRot)
        .applyQuaternion(_qSpineRot)
        .applyQuaternion(_qHipsRot);
    }
    _vTarget.add(_vPalmOff);
  }

  // Apply cyclic micro-motion on top of pin (rub, pat, scratch, sweep, shake, wag)
  const motionKind = spec.motionKind ?? 'hold';
  const motionAmp =
    (spec.motionAmpM ?? 0.028) * snapshot.avgScale * Math.min(1.35, Math.max(0.6, amp));
  const cycles = spec.motionCycles ?? 3;
  const phase = u * Math.PI * 2 * cycles;
  const activeMotionW = THREE.MathUtils.clamp(contactWeight, 0, 1);

  if (motionKind === 'pat') {
    // Rhythmic tap in/out along pin normal
    const tap = (0.5 - 0.5 * Math.cos(phase)) * motionAmp * 1.4 * activeMotionW;
    _vTarget.addScaledVector(_vNorm, tap);
  } else if (motionKind === 'rub') {
    // Circular belly/cheek rub tangent to pin surface
    _vTarget.x += Math.cos(phase) * motionAmp * 1.45 * activeMotionW;
    _vTarget.y += Math.sin(phase) * motionAmp * 1.15 * activeMotionW;
  } else if (motionKind === 'scratch') {
    // Fast tiny scratch oscillation
    _vTarget.x += Math.sin(phase * 1.5) * motionAmp * 0.75 * activeMotionW;
    _vTarget.y += Math.cos(phase * 1.5) * motionAmp * 0.65 * activeMotionW;
  } else if (motionKind === 'sweep') {
    // Sweep outward away from pin after contact (e.g. blow kiss / chef's kiss / dust off)
    const sweepT = THREE.MathUtils.smoothstep(u, 0.36, 0.78);
    _vTarget.addScaledVector(_vNorm, sweepT * motionAmp * 4.2);
    _vTarget.x += sideSign * sweepT * motionAmp * 2.2;
    _vTarget.y += sweepT * motionAmp * 1.4;
  } else if (motionKind === 'shake') {
    _vTarget.y += Math.sin(phase) * motionAmp * 1.6 * activeMotionW;
    _vTarget.z += Math.cos(phase) * motionAmp * 0.7 * activeMotionW;
  } else if (motionKind === 'wag') {
    _vTarget.x += Math.sin(phase) * motionAmp * 1.7 * activeMotionW;
  }

  // Wrist-plane auto-avoidance for protruding muzzles during approach & departure:
  // flares target slightly forward + laterally outside the snout arc so the hand never clips through the muzzle.
  const isFacial = pinSnap.group === 'face' || pinSnap.group === 'head';
  const muzzleClear = isFacial ? Math.max(0.025, snapshot.muzzleProtrusionZ * 0.85) : 0;
  if (muzzleClear > 0.005 && approachArc > 0.01) {
    _vTarget.z += approachArc * muzzleClear * snapshot.avgScale;
    _vTarget.x += sideSign * approachArc * (0.045 + muzzleClear * 0.45) * snapshot.avgScale;
  }

  // Subtle overshoot push along pin normal/height (clamped so it doesn't penetrate skin!)
  const overDelta = armWeight - 1;
  if (overDelta > 0.005) {
    _vTarget.y += overDelta * 0.032 * snapshot.avgScale;
    _vTarget.addScaledVector(_vNorm, overDelta * 0.018 * snapshot.avgScale);
  }

  // Compute exact arm parent rotation chain: Q_armParent = Q_hips * Q_spine * Q_chest * Q_shoulder
  const shPivot = side === 'left' ? snapshot.pivots.leftShoulder : snapshot.pivots.rightShoulder;
  const shAngles = side === 'left' ? bodyBones.leftShoulder : bodyBones.rightShoulder;
  if (shPivot) {
    anglesToQuat(shAngles, _qShoulderRot);
  } else {
    _qShoulderRot.identity();
  }

  _qArmParent
    .copy(_qHipsRot)
    .multiply(_qSpineRot)
    .multiply(_qChestRot)
    .multiply(_qShoulderRot);

  // Transform shoulder socket position through exact parent chain: clavicle -> chest -> spine -> hips
  _vU.set(armSnap.upperPosChar[0], armSnap.upperPosChar[1], armSnap.upperPosChar[2]);
  rotatePointAroundPivot(_vU, shPivot, _qShoulderRot);
  rotatePointAroundPivot(_vU, snapshot.pivots.chest, _qChestRot);
  rotatePointAroundPivot(_vU, snapshot.pivots.spine, _qSpineRot);
  rotatePointAroundPivot(_vU, snapshot.pivots.hips, _qHipsRot);

  // Rotate canonical arm start directions by Q_armParent so IK starts from the exact live torso/clavicle orientation!
  _vSeg1
    .set(armSnap.upperRestDirChar[0], armSnap.upperRestDirChar[1], armSnap.upperRestDirChar[2])
    .applyQuaternion(_qArmParent)
    .normalize();
  _vSeg2
    .set(armSnap.lowerRestDirChar[0], armSnap.lowerRestDirChar[1], armSnap.lowerRestDirChar[2])
    .applyQuaternion(_qArmParent)
    .normalize();

  // Adaptive elbow pole + extra outward flare for protruding muzzles
  computeAdaptiveArmPoleChar(side, _vU, _vTarget, _qArmParent, _vPole);
  const muzzlePoleFlare =
    isFacial && snapshot.muzzleProtrusionZ > 0.03
      ? sideSign * Math.min(26, snapshot.muzzleProtrusionZ * 90)
      : 0;
  const defaultPinPoleBias =
    def?.poleTwistBiasDeg?.[side === 'left' ? 'leftHand' : 'rightHand'] ?? 0;
  const totalPoleTwistDeg = (spec.poleTwistDeg ?? defaultPinPoleBias) + muzzlePoleFlare;

  // Check if target is near or beyond wrist-only reach (e.g. long horse snout or tall ears)
  const wristOnlyMaxReach = armSnap.upperLen + armSnap.lowerLen - 0.008;
  const targetReachVec = _vL.copy(_vTarget).sub(_vU);
  const targetDist = targetReachVec.length();
  const reachDir = targetDist > 1e-4 ? targetReachVec.divideScalar(targetDist) : _vL.set(0, 0, 1);
  // Smoothly engage reach-extension when target distance approaches/exceeds wrist-only reach
  const reachExtendBlend =
    armSnap.palmOffsetLen > 0.005
      ? THREE.MathUtils.clamp(
          (targetDist - (wristOnlyMaxReach - armSnap.palmOffsetLen * 0.35)) /
            Math.max(0.02, armSnap.palmOffsetLen * 1.15),
          0,
          1
        )
      : 0;

  // PASS 1: Solve 2-bone IK to palm center target with palmOffsetLen along forearm
  let solved = solveExactTwoBoneCharSpaceAngles({
    upperPosChar: _vU,
    upperCurDirChar: _vSeg1,
    lowerCurDirChar: _vSeg2,
    upperLen: armSnap.upperLen,
    lowerLen: armSnap.lowerLen,
    palmOffsetLen: armSnap.palmOffsetLen,
    targetChar: _vTarget,
    poleDirChar: _vPole,
    poleTwistDeg: totalPoleTwistDeg,
    upperFrameQuat: _qArmParent,
    lowerStartFrameQuat: _qArmParent,
    upperStartQuat: _qId,
    lowerStartQuat: _qId,
  });
  if (!solved) return null;

  let wristAngles = solvePalmWristAngles({
    side,
    palmMode: spec.palmMode,
    pinNormChar: _vNorm,
    armParentQuat: _qArmParent,
    upperAngles: solved.upperAngles,
    lowerAngles: solved.lowerAngles,
    restFingerDirChar: armSnap.palmOffsetVecChar,
    fingerUpBias: spec.fingerUpBias,
    wristRollOffsetDeg: spec.wristRollOffsetDeg,
    reachExtendDir: reachDir,
    reachExtendBlend,
    outHandQuat: _qHand,
  });

  // PASS 2: Exact wrist-pivot compensation (matches StoryViewport3D's 2-pass magnetic SmartSnap!)
  // Compute where the rotated palm offset lands relative to the wrist joint and re-solve the wrist
  // directly to `target - rotatedPalmOffset` with `palmOffsetLen = 0` so the palm center hits dead-on!
  if (armSnap.palmOffsetLen > 0.005) {
    _eScratch.set(
      THREE.MathUtils.degToRad(solved.upperAngles.rxDeg),
      THREE.MathUtils.degToRad(solved.upperAngles.ryDeg),
      THREE.MathUtils.degToRad(solved.upperAngles.rzDeg),
      'XYZ'
    );
    _qUpper.setFromEuler(_eScratch);
    _eScratch.set(
      THREE.MathUtils.degToRad(solved.lowerAngles.rxDeg),
      THREE.MathUtils.degToRad(solved.lowerAngles.ryDeg),
      THREE.MathUtils.degToRad(solved.lowerAngles.rzDeg),
      'XYZ'
    );
    _qLower.setFromEuler(_eScratch);
    _qHandWorldDelta
      .copy(_qArmParent)
      .multiply(_qUpper)
      .multiply(_qLower)
      .multiply(_qHand);

    _vPalmOff
      .set(armSnap.palmOffsetVecChar[0], armSnap.palmOffsetVecChar[1], armSnap.palmOffsetVecChar[2])
      .applyQuaternion(_qHandWorldDelta);
    _vCompTarget.copy(_vTarget).sub(_vPalmOff);

    const pass2 = solveExactTwoBoneCharSpaceAngles({
      upperPosChar: _vU,
      upperCurDirChar: _vSeg1,
      lowerCurDirChar: _vSeg2,
      upperLen: armSnap.upperLen,
      lowerLen: armSnap.lowerLen,
      palmOffsetLen: 0,
      targetChar: _vCompTarget,
      poleDirChar: _vPole,
      poleTwistDeg: totalPoleTwistDeg,
      upperFrameQuat: _qArmParent,
      lowerStartFrameQuat: _qArmParent,
      upperStartQuat: _qId,
      lowerStartQuat: _qId,
    });
    if (pass2) {
      solved = pass2;
      wristAngles = solvePalmWristAngles({
        side,
        palmMode: spec.palmMode,
        pinNormChar: _vNorm,
        armParentQuat: _qArmParent,
        upperAngles: solved.upperAngles,
        lowerAngles: solved.lowerAngles,
        restFingerDirChar: armSnap.palmOffsetVecChar,
        fingerUpBias: spec.fingerUpBias,
        wristRollOffsetDeg: spec.wristRollOffsetDeg,
        reachExtendDir: reachDir,
        reachExtendBlend,
      });
    }
  }

  // Blend smoothly from rest (0,0,0) -> solved angles using contactWeight (and allow slight anticipation dip)
  const w = THREE.MathUtils.clamp(contactWeight, 0, 1);
  const antDip = armWeight < 0 ? armWeight : 0; // negative during anticipation

  // During anticipation wind-up, drop elbow slightly back/down before rising
  const antUpperRx = antDip * -16;
  const antUpperRz = antDip * sideSign * -10;
  const antLowerRx = antDip * 14;

  return {
    upperArm: [
      solved.upperAngles.rxDeg * w + antUpperRx,
      solved.upperAngles.ryDeg * w,
      solved.upperAngles.rzDeg * w + antUpperRz,
    ],
    lowerArm: [
      solved.lowerAngles.rxDeg * w + antLowerRx,
      solved.lowerAngles.ryDeg * w,
      solved.lowerAngles.rzDeg * w,
    ],
    hand: [wristAngles[0] * w, wristAngles[1] * w, wristAngles[2] * w],
  };
}

export const GESTURE_PIN_ARC_SAMPLES = 16;

export interface GesturePinOverlayResult {
  /** Calibrated magnetic pin center on the head/body (tracks live head/torso gesture rotation) */
  pinPosChar: [number, number, number];
  /** Target palm contact spot including clearance & active micro-motion */
  contactPosChar: [number, number, number];
  /** Outward unit surface normal at the pin */
  pinNormChar: [number, number, number];
  /** Current travel bead position along the approach/clearance arc */
  travelBeadChar: [number, number, number];
  /** True when a protruding muzzle clearance arc is active for this facial pin */
  hasMuzzleClearance: boolean;
}

const _vOverlayPin = new THREE.Vector3();
const _vOverlayContact = new THREE.Vector3();
const _vOverlayNorm = new THREE.Vector3();
const _vOverlayRestHand = new THREE.Vector3();
const _vOverlayArcPt = new THREE.Vector3();

/**
 * Evaluates live character-space positions for the Gesture Designer's 3D Pin Contact
 * Overlay: calibrated pin spot, palm contact disc center/normal, and the 16-point
 * approach & muzzle-clearance arc written in-place into `outArcPositions` (zero GC).
 */
export function computeGesturePinOverlayData(opts: {
  snapshot: GestureRigPinSnapshot;
  side: 'left' | 'right';
  spec: GesturePinTargetSpec;
  contactWeight: number;
  u: number;
  amp: number;
  mirror?: boolean;
  bodyBones: Record<string, BonePoseAngles>;
  hipsOffsetY?: number;
  outArcPositions?: Float32Array;
}): GesturePinOverlayResult | null {
  const {
    snapshot,
    side,
    spec,
    contactWeight,
    u,
    amp,
    mirror = false,
    bodyBones,
    hipsOffsetY = 0,
    outArcPositions,
  } = opts;

  const armSnap = side === 'left' ? snapshot.arms.left : snapshot.arms.right;
  const pinSnap = snapshot.pins[spec.anchorId];
  if (!armSnap || !pinSnap) return null;

  const def = CONTACT_ANCHOR_BY_ID[spec.anchorId];
  const baseClearance = def?.clearanceMeters ?? 0.035;
  const sideSign = side === 'left' ? 1 : -1;

  _vOverlayPin.set(pinSnap.posChar[0], pinSnap.posChar[1], pinSnap.posChar[2]);
  _vOverlayNorm.set(pinSnap.normChar[0], pinSnap.normChar[1], pinSnap.normChar[2]).normalize();

  loadChainQuats(snapshot, bodyBones, mirror);
  applyPinFKChain(
    snapshot,
    spec.anchorId,
    pinSnap.group,
    bodyBones,
    _vOverlayPin,
    _vOverlayNorm,
    mirror
  );

  // Compute palm contact center with clearance + local offset + active micro-motion
  const totalClearance = (baseClearance + (spec.extraClearanceM ?? 0.008)) * snapshot.avgScale;
  _vOverlayContact.copy(_vOverlayPin).addScaledVector(_vOverlayNorm, totalClearance);
  if (spec.localOffsetM) {
    _vPalmOff.set(
      spec.localOffsetM[0] * snapshot.avgScale,
      spec.localOffsetM[1] * snapshot.avgScale,
      spec.localOffsetM[2] * snapshot.avgScale
    );
    if (pinSnap.group === 'face' || pinSnap.group === 'head') {
      _vPalmOff
        .applyQuaternion(_qHeadRot)
        .applyQuaternion(_qNeckRot)
        .applyQuaternion(_qChestRot)
        .applyQuaternion(_qSpineRot)
        .applyQuaternion(_qHipsRot);
    } else if (pinSnap.group !== 'hands') {
      _vPalmOff
        .applyQuaternion(_qChestRot)
        .applyQuaternion(_qSpineRot)
        .applyQuaternion(_qHipsRot);
    }
    _vOverlayContact.add(_vPalmOff);
  }

  const motionKind = spec.motionKind ?? 'hold';
  const motionAmp =
    (spec.motionAmpM ?? 0.028) * snapshot.avgScale * Math.min(1.35, Math.max(0.6, amp));
  const cycles = spec.motionCycles ?? 3;
  const phase = u * Math.PI * 2 * cycles;
  const activeMotionW = THREE.MathUtils.clamp(contactWeight, 0, 1);

  if (motionKind === 'pat') {
    const tap = (0.5 - 0.5 * Math.cos(phase)) * motionAmp * 1.4 * activeMotionW;
    _vOverlayContact.addScaledVector(_vOverlayNorm, tap);
  } else if (motionKind === 'rub') {
    _vOverlayContact.x += Math.cos(phase) * motionAmp * 1.45 * activeMotionW;
    _vOverlayContact.y += Math.sin(phase) * motionAmp * 1.15 * activeMotionW;
  } else if (motionKind === 'scratch') {
    _vOverlayContact.x += Math.sin(phase * 1.5) * motionAmp * 0.75 * activeMotionW;
    _vOverlayContact.y += Math.cos(phase * 1.5) * motionAmp * 0.65 * activeMotionW;
  } else if (motionKind === 'sweep') {
    const sweepT = THREE.MathUtils.smoothstep(u, 0.36, 0.78);
    _vOverlayContact.addScaledVector(_vOverlayNorm, sweepT * motionAmp * 4.2);
    _vOverlayContact.x += sideSign * sweepT * motionAmp * 2.2;
    _vOverlayContact.y += sweepT * motionAmp * 1.4;
  } else if (motionKind === 'shake') {
    _vOverlayContact.y += Math.sin(phase) * motionAmp * 1.6 * activeMotionW;
    _vOverlayContact.z += Math.cos(phase) * motionAmp * 0.7 * activeMotionW;
  } else if (motionKind === 'wag') {
    _vOverlayContact.x += Math.sin(phase) * motionAmp * 1.7 * activeMotionW;
  }

  // Approximate canonical rest hand start point (shoulder + upper + lower + palm segments)
  _vOverlayRestHand.set(
    armSnap.upperPosChar[0] +
      armSnap.upperRestDirChar[0] * armSnap.upperLen +
      armSnap.lowerRestDirChar[0] * armSnap.lowerLen +
      armSnap.palmOffsetVecChar[0],
    armSnap.upperPosChar[1] +
      armSnap.upperRestDirChar[1] * armSnap.upperLen +
      armSnap.lowerRestDirChar[1] * armSnap.lowerLen +
      armSnap.palmOffsetVecChar[1],
    armSnap.upperPosChar[2] +
      armSnap.upperRestDirChar[2] * armSnap.upperLen +
      armSnap.lowerRestDirChar[2] * armSnap.lowerLen +
      armSnap.palmOffsetVecChar[2]
  );
  rotatePointAroundPivot(_vOverlayRestHand, snapshot.pivots.chest, _qChestRot);
  rotatePointAroundPivot(_vOverlayRestHand, snapshot.pivots.spine, _qSpineRot);
  rotatePointAroundPivot(_vOverlayRestHand, snapshot.pivots.hips, _qHipsRot);

  if (Math.abs(hipsOffsetY) > 0.0005) {
    _vOverlayPin.y += hipsOffsetY;
    _vOverlayContact.y += hipsOffsetY;
    _vOverlayRestHand.y += hipsOffsetY;
  }

  const isFacial = pinSnap.group === 'face' || pinSnap.group === 'head';
  const muzzleClear = isFacial ? Math.max(0.025, snapshot.muzzleProtrusionZ * 0.85) : 0;
  const hasMuzzleClearance = isFacial && snapshot.muzzleProtrusionZ > 0.03;

  const evalArcAt = (sNorm: number, out: THREE.Vector3) => {
    const t = THREE.MathUtils.clamp(sNorm, 0, 1);
    const bell = Math.sin(t * Math.PI);
    out.lerpVectors(_vOverlayRestHand, _vOverlayContact, t);
    if (muzzleClear > 0.005) {
      out.z += bell * muzzleClear * snapshot.avgScale;
      out.x += sideSign * bell * (0.045 + muzzleClear * 0.45) * snapshot.avgScale;
    } else {
      // Gentle natural forward swing arc for body pins
      out.z += bell * 0.04 * snapshot.avgScale;
      out.x += sideSign * bell * 0.03 * snapshot.avgScale;
    }
    if (mirror) out.x = -out.x;
  };

  if (outArcPositions && outArcPositions.length >= GESTURE_PIN_ARC_SAMPLES * 3) {
    for (let i = 0; i < GESTURE_PIN_ARC_SAMPLES; i++) {
      const sNorm = i / (GESTURE_PIN_ARC_SAMPLES - 1);
      evalArcAt(sNorm, _vOverlayArcPt);
      const base = i * 3;
      outArcPositions[base] = _vOverlayArcPt.x;
      outArcPositions[base + 1] = _vOverlayArcPt.y;
      outArcPositions[base + 2] = _vOverlayArcPt.z;
    }
  }

  evalArcAt(activeMotionW, _vOverlayArcPt);
  const mirrorSign = mirror ? -1 : 1;

  return {
    pinPosChar: [_vOverlayPin.x * mirrorSign, _vOverlayPin.y, _vOverlayPin.z],
    contactPosChar: [_vOverlayContact.x * mirrorSign, _vOverlayContact.y, _vOverlayContact.z],
    pinNormChar: [_vOverlayNorm.x * mirrorSign, _vOverlayNorm.y, _vOverlayNorm.z],
    travelBeadChar: [_vOverlayArcPt.x, _vOverlayArcPt.y, _vOverlayArcPt.z],
    hasMuzzleClearance,
  };
}



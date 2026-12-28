import * as THREE from 'three';
import type { RigBoneRole } from '../../types/maker';
import type {
  StoryLimbPinId,
  StoryPoseAssistSettings,
  StoryPoseIntentId,
  StoryPuppetJointPose,
  StoryPuppetPartId,
} from '../../types/story';
import { computeWalkStepHipTravel } from '../../components/story/storyWalkGait';
import { computeAdaptiveArmPoleChar, computeAdaptiveLegPoleChar } from './storySmartSnap';

/**
 * Full-Body IK, World-Space Limb Pinning, Center-of-Mass Auto-Balance,
 * Pose Intent Bias, Auto-Clavicle, Gaze Magnet, Naturalize, and Soft Physics/Ragdoll.
 *
 * All per-frame helpers use pre-allocated module-scope scratch objects to maintain
 * zero GC pressure inside the StoryViewport3D animation loop.
 */

export interface FullBodyLimbChainDef {
  pinId: StoryLimbPinId;
  upperPart: StoryPuppetPartId;
  lowerPart: StoryPuppetPartId;
  endPart: StoryPuppetPartId;
  claviclePart?: StoryPuppetPartId;
  upperRole: RigBoneRole;
  lowerRole: RigBoneRole;
  endRole: RigBoneRole;
  clavicleRole?: RigBoneRole;
  poleChar: [number, number, number];
  isArm: boolean;
  sideSign: 1 | -1; // +1 for left, -1 for right
}

export const FULL_BODY_LIMB_CHAINS: Record<StoryLimbPinId, FullBodyLimbChainDef> = {
  leftFoot: {
    pinId: 'leftFoot',
    upperPart: 'leftLeg',
    lowerPart: 'leftLowerLeg',
    endPart: 'leftFoot',
    upperRole: 'leftUpperLeg',
    lowerRole: 'leftLowerLeg',
    endRole: 'leftFoot',
    poleChar: [0.06, 0, 1],
    isArm: false,
    sideSign: 1,
  },
  rightFoot: {
    pinId: 'rightFoot',
    upperPart: 'rightLeg',
    lowerPart: 'rightLowerLeg',
    endPart: 'rightFoot',
    upperRole: 'rightUpperLeg',
    lowerRole: 'rightLowerLeg',
    endRole: 'rightFoot',
    poleChar: [-0.06, 0, 1],
    isArm: false,
    sideSign: -1,
  },
  leftHand: {
    pinId: 'leftHand',
    upperPart: 'leftArm',
    lowerPart: 'leftLowerArm',
    endPart: 'leftHand',
    claviclePart: 'leftShoulder',
    upperRole: 'leftUpperArm',
    lowerRole: 'leftLowerArm',
    endRole: 'leftHand',
    clavicleRole: 'leftShoulder',
    poleChar: [0.25, -0.35, -1],
    isArm: true,
    sideSign: 1,
  },
  rightHand: {
    pinId: 'rightHand',
    upperPart: 'rightArm',
    lowerPart: 'rightLowerArm',
    endPart: 'rightHand',
    claviclePart: 'rightShoulder',
    upperRole: 'rightUpperArm',
    lowerRole: 'rightLowerArm',
    endRole: 'rightHand',
    clavicleRole: 'rightShoulder',
    poleChar: [-0.25, -0.35, -1],
    isArm: true,
    sideSign: -1,
  },
};

export const LIMB_PIN_LABELS: Record<StoryLimbPinId, string> = {
  leftFoot: 'L Foot',
  rightFoot: 'R Foot',
  leftHand: 'L Hand',
  rightHand: 'R Hand',
};

export function puppetPartToLimbPin(
  partId: StoryPuppetPartId | null | undefined
): StoryLimbPinId | null {
  switch (partId) {
    case 'leftFoot':
    case 'leftLowerLeg':
    case 'leftLeg':
      return 'leftFoot';
    case 'rightFoot':
    case 'rightLowerLeg':
    case 'rightLeg':
      return 'rightFoot';
    case 'leftHand':
    case 'leftLowerArm':
    case 'leftArm':
      return 'leftHand';
    case 'rightHand':
    case 'rightLowerArm':
    case 'rightArm':
      return 'rightHand';
    default:
      return null;
  }
}

export interface BoneResolver {
  resolveBone: (role: RigBoneRole) => THREE.Object3D | null;
  applyAdditiveCharAngles?: (role: RigBoneRole, anglesDeg: [number, number, number]) => void;
  charRoot: THREE.Object3D;
}

export interface CharacterPhysicsState {
  // Spring settle state (hips velocity + upper-body lag angles)
  prevHipsWorld: THREE.Vector3;
  hipsVel: THREE.Vector3;
  torsoLagDeg: THREE.Vector3;
  torsoLagVel: THREE.Vector3;
  headLagDeg: THREE.Vector3;
  headLagVel: THREE.Vector3;
  armLagDeg: number;
  armLagVel: number;
  initialized: boolean;
  // Ragdoll drop / collapse state
  ragdollActive: boolean;
  ragdollTime: number;
  ragdollHipDrop: number;
  ragdollHipVelY: number;
  ragdollPitchDeg: number;
  ragdollPitchVel: number;
  ragdollRollDeg: number;
  ragdollRollVel: number;
  ragdollLimbAngles: Record<string, [number, number, number]>;
}

export function createCharacterPhysicsState(): CharacterPhysicsState {
  return {
    prevHipsWorld: new THREE.Vector3(),
    hipsVel: new THREE.Vector3(),
    torsoLagDeg: new THREE.Vector3(),
    torsoLagVel: new THREE.Vector3(),
    headLagDeg: new THREE.Vector3(),
    headLagVel: new THREE.Vector3(),
    armLagDeg: 0,
    armLagVel: 0,
    initialized: false,
    ragdollActive: false,
    ragdollTime: 0,
    ragdollHipDrop: 0,
    ragdollHipVelY: 0,
    ragdollPitchDeg: 0,
    ragdollPitchVel: 0,
    ragdollRollDeg: 0,
    ragdollRollVel: 0,
    ragdollLimbAngles: {},
  };
}

export interface LiveFullBodyResult {
  comFloorWorld: THREE.Vector3 | null;
  supportCenterWorld: THREE.Vector3 | null;
  isBalanced: boolean;
  activePinWorldPositions: { pinId: StoryLimbPinId; pos: THREE.Vector3 }[];
}

// Module-scope zero-GC scratch math objects
const _charInv = new THREE.Matrix4();
const _charWorldQuat = new THREE.Quaternion();
const _charWorldQuatInv = new THREE.Quaternion();
const _parentWorldQuat = new THREE.Quaternion();
const _parentWorldQuatInv = new THREE.Quaternion();
const _uWorld = new THREE.Vector3();
const _lWorld = new THREE.Vector3();
const _eWorld = new THREE.Vector3();
const _tWorld = new THREE.Vector3();
const _uChar = new THREE.Vector3();
const _lChar = new THREE.Vector3();
const _eChar = new THREE.Vector3();
const _tChar = new THREE.Vector3();
const _seg1 = new THREE.Vector3();
const _seg2 = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _midChar = new THREE.Vector3();
const _clampedEnd = new THREE.Vector3();
const _dirA = new THREE.Vector3();
const _dirB = new THREE.Vector3();
const _qDeltaChar = new THREE.Quaternion();
const _qWorldDelta = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
const _qTwist = new THREE.Quaternion();
const _eulerScratch = new THREE.Euler(0, 0, 0, 'XYZ');
const _vHead = new THREE.Vector3();
const _vChest = new THREE.Vector3();
const _vHips = new THREE.Vector3();
const _vLFoot = new THREE.Vector3();
const _vRFoot = new THREE.Vector3();
const _vCom = new THREE.Vector3();
const _vSupport = new THREE.Vector3();
const _vGazeDir = new THREE.Vector3();
const _vHeadFwd = new THREE.Vector3();
const _comFloorOut = new THREE.Vector3();
const _supportOut = new THREE.Vector3();
const _ancUpA = new THREE.Vector3();
const _ancUpB = new THREE.Vector3();
const _ancUpDir = new THREE.Vector3();
const _ancQuat = new THREE.Quaternion();
const _unitUp = new THREE.Vector3(0, 1, 0);

function applyCharSpaceDeltaToBone(
  bone: THREE.Object3D,
  charWorldQuat: THREE.Quaternion,
  deltaCharQuat: THREE.Quaternion
): void {
  // Convert character-space delta quaternion to bone's parent-local space and pre-multiply
  _qWorldDelta.copy(charWorldQuat).multiply(deltaCharQuat).multiply(_charWorldQuatInv);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_parentWorldQuat);
    _parentWorldQuatInv.copy(_parentWorldQuat).invert();
    _qLocalDelta.copy(_parentWorldQuatInv).multiply(_qWorldDelta).multiply(_parentWorldQuat);
    bone.quaternion.premultiply(_qLocalDelta);
  } else {
    bone.quaternion.premultiply(_qWorldDelta);
  }
}

/**
 * Solve 2-bone analytic IK directly on the live bone hierarchy in character space,
 * honoring pole twist and optional Auto-Clavicle shoulder lift.
 */
export function solveLiveTwoBoneLimbIK(
  resolver: BoneResolver,
  chain: FullBodyLimbChainDef,
  targetWorldPos: THREE.Vector3,
  options?: {
    poleTwistDeg?: number;
    autoClavicle?: boolean;
    intent?: StoryPoseIntentId;
    weight?: number;
    poleCharOverride?: [number, number, number];
    anklePitchDeg?: number;
  }
): boolean {
  const uNode = resolver.resolveBone(chain.upperRole);
  const lNode = resolver.resolveBone(chain.lowerRole);
  const eNode = resolver.resolveBone(chain.endRole);
  if (!uNode || !lNode || !eNode) return false;

  const weight = THREE.MathUtils.clamp(options?.weight ?? 1.0, 0, 1);
  if (weight <= 0.001) return false;

  resolver.charRoot.updateMatrixWorld(true);
  _charInv.copy(resolver.charRoot.matrixWorld).invert();
  resolver.charRoot.getWorldQuaternion(_charWorldQuat);
  _charWorldQuatInv.copy(_charWorldQuat).invert();

  // Optional Auto-Clavicle lift before arm IK so the shoulder naturally rises when reaching up
  if (chain.isArm && options?.autoClavicle !== false && chain.clavicleRole) {
    const clavNode = resolver.resolveBone(chain.clavicleRole);
    if (clavNode) {
      uNode.getWorldPosition(_uWorld);
      _uChar.copy(_uWorld).applyMatrix4(_charInv);
      _tChar.copy(targetWorldPos).applyMatrix4(_charInv);
      const liftY = _tChar.y - _uChar.y;
      if (liftY > 0.04) {
        const liftFactor = THREE.MathUtils.clamp((liftY - 0.04) / 0.45, 0, 1);
        const shrugDeg = liftFactor * 18 * weight;
        // Left shoulder lifts with +Z or -Z depending on sideSign; keep subtle & natural
        const rollRad = THREE.MathUtils.degToRad(shrugDeg * chain.sideSign);
        _eulerScratch.set(0, 0, rollRad);
        _qDeltaChar.setFromEuler(_eulerScratch);
        applyCharSpaceDeltaToBone(clavNode, _charWorldQuat, _qDeltaChar);
        resolver.charRoot.updateMatrixWorld(true);
      }
    }
  }

  uNode.getWorldPosition(_uWorld);
  lNode.getWorldPosition(_lWorld);
  eNode.getWorldPosition(_eWorld);

  _uChar.copy(_uWorld).applyMatrix4(_charInv);
  _lChar.copy(_lWorld).applyMatrix4(_charInv);
  _eChar.copy(_eWorld).applyMatrix4(_charInv);
  _tChar.copy(targetWorldPos).applyMatrix4(_charInv);

  _seg1.subVectors(_lChar, _uChar);
  _seg2.subVectors(_eChar, _lChar);
  const L1 = _seg1.length();
  const L2 = _seg2.length();
  if (L1 < 1e-4 || L2 < 1e-4) return false;

  _seg1.divideScalar(L1);
  _seg2.divideScalar(L2);

  _toTarget.subVectors(_tChar, _uChar);
  const rawDist = _toTarget.length();
  if (rawDist < 1e-4) return false;

  _fwd.copy(_toTarget).divideScalar(rawDist);
  const minReach = Math.abs(L1 - L2) + 0.015;
  const maxReach = L1 + L2 - 0.005;
  const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

  // Build anatomical pole vector + live torso/pelvis alignment + intent bias + user pole twist
  if (options?.poleCharOverride) {
    _pole.set(
      options.poleCharOverride[0],
      options.poleCharOverride[1],
      options.poleCharOverride[2]
    );
  } else {
    // Estimate live spine/pelvis tilt in character space so pinned knees & elbows stay
    // anatomically aligned even when leaning, sitting, or lying down.
    _ancQuat.identity();
    const hipsNode = resolver.resolveBone('hips');
    const spineNode = resolver.resolveBone('chest') ?? resolver.resolveBone('spine');
    if (hipsNode && spineNode && hipsNode !== spineNode) {
      hipsNode.getWorldPosition(_ancUpA);
      spineNode.getWorldPosition(_ancUpB);
      _ancUpA.applyMatrix4(_charInv);
      _ancUpB.applyMatrix4(_charInv);
      _ancUpDir.subVectors(_ancUpB, _ancUpA);
      if (_ancUpDir.lengthSq() > 1e-4) {
        _ancUpDir.normalize();
        _ancQuat.setFromUnitVectors(_unitUp, _ancUpDir);
      }
    }

    const side: 'left' | 'right' = chain.sideSign > 0 ? 'left' : 'right';
    if (chain.isArm) {
      computeAdaptiveArmPoleChar(side, _uChar, _tChar, _ancQuat, _pole);
    } else {
      computeAdaptiveLegPoleChar(side, _uChar, _tChar, _ancQuat, _pole, options?.intent);
    }
  }
  _pole.normalize();

  const twistDeg = options?.poleTwistDeg ?? 0;
  if (Math.abs(twistDeg) > 0.25) {
    _qTwist.setFromAxisAngle(_fwd, THREE.MathUtils.degToRad(twistDeg));
    _pole.applyQuaternion(_qTwist);
  }

  // Orthogonalize pole against target direction
  _bend.copy(_pole).addScaledVector(_fwd, -_pole.dot(_fwd));
  if (_bend.lengthSq() < 1e-5) {
    _bend.set(0, 0, 1).cross(_fwd);
    if (_bend.lengthSq() < 1e-5) {
      _bend.set(1, 0, 0).cross(_fwd);
    }
  }
  _bend.normalize();

  const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  _midChar
    .copy(_uChar)
    .addScaledVector(_fwd, L1 * cosAlpha)
    .addScaledVector(_bend, L1 * sinAlpha);
  _clampedEnd.copy(_uChar).addScaledVector(_fwd, d);

  _dirA.subVectors(_midChar, _uChar).normalize();
  _dirB.subVectors(_clampedEnd, _midChar).normalize();

  // Apply upper bone delta
  _qDeltaChar.setFromUnitVectors(_seg1, _dirA);
  if (weight < 0.999) {
    _qLocalDelta.identity().slerp(_qDeltaChar, weight);
    _qDeltaChar.copy(_qLocalDelta);
  }
  applyCharSpaceDeltaToBone(uNode, _charWorldQuat, _qDeltaChar);

  // Re-evaluate lower bone world direction after rotating upper bone, then align lower bone
  uNode.updateMatrixWorld(true);
  lNode.getWorldPosition(_lWorld);
  eNode.getWorldPosition(_eWorld);
  _lChar.copy(_lWorld).applyMatrix4(_charInv);
  _eChar.copy(_eWorld).applyMatrix4(_charInv);
  _seg2.subVectors(_eChar, _lChar);
  if (_seg2.lengthSq() > 1e-6) {
    _seg2.normalize();
    _qDeltaChar.setFromUnitVectors(_seg2, _dirB);
    if (weight < 0.999) {
      _qLocalDelta.identity().slerp(_qDeltaChar, weight);
      _qDeltaChar.copy(_qLocalDelta);
    }
    applyCharSpaceDeltaToBone(lNode, _charWorldQuat, _qDeltaChar);
    lNode.updateMatrixWorld(true);
  }

  // Keep pinned foot sole solidly level with floor (or apply explicit swing-foot ankle pitch)
  if (!chain.isArm) {
    const footNode = eNode;
    footNode.updateMatrixWorld(true);
    const shinForwardTilt = Math.asin(THREE.MathUtils.clamp(-_dirB.z, -0.85, 0.85));
    const maxAnkleRad = THREE.MathUtils.degToRad(38);
    const ankleCompRad =
      typeof options?.anklePitchDeg === 'number'
        ? THREE.MathUtils.degToRad(options.anklePitchDeg) * weight
        : THREE.MathUtils.clamp(-shinForwardTilt * 0.78, -maxAnkleRad, maxAnkleRad) * weight;
    _eulerScratch.set(ankleCompRad, 0, 0);
    _qDeltaChar.setFromEuler(_eulerScratch);
    applyCharSpaceDeltaToBone(footNode, _charWorldQuat, _qDeltaChar);
  }

  return true;
}

/**
 * Computes additive bone pose updates (in degrees) when the user drags a limb or hips
 * so the intent bias (Walk contralateral swing, Action stance, Seated posture, Auto-Clavicle)
 * writes directly into editable keyframes / puppetPose!
 */
export function computeIntentCoupledDragPatch(options: {
  draggedPart: StoryPuppetPartId;
  intent: StoryPoseIntentId;
  hipDeltaY?: number;
  hipDeltaZ?: number;
  strideDeltaZ?: number;
  handLiftY?: number;
  autoClavicle: boolean;
  existingPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
}): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> {
  const {
    draggedPart,
    intent,
    hipDeltaY = 0,
    strideDeltaZ = 0,
    handLiftY = 0,
    autoClavicle,
    existingPose,
  } = options;
  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
  const baseRx = (id: StoryPuppetPartId) => existingPose?.[id]?.rxDeg ?? 0;
  const baseRy = (id: StoryPuppetPartId) => existingPose?.[id]?.ryDeg ?? 0;
  const baseRz = (id: StoryPuppetPartId) => existingPose?.[id]?.rzDeg ?? 0;

  // 1) Auto-clavicle shoulder lift + subtle chest follow when dragging either hand high
  if (autoClavicle && (draggedPart === 'leftHand' || draggedPart === 'rightHand')) {
    const isLeft = draggedPart === 'leftHand';
    const lift = THREE.MathUtils.clamp((handLiftY - 0.05) / 0.45, 0, 1);
    const clavPart: StoryPuppetPartId = isLeft ? 'leftShoulder' : 'rightShoulder';
    const sideSign = isLeft ? 1 : -1;
    patch[clavPart] = {
      rzDeg: Number((baseRz(clavPart) + lift * 18 * sideSign).toFixed(1)),
      rxDeg: Number((baseRx(clavPart) - lift * 6).toFixed(1)),
    };
    if (lift > 0.25) {
      patch.chest = {
        rzDeg: Number((baseRz('chest') - (lift - 0.25) * 7 * sideSign).toFixed(1)),
      };
    }
  }

  // 2) Hip / Torso drag coupled with Pose Intent (squat -> seated / action crouch)
  if (draggedPart === 'hips' || draggedPart === 'torso') {
    const squatAmt = THREE.MathUtils.clamp(-hipDeltaY / 0.35, 0, 1);
    if (intent === 'seated' && squatAmt > 0.05) {
      patch.torso = { rxDeg: Number((squatAmt * 8).toFixed(1)) };
      patch.leftArm = { rxDeg: Number((-squatAmt * 26).toFixed(1)), rzDeg: Number((squatAmt * 8).toFixed(1)) };
      patch.rightArm = { rxDeg: Number((-squatAmt * 26).toFixed(1)), rzDeg: Number((-squatAmt * 8).toFixed(1)) };
      patch.leftLowerArm = { rxDeg: Number((-squatAmt * 48).toFixed(1)) };
      patch.rightLowerArm = { rxDeg: Number((-squatAmt * 48).toFixed(1)) };
    } else if (intent === 'action' && squatAmt > 0.05) {
      patch.torso = { rxDeg: Number((squatAmt * 18).toFixed(1)) };
      patch.chest = { rxDeg: Number((squatAmt * 10).toFixed(1)), ryDeg: Number((squatAmt * -12).toFixed(1)) };
      patch.leftArm = { rxDeg: Number((-squatAmt * 42).toFixed(1)), rzDeg: Number((squatAmt * 22).toFixed(1)) };
      patch.rightArm = { rxDeg: Number((-squatAmt * 32).toFixed(1)), rzDeg: Number((-squatAmt * 18).toFixed(1)) };
      patch.leftLowerArm = { rxDeg: Number((-squatAmt * 68).toFixed(1)) };
      patch.rightLowerArm = { rxDeg: Number((-squatAmt * 62).toFixed(1)) };
    } else if (intent === 'social' && squatAmt > 0.02) {
      patch.hips = { rzDeg: Number((6).toFixed(1)) };
      patch.torso = { rzDeg: Number((-5).toFixed(1)) };
      patch.head = { rzDeg: Number((4).toFixed(1)) };
    }
  }

  // 3) Walk-Run intent: dragging one foot forward automatically engages opposite-arm swing & pelvic twist!
  if (intent === 'walk' && (draggedPart === 'leftFoot' || draggedPart === 'rightFoot')) {
    const isLeftFoot = draggedPart === 'leftFoot';
    const stride = THREE.MathUtils.clamp(strideDeltaZ / 0.35, -1, 1);
    if (Math.abs(stride) > 0.06) {
      const sign = isLeftFoot ? 1 : -1;
      // Contralateral arm swing: left foot forward -> right arm forward, left arm back
      patch.rightArm = { rxDeg: Number((baseRx('rightArm') - stride * 34 * sign).toFixed(1)) };
      patch.rightLowerArm = {
        rxDeg: Number((baseRx('rightLowerArm') - Math.max(0, stride * sign) * 28 - 10).toFixed(1)),
      };
      patch.leftArm = { rxDeg: Number((baseRx('leftArm') + stride * 34 * sign).toFixed(1)) };
      patch.leftLowerArm = {
        rxDeg: Number((baseRx('leftLowerArm') - Math.max(0, -stride * sign) * 28 - 10).toFixed(1)),
      };
      // Subtle pelvic twist + opposing chest counter-rotation layered cleanly onto existing pose
      patch.hips = { ryDeg: Number((baseRy('hips') - stride * 10 * sign).toFixed(1)) };
      patch.chest = { ryDeg: Number((baseRy('chest') + stride * 12 * sign).toFixed(1)) };
      patch.torso = { rxDeg: Number((baseRx('torso') + Math.abs(stride) * 6).toFixed(1)) };
    }
  }

  return patch;
}

/**
 * Generates a one-click editable puppetPose snapshot from the current ragdoll simulation state
 * so users can bake a physics drop/collapse directly onto their timeline!
 */
export function captureRagdollToPuppetPose(
  phys: CharacterPhysicsState
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const mk = (rx = 0, ry = 0, rz = 0, ox = 0, oy = 0, oz = 0): StoryPuppetJointPose => ({
    rxDeg: Number(rx.toFixed(1)),
    ryDeg: Number(ry.toFixed(1)),
    rzDeg: Number(rz.toFixed(1)),
    offsetX: Number(ox.toFixed(3)),
    offsetY: Number(oy.toFixed(3)),
    offsetZ: Number(oz.toFixed(3)),
  });
  const la = phys.ragdollLimbAngles;
  return {
    hips: mk(phys.ragdollPitchDeg, 0, phys.ragdollRollDeg, 0, phys.ragdollHipDrop, 0),
    torso: mk(...(la.torso ?? [18, 0, 6])),
    chest: mk(...(la.chest ?? [14, -8, 8])),
    head: mk(...(la.head ?? [22, 12, -14])),
    leftArm: mk(...(la.leftArm ?? [-35, 10, 48])),
    leftLowerArm: mk(...(la.leftLowerArm ?? [-42, 0, 0])),
    rightArm: mk(...(la.rightArm ?? [-22, -14, -52])),
    rightLowerArm: mk(...(la.rightLowerArm ?? [-36, 0, 0])),
    leftLeg: mk(...(la.leftLeg ?? [-28, -12, 16])),
    leftLowerLeg: mk(...(la.leftLowerLeg ?? [54, 0, 0])),
    rightLeg: mk(...(la.rightLeg ?? [-18, 10, -12])),
    rightLowerLeg: mk(...(la.rightLowerLeg ?? [40, 0, 0])),
  };
}

/**
 * Per-frame live Full-Body Assist pass:
 * 1) Applies subtle Naturalize / Relax asymmetry (when > 0)
 * 2) Runs Active Physics Settle or Drop Ragdoll (when physicsMode !== 'off')
 * 3) Enforces World-Space Limb Pins via analytic 2-bone IK (+ Auto-Clavicle & Pole Twist)
 * 4) Computes Center-of-Mass Auto-Balance counter-shift & floor CoM marker position
 * 5) Applies Gaze / Look-At Magnet on neck & head
 */
export function applyLiveFullBodyAssist(options: {
  resolver: BoneResolver;
  assist: StoryPoseAssistSettings | undefined;
  autoBalance: boolean;
  keepFeetPlanted: boolean;
  hasHipDrop: boolean;
  gazeTargetWorld: THREE.Vector3 | null;
  groundY: number;
  dt: number;
  physicsState: CharacterPhysicsState;
  isDraggingLimb?: StoryLimbPinId | null;
  isSeatedOrReclined?: boolean;
}): LiveFullBodyResult {
  const {
    resolver,
    assist,
    autoBalance,
    keepFeetPlanted,
    hasHipDrop,
    gazeTargetWorld,
    groundY,
    dt,
    physicsState,
    isDraggingLimb,
    isSeatedOrReclined = false,
  } = options;

  const activePinWorldPositions: { pinId: StoryLimbPinId; pos: THREE.Vector3 }[] = [];
  const safeDt = Math.min(Math.max(dt, 0.001), 0.05);

  const applyEuler = (role: RigBoneRole, rxDeg: number, ryDeg: number, rzDeg: number) => {
    if (Math.abs(rxDeg) < 0.05 && Math.abs(ryDeg) < 0.05 && Math.abs(rzDeg) < 0.05) return;
    if (resolver.applyAdditiveCharAngles) {
      resolver.applyAdditiveCharAngles(role, [rxDeg, ryDeg, rzDeg]);
    } else {
      const b = resolver.resolveBone(role);
      if (!b) return;
      resolver.charRoot.getWorldQuaternion(_charWorldQuat);
      _charWorldQuatInv.copy(_charWorldQuat).invert();
      _eulerScratch.set(
        THREE.MathUtils.degToRad(rxDeg),
        THREE.MathUtils.degToRad(ryDeg),
        THREE.MathUtils.degToRad(rzDeg)
      );
      _qDeltaChar.setFromEuler(_eulerScratch);
      applyCharSpaceDeltaToBone(b, _charWorldQuat, _qDeltaChar);
    }
  };

  // 1) Naturalize / Relax polish (subtle human asymmetry & soft spine curve)
  const nat = THREE.MathUtils.clamp(assist?.naturalize ?? 0, 0, 1);
  if (nat > 0.01) {
    applyEuler('hips', 1.5 * nat, -3.5 * nat, 3.8 * nat);
    applyEuler('spine', 3.2 * nat, 2.5 * nat, -3.2 * nat);
    applyEuler('chest', 2.0 * nat, 3.0 * nat, -1.8 * nat);
    applyEuler('head', -2.5 * nat, -4.0 * nat, 3.5 * nat);
    applyEuler('leftShoulder', 0, 0, -2.5 * nat);
    applyEuler('rightShoulder', 0, 0, 3.5 * nat);
    applyEuler('leftLowerArm', -12 * nat, 0, 0);
    applyEuler('rightLowerArm', -16 * nat, 0, 0);
  }

  // 2) Active Physics Settle OR Drop Ragdoll
  const physMode = assist?.physicsMode ?? 'off';
  const hipsNode = resolver.resolveBone('hips') ?? resolver.resolveBone('spine');

  if (physMode === 'ragdoll') {
    if (!physicsState.ragdollActive) {
      physicsState.ragdollActive = true;
      physicsState.ragdollTime = 0;
      physicsState.ragdollHipDrop = 0;
      physicsState.ragdollHipVelY = -0.35;
      physicsState.ragdollPitchDeg = 0;
      physicsState.ragdollPitchVel = 42;
      physicsState.ragdollRollDeg = 0;
      physicsState.ragdollRollVel = 24;
    }
    physicsState.ragdollTime += safeDt;
    // Gravity-driven collapse with ground bounce & damping
    const maxDrop = -0.78;
    physicsState.ragdollHipVelY -= 6.8 * safeDt;
    physicsState.ragdollHipDrop += physicsState.ragdollHipVelY * safeDt;
    if (physicsState.ragdollHipDrop <= maxDrop) {
      physicsState.ragdollHipDrop = maxDrop;
      physicsState.ragdollHipVelY = -physicsState.ragdollHipVelY * 0.22;
      if (Math.abs(physicsState.ragdollHipVelY) < 0.05) physicsState.ragdollHipVelY = 0;
    }

    const fallT = THREE.MathUtils.clamp(physicsState.ragdollTime / 0.65, 0, 1);
    const targetPitch = 78 * fallT;
    const targetRoll = 16 * fallT;
    physicsState.ragdollPitchVel += ((targetPitch - physicsState.ragdollPitchDeg) * 28 - physicsState.ragdollPitchVel * 5.2) * safeDt;
    physicsState.ragdollPitchDeg = THREE.MathUtils.clamp(
      physicsState.ragdollPitchDeg + physicsState.ragdollPitchVel * safeDt,
      -20,
      86
    );
    physicsState.ragdollRollVel += ((targetRoll - physicsState.ragdollRollDeg) * 24 - physicsState.ragdollRollVel * 5.0) * safeDt;
    physicsState.ragdollRollDeg = THREE.MathUtils.clamp(
      physicsState.ragdollRollDeg + physicsState.ragdollRollVel * safeDt,
      -40,
      40
    );

    const s = THREE.MathUtils.clamp(-physicsState.ragdollHipDrop / 0.78, 0, 1);
    const wobble = Math.sin(physicsState.ragdollTime * 9.5) * Math.exp(-physicsState.ragdollTime * 2.4);
    if (hipsNode) {
      hipsNode.position.y += physicsState.ragdollHipDrop;
    }
    applyEuler('hips', physicsState.ragdollPitchDeg, 0, physicsState.ragdollRollDeg);

    const torsoA: [number, number, number] = [18 * s + wobble * 7, -6 * s, 8 * s];
    const chestA: [number, number, number] = [14 * s - wobble * 6, -10 * s, 9 * s];
    const headA: [number, number, number] = [24 * s + wobble * 12, 14 * s, -16 * s];
    const lArmA: [number, number, number] = [-38 * s + wobble * 14, 12 * s, 54 * s];
    const lForeA: [number, number, number] = [-46 * s - wobble * 10, 0, 0];
    const rArmA: [number, number, number] = [-24 * s - wobble * 12, -16 * s, -58 * s];
    const rForeA: [number, number, number] = [-38 * s + wobble * 10, 0, 0];
    const lLegA: [number, number, number] = [-30 * s, -12 * s, 18 * s];
    const lKneeA: [number, number, number] = [56 * s + wobble * 8, 0, 0];
    const rLegA: [number, number, number] = [-18 * s, 12 * s, -14 * s];
    const rKneeA: [number, number, number] = [42 * s - wobble * 8, 0, 0];

    physicsState.ragdollLimbAngles.torso = torsoA;
    physicsState.ragdollLimbAngles.chest = chestA;
    physicsState.ragdollLimbAngles.head = headA;
    physicsState.ragdollLimbAngles.leftArm = lArmA;
    physicsState.ragdollLimbAngles.leftLowerArm = lForeA;
    physicsState.ragdollLimbAngles.rightArm = rArmA;
    physicsState.ragdollLimbAngles.rightLowerArm = rForeA;
    physicsState.ragdollLimbAngles.leftLeg = lLegA;
    physicsState.ragdollLimbAngles.leftLowerLeg = lKneeA;
    physicsState.ragdollLimbAngles.rightLeg = rLegA;
    physicsState.ragdollLimbAngles.rightLowerLeg = rKneeA;

    applyEuler('spine', torsoA[0], torsoA[1], torsoA[2]);
    applyEuler('chest', chestA[0], chestA[1], chestA[2]);
    applyEuler('head', headA[0], headA[1], headA[2]);
    applyEuler('leftUpperArm', lArmA[0], lArmA[1], lArmA[2]);
    applyEuler('leftLowerArm', lForeA[0], lForeA[1], lForeA[2]);
    applyEuler('rightUpperArm', rArmA[0], rArmA[1], rArmA[2]);
    applyEuler('rightLowerArm', rForeA[0], rForeA[1], rForeA[2]);
    applyEuler('leftUpperLeg', lLegA[0], lLegA[1], lLegA[2]);
    applyEuler('leftLowerLeg', lKneeA[0], lKneeA[1], lKneeA[2]);
    applyEuler('rightUpperLeg', rLegA[0], rLegA[1], rLegA[2]);
    applyEuler('rightLowerLeg', rKneeA[0], rKneeA[1], rKneeA[2]);
  } else {
    if (physicsState.ragdollActive) {
      physicsState.ragdollActive = false;
      physicsState.ragdollTime = 0;
      physicsState.ragdollHipDrop = 0;
    }

    if (physMode === 'settle' && hipsNode) {
      resolver.charRoot.updateMatrixWorld(true);
      hipsNode.getWorldPosition(_vHips);
      if (!physicsState.initialized) {
        physicsState.prevHipsWorld.copy(_vHips);
        physicsState.initialized = true;
      } else {
        // Compute character-space hip acceleration impulse for springy follow-through
        _charInv.copy(resolver.charRoot.matrixWorld).invert();
        resolver.charRoot.getWorldQuaternion(_charWorldQuat);
        _charWorldQuatInv.copy(_charWorldQuat).invert();

        _toTarget.subVectors(_vHips, physicsState.prevHipsWorld).divideScalar(safeDt);
        // Clamp velocity spikes (teleports / scrub jumps)
        if (_toTarget.length() > 12) {
          _toTarget.set(0, 0, 0);
        }
        _toTarget.applyQuaternion(_charWorldQuatInv);
        const accelX = (_toTarget.x - physicsState.hipsVel.x) / safeDt;
        const accelY = (_toTarget.y - physicsState.hipsVel.y) / safeDt;
        const accelZ = (_toTarget.z - physicsState.hipsVel.z) / safeDt;
        physicsState.hipsVel.copy(_toTarget);
        physicsState.prevHipsWorld.copy(_vHips);

        // Second-order damped spring on torso & head lag
        const k = 42;
        const d = 7.5;
        const impPitch = THREE.MathUtils.clamp(-accelZ * 0.45 - accelY * 0.35, -35, 35);
        const impRoll = THREE.MathUtils.clamp(accelX * 0.45, -30, 30);

        physicsState.torsoLagVel.x += (-k * physicsState.torsoLagDeg.x - d * physicsState.torsoLagVel.x + impPitch) * safeDt;
        physicsState.torsoLagVel.z += (-k * physicsState.torsoLagDeg.z - d * physicsState.torsoLagVel.z + impRoll) * safeDt;
        physicsState.torsoLagDeg.x = THREE.MathUtils.clamp(physicsState.torsoLagDeg.x + physicsState.torsoLagVel.x * safeDt, -16, 16);
        physicsState.torsoLagDeg.z = THREE.MathUtils.clamp(physicsState.torsoLagDeg.z + physicsState.torsoLagVel.z * safeDt, -14, 14);

        physicsState.headLagVel.x += (-34 * physicsState.headLagDeg.x - 6.0 * physicsState.headLagVel.x + impPitch * 1.15) * safeDt;
        physicsState.headLagVel.z += (-34 * physicsState.headLagDeg.z - 6.0 * physicsState.headLagVel.z + impRoll * 1.15) * safeDt;
        physicsState.headLagDeg.x = THREE.MathUtils.clamp(physicsState.headLagDeg.x + physicsState.headLagVel.x * safeDt, -18, 18);
        physicsState.headLagDeg.z = THREE.MathUtils.clamp(physicsState.headLagDeg.z + physicsState.headLagVel.z * safeDt, -16, 16);

        physicsState.armLagVel += (-38 * physicsState.armLagDeg - 6.5 * physicsState.armLagVel - accelY * 0.6) * safeDt;
        physicsState.armLagDeg = THREE.MathUtils.clamp(physicsState.armLagDeg + physicsState.armLagVel * safeDt, -16, 16);

        applyEuler('spine', physicsState.torsoLagDeg.x * 0.6, 0, physicsState.torsoLagDeg.z * 0.6);
        applyEuler('chest', physicsState.torsoLagDeg.x * 0.4, 0, physicsState.torsoLagDeg.z * 0.4);
        applyEuler('head', physicsState.headLagDeg.x, 0, physicsState.headLagDeg.z);
        applyEuler('leftUpperArm', 0, 0, physicsState.armLagDeg);
        applyEuler('rightUpperArm', 0, 0, -physicsState.armLagDeg);
      }
    }
  }

  // 3) World-Space Limb Pins (2-Bone Analytic IK)
  const pins = assist?.pins;
  const intent = assist?.intent ?? 'neutral';
  const autoClavicle = assist?.autoClavicle !== false;
  const poleTwistMap = assist?.poleTwistDeg;

  if (physMode !== 'ragdoll' && pins) {
    const pinOrder: StoryLimbPinId[] = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'];
    for (const pinId of pinOrder) {
      const pinState = pins[pinId];
      if (!pinState?.pinned || !pinState.worldPos) continue;
      const anchor = new THREE.Vector3(
        pinState.worldPos[0],
        pinState.worldPos[1],
        pinState.worldPos[2]
      );
      activePinWorldPositions.push({ pinId, pos: anchor });
      // Skip live pin pull on the limb the user is actively dragging right now
      if (isDraggingLimb === pinId) continue;
      const chain = FULL_BODY_LIMB_CHAINS[pinId];
      solveLiveTwoBoneLimbIK(resolver, chain, anchor, {
        poleTwistDeg: pinState.poleTwistDeg ?? poleTwistMap?.[pinId] ?? 0,
        autoClavicle,
        intent,
        weight: 1.0,
      });
    }
  } else if (physMode !== 'ragdoll' && keepFeetPlanted && hasHipDrop && !isSeatedOrReclined) {
    // Even without explicit pins, if Feet Planted is ON and hips are lowered into a squat,
    // solve natural floor-level foot IK so knees fold cleanly instead of sinking through the floor!
    const lFootNode = resolver.resolveBone('leftFoot');
    const rFootNode = resolver.resolveBone('rightFoot');
    resolver.charRoot.updateMatrixWorld(true);
    if (lFootNode) {
      lFootNode.getWorldPosition(_vLFoot);
      if (_vLFoot.y < groundY + 0.08) {
        _tWorld.set(_vLFoot.x, groundY + 0.06, _vLFoot.z);
        solveLiveTwoBoneLimbIK(resolver, FULL_BODY_LIMB_CHAINS.leftFoot, _tWorld, {
          poleTwistDeg: poleTwistMap?.leftFoot ?? 0,
          intent,
          weight: 0.92,
        });
      }
    }
    if (rFootNode) {
      rFootNode.getWorldPosition(_vRFoot);
      if (_vRFoot.y < groundY + 0.08) {
        _tWorld.set(_vRFoot.x, groundY + 0.06, _vRFoot.z);
        solveLiveTwoBoneLimbIK(resolver, FULL_BODY_LIMB_CHAINS.rightFoot, _tWorld, {
          poleTwistDeg: poleTwistMap?.rightFoot ?? 0,
          intent,
          weight: 0.92,
        });
      }
    }
  }

  // 4) Center-of-Mass Auto-Balance + Floor CoM Projection
  let comFloorWorld: THREE.Vector3 | null = null;
  let supportCenterWorld: THREE.Vector3 | null = null;
  let isBalanced = true;

  if (physMode !== 'ragdoll') {
    const headNode = resolver.resolveBone('head');
    const chestNode = resolver.resolveBone('chest') ?? resolver.resolveBone('spine');
    const lFootNode = resolver.resolveBone('leftFoot');
    const rFootNode = resolver.resolveBone('rightFoot');
    if (hipsNode && chestNode) {
      resolver.charRoot.updateMatrixWorld(true);
      hipsNode.getWorldPosition(_vHips);
      chestNode.getWorldPosition(_vChest);
      if (headNode) headNode.getWorldPosition(_vHead);
      else _vHead.copy(_vChest).addScaledVector(THREE.Object3D.DEFAULT_UP, 0.28);

      // Weighted humanoid CoM approximation (pelvis 48%, torso/chest 34%, head 18%)
      _vCom
        .set(0, 0, 0)
        .addScaledVector(_vHips, 0.48)
        .addScaledVector(_vChest, 0.34)
        .addScaledVector(_vHead, 0.18);

      // Support polygon center: pinned feet take priority, otherwise actual foot midpoint
      const lFootPin = pins?.leftFoot?.pinned && pins.leftFoot.worldPos ? pins.leftFoot.worldPos : null;
      const rFootPin = pins?.rightFoot?.pinned && pins.rightFoot.worldPos ? pins.rightFoot.worldPos : null;
      if (lFootPin && rFootPin) {
        _vSupport.set(
          (lFootPin[0] + rFootPin[0]) * 0.5,
          groundY,
          (lFootPin[2] + rFootPin[2]) * 0.5
        );
      } else if (lFootPin) {
        _vSupport.set(lFootPin[0], groundY, lFootPin[2]);
      } else if (rFootPin) {
        _vSupport.set(rFootPin[0], groundY, rFootPin[2]);
      } else if (lFootNode && rFootNode) {
        lFootNode.getWorldPosition(_vLFoot);
        rFootNode.getWorldPosition(_vRFoot);
        _vSupport.set(
          (_vLFoot.x + _vRFoot.x) * 0.5,
          groundY,
          (_vLFoot.z + _vRFoot.z) * 0.5
        );
      } else {
        _vSupport.set(_vHips.x, groundY, _vHips.z);
      }

      // Compute horizontal lean offset in character local space
      const dxWorld = _vCom.x - _vSupport.x;
      const dzWorld = _vCom.z - _vSupport.z;
      const horizErr = Math.hypot(dxWorld, dzWorld);

      if (autoBalance && !isSeatedOrReclined && horizErr > 0.035 && horizErr < 0.85) {
        resolver.charRoot.getWorldQuaternion(_charWorldQuat);
        _charWorldQuatInv.copy(_charWorldQuat).invert();
        _toTarget.set(dxWorld, 0, dzWorld).applyQuaternion(_charWorldQuatInv);
        // Subtle counter-balance spine tilt so the upper torso naturally compensates over the support base
        const counterPitchDeg = THREE.MathUtils.clamp(-_toTarget.z * 26, -14, 14);
        const counterRollDeg = THREE.MathUtils.clamp(_toTarget.x * 26, -14, 14);
        applyEuler('spine', counterPitchDeg * 0.65, 0, counterRollDeg * 0.65);
        applyEuler('chest', counterPitchDeg * 0.35, 0, counterRollDeg * 0.35);
      }

      isBalanced = horizErr < 0.22;
      _comFloorOut.set(_vCom.x, groundY + 0.015, _vCom.z);
      _supportOut.set(_vSupport.x, groundY + 0.015, _vSupport.z);
      comFloorWorld = _comFloorOut;
      supportCenterWorld = _supportOut;
    }
  }

  // 5) Gaze / Look-At Magnet (smoothly turns neck 35% + head 65% toward target within natural cone)
  if (physMode !== 'ragdoll' && gazeTargetWorld) {
    const headNode = resolver.resolveBone('head');
    if (headNode) {
      resolver.charRoot.updateMatrixWorld(true);
      headNode.getWorldPosition(_vHead);
      resolver.charRoot.getWorldQuaternion(_charWorldQuat);
      _charWorldQuatInv.copy(_charWorldQuat).invert();

      _vGazeDir.subVectors(gazeTargetWorld, _vHead);
      if (_vGazeDir.lengthSq() > 0.01) {
        _vGazeDir.normalize().applyQuaternion(_charWorldQuatInv);
        // Character forward is +Z, up is +Y
        const yawRad = Math.atan2(_vGazeDir.x, Math.max(0.05, _vGazeDir.z));
        const horizLen = Math.hypot(_vGazeDir.x, _vGazeDir.z);
        const pitchRad = -Math.atan2(_vGazeDir.y, Math.max(0.05, horizLen));

        // Only turn within comfortable human viewing cone (front hemisphere)
        const forwardDot = _vGazeDir.z;
        const coneWeight = THREE.MathUtils.clamp((forwardDot + 0.35) / 0.85, 0, 1);
        const yawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(yawRad), -68, 68) * coneWeight;
        const pitchDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(pitchRad), -35, 38) * coneWeight;

        // Avoid double-referencing unused helper vector
        _vHeadFwd.set(0, 0, 1);
        applyEuler('neck', pitchDeg * 0.35, yawDeg * 0.35, 0);
        applyEuler('head', pitchDeg * 0.65, yawDeg * 0.65, 0);
      }
    }
  }

  return {
    comFloorWorld,
    supportCenterWorld,
    isBalanced,
    activePinWorldPositions,
  };
}

const _soFootPos = new THREE.Vector3();
const _soHipPos = new THREE.Vector3();
const _soUpperPos = new THREE.Vector3();
const _soSwingUpperPos = new THREE.Vector3();
const _soSwingFootPos = new THREE.Vector3();
const _soTarget = new THREE.Vector3();
const _soSwingTarget = new THREE.Vector3();
const _soScale = new THREE.Vector3();
const _soParentMatInv = new THREE.Matrix4();
const _soTargetHipWorld = new THREE.Vector3();
const _ikChainA = new THREE.Vector3();
const _ikChainB = new THREE.Vector3();
const _ikChainC = new THREE.Vector3();

export function measureWorldLimbChainLength(
  resolver: BoneResolver,
  chain: FullBodyLimbChainDef,
  fallbackWorldLen: number
): number {
  const uNode = resolver.resolveBone(chain.upperRole);
  const lNode = resolver.resolveBone(chain.lowerRole);
  const eNode = resolver.resolveBone(chain.endRole);
  if (!uNode || !lNode || !eNode) return fallbackWorldLen;
  uNode.getWorldPosition(_ikChainA);
  lNode.getWorldPosition(_ikChainB);
  eNode.getWorldPosition(_ikChainC);
  const total = _ikChainA.distanceTo(_ikChainB) + _ikChainB.distanceTo(_ikChainC);
  if (!Number.isFinite(total) || total < 0.14 || total > 2.4) return fallbackWorldLen;
  return total;
}

export type StepOverStrategy = 'singleStride' | 'stepOntoAndOver';

export interface StepOverStrategyResult {
  strategy: StepOverStrategy;
  maxSingleHeightMeters: number;
  maxSingleDepthMeters: number;
  minRequiredSpanMeters: number;
  reason: string;
}

/**
 * Classifies whether a character can clear an obstacle cleanly in a single grounded stride
 * (`singleStride`) or should naturally step ONTO the top of the obstacle, balance, and step
 * DOWN on the far side (`stepOntoAndOver`) based on real measured leg length and prop bounds.
 */
export function classifyStepOverStrategy(params: {
  propHeightMeters: number;
  halfDepth: number;
  legLengthMeters: number;
  strideScale?: number;
}): StepOverStrategyResult {
  const effLeg = THREE.MathUtils.clamp(params.legLengthMeters, 0.28, 1.5);
  const scale = THREE.MathUtils.clamp(params.strideScale ?? 1.0, 0.7, 1.35);
  const maxSingleHeightMeters = Number((effLeg * 0.56 * scale).toFixed(3));
  const maxSingleDepthMeters = Number((effLeg * 1.18 * scale).toFixed(3));
  const minRequiredSpanMeters = Number((Math.max(0.12, params.halfDepth) * 2 + 0.24).toFixed(3));
  const h = Math.max(0.02, params.propHeightMeters);

  if (h > maxSingleHeightMeters && minRequiredSpanMeters > maxSingleDepthMeters) {
    return {
      strategy: 'stepOntoAndOver',
      maxSingleHeightMeters,
      maxSingleDepthMeters,
      minRequiredSpanMeters,
      reason: `Too tall (${h.toFixed(2)}m > ${maxSingleHeightMeters.toFixed(2)}m) and wide (${minRequiredSpanMeters.toFixed(2)}m > ${maxSingleDepthMeters.toFixed(2)}m) for one stride — stepping onto obstacle and down.`,
    };
  }
  if (h > maxSingleHeightMeters) {
    return {
      strategy: 'stepOntoAndOver',
      maxSingleHeightMeters,
      maxSingleDepthMeters,
      minRequiredSpanMeters,
      reason: `Too tall (${h.toFixed(2)}m > ${maxSingleHeightMeters.toFixed(2)}m) for one stride — stepping onto obstacle and down.`,
    };
  }
  if (minRequiredSpanMeters > maxSingleDepthMeters) {
    return {
      strategy: 'stepOntoAndOver',
      maxSingleHeightMeters,
      maxSingleDepthMeters,
      minRequiredSpanMeters,
      reason: `Too wide (${minRequiredSpanMeters.toFixed(2)}m > ${maxSingleDepthMeters.toFixed(2)}m) for one stride — stepping onto obstacle and down.`,
    };
  }
  return {
    strategy: 'singleStride',
    maxSingleHeightMeters,
    maxSingleDepthMeters,
    minRequiredSpanMeters,
    reason: `Clearable in one stride (${h.toFixed(2)}m H, ${minRequiredSpanMeters.toFixed(2)}m span).`,
  };
}

export interface StepOverObstacleInput {
  centerXZ: [number, number];
  topY: number;
  halfDepth: number;
}

export interface StepOverFootTargetState {
  /** Signed distance along crossing direction from obstacle center (meters) */
  s: number;
  /** World-space ankle target height (meters) */
  y: number;
  /** 0..1 IK blend weight */
  weight: number;
  /** Optional ankle pitch offset in degrees (negative = toes up, positive = toes down) */
  anklePitchDeg: number;
}

export interface StepOverEvaluatedTargets {
  strategy: StepOverStrategy;
  dirXZ: [number, number];
  rightXZ: [number, number];
  sObsMin: number;
  sObsMax: number;
  clearY: number;
  /** Pelvis vertical offset above neutral standing ground height (meters; rises smoothly onto large obstacles) */
  pelvisLiftY: number;
  /** Desired signed pelvis position along crossing direction (null = keep animated root XZ) */
  pelvisTargetS: number | null;
  stanceFoot: 'lead' | 'trail';
  lead: StepOverFootTargetState;
  trail: StepOverFootTargetState;
}

function soLerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function soSmoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Picks which foot should lead (step onto/over the obstacle first) based on which
 * foot ended up further forward along the crossing direction at entry.
 * Whichever foot is closer to the obstacle stays planted as the trail/stance anchor,
 * and the trailing (opposite) foot steps onto/over the obstacle first.
 */
export function chooseStepOverLeadSide(params: {
  leftFootXZ: [number, number];
  rightFootXZ: [number, number];
  hipXZ: [number, number];
  dirXZ: [number, number];
}): 'left' | 'right' {
  const [dx, dz] = params.dirXZ;
  const len = Math.hypot(dx, dz);
  if (!Number.isFinite(len) || len < 1e-5) return 'left';
  const nx = dx / len;
  const nz = dz / len;
  const leftProj =
    (params.leftFootXZ[0] - params.hipXZ[0]) * nx +
    (params.leftFootXZ[1] - params.hipXZ[1]) * nz;
  const rightProj =
    (params.rightFootXZ[0] - params.hipXZ[0]) * nx +
    (params.rightFootXZ[1] - params.hipXZ[1]) * nz;
  if (!Number.isFinite(leftProj) || !Number.isFinite(rightProj)) return 'left';
  return leftProj >= rightProj ? 'right' : 'left';
}

/**
 * Pure obstacle-clearing 2-foot trajectory solver for grounded Step-Over crossings.
 * Automatically chooses between:
 *  - `singleStride`: small rocks/sticks/low roots cleared cleanly in one step with zero rear-foot slide.
 *  - `stepOntoAndOver`: wide/tall logs/boulders climbed naturally (step onto top -> stand -> step down far side).
 */
export function evaluateStepOverFootTargets(params: {
  u: number;
  obstacle: StepOverObstacleInput;
  startXZ: [number, number];
  plantXZ: [number, number];
  endXZ: [number, number];
  startGroundY: number;
  plantGroundY: number;
  endGroundY: number;
  ankleRestY: number;
  legLengthMeters?: number;
  strideScale?: number;
  fallbackYawRad?: number;
  clearanceMargin?: number;
  strategyOverride?: StepOverStrategy;
  /** When true, next clip is a continuing grounded walk so exit stance foot stays locked at full weight */
  chainExitLocked?: boolean;
  /** Optional world position [x,y,z] of the swinging lead foot at step-over entry (prevents snapping lifted walk foot to ground) */
  leadEntryWorldPos?: [number, number, number];
  /** Optional ankle pitch (deg) of the incoming lead foot at step-over entry */
  leadEntryAnklePitchDeg?: number;
  /** Optional world position [x,y,z] of the planted trail stance foot at step-over entry */
  trailEntryWorldPos?: [number, number, number];
}): StepOverEvaluatedTargets {
  const u = Math.max(0, Math.min(1, params.u));
  const {
    obstacle,
    startXZ,
    plantXZ,
    endXZ,
    startGroundY,
    plantGroundY,
    endGroundY,
    ankleRestY,
    legLengthMeters,
    strideScale = 1.0,
    fallbackYawRad = 0,
    clearanceMargin = 0.075,
    strategyOverride,
    chainExitLocked = false,
    leadEntryWorldPos,
    leadEntryAnklePitchDeg,
    trailEntryWorldPos,
  } = params;

  let dx = plantXZ[0] - startXZ[0];
  let dz = plantXZ[1] - startXZ[1];
  let dLen = Math.hypot(dx, dz);
  if (dLen < 0.08) {
    dx = endXZ[0] - startXZ[0];
    dz = endXZ[1] - startXZ[1];
    dLen = Math.hypot(dx, dz);
  }
  const dirX = dLen >= 0.08 ? dx / dLen : Math.sin(fallbackYawRad);
  const dirZ = dLen >= 0.08 ? dz / dLen : Math.cos(fallbackYawRad);
  const rightX = dirZ;
  const rightZ = -dirX;

  const projectS = (xz: [number, number]) =>
    (xz[0] - obstacle.centerXZ[0]) * dirX + (xz[1] - obstacle.centerXZ[1]) * dirZ;

  const footHalfPad = 0.06;
  const halfDepth = Math.max(0.12, obstacle.halfDepth);
  const sObsMin = -halfDepth - footHalfPad;
  const sObsMax = halfDepth + footHalfPad;

  const sStart = projectS(startXZ);
  const sPlant = projectS(plantXZ);
  const sEnd = projectS(endXZ);

  const startFootY = startGroundY + ankleRestY;
  const plantFootY = plantGroundY + ankleRestY;
  const endFootY = endGroundY + ankleRestY;
  const baseGroundY = Math.min(startGroundY, plantGroundY);
  const propHeightMeters = Math.max(0.03, obstacle.topY - baseGroundY);

  const strategy: StepOverStrategy =
    strategyOverride ??
    (typeof legLengthMeters === 'number'
      ? classifyStepOverStrategy({
          propHeightMeters,
          halfDepth,
          legLengthMeters,
          strideScale,
        }).strategy
      : 'singleStride');

  const clearY = Math.max(
    startFootY + 0.08,
    plantFootY + 0.08,
    obstacle.topY + ankleRestY + clearanceMargin
  );

  // Seamless incoming walk foot continuity: if the lead foot is ALREADY lifted mid-stride at seam entry,
  // continue upward/forward from its live height instead of snapping down to startFootY!
  const hasLeadEntry = Boolean(leadEntryWorldPos);
  const incomingLeadY = leadEntryWorldPos ? Math.max(startFootY, leadEntryWorldPos[1]) : startFootY;
  const incomingLeadMidAir = hasLeadEntry && incomingLeadY > startFootY + 0.015;
  const incomingLeadPitch = leadEntryAnklePitchDeg ?? 0;
  const incomingTrailS =
    trailEntryWorldPos && trailEntryWorldPos[1] <= startFootY + 0.08
      ? projectS([trailEntryWorldPos[0], trailEntryWorldPos[2]])
      : null;
  const incomingTrailY =
    trailEntryWorldPos && trailEntryWorldPos[1] <= startFootY + 0.08
      ? Math.max(startFootY, trailEntryWorldPos[1])
      : startFootY;

  // ── Mode B: Natural Step-Onto-And-Over (6-phase climb -> balance -> step down) ──
  if (strategy === 'stepOntoAndOver') {
    const topSeatY = obstacle.topY + ankleRestY - 0.01;
    const topClearY = obstacle.topY + ankleRestY + Math.max(0.06, clearanceMargin);
    const obsRiseY = Math.max(0, obstacle.topY - baseGroundY);

    // Keep rear foot locked right at its natural entry spot — zero sliding or teleporting!
    const defaultTrailPinS = Math.max(sObsMin - 0.42, Math.min(sStart, sObsMin - 0.06));
    const trailPinS =
      incomingTrailS !== null
        ? Math.max(sObsMin - 1.1, Math.min(incomingTrailS, sObsMin - 0.02))
        : defaultTrailPinS;
    const leadStartS = leadEntryWorldPos
      ? Math.max(
          trailPinS - 0.95,
          Math.min(projectS([leadEntryWorldPos[0], leadEntryWorldPos[2]]), sObsMax)
        )
      : trailPinS + 0.02;

    // On wide crates/boulders take a short step across the flat top; on round logs stand right near apex crest
    const isWideTop = halfDepth > 0.42;
    const mountS = isWideTop ? -halfDepth * 0.25 : -0.02;
    const topExitS = isWideTop ? halfDepth * 0.25 : 0.02;
    const leadLandS = Math.max(sObsMax + 0.1, Math.min(sPlant, sObsMax + 0.24));
    const trailEndS = Math.max(leadLandS + 0.06, Math.min(sEnd, leadLandS + 0.26));

    let lead: StepOverFootTargetState;
    let trail: StepOverFootTargetState;
    let stanceFoot: 'lead' | 'trail';
    let pelvisLiftY = 0;
    let pelvisTargetS: number;

    if (u < 0.22) {
      // Phase 1: Trail foot stays solidly planted on grass; lead foot continues smoothly up above near bark onto top crest
      stanceFoot = 'trail';
      const t = u / 0.22;
      const e = soSmoothstep(t);
      pelvisLiftY = obsRiseY * 0.08 * e;
      pelvisTargetS = soLerp(trailPinS, (trailPinS + mountS) * 0.52, e);
      const trailSettleE = soSmoothstep(u / 0.08);
      trail = {
        s: trailPinS,
        y: soLerp(incomingTrailY, startFootY, trailSettleE),
        weight: 1.0,
        anklePitchDeg: 0,
      };
      if (t < 0.5) {
        const tl = t / 0.5;
        const ey = incomingLeadMidAir ? soSmoothstep(tl) : 1 - Math.pow(Math.max(0, 1 - tl), 2.2);
        const es = incomingLeadMidAir ? soSmoothstep(tl) : tl * tl;
        const climbPeakY = Math.max(topClearY, incomingLeadY + 0.02);
        const modeBNearS = Math.max(leadStartS, sObsMin - 0.02);
        lead = {
          s: soLerp(leadStartS, modeBNearS, es),
          y: soLerp(incomingLeadY, climbPeakY, ey),
          weight: hasLeadEntry ? 1.0 : soSmoothstep(u / 0.06) * 0.96,
          anklePitchDeg: soLerp(incomingLeadPitch, -14, ey),
        };
      } else {
        const tl = (t - 0.5) / 0.5;
        const es = soSmoothstep(tl);
        lead = {
          s: soLerp(sObsMin - 0.02, mountS, es),
          y: soLerp(topClearY, topSeatY, es * es),
          weight: 0.97,
          anklePitchDeg: soLerp(-14, 0, es),
        };
      }
    } else if (u < 0.42) {
      // Phase 2: Lead foot takes full weight on top -> pelvis climbs smoothly up -> trail foot swings onto top beside lead
      stanceFoot = 'lead';
      const t = (u - 0.22) / 0.2;
      const e = soSmoothstep(t);
      pelvisLiftY = soLerp(obsRiseY * 0.08, obsRiseY, e);
      pelvisTargetS = soLerp((trailPinS + mountS) * 0.52, mountS, e);
      lead = {
        s: mountS,
        y: topSeatY,
        weight: 0.98,
        anklePitchDeg: 0,
      };
      if (t < 0.52) {
        const tl = t / 0.52;
        const ey = 1 - Math.pow(Math.max(0, 1 - tl), 2.2);
        trail = {
          s: soLerp(trailPinS, sObsMin - 0.02, tl * tl),
          y: soLerp(startFootY, topClearY, ey),
          weight: 0.96,
          anklePitchDeg: 14 * ey,
        };
      } else {
        const tl = (t - 0.52) / 0.48;
        const es = soSmoothstep(tl);
        trail = {
          s: soLerp(sObsMin - 0.02, mountS - 0.02, es),
          y: soLerp(topClearY, topSeatY, es * es),
          weight: 0.97,
          anklePitchDeg: soLerp(14, 0, es),
        };
      }
    } else if (u < 0.54) {
      // Phase 3: Balanced stand on top -> trail holds weight while lead steps cleanly clear of far lip
      stanceFoot = 'trail';
      const t = (u - 0.42) / 0.12;
      const e = soSmoothstep(t);
      pelvisLiftY = obsRiseY;
      pelvisTargetS = soLerp(mountS, topExitS + 0.04, e);
      trail = {
        s: mountS - 0.02,
        y: topSeatY,
        weight: 0.98,
        anklePitchDeg: 0,
      };
      lead = {
        s: soLerp(mountS, sObsMax + 0.07, e),
        y: topSeatY + Math.sin(t * Math.PI) * 0.065,
        weight: 0.96,
        anklePitchDeg: -6 * Math.sin(t * Math.PI),
      };
    } else if (u < 0.74) {
      // Phase 4: Controlled step DOWN — trail stays on top while lead lowers straight down outside far face onto grass
      stanceFoot = 'trail';
      const t = (u - 0.54) / 0.2;
      const e = soSmoothstep(t);
      pelvisLiftY = soLerp(obsRiseY, obsRiseY * 0.22, e);
      pelvisTargetS = soLerp(topExitS + 0.04, (mountS + leadLandS) * 0.55, e);
      trail = {
        s: mountS - 0.02,
        y: topSeatY,
        weight: 0.97,
        anklePitchDeg: 0,
      };
      lead = {
        s: soLerp(sObsMax + 0.07, leadLandS, e),
        y: soLerp(topSeatY, plantFootY, e),
        weight: 0.98,
        anklePitchDeg: 6 * Math.sin(t * Math.PI),
      };
    } else if (u < 0.92) {
      // Phase 5: Lead holds flat on far grass -> trail lifts cleanly clear of far face and steps down beside/past lead
      stanceFoot = 'lead';
      const t = (u - 0.74) / 0.18;
      const e = soSmoothstep(t);
      pelvisLiftY = soLerp(obsRiseY * 0.22, 0, e);
      pelvisTargetS = soLerp((mountS + leadLandS) * 0.55, (leadLandS + trailEndS) * 0.5, e);
      lead = {
        s: leadLandS,
        y: plantFootY,
        weight: 0.98,
        anklePitchDeg: 0,
      };
      if (t < 0.44) {
        const tl = t / 0.44;
        const es = soSmoothstep(tl);
        trail = {
          s: soLerp(mountS - 0.02, sObsMax + 0.06, es),
          y: Math.max(topSeatY + 0.02, topSeatY + Math.sin(tl * Math.PI) * 0.05),
          weight: 0.96,
          anklePitchDeg: 10 * es,
        };
      } else {
        const tl = (t - 0.44) / 0.56;
        const es = soSmoothstep(tl);
        trail = {
          s: soLerp(sObsMax + 0.06, trailEndS, es),
          y: soLerp(topSeatY + 0.02, endFootY, es),
          weight: 0.96,
          anklePitchDeg: soLerp(10, 0, es),
        };
      }
    } else {
      // Phase 6: Both feet grounded cleanly on far side — blend smoothly back into continuing walk
      stanceFoot = 'lead';
      const fadeOut = chainExitLocked ? 1.0 : soSmoothstep((1 - u) / 0.08);
      pelvisLiftY = 0;
      pelvisTargetS = (leadLandS + trailEndS) * 0.5;
      lead = {
        s: leadLandS,
        y: plantFootY,
        weight: chainExitLocked ? 1.0 : fadeOut * 0.92,
        anklePitchDeg: 0,
      };
      trail = {
        s: trailEndS,
        y: endFootY,
        weight: chainExitLocked ? 0.98 : fadeOut * 0.9,
        anklePitchDeg: 0,
      };
    }

    return {
      strategy,
      dirXZ: [dirX, dirZ],
      rightXZ: [rightX, rightZ],
      sObsMin,
      sObsMax,
      clearY,
      pelvisLiftY,
      pelvisTargetS,
      stanceFoot,
      lead,
      trail,
    };
  }

  // ── Mode A: Single-Stride Step-Over (small rocks, low roots, curbs) ──
  // Keep trailPinS anchored at the character's exact entry planted spot (zero snapping/teleporting!)
  const defaultTrailPinS = Math.max(sObsMin - 0.36, Math.min(sStart, sObsMin - 0.06));
  const trailPinS =
    incomingTrailS !== null
      ? Math.max(sObsMin - 1.1, Math.min(incomingTrailS, sObsMin - 0.02))
      : defaultTrailPinS;
  const leadStartS = leadEntryWorldPos
    ? Math.max(
        trailPinS - 0.95,
        Math.min(projectS([leadEntryWorldPos[0], leadEntryWorldPos[2]]), sObsMax)
      )
    : trailPinS + 0.02;
  const leadNearLiftS = Math.max(leadStartS, sObsMin - 0.03);
  const leadFarClearS = sObsMax + 0.05;
  const leadLandS = Math.min(sObsMax + 0.2, Math.max(sPlant, sObsMax + 0.08));

  const trailNearLiftS = sObsMin - 0.02;
  const trailFarClearS = sObsMax + 0.05;
  const trailEndS = Math.max(leadLandS + 0.06, Math.min(sEnd, leadLandS + 0.28));

  const handoffU = 0.54;
  const leadClearPeakY = Math.max(clearY, incomingLeadY);

  // Lead foot trajectory: continue smoothly from incoming mid-swing height -> sweep over crest -> plant past far face
  let lead: StepOverFootTargetState;
  if (u < 0.18) {
    const t = u / 0.18;
    const ey = incomingLeadMidAir ? soSmoothstep(t) : 1 - Math.pow(Math.max(0, 1 - t), 2.3);
    const es = incomingLeadMidAir ? soSmoothstep(t) : t * t;
    lead = {
      s: soLerp(leadStartS, leadNearLiftS, es),
      y: soLerp(incomingLeadY, leadClearPeakY, ey),
      weight: hasLeadEntry ? 1.0 : soSmoothstep(u / 0.04) * 0.98,
      anklePitchDeg: soLerp(incomingLeadPitch, -16, ey),
    };
  } else if (u < 0.42) {
    const t = (u - 0.18) / 0.24;
    lead = {
      s: soLerp(leadNearLiftS, leadFarClearS, soSmoothstep(t)),
      y: leadClearPeakY + Math.sin(t * Math.PI) * 0.04,
      weight: 0.99,
      anklePitchDeg: soLerp(-16, -4, t),
    };
  } else if (u < handoffU) {
    const t = (u - 0.42) / (handoffU - 0.42);
    const ey = soSmoothstep(t);
    lead = {
      s: soLerp(leadFarClearS, leadLandS, t),
      y: soLerp(leadClearPeakY, plantFootY, ey),
      weight: 1.0,
      anklePitchDeg: soLerp(-4, 0, t),
    };
  } else {
    const fadeOut = chainExitLocked ? 1.0 : soSmoothstep((1 - u) / 0.06);
    lead = {
      s: leadLandS,
      y: plantFootY,
      weight: fadeOut,
      anklePitchDeg: 0,
    };
  }

  // Trail (rear) foot trajectory: 100% locked at exact entry spot from u=0 -> immediate lift at handoff -> tuck over crest -> step past far side
  let trail: StepOverFootTargetState;
  if (u < handoffU) {
    const toeRollT = u > 0.42 ? soSmoothstep((u - 0.42) / (handoffU - 0.42)) : 0;
    const trailSettleE = soSmoothstep(u / 0.08);
    trail = {
      s: trailPinS,
      y: soLerp(incomingTrailY, startFootY, trailSettleE),
      weight: 1.0,
      anklePitchDeg: 10 * toeRollT,
    };
  } else if (u < 0.67) {
    const t = (u - handoffU) / (0.67 - handoffU);
    const ey = 1 - Math.pow(Math.max(0, 1 - t), 2.3);
    trail = {
      s: soLerp(trailPinS, trailNearLiftS, t * t),
      y: soLerp(startFootY, clearY, ey),
      weight: 0.99,
      anklePitchDeg: 18 * ey,
    };
  } else if (u < 0.85) {
    const t = (u - 0.67) / 0.18;
    trail = {
      s: soLerp(trailNearLiftS, trailFarClearS, soSmoothstep(t)),
      y: clearY + Math.sin(t * Math.PI) * 0.035,
      weight: 0.99,
      anklePitchDeg: soLerp(18, 4, t),
    };
  } else {
    const t = (u - 0.85) / 0.15;
    const ey = soSmoothstep(t);
    const fadeOut = chainExitLocked ? 1.0 : soSmoothstep((1 - u) / 0.06);
    trail = {
      s: soLerp(trailFarClearS, trailEndS, t),
      y: soLerp(clearY, endFootY, ey),
      weight: fadeOut * 0.98,
      anklePitchDeg: soLerp(4, 0, t),
    };
  }

  return {
    strategy,
    dirXZ: [dirX, dirZ],
    rightXZ: [rightX, rightZ],
    sObsMin,
    sObsMax,
    clearY,
    pelvisLiftY: 0,
    pelvisTargetS: null,
    stanceFoot: u < handoffU ? 'trail' : 'lead',
    lead,
    trail,
  };
}

/**
 * Scrub-safe runtime biomechanical Stance-Foot Ground Lock + Swing-Foot Obstacle-Clearing IK
 * for active Step-Over Obstacle spans. Automatically selects:
 *  - `singleStride` for small obstacles clearable within one stride (zero rear-foot slide)
 *  - `stepOntoAndOver` for wide/tall obstacles (smooth stair-climb onto top -> stand -> step down far side)
 */
export function applyStepOverStanceFootLock(options: {
  resolver: BoneResolver;
  groundY: number;
  legLengthMeters: number;
  /** Normalized progress inside the Step-Over Obstacle crossing clip (0..1) */
  spanProgress: number;
  /** Character world root position + yaw at crossing start (rear foot planted behind obstacle) */
  startWorldPos: THREE.Vector3;
  startYawRad: number;
  /** Character world root position + yaw at far-side plant */
  plantWorldPos: THREE.Vector3;
  plantYawRad: number;
  /** Optional character world root position at crossing end (u = 1.0) */
  endWorldPos?: THREE.Vector3;
  /** Optional world-space obstacle bounds for guaranteed swing-foot clearance */
  obstacle?: StepOverObstacleInput;
  /** Fallback prop height when explicit obstacle bounds aren't attached to older compiled clips */
  fallbackStepOverHeight?: number;
  leadSide?: 'left' | 'right';
  /** When true, a continuing walk follows immediately so stance lock stays 100% engaged at exit */
  chainExitLocked?: boolean;
  /** Optional world position [x,y,z] of the incoming lead foot at seam entry (zero ground snap) */
  leadEntryWorldPos?: [number, number, number];
  /** Optional ankle pitch (deg) of the incoming lead foot at seam entry */
  leadEntryAnklePitchDeg?: number;
  /** Optional world position [x,y,z] of the incoming planted trail foot at seam entry */
  trailEntryWorldPos?: [number, number, number];
  /** Optional incoming walk pelvis world X/Z and stance upper-leg world Y at seam entry (zero 1-frame knee pop) */
  entryWalkHip?: {
    x: number;
    z: number;
    upperLegY: number;
  };
  /** Optional rest foot metrics for dead-flat sole alignment & accurate ankle height */
  footRestMetrics?: {
    leftAnkleRestY: number | null;
    rightAnkleRestY: number | null;
    leftFootRestCharQuat: THREE.Quaternion | null;
    rightFootRestCharQuat: THREE.Quaternion | null;
  } | null;
}): { stanceFoot: 'leftFoot' | 'rightFoot'; groundShiftY: number; strategy: StepOverStrategy } | null {
  const {
    resolver,
    groundY,
    legLengthMeters,
    spanProgress,
    startWorldPos,
    startYawRad,
    plantWorldPos,
    endWorldPos,
    obstacle,
    fallbackStepOverHeight = 0.35,
    leadSide = 'left',
    chainExitLocked = false,
    leadEntryWorldPos,
    leadEntryAnklePitchDeg,
    trailEntryWorldPos,
    entryWalkHip,
    footRestMetrics,
  } = options;

  const hipsNode = resolver.resolveBone('hips') ?? resolver.resolveBone('spine');
  if (!hipsNode) return null;

  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldScale(_soScale);
  const rootScaleY =
    Number.isFinite(_soScale.y) && Math.abs(_soScale.y) > 1e-4 ? Math.abs(_soScale.y) : 1;

  const u = THREE.MathUtils.clamp(spanProgress, 0, 1);
  const effLeg = THREE.MathUtils.clamp(legLengthMeters * rootScaleY, 0.28, 1.85);
  const fallbackAnkleY = THREE.MathUtils.clamp(effLeg * 0.10, 0.03, 0.14);
  const leftAnkleY =
    typeof footRestMetrics?.leftAnkleRestY === 'number'
      ? footRestMetrics.leftAnkleRestY * rootScaleY
      : fallbackAnkleY;
  const rightAnkleY =
    typeof footRestMetrics?.rightAnkleRestY === 'number'
      ? footRestMetrics.rightAnkleRestY * rootScaleY
      : fallbackAnkleY;
  const ankleRestY = (leftAnkleY + rightAnkleY) * 0.5;

  const resolvedEndPos = endWorldPos ?? plantWorldPos;
  const resolvedObstacle: StepOverObstacleInput = obstacle ?? {
    centerXZ: [
      (startWorldPos.x + plantWorldPos.x) * 0.5,
      (startWorldPos.z + plantWorldPos.z) * 0.5,
    ],
    topY: groundY + Math.max(0.14, fallbackStepOverHeight),
    halfDepth: 0.22,
  };

  const targets = evaluateStepOverFootTargets({
    u,
    obstacle: resolvedObstacle,
    startXZ: [startWorldPos.x, startWorldPos.z],
    plantXZ: [plantWorldPos.x, plantWorldPos.z],
    endXZ: [resolvedEndPos.x, resolvedEndPos.z],
    startGroundY: startWorldPos.y,
    plantGroundY: plantWorldPos.y,
    endGroundY: resolvedEndPos.y,
    ankleRestY,
    legLengthMeters: effLeg,
    fallbackYawRad: startYawRad,
    chainExitLocked,
    leadEntryWorldPos,
    leadEntryAnklePitchDeg,
    trailEntryWorldPos,
  });

  const isTrailStance = targets.stanceFoot === 'trail';
  const trailFootId: 'leftFoot' | 'rightFoot' = leadSide === 'left' ? 'rightFoot' : 'leftFoot';
  const leadFootId: 'leftFoot' | 'rightFoot' = leadSide === 'left' ? 'leftFoot' : 'rightFoot';
  const stanceFootId = isTrailStance ? trailFootId : leadFootId;
  const swingFootId = isTrailStance ? leadFootId : trailFootId;
  const stanceChain = FULL_BODY_LIMB_CHAINS[stanceFootId];
  const swingChain = FULL_BODY_LIMB_CHAINS[swingFootId];

  const stanceNode = resolver.resolveBone(stanceChain.endRole);
  const stanceUpperNode = resolver.resolveBone(stanceChain.upperRole);
  const swingNode = resolver.resolveBone(swingChain.endRole);
  const swingUpperNode = resolver.resolveBone(swingChain.upperRole);
  if (!stanceNode || !stanceUpperNode) return null;

  const stanceState = isTrailStance ? targets.trail : targets.lead;
  const swingState = isTrailStance ? targets.lead : targets.trail;
  const stanceAnkleExactY = stanceFootId === 'leftFoot' ? leftAnkleY : rightAnkleY;
  const swingAnkleExactY = swingFootId === 'leftFoot' ? leftAnkleY : rightAnkleY;
  const targetFootY = stanceState.y - ankleRestY + stanceAnkleExactY;

  // Measure TRUE world-space 2-bone IK chain length (upperLeg -> lowerLeg -> ankle) so reach math is 100% exact
  const stanceIkLen = measureWorldLimbChainLength(
    resolver,
    stanceChain,
    Math.max(0.22, effLeg - stanceAnkleExactY)
  );
  const swingIkLen = measureWorldLimbChainLength(
    resolver,
    swingChain,
    Math.max(0.22, effLeg - swingAnkleExactY)
  );

  // Measure constant natural half-stance width from hip sockets (matches grounded walk foot-lock)
  const lUpper = resolver.resolveBone('leftUpperLeg');
  const rUpper = resolver.resolveBone('rightUpperLeg');
  let halfStanceW = THREE.MathUtils.clamp(effLeg * 0.13, 0.06, 0.16);
  if (lUpper && rUpper) {
    lUpper.getWorldPosition(_soUpperPos);
    rUpper.getWorldPosition(_soSwingUpperPos);
    const measuredSpan = Math.hypot(
      _soUpperPos.x - _soSwingUpperPos.x,
      _soUpperPos.z - _soSwingUpperPos.z
    );
    if (measuredSpan > 0.06 && measuredSpan < effLeg * 0.8) {
      halfStanceW = THREE.MathUtils.clamp(measuredSpan * 0.52, 0.055, 0.22);
    }
  }

  // Note: targets.rightXZ = [dirZ, -dirX] is the +X character LEFT axis in Y-up right-handed coords
  const [dirX, dirZ] = targets.dirXZ;
  const [leftX, leftZ] = targets.rightXZ;
  // Lock lateral track cleanly to the character's actual entry footprint (zero 1-frame lateral snap)
  const pathLatCenter =
    (startWorldPos.x - resolvedObstacle.centerXZ[0]) * leftX +
    (startWorldPos.z - resolvedObstacle.centerXZ[1]) * leftZ;
  const defaultStanceLat = pathLatCenter + stanceChain.sideSign * halfStanceW;
  const defaultSwingLat = pathLatCenter + swingChain.sideSign * halfStanceW;
  const entryLeadBlend = leadEntryWorldPos ? 1 - soSmoothstep(u / 0.22) : 0;
  const incomingTrailLat =
    trailEntryWorldPos && isTrailStance
      ? (trailEntryWorldPos[0] - resolvedObstacle.centerXZ[0]) * leftX +
        (trailEntryWorldPos[2] - resolvedObstacle.centerXZ[1]) * leftZ
      : null;
  const incomingLeadLat =
    leadEntryWorldPos && isTrailStance
      ? (leadEntryWorldPos[0] - resolvedObstacle.centerXZ[0]) * leftX +
        (leadEntryWorldPos[2] - resolvedObstacle.centerXZ[1]) * leftZ
      : null;
  const stanceFootLat = incomingTrailLat !== null ? incomingTrailLat : defaultStanceLat;
  const swingFootLat =
    incomingLeadLat !== null
      ? soLerp(defaultSwingLat, incomingLeadLat, entryLeadBlend)
      : defaultSwingLat;

  const stanceAnchorX = resolvedObstacle.centerXZ[0] + dirX * stanceState.s + leftX * stanceFootLat;
  const stanceAnchorZ = resolvedObstacle.centerXZ[1] + dirZ * stanceState.s + leftZ * stanceFootLat;

  const edgeFade =
    u > 0.94 && !chainExitLocked ? THREE.MathUtils.smoothstep((1 - u) / 0.06, 0, 1) : 1.0;

  let totalHipShiftY = 0;
  hipsNode.getWorldPosition(_soHipPos);
  stanceUpperNode.getWorldPosition(_soUpperPos);
  const upperOffsetX = _soUpperPos.x - _soHipPos.x;
  const upperOffsetY = THREE.MathUtils.clamp(
    _soUpperPos.y - _soHipPos.y,
    -stanceIkLen * 0.25,
    stanceIkLen * 0.15
  );
  const upperOffsetZ = _soUpperPos.z - _soHipPos.z;

  const setHipsWorldPos = (wx: number, wy: number, wz: number) => {
    _soTargetHipWorld.set(wx, wy, wz);
    if (hipsNode.parent) {
      hipsNode.parent.updateMatrixWorld(true);
      if (Math.abs(hipsNode.parent.matrixWorld.determinant()) > 1e-8) {
        _soParentMatInv.copy(hipsNode.parent.matrixWorld).invert();
        _soTargetHipWorld.applyMatrix4(_soParentMatInv);
        if (
          Number.isFinite(_soTargetHipWorld.x) &&
          Number.isFinite(_soTargetHipWorld.y) &&
          Number.isFinite(_soTargetHipWorld.z)
        ) {
          hipsNode.position.copy(_soTargetHipWorld);
        }
      }
    } else if (
      Number.isFinite(_soTargetHipWorld.x) &&
      Number.isFinite(_soTargetHipWorld.y) &&
      Number.isFinite(_soTargetHipWorld.z)
    ) {
      hipsNode.position.copy(_soTargetHipWorld);
    }
    resolver.charRoot.updateMatrixWorld(true);
    hipsNode.getWorldPosition(_soHipPos);
  };

  // Smoothly blend pelvis from exact incoming walk hip XYZ over u ∈ [0, 0.22] so the stance knee
  // NEVER snaps straight or pops sideways on Frame 0 of Step Over!
  const entryHipBlend = entryWalkHip ? (1 - soSmoothstep(u / 0.22)) * edgeFade : 0;

  if (targets.strategy === 'stepOntoAndOver') {
    // ── Mode B Pelvis Control: continuous climb onto top, balanced stand, controlled step down ──
    const prevHipY = _soHipPos.y;
    const baseStandHipY = THREE.MathUtils.clamp(
      _soHipPos.y,
      groundY + ankleRestY + stanceIkLen * 0.72 - upperOffsetY,
      groundY + ankleRestY + stanceIkLen * 0.94 - upperOffsetY
    );
    const desiredPelvisY = baseStandHipY + targets.pelvisLiftY;
    const obsRiseMax = Math.max(0.18, resolvedObstacle.topY - groundY + 0.14);
    const shiftY =
      THREE.MathUtils.clamp(desiredPelvisY - _soHipPos.y, -stanceIkLen * 0.28, obsRiseMax) *
      edgeFade;

    const hipS =
      (_soHipPos.x - resolvedObstacle.centerXZ[0]) * dirX +
      (_soHipPos.z - resolvedObstacle.centerXZ[1]) * dirZ;
    const targetHipS = targets.pelvisTargetS ?? hipS;
    const hipShiftS = THREE.MathUtils.clamp(targetHipS - hipS, -0.95, 0.95) * edgeFade;

    let finalHipX = _soHipPos.x + dirX * hipShiftS;
    let finalHipY = _soHipPos.y + shiftY;
    let finalHipZ = _soHipPos.z + dirZ * hipShiftS;

    if (entryWalkHip && entryHipBlend > 1e-4) {
      finalHipX = soLerp(finalHipX, entryWalkHip.x, entryHipBlend);
      finalHipZ = soLerp(finalHipZ, entryWalkHip.z, entryHipBlend);
      finalHipY = soLerp(finalHipY, entryWalkHip.upperLegY - upperOffsetY, entryHipBlend);
    }

    if (
      Math.abs(finalHipX - _soHipPos.x) > 0.001 ||
      Math.abs(finalHipY - prevHipY) > 0.001 ||
      Math.abs(finalHipZ - _soHipPos.z) > 0.001
    ) {
      setHipsWorldPos(finalHipX, finalHipY, finalHipZ);
      totalHipShiftY = _soHipPos.y - prevHipY;
    }
  } else {
    // ── Mode A Pelvis Control: keep stance hip socket geometrically inside true L1+L2 reach
    // with natural athletic knee-dip so the planted stance foot NEVER slides! ──
    const prevHipY = _soHipPos.y;
    const handoffU = 0.54;
    const hipS =
      (_soHipPos.x - resolvedObstacle.centerXZ[0]) * dirX +
      (_soHipPos.z - resolvedObstacle.centerXZ[1]) * dirZ;

    // Max horizontal reach achievable with natural athletic knee bend using true IK bone length
    const safeReach = stanceIkLen * 0.965;
    const minUpperAboveAnkle = stanceIkLen * 0.68;
    const maxAthleticHoriz = Math.sqrt(
      Math.max(0.03, safeReach * safeReach - minUpperAboveAnkle * minUpperAboveAnkle)
    );

    const handoffWindow = Math.exp(-Math.pow((u - handoffU) / 0.16, 2));
    const desiredMidS = (targets.trail.s + targets.lead.s) * 0.5;
    let targetHipS = hipS + (desiredMidS - hipS) * (handoffWindow * 0.45) * edgeFade;
    if (isTrailStance) {
      const maxAllowedHipS = targets.trail.s + maxAthleticHoriz * 0.92;
      const minAllowedHipS = targets.trail.s - maxAthleticHoriz * 0.55;
      targetHipS = THREE.MathUtils.clamp(targetHipS, minAllowedHipS, maxAllowedHipS);
    } else {
      const minAllowedHipS = targets.lead.s - maxAthleticHoriz * 0.92;
      const maxAllowedHipS = targets.lead.s + maxAthleticHoriz * 0.55;
      targetHipS = THREE.MathUtils.clamp(targetHipS, minAllowedHipS, maxAllowedHipS);
    }

    const hipShiftS = THREE.MathUtils.clamp(targetHipS - hipS, -0.95, 0.95) * edgeFade;
    let desiredHipX = _soHipPos.x + dirX * hipShiftS;
    let desiredHipZ = _soHipPos.z + dirZ * hipShiftS;
    if (entryWalkHip && entryHipBlend > 1e-4) {
      desiredHipX = soLerp(desiredHipX, entryWalkHip.x, entryHipBlend);
      desiredHipZ = soLerp(desiredHipZ, entryWalkHip.z, entryHipBlend);
    }

    // Exact Pythagorean hip-socket ceiling so distance(stanceUpper, stanceAnkle) <= 0.965 * (L1 + L2)
    const predUpperX = desiredHipX + upperOffsetX;
    const predUpperZ = desiredHipZ + upperOffsetZ;
    const finalHorizToStance = Math.hypot(
      predUpperX - stanceAnchorX,
      predUpperZ - stanceAnchorZ
    );
    const maxGeomUpperAboveAnkle = Math.sqrt(
      Math.max(0.03, safeReach * safeReach - finalHorizToStance * finalHorizToStance)
    );
    const standUpperAboveAnkle = THREE.MathUtils.clamp(
      _soUpperPos.y - targetFootY,
      stanceIkLen * 0.68,
      stanceIkLen * 0.945
    );
    let desiredUpperY =
      targetFootY + Math.min(standUpperAboveAnkle, maxGeomUpperAboveAnkle * 0.985);

    if (entryWalkHip && entryHipBlend > 1e-4) {
      const clampedEntryUpperY = Math.min(
        entryWalkHip.upperLegY,
        targetFootY + maxGeomUpperAboveAnkle * 0.985
      );
      desiredUpperY = soLerp(desiredUpperY, clampedEntryUpperY, entryHipBlend);
    }

    // Gentle tip-toe assist ONLY if obstacle top approaches hip socket level and leg still has slack
    if (swingUpperNode && swingState.weight > 0.25 && swingState.y > targetFootY + stanceIkLen * 0.58) {
      swingUpperNode.getWorldPosition(_soSwingUpperPos);
      const comfortableAnkleCeilY = _soSwingUpperPos.y + swingIkLen * 0.07;
      const neededBoost = THREE.MathUtils.clamp(
        swingState.y - comfortableAnkleCeilY,
        0,
        stanceIkLen * 0.12
      );
      const boostEnv = THREE.MathUtils.clamp(
        (swingState.y - targetFootY) / Math.max(0.08, targets.clearY - targetFootY),
        0,
        1
      );
      desiredUpperY = Math.min(
        targetFootY + maxGeomUpperAboveAnkle * 0.99,
        desiredUpperY + neededBoost * boostEnv * edgeFade
      );
    }

    const desiredHipY = desiredUpperY - upperOffsetY;
    const blendedHipY = THREE.MathUtils.lerp(_soHipPos.y, desiredHipY, edgeFade);
    if (
      Math.abs(desiredHipX - _soHipPos.x) > 0.001 ||
      Math.abs(blendedHipY - prevHipY) > 0.001 ||
      Math.abs(desiredHipZ - _soHipPos.z) > 0.001
    ) {
      setHipsWorldPos(desiredHipX, blendedHipY, desiredHipZ);
      totalHipShiftY = _soHipPos.y - prevHipY;
    }
  }

  resolver.charRoot.getWorldQuaternion(_wfCharWorldQuat);

  // 2) World-space XZ stance-foot lock (100% locked to exact fixed footprint + dead-flat sole)
  if (stanceState.weight > 0.02) {
    const heelRollRad = THREE.MathUtils.degToRad(Math.max(0, stanceState.anklePitchDeg));
    const forefootLen = THREE.MathUtils.clamp(effLeg * 0.14, 0.04, 0.18);
    const heelLiftY = forefootLen * Math.sin(heelRollRad);

    _soTarget.set(stanceAnchorX, targetFootY + heelLiftY, stanceAnchorZ);

    stanceUpperNode.getWorldPosition(_soUpperPos);
    const dx = _soTarget.x - _soUpperPos.x;
    const dy = _soTarget.y - _soUpperPos.y;
    const dz = _soTarget.z - _soUpperPos.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxReach = stanceIkLen * 0.985;
    if (dist > maxReach && dist > 1e-4) {
      const s = maxReach / dist;
      _soTarget.set(
        _soUpperPos.x + dx * s,
        Math.max(groundY + stanceAnkleExactY * 0.65, _soUpperPos.y + dy * s),
        _soUpperPos.z + dz * s
      );
    }

    const stanceRestQuat =
      stanceFootId === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;

    solveLiveTwoBoneLimbIK(resolver, stanceChain, _soTarget, {
      intent: 'neutral',
      weight: stanceState.weight,
      anklePitchDeg: stanceRestQuat ? 0 : stanceState.anklePitchDeg,
    });
    if (stanceRestQuat) {
      applyFlatFootWorldOrientation(
        stanceNode,
        _wfCharWorldQuat,
        stanceRestQuat,
        stanceState.anklePitchDeg,
        stanceState.weight
      );
    }
  }

  // 3) Guaranteed obstacle-clearing 2-bone IK on the SWING foot
  if (swingNode && swingUpperNode && swingState.weight > 0.02) {
    const swingY = swingState.y - ankleRestY + swingAnkleExactY;
    _soSwingTarget.set(
      resolvedObstacle.centerXZ[0] + dirX * swingState.s + leftX * swingFootLat,
      swingY,
      resolvedObstacle.centerXZ[1] + dirZ * swingState.s + leftZ * swingFootLat
    );

    // Reach-clamp while PRESERVING obstacle clearance height (pull horizontally instead of dropping into rock/bark!)
    swingUpperNode.getWorldPosition(_soSwingUpperPos);
    const sdx = _soSwingTarget.x - _soSwingUpperPos.x;
    const sdy = _soSwingTarget.y - _soSwingUpperPos.y;
    const sdz = _soSwingTarget.z - _soSwingUpperPos.z;
    const maxSwingReach = swingIkLen * 0.975;
    const horizDist = Math.hypot(sdx, sdz);
    if (Math.abs(sdy) < maxSwingReach) {
      const maxHoriz = Math.sqrt(Math.max(0.0025, maxSwingReach * maxSwingReach - sdy * sdy));
      if (horizDist > maxHoriz && horizDist > 1e-4) {
        const hs = maxHoriz / horizDist;
        _soSwingTarget.x = _soSwingUpperPos.x + sdx * hs;
        _soSwingTarget.z = _soSwingUpperPos.z + sdz * hs;
      }
    } else {
      const fullDist = Math.hypot(sdx, sdy, sdz);
      if (fullDist > maxSwingReach && fullDist > 1e-4) {
        const s = maxSwingReach / fullDist;
        _soSwingTarget.set(
          _soSwingUpperPos.x + sdx * s,
          _soSwingUpperPos.y + sdy * s,
          _soSwingUpperPos.z + sdz * s
        );
      }
    }

    // Raise knee pole vector UP (+Y) & forward (+Z) smoothly from walk's forward knee pole
    // over u ∈ [0, 0.20] so there is zero 1-frame knee-plane pop at Walk -> Step Over seam!
    const swingSideSign = swingChain.sideSign;
    let swingPole: [number, number, number];
    if (isTrailStance) {
      if (leadEntryWorldPos || entryWalkHip) {
        const poleT = soSmoothstep(u / 0.20);
        swingPole = [
          soLerp(swingSideSign * 0.06, swingSideSign * 0.08, poleT),
          soLerp(0.25, 0.85, poleT),
          soLerp(0.96, 0.55, poleT),
        ];
      } else {
        swingPole = [swingSideSign * 0.08, 0.85, 0.55];
      }
    } else {
      swingPole = [swingSideSign * 0.08, 0.65, 0.76];
    }

    const swingRestQuat =
      swingFootId === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;

    solveLiveTwoBoneLimbIK(resolver, swingChain, _soSwingTarget, {
      intent: 'neutral',
      weight: swingState.weight,
      poleCharOverride: swingPole,
      anklePitchDeg: swingRestQuat ? 0 : swingState.anklePitchDeg,
    });
    if (swingRestQuat) {
      applyFlatFootWorldOrientation(
        swingNode,
        _wfCharWorldQuat,
        swingRestQuat,
        swingState.anklePitchDeg,
        swingState.weight
      );
    }
  }

  return { stanceFoot: stanceFootId, groundShiftY: totalHipShiftY, strategy: targets.strategy };
}

export interface WalkFootTarget {
  /** Signed travel distance along forward axis (+dirXZ) from clip origin */
  s: number;
  /** World Y height of the ankle joint */
  y: number;
  /** Grounded flat-foot roll angle in deg (0 = dead flat, <0 = heel-strike toes up, >0 = toe-off heel up) */
  anklePitchDeg: number;
  /** Solver blend weight (0..1) */
  weight: number;
}

export interface WalkFootLockTargets {
  stepIndex: number;
  stepProgress: number;
  stanceFoot: 'leftFoot' | 'rightFoot';
  swingFoot: 'leftFoot' | 'rightFoot';
  stance: WalkFootTarget;
  swing: WalkFootTarget;
  /** Pelvis signed travel coordinate along forward axis (+dirXZ) */
  hipS: number;
  /** Pelvis lateral shift along character LEFT (+X / leftXZ) in meters */
  hipLat: number;
  /** Vertical pelvis height above groundY (inverted-pendulum geometry so legs never over-extend) */
  hipHeightAboveGround: number;
  /** Unit forward direction [x, z] at yawRad */
  dirXZ: [number, number];
  /** Unit character LEFT (+X) direction [x, z] at yawRad */
  leftXZ: [number, number];
}

/**
 * Pure, scrub-safe biomechanical target generator for grounded forward & backward walks.
 * Guarantees:
 *  - Stance foot stays mathematically locked at one exact world-XZ coordinate throughout stance
 *  - Stance foot anklePitchDeg is exactly 0 (dead flat sole) for mid-stance p in [0.14, 0.80]
 *  - Smooth heel-strike -> flat -> toe-off roll (forward) or toe-touch -> flat -> heel-roll (backward)
 *  - First step (k = 0) starts cleanly from standing rest at s = 0 with zero backward snap
 *  - Pelvis glides continuously across the planted stance foot with natural lateral weight shift
 *    and inverted-pendulum dip at contact so legs never stretch, slide, or float
 */
export function evaluateWalkFootLockTargets(params: {
  elapsedSec: number;
  stepDurationSec: number;
  stepLengthMeters: number;
  legLengthMeters: number;
  groundY: number;
  leftAnkleRestY: number;
  rightAnkleRestY: number;
  yawRad: number;
  reverse?: boolean;
  swayScale?: number;
  kneeLiftScale?: number;
  forefootLengthMeters?: number;
  /** Smooth outer blend weight (0..1) for idle->walk and walk->idle edges */
  blendWeight?: number;
}): WalkFootLockTargets {
  const {
    elapsedSec,
    stepDurationSec,
    stepLengthMeters,
    legLengthMeters,
    groundY,
    leftAnkleRestY,
    rightAnkleRestY,
    yawRad,
    reverse = false,
    swayScale = 0.65,
    kneeLiftScale = 1.0,
    forefootLengthMeters,
    blendWeight = 1,
  } = params;

  const effLeg = THREE.MathUtils.clamp(legLengthMeters, 0.24, 1.85);
  const safeStepDur = Math.max(0.18, stepDurationSec);
  const dirSign = reverse ? -1 : 1;
  // Cap stride length safely inside comfortable inverted-pendulum biped reach
  const stepLen = THREE.MathUtils.clamp(stepLengthMeters, effLeg * 0.12, effLeg * 0.92);
  const forefootLen = THREE.MathUtils.clamp(forefootLengthMeters ?? effLeg * 0.14, 0.04, 0.18);

  const u = Math.max(0, elapsedSec) / safeStepDur;
  const k = Math.floor(u);
  const p = u - k; // 0..1 inside current step

  // Even k -> left stance / right swing; odd k -> right stance / left swing
  const isLeftStance = k % 2 === 0;
  const stanceFoot: 'leftFoot' | 'rightFoot' = isLeftStance ? 'leftFoot' : 'rightFoot';
  const swingFoot: 'leftFoot' | 'rightFoot' = isLeftStance ? 'rightFoot' : 'leftFoot';
  const stanceAnkleY = isLeftStance ? leftAnkleRestY : rightAnkleRestY;
  const swingAnkleY = isLeftStance ? rightAnkleRestY : leftAnkleRestY;

  // Footprint positions along travel axis:
  // k <= 0 -> 0 (standing rest origin), k >= 1 -> (k - 0.5) * stepLen * dirSign
  // Gives exact continuity: 0, 0, 0.5L, 1.5L, 2.5L, ...
  const footSignedS = (idx: number): number => {
    if (idx <= 0) return 0;
    return (idx - 0.5) * stepLen * dirSign;
  };

  const stanceS = footSignedS(k);
  const swingFromS = footSignedS(k - 1);
  const swingToS = footSignedS(k + 1);

  // Smooth swing travel easing (accelerates gently off toe-off, decelerates cleanly to heel-strike)
  const swingEasedP = p * p * (3 - 2 * p);
  const swingS = swingFromS + (swingToS - swingFromS) * swingEasedP;

  // Stance foot roll (positive deg = toes DOWN / heel UP; negative deg = toes UP / heel DOWN)
  const flatStart = 0.14;
  const flatEnd = 0.80;
  let stancePitchDeg = 0;
  if (!reverse) {
    if (p < flatStart) {
      if (k === 0) {
        stancePitchDeg = 0;
      } else {
        const t = p / flatStart;
        const ease = t * t * (3 - 2 * t);
        stancePitchDeg = THREE.MathUtils.lerp(-12, 0, ease);
      }
    } else if (p <= flatEnd) {
      stancePitchDeg = 0;
    } else {
      const t = (p - flatEnd) / (1 - flatEnd);
      const ease = t * t * (3 - 2 * t);
      stancePitchDeg = THREE.MathUtils.lerp(0, 14, ease);
    }
  } else {
    if (p < flatStart) {
      if (k === 0) {
        stancePitchDeg = 0;
      } else {
        const t = p / flatStart;
        const ease = t * t * (3 - 2 * t);
        stancePitchDeg = THREE.MathUtils.lerp(10, 0, ease);
      }
    } else if (p <= flatEnd) {
      stancePitchDeg = 0;
    } else {
      const t = (p - flatEnd) / (1 - flatEnd);
      const ease = t * t * (3 - 2 * t);
      stancePitchDeg = THREE.MathUtils.lerp(0, -8, ease);
    }
  }

  // When rolling onto ball of foot (stancePitchDeg > 0), raise ankle over forefoot so toes stay on groundY
  const stancePitchRad = THREE.MathUtils.degToRad(Math.max(0, stancePitchDeg));
  const stanceHeelLiftY = forefootLen * Math.sin(stancePitchRad);
  const stanceY = groundY + stanceAnkleY + stanceHeelLiftY;

  // Swing foot clearance arc (zero at lift-off & landing, generous clearance over ground mid-swing)
  const swingClearPeak = THREE.MathUtils.clamp(
    effLeg * 0.14 * THREE.MathUtils.clamp(kneeLiftScale, 0.5, 1.7),
    0.045,
    effLeg * 0.34
  );
  const swingLiftEnv = Math.pow(Math.max(0, Math.sin(Math.PI * p)), 0.88);
  const swingY = groundY + swingAnkleY + swingClearPeak * swingLiftEnv;

  let swingPitchDeg = 0;
  if (!reverse) {
    const startPitch = k === 0 ? 0 : 14;
    if (p < 0.45) {
      const t = p / 0.45;
      swingPitchDeg = THREE.MathUtils.lerp(startPitch, -4, t * t * (3 - 2 * t));
    } else {
      const t = (p - 0.45) / 0.55;
      swingPitchDeg = THREE.MathUtils.lerp(-4, -12, t * t * (3 - 2 * t));
    }
  } else {
    const startPitch = k === 0 ? 0 : -8;
    if (p < 0.45) {
      const t = p / 0.45;
      swingPitchDeg = THREE.MathUtils.lerp(startPitch, 2, t * t * (3 - 2 * t));
    } else {
      const t = (p - 0.45) / 0.55;
      swingPitchDeg = THREE.MathUtils.lerp(2, 10, t * t * (3 - 2 * t));
    }
  }

  // Pelvis glides continuously along the exact shared step-travel curve matching auto-travel
  const hipS =
    computeWalkStepHipTravel({
      elapsedSec,
      stepDurationSec: safeStepDur,
      stepLengthMeters: stepLen,
      legLengthMeters: effLeg,
    }) * dirSign;

  // Subtle lateral weight shift over the planted stance foot peaking at mid-stance
  const stanceSideSign = isLeftStance ? 1 : -1;
  const maxHipShift = THREE.MathUtils.clamp(
    0.036 * (effLeg / 0.78) * THREE.MathUtils.clamp(0.45 + swayScale * 0.55, 0.35, 1.35),
    0.015,
    0.068
  );
  const hipLat = stanceSideSign * maxHipShift * Math.sin(Math.PI * p);

  // Inverted-pendulum vertical hip arc: dips slightly at double-support contact so neither leg stretches,
  // rises cleanly over the planted flat foot at mid-stance (p = 0.5)
  const distFromStanceS = Math.abs(hipS - stanceS);
  const comfortableReach = effLeg * 0.945;
  const maxGeomH = Math.sqrt(
    Math.max(0.04, comfortableReach * comfortableReach - distFromStanceS * distFromStanceS)
  );
  const standHipAboveAnkle = effLeg * 0.935;
  const contactDip = effLeg * 0.042 * (1 - Math.sin(Math.PI * p));
  const desiredHipAboveAnkle = Math.min(maxGeomH * 0.985, standHipAboveAnkle - contactDip);
  const hipHeightAboveGround = stanceAnkleY + desiredHipAboveAnkle;

  const w = THREE.MathUtils.clamp(blendWeight, 0, 1);
  const dirXZ: [number, number] = [Math.sin(yawRad), Math.cos(yawRad)];
  // Character LEFT (+X) vector for Y-up right-handed coords when forward = [sin(yaw), cos(yaw)]
  const leftXZ: [number, number] = [Math.cos(yawRad), -Math.sin(yawRad)];

  return {
    stepIndex: k,
    stepProgress: p,
    stanceFoot,
    swingFoot,
    stance: {
      s: stanceS,
      y: stanceY,
      anklePitchDeg: stancePitchDeg,
      weight: w,
    },
    swing: {
      s: swingS,
      y: swingY,
      anklePitchDeg: swingPitchDeg,
      weight: w,
    },
    hipS,
    hipLat,
    hipHeightAboveGround,
    dirXZ,
    leftXZ,
  };
}

const _wfHipPos = new THREE.Vector3();
const _wfTargetHipWorld = new THREE.Vector3();
const _wfParentMatInv = new THREE.Matrix4();
const _wfRootScale = new THREE.Vector3();
const _wfUpperPos = new THREE.Vector3();
const _wfFootTarget = new THREE.Vector3();
const _wfSwingTarget = new THREE.Vector3();
const _wfFootWorldQuat = new THREE.Quaternion();
const _wfParentWorldQuat = new THREE.Quaternion();
const _wfCharWorldQuat = new THREE.Quaternion();
const _wfDesiredCharQuat = new THREE.Quaternion();
const _wfDesiredWorldQuat = new THREE.Quaternion();
const _wfPitchQuat = new THREE.Quaternion();
const _wfEuler = new THREE.Euler(0, 0, 0, 'XYZ');

function applyFlatFootWorldOrientation(
  footNode: THREE.Object3D,
  charWorldQuat: THREE.Quaternion,
  restFootCharQuat: THREE.Quaternion | null | undefined,
  anklePitchDeg: number,
  weight: number
): void {
  if (!restFootCharQuat || weight <= 0.01) return;
  _wfEuler.set(THREE.MathUtils.degToRad(anklePitchDeg), 0, 0, 'XYZ');
  _wfPitchQuat.setFromEuler(_wfEuler);
  // Desired foot orientation in character space = pitch around horizontal +X axis applied to flat rest foot
  _wfDesiredCharQuat.multiplyQuaternions(_wfPitchQuat, restFootCharQuat);
  _wfDesiredWorldQuat.multiplyQuaternions(charWorldQuat, _wfDesiredCharQuat);

  footNode.updateMatrixWorld(true);
  footNode.getWorldQuaternion(_wfFootWorldQuat);
  if (weight < 0.999) {
    _wfFootWorldQuat.slerp(_wfDesiredWorldQuat, THREE.MathUtils.clamp(weight, 0, 1));
  } else {
    _wfFootWorldQuat.copy(_wfDesiredWorldQuat);
  }
  if (footNode.parent) {
    footNode.parent.getWorldQuaternion(_wfParentWorldQuat);
    _wfParentWorldQuat.invert();
    footNode.quaternion.multiplyQuaternions(_wfParentWorldQuat, _wfFootWorldQuat);
  } else {
    footNode.quaternion.copy(_wfFootWorldQuat);
  }
  footNode.updateMatrixWorld(true);
}

/**
 * Scrub-safe runtime grounded walk foot-locking pass.
 * Keeps the planted stance foot glued to its exact world-XZ footprint with a dead-flat sole
 * during weight-bearing stance, glides the pelvis laterally and forward/backward smoothly over it,
 * and arcs the swing foot cleanly to the next footprint with zero sliding, floating, or tip-toeing.
 */
export function applyGroundedWalkFootLock(options: {
  resolver: BoneResolver;
  originWorldXZ: [number, number];
  yawRad: number;
  groundY: number;
  elapsedSec: number;
  stepDurationSec: number;
  stepLengthMeters: number;
  legLengthMeters: number;
  reverse?: boolean;
  swayScale?: number;
  kneeLiftScale?: number;
  blendWeight?: number;
  footRestMetrics?: {
    leftAnkleRestY: number | null;
    rightAnkleRestY: number | null;
    leftFootRestCharQuat: THREE.Quaternion | null;
    rightFootRestCharQuat: THREE.Quaternion | null;
  } | null;
}): WalkFootLockTargets | null {
  const {
    resolver,
    originWorldXZ,
    yawRad,
    groundY,
    elapsedSec,
    stepDurationSec,
    stepLengthMeters,
    legLengthMeters,
    reverse = false,
    swayScale = 0.65,
    kneeLiftScale = 1.0,
    blendWeight = 1,
    footRestMetrics,
  } = options;

  const w = THREE.MathUtils.clamp(blendWeight, 0, 1);
  if (w <= 0.01) return null;

  const hipsNode = resolver.resolveBone('hips') ?? resolver.resolveBone('spine');
  if (!hipsNode) return null;

  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldScale(_wfRootScale);
  const scaleY = Number.isFinite(_wfRootScale.y) && Math.abs(_wfRootScale.y) > 1e-4
    ? Math.abs(_wfRootScale.y)
    : 1;

  const effLeg = THREE.MathUtils.clamp(legLengthMeters * scaleY, 0.24, 1.85);
  const fallbackAnkleY = THREE.MathUtils.clamp(effLeg * 0.10, 0.03, 0.13);
  const leftAnkleRestY =
    typeof footRestMetrics?.leftAnkleRestY === 'number'
      ? footRestMetrics.leftAnkleRestY * scaleY
      : fallbackAnkleY;
  const rightAnkleRestY =
    typeof footRestMetrics?.rightAnkleRestY === 'number'
      ? footRestMetrics.rightAnkleRestY * scaleY
      : fallbackAnkleY;

  const targets = evaluateWalkFootLockTargets({
    elapsedSec,
    stepDurationSec,
    stepLengthMeters,
    legLengthMeters: effLeg,
    groundY,
    leftAnkleRestY,
    rightAnkleRestY,
    yawRad,
    reverse,
    swayScale,
    kneeLiftScale,
    blendWeight: w,
  });

  const [dirX, dirZ] = targets.dirXZ;
  const [leftX, leftZ] = targets.leftXZ;

  // Measure natural half-stance foot width from the character's rest upper leg sockets
  const lUpper = resolver.resolveBone('leftUpperLeg');
  const rUpper = resolver.resolveBone('rightUpperLeg');
  let halfStanceW = THREE.MathUtils.clamp(effLeg * 0.13, 0.06, 0.16);
  if (lUpper && rUpper) {
    lUpper.getWorldPosition(_wfUpperPos);
    rUpper.getWorldPosition(_wfFootTarget);
    const measuredSpan = Math.hypot(
      _wfUpperPos.x - _wfFootTarget.x,
      _wfUpperPos.z - _wfFootTarget.z
    );
    if (measuredSpan > 0.06 && measuredSpan < effLeg * 0.8) {
      halfStanceW = THREE.MathUtils.clamp(measuredSpan * 0.52, 0.055, 0.22);
    }
  }

  // 1) Shift pelvis laterally over the planted stance foot and match inverted-pendulum height
  const stanceChain = FULL_BODY_LIMB_CHAINS[targets.stanceFoot];
  const swingChain = FULL_BODY_LIMB_CHAINS[targets.swingFoot];
  const stanceUpper = resolver.resolveBone(stanceChain.upperRole);
  const stanceFootNode = resolver.resolveBone(stanceChain.endRole);
  const swingUpper = resolver.resolveBone(swingChain.upperRole);
  const swingFootNode = resolver.resolveBone(swingChain.endRole);
  const stanceIkLen = measureWorldLimbChainLength(
    resolver,
    stanceChain,
    Math.max(0.2, effLeg - Math.min(leftAnkleRestY, rightAnkleRestY))
  );
  const swingIkLen = measureWorldLimbChainLength(
    resolver,
    swingChain,
    Math.max(0.2, effLeg - Math.min(leftAnkleRestY, rightAnkleRestY))
  );

  hipsNode.getWorldPosition(_wfHipPos);
  let upperOffsetY = 0;
  let upperOffsetX = 0;
  let upperOffsetZ = 0;
  if (stanceUpper) {
    stanceUpper.getWorldPosition(_wfUpperPos);
    upperOffsetX = _wfUpperPos.x - _wfHipPos.x;
    upperOffsetY = THREE.MathUtils.clamp(
      _wfUpperPos.y - _wfHipPos.y,
      -stanceIkLen * 0.25,
      stanceIkLen * 0.15
    );
    upperOffsetZ = _wfUpperPos.z - _wfHipPos.z;
  }

  const desiredHipX = originWorldXZ[0] + dirX * targets.hipS + leftX * targets.hipLat;
  const desiredHipZ = originWorldXZ[1] + dirZ * targets.hipS + leftZ * targets.hipLat;
  const stanceLat = stanceChain.sideSign * halfStanceW;
  const stanceX = originWorldXZ[0] + dirX * targets.stance.s + leftX * stanceLat;
  const stanceZ = originWorldXZ[1] + dirZ * targets.stance.s + leftZ * stanceLat;
  const horizToStance = Math.hypot(
    desiredHipX + upperOffsetX - stanceX,
    desiredHipZ + upperOffsetZ - stanceZ
  );
  const safeWalkReach = stanceIkLen * 0.965;
  const maxGeomUpperY =
    targets.stance.y +
    Math.sqrt(Math.max(0.025, safeWalkReach * safeWalkReach - horizToStance * horizToStance)) *
      0.985;
  const desiredHipY = Math.min(groundY + targets.hipHeightAboveGround, maxGeomUpperY - upperOffsetY);

  _wfTargetHipWorld.set(
    THREE.MathUtils.lerp(_wfHipPos.x, desiredHipX, w),
    THREE.MathUtils.lerp(_wfHipPos.y, desiredHipY, w),
    THREE.MathUtils.lerp(_wfHipPos.z, desiredHipZ, w)
  );
  if (hipsNode.parent) {
    hipsNode.parent.updateMatrixWorld(true);
    if (Math.abs(hipsNode.parent.matrixWorld.determinant()) > 1e-8) {
      _wfParentMatInv.copy(hipsNode.parent.matrixWorld).invert();
      _wfTargetHipWorld.applyMatrix4(_wfParentMatInv);
      if (
        Number.isFinite(_wfTargetHipWorld.x) &&
        Number.isFinite(_wfTargetHipWorld.y) &&
        Number.isFinite(_wfTargetHipWorld.z)
      ) {
        hipsNode.position.copy(_wfTargetHipWorld);
      }
    }
  } else {
    hipsNode.position.copy(_wfTargetHipWorld);
  }
  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldQuaternion(_wfCharWorldQuat);

  // 2) Solve stance leg locked strictly to world footprint + 100% flat sole orientation
  if (stanceUpper && stanceFootNode) {
    _wfFootTarget.set(stanceX, targets.stance.y, stanceZ);
    stanceUpper.getWorldPosition(_wfUpperPos);
    const dx = _wfFootTarget.x - _wfUpperPos.x;
    const dy = _wfFootTarget.y - _wfUpperPos.y;
    const dz = _wfFootTarget.z - _wfUpperPos.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxReach = stanceIkLen * 0.985;
    if (dist > maxReach && dist > 1e-4) {
      const s = maxReach / dist;
      _wfFootTarget.set(
        _wfUpperPos.x + dx * s,
        Math.max(groundY + Math.min(leftAnkleRestY, rightAnkleRestY) * 0.7, _wfUpperPos.y + dy * s),
        _wfUpperPos.z + dz * s
      );
    }
    const stanceRestQuat =
      targets.stanceFoot === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;
    solveLiveTwoBoneLimbIK(resolver, stanceChain, _wfFootTarget, {
      intent: 'neutral',
      weight: w,
      anklePitchDeg: stanceRestQuat ? 0 : targets.stance.anklePitchDeg,
    });
    if (stanceRestQuat) {
      applyFlatFootWorldOrientation(
        stanceFootNode,
        _wfCharWorldQuat,
        stanceRestQuat,
        targets.stance.anklePitchDeg,
        w
      );
    }
  }

  // 3) Solve swing leg smoothly along clearance arc toward the next world footprint
  if (swingUpper && swingFootNode) {
    const swingLat = swingChain.sideSign * halfStanceW;
    _wfSwingTarget.set(
      originWorldXZ[0] + dirX * targets.swing.s + leftX * swingLat,
      targets.swing.y,
      originWorldXZ[1] + dirZ * targets.swing.s + leftZ * swingLat
    );
    swingUpper.getWorldPosition(_wfUpperPos);
    const sdx = _wfSwingTarget.x - _wfUpperPos.x;
    const sdy = _wfSwingTarget.y - _wfUpperPos.y;
    const sdz = _wfSwingTarget.z - _wfUpperPos.z;
    const sdist = Math.hypot(sdx, sdy, sdz);
    const maxSwingReach = swingIkLen * 0.975;
    if (sdist > maxSwingReach && sdist > 1e-4) {
      const s = maxSwingReach / sdist;
      _wfSwingTarget.set(
        _wfUpperPos.x + sdx * s,
        _wfUpperPos.y + sdy * s,
        _wfUpperPos.z + sdz * s
      );
    }
    const swingRestQuat =
      targets.swingFoot === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;
    solveLiveTwoBoneLimbIK(resolver, swingChain, _wfSwingTarget, {
      intent: 'neutral',
      weight: w,
      poleCharOverride: [swingChain.sideSign * 0.06, 0.25, 0.96],
      anklePitchDeg: swingRestQuat ? 0 : targets.swing.anklePitchDeg,
    });
    if (swingRestQuat) {
      applyFlatFootWorldOrientation(
        swingFootNode,
        _wfCharWorldQuat,
        swingRestQuat,
        targets.swing.anklePitchDeg,
        w
      );
    }
  }

  return targets;
}

export interface PathWalkSample {
  xz: [number, number];
  yawRad: number;
  groundY: number;
}

export interface PathWalkFootWorldTarget {
  worldPos: [number, number, number];
  anklePitchDeg: number;
  weight: number;
}

export interface PathWalkFootLockTargets {
  stepIndex: number;
  stepProgress: number;
  stanceFoot: 'leftFoot' | 'rightFoot';
  swingFoot: 'leftFoot' | 'rightFoot';
  stance: PathWalkFootWorldTarget;
  swing: PathWalkFootWorldTarget;
  hipWorldPos: [number, number, number];
}

/**
 * Pure, scrub-safe world-space foot-lock solver for ANY keyframed walk path (straight or curved,
 * Action Chain or manual keyframes). Locks the planted stance foot to a constant discrete world XZ
 * footprint for the entire duration of each step until the opposite foot lands and takes over stance.
 */
export function evaluatePathWalkFootLockTargets(params: {
  elapsedSec: number;
  clipTotalSec: number;
  stepDurationSec: number;
  legLengthMeters: number;
  leftAnkleRestY: number;
  rightAnkleRestY: number;
  halfStanceW: number;
  reverse?: boolean;
  swayScale?: number;
  kneeLiftScale?: number;
  forefootLengthMeters?: number;
  blendWeight?: number;
  /** Optional starting stance parity (0 = left starts planted, 1 = right starts planted) */
  stepParityOffset?: 0 | 1;
  /** Optional world position [x,y,z] of the foot already planted at t=0 (seamless exit from Step Over) */
  initialStanceFootWorldPos?: [number, number, number];
  /** Optional world position [x,y,z] of the rear foot lifting off at t=0 (seamless exit from Step Over) */
  initialSwingFootWorldPos?: [number, number, number];
  samplePathAtElapsedSec: (tSec: number) => PathWalkSample;
}): PathWalkFootLockTargets {
  const {
    elapsedSec,
    clipTotalSec,
    stepDurationSec,
    legLengthMeters,
    leftAnkleRestY,
    rightAnkleRestY,
    halfStanceW,
    reverse = false,
    swayScale = 0.65,
    kneeLiftScale = 1.0,
    forefootLengthMeters,
    blendWeight = 1,
    stepParityOffset = 0,
    initialStanceFootWorldPos,
    initialSwingFootWorldPos,
    samplePathAtElapsedSec,
  } = params;

  const effLeg = THREE.MathUtils.clamp(legLengthMeters, 0.24, 1.85);
  const safeClipTotal = Math.max(0.05, clipTotalSec);
  const safeStepDur = Math.max(0.18, stepDurationSec);
  const clampedElapsed = THREE.MathUtils.clamp(elapsedSec, 0, safeClipTotal);
  const forefootLen = THREE.MathUtils.clamp(forefootLengthMeters ?? effLeg * 0.14, 0.04, 0.18);

  // Mid-stance centered step index:
  //   k = 0 spans u ∈ [0.0, 0.5)  (first half-step from standing rest or previous step-over landing)
  //   k = 1 spans u ∈ [0.5, 1.5)  (stance planted at t = 1*stepDur; hip passes directly over at u = 1.0)
  //   k = N spans u ∈ [N-0.5, N]  (final stance planted right at t = N*stepDur = clipTotalSec)
  const u = clampedElapsed / safeStepDur;
  const uShifted = u + 0.5;
  const k = Math.floor(uShifted);
  const p = uShifted - k; // 0..1 inside step k (for k=0, p starts at 0.5)

  const parity = (k + stepParityOffset) % 2;
  const isLeftStance = parity === 0;
  const stanceFoot: 'leftFoot' | 'rightFoot' = isLeftStance ? 'leftFoot' : 'rightFoot';
  const swingFoot: 'leftFoot' | 'rightFoot' = isLeftStance ? 'rightFoot' : 'leftFoot';
  const stanceSideSign = isLeftStance ? 1 : -1;
  const swingSideSign = -stanceSideSign;
  const stanceAnkleY = isLeftStance ? leftAnkleRestY : rightAnkleRestY;
  const swingAnkleY = isLeftStance ? rightAnkleRestY : leftAnkleRestY;

  const sampleFootprint = (
    idx: number,
    sideSign: number
  ): { x: number; z: number; groundY: number; yawRad: number } => {
    const tFoot = THREE.MathUtils.clamp(idx * safeStepDur, 0, safeClipTotal);
    const pt = samplePathAtElapsedSec(tFoot);
    const leftX = Math.cos(pt.yawRad);
    const leftZ = -Math.sin(pt.yawRad);
    return {
      x: pt.xz[0] + leftX * sideSign * halfStanceW,
      z: pt.xz[1] + leftZ * sideSign * halfStanceW,
      groundY: pt.groundY,
      yawRad: pt.yawRad,
    };
  };

  // Planted stance footprint is 100% CONSTANT in world space for the entire step k
  const defaultStanceFp = sampleFootprint(k, stanceSideSign);
  const stanceFp =
    k === 0 && initialStanceFootWorldPos
      ? {
          x: initialStanceFootWorldPos[0],
          z: initialStanceFootWorldPos[2],
          groundY: initialStanceFootWorldPos[1] - stanceAnkleY,
          yawRad: defaultStanceFp.yawRad,
        }
      : defaultStanceFp;
  const defaultSwingFromFp =
    k === 0 ? sampleFootprint(0, swingSideSign) : sampleFootprint(k - 1, swingSideSign);
  const swingFromFp =
    k === 0 && initialSwingFootWorldPos
      ? {
          x: initialSwingFootWorldPos[0],
          z: initialSwingFootWorldPos[2],
          groundY: initialSwingFootWorldPos[1] - swingAnkleY,
          yawRad: defaultSwingFromFp.yawRad,
        }
      : k === 1 && initialStanceFootWorldPos
      ? {
          x: initialStanceFootWorldPos[0],
          z: initialStanceFootWorldPos[2],
          groundY: initialStanceFootWorldPos[1] - swingAnkleY,
          yawRad: defaultSwingFromFp.yawRad,
        }
      : defaultSwingFromFp;
  const swingToFp = sampleFootprint(k + 1, swingSideSign);

  // Smooth swing phase (for k=0, map p ∈ [0.5, 1.0] -> swingP ∈ [0, 1] so t=0 starts seamlessly at rest)
  const swingP = k === 0 ? THREE.MathUtils.clamp((p - 0.5) * 2, 0, 1) : p;
  const swingEasedP = swingP * swingP * (3 - 2 * swingP);
  const swingX = swingFromFp.x + (swingToFp.x - swingFromFp.x) * swingEasedP;
  const swingZ = swingFromFp.z + (swingToFp.z - swingFromFp.z) * swingEasedP;
  const swingGroundY = swingFromFp.groundY + (swingToFp.groundY - swingFromFp.groundY) * swingEasedP;

  // Stance foot roll: heel-strike -> flat sole -> toe-off
  const flatStart = 0.14;
  const flatEnd = 0.80;
  let stancePitchDeg = 0;
  if (!reverse) {
    if (p < flatStart) {
      if (k === 0) {
        stancePitchDeg = 0;
      } else {
        const t = p / flatStart;
        stancePitchDeg = THREE.MathUtils.lerp(-11, 0, t * t * (3 - 2 * t));
      }
    } else if (p <= flatEnd) {
      stancePitchDeg = 0;
    } else {
      const t = (p - flatEnd) / (1 - flatEnd);
      stancePitchDeg = THREE.MathUtils.lerp(0, 13, t * t * (3 - 2 * t));
    }
  } else {
    if (p < flatStart) {
      if (k === 0) {
        stancePitchDeg = 0;
      } else {
        const t = p / flatStart;
        stancePitchDeg = THREE.MathUtils.lerp(9, 0, t * t * (3 - 2 * t));
      }
    } else if (p <= flatEnd) {
      stancePitchDeg = 0;
    } else {
      const t = (p - flatEnd) / (1 - flatEnd);
      stancePitchDeg = THREE.MathUtils.lerp(0, -8, t * t * (3 - 2 * t));
    }
  }

  const stancePitchRad = THREE.MathUtils.degToRad(Math.max(0, stancePitchDeg));
  const stanceHeelLiftY = forefootLen * Math.sin(stancePitchRad);
  const stanceY = stanceFp.groundY + stanceAnkleY + stanceHeelLiftY;

  // Swing foot ground clearance arc (zero lift if swingFrom === swingTo at clip end)
  const swingHorizTravel = Math.hypot(swingToFp.x - swingFromFp.x, swingToFp.z - swingFromFp.z);
  const swingLiftGain = THREE.MathUtils.clamp(swingHorizTravel / Math.max(0.18, effLeg * 0.45), 0.15, 1.0);
  const swingClearPeak =
    THREE.MathUtils.clamp(
      effLeg * 0.14 * THREE.MathUtils.clamp(kneeLiftScale, 0.5, 1.7),
      0.045,
      effLeg * 0.34
    ) * swingLiftGain;
  const swingLiftEnv = Math.pow(Math.max(0, Math.sin(Math.PI * swingP)), 0.88);
  const swingY = swingGroundY + swingAnkleY + swingClearPeak * swingLiftEnv;

  let swingPitchDeg = 0;
  if (!reverse) {
    const startPitch = k === 0 ? 0 : 13;
    if (swingP < 0.45) {
      const t = swingP / 0.45;
      swingPitchDeg = THREE.MathUtils.lerp(startPitch, -4, t * t * (3 - 2 * t));
    } else {
      const t = (swingP - 0.45) / 0.55;
      swingPitchDeg = THREE.MathUtils.lerp(-4, -11, t * t * (3 - 2 * t));
    }
  } else {
    const startPitch = k === 0 ? 0 : -8;
    if (swingP < 0.45) {
      const t = swingP / 0.45;
      swingPitchDeg = THREE.MathUtils.lerp(startPitch, 2, t * t * (3 - 2 * t));
    } else {
      const t = (swingP - 0.45) / 0.55;
      swingPitchDeg = THREE.MathUtils.lerp(2, 9, t * t * (3 - 2 * t));
    }
  }

  // Live pelvis position along the keyframed path + lateral weight shift + Pythagorean reach safety
  const curPt = samplePathAtElapsedSec(clampedElapsed);
  const curLeftX = Math.cos(curPt.yawRad);
  const curLeftZ = -Math.sin(curPt.yawRad);
  const maxHipShift = THREE.MathUtils.clamp(
    0.036 * (effLeg / 0.78) * THREE.MathUtils.clamp(0.45 + swayScale * 0.55, 0.35, 1.35),
    0.015,
    0.068
  );
  const hipLat = stanceSideSign * maxHipShift * Math.sin(Math.PI * p);
  let hipX = curPt.xz[0] + curLeftX * hipLat;
  let hipZ = curPt.xz[1] + curLeftZ * hipLat;

  // Keep pelvis inside geometric reach of the planted stance foot so the foot NEVER slips
  const safeReach = effLeg * 0.955;
  const minHipAboveAnkle = effLeg * 0.73;
  const maxAthleticHoriz = Math.sqrt(
    Math.max(0.04, safeReach * safeReach - minHipAboveAnkle * minHipAboveAnkle)
  );
  const hdx = hipX - stanceFp.x;
  const hdz = hipZ - stanceFp.z;
  const horizToStance = Math.hypot(hdx, hdz);
  if (horizToStance > maxAthleticHoriz * 0.94 && horizToStance > 1e-4) {
    const clampScale = (maxAthleticHoriz * 0.94) / horizToStance;
    hipX = stanceFp.x + hdx * clampScale;
    hipZ = stanceFp.z + hdz * clampScale;
  }

  const finalHoriz = Math.hypot(hipX - stanceFp.x, hipZ - stanceFp.z);
  const maxGeomH = Math.sqrt(Math.max(0.04, safeReach * safeReach - finalHoriz * finalHoriz));
  const standHipAboveAnkle = effLeg * 0.935;
  const contactDip = effLeg * 0.042 * (1 - Math.sin(Math.PI * p));
  const desiredHipAboveAnkle = Math.min(maxGeomH * 0.985, standHipAboveAnkle - contactDip);
  const hipY = stanceFp.groundY + stanceAnkleY + desiredHipAboveAnkle;

  const w = THREE.MathUtils.clamp(blendWeight, 0, 1);

  return {
    stepIndex: k,
    stepProgress: p,
    stanceFoot,
    swingFoot,
    stance: {
      worldPos: [stanceFp.x, stanceY, stanceFp.z],
      anklePitchDeg: stancePitchDeg,
      weight: w,
    },
    swing: {
      worldPos: [swingX, swingY, swingZ],
      anklePitchDeg: swingPitchDeg,
      weight: w,
    },
    hipWorldPos: [hipX, hipY, hipZ],
  };
}

/**
 * Scrub-safe runtime grounded walk foot-locking pass for keyframed / curved Action Chain walks.
 * Locks the planted stance foot to its exact discrete world XZ footprint for the entire step
 * with dead-flat sole alignment until the opposite foot lands and takes over stance.
 */
export function applyPathWalkFootLock(options: {
  resolver: BoneResolver;
  elapsedSec: number;
  clipTotalSec: number;
  stepDurationSec: number;
  legLengthMeters: number;
  reverse?: boolean;
  swayScale?: number;
  kneeLiftScale?: number;
  blendWeight?: number;
  stepParityOffset?: 0 | 1;
  initialStanceFootWorldPos?: [number, number, number];
  initialSwingFootWorldPos?: [number, number, number];
  samplePathAtElapsedSec: (tSec: number) => PathWalkSample;
  footRestMetrics?: {
    leftAnkleRestY: number | null;
    rightAnkleRestY: number | null;
    leftFootRestCharQuat: THREE.Quaternion | null;
    rightFootRestCharQuat: THREE.Quaternion | null;
  } | null;
}): PathWalkFootLockTargets | null {
  const {
    resolver,
    elapsedSec,
    clipTotalSec,
    stepDurationSec,
    legLengthMeters,
    reverse = false,
    swayScale = 0.65,
    kneeLiftScale = 1.0,
    blendWeight = 1,
    stepParityOffset = 0,
    initialStanceFootWorldPos,
    initialSwingFootWorldPos,
    samplePathAtElapsedSec,
    footRestMetrics,
  } = options;

  const w = THREE.MathUtils.clamp(blendWeight, 0, 1);
  if (w <= 0.01) return null;

  const hipsNode = resolver.resolveBone('hips') ?? resolver.resolveBone('spine');
  if (!hipsNode) return null;

  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldScale(_wfRootScale);
  const scaleY =
    Number.isFinite(_wfRootScale.y) && Math.abs(_wfRootScale.y) > 1e-4
      ? Math.abs(_wfRootScale.y)
      : 1;

  const effLeg = THREE.MathUtils.clamp(legLengthMeters * scaleY, 0.24, 1.85);
  const fallbackAnkleY = THREE.MathUtils.clamp(effLeg * 0.10, 0.03, 0.13);
  const leftAnkleRestY =
    typeof footRestMetrics?.leftAnkleRestY === 'number'
      ? footRestMetrics.leftAnkleRestY * scaleY
      : fallbackAnkleY;
  const rightAnkleRestY =
    typeof footRestMetrics?.rightAnkleRestY === 'number'
      ? footRestMetrics.rightAnkleRestY * scaleY
      : fallbackAnkleY;

  const lUpper = resolver.resolveBone('leftUpperLeg');
  const rUpper = resolver.resolveBone('rightUpperLeg');
  let halfStanceW = THREE.MathUtils.clamp(effLeg * 0.13, 0.06, 0.16);
  if (lUpper && rUpper) {
    lUpper.getWorldPosition(_wfUpperPos);
    rUpper.getWorldPosition(_wfFootTarget);
    const measuredSpan = Math.hypot(
      _wfUpperPos.x - _wfFootTarget.x,
      _wfUpperPos.z - _wfFootTarget.z
    );
    if (measuredSpan > 0.06 && measuredSpan < effLeg * 0.8) {
      halfStanceW = THREE.MathUtils.clamp(measuredSpan * 0.52, 0.055, 0.22);
    }
  }

  const leftIkLen = measureWorldLimbChainLength(
    resolver,
    FULL_BODY_LIMB_CHAINS.leftFoot,
    Math.max(0.2, effLeg - leftAnkleRestY)
  );
  const rightIkLen = measureWorldLimbChainLength(
    resolver,
    FULL_BODY_LIMB_CHAINS.rightFoot,
    Math.max(0.2, effLeg - rightAnkleRestY)
  );
  const ikLegLen = Math.min(leftIkLen, rightIkLen);

  const targets = evaluatePathWalkFootLockTargets({
    elapsedSec,
    clipTotalSec,
    stepDurationSec,
    legLengthMeters: ikLegLen,
    leftAnkleRestY,
    rightAnkleRestY,
    halfStanceW,
    reverse,
    swayScale,
    kneeLiftScale,
    blendWeight: w,
    stepParityOffset,
    initialStanceFootWorldPos,
    initialSwingFootWorldPos,
    samplePathAtElapsedSec,
  });

  const stanceChain = FULL_BODY_LIMB_CHAINS[targets.stanceFoot];
  const swingChain = FULL_BODY_LIMB_CHAINS[targets.swingFoot];
  const stanceUpper = resolver.resolveBone(stanceChain.upperRole);
  const stanceFootNode = resolver.resolveBone(stanceChain.endRole);
  const swingUpper = resolver.resolveBone(swingChain.upperRole);
  const swingFootNode = resolver.resolveBone(swingChain.endRole);
  const stanceIkLen = targets.stanceFoot === 'leftFoot' ? leftIkLen : rightIkLen;
  const swingIkLen = targets.swingFoot === 'leftFoot' ? leftIkLen : rightIkLen;

  // 1) Shift pelvis smoothly over planted stance foot with exact bone-chain vertical arc
  hipsNode.getWorldPosition(_wfHipPos);
  let upperOffsetY = 0;
  if (stanceUpper) {
    stanceUpper.getWorldPosition(_wfUpperPos);
    upperOffsetY = THREE.MathUtils.clamp(
      _wfUpperPos.y - _wfHipPos.y,
      -stanceIkLen * 0.25,
      stanceIkLen * 0.15
    );
  }
  const desiredHipY = targets.hipWorldPos[1] - upperOffsetY;
  _wfTargetHipWorld.set(
    THREE.MathUtils.lerp(_wfHipPos.x, targets.hipWorldPos[0], w),
    THREE.MathUtils.lerp(_wfHipPos.y, desiredHipY, w),
    THREE.MathUtils.lerp(_wfHipPos.z, targets.hipWorldPos[2], w)
  );
  if (hipsNode.parent) {
    hipsNode.parent.updateMatrixWorld(true);
    if (Math.abs(hipsNode.parent.matrixWorld.determinant()) > 1e-8) {
      _wfParentMatInv.copy(hipsNode.parent.matrixWorld).invert();
      _wfTargetHipWorld.applyMatrix4(_wfParentMatInv);
      if (
        Number.isFinite(_wfTargetHipWorld.x) &&
        Number.isFinite(_wfTargetHipWorld.y) &&
        Number.isFinite(_wfTargetHipWorld.z)
      ) {
        hipsNode.position.copy(_wfTargetHipWorld);
      }
    }
  } else {
    hipsNode.position.copy(_wfTargetHipWorld);
  }
  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldQuaternion(_wfCharWorldQuat);

  // 2) Lock planted stance foot to exact world footprint + dead-flat sole
  if (stanceUpper && stanceFootNode) {
    _wfFootTarget.set(
      targets.stance.worldPos[0],
      targets.stance.worldPos[1],
      targets.stance.worldPos[2]
    );
    stanceUpper.getWorldPosition(_wfUpperPos);
    const dx = _wfFootTarget.x - _wfUpperPos.x;
    const dy = _wfFootTarget.y - _wfUpperPos.y;
    const dz = _wfFootTarget.z - _wfUpperPos.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxReach = stanceIkLen * 0.985;
    if (dist > maxReach && dist > 1e-4) {
      const s = maxReach / dist;
      _wfFootTarget.set(
        _wfUpperPos.x + dx * s,
        Math.max(targets.stance.worldPos[1] - 0.04, _wfUpperPos.y + dy * s),
        _wfUpperPos.z + dz * s
      );
    }
    const stanceRestQuat =
      targets.stanceFoot === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;
    solveLiveTwoBoneLimbIK(resolver, stanceChain, _wfFootTarget, {
      intent: 'neutral',
      weight: w,
      anklePitchDeg: stanceRestQuat ? 0 : targets.stance.anklePitchDeg,
    });
    if (stanceRestQuat) {
      applyFlatFootWorldOrientation(
        stanceFootNode,
        _wfCharWorldQuat,
        stanceRestQuat,
        targets.stance.anklePitchDeg,
        w
      );
    }
  }

  // 3) Arc swing foot cleanly toward the next discrete world footprint
  if (swingUpper && swingFootNode) {
    _wfSwingTarget.set(
      targets.swing.worldPos[0],
      targets.swing.worldPos[1],
      targets.swing.worldPos[2]
    );
    swingUpper.getWorldPosition(_wfUpperPos);
    const sdx = _wfSwingTarget.x - _wfUpperPos.x;
    const sdy = _wfSwingTarget.y - _wfUpperPos.y;
    const sdz = _wfSwingTarget.z - _wfUpperPos.z;
    const sdist = Math.hypot(sdx, sdy, sdz);
    const maxSwingReach = swingIkLen * 0.975;
    if (sdist > maxSwingReach && sdist > 1e-4) {
      const s = maxSwingReach / sdist;
      _wfSwingTarget.set(
        _wfUpperPos.x + sdx * s,
        _wfUpperPos.y + sdy * s,
        _wfUpperPos.z + sdz * s
      );
    }
    const swingRestQuat =
      targets.swingFoot === 'leftFoot'
        ? footRestMetrics?.leftFootRestCharQuat
        : footRestMetrics?.rightFootRestCharQuat;
    solveLiveTwoBoneLimbIK(resolver, swingChain, _wfSwingTarget, {
      intent: 'neutral',
      weight: w,
      poleCharOverride: [swingChain.sideSign * 0.06, 0.25, 0.96],
      anklePitchDeg: swingRestQuat ? 0 : targets.swing.anklePitchDeg,
    });
    if (swingRestQuat) {
      applyFlatFootWorldOrientation(
        swingFootNode,
        _wfCharWorldQuat,
        swingRestQuat,
        targets.swing.anklePitchDeg,
        w
      );
    }
  }

  return targets;
}

const _pkCharQuat = new THREE.Quaternion();
const _pkLocalFoot = new THREE.Vector3();
const _pkFootTarget = new THREE.Vector3();
const _pkHandTarget = new THREE.Vector3();
const _pkShoulderPos = new THREE.Vector3();
const _pkHandPos = new THREE.Vector3();
const _pkHipsWorld = new THREE.Vector3();
const _pkHipsParentInv = new THREE.Matrix4();

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates deterministic, scrub-safe IK blend weights across a Pick Up span (progressU in 0..1):
 * - `handWeight`: ramps 0->1 descending to prop, holds 1.0 across grasp closure, ramps 1->0 while standing up.
 * - `footWeight`: locks both feet firmly flat on the ground through the entire squat & stand-up.
 */
export function evaluatePickUpReachWeights(
  progressU: number,
  grabU = 0.48
): { handWeight: number; footWeight: number } {
  const u = THREE.MathUtils.clamp(progressU, 0, 1);
  const g = THREE.MathUtils.clamp(grabU, 0.25, 0.7);
  const reachFullStart = Math.max(0.24, g - 0.12);
  const reachHoldEnd = Math.min(0.68, g + 0.06);
  const reachFadeEnd = Math.min(0.86, g + 0.30);

  const handIn = smoothstep01(0.10, reachFullStart, u);
  const handOut = 1 - smoothstep01(reachHoldEnd, reachFadeEnd, u);
  const handWeight = THREE.MathUtils.clamp(Math.min(handIn, handOut), 0, 1);

  const footIn = smoothstep01(0.02, 0.12, u);
  const footOut = 1 - smoothstep01(0.88, 0.98, u);
  const footWeight = THREE.MathUtils.clamp(Math.min(footIn, footOut), 0, 1);

  return { handWeight, footWeight };
}

/**
 * Live 2-bone Pick Up Reach + Grounded Squat Foot-Lock IK:
 * 1) Keeps both feet planted cleanly at exact stance XZ on `groundY` throughout the squat & stand-up.
 * 2) Adaptively deepens the hips slightly if a tall rig reaches for a very low ground rock.
 * 3) Solves live 2-bone arm IK (with auto-clavicle) so the palm physically touches `targetWorldPos`
 *    at `grabU` with zero gap and zero floating rock.
 */
export function applyPickUpReachIK(options: {
  resolver: BoneResolver;
  handSide: 'left' | 'right';
  targetWorldPos: [number, number, number];
  progressU: number;
  grabU?: number;
  groundY: number;
  keepFeetPlanted?: boolean;
  autoClavicle?: boolean;
  footRestMetrics?: {
    leftAnkleRestY?: number | null;
    rightAnkleRestY?: number | null;
    leftFootRestCharQuat?: THREE.Quaternion | null;
    rightFootRestCharQuat?: THREE.Quaternion | null;
  } | null;
}): { handWeight: number; footWeight: number; handErrorMeters: number } {
  const {
    resolver,
    handSide,
    targetWorldPos,
    progressU,
    grabU = 0.48,
    groundY,
    keepFeetPlanted = true,
    autoClavicle = true,
    footRestMetrics,
  } = options;

  const { handWeight, footWeight } = evaluatePickUpReachWeights(progressU, grabU);
  if (handWeight < 0.005 && (!keepFeetPlanted || footWeight < 0.005)) {
    return { handWeight, footWeight, handErrorMeters: 0 };
  }

  resolver.charRoot.updateMatrixWorld(true);
  resolver.charRoot.getWorldQuaternion(_pkCharQuat);
  const charRootPos = resolver.charRoot.position;
  const rootScaleY = Math.max(0.25, resolver.charRoot.scale.y || 1);

  const handPinId: StoryLimbPinId = handSide === 'left' ? 'leftHand' : 'rightHand';
  const handChain = FULL_BODY_LIMB_CHAINS[handPinId];
  _pkHandTarget.set(targetWorldPos[0], targetWorldPos[1], targetWorldPos[2]);

  // 1) Adaptive full-body squat & torso-hinge assist:
  //    When a low ground rock is beyond standing arm reach, naturally hinge the spine forward
  //    and lower/shift the pelvis over the front foot so the shoulder enters comfortable arm reach
  //    on ANY character height or rock size!
  if (handWeight > 0.01) {
    const upperArm = resolver.resolveBone(handChain.upperRole);
    const hipsNode = resolver.resolveBone('hips');
    const spineNode = resolver.resolveBone('spine');
    if (upperArm && hipsNode && hipsNode.parent) {
      const armLen = measureWorldLimbChainLength(resolver, handChain, 0.56 * rootScaleY);
      const comfortableReach = Math.max(0.25, armLen * 0.92);

      // Step 1a: Natural forward torso hinge (lowers shoulder AND brings it forward over the rock)
      upperArm.getWorldPosition(_pkShoulderPos);
      let distToTarget = _pkShoulderPos.distanceTo(_pkHandTarget);
      if (distToTarget > comfortableReach && spineNode) {
        const excess = distToTarget - comfortableReach;
        const extraPitchDeg = THREE.MathUtils.clamp(excess * 78, 0, 34) * handWeight;
        if (resolver.applyAdditiveCharAngles) {
          resolver.applyAdditiveCharAngles('spine', [extraPitchDeg * 0.6, 0, 0]);
          resolver.applyAdditiveCharAngles('chest', [extraPitchDeg * 0.4, 0, 0]);
        } else {
          spineNode.rotation.x += THREE.MathUtils.degToRad(extraPitchDeg);
        }
        resolver.charRoot.updateMatrixWorld(true);
        upperArm.getWorldPosition(_pkShoulderPos);
        distToTarget = _pkShoulderPos.distanceTo(_pkHandTarget);
      }

      // Step 1b: Adaptive pelvis squat drop + slight forward shift toward the rock
      if (distToTarget > comfortableReach) {
        const deficit = distToTarget - comfortableReach;
        const dyNeeded = Math.max(0, _pkShoulderPos.y - _pkHandTarget.y - comfortableReach * 0.72);
        const dropWorld = Math.min(0.28 * rootScaleY, Math.max(deficit * 0.85, dyNeeded)) * handWeight;

        const hDx = _pkHandTarget.x - _pkShoulderPos.x;
        const hDz = _pkHandTarget.z - _pkShoulderPos.z;
        const hDist = Math.hypot(hDx, hDz);
        const fwdShift =
          hDist > 0.04 ? Math.min(0.14 * rootScaleY, deficit * 0.45, hDist * 0.45) * handWeight : 0;

        if (dropWorld > 0.002 || fwdShift > 0.002) {
          hipsNode.getWorldPosition(_pkHipsWorld);
          _pkHipsWorld.y = Math.max(groundY + 0.30 * rootScaleY, _pkHipsWorld.y - dropWorld);
          if (fwdShift > 0.002 && hDist > 0.04) {
            _pkHipsWorld.x += (hDx / hDist) * fwdShift;
            _pkHipsWorld.z += (hDz / hDist) * fwdShift;
          }
          hipsNode.parent.updateMatrixWorld(true);
          _pkHipsParentInv.copy(hipsNode.parent.matrixWorld).invert();
          hipsNode.position.copy(_pkHipsWorld).applyMatrix4(_pkHipsParentInv);
          resolver.charRoot.updateMatrixWorld(true);
        }
      }
    }
  }

  // 2) Plant both feet cleanly flat on the ground at natural stance XZ (lead foot slightly forward)
  if (keepFeetPlanted && footWeight > 0.01) {
    const leftAnkleH =
      typeof footRestMetrics?.leftAnkleRestY === 'number'
        ? footRestMetrics.leftAnkleRestY * rootScaleY
        : 0.06 * rootScaleY;
    const rightAnkleH =
      typeof footRestMetrics?.rightAnkleRestY === 'number'
        ? footRestMetrics.rightAnkleRestY * rootScaleY
        : 0.06 * rootScaleY;
    const stanceHalfWidth = 0.115 * rootScaleY;
    const leadZ = 0.045 * rootScaleY;
    const trailZ = -0.045 * rootScaleY;

    // In Three.js character space (+Z forward, +Y up), +X is character LEFT and -X is character RIGHT
    const footSpecs: Array<{
      pinId: 'leftFoot' | 'rightFoot';
      localX: number;
      localZ: number;
      ankleH: number;
      restQuat?: THREE.Quaternion | null;
    }> = [
      {
        pinId: 'leftFoot',
        localX: stanceHalfWidth,
        localZ: handSide === 'left' ? leadZ : trailZ,
        ankleH: leftAnkleH,
        restQuat: footRestMetrics?.leftFootRestCharQuat,
      },
      {
        pinId: 'rightFoot',
        localX: -stanceHalfWidth,
        localZ: handSide === 'right' ? leadZ : trailZ,
        ankleH: rightAnkleH,
        restQuat: footRestMetrics?.rightFootRestCharQuat,
      },
    ];

    for (const fs of footSpecs) {
      const chain = FULL_BODY_LIMB_CHAINS[fs.pinId];
      const footNode = resolver.resolveBone(chain.endRole);
      if (!footNode) continue;
      _pkLocalFoot.set(fs.localX, 0, fs.localZ).applyQuaternion(_pkCharQuat);
      _pkFootTarget.set(
        charRootPos.x + _pkLocalFoot.x,
        groundY + fs.ankleH,
        charRootPos.z + _pkLocalFoot.z
      );
      solveLiveTwoBoneLimbIK(resolver, chain, _pkFootTarget, {
        intent: 'neutral',
        weight: footWeight,
        poleCharOverride: [chain.sideSign * 0.14, 0.22, 0.96],
      });
      if (fs.restQuat) {
        applyFlatFootWorldOrientation(footNode, _pkCharQuat, fs.restQuat, 0, footWeight);
      }
    }
  }

  // 3) Live 2-bone Hand-to-Prop Reach IK (pulls palm physically onto the rock's exact world XYZ!)
  let handErrorMeters = 0;
  if (handWeight > 0.01) {
    solveLiveTwoBoneLimbIK(resolver, handChain, _pkHandTarget, {
      autoClavicle,
      intent: 'neutral',
      weight: handWeight,
    });
    const endHand = resolver.resolveBone(handChain.endRole);
    if (endHand) {
      resolver.charRoot.updateMatrixWorld(true);
      endHand.getWorldPosition(_pkHandPos);
      handErrorMeters = _pkHandPos.distanceTo(_pkHandTarget);
    }
  }

  return { handWeight, footWeight, handErrorMeters };
}


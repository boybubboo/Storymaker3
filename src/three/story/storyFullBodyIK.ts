import * as THREE from 'three';
import type { RigBoneRole } from '../../types/maker';
import type {
  StoryLimbPinId,
  StoryPoseAssistSettings,
  StoryPoseIntentId,
  StoryPuppetJointPose,
  StoryPuppetPartId,
} from '../../types/story';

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

  // Build anatomical pole vector + intent bias + user pole twist
  _pole.set(chain.poleChar[0], chain.poleChar[1], chain.poleChar[2]);
  if (!chain.isArm) {
    if (options?.intent === 'action') {
      _pole.x += chain.sideSign * 0.32;
    } else if (options?.intent === 'seated') {
      _pole.x *= 0.35;
      _pole.z = 1.0;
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

  // Keep pinned foot sole gently level with floor so ankles don't tip awkwardly during squats
  if (!chain.isArm) {
    const footNode = eNode;
    footNode.updateMatrixWorld(true);
    // Subtle counter-pitch based on shin forward inclination
    const shinForwardTilt = Math.asin(THREE.MathUtils.clamp(-_dirB.z, -0.85, 0.85));
    const ankleCompRad = -shinForwardTilt * 0.55 * weight;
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
  } = options;
  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};

  // 1) Auto-clavicle shoulder lift + subtle chest follow when dragging either hand high
  if (autoClavicle && (draggedPart === 'leftHand' || draggedPart === 'rightHand')) {
    const isLeft = draggedPart === 'leftHand';
    const lift = THREE.MathUtils.clamp((handLiftY - 0.05) / 0.45, 0, 1);
    const clavPart: StoryPuppetPartId = isLeft ? 'leftShoulder' : 'rightShoulder';
    const sideSign = isLeft ? 1 : -1;
    patch[clavPart] = {
      rzDeg: Number((lift * 18 * sideSign).toFixed(1)),
      rxDeg: Number((-lift * 6).toFixed(1)),
    };
    if (lift > 0.25) {
      patch.chest = {
        rzDeg: Number((-(lift - 0.25) * 7 * sideSign).toFixed(1)),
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
      patch.rightArm = { rxDeg: Number((-stride * 34 * sign).toFixed(1)) };
      patch.rightLowerArm = { rxDeg: Number((-Math.max(0, stride * sign) * 28 - 10).toFixed(1)) };
      patch.leftArm = { rxDeg: Number((stride * 34 * sign).toFixed(1)) };
      patch.leftLowerArm = { rxDeg: Number((-Math.max(0, -stride * sign) * 28 - 10).toFixed(1)) };
      // Subtle pelvic twist + opposing chest counter-rotation
      patch.hips = { ryDeg: Number((-stride * 10 * sign).toFixed(1)) };
      patch.chest = { ryDeg: Number((stride * 12 * sign).toFixed(1)) };
      patch.torso = { rxDeg: Number((Math.abs(stride) * 6).toFixed(1)) };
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
  } else if (physMode !== 'ragdoll' && keepFeetPlanted && hasHipDrop) {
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

      if (autoBalance && horizErr > 0.035 && horizErr < 0.85) {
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

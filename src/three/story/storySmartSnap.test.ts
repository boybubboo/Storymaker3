import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { RigBoneRole } from '../../types/maker';
import {
  blendHandPose,
  blendJointEulerDeg,
  buildPosturePosePatch,
  buildUpdatedAnchorOffsetsMap,
  captureCustomSmartSnapJoin,
  clampPuppetSkeletonAboveFloor,
  clearCustomJoinsForAnchor,
  computeAdaptiveArmPoleChar,
  computeAdaptiveLegPoleChar,
  computeSmartSnapCounterbalancePatch,
  evaluateLyingShoulderRoll,
  evaluateLyingSitUpContinuum,
  evaluatePostureContinuum,
  evaluateSmartSnapDrag,
  getCustomJoinKey,
  isFacialContactAnchorId,
  isPuppetPoseSeatedOrReclined,
  lookupCustomJoinWithMirrorFallback,
  mergePuppetPosePatches,
  mirrorCustomSmartSnapJoin,
  normalizeSmartSnapSettings,
  resolveContactAnchorWorld,
  resolveCustomJoinWorldTarget,
  resolveCustomJoinWristWorldTarget,
  resolveHandPalmCenterWorld,
  resolveHeadCenterWorld,
  resolveNearestPropSurfaceAnchor,
  solveExactTwoBoneCharSpaceAngles,
} from './storySmartSnap';
import {
  FULL_BODY_LIMB_CHAINS,
  computeIntentCoupledDragPatch,
  solveLiveTwoBoneLimbIK,
} from './storyFullBodyIK';
import type { ResolvedPropCollider } from './storyBodyCollision';

const makeSkeletonResolver = () => {
  const bones: Partial<Record<RigBoneRole, THREE.Vector3>> = {
    hips: new THREE.Vector3(0, 0.92, 0),
    spine: new THREE.Vector3(0, 1.14, 0),
    chest: new THREE.Vector3(0, 1.32, 0),
    head: new THREE.Vector3(0, 1.56, 0),
    leftUpperArm: new THREE.Vector3(0.2, 1.38, 0),
    rightUpperArm: new THREE.Vector3(-0.2, 1.38, 0),
    leftHand: new THREE.Vector3(0.24, 0.96, 0.14),
    rightHand: new THREE.Vector3(-0.24, 0.96, 0.14),
    leftFoot: new THREE.Vector3(0.11, 0.06, 0.04),
    rightFoot: new THREE.Vector3(-0.11, 0.06, 0.04),
  };
  return (role: RigBoneRole, out: THREE.Vector3): boolean => {
    const b = bones[role];
    if (!b) return false;
    out.copy(b);
    return true;
  };
};

const FWD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

test('resolveContactAnchorWorld positions leftCheek and backOfHead with outward normals', () => {
  const resolve = makeSkeletonResolver();
  const pos = new THREE.Vector3();
  const norm = new THREE.Vector3();

  assert.equal(resolveContactAnchorWorld('leftCheek', resolve, FWD, RIGHT, UP, 1, pos, norm), true);
  assert.ok(pos.y > 1.55 && pos.z > 0.05 && pos.x > 0.04, 'leftCheek should be forward, up, and +X');
  assert.ok(Math.abs(norm.length() - 1) < 1e-4, 'leftCheek normal should be unit length');
  assert.ok(norm.z > 0 && norm.x > 0, 'leftCheek normal should face outward forward-left');

  assert.equal(resolveContactAnchorWorld('backOfHead', resolve, FWD, RIGHT, UP, 1, pos, norm), true);
  assert.ok(pos.z < -0.05, 'backOfHead should sit behind head center');
  assert.ok(norm.z < -0.5, 'backOfHead normal should point backward');
});

test('evaluateSmartSnapDrag isolates selected cheek target and turns palm inward with clearance', () => {
  const resolve = makeSkeletonResolver();
  const cheekPos = new THREE.Vector3();
  const cheekNorm = new THREE.Vector3();
  resolveContactAnchorWorld('leftCheek', resolve, FWD, RIGHT, UP, 1, cheekPos, cheekNorm);

  // Place dragged leftHand very close to leftCheek
  const nearTarget = cheekPos.clone().add(new THREE.Vector3(0.03, 0.01, 0.02));
  const res = evaluateSmartSnapDrag({
    draggedPart: 'leftHand',
    rawTargetWorld: nearTarget,
    settings: {
      enabled: true,
      targetAnchor: 'leftCheek',
      strength: 1,
      autoCounterbalance: true,
      showTargetGuide: true,
    },
    resolveBoneWorldPos: resolve,
    charForwardWorld: FWD,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charScale: 1,
    propColliders: [],
    clamped: true,
  });

  assert.equal(res.activeAnchorId, 'leftCheek');
  assert.equal(res.magnetActive, true);
  assert.ok(res.proximity > 0.7, 'expected strong proximity when close to cheek');
  assert.ok(res.wristPatch, 'expected surface-normal wrist orientation patch');
  assert.ok(res.poleTwistBiasDeg < 0, 'expected left elbow natural outward pole twist');
  // Ensure clearance keeps palm outside cheek surface along outward normal
  const deltaFromCheek = res.snappedWorldPos.clone().sub(cheekPos);
  assert.ok(deltaFromCheek.dot(cheekNorm) > 0.01, 'palm should rest outside cheek clearance');
});

test('evaluateSmartSnapDrag prevents magnet fighting by ignoring nose when mouth is isolated', () => {
  const resolve = makeSkeletonResolver();
  const nosePos = new THREE.Vector3();
  const noseNorm = new THREE.Vector3();
  resolveContactAnchorWorld('nose', resolve, FWD, RIGHT, UP, 1, nosePos, noseNorm);

  const mouthPos = new THREE.Vector3();
  const mouthNorm = new THREE.Vector3();
  resolveContactAnchorWorld('mouth', resolve, FWD, RIGHT, UP, 1, mouthPos, mouthNorm);

  const res = evaluateSmartSnapDrag({
    draggedPart: 'rightHand',
    rawTargetWorld: nosePos.clone(),
    settings: {
      enabled: true,
      targetAnchor: 'mouth',
      strength: 1,
      autoCounterbalance: true,
    },
    resolveBoneWorldPos: resolve,
    charForwardWorld: FWD,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charScale: 1,
    propColliders: [],
    clamped: true,
  });

  assert.equal(res.activeAnchorId, 'mouth', 'isolated target should never switch to nose');
});

test('evaluateSmartSnapDrag supports clapping leftHand onto rightPalm', () => {
  const resolve = makeSkeletonResolver();
  const rPalm = new THREE.Vector3();
  const rNorm = new THREE.Vector3();
  resolveContactAnchorWorld('rightPalm', resolve, FWD, RIGHT, UP, 1, rPalm, rNorm);

  const res = evaluateSmartSnapDrag({
    draggedPart: 'leftHand',
    rawTargetWorld: rPalm.clone().add(new THREE.Vector3(0.02, 0, 0)),
    settings: {
      enabled: true,
      targetAnchor: 'rightPalm',
      strength: 1,
      autoCounterbalance: true,
    },
    resolveBoneWorldPos: resolve,
    charForwardWorld: FWD,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charScale: 1,
    propColliders: [],
    clamped: true,
  });

  assert.equal(res.activeAnchorId, 'rightPalm');
  assert.equal(res.magnetActive, true);
  assert.ok(res.wristPatch && (res.wristPatch.ryDeg ?? 0) < -20, 'left palm should turn inward to clap right palm');
});

test('resolveNearestPropSurfaceAnchor finds top face of a box collider with upward normal', () => {
  const mat = new THREE.Matrix4().makeTranslation(0, 0.4, 0.8);
  const inv = mat.clone().invert();
  const col: ResolvedPropCollider = {
    itemId: 'table_1',
    shape: 'box',
    axis: 'y',
    allowSitSurface: true,
    worldMatrix: mat,
    invWorldMatrix: inv,
    halfExtents: new THREE.Vector3(0.5, 0.4, 0.35),
    minWorldY: 0,
    maxWorldY: 0.8,
  };
  const outPos = new THREE.Vector3();
  const outNorm = new THREE.Vector3();
  const hit = resolveNearestPropSurfaceAnchor(
    new THREE.Vector3(0.1, 0.96, 0.8),
    [col],
    0.5,
    outPos,
    outNorm
  );

  assert.equal(hit, 'table_1');
  assert.ok(Math.abs(outPos.y - 0.8) < 1e-4);
  assert.ok(outNorm.y > 0.95);
});

test('computeSmartSnapCounterbalancePatch stabilizes opposite leg when lifting a foot', () => {
  const patch = computeSmartSnapCounterbalancePatch({
    draggedPart: 'leftFoot',
    startCharPos: new THREE.Vector3(0.11, 0.06, 0),
    targetCharPos: new THREE.Vector3(0.11, 0.4, 0.12),
    clamped: true,
  });

  assert.ok(patch.hips && (patch.hips.offsetX ?? 0) < 0, 'hips should shift slightly over standing right leg');
  assert.ok(patch.torso, 'torso should counter-tilt upright');
  assert.ok(patch.rightLeg && patch.rightFoot, 'standing right leg should stay stabilized');
});

test('evaluatePostureContinuum transitions smoothly from stand to squat, sit, and lie down', () => {
  const stand = evaluatePostureContinuum({ offsetX: 0, offsetY: 0, offsetZ: 0 });
  assert.equal(stand.stage, 'stand');
  assert.equal(Object.keys(stand.patch).length, 0);

  const squat = evaluatePostureContinuum({ offsetX: 0, offsetY: -0.2, offsetZ: 0 });
  assert.equal(squat.stage, 'squat');
  assert.ok((squat.patch.leftLowerLeg?.rxDeg ?? 0) > 25, 'knees should fold in squat');
  assert.ok((squat.patch.leftFoot?.rxDeg ?? 0) < -8, 'ankles should dorsiflex to keep soles flat');
  assert.ok((squat.patch.torso?.rxDeg ?? 0) > 5, 'torso should lean forward for balance');

  const sit = evaluatePostureContinuum({ offsetX: 0, offsetY: -0.46, offsetZ: 0 });
  assert.equal(sit.stage, 'sit');
  assert.ok((sit.patch.leftLeg?.rxDeg ?? 0) < -55, 'thighs should extend forward in floor sit');
  assert.ok(
    (sit.patch.leftLowerLeg?.rxDeg ?? 0) >= 10 && (sit.patch.leftLowerLeg?.rxDeg ?? 0) <= 35,
    'floor sit knees should relax forward above ground instead of plunging 90 degrees underground'
  );

  const lie = evaluatePostureContinuum({ offsetX: 0, offsetY: -0.68, offsetZ: -0.38 });
  assert.equal(lie.stage, 'lie');
  assert.ok((lie.patch.hips?.rxDeg ?? 0) < -65, 'hips should recline flat onto back');
  assert.ok((lie.patch.leftFoot?.rxDeg ?? 0) > 20, 'feet should tip back naturally while lying');

  // Deep vertical pull (front camera without -Z) should also recline cleanly to lie
  const frontCameraLie = evaluatePostureContinuum({
    offsetX: 0,
    offsetY: -0.84,
    offsetZ: 0,
    draggedPart: 'chest',
  });
  assert.equal(frontCameraLie.stage, 'lie');
  assert.ok((frontCameraLie.patch.hips?.rxDeg ?? 0) < -70);

  // Pulling backward from seated height settles hips onto the ground while reclining
  const backFromSit = evaluatePostureContinuum({
    offsetX: 0,
    offsetY: -0.44,
    offsetZ: -0.35,
    draggedPart: 'head',
  });
  assert.equal(backFromSit.stage, 'lie');
  assert.ok((backFromSit.patch.hips?.offsetY ?? 0) < -0.7, 'hips should settle down toward floor');

  // Pulling back up from a lowered/reclined pose restores standing cleanly
  const standUp = evaluatePostureContinuum({
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    wasLoweredOrReclined: true,
    draggedPart: 'chest',
  });
  assert.equal(standUp.stage, 'stand');
  assert.equal(standUp.patch.hips?.rxDeg, 0);
  assert.equal(standUp.patch.leftLowerLeg?.rxDeg, 0);
});

test('evaluateLyingShoulderRoll plants hips first then rolls pelvis past thoracic threshold', () => {
  const lyingStart = {
    hips: { rxDeg: -82, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.68, offsetZ: -0.38 },
  };

  // Gentle pull -> chest twists while butt/hips stay planted
  const smallPull = evaluateLyingShoulderRoll({
    draggedPart: 'leftShoulder',
    deltaCharX: -0.09,
    deltaCharY: 0,
    startPoseMap: lyingStart,
  });
  assert.equal(smallPull.active, true);
  assert.equal(smallPull.hipsFollowing, false);
  assert.equal(smallPull.patch.hips?.rzDeg, 0, 'hips should stay planted during initial twist');
  assert.ok((smallPull.patch.chest?.rzDeg ?? 0) < -5, 'chest should begin rolling');

  // Strong pull across body -> hips unlock and roll toward the pull direction
  const bigPull = evaluateLyingShoulderRoll({
    draggedPart: 'leftShoulder',
    deltaCharX: -0.32,
    deltaCharY: 0.05,
    startPoseMap: lyingStart,
  });
  assert.equal(bigPull.active, true);
  assert.equal(bigPull.stage, 'roll');
  assert.equal(bigPull.hipsFollowing, true);
  assert.ok((bigPull.patch.hips?.rzDeg ?? 0) < -20, 'hips should roll over once twist exceeds threshold');
  assert.ok((bigPull.patch.leftLowerLeg?.rxDeg ?? 0) > 20, 'trailing knee should stagger softly');

  // Standing character should not trigger lying roll-over
  const standingAttempt = evaluateLyingShoulderRoll({
    draggedPart: 'leftShoulder',
    deltaCharX: -0.25,
    deltaCharY: 0,
    startPoseMap: { hips: { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 } },
  });
  assert.equal(standingAttempt.active, false);
});

test('resolveHandPalmCenterWorld places palm center distal to wrist using middle finger bone or forearm fallback', () => {
  const wrist = new THREE.Group();
  wrist.name = 'LeftHand';
  wrist.position.set(0.3, 1.0, 0.2);

  const middle = new THREE.Group();
  middle.name = 'LeftHandMiddle1';
  middle.position.set(0, -0.14, 0);
  wrist.add(middle);
  wrist.updateMatrixWorld(true);

  const palmOut = new THREE.Vector3();
  const dirOut = new THREE.Vector3();
  const dist = resolveHandPalmCenterWorld(wrist, null, palmOut, dirOut);
  assert.ok(dist > 0.06 && dist < 0.095, `expected ~0.078m palm offset, got ${dist}`);
  assert.ok(palmOut.y < 0.94 && palmOut.y > 0.89, 'palm center should sit midway from wrist to middle knuckle');
  assert.ok(dirOut.y < -0.95, 'wrist-to-palm direction should point distally');

  // Rig without finger children falls back cleanly along forearm axis (wrist - elbow)
  const elbow = new THREE.Group();
  elbow.position.set(0.3, 1.28, 0.2);
  elbow.updateMatrixWorld(true);
  const bareWrist = new THREE.Group();
  bareWrist.position.set(0.3, 1.0, 0.2);
  bareWrist.updateMatrixWorld(true);
  const fbDist = resolveHandPalmCenterWorld(bareWrist, elbow, palmOut, dirOut);
  assert.ok(fbDist > 0.05 && fbDist < 0.11, `expected forearm fallback palm offset, got ${fbDist}`);
  assert.ok(palmOut.y < bareWrist.position.y - 0.04, 'fallback palm should project beyond bare wrist along forearm');
});

test('buildPosturePosePatch and isPuppetPoseSeatedOrReclined support stand, squat, sit, lieBack, lieFront, and onSide', () => {
  const toFullPose = (p: ReturnType<typeof buildPosturePosePatch>) =>
    Object.fromEntries(
      Object.entries(p).map(([k, v]) => [
        k,
        {
          rxDeg: v?.rxDeg ?? 0,
          ryDeg: v?.ryDeg ?? 0,
          rzDeg: v?.rzDeg ?? 0,
          offsetX: v?.offsetX ?? 0,
          offsetY: v?.offsetY ?? 0,
          offsetZ: v?.offsetZ ?? 0,
        },
      ])
    );

  const stand = toFullPose(buildPosturePosePatch('stand'));
  assert.equal(isPuppetPoseSeatedOrReclined(stand), false);
  assert.equal(stand.hips.rxDeg, 0);

  const squat = toFullPose(buildPosturePosePatch('squat'));
  assert.equal(isPuppetPoseSeatedOrReclined(squat), false, 'squat should still use floor-squat foot planting');
  assert.ok(squat.leftLowerLeg.rxDeg > 60);

  const sit = toFullPose(buildPosturePosePatch('sit'));
  assert.equal(isPuppetPoseSeatedOrReclined(sit), true, 'sit should suppress standing floor-squat IK');
  assert.ok(sit.leftLeg.rxDeg < -70 && sit.leftLowerLeg.rxDeg >= 10 && sit.leftLowerLeg.rxDeg <= 30);

  const lieBack = toFullPose(buildPosturePosePatch('lieBack'));
  assert.equal(isPuppetPoseSeatedOrReclined(lieBack), true);
  assert.ok(lieBack.hips.rxDeg <= -90 && lieBack.hips.offsetY < -0.75);
  assert.ok(lieBack.head.rxDeg <= 0, 'head should relax back onto the floor rather than lifting chin up');

  const lieFront = toFullPose(buildPosturePosePatch('lieFront'));
  assert.equal(isPuppetPoseSeatedOrReclined(lieFront), true);
  assert.ok(lieFront.hips.rxDeg > 75 && lieFront.hips.offsetY < -0.75);

  const onSide = toFullPose(buildPosturePosePatch('onSide'));
  assert.equal(isPuppetPoseSeatedOrReclined(onSide), true);
  assert.ok(Math.abs(onSide.hips.rzDeg) > 60);
});

test('clampPuppetSkeletonAboveFloor lifts short-legged characters so feet and hips never sink below the floor', () => {
  const charRoot = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, -0.08, 0); // sunk below y=0 after deep hip drop on a short cartoon rig
  charRoot.add(hips);

  const leftFoot = new THREE.Group();
  leftFoot.position.set(0.12, -0.22, 0.25); // foot would be at y = -0.30 underground!
  hips.add(leftFoot);

  const rightFoot = new THREE.Group();
  rightFoot.position.set(-0.12, -0.22, 0.25);
  hips.add(rightFoot);

  const head = new THREE.Group();
  head.position.set(0, 0.7, 0);
  hips.add(head);

  const bones: Partial<Record<RigBoneRole, THREE.Object3D>> = {
    hips,
    leftFoot,
    rightFoot,
    head,
  };

  const lift = clampPuppetSkeletonAboveFloor({
    hipsNode: hips,
    charRoot,
    resolveBone: (role) => bones[role] ?? null,
    floorY: 0,
    ankleSolePadMeters: 0.06,
    bodyScale: 1,
  });

  assert.ok(lift > 0.34, `expected lift > 0.34m to rescue underground feet, got ${lift}`);
  const footWorld = new THREE.Vector3();
  leftFoot.getWorldPosition(footWorld);
  assert.ok(footWorld.y >= 0.059, `left foot should rest cleanly on/above floor, got y=${footWorld.y}`);
  const hipsWorld = new THREE.Vector3();
  hips.getWorldPosition(hipsWorld);
  assert.ok(hipsWorld.y >= 0.11, `hips should stay cleanly above floor, got y=${hipsWorld.y}`);
});

test('resolveHeadCenterWorld places Head pin at skull center above neck pivot and follows lying rotation', () => {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 0.9, 0);
  root.add(hips);
  const chest = new THREE.Group();
  chest.position.set(0, 0.35, 0);
  hips.add(chest);
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0); // hips->head = 0.55m
  chest.add(head);
  root.updateMatrixWorld(true);

  const headCenter = new THREE.Vector3();
  const dist = resolveHeadCenterWorld(head, chest, hips, headCenter);
  assert.ok(dist >= 0.18 && dist <= 0.26, `expected skull-center offset ~0.22m, got ${dist}`);
  assert.ok(headCenter.y > 1.45 + 0.16, `expected head center above raw neck/head pivot (1.45), got ${headCenter.y}`);

  // When lying flat on back (-90 deg X on hips), head center should extend horizontally along -Z
  hips.rotation.x = -Math.PI / 2;
  root.updateMatrixWorld(true);
  const rawHeadPos = new THREE.Vector3();
  head.getWorldPosition(rawHeadPos);
  resolveHeadCenterWorld(head, chest, hips, headCenter);
  assert.ok(
    headCenter.z < rawHeadPos.z - 0.15,
    `expected lying head center to sit distal along skull (-Z), rawZ=${rawHeadPos.z}, centerZ=${headCenter.z}`
  );
});

test('evaluateLyingSitUpContinuum curls head and upper torso with butt planted first, then sits up, then stands up', () => {
  const liePatch = buildPosturePosePatch('lieBack');
  const startPoseMap = Object.fromEntries(
    Object.entries(liePatch).map(([k, v]) => [
      k,
      {
        rxDeg: v?.rxDeg ?? 0,
        ryDeg: v?.ryDeg ?? 0,
        rzDeg: v?.rzDeg ?? 0,
        offsetX: v?.offsetX ?? 0,
        offsetY: v?.offsetY ?? 0,
        offsetZ: v?.offsetZ ?? 0,
      },
    ])
  );

  // 1) Gentle upward pull -> head & upper torso curl upward while butt stays planted (-92 deg)
  const crunch = evaluateLyingSitUpContinuum({
    draggedPart: 'head',
    deltaCharX: 0,
    deltaCharY: 0.16,
    deltaCharZ: 0.04,
    startPoseMap,
  });
  assert.equal(crunch.active, true);
  assert.equal(crunch.patch.hips?.rxDeg, -92, 'butt/pelvis should stay planted during initial head/torso curl');
  assert.ok((crunch.patch.head?.rxDeg ?? -10) > 10, `head should curl upward, got ${crunch.patch.head?.rxDeg}`);
  assert.ok((crunch.patch.chest?.rxDeg ?? -10) > 10, `chest should curl upward, got ${crunch.patch.chest?.rxDeg}`);

  // 2) Pull further up and toward feet -> upright floor-sit with thighs staying flat on ground
  const sitUp = evaluateLyingSitUpContinuum({
    draggedPart: 'head',
    deltaCharX: 0,
    deltaCharY: 0.34,
    deltaCharZ: 0.22,
    startPoseMap,
  });
  assert.equal(sitUp.active, true);
  assert.equal(sitUp.stage, 'sit');
  assert.ok((sitUp.patch.hips?.rxDeg ?? -90) > -20, `pelvis should sit upright, got ${sitUp.patch.hips?.rxDeg}`);
  assert.ok((sitUp.patch.leftLeg?.rxDeg ?? 0) < -70, `thighs should stay flat on ground, got ${sitUp.patch.leftLeg?.rxDeg}`);

  // 3) Keep pulling all the way up -> stands cleanly back up
  const standUp = evaluateLyingSitUpContinuum({
    draggedPart: 'head',
    deltaCharX: 0,
    deltaCharY: 0.72,
    deltaCharZ: 0.25,
    startPoseMap,
  });
  assert.equal(standUp.active, true);
  assert.equal(standUp.stage, 'stand');
  assert.ok(Math.abs(standUp.patch.hips?.rxDeg ?? 99) < 3);
  assert.ok(Math.abs(standUp.patch.hips?.offsetY ?? -1) < 0.05);
});

test('computeSmartSnapCounterbalancePatch pauses when lying down so hand or foot drags never snap hips upright', () => {
  const lyingStart = {
    hips: { rxDeg: -92, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: -0.88, offsetZ: -0.1 },
  };
  const handCb = computeSmartSnapCounterbalancePatch({
    draggedPart: 'leftHand',
    startCharPos: new THREE.Vector3(0.2, 0.35, -0.1),
    targetCharPos: new THREE.Vector3(0.45, 0.04, -0.25),
    startPoseMap: lyingStart,
    clamped: true,
  });
  const footCb = computeSmartSnapCounterbalancePatch({
    draggedPart: 'leftFoot',
    startCharPos: new THREE.Vector3(0.1, 0.08, 0.6),
    targetCharPos: new THREE.Vector3(0.1, 0.42, 0.5),
    startPoseMap: lyingStart,
    clamped: true,
  });
  assert.deepEqual(handCb, {});
  assert.deepEqual(footCb, {});
});

test('solveExactTwoBoneCharSpaceAngles places T-pose GLB right palm directly on Chin even with 75-deg idle arm drop', () => {
  // Build a realistic T-pose GLB right arm hierarchy (like Nigel):
  // rest pose stretches horizontally along -X, then idle pose drops the upper arm 75° down around Z.
  const charRoot = new THREE.Group();
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.08, 1.32, 0);
  charRoot.add(rightShoulder);

  const rightUpperArm = new THREE.Group();
  rightUpperArm.position.set(-0.08, 0, 0);
  rightShoulder.add(rightUpperArm);

  const rightLowerArm = new THREE.Group();
  rightLowerArm.position.set(-0.24, 0, 0); // T-pose along -X
  rightUpperArm.add(rightLowerArm);

  const rightHand = new THREE.Group();
  rightHand.position.set(-0.22, 0, 0);
  rightLowerArm.add(rightHand);

  const rightMiddleFinger = new THREE.Group();
  rightMiddleFinger.name = 'RightHandMiddle1';
  rightMiddleFinger.position.set(-0.10, 0, 0);
  rightHand.add(rightMiddleFinger);

  charRoot.updateMatrixWorld(true);

  // Capture T-pose rest parentCharQuat exactly like ProceduralRigAnimator
  const restParentU = new THREE.Quaternion();
  const restParentL = new THREE.Quaternion();
  rightShoulder.getWorldQuaternion(restParentU);
  rightUpperArm.getWorldQuaternion(restParentL);

  // Apply realistic 75° idle arm drop onto rightUpperArm (arm hangs down by character's right side)
  rightUpperArm.quaternion.setFromEuler(new THREE.Euler(0, 0, THREE.MathUtils.degToRad(75), 'XYZ'));
  rightLowerArm.quaternion.setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(-12), 0, 'XYZ'));
  charRoot.updateMatrixWorld(true);

  const uPos = new THREE.Vector3();
  const lPos = new THREE.Vector3();
  const ePos = new THREE.Vector3();
  const palmPos = new THREE.Vector3();
  rightUpperArm.getWorldPosition(uPos);
  rightLowerArm.getWorldPosition(lPos);
  rightHand.getWorldPosition(ePos);
  const palmOffsetLen = resolveHandPalmCenterWorld(rightHand, rightLowerArm, palmPos);

  const seg1 = lPos.clone().sub(uPos);
  const seg2 = ePos.clone().sub(lPos);

  // Chin target in front of face, above shoulder height
  const chinTarget = new THREE.Vector3(0.0, 1.54, 0.16);
  const ancQuat = new THREE.Quaternion();

  // Compute exact live parent-vs-rest conjugation frames (F = P_live * R_parent^{-1})
  const liveParentU = new THREE.Quaternion();
  const liveParentL = new THREE.Quaternion();
  rightShoulder.getWorldQuaternion(liveParentU);
  rightUpperArm.getWorldQuaternion(liveParentL);
  const uFrameQuat = liveParentU.clone().multiply(restParentU.clone().invert());
  const lStartFrameQuat = liveParentL.clone().multiply(restParentL.clone().invert());

  const pole = computeAdaptiveArmPoleChar('right', uPos, chinTarget, ancQuat, new THREE.Vector3());

  const solved = solveExactTwoBoneCharSpaceAngles({
    upperPosChar: uPos,
    upperCurDirChar: seg1.clone().normalize(),
    lowerCurDirChar: seg2.clone().normalize(),
    upperLen: seg1.length(),
    lowerLen: seg2.length(),
    palmOffsetLen,
    targetChar: chinTarget,
    poleDirChar: pole,
    poleTwistDeg: 20,
    upperFrameQuat: uFrameQuat,
    lowerStartFrameQuat: lStartFrameQuat,
    upperStartQuat: new THREE.Quaternion(),
    lowerStartQuat: new THREE.Quaternion(),
  });
  assert.ok(solved, 'expected valid 2-bone IK solution for right hand to chin');

  // Apply the exact ProceduralRigAnimator.applyCharSpaceAdditiveBoneAngles formula!
  const applyAdditive = (
    node: THREE.Object3D,
    restParentChar: THREE.Quaternion,
    ang: { rxDeg: number; ryDeg: number; rzDeg: number }
  ) => {
    const qChar = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(ang.rxDeg),
        THREE.MathUtils.degToRad(ang.ryDeg),
        THREE.MathUtils.degToRad(ang.rzDeg),
        'XYZ'
      )
    );
    const qLocal = restParentChar.clone().invert().multiply(qChar).multiply(restParentChar);
    node.quaternion.premultiply(qLocal);
  };

  applyAdditive(rightUpperArm, restParentU, solved.upperAngles);
  applyAdditive(rightLowerArm, restParentL, solved.lowerAngles);
  charRoot.updateMatrixWorld(true);

  const finalElbow = new THREE.Vector3();
  const finalPalm = new THREE.Vector3();
  rightLowerArm.getWorldPosition(finalElbow);
  resolveHandPalmCenterWorld(rightHand, rightLowerArm, finalPalm);

  const errMeters = finalPalm.distanceTo(chinTarget);
  assert.ok(
    errMeters < 0.008,
    `Expected right palm to land right on Chin (<8mm error), got ${(errMeters * 1000).toFixed(1)}mm (palm=${finalPalm.toArray().map((n) => n.toFixed(3))})`
  );
  assert.ok(
    finalElbow.y < uPos.y,
    `Expected elbow to hang naturally below shoulder, got elbow.y=${finalElbow.y.toFixed(3)} vs shoulder.y=${uPos.y.toFixed(3)}`
  );
  assert.ok(
    finalElbow.z > -0.15,
    `Expected elbow NOT to crank behind spine, got elbow.z=${finalElbow.z.toFixed(3)}`
  );
});

test('computeAdaptiveLegPoleChar keeps knees pointing forward in pelvis frame across walk strides and lying flat', () => {
  const hipL = new THREE.Vector3(0.11, 0.9, 0);
  const standAnc = new THREE.Quaternion();

  // Forward stride, rear push-off, and high knee lift while standing
  for (const footPos of [
    new THREE.Vector3(0.11, 0.08, 0.34),
    new THREE.Vector3(0.11, 0.12, -0.32),
    new THREE.Vector3(0.14, 0.42, 0.25),
  ]) {
    const pole = computeAdaptiveLegPoleChar('left', hipL, footPos, standAnc, new THREE.Vector3(), 'walk');
    assert.ok(pole.z > 0.85, `standing knee pole must point strongly forward (+Z), got ${pole.z.toFixed(3)}`);
    assert.ok(pole.x > 0, `left knee should track slightly outward (+X), got ${pole.x.toFixed(3)}`);
  }

  // Lying flat on back (pelvis pitched -90° around X): pelvis +Z now points UP (+Y in char space)
  const lyingAnc = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-90), 0, 0, 'XYZ'));
  const lyingPole = computeAdaptiveLegPoleChar(
    'right',
    new THREE.Vector3(-0.11, 0.12, 0),
    new THREE.Vector3(-0.11, 0.12, 0.72),
    lyingAnc,
    new THREE.Vector3(),
    'neutral'
  );
  assert.ok(
    lyingPole.y > 0.85,
    `when lying on back, knee pole must point toward ceiling (+Y), got y=${lyingPole.y.toFixed(3)}`
  );
});

test('mergePuppetPosePatches combines counterbalance and walk-intent patches without wiping sibling axes', () => {
  const cb = {
    hips: { rxDeg: 0, ryDeg: 0, rzDeg: -4.5, offsetX: -0.06, offsetY: 0, offsetZ: 0 },
    chest: { rxDeg: -3.2, ryDeg: 0, rzDeg: 2.1 },
  };
  const walkCoupled = computeIntentCoupledDragPatch({
    draggedPart: 'leftFoot',
    intent: 'walk',
    strideDeltaZ: 0.28,
    autoClavicle: true,
    existingPose: {
      hips: { rxDeg: 0, ryDeg: 5, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
      chest: { rxDeg: 0, ryDeg: -2, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
    },
  });
  const merged = mergePuppetPosePatches(cb, walkCoupled);
  assert.equal(merged.hips?.offsetX, -0.06, 'hips horizontal weight shift must survive merge');
  assert.equal(merged.hips?.rzDeg, -4.5, 'hips counterbalance roll must survive merge');
  assert.ok((merged.hips?.ryDeg ?? 0) < 0, 'hips walk pelvic twist must layer cleanly');
  assert.equal(merged.chest?.rxDeg, -3.2, 'chest pitch counterbalance must survive merge');
  assert.ok((merged.chest?.ryDeg ?? 0) > 0, 'chest walk counter-rotation must layer cleanly');
});

test('solveLiveTwoBoneLimbIK keeps pinned feet grounded with forward knees and pinned hands with natural elbow poles', () => {
  const charRoot = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 0.88, 0);
  charRoot.add(hips);

  const chest = new THREE.Group();
  chest.position.set(0, 0.44, 0);
  hips.add(chest);

  // Left leg chain
  const lUpperLeg = new THREE.Group();
  lUpperLeg.position.set(0.11, 0, 0);
  hips.add(lUpperLeg);
  const lLowerLeg = new THREE.Group();
  lLowerLeg.position.set(0, -0.42, 0);
  lUpperLeg.add(lLowerLeg);
  const lFoot = new THREE.Group();
  lFoot.position.set(0, -0.40, 0);
  lLowerLeg.add(lFoot);

  // Right arm chain
  const rShoulder = new THREE.Group();
  rShoulder.position.set(-0.08, 0.04, 0);
  chest.add(rShoulder);
  const rUpperArm = new THREE.Group();
  rUpperArm.position.set(-0.08, 0, 0);
  rShoulder.add(rUpperArm);
  const rLowerArm = new THREE.Group();
  rLowerArm.position.set(0, -0.26, 0);
  rUpperArm.add(rLowerArm);
  const rHand = new THREE.Group();
  rHand.position.set(0, -0.24, 0);
  rLowerArm.add(rHand);

  const boneMap: Partial<Record<RigBoneRole, THREE.Object3D>> = {
    hips,
    chest,
    leftUpperLeg: lUpperLeg,
    leftLowerLeg: lLowerLeg,
    leftFoot: lFoot,
    rightShoulder: rShoulder,
    rightUpperArm: rUpperArm,
    rightLowerArm: rLowerArm,
    rightHand: rHand,
  };
  const resolver = {
    resolveBone: (role: RigBoneRole) => boneMap[role] ?? null,
    charRoot,
  };

  // Lower hips into a crouch while left foot stays pinned on the floor in front
  hips.position.set(0, 0.66, 0);
  const footPinWorld = new THREE.Vector3(0.11, 0.06, 0.14);
  const okLeg = solveLiveTwoBoneLimbIK(resolver, FULL_BODY_LIMB_CHAINS.leftFoot, footPinWorld, {
    intent: 'walk',
  });
  assert.equal(okLeg, true);

  charRoot.updateMatrixWorld(true);
  const kneePos = new THREE.Vector3();
  const footPos = new THREE.Vector3();
  lLowerLeg.getWorldPosition(kneePos);
  lFoot.getWorldPosition(footPos);
  assert.ok(footPos.distanceTo(footPinWorld) < 0.008, `pinned foot must hit target, err=${footPos.distanceTo(footPinWorld).toFixed(4)}`);
  assert.ok(kneePos.z > footPos.z + 0.05, `crouched knee must bend forward (+Z), got knee.z=${kneePos.z.toFixed(3)} vs foot.z=${footPos.z.toFixed(3)}`);

  // Pin right hand in front of chest/chin -> elbow must hang down-outward, NOT behind spine
  const handPinWorld = new THREE.Vector3(-0.06, 1.24, 0.24);
  const okArm = solveLiveTwoBoneLimbIK(resolver, FULL_BODY_LIMB_CHAINS.rightHand, handPinWorld, {
    autoClavicle: true,
  });
  assert.equal(okArm, true);

  charRoot.updateMatrixWorld(true);
  const shoulderPos = new THREE.Vector3();
  const elbowPos = new THREE.Vector3();
  const handPos = new THREE.Vector3();
  rUpperArm.getWorldPosition(shoulderPos);
  rLowerArm.getWorldPosition(elbowPos);
  rHand.getWorldPosition(handPos);
  assert.ok(handPos.distanceTo(handPinWorld) < 0.01, `pinned hand must reach target, err=${handPos.distanceTo(handPinWorld).toFixed(4)}`);
  assert.ok(elbowPos.y < shoulderPos.y, `pinned arm elbow should hang naturally below shoulder, got elbow.y=${elbowPos.y.toFixed(3)} vs shoulder.y=${shoulderPos.y.toFixed(3)}`);
  assert.ok(elbowPos.z > -0.15, `pinned arm elbow must NOT crank behind spine, got elbow.z=${elbowPos.z.toFixed(3)}`);
});

test('canonical child-arm conjugation makes lowerArm rxDeg = -90 bend cleanly forward on T-pose GLB rigs', () => {
  // Simulate a T-pose GLB rig (right arm along -X in rest, dropped +75° around Z in idle)
  const charRoot = new THREE.Group();
  const rUpper = new THREE.Group();
  rUpper.position.set(-0.18, 1.32, 0);
  charRoot.add(rUpper);
  const rLower = new THREE.Group();
  rLower.position.set(-0.26, 0, 0); // T-pose along -X
  rUpper.add(rLower);
  const rHand = new THREE.Group();
  rHand.position.set(-0.24, 0, 0);
  rLower.add(rHand);
  charRoot.updateMatrixWorld(true);

  const restParentL = new THREE.Quaternion();
  rUpper.getWorldQuaternion(restParentL);

  // Drop arm 75° down into idle hang (+75° around +Z moves -X down toward -Y)
  const childConjRad = THREE.MathUtils.degToRad(75);
  rUpper.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), childConjRad);
  charRoot.updateMatrixWorld(true);

  // Apply rxDeg = -90° using the conjugated canonical hanging-arm frame (matching ProceduralRigAnimator)
  const qDesired = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(THREE.MathUtils.degToRad(-90), 0, 0, 'XYZ')
  );
  const qConj = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), childConjRad);
  const qConjInv = qConj.clone().invert();
  const qCharConj = qConjInv.clone().multiply(qDesired).multiply(qConj);
  const qLocal = restParentL.clone().invert().multiply(qCharConj).multiply(restParentL);
  rLower.quaternion.premultiply(qLocal);
  charRoot.updateMatrixWorld(true);

  const elbowPos = new THREE.Vector3();
  const wristPos = new THREE.Vector3();
  rLower.getWorldPosition(elbowPos);
  rHand.getWorldPosition(wristPos);
  const forearmDir = wristPos.sub(elbowPos).normalize();
  assert.ok(
    forearmDir.z > 0.9,
    `Expected rxDeg=-90° to bend T-pose GLB forearm straight FORWARD (+Z), got dir=${forearmDir.toArray().map((n) => n.toFixed(3))}`
  );
});

test('captureCustomSmartSnapJoin and resolveCustomJoinWorldTarget survive character rotation, translation, and scale', () => {
  const resolve = makeSkeletonResolver();
  const baseChin = new THREE.Vector3();
  const baseNorm = new THREE.Vector3();
  resolveContactAnchorWorld('chin', resolve, FWD, RIGHT, UP, 1, baseChin, baseNorm);

  // User manually posed right hand slightly forward-right and below base chin anchor, elbow out-down
  const manualPalm = baseChin.clone().add(new THREE.Vector3(-0.04, -0.025, 0.055));
  const upperPos = new THREE.Vector3(-0.2, 1.38, 0);
  const midPos = new THREE.Vector3(-0.28, 1.12, 0.14);
  const ancQuat = new THREE.Quaternion();
  const wristPose = { rxDeg: 22, ryDeg: 35, rzDeg: -14 };

  const saved = captureCustomSmartSnapJoin({
    anchorId: 'chin',
    limbId: 'rightHand',
    baseAnchorPosWorld: baseChin,
    liveEndPosWorld: manualPalm,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charForwardWorld: FWD,
    charScale: 1,
    upperPosChar: upperPos,
    lowerPosChar: midPos,
    endPosChar: manualPalm,
    ancestorQuat: ancQuat,
    wristPose,
  });

  assert.equal(saved.anchorId, 'chin');
  assert.equal(saved.limbId, 'rightHand');
  assert.ok(Math.abs(saved.offsetCharLocal[0] - -0.04) < 1e-4);
  assert.ok(Math.abs(saved.offsetCharLocal[1] - -0.025) < 1e-4);
  assert.ok(Math.abs(saved.offsetCharLocal[2] - 0.055) < 1e-4);
  assert.ok(saved.poleAncestorLocal, 'expected saved elbow bend pole');
  assert.deepEqual(saved.wristPose, wristPose);

  // Now move character to (3, 0, -2), rotate +90° around Y (facing +X, right = -Z), and scale to 1.5×
  const rotY90 = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
  const newFwd = FWD.clone().applyQuaternion(rotY90); // (1, 0, 0)
  const newRight = RIGHT.clone().applyQuaternion(rotY90); // (0, 0, -1)
  const newScale = 1.5;
  const newBaseChin = new THREE.Vector3(3, 1.5, -2);
  const resolved = new THREE.Vector3();
  resolveCustomJoinWorldTarget(newBaseChin, saved, newRight, UP, newFwd, newScale, resolved);

  // Expected: base + (-0.04*1.5)*newRight + (-0.025*1.5)*UP + (0.055*1.5)*newFwd
  const expected = newBaseChin
    .clone()
    .addScaledVector(newRight, -0.04 * newScale)
    .addScaledVector(UP, -0.025 * newScale)
    .addScaledVector(newFwd, 0.055 * newScale);
  assert.ok(
    resolved.distanceTo(expected) < 1e-5,
    `expected transformed custom join target to match exactly, err=${resolved.distanceTo(expected)}`
  );
});

test('mirrorCustomSmartSnapJoin mirrors both sided anchors (rightCheek->leftCheek) and midline anchors (chin->chin)', () => {
  const sidedSource = {
    anchorId: 'rightCheek' as const,
    limbId: 'rightHand' as const,
    offsetCharLocal: [-0.03, 0.015, 0.04] as [number, number, number],
    poleAncestorLocal: [-0.6, -0.75, 0.25] as [number, number, number],
    wristPose: { rxDeg: 18, ryDeg: 42, rzDeg: -16 },
    savedAt: 1000,
  };
  const mirroredSided = mirrorCustomSmartSnapJoin(sidedSource);
  assert.equal(mirroredSided.anchorId, 'leftCheek');
  assert.equal(mirroredSided.limbId, 'leftHand');
  assert.deepEqual(mirroredSided.offsetCharLocal, [0.03, 0.015, 0.04]);
  assert.deepEqual(mirroredSided.poleAncestorLocal, [0.6, -0.75, 0.25]);
  assert.deepEqual(mirroredSided.wristPose, { rxDeg: 18, ryDeg: -42, rzDeg: 16 });

  const midlineSource = {
    anchorId: 'chin' as const,
    limbId: 'rightHand' as const,
    offsetCharLocal: [-0.02, -0.01, 0.05] as [number, number, number],
    poleAncestorLocal: [-0.5, -0.8, 0.3] as [number, number, number],
    wristPose: { rxDeg: 12, ryDeg: 28, rzDeg: -10 },
    savedAt: 1000,
  };
  const mirroredMid = mirrorCustomSmartSnapJoin(midlineSource);
  assert.equal(mirroredMid.anchorId, 'chin', 'midline anchor chin should stay chin when mirrored');
  assert.equal(mirroredMid.limbId, 'leftHand');
  assert.deepEqual(mirroredMid.offsetCharLocal, [0.02, -0.01, 0.05]);
  assert.deepEqual(mirroredMid.poleAncestorLocal, [0.5, -0.8, 0.3]);
  assert.deepEqual(mirroredMid.wristPose, { rxDeg: 12, ryDeg: -28, rzDeg: 10 });
});

test('evaluateSmartSnapDrag snaps directly to saved custom join contact spot, wrist angle, and elbow pole', () => {
  const resolve = makeSkeletonResolver();
  const baseChin = new THREE.Vector3();
  const baseNorm = new THREE.Vector3();
  resolveContactAnchorWorld('chin', resolve, FWD, RIGHT, UP, 1, baseChin, baseNorm);

  const customJoin = {
    anchorId: 'chin' as const,
    limbId: 'rightHand' as const,
    offsetCharLocal: [-0.035, -0.02, 0.06] as [number, number, number],
    poleAncestorLocal: [-0.55, -0.78, 0.3] as [number, number, number],
    wristPose: { rxDeg: 25, ryDeg: 40, rzDeg: -12 },
    savedAt: 2000,
  };
  const expectedSpot = new THREE.Vector3();
  resolveCustomJoinWorldTarget(baseChin, customJoin, RIGHT, UP, FWD, 1, expectedSpot);

  // Drag rightHand right next to the saved custom join spot
  const res = evaluateSmartSnapDrag({
    draggedPart: 'rightHand',
    rawTargetWorld: expectedSpot.clone().add(new THREE.Vector3(0.008, 0.004, 0.006)),
    settings: {
      enabled: true,
      targetAnchor: 'chin',
      strength: 1,
      autoCounterbalance: true,
      customJoins: {
        [getCustomJoinKey('chin', 'rightHand')]: customJoin,
      },
    },
    resolveBoneWorldPos: resolve,
    charForwardWorld: FWD,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charScale: 1,
    propColliders: [],
    clamped: true,
  });

  assert.equal(res.activeAnchorId, 'chin');
  assert.equal(res.magnetActive, true);
  assert.ok(
    res.snappedWorldPos.distanceTo(expectedSpot) < 0.005,
    `expected hover-snap to land on saved custom spot (<5mm), got err=${(res.snappedWorldPos.distanceTo(expectedSpot) * 1000).toFixed(1)}mm`
  );
  assert.ok(res.wristPatch, 'expected saved custom wrist pose patch');
  assert.ok(Math.abs((res.wristPatch.rxDeg ?? 0) - 25) < 3, `expected wrist rx ~25°, got ${res.wristPatch.rxDeg}`);
  assert.ok(Math.abs((res.wristPatch.ryDeg ?? 0) - 40) < 3, `expected wrist ry ~40°, got ${res.wristPatch.ryDeg}`);
  assert.ok(Math.abs((res.wristPatch.rzDeg ?? 0) - -12) < 3, `expected wrist rz ~-12°, got ${res.wristPatch.rzDeg}`);
  assert.deepEqual(res.customPoleAncestorLocal, customJoin.poleAncestorLocal);
  assert.ok((res.customPoleBlend ?? 0) > 0.75, `expected strong custom pole blend near anchor, got ${res.customPoleBlend}`);
  assert.equal(res.matchedCustomJoin, customJoin);
});

test('captureCustomSmartSnapJoin & mirrorCustomSmartSnapJoin preserve full limb axial twist, shoulder lift, and wrist pivot', () => {
  const resolve = makeSkeletonResolver();
  const baseCheek = new THREE.Vector3();
  const baseNorm = new THREE.Vector3();
  resolveContactAnchorWorld('rightCheek', resolve, FWD, RIGHT, UP, 1, baseCheek, baseNorm);

  const manualWrist = baseCheek.clone().add(new THREE.Vector3(-0.06, -0.05, 0.03));
  const manualPalm = baseCheek.clone().add(new THREE.Vector3(-0.02, 0.01, 0.04));
  const upperPos = new THREE.Vector3(-0.2, 1.38, 0);
  const elbowPos = new THREE.Vector3(-0.34, 1.24, 0.08);

  const saved = captureCustomSmartSnapJoin({
    anchorId: 'rightCheek',
    limbId: 'rightHand',
    baseAnchorPosWorld: baseCheek,
    liveEndPosWorld: manualPalm,
    liveWristPosWorld: manualWrist,
    upperPosChar: upperPos,
    lowerPosChar: elbowPos,
    endPosChar: manualPalm,
    wristPosChar: manualWrist,
    ancestorQuat: new THREE.Quaternion(),
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charForwardWorld: FWD,
    charScale: 1,
    savedLimbJoints: {
      shoulder: { rxDeg: 4, ryDeg: -6, rzDeg: 10 },
      upper: { rxDeg: -48, ryDeg: 32, rzDeg: -26 },
      lower: { rxDeg: -86, ryDeg: -54, rzDeg: 18 },
      end: { rxDeg: 14, ryDeg: 28, rzDeg: -22 },
    },
    savedHandPose: {
      preset: 'relaxed',
      wristBendDeg: 24,
      wristRotateDeg: -95,
      wristTiltDeg: 12,
      fingerBend: 0.45,
      thumbBend: 0.3,
      indexBend: 0.42,
      middleBend: 0.48,
      ringBend: 0.52,
      pinkyBend: 0.56,
      splay: -0.1,
    },
  });

  assert.ok(saved.wristOffsetCharLocal, 'expected exact wrist pivot offset to be captured');
  assert.ok(saved.savedLimbJoints, 'expected full limb joint chain to be captured');
  assert.deepEqual(saved.savedLimbJoints.lower, { rxDeg: -86, ryDeg: -54, rzDeg: 18 });
  assert.deepEqual(saved.wristPose, { rxDeg: 14, ryDeg: 28, rzDeg: -22 });
  assert.equal(saved.savedHandPose?.wristRotateDeg, -95);
  assert.equal(saved.savedHandPose?.fingerBend, 0.45);

  const resolvedWrist = new THREE.Vector3();
  resolveCustomJoinWristWorldTarget(baseCheek, saved, RIGHT, UP, FWD, 1, resolvedWrist);
  assert.ok(resolvedWrist.distanceTo(manualWrist) < 1e-4, 'wrist pivot target should match captured wrist');

  const mirrored = mirrorCustomSmartSnapJoin(saved);
  assert.equal(mirrored.anchorId, 'leftCheek');
  assert.equal(mirrored.limbId, 'leftHand');
  assert.ok(mirrored.wristOffsetCharLocal);
  assert.ok(Math.abs(mirrored.wristOffsetCharLocal[0] - -saved.wristOffsetCharLocal[0]) < 1e-5);
  assert.deepEqual(mirrored.savedLimbJoints?.shoulder, { rxDeg: 4, ryDeg: 6, rzDeg: -10 });
  assert.deepEqual(mirrored.savedLimbJoints?.upper, { rxDeg: -48, ryDeg: -32, rzDeg: 26 });
  assert.deepEqual(mirrored.savedLimbJoints?.lower, { rxDeg: -86, ryDeg: 54, rzDeg: -18 });
  assert.deepEqual(mirrored.savedLimbJoints?.end, { rxDeg: 14, ryDeg: -28, rzDeg: 22 });
  assert.equal(mirrored.savedHandPose?.wristRotateDeg, -95, 'anatomical hand pose stays side-symmetric on mirror');
  assert.equal(mirrored.savedHandPose?.middleBend, 0.48);

  // Quaternion-slerp joint blender should hit exact endpoints and smooth midpoint
  const mid = blendJointEulerDeg({ rxDeg: 0, ryDeg: 0, rzDeg: 0 }, { rxDeg: -80, ryDeg: 40, rzDeg: -20 }, 0.5);
  assert.ok(mid.rxDeg < -30 && mid.rxDeg > -50, `expected smooth mid rx, got ${mid.rxDeg}`);
  const end = blendJointEulerDeg({ rxDeg: 0, ryDeg: 0, rzDeg: 0 }, { rxDeg: -80, ryDeg: 40, rzDeg: -20 }, 1);
  assert.deepEqual(end, { rxDeg: -80, ryDeg: 40, rzDeg: -20 });

  // Hand pose blender interpolates wrist rotation & finger curls cleanly
  const neutralHand = {
    wristBendDeg: 0,
    wristRotateDeg: 0,
    wristTiltDeg: 0,
    fingerBend: 0,
    thumbBend: 0,
    indexBend: 0,
    middleBend: 0,
    ringBend: 0,
    pinkyBend: 0,
    splay: 0,
  };
  const midHand = blendHandPose(neutralHand, saved.savedHandPose!, 0.5);
  assert.equal(midHand.wristRotateDeg, -47.5);
  assert.equal(midHand.fingerBend, 0.225);
});

test('lookupCustomJoinWithMirrorFallback prefers exact join and mirrors opposite side when missing', () => {
  const rightJoin = {
    anchorId: 'rightCheek' as const,
    limbId: 'rightHand' as const,
    offsetCharLocal: [-0.03, 0.015, 0.04] as [number, number, number],
    poleAncestorLocal: [-0.6, -0.75, 0.25] as [number, number, number],
    wristPose: { rxDeg: 18, ryDeg: 42, rzDeg: -16 },
    savedAt: 1000,
  };
  const mapOnlyRight = {
    [getCustomJoinKey('rightCheek', 'rightHand')]: rightJoin,
  };

  // Exact hit
  const exactHit = lookupCustomJoinWithMirrorFallback(mapOnlyRight, 'rightCheek', 'rightHand');
  assert.ok(exactHit);
  assert.equal(exactHit.mirrored, false);
  assert.equal(exactHit.join, rightJoin);

  // Opposite side falls back to mirrored join
  const mirrorHit = lookupCustomJoinWithMirrorFallback(mapOnlyRight, 'leftCheek', 'leftHand');
  assert.ok(mirrorHit);
  assert.equal(mirrorHit.mirrored, true);
  assert.equal(mirrorHit.join.anchorId, 'leftCheek');
  assert.equal(mirrorHit.join.limbId, 'leftHand');
  assert.deepEqual(mirrorHit.join.offsetCharLocal, [0.03, 0.015, 0.04]);
  assert.deepEqual(mirrorHit.join.wristPose, { rxDeg: 18, ryDeg: -42, rzDeg: 16 });

  // Unrelated anchor returns null
  assert.equal(lookupCustomJoinWithMirrorFallback(mapOnlyRight, 'nose', 'rightHand'), null);

  // When both sides exist, exact left join beats mirrored right join
  const leftJoin = {
    ...mirrorHit.join,
    offsetCharLocal: [0.09, 0.02, 0.05] as [number, number, number],
  };
  const mapBoth = {
    ...mapOnlyRight,
    [getCustomJoinKey('leftCheek', 'leftHand')]: leftJoin,
  };
  const bothLeftHit = lookupCustomJoinWithMirrorFallback(mapBoth, 'leftCheek', 'leftHand');
  assert.ok(bothLeftHit);
  assert.equal(bothLeftHit.mirrored, false);
  assert.deepEqual(bothLeftHit.join.offsetCharLocal, [0.09, 0.02, 0.05]);
});

test('custom facial anchorOffsets shift nose forward for a muzzle and mirror raised ears symmetrically', () => {
  assert.equal(isFacialContactAnchorId('nose'), true);
  assert.equal(isFacialContactAnchorId('leftEar'), true);
  assert.equal(isFacialContactAnchorId('chest'), false);

  // Build mirrored raised ears for a horse character: leftEar shifted +0.04 X and +0.22 Y
  let offsets = buildUpdatedAnchorOffsetsMap(undefined, 'leftEar', [0.04, 0.22, -0.03], true);
  // Push nose forward +0.26 along Z muzzle and drop -0.05 Y
  offsets = buildUpdatedAnchorOffsetsMap(offsets, 'nose', [0, -0.05, 0.26], true);

  assert.ok(offsets);
  assert.deepEqual(offsets.leftEar, [0.04, 0.22, -0.03]);
  assert.deepEqual(offsets.rightEar, [-0.04, 0.22, -0.03]);
  assert.deepEqual(offsets.nose, [0, -0.05, 0.26]);

  const normalizedSnap = normalizeSmartSnapSettings({
    enabled: true,
    targetAnchor: 'nose',
    strength: 1,
    autoCounterbalance: true,
    anchorOffsets: offsets,
  });
  assert.deepEqual(normalizedSnap.anchorOffsets?.rightEar, [-0.04, 0.22, -0.03]);

  const resolve = makeSkeletonResolver();
  const baseNose = new THREE.Vector3();
  const customNose = new THREE.Vector3();
  const norm = new THREE.Vector3();

  resolveContactAnchorWorld('nose', resolve, FWD, RIGHT, UP, 2, baseNose, norm);
  resolveContactAnchorWorld(
    'nose',
    resolve,
    FWD,
    RIGHT,
    UP,
    2,
    customNose,
    norm,
    undefined,
    normalizedSnap.anchorOffsets
  );

  // Scaled by charScale = 2: +0.52m forward Z and -0.10m Y
  assert.ok(Math.abs(customNose.z - baseNose.z - 0.52) < 1e-4);
  assert.ok(Math.abs(customNose.y - baseNose.y - -0.1) < 1e-4);

  // Evaluate Smart Snap magnet near the extended horse muzzle at charScale = 1
  const customNoseS1 = new THREE.Vector3();
  resolveContactAnchorWorld(
    'nose',
    resolve,
    FWD,
    RIGHT,
    UP,
    1,
    customNoseS1,
    norm,
    undefined,
    normalizedSnap.anchorOffsets
  );
  const dragNearMuzzle = evaluateSmartSnapDrag({
    draggedPart: 'rightHand',
    rawTargetWorld: customNoseS1.clone().add(new THREE.Vector3(0.01, 0.01, 0.02)),
    settings: normalizedSnap,
    resolveBoneWorldPos: resolve,
    charForwardWorld: FWD,
    charRightWorld: RIGHT,
    charUpWorld: UP,
    charScale: 1,
    propColliders: [],
    clamped: true,
  });
  assert.equal(dragNearMuzzle.activeAnchorId, 'nose');
  assert.equal(dragNearMuzzle.magnetActive, true);
  assert.ok(
    dragNearMuzzle.snappedWorldPos.z > baseNose.z * 0.5,
    'magnet should lock onto repositioned forward muzzle nose rather than default head sphere'
  );

  // Clearing a paired anchor cleanly clears both sides when mirrorPaired is true
  const clearedEars = buildUpdatedAnchorOffsetsMap(offsets, 'leftEar', [0, 0, 0], true);
  assert.ok(clearedEars);
  assert.equal(clearedEars.leftEar, undefined);
  assert.equal(clearedEars.rightEar, undefined);
  assert.deepEqual(clearedEars.nose, [0, -0.05, 0.26]);
});

test('clearCustomJoinsForAnchor clears stale saved joins on edited pin and its mirrored pair without touching other anchors', () => {
  const sampleJoin = (anchorId: 'mouth' | 'leftEar' | 'rightEar' | 'chin', limbId: 'leftHand' | 'rightHand') => ({
    anchorId,
    limbId,
    offsetCharLocal: [0, -0.25, 0.1] as [number, number, number],
    poleAncestorLocal: [0, -0.8, 0.2] as [number, number, number],
    wristPose: { rxDeg: 10, ryDeg: 0, rzDeg: 0 },
    savedAt: 1000,
  });

  const joins = {
    'mouth:rightHand': sampleJoin('mouth', 'rightHand'),
    'mouth:leftHand': sampleJoin('mouth', 'leftHand'),
    'leftEar:leftHand': sampleJoin('leftEar', 'leftHand'),
    'rightEar:rightHand': sampleJoin('rightEar', 'rightHand'),
    'chin:rightHand': sampleJoin('chin', 'rightHand'),
  };

  // Adjusting midline Mouth clears both leftHand and rightHand joins on Mouth while leaving ears/chin untouched
  const afterMouth = clearCustomJoinsForAnchor(joins, 'mouth', true);
  assert.ok(afterMouth);
  assert.equal(afterMouth['mouth:rightHand'], undefined);
  assert.equal(afterMouth['mouth:leftHand'], undefined);
  assert.ok(afterMouth['leftEar:leftHand']);
  assert.ok(afterMouth['chin:rightHand']);

  // Adjusting leftEar with mirrorPaired clears both leftEar and rightEar joins
  const afterEarsMirrored = clearCustomJoinsForAnchor(afterMouth, 'leftEar', true);
  assert.ok(afterEarsMirrored);
  assert.equal(afterEarsMirrored['leftEar:leftHand'], undefined);
  assert.equal(afterEarsMirrored['rightEar:rightHand'], undefined);
  assert.ok(afterEarsMirrored['chin:rightHand']);

  // Adjusting chin leaves no remaining custom joins -> returns undefined
  const afterAll = clearCustomJoinsForAnchor(afterEarsMirrored, 'chin', false);
  assert.equal(afterAll, undefined);
});









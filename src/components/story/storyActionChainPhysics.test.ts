import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTION_CHAIN_COLORS,
  buildGraspHandPose,
  computeActionChainTotalSec,
  computeThrowReleaseOrigin,
  resolveActionChainLinks,
  solveThrowBallistics,
} from './storyActionChainPhysics';
import {
  createDefaultPinPathPlan,
  synthesizePinPathAnimation,
} from './storyPinPathPlanner';
import * as THREE from 'three';
import {
  applyPickUpReachIK,
  evaluatePickUpReachWeights,
} from '../../three/story/storyFullBodyIK';
import {
  buildThrowPoseFrames,
  THROW_RELEASE_U,
} from './storyLocomotionMotion';
import {
  evaluateActionDesignerFrame,
  getActionPresetById,
} from './storyActionDesigner';
import type { StoryPuppetPartId, StorySceneItem } from '../../types/story';

const TEST_CHAR: StorySceneItem = {
  id: 'char_thrower',
  name: 'Thrower',
  kind: 'character',
  position: [0, 0, 0],
  rotationDeg: [0, 0, 0],
  scale: [1, 1, 1],
  visible: true,
  locked: false,
  animSlot: 'idle',
  animSpeed: 1,
  clipStart: 0,
  clipDuration: 1,
  loop: true,
  volume: 1,
  keyframes: [],
};

test('solveThrowBallistics lands precisely at flat, uphill, and downhill pinned targets', () => {
  const cases: Array<{ from: [number, number, number]; target: [number, number, number]; arc: number }> = [
    { from: [0, 1.32, 0], target: [4, 0, 3], arc: 32 },
    { from: [0, 1.32, 0], target: [0, 2.8, 5], arc: 40 },
    { from: [1, 2.0, -1], target: [-4, 0.2, 4], arc: 22 },
  ];

  for (const c of cases) {
    const res = solveThrowBallistics({
      fromPos: c.from,
      targetPos: c.target,
      arcHeightDeg: c.arc,
    });
    const t = res.flightDurationSec;
    const g = res.gravity;
    const landX = res.fromPos[0] + res.velocity[0] * t;
    const landY = res.fromPos[1] + res.velocity[1] * t - 0.5 * g * t * t;
    const landZ = res.fromPos[2] + res.velocity[2] * t;

    assert.ok(Math.abs(landX - c.target[0]) < 0.03, `X miss: ${landX} vs ${c.target[0]}`);
    assert.ok(Math.abs(landY - c.target[1]) < 0.03, `Y miss: ${landY} vs ${c.target[1]}`);
    assert.ok(Math.abs(landZ - c.target[2]) < 0.03, `Z miss: ${landZ} vs ${c.target[2]}`);
    assert.ok(res.peakY > Math.max(c.from[1], c.target[1]), 'Peak should exceed both start and target');
    assert.ok(res.estimatedForceN > 0 && res.speedMps > 0, 'Speed and force should be positive');
    assert.ok(res.sampledArcPoints.length >= 9, 'Should generate sampled arc points for 3D preview');
  }
});

test('buildGraspHandPose transitions from open grasp to closed grip to splayed release', () => {
  const open = buildGraspHandPose('open');
  const closed = buildGraspHandPose('closed');
  const release = buildGraspHandPose('release');

  assert.ok(closed.indexBend > open.indexBend + 0.5, 'Closed grip should curl index finger sharply');
  assert.ok(closed.thumbBend > open.thumbBend + 0.4, 'Closed grip should close thumb');
  assert.ok(release.indexBend < closed.indexBend - 0.6, 'Release pose should open fingers');
  assert.ok((release.splay ?? 0) > (closed.splay ?? 0), 'Release pose should splay fingers wider than closed grip');
});

test('resolveActionChainLinks assigns distinct colors and sums pause gaps accurately', () => {
  const links = resolveActionChainLinks({
    plan: {
      endAction: 'throw',
      redTargetItemId: 'prop_rock',
      actionHand: 'left',
      pauseBeforePickUpSec: 0.4,
      pauseBeforeThrowSec: 0.6,
      throwTargetPos: [2, 0.5, 6],
    },
    walkDurationSec: 2.0,
    pickUpDurationSec: 1.0,
    throwDurationSec: 0.8,
    targetPropName: 'Rock',
  });

  assert.equal(links.length, 3);
  assert.equal(links[0].colorHex, ACTION_CHAIN_COLORS.walk);
  assert.equal(links[1].colorHex, ACTION_CHAIN_COLORS.pickUp);
  assert.equal(links[2].colorHex, ACTION_CHAIN_COLORS.throw);
  assert.equal(links[0].pauseAfterSec, 0.4);
  assert.equal(links[1].pauseAfterSec, 0.6);
  assert.equal(links[1].handSide, 'left');
  assert.equal(computeActionChainTotalSec(links), 4.8);
});

test('synthesizePinPathAnimation chains Walk -> Pick Up (left hand closed grasp) -> Throw (release & ballistics)', () => {
  const plan = createDefaultPinPathPlan({
    charItem: TEST_CHAR,
    redTargetPos: [0, 0, 2.5],
    redTargetYawDeg: 0,
    redTargetItemId: 'prop_rock',
    startTimeNorm: 0,
  });
  plan.endAction = 'throw';
  plan.pickupHeight = 'floor';
  plan.actionHand = 'left';
  plan.pauseBeforePickUpSec = 0.3;
  plan.pauseBeforeThrowSec = 0.4;
  plan.throwTargetPos = [3.5, 0.2, 7.5];
  plan.throwArcHeightDeg = 35;

  const baked = synthesizePinPathAnimation({
    item: TEST_CHAR,
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    sampleGroundY: () => 0,
  });

  assert.equal(baked.computed.actionHand, 'left');
  assert.ok(baked.computed.throwPhysics, 'throwPhysics should be solved for pinned target');
  assert.equal(baked.computed.chainLinks.length, 3);

  const pickClip = baked.motionChain.find((s) => /pick up/i.test(s.label));
  const throwClip = baked.motionChain.find((s) => /throw/i.test(s.label));
  assert.ok(pickClip, 'Should emit Pick Up clip');
  assert.ok(throwClip, 'Should emit Throw clip');
  assert.ok(pickClip!.handPoses?.left && pickClip!.handPoses.left.indexBend > 0.7, 'Pick Up should close left hand');
  assert.ok(throwClip!.handPoses?.left && throwClip!.handPoses.left.indexBend < 0.0, 'Throw should open left hand on release');
  assert.ok(throwClip!.startTime! > pickClip!.startTime! + (pickClip!.durationNorm ?? 0), 'Pause gap should separate Pick Up and Throw');
});

test('10ft North Pick Up & Throw: faces North, stops before rock, squats down to rock, stands up, throws North', () => {
  const rockBounds = {
    min: [-0.18, 0, 2.87] as [number, number, number],
    max: [0.18, 0.24, 3.23] as [number, number, number],
    center: [0, 0.12, 3.05] as [number, number, number],
    size: [0.36, 0.24, 0.36] as [number, number, number],
  };

  // Even if redTargetYawDeg starts pointing sideways/toward camera (135 deg),
  // default Pick Up & Throw aligns cleanly with the forward approach vector (North = 0 deg)
  const plan = createDefaultPinPathPlan({
    charItem: TEST_CHAR,
    redTargetPos: [0, 0.24, 3.05],
    redTargetYawDeg: 135,
    redTargetItemId: 'prop_ground_rock',
    startTimeNorm: 0,
  });
  plan.endAction = 'throw';
  plan.pickupHeight = undefined; // Auto-infer from targetBounds
  plan.throwTargetPos = null; // Default: throw straight ahead in facing direction

  const baked = synthesizePinPathAnimation({
    item: TEST_CHAR,
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    targetBounds: rockBounds,
    sampleGroundY: () => 0,
  });

  // 1. Auto-inferred floor height & natural North facing (0 deg)
  assert.equal(baked.computed.pickupHeight, 'floor', 'Low ground rock should auto-infer floor pickup');
  assert.equal(baked.computed.pickupApproachYawDeg, 0, 'Character should approach facing North (0 deg)');
  assert.equal(baked.computed.finalYawDeg, 0, 'Default throw should face exact same North direction (0 deg)');

  // 2. Pre-prop standoff: character stops cleanly BEFORE rock near edge (z = 2.87), NEVER over rock center (3.05)
  assert.ok(
    baked.computed.finalRootPos[2] < rockBounds.min[2] - 0.15,
    `Character must stop before rock near edge (${rockBounds.min[2]}), got z=${baked.computed.finalRootPos[2]}`
  );
  assert.ok(
    baked.computed.finalRootPos[2] > rockBounds.min[2] - 0.85,
    `Character should stop within natural arm reach of rock, got z=${baked.computed.finalRootPos[2]}`
  );

  // 3. Walk clip ends cleanly at walkEndNorm without overlapping Pick Up
  const walkClip = baked.motionChain.find((s) => s.slot === 'walk');
  const reachClip = baked.motionChain.find((s) => /reach/i.test(s.label));
  const pickClip = baked.motionChain.find((s) => /pick up/i.test(s.label));
  const windUpClip = baked.motionChain.find((s) => /wind-up/i.test(s.label));
  const throwClip = baked.motionChain.find((s) => /throw/i.test(s.label));
  assert.ok(walkClip && reachClip && pickClip && windUpClip && throwClip, 'All 5 action clips should be emitted');
  assert.ok(
    (walkClip!.startTime ?? 0) + (walkClip!.durationNorm ?? 0) <= (reachClip!.startTime ?? 1) + 0.002,
    'Walk clip must finish before Reach begins'
  );

  // 4. Finger grasp progression: Open (Reach) -> Closed (Pick Up) -> Closed (Wind-Up) -> Release (Throw)
  assert.ok((reachClip!.handPoses?.right?.indexBend ?? 1) < 0, 'Reach hand must be open');
  assert.ok((pickClip!.handPoses?.right?.indexBend ?? 0) > 0.7, 'Pick Up hand must close on grasp');
  assert.ok((windUpClip!.handPoses?.right?.indexBend ?? 0) > 0.7, 'Wind-Up hand must stay closed holding rock');
  assert.ok((throwClip!.handPoses?.right?.indexBend ?? 1) < 0, 'Throw hand must open on release');

  // 5. Biomechanical squat & stand-up pose keyframes: real hip drop & knee flexion at grab, then full upright stand
  const poseKfs = baked.keyframes.filter((k) => k.kind === 'pose');
  const grabNorm = baked.computed.pickUpGrabNorm!;
  const pickEndNorm = baked.computed.pickUpEndNorm!;
  const grabKf = poseKfs.reduce((best, k) =>
    Math.abs(k.time - grabNorm) < Math.abs(best.time - grabNorm) ? k : best
  );
  const standKf = poseKfs.reduce((best, k) =>
    Math.abs(k.time - pickEndNorm) < Math.abs(best.time - pickEndNorm) ? k : best
  );
  assert.ok((grabKf.puppetPose?.hips?.offsetY ?? 0) < -0.22, 'Floor pickup must actually drop hips into squat');
  assert.ok((grabKf.puppetPose?.rightLowerLeg?.rxDeg ?? 0) > 60, 'Floor pickup must bend knees deeply');
  assert.equal(standKf.puppetPose?.hips?.offsetY ?? 0, 0, 'Character must stand fully back up after grasping rock');

  // 6. Ballistic throw launches strictly North along the exact same facing direction
  assert.ok(baked.computed.throwPhysics, 'Throw physics must be solved');
  assert.ok(Math.abs(baked.computed.throwPhysics!.forwardXZ[0]) < 0.02, 'Throw X should be aligned straight North');
  assert.ok(baked.computed.throwPhysics!.forwardXZ[1] > 0.99, 'Throw Z should point strictly North (+Z)');
});

test('applyPickUpReachIK physically touches a low ground rock while keeping both feet planted flat', () => {
  const weightsAtGrab = evaluatePickUpReachWeights(0.48, 0.48);
  assert.equal(weightsAtGrab.handWeight, 1);
  assert.equal(weightsAtGrab.footWeight, 1);
  assert.equal(evaluatePickUpReachWeights(0.0, 0.48).handWeight, 0);
  assert.equal(evaluatePickUpReachWeights(1.0, 0.48).handWeight, 0);

  // Build minimal humanoid bone rig standing at standoff (z = 2.51, rock at z = 3.05, y = 0.14)
  const charRoot = new THREE.Group();
  charRoot.position.set(0, 0, 2.51);

  const hips = new THREE.Object3D();
  hips.position.set(0, 0.54, 0); // Mid-squat hips height
  charRoot.add(hips);

  const spine = new THREE.Object3D();
  spine.position.set(0, 0.18, 0);
  spine.rotation.x = THREE.MathUtils.degToRad(34);
  hips.add(spine);

  const chest = new THREE.Object3D();
  chest.position.set(0, 0.24, 0);
  spine.add(chest);

  const rightShoulder = new THREE.Object3D();
  rightShoulder.position.set(-0.14, 0.14, 0.02);
  chest.add(rightShoulder);

  const rightUpperArm = new THREE.Object3D();
  rightUpperArm.position.set(-0.06, 0, 0);
  rightShoulder.add(rightUpperArm);

  const rightLowerArm = new THREE.Object3D();
  rightLowerArm.position.set(0, -0.30, 0);
  rightUpperArm.add(rightLowerArm);

  const rightHand = new THREE.Object3D();
  rightHand.position.set(0, -0.28, 0);
  rightLowerArm.add(rightHand);

  const leftUpperLeg = new THREE.Object3D();
  leftUpperLeg.position.set(0.11, -0.04, 0);
  hips.add(leftUpperLeg);
  const leftLowerLeg = new THREE.Object3D();
  leftLowerLeg.position.set(0, -0.40, 0);
  leftUpperLeg.add(leftLowerLeg);
  const leftFoot = new THREE.Object3D();
  leftFoot.position.set(0, -0.38, 0);
  leftLowerLeg.add(leftFoot);

  const rightUpperLeg = new THREE.Object3D();
  rightUpperLeg.position.set(-0.11, -0.04, 0);
  hips.add(rightUpperLeg);
  const rightLowerLeg = new THREE.Object3D();
  rightLowerLeg.position.set(0, -0.40, 0);
  rightUpperLeg.add(rightLowerLeg);
  const rightFoot = new THREE.Object3D();
  rightFoot.position.set(0, -0.38, 0);
  rightLowerLeg.add(rightFoot);

  const boneMap: Record<string, THREE.Object3D> = {
    hips,
    spine,
    chest,
    rightShoulder,
    rightUpperArm,
    rightLowerArm,
    rightHand,
    leftUpperLeg,
    leftLowerLeg,
    leftFoot,
    rightUpperLeg,
    rightLowerLeg,
    rightFoot,
  };

  const rockPos: [number, number, number] = [0, 0.14, 3.05];
  const res = applyPickUpReachIK({
    resolver: {
      resolveBone: (role) => boneMap[role] ?? null,
      charRoot,
    },
    handSide: 'right',
    targetWorldPos: rockPos,
    progressU: 0.48,
    grabU: 0.48,
    groundY: 0,
    keepFeetPlanted: true,
  });

  assert.ok(
    res.handErrorMeters < 0.035,
    `Right hand IK must reach ground rock accurately, got error=${res.handErrorMeters.toFixed(4)}m`
  );
  charRoot.updateMatrixWorld(true);
  const lf = new THREE.Vector3();
  const rf = new THREE.Vector3();
  leftFoot.getWorldPosition(lf);
  rightFoot.getWorldPosition(rf);
  assert.ok(Math.abs(lf.y - 0.06) < 0.03, `Left foot should stay planted on ground, got y=${lf.y.toFixed(3)}`);
  assert.ok(Math.abs(rf.y - 0.06) < 0.03, `Right foot should stay planted on ground, got y=${rf.y.toFixed(3)}`);
});

test('buildThrowPoseFrames moves throwing hand from behind shoulder (wind-up) -> over top -> far forward (release) -> in front across body (follow-through)', () => {
  for (const handSide of ['right', 'left'] as const) {
    const frames = buildThrowPoseFrames({ handSide, arcHeightDeg: 32 });

    // Helper: interpolate puppetPose linearly at arbitrary u in [0, 1] and evaluate live 3D world positions
    const evalHandAtU = (u: number) => {
      const charRoot = new THREE.Group();
      const hips = new THREE.Object3D();
      hips.position.set(0, 0.92, 0);
      charRoot.add(hips);
      const spine = new THREE.Object3D();
      spine.position.set(0, 0.16, 0);
      hips.add(spine);
      const chest = new THREE.Object3D();
      chest.position.set(0, 0.24, 0);
      spine.add(chest);
      const shoulderX = handSide === 'right' ? -0.19 : 0.19;
      const upperArm = new THREE.Object3D();
      upperArm.position.set(shoulderX, 0.12, 0);
      chest.add(upperArm);
      const lowerArm = new THREE.Object3D();
      lowerArm.position.set(0, -0.30, 0);
      upperArm.add(lowerArm);
      const hand = new THREE.Object3D();
      hand.position.set(0, -0.28, 0);
      lowerArm.add(hand);

      // Find surrounding frames
      let f0 = frames[0];
      let f1 = frames[frames.length - 1];
      for (let i = 0; i < frames.length - 1; i++) {
        if (u >= frames[i].u && u <= frames[i + 1].u) {
          f0 = frames[i];
          f1 = frames[i + 1];
          break;
        }
      }
      const span = Math.max(1e-6, f1.u - f0.u);
      const alpha = THREE.MathUtils.clamp((u - f0.u) / span, 0, 1);

      const lerpPart = (part: StoryPuppetPartId) => {
        const a = f0.puppetPose[part] ?? { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 };
        const b = f1.puppetPose[part] ?? { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 };
        return {
          rxDeg: a.rxDeg + (b.rxDeg - a.rxDeg) * alpha,
          ryDeg: a.ryDeg + (b.ryDeg - a.ryDeg) * alpha,
          rzDeg: a.rzDeg + (b.rzDeg - a.rzDeg) * alpha,
          offsetX: a.offsetX + (b.offsetX - a.offsetX) * alpha,
          offsetY: a.offsetY + (b.offsetY - a.offsetY) * alpha,
          offsetZ: a.offsetZ + (b.offsetZ - a.offsetZ) * alpha,
        };
      };

      // Matches ProceduralRigAnimator.applyCharSpaceAdditiveBoneAngles with identity rest quaternions
      const applyCharEuler = (node: THREE.Object3D, rxDeg: number, ryDeg: number, rzDeg: number) => {
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            THREE.MathUtils.degToRad(rxDeg),
            THREE.MathUtils.degToRad(ryDeg),
            THREE.MathUtils.degToRad(rzDeg),
            'XYZ'
          )
        );
        node.quaternion.premultiply(q);
      };

      const pHips = lerpPart('hips');
      const pTorso = lerpPart('torso');
      const armPart: StoryPuppetPartId = handSide === 'right' ? 'rightArm' : 'leftArm';
      const forePart: StoryPuppetPartId = handSide === 'right' ? 'rightLowerArm' : 'leftLowerArm';
      const pArm = lerpPart(armPart);
      const pFore = lerpPart(forePart);

      hips.position.x += pHips.offsetX;
      hips.position.y += pHips.offsetY;
      hips.position.z += pHips.offsetZ;
      applyCharEuler(hips, pHips.rxDeg, pHips.ryDeg, pHips.rzDeg);
      applyCharEuler(spine, pTorso.rxDeg, pTorso.ryDeg, pTorso.rzDeg);
      applyCharEuler(upperArm, pArm.rxDeg, pArm.ryDeg, pArm.rzDeg);
      applyCharEuler(lowerArm, pFore.rxDeg, pFore.ryDeg, pFore.rzDeg);

      charRoot.updateMatrixWorld(true);
      const shoulderPos = new THREE.Vector3();
      const handPos = new THREE.Vector3();
      upperArm.getWorldPosition(shoulderPos);
      hand.getWorldPosition(handPos);
      return { shoulderPos, handPos };
    };

    const carry = evalHandAtU(0.0);
    const drawBack = evalHandAtU(0.18);
    const windUp = evalHandAtU(0.36);
    const midWhip = evalHandAtU(0.45);
    const release = evalHandAtU(THROW_RELEASE_U);
    const followThrough = evalHandAtU(0.74);

    // 1. Carry starts in front of body (+Z)
    assert.ok(
      carry.handPos.z > 0.2,
      `${handSide}: Carry hand must start in front (+Z), got z=${carry.handPos.z.toFixed(3)}`
    );
    // 2. Draw-back pulls hand behind body (-Z)
    assert.ok(
      drawBack.handPos.z < -0.1,
      `${handSide}: Draw-back hand must pull behind (-Z), got z=${drawBack.handPos.z.toFixed(3)}`
    );
    // 3. Full Wind-Up coils hand FAR BEHIND body (-Z) and HIGH (above shoulder)
    assert.ok(
      windUp.handPos.z < -0.22,
      `${handSide}: Wind-up hand must be behind character (-Z), got z=${windUp.handPos.z.toFixed(3)}`
    );
    assert.ok(
      windUp.handPos.y > windUp.shoulderPos.y + 0.05,
      `${handSide}: Wind-up hand must be raised above shoulder, got handY=${windUp.handPos.y.toFixed(3)} vs shoulderY=${windUp.shoulderPos.y.toFixed(3)}`
    );
    // 4. Mid-whip passes HIGH over the top moving forward
    assert.ok(
      midWhip.handPos.y > midWhip.shoulderPos.y + 0.1,
      `${handSide}: Mid-whip must sweep over top, got handY=${midWhip.handPos.y.toFixed(3)} vs shoulderY=${midWhip.shoulderPos.y.toFixed(3)}`
    );
    assert.ok(
      midWhip.handPos.z > windUp.handPos.z + 0.15,
      `${handSide}: Mid-whip must accelerate forward from wind-up`
    );
    // 5. Release extends hand FAR FORWARD (+Z) and HIGH in throw direction
    assert.ok(
      release.handPos.z > 0.42,
      `${handSide}: Release hand must be far forward (+Z), got z=${release.handPos.z.toFixed(3)}`
    );
    assert.ok(
      release.handPos.y > release.shoulderPos.y,
      `${handSide}: Release hand must be above shoulder height, got handY=${release.handPos.y.toFixed(3)} vs shoulderY=${release.shoulderPos.y.toFixed(3)}`
    );
    // 6. Follow-through stays IN FRONT of body (+Z) and sweeps downward — NEVER ending behind the character!
    assert.ok(
      followThrough.handPos.z > 0.18,
      `${handSide}: Follow-through hand must end IN FRONT (+Z), never behind, got z=${followThrough.handPos.z.toFixed(3)}`
    );
    assert.ok(
      followThrough.handPos.y < release.handPos.y - 0.3,
      `${handSide}: Follow-through hand must sweep downward from release`
    );
  }
});

test('saved Action Designer defaults for Overhand Throw and Pick Up drive Action Chain duration, release timing, and sculpted poses', () => {
  const throwPreset = getActionPresetById('throwObject');
  assert.equal(throwPreset.id, 'throwObject', 'Overhand Throw must be registered in Action Designer');
  assert.equal(throwPreset.category, 'manipulate');

  // Verify live Action Designer throw evaluation coils back then releases forward
  const defaultMetrics = {
    standingHipsY: 0.88,
    standingButtLocal: [0, 0.8, -0.09] as [number, number, number],
    sittingButtLocal: [0, 0.12, -0.02] as [number, number, number],
    legLengthMeters: 0.78,
    scaleY: 1,
  };
  const windFrame = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: throwPreset.params.phaseEntryEnd,
    metrics: defaultMetrics,
    propHeightMeters: 0.16,
    propDepthMeters: 0.18,
  });
  const relFrame = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: throwPreset.params.phasePeakEnd,
    metrics: defaultMetrics,
    propHeightMeters: 0.16,
    propDepthMeters: 0.18,
  });
  assert.ok((windFrame.bones.spine?.[1] ?? 0) < -20, 'Action Designer Throw wind-up must coil torso open toward throwing arm');
  assert.ok((relFrame.bones.spine?.[1] ?? 0) > 15, 'Action Designer Throw release must whip torso forward');

  // Create customized saved defaults: longer 1.6s throw, later release at 0.68, plus custom torsoLean sculpt key
  const customThrowDefault = {
    ...throwPreset.params,
    durationSec: 1.6,
    phasePeakEnd: 0.68,
    propCarry: { hand: 'rightHand' as const, grabTime: 0, releaseTime: 0.68 },
    customKeys: [
      {
        id: 'ck_release_boost',
        time: 0.68,
        delta: { torsoLean: 24, leadArmLift: 15 },
      },
    ],
  };

  const plan = createDefaultPinPathPlan({
    charItem: TEST_CHAR,
    redTargetPos: [0, 0, 3.05],
    redTargetItemId: 'prop_rock',
  });
  plan.endAction = 'throw';
  plan.actionHand = 'right';
  plan.throwDistance = 5.0;

  const bakedDefault = synthesizePinPathAnimation({
    item: TEST_CHAR,
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    actionDesignerOverrides: {},
  });
  const bakedCustom = synthesizePinPathAnimation({
    item: TEST_CHAR,
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    actionDesignerOverrides: { throwObject: customThrowDefault },
  });

  const defaultThrowLink = bakedDefault.computed.chainLinks.find((l) => l.kind === 'throw');
  const customThrowLink = bakedCustom.computed.chainLinks.find((l) => l.kind === 'throw');
  assert.ok(defaultThrowLink && customThrowLink);
  assert.ok(
    Math.abs(customThrowLink!.durationSec - 1.6) < 0.05,
    `Custom Throw default duration (1.6s) must apply to Action Chain, got ${customThrowLink!.durationSec}`
  );
  assert.ok(
    customThrowLink!.durationSec > defaultThrowLink!.durationSec + 0.4,
    'Custom Throw default should extend throw clip duration'
  );

  // Verify release timing shifted to match custom 0.68 release fraction
  const customRelU =
    ((bakedCustom.computed.throwReleaseNorm ?? 0) - (bakedCustom.computed.throwStartNorm ?? 0)) /
    Math.max(1e-4, (bakedCustom.computed.throwEndNorm ?? 1) - (bakedCustom.computed.throwStartNorm ?? 0));
  assert.ok(
    Math.abs(customRelU - 0.68) < 0.04,
    `Custom release timing (0.68) must sync rock release norm, got u=${customRelU.toFixed(3)}`
  );

  // Verify sculpted torso lean (+24°) baked into the release pose keyframe
  const relKf = bakedCustom.keyframes
    .filter((k) => k.kind === 'pose')
    .reduce((best, k) =>
      Math.abs(k.time - (bakedCustom.computed.throwReleaseNorm ?? 0)) <
      Math.abs(best.time - (bakedCustom.computed.throwReleaseNorm ?? 0))
        ? k
        : best
    );
  assert.ok(
    (relKf.puppetPose?.torso?.rxDeg ?? 0) > 30,
    `Sculpted torsoLean boost must appear in baked Throw release keyframe, got rx=${relKf.puppetPose?.torso?.rxDeg}`
  );
});

test('computeThrowReleaseOrigin matches Three.js right-handed character coordinates (+X left, -X right at yaw=0)', () => {
  const rightHand = computeThrowReleaseOrigin([0, 0, 0], 0, 'right');
  const leftHand = computeThrowReleaseOrigin([0, 0, 0], 0, 'left');
  assert.ok(rightHand[0] < 0, `Right hand at yaw=0 must be on -X side, got ${rightHand[0]}`);
  assert.ok(leftHand[0] > 0, `Left hand at yaw=0 must be on +X side, got ${leftHand[0]}`);
  assert.ok(rightHand[2] > 0 && leftHand[2] > 0, 'Release origin must be in front (+Z) of character');
});


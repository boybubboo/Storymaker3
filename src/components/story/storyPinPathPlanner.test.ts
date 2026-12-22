import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultLivingLife, type StorySceneItem } from '../../types/maker';
import {
  computePinPathPlanPreview,
  createDefaultPinPathPlan,
  DEFAULT_CHARACTER_PIN_METRICS,
  normalizeSignedDeg,
  resolvePinAnchorLocals,
  rotateLocalOffsetByYaw,
  suggestObstacleDetourWaypoint,
  synthesizePinPathAnimation,
  unwrapAngleDeg,
} from './storyPinPathPlanner';

function approx(actual: number, expected: number, eps = 1e-3, label = 'value') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected} (+/-${eps}), got ${actual}`
  );
}

function makeTestCharacter(overrides: Partial<StorySceneItem> = {}): StorySceneItem {
  return {
    id: 'char_hero',
    name: 'Hero',
    kind: 'character',
    position: [-2, 0, -2],
    rotationDeg: [0, 20, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    animSlot: 'idle',
    animSpeed: 1,
    clipStart: 0,
    clipDuration: 1,
    loop: true,
    volume: 1,
    keyframes: [
      {
        id: 'kf_0',
        time: 0,
        kind: 'transform',
        position: [-2, 0, -2],
        rotationDeg: [0, 20, 0],
        scale: [1, 1, 1],
      },
    ],
    livingLife: createDefaultLivingLife(),
    ...overrides,
  };
}

test('unwrapAngleDeg always takes shortest angular delta without 360deg wrap jumps', () => {
  approx(unwrapAngleDeg(170, -170), 190, 1e-4, '170 -> -170');
  approx(unwrapAngleDeg(-170, 170), -190, 1e-4, '-170 -> 170');
  approx(unwrapAngleDeg(15, 25), 25, 1e-4, '15 -> 25');
  approx(unwrapAngleDeg(350, 10), 370, 1e-4, '350 -> 10');
});

test('suggestObstacleDetourWaypoint detours around log when starting behind it', () => {
  const detour = suggestObstacleDetourWaypoint({
    startXZ: [0, -2.5],
    approachXZ: [0, 0.56],
    redXZ: [0, 0],
    targetBounds: {
      min: [-1.1, 0, -0.3],
      max: [1.1, 0.45, 0.3],
      center: [0, 0.225, 0],
      size: [2.2, 0.45, 0.6],
    },
  });
  assert.notEqual(detour, null);
  assert.ok(Math.abs(detour![0]) > 0.5, 'detour should step around log side');

  const clear = suggestObstacleDetourWaypoint({
    startXZ: [0, 2.5],
    approachXZ: [0, 0.56],
    redXZ: [0, 0],
    targetBounds: {
      min: [-1.1, 0, -0.3],
      max: [1.1, 0.45, 0.3],
      center: [0, 0.225, 0],
      size: [2.2, 0.45, 0.6],
    },
  });
  assert.equal(clear, null);
});

test('aligns Green Butt Cross flush onto Red Log Cross with exact world contact and F/B/L/R yaw', () => {
  const charItem = makeTestCharacter({ position: [1.5, 0, 2.2] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0.25, 0.48, -0.4],
    redTargetYawDeg: 35,
    redTargetItemId: 'prop_log',
    startTimeNorm: 0.05,
  });
  plan.greenYawOffsetDeg = 10;

  const computed = computePinPathPlanPreview({
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 8,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
  });

  approx(normalizeSignedDeg(computed.finalYawDeg), 25, 1e-3, 'finalYawDeg');

  const { finalPoseContactLocal } = resolvePinAnchorLocals(plan, DEFAULT_CHARACTER_PIN_METRICS);
  const rotated = rotateLocalOffsetByYaw(finalPoseContactLocal, computed.finalYawDeg);
  const worldContact: [number, number, number] = [
    computed.finalRootPos[0] + rotated[0],
    computed.finalRootPos[1] + rotated[1],
    computed.finalRootPos[2] + rotated[2],
  ];

  approx(worldContact[0], plan.redTargetPos[0], 0.005, 'worldContact.x');
  approx(worldContact[1], plan.redTargetPos[1], 0.005, 'worldContact.y');
  approx(worldContact[2], plan.redTargetPos[2], 0.005, 'worldContact.z');

  // Approach spot stands forward of final root along finalYawDeg (+Z rotated)
  const yawRad = (computed.finalYawDeg * Math.PI) / 180;
  const expectedDx = Math.sin(yawRad) * plan.approachDistance;
  const expectedDz = Math.cos(yawRad) * plan.approachDistance;
  approx(computed.approachPos[0] - computed.finalRootPos[0], expectedDx, 0.005, 'approach dx');
  approx(computed.approachPos[2] - computed.finalRootPos[2], expectedDz, 0.005, 'approach dz');
});

test('bakes continuous keyframes and autoTravel:false motionChain ending in sit', () => {
  const charItem = makeTestCharacter({ position: [-2.4, 0, -1.8], rotationDeg: [0, 175, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0.44, 0],
    redTargetYawDeg: 0,
    redTargetItemId: null,
    startTimeNorm: 0.04,
  });
  plan.locomotionStyle = 'optimistic';

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
  });

  assert.ok(result.computed.walkGait, 'optimistic walkGait should be attached');
  assert.ok(result.keyframes.length >= 5, 'should generate multi-point spline keyframes');

  // Monotonic times and no large per-step yaw flips
  for (let i = 1; i < result.keyframes.length; i++) {
    assert.ok(result.keyframes[i].time >= result.keyframes[i - 1].time);
    const yawStep = Math.abs(
      result.keyframes[i].rotationDeg[1] - result.keyframes[i - 1].rotationDeg[1]
    );
    assert.ok(yawStep < 180, `yaw jump ${yawStep} must stay unwrapped`);
  }

  const lastKf = result.keyframes[result.keyframes.length - 1];
  approx(lastKf.position[0], result.computed.finalRootPos[0], 0.002, 'lastKf.x');
  approx(lastKf.position[1], result.computed.finalRootPos[1], 0.002, 'lastKf.y');
  approx(lastKf.position[2], result.computed.finalRootPos[2], 0.002, 'lastKf.z');

  const walkStep = result.motionChain.find((s) => s.slot === 'walk');
  const sitStep = result.motionChain.find((s) => s.slot === 'sit');
  assert.ok(walkStep, 'walkStep should exist');
  assert.equal(walkStep?.autoTravel, false);
  assert.ok(walkStep?.walkGait, 'walkStep should include walkGait');
  assert.ok(sitStep, 'sitStep should exist');
  assert.ok((sitStep?.startTime ?? 0) >= (walkStep?.startTime ?? 0));
});

test('Phase 1 forest glade: run -> hopOver fallen log -> decelerate -> sit with lap preset', () => {
  const charItem = makeTestCharacter({ position: [-4, 0, 0], rotationDeg: [0, 90, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [1.0, 0.46, 0],
    redTargetYawDeg: -90,
    redTargetItemId: 'prop_seat_log',
    startTimeNorm: 0.02,
  });
  plan.locomotionStyle = 'run';
  plan.obstacleActionMode = 'hopOver';
  plan.obstacleClearance = 0.18;
  plan.autoDecelerateToSit = true;
  plan.autoSeatedPreset = 'handsToLap';
  plan.stepOverItemIds = ['prop_fallen_log'];

  const fallenLog = {
    min: [-1.5, 0, -1.2] as [number, number, number],
    max: [-0.9, 0.48, 1.2] as [number, number, number],
    center: [-1.2, 0.24, 0] as [number, number, number],
    size: [0.6, 0.48, 2.4] as [number, number, number],
  };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 8,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [fallenLog],
    sampleGroundY: () => 0,
  });

  assert.equal(result.computed.obstacleSpans.length, 1, 'should detect one crossing span');
  assert.equal(result.computed.obstacleActionMode, 'hopOver');
  assert.equal(result.computed.decelerationActive, true, 'run -> sit should activate deceleration');

  const peakY = Math.max(...result.computed.walkPathPoints.map((p) => p[1]));
  assert.ok(
    peakY >= fallenLog.max[1] + 0.18 - 0.02,
    `expected hop peakY >= ${fallenLog.max[1] + 0.18}, got ${peakY}`
  );

  // Verify motionChain sequence: run -> jump -> walk (slowdown) -> sit
  const runIdx = result.motionChain.findIndex((s) => s.slot === 'run');
  const jumpIdx = result.motionChain.findIndex((s) => s.slot === 'jump');
  const walkIdx = result.motionChain.findIndex((s) => s.slot === 'walk');
  const sitIdx = result.motionChain.findIndex((s) => s.slot === 'sit');

  assert.ok(runIdx >= 0, 'run segment should exist');
  assert.ok(jumpIdx > runIdx, 'jump segment should follow run segment');
  assert.ok(walkIdx > jumpIdx, 'walk slowdown segment should follow jump segment');
  assert.ok(sitIdx > walkIdx, 'sit segment should follow walk slowdown segment');

  const jumpStep = result.motionChain[jumpIdx];
  assert.ok(jumpStep.puppetPose, 'hopOver jump step should carry puppetPose');

  const sitStep = result.motionChain[sitIdx];
  assert.ok(sitStep.puppetPose, 'sit step should include auto seated lap puppetPose');
  assert.ok(sitStep.handPoses, 'sit step should include auto seated lap handPoses');

  // Monotonic step startTimes and keyframes
  for (let i = 1; i < result.motionChain.length; i++) {
    assert.ok(
      (result.motionChain[i].startTime ?? 0) >= (result.motionChain[i - 1].startTime ?? 0),
      'motionChain startTimes must be monotonic'
    );
  }
  for (let i = 1; i < result.keyframes.length; i++) {
    assert.ok(result.keyframes[i].time >= result.keyframes[i - 1].time);
    const yawStep = Math.abs(
      result.keyframes[i].rotationDeg[1] - result.keyframes[i - 1].rotationDeg[1]
    );
    assert.ok(yawStep < 180, `yaw jump ${yawStep} must stay unwrapped`);
  }
});

test('Phase 1 vaultOver creates arc clearance and vault pose', () => {
  const charItem = makeTestCharacter({ position: [-3.5, 0, 0], rotationDeg: [0, 90, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [1.5, 0, 0],
    redTargetYawDeg: 90,
    redTargetItemId: null,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.anchorPart = 'feet';
  plan.locomotionStyle = 'run';
  plan.obstacleActionMode = 'vaultOver';
  plan.obstacleClearance = 0.22;
  plan.stepOverItemIds = ['prop_log'];

  const obstacle = {
    min: [-1.3, 0, -1.0] as [number, number, number],
    max: [-0.7, 0.55, 1.0] as [number, number, number],
    center: [-1.0, 0.275, 0] as [number, number, number],
    size: [0.6, 0.55, 2.0] as [number, number, number],
  };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [obstacle],
    sampleGroundY: () => 0,
  });

  assert.equal(result.computed.obstacleSpans.length, 1);
  assert.equal(result.computed.obstacleActionMode, 'vaultOver');
  const peakY = Math.max(...result.computed.walkPathPoints.map((p) => p[1]));
  assert.ok(
    peakY >= obstacle.max[1] + 0.22 - 0.02,
    `expected vault peakY >= ${obstacle.max[1] + 0.22}, got ${peakY}`
  );
  const jumpStep = result.motionChain.find((s) => s.slot === 'jump');
  assert.ok(jumpStep && jumpStep.puppetPose, 'vaultOver should emit jump step with puppetPose');
});

test('Phase 1 goAround detours around obstacle with zero vertical crossing spans', () => {
  const charItem = makeTestCharacter({ position: [-3.2, 0, 0], rotationDeg: [0, 90, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [2.2, 0, 0],
    redTargetYawDeg: 90,
    redTargetItemId: null,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.anchorPart = 'feet';
  plan.obstacleActionMode = 'goAround';
  plan.stepOverItemIds = ['prop_rock'];

  const obstacle = {
    min: [-0.9, 0, -0.7] as [number, number, number],
    max: [0.1, 0.9, 0.7] as [number, number, number],
    center: [-0.4, 0.45, 0] as [number, number, number],
    size: [1.0, 0.9, 1.4] as [number, number, number],
  };

  const computed = computePinPathPlanPreview({
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [obstacle],
    sampleGroundY: () => 0,
  });

  assert.equal(computed.obstacleSpans.length, 0, 'goAround should produce zero crossing spans');
  assert.notEqual(computed.autoDetourWaypoint, null, 'goAround should generate a detour waypoint');
  assert.ok(
    Math.abs(computed.autoDetourWaypoint![1]) > 0.5,
    'detour waypoint should route sideways around obstacle'
  );
});

test('Phase 1 autoSeatedPreset=none omits lap pose and computes sloped ground delta', () => {
  const charItem = makeTestCharacter({ position: [-2.0, 0, 0], rotationDeg: [0, 90, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0.46, 0],
    redTargetYawDeg: 0,
    redTargetItemId: null,
    startTimeNorm: 0,
  });
  plan.autoSeatedPreset = 'none';

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    sampleGroundY: (_x, z) => (z > 0.2 ? 0.1 : 0.25),
  });

  const sitStep = result.motionChain.find((s) => s.slot === 'sit');
  assert.ok(sitStep, 'sit step should exist');
  assert.equal(sitStep?.puppetPose, undefined, 'none preset should omit puppetPose');
  assert.equal(sitStep?.handPoses, undefined, 'none preset should omit handPoses');
  approx(result.computed.seatedGroundSlopeDelta, -0.15, 0.01, 'seatedGroundSlopeDelta');
});


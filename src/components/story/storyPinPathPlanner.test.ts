import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultLivingLife, type StorySceneItem } from '../../types/maker';
import {
  computePinPathPlanPreview,
  computeStepOverPreviewFootprints,
  computeWalkApproachStrideFit,
  createDefaultPinPathPlan,
  DEFAULT_CHARACTER_PIN_METRICS,
  normalizeSignedDeg,
  resolvePinAnchorLocals,
  rotateLocalOffsetByYaw,
  suggestObstacleDetourWaypoint,
  synthesizePinPathAnimation,
  unwrapAngleDeg,
} from './storyPinPathPlanner';
import {
  assessObstacleClearance,
  resolveEffectiveTurnStepHeight,
} from './storyLocomotionMotion';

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

test('customGait, walkDirection backward, turnStyle pivot, and seatShiftX are honored', () => {
  const charItem = makeTestCharacter({ position: [0, 0, 2.5], rotationDeg: [0, 0, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0.45, 0],
    redTargetYawDeg: 0,
    redTargetItemId: 'prop_log',
    startTimeNorm: 0,
  });
  plan.walkDirection = 'backward';
  plan.turnStyle = 'pivot';
  plan.seatSpotPreset = 'left';
  plan.seatShiftX = -0.45;
  plan.customGait = { stepLength: 0.75, kneeLift: 1.4, posture: 0.25 };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    sampleGroundY: () => 0,
  });

  assert.equal(result.computed.walkDirection, 'backward');
  assert.equal(result.computed.turnStyle, 'pivot');
  approx(result.computed.walkGait?.stepLength ?? 0, 0.75, 0.01, 'customGait.stepLength');
  approx(result.computed.walkGait?.kneeLift ?? 0, 1.4, 0.01, 'customGait.kneeLift');
  approx(result.computed.finalRootPos[0], -0.45, 0.01, 'seatShiftX applied along X when yaw=0');

  const walkStep = result.motionChain.find((s) => s.slot === 'walk');
  assert.ok(walkStep?.actionSettings, 'walk step should carry actionSettings');
  assert.equal(walkStep?.actionSettings?.turnStyle, 'pivot');
});

test('endAction pickUp and throw emit dedicated end clips with height/distance settings', () => {
  const charItem = makeTestCharacter({ position: [0, 0, 2.0], rotationDeg: [0, 180, 0] });
  const pickPlan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0, 0],
    redTargetYawDeg: 180,
    redTargetItemId: 'prop_ball',
    startTimeNorm: 0,
  });
  pickPlan.endAction = 'pickUp';
  pickPlan.anchorPart = 'feet';
  pickPlan.pickupHeight = 'floor';

  const pickRes = synthesizePinPathAnimation({
    item: charItem,
    plan: pickPlan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    sampleGroundY: () => 0,
  });
  assert.equal(pickRes.computed.pickupHeight, 'floor');
  const pickClip = pickRes.motionChain.find((s) => /pick/i.test(s.label));
  assert.ok(pickClip, 'pickUp end action should emit a pick-up clip');
  assert.equal(pickClip?.actionSettings?.pickupHeight, 'floor');

  const throwPlan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0, 0],
    redTargetYawDeg: 180,
    redTargetItemId: 'prop_ball',
    startTimeNorm: 0,
  });
  throwPlan.endAction = 'throw';
  throwPlan.anchorPart = 'feet';
  throwPlan.throwDistance = 7.5;
  throwPlan.throwArcHeightDeg = 42;

  const throwRes = synthesizePinPathAnimation({
    item: charItem,
    plan: throwPlan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    sampleGroundY: () => 0,
  });
  assert.equal(throwRes.computed.throwDistance, 7.5);
  assert.equal(throwRes.computed.throwArcHeightDeg, 42);
  const throwClip = throwRes.motionChain.find((s) => /throw/i.test(s.label));
  assert.ok(throwClip, 'throw end action should emit a throw clip');
  assert.equal(throwClip?.actionSettings?.throwDistance, 7.5);
});

test('assessObstacleClearance classifies clearable, tight, tooTall, and tooWide props vs leg length', () => {
  const lowCurb = assessObstacleClearance({
    bounds: {
      min: [-0.8, 0, -0.18],
      max: [0.8, 0.22, 0.18],
      center: [0, 0.11, 0],
      size: [1.6, 0.22, 0.36],
    },
    legLengthMeters: 0.78,
  });
  assert.equal(lowCurb.status, 'clearable');
  assert.equal(lowCurb.recommendedMode, 'stepOver');

  const medLog = assessObstacleClearance({
    bounds: {
      min: [-1, 0, -0.24],
      max: [1, 0.41, 0.24],
      center: [0, 0.205, 0],
      size: [2, 0.41, 0.48],
    },
    legLengthMeters: 0.78,
  });
  assert.equal(medLog.status, 'tight');
  assert.equal(medLog.recommendedMode, 'stepOver');

  const tallBarrier = assessObstacleClearance({
    bounds: {
      min: [-1, 0, -0.25],
      max: [1, 0.62, 0.25],
      center: [0, 0.31, 0],
      size: [2, 0.62, 0.5],
    },
    legLengthMeters: 0.78,
  });
  assert.equal(tallBarrier.status, 'tooTall');
  assert.equal(tallBarrier.recommendedMode, 'hopOver');

  const widePitWall = assessObstacleClearance({
    bounds: {
      min: [-1, 0, -0.6],
      max: [1, 0.26, 0.6],
      center: [0, 0.13, 0],
      size: [2, 0.26, 1.2],
    },
    legLengthMeters: 0.78,
  });
  assert.equal(widePitWall.status, 'tooWide');
  assert.equal(widePitWall.recommendedMode, 'vaultOver');
});

test('4-phase foot-lock stepOver keeps rear foot anchored while lead foot climbs with toes up, then tucks rear leg over', () => {
  const charItem = makeTestCharacter({ position: [0, 0, -2.5], rotationDeg: [0, 0, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0, 2.5],
    redTargetYawDeg: 0,
    redTargetItemId: null,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.anchorPart = 'feet';
  plan.obstacleActionMode = 'stepOver';
  plan.stepOverItemIds = ['prop_curb'];
  plan.stepOverLiftScale = 1.1;
  plan.stepOverStrideMargin = 0.22;

  const lowCurb = {
    min: [-1.0, 0, -0.15] as [number, number, number],
    max: [1.0, 0.24, 0.15] as [number, number, number],
    center: [0, 0.12, 0] as [number, number, number],
    size: [2.0, 0.24, 0.3] as [number, number, number],
  };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [lowCurb],
    sampleGroundY: () => 0,
  });

  // Grounded walk path (no cartoon sky-floating over a low curb)
  const peakY = Math.max(...result.computed.walkPathPoints.map((p) => p[1]));
  assert.ok(peakY <= 0.05, `low curb step-over should stay grounded, got peakY=${peakY}`);

  const stepPoses = result.keyframes.filter((k) => k.kind === 'pose' && k.puppetPose?.leftLeg);
  assert.ok(stepPoses.length >= 6, `expected 4-phase step-over frames, got ${stepPoses.length}`);

  const plannedLead = result.computed.obstacleSpans[0]?.approachStrideFit?.leadSide ?? 'left';
  const leadLegKey = plannedLead === 'left' ? 'leftLeg' : 'rightLeg';
  const leadFootKey = plannedLead === 'left' ? 'leftFoot' : 'rightFoot';
  const trailLegKey = plannedLead === 'left' ? 'rightLeg' : 'leftLeg';
  const trailLowerKey = plannedLead === 'left' ? 'rightLowerLeg' : 'leftLowerLeg';
  const trailFootKey = plannedLead === 'left' ? 'rightFoot' : 'leftFoot';

  // Phase 2: Exact planned lead leg climbs high with toes pitched up while rear foot stays anchored behind
  const climbPose = stepPoses.find(
    (k) =>
      (k.puppetPose?.[leadLegKey]?.rxDeg ?? 0) <= -35 &&
      (k.puppetPose?.[leadFootKey]?.rxDeg ?? 0) <= -8 &&
      (k.puppetPose?.[trailLegKey]?.rxDeg ?? 0) >= 10
  );
  assert.ok(climbPose, `expected climb phase with high ${plannedLead} lead leg, toes-up ankle, and anchored rear foot`);

  // Phase 4: Rear foot bends tightly backward & pulls over top after lead foot plants
  const tuckPose = stepPoses.find(
    (k) =>
      (k.puppetPose?.[leadLegKey]?.rxDeg ?? 0) >= 0 &&
      (k.puppetPose?.[trailLowerKey]?.rxDeg ?? 0) >= 58 &&
      (k.puppetPose?.[trailFootKey]?.rxDeg ?? 0) >= 12
  );
  assert.ok(tuckPose, 'expected rear-foot release & knee-tuck clearance phase');
  assert.ok(
    stepPoses.every((k) => (k.puppetPose?.hips?.offsetY ?? 0) <= 0.001),
    'grounded step-over must never emit positive hip offsetY'
  );

  // Tall obstacle in stepOver mode must still keep root grounded (only hopOver/vaultOver lift root Y)
  const tallLog = {
    min: [-1.0, 0, -0.22] as [number, number, number],
    max: [1.0, 0.52, 0.22] as [number, number, number],
    center: [0, 0.26, 0] as [number, number, number],
    size: [2.0, 0.52, 0.44] as [number, number, number],
  };
  const tallResult = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [tallLog],
    sampleGroundY: () => 0,
  });
  const tallPeakY = Math.max(...tallResult.computed.walkPathPoints.map((p) => p[1]));
  assert.ok(tallPeakY <= 0.02, `tall step-over must keep root grounded, got peakY=${tallPeakY}`);
  const tallStepClip = tallResult.motionChain.find((s) => s.label === 'Step Over Obstacle');
  assert.ok(tallStepClip?.actionSettings?.stepOverObstacle, 'Pin & Path step-over clip must attach stepOverObstacle bounds');
  approx(tallStepClip!.actionSettings!.stepOverObstacle!.topY, tallLog.max[1], 0.01, 'stepOverObstacle.topY');
  approx(tallStepClip!.actionSettings!.stepOverObstacle!.centerXZ[0], tallLog.center[0], 0.01, 'stepOverObstacle.centerXZ[0]');
});

test('Quick Move mode walks straight distance, steps over prop, and executes smooth 270deg end turn without Pin targets', () => {
  const charItem = makeTestCharacter({ position: [0, 0, -2.0], rotationDeg: [0, 0, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    startTimeNorm: 0,
  });
  plan.inputMode = 'quickMove';
  plan.quickMoveDistanceMeters = 4.0;
  plan.quickMoveEndTurnDeg = 270;
  plan.turnStepHeight = 0.55;
  plan.turnStepAutoScale = false;
  plan.obstacleActionMode = 'stepOver';
  plan.stepOverItemIds = ['prop_log'];

  const log = {
    min: [-1.0, 0, -0.22] as [number, number, number],
    max: [1.0, 0.32, 0.22] as [number, number, number],
    center: [0, 0.16, 0] as [number, number, number],
    size: [2.0, 0.32, 0.44] as [number, number, number],
  };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: charItem.rotationDeg[1],
    sceneDurationSec: 8,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [log],
    sampleGroundY: () => 0,
  });

  approx(result.computed.finalRootPos[0], 0, 0.02, 'quickMove x');
  approx(result.computed.finalRootPos[2], 2.0, 0.02, 'quickMove z (+4.0m forward)');
  approx(result.computed.finalYawDeg, 270, 0.5, 'quickMove finalYawDeg');

  const lastTransform = [...result.keyframes]
    .reverse()
    .find((k) => !k.kind || k.kind === 'transform');
  approx(lastTransform?.rotationDeg[1] ?? 0, 270, 1, 'final keyframe yaw=270');

  assert.equal(result.motionChain.some((s) => s.slot === 'sit'), false, 'quickMove must never emit mot_sit');
  const turnClip = result.motionChain.find((s) => /Turn \+270°/.test(s.label));
  assert.ok(turnClip, 'quickMove should emit dedicated Turn +270° mot_idle clip');
  assert.equal(turnClip?.slot, 'idle');
  approx(turnClip?.actionSettings?.turnStepHeight ?? 0, 0.55, 0.02, 'turnStepHeight preserved');

  // Speed-linked auto-scale comparison
  const fastLift = resolveEffectiveTurnStepHeight({ absDeg: 180, durationSec: 1.0, autoScale: true });
  const slowLift = resolveEffectiveTurnStepHeight({ absDeg: 180, durationSec: 3.6, autoScale: true });
  assert.ok(slowLift > fastLift + 0.3, `expected slow turn lift (${slowLift}) > fast turn lift (${fastLift})`);
});

test('Walk connected to Step Over ends right at obstacle front standoff with stride-accommodated steps and non-sliding crossing', () => {
  const charItem = makeTestCharacter({ position: [0, 0, -2.5], rotationDeg: [0, 0, 0] });
  const plan = createDefaultPinPathPlan({
    charItem,
    redTargetPos: [0, 0, 2.0],
    redTargetYawDeg: 0,
    redTargetItemId: null,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.anchorPart = 'feet';
  plan.obstacleActionMode = 'stepOver';
  plan.stepOverItemIds = ['prop_log'];
  // Default stepOverStrideMargin is 0.14m (close front standoff right at the log!)
  approx(plan.stepOverStrideMargin ?? 0, 0.14, 0.001, 'default stepOverStrideMargin');

  const log = {
    min: [-1.0, 0, -0.16] as [number, number, number],
    max: [1.0, 0.34, 0.16] as [number, number, number],
    center: [0, 0.17, 0] as [number, number, number],
    size: [2.0, 0.34, 0.32] as [number, number, number],
  };

  const result = synthesizePinPathAnimation({
    item: charItem,
    plan,
    startPos: charItem.position,
    startYawDeg: 0,
    sceneDurationSec: 6,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    stepOverObstacles: [log],
    sampleGroundY: () => 0,
  });

  assert.equal(result.computed.obstacleSpans.length, 1);
  const span = result.computed.obstacleSpans[0];
  // Log center is 2.5m from start; halfDepth=0.16m + frontStandoff=0.14m -> startDist = 2.20m (z = -0.30m)
  approx(span.startDist, 2.2, 0.06, 'walk stops right at front of log');
  assert.ok(span.approachStrideFit, 'expected approachStrideFit math on stepOver span');
  assert.ok(span.approachStrideFit!.stepCount >= 2, 'whole number of steps computed to obstacle front');
  assert.ok(
    span.approachStrideFit!.adjustedStepLengthScale >= 0.8 &&
      span.approachStrideFit!.adjustedStepLengthScale <= 1.2,
    `adjustedStepLengthScale stays natural, got ${span.approachStrideFit!.adjustedStepLengthScale}`
  );

  // Preceding walk clip receives the stride-accommodated stepLength and speed
  const approachWalk = result.motionChain.find((s) => s.slot === 'walk' && /To Obstacle/.test(s.label));
  assert.ok(approachWalk, 'expected stride-accommodated approach walk clip');
  approx(
    approachWalk!.walkGait?.stepLength ?? 0,
    span.approachStrideFit!.adjustedStepLengthScale,
    0.01,
    'approach walk applies accommodated stepLength'
  );

  // Exact transform keyframe exists right at span.startNorm positioned right at front of log (z ~ -0.30m)
  const transformKfs = result.keyframes.filter((k) => !k.kind || k.kind === 'transform');
  const startKf = transformKfs.find((k) => Math.abs(k.time - span.startNorm) <= 0.01);
  assert.ok(startKf, 'expected exact transform keyframe at obstacle front standoff');
  approx(startKf!.position[2], -0.3, 0.07, 'character arrives right in front of the log');

  // Inside first 22% of the stepOver span, pelvis moves minimally (zero body-sliding during lead-foot lift)
  const liftTime = span.startNorm + (span.endNorm - span.startNorm) * 0.22;
  const liftKf = transformKfs.find((k) => Math.abs(k.time - liftTime) <= 0.012);
  assert.ok(liftKf, 'expected eased interior keyframe during lead-foot lift');
  const deltaLiftZ = liftKf!.position[2] - startKf!.position[2];
  assert.ok(
    deltaLiftZ >= 0 && deltaLiftZ < 0.14,
    `pelvis should hold close to front of log during lead-foot lift, got deltaZ=${deltaLiftZ.toFixed(3)}`
  );
});

test('computeWalkApproachStrideFit picks exact lead foot and hits integer phase for even & odd steps', () => {
  // Odd step count (~3 steps): 1.90m / ~0.624m = 3.04 -> right foot lands forward, left swings over
  const oddFit = computeWalkApproachStrideFit({
    distanceToFrontMeters: 1.9,
    segmentDurationSec: 2.0,
    slot: 'walk',
    baseSpeed: 1.0,
    baseStepLengthScale: 1.0,
    legLengthMeters: 0.78,
    frontStandoffMeters: 0.14,
  });
  assert.equal(oddFit.stepCount % 2, 1, `expected odd stepCount, got ${oddFit.stepCount}`);
  assert.equal(oddFit.stanceSide, 'right');
  assert.equal(oddFit.leadSide, 'left');
  assert.ok(
    Math.abs(oddFit.phaseErrorRad) <= 0.02,
    `expected tight integer phase fit on odd walk, got error=${oddFit.phaseErrorRad}`
  );

  // Even step count (~4 steps): 2.50m / ~0.624m = 4.01 -> left foot lands forward, right swings over
  const evenFit = computeWalkApproachStrideFit({
    distanceToFrontMeters: 2.5,
    segmentDurationSec: 2.6,
    slot: 'walk',
    baseSpeed: 1.0,
    baseStepLengthScale: 1.0,
    legLengthMeters: 0.78,
    frontStandoffMeters: 0.14,
  });
  assert.equal(evenFit.stepCount % 2, 0, `expected even stepCount, got ${evenFit.stepCount}`);
  assert.equal(evenFit.stanceSide, 'left');
  assert.equal(evenFit.leadSide, 'right');
  assert.ok(
    Math.abs(evenFit.phaseErrorRad) <= 0.02,
    `expected tight integer phase fit on even walk, got error=${evenFit.phaseErrorRad}`
  );
});

test('synthesizePinPathAnimation locks stepOver pose keyframes and actionSettings to the exact planned lead foot', () => {
  const seenLeadSides = new Set<'left' | 'right'>();
  for (const obsZ of [-0.6, 0.0]) {
    const charItem = makeTestCharacter({ position: [0, 0, -2.5], rotationDeg: [0, 0, 0] });
    const plan = createDefaultPinPathPlan({
      charItem,
      redTargetPos: [0, 0, 2.5],
      redTargetYawDeg: 0,
      redTargetItemId: null,
      startTimeNorm: 0,
    });
    plan.inputMode = 'pinPath';
    plan.endAction = 'stand';
    plan.obstacleActionMode = 'stepOver';
    plan.stepOverItemIds = ['prop_rock'];

    const rock = {
      id: 'prop_rock',
      name: 'Small Rock',
      min: [-0.45, 0, obsZ - 0.16] as [number, number, number],
      max: [0.45, 0.28, obsZ + 0.16] as [number, number, number],
      center: [0, 0.14, obsZ] as [number, number, number],
      size: [0.9, 0.28, 0.32] as [number, number, number],
    };

    const result = synthesizePinPathAnimation({
      item: charItem,
      plan,
      startPos: charItem.position,
      startYawDeg: 0,
      sceneDurationSec: 6,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      stepOverObstacles: [rock],
      sampleGroundY: () => 0,
    });

    const span = result.computed.obstacleSpans[0];
    assert.ok(span.approachStrideFit, 'expected approachStrideFit');
    const plannedLead = span.approachStrideFit!.leadSide;
    seenLeadSides.add(plannedLead);
    assert.notEqual(plannedLead, span.approachStrideFit!.stanceSide);

    const stepOverClip = result.motionChain.find((s) => s.label === 'Step Over Obstacle');
    assert.ok(stepOverClip, 'expected Step Over Obstacle clip');
    assert.equal(
      stepOverClip!.actionSettings?.stepOverLeadSide,
      plannedLead,
      'stepOver clip actionSettings must carry the exact planned leadSide'
    );

    const approachWalk = result.motionChain.find((s) => s.slot === 'walk' && /To Obstacle/.test(s.label));
    assert.ok(approachWalk, 'expected approach walk clip');
    approx(
      approachWalk!.speed,
      span.approachStrideFit!.adjustedSpeed,
      0.001,
      'approach walk preserves 3-decimal accommodated speed'
    );

    // At peak climb (~u=0.34 of step-over span), the planned lead thigh must lift much higher (more negative rxDeg) than trail thigh
    const peakTime = span.startNorm + (span.endNorm - span.startNorm) * 0.34;
    const peakPoseKf = result.keyframes
      .filter((k) => k.kind === 'pose' && k.puppetPose?.leftLeg && k.puppetPose?.rightLeg)
      .reduce((best, k) =>
        Math.abs(k.time - peakTime) < Math.abs(best.time - peakTime) ? k : best
      );
    assert.ok(peakPoseKf, 'expected peak step-over pose keyframe');
    const leftThighX = peakPoseKf.puppetPose!.leftLeg!.rxDeg ?? 0;
    const rightThighX = peakPoseKf.puppetPose!.rightLeg!.rxDeg ?? 0;
    if (plannedLead === 'left') {
      assert.ok(
        leftThighX < rightThighX - 20,
        `expected left thigh leading at climb peak (L=${leftThighX}, R=${rightThighX})`
      );
    } else {
      assert.ok(
        rightThighX < leftThighX - 20,
        `expected right thigh leading at climb peak (L=${leftThighX}, R=${rightThighX})`
      );
    }
  }
  assert.equal(seenLeadSides.size, 2, 'test covers both left-lead (odd steps) and right-lead (even steps) paths');
});

test('obstacleLeadFootOverrides flips approach step parity naturally and preview footprints alternate L/R', () => {
  const charItem = makeTestCharacter({ position: [0, 0, -2.5], rotationDeg: [0, 0, 0] });
  const rock = {
    id: 'prop_rock_ov',
    name: 'Rock',
    min: [-0.4, 0, -0.15] as [number, number, number],
    max: [0.4, 0.28, 0.15] as [number, number, number],
    center: [0, 0.14, 0] as [number, number, number],
    size: [0.8, 0.28, 0.3] as [number, number, number],
  };

  for (const desiredLead of ['left', 'right'] as const) {
    const plan = createDefaultPinPathPlan({
      charItem,
      redTargetPos: [0, 0, 2.5],
      redTargetYawDeg: 0,
      redTargetItemId: null,
      startTimeNorm: 0,
    });
    plan.inputMode = 'pinPath';
    plan.endAction = 'stand';
    plan.obstacleActionMode = 'stepOver';
    plan.stepOverItemIds = ['prop_rock_ov'];
    plan.obstacleLeadFootOverrides = { prop_rock_ov: desiredLead };

    const result = synthesizePinPathAnimation({
      item: charItem,
      plan,
      startPos: charItem.position,
      startYawDeg: 0,
      sceneDurationSec: 6,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      stepOverObstacles: [rock],
      sampleGroundY: () => 0,
    });
    const span = result.computed.obstacleSpans[0];
    assert.ok(span.approachStrideFit, 'expected approachStrideFit');
    assert.equal(span.approachStrideFit!.leadSide, desiredLead);
    assert.equal(
      span.approachStrideFit!.stepCount % 2,
      desiredLead === 'left' ? 1 : 0,
      'step count parity must naturally produce the overridden lead foot'
    );

    const stepOverClip = result.motionChain.find((s) => s.label === 'Step Over Obstacle');
    assert.equal(stepOverClip?.actionSettings?.stepOverLeadSide, desiredLead);

    const ticks = computeStepOverPreviewFootprints(
      result.computed.walkPathPoints,
      result.computed.obstacleSpans
    );
    const approachTicks = ticks.filter((t) => !t.isLeadCrossing);
    const leadTicks = ticks.filter((t) => t.isLeadCrossing);
    assert.equal(approachTicks.length, span.approachStrideFit!.stepCount);
    assert.equal(leadTicks.length, 1);
    assert.equal(leadTicks[0].side, desiredLead);
    // Final planted stance foot must be opposite the crossing lead foot
    assert.equal(approachTicks[approachTicks.length - 1].isFinalStance, true);
    assert.notEqual(approachTicks[approachTicks.length - 1].side, desiredLead);
    // Verify alternating left/right order along approach
    for (let i = 1; i < approachTicks.length; i++) {
      assert.notEqual(approachTicks[i].side, approachTicks[i - 1].side);
    }
  }
});

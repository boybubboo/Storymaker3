import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMantlePose,
  buildVerticalClimbPose,
  capabilityToVerticalConnectorKind,
  computeVerticalConnectorPlan,
} from './storyVerticalConnector';
import {
  createDefaultPinPathPlan,
  synthesizePinPathAnimation,
} from './storyPinPathPlanner';
import type { StorySceneItem } from '../../types/story';

const CLIMBER: StorySceneItem = {
  id: 'char_climber',
  name: 'Climber',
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

test('capabilityToVerticalConnectorKind maps stairs, ladder, rope, and vertical climbs cleanly', () => {
  assert.equal(capabilityToVerticalConnectorKind('stairs'), 'stairs');
  assert.equal(capabilityToVerticalConnectorKind('ladder'), 'ladder');
  assert.equal(capabilityToVerticalConnectorKind('rope'), 'rope');
  assert.equal(capabilityToVerticalConnectorKind('climbVertical'), 'climbWall');
  assert.equal(capabilityToVerticalConnectorKind('climbOnto'), 'climbWall');
  assert.equal(capabilityToVerticalConnectorKind('throwable'), null);
});

test('computeVerticalConnectorPlan handles up & down direction, steps/rungs, and mantle pull-up', () => {
  const ladderUp = computeVerticalConnectorPlan({
    enabled: true,
    kind: 'ladder',
    startPoint: [0, 0, 2],
    endPoint: [0, 2.4, 2],
    mantleOntoTop: true,
    pauseBeforeClimbSec: 0.2,
  });
  assert.equal(ladderUp.direction, 'up');
  assert.equal(ladderUp.heightDeltaMeters, 2.4);
  assert.ok(ladderUp.stepCount >= 7, '2.4m ladder should have multiple rungs');
  assert.ok(ladderUp.mantleDurationSec > 0 && ladderUp.mantleEndPoint, 'Upward ladder should include mantle endpoint');
  assert.ok(ladderUp.sampledPathPoints.length >= 10);

  const stairsDown = computeVerticalConnectorPlan({
    enabled: true,
    kind: 'stairs',
    startPoint: [0, 2.0, 4.0],
    endPoint: [0, 0, 0],
    mantleOntoTop: true,
  });
  assert.equal(stairsDown.direction, 'down');
  assert.equal(stairsDown.mantleDurationSec, 0, 'Downward stairs should not trigger mantle');
  assert.equal(stairsDown.mantleEndPoint, null);
  assert.ok(stairsDown.slopeAngleDeg > 20 && stairsDown.slopeAngleDeg < 45);
});

test('climb poses alternate arms/legs and mantle pose drives torso and knees onto ledge', () => {
  for (const kind of ['stairs', 'ladder', 'rope', 'climbWall'] as const) {
    const left = buildVerticalClimbPose(kind, 'left');
    const right = buildVerticalClimbPose(kind, 'right');
    assert.notEqual(
      kind === 'stairs' ? left.leftLeg?.rxDeg : left.leftArm?.rxDeg,
      kind === 'stairs' ? right.leftLeg?.rxDeg : right.leftArm?.rxDeg,
      `${kind} pose should alternate sides`
    );
  }
  const mantle = buildMantlePose();
  assert.ok((mantle.torso?.rxDeg ?? 0) > 20, 'Mantle should lean torso forward onto ledge');
  assert.ok((mantle.leftLeg?.rxDeg ?? 0) < -40, 'Mantle should tuck lead knee up');
});

test('synthesizePinPathAnimation chains Walk -> Ladder Climb -> Mantle with elevated keyframes', () => {
  const plan = createDefaultPinPathPlan({
    charItem: CLIMBER,
    redTargetPos: [0, 0, 2.0],
    redTargetYawDeg: 0,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.verticalConnector = {
    enabled: true,
    kind: 'ladder',
    startPoint: [0, 0, 2.0],
    endPoint: [0, 2.6, 2.0],
    mantleOntoTop: true,
    pauseBeforeClimbSec: 0.25,
    speedMultiplier: 1.0,
  };

  const baked = synthesizePinPathAnimation({
    item: CLIMBER,
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    sampleGroundY: () => 0,
  });

  assert.ok(baked.computed.verticalPlan, 'verticalPlan should be computed');
  assert.equal(baked.computed.chainLinks.some((l) => l.kind === 'climb'), true);
  assert.equal(baked.computed.chainLinks.some((l) => l.kind === 'mantle'), true);
  assert.equal(baked.keepFeetPlanted, false, 'Climbing characters must release ground foot lock');

  const maxKfY = Math.max(...baked.keyframes.map((k) => k.position[1]));
  assert.ok(maxKfY >= 2.55, `Expected climb keyframes to reach roof height (~2.6m), got ${maxKfY}`);
  assert.ok(baked.motionChain.some((s) => /ladder/i.test(s.label)), 'Should emit ladder climb clips');
  assert.ok(baked.motionChain.some((s) => /mantle/i.test(s.label)), 'Should emit mantle pull-up clip');
});

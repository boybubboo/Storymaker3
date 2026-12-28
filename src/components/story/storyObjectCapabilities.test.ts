import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getObjectCapabilityLiveState,
  OBJECT_CAPABILITY_DEFS,
  OBJECT_CAPABILITY_GROUPS,
  resolveObstacleCrossingMode,
} from './storyObjectCapabilities';
import {
  computePinPathPlanPreview,
  createDefaultPinPathPlan,
  type TargetPropBounds,
} from './storyPinPathPlanner';
import type { StorySceneItem } from '../../types/story';

const MOCK_CHAR: StorySceneItem = {
  id: 'char_test',
  name: 'Test Character',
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

function makeBox(cx: number, cz: number, sx: number, sy: number, sz: number): TargetPropBounds {
  return {
    min: [cx - sx * 0.5, 0, cz - sz * 0.5],
    max: [cx + sx * 0.5, sy, cz + sz * 0.5],
    center: [cx, sy * 0.5, cz],
    size: [sx, sy, sz],
  };
}

test('Object capability groups cover Feet/Legs, Hands/Climbing, and Carry/Throw/Rest', () => {
  assert.deepEqual(
    OBJECT_CAPABILITY_GROUPS.map((g) => g.id),
    ['feet', 'hands', 'carry']
  );
  for (const g of OBJECT_CAPABILITY_GROUPS) {
    assert.ok(
      OBJECT_CAPABILITY_DEFS.some((d) => d.group === g.id),
      `Expected capabilities inside group ${g.id}`
    );
  }
});

test('getObjectCapabilityLiveState returns none, assigned, or live accurately', () => {
  assert.equal(getObjectCapabilityLiveState(undefined), 'none');
  assert.equal(getObjectCapabilityLiveState({ role: 'obstacle' }), 'none');
  assert.equal(
    getObjectCapabilityLiveState({
      role: 'obstacle',
      capability: 'vaultOver',
      capabilityActive: false,
    }),
    'assigned'
  );
  assert.equal(
    getObjectCapabilityLiveState({
      role: 'obstacle',
      capability: 'vaultOver',
      capabilityActive: true,
    }),
    'live'
  );
});

test('resolveObstacleCrossingMode honors override > live capability > assessment > fallback', () => {
  const assessment = {
    propId: 'log',
    propHeightMeters: 0.5,
    propDepthMeters: 0.4,
    characterLegLengthMeters: 0.8,
    maxClearableHeightMeters: 0.6,
    maxClearableDepthMeters: 0.7,
    heightRatio: 0.62,
    depthRatio: 0.5,
    recommendedMode: 'hopOver' as const,
    status: 'tight' as const,
    summary: 'tight fit',
  };

  // 1) Override beats live capability and assessment
  assert.equal(
    resolveObstacleCrossingMode({
      propId: 'log',
      overrideMap: { log: 'goAround' },
      propCapability: 'vaultOver',
      propCapabilityActive: true,
      assessment,
      fallbackMode: 'stepOver',
    }),
    'goAround'
  );

  // 2) Live capability beats assessment and fallback
  assert.equal(
    resolveObstacleCrossingMode({
      propId: 'log',
      propCapability: 'vaultOver',
      propCapabilityActive: true,
      assessment,
      fallbackMode: 'stepOver',
    }),
    'vaultOver'
  );

  // 3) Paused capability falls through to assessment
  assert.equal(
    resolveObstacleCrossingMode({
      propId: 'log',
      propCapability: 'vaultOver',
      propCapabilityActive: false,
      assessment,
      fallbackMode: 'stepOver',
    }),
    'hopOver'
  );

  // 4) Fallback used when no override, live capability, or assessment exists
  assert.equal(
    resolveObstacleCrossingMode({
      propId: 'log',
      fallbackMode: 'vaultOver',
    }),
    'vaultOver'
  );
});

test('computePinPathPlanPreview resolves distinct modes per obstacle along one Action Chain path', () => {
  const plan = createDefaultPinPathPlan({
    charItem: MOCK_CHAR,
    redTargetPos: [0, 0, 8],
    redTargetYawDeg: 0,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.redTargetPos = [0, 0, 8];
  plan.redTargetYawDeg = 0;
  plan.obstacleActionMode = 'stepOver';
  plan.stepOverItemIds = ['boulder', 'log', 'fence'];
  plan.obstacleModeOverrides = {
    fence: 'vaultOver',
  };

  const boulder = makeBox(0, 2.0, 0.8, 0.28, 0.45);
  const log = makeBox(0, 4.2, 1.4, 0.48, 0.42);
  const fence = makeBox(0, 6.2, 1.8, 0.72, 0.28);

  const computed = computePinPathPlanPreview({
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 10,
    stepOverObstacles: [boulder, log, fence],
    obstacleCapabilities: {
      boulder: { capability: 'stepOver', capabilityActive: true },
      log: { capability: 'jumpOverStationary', capabilityActive: true },
      // Even though fence capability is stepOver, explicit overrideMap wins -> vaultOver!
      fence: { capability: 'stepOver', capabilityActive: true },
    },
  });

  assert.equal(computed.obstacleSpans.length, 3, 'Expected 3 crossing spans along path');
  assert.equal(computed.obstacleSpans[0].propId, 'boulder');
  assert.equal(computed.obstacleSpans[0].mode, 'stepOver');
  assert.equal(computed.obstacleSpans[1].propId, 'log');
  assert.equal(computed.obstacleSpans[1].mode, 'hopOver');
  assert.equal(computed.obstacleSpans[2].propId, 'fence');
  assert.equal(computed.obstacleSpans[2].mode, 'vaultOver');
  assert.ok(computed.obstacleSpans[1].peakY > boulder.max[1], 'hopOver arc should rise above ground/obstacle');
  assert.ok(computed.obstacleSpans[2].peakY > fence.max[1], 'vaultOver arc should rise above fence top');
});

test('computePinPathPlanPreview respects paused capability and global goAround backward compatibility', () => {
  const plan = createDefaultPinPathPlan({
    charItem: MOCK_CHAR,
    redTargetPos: [0, 0, 6],
    redTargetYawDeg: 0,
    startTimeNorm: 0,
  });
  plan.endAction = 'stand';
  plan.redTargetPos = [0, 0, 6];
  plan.obstacleActionMode = 'goAround';
  plan.stepOverItemIds = ['rock'];

  const rock = makeBox(0, 3.0, 0.9, 0.45, 0.6);

  const computed = computePinPathPlanPreview({
    plan,
    startPos: [0, 0, 0],
    startYawDeg: 0,
    sceneDurationSec: 8,
    stepOverObstacles: [rock],
    obstacleCapabilities: {
      rock: { capability: 'vaultOver', capabilityActive: false },
    },
  });

  assert.equal(computed.obstacleSpans.length, 0, 'Paused capability + global goAround should yield zero crossing spans');
  assert.notEqual(computed.autoDetourWaypoint, null, 'Global goAround should still generate detour waypoint');
});

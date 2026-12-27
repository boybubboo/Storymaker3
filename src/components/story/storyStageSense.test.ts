import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  classifyStageSenseObject,
  resolveTargetDisplayTag,
  scanStageSenseTargets,
} from './storyStageSense';
import { computeTerrainFootIkPose } from './storyTerrainFootIk';
import type { StorySceneItem } from '../../types/story';

function makePropItem(
  id: string,
  name: string,
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  extra: Partial<StorySceneItem> = {}
): StorySceneItem {
  return {
    id,
    kind: 'object',
    name,
    position: pos,
    rotationDeg: [0, 0, 0],
    scale,
    visible: true,
    locked: false,
    animSlot: 'idle',
    animSpeed: 1,
    clipStart: 0,
    clipDuration: 1,
    loop: true,
    volume: 1,
    keyframes: [],
    ...extra,
  };
}

test('classifyStageSenseObject categorizes small rocks/pebbles as pickup with physicsReady', () => {
  const res = classifyStageSenseObject({
    name: 'Small Pebble',
    sourceKind: 'worldScatter',
    rockClass: 'pebble',
    width: 0.28,
    height: 0.2,
    depth: 0.26,
  });
  assert.ok(res.tags.includes('pickup'), 'Expected pickup tag for pebble');
  assert.equal(res.physicsReady, true);
});

test('classifyStageSenseObject categorizes fallen log as both sit and stepOver without physicsReady', () => {
  const res = classifyStageSenseObject({
    name: 'Fallen Pine Log',
    sourceKind: 'sceneItem',
    width: 2.2,
    height: 0.55,
    depth: 0.58,
  });
  assert.ok(res.tags.includes('sit'), 'Expected sit tag for fallen log');
  assert.ok(res.tags.includes('stepOver'), 'Expected stepOver tag for fallen log');
  assert.equal(res.physicsReady, false);
});

test('classifyStageSenseObject categorizes tall boulders and steep rock cliffs as climb', () => {
  const boulder = classifyStageSenseObject({
    name: 'Granite Boulder',
    sourceKind: 'worldScatter',
    rockClass: 'largeBoulder',
    width: 2.1,
    height: 1.85,
    depth: 1.9,
  });
  assert.ok(boulder.tags.includes('climb'), 'Expected climb tag for tall boulder');
  assert.equal(boulder.physicsReady, false);

  const cliff = classifyStageSenseObject({
    name: 'Angled Rock Face',
    sourceKind: 'worldTerrainCliff',
    width: 2.4,
    height: 2.2,
    depth: 1.4,
    slopeDeg: 52,
  });
  assert.deepEqual(cliff.tags, ['climb']);
  assert.equal(cliff.physicsReady, false);
});

test('scanStageSenseTargets enforces camera frustum, scan radius, and user overrides', () => {
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
  cam.position.set(0, 2, 10);
  cam.lookAt(0, 0.5, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const nearRock = makePropItem('prop_near_rock', 'River Rock', [0, 0, 2], [0.3, 0.25, 0.3], {
    entityKind: 'prop',
  });
  const nearLog = makePropItem('prop_near_log', 'Fallen Log', [1.5, 0, 0], [1.8, 0.55, 0.5]);
  const farBoulder = makePropItem('prop_far_boulder', 'Distant Boulder', [0, 0, -40], [2, 2, 2]);
  const behindCamera = makePropItem('prop_behind', 'Behind Stone', [0, 0, 16], [0.4, 0.3, 0.4]);

  const boundsById: Record<
    string,
    { center: [number, number, number]; size: [number, number, number]; minY: number; maxY: number }
  > = {
    prop_near_rock: { center: [0, 0.12, 2], size: [0.3, 0.24, 0.3], minY: 0, maxY: 0.24 },
    prop_near_log: { center: [1.5, 0.28, 0], size: [1.8, 0.55, 0.5], minY: 0, maxY: 0.55 },
    prop_far_boulder: { center: [0, 1, -40], size: [2, 2, 2], minY: 0, maxY: 2 },
    prop_behind: { center: [0, 0.15, 16], size: [0.4, 0.3, 0.4], minY: 0, maxY: 0.3 },
  };

  const scanned = scanStageSenseTargets({
    cameraPosition: [0, 2, 10],
    camera: cam,
    scanRadiusMeters: 18,
    sceneItems: [nearRock, nearLog, farBoulder, behindCamera],
    measureSceneItemBounds: (id) => boundsById[id] ?? null,
    worldImported: false,
    overrides: {
      ss_item_prop_near_log: {
        tags: ['sit', 'climb'],
        contactPinOffset: [0, 0.15, 0],
        physicsReady: false,
      },
    },
  });

  const ids = scanned.map((t) => t.id);
  assert.ok(ids.includes('ss_item_prop_near_rock'), 'Near rock in frame should be scanned');
  assert.ok(ids.includes('ss_item_prop_near_log'), 'Near log in frame should be scanned');
  assert.ok(!ids.includes('ss_item_prop_far_boulder'), 'Object beyond scanRadiusMeters should be excluded');
  assert.ok(!ids.includes('ss_item_prop_behind'), 'Object behind camera frustum should be excluded');

  const logTarget = scanned.find((t) => t.id === 'ss_item_prop_near_log')!;
  assert.deepEqual(logTarget.tags, ['sit', 'climb']);
  assert.equal(logTarget.hasOverride, true);
  assert.ok(Math.abs(logTarget.contactPin[1] - 0.7) < 0.01, 'Contact pin Y should include +0.15m offset');
  assert.equal(resolveTargetDisplayTag(logTarget, 'climb'), 'climb');
  assert.equal(resolveTargetDisplayTag(logTarget, 'pickup'), null);
});

test('computeTerrainFootIkPose stays neutral on flat ground and adapts pelvis, knees & torso on slopes', () => {
  const flat = computeTerrainFootIkPose({
    rootGroundY: 2.0,
    leftFootGroundY: 2.0,
    rightFootGroundY: 2.0,
    aheadGroundY: 2.0,
    behindGroundY: 2.0,
  });
  assert.equal(flat.active, false);
  assert.equal(flat.pelvisDropY, 0);
  assert.equal(flat.torsoPitchDeg, 0);

  // Side-slope: left foot is uphill (+0.18m), right foot is downhill (-0.16m)
  const sideSlope = computeTerrainFootIkPose({
    rootGroundY: 1.0,
    leftFootGroundY: 1.18,
    rightFootGroundY: 0.84,
    aheadGroundY: 1.0,
    behindGroundY: 1.0,
  });
  assert.equal(sideSlope.active, true);
  assert.ok(sideSlope.pelvisDropY < -0.1, 'Pelvis must drop so downhill foot stays planted');
  assert.ok(sideSlope.leftLowerLegDeg[0] > 20, 'Uphill left knee must bend noticeably');
  assert.equal(sideSlope.rightLowerLegDeg[0], 0, 'Downhill right leg stays extended to reach lower ground');

  // Steep uphill walk
  const uphill = computeTerrainFootIkPose({
    rootGroundY: 1.0,
    leftFootGroundY: 1.05,
    rightFootGroundY: 0.95,
    aheadGroundY: 1.35,
    behindGroundY: 0.65,
  });
  assert.equal(uphill.active, true);
  assert.ok(uphill.forwardSlopeDeg > 25, 'Should measure steep uphill slope');
  assert.ok(uphill.torsoPitchDeg > 8, 'Should lean torso forward naturally uphill');
  assert.ok(uphill.leftFootDeg[0] < -10, 'Should dorsiflex ankle up to match uphill ground');
});

test('Phase 2 bridge detects Stage Sense obstacles along a Pin & Path route and excludes off-path or destination targets', async () => {
  const {
    findStageSenseObstaclesAlongPath,
    getAvailableDirectActionsForTarget,
    resolveStageSenseDirectActionPlan,
    buildStageSenseAiManifestLines,
    findStageSenseTargetByName,
  } = await import('./storyStageSenseBridge');

  const logInPath = {
    id: 'ss_ent_log1',
    name: 'Fallen Pine Log',
    sourceKind: 'worldEntity' as const,
    sourceId: 'log1',
    center: [0, 0.25, 2.5] as [number, number, number],
    size: [1.8, 0.5, 0.55] as [number, number, number],
    minY: 0,
    maxY: 0.5,
    autoTags: ['sit', 'stepOver'] as ('sit' | 'stepOver')[],
    tags: ['sit', 'stepOver'] as ('sit' | 'stepOver')[],
    baseContactPin: [0, 0.5, 2.5] as [number, number, number],
    contactPin: [0, 0.5, 2.5] as [number, number, number],
    distanceToCamera: 6.2,
    physicsReady: false,
    hasOverride: false,
  };

  const rockOffPath = {
    id: 'ss_scatter_rock2',
    name: 'Small Stone',
    sourceKind: 'worldScatter' as const,
    sourceId: 'rock2',
    center: [4.5, 0.12, 2.5] as [number, number, number],
    size: [0.3, 0.24, 0.28] as [number, number, number],
    minY: 0,
    maxY: 0.24,
    autoTags: ['pickup'] as ['pickup'],
    tags: ['pickup'] as ['pickup'],
    baseContactPin: [4.5, 0.24, 2.5] as [number, number, number],
    contactPin: [4.5, 0.24, 2.5] as [number, number, number],
    distanceToCamera: 5.1,
    physicsReady: true,
    hasOverride: false,
  };

  const cliffInPath = {
    id: 'ss_cliff_1',
    name: 'Steep Rock Wall',
    sourceKind: 'worldTerrainCliff' as const,
    sourceId: 'cliff1',
    center: [0.1, 0.8, 5.2] as [number, number, number],
    size: [2.2, 1.6, 1.2] as [number, number, number],
    minY: 0,
    maxY: 1.6,
    autoTags: ['climb'] as ['climb'],
    tags: ['climb'] as ['climb'],
    baseContactPin: [0.1, 0.3, 4.6] as [number, number, number],
    contactPin: [0.1, 0.3, 4.6] as [number, number, number],
    ledgePin: [0.1, 1.6, 5.2] as [number, number, number],
    slopeDeg: 54,
    distanceToCamera: 8.4,
    physicsReady: false,
    hasOverride: false,
  };

  const detected = findStageSenseObstaclesAlongPath({
    startXZ: [0, 0],
    endXZ: [0, 8],
    stageSenseTargets: [logInPath, rockOffPath, cliffInPath],
  });

  assert.equal(detected.length, 2, 'Should detect both the fallen log and steep cliff along path');
  assert.equal(detected[0].target.id, 'ss_ent_log1');
  assert.equal(detected[0].recommendedMode, 'stepOver');
  assert.equal(detected[1].target.id, 'ss_cliff_1');
  assert.equal(detected[1].recommendedMode, 'vaultOver');

  // Contextual one-click action bar shows ONLY actions matching active tags
  const rockActions = getAvailableDirectActionsForTarget(rockOffPath).map((a) => a.id);
  assert.deepEqual(rockActions, ['walkPickUp', 'pickUpThrow']);

  const logActions = getAvailableDirectActionsForTarget(logInPath).map((a) => a.id);
  assert.deepEqual(logActions, ['walkSit', 'stepOver']);

  const cliffActions = getAvailableDirectActionsForTarget(cliffInPath).map((a) => a.id);
  assert.deepEqual(cliffActions, ['climbFace']);

  // Throw direct action configures Pin & Path throw with exact contact pin
  const throwPlan = resolveStageSenseDirectActionPlan({
    actionId: 'pickUpThrow',
    target: rockOffPath,
    resolvedSceneItemId: 'prop_promoted_rock',
    cameraPosition: [0, 2, 10],
  });
  assert.equal(throwPlan.mode, 'pinPath');
  assert.equal(throwPlan.pinPatch?.endAction, 'throw');
  assert.equal(throwPlan.pinPatch?.redTargetItemId, 'prop_promoted_rock');

  // AI Manifest & name lookup
  const lines = buildStageSenseAiManifestLines([logInPath, rockOffPath, cliffInPath]);
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes('pick up & throw (physics)'));
  assert.ok(lines[2].includes('top ledge y=1.60m'));
  assert.equal(findStageSenseTargetByName('small stone', [logInPath, rockOffPath])?.id, 'ss_scatter_rock2');
});

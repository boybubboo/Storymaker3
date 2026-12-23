import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultLivingLife,
  createDefaultStoryScene,
  type CoreMotionSlotBinding,
  type StorySceneState,
} from '../../types/maker';
import { analyzeScriptActions, detectCastAndPropsInScript } from './storyScriptChecker';

function makeScene(): StorySceneState {
  const base = createDefaultStoryScene();
  return {
    ...base,
    duration: 12,
    items: [
      {
        id: 'char_nigel',
        name: 'Nigel',
        kind: 'character',
        position: [0, 0, 2],
        rotationDeg: [0, 180, 0],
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
        livingLife: createDefaultLivingLife(),
      },
      {
        id: 'char_maya',
        name: 'Maya',
        kind: 'character',
        position: [2, 0, 2],
        rotationDeg: [0, 180, 0],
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
        livingLife: createDefaultLivingLife(),
      },
      {
        id: 'prop_log',
        name: 'Fallen Log',
        kind: 'object',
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
        livingLife: createDefaultLivingLife(),
      },
      {
        id: 'prop_ball',
        name: 'Red Ball',
        kind: 'object',
        position: [1, 0, 0],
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
        livingLife: createDefaultLivingLife(),
        propSetup: {
          role: 'handheld',
          pickupHeight: 'floor',
          throwDistance: 6,
          savedAt: '2026-12-22T00:00:00.000Z',
        },
      },
    ],
  };
}

test('detectCastAndPropsInScript highlights only referenced cast and props', () => {
  const scene = makeScene();
  const detected = detectCastAndPropsInScript('Nigel walks to the Fallen Log and sits down.', scene);
  assert.deepEqual(detected.characterIds, ['char_nigel']);
  assert.deepEqual(detected.propIds, ['prop_log']);
});

test('analyzeScriptActions classifies ready, standIn, missing, and unconfigured props', () => {
  const scene = makeScene();
  const report = analyzeScriptActions({
    scriptText: [
      'Nigel walks to the Fallen Log.',
      'Nigel steps over the Fallen Log.',
      'Nigel picks up the Red Ball.',
      'Nigel does a cartwheel near the Red Ball.',
      'Nigel waves at the camera.',
    ].join(' '),
    sceneState: scene,
    selectedCharacterIds: ['char_nigel'],
    selectedPropIds: ['prop_log', 'prop_ball'],
  });

  assert.equal(report.items.length, 5);
  assert.equal(report.items[0].status, 'ready');
  assert.equal(report.items[1].status, 'ready');
  assert.equal(report.items[1].coreMotionSlotId, 'step_over_obstacle');
  assert.equal(report.items[1].motionPresetId, 'mot_walk');
  assert.equal(report.items[2].status, 'standIn');
  assert.equal(report.items[3].status, 'missing');
  assert.equal(report.items[4].status, 'ready');
  assert.equal(report.readyCount, 3);
  assert.equal(report.standInCount, 1);
  assert.equal(report.missingCount, 1);

  // Fallen Log lacks propSetup while Red Ball has saved propSetup
  assert.deepEqual(
    report.unconfiguredProps.map((p) => p.id),
    ['prop_log']
  );
});

test('analyzeScriptActions recognizes natural step-over log phrasings as built-in ready', () => {
  const scene = makeScene();
  const phrases = [
    'Nigel steps over the Fallen Log.',
    'step over log',
    'Nigel does a step-over log.',
    'Nigel stepped carefully over the Fallen Log.',
    'Nigel steps up and over the log.',
    'Nigel climbs over the log.',
    'Nigel goes over the log.',
  ];
  for (const phrase of phrases) {
    const report = analyzeScriptActions({
      scriptText: phrase,
      sceneState: scene,
    });
    assert.equal(report.items.length, 1, `Expected 1 beat for "${phrase}"`);
    assert.equal(report.items[0].status, 'ready', `Expected "${phrase}" to be ready`);
    assert.equal(
      report.items[0].coreMotionSlotId,
      'step_over_obstacle',
      `Expected step_over_obstacle for "${phrase}"`
    );
    assert.equal(report.items[0].motionPresetId, 'mot_walk');
    assert.equal(report.items[0].propId, 'prop_log', `Expected Fallen Log match for "${phrase}"`);
  }
});

test('custom core motion binding upgrades standIn and missing actions to ready', () => {
  const scene = makeScene();
  const coreMotionBindings: Record<string, CoreMotionSlotBinding> = {
    step_over_obstacle: {
      sourceKind: 'custom',
      presetId: 'custom_step_over_1',
      sourceLabel: 'My Step Over',
      updatedAt: '2026-12-22T00:00:00.000Z',
    },
    swim_wade: {
      sourceKind: 'custom',
      presetId: 'custom_swim_1',
      sourceLabel: 'Lake Swim',
      updatedAt: '2026-12-22T00:00:00.000Z',
    },
  };

  const report = analyzeScriptActions({
    scriptText: 'Nigel steps over the Fallen Log. Nigel swims forward.',
    sceneState: scene,
    coreMotionBindings,
  });

  assert.equal(report.items[0].status, 'ready');
  assert.equal(report.items[0].motionLabel, 'My Step Over');
  assert.equal(report.items[1].status, 'ready');
  assert.equal(report.items[1].motionLabel, 'Lake Swim');
  assert.equal(report.missingCount, 0);
  assert.equal(report.standInCount, 0);
});

test('actionOverrides acceptedStandIn marks a stand-in beat as ready', () => {
  const scene = makeScene();
  const report = analyzeScriptActions({
    scriptText: 'Nigel picks up the Red Ball.',
    sceneState: scene,
    actionOverrides: {
      0: {
        beatIndex: 0,
        motionPresetId: 'mot_idle',
        acceptedStandIn: true,
      },
    },
  });

  assert.equal(report.items[0].status, 'ready');
  assert.equal(report.standInCount, 0);
});

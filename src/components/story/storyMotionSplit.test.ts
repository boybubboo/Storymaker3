import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoryMotionChainStep, StorySceneItem } from '../../types/maker';
import {
  resolveSplittableMotionTargetsAtPlayhead,
  splitMotionChainStepsAtPlayhead,
} from './storyMotionSplit';

function makeStep(overrides: Partial<StoryMotionChainStep> = {}): StoryMotionChainStep {
  return {
    id: 'step_1',
    slot: 'dance',
    presetId: 'test_preset',
    label: 'Mixamo Combo',
    speed: 1,
    blendIn: 0.25,
    blendOut: 0.25,
    mirror: false,
    startTime: 0,
    durationNorm: 0.6,
    sourceDurationSec: 6,
    trimStartSec: 0,
    loop: false,
    ...overrides,
  };
}

test('splitMotionChainStepsAtPlayhead cuts accurately near edges and preserves trim offsets', () => {
  let seq = 1;
  // 10s timeline, 6s clip starting at 0; cut just 0.12s (0.012 norm) after start — previously broke at 0.03 threshold
  const res = splitMotionChainStepsAtPlayhead(
    [makeStep({ durationNorm: 0.6, sourceDurationSec: 6 })],
    'step_1',
    0.012,
    10,
    { idFactory: () => `split_${seq++}` }
  );

  assert.equal(res.splitCount, 1);
  assert.equal(res.nextChain.length, 2);
  const [left, right] = res.nextChain;
  assert.equal(left.id, 'step_1');
  assert.ok(Math.abs((left.durationNorm ?? 0) - 0.012) < 0.0001);
  assert.equal(left.trimStartSec, 0);
  assert.equal(left.sourceDurationSec, 6);

  assert.equal(right.id, 'split_1');
  assert.equal(right.label, 'Mixamo Combo (2)');
  assert.ok(Math.abs((right.startTime ?? 0) - 0.012) < 0.0001);
  assert.ok(Math.abs((right.durationNorm ?? 0) - 0.588) < 0.0001);
  assert.ok(Math.abs((right.trimStartSec ?? 0) - 0.12) < 0.001);
  assert.equal(right.sourceDurationSec, 6);
});

test('splitMotionChainStepsAtPlayhead preserves loop cycle sourceDurationSec and increments split label cleanly', () => {
  let seq = 10;
  const res = splitMotionChainStepsAtPlayhead(
    [
      makeStep({
        id: 'loop_1',
        label: 'Walk Cycle (2)',
        loop: true,
        speed: 1,
        startTime: 0.1,
        durationNorm: 0.5, // 4s on an 8s scene
        sourceDurationSec: 1.2, // 1.2s loop cycle must NOT inflate to 4s
        trimStartSec: 0.2,
      }),
    ],
    ['loop_1'],
    0.35, // +0.25 norm = +2.0s from clip start -> (0.2 + 2.0) % 1.2 = 1.0s
    8,
    { idFactory: () => `split_${seq++}` }
  );

  assert.equal(res.splitCount, 1);
  const [left, right] = res.nextChain;
  assert.equal(left.sourceDurationSec, 1.2);
  assert.equal(right.sourceDurationSec, 1.2);
  assert.equal(right.label, 'Walk Cycle (3)');
  assert.ok(Math.abs((right.trimStartSec ?? 0) - 1.0) < 0.001);
});

test('splitMotionChainStepsAtPlayhead ignores playhead outside clip unless fallbackMidpointIfOutside is true', () => {
  const step = makeStep({ startTime: 0.2, durationNorm: 0.3 });
  const strictRes = splitMotionChainStepsAtPlayhead([step], 'step_1', 0.05, 8);
  assert.equal(strictRes.splitCount, 0);
  assert.equal(strictRes.nextChain.length, 1);

  const fallbackRes = splitMotionChainStepsAtPlayhead([step], 'step_1', 0.05, 8, {
    fallbackMidpointIfOutside: true,
    idFactory: () => 'mid_right',
  });
  assert.equal(fallbackRes.splitCount, 1);
  assert.ok(Math.abs((fallbackRes.nextChain[1].startTime ?? 0) - 0.35) < 0.0001);
});

test('resolveSplittableMotionTargetsAtPlayhead uses explicit selection or falls back to active character clip at playhead', () => {
  const hero = {
    id: 'char_1',
    kind: 'character',
    name: 'Hero',
    motionChain: [
      makeStep({ id: 'base_1', startTime: 0.1, durationNorm: 0.5, label: 'Idle Walk' }),
      makeStep({
        id: 'arm_1',
        startTime: 0.2,
        durationNorm: 0.25,
        label: 'Wave',
        bodyMask: 'armsOnly',
      }),
    ],
  } as unknown as StorySceneItem;

  // No timeline selection -> targets both clips crossing playhead 0.3
  const autoBoth = resolveSplittableMotionTargetsAtPlayhead(
    { items: [hero], duration: 8 },
    [],
    hero,
    0.3
  );
  assert.ok(autoBoth);
  assert.deepEqual(autoBoth.stepIds, ['base_1', 'arm_1']);
  assert.equal(autoBoth.fromExplicitSelection, false);

  // Explicit selection on only arm_1 -> splits only arm_1
  const explicitOnly = resolveSplittableMotionTargetsAtPlayhead(
    { items: [hero], duration: 8 },
    [{ kind: 'motionClip', itemId: 'char_1', stepId: 'arm_1' }],
    hero,
    0.3
  );
  assert.ok(explicitOnly);
  assert.deepEqual(explicitOnly.stepIds, ['arm_1']);
  assert.equal(explicitOnly.fromExplicitSelection, true);

  // Outside all clips -> returns null
  const none = resolveSplittableMotionTargetsAtPlayhead(
    { items: [hero], duration: 8 },
    [],
    hero,
    0.05
  );
  assert.equal(none, null);
});

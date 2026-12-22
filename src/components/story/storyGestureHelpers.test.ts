import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGestureOverlayStep,
  findGestureOverlayOverlap,
  getActiveGestureOverlays,
  scaleGesturePuppetPose,
  STORY_QUICK_GESTURE_OVERLAYS,
} from './storyGestureHelpers';
import { evaluateLayeredCharacterMotionAndFace } from './storyLayerCurveHelpers';
import type { StorySceneItem } from '../../types/maker';

const makeChar = (overrides: Partial<StorySceneItem> = {}): StorySceneItem => ({
  id: 'char-hero',
  name: 'Hero',
  kind: 'character',
  visible: true,
  position: [0, 0, 0],
  rotationDeg: [0, 0, 0],
  scale: [1, 1, 1],
  animSlot: 'sit',
  animSpeed: 1,
  loop: true,
  volume: 1,
  clipStart: 0,
  clipDuration: 1,
  keyframes: [],
  ...overrides,
});

test('scaleGesturePuppetPose scales rotations around 0 and mirrors L/R joints cleanly', () => {
  const pointPreset = STORY_QUICK_GESTURE_OVERLAYS.find((p) => p.id === 'pointOut')!;
  const half = scaleGesturePuppetPose(pointPreset.puppetPose, 0.5, false);
  assert.equal(half?.rightArm?.rxDeg, -28);
  assert.equal(half?.rightArm?.rzDeg, 6);
  assert.equal(half?.leftArm, undefined);

  const mirrored = scaleGesturePuppetPose(pointPreset.puppetPose, 1, true);
  assert.equal(mirrored?.rightArm, undefined);
  assert.equal(mirrored?.leftArm?.rxDeg, -56);
  assert.equal(mirrored?.leftArm?.ryDeg, 10);
  assert.equal(mirrored?.leftArm?.rzDeg, -12);
});

test('buildGestureOverlayStep enforces autoTravel:false, safe blendIn/blendOut, and L/R hand mirroring', () => {
  const sipPreset = STORY_QUICK_GESTURE_OVERLAYS.find((p) => p.id === 'holdCupSip')!;
  const step = buildGestureOverlayStep(sipPreset, {
    id: 'gest_1',
    playhead: 0.4,
    sceneDurationSec: 10,
    durationSec: 2.5,
    mask: 'armsOnly',
    strength: 0.8,
    mirror: true,
    blendSec: 0.3,
  });

  assert.equal(step.autoTravel, false);
  assert.equal(step.bodyMask, 'armsOnly');
  assert.equal(step.mirror, true);
  assert.equal(step.startTime, 0.4);
  assert.equal(step.durationNorm, 0.25);
  assert.equal(step.blendIn, 0.3);
  assert.equal(step.blendOut, 0.3);
  assert.ok(step.puppetPose?.leftArm, 'Expected mirrored arm pose on leftArm');
  assert.equal(step.puppetPose?.rightArm, undefined);
  assert.equal(step.handPoses?.left?.preset, 'grip');
  assert.equal(step.handPoses?.right, undefined);
});

test('getActiveGestureOverlays and findGestureOverlayOverlap isolate upperBody/armsOnly clips', () => {
  const pointPreset = STORY_QUICK_GESTURE_OVERLAYS.find((p) => p.id === 'pointOut')!;
  const g1 = buildGestureOverlayStep(pointPreset, {
    id: 'g1',
    playhead: 0.2,
    sceneDurationSec: 10,
    durationSec: 2.0,
  });
  const baseWalk = {
    id: 'base1',
    presetId: 'mot_walk',
    label: 'Walk',
    slot: 'walk' as const,
    bodyMask: 'fullBody' as const,
    speed: 1,
    blendIn: 0.2,
    blendOut: 0.2,
    mirror: false,
    loop: true,
    startTime: 0,
    durationNorm: 1,
  };
  const chain = [baseWalk, g1];
  const overlays = getActiveGestureOverlays(chain);
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].id, 'g1');
  assert.equal(findGestureOverlayOverlap(chain, 0.3, 0.15)?.id, 'g1');
  assert.equal(findGestureOverlayOverlap(chain, 0.5, 0.15), null);
});

test('evaluateLayeredCharacterMotionAndFace smoothly blends overlay arm & hand poses in and back to neutral', () => {
  const shrugPreset = STORY_QUICK_GESTURE_OVERLAYS.find((p) => p.id === 'shrugReact')!;
  const shrugStep = buildGestureOverlayStep(shrugPreset, {
    id: 'shrug_1',
    playhead: 0.2,
    sceneDurationSec: 10,
    durationSec: 3.0,
    blendSec: 0.5,
  });
  const char = makeChar({
    motionChain: [
      {
        id: 'sit_base',
        presetId: 'mot_sit',
        label: 'Sit',
        slot: 'sit',
        bodyMask: 'fullBody',
        speed: 1,
        blendIn: 0.2,
        blendOut: 0.2,
        mirror: false,
        loop: true,
        startTime: 0,
        durationNorm: 1,
      },
      shrugStep,
    ],
  });

  // Before gesture: no arm override
  const before = evaluateLayeredCharacterMotionAndFace(char, 0.1, 10);
  assert.equal(before.puppetPose?.rightArm, undefined);

  // Peak of gesture: full shrug pose + open hand
  const peak = evaluateLayeredCharacterMotionAndFace(char, 0.35, 10);
  assert.equal(peak.puppetPose?.rightArm?.offsetY, 0.035);
  assert.equal(peak.puppetPose?.rightArm?.rzDeg, 26);
  assert.equal(peak.handPoses?.right?.splay, 0.45);

  // Halfway through fade-out: partial pose (smooth return to neutral)
  const fading = evaluateLayeredCharacterMotionAndFace(char, 0.475, 10);
  assert.ok((fading.puppetPose?.rightArm?.rzDeg ?? 0) > 1);
  assert.ok((fading.puppetPose?.rightArm?.rzDeg ?? 99) < 25);

  // After gesture ends: cleanly back to neutral
  const after = evaluateLayeredCharacterMotionAndFace(char, 0.65, 10);
  assert.equal(after.puppetPose?.rightArm, undefined);
});

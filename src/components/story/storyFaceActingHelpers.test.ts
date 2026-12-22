import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureQuickActingBeatOverride,
  findAdjacentFaceKeyTime,
  getFaceBeatCharacterKey,
  resolveEffectiveQuickActingBeat,
  scaleFaceBeatParams,
  smoothHeadPuppetLayerKeyframes,
  STORY_QUICK_ACTING_BEATS,
} from './storyFaceActingHelpers';
import type { StorySceneKeyframe } from '../../types/maker';

const makeKey = (overrides: Partial<StorySceneKeyframe> & { time: number }): StorySceneKeyframe => ({
  id: `k-${overrides.time}`,
  position: [0, 0, 0],
  rotationDeg: [0, 0, 0],
  scale: [1, 1, 1],
  ...overrides,
});

test('scaleFaceBeatParams scales smile/brow around 0 and eye lids around 1.0', () => {
  const smileBeat = STORY_QUICK_ACTING_BEATS.find((b) => b.id === 'smile')!;
  const half = scaleFaceBeatParams(smileBeat, 0.5, true);
  assert.equal(half.smile, 0.36);
  assert.equal(half.browRaise, 0.07);
  assert.equal(half.attachMouth, false);

  const surprisedBeat = STORY_QUICK_ACTING_BEATS.find((b) => b.id === 'surprised')!;
  const subtle = scaleFaceBeatParams(surprisedBeat, 0.5, false);
  assert.equal(subtle.eyeOpen, 1.16);
  assert.equal(subtle.upperLidOpen, 1.17);
  assert.equal(subtle.attachMouth, undefined);

  const big = scaleFaceBeatParams(surprisedBeat, 2.0, false);
  // Intensity clamped to 1.5 -> eyeOpen = 1 + 0.32 * 1.5 = 1.48, browRaise = 0.88 * 1.5 = 1.32 -> clamped to 1.2
  assert.equal(big.eyeOpen, 1.48);
  assert.equal(big.browRaise, 1.2);
});

test('scaleFaceBeatParams keeps attachMouth false for upperFaceOnly beats even when preserveLipSync is false', () => {
  const blinkBeat = STORY_QUICK_ACTING_BEATS.find((b) => b.id === 'softBlink')!;
  const out = scaleFaceBeatParams(blinkBeat, 1, false);
  assert.equal(out.attachMouth, false);
  assert.equal(out.eyeOpen, 0.08);
});

test('smoothHeadPuppetLayerKeyframes dampens spikes and anchors endpoints', () => {
  const keys: StorySceneKeyframe[] = [
    makeKey({ time: 0.4, faceHeadPose: { tiltLRDeg: 0, tiltFBDeg: 0, turnLRDeg: 0, shiftFB: 0, shiftLR: 0 } }),
    makeKey({ time: 0.2, faceHeadPose: { tiltLRDeg: 20, tiltFBDeg: -10, turnLRDeg: 16, shiftFB: 0.1, shiftLR: -0.08 } }),
    makeKey({ time: 0.0, faceHeadPose: { tiltLRDeg: 0, tiltFBDeg: 0, turnLRDeg: 0, shiftFB: 0, shiftLR: 0 } }),
  ];

  const smoothed = smoothHeadPuppetLayerKeyframes(keys, 2);
  assert.equal(smoothed.length, 3);
  assert.deepEqual(smoothed.map((k) => k.time), [0, 0.2, 0.4]);
  // Endpoints stay anchored
  assert.equal(smoothed[0].faceHeadPose?.tiltLRDeg, 0);
  assert.equal(smoothed[2].faceHeadPose?.tiltLRDeg, 0);
  // Middle spike reduced (20 -> 10 after 1 pass, 5 after 2 passes)
  assert.equal(smoothed[1].faceHeadPose?.tiltLRDeg, 5);
  assert.equal(smoothed[1].faceHeadPose?.tiltFBDeg, -2.5);
  assert.equal(smoothed[1].faceHeadPose?.turnLRDeg, 4);
  assert.equal(smoothed[1].faceHeadPose?.shiftFB, 0.025);
});

test('smoothHeadPuppetLayerKeyframes returns input unchanged when length < 3', () => {
  const two = [
    makeKey({ time: 0, faceHeadPose: { tiltLRDeg: 0 } }),
    makeKey({ time: 1, faceHeadPose: { tiltLRDeg: 12 } }),
  ];
  assert.equal(smoothHeadPuppetLayerKeyframes(two), two);
});

test('findAdjacentFaceKeyTime navigates face keys and ignores transform-only keys', () => {
  const keys: StorySceneKeyframe[] = [
    makeKey({ time: 0.1, kind: 'transform' }),
    makeKey({ time: 0.25, kind: 'face', expressionId: 'happy' }),
    makeKey({ time: 0.5, kind: 'transform' }),
    makeKey({ time: 0.75, faceParams: { smile: 0.4 } }),
    makeKey({ time: 0.9, kind: 'transform' }),
  ];

  assert.equal(findAdjacentFaceKeyTime(undefined, 0.5, 'prev'), null);
  assert.equal(findAdjacentFaceKeyTime([], 0.5, 'next'), null);
  assert.equal(findAdjacentFaceKeyTime(keys, 0.25, 'prev'), null);
  assert.equal(findAdjacentFaceKeyTime(keys, 0.5, 'prev'), 0.25);
  assert.equal(findAdjacentFaceKeyTime(keys, 0.5, 'next'), 0.75);
  assert.equal(findAdjacentFaceKeyTime(keys, 0.75, 'next'), null);
  assert.equal(findAdjacentFaceKeyTime(keys, 0.25, 'next'), 0.75);
});

test('captureQuickActingBeatOverride preserves zeroed base channels and merges cleanly', () => {
  const smileBeat = STORY_QUICK_ACTING_BEATS.find((b) => b.id === 'smile')!;
  const ov = captureQuickActingBeatOverride(
    smileBeat,
    { smile: 0.45, browRaise: 0, eyeSquint: 0.2, eyeOpen: 1.0, attachMouth: true },
    { tiltLRDeg: 0, tiltFBDeg: -4 }
  );

  // Base beat touched browRaise (0.14), so dialing it back to 0 must stick in the override
  assert.equal(ov.faceParams.browRaise, 0);
  assert.equal(ov.faceParams.smile, 0.45);
  assert.equal(ov.faceParams.eyeSquint, 0.2);
  assert.equal(ov.faceParams.eyeOpen, undefined);
  assert.equal(ov.faceParams.attachMouth, undefined);
  assert.equal(ov.headPose?.tiltLRDeg, 0);
  assert.equal(ov.headPose?.tiltFBDeg, -4);

  const merged = resolveEffectiveQuickActingBeat(smileBeat, ov);
  assert.equal(merged.faceParams.smile, 0.45);
  assert.equal(merged.faceParams.browRaise, 0);
  assert.equal(merged.headPose?.tiltFBDeg, -4);
  assert.equal(merged.expressionId, 'happy');
});

test('getFaceBeatCharacterKey prefers customAssetId/assetId, then monsterId, then normalized name', () => {
  assert.equal(
    getFaceBeatCharacterKey({ id: '1', name: 'Hero', customAssetId: 'abc' }),
    'asset:abc'
  );
  assert.equal(
    getFaceBeatCharacterKey({
      id: '2',
      name: 'Friend',
      actorTarget: { kind: 'customAsset', assetId: 'xyz' },
    }),
    'asset:xyz'
  );
  assert.equal(
    getFaceBeatCharacterKey({ id: '3', name: '  Moss Guy  ' }),
    'char:moss guy'
  );
});

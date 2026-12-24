import test from 'node:test';
import assert from 'node:assert/strict';
import type { StorySceneItem } from '../../types/maker';
import {
  computeMotionChainSeamAlignment,
  describeMotionSeam,
  unwrapShortestYawDeltaDeg,
  type PresetForSeamAlign,
} from './storyMotionSeamAlign';

function makeCharItem(steps: NonNullable<StorySceneItem['motionChain']>): Pick<StorySceneItem, 'motionChain'> {
  return { motionChain: steps };
}

test('unwrapShortestYawDeltaDeg picks shortest rotational direction across +-180 seam', () => {
  assert.equal(unwrapShortestYawDeltaDeg(350), -10);
  assert.equal(unwrapShortestYawDeltaDeg(-350), 10);
  assert.equal(unwrapShortestYawDeltaDeg(190), -170);
  assert.equal(unwrapShortestYawDeltaDeg(0), 0);
});

test('Turn Around 180° -> Sit Down (starts at 0°) produces 0° extra seam correction (no double-turn)', () => {
  const presets: Record<string, PresetForSeamAlign> = {
    turn180: {
      id: 'native_turn_180',
      aiActionRole: 'turn',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 0, 0] } },
        { id: 'k2', time: 1, bones: { hips: [0, 180, 0] } },
      ],
    },
    sitDown: {
      id: 'sit_down',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 0, 0] }, hipsOffsetY: 0 },
        { id: 'k2', time: 1, bones: { hips: [0, 0, 0] }, hipsOffsetY: -0.3 },
      ],
    },
  };

  const item = makeCharItem([
    {
      id: 's1',
      presetId: 'turn180',
      label: 'Turn Around',
      slot: 'idle',
      speed: 1,
      blendIn: 0.2,
      blendOut: 0.2,
      mirror: false,
      loop: false,
      startTime: 0,
      durationNorm: 0.5,
    },
    {
      id: 's2',
      presetId: 'sitDown',
      label: 'Sit Down',
      slot: 'sit',
      speed: 1,
      blendIn: 0.35,
      blendOut: 0.2,
      mirror: false,
      loop: false,
      startTime: 0.5,
      durationNorm: 0.5,
      alignToPrev: true,
    },
  ]);

  const resolver = (id: string | null | undefined) => (id ? presets[id] ?? null : null);
  const seam = computeMotionChainSeamAlignment(item, 0.75, 4.0, resolver);
  assert.ok(Math.abs(seam.seamYawDeg) < 0.01, `expected 0° double-turn correction, got ${seam.seamYawDeg}`);

  const desc = describeMotionSeam(item, 's2', 4.0, resolver);
  assert.equal(desc.yawCorrectionDeg, 0);
});

test('Backwards imported clip (starts at 180°) after Idle (0°) auto-aligns to match 0° facing', () => {
  const presets: Record<string, PresetForSeamAlign> = {
    idle: {
      id: 'idle',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 0, 0] }, hipsOffsetY: 0 },
        { id: 'k2', time: 1, bones: { hips: [0, 0, 0] }, hipsOffsetY: 0 },
      ],
    },
    backwardsWave: {
      id: 'backwards_wave',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 180, 0] }, hipsOffsetY: -0.2 },
        { id: 'k2', time: 1, bones: { hips: [0, 180, 0] }, hipsOffsetY: -0.2 },
      ],
    },
  };

  const item = makeCharItem([
    {
      id: 's1',
      presetId: 'idle',
      label: 'Idle',
      slot: 'idle',
      speed: 1,
      blendIn: 0.2,
      blendOut: 0.2,
      mirror: false,
      loop: true,
      startTime: 0,
      durationNorm: 0.5,
    },
    {
      id: 's2',
      presetId: 'backwardsWave',
      label: 'Wave',
      slot: 'wave',
      speed: 1,
      blendIn: 0.4,
      blendOut: 0.2,
      mirror: false,
      loop: false,
      startTime: 0.5,
      durationNorm: 0.5,
      alignToPrev: true,
    },
  ]);

  const resolver = (id: string | null | undefined) => (id ? presets[id] ?? null : null);

  // At entry (2.0s / 4.0s = 0.5): full -180° yaw match and full +0.20m height bridge
  const atEntry = computeMotionChainSeamAlignment(item, 0.5, 4.0, resolver);
  assert.ok(Math.abs(Math.abs(atEntry.seamYawDeg) - 180) < 0.01, `expected ±180° yaw fix, got ${atEntry.seamYawDeg}`);
  assert.ok(Math.abs(atEntry.heightBridgeOffsetY - 0.2) < 0.01, `expected +0.20m height bridge, got ${atEntry.heightBridgeOffsetY}`);

  // After blendIn finishes (2.5s / 4.0s = 0.625): yaw stays locked at ±180° while height bridge eases back to 0
  const settled = computeMotionChainSeamAlignment(item, 0.625, 4.0, resolver);
  assert.ok(Math.abs(Math.abs(settled.seamYawDeg) - 180) < 0.01);
  assert.ok(Math.abs(settled.heightBridgeOffsetY) < 0.005, `expected height bridge to settle to 0, got ${settled.heightBridgeOffsetY}`);

  // Without alignToPrev, zero seam adjustments are applied (opt-in safety)
  const unaligned = makeCharItem([item.motionChain![0], { ...item.motionChain![1], alignToPrev: false }]);
  const offResult = computeMotionChainSeamAlignment(unaligned, 0.5, 4.0, resolver);
  assert.equal(offResult.seamYawDeg, 0);
  assert.equal(offResult.heightBridgeOffsetY, 0);
});

test('Sideways clip (90°) after Turn Around 180° corrects exactly -90° to keep facing 180°', () => {
  const presets: Record<string, PresetForSeamAlign> = {
    turn180: {
      id: 'native_turn_180',
      aiActionRole: 'turn',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 0, 0] } },
        { id: 'k2', time: 1, bones: { hips: [0, 180, 0] } },
      ],
    },
    sidewaysClip: {
      id: 'sideways_clip',
      duration: 1.0,
      keyframes: [
        { id: 'k1', time: 0, bones: { hips: [0, 90, 0] } },
        { id: 'k2', time: 1, bones: { hips: [0, 90, 0] } },
      ],
    },
  };
  const item = makeCharItem([
    {
      id: 's1',
      presetId: 'turn180',
      label: 'Turn',
      slot: 'idle',
      speed: 1,
      blendIn: 0.2,
      blendOut: 0.2,
      mirror: false,
      loop: false,
      startTime: 0,
      durationNorm: 0.5,
    },
    {
      id: 's2',
      presetId: 'sidewaysClip',
      label: 'Sideways',
      slot: 'idle',
      speed: 1,
      blendIn: 0.3,
      blendOut: 0.2,
      mirror: false,
      loop: false,
      startTime: 0.5,
      durationNorm: 0.5,
      alignToPrev: true,
    },
  ]);

  const resolver = (id: string | null | undefined) => (id ? presets[id] ?? null : null);
  const seam = computeMotionChainSeamAlignment(item, 0.75, 4.0, resolver);
  assert.ok(Math.abs(seam.seamYawDeg + 90) < 0.01, `expected -90° yaw correction, got ${seam.seamYawDeg}`);
  const desc = describeMotionSeam(item, 's2', 4.0, resolver);
  assert.equal(desc.yawCorrectionDeg, -90);
});

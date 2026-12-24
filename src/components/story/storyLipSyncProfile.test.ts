import test from 'node:test';
import assert from 'node:assert/strict';
import { NEUTRAL_MOUTH, PHONEME_LIBRARY, type MouthShape } from '../../three/animation/voiceDirector';
import type { StorySpeechTrackClip } from '../../types/maker';
import {
  applyCharacterLipSyncProfile,
  DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
  evaluateSpeechClipsAtSec,
} from './storyHelpers';

function approx(actual: number, expected: number, eps = 1e-3, label = 'value') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected} (+/-${eps}), got ${actual}`
  );
}

test('applyCharacterLipSyncProfile leaves shape untouched when all scales are 1', () => {
  const shape: MouthShape = { ...NEUTRAL_MOUTH, openAh: 0.7, wideEe: 0.4, roundOo: 0.5 };
  const result = applyCharacterLipSyncProfile(shape, DEFAULT_CHARACTER_LIP_SYNC_PROFILE);
  approx(result.openAh, 0.7, 1e-4, 'openAh');
  approx(result.wideEe, 0.4, 1e-4, 'wideEe');
  approx(result.roundOo, 0.5, 1e-4, 'roundOo');
});

test('applyCharacterLipSyncProfile independently scales jaw, width, round, and strength with clamping', () => {
  const shape: MouthShape = {
    ...NEUTRAL_MOUTH,
    openAh: 0.8,
    jawBoneAmount: 0.5,
    wideEe: 0.5,
    roundOo: 0.6,
    pursed: 0.7,
  };
  const scaled = applyCharacterLipSyncProfile(shape, {
    strength: 1.2,
    jawScale: 0.5,
    widthScale: 1.5,
    roundScale: 1.4,
  });

  approx(scaled.openAh, 0.8 * 0.5 * 1.2, 1e-3, 'openAh');
  approx(scaled.jawBoneAmount ?? 0, 0.5 * 0.5 * 1.2, 1e-3, 'jawBoneAmount');
  approx(scaled.wideEe, 0.5 * 1.5 * 1.2, 1e-3, 'wideEe');
  approx(scaled.roundOo, 0.6 * 1.4 * 1.2, 1e-3, 'roundOo');
  approx(scaled.pursed ?? 0, 1.0, 1e-3, 'pursed clamped to 1');
});

test('negative offsetMs opens mouth early (anticipation) and per-clip offset overrides character default', () => {
  const clip: StorySpeechTrackClip = {
    id: 'sp_1',
    characterId: 'char_hero',
    name: 'Hello',
    source: 'tts',
    startTimeNorm: 0.2, // 1.0s on a 5s scene
    durationSec: 1.0,
    dialogueText: 'ah',
    words: [
      {
        id: 'w1',
        text: 'ah',
        start: 0.0,
        end: 0.5,
        chips: [{ id: 'c1', phoneme: 'ai', weight: 1 }],
      },
      {
        id: 'w2',
        text: 'oo',
        start: 0.5,
        end: 1.0,
        chips: [{ id: 'c2', phoneme: 'u', weight: 1 }],
      },
    ],
  };

  // At 0.93s (70ms before clip starts at 1.0s), -60ms lead-in maps to -0.01s (inside active lead-in).
  const earlyWithLead = evaluateSpeechClipsAtSec(
    [clip],
    0.93,
    5.0,
    PHONEME_LIBRARY,
    { offsetMs: -60, smoothness: 0 }
  );
  assert.equal(earlyWithLead.speaking, true, 'lead-in should start mouth slightly before audio onset');
  assert.ok(earlyWithLead.mouth.openAh > 0.25, `expected openAh > 0.25, got ${earlyWithLead.mouth.openAh}`);

  // At the exact same moment with 0ms offset (beyond resolveMouthAt's built-in 38ms ramp), mouth is still closed.
  const noLead = evaluateSpeechClipsAtSec(
    [clip],
    0.93,
    5.0,
    PHONEME_LIBRARY,
    { offsetMs: 0, smoothness: 0 }
  );
  assert.equal(noLead.speaking, false, 'with 0ms offset mouth should not open 70ms before clip starts');

  // Per-clip offsetMs (+80ms) overrides character default (-60ms), so 1.01s maps to -0.07s (closed).
  const clipDelayed: StorySpeechTrackClip = { ...clip, lipSyncOffsetMs: 80 };
  const delayedEval = evaluateSpeechClipsAtSec(
    [clipDelayed],
    1.01,
    5.0,
    PHONEME_LIBRARY,
    { offsetMs: -60, smoothness: 0 }
  );
  assert.equal(delayedEval.speaking, false, 'per-clip +80ms offset should override character -60ms default');
});

test('co-articulation smoothness gently blends neighboring phonemes', () => {
  const clip: StorySpeechTrackClip = {
    id: 'sp_2',
    characterId: 'char_hero',
    name: 'Transition',
    source: 'tts',
    startTimeNorm: 0,
    durationSec: 1.0,
    dialogueText: 'ah oo',
    words: [
      {
        id: 'w1',
        text: 'ah',
        start: 0.0,
        end: 0.25,
        chips: [{ id: 'c1', phoneme: 'ai', weight: 1 }],
      },
      {
        id: 'w2',
        text: 'oo',
        start: 0.25,
        end: 0.5,
        chips: [{ id: 'c2', phoneme: 'u', weight: 1 }],
      },
    ],
  };

  // Sample right near the transition boundary at 0.24s (inside 'ah', just before 'oo')
  const crisp = evaluateSpeechClipsAtSec([clip], 0.24, 5.0, PHONEME_LIBRARY, {
    offsetMs: 0,
    smoothness: 0,
  });
  const smooth = evaluateSpeechClipsAtSec([clip], 0.24, 5.0, PHONEME_LIBRARY, {
    offsetMs: 0,
    smoothness: 0.85,
  });

  assert.ok(
    smooth.mouth.roundOo > crisp.mouth.roundOo + 0.05,
    `expected smoothing to blend upcoming OO (${smooth.mouth.roundOo}) above crisp (${crisp.mouth.roundOo})`
  );
  assert.ok(
    smooth.mouth.openAh < crisp.mouth.openAh,
    `expected smoothing to soften AH peak (${smooth.mouth.openAh}) below crisp (${crisp.mouth.openAh})`
  );
});

test('blendMouthShapes and speech co-articulation smoothing preserve sculpted viseme pinOffsets', () => {
  const customO: MouthShape = {
    ...NEUTRAL_MOUTH,
    openAh: 0.6,
    roundOo: 1.2,
    mouthFunnelO: 0.72,
    pinOffsets: {
      upperLipMid: [0, 0.014, 0.008],
      lowerLipMid: [0, -0.012, 0.006],
    },
  };
  const customLib = PHONEME_LIBRARY.map((p) => (p.id === 'o' ? { ...p, shape: customO } : p));
  const clip: StorySpeechTrackClip = {
    id: 'sp_pins',
    characterId: 'char_nigel',
    name: 'To',
    source: 'tts',
    startTimeNorm: 0,
    durationSec: 1.0,
    dialogueText: 'to',
    words: [
      {
        id: 'w1',
        text: 'to',
        start: 0.0,
        end: 0.6,
        chips: [{ id: 'c1', phoneme: 'o', weight: 1 }],
      },
    ],
  };

  const evaluated = evaluateSpeechClipsAtSec([clip], 0.3, 2.0, customLib, {
    strength: 1,
    jawScale: 0.2,
    widthScale: 0.2,
    roundScale: 1.8,
    offsetMs: 0,
    smoothness: 0.35,
  });

  assert.equal(evaluated.speaking, true);
  assert.ok(
    evaluated.mouth.pinOffsets?.upperLipMid &&
      evaluated.mouth.pinOffsets.upperLipMid[1] > 0.008,
    `expected sculpted O upperLipMid pinOffset to survive smoothing (got ${JSON.stringify(evaluated.mouth.pinOffsets)})`
  );
  assert.ok(
    evaluated.mouth.pinOffsets?.lowerLipMid &&
      evaluated.mouth.pinOffsets.lowerLipMid[1] < -0.007,
    `expected sculpted O lowerLipMid pinOffset to survive smoothing (got ${JSON.stringify(evaluated.mouth.pinOffsets)})`
  );
  approx(evaluated.mouth.openAh, 0.6 * 0.2, 0.02, 'smoothed O jaw scale');
});


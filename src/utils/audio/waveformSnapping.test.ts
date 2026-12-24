import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSamplesSnapFeatures,
  snapTimeToAudioFeature,
} from './waveformSnapping';

function buildTwoSyllableSignal(sampleRate = 16000): Float32Array {
  const durationSec = 1.2;
  const total = Math.round(durationSec * sampleRate);
  const pcm = new Float32Array(total);
  const addTone = (startSec: number, endSec: number, freq: number) => {
    const s0 = Math.floor(startSec * sampleRate);
    const s1 = Math.floor(endSec * sampleRate);
    for (let i = s0; i < s1; i++) {
      const u = (i - s0) / Math.max(1, s1 - s0);
      const env = Math.sin(u * Math.PI);
      pcm[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * 0.7 * env;
    }
  };
  // Syllable 1: 0.10..0.45s, Silence valley centered around 0.55s, Syllable 2: 0.65..1.00s
  addTone(0.1, 0.45, 220);
  addTone(0.65, 1.0, 260);
  return pcm;
}

test('analyzeSamplesSnapFeatures detects valleys, transient onsets, and high-res peaks', () => {
  const pcm = buildTwoSyllableSignal();
  const feats = analyzeSamplesSnapFeatures(pcm, 16000, 120);

  assert.ok(feats.durationSec > 1.15 && feats.durationSec < 1.25);
  assert.equal(feats.highResPeaks.length, 120);
  assert.ok(feats.onsetsSec.length >= 2, `expected >=2 onsets, got ${JSON.stringify(feats.onsetsSec)}`);
  assert.ok(
    feats.valleysSec.some((v) => v >= 0.44 && v <= 0.66),
    `expected silence valley between syllables (0.44..0.66s), got ${JSON.stringify(feats.valleysSec)}`
  );
});

test('snapTimeToAudioFeature snaps within threshold and leaves distant drags untouched', () => {
  const pcm = buildTwoSyllableSignal();
  const feats = analyzeSamplesSnapFeatures(pcm, 16000, 120);
  const valley = feats.valleysSec.find((v) => v >= 0.44 && v <= 0.66);
  assert.ok(valley !== undefined, 'valley must exist for snap test');

  const near = snapTimeToAudioFeature(valley + 0.025, feats, 0.045);
  assert.equal(near.snapped, true);
  assert.equal(near.kind, 'valley');
  assert.ok(Math.abs(near.snappedSec - valley) < 1e-4);

  const far = snapTimeToAudioFeature(0.28, feats, 0.03);
  assert.equal(far.snapped, false);
  assert.equal(far.kind, null);
  assert.equal(far.snappedSec, 0.28);
});

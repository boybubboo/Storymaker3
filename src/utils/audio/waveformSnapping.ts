import { useEffect, useState } from 'react';
import { AudioEngine } from './audio';
import {
  autoTimeWords,
  type DialogueWord,
} from '../../three/animation/voiceDirector';

export type AudioSnapFeatureKind = 'valley' | 'onset' | 'zero';

export interface AudioSnapFeatures {
  durationSec: number;
  hopSec: number;
  /** Normalized RMS envelope sampled at `hopSec` intervals (0..1). */
  envelope: number[];
  /** Detected local energy minima (silence dips / pauses between words). */
  valleysSec: number[];
  /** Detected sharp positive energy flux peaks (syllable / word transients). */
  onsetsSec: number[];
  /** Waveform zero-crossing times near low-energy boundaries for glitch-free cuts. */
  zeroCrossingsSec: number[];
  /** High-density normalized waveform peaks (0.06..1.0) for crisp timeline rendering. */
  highResPeaks: number[];
}

export interface AudioSnapResult {
  snappedSec: number;
  snapped: boolean;
  kind: AudioSnapFeatureKind | null;
}

const snapFeaturesCache = new Map<string, AudioSnapFeatures>();
const snapFeaturesPending = new Map<string, Promise<AudioSnapFeatures | null>>();

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function pruneTooClose(times: number[], minGapSec: number): number[] {
  if (times.length <= 1) return times;
  const sorted = [...times].sort((a, b) => a - b);
  const out: number[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - out[out.length - 1] >= minGapSec) {
      out.push(sorted[i]);
    }
  }
  return out;
}

/**
 * Pure PCM analyzer usable both in the browser and in Node unit tests.
 * Extracts acoustic energy valleys, transient syllable onsets, zero-crossings near valleys,
 * and high-density normalized waveform peaks.
 */
export function analyzeSamplesSnapFeatures(
  samples: Float32Array,
  sampleRate: number,
  peakCount = 180
): AudioSnapFeatures {
  const safeRate = Math.max(1000, Math.round(sampleRate || 22050));
  const total = samples.length;
  const durationSec = total > 0 ? total / safeRate : 0;
  const hopSec = 0.01; // 10ms resolution

  if (total === 0 || durationSec <= 0.01) {
    return {
      durationSec: 0,
      hopSec,
      envelope: [],
      valleysSec: [],
      onsetsSec: [],
      zeroCrossingsSec: [],
      highResPeaks: new Array(Math.max(12, peakCount)).fill(0.06),
    };
  }

  // 1. Compute 10ms RMS energy envelope
  const hopSamples = Math.max(1, Math.round(safeRate * hopSec));
  const frameCount = Math.max(1, Math.floor(total / hopSamples));
  const rawEnv = new Float32Array(frameCount);
  let maxEnv = 1e-5;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(total, start + hopSamples);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    rawEnv[f] = rms;
    if (rms > maxEnv) maxEnv = rms;
  }

  // Smooth lightly with a 3-tap triangle kernel to avoid jittery false valleys
  const envelope: number[] = new Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const a = rawEnv[Math.max(0, f - 1)];
    const b = rawEnv[f];
    const c = rawEnv[Math.min(frameCount - 1, f + 1)];
    envelope[f] = clamp((a * 0.25 + b * 0.5 + c * 0.25) / maxEnv, 0, 1);
  }

  // 2. Detect acoustic energy valleys:
  //    (a) contiguous silence pauses between words (where energy stays below 0.09)
  //    (b) narrower local minima between voiced syllables
  const rawValleys: Array<{ t: number; depth: number }> = [];
  const silenceThresh = 0.09;
  let gapStart = -1;
  for (let f = 0; f <= frameCount; f++) {
    const isSilent = f < frameCount && envelope[f] < silenceThresh;
    if (isSilent) {
      if (gapStart < 0) gapStart = f;
    } else if (gapStart >= 0) {
      const gapEnd = f - 1;
      const gapLenFrames = gapEnd - gapStart + 1;
      const hasLeftVoice = gapStart > 0 && envelope[Math.max(0, gapStart - 2)] >= silenceThresh;
      const hasRightVoice = f < frameCount && envelope[Math.min(frameCount - 1, f + 1)] >= silenceThresh;
      if (gapLenFrames >= 3 && (hasLeftVoice || hasRightVoice)) {
        if (gapLenFrames <= 24) {
          // Short inter-word gap (30-240ms): place valley right at the quiet center
          const midFrame = Math.round((gapStart + gapEnd) * 0.5);
          rawValleys.push({ t: midFrame * hopSec, depth: 0.9 });
        } else {
          // Longer pause (>240ms): snap near both the trailing release and next word attack
          if (hasLeftVoice) rawValleys.push({ t: (gapStart + 2) * hopSec, depth: 0.85 });
          if (hasRightVoice) rawValleys.push({ t: (gapEnd - 2) * hopSec, depth: 0.85 });
        }
      }
      gapStart = -1;
    }
  }

  const win = 5; // +/- 50ms neighborhood for inter-syllable dips
  for (let f = win; f < frameCount - win; f++) {
    const cur = envelope[f];
    if (cur > 0.42 || cur < silenceThresh) continue;
    let isMin = true;
    let leftPeak = cur;
    let rightPeak = cur;
    for (let k = 1; k <= win; k++) {
      if (envelope[f - k] < cur || envelope[f + k] < cur) {
        isMin = false;
        break;
      }
      if (envelope[f - k] > leftPeak) leftPeak = envelope[f - k];
      if (envelope[f + k] > rightPeak) rightPeak = envelope[f + k];
    }
    if (!isMin) continue;
    const prominence = Math.min(leftPeak - cur, rightPeak - cur);
    if (prominence >= 0.045) {
      rawValleys.push({ t: f * hopSec, depth: prominence + (0.45 - cur) });
    }
  }
  // Keep strongest valleys spaced at least 55ms apart
  rawValleys.sort((a, b) => b.depth - a.depth);
  const selectedValleys: number[] = [];
  for (const v of rawValleys) {
    if (selectedValleys.every((existing) => Math.abs(existing - v.t) >= 0.055)) {
      selectedValleys.push(Number(v.t.toFixed(4)));
    }
  }
  selectedValleys.sort((a, b) => a - b);

  // 3. Detect transient syllable/word onsets (sharp positive energy flux)
  const rawOnsets: Array<{ t: number; strength: number }> = [];
  for (let f = 2; f < frameCount - 1; f++) {
    const prev = (envelope[f - 2] + envelope[f - 1]) * 0.5;
    const cur = envelope[f];
    const next = envelope[f + 1];
    const flux = Math.max(cur, next) - prev;
    if (flux >= 0.14 && cur >= 0.11 && cur >= envelope[f - 1]) {
      rawOnsets.push({ t: f * hopSec, strength: flux });
    }
  }
  rawOnsets.sort((a, b) => b.strength - a.strength);
  const selectedOnsets: number[] = [];
  for (const o of rawOnsets) {
    if (selectedOnsets.every((existing) => Math.abs(existing - o.t) >= 0.065)) {
      selectedOnsets.push(Number(o.t.toFixed(4)));
    }
  }
  selectedOnsets.sort((a, b) => a - b);

  // 4. Find clean zero-crossings around each detected valley (within +/- 12ms)
  const zeroCrossingsRaw: number[] = [];
  const zcRadius = Math.round(safeRate * 0.012);
  const anchorTimes = selectedValleys.length > 0 ? selectedValleys : selectedOnsets;
  for (const t of anchorTimes) {
    const center = clamp(Math.round(t * safeRate), 1, Math.max(1, total - 2));
    const lo = Math.max(1, center - zcRadius);
    const hi = Math.min(total - 1, center + zcRadius);
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = lo; i <= hi; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      if ((a <= 0 && b > 0) || (a >= 0 && b < 0)) {
        const d = Math.abs(i - center);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      zeroCrossingsRaw.push(Number((bestIdx / safeRate).toFixed(4)));
    }
  }
  const zeroCrossingsSec = pruneTooClose(zeroCrossingsRaw, 0.04);

  // 5. High-density waveform peaks for crisp timeline rendering
  const count = Math.max(12, Math.min(320, Math.round(peakCount)));
  const rawPeaks = new Float32Array(count);
  let globalMax = 1e-4;
  const step = total / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(total, Math.max(start + 1, Math.floor((b + 1) * step)));
    const stride = Math.max(1, Math.floor((end - start) / 64));
    let peak = 0;
    let sumSq = 0;
    let n = 0;
    for (let i = start; i < end; i += stride) {
      const v = Math.abs(samples[i]);
      if (v > peak) peak = v;
      sumSq += v * v;
      n++;
    }
    const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
    const val = peak * 0.68 + rms * 0.52;
    rawPeaks[b] = val;
    if (val > globalMax) globalMax = val;
  }
  const highResPeaks: number[] = new Array(count);
  for (let b = 0; b < count; b++) {
    highResPeaks[b] = clamp(Math.pow(rawPeaks[b] / globalMax, 0.78), 0.06, 1);
  }

  return {
    durationSec,
    hopSec,
    envelope,
    valleysSec: selectedValleys,
    onsetsSec: selectedOnsets,
    zeroCrossingsSec,
    highResPeaks,
  };
}

export function analyzeAudioSnapFeatures(
  buffer: AudioBuffer,
  peakCount = 180
): AudioSnapFeatures {
  return analyzeSamplesSnapFeatures(buffer.getChannelData(0), buffer.sampleRate, peakCount);
}

/**
 * Snaps a local clip time (`rawSec`) to the nearest acoustic valley, transient onset,
 * or zero-crossing within `thresholdSec` (default 45ms).
 * Priority: valleys (pauses between words) > onsets (word attack transients) > zero-crossings.
 */
export function snapTimeToAudioFeature(
  rawSec: number,
  features: AudioSnapFeatures | null | undefined,
  thresholdSec = 0.045
): AudioSnapResult {
  if (!features || !Number.isFinite(rawSec) || thresholdSec <= 0) {
    return { snappedSec: rawSec, snapped: false, kind: null };
  }

  const findNearest = (list: number[], maxDist: number): { t: number; dist: number } | null => {
    let bestT = rawSec;
    let bestDist = maxDist;
    let found = false;
    for (let i = 0; i < list.length; i++) {
      const dist = Math.abs(list[i] - rawSec);
      if (dist <= bestDist) {
        bestDist = dist;
        bestT = list[i];
        found = true;
      }
    }
    return found ? { t: bestT, dist: bestDist } : null;
  };

  // Prefer silence valleys slightly by checking them first
  const valley = findNearest(features.valleysSec, thresholdSec);
  const onset = findNearest(features.onsetsSec, thresholdSec * 0.9);
  const zero = findNearest(features.zeroCrossingsSec, thresholdSec * 0.7);

  if (valley && (!onset || valley.dist <= onset.dist + 0.012)) {
    return { snappedSec: valley.t, snapped: true, kind: 'valley' };
  }
  if (onset) {
    return { snappedSec: onset.t, snapped: true, kind: 'onset' };
  }
  if (zero) {
    return { snappedSec: zero.t, snapped: true, kind: 'zero' };
  }

  return { snappedSec: rawSec, snapped: false, kind: null };
}

/**
 * Enhanced local fallback aligner: starts from `autoTimeWords` and magnetically nudges
 * word boundaries toward detected acoustic energy valleys & syllable onsets.
 */
export function alignWordsWithAudioFeatures(
  script: string,
  spans: [number, number][],
  durationSec: number,
  audioEnv: Float32Array | null,
  features: AudioSnapFeatures | null | undefined
): DialogueWord[] {
  const words = autoTimeWords(script, spans, durationSec, audioEnv);
  if (!features || words.length <= 1) return words;

  const adjusted = words.map((w) => ({ ...w }));
  const snapThresh = 0.06;

  for (let i = 0; i < adjusted.length; i++) {
    const cur = adjusted[i];
    const prev = i > 0 ? adjusted[i - 1] : null;
    const next = i < adjusted.length - 1 ? adjusted[i + 1] : null;

    // Snap word start to nearby onset or valley without colliding with previous word
    const startSnap = snapTimeToAudioFeature(cur.start, features, snapThresh);
    if (startSnap.snapped) {
      const minStart = prev ? prev.start + 0.06 : 0;
      const maxStart = cur.end - 0.06;
      if (startSnap.snappedSec >= minStart && startSnap.snappedSec <= maxStart) {
        cur.start = Number(startSnap.snappedSec.toFixed(4));
        if (prev && prev.end > cur.start) {
          prev.end = cur.start;
        }
      }
    }

    // Snap word end to nearby valley without colliding with next word
    const endSnap = snapTimeToAudioFeature(cur.end, features, snapThresh);
    if (endSnap.snapped && endSnap.kind === 'valley') {
      const minEnd = cur.start + 0.06;
      const maxEnd = next ? next.end - 0.06 : durationSec;
      if (endSnap.snappedSec >= minEnd && endSnap.snappedSec <= maxEnd) {
        cur.end = Number(endSnap.snappedSec.toFixed(4));
        if (next && next.start < cur.end) {
          next.start = cur.end;
        }
      }
    }
  }

  return adjusted;
}

export async function loadAudioSnapFeatures(
  audioClipId: string,
  peakCount = 180
): Promise<AudioSnapFeatures | null> {
  if (!audioClipId) return null;
  const cached = snapFeaturesCache.get(audioClipId);
  if (cached) return cached;

  const inflight = snapFeaturesPending.get(audioClipId);
  if (inflight) return inflight;

  const p = (async () => {
    try {
      const res = await AudioEngine.getClipBuffer(audioClipId);
      if (res.buffer) {
        const feats = analyzeAudioSnapFeatures(res.buffer, peakCount);
        snapFeaturesCache.set(audioClipId, feats);
        return feats;
      }
      return null;
    } catch {
      return null;
    } finally {
      snapFeaturesPending.delete(audioClipId);
    }
  })();

  snapFeaturesPending.set(audioClipId, p);
  return p;
}

/**
 * React hook resolving acoustic snap features (valleys, onsets, zero-crossings, high-res peaks)
 * for speech clips on the Story timeline.
 */
export function useAudioSnapFeatures(
  clipIds: string[]
): Record<string, AudioSnapFeatures> {
  const uniqueKey = Array.from(new Set(clipIds.filter(Boolean)))
    .sort()
    .join('|');

  const [map, setMap] = useState<Record<string, AudioSnapFeatures>>(() => {
    const init: Record<string, AudioSnapFeatures> = {};
    for (const id of clipIds) {
      if (!id) continue;
      const cached = snapFeaturesCache.get(id);
      if (cached) init[id] = cached;
    }
    return init;
  });

  useEffect(() => {
    if (!uniqueKey) return;
    const ids = uniqueKey.split('|').filter(Boolean);
    let cancelled = false;

    const missing = ids.filter((id) => !snapFeaturesCache.has(id));
    if (missing.length === 0) {
      setMap((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const id of ids) {
          const cached = snapFeaturesCache.get(id);
          if (cached && next[id] !== cached) {
            next[id] = cached;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      return;
    }

    Promise.all(missing.map(async (id) => ({ id, feats: await loadAudioSnapFeatures(id) }))).then(
      (results) => {
        if (cancelled) return;
        setMap((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const { id, feats } of results) {
            if (feats && next[id] !== feats) {
              next[id] = feats;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    );

    return () => {
      cancelled = true;
    };
  }, [uniqueKey]);

  return map;
}

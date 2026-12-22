import { DEFAULT_FACE, type FaceParams } from '../../three/animation/voiceDirector';
import type { StoryFaceHeadPose, StorySceneKeyframe } from '../../types/maker';
import { clampNum } from './storyHelpers';

export interface StoryQuickActingBeat {
  id: string;
  label: string;
  expressionId: string;
  /** Channels pivoted around DEFAULT_FACE (e.g. eyeOpen/upperLidOpen/lowerLidOpen pivot around 1.0). */
  faceParams: Partial<FaceParams>;
  /** Optional subtle head accent when keying this beat. */
  headPose?: Partial<StoryFaceHeadPose>;
  /** True when the beat should keep mouth untouched during lip-sync by default. */
  upperFaceOnly?: boolean;
}

export const STORY_QUICK_ACTING_BEATS: StoryQuickActingBeat[] = [
  {
    id: 'smile',
    label: 'Warm Smile',
    expressionId: 'happy',
    faceParams: {
      smile: 0.72,
      mouthCornerY: 0.35,
      eyeSquint: 0.34,
      browRaise: 0.14,
      cheekPuff: 0.12,
    },
    headPose: { tiltLRDeg: 3, tiltFBDeg: -2 },
  },
  {
    id: 'browRaise',
    label: 'Raise Brow',
    expressionId: 'neutral',
    upperFaceOnly: true,
    faceParams: {
      browRaise: 0.72,
      browInner: 0.45,
      browMid: 0.62,
      browOuter: 0.38,
      eyeOpen: 1.18,
      upperLidOpen: 1.18,
    },
    headPose: { tiltFBDeg: -3 },
  },
  {
    id: 'skeptical',
    label: 'Skeptical',
    expressionId: 'confused',
    upperFaceOnly: true,
    faceParams: {
      browRaise: 0.25,
      browAngle: 0.42,
      browInner: -0.25,
      browOuter: 0.48,
      eyeSquint: 0.28,
      eyelidAngle: 0.35,
    },
    headPose: { tiltLRDeg: 7, turnLRDeg: -4 },
  },
  {
    id: 'surprised',
    label: 'Surprised',
    expressionId: 'surprised',
    faceParams: {
      browRaise: 0.88,
      browInner: 0.58,
      browMid: 0.74,
      eyeOpen: 1.32,
      upperLidOpen: 1.34,
      smile: 0,
    },
    headPose: { tiltFBDeg: -6 },
  },
  {
    id: 'softBlink',
    label: 'Soft Blink',
    expressionId: 'neutral',
    upperFaceOnly: true,
    faceParams: {
      eyeOpen: 0.08,
      upperLidOpen: 0.08,
      lowerLidOpen: 0.25,
      eyeSquint: 0.4,
    },
  },
  {
    id: 'neutral',
    label: 'Relax Neutral',
    expressionId: 'neutral',
    faceParams: {
      smile: 0,
      mouthCornerY: 0,
      browRaise: 0,
      browAngle: 0,
      browInner: 0,
      browMid: 0,
      browOuter: 0,
      eyeOpen: 1,
      upperLidOpen: 1,
      lowerLidOpen: 1,
      eyeSquint: 0,
      eyelidAngle: 0,
      cheekPuff: 0,
    },
    headPose: { tiltLRDeg: 0, tiltFBDeg: 0, turnLRDeg: 0 },
  },
];

const PIVOT_ONE_KEYS = new Set<keyof FaceParams>(['eyeOpen', 'upperLidOpen', 'lowerLidOpen']);

/**
 * Scales a quick acting beat around neutral defaults and optionally enforces
 * `attachMouth: false` so lip-sync animation stays clean while layering facial acting.
 */
export function scaleFaceBeatParams(
  beat: StoryQuickActingBeat,
  intensity = 1,
  preserveLipSync = true
): Partial<FaceParams> {
  const k = clampNum(intensity, 0.25, 1.5);
  const out: Partial<FaceParams> = {};
  const rec = out as Record<string, unknown>;

  for (const [rawKey, rawVal] of Object.entries(beat.faceParams)) {
    if (typeof rawVal !== 'number') continue;
    const key = rawKey as keyof FaceParams;
    const defVal = PIVOT_ONE_KEYS.has(key)
      ? 1
      : typeof DEFAULT_FACE[key] === 'number'
      ? (DEFAULT_FACE[key] as number)
      : 0;
    const scaled = defVal + (rawVal - defVal) * k;
    const min = PIVOT_ONE_KEYS.has(key) ? 0 : key === 'eyeSquint' || key === 'mouthClose' ? 0 : -1;
    const max = PIVOT_ONE_KEYS.has(key) || key === 'smile' ? 1.5 : 1.2;
    rec[rawKey] = Number(clampNum(scaled, min, max).toFixed(3));
  }

  if (preserveLipSync || beat.upperFaceOnly) {
    out.attachMouth = false;
  }

  return out;
}

export interface StoryQuickActingBeatOverride {
  faceParams: Partial<FaceParams>;
  headPose?: Partial<StoryFaceHeadPose>;
  updatedAt?: string;
}

export type StoryQuickActingBeatOverridesMap = Record<
  string,
  Partial<Record<string, StoryQuickActingBeatOverride>>
>;

const STORY_QUICK_ACTING_BEATS_STORAGE_KEY = 'story_quick_acting_beat_overrides_v1';

/** Builds a stable per-character storage key so each character keeps their own tuned acting beats. */
export function getFaceBeatCharacterKey(item: {
  id: string;
  name: string;
  customAssetId?: string;
  actorTarget?: { kind: string; assetId?: string; monsterId?: string };
}): string {
  if (item.customAssetId) return `asset:${item.customAssetId}`;
  if (item.actorTarget?.kind === 'customAsset' && item.actorTarget.assetId) {
    return `asset:${item.actorTarget.assetId}`;
  }
  if (item.actorTarget?.kind === 'monsterBlueprint' && item.actorTarget.monsterId) {
    return `monster:${item.actorTarget.monsterId}`;
  }
  const cleanName = item.name.trim().toLowerCase();
  return cleanName ? `char:${cleanName}` : `item:${item.id}`;
}

export function loadQuickActingBeatOverrides(): StoryQuickActingBeatOverridesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORY_QUICK_ACTING_BEATS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoryQuickActingBeatOverridesMap) : {};
  } catch {
    return {};
  }
}

export function saveQuickActingBeatOverrides(map: StoryQuickActingBeatOverridesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORY_QUICK_ACTING_BEATS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

const HEAD_POSE_FIELDS: (keyof StoryFaceHeadPose)[] = [
  'tiltLRDeg',
  'tiltFBDeg',
  'turnLRDeg',
  'shiftFB',
  'shiftLR',
];

/**
 * Captures the character's current tweaked face sliders & head pose into a clean
 * override for the given quick acting beat. Preserves explicit neutral values for
 * any slider the base beat originally moved so dialing a slider back to 0 sticks.
 */
export function captureQuickActingBeatOverride(
  baseBeat: StoryQuickActingBeat,
  effectiveFace: Partial<FaceParams>,
  effectiveHeadPose?: Partial<StoryFaceHeadPose> | null
): StoryQuickActingBeatOverride {
  const faceParams: Partial<FaceParams> = {};
  const outRec = faceParams as Record<string, unknown>;
  const keys = new Set<string>([
    ...Object.keys(baseBeat.faceParams),
    ...Object.keys(effectiveFace),
  ]);

  for (const rawKey of keys) {
    if (rawKey === 'attachMouth' || rawKey === 'visemeId') continue;
    const key = rawKey as keyof FaceParams;
    const val = effectiveFace[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const defVal = PIVOT_ONE_KEYS.has(key)
      ? 1
      : typeof DEFAULT_FACE[key] === 'number'
      ? (DEFAULT_FACE[key] as number)
      : 0;
    const baseTouched = typeof baseBeat.faceParams[key] === 'number';
    if (Math.abs(val - defVal) > 0.004 || baseTouched) {
      outRec[rawKey] = Number(val.toFixed(3));
    }
  }

  const headPose: Partial<StoryFaceHeadPose> = {};
  let hasHead = false;
  for (const f of HEAD_POSE_FIELDS) {
    const val = effectiveHeadPose?.[f];
    const baseTouched = typeof baseBeat.headPose?.[f] === 'number';
    if (typeof val === 'number' && Number.isFinite(val) && (Math.abs(val) > 0.001 || baseTouched)) {
      const isDeg = f.endsWith('Deg');
      headPose[f] = Number(val.toFixed(isDeg ? 2 : 4));
      hasHead = true;
    }
  }

  return {
    faceParams,
    ...(hasHead ? { headPose } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/** Merges a saved per-character override onto a factory quick acting beat. */
export function resolveEffectiveQuickActingBeat(
  baseBeat: StoryQuickActingBeat,
  override?: StoryQuickActingBeatOverride
): StoryQuickActingBeat {
  if (!override) return baseBeat;
  return {
    ...baseBeat,
    faceParams: { ...override.faceParams },
    ...(override.headPose ? { headPose: { ...override.headPose } } : { headPose: undefined }),
  };
}

/**
 * Smooths recorded Head Puppet `faceHeadPose` keyframes using a gentle 3-tap
 * weighted average (0.25 / 0.5 / 0.25) while keeping the first & last keys anchored.
 */
export function smoothHeadPuppetLayerKeyframes(
  keyframes: StorySceneKeyframe[],
  passes = 2
): StorySceneKeyframe[] {
  if (keyframes.length < 3) return keyframes;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const safePasses = Math.max(1, Math.min(6, Math.round(passes)));

  let current = sorted.map((k) => ({
    ...k,
    faceHeadPose: k.faceHeadPose ? { ...k.faceHeadPose } : undefined,
  }));

  const fields: (keyof StoryFaceHeadPose)[] = [
    'tiltLRDeg',
    'tiltFBDeg',
    'turnLRDeg',
    'shiftFB',
    'shiftLR',
  ];

  for (let p = 0; p < safePasses; p++) {
    const next = current.map((k) => ({
      ...k,
      faceHeadPose: k.faceHeadPose ? { ...k.faceHeadPose } : undefined,
    }));

    for (let i = 1; i < current.length - 1; i++) {
      const prevPose = current[i - 1].faceHeadPose;
      const curPose = current[i].faceHeadPose;
      const nextPose = current[i + 1].faceHeadPose;
      if (!prevPose && !curPose && !nextPose) continue;

      const smoothed: StoryFaceHeadPose = { ...(curPose ?? {}) };
      for (const f of fields) {
        const a = prevPose?.[f] ?? curPose?.[f] ?? 0;
        const b = curPose?.[f] ?? 0;
        const c = nextPose?.[f] ?? curPose?.[f] ?? 0;
        const isDeg = f.endsWith('Deg');
        smoothed[f] = Number((a * 0.25 + b * 0.5 + c * 0.25).toFixed(isDeg ? 2 : 4));
      }
      next[i].faceHeadPose = smoothed;
    }

    current = next;
  }

  return current;
}

/**
 * Returns the nearest previous or next face/expression keyframe time (0..1)
 * relative to `playhead`, or null if none exists in that direction.
 */
export function findAdjacentFaceKeyTime(
  keyframes: StorySceneKeyframe[] | undefined,
  playhead: number,
  direction: 'prev' | 'next'
): number | null {
  if (!keyframes || keyframes.length === 0) return null;
  const eps = 0.004;
  const faceTimes = keyframes
    .filter((k) => k.kind === 'face' || Boolean(k.faceParams) || Boolean(k.expressionId))
    .map((k) => k.time)
    .sort((a, b) => a - b);

  if (direction === 'prev') {
    for (let i = faceTimes.length - 1; i >= 0; i--) {
      if (faceTimes[i] < playhead - eps) return faceTimes[i];
    }
    return null;
  }

  for (let i = 0; i < faceTimes.length; i++) {
    if (faceTimes[i] > playhead + eps) return faceTimes[i];
  }
  return null;
}

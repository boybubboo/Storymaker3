import type {
  CustomAssetMeta,
  CustomClipSlot,
  CustomMotionPreset,
  StoryMotionChainStep,
  StorySceneItem,
  StoryWalkGaitPresetId,
  StoryWalkGaitSettings,
} from '../../types/maker';

export type StoryGaitCategory = 'walk' | 'run';

export interface StoryWalkGaitPresetDef {
  id: StoryWalkGaitPresetId;
  category: StoryGaitCategory;
  label: string;
  shortLabel: string;
  description: string;
  recommendedSpeed: number;
  gait: StoryWalkGaitSettings;
}

export const DEFAULT_STORY_WALK_GAIT: StoryWalkGaitSettings = {
  styleId: 'casual',
  stepLength: 1.0,
  bob: 1.0,
  sway: 0.45,
  upperBodySway: 0.45,
  posture: 0,
  shouldersBack: 0.15,
  armSwing: 1.0,
  kneeLift: 1.0,
  feetSpreadDeg: -2,
  headTilt: 0,
  wobble: 0,
  armHeight: 0,
  torsoTwist: 1.0,
  headSway: 0.3,
};

export const STORY_WALK_GAIT_PRESETS: StoryWalkGaitPresetDef[] = [
  // ===================== WALKING PRESETS =====================
  {
    id: 'casual',
    category: 'walk',
    label: 'Normal Walk',
    shortLabel: 'Normal',
    description: 'Relaxed everyday stride',
    recommendedSpeed: 1.0,
    gait: { ...DEFAULT_STORY_WALK_GAIT },
  },
  {
    id: 'happy',
    category: 'walk',
    label: 'Happy / Bouncy',
    shortLabel: 'Happy',
    description: 'High springy bounce, lively arms & chin up',
    recommendedSpeed: 1.18,
    gait: {
      styleId: 'happy',
      stepLength: 1.08,
      bob: 1.78,
      sway: 0.92,
      posture: -0.35,
      shouldersBack: 0.62,
      armSwing: 1.48,
      kneeLift: 1.28,
      feetSpreadDeg: -2,
      headTilt: 0.58,
      wobble: 0,
      armHeight: 0.18,
      torsoTwist: 1.2,
      headSway: 0.85,
    },
  },
  {
    id: 'optimistic',
    category: 'walk',
    label: 'Optimistic / Cute',
    shortLabel: 'Optimistic',
    description: 'Shoulders back, jaunty bob & cute side-to-side sway',
    recommendedSpeed: 1.06,
    gait: {
      styleId: 'optimistic',
      stepLength: 0.96,
      bob: 1.48,
      sway: 1.2,
      posture: -0.52,
      shouldersBack: 0.82,
      armSwing: 1.26,
      kneeLift: 1.12,
      feetSpreadDeg: -4,
      headTilt: 0.48,
      wobble: 0,
      armHeight: 0.1,
      torsoTwist: 1.15,
      headSway: 0.75,
    },
  },
  {
    id: 'sad',
    category: 'walk',
    label: 'Sad / Slumped',
    shortLabel: 'Sad',
    description: 'Slow heavy steps, hunched shoulders & head down',
    recommendedSpeed: 0.62,
    gait: {
      styleId: 'sad',
      stepLength: 0.66,
      bob: 0.34,
      sway: 0.28,
      posture: 0.86,
      shouldersBack: -0.68,
      armSwing: 0.28,
      kneeLift: 0.68,
      feetSpreadDeg: 2,
      headTilt: -0.78,
      wobble: 0,
      armHeight: -0.22,
      torsoTwist: 0.45,
      headSway: 0.15,
    },
  },
  {
    id: 'proud',
    category: 'walk',
    label: 'Proud / Royal',
    shortLabel: 'Proud',
    description: 'Chest puffed out, chin high & bold commanding stride',
    recommendedSpeed: 0.92,
    gait: {
      styleId: 'proud',
      stepLength: 1.12,
      bob: 0.85,
      sway: 0.65,
      posture: -0.82,
      shouldersBack: 0.95,
      armSwing: 0.92,
      kneeLift: 1.16,
      feetSpreadDeg: -3,
      headTilt: 0.72,
      wobble: 0,
      armHeight: 0.08,
      torsoTwist: 0.85,
      headSway: 0.1,
    },
  },
  {
    id: 'strut',
    category: 'walk',
    label: 'Confident Strut',
    shortLabel: 'Strut',
    description: 'Bold swagger sway, chest out & long stride',
    recommendedSpeed: 0.96,
    gait: {
      styleId: 'strut',
      stepLength: 1.18,
      bob: 1.1,
      sway: 1.48,
      posture: -0.66,
      shouldersBack: 0.9,
      armSwing: 1.34,
      kneeLift: 1.08,
      feetSpreadDeg: -6,
      headTilt: 0.38,
      wobble: 0,
      armHeight: 0.14,
      torsoTwist: 1.55,
      headSway: 0.65,
    },
  },
  {
    id: 'drunk',
    category: 'walk',
    label: 'Drunk / Wobbly',
    shortLabel: 'Drunk',
    description: 'Uneven staggering lurch, floppy arms & lolling head',
    recommendedSpeed: 0.68,
    gait: {
      styleId: 'drunk',
      stepLength: 0.88,
      bob: 1.25,
      sway: 1.85,
      posture: 0.35,
      shouldersBack: -0.35,
      armSwing: 1.42,
      kneeLift: 0.82,
      feetSpreadDeg: 11,
      headTilt: -0.25,
      wobble: 1.25,
      armHeight: 0.42,
      torsoTwist: 1.65,
      headSway: 1.75,
    },
  },
  {
    id: 'sneaky',
    category: 'walk',
    label: 'Sneaky Tiptoe',
    shortLabel: 'Sneaky',
    description: 'Crouched careful steps with high quiet knees',
    recommendedSpeed: 0.78,
    gait: {
      styleId: 'sneaky',
      stepLength: 0.72,
      bob: 0.44,
      sway: 0.68,
      posture: 0.74,
      shouldersBack: -0.32,
      armSwing: 0.52,
      kneeLift: 1.56,
      feetSpreadDeg: -4,
      headTilt: -0.22,
      wobble: 0.1,
      armHeight: -0.35,
      torsoTwist: 0.55,
      headSway: 0.4,
    },
  },
  {
    id: 'silly',
    category: 'walk',
    label: 'Silly / Goofy',
    shortLabel: 'Silly',
    description: 'Exaggerated bounce, wild wobble, floppy arms & duck feet',
    recommendedSpeed: 1.12,
    gait: {
      styleId: 'silly',
      stepLength: 1.14,
      bob: 1.92,
      sway: 1.78,
      posture: -0.25,
      shouldersBack: 0.45,
      armSwing: 1.8,
      kneeLift: 1.6,
      feetSpreadDeg: 14,
      headTilt: 0.42,
      wobble: 0.9,
      armHeight: 0.68,
      torsoTwist: 1.75,
      headSway: 1.85,
    },
  },
  {
    id: 'angry',
    category: 'walk',
    label: 'Angry / Stomp',
    shortLabel: 'Angry',
    description: 'Heavy leaning stomp, tense shoulders & pumping arms',
    recommendedSpeed: 1.24,
    gait: {
      styleId: 'angry',
      stepLength: 1.2,
      bob: 1.28,
      sway: 0.85,
      posture: 0.55,
      shouldersBack: -0.42,
      armSwing: 1.65,
      kneeLift: 1.32,
      feetSpreadDeg: 4,
      headTilt: -0.45,
      wobble: 0,
      armHeight: 0.25,
      torsoTwist: 1.48,
      headSway: 0.18,
    },
  },
  {
    id: 'scared',
    category: 'walk',
    label: 'Scared / Nervous',
    shortLabel: 'Scared',
    description: 'Hunched tense shiver, guarded arms & quick short steps',
    recommendedSpeed: 0.92,
    gait: {
      styleId: 'scared',
      stepLength: 0.64,
      bob: 0.52,
      sway: 0.35,
      posture: 0.72,
      shouldersBack: -0.78,
      armSwing: 0.42,
      kneeLift: 1.18,
      feetSpreadDeg: -5,
      headTilt: -0.35,
      wobble: 0.32,
      armHeight: -0.62,
      torsoTwist: 0.35,
      headSway: 0.55,
    },
  },
  {
    id: 'march',
    category: 'walk',
    label: 'Crisp March',
    shortLabel: 'March',
    description: 'Tall upright soldier posture, sharp high knees & big swing',
    recommendedSpeed: 1.16,
    gait: {
      styleId: 'march',
      stepLength: 1.04,
      bob: 0.92,
      sway: 0.18,
      posture: -0.58,
      shouldersBack: 0.88,
      armSwing: 1.68,
      kneeLift: 1.62,
      feetSpreadDeg: -2,
      headTilt: 0.32,
      wobble: 0,
      armHeight: 0.1,
      torsoTwist: 0.55,
      headSway: 0.05,
    },
  },
  {
    id: 'babySteps',
    category: 'walk',
    label: 'Baby Steps',
    shortLabel: 'Baby Steps',
    description: 'Tiny quick pitter-patter steps with playful wobble',
    recommendedSpeed: 1.35,
    gait: {
      styleId: 'babySteps',
      stepLength: 0.42,
      bob: 1.18,
      sway: 1.12,
      posture: -0.15,
      shouldersBack: 0.36,
      armSwing: 0.72,
      kneeLift: 1.14,
      feetSpreadDeg: 4,
      headTilt: 0.28,
      wobble: 0.35,
      armHeight: 0.35,
      torsoTwist: 0.75,
      headSway: 0.85,
    },
  },
  {
    id: 'slow',
    category: 'walk',
    label: 'Slow Stroll',
    shortLabel: 'Slow',
    description: 'Unhurried calm wander',
    recommendedSpeed: 0.68,
    gait: {
      styleId: 'slow',
      stepLength: 0.84,
      bob: 0.65,
      sway: 0.55,
      posture: -0.08,
      shouldersBack: 0.24,
      armSwing: 0.62,
      kneeLift: 0.84,
      feetSpreadDeg: -1,
      headTilt: 0.1,
      wobble: 0,
      armHeight: 0,
      torsoTwist: 0.75,
      headSway: 0.25,
    },
  },

  // ===================== RUNNING PRESETS =====================
  {
    id: 'runNormal',
    category: 'run',
    label: 'Normal Run',
    shortLabel: 'Normal',
    description: 'Balanced athletic stride with steady bounce & arm drive',
    recommendedSpeed: 1.0,
    gait: {
      ...DEFAULT_STORY_WALK_GAIT,
      styleId: 'runNormal',
      posture: 0.18,
      shouldersBack: 0.22,
      bob: 1.0,
      sway: 0.45,
      armSwing: 1.05,
      kneeLift: 1.0,
      headTilt: 0.08,
      wobble: 0,
      armHeight: 0.05,
      torsoTwist: 1.0,
      headSway: 0.2,
    },
  },
  {
    id: 'jog',
    category: 'run',
    label: 'Easy Jog',
    shortLabel: 'Jog',
    description: 'Relaxed light pace, shorter stride & soft bounce',
    recommendedSpeed: 0.72,
    gait: {
      styleId: 'jog',
      stepLength: 0.72,
      bob: 0.88,
      sway: 0.52,
      posture: 0.08,
      shouldersBack: 0.18,
      armSwing: 0.74,
      kneeLift: 0.86,
      feetSpreadDeg: -1,
      headTilt: 0.12,
      wobble: 0,
      armHeight: -0.1,
      torsoTwist: 0.85,
      headSway: 0.3,
    },
  },
  {
    id: 'sprint',
    category: 'run',
    label: 'Full Sprint',
    shortLabel: 'Sprint',
    description: 'Aggressive forward lean, long powerful stride & fast drive',
    recommendedSpeed: 1.48,
    gait: {
      styleId: 'sprint',
      stepLength: 1.42,
      bob: 0.82,
      sway: 0.28,
      posture: 0.68,
      shouldersBack: 0.1,
      armSwing: 1.65,
      kneeLift: 1.38,
      feetSpreadDeg: -4,
      headTilt: 0.05,
      wobble: 0,
      armHeight: 0.18,
      torsoTwist: 1.35,
      headSway: 0.05,
    },
  },
  {
    id: 'scaredRun',
    category: 'run',
    label: 'Scared / Panic',
    shortLabel: 'Scared',
    description: 'Frantic hunched dash, choppy steps & flailing arms',
    recommendedSpeed: 1.38,
    gait: {
      styleId: 'scaredRun',
      stepLength: 0.82,
      bob: 1.35,
      sway: 0.95,
      posture: 0.62,
      shouldersBack: -0.72,
      armSwing: 1.72,
      kneeLift: 1.46,
      feetSpreadDeg: 6,
      headTilt: 0.35,
      wobble: 0.65,
      armHeight: 0.82,
      torsoTwist: 1.25,
      headSway: 1.1,
    },
  },
  {
    id: 'angryRun',
    category: 'run',
    label: 'Angry Charge',
    shortLabel: 'Angry',
    description: 'Charging forward lean, heavy stomp & fierce arm pump',
    recommendedSpeed: 1.32,
    gait: {
      styleId: 'angryRun',
      stepLength: 1.28,
      bob: 1.18,
      sway: 0.72,
      posture: 0.82,
      shouldersBack: -0.45,
      armSwing: 1.75,
      kneeLift: 1.34,
      feetSpreadDeg: 5,
      headTilt: -0.52,
      wobble: 0.12,
      armHeight: 0.25,
      torsoTwist: 1.58,
      headSway: 0.15,
    },
  },
  {
    id: 'skipping',
    category: 'run',
    label: 'Joyful Skip',
    shortLabel: 'Skipping',
    description: 'Soaring cheerful bounce, high knees & breezy arms',
    recommendedSpeed: 0.86,
    gait: {
      styleId: 'skipping',
      stepLength: 1.16,
      bob: 1.98,
      sway: 1.12,
      posture: -0.42,
      shouldersBack: 0.68,
      armSwing: 1.58,
      kneeLift: 1.66,
      feetSpreadDeg: 0,
      headTilt: 0.62,
      wobble: 0.22,
      armHeight: 0.56,
      torsoTwist: 1.28,
      headSway: 1.15,
    },
  },
  {
    id: 'sillyRun',
    category: 'run',
    label: 'Silly / Flailing',
    shortLabel: 'Silly',
    description: 'Goofy wild arms, wide knees & wobbly cartoon bounce',
    recommendedSpeed: 1.18,
    gait: {
      styleId: 'sillyRun',
      stepLength: 1.1,
      bob: 1.88,
      sway: 1.72,
      posture: -0.32,
      shouldersBack: 0.35,
      armSwing: 1.85,
      kneeLift: 1.62,
      feetSpreadDeg: 13,
      headTilt: 0.45,
      wobble: 0.95,
      armHeight: 0.9,
      torsoTwist: 1.7,
      headSway: 1.8,
    },
  },
  {
    id: 'happyRun',
    category: 'run',
    label: 'Happy Bound',
    shortLabel: 'Happy',
    description: 'Light exuberant run with open chest & bright chin up',
    recommendedSpeed: 1.08,
    gait: {
      styleId: 'happyRun',
      stepLength: 1.18,
      bob: 1.56,
      sway: 0.86,
      posture: -0.28,
      shouldersBack: 0.58,
      armSwing: 1.38,
      kneeLift: 1.24,
      feetSpreadDeg: -2,
      headTilt: 0.52,
      wobble: 0,
      armHeight: 0.22,
      torsoTwist: 1.15,
      headSway: 0.72,
    },
  },
  {
    id: 'sneakyRun',
    category: 'run',
    label: 'Stealth Dash',
    shortLabel: 'Stealth',
    description: 'Low crouched ninja run with quiet tight arms',
    recommendedSpeed: 1.22,
    gait: {
      styleId: 'sneakyRun',
      stepLength: 0.95,
      bob: 0.36,
      sway: 0.3,
      posture: 0.94,
      shouldersBack: -0.38,
      armSwing: 0.48,
      kneeLift: 1.48,
      feetSpreadDeg: -4,
      headTilt: -0.36,
      wobble: 0,
      armHeight: -0.58,
      torsoTwist: 0.45,
      headSway: 0.1,
    },
  },
  {
    id: 'drunkRun',
    category: 'run',
    label: 'Stumble / Lurch',
    shortLabel: 'Stumble',
    description: 'Unsteady lurching run with wide stance & floppy arms',
    recommendedSpeed: 0.92,
    gait: {
      styleId: 'drunkRun',
      stepLength: 1.02,
      bob: 1.42,
      sway: 1.92,
      posture: 0.48,
      shouldersBack: -0.4,
      armSwing: 1.55,
      kneeLift: 0.95,
      feetSpreadDeg: 12,
      headTilt: -0.3,
      wobble: 1.4,
      armHeight: 0.52,
      torsoTwist: 1.8,
      headSway: 1.75,
    },
  },
];

export const STORY_WALK_GAIT_OVERRIDES_STORAGE_KEY = 'story_walk_gait_preset_overrides';

export interface StoryWalkGaitPresetOverride {
  recommendedSpeed?: number;
  gait: StoryWalkGaitSettings;
}

export function loadStoryWalkGaitPresetOverrides(): Partial<
  Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORY_WALK_GAIT_OVERRIDES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveStoryWalkGaitPresetOverrides(
  overrides: Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORY_WALK_GAIT_OVERRIDES_STORAGE_KEY,
      JSON.stringify(overrides)
    );
  } catch {
    // ignore
  }
}

export function getGaitPresetsForCategory(
  category: StoryGaitCategory,
  overrides?: Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>>
): StoryWalkGaitPresetDef[] {
  return STORY_WALK_GAIT_PRESETS.filter((p) => p.category === category).map((p) => {
    const ov = overrides?.[p.id];
    if (!ov) return p;
    return {
      ...p,
      recommendedSpeed: ov.recommendedSpeed ?? p.recommendedSpeed,
      gait: normalizeWalkGait({ ...p.gait, ...ov.gait, styleId: p.id }),
    };
  });
}

export function isLocomotionSlot(slot: CustomClipSlot | string | undefined): boolean {
  return slot === 'walk' || slot === 'run';
}

export function computeWalkGaitCycleFrequencyRadPerSec(
  slot: CustomClipSlot,
  cycleDurationSec?: number | null
): number {
  if (typeof cycleDurationSec === 'number' && Number.isFinite(cycleDurationSec) && cycleDurationSec > 0.15) {
    return (Math.PI * 2) / cycleDurationSec;
  }
  return slot === 'run' ? 7.8 : 4.8;
}

export function isImportedLocomotionPreset(preset: CustomMotionPreset): boolean {
  if (preset.isArchived) return false;
  if (preset.slot !== 'walk' && preset.slot !== 'run') return false;
  if (!Array.isArray(preset.keyframes) || preset.keyframes.length === 0) return false;
  const isBuiltinOnly =
    preset.sourceType === 'builtin' &&
    (!preset.sourceFormat || preset.sourceFormat === 'builtin');
  if (isBuiltinOnly || preset.id.startsWith('native_')) return false;
  return true;
}

export function collectImportedLocomotionPresets(params: {
  activeCharacterAssetId?: string | null;
  customAssets?: readonly CustomAssetMeta[];
  customMotionLibrary?: readonly CustomMotionPreset[];
}): CustomMotionPreset[] {
  const seen = new Set<string>();
  const collected: CustomMotionPreset[] = [];
  const push = (preset: CustomMotionPreset) => {
    if (!isImportedLocomotionPreset(preset)) return;
    if (seen.has(preset.id)) return;
    seen.add(preset.id);
    collected.push(preset);
  };

  const assets = params.customAssets ?? [];
  if (params.activeCharacterAssetId) {
    const activeAsset = assets.find((a) => a.id === params.activeCharacterAssetId);
    for (const p of activeAsset?.customAnimations ?? []) push(p);
  }
  for (const asset of assets) {
    for (const p of asset.customAnimations ?? []) push(p);
  }
  for (const p of params.customMotionLibrary ?? []) {
    push(p);
  }

  return collected.sort((a, b) => {
    const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
    if (favDiff !== 0) return favDiff;
    return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
  });
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function normalizeWalkGait(
  raw?: Partial<StoryWalkGaitSettings> | null
): StoryWalkGaitSettings {
  if (!raw) return { ...DEFAULT_STORY_WALK_GAIT };
  return {
    styleId: raw.styleId ?? DEFAULT_STORY_WALK_GAIT.styleId,
    stepLength: clampVal(raw.stepLength ?? DEFAULT_STORY_WALK_GAIT.stepLength, 0.35, 1.65),
    bob: clampVal(raw.bob ?? DEFAULT_STORY_WALK_GAIT.bob, 0, 2.0),
    sway: clampVal(raw.sway ?? DEFAULT_STORY_WALK_GAIT.sway, 0, 2.0),
    upperBodySway: clampVal(
      raw.upperBodySway ?? raw.sway ?? DEFAULT_STORY_WALK_GAIT.upperBodySway ?? 0.45,
      0,
      2.5
    ),
    posture: clampVal(raw.posture ?? DEFAULT_STORY_WALK_GAIT.posture, -1, 1),
    shouldersBack: clampVal(raw.shouldersBack ?? DEFAULT_STORY_WALK_GAIT.shouldersBack, -1, 1),
    armSwing: clampVal(raw.armSwing ?? DEFAULT_STORY_WALK_GAIT.armSwing, 0, 1.85),
    kneeLift: clampVal(raw.kneeLift ?? DEFAULT_STORY_WALK_GAIT.kneeLift, 0.4, 1.7),
    feetSpreadDeg: clampVal(raw.feetSpreadDeg ?? DEFAULT_STORY_WALK_GAIT.feetSpreadDeg, -16, 16),
    headTilt: clampVal(raw.headTilt ?? DEFAULT_STORY_WALK_GAIT.headTilt, -1, 1),
    wobble: clampVal(raw.wobble ?? DEFAULT_STORY_WALK_GAIT.wobble ?? 0, 0, 1.5),
    armHeight: clampVal(raw.armHeight ?? DEFAULT_STORY_WALK_GAIT.armHeight ?? 0, -1, 1),
    torsoTwist: clampVal(raw.torsoTwist ?? DEFAULT_STORY_WALK_GAIT.torsoTwist ?? 1.0, 0, 3.0),
    headSway: clampVal(raw.headSway ?? DEFAULT_STORY_WALK_GAIT.headSway ?? 0.3, 0, 2.0),
  };
}

export function getWalkGaitPresetById(id?: string | null): StoryWalkGaitPresetDef | undefined {
  if (!id) return undefined;
  const q = id.trim().toLowerCase();
  const base = STORY_WALK_GAIT_PRESETS.find(
    (p) => p.id.toLowerCase() === q || p.label.toLowerCase() === q || p.shortLabel.toLowerCase() === q
  );
  if (!base) return undefined;
  const ov = loadStoryWalkGaitPresetOverrides()[base.id];
  if (!ov) return base;
  return {
    ...base,
    recommendedSpeed: ov.recommendedSpeed ?? base.recommendedSpeed,
    gait: normalizeWalkGait({ ...base.gait, ...ov.gait, styleId: base.id }),
  };
}

/**
 * Computes foot-locked forward displacement (meters) per second and per step for a procedural
 * walk/run cycle, matching the exact thigh swing amplitude (`legAmp`) and cycle angular
 * frequency (`freq = 4.8` walk / `7.8` run rad/s) in ProceduralRigController so feet stay
 * planted on the ground with zero skating or floating at any pace, step length, or character height.
 */
export function computeFootLockedStepMetrics(params: {
  slot: CustomClipSlot;
  speed: number;
  stepLengthScale: number;
  legLengthMeters: number;
  motionStrength?: number;
  slotSpeedMultiplier?: number;
  slotStrideLength?: number;
}): {
  freqRadPerSec: number;
  legAmpRad: number;
  metersPerStep: number;
  metersPerSecond: number;
} {
  const isRun = params.slot === 'run';
  const freqBase = isRun ? 7.8 : 4.8;
  const speedMult = clampVal(params.slotSpeedMultiplier ?? 1, 0.25, 2.4);
  const safeSpeed = clampVal(params.speed * speedMult, 0.2, 2.5);
  const strength = clampVal(params.motionStrength ?? 1, 0.2, 2.2);
  const strideScale =
    clampVal(params.stepLengthScale, 0.35, 1.65) *
    clampVal(params.slotStrideLength ?? 1, 0.25, 1.85);
  const legAmpRad = Math.min(1.18, (isRun ? 0.65 : 0.45) * strength * strideScale);
  const safeLegLen = clampVal(params.legLengthMeters, 0.22, 2.2);

  // One single step covers half a cycle (deltaPhi = PI): thigh sweeps from -legAmp to +legAmp.
  // Stance chord = 2 * L_leg * sin(legAmp) * stanceFactor (~0.92 for walk knee flexion, ~1.06 for run flight phase).
  const stanceFactor = isRun ? 1.06 : 0.92;
  const metersPerStep = 2 * safeLegLen * Math.sin(legAmpRad) * stanceFactor;
  const stepsPerSec = (freqBase * safeSpeed) / Math.PI;
  const metersPerSecond = metersPerStep * stepsPerSec;

  return {
    freqRadPerSec: freqBase * safeSpeed,
    legAmpRad,
    metersPerStep,
    metersPerSecond,
  };
}

/**
 * Checks whether a character already has explicit horizontal keyframe translation during a given
 * normalized timeline span (e.g. user-keyframed path or AI pathPoints), so auto-travel yields
 * cleanly and never double-moves the character.
 */
export function hasExplicitHorizontalKeyframeMotionInSpan(
  item: StorySceneItem,
  startNorm: number,
  endNorm: number
): boolean {
  const kfs = [...(item.keyframes ?? [])]
    .filter((k) => !k.kind || k.kind === 'transform')
    .sort((a, b) => a.time - b.time);
  if (kfs.length < 2) return false;
  for (let i = 0; i < kfs.length - 1; i++) {
    const k0 = kfs[i];
    const k1 = kfs[i + 1];
    if (k0.holdPose) continue;
    const overlapStart = Math.max(startNorm, k0.time);
    const overlapEnd = Math.min(endNorm, k1.time);
    if (overlapEnd <= overlapStart + 0.005) continue;
    const dx = k1.position[0] - k0.position[0];
    const dz = k1.position[2] - k0.position[2];
    if (Math.hypot(dx, dz) > 0.08) {
      return true;
    }
  }
  return false;
}

/**
 * Single source of truth for forward/backward pelvis travel distance during a grounded walk clip.
 * Starts smoothly from standing rest (k = 0 moves 0 -> 0.25*stepLen) and matches
 * evaluateWalkFootLockTargets to sub-millimeter precision so characters never slide on clip exit.
 */
export function computeWalkStepHipTravel(params: {
  elapsedSec: number;
  stepDurationSec: number;
  stepLengthMeters: number;
  legLengthMeters: number;
}): number {
  const effLeg = clampVal(params.legLengthMeters, 0.24, 1.85);
  const safeStepDur = Math.max(0.18, params.stepDurationSec);
  const stepLen = clampVal(params.stepLengthMeters, effLeg * 0.12, effLeg * 0.92);
  const u = Math.max(0, params.elapsedSec) / safeStepDur;
  const k = Math.floor(u);
  const p = u - k;
  const footS = (idx: number): number => (idx <= 0 ? 0 : (idx - 0.5) * stepLen);
  const hipStart = 0.5 * (footS(k - 1) + footS(k));
  const hipEnd = 0.5 * (footS(k) + footS(k + 1));
  return k === 0
    ? hipStart + (hipEnd - hipStart) * (p * p * (3 - 2 * p))
    : hipStart + (hipEnd - hipStart) * p;
}

/**
 * Computes the cumulative world XZ offset produced by all auto-travel walk/run clips in
 * `item.motionChain` up to `timeNorm`, integrating along the character's facing yaw at each clip.
 * Automatically stays at the final reached position after a walk clip ends (e.g. during a follow-up wave).
 */
export function computeAutoTravelOffsetAtTime(params: {
  item: StorySceneItem;
  timeNorm: number;
  durationSec: number;
  legLengthMeters: number;
  evaluateYawDegAtTime: (tNorm: number) => number;
  motionStrength?: number;
  slotTuningBySlot?: Partial<
    Record<'walk' | 'run', { speedMultiplier?: number; strideLength?: number }>
  >;
  /** Optional fallback resolver when reverse is stored on the referenced preset calibration */
  isStepReversed?: (step: StoryMotionChainStep) => boolean;
}): [number, number] {
  const {
    item,
    timeNorm,
    durationSec,
    legLengthMeters,
    evaluateYawDegAtTime,
    motionStrength = 1,
    slotTuningBySlot,
    isStepReversed,
  } = params;

  const chain = item.motionChain ?? [];
  if (chain.length === 0) return [0, 0];

  const safeDur = Math.max(0.5, durationSec);
  const clampedTime = clampVal(timeNorm, 0, 1);

  // Resolve sequential spans (matching resolveMotionChainSpans semantics)
  const baseSteps = chain.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody' || s.bodyMask === 'legsOnly');
  if (baseSteps.length === 0) return [0, 0];

  const defaultSpan = 1 / baseSteps.length;
  let cursor = 0;
  const resolvedBaseSteps = baseSteps
    .map((step) => {
      const startNorm =
        typeof step.startTime === 'number'
          ? clampVal(step.startTime, 0, 0.96)
          : clampVal(cursor, 0, 0.96);
      const durNorm =
        typeof step.durationNorm === 'number'
          ? clampVal(step.durationNorm, 0.04, 1 - startNorm)
          : clampVal(defaultSpan, 0.04, 1 - startNorm);
      const endNorm = clampVal(startNorm + durNorm, startNorm + 0.01, 1);
      cursor = endNorm;
      return { step, startNorm, durNorm, endNorm };
    })
    .sort((a, b) => a.startNorm - b.startNorm);

  let totalX = 0;
  let totalZ = 0;

  for (let i = 0; i < resolvedBaseSteps.length; i++) {
    const { step, startNorm, endNorm } = resolvedBaseSteps[i];

    if (!isLocomotionSlot(step.slot)) continue;
    if (step.holdPose) continue;
    // Default ON for walk/run clips unless explicitly turned off (`autoTravel: false` or `mixControl.lockRootXZ`)
    if (step.autoTravel === false || step.mixControl?.lockRootXZ) continue;
    if (clampedTime <= startNorm) continue;
    // Yield cleanly if explicit horizontal transform keyframes already move the character across this clip
    if (hasExplicitHorizontalKeyframeMotionInSpan(item, startNorm, endNorm)) continue;

    const gait = normalizeWalkGait(step.walkGait);
    const slotKey = step.slot === 'run' ? 'run' : 'walk';
    const rigSlotTuning = slotTuningBySlot?.[slotKey];
    const effLegWorld = legLengthMeters * Math.max(0.25, item.scale[1] || 1);
    const metrics = computeFootLockedStepMetrics({
      slot: step.slot,
      speed: step.speed,
      stepLengthScale: gait.stepLength,
      legLengthMeters: effLegWorld,
      motionStrength,
      slotSpeedMultiplier: rigSlotTuning?.speedMultiplier,
      slotStrideLength: rigSlotTuning?.strideLength,
    });

    const elapsedClipSec = Math.max(0, (Math.min(clampedTime, endNorm) - startNorm) * safeDur);
    // Respect non-looping clip source duration cap
    const maxPlaySec =
      !step.loop && step.sourceDurationSec && step.sourceDurationSec > 0.05
        ? Math.max(0, (step.sourceDurationSec - (step.trimStartSec ?? 0)) / Math.max(0.2, step.speed))
        : (endNorm - startNorm) * safeDur;
    const effectiveSec = Math.min(elapsedClipSec, maxPlaySec);
    if (effectiveSec <= 1e-4) continue;

    // Integrate in sub-steps along live yaw so curved turns follow facing direction smoothly
    const totalClipSec = Math.max(0.05, (endNorm - startNorm) * safeDur);
    const rampInSec = Math.min(0.16, Math.max(0.04, step.blendIn * 0.5), totalClipSec * 0.25);
    const rampOutSec = Math.min(0.16, Math.max(0.04, step.blendOut * 0.5), totalClipSec * 0.25);
    const subSteps = Math.max(4, Math.min(32, Math.ceil(effectiveSec * 12)));
    const dtSub = effectiveSec / subSteps;
    const isWalk = step.slot === 'walk';
    const stepDurSec = Math.PI / Math.max(0.5, metrics.freqRadPerSec);
    const reversed = Boolean(step.reverse || isStepReversed?.(step));
    const dirSign = reversed ? -1 : 1;

    for (let s = 0; s < subSteps; s++) {
      const localMidSec = (s + 0.5) * dtSub;
      let dist = 0;
      if (isWalk) {
        const s0 = computeWalkStepHipTravel({
          elapsedSec: s * dtSub,
          stepDurationSec: stepDurSec,
          stepLengthMeters: metrics.metersPerStep,
          legLengthMeters: effLegWorld,
        });
        const s1 = computeWalkStepHipTravel({
          elapsedSec: (s + 1) * dtSub,
          stepDurationSec: stepDurSec,
          stepLengthMeters: metrics.metersPerStep,
          legLengthMeters: effLegWorld,
        });
        dist = (s1 - s0) * dirSign;
      } else {
        let ramp = 1;
        if (localMidSec < rampInSec) {
          const u = localMidSec / rampInSec;
          ramp = u * u * (3 - 2 * u);
        } else if (totalClipSec - localMidSec < rampOutSec) {
          const u = Math.max(0, (totalClipSec - localMidSec) / rampOutSec);
          ramp = u * u * (3 - 2 * u);
        }
        dist = metrics.metersPerSecond * dtSub * ramp * dirSign;
      }
      const midNorm = clampVal(startNorm + localMidSec / safeDur, 0, 1);
      const yawRad = (evaluateYawDegAtTime(midNorm) * Math.PI) / 180;
      // Story character forward at yaw = 0 is +Z: [sin(yaw), 0, cos(yaw)]
      totalX += Math.sin(yawRad) * dist;
      totalZ += Math.cos(yawRad) * dist;
    }
  }

  return [totalX, totalZ];
}

import type {
  StoryHandGesturePresetId,
  StoryPropHandShape,
  StoryPropPickupHeight,
  StoryPropSetup,
  StoryPropSetupRole,
  StorySceneItem,
  StorySeatSpotPreset,
} from '../../types/maker';

const PROP_DEFAULTS_PREFIX = 'story_prop_defaults_v1:';

export function getStoryPropDefaultsKey(item?: Pick<StorySceneItem, 'customAssetId' | 'entityKind' | 'name'> | null): string | null {
  if (!item) return null;
  if (item.customAssetId) return `custom:${item.customAssetId}`;
  if (item.entityKind) return `entity:${item.entityKind}`;
  const cleanName = item.name?.trim().toLowerCase();
  if (cleanName) return `name:${cleanName.replace(/[^a-z0-9]+/g, '_')}`;
  return null;
}

export function inferDefaultPropRole(name: string): StoryPropSetupRole {
  const lower = name.toLowerCase();
  if (/\b(log|bench|chair|seat|stump|stool|sofa|couch|throne|pew|ottoman)\b/.test(lower)) {
    return 'seat';
  }
  if (/\b(ball|bat|stick|cup|mug|bottle|phone|sword|wand|lantern|book|key|rock\s+small|apple|box\s+small|torch|umbrella|bag|hat)\b/.test(lower)) {
    return 'handheld';
  }
  if (/\b(table|desk|counter|shelf|crate|platform|stage|pedestal|bed|altar)\b/.test(lower)) {
    return 'surface';
  }
  if (/\b(door|gate|lever|button|switch|window|drawer|chest|handle)\b/.test(lower)) {
    return 'interactive';
  }
  if (/\b(rock|boulder|fence|barrier|hurdle|wall|root|bush|branch|plank|curb|step)\b/.test(lower)) {
    return 'obstacle';
  }
  return 'obstacle';
}

export function createDefaultPropSetup(name = ''): StoryPropSetup {
  const role = inferDefaultPropRole(name);
  return {
    role,
    seatOffset: [0, 0, 0],
    seatSpotPreset: 'center',
    seatYawOffsetDeg: 0,
    stepOverClearance: role === 'obstacle' ? 0.2 : 0.16,
    throwDistance: role === 'handheld' ? 4.5 : 3.0,
    pickupHeight: role === 'handheld' ? 'waist' : 'floor',
  };
}

export function resolveSeatSpotLocalX(
  preset: StorySeatSpotPreset | undefined,
  propWidthX = 1.6
): number {
  const halfSpan = Math.max(0.22, Math.min(0.95, propWidthX * 0.28));
  if (preset === 'left') return Number((-halfSpan).toFixed(3));
  if (preset === 'right') return Number(halfSpan.toFixed(3));
  return 0;
}

export function getHandShapeCurlPreset(shape: StoryPropHandShape): {
  fingerBend: number;
  thumbBend: number;
  indexBend: number;
  middleBend: number;
  ringBend: number;
  pinkyBend: number;
  splay: number;
  preset: StoryHandGesturePresetId;
} {
  switch (shape) {
    case 'fist':
      return {
        fingerBend: 0.92,
        thumbBend: 0.85,
        indexBend: 0.95,
        middleBend: 0.98,
        ringBend: 1.0,
        pinkyBend: 1.0,
        splay: -0.08,
        preset: 'fist',
      };
    case 'pinch':
      return {
        fingerBend: 0.52,
        thumbBend: 0.68,
        indexBend: 0.72,
        middleBend: 0.42,
        ringBend: 0.34,
        pinkyBend: 0.28,
        splay: 0.04,
        preset: 'grip',
      };
    case 'palm':
      return {
        fingerBend: 0.14,
        thumbBend: 0.12,
        indexBend: 0.12,
        middleBend: 0.14,
        ringBend: 0.16,
        pinkyBend: 0.18,
        splay: 0.12,
        preset: 'open',
      };
    case 'cup':
    default:
      return {
        fingerBend: 0.58,
        thumbBend: 0.46,
        indexBend: 0.54,
        middleBend: 0.6,
        ringBend: 0.62,
        pinkyBend: 0.64,
        splay: 0.02,
        preset: 'grip',
      };
  }
}

export function formatPickupHeightLabel(height?: StoryPropPickupHeight): string {
  switch (height) {
    case 'floor':
      return 'Floor';
    case 'table':
      return 'Table';
    case 'overhead':
      return 'Overhead';
    case 'waist':
    default:
      return 'Waist';
  }
}

export function loadLocalStoryPropDefaults(
  item?: Pick<StorySceneItem, 'customAssetId' | 'entityKind' | 'name'> | null
): StoryPropSetup | null {
  const key = getStoryPropDefaultsKey(item);
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${PROP_DEFAULTS_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoryPropSetup;
  } catch {
    return null;
  }
}

export function saveLocalStoryPropDefaults(
  item: Pick<StorySceneItem, 'customAssetId' | 'entityKind' | 'name'>,
  setup: StoryPropSetup
): void {
  const key = getStoryPropDefaultsKey(item);
  if (!key || typeof window === 'undefined') return;
  try {
    const payload: StoryPropSetup = {
      ...setup,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(`${PROP_DEFAULTS_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveEffectivePropSetup(
  item?: Pick<StorySceneItem, 'customAssetId' | 'entityKind' | 'name' | 'propSetup'> | null
): StoryPropSetup | null {
  if (!item) return null;
  if (item.propSetup) return item.propSetup;
  return loadLocalStoryPropDefaults(item);
}

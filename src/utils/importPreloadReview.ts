import type {
  AssetCategory,
  AudioAssetKind,
  CustomClipSlot,
  MotionLibraryCategory,
} from '../types/maker';

export type PreloadCandidateKind =
  | 'motion'
  | 'asset3d'
  | 'character'
  | 'audio'
  | 'gesture';

export type PreloadAudioKind = AudioAssetKind;

export interface PreloadCandidateItem<TPayload = unknown> {
  id: string;
  kind: PreloadCandidateKind;
  selected: boolean;
  name: string;
  originalName: string;
  detail?: string;
  slot?: CustomClipSlot;
  motionCategory?: MotionLibraryCategory;
  loop?: boolean;
  assetCategory?: AssetCategory;
  audioKind?: PreloadAudioKind;
  durationSec?: number;
  byteSize?: number;
  payload: TPayload;
}

export const PRELOAD_ASSET_CATEGORY_OPTIONS: ReadonlyArray<{
  value: AssetCategory;
  label: string;
}> = [
  { value: 'character', label: 'Character' },
  { value: 'prop', label: 'Prop' },
  { value: 'scenery', label: 'Scenery' },
  { value: 'building', label: 'Building' },
  { value: 'tree', label: 'Tree' },
  { value: 'plant', label: 'Plant' },
];

export const PRELOAD_AUDIO_KIND_OPTIONS: ReadonlyArray<{
  value: PreloadAudioKind;
  label: string;
}> = [
  { value: 'voice', label: 'Voice' },
  { value: 'sfx', label: 'SFX' },
  { value: 'ambience', label: 'Ambience' },
  { value: 'music', label: 'Music' },
];

export const PRELOAD_MOTION_CATEGORY_OPTIONS: ReadonlyArray<{
  value: MotionLibraryCategory;
  label: string;
}> = [
  { value: 'travel', label: 'Travel' },
  { value: 'social', label: 'Social' },
  { value: 'working', label: 'Working' },
  { value: 'pleasure', label: 'Pleasure' },
  { value: 'combat', label: 'Combat' },
  { value: 'custom', label: 'Custom' },
];

export const PRELOAD_MOTION_SLOT_OPTIONS: ReadonlyArray<{
  value: CustomClipSlot;
  label: string;
}> = [
  { value: 'idle', label: 'Idle' },
  { value: 'walk', label: 'Walk' },
  { value: 'run', label: 'Run' },
  { value: 'jump', label: 'Jump' },
  { value: 'sneak', label: 'Sneak' },
  { value: 'crouch', label: 'Crouch' },
  { value: 'sit', label: 'Sit' },
  { value: 'sleep', label: 'Sleep' },
  { value: 'wave', label: 'Wave' },
  { value: 'talk', label: 'Talk' },
  { value: 'laugh', label: 'Laugh' },
  { value: 'cheer', label: 'Cheer' },
  { value: 'celebrate', label: 'Celebrate' },
  { value: 'dance', label: 'Dance' },
  { value: 'hug', label: 'Hug' },
  { value: 'shy', label: 'Shy' },
  { value: 'grumpy', label: 'Grumpy' },
  { value: 'interact', label: 'Interact' },
  { value: 'hold', label: 'Hold' },
  { value: 'lift', label: 'Lift' },
  { value: 'push', label: 'Push' },
  { value: 'pull', label: 'Pull' },
  { value: 'throw', label: 'Throw' },
  { value: 'climbVertical', label: 'Climb' },
  { value: 'climbStairs', label: 'Stairs' },
  { value: 'swim', label: 'Swim' },
  { value: 'attack', label: 'Attack' },
  { value: 'punch', label: 'Punch' },
  { value: 'kick', label: 'Kick' },
  { value: 'block', label: 'Block' },
  { value: 'hurt', label: 'Hurt' },
  { value: 'knockdown', label: 'Knockdown' },
  { value: 'getUp', label: 'Get Up' },
  { value: 'die', label: 'Die' },
  { value: 'eat', label: 'Eat' },
  { value: 'drink', label: 'Drink' },
  { value: 'sweep', label: 'Sweep' },
  { value: 'dig', label: 'Dig' },
  { value: 'fishing', label: 'Fishing' },
  { value: 'rideHorse', label: 'Ride' },
];

export function stripAssetFileExtension(filename: string): string {
  return filename
    .replace(/\.character\.zip$/i, '')
    .replace(/\.(glb|gltf|fbx|zip|json|mp3|wav|ogg|m4a|webm)$/i, '')
    .trim();
}

export function cleanSuggestedClipName(raw: string): string {
  const stripped = stripAssetFileExtension(raw)
    .replace(/^(mixamo|actorcore|rl|cc|anim|motion|clip)[_\-\s]+/i, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return 'Untitled Clip';
  return stripped.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function guessAssetCategoryFromFileName(
  filename: string,
  fallback: AssetCategory = 'prop'
): AssetCategory {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.character.zip')) return 'character';
  if (/(hero|character|avatar|person|human|girl|boy|man|woman|npc|buddy|villager|knight|wizard|elf)/.test(lower)) {
    return 'character';
  }
  if (/(house|cottage|building|barn|tower|castle|cabin|wall|roof|bridge|gate|fence|arch)/.test(lower)) {
    return 'building';
  }
  if (/(tree|oak|pine|birch|maple|willow|palm|spruce)/.test(lower)) {
    return 'tree';
  }
  if (/(bush|shrub|flower|plant|grass|fern|hedge|vine|mushroom)/.test(lower)) {
    return 'plant';
  }
  if (/(rock|cliff|mountain|terrain|ground|island|pond|river|hill|scenery|stage|backdrop)/.test(lower)) {
    return 'scenery';
  }
  return fallback;
}

export function guessMotionCategoryForCandidate(
  slot?: CustomClipSlot,
  name = ''
): MotionLibraryCategory {
  if (
    slot === 'walk' ||
    slot === 'run' ||
    slot === 'jump' ||
    slot === 'swim' ||
    slot === 'sneak' ||
    slot === 'crouch' ||
    slot === 'climbVertical' ||
    slot === 'climbStairs' ||
    slot === 'rideHorse'
  ) {
    return 'travel';
  }
  if (
    slot === 'attack' ||
    slot === 'punch' ||
    slot === 'kick' ||
    slot === 'block' ||
    slot === 'parry' ||
    slot === 'hurt' ||
    slot === 'knockdown' ||
    slot === 'getUp' ||
    slot === 'die' ||
    slot === 'stab' ||
    slot === 'bowPull'
  ) {
    return 'combat';
  }
  if (
    slot === 'talk' ||
    slot === 'wave' ||
    slot === 'laugh' ||
    slot === 'cheer' ||
    slot === 'celebrate' ||
    slot === 'hug' ||
    slot === 'shy' ||
    slot === 'grumpy'
  ) {
    return 'social';
  }
  if (
    slot === 'dance' ||
    slot === 'sit' ||
    slot === 'sleep' ||
    slot === 'eat' ||
    slot === 'drink' ||
    slot === 'fishing' ||
    slot === 'fishingCast' ||
    slot === 'fishingBite' ||
    slot === 'fishingReel'
  ) {
    return 'pleasure';
  }
  if (
    slot === 'interact' ||
    slot === 'hold' ||
    slot === 'lift' ||
    slot === 'push' ||
    slot === 'pull' ||
    slot === 'dig' ||
    slot === 'sweep' ||
    slot === 'rake' ||
    slot === 'hoe' ||
    slot === 'waterGarden' ||
    slot === 'forage' ||
    slot === 'tinker'
  ) {
    return 'working';
  }
  const lower = name.toLowerCase();
  if (/(walk|run|jog|sprint|stride|march|sneak|jump|climb|swim)/.test(lower)) {
    return 'travel';
  }
  if (/(fight|punch|kick|sword|slash|hit|block|dodge|shoot|attack)/.test(lower)) {
    return 'combat';
  }
  if (/(wave|talk|clap|applaud|cheer|laugh|nod|point|bow|greet|shrug)/.test(lower)) {
    return 'social';
  }
  if (/(dance|sit|sleep|eat|drink|relax|fish)/.test(lower)) {
    return 'pleasure';
  }
  if (/(work|lift|push|pull|dig|sweep|carry|pick|open|close|hammer)/.test(lower)) {
    return 'working';
  }
  return 'custom';
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function togglePreloadCandidate<T>(
  items: PreloadCandidateItem<T>[],
  id: string
): PreloadCandidateItem<T>[] {
  return items.map((item) =>
    item.id === id ? { ...item, selected: !item.selected } : item
  );
}

export function setAllPreloadCandidatesSelected<T>(
  items: PreloadCandidateItem<T>[],
  selected: boolean
): PreloadCandidateItem<T>[] {
  return items.map((item) => ({ ...item, selected }));
}

export function updatePreloadCandidate<T>(
  items: PreloadCandidateItem<T>[],
  id: string,
  patch: Partial<
    Pick<
      PreloadCandidateItem<T>,
      'selected' | 'name' | 'slot' | 'motionCategory' | 'loop' | 'assetCategory' | 'audioKind'
    >
  >
): PreloadCandidateItem<T>[] {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

export function finalizeSelectedPreloadCandidates<T>(
  items: PreloadCandidateItem<T>[]
): PreloadCandidateItem<T>[] {
  return items
    .filter((item) => item.selected)
    .map((item) => {
      const trimmed = item.name.trim();
      return {
        ...item,
        name: trimmed || cleanSuggestedClipName(item.originalName),
      };
    });
}

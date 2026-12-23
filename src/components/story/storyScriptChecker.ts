import { CORE_MOTION_BY_ID, CORE_MOTION_MANIFEST } from '../../data/coreMotionManifest';
import type {
  CoreMotionSlotBinding,
  CustomMotionPreset,
  StorySceneItem,
  StorySceneState,
  StoryScriptActionOverride,
} from '../../types/maker';
import { STORY_MOTION_PRESETS } from './storyHelpers';
import { resolveEffectivePropSetup } from './storyPropDefaults';
import {
  STEP_OVER_AERIAL_RE,
  STEP_OVER_GROUNDED_RE,
} from './storyLocomotionMotion';
import {
  formatTurnLabel,
  parseTurnDeltaDeg,
  splitScriptIntoSequentialBeats,
} from './storyStoryboarder';

export type ScriptActionStatus = 'ready' | 'standIn' | 'missing';

export interface ScriptActionCheckItem {
  beatIndex: number;
  beatText: string;
  characterName: string;
  characterId: string | null;
  propName: string | null;
  propId: string | null;
  propHasSetup: boolean;
  /** Matched core manifest slot ID (if any) */
  coreMotionSlotId?: string;
  /** Matched human-readable motion label */
  motionLabel: string;
  /** Exact built-in preset ID to fall back to */
  motionPresetId: string;
  /** Bound custom clip ID if user uploaded one */
  customMotionPresetId?: string;
  status: ScriptActionStatus;
  /** Concise plain-language explanation shown in 2. Check */
  reason: string;
}

export interface ScriptActionCheckReport {
  items: ScriptActionCheckItem[];
  readyCount: number;
  standInCount: number;
  missingCount: number;
  referencedPropIds: string[];
  unconfiguredProps: { id: string; name: string }[];
  autoSelectedCharacterIds: string[];
  autoSelectedPropIds: string[];
}

/**
 * Verbs/phrases that do NOT have a faithful built-in procedural animation today.
 * If the user has uploaded a matching custom clip or bound a core slot, they turn Green (`ready`).
 * Otherwise they are flagged honestly as Red (`missing`) so the user can load a clip or swap one.
 */
const SPECIALTY_UNSUPPORTED_VERBS: { re: RegExp; label: string; hintSlot?: string }[] = [
  { re: /\b(cartwheel|backflip|frontflip|somersault|handstand|do a flip|flip over)\b/i, label: 'Acrobatic Flip / Cartwheel' },
  { re: /\b(juggle|juggles|juggling)\b/i, label: 'Juggle' },
  { re: /\b(swim|swims|swimming|paddle|wade|wades)\b/i, label: 'Swim / Wade', hintSlot: 'swim_wade' },
  { re: /\b(crawl|crawls|crawling)\b/i, label: 'Crawl', hintSlot: 'crawl_forward' },
  { re: /\b(climb(?:s|ing)?\s+(?:a\s+)?(?:ladder|rope|tree|wall))\b/i, label: 'Vertical Climb', hintSlot: 'ladder_climb' },
  { re: /\b(push(?:es|ing)?|shove(?:s|ing)?)\b/i, label: 'Push Object', hintSlot: 'push_object' },
  { re: /\b(pull(?:s|ing)?|tug(?:s|ging)?|yank(?:s|ing)?|drag(?:s|ging)?)\b/i, label: 'Pull Object', hintSlot: 'pull_object' },
  { re: /\b(open(?:s|ing)?|close(?:s|ing)?|shut(?:s|ting)?)\s+(?:the\s+|a\s+)?door\b/i, label: 'Open / Close Door', hintSlot: 'open_close_door' },
  { re: /\b(hug(?:s|ging)?|embrace(?:s|ing)?)\b/i, label: 'Hug', hintSlot: 'social_hug' },
  { re: /\b(handshake|shake hands)\b/i, label: 'Handshake', hintSlot: 'social_handshake' },
  { re: /\b(high[- ]?five)\b/i, label: 'High-Five', hintSlot: 'social_high_five' },
  { re: /\b(lie down|lay down|lies down|sleep(?:s|ing)?|nap(?:s|ping)?)\b/i, label: 'Lie Down / Sleep', hintSlot: 'lie_down_to_back' },
  { re: /\b(fall(?:s|ing)? down|collapse(?:s|ing)?|faint(?:s|ing)?|trip(?:s|ping)?|stumble(?:s|ing)?)\b/i, label: 'Fall / Stumble', hintSlot: 'trip_stumble' },
];

const PROCEDURAL_SUPPORTED_SLOTS = new Set([
  'idle_neutral_breathing',
  'idle_weight_shift',
  'idle_look_around',
  'idle_seated_neutral',
  'walk_casual',
  'walk_brisk',
  'walk_backward',
  'walk_skip_happy',
  'run_jog',
  'run_sprint',
  'jump_in_place',
  'turn_90_left',
  'turn_90_right',
  'turn_180',
  'step_over_obstacle',
  'beat_wave',
  'talk_open_palm',
  'talk_emphasize_chop',
  'react_celebrate',
]);

const STAND_IN_VERBS: {
  re: RegExp;
  label: string;
  slotId: string;
  presetId: string;
  note: string;
}[] = [
  {
    re: STEP_OVER_AERIAL_RE,
    label: 'Hop / Vault Over',
    slotId: 'hop_vault_low',
    presetId: 'mot_jump',
    note: 'Uses parabolic hop/vault arc over the prop (or load a custom Vault clip).',
  },
  {
    re: /\b(?:picks?\s+up|grabs?\s+(?:the|a)?|lifts?|retrieves?|collects?)\b/i,
    label: 'Pick Up Prop',
    slotId: 'pick_up_waist',
    presetId: 'mot_idle',
    note: 'Uses stand-in reach motion — load a Pick Up clip for exact grab motion.',
  },
  {
    re: /\b(?:throws?|toss(?:es|ing)?|hurls?|flings?|pitches?)\b/i,
    label: 'Throw / Toss Prop',
    slotId: 'pick_up_waist',
    presetId: 'mot_action',
    note: 'Uses physics launch arc from hand — load a Throw clip for wind-up.',
  },
  {
    re: /\b(?:crouch(?:es|ing)?|ducks?|kneels?|squats?|bends?\s+down)\b/i,
    label: 'Crouch / Kneel',
    slotId: 'crouch_enter',
    presetId: 'mot_idle',
    note: 'Uses low stance stand-in — load a Crouch clip for crisp transition.',
  },
  {
    re: /\b(?:sneaks?|creeps?|tiptoes?|prowls?)\b/i,
    label: 'Sneak / Tiptoe',
    slotId: 'walk_sneak',
    presetId: 'mot_walk',
    note: 'Uses procedural Sneaky gait style (or load a custom Sneak clip).',
  },
  {
    re: /\b(?:shrugs?|nods?|shakes?\s+(?:his|her|their)\s+head|facepalm|double[- ]?take|gasps?|applauds?|claps?)\b/i,
    label: 'Expressive Reaction',
    slotId: 'react_double_take',
    presetId: 'mot_talk',
    note: 'Uses procedural upper-body gesture (or load a custom reaction clip).',
  },
];

function findMentionedItems(
  text: string,
  items: StorySceneItem[]
): StorySceneItem[] {
  const lower = text.toLowerCase();
  const matched: StorySceneItem[] = [];
  for (const item of items) {
    const iLower = item.name.toLowerCase();
    if (lower.includes(iLower)) {
      matched.push(item);
      continue;
    }
    const tokens = iLower.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    if (tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      matched.push(item);
    }
  }
  return matched;
}

function isSlotBoundCustom(
  slotId: string | undefined,
  bindings?: Record<string, CoreMotionSlotBinding>
): CoreMotionSlotBinding | undefined {
  if (!slotId || !bindings) return undefined;
  const b = bindings[slotId];
  if (b && b.sourceKind !== 'native') return b;
  return undefined;
}

function findMatchingCustomLibraryClip(
  text: string,
  customMotionLibrary?: CustomMotionPreset[]
): CustomMotionPreset | undefined {
  if (!customMotionLibrary || customMotionLibrary.length === 0) return undefined;
  const lower = text.toLowerCase();
  let best: { clip: CustomMotionPreset; score: number } | null = null;
  for (const clip of customMotionLibrary) {
    if (!clip || clip.isArchived || (clip.keyframes?.length ?? 0) === 0) continue;
    const hay = `${clip.name} ${clip.tags?.join(' ') ?? ''} ${clip.aiActionRole ?? ''}`.toLowerCase();
    let score = 0;
    const words = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    for (const w of words) {
      if (hay.includes(w)) score += 3;
    }
    if (clip.name && lower.includes(clip.name.toLowerCase())) score += 8;
    if (score >= 6 && (!best || score > best.score)) {
      best = { clip, score };
    }
  }
  return best?.clip;
}

function inferBasicMotionPreset(beat: string): {
  presetId: string;
  slotId: string;
  label: string;
} {
  const lower = beat.toLowerCase();
  if (/\b(run|runs|running|ran|sprint|sprints|jog|jogs|dash|dashes|chase|chases)\b/.test(lower)) {
    const isSprint = /\b(sprint|dash|bolt|fast)\b/.test(lower);
    return {
      presetId: isSprint ? 'mot_sprint' : 'mot_run',
      slotId: isSprint ? 'run_sprint' : 'run_jog',
      label: isSprint ? 'Fast Sprint' : 'Steady Run',
    };
  }
  if (/\b(gets? up|got up|stands? up|standing up|stood up|rises?|rising|steps? off)\b/.test(lower)) {
    return { presetId: 'mot_idle', slotId: 'sit_to_stand', label: 'Stand Up' };
  }
  if (/\b(sit|sits|sitting|sat|seat|seats|seated)\b/.test(lower)) {
    return { presetId: 'mot_sit', slotId: 'idle_seated_neutral', label: 'Sit / Seated' };
  }
  if (/\b(back up|backs? up|walk(?:s|ing)? back|step(?:s|ping)? back|retreat)\b/.test(lower)) {
    return { presetId: 'mot_walk', slotId: 'walk_backward', label: 'Walk Backwards' };
  }
  if (/\b(walk|walks|walking|walked|stroll|strolls|approach|enter|wander|march|pace|step|steps)\b/.test(lower)) {
    return { presetId: 'mot_walk', slotId: 'walk_casual', label: 'Walk' };
  }
  const turnDeg = parseTurnDeltaDeg(beat);
  if (typeof turnDeg === 'number' && Math.abs(turnDeg) >= 15) {
    const slotId =
      Math.abs(turnDeg) >= 135 ? 'turn_180' : turnDeg < 0 ? 'turn_90_right' : 'turn_90_left';
    return { presetId: 'mot_idle', slotId, label: formatTurnLabel(turnDeg) };
  }
  if (/\b(wave|waves|waving|greet|greets|hello|hey|bye)\b/.test(lower)) {
    return { presetId: 'mot_wave', slotId: 'beat_wave', label: 'Wave' };
  }
  if (/\b(dance|dances|dancing|celebrate|groove|cheer)\b/.test(lower)) {
    return { presetId: 'mot_dance', slotId: 'react_celebrate', label: 'Dance / Celebrate' };
  }
  if (/\b(jump|jumps|jumping|leap|leaps|hop|hops|bounce)\b/.test(lower)) {
    return { presetId: 'mot_jump', slotId: 'jump_in_place', label: 'Jump / Hop' };
  }
  if (/\b(talk|talks|talking|say|says|ask|asks|explain|speak|speaks|whisper|shout)\b|"/.test(lower)) {
    return { presetId: 'mot_talk', slotId: 'talk_open_palm', label: 'Talk / Dialogue' };
  }
  return { presetId: 'mot_idle', slotId: 'idle_neutral_breathing', label: 'Idle / Hold Pose' };
}

/**
 * Computes auto-detected cast and prop IDs from the script text so 1. Script can
 * pre-highlight the right toggle chips without forcing tedious manual selection.
 */
export function detectCastAndPropsInScript(
  scriptText: string,
  sceneState: StorySceneState
): { characterIds: string[]; propIds: string[] } {
  const allChars = sceneState.items.filter((i) => i.kind === 'character');
  const allProps = sceneState.items.filter((i) => i.kind === 'object' && i.visible);
  const mentionedChars = findMentionedItems(scriptText, allChars).map((c) => c.id);
  const mentionedProps = findMentionedItems(scriptText, allProps).map((p) => p.id);
  return {
    characterIds:
      mentionedChars.length > 0 ? mentionedChars : allChars.map((c) => c.id),
    propIds:
      mentionedProps.length > 0 ? mentionedProps : allProps.map((p) => p.id),
  };
}

/**
 * Deterministically inspects every sequential beat in the script against the user's
 * actual loaded motions, core motion bindings, and configured props before generating shots.
 */
export function analyzeScriptActions(params: {
  scriptText: string;
  sceneState: StorySceneState;
  selectedCharacterIds?: string[];
  selectedPropIds?: string[];
  coreMotionBindings?: Record<string, CoreMotionSlotBinding>;
  customMotionLibrary?: CustomMotionPreset[];
  actionOverrides?: Record<number, StoryScriptActionOverride>;
}): ScriptActionCheckReport {
  const {
    scriptText,
    sceneState,
    selectedCharacterIds,
    selectedPropIds,
    coreMotionBindings,
    customMotionLibrary,
    actionOverrides,
  } = params;

  const autoDetect = detectCastAndPropsInScript(scriptText, sceneState);
  const activeCharIds =
    selectedCharacterIds && selectedCharacterIds.length > 0
      ? selectedCharacterIds
      : autoDetect.characterIds;
  const activePropIds =
    selectedPropIds !== undefined ? selectedPropIds : autoDetect.propIds;

  const availableChars = sceneState.items.filter(
    (i) => i.kind === 'character' && (activeCharIds.length === 0 || activeCharIds.includes(i.id))
  );
  const availableProps = sceneState.items.filter(
    (i) => i.kind === 'object' && i.visible && activePropIds.includes(i.id)
  );

  const beats = splitScriptIntoSequentialBeats(scriptText);
  const items: ScriptActionCheckItem[] = [];
  const referencedPropSet = new Set<string>();
  const unconfiguredMap = new Map<string, string>();

  beats.forEach((beatText, beatIndex) => {
    const matchedChars = findMentionedItems(beatText, availableChars);
    const char = matchedChars[0] ?? availableChars[0] ?? null;
    const matchedProps = findMentionedItems(beatText, availableProps);
    const prop = matchedProps[0] ?? null;
    const propSetup = prop ? resolveEffectivePropSetup(prop) : null;
    const propHasSetup = Boolean(propSetup?.savedAt || prop?.propSetup);
    if (prop) {
      referencedPropSet.add(prop.id);
      if (!propHasSetup) unconfiguredMap.set(prop.id, prop.name);
    }

    const override = actionOverrides?.[beatIndex];
    if (override?.customMotionPresetId) {
      const clip = customMotionLibrary?.find((c) => c.id === override.customMotionPresetId);
      items.push({
        beatIndex,
        beatText,
        characterName: char?.name ?? 'Character',
        characterId: char?.id ?? null,
        propName: prop?.name ?? null,
        propId: prop?.id ?? null,
        propHasSetup,
        coreMotionSlotId: override.coreMotionSlotId,
        motionLabel: clip?.name ?? 'Custom Clip',
        motionPresetId: override.motionPresetId ?? 'mot_idle',
        customMotionPresetId: override.customMotionPresetId,
        status: 'ready',
        reason: 'Using your chosen custom library clip.',
      });
      return;
    }

    if (override?.motionPresetId && override.acceptedStandIn) {
      const preset = STORY_MOTION_PRESETS.find((p) => p.id === override.motionPresetId);
      items.push({
        beatIndex,
        beatText,
        characterName: char?.name ?? 'Character',
        characterId: char?.id ?? null,
        propName: prop?.name ?? null,
        propId: prop?.id ?? null,
        propHasSetup,
        coreMotionSlotId: override.coreMotionSlotId,
        motionLabel: preset?.label ?? override.motionPresetId,
        motionPresetId: override.motionPresetId,
        status: 'ready',
        reason: 'Approved stand-in motion.',
      });
      return;
    }

    // 1. Check direct custom library match by name/tags
    const directCustom = findMatchingCustomLibraryClip(beatText, customMotionLibrary);
    if (directCustom) {
      items.push({
        beatIndex,
        beatText,
        characterName: char?.name ?? 'Character',
        characterId: char?.id ?? null,
        propName: prop?.name ?? null,
        propId: prop?.id ?? null,
        propHasSetup,
        motionLabel: directCustom.name,
        motionPresetId: directCustom.slot === 'run' ? 'mot_run' : directCustom.slot === 'walk' ? 'mot_walk' : directCustom.slot === 'sit' ? 'mot_sit' : 'mot_idle',
        customMotionPresetId: directCustom.id,
        status: 'ready',
        reason: 'Matched your uploaded clip in the Motion Library.',
      });
      return;
    }

    // 2. Check specialty verbs that genuinely need a custom clip
    const specialty = SPECIALTY_UNSUPPORTED_VERBS.find((s) => s.re.test(beatText));
    if (specialty) {
      const customBinding = isSlotBoundCustom(specialty.hintSlot, coreMotionBindings);
      if (customBinding) {
        items.push({
          beatIndex,
          beatText,
          characterName: char?.name ?? 'Character',
          characterId: char?.id ?? null,
          propName: prop?.name ?? null,
          propId: prop?.id ?? null,
          propHasSetup,
          coreMotionSlotId: specialty.hintSlot,
          motionLabel: customBinding.sourceLabel ?? specialty.label,
          motionPresetId: 'mot_idle',
          customMotionPresetId: customBinding.presetId,
          status: 'ready',
          reason: `Custom clip loaded for "${specialty.label}".`,
        });
      } else {
        const hintEntry = specialty.hintSlot ? CORE_MOTION_BY_ID[specialty.hintSlot] : undefined;
        items.push({
          beatIndex,
          beatText,
          characterName: char?.name ?? 'Character',
          characterId: char?.id ?? null,
          propName: prop?.name ?? null,
          propId: prop?.id ?? null,
          propHasSetup,
          coreMotionSlotId: specialty.hintSlot,
          motionLabel: specialty.label,
          motionPresetId: hintEntry?.nativeFallbackPresetId ?? 'mot_idle',
          status: 'missing',
          reason: `No dedicated "${specialty.label}" clip loaded yet. Load one or pick a substitute.`,
        });
      }
      return;
    }

    // 2.5 Grounded 4-phase biomechanical step-over (built-in ready — or custom clip if bound)
    if (STEP_OVER_GROUNDED_RE.test(beatText) && !STEP_OVER_AERIAL_RE.test(beatText)) {
      const customBinding = isSlotBoundCustom('step_over_obstacle', coreMotionBindings);
      const manifestEntry = CORE_MOTION_BY_ID.step_over_obstacle;
      items.push({
        beatIndex,
        beatText,
        characterName: char?.name ?? 'Character',
        characterId: char?.id ?? null,
        propName: prop?.name ?? null,
        propId: prop?.id ?? null,
        propHasSetup,
        coreMotionSlotId: 'step_over_obstacle',
        motionLabel: customBinding?.sourceLabel ?? manifestEntry?.label ?? 'Step Over Log / Obstacle',
        motionPresetId: 'mot_walk',
        customMotionPresetId: customBinding?.presetId,
        status: 'ready',
        reason: customBinding
          ? 'Custom clip bound to "Step Over Log / Obstacle".'
          : 'Ready with built-in grounded 4-phase foot-lock step-over.',
      });
      return;
    }

    // 3. Check stand-in / procedural-arc actions (vault, pick-up, throw, crouch, sneak)
    const standIn = STAND_IN_VERBS.find((s) => s.re.test(beatText));
    if (standIn) {
      const customBinding = isSlotBoundCustom(standIn.slotId, coreMotionBindings);
      if (customBinding) {
        items.push({
          beatIndex,
          beatText,
          characterName: char?.name ?? 'Character',
          characterId: char?.id ?? null,
          propName: prop?.name ?? null,
          propId: prop?.id ?? null,
          propHasSetup,
          coreMotionSlotId: standIn.slotId,
          motionLabel: customBinding.sourceLabel ?? standIn.label,
          motionPresetId: standIn.presetId,
          customMotionPresetId: customBinding.presetId,
          status: 'ready',
          reason: `Custom clip bound to "${standIn.label}".`,
        });
      } else {
        items.push({
          beatIndex,
          beatText,
          characterName: char?.name ?? 'Character',
          characterId: char?.id ?? null,
          propName: prop?.name ?? null,
          propId: prop?.id ?? null,
          propHasSetup,
          coreMotionSlotId: standIn.slotId,
          motionLabel: standIn.label,
          motionPresetId: standIn.presetId,
          status: 'standIn',
          reason: standIn.note,
        });
      }
      return;
    }

    // 4. Core built-in actions (walk, run, sit, stand up, wave, talk, jump, dance, idle)
    const basic = inferBasicMotionPreset(beatText);
    const customBinding = isSlotBoundCustom(basic.slotId, coreMotionBindings);
    const manifestEntry = CORE_MOTION_MANIFEST.find((e) => e.id === basic.slotId);
    const isNativeReady = PROCEDURAL_SUPPORTED_SLOTS.has(basic.slotId) || basic.slotId === 'sit_to_stand';

    items.push({
      beatIndex,
      beatText,
      characterName: char?.name ?? 'Character',
      characterId: char?.id ?? null,
      propName: prop?.name ?? null,
      propId: prop?.id ?? null,
      propHasSetup,
      coreMotionSlotId: basic.slotId,
      motionLabel:
        customBinding?.sourceLabel ??
        (basic.slotId.startsWith('turn_') ? basic.label : manifestEntry?.label ?? basic.label),
      motionPresetId: basic.presetId,
      customMotionPresetId: customBinding?.presetId,
      status: customBinding || isNativeReady ? 'ready' : 'standIn',
      reason: customBinding
        ? 'Custom clip bound in Core Motion Chart.'
        : basic.slotId.startsWith('turn_')
        ? 'Ready with built-in grounded pivot-turn footwork.'
        : 'Ready with built-in animation.',
    });
  });

  const readyCount = items.filter((i) => i.status === 'ready').length;
  const standInCount = items.filter((i) => i.status === 'standIn').length;
  const missingCount = items.filter((i) => i.status === 'missing').length;

  return {
    items,
    readyCount,
    standInCount,
    missingCount,
    referencedPropIds: Array.from(referencedPropSet),
    unconfiguredProps: Array.from(unconfiguredMap.entries()).map(([id, name]) => ({ id, name })),
    autoSelectedCharacterIds: autoDetect.characterIds,
    autoSelectedPropIds: autoDetect.propIds,
  };
}

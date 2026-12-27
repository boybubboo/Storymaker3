import { loadAiPreferences, runContextualAiGeneration } from '../../ai/aiPreferences';
import {
  CORE_MOTION_BY_ID,
  buildCoreMotionPromptCatalog,
} from '../../data/coreMotionManifest';
import type {
  StorySceneState,
  StoryScriptActionOverride,
  StoryStoryboardShot,
} from '../../types/maker';
import type {
  CoreMotionSlotBinding,
  CustomMotionPreset,
} from '../../types/motion';
import { uid } from '../../utils/terrain';
import {
  clampNum,
  STORY_EXPRESSION_PRESETS,
  STORY_MOTION_PRESETS,
} from './storyHelpers';
import {
  classifyMotionPresetDeterministically,
  scoreExtraPresetForBeat,
} from '../project/motionAiClassifier';
import { matchCoreMotionSlot } from './storyMotionChainPlanner';
import {
  STEP_OVER_AERIAL_RE,
  STEP_OVER_ANY_RE,
} from './storyLocomotionMotion';
import {
  compileStoryboardStateMachine,
  type StoryboardCompileOptions,
} from './storyStoryboardCompiler';
import type { StageSenseScannedTarget } from './storyStageSense';
import { buildStageSenseAiManifestLines } from './storyStageSenseBridge';

const VALID_FRAMINGS = new Set([
  'establishing',
  'wide',
  'medium',
  'mcu',
  'closeup',
  'extremeCloseup',
  'lowAngle',
]);
const VALID_SIDES = new Set(['front', 'threeQuarter', 'side', 'behind']);
const VALID_MOVES = new Set(['static', 'follow', 'pushIn', 'pullOut']);
const VALID_TRAVEL_MODES = new Set(['none', 'towardCamera', 'awayFromCamera', 'forward']);

const SITTABLE_NAME_RE = /log|bench|chair|seat|stump|crate|sofa|couch|stool|rock/i;
const STEP_OVER_BEAT_RE = STEP_OVER_ANY_RE;

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function formatVec3(v: [number, number, number]): string {
  return `[${round1(v[0])}, ${round1(v[1])}, ${round1(v[2])}]`;
}

/**
 * Splits a narrative or sequential-action script into individual executable beats.
 * Handles line breaks, sentence boundaries, semicolons, and chained connectors
 * like "then", "and then", "after that", "next", "finally", or commas before
 * action verbs—while keeping quoted dialogue intact.
 */
export function splitScriptIntoSequentialBeats(scriptText: string): string[] {
  // Temporarily protect quoted dialogue so commas / "then" inside quotes don't split a line.
  const quotes: string[] = [];
  const masked = scriptText.replace(/["“][^"”]*["”]/g, (m) => {
    const token = `__QUOTE_${quotes.length}__`;
    quotes.push(m);
    return token;
  });

  const actionVerbLookahead =
    '(?:stands?\\s+up|gets?\\s+up|sits?\\s+down|sits?|seats?|waves?|walks?|runs?|jumps?|dances?|talks?|speaks?|turns?|pivots?|spins?|rotates?|looks?|smiles?|laughs?|kneels?|crouches?|bows?|claps?|points?|stops?|waits?|holds?|pauses?)';

  // Insert clean beat boundaries after explicit step/degree counts when the user omits commas/periods
  // e.g. "turn around 180° walk another 10 steps turn around 270° and wave"
  const normalizedMasked = masked
    .replace(
      /(\b\d+(?:\.\d+)?\s*(?:°|deg(?:rees?)?|steps?|paces?))(?:\s+and\s+|\s+)(?=(?:walks?|runs?|turns?|pivots?|spins?|rotates?|sits?|stands?|gets?\s+up|waves?|jumps?|dances?|talks?|speaks?|stops?|bows?|claps?|crouches?|kneels?)\b)/gi,
      '$1; '
    )
    .replace(
      /(\b(?:turns?|pivots?|spins?)\s+(?:all\s+the\s+way\s+)?(?:around|left|right))(?:\s+and\s+|\s+)(?=(?:walks?|runs?|sits?|stands?|waves?|jumps?|dances?|talks?|stops?)\b)/gi,
      '$1; '
    );

  const splitRe = new RegExp(
    `\\n+|(?<=[.!?])\\s+|\\s*;\\s*|\\s*,?\\s*\\b(?:and\\s+then|then|after\\s+that|next|finally)\\b\\s*,?\\s+|\\s*,\\s+(?=${actionVerbLookahead}\\b)`,
    'i'
  );

  const rawChunks = normalizedMasked
    .split(splitRe)
    .map((chunk) =>
      chunk
        .replace(/__QUOTE_(\d+)__/g, (_, i) => quotes[Number(i)] ?? '')
        .replace(/^[,;\s-]+|[,;\s]+$/g, '')
        .trim()
    )
    .filter((s) => s.length > 2);

  return rawChunks;
}

function summarizeExpectedTimedBeats(scriptText: string): {
  beatCount: number;
  timedCount: number;
  totalExplicitSec: number;
} {
  const beats = splitScriptIntoSequentialBeats(scriptText);
  let timedCount = 0;
  let totalExplicitSec = 0;
  for (const beat of beats) {
    const sec = parseExplicitDurationSec(beat.toLowerCase());
    if (sec !== undefined) {
      timedCount += 1;
      totalExplicitSec += sec;
    }
  }
  return {
    beatCount: beats.length,
    timedCount,
    totalExplicitSec: Number(totalExplicitSec.toFixed(1)),
  };
}

function buildStoryboardValidationNote(
  scriptText: string,
  shots: StoryStoryboardShot[],
  prefix: string
): string {
  const expected = summarizeExpectedTimedBeats(scriptText);
  const actualSec = Number(shots.reduce((sum, s) => sum + (s.durationSec || 0), 0).toFixed(1));
  const beatCountMismatch =
    expected.beatCount >= 2 && Math.abs(shots.length - expected.beatCount) >= 1;
  const durationMismatch =
    expected.timedCount >= 2 &&
    Math.abs(actualSec - expected.totalExplicitSec) > 1.0;

  if (beatCountMismatch || durationMismatch) {
    const expLabel =
      expected.timedCount >= 2
        ? `${expected.beatCount} beats (${expected.totalExplicitSec.toFixed(1)}s)`
        : `${expected.beatCount} beats`;
    return `${prefix} · Check: script has ~${expLabel}, got ${shots.length} ${
      shots.length === 1 ? 'shot' : 'shots'
    } (${actualSec.toFixed(1)}s).`;
  }
  return `${prefix} · ${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} · ${actualSec.toFixed(1)}s total.`;
}

export function buildSceneManifestForAi(
  sceneState: StorySceneState,
  coreMotionBindings?: Record<string, CoreMotionSlotBinding>,
  customMotionLibrary?: CustomMotionPreset[],
  stageSenseTargets?: StageSenseScannedTarget[]
): string {
  const chars = sceneState.items.filter((i) => i.kind === 'character');
  const props = sceneState.items.filter((i) => i.kind === 'object' && i.visible);
  const cameras = sceneState.cameras;

  const charLines =
    chars.length > 0
      ? chars.map(
          (c) =>
            `- "${c.name}" (id: ${c.id}) at ${formatVec3(c.position)}, yaw=${round1(
              c.rotationDeg[1] ?? 0
            )}°, expr=${c.expressionId ?? 'neutral'}`
        )
      : ['- (no characters placed yet; default name: "Character")'];

  const propLines =
    props.length > 0
      ? props.map((p) => {
          const tags: string[] = [];
          if (SITTABLE_NAME_RE.test(p.name)) tags.push('sittable');
          return `- "${p.name}" (id: ${p.id}) at ${formatVec3(p.position)}${
            tags.length ? ` [${tags.join(', ')}]` : ''
          }`;
        })
      : ['- None'];

  const stageSenseLines = buildStageSenseAiManifestLines(stageSenseTargets ?? []);

  const camLines =
    cameras.length > 0
      ? cameras.map(
          (cam) =>
            `- "${cam.name}" (id: ${cam.id}) at ${formatVec3(cam.position)} -> target ${formatVec3(
              cam.target
            )}, fov=${cam.fov}°${sceneState.activeCameraId === cam.id ? ' [ACTIVE]' : ''}`
        )
      : ['- None (auto-generate stage cameras)'];

  const customClipNames = new Set<string>();
  for (const c of chars) {
    for (const step of c.motionChain ?? []) {
      if (step.label && !STORY_MOTION_PRESETS.some((p) => p.id === step.presetId)) {
        customClipNames.add(`${step.label} (${step.presetId})`);
      }
    }
  }

  return [
    'SCENE CAST (exact world positions):',
    ...charLines,
    '',
    'SCENE PROPS (exact world positions):',
    ...propLines,
    ...(stageSenseLines.length > 0
      ? [
          '',
          'STAGE SENSE INTERACTIVE OBJECTS IN CAMERA FRAME (World rocks, logs, boulders, cliffs & props with verified contact pins):',
          ...stageSenseLines,
        ]
      : []),
    '',
    'EXISTING SCENE CAMERAS (optional: reuse cameraId when one matches the shot):',
    ...camLines,
    '',
    `VALID MOTION PRESETS: ${STORY_MOTION_PRESETS.map((m) => m.id).join(', ')}`,
    ...(customClipNames.size > 0
      ? [`CUSTOM CLIPS IN SCENE: ${Array.from(customClipNames).join(', ')}`]
      : []),
    'CORE MOTION LIBRARY (use coreMotionSlotId for base action; optional overlayMotionSlotId for upper/add gestures layered over idles, sits, or walks):',
    buildCoreMotionPromptCatalog(coreMotionBindings, customMotionLibrary),
    `VALID EXPRESSIONS: ${STORY_EXPRESSION_PRESETS.map((e) => e.id).join(', ')}`,
  ].join('\n');
}

function parseExplicitDurationSec(lower: string): number | undefined {
  const secMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/);
  if (secMatch) {
    const val = Number(secMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return clampNum(Number(val.toFixed(1)), 1.0, 15);
    }
  }
  if (/\b(a few seconds|few seconds|couple(?: of)? seconds|briefly|for a moment)\b/.test(lower)) {
    return 3.0;
  }
  return undefined;
}

function parseDistanceSteps(lower: string): number | undefined {
  const numMatch = lower.match(/\b(\d+)\s*(?:steps?|paces?)\b/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val) && val > 0) return clampNum(Math.round(val), 1, 40);
  }
  if (/\b(several steps|several paces)\b/.test(lower)) return 8;
  if (/\b(a few steps|few steps|few paces)\b/.test(lower)) return 4;
  if (/\b(couple(?: of)? steps|two steps)\b/.test(lower)) return 2;
  return undefined;
}

/**
 * Parses an explicit body turn angle from natural script text.
 * Positive degrees = left / counter-clockwise (+Y), negative = right / clockwise (-Y).
 * Preserves full sweep magnitudes like 180°, 270°, 360° without collapsing 270° to -90°.
 */
export function parseTurnDeltaDeg(text: string): number | undefined {
  const lower = text.toLowerCase();
  // "turns to camera / looks at us" is gaze/face-camera, not a fixed degree turn
  if (
    /\b(?:turns?|turning|turned|faces?|facing)\s+(?:back\s+)?(?:to|toward|towards)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/.test(
      lower
    ) &&
    !/\d+\s*(?:°|deg)/.test(lower)
  ) {
    return undefined;
  }

  const wantsRight = /\b(right|clockwise|cw)\b/.test(lower);
  const sign = wantsRight ? -1 : 1;

  // 1. Explicit angle with degree symbol or word ("turn around 180°", "turn 270 degrees", "rotate right 90°", "spin 360°")
  const degMatch =
    lower.match(
      /\b(?:turns?|turning|turned|pivots?|pivoting|rotates?|rotating|spins?|spinning)\b[^.,;]{0,28}?(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\b/
    ) ??
    lower.match(
      /\b(?:turns?|turning|turned|pivots?|pivoting|rotates?|rotating|spins?|spinning)\s+(?:around\s+)?(?:left\s+|right\s+)?(\d{2,3})\b/
    ) ??
    lower.match(/\b(?:does|do|doing|makes?|making)\s+a\s+(90|180|270|360)\b/);
  if (degMatch) {
    const rawVal = Number(degMatch[1]);
    if (Number.isFinite(rawVal) && rawVal >= 15) {
      const clamped = clampNum(Math.round(rawVal), 15, 720);
      return sign * clamped;
    }
  }

  // 2. Named turn directions without numeric degrees
  if (/\b(?:spins?|spinning)\s+(?:all\s+the\s+way\s+)?around\b|\bfull\s+turn\b/.test(lower)) {
    return sign * 360;
  }
  if (
    /\b(?:turns?|turning|turned|pivots?|pivoting)\s+(?:all\s+the\s+way\s+)?(?:around|back\s+around)\b|\babout[- ]?face\b/.test(
      lower
    )
  ) {
    return sign * 180;
  }
  if (/\b(?:turns?|turning|turned|pivots?|pivoting)\s+(?:to\s+(?:the|his|her|their)\s+)?left\b/.test(lower)) {
    return 90;
  }
  if (/\b(?:turns?|turning|turned|pivots?|pivoting)\s+(?:to\s+(?:the|his|her|their)\s+)?right\b/.test(lower)) {
    return -90;
  }

  return undefined;
}

export function formatTurnLabel(turnDeltaDeg: number): string {
  const abs = Math.round(Math.abs(turnDeltaDeg));
  if (abs === 180) return 'Turn Around 180°';
  if (abs === 270) return `Turn Around ${abs}°`;
  if (abs === 360) return 'Spin 360°';
  return turnDeltaDeg < 0 ? `Turn Right ${abs}°` : `Turn Left ${abs}°`;
}

function inferMotionAndEmotionFromBeat(beat: string): {
  motionPresetId: string;
  walkStyle?: string;
  walkDirection?: 'forward' | 'backward';
  turnDeltaDeg?: number;
  expressionId: string;
  propSide: StoryStoryboardShot['propSide'];
  cameraFraming: StoryStoryboardShot['cameraFraming'];
  cameraSide: StoryStoryboardShot['cameraSide'];
  cameraMove: NonNullable<StoryStoryboardShot['cameraMove']>;
  cameraFollow: boolean;
  explicitCameraCut: boolean;
  travelMode: NonNullable<StoryStoryboardShot['travelMode']>;
  distanceSteps?: number;
  startInDistance: boolean;
  turnToLook: boolean;
  lookAtCamera: boolean;
  explicitDurationSec?: number;
  headTiltLRDeg: number;
  headTurnLRDeg: number;
} {
  const lower = beat.toLowerCase();
  let motionPresetId = 'mot_idle';
  let walkStyle: string | undefined;
  let walkDirection: 'forward' | 'backward' | undefined;
  const turnDeltaDeg = parseTurnDeltaDeg(beat);

  const hasSitVerb = /\b(sit|sits|sitting|sat|seat|seats|seated)\b/.test(lower);
  const hasStandUpVerb = /\b(gets? up|got up|stands? up|standing up|stood up|rises?|rising|steps? off)\b/.test(lower);
  const hasWalkVerb =
    /\b(walk|walks|walking|walked|stroll|strolls|strolling|step|steps|stepping|enter|enters|approach|approaches|wander|wanders|march|marches|creep|creeps|sneak|sneaks|sneaking|pace|paces|pacing|comes? back|comes? over)\b/.test(
      lower
    );
  const hasWaveVerb = /\b(wave|waves|waving|greet|greets|hello|hey)\b/.test(lower);
  const hasStopAndWave =
    /\b(stops?|halts?|pauses?)\b/.test(lower) && hasWaveVerb;

  if (/\b(run|runs|running|ran|sprint|sprints|dash|dashes|chase|chases)\b/.test(lower)) {
    motionPresetId = 'mot_run';
  } else if (hasSitVerb && !hasStandUpVerb) {
    motionPresetId = 'mot_sit';
  } else if (hasStopAndWave) {
    motionPresetId = 'mot_wave';
  } else if (STEP_OVER_BEAT_RE.test(lower)) {
    motionPresetId = STEP_OVER_AERIAL_RE.test(lower) ? 'mot_jump' : 'mot_walk';
  } else if (hasWalkVerb) {
    motionPresetId = 'mot_walk';
    if (/\b(walk(?:s|ing)?\s+backwards?|back\s+up|backs?\s+up|step(?:s|ping)?\s+back(?:wards?)?|retreats?)\b/.test(lower)) {
      walkDirection = 'backward';
    } else {
      walkDirection = 'forward';
    }
    if (/\b(happy|joy|skip|bounce)\b/.test(lower)) walkStyle = 'happy';
    else if (/\b(sad|slump|tired|slow)\b/.test(lower)) walkStyle = 'sad';
    else if (/\b(sneak|tiptoe|creep)\b/.test(lower)) walkStyle = 'sneaky';
    else if (/\b(strut|proud|bold)\b/.test(lower)) walkStyle = 'strut';
  } else if (hasWaveVerb) {
    motionPresetId = 'mot_wave';
  } else if (/\b(dance|dances|dancing|celebrate|groove)\b/.test(lower)) {
    motionPresetId = 'mot_dance';
  } else if (/\b(jump|jumps|jumping|leap|leaps|hop|hops)\b/.test(lower)) {
    motionPresetId = 'mot_jump';
  } else if (/\b(talk|talks|talking|say|says|ask|asks|whisper|whispers|shout|shouts|explain|explains|speak|speaks)\b|"/.test(lower)) {
    motionPresetId = 'mot_talk';
  }

  let propSide: StoryStoryboardShot['propSide'] | undefined = undefined;
  if (motionPresetId === 'mot_sit') propSide = 'onTop';
  else if (/\b(in front of|front of)\b/.test(lower)) propSide = 'front';
  else if (/\b(behind|back of|rear of|around the back)\b/.test(lower)) propSide = 'behind';
  else if (/\b(left of|to the left)\b/.test(lower)) propSide = 'left';
  else if (/\b(right of|to the right)\b/.test(lower)) propSide = 'right';

  let expressionId = 'neutral';
  let headTiltLRDeg = 0;
  let headTurnLRDeg = 0;
  if (/\b(laugh|laughs|smile|smiles|smiling|happy|grin|grins|joy|delight|cheer)\b/.test(lower)) {
    expressionId = 'happy';
    headTiltLRDeg = 6;
  } else if (/\b(surpris|gasp|gasps|shock|whoa|wait|what\?!)\b/.test(lower)) {
    expressionId = 'surprised';
    headTiltLRDeg = -5;
  } else if (/\b(angr|mad|furious|glare|glares|yell|yells|annoy)\b/.test(lower)) {
    expressionId = 'angry';
  } else if (/\b(sad|sigh|sighs|cry|cries|upset|lonely|sorrow)\b/.test(lower)) {
    expressionId = 'sad';
  } else if (/\b(confus|wonder|wonders|huh|think|thinks|puzzl|scratch)\b/.test(lower)) {
    expressionId = 'confused';
    headTiltLRDeg = 12;
    headTurnLRDeg = -14;
  } else if (/\b(smirk|smirks|sly|mischief|wink|winks)\b/.test(lower)) {
    expressionId = 'smirk';
    headTurnLRDeg = 10;
  } else if (/\b(excit|thrill|amazing|wow)\b/.test(lower)) {
    expressionId = 'excited';
  }

  // Explicit camera framing & cut detection
  let cameraFraming: StoryStoryboardShot['cameraFraming'] = 'medium';
  let explicitCameraCut = false;
  if (/\b(establishing|very wide|extreme wide|long shot)\b/.test(lower)) {
    cameraFraming = 'establishing';
    explicitCameraCut = true;
  } else if (/\b(extreme close[- ]?up|tight close[- ]?up|\becu\b)\b/.test(lower)) {
    cameraFraming = 'extremeCloseup';
    explicitCameraCut = true;
  } else if (/\b(head and shoulders|head & shoulders|bust shot|chest up|medium close[- ]?up|\bmcu\b)\b/.test(lower)) {
    cameraFraming = 'mcu';
    explicitCameraCut = true;
  } else if (/\b(close[- ]?up|closeup|tight shot)\b/.test(lower)) {
    cameraFraming = 'closeup';
    explicitCameraCut = true;
  } else if (/\b(low angle|from below|worm'?s eye)\b/.test(lower)) {
    cameraFraming = 'lowAngle';
    explicitCameraCut = true;
  } else if (/\b(medium shot|mid shot|waist up|medium)\b/.test(lower)) {
    cameraFraming = 'medium';
    explicitCameraCut = true;
  } else if (/\b(wide shot|stay on him wide|stay on her wide|wide|full body|full shot)\b/.test(lower)) {
    cameraFraming = 'wide';
    explicitCameraCut = true;
  } else if (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run') {
    cameraFraming = 'wide';
  } else if (expressionId !== 'neutral' || /\b(face|eyes|whisper|react|stare)\b/.test(lower)) {
    cameraFraming = 'closeup';
  }

  // Camera side (angle)
  let cameraSide: StoryStoryboardShot['cameraSide'] = 'front';
  let explicitSide = false;
  if (/\b(from behind|over the shoulder|behind him|behind her|back view)\b/.test(lower)) {
    cameraSide = 'behind';
    explicitSide = true;
  } else if (/\b(side profile|profile|from the side|side view|side shot)\b/.test(lower)) {
    cameraSide = 'side';
    explicitSide = true;
  } else if (/\b(three[- ]quarter|3\/4)\b/.test(lower)) {
    cameraSide = 'threeQuarter';
    explicitSide = true;
  } else if (/\b(straight on|front view|head[- ]on|faces? the camera|to camera|to us)\b/.test(lower)) {
    cameraSide = 'front';
    explicitSide = true;
  } else if (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run') {
    cameraSide = 'threeQuarter';
  }
  if (explicitSide) explicitCameraCut = true;

  // Camera move intent
  let cameraMove: NonNullable<StoryStoryboardShot['cameraMove']> = 'static';
  if (/\b(follow|follows|following|track|tracks|tracking|stay with|move with|pan with|walk with)\b/.test(lower)) {
    cameraMove = 'follow';
  } else if (/\b(push[- ]?in|dolly in|zoom in|move closer|creep in)\b/.test(lower)) {
    cameraMove = 'pushIn';
  } else if (/\b(pull[- ]?out|dolly out|zoom out|pull back|reveal wide)\b/.test(lower)) {
    cameraMove = 'pullOut';
  }
  const cameraFollow = cameraMove === 'follow';

  // Spatial blocking & travel intent
  const startInDistance = /\b(in the distance|far away|far back|way back|distant)\b/.test(lower);
  const towardCamera = /\b(towards?|toward|to)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/.test(lower);
  const awayFromCamera = /\b(away from)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/.test(lower);
  const distanceSteps = parseDistanceSteps(lower);

  let travelMode: NonNullable<StoryStoryboardShot['travelMode']> = 'none';
  if (towardCamera && (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run')) {
    travelMode = 'towardCamera';
    if (!explicitSide) cameraSide = 'front';
  } else if (awayFromCamera && (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run')) {
    travelMode = 'awayFromCamera';
  } else if (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run') {
    travelMode = 'forward';
  }

  // Per-shot gaze / turn to camera
  const lookAtCamera =
    /\b(to|toward|towards|at)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/.test(lower) ||
    hasWaveVerb;
  const turnToLook =
    /\b(turns?|looks?|glances?|faces?|waves?)\s+(?:back\s+)?(?:to|toward|towards|at)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/.test(
      lower
    );

  const explicitDurationSec = parseExplicitDurationSec(lower);

  return {
    motionPresetId,
    walkStyle,
    walkDirection,
    turnDeltaDeg,
    expressionId,
    propSide,
    cameraFraming,
    cameraSide,
    cameraMove,
    cameraFollow,
    explicitCameraCut,
    travelMode,
    distanceSteps,
    startInDistance,
    turnToLook: turnDeltaDeg !== undefined ? false : turnToLook,
    lookAtCamera: turnDeltaDeg !== undefined ? false : lookAtCamera,
    explicitDurationSec,
    headTiltLRDeg,
    headTurnLRDeg,
  };
}

function findMentionedProp(
  text: string,
  sceneState: StorySceneState
): { id: string; name: string } | null {
  const lower = text.toLowerCase();
  const props = sceneState.items.filter((i) => i.kind === 'object' && i.visible);
  for (const p of props) {
    const pLower = p.name.toLowerCase();
    if (lower.includes(pLower)) return { id: p.id, name: p.name };
    const tokens = pLower.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    if (tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      return { id: p.id, name: p.name };
    }
  }
  return null;
}

function applyStoryboardContinuity(
  shots: StoryStoryboardShot[],
  sceneState: StorySceneState
): StoryStoryboardShot[] {
  const defaultSitProp = sceneState.items.find(
    (p) =>
      p.kind === 'object' &&
      p.visible &&
      /log|bench|chair|seat|stump|crate|sofa|couch/i.test(p.name)
  );
  const charState = new Map<
    string,
    {
      seated: boolean;
      propId: string | null;
      propName: string | null;
      propSide: StoryStoryboardShot['propSide'];
      cameraFraming: StoryStoryboardShot['cameraFraming'];
      cameraSide: StoryStoryboardShot['cameraSide'];
    }
  >();

  return shots.map((shot, idx) => {
    const key = shot.characterId ?? shot.characterName ?? 'default';
    const prev = charState.get(key);
    const lowerBeat = shot.beatSummary.toLowerCase();
    const standsUp =
      /\b(gets? up|got up|stands? up|standing up|stood up|rises?|rising|steps? off)\b/.test(
        lowerBeat
      );
    const isLoco =
      shot.motionPresetId === 'mot_walk' ||
      shot.motionPresetId === 'mot_walk_brisk' ||
      shot.motionPresetId === 'mot_run' ||
      shot.motionPresetId === 'mot_sprint' ||
      shot.motionPresetId === 'mot_jump' ||
      shot.motionPresetId === 'mot_dance';

    let nextMotion = shot.motionPresetId;
    const hasExplicitTurn =
      typeof shot.turnDeltaDeg === 'number' && Math.abs(shot.turnDeltaDeg) >= 15;
    const isStepOverShot =
      shot.coreMotionSlotId === 'step_over_obstacle' ||
      shot.coreMotionSlotId === 'hop_vault_low' ||
      STEP_OVER_BEAT_RE.test(`${shot.title} ${shot.beatSummary}`) ||
      (shot.stepOverLeft ?? 0) > 0.35 ||
      (shot.stepOverRight ?? 0) > 0.35;
    const isMovingAwayOrOpenStage =
      (isLoco || hasExplicitTurn) &&
      !shot.targetPropId &&
      !isStepOverShot &&
      (hasExplicitTurn ||
        shot.travelMode === 'awayFromCamera' ||
        shot.travelMode === 'towardCamera' ||
        shot.travelMode === 'forward' ||
        /\b(away|distance|across|off[- ]?screen|room|street|path|hall|door|ahead)\b/.test(
          lowerBeat
        ));
    const shouldInheritPrevProp =
      (isStepOverShot && Boolean(prev?.propId)) ||
      (!isMovingAwayOrOpenStage &&
        (Boolean(prev?.seated && !isLoco) ||
          standsUp ||
          Boolean(shot.propSide)));
    let nextTargetPropId =
      shot.targetPropId ?? (shouldInheritPrevProp ? prev?.propId ?? null : null);
    let nextTargetPropName =
      shot.targetPropName ?? (shouldInheritPrevProp ? prev?.propName ?? null : null);
    const explicitSide = shot.propSide;
    let nextPropSide =
      explicitSide ??
      (nextTargetPropId && nextTargetPropId === prev?.propId ? prev?.propSide : undefined) ??
      (nextMotion === 'mot_sit' ? 'onTop' : 'front');

    const explicitSideChanged = Boolean(
      prev && explicitSide && nextTargetPropId && explicitSide !== prev.propSide
    );
    const changedHorizontalSide = Boolean(
      explicitSideChanged &&
        explicitSide &&
        explicitSide !== 'onTop' &&
        !(prev?.propSide === 'onTop' && explicitSide === 'front')
    );

    // Stay seated if already seated unless explicitly standing up, locomoting, or changing side
    if (
      prev?.seated &&
      !standsUp &&
      !isLoco &&
      !changedHorizontalSide &&
      (nextMotion === 'mot_idle' || nextMotion === 'mot_talk')
    ) {
      nextMotion = 'mot_sit';
      nextPropSide = 'onTop';
    }

    // Only promote to walk when actually relocating to a different horizontal side (behind/left/right).
    // Never hijack stand-up or wave-in-front-of-seat into a walk shot!
    if (
      changedHorizontalSide &&
      nextMotion !== 'mot_sit' &&
      !isLoco &&
      nextTargetPropId
    ) {
      nextMotion = 'mot_walk';
    }

    let sitBlendStart = shot.sitBlendStart;
    let sitBlendEnd = shot.sitBlendEnd;
    if (prev?.seated && standsUp && nextMotion === 'mot_idle') {
      // Hand the seated -> standing transition strictly to the compiler's clip state machine
      // so stale sitBlendStart/sitBlendEnd never double-animate over mot_sit -> mot_idle.
      nextPropSide = 'front';
      sitBlendStart = undefined;
      sitBlendEnd = undefined;
    }

    if (nextMotion === 'mot_sit') {
      if (!nextTargetPropId && defaultSitProp) {
        nextTargetPropId = defaultSitProp.id;
        nextTargetPropName = defaultSitProp.name;
      }
      nextPropSide = 'onTop';
    } else if (nextPropSide === 'onTop') {
      nextPropSide = 'front';
    }

    // Preserve explicit camera cuts & follow/move directives!
    const sameSpotAsPrev =
      Boolean(prev) &&
      nextTargetPropId === prev?.propId &&
      nextPropSide === prev?.propSide &&
      !isLoco &&
      !explicitSideChanged;
    const hasStrongReaction =
      shot.expressionId !== 'neutral' || Boolean(shot.dialogueText) || Boolean(shot.turnToLook);

    const nextCameraSide =
      shot.explicitCameraCut || idx === 0 || !prev || explicitSideChanged
        ? shot.cameraSide
        : prev.cameraSide;

    const nextCameraFraming =
      !shot.explicitCameraCut && sameSpotAsPrev && prev && !hasStrongReaction
        ? prev.cameraFraming
        : shot.cameraFraming;

    const derivedCameraFollow = Boolean(
      shot.cameraFollow ||
        shot.cameraMode === 'autoFollow' ||
        shot.cameraMove === 'follow'
    );
    const derivedCameraMove: NonNullable<StoryStoryboardShot['cameraMove']> =
      shot.cameraMove ?? (derivedCameraFollow ? 'follow' : 'static');
    const derivedCameraMode =
      shot.cameraMode ?? (derivedCameraFollow ? 'autoFollow' : 'static');

    charState.set(key, {
      seated: nextMotion === 'mot_sit',
      propId: nextTargetPropId,
      propName: nextTargetPropName,
      propSide: nextPropSide,
      cameraFraming: nextCameraFraming,
      cameraSide: nextCameraSide,
    });

    const isAerialShot =
      shot.coreMotionSlotId === 'hop_vault_low' ||
      STEP_OVER_AERIAL_RE.test(`${shot.title} ${shot.beatSummary}`);
    const motionLabel =
      hasExplicitTurn && nextMotion === 'mot_idle'
        ? formatTurnLabel(shot.turnDeltaDeg!)
        : isStepOverShot
        ? isAerialShot
          ? 'Hop Over'
          : 'Step Over'
        : STORY_MOTION_PRESETS.find((m) => m.id === nextMotion)?.label ?? 'Beat';
    const syncedTitle = /^Shot \d+ · /.test(shot.title)
      ? `Shot ${idx + 1} · ${motionLabel}`
      : shot.title;

    return {
      ...shot,
      title: syncedTitle,
      motionPresetId: nextMotion,
      targetPropId: nextTargetPropId,
      targetPropName: nextTargetPropName,
      propSide: nextPropSide,
      sitBlendStart,
      sitBlendEnd,
      cameraFraming: nextCameraFraming,
      cameraSide: nextCameraSide,
      cameraMove: derivedCameraMove,
      cameraMode: derivedCameraMode,
      cameraFollow: derivedCameraFollow,
    };
  });
}

function inferOverlaySlotFromBeat(
  beat: string,
  baseMotionPresetId: string
): string | undefined {
  const lower = beat.toLowerCase();
  const isBaseTravelOrSit =
    baseMotionPresetId === 'mot_walk' ||
    baseMotionPresetId === 'mot_walk_brisk' ||
    baseMotionPresetId === 'mot_run' ||
    baseMotionPresetId === 'mot_sprint' ||
    baseMotionPresetId === 'mot_sit';
  if (!isBaseTravelOrSit && baseMotionPresetId !== 'mot_idle') return undefined;

  if (/\b(wave|waves|waving)\b/.test(lower)) return 'beat_wave';
  if (/\b(nod|nods|nodding)\b/.test(lower)) return 'beat_nod_agree';
  if (/\b(shakes? (?:his|her|their) head|head[- ]?shake)\b/.test(lower)) return 'beat_head_shake';
  if (/\b(shrug|shrugs|shrugging)\b/.test(lower)) return 'beat_shrug';
  if (/\b(point|points|pointing)\b/.test(lower)) return 'beat_point_near_far';
  if (/\b(beckon|beckons|come here)\b/.test(lower)) return 'beat_beckon';
  if (/\b(yawn|yawns|yawning)\b/.test(lower)) return 'idle_yawning';
  if (/\b(facepalm)\b/.test(lower)) return 'react_facepalm';
  if (/\b(sigh|sighs|slump)\b/.test(lower)) return 'react_sigh_slump';
  if (/\b(applaud|clap|claps|clapping)\b/.test(lower)) return 'react_applaud';
  if (/\b(laugh|laughs|chuckle|chuckles)\b/.test(lower)) return 'react_laugh_chuckle';
  if (/\b(double[- ]?take|flinch|startl)\b/.test(lower)) return 'react_double_take';
  if (/\b(whisper|hush|shh)\b/.test(lower)) return 'beat_hush_whisper';
  if (/\b(chin|ponder|thinks? hard)\b/.test(lower)) return 'beat_think_chin';
  if (/\b(carry|carries|holding|holds? (?:a|the))\b/.test(lower)) return 'carry_light';
  if (isBaseTravelOrSit && /\b(talk|talks|talking|explain|explains|speak|speaks|say|says)\b|"/.test(lower)) {
    return 'talk_open_palm';
  }
  return undefined;
}

function defaultCoreSlotForPreset(motionPresetId: string): string {
  switch (motionPresetId) {
    case 'mot_walk':
      return 'walk_casual';
    case 'mot_walk_brisk':
      return 'walk_brisk';
    case 'mot_run':
      return 'run_jog';
    case 'mot_sprint':
      return 'run_sprint';
    case 'mot_sit':
      return 'idle_seated_neutral';
    case 'mot_jump':
      return 'jump_in_place';
    case 'mot_wave':
      return 'beat_wave';
    case 'mot_talk':
      return 'talk_open_palm';
    case 'mot_dance':
      return 'react_celebrate';
    default:
      return 'idle_neutral_breathing';
  }
}

function defaultMotionPresetForCustomClip(preset: CustomMotionPreset): string {
  const role = preset.aiActionRole;
  if (role === 'run') return 'mot_run';
  if (role === 'walk') return 'mot_walk';
  if (role === 'sit') return 'mot_sit';
  if (role === 'jump') return 'mot_jump';
  if (role === 'dance') return 'mot_dance';
  if (role === 'gesture') return preset.slot === 'wave' ? 'mot_wave' : 'mot_talk';
  if (role === 'turn') return 'mot_idle';
  switch (preset.slot) {
    case 'walk':
      return 'mot_walk';
    case 'run':
      return 'mot_run';
    case 'sit':
      return 'mot_sit';
    case 'jump':
      return 'mot_jump';
    case 'dance':
      return 'mot_dance';
    case 'wave':
      return 'mot_wave';
    case 'talk':
      return 'mot_talk';
    default:
      return 'mot_idle';
  }
}

function findBestCustomPresetForBeat(
  beatText: string,
  emotion: string | undefined,
  motionPresetId: string,
  customMotionLibrary?: CustomMotionPreset[]
): { baseCustomId?: string; overlayCustomId?: string } {
  if (!customMotionLibrary || customMotionLibrary.length === 0) return {};
  const isBaseLoco =
    motionPresetId === 'mot_walk' ||
    motionPresetId === 'mot_walk_brisk' ||
    motionPresetId === 'mot_run' ||
    motionPresetId === 'mot_sprint';
  const isBaseSit = motionPresetId === 'mot_sit';

  let bestBase: { id: string; score: number } | null = null;
  let bestOverlay: { id: string; score: number } | null = null;

  for (const rawPreset of customMotionLibrary) {
    if (!rawPreset || rawPreset.isArchived || (rawPreset.keyframes?.length ?? 0) === 0) continue;
    const preset = rawPreset.aiActionRole
      ? rawPreset
      : classifyMotionPresetDeterministically(rawPreset);
    const sc =
      scoreExtraPresetForBeat(beatText, emotion, preset) + (preset.isFavorite ? 2 : 0);

    const role = preset.aiActionRole ?? 'other';
    const baseCompatible = isBaseLoco
      ? role === 'walk' || role === 'run' || preset.slot === 'walk' || preset.slot === 'run'
      : isBaseSit
      ? role === 'sit' || preset.slot === 'sit'
      : role !== 'walk' && role !== 'run';

    if (baseCompatible && sc >= 9 && (!bestBase || sc > bestBase.score)) {
      bestBase = { id: preset.id, score: sc };
    }

    if (
      (isBaseLoco || isBaseSit || motionPresetId === 'mot_idle') &&
      preset.upperBodyFriendly &&
      (role === 'gesture' || role === 'reaction') &&
      sc >= 10 &&
      (!bestOverlay || sc > bestOverlay.score)
    ) {
      bestOverlay = { id: preset.id, score: sc };
    }
  }

  return {
    baseCustomId: bestBase?.id,
    overlayCustomId:
      bestOverlay && bestOverlay.id !== bestBase?.id ? bestOverlay.id : undefined,
  };
}

export function buildHeuristicStoryboard(
  scriptText: string,
  sceneState: StorySceneState,
  coreMotionBindings?: Record<string, CoreMotionSlotBinding>,
  customMotionLibrary?: CustomMotionPreset[]
): StoryStoryboardShot[] {
  const chars = sceneState.items.filter((i) => i.kind === 'character');
  const defaultChar = chars[0] ?? null;
  const rawChunks = splitScriptIntoSequentialBeats(scriptText);
  const beats =
    rawChunks.length > 0 ? rawChunks.slice(0, 16) : ['Character stands ready and looks around'];

  let lastProp: { id: string; name: string } | null = null;
  const rawShots: StoryStoryboardShot[] = beats.map((beat, idx) => {
    const matchedChar =
      chars.find((c) => beat.toLowerCase().includes(c.name.toLowerCase())) ?? defaultChar;
    const mentionedProp = findMentionedProp(beat, sceneState);
    if (mentionedProp) lastProp = mentionedProp;
    const quotedMatch = beat.match(/["“]([^"”]+)["”]/);
    const colonMatch = beat.match(/^[A-Za-z0-9 _-]+:\s*(.+)$/);
    const dialogueText = quotedMatch?.[1] ?? colonMatch?.[1] ?? undefined;
    const inferred = inferMotionAndEmotionFromBeat(beat);
    const targetProp =
      mentionedProp ??
      (inferred.motionPresetId === 'mot_sit'
        ? lastProp ?? findMentionedProp('log bench chair seat', sceneState)
        : null);

    const isPureTurnBeat =
      typeof inferred.turnDeltaDeg === 'number' &&
      Math.abs(inferred.turnDeltaDeg) >= 15 &&
      inferred.motionPresetId === 'mot_idle';
    const dur = inferred.explicitDurationSec
      ? inferred.explicitDurationSec
      : dialogueText
      ? clampNum(Number((1.6 + dialogueText.split(/\s+/).length * 0.38).toFixed(1)), 2.2, 8)
      : isPureTurnBeat
      ? clampNum(Number((0.65 + Math.abs(inferred.turnDeltaDeg!) / 110).toFixed(1)), 1.2, 4.2)
      : inferred.distanceSteps &&
        (inferred.motionPresetId === 'mot_walk' || inferred.motionPresetId === 'mot_run')
      ? clampNum(Number((inferred.distanceSteps * 0.45).toFixed(1)), 2.5, 14)
      : inferred.motionPresetId === 'mot_walk'
      ? 3.8
      : inferred.motionPresetId === 'mot_sit'
      ? 4.0
      : 2.5;

    const matchedCore = matchCoreMotionSlot(
      beat,
      inferred.expressionId,
      coreMotionBindings,
      customMotionLibrary
    );
    const matchedIsOverlay =
      matchedCore.maskCompatibility === 'upper_only' ||
      matchedCore.maskCompatibility === 'additive_head_arms';
    const explicitOverlay = inferOverlaySlotFromBeat(beat, inferred.motionPresetId);
    const turnCoreSlot = isPureTurnBeat
      ? Math.abs(inferred.turnDeltaDeg!) >= 135
        ? 'turn_180'
        : inferred.turnDeltaDeg! < 0
        ? 'turn_90_right'
        : 'turn_90_left'
      : undefined;
    const isStepOverBeat = STEP_OVER_BEAT_RE.test(beat);
    const isAerialStepOver = isStepOverBeat && STEP_OVER_AERIAL_RE.test(beat);
    const coreMotionSlotId =
      turnCoreSlot ??
      (isStepOverBeat
        ? isAerialStepOver
          ? 'hop_vault_low'
          : 'step_over_obstacle'
        : matchedIsOverlay && inferred.motionPresetId !== 'mot_wave' && inferred.motionPresetId !== 'mot_talk'
        ? defaultCoreSlotForPreset(inferred.motionPresetId)
        : matchedCore.id);
    const overlayMotionSlotId =
      explicitOverlay && explicitOverlay !== coreMotionSlotId
        ? explicitOverlay
        : matchedIsOverlay && coreMotionSlotId !== matchedCore.id
        ? matchedCore.id
        : undefined;

    const matchedCustom = findBestCustomPresetForBeat(
      beat,
      inferred.expressionId,
      inferred.motionPresetId,
      customMotionLibrary
    );

    const isStandUpBeat =
      /\b(gets? up|got up|stands? up|standing up|stood up|rises?|rising|steps? off)\b/i.test(beat);
    const defaultLabel = isPureTurnBeat
      ? formatTurnLabel(inferred.turnDeltaDeg!)
      : isStepOverBeat
      ? isAerialStepOver
        ? 'Hop Over'
        : 'Step Over'
      : isStandUpBeat && inferred.motionPresetId === 'mot_idle'
      ? 'Stand Up'
      : STORY_MOTION_PRESETS.find((m) => m.id === inferred.motionPresetId)?.label ?? 'Beat';

    return {
      id: `shot_${uid()}`,
      title: `Shot ${idx + 1} · ${defaultLabel}`,
      beatSummary: beat,
      durationSec: dur,
      characterId: matchedChar?.id ?? null,
      characterName: matchedChar?.name ?? 'Character',
      targetPropId: targetProp?.id ?? null,
      targetPropName: targetProp?.name ?? null,
      propSide: inferred.propSide,
      propOffset: [0, 0, 0],
      motionPresetId: inferred.motionPresetId,
      customMotionPresetId: matchedCustom.baseCustomId,
      coreMotionSlotId,
      overlayMotionSlotId,
      overlayCustomPresetId: matchedCustom.overlayCustomId,
      walkStyle: inferred.walkStyle,
      walkDirection: inferred.walkDirection,
      turnDeltaDeg: inferred.turnDeltaDeg,
      stepOverLeft: isStepOverBeat ? 0.85 : undefined,
      stepOverRight: isStepOverBeat ? 0.85 : undefined,
      motionSpeed: 1.0,
      expressionId: inferred.expressionId,
      headTiltLRDeg: inferred.headTiltLRDeg,
      headTiltFBDeg: 0,
      headTurnLRDeg: inferred.headTurnLRDeg,
      dialogueText,
      cameraFraming: inferred.cameraFraming,
      cameraSide: inferred.cameraSide,
      cameraMove: inferred.cameraMove,
      cameraMode: inferred.cameraFollow ? 'autoFollow' : 'static',
      cameraFollow: inferred.cameraFollow,
      explicitCameraCut: inferred.explicitCameraCut,
      travelMode: inferred.travelMode,
      distanceSteps: inferred.distanceSteps,
      startInDistance: inferred.startInDistance,
      turnToLook: inferred.turnToLook,
      lookAtTargetName: inferred.lookAtCamera
        ? 'camera'
        : chars.length > 1
        ? chars.find((c) => c.id !== matchedChar?.id)?.name ?? 'camera'
        : 'camera',
    };
  });
  return applyStoryboardContinuity(rawShots, sceneState);
}

function sanitizeShotFromAi(
  raw: Record<string, unknown>,
  idx: number,
  sceneState: StorySceneState,
  customMotionLibrary?: CustomMotionPreset[]
): StoryStoryboardShot {
  const chars = sceneState.items.filter((i) => i.kind === 'character');
  const charNameRaw = typeof raw.characterName === 'string' ? raw.characterName.trim() : '';
  const matchedChar =
    chars.find((c) => c.id === raw.characterId) ??
    chars.find((c) => c.name.toLowerCase() === charNameRaw.toLowerCase()) ??
    chars[0] ??
    null;

  const coreSlotRaw =
    typeof raw.coreMotionSlotId === 'string' ? raw.coreMotionSlotId.trim() : '';
  const coreEntry = coreSlotRaw ? CORE_MOTION_BY_ID[coreSlotRaw] : undefined;
  const coreMotionSlotId = coreEntry?.id;

  const overlaySlotRaw =
    typeof raw.overlayMotionSlotId === 'string' ? raw.overlayMotionSlotId.trim() : '';
  const overlayEntry = overlaySlotRaw ? CORE_MOTION_BY_ID[overlaySlotRaw] : undefined;
  const overlayMotionSlotId =
    overlayEntry &&
    (overlayEntry.maskCompatibility === 'upper_only' ||
      overlayEntry.maskCompatibility === 'additive_head_arms')
      ? overlayEntry.id
      : undefined;

  const rawCustomId =
    typeof raw.customMotionPresetId === 'string' ? raw.customMotionPresetId.trim() : '';
  const matchedCustomObj =
    rawCustomId && customMotionLibrary
      ? customMotionLibrary.find((p) => p.id === rawCustomId)
      : undefined;

  const rawOverlayCustomId =
    typeof raw.overlayCustomPresetId === 'string' ? raw.overlayCustomPresetId.trim() : '';
  const matchedOverlayCustomObj =
    rawOverlayCustomId && customMotionLibrary
      ? customMotionLibrary.find((p) => p.id === rawOverlayCustomId)
      : undefined;

  const motionIdRaw = typeof raw.motionPresetId === 'string' ? raw.motionPresetId : '';
  const fallbackFromCore =
    coreEntry?.nativeFallbackPresetId &&
    STORY_MOTION_PRESETS.some((m) => m.id === coreEntry.nativeFallbackPresetId)
      ? coreEntry.nativeFallbackPresetId
      : undefined;
  const fallbackFromCustom = matchedCustomObj
    ? defaultMotionPresetForCustomClip(matchedCustomObj)
    : undefined;
  const rawBeatText = `${typeof raw.title === 'string' ? raw.title : ''} ${
    typeof raw.beatSummary === 'string' ? raw.beatSummary : ''
  }`;
  const isAerialStepOver = STEP_OVER_AERIAL_RE.test(rawBeatText) || coreMotionSlotId === 'hop_vault_low';
  const isStepOverBeat =
    coreMotionSlotId === 'step_over_obstacle' ||
    coreMotionSlotId === 'hop_vault_low' ||
    STEP_OVER_BEAT_RE.test(rawBeatText);
  let motionPresetId = STORY_MOTION_PRESETS.some((m) => m.id === motionIdRaw)
    ? motionIdRaw
    : fallbackFromCustom ?? fallbackFromCore ?? 'mot_idle';
  // Never allow AI to map "step over / climb over / cross over" to Sword/Action Strike (`mot_action`)
  // or a stationary stand/talk clip.
  if (
    isStepOverBeat &&
    (motionPresetId === 'mot_action' ||
      motionPresetId === 'mot_idle' ||
      motionPresetId === 'mot_talk')
  ) {
    motionPresetId = isAerialStepOver ? 'mot_jump' : 'mot_walk';
  }

  const expRaw = typeof raw.expressionId === 'string' ? raw.expressionId : 'neutral';
  const expressionId = STORY_EXPRESSION_PRESETS.some((e) => e.id === expRaw)
    ? expRaw
    : 'neutral';

  const framingRaw = typeof raw.cameraFraming === 'string' ? raw.cameraFraming : 'medium';
  const cameraFraming = VALID_FRAMINGS.has(framingRaw)
    ? (framingRaw as StoryStoryboardShot['cameraFraming'])
    : 'medium';

  const sideRaw = typeof raw.cameraSide === 'string' ? raw.cameraSide : 'front';
  const cameraSide = VALID_SIDES.has(sideRaw)
    ? (sideRaw as StoryStoryboardShot['cameraSide'])
    : 'front';

  const moveRaw = typeof raw.cameraMove === 'string' ? raw.cameraMove : undefined;
  const cameraFollow = Boolean(raw.cameraFollow) || moveRaw === 'follow';
  const cameraMove: NonNullable<StoryStoryboardShot['cameraMove']> =
    moveRaw && VALID_MOVES.has(moveRaw)
      ? (moveRaw as NonNullable<StoryStoryboardShot['cameraMove']>)
      : cameraFollow
      ? 'follow'
      : 'static';

  const travelRaw = typeof raw.travelMode === 'string' ? raw.travelMode : undefined;
  const travelMode: NonNullable<StoryStoryboardShot['travelMode']> | undefined =
    travelRaw && VALID_TRAVEL_MODES.has(travelRaw)
      ? (travelRaw as NonNullable<StoryStoryboardShot['travelMode']>)
      : undefined;

  const rawSteps = Number(raw.distanceSteps);
  const distanceSteps =
    Number.isFinite(rawSteps) && rawSteps > 0 ? clampNum(Math.round(rawSteps), 1, 40) : undefined;
  const rawMeters = Number(raw.distanceMeters);
  const distanceMeters =
    Number.isFinite(rawMeters) && rawMeters > 0 ? clampNum(rawMeters, 0.5, 25) : undefined;

  const propNameRaw = typeof raw.targetPropName === 'string' ? raw.targetPropName.trim() : '';
  const beatStr = typeof raw.beatSummary === 'string' ? raw.beatSummary : '';
  const matchedProp =
    (typeof raw.targetPropId === 'string'
      ? sceneState.items.find((i) => i.id === raw.targetPropId && i.kind === 'object')
      : undefined) ??
    (propNameRaw
      ? sceneState.items.find(
          (i) => i.kind === 'object' && i.name.toLowerCase() === propNameRaw.toLowerCase()
        )
      : undefined) ??
    findMentionedProp(beatStr, sceneState);

  const matchedCam =
    typeof raw.cameraId === 'string'
      ? sceneState.cameras.find((c) => c.id === raw.cameraId)
      : undefined;

  const beatFallbackCustom =
    !matchedCustomObj && customMotionLibrary
      ? findBestCustomPresetForBeat(beatStr, expressionId, motionPresetId, customMotionLibrary)
      : {};
  const customMotionPresetId =
    matchedCustomObj?.id ??
    (rawCustomId && !customMotionLibrary ? rawCustomId : beatFallbackCustom.baseCustomId);
  const overlayCustomPresetId =
    matchedOverlayCustomObj?.id ??
    (rawOverlayCustomId && !customMotionLibrary
      ? rawOverlayCustomId
      : beatFallbackCustom.overlayCustomId);

  const rawTurnDelta = Number(raw.turnDeltaDeg);
  const parsedBeatTurn = parseTurnDeltaDeg(rawBeatText);
  const turnDeltaDeg =
    Number.isFinite(rawTurnDelta) && Math.abs(rawTurnDelta) >= 15
      ? clampNum(Math.round(rawTurnDelta), -720, 720)
      : parsedBeatTurn;

  const hasExplicitWalkVerbInBeat =
    isStepOverBeat ||
    /\b(walk|walks|walking|walked|stroll|strolls|run|runs|running|sprint|jog|march|step(?:s|ped|ping)?[- ]?(?:over|across|forward|back))\b/i.test(
      rawBeatText
    );
  const isPureTurnShot =
    turnDeltaDeg !== undefined &&
    !hasExplicitWalkVerbInBeat &&
    !/\b(sit|sits|wave|waves|jump|jumps|dance|dances)\b/i.test(rawBeatText);
  if (isPureTurnShot && (motionPresetId === 'mot_walk' || motionPresetId === 'mot_run')) {
    motionPresetId = 'mot_idle';
  }

  const explicitlyBackwardWalk =
    /\b(walk(?:s|ing)?\s+backwards?|back\s+up|backs?\s+up|step(?:s|ping)?\s+back(?:wards?)?|retreats?)\b/i.test(
      rawBeatText
    );
  const walkDirection: 'forward' | 'backward' | undefined =
    raw.walkDirection === 'backward' && explicitlyBackwardWalk
      ? 'backward'
      : motionPresetId === 'mot_walk' || motionPresetId === 'mot_walk_brisk' || motionPresetId === 'mot_run'
      ? 'forward'
      : undefined;

  const effectiveCoreSlotId =
    isStepOverBeat
      ? isAerialStepOver
        ? 'hop_vault_low'
        : 'step_over_obstacle'
      : coreMotionSlotId === 'walk_backward' && !explicitlyBackwardWalk
      ? 'walk_casual'
      : coreMotionSlotId ??
        (isPureTurnShot && turnDeltaDeg !== undefined
          ? Math.abs(turnDeltaDeg) >= 135
            ? 'turn_180'
            : turnDeltaDeg < 0
            ? 'turn_90_right'
            : 'turn_90_left'
          : undefined);

  const explicitCameraGaze =
    /\b(to|toward|towards|at)\s+(?:the\s+)?(?:camera|us|lens|viewer)\b/i.test(rawBeatText);
  const effectiveTurnToLook =
    turnDeltaDeg !== undefined && !explicitCameraGaze ? false : Boolean(raw.turnToLook);

  const effectiveTravelMode: NonNullable<StoryStoryboardShot['travelMode']> | undefined =
    isPureTurnShot
      ? 'none'
      : (motionPresetId === 'mot_walk' ||
          motionPresetId === 'mot_walk_brisk' ||
          motionPresetId === 'mot_run' ||
          motionPresetId === 'mot_sprint') &&
        !matchedProp &&
        (!travelMode || travelMode === 'none')
      ? 'forward'
      : travelMode;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `shot_${uid()}`,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : `Shot ${idx + 1}`,
    beatSummary:
      typeof raw.beatSummary === 'string' && raw.beatSummary.trim()
        ? raw.beatSummary.trim()
        : `Beat ${idx + 1}`,
    durationSec: clampNum(
      isPureTurnShot && turnDeltaDeg !== undefined
        ? Math.max(Number(raw.durationSec) || 2.5, Number((0.65 + Math.abs(turnDeltaDeg) / 110).toFixed(1)))
        : Number(raw.durationSec) || 2.8,
      1.0,
      15
    ),
    characterId: matchedChar?.id ?? null,
    characterName: matchedChar?.name ?? (charNameRaw || 'Character'),
    targetPropId: matchedProp?.id ?? null,
    targetPropName: matchedProp?.name ?? null,
    propSide: (['onTop', 'front', 'behind', 'left', 'right'].includes(String(raw.propSide))
      ? raw.propSide
      : motionPresetId === 'mot_sit'
      ? 'onTop'
      : undefined) as StoryStoryboardShot['propSide'],
    propOffset: [0, 0, 0],
    motionPresetId,
    customMotionPresetId,
    coreMotionSlotId: effectiveCoreSlotId,
    overlayMotionSlotId,
    overlayCustomPresetId,
    walkStyle: typeof raw.walkStyle === 'string' ? raw.walkStyle : undefined,
    walkDirection,
    turnDeltaDeg,
    stepOverLeft: isStepOverBeat
      ? Math.max(0.85, clampNum(Number(raw.stepOverLeft) || 0, 0, 1))
      : undefined,
    stepOverRight: isStepOverBeat
      ? Math.max(0.85, clampNum(Number(raw.stepOverRight) || 0, 0, 1))
      : undefined,
    motionSpeed: clampNum(Number(raw.motionSpeed) || 1.0, 0.5, 1.8),
    expressionId,
    headTiltLRDeg: clampNum(Number(raw.headTiltLRDeg) || 0, -45, 45),
    headTiltFBDeg: clampNum(Number(raw.headTiltFBDeg) || 0, -45, 45),
    headTurnLRDeg: clampNum(Number(raw.headTurnLRDeg) || 0, -75, 75),
    dialogueText:
      typeof raw.dialogueText === 'string' && raw.dialogueText.trim()
        ? raw.dialogueText.trim()
        : undefined,
    cameraId: matchedCam?.id ?? null,
    cameraMode: cameraFollow ? 'autoFollow' : 'static',
    cameraFraming,
    cameraSide,
    cameraMove,
    cameraFollow,
    explicitCameraCut: raw.explicitCameraCut === true,
    travelMode: effectiveTravelMode,
    distanceSteps,
    distanceMeters,
    startInDistance: Boolean(raw.startInDistance),
    turnToLook: effectiveTurnToLook,
    lookAtTargetName:
      typeof raw.lookAtTargetName === 'string' && raw.lookAtTargetName.trim()
        ? raw.lookAtTargetName.trim()
        : null,
  };
}

export async function generateStoryboardFromScript(
  scriptText: string,
  sceneState: StorySceneState,
  options?: {
    coreMotionBindings?: Record<string, CoreMotionSlotBinding>;
    customMotionLibrary?: CustomMotionPreset[];
    selectedCharacterIds?: string[];
    selectedPropIds?: string[];
    actionOverrides?: Record<number, StoryScriptActionOverride>;
    stageSenseTargets?: StageSenseScannedTarget[];
  }
): Promise<{ shots: StoryStoryboardShot[]; usedAi: boolean; note?: string }> {
  const prefs = loadAiPreferences();
  const coreMotionBindings = options?.coreMotionBindings;
  const customMotionLibrary = options?.customMotionLibrary;
  const filteredSceneState: StorySceneState =
    options?.selectedCharacterIds || options?.selectedPropIds !== undefined
      ? {
          ...sceneState,
          items: sceneState.items.filter((item) => {
            if (item.kind === 'character' && options.selectedCharacterIds?.length) {
              return options.selectedCharacterIds.includes(item.id);
            }
            if (item.kind === 'object' && options.selectedPropIds !== undefined) {
              return options.selectedPropIds.includes(item.id);
            }
            return true;
          }),
        }
      : sceneState;
  const applyActionOverrides = (shots: StoryStoryboardShot[]): StoryStoryboardShot[] => {
    const ovMap = options?.actionOverrides;
    if (!ovMap || Object.keys(ovMap).length === 0) return shots;
    return shots.map((shot, idx) => {
      const ov = ovMap[idx];
      if (!ov) return shot;
      return {
        ...shot,
        ...(ov.motionPresetId ? { motionPresetId: ov.motionPresetId } : {}),
        ...(ov.coreMotionSlotId ? { coreMotionSlotId: ov.coreMotionSlotId } : {}),
        ...(ov.customMotionPresetId ? { customMotionPresetId: ov.customMotionPresetId } : {}),
      };
    });
  };
  const manifest = buildSceneManifestForAi(
    filteredSceneState,
    coreMotionBindings,
    customMotionLibrary,
    options?.stageSenseTargets
  );
  const systemPrompt = `You are a 3D Film Director & Storyboarder. Break the user's narrative/dialogue script into a clear, executable sequence of camera & acting shots grounded in the EXACT scene manifest.

Rules:
- Emit ONE sequential shot for EACH distinct action clause in order. When a script chains actions with "then", "and then", "after that", "next", "finally", commas, or explicit durations (e.g. "stand up for 3 seconds then sit down for 3 seconds then stand up for 3 seconds then wave for 3 seconds then sit down for 3 seconds"), ALWAYS output every single beat as its own separate shot—NEVER merge, skip, or collapse repeated actions!
- Honor exact stated durations (e.g. "for 3 seconds" -> durationSec: 3.0).
- Only set explicitCameraCut: true when the script explicitly specifies a camera cut, framing, angle, or camera move. If the script gives NO camera directions, keep explicitCameraCut: false, cameraFraming: "medium", cameraSide: "front", and cameraMove: "static".
- Respect exact camera directions from the script when given:
  - "establishing" / "very wide" -> cameraFraming: "establishing"
  - "wide" / "full shot" -> cameraFraming: "wide"
  - "medium" / "waist up" -> cameraFraming: "medium"
  - "head and shoulders" / "chest up" / "mcu" -> cameraFraming: "mcu"
  - "close up" -> cameraFraming: "closeup"
  - "extreme close up" / "tight close up" -> cameraFraming: "extremeCloseup"
  - "low angle" -> cameraFraming: "lowAngle"
- Set cameraMove: "follow" (and cameraFollow: true) when the script says follow, track, or stay with a moving character; "pushIn" / "pullOut" for dolly/zoom moves; else "static".
- If the script says "in the distance" on Shot 1, set startInDistance: true.
- For walks without a destination prop (e.g. "walk forward 10 steps" or "walk another 10 steps"), set motionPresetId: "mot_walk", travelMode: "forward" (or "towardCamera" / "awayFromCamera" ONLY when camera/us is mentioned), walkDirection: "forward" (NEVER "walk_backward" unless the script explicitly says "walk backward" or "back up"!), and distanceSteps (e.g. 10) with realistic durationSec (~0.45s per step, clamped 2.5..14).
- When turning in place by an angle or direction (e.g. "turn around", "turn around 180°", "turn left 90°", "turn right 90°", "turn around 270°", "spin 360°"): emit a shot with motionPresetId: "mot_idle", travelMode: "none", coreMotionSlotId: "turn_180" (or "turn_90_left" / "turn_90_right"), and turnDeltaDeg set to the EXACT signed rotation in degrees (positive = left/counter-clockwise, negative = right/clockwise; e.g. 180, 270, 90, -90, 360). After turning, the next "walk another 10 steps" shot uses travelMode: "forward" so the character walks forward in their new facing direction!
- When sitting down: if a sittable prop (log, bench, chair, stump, stool, crate) exists in SCENE PROPS or STAGE SENSE INTERACTIVE OBJECTS (tagged "sit on"), set motionPresetId: "mot_sit", targetPropName to that EXACT object name, and propSide: "onTop". If NO sittable prop exists, still set motionPresetId: "mot_sit" and coreMotionSlotId: "sit_on_ground". Preserve seated continuity until the character explicitly stands up or walks away.
- When picking up or throwing a small rock, stone, stick, or portable object listed in SCENE PROPS or STAGE SENSE INTERACTIVE OBJECTS (tagged "pick up"): emit a walk shot to targetPropName (propSide: "front") followed by a pickup/throw shot with targetPropName set to that exact object name so the compiler auto-promotes it with gravity physics and attaches/throws it cleanly.
- When climbing a boulder, ledge, or angled rock wall listed in STAGE SENSE INTERACTIVE OBJECTS (tagged "climb"): set targetPropName to that exact object name and use motionPresetId: "mot_jump" or coreMotionSlotId: "climb_ledge" / "step_over_obstacle".
- When standing up: set motionPresetId: "mot_idle" and coreMotionSlotId: "sit_to_stand" (if coming from a seated beat) or "idle_neutral_breathing".
- When stepping over, stepping up and over, climbing over, walking over, or crossing over a prop (e.g. "step over log", "walk to the log and step over it and keep walking"): ALWAYS set motionPresetId: "mot_walk" (or "mot_jump" only for an explicit jump/leap/hop/vault over), coreMotionSlotId: "step_over_obstacle" (or "hop_vault_low" for jump/hop/vault), stepOverLeft: 0.9, stepOverRight: 0.9, and targetPropName to that exact prop. NEVER use "mot_action" (that is a sword/attack lunge!) and NEVER stop standing in front of the prop if the beat crosses over it.
- ONLY set turnToLook: true when the script explicitly mentions "camera", "us", "lens", or "viewer" (e.g. "turns to camera", "waves to us"). Do NOT set turnToLook: true on a generic "wave" after an explicit degree turn like "turn around 270° and wave".
- Pick the best matching coreMotionSlotId from CORE MOTION LIBRARY for the main action. When IMPORTED CUSTOM & EXTRA CLIPS contains an expressive variant that fits the beat/mood (e.g. a Happy Walk, Sad Walk, Turn Left, Swagger, Defeat, etc.), set customMotionPresetId to that exact clip id (while keeping motionPresetId accurate for locomotion/sitting continuity). When combining travel or sitting with an upper-body hand/head gesture, put the gesture ID in overlayMotionSlotId or overlayCustomPresetId.
- Only set cameraId to one of EXISTING SCENE CAMERAS if the user already staged a matching camera angle; otherwise omit cameraId so the compiler builds an auto stage camera.

Return ONLY valid JSON:
{
  "shots": [
    {
      "title": "Shot 1 · Short Label",
      "beatSummary": "One-sentence description of what happens",
      "durationSec": 3.5,
      "characterName": "exact name from SCENE CAST",
      "targetPropName"?: "exact prop name from SCENE PROPS or null",
      "propSide"?: "onTop" | "front" | "behind" | "left" | "right",
      "motionPresetId": "mot_idle" | "mot_sit" | "mot_walk" | "mot_walk_brisk" | "mot_run" | "mot_sprint" | "mot_jump" | "mot_action" | "mot_wave" | "mot_talk" | "mot_dance",
      "customMotionPresetId"?: "exact clip id from IMPORTED CUSTOM & EXTRA CLIPS when a specific imported motion fits",
      "coreMotionSlotId"?: "exact id from CORE MOTION LIBRARY",
      "overlayMotionSlotId"?: "optional upper/add id from CORE MOTION LIBRARY",
      "overlayCustomPresetId"?: "optional upper-body clip id from IMPORTED CUSTOM & EXTRA CLIPS",
      "walkStyle"?: "casual" | "optimistic" | "happy" | "sad" | "babySteps" | "slow" | "strut" | "sneaky",
      "walkDirection"?: "forward" | "backward",
      "turnDeltaDeg"?: number (signed degrees for in-place turns: e.g. 90, -90, 180, 270, 360),
      "motionSpeed": 1.0,
      "expressionId": "neutral" | "happy" | "surprised" | "angry" | "sad" | "confused" | "smirk" | "excited",
      "headTiltLRDeg"?: number (-30..30),
      "headTiltFBDeg"?: number (-25..25),
      "headTurnLRDeg"?: number (-50..50),
      "dialogueText"?: string,
      "cameraId"?: "existing camera id or omit",
      "cameraFraming": "establishing" | "wide" | "medium" | "mcu" | "closeup" | "extremeCloseup" | "lowAngle",
      "cameraSide": "front" | "threeQuarter" | "side" | "behind",
      "cameraMove": "static" | "follow" | "pushIn" | "pullOut",
      "cameraFollow": boolean,
      "explicitCameraCut": boolean,
      "travelMode"?: "none" | "towardCamera" | "awayFromCamera" | "forward",
      "distanceSteps"?: number,
      "startInDistance"?: boolean,
      "turnToLook"?: boolean,
      "lookAtTargetName"?: "camera" | string | null
    }
  ]
}`;

  const userPrompt = `${manifest}

SCRIPT:
${scriptText}`;

  try {
    const aiRes = await runContextualAiGeneration({
      prefs: { ...prefs, temperature: 0.25 },
      systemPrompt,
      userPrompt,
    });
    const parsed = aiRes.data;
    const rawShots = parsed && Array.isArray(parsed.shots) ? parsed.shots : null;
    if (!rawShots || rawShots.length === 0) {
      const fallbackShots = applyActionOverrides(
        buildHeuristicStoryboard(
          scriptText,
          filteredSceneState,
          coreMotionBindings,
          customMotionLibrary
        )
      );
      return {
        shots: fallbackShots,
        usedAi: false,
        note: buildStoryboardValidationNote(
          scriptText,
          fallbackShots,
          `Local Draft (AI returned no shots)`
        ),
      };
    }
    const directedShots = applyActionOverrides(
      applyStoryboardContinuity(
        rawShots
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, idx) => sanitizeShotFromAi(s, idx, filteredSceneState, customMotionLibrary)),
        filteredSceneState
      )
    );
    return {
      shots: directedShots,
      usedAi: true,
      note: buildStoryboardValidationNote(
        scriptText,
        directedShots,
        `AI Directed (${aiRes.modelUsed})`
      ),
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.message.trim()
        ? err.message.trim().slice(0, 140)
        : 'could not reach AI service';
    const fallbackShots = applyActionOverrides(
      buildHeuristicStoryboard(
        scriptText,
        filteredSceneState,
        coreMotionBindings,
        customMotionLibrary
      )
    );
    return {
      shots: fallbackShots,
      usedAi: false,
      note: buildStoryboardValidationNote(
        scriptText,
        fallbackShots,
        `Local Draft (${reason})`
      ),
    };
  }
}

export async function refineStoryboardShot(
  shot: StoryStoryboardShot,
  instruction: string,
  sceneState: StorySceneState,
  allShots?: StoryStoryboardShot[],
  options?: {
    coreMotionBindings?: Record<string, CoreMotionSlotBinding>;
    customMotionLibrary?: CustomMotionPreset[];
  }
): Promise<StoryStoryboardShot> {
  const prefs = loadAiPreferences();
  const manifest = buildSceneManifestForAi(
    sceneState,
    options?.coreMotionBindings,
    options?.customMotionLibrary
  );

  let contextSnippet = '';
  if (allShots && allShots.length > 1) {
    const idx = allShots.findIndex((s) => s.id === shot.id);
    if (idx >= 0) {
      const prev = idx > 0 ? allShots[idx - 1] : null;
      const next = idx < allShots.length - 1 ? allShots[idx + 1] : null;
      contextSnippet = [
        prev
          ? `PREVIOUS SHOT: "${prev.title}" (${prev.motionPresetId}, ${prev.cameraFraming}/${prev.cameraSide}, prop=${prev.targetPropName ?? 'none'})`
          : 'PREVIOUS SHOT: none',
        next
          ? `NEXT SHOT: "${next.title}" (${next.motionPresetId}, ${next.cameraFraming}/${next.cameraSide}, prop=${next.targetPropName ?? 'none'})`
          : 'NEXT SHOT: none',
      ].join('\n');
    }
  }

  const systemPrompt = `You refine a single 3D Storyboard Shot JSON based on the director's note and scene context. Keep continuity with neighboring shots. Return ONLY valid JSON for the updated shot object using valid motionPresetId, optional customMotionPresetId/overlayCustomPresetId from IMPORTED CUSTOM & EXTRA CLIPS, optional coreMotionSlotId/overlayMotionSlotId from CORE MOTION LIBRARY, expressionId, cameraFraming ("establishing"|"wide"|"medium"|"mcu"|"closeup"|"extremeCloseup"|"lowAngle"), cameraSide ("front"|"threeQuarter"|"side"|"behind"), and cameraMove ("static"|"follow"|"pushIn"|"pullOut").`;
  const userPrompt = `${manifest}
${contextSnippet ? `\n${contextSnippet}` : ''}

CURRENT SHOT:
${JSON.stringify(shot, null, 2)}

DIRECTOR NOTE:
${instruction}`;

  try {
    const aiRes = await runContextualAiGeneration({
      prefs: { ...prefs, temperature: 0.25 },
      systemPrompt,
      userPrompt,
    });
    const parsed = aiRes.data;
    if (parsed) {
      return {
        ...sanitizeShotFromAi(parsed, 0, sceneState, options?.customMotionLibrary),
        id: shot.id,
        thumbnailUrl: shot.thumbnailUrl,
        actions: shot.actions,
        shotKeys: shot.shotKeys,
      };
    }
  } catch {
    // fall through to local refinement
  }

  const inferred = inferMotionAndEmotionFromBeat(`${shot.beatSummary} ${instruction}`);
  const nextMotionPresetId =
    inferred.motionPresetId !== 'mot_idle' ? inferred.motionPresetId : shot.motionPresetId;
  const nextOverlay =
    inferOverlaySlotFromBeat(instruction, nextMotionPresetId) ?? shot.overlayMotionSlotId;
  const nextCore = matchCoreMotionSlot(
    instruction,
    inferred.expressionId,
    options?.coreMotionBindings,
    options?.customMotionLibrary
  );
  const nextCustom = findBestCustomPresetForBeat(
    `${shot.beatSummary} ${instruction}`,
    inferred.expressionId,
    nextMotionPresetId,
    options?.customMotionLibrary
  );
  return {
    ...shot,
    motionPresetId: nextMotionPresetId,
    customMotionPresetId: nextCustom.baseCustomId ?? shot.customMotionPresetId,
    coreMotionSlotId:
      nextCore.id !== 'idle_neutral_breathing' && nextCore.maskCompatibility === 'full_body'
        ? nextCore.id
        : shot.coreMotionSlotId,
    overlayMotionSlotId: nextOverlay,
    overlayCustomPresetId: nextCustom.overlayCustomId ?? shot.overlayCustomPresetId,
    expressionId:
      inferred.expressionId !== 'neutral' ? inferred.expressionId : shot.expressionId,
    cameraFraming: inferred.explicitCameraCut ? inferred.cameraFraming : shot.cameraFraming,
    cameraSide: inferred.explicitCameraCut ? inferred.cameraSide : shot.cameraSide,
    cameraMove:
      inferred.cameraMove !== 'static' ? inferred.cameraMove : shot.cameraMove ?? 'static',
    cameraFollow: inferred.cameraFollow ? true : shot.cameraFollow,
    cameraMode: inferred.cameraFollow ? 'autoFollow' : shot.cameraMode,
    explicitCameraCut: inferred.explicitCameraCut || shot.explicitCameraCut,
    turnToLook: inferred.turnToLook || shot.turnToLook,
    distanceSteps: inferred.distanceSteps ?? shot.distanceSteps,
  };
}

export function compileStoryboardToScene(
  shots: StoryStoryboardShot[],
  sceneState: StorySceneState,
  options?: StoryboardCompileOptions
): { nextScene: StorySceneState; summary: string } {
  return compileStoryboardStateMachine(shots, sceneState, options);
}

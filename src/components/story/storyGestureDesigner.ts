import * as THREE from 'three';
import type {
  BonePoseAngles,
  CustomMotionPreset,
  HandPoseState,
  KeyframeHandPoses,
  StoryAnimLayerMask,
  StoryHandPose,
} from '../../types/maker';
import { clampNum } from './storyHelpers';
import { sampleMotionPresetToPose } from '../../three/animation/proceduralRigAnimator';

export type StoryGestureCategory = 'express' | 'react' | 'social' | 'think';

export type BuiltInStoryGestureId =
  // Express
  | 'arguing'
  | 'victoryFist'
  | 'clapping'
  | 'defeatFist'
  | 'threateningFist'
  | 'armsCrossed'
  | 'handOnHeart'
  // React
  | 'fearCoverEyes'
  | 'disgustCoverMouth'
  | 'yawnCoverMouth'
  | 'waftSmell'
  | 'laughCoverMouth'
  | 'bellyFull'
  | 'facepalm'
  // Social
  | 'stopPalm'
  | 'thumbsUp'
  | 'thumbsDown'
  | 'pointAt'
  | 'twoFingerPoint'
  | 'raiseHandHigh'
  | 'waveHelp'
  | 'shooAway'
  | 'beckonCome'
  | 'salute'
  // Think
  | 'scratchHead'
  | 'strokeChin'
  | 'discoveryFinger'
  | 'chinOnPressedHands'
  | 'ponderSupportElbow'
  | 'shrugIDK';

export type StoryGestureId = BuiltInStoryGestureId | (string & {});

export interface GesturePoseSculptDelta {
  /** Right shoulder/clavicle tilt forward/back delta (deg) */
  rightShoulderRx?: number;
  /** Right shoulder/clavicle roll forward/back delta (deg) */
  rightShoulderRy?: number;
  /** Right shoulder/clavicle shrug up/down delta (deg, negative = shrug up) */
  rightShoulderRz?: number;
  /** Right upper arm forward/up lift delta (deg, negative = lift forward/up) */
  rightUpperArmRx?: number;
  /** Right upper arm twist delta (deg) */
  rightUpperArmRy?: number;
  /** Right upper arm out/in spread delta (deg) */
  rightUpperArmRz?: number;
  /** Right lower arm elbow bend delta (deg, negative = bend elbow) */
  rightLowerArmRx?: number;
  /** Right lower arm forearm twist delta (deg) */
  rightLowerArmRy?: number;
  /** Right lower arm forearm flare / side swing delta (deg, negative = flare out) */
  rightLowerArmRz?: number;
  /** Right wrist bend forward/back delta (deg) */
  rightHandRx?: number;
  /** Right wrist axial twist delta (deg) */
  rightHandRy?: number;
  /** Right wrist side tilt / wave delta (deg) */
  rightHandRz?: number;
  /** Left shoulder/clavicle tilt forward/back delta (deg) */
  leftShoulderRx?: number;
  /** Left shoulder/clavicle roll forward/back delta (deg) */
  leftShoulderRy?: number;
  /** Left shoulder/clavicle shrug up/down delta (deg, positive = shrug up) */
  leftShoulderRz?: number;
  /** Left upper arm forward/up lift delta (deg, negative = lift forward/up) */
  leftUpperArmRx?: number;
  /** Left upper arm twist delta (deg) */
  leftUpperArmRy?: number;
  /** Left upper arm out/in spread delta (deg) */
  leftUpperArmRz?: number;
  /** Left lower arm elbow bend delta (deg, negative = bend elbow) */
  leftLowerArmRx?: number;
  /** Left lower arm forearm twist delta (deg) */
  leftLowerArmRy?: number;
  /** Left lower arm forearm flare / side swing delta (deg, positive = flare out) */
  leftLowerArmRz?: number;
  /** Left wrist bend forward/back delta (deg) */
  leftHandRx?: number;
  /** Left wrist axial twist delta (deg) */
  leftHandRy?: number;
  /** Left wrist side tilt / wave delta (deg) */
  leftHandRz?: number;
  /** Head nod pitch delta (deg) */
  headRx?: number;
  /** Head turn yaw delta (deg) */
  headRy?: number;
  /** Head side tilt roll delta (deg) */
  headRz?: number;
  /** Torso forward lean delta (deg) */
  torsoLean?: number;
  /** Torso twist yaw delta (deg) */
  torsoTwist?: number;
}

export const GESTURE_SCULPT_KEYS: (keyof GesturePoseSculptDelta)[] = [
  'rightShoulderRx',
  'rightShoulderRy',
  'rightShoulderRz',
  'rightUpperArmRx',
  'rightUpperArmRy',
  'rightUpperArmRz',
  'rightLowerArmRx',
  'rightLowerArmRy',
  'rightLowerArmRz',
  'rightHandRx',
  'rightHandRy',
  'rightHandRz',
  'leftShoulderRx',
  'leftShoulderRy',
  'leftShoulderRz',
  'leftUpperArmRx',
  'leftUpperArmRy',
  'leftUpperArmRz',
  'leftLowerArmRx',
  'leftLowerArmRy',
  'leftLowerArmRz',
  'leftHandRx',
  'leftHandRy',
  'leftHandRz',
  'headRx',
  'headRy',
  'headRz',
  'torsoLean',
  'torsoTwist',
];

export interface GestureDesignerKeyframe {
  id: string;
  /** Normalized mini-timeline position (0..1) */
  time: number;
  delta: GesturePoseSculptDelta;
}

export interface StoryGestureDesignerParams {
  gestureId: StoryGestureId;
  /** Duration of the gesture clip in seconds (0.4..12.0) */
  durationSec: number;
  /** Expressive amplitude scale (0.4..1.6, default 1.0) */
  intensity: number;
  /** Optional hand pose overrides (left/right fingers, thumb, wrist bend/rotate) */
  handPoses?: {
    left?: StoryHandPose;
    right?: StoryHandPose;
  };
  /** When true, handPoses explicitly override any finger animation baked inside an uploaded Mixamo clip */
  handPosesEdited?: boolean;
  /** User-authored pose sculpt keyframes along the gesture mini-timeline */
  customKeys?: GestureDesignerKeyframe[];
  /** Optional uploaded Mixamo / FBX / GLB motion clip replacing the built-in procedural base */
  uploadedMotion?: CustomMotionPreset;
  /** Original filename of the uploaded Mixamo motion clip (for UI badge) */
  uploadedFileName?: string;
  /** Optional saved default playback loop setting */
  defaultLoop?: boolean;
  /** Optional saved default L<->R mirror setting */
  defaultMirror?: boolean;
  /** Optional saved default body mask setting */
  defaultBodyMask?: StoryAnimLayerMask;
  /** Optional normalized trim start [0..0.92] on uploaded clips (default 0) */
  trimStart?: number;
  /** Optional normalized trim end [0.08..1] on uploaded clips (default 1) */
  trimEnd?: number;
}

export interface StoryGesturePresetDef {
  id: StoryGestureId;
  label: string;
  category: StoryGestureCategory;
  summary: string;
  defaultDurationSec: number;
  defaultLoop: boolean;
  defaultBodyMask: StoryAnimLayerMask;
  defaultHands: {
    left: StoryHandPose;
    right: StoryHandPose;
  };
  /** True for user-created custom gestures added via "+ New Gesture" */
  isCustom?: boolean;
  /** Base uploaded Mixamo clip stored with a custom gesture */
  uploadedMotion?: CustomMotionPreset;
  /** Original filename of the base uploaded Mixamo clip */
  uploadedFileName?: string;
}

export const STORY_GESTURE_CATEGORIES: {
  id: StoryGestureCategory;
  label: string;
  hint: string;
}[] = [
  { id: 'express', label: 'Express', hint: 'Arguing, victory, clapping, defeat, arms crossed' },
  { id: 'react', label: 'React', hint: 'Fear, disgust, yawn, laugh, bad smell, belly full' },
  { id: 'social', label: 'Social', hint: 'Stop, thumbs up/down, point, wave, raise hand, shoo' },
  { id: 'think', label: 'Think', hint: 'Scratch head, stroke chin, discovery, shrug, ponder' },
];

// Reusable hand pose templates
const HAND_RELAXED: StoryHandPose = {
  preset: 'relaxed',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.22,
  thumbBend: 0.24,
  indexBend: 0.22,
  middleBend: 0.22,
  ringBend: 0.22,
  pinkyBend: 0.22,
  splay: 0,
};

const HAND_OPEN: StoryHandPose = {
  preset: 'open',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0,
  thumbBend: 0.05,
  indexBend: 0,
  middleBend: 0,
  ringBend: 0,
  pinkyBend: 0,
  splay: 0.16,
};

const HAND_FLAT_PRESSED: StoryHandPose = {
  preset: 'open',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.04,
  thumbBend: 0.12,
  indexBend: 0.04,
  middleBend: 0.04,
  ringBend: 0.04,
  pinkyBend: 0.04,
  splay: -0.18,
};

const HAND_CUPPED: StoryHandPose = {
  preset: 'relaxed',
  wristBendDeg: 8,
  wristRotateDeg: 0,
  fingerBend: 0.34,
  thumbBend: 0.28,
  indexBend: 0.32,
  middleBend: 0.34,
  ringBend: 0.36,
  pinkyBend: 0.38,
  splay: -0.1,
};

const HAND_FIST: StoryHandPose = {
  preset: 'fist',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 1,
  thumbBend: 1,
  indexBend: 1,
  middleBend: 1,
  ringBend: 1,
  pinkyBend: 1,
  splay: -0.1,
};

const HAND_THUMBS_UP: StoryHandPose = {
  preset: 'thumbsUp',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 1,
  thumbBend: 0,
  indexBend: 1,
  middleBend: 1,
  ringBend: 1,
  pinkyBend: 1,
  splay: 0,
};

const HAND_POINT: StoryHandPose = {
  preset: 'point',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.95,
  thumbBend: 0.72,
  indexBend: 0,
  middleBend: 0.98,
  ringBend: 0.98,
  pinkyBend: 0.98,
  splay: 0,
};

const HAND_TWO_FINGER_POINT: StoryHandPose = {
  preset: 'point',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.95,
  thumbBend: 0.75,
  indexBend: 0,
  middleBend: 0,
  ringBend: 0.98,
  pinkyBend: 0.98,
  splay: 0.05,
};

const HAND_CHIN_PINCH: StoryHandPose = {
  preset: 'grip',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.58,
  thumbBend: 0.32,
  indexBend: 0.42,
  middleBend: 0.68,
  ringBend: 0.82,
  pinkyBend: 0.88,
  splay: -0.05,
};

const HAND_SCRATCH: StoryHandPose = {
  preset: 'grip',
  wristBendDeg: 14,
  wristRotateDeg: 0,
  fingerBend: 0.52,
  thumbBend: 0.35,
  indexBend: 0.46,
  middleBend: 0.52,
  ringBend: 0.58,
  pinkyBend: 0.62,
  splay: 0.14,
};

const HAND_STOP: StoryHandPose = {
  preset: 'open',
  wristBendDeg: -52,
  wristRotateDeg: 0,
  fingerBend: 0,
  thumbBend: 0.05,
  indexBend: 0,
  middleBend: 0,
  ringBend: 0,
  pinkyBend: 0,
  splay: 0.18,
};

export const STORY_GESTURE_PRESETS: StoryGesturePresetDef[] = [
  // ── EXPRESS ────────────────────────────────────────────────────────────────
  {
    id: 'arguing',
    label: 'Arguing',
    category: 'express',
    summary: 'Emphatic two-hand debate chops & animated leans',
    defaultDurationSec: 2.0,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN, fingerBend: 0.18 }, right: { ...HAND_POINT } },
  },
  {
    id: 'victoryFist',
    label: 'Celebratory Fist in Air',
    category: 'express',
    summary: 'Triumphant fist pump thrust straight overhead',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_FIST }, right: { ...HAND_FIST } },
  },
  {
    id: 'clapping',
    label: 'Hands Clapping',
    category: 'express',
    summary: 'Rhythmic applause in front of the chest',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'defeatFist',
    label: 'Defeat Fist ("Darn!")',
    category: 'express',
    summary: 'Frustrated fist swing downward with slumped shoulders',
    defaultDurationSec: 1.4,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FIST } },
  },
  {
    id: 'threateningFist',
    label: 'Threatening Fist Shake',
    category: 'express',
    summary: 'Raised clenched fist shaking warningly forward',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_FIST }, right: { ...HAND_FIST } },
  },
  {
    id: 'armsCrossed',
    label: 'Arms Crossed',
    category: 'express',
    summary: 'Defiant or skeptical folded arms across the chest',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_CUPPED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'handOnHeart',
    label: 'Hand on Heart',
    category: 'express',
    summary: 'Sincere open palm placed over the chest with gentle nod',
    defaultDurationSec: 1.7,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },

  // ── REACT ──────────────────────────────────────────────────────────────────
  {
    id: 'fearCoverEyes',
    label: 'Cover Eyes in Fear',
    category: 'react',
    summary: 'Both hands fly up to shield eyes while recoiling back',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN, splay: 0.22 }, right: { ...HAND_OPEN, splay: 0.22 } },
  },
  {
    id: 'disgustCoverMouth',
    label: 'Cover Mouth (Disgust)',
    category: 'react',
    summary: 'Hand snaps over mouth while pulling head away in revulsion',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'yawnCoverMouth',
    label: 'Yawn (Cover Mouth)',
    category: 'react',
    summary: 'Sleepy hand lifted politely over mouth with gentle stretch',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'waftSmell',
    label: 'Waft Away Bad Smell',
    category: 'react',
    summary: 'Waving hand briskly in front of nose while leaning back',
    defaultDurationSec: 1.7,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_OPEN, splay: 0.12 } },
  },
  {
    id: 'laughCoverMouth',
    label: 'Laugh (Hand Over Mouth)',
    category: 'react',
    summary: 'Chuckling shoulders with hand playfully covering mouth',
    defaultDurationSec: 1.8,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'bellyFull',
    label: 'Both Hands on Belly ("Full")',
    category: 'react',
    summary: 'Content lean back while gently patting & rubbing full belly',
    defaultDurationSec: 2.0,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'facepalm',
    label: 'Facepalm',
    category: 'react',
    summary: 'Slow exasperated palm slap to the forehead & head shake',
    defaultDurationSec: 1.9,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },

  // ── SOCIAL ─────────────────────────────────────────────────────────────────
  {
    id: 'stopPalm',
    label: 'Stop (Palm Out Front)',
    category: 'social',
    summary: 'Firm outstretched arm with open palm facing forward',
    defaultDurationSec: 1.4,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_STOP } },
  },
  {
    id: 'thumbsUp',
    label: 'Thumbs Up',
    category: 'social',
    summary: 'Confident forward thumbs-up approval with warm nod',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_THUMBS_UP } },
  },
  {
    id: 'thumbsDown',
    label: 'Thumbs Down',
    category: 'social',
    summary: 'Forearm rotated downward into a clear thumbs-down disapproval',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: {
      left: { ...HAND_RELAXED },
      right: { ...HAND_THUMBS_UP, wristRotateDeg: 115 },
    },
  },
  {
    id: 'pointAt',
    label: 'Point at Someone',
    category: 'social',
    summary: 'Direct accusing or directional index-finger point forward',
    defaultDurationSec: 1.4,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_POINT } },
  },
  {
    id: 'twoFingerPoint',
    label: 'Two-Finger Point',
    category: 'social',
    summary: 'Polite cast-member / stage two-finger directional point',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_TWO_FINGER_POINT } },
  },
  {
    id: 'raiseHandHigh',
    label: 'Raise Hand High',
    category: 'social',
    summary: 'Arm lifted tall overhead to catch attention across the room',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_OPEN } },
  },
  {
    id: 'waveHelp',
    label: 'Wave for Help / Attention',
    category: 'social',
    summary: 'Urgent high two-hand overhead wave to flag someone down',
    defaultDurationSec: 1.8,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN, splay: 0.2 }, right: { ...HAND_OPEN, splay: 0.2 } },
  },
  {
    id: 'shooAway',
    label: 'Shoo Away Sweep',
    category: 'social',
    summary: 'Brisk double-hand sweeping flick ("shoo, go away!")',
    defaultDurationSec: 1.5,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN }, right: { ...HAND_OPEN } },
  },
  {
    id: 'beckonCome',
    label: 'Beckon ("Come Here")',
    category: 'social',
    summary: 'Inviting palm-in curling wave pulling someone closer',
    defaultDurationSec: 1.5,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'salute',
    label: 'Salute',
    category: 'social',
    summary: 'Crisp flat-hand salute snapped to the brow',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },

  // ── THINK ──────────────────────────────────────────────────────────────────
  {
    id: 'scratchHead',
    label: 'Scratch Head (Confused)',
    category: 'think',
    summary: 'Puzzled head tilt while fingers scratch the side of the head',
    defaultDurationSec: 2.0,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_SCRATCH } },
  },
  {
    id: 'strokeChin',
    label: 'Stroke Chin (Thought)',
    category: 'think',
    summary: 'Contemplative thumb-and-index chin stroke with slow nod',
    defaultDurationSec: 2.1,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CHIN_PINCH } },
  },
  {
    id: 'discoveryFinger',
    label: 'Finger in Air ("Aha!")',
    category: 'think',
    summary: 'Sudden eureka moment — index finger pops upward with bright head lift',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_POINT } },
  },
  {
    id: 'chinOnPressedHands',
    label: 'Chin on Pressed Hands',
    category: 'think',
    summary: 'Steepled hands pressed together beneath chin in deep thought',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'ponderSupportElbow',
    label: 'Chin on Hand + Elbow Support',
    category: 'think',
    summary: 'Classic thinker — one hand cradling chin, opposite arm propping elbow',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_CUPPED }, right: { ...HAND_CHIN_PINCH } },
  },
  {
    id: 'shrugIDK',
    label: 'Outstretched Shrug ("I Don\'t Know")',
    category: 'think',
    summary: 'Shoulders hike while both palms open wide to the sides',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    defaultHands: { left: { ...HAND_OPEN, splay: 0.22 }, right: { ...HAND_OPEN, splay: 0.22 } },
  },
];

const BUILT_IN_GESTURE_ID_SET = new Set<string>(STORY_GESTURE_PRESETS.map((p) => p.id));

export function isBuiltInGestureId(id: StoryGestureId): id is BuiltInStoryGestureId {
  return BUILT_IN_GESTURE_ID_SET.has(id);
}

export function getGesturePresetById(
  id: StoryGestureId,
  customPresets?: StoryGesturePresetDef[]
): StoryGesturePresetDef {
  if (customPresets && customPresets.length > 0) {
    const customMatch = customPresets.find((p) => p.id === id);
    if (customMatch) return customMatch;
  }
  return STORY_GESTURE_PRESETS.find((p) => p.id === id) ?? STORY_GESTURE_PRESETS[0];
}

export function createCustomGesturePreset(opts: {
  id?: string;
  label: string;
  category: StoryGestureCategory;
  summary?: string;
  uploadedMotion?: CustomMotionPreset;
  uploadedFileName?: string;
  loop?: boolean;
  bodyMask?: StoryAnimLayerMask;
}): StoryGesturePresetDef {
  const cleanLabel = opts.label.trim() || 'Custom Gesture';
  const duration = opts.uploadedMotion
    ? clampNum(Number(opts.uploadedMotion.duration) || 2.0, 0.4, 12)
    : 1.8;
  const slug = cleanLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  const id =
    opts.id ??
    `custom_gesture_${slug || 'clip'}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;

  return {
    id,
    label: cleanLabel,
    category: opts.category,
    summary:
      opts.summary?.trim() ||
      (opts.uploadedFileName
        ? `Custom Mixamo gesture imported from ${opts.uploadedFileName}`
        : 'Custom gesture ready for Mixamo upload or pose sculpting'),
    defaultDurationSec: Math.round(duration * 20) / 20,
    defaultLoop: opts.loop ?? Boolean(opts.uploadedMotion?.loop),
    defaultBodyMask: opts.bodyMask ?? opts.uploadedMotion?.defaultBodyMask ?? 'upperBody',
    defaultHands: {
      left: { ...HAND_RELAXED },
      right: { ...HAND_RELAXED },
    },
    isCustom: true,
    uploadedMotion: opts.uploadedMotion,
    uploadedFileName: opts.uploadedFileName,
  };
}

export function createDefaultGestureParams(
  id: StoryGestureId,
  customPresets?: StoryGesturePresetDef[]
): StoryGestureDesignerParams {
  const def = getGesturePresetById(id, customPresets);
  return {
    gestureId: def.id,
    durationSec: def.defaultDurationSec,
    intensity: 1,
    handPoses: {
      left: { ...def.defaultHands.left },
      right: { ...def.defaultHands.right },
    },
    handPosesEdited: false,
    customKeys: [],
    uploadedMotion: def.uploadedMotion,
    uploadedFileName: def.uploadedFileName,
    defaultLoop: def.defaultLoop,
    defaultMirror: false,
    defaultBodyMask: def.defaultBodyMask,
    trimStart: 0,
    trimEnd: 1,
  };
}

export const MIN_GESTURE_TRIM_SPAN = 0.08;

export function resolveGestureTrimRange(params: {
  trimStart?: number;
  trimEnd?: number;
  uploadedMotion?: CustomMotionPreset;
}): { start: number; end: number; span: number; isTrimmed: boolean } {
  if (!params.uploadedMotion) {
    return { start: 0, end: 1, span: 1, isTrimmed: false };
  }
  const rawStart = Number.isFinite(params.trimStart) ? (params.trimStart as number) : 0;
  const rawEnd = Number.isFinite(params.trimEnd) ? (params.trimEnd as number) : 1;
  const start = clampNum(rawStart, 0, 1 - MIN_GESTURE_TRIM_SPAN);
  const end = clampNum(rawEnd, start + MIN_GESTURE_TRIM_SPAN, 1);
  const span = Math.max(MIN_GESTURE_TRIM_SPAN, end - start);
  const isTrimmed = start > 0.002 || end < 0.998;
  return { start, end, span, isTrimmed };
}

export function getEffectiveGestureDurationSec(params: {
  durationSec: number;
  trimStart?: number;
  trimEnd?: number;
  uploadedMotion?: CustomMotionPreset;
}): number {
  const { span } = resolveGestureTrimRange(params);
  return clampNum(params.durationSec * span, 0.25, 12);
}

// Smooth math helpers
function smoothstep(x: number): number {
  const t = clampNum(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function easeEnvelope(u: number, rampIn = 0.18, rampOut = 0.22): number {
  const t = clampNum(u, 0, 1);
  const inW = rampIn > 0.001 ? smoothstep(t / rampIn) : 1;
  const outW = rampOut > 0.001 ? smoothstep((1 - t) / rampOut) : 1;
  return inW * outW;
}

function b(rx: number, ry: number, rz: number): BonePoseAngles {
  return [rx, ry, rz];
}

function addBone(
  bones: Record<string, BonePoseAngles>,
  name: string,
  dx: number,
  dy: number,
  dz: number
) {
  const cur = bones[name] ?? [0, 0, 0];
  bones[name] = [cur[0] + dx, cur[1] + dy, cur[2] + dz];
}

export function isGestureSculptNonZero(delta: GesturePoseSculptDelta | null | undefined): boolean {
  if (!delta) return false;
  for (const k of GESTURE_SCULPT_KEYS) {
    if (Math.abs(delta[k] ?? 0) > 0.05) return true;
  }
  return false;
}

export function evaluateGestureSculptDelta(
  keys: GestureDesignerKeyframe[] | undefined,
  u: number
): GesturePoseSculptDelta {
  if (!keys || keys.length === 0) return {};
  const sorted = [...keys].sort((a, bK) => a.time - bK.time);
  const t = clampNum(u, 0, 1);
  if (sorted.length === 1) return { ...sorted[0].delta };
  if (t <= sorted[0].time) return { ...sorted[0].delta };
  const last = sorted[sorted.length - 1];
  if (t >= last.time) return { ...last.delta };

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (t >= k0.time && t <= k1.time) {
      const span = Math.max(1e-4, k1.time - k0.time);
      const alpha = smoothstep((t - k0.time) / span);
      const out: GesturePoseSculptDelta = {};
      for (const key of GESTURE_SCULPT_KEYS) {
        const v0 = k0.delta[key] ?? 0;
        const v1 = k1.delta[key] ?? 0;
        const v = v0 + (v1 - v0) * alpha;
        if (Math.abs(v) > 0.001) out[key] = v;
      }
      return out;
    }
  }
  return {};
}

function toHandPoseState(pose: StoryHandPose | undefined): HandPoseState | undefined {
  if (!pose) return undefined;
  return {
    fingerBend: pose.fingerBend,
    thumbBend: pose.thumbBend,
    indexBend: pose.indexBend,
    middleBend: pose.middleBend,
    ringBend: pose.ringBend,
    pinkyBend: pose.pinkyBend,
    splay: pose.splay,
    preset: pose.preset,
  };
}

function mirrorBonesLR(bones: Record<string, BonePoseAngles>): Record<string, BonePoseAngles> {
  const out: Record<string, BonePoseAngles> = {};
  const swapPairs: [string, string][] = [
    ['leftShoulder', 'rightShoulder'],
    ['leftUpperArm', 'rightUpperArm'],
    ['leftLowerArm', 'rightLowerArm'],
    ['leftHand', 'rightHand'],
    ['leftUpperLeg', 'rightUpperLeg'],
    ['leftLowerLeg', 'rightLowerLeg'],
    ['leftFoot', 'rightFoot'],
  ];
  const swapped = new Set<string>();
  for (const [l, r] of swapPairs) {
    swapped.add(l);
    swapped.add(r);
    const lb = bones[l];
    const rb = bones[r];
    if (rb) out[l] = [rb[0], -rb[1], -rb[2]];
    if (lb) out[r] = [lb[0], -lb[1], -lb[2]];
  }
  for (const [k, v] of Object.entries(bones)) {
    if (swapped.has(k)) continue;
    out[k] = [v[0], -v[1], -v[2]];
  }
  return out;
}

export interface EvaluatedGestureFrame {
  bones: Record<string, BonePoseAngles>;
  hipsOffsetY: number;
  handPoses: KeyframeHandPoses;
  phaseLabel: string;
}

/**
 * Evaluates a procedural acting gesture at normalized time u (0..1) using the
 * exact character-space Euler bone convention shared by Action Designer and
 * ProceduralRigAnimator:
 * - UpperArm rx < 0 lifts arm forward & overhead; LowerArm rx < 0 bends elbow.
 * - LeftUpperArm rz > 0 spreads outward, rz < 0 brings across chest.
 * - RightUpperArm rz < 0 spreads outward, rz > 0 brings across chest.
 */
export function evaluateGestureDesignerFrame(opts: {
  params: StoryGestureDesignerParams;
  u: number;
  mirror?: boolean;
  draftSculptDelta?: GesturePoseSculptDelta | null;
  customPresets?: StoryGesturePresetDef[];
}): EvaluatedGestureFrame {
  const { params, mirror = false, draftSculptDelta, customPresets } = opts;
  const def = getGesturePresetById(params.gestureId, customPresets);
  const u = clampNum(opts.u, 0, 1);
  const amp = clampNum(params.intensity ?? 1, 0.4, 1.6);

  const env = easeEnvelope(u, 0.16, 0.2);
  const fastEnv = easeEnvelope(u, 0.12, 0.18);
  const holdEnv = easeEnvelope(u, 0.2, 0.16);
  const phaseLabel =
    u < 0.18 ? 'Rise' : u < 0.8 ? 'Hold / Beat' : 'Settle';

  const bones: Record<string, BonePoseAngles> = {
    hips: b(0, 0, 0),
    spine: b(0, 0, 0),
    chest: b(0, 0, 0),
    neck: b(0, 0, 0),
    head: b(0, 0, 0),
    leftShoulder: b(0, 0, 0),
    rightShoulder: b(0, 0, 0),
    leftUpperArm: b(0, 0, 0),
    leftLowerArm: b(0, 0, 0),
    leftHand: b(0, 0, 0),
    rightUpperArm: b(0, 0, 0),
    rightLowerArm: b(0, 0, 0),
    rightHand: b(0, 0, 0),
  };

  let hipsOffsetY = 0;
  let sampledUploadHandPoses: KeyframeHandPoses | undefined;

  const hasUploadedMotion = Boolean(
    params.uploadedMotion && params.uploadedMotion.keyframes.length > 0
  );

  // Helpers scaled by intensity & envelope
  const s = (v: number, w = env) => v * w * amp;
  const tau = Math.PI * 2;

  if (hasUploadedMotion && params.uploadedMotion) {
    const sampled = sampleMotionPresetToPose(params.uploadedMotion, u);
    const exactAmp = Math.abs(amp - 1) < 0.005;
    if (exactAmp) {
      for (const [role, angles] of Object.entries(sampled.bones)) {
        bones[role] = [angles[0], angles[1], angles[2]];
      }
    } else {
      const qId = new THREE.Quaternion();
      const qBone = new THREE.Quaternion();
      const eTmp = new THREE.Euler();
      const scaledEuler = new THREE.Euler();
      for (const [role, angles] of Object.entries(sampled.bones)) {
        eTmp.set(
          THREE.MathUtils.degToRad(angles[0]),
          THREE.MathUtils.degToRad(angles[1]),
          THREE.MathUtils.degToRad(angles[2]),
          'XYZ'
        );
        qBone.setFromEuler(eTmp);
        if (amp < 1) {
          qBone.slerpQuaternions(qId, qBone, amp);
        } else {
          // Extrapolate smoothly around the true rotation axis instead of Euler multiply
          const dot = Math.min(1, Math.abs(qBone.w));
          const halfAngle = Math.acos(dot);
          if (halfAngle > 1e-4) {
            const sign = qBone.w < 0 ? -1 : 1;
            const s = Math.sin(halfAngle);
            const ax = (qBone.x * sign) / s;
            const ay = (qBone.y * sign) / s;
            const az = (qBone.z * sign) / s;
            const newHalf = Math.min(Math.PI * 0.98, halfAngle * amp);
            const ns = Math.sin(newHalf);
            qBone.set(ax * ns, ay * ns, az * ns, Math.cos(newHalf));
          }
        }
        scaledEuler.setFromQuaternion(qBone, 'XYZ');
        bones[role] = [
          THREE.MathUtils.radToDeg(scaledEuler.x),
          THREE.MathUtils.radToDeg(scaledEuler.y),
          THREE.MathUtils.radToDeg(scaledEuler.z),
        ];
      }
    }
    hipsOffsetY = (sampled.hipsOffsetY ?? 0) * amp;
    sampledUploadHandPoses = sampled.handPoses;
  } else if (isBuiltInGestureId(params.gestureId)) {
    switch (params.gestureId) {
    case 'arguing': {
      const beat1 = Math.sin(u * tau * 3);
      const beat2 = Math.cos(u * tau * 3 + 0.7);
      bones.spine = b(s(8) + beat1 * 4 * env * amp, beat2 * 7 * env * amp, 0);
      bones.chest = b(s(6), beat1 * 9 * env * amp, beat2 * 4 * env * amp);
      bones.head = b(s(-5) + beat1 * 7 * env * amp, -beat2 * 8 * env * amp, beat1 * 5 * env * amp);
      bones.rightUpperArm = b(s(-62 + beat1 * 22), s(16), s(-20 - beat2 * 10));
      bones.rightLowerArm = b(s(-82 + beat1 * 18), s(-22), 0);
      bones.rightHand = b(beat1 * 18 * env * amp, 0, beat2 * 10 * env * amp);
      bones.leftUpperArm = b(s(-52 - beat2 * 20), s(-14), s(24 + beat1 * 12));
      bones.leftLowerArm = b(s(-78 - beat2 * 16), s(26), 0);
      bones.leftHand = b(-beat2 * 16 * env * amp, 0, 0);
      break;
    }

    case 'victoryFist': {
      const pump = Math.sin(clampNum((u - 0.14) / 0.65, 0, 1) * Math.PI * 2);
      const lift = fastEnv;
      hipsOffsetY = 0.03 * lift * amp;
      bones.spine = b(s(-8, lift), s(-6, lift), s(4, lift));
      bones.chest = b(s(-10, lift), s(-8, lift), 0);
      bones.head = b(s(-16, lift), s(-6, lift), s(-5, lift));
      bones.rightShoulder = b(0, 0, s(-16, lift));
      bones.rightUpperArm = b(s(-158 + pump * 16, lift), s(12, lift), s(-18, lift));
      bones.rightLowerArm = b(s(-26 - Math.max(0, -pump) * 28, lift), s(12, lift), 0);
      bones.leftUpperArm = b(s(-32, lift), s(-12, lift), s(22, lift));
      bones.leftLowerArm = b(s(-68, lift), 0, 0);
      break;
    }

    case 'clapping': {
      const clap = Math.abs(Math.sin(u * Math.PI * 6)); // 6 crisp claps
      const openW = clap;
      bones.chest = b(s(5), 0, 0);
      bones.head = b(s(4) + Math.sin(u * tau * 3) * 4 * env * amp, 0, 0);
      bones.rightUpperArm = b(s(-56), s(34 - openW * 16), s(24 - openW * 18));
      bones.rightLowerArm = b(s(-86), s(42 - openW * 12), 0);
      bones.rightHand = b(s(-10), 0, s(12));
      bones.leftUpperArm = b(s(-54), s(-34 + openW * 16), s(-24 + openW * 18));
      bones.leftLowerArm = b(s(-84), s(-42 + openW * 12), 0);
      bones.leftHand = b(s(-10), 0, s(-12));
      break;
    }

    case 'defeatFist': {
      // Wind-up at 0.15..0.35 -> sharp downward "darn!" swing at 0.35..0.62 -> slumped settle
      const windUp = smoothstep((u - 0.04) / 0.22) * (1 - smoothstep((u - 0.32) / 0.14));
      const snapDown = smoothstep((u - 0.3) / 0.18) * (1 - smoothstep((u - 0.78) / 0.2));
      hipsOffsetY = -0.045 * snapDown * amp;
      bones.spine = b(s(-6, windUp) + s(18, snapDown), s(-6, snapDown), 0);
      bones.chest = b(s(-4, windUp) + s(14, snapDown), s(-8, snapDown), 0);
      bones.head = b(s(-8, windUp) + s(24, snapDown), s(6, snapDown), s(-6, snapDown));
      bones.rightUpperArm = b(s(-96, windUp) + s(-28, snapDown), s(10, snapDown), s(-22, windUp) + s(-12, snapDown));
      bones.rightLowerArm = b(s(-108, windUp) + s(-42, snapDown), s(16, snapDown), 0);
      bones.leftUpperArm = b(s(-18, snapDown), 0, s(14, snapDown));
      bones.leftLowerArm = b(s(-32, snapDown), 0, 0);
      break;
    }

    case 'threateningFist': {
      const shake = Math.sin(u * tau * 5);
      bones.spine = b(s(12), s(-10), 0);
      bones.chest = b(s(10), s(-12), 0);
      bones.head = b(s(-6) + shake * 3 * env * amp, s(14), 0);
      bones.rightUpperArm = b(s(-98 + shake * 12), s(10), s(-10 + shake * 6));
      bones.rightLowerArm = b(s(-78 + shake * 18), s(-15), 0);
      bones.rightHand = b(shake * 14 * env * amp, 0, 0);
      bones.leftUpperArm = b(s(-26), 0, s(16));
      bones.leftLowerArm = b(s(-52), 0, 0);
      break;
    }

    case 'armsCrossed': {
      const breathe = Math.sin(u * tau * 1.5) * 2.5 * holdEnv * amp;
      bones.chest = b(s(-4, holdEnv) + breathe * 0.5, s(-6, holdEnv), 0);
      bones.head = b(s(6, holdEnv), s(8, holdEnv), s(-6, holdEnv));
      bones.rightUpperArm = b(s(-34, holdEnv), s(42, holdEnv), s(28, holdEnv));
      bones.rightLowerArm = b(s(-108, holdEnv), s(38, holdEnv), 0);
      bones.leftUpperArm = b(s(-42, holdEnv), s(-44, holdEnv), s(-28, holdEnv));
      bones.leftLowerArm = b(s(-104, holdEnv), s(-36, holdEnv), 0);
      break;
    }

    case 'handOnHeart': {
      const nod = Math.sin(clampNum((u - 0.22) / 0.55, 0, 1) * Math.PI);
      bones.chest = b(s(6, holdEnv), s(5, holdEnv), 0);
      bones.head = b(s(8 + nod * 10, holdEnv), s(-4, holdEnv), s(5, holdEnv));
      bones.rightUpperArm = b(s(-44, holdEnv), s(44, holdEnv), s(32, holdEnv));
      bones.rightLowerArm = b(s(-116, holdEnv), s(34, holdEnv), 0);
      bones.rightHand = b(s(14, holdEnv), 0, 0);
      bones.leftUpperArm = b(s(-10, holdEnv), 0, s(8, holdEnv));
      bones.leftLowerArm = b(s(-22, holdEnv), 0, 0);
      break;
    }

    case 'fearCoverEyes': {
      const shiver = Math.sin(u * tau * 7) * 2.5 * holdEnv * amp;
      hipsOffsetY = -0.04 * holdEnv * amp;
      bones.spine = b(s(-10, holdEnv), 0, shiver * 0.5);
      bones.chest = b(s(12, holdEnv), 0, shiver);
      bones.head = b(s(12, holdEnv), shiver * 1.5, s(-6, holdEnv));
      bones.leftShoulder = b(0, 0, s(14, holdEnv));
      bones.rightShoulder = b(0, 0, s(-14, holdEnv));
      bones.rightUpperArm = b(s(-102, holdEnv), s(30, holdEnv), s(20, holdEnv));
      bones.rightLowerArm = b(s(-128, holdEnv), s(30, holdEnv), 0);
      bones.rightHand = b(s(-12, holdEnv), 0, 0);
      bones.leftUpperArm = b(s(-102, holdEnv), s(-30, holdEnv), s(-20, holdEnv));
      bones.leftLowerArm = b(s(-128, holdEnv), s(-30, holdEnv), 0);
      bones.leftHand = b(s(-12, holdEnv), 0, 0);
      break;
    }

    case 'disgustCoverMouth': {
      bones.spine = b(s(-10, holdEnv), s(-10, holdEnv), 0);
      bones.chest = b(s(-8, holdEnv), s(-12, holdEnv), s(5, holdEnv));
      bones.head = b(s(-6, holdEnv), s(-18, holdEnv), s(10, holdEnv));
      bones.rightUpperArm = b(s(-86, holdEnv), s(36, holdEnv), s(26, holdEnv));
      bones.rightLowerArm = b(s(-128, holdEnv), s(24, holdEnv), 0);
      bones.leftUpperArm = b(s(-42, holdEnv), s(-12, holdEnv), s(28, holdEnv));
      bones.leftLowerArm = b(s(-32, holdEnv), 0, 0);
      bones.leftHand = b(s(-36, holdEnv), 0, 0);
      break;
    }

    case 'yawnCoverMouth': {
      const yawnPeak = Math.sin(clampNum((u - 0.12) / 0.72, 0, 1) * Math.PI);
      bones.spine = b(s(-8 * yawnPeak, 1), 0, 0);
      bones.chest = b(s(-10 * yawnPeak, 1), 0, 0);
      bones.head = b(s(-14 * yawnPeak, 1), s(5, holdEnv), s(-6, holdEnv));
      bones.rightUpperArm = b(s(-82, holdEnv), s(36, holdEnv), s(24, holdEnv));
      bones.rightLowerArm = b(s(-126, holdEnv), s(28, holdEnv), 0);
      bones.leftUpperArm = b(s(-14 * yawnPeak, 1), 0, s(18 * yawnPeak, 1));
      bones.leftLowerArm = b(s(-28 * yawnPeak, 1), 0, 0);
      break;
    }

    case 'waftSmell': {
      const wave = Math.sin(u * tau * 4);
      bones.spine = b(s(-10), s(-8), 0);
      bones.chest = b(s(-8), s(-10), s(5));
      bones.head = b(s(-8), s(-18), s(10));
      bones.rightUpperArm = b(s(-78), s(24 + wave * 16), s(14 - wave * 16));
      bones.rightLowerArm = b(s(-104 + wave * 14), s(-20 + wave * 28), 0);
      bones.rightHand = b(s(-12), 0, wave * 28 * env * amp);
      bones.leftUpperArm = b(s(-12), 0, s(12));
      bones.leftLowerArm = b(s(-26), 0, 0);
      break;
    }

    case 'laughCoverMouth': {
      const chuckle = Math.sin(u * tau * 5);
      bones.spine = b(s(8) + chuckle * 3 * env * amp, 0, 0);
      bones.chest = b(s(6) + chuckle * 4 * env * amp, s(4), 0);
      bones.head = b(s(-6) - chuckle * 5 * env * amp, s(6), s(8));
      bones.rightShoulder = b(0, 0, chuckle * 4 * env * amp);
      bones.leftShoulder = b(0, 0, -chuckle * 4 * env * amp);
      bones.rightUpperArm = b(s(-84), s(36), s(24));
      bones.rightLowerArm = b(s(-126), s(28), 0);
      bones.leftUpperArm = b(s(-32), s(-24), s(-14));
      bones.leftLowerArm = b(s(-82), s(-24), 0);
      break;
    }

    case 'bellyFull': {
      const rub = Math.sin(u * tau * 2.5);
      bones.spine = b(s(-12), 0, 0);
      bones.chest = b(s(-10), 0, 0);
      bones.head = b(s(-6), rub * 6 * env * amp, s(5));
      bones.rightUpperArm = b(s(-22 + rub * 6), s(26), s(18));
      bones.rightLowerArm = b(s(-84 + rub * 10), s(36), 0);
      bones.rightHand = b(s(14), 0, 0);
      bones.leftUpperArm = b(s(-22 - rub * 6), s(-26), s(-18));
      bones.leftLowerArm = b(s(-84 - rub * 10), s(-36), 0);
      bones.leftHand = b(s(14), 0, 0);
      break;
    }

    case 'facepalm': {
      const shake = Math.sin(clampNum((u - 0.35) / 0.45, 0, 1) * tau * 1.5);
      bones.spine = b(s(10, holdEnv), 0, 0);
      bones.chest = b(s(8, holdEnv), 0, 0);
      bones.head = b(s(16, holdEnv), shake * 12 * holdEnv * amp, s(-6, holdEnv));
      bones.rightUpperArm = b(s(-108, holdEnv), s(28, holdEnv), s(16, holdEnv));
      bones.rightLowerArm = b(s(-132, holdEnv), s(26, holdEnv), 0);
      bones.rightHand = b(s(-10, holdEnv), 0, 0);
      break;
    }

    case 'stopPalm': {
      bones.spine = b(s(-6, holdEnv), s(10, holdEnv), 0);
      bones.chest = b(s(-4, holdEnv), s(12, holdEnv), 0);
      bones.head = b(s(-2, holdEnv), s(-14, holdEnv), 0);
      bones.rightUpperArm = b(s(-92, holdEnv), s(4, holdEnv), s(-8, holdEnv));
      bones.rightLowerArm = b(s(-12, holdEnv), s(-8, holdEnv), 0);
      bones.rightHand = b(s(-56, holdEnv), 0, 0);
      bones.leftUpperArm = b(s(-16, holdEnv), 0, s(12, holdEnv));
      bones.leftLowerArm = b(s(-32, holdEnv), 0, 0);
      break;
    }

    case 'thumbsUp': {
      const nod = Math.sin(clampNum((u - 0.2) / 0.55, 0, 1) * Math.PI);
      bones.chest = b(s(-4, holdEnv), s(8, holdEnv), 0);
      bones.head = b(s(4 + nod * 10, holdEnv), s(-8, holdEnv), s(4, holdEnv));
      bones.rightUpperArm = b(s(-64, holdEnv), s(8, holdEnv), s(-14, holdEnv));
      bones.rightLowerArm = b(s(-58, holdEnv), s(18, holdEnv), 0);
      bones.rightHand = b(s(-8, holdEnv), 0, 0);
      break;
    }

    case 'thumbsDown': {
      const shake = Math.sin(clampNum((u - 0.22) / 0.55, 0, 1) * tau);
      bones.chest = b(s(4, holdEnv), s(8, holdEnv), 0);
      bones.head = b(s(6, holdEnv), shake * 10 * holdEnv * amp, s(-5, holdEnv));
      bones.rightUpperArm = b(s(-70, holdEnv), s(8, holdEnv), s(-12, holdEnv));
      bones.rightLowerArm = b(s(-42, holdEnv), s(-110, holdEnv), 0);
      bones.rightHand = b(s(16, holdEnv), 0, 0);
      break;
    }

    case 'pointAt': {
      const jab = Math.sin(clampNum((u - 0.16) / 0.55, 0, 1) * Math.PI * 2) * 5;
      bones.spine = b(s(8, holdEnv), s(12, holdEnv), 0);
      bones.chest = b(s(6, holdEnv), s(14, holdEnv), 0);
      bones.head = b(s(-4, holdEnv), s(-18, holdEnv), 0);
      bones.rightUpperArm = b(s(-92 + jab, holdEnv), s(8, holdEnv), s(-6, holdEnv));
      bones.rightLowerArm = b(s(-14, holdEnv), s(-10, holdEnv), 0);
      bones.leftUpperArm = b(s(-14, holdEnv), 0, s(10, holdEnv));
      bones.leftLowerArm = b(s(-28, holdEnv), 0, 0);
      break;
    }

    case 'twoFingerPoint': {
      bones.spine = b(s(4, holdEnv), s(12, holdEnv), 0);
      bones.chest = b(s(4, holdEnv), s(14, holdEnv), 0);
      bones.head = b(s(-2, holdEnv), s(-16, holdEnv), s(4, holdEnv));
      bones.rightUpperArm = b(s(-84, holdEnv), s(6, holdEnv), s(-14, holdEnv));
      bones.rightLowerArm = b(s(-22, holdEnv), s(-18, holdEnv), 0);
      bones.rightHand = b(s(-6, holdEnv), 0, 0);
      break;
    }

    case 'raiseHandHigh': {
      const sway = Math.sin(u * tau * 1.5) * 4;
      bones.spine = b(s(-5, holdEnv), 0, s(4, holdEnv));
      bones.chest = b(s(-6, holdEnv), 0, s(5, holdEnv));
      bones.head = b(s(-10, holdEnv), 0, s(-4, holdEnv));
      bones.rightShoulder = b(0, 0, s(-18, holdEnv));
      bones.rightUpperArm = b(s(-162, holdEnv), s(6, holdEnv), s(-12 + sway, holdEnv));
      bones.rightLowerArm = b(s(-14, holdEnv), s(8, holdEnv), 0);
      bones.rightHand = b(s(-6, holdEnv), 0, sway * holdEnv * amp);
      break;
    }

    case 'waveHelp': {
      const wave = Math.sin(u * tau * 4);
      hipsOffsetY = Math.abs(wave) * 0.02 * env * amp;
      bones.spine = b(s(-6), 0, wave * 4 * env * amp);
      bones.chest = b(s(-8), 0, wave * 5 * env * amp);
      bones.head = b(s(-12), 0, -wave * 5 * env * amp);
      bones.rightShoulder = b(0, 0, s(-16));
      bones.leftShoulder = b(0, 0, s(16));
      bones.rightUpperArm = b(s(-148), s(10), s(-26 + wave * 22));
      bones.rightLowerArm = b(s(-28 - wave * 24), 0, 0);
      bones.rightHand = b(0, 0, wave * 22 * env * amp);
      bones.leftUpperArm = b(s(-148), s(-10), s(26 + wave * 22));
      bones.leftLowerArm = b(s(-28 + wave * 24), 0, 0);
      bones.leftHand = b(0, 0, wave * 22 * env * amp);
      break;
    }

    case 'shooAway': {
      const flick = Math.sin(u * tau * 3.5);
      bones.spine = b(s(6), s(-8), 0);
      bones.chest = b(s(6), s(-10) + flick * 6 * env * amp, 0);
      bones.head = b(s(4), s(12), s(-6));
      bones.rightUpperArm = b(s(-66 + flick * 18), s(10 + flick * 18), s(-18 - flick * 16));
      bones.rightLowerArm = b(s(-68 + flick * 28), s(-28), 0);
      bones.rightHand = b(s(-18) + flick * 34 * env * amp, 0, 0);
      bones.leftUpperArm = b(s(-56 + flick * 16), s(-10 + flick * 16), s(18 - flick * 16));
      bones.leftLowerArm = b(s(-64 + flick * 24), s(28), 0);
      bones.leftHand = b(s(-16) + flick * 30 * env * amp, 0, 0);
      break;
    }

    case 'beckonCome': {
      const curl = Math.sin(u * tau * 3);
      bones.chest = b(s(5), s(6), 0);
      bones.head = b(s(4) + curl * 5 * env * amp, s(-6), s(6));
      bones.rightUpperArm = b(s(-74), s(8), s(-10));
      bones.rightLowerArm = b(s(-42 - curl * 32), s(68), 0);
      bones.rightHand = b(s(12) + curl * 34 * env * amp, 0, 0);
      break;
    }

    case 'salute': {
      bones.spine = b(s(-5, holdEnv), 0, 0);
      bones.chest = b(s(-6, holdEnv), 0, 0);
      bones.head = b(s(-4, holdEnv), 0, 0);
      bones.rightUpperArm = b(s(-98, holdEnv), s(18, holdEnv), s(-44, holdEnv));
      bones.rightLowerArm = b(s(-124, holdEnv), s(22, holdEnv), 0);
      bones.rightHand = b(s(-6, holdEnv), 0, s(8, holdEnv));
      break;
    }

    case 'scratchHead': {
      const scratch = Math.sin(u * tau * 5);
      bones.chest = b(s(4), s(-5), s(4));
      bones.head = b(s(6), s(-8), s(14));
      bones.rightUpperArm = b(s(-118), s(20), s(-36));
      bones.rightLowerArm = b(s(-128 + scratch * 8), s(22), 0);
      bones.rightHand = b(s(14) + scratch * 12 * env * amp, 0, scratch * 10 * env * amp);
      bones.leftUpperArm = b(s(-14), 0, s(12));
      bones.leftLowerArm = b(s(-28), 0, 0);
      break;
    }

    case 'strokeChin': {
      const stroke = Math.sin(u * tau * 2.5);
      bones.chest = b(s(5), s(-4), 0);
      bones.head = b(s(8) + stroke * 4 * env * amp, s(6), s(-7));
      bones.rightUpperArm = b(s(-76), s(36), s(22));
      bones.rightLowerArm = b(s(-126 + stroke * 8), s(28), 0);
      bones.rightHand = b(s(10) + stroke * 8 * env * amp, 0, 0);
      break;
    }

    case 'discoveryFinger': {
      // Quick pop up at 0.14 with tiny overshoot
      const pop = smoothstep(u / 0.16) * (1 - smoothstep((u - 0.8) / 0.2));
      const overshoot = Math.sin(clampNum((u - 0.12) / 0.25, 0, 1) * Math.PI) * 10;
      hipsOffsetY = 0.02 * pop * amp;
      bones.spine = b(s(-6, pop), 0, 0);
      bones.chest = b(s(-8, pop), s(6, pop), 0);
      bones.head = b(s(-14, pop), s(-6, pop), s(6, pop));
      bones.rightUpperArm = b(s(-126 - overshoot, pop), s(12, pop), s(-20, pop));
      bones.rightLowerArm = b(s(-56 + overshoot * 0.6, pop), s(14, pop), 0);
      bones.rightHand = b(s(-8, pop), 0, 0);
      break;
    }

    case 'chinOnPressedHands': {
      const breathe = Math.sin(u * tau * 1.5) * 2.5 * holdEnv * amp;
      bones.spine = b(s(8, holdEnv), 0, 0);
      bones.chest = b(s(8, holdEnv) + breathe * 0.5, 0, 0);
      bones.head = b(s(12, holdEnv) + breathe, 0, s(4, holdEnv));
      bones.rightUpperArm = b(s(-68, holdEnv), s(38, holdEnv), s(26, holdEnv));
      bones.rightLowerArm = b(s(-122, holdEnv), s(40, holdEnv), 0);
      bones.rightHand = b(s(-8, holdEnv), 0, s(10, holdEnv));
      bones.leftUpperArm = b(s(-68, holdEnv), s(-38, holdEnv), s(-26, holdEnv));
      bones.leftLowerArm = b(s(-122, holdEnv), s(-40, holdEnv), 0);
      bones.leftHand = b(s(-8, holdEnv), 0, s(-10, holdEnv));
      break;
    }

    case 'ponderSupportElbow': {
      const thinkSway = Math.sin(u * tau * 1.2) * 3 * holdEnv * amp;
      bones.chest = b(s(6, holdEnv), s(-6, holdEnv), 0);
      bones.head = b(s(10, holdEnv) + thinkSway * 0.6, s(8, holdEnv), s(-8, holdEnv));
      // Right hand cradles chin
      bones.rightUpperArm = b(s(-72, holdEnv), s(34, holdEnv), s(20, holdEnv));
      bones.rightLowerArm = b(s(-124, holdEnv), s(28, holdEnv), 0);
      bones.rightHand = b(s(10, holdEnv), 0, 0);
      // Left arm wraps across torso to prop right elbow
      bones.leftUpperArm = b(s(-34, holdEnv), s(-46, holdEnv), s(-30, holdEnv));
      bones.leftLowerArm = b(s(-94, holdEnv), s(-32, holdEnv), 0);
      bones.leftHand = b(s(12, holdEnv), 0, 0);
      break;
    }

    case 'shrugIDK': {
      const lift = holdEnv;
      bones.chest = b(s(-4, lift), 0, 0);
      bones.head = b(s(4, lift), s(8, lift), s(16, lift));
      bones.leftShoulder = b(0, 0, s(22, lift));
      bones.rightShoulder = b(0, 0, s(-22, lift));
      bones.rightUpperArm = b(s(-32, lift), s(-18, lift), s(-38, lift));
      bones.rightLowerArm = b(s(-84, lift), s(74, lift), 0);
      bones.rightHand = b(s(-18, lift), 0, s(-12, lift));
      bones.leftUpperArm = b(s(-32, lift), s(18, lift), s(38, lift));
      bones.leftLowerArm = b(s(-84, lift), s(-74, lift), 0);
      bones.leftHand = b(s(-18, lift), 0, s(12, lift));
      break;
    }
  }
  }

  // Apply wrist bend/rotate/tilt from custom handPoses if adjusted
  const leftHandDef = params.handPoses?.left ?? def.defaultHands.left;
  const rightHandDef = params.handPoses?.right ?? def.defaultHands.right;
  const wristEnv = hasUploadedMotion ? 1 : holdEnv;
  if (
    Math.abs(leftHandDef.wristBendDeg ?? 0) > 0.2 ||
    Math.abs(leftHandDef.wristRotateDeg ?? 0) > 0.2 ||
    Math.abs(leftHandDef.wristTiltDeg ?? 0) > 0.2
  ) {
    addBone(
      bones,
      'leftHand',
      (leftHandDef.wristBendDeg ?? 0) * wristEnv,
      (leftHandDef.wristRotateDeg ?? 0) * wristEnv,
      (leftHandDef.wristTiltDeg ?? 0) * wristEnv
    );
  }
  if (
    Math.abs(rightHandDef.wristBendDeg ?? 0) > 0.2 ||
    Math.abs(rightHandDef.wristRotateDeg ?? 0) > 0.2 ||
    Math.abs(rightHandDef.wristTiltDeg ?? 0) > 0.2
  ) {
    addBone(
      bones,
      'rightHand',
      (rightHandDef.wristBendDeg ?? 0) * wristEnv,
      (rightHandDef.wristRotateDeg ?? 0) * wristEnv,
      -(rightHandDef.wristTiltDeg ?? 0) * wristEnv
    );
  }

  // Apply sculpted keyframes + optional live draft delta (layers cleanly on Mixamo or procedural)
  const sculpt = draftSculptDelta ?? evaluateGestureSculptDelta(params.customKeys, u);
  if (isGestureSculptNonZero(sculpt)) {
    addBone(
      bones,
      'rightShoulder',
      sculpt.rightShoulderRx ?? 0,
      sculpt.rightShoulderRy ?? 0,
      sculpt.rightShoulderRz ?? 0
    );
    addBone(
      bones,
      'rightUpperArm',
      sculpt.rightUpperArmRx ?? 0,
      sculpt.rightUpperArmRy ?? 0,
      sculpt.rightUpperArmRz ?? 0
    );
    addBone(
      bones,
      'rightLowerArm',
      sculpt.rightLowerArmRx ?? 0,
      sculpt.rightLowerArmRy ?? 0,
      sculpt.rightLowerArmRz ?? 0
    );
    addBone(
      bones,
      'rightHand',
      sculpt.rightHandRx ?? 0,
      sculpt.rightHandRy ?? 0,
      sculpt.rightHandRz ?? 0
    );
    addBone(
      bones,
      'leftShoulder',
      sculpt.leftShoulderRx ?? 0,
      sculpt.leftShoulderRy ?? 0,
      sculpt.leftShoulderRz ?? 0
    );
    addBone(
      bones,
      'leftUpperArm',
      sculpt.leftUpperArmRx ?? 0,
      sculpt.leftUpperArmRy ?? 0,
      sculpt.leftUpperArmRz ?? 0
    );
    addBone(
      bones,
      'leftLowerArm',
      sculpt.leftLowerArmRx ?? 0,
      sculpt.leftLowerArmRy ?? 0,
      sculpt.leftLowerArmRz ?? 0
    );
    addBone(
      bones,
      'leftHand',
      sculpt.leftHandRx ?? 0,
      sculpt.leftHandRy ?? 0,
      sculpt.leftHandRz ?? 0
    );
    addBone(bones, 'head', sculpt.headRx ?? 0, sculpt.headRy ?? 0, sculpt.headRz ?? 0);
    addBone(bones, 'spine', (sculpt.torsoLean ?? 0) * 0.5, (sculpt.torsoTwist ?? 0) * 0.5, 0);
    addBone(bones, 'chest', (sculpt.torsoLean ?? 0) * 0.5, (sculpt.torsoTwist ?? 0) * 0.5, 0);
  }

  const finalBones = mirror ? mirrorBonesLR(bones) : bones;

  const useUploadedHands =
    hasUploadedMotion && !params.handPosesEdited && Boolean(sampledUploadHandPoses);
  const resolvedLeftHand = useUploadedHands
    ? sampledUploadHandPoses?.left ?? toHandPoseState(leftHandDef)
    : toHandPoseState(leftHandDef);
  const resolvedRightHand = useUploadedHands
    ? sampledUploadHandPoses?.right ?? toHandPoseState(rightHandDef)
    : toHandPoseState(rightHandDef);

  const handPoses: KeyframeHandPoses = mirror
    ? {
        left: resolvedRightHand,
        right: resolvedLeftHand,
      }
    : {
        left: resolvedLeftHand,
        right: resolvedRightHand,
      };

  return {
    bones: finalBones,
    hipsOffsetY,
    handPoses,
    phaseLabel,
  };
}

/**
 * Bakes the tuned Gesture Designer motion (Mixamo or procedural + hand finger shapes + sculpted keys)
 * into a CustomMotionPreset ready to layer onto the Story timeline.
 */
export function bakeGestureDesignerToCustomPreset(opts: {
  id: string;
  name: string;
  params: StoryGestureDesignerParams;
  loop: boolean;
  mirror: boolean;
  bodyMask: StoryAnimLayerMask;
  customPresets?: StoryGesturePresetDef[];
}): CustomMotionPreset {
  const { id, name, params, loop, mirror, bodyMask, customPresets } = opts;
  const rawOutTimes: number[] = [];
  const hasUpload = Boolean(
    params.uploadedMotion && params.uploadedMotion.keyframes.length > 0
  );
  const { start: trimStart, end: trimEnd, span: trimSpan } = resolveGestureTrimRange(params);
  const baseSteps = hasUpload ? 24 : 12;
  for (let i = 0; i <= baseSteps; i++) {
    rawOutTimes.push(i / baseSteps);
  }
  if (hasUpload && params.uploadedMotion) {
    for (const kf of params.uploadedMotion.keyframes) {
      const tSrc = clampNum(kf.time, 0, 1);
      if (tSrc >= trimStart && tSrc <= trimEnd) {
        rawOutTimes.push(clampNum((tSrc - trimStart) / trimSpan, 0, 1));
      }
    }
  }
  for (const ck of params.customKeys ?? []) {
    const tSrc = clampNum(ck.time, 0, 1);
    if (tSrc >= trimStart && tSrc <= trimEnd) {
      rawOutTimes.push(clampNum((tSrc - trimStart) / trimSpan, 0, 1));
    }
  }
  const uniqueOutTimes = Array.from(
    new Set(rawOutTimes.map((t) => Math.round(t * 1000) / 1000))
  ).sort((a, bT) => a - bT);

  const keyframes = uniqueOutTimes.map((tOut, idx) => {
    const uSrc = clampNum(trimStart + tOut * trimSpan, 0, 1);
    const frame = evaluateGestureDesignerFrame({
      params,
      u: uSrc,
      mirror,
      customPresets,
    });
    return {
      id: `${id}_kf_${idx}`,
      time: tOut,
      bones: frame.bones,
      hipsOffsetY: Math.abs(frame.hipsOffsetY) > 0.0005 ? frame.hipsOffsetY : undefined,
      handPoses: frame.handPoses,
      easing: 'smooth' as const,
    };
  });

  const effectiveDuration = getEffectiveGestureDurationSec(params);

  return {
    id,
    name,
    slot: 'talk',
    category: 'social',
    duration: effectiveDuration,
    loop,
    autoCloseLoop: loop,
    easing: 'smooth',
    keyframes,
    updatedAt: new Date().toISOString(),
    upperBodyFriendly: bodyMask !== 'fullBody',
    defaultBodyMask: bodyMask,
    sourceType: hasUpload ? 'mixamo' : 'custom',
    sourceFormat: params.uploadedMotion?.sourceFormat ?? 'builtin',
    hipsHeightRef: params.uploadedMotion?.hipsHeightRef,
    canonicalArmRestDeg: hasUpload
      ? params.uploadedMotion?.canonicalArmRestDeg ?? 0
      : 0,
    armFrameVersion: hasUpload
      ? params.uploadedMotion?.armFrameVersion ?? 2
      : 2,
    tags: hasUpload ? ['gesture', 'mixamo', params.gestureId] : ['gesture', params.gestureId],
  };
}

const GESTURE_OVERRIDES_STORAGE_KEY = 'story_gesture_designer_overrides_v1';

export function loadStoryGesturePresetOverrides(): Partial<
  Record<StoryGestureId, StoryGestureDesignerParams>
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GESTURE_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStoryGesturePresetOverrides(
  overrides: Partial<Record<StoryGestureId, StoryGestureDesignerParams>>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GESTURE_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore quota errors
  }
}

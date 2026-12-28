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
import {
  createCurveFeelFromPreset,
  evaluateGestureEnvelope,
  type StoryGestureCurveFeel,
  type StoryGestureCurvePresetId,
} from './storyGestureCurves';
import {
  solveGesturePinArmAngles,
  type GesturePalmMode,
  type GesturePinTargetSpec,
  type GestureRigPinSnapshot,
} from '../../three/story/storyGesturePinSolver';

export {
  STORY_GESTURE_CURVE_PRESETS,
  STORY_GESTURE_CURVE_BY_ID,
  getGestureCurvePresetDef,
  createCurveFeelFromPreset,
  evaluateGestureEnvelope,
  buildGestureCurvePreviewPoints,
  type StoryGestureCurvePresetId,
  type StoryGestureCurveFeel,
  type StoryGestureCurvePresetDef,
  type EvaluatedGestureEnvelope,
} from './storyGestureCurves';

export type {
  GesturePalmMode,
  GesturePinTargetSpec,
  GestureRigPinSnapshot,
} from '../../three/story/storyGesturePinSolver';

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
  | 'fistsOnHips'
  | 'heartClutch'
  | 'dustOffShoulders'
  | 'fistPoundPalm'
  | 'airQuotes'
  // React
  | 'fearCoverEyes'
  | 'fearCoverEyesClosed'
  | 'disgustCoverMouth'
  | 'yawnCoverMouth'
  | 'waftSmell'
  | 'laughCoverMouth'
  | 'bellyFull'
  | 'hungryBellyRub'
  | 'facepalm'
  | 'handsOnCheeks'
  | 'coverEars'
  | 'pinchNoseStink'
  | 'shhhQuiet'
  // Social
  | 'stopPalm'
  | 'thatsEnough'
  | 'calmDown'
  | 'thumbsUp'
  | 'thumbsDown'
  | 'pointAt'
  | 'twoFingerPoint'
  | 'raiseHandHigh'
  | 'waveHelp'
  | 'shooAway'
  | 'beckonCome'
  | 'salute'
  | 'taDaPresent'
  | 'blowKiss'
  | 'chefsKiss'
  | 'timeOutT'
  // Think
  | 'scratchHead'
  | 'strokeChin'
  | 'discoveryFinger'
  | 'chinOnPressedHands'
  | 'ponderSupportElbow'
  | 'shrugIDK'
  | 'cupEar'
  | 'fingerWag';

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
  /** Fine-grained body-zone toggles used live in preview and stripped when baking */
  bodyZones?: GestureBodyZones;
  /** Optional normalized trim start [0..0.92] on uploaded clips (default 0) */
  trimStart?: number;
  /** Optional normalized trim end [0.08..1] on uploaded clips (default 1) */
  trimEnd?: number;
  /** Motion curve feel preset (natural | snappy | heavy | nervous | gentle) */
  curvePreset?: StoryGestureCurvePresetId;
  /** 0..1 anticipation dip before strike/rise */
  anticipation?: number;
  /** 0..1 snap acceleration + elastic overshoot settle */
  snapOvershoot?: number;
  /** 0..1 wrist/finger temporal follow-through lag */
  followThrough?: number;
  /** 0.15..0.85 fraction of gesture held at peak */
  holdRatio?: number;
  /** Lock face/body gestures onto character's calibrated magnetic pins when available (default true) */
  useCharacterPins?: boolean;
  /** Subtle 2-3 frame L/R phase offset to break robotic symmetry on two-handed gestures (default true) */
  humanize?: boolean;
  /** Subtle head lead before hands arrive (disable if driving head via Live Face Cam) (default true) */
  headLead?: boolean;
  /** Optional: apply/key suggested facial expression when committing gesture to timeline (default false) */
  includeExpression?: boolean;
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
  /** Default palm orientation rule encoded into this gesture */
  palmMode?: GesturePalmMode;
  /** Optional calibrated face/body magnetic pin targets for exact IK + muzzle avoidance */
  pinTargets?: {
    left?: GesturePinTargetSpec;
    right?: GesturePinTargetSpec;
  };
  /** Recommended motion curve preset for this acting beat */
  defaultCurvePreset?: StoryGestureCurvePresetId;
  /** Optional suggested expression ID from STORY_EXPRESSION_PRESETS (off unless toggled on) */
  suggestedExpressionId?: string;
  /** True when both hands actively perform the gesture (enables L/R humanize offset) */
  hasTwoHands?: boolean;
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
  { id: 'express', label: 'Express', hint: 'Arguing, victory, clapping, defeat, fists on hips, attitude' },
  { id: 'react', label: 'React', hint: 'Cover eyes/ears/mouth, cheeks, belly rub, shhh, facepalm' },
  { id: 'social', label: 'Social', hint: 'Stop, that\'s enough, calm down, ta-da, wave, blow kiss, salute' },
  { id: 'think', label: 'Think', hint: 'Scratch head, stroke chin, aha, cup ear, finger wag, shrug' },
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
  splay: -0.22,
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
  splay: -0.14,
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

const HAND_AIR_QUOTES: StoryHandPose = {
  preset: 'point',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.92,
  thumbBend: 0.78,
  indexBend: 0.28,
  middleBend: 0.28,
  ringBend: 0.98,
  pinkyBend: 0.98,
  splay: 0.14,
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

const HAND_NOSE_PINCH: StoryHandPose = {
  preset: 'grip',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.62,
  thumbBend: 0.55,
  indexBend: 0.58,
  middleBend: 0.88,
  ringBend: 0.92,
  pinkyBend: 0.94,
  splay: -0.14,
};

const HAND_CHEFS_KISS: StoryHandPose = {
  preset: 'grip',
  wristBendDeg: 0,
  wristRotateDeg: 0,
  fingerBend: 0.48,
  thumbBend: 0.52,
  indexBend: 0.48,
  middleBend: 0.5,
  ringBend: 0.54,
  pinkyBend: 0.58,
  splay: -0.2,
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
  wristBendDeg: 0,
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
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_OPEN, fingerBend: 0.18 }, right: { ...HAND_POINT } },
  },
  {
    id: 'victoryFist',
    label: 'Celebratory Fist in Air',
    category: 'express',
    summary: 'Triumphant palm-inward fist pump thrust straight overhead',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'excited',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_FIST }, right: { ...HAND_FIST } },
  },
  {
    id: 'clapping',
    label: 'Hands Clapping',
    category: 'express',
    summary: 'Rhythmic applause with flat fingers together in front of chest',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'happy',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'defeatFist',
    label: 'Defeat Scoop ("Darn!")',
    category: 'express',
    summary: 'Closed palm-inward fist scoops sharply down across body ("Darn, I missed!")',
    defaultDurationSec: 1.4,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'sad',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FIST } },
  },
  {
    id: 'threateningFist',
    label: 'Threatening Fist Shake',
    category: 'express',
    summary: 'Raised clenched palm-inward fist shaking warningly forward',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: false,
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
    palmMode: 'palmInward',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'smirk',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_CUPPED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'handOnHeart',
    label: 'Hand on Heart',
    category: 'express',
    summary: 'Sincere flat palm pressed against chest pin with gentle nod',
    defaultDurationSec: 1.7,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'leftChest',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.25,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'fistsOnHips',
    label: 'Fists on Hips (Attitude)',
    category: 'express',
    summary: 'Both closed fists planted firmly on left/right hip pins with flared sassy elbows',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'leftHip',
        palmMode: 'palmInward',
        extraClearanceM: 0.008,
        poleTwistDeg: 32,
        fingerUpBias: -0.35,
      },
      right: {
        anchorId: 'rightHip',
        palmMode: 'palmInward',
        extraClearanceM: 0.008,
        poleTwistDeg: -32,
        fingerUpBias: -0.35,
      },
    },
    defaultHands: { left: { ...HAND_FIST }, right: { ...HAND_FIST } },
  },
  {
    id: 'heartClutch',
    label: 'Heart Clutch (Gasp!)',
    category: 'express',
    summary: 'Sudden dramatic hand clutch to left chest (heart) pin with shocked recoil',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'surprised',
    hasTwoHands: true,
    pinTargets: {
      right: {
        anchorId: 'leftChest',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.2,
      },
      left: {
        anchorId: 'leftChest',
        palmMode: 'palmToPin',
        extraClearanceM: 0.028,
        localOffsetM: [-0.02, -0.02, 0.01],
        fingerUpBias: 0.15,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'dustOffShoulders',
    label: 'Brush Off Shoulder',
    category: 'express',
    summary: 'Confident brush-off sweep twice across opposite shoulder pin',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'smirk',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'leftShoulder',
        palmMode: 'palmToPin',
        extraClearanceM: 0.015,
        motionKind: 'pat',
        motionAmpM: 0.04,
        motionCycles: 2.5,
        fingerUpBias: 0.35,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'fistPoundPalm',
    label: 'Fist Pound into Palm',
    category: 'express',
    summary: 'Determined right fist drives firmly into open left palm ("Let\'s do this!")',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'angry',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FIST } },
  },
  {
    id: 'airQuotes',
    label: 'Air Quotes',
    category: 'express',
    summary: 'Sarcastic two-finger air-quote curls held up by both shoulders',
    defaultDurationSec: 1.7,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmOutward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'smirk',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_AIR_QUOTES }, right: { ...HAND_AIR_QUOTES } },
  },

  // ── REACT ──────────────────────────────────────────────────────────────────
  {
    id: 'fearCoverEyes',
    label: 'Cover Eyes (Peek Through)',
    category: 'react',
    summary: 'Splayed palms fly to eye pins so eyes peek nervously between fingers',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'nervous',
    suggestedExpressionId: 'surprised',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'leftEye',
        palmMode: 'palmToPin',
        extraClearanceM: 0.014,
        fingerUpBias: 0.85,
      },
      right: {
        anchorId: 'rightEye',
        palmMode: 'palmToPin',
        extraClearanceM: 0.014,
        fingerUpBias: 0.85,
      },
    },
    defaultHands: { left: { ...HAND_OPEN, splay: 0.24 }, right: { ...HAND_OPEN, splay: 0.24 } },
  },
  {
    id: 'fearCoverEyesClosed',
    label: 'Cover Eyes Tight (Fingers Together)',
    category: 'react',
    summary: 'Fingers pressed tightly together flat over both eye pins — zero peeking',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'surprised',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'leftEye',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.88,
      },
      right: {
        anchorId: 'rightEye',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.88,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'handsOnCheeks',
    label: 'Hands on Cheeks ("Oh No!")',
    category: 'react',
    summary: 'Both flat palms snap to cheek pins in Home-Alone gasp of shock',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'surprised',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'leftCheek',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.85,
      },
      right: {
        anchorId: 'rightCheek',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.85,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'coverEars',
    label: 'Cover Ears ("Too Loud!")',
    category: 'react',
    summary: 'Both flat palms clamp onto calibrated ear pins (even tall animal ears)',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'leftEar',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        fingerUpBias: 0.85,
      },
      right: {
        anchorId: 'rightEar',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        fingerUpBias: 0.85,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'disgustCoverMouth',
    label: 'Cover Mouth (Disgust)',
    category: 'react',
    summary: 'Palm snaps over mouth pin while recoiling away in revulsion',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'confused',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        fingerUpBias: 0.55,
      },
    },
    defaultHands: { left: { ...HAND_OPEN }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'yawnCoverMouth',
    label: 'Yawn (Cover Mouth)',
    category: 'react',
    summary: 'Sleepy cupped palm lifted politely to mouth pin with gentle stretch',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'neutral',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmToPin',
        extraClearanceM: 0.016,
        fingerUpBias: 0.45,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'waftSmell',
    label: 'Waft Away Bad Smell',
    category: 'react',
    summary: 'Waving open hand briskly in front of nose pin while leaning back',
    defaultDurationSec: 1.7,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'nervous',
    suggestedExpressionId: 'confused',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'nose',
        palmMode: 'palmInward',
        extraClearanceM: 0.06,
        motionKind: 'wag',
        motionAmpM: 0.065,
        motionCycles: 3.5,
        fingerUpBias: 0.75,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_OPEN, splay: 0.12 } },
  },
  {
    id: 'pinchNoseStink',
    label: 'Pinch Nose + Wave Away',
    category: 'react',
    summary: 'Left fingers pinch the nose pin while right hand waves foul odor away',
    defaultDurationSec: 1.9,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'confused',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'nose',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.45,
      },
    },
    defaultHands: { left: { ...HAND_NOSE_PINCH }, right: { ...HAND_OPEN, splay: 0.18 } },
  },
  {
    id: 'laughCoverMouth',
    label: 'Laugh (Hand Over Mouth)',
    category: 'react',
    summary: 'Chuckling shoulders with cupped palm playfully over mouth pin',
    defaultDurationSec: 1.8,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmToPin',
        extraClearanceM: 0.016,
        motionKind: 'pat',
        motionAmpM: 0.012,
        motionCycles: 4,
        fingerUpBias: 0.45,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'shhhQuiet',
    label: 'Shhh! (Finger to Lips)',
    category: 'react',
    summary: 'Upright index finger pressed softly to mouth pin asking for quiet',
    defaultDurationSec: 1.7,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'smirk',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmInward',
        extraClearanceM: 0.018,
        localOffsetM: [0, -0.015, 0],
        fingerUpBias: 0.95,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_POINT } },
  },
  {
    id: 'bellyFull',
    label: 'Tap Belly ("I\'m Full!")',
    category: 'react',
    summary: 'Satisfied lean back while tapping flat palm against belly pin',
    defaultDurationSec: 2.0,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'happy',
    hasTwoHands: true,
    pinTargets: {
      right: {
        anchorId: 'belly',
        palmMode: 'palmToPin',
        extraClearanceM: 0.015,
        localOffsetM: [-0.045, 0, 0],
        motionKind: 'pat',
        motionAmpM: 0.032,
        motionCycles: 3,
        fingerUpBias: 0.1,
      },
      left: {
        anchorId: 'belly',
        palmMode: 'palmToPin',
        extraClearanceM: 0.015,
        localOffsetM: [0.045, 0, 0],
        motionKind: 'pat',
        motionAmpM: 0.022,
        motionCycles: 3,
        fingerUpBias: 0.1,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'hungryBellyRub',
    label: 'Rub Tummy ("I\'m Hungry!")',
    category: 'react',
    summary: 'Circular flat-palm rub on belly pin expressing hunger or yummy craving',
    defaultDurationSec: 2.1,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'belly',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        motionKind: 'rub',
        motionAmpM: 0.038,
        motionCycles: 2.5,
        fingerUpBias: 0.1,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'facepalm',
    label: 'Facepalm',
    category: 'react',
    summary: 'Heavy exasperated flat palm slap to eyes/forehead pin & slow head shake',
    defaultDurationSec: 1.9,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'sad',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'forehead',
        palmMode: 'palmToPin',
        extraClearanceM: 0.01,
        fingerUpBias: 0.9,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },

  // ── SOCIAL ─────────────────────────────────────────────────────────────────
  {
    id: 'stopPalm',
    label: 'Stop / Halt (Palm Out)',
    category: 'social',
    summary: 'Firm outstretched arm with open palm turned straight forward',
    defaultDurationSec: 1.4,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmOutward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_STOP } },
  },
  {
    id: 'thatsEnough',
    label: 'That\'s Enough (Palm Down Slice)',
    category: 'social',
    summary: 'Open flat fingers-together hand turned down at wrist slicing side-to-side',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmDown',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'calmDown',
    label: 'Calm Down (Palms Press)',
    category: 'social',
    summary: 'Both open palms facing down gently pressing air downward ("Easy now")',
    defaultDurationSec: 1.8,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmDown',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'neutral',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'thumbsUp',
    label: 'Thumbs Up',
    category: 'social',
    summary: 'Confident forward thumbs-up approval with warm nod',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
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
    palmMode: 'palmDown',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'sad',
    hasTwoHands: false,
    defaultHands: {
      left: { ...HAND_RELAXED },
      right: { ...HAND_THUMBS_UP },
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
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: false,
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
    palmMode: 'palmInward',
    defaultCurvePreset: 'natural',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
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
    palmMode: 'palmOutward',
    defaultCurvePreset: 'natural',
    suggestedExpressionId: 'excited',
    hasTwoHands: false,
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
    palmMode: 'palmOutward',
    defaultCurvePreset: 'nervous',
    suggestedExpressionId: 'excited',
    hasTwoHands: true,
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
    palmMode: 'palmOutward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: true,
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
    palmMode: 'palmInward',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'smirk',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'salute',
    label: 'Salute',
    category: 'social',
    summary: 'Crisp flat-hand fingers-together salute snapped to right eye/brow pin',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmDown',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'neutral',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'rightTemple',
        palmMode: 'palmDown',
        extraClearanceM: 0.022,
        poleTwistDeg: -38,
        fingerUpBias: 0.1,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'taDaPresent',
    label: 'Ta-Da! (Reveal Present)',
    category: 'social',
    summary: 'Theatrical wide palm-up flourish unveiling something special',
    defaultDurationSec: 1.7,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmUp',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'excited',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_OPEN, splay: 0.2 }, right: { ...HAND_OPEN, splay: 0.2 } },
  },
  {
    id: 'blowKiss',
    label: 'Blow a Kiss',
    category: 'social',
    summary: 'Palm meets mouth pin then sweeps gracefully outward palm-up',
    defaultDurationSec: 1.8,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmUp',
        extraClearanceM: 0.02,
        motionKind: 'sweep',
        motionAmpM: 0.055,
        fingerUpBias: 0.2,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'chefsKiss',
    label: 'Chef\'s Kiss ("Bellissimo!")',
    category: 'social',
    summary: 'Pinched fingers tap mouth pin then blossom outward in perfection',
    defaultDurationSec: 1.7,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'happy',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'mouth',
        palmMode: 'palmToPin',
        extraClearanceM: 0.018,
        motionKind: 'sweep',
        motionAmpM: 0.048,
        fingerUpBias: 0.45,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CHEFS_KISS } },
  },
  {
    id: 'timeOutT',
    label: 'Time Out (T-Sign)',
    category: 'social',
    summary: 'Flat palm placed across upright fingertips in classic sports T-sign',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmDown',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'neutral',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },

  // ── THINK ──────────────────────────────────────────────────────────────────
  {
    id: 'scratchHead',
    label: 'Scratch Head (Confused)',
    category: 'think',
    summary: 'Puzzled head tilt while fingers scratch near the crown/side pin',
    defaultDurationSec: 2.0,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'natural',
    suggestedExpressionId: 'confused',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'crown',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        localOffsetM: [-0.045, -0.02, -0.02],
        motionKind: 'scratch',
        motionAmpM: 0.022,
        motionCycles: 4.5,
        fingerUpBias: 0.2,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_SCRATCH } },
  },
  {
    id: 'strokeChin',
    label: 'Stroke Chin (Thought)',
    category: 'think',
    summary: 'Contemplative thumb-and-index chin stroke locked to chin pin',
    defaultDurationSec: 2.1,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'gentle',
    suggestedExpressionId: 'confused',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'chin',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        motionKind: 'rub',
        motionAmpM: 0.014,
        motionCycles: 2,
        fingerUpBias: 0.35,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CHIN_PINCH } },
  },
  {
    id: 'discoveryFinger',
    label: 'Finger in Air ("Aha!")',
    category: 'think',
    summary: 'Sudden eureka moment — palm-inward index finger pops straight up',
    defaultDurationSec: 1.5,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'excited',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_POINT } },
  },
  {
    id: 'chinOnPressedHands',
    label: 'Chin on Pressed Hands',
    category: 'think',
    summary: 'Steepled flat hands pressed together beneath chin pin in deep thought',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'neutral',
    hasTwoHands: true,
    pinTargets: {
      left: {
        anchorId: 'chin',
        palmMode: 'palmInward',
        extraClearanceM: 0.018,
        localOffsetM: [0.025, -0.02, 0.01],
        fingerUpBias: 0.75,
      },
      right: {
        anchorId: 'chin',
        palmMode: 'palmInward',
        extraClearanceM: 0.018,
        localOffsetM: [-0.025, -0.02, 0.01],
        fingerUpBias: 0.75,
      },
    },
    defaultHands: { left: { ...HAND_FLAT_PRESSED }, right: { ...HAND_FLAT_PRESSED } },
  },
  {
    id: 'ponderSupportElbow',
    label: 'Chin on Hand + Elbow Support',
    category: 'think',
    summary: 'Classic thinker — right hand cradling chin pin, left arm propping elbow',
    defaultDurationSec: 2.2,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'heavy',
    suggestedExpressionId: 'confused',
    hasTwoHands: true,
    pinTargets: {
      right: {
        anchorId: 'chin',
        palmMode: 'palmToPin',
        extraClearanceM: 0.012,
        fingerUpBias: 0.45,
      },
    },
    defaultHands: { left: { ...HAND_CUPPED }, right: { ...HAND_CHIN_PINCH } },
  },
  {
    id: 'shrugIDK',
    label: 'Outstretched Shrug ("I Don\'t Know")',
    category: 'think',
    summary: 'Shoulders hike while both open palms turn upward wide to the sides',
    defaultDurationSec: 1.6,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmUp',
    defaultCurvePreset: 'natural',
    suggestedExpressionId: 'confused',
    hasTwoHands: true,
    defaultHands: { left: { ...HAND_OPEN, splay: 0.22 }, right: { ...HAND_OPEN, splay: 0.22 } },
  },
  {
    id: 'cupEar',
    label: 'Cup Ear ("What Did You Say?")',
    category: 'think',
    summary: 'Cupped hand curves behind ear pin while leaning head in to listen',
    defaultDurationSec: 1.9,
    defaultLoop: false,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmToPin',
    defaultCurvePreset: 'natural',
    suggestedExpressionId: 'confused',
    hasTwoHands: false,
    pinTargets: {
      right: {
        anchorId: 'rightEar',
        palmMode: 'palmToPin',
        extraClearanceM: 0.018,
        localOffsetM: [-0.015, 0, -0.025],
        fingerUpBias: 0.85,
      },
    },
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_CUPPED } },
  },
  {
    id: 'fingerWag',
    label: 'Finger Wag ("No, No, No")',
    category: 'think',
    summary: 'Upright index finger wags briskly side-to-side with disapproving head shake',
    defaultDurationSec: 1.6,
    defaultLoop: true,
    defaultBodyMask: 'upperBody',
    palmMode: 'palmInward',
    defaultCurvePreset: 'snappy',
    suggestedExpressionId: 'angry',
    hasTwoHands: false,
    defaultHands: { left: { ...HAND_RELAXED }, right: { ...HAND_POINT } },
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

export function resolveGestureCurveFeel(
  params: StoryGestureDesignerParams,
  def: StoryGesturePresetDef
): StoryGestureCurveFeel {
  const basePreset: StoryGestureCurvePresetId =
    params.curvePreset ?? def.defaultCurvePreset ?? 'natural';
  return createCurveFeelFromPreset(basePreset, {
    anticipation: params.anticipation,
    snapOvershoot: params.snapOvershoot,
    followThrough: params.followThrough,
    holdRatio: params.holdRatio,
    humanize: params.humanize ?? true,
    headLead: params.headLead ?? true,
  });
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
  const defaultFeel = createCurveFeelFromPreset(def.defaultCurvePreset ?? 'natural');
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
    curvePreset: defaultFeel.curvePreset,
    anticipation: defaultFeel.anticipation,
    snapOvershoot: defaultFeel.snapOvershoot,
    followThrough: defaultFeel.followThrough,
    holdRatio: defaultFeel.holdRatio,
    useCharacterPins: true,
    humanize: true,
    headLead: true,
    includeExpression: false,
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

const GESTURE_SCULPT_MIRROR_PAIRS: ReadonlyArray<
  readonly [keyof GesturePoseSculptDelta, keyof GesturePoseSculptDelta, 1 | -1]
> = [
  ['rightShoulderRx', 'leftShoulderRx', 1],
  ['rightShoulderRy', 'leftShoulderRy', -1],
  ['rightShoulderRz', 'leftShoulderRz', -1],
  ['rightUpperArmRx', 'leftUpperArmRx', 1],
  ['rightUpperArmRy', 'leftUpperArmRy', -1],
  ['rightUpperArmRz', 'leftUpperArmRz', -1],
  ['rightLowerArmRx', 'leftLowerArmRx', 1],
  ['rightLowerArmRy', 'leftLowerArmRy', -1],
  ['rightLowerArmRz', 'leftLowerArmRz', -1],
  ['rightHandRx', 'leftHandRx', 1],
  ['rightHandRy', 'leftHandRy', -1],
  ['rightHandRz', 'leftHandRz', -1],
];

/** Mirrors a GesturePoseSculptDelta across the sagittal plane (swaps L↔R arms/shoulders/wrists, flips yaw/roll). */
export function mirrorGestureSculptDelta(
  delta: GesturePoseSculptDelta
): GesturePoseSculptDelta {
  const out: GesturePoseSculptDelta = {};
  for (const [rightKey, leftKey, sign] of GESTURE_SCULPT_MIRROR_PAIRS) {
    const rVal = delta[rightKey];
    const lVal = delta[leftKey];
    if (typeof lVal === 'number' && Math.abs(lVal) > 0.05) {
      out[rightKey] = Math.round(lVal * sign * 10) / 10;
    }
    if (typeof rVal === 'number' && Math.abs(rVal) > 0.05) {
      out[leftKey] = Math.round(rVal * sign * 10) / 10;
    }
  }
  if (typeof delta.headRx === 'number' && Math.abs(delta.headRx) > 0.05) {
    out.headRx = Math.round(delta.headRx * 10) / 10;
  }
  if (typeof delta.headRy === 'number' && Math.abs(delta.headRy) > 0.05) {
    out.headRy = Math.round(-delta.headRy * 10) / 10;
  }
  if (typeof delta.headRz === 'number' && Math.abs(delta.headRz) > 0.05) {
    out.headRz = Math.round(-delta.headRz * 10) / 10;
  }
  if (typeof delta.torsoLean === 'number' && Math.abs(delta.torsoLean) > 0.05) {
    out.torsoLean = Math.round(delta.torsoLean * 10) / 10;
  }
  if (typeof delta.torsoTwist === 'number' && Math.abs(delta.torsoTwist) > 0.05) {
    out.torsoTwist = Math.round(-delta.torsoTwist * 10) / 10;
  }
  return out;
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

export type GestureBodyZone = 'head' | 'torso' | 'leftArm' | 'rightArm' | 'legs';

export type GestureBodyZones = Record<GestureBodyZone, boolean>;

export const DEFAULT_GESTURE_BODY_ZONES: GestureBodyZones = {
  head: true,
  torso: true,
  leftArm: true,
  rightArm: true,
  legs: false,
};

export function bodyZonesFromMask(mask: StoryAnimLayerMask): GestureBodyZones {
  switch (mask) {
    case 'armsOnly':
      return { head: false, torso: false, leftArm: true, rightArm: true, legs: false };
    case 'headFace':
      return { head: true, torso: false, leftArm: false, rightArm: false, legs: false };
    case 'legsOnly':
      return { head: false, torso: false, leftArm: false, rightArm: false, legs: true };
    case 'fullBody':
      return { head: true, torso: true, leftArm: true, rightArm: true, legs: true };
    case 'upperBody':
    default:
      return { head: true, torso: true, leftArm: true, rightArm: true, legs: false };
  }
}

export function maskFromBodyZones(zones: GestureBodyZones): StoryAnimLayerMask {
  const { head, torso, leftArm, rightArm, legs } = zones;
  if (legs && (head || torso || leftArm || rightArm)) return 'fullBody';
  if (legs && !head && !torso && !leftArm && !rightArm) return 'legsOnly';
  if (head && !torso && !leftArm && !rightArm && !legs) return 'headFace';
  if ((leftArm || rightArm) && !head && !torso && !legs) return 'armsOnly';
  return 'upperBody';
}

export function resolveGestureBodyZones(
  params: Pick<StoryGestureDesignerParams, 'bodyZones' | 'defaultBodyMask'>,
  override?: GestureBodyZones | null
): GestureBodyZones {
  if (override) return override;
  if (params.bodyZones) return params.bodyZones;
  if (params.defaultBodyMask) return bodyZonesFromMask(params.defaultBodyMask);
  return { ...DEFAULT_GESTURE_BODY_ZONES };
}

export function classifyGestureBoneZone(role: string): GestureBodyZone | null {
  const r = role.toLowerCase();
  if (r === 'neck' || r === 'head' || r.includes('jaw')) return 'head';
  if (r === 'hips' || r === 'pelvis' || r === 'root' || r.includes('spine') || r.includes('chest') || r.includes('torso')) {
    return 'torso';
  }
  if (
    r.includes('leftshoulder') ||
    r.includes('leftarm') ||
    r.includes('leftupperarm') ||
    r.includes('leftlowerarm') ||
    r.includes('leftforearm') ||
    r.includes('lefthand') ||
    r.includes('leftclavicle')
  ) {
    return 'leftArm';
  }
  if (
    r.includes('rightshoulder') ||
    r.includes('rightarm') ||
    r.includes('rightupperarm') ||
    r.includes('rightlowerarm') ||
    r.includes('rightforearm') ||
    r.includes('righthand') ||
    r.includes('rightclavicle')
  ) {
    return 'rightArm';
  }
  if (
    r.includes('leg') ||
    r.includes('thigh') ||
    r.includes('knee') ||
    r.includes('calf') ||
    r.includes('shin') ||
    r.includes('ankle') ||
    r.includes('foot') ||
    r.includes('toe')
  ) {
    return 'legs';
  }
  return null;
}

export function filterGestureFrameByBodyZones(
  bones: Record<string, BonePoseAngles>,
  hipsOffsetY: number,
  handPoses: KeyframeHandPoses,
  zones: GestureBodyZones,
  mode: 'zero' | 'omit'
): {
  bones: Record<string, BonePoseAngles>;
  hipsOffsetY: number;
  handPoses: KeyframeHandPoses;
} {
  const outBones: Record<string, BonePoseAngles> = {};
  for (const [role, angles] of Object.entries(bones)) {
    const zone = classifyGestureBoneZone(role);
    const enabled = zone ? Boolean(zones[zone]) : true;
    if (enabled) {
      outBones[role] = angles;
    } else if (mode === 'zero') {
      outBones[role] = [0, 0, 0];
    }
  }
  const outHands: KeyframeHandPoses = {};
  if (zones.leftArm && handPoses.left) outHands.left = handPoses.left;
  if (zones.rightArm && handPoses.right) outHands.right = handPoses.right;
  return {
    bones: outBones,
    hipsOffsetY: zones.torso ? hipsOffsetY : 0,
    handPoses: outHands,
  };
}

/**
 * Overlays only the enabled GestureBodyZones from a gesture frame onto a sampled base walk pose.
 * Any muted zone (e.g., Torso, Head, or Legs) keeps the live walk cycle's rotation & hip bounce.
 */
export function composeGestureFrameOverWalkBase(opts: {
  gestureFrame: EvaluatedGestureFrame;
  walkBones: Record<string, BonePoseAngles>;
  walkHipsOffsetY?: number;
  walkHandPoses?: KeyframeHandPoses;
  zones: GestureBodyZones;
}): {
  bones: Record<string, BonePoseAngles>;
  hipsOffsetY: number;
  handPoses: KeyframeHandPoses;
} {
  const { gestureFrame, walkBones, walkHipsOffsetY = 0, walkHandPoses, zones } = opts;
  const mergedBones: Record<string, BonePoseAngles> = { ...walkBones };
  for (const [role, angles] of Object.entries(gestureFrame.bones)) {
    const zone = classifyGestureBoneZone(role);
    if (!zone || zones[zone]) {
      mergedBones[role] = angles;
    }
  }
  const mergedHands: KeyframeHandPoses = {};
  if (zones.leftArm && gestureFrame.handPoses.left) {
    mergedHands.left = gestureFrame.handPoses.left;
  } else if (walkHandPoses?.left) {
    mergedHands.left = walkHandPoses.left;
  }
  if (zones.rightArm && gestureFrame.handPoses.right) {
    mergedHands.right = gestureFrame.handPoses.right;
  } else if (walkHandPoses?.right) {
    mergedHands.right = walkHandPoses.right;
  }
  return {
    bones: mergedBones,
    hipsOffsetY: zones.torso ? gestureFrame.hipsOffsetY : walkHipsOffsetY,
    handPoses: mergedHands,
  };
}

export interface EvaluatedGestureFrame {
  bones: Record<string, BonePoseAngles>;
  hipsOffsetY: number;
  handPoses: KeyframeHandPoses;
  phaseLabel: string;
  /** True when calibrated character magnetic pin IK was applied to at least one arm */
  usedPinSolver?: boolean;
  /** Suggested facial expression ID if `includeExpression` is enabled */
  suggestedExpressionId?: string;
}

/**
 * Evaluates a procedural acting gesture at normalized time u (0..1) using the
 * exact character-space Euler bone convention shared by Action Designer and
 * ProceduralRigAnimator:
 * - UpperArm rx < 0 lifts arm forward & overhead; LowerArm rx < 0 bends elbow.
 * - LeftUpperArm rz > 0 spreads outward, rz < 0 brings across chest.
 * - RightUpperArm rz < 0 spreads outward, rz > 0 brings across chest.
 *
 * Enhanced with:
 * - Motion Curve presets + Realism sliders (Anticipation, Snap/Overshoot, Follow-Through, Hold)
 * - Head-Leads-Hand & Humanize L/R micro-acting
 * - Calibrated Magnetic Pin IK + Palm Orientation + Muzzle Avoidance when `pinSnapshot` is provided
 */
export function evaluateGestureDesignerFrame(opts: {
  params: StoryGestureDesignerParams;
  u: number;
  mirror?: boolean;
  draftSculptDelta?: GesturePoseSculptDelta | null;
  customPresets?: StoryGesturePresetDef[];
  pinSnapshot?: GestureRigPinSnapshot | null;
  /** Override active body zones (defaults to params.bodyZones or params.defaultBodyMask) */
  bodyZones?: GestureBodyZones | null;
  /** When true (used when baking for timeline layering), omit disabled bone keys instead of zeroing them */
  omitMutedBones?: boolean;
}): EvaluatedGestureFrame {
  const {
    params,
    mirror = false,
    draftSculptDelta,
    customPresets,
    pinSnapshot,
    bodyZones,
    omitMutedBones = false,
  } = opts;
  const def = getGesturePresetById(params.gestureId, customPresets);
  const u = clampNum(opts.u, 0, 1);
  const amp = clampNum(params.intensity ?? 1, 0.4, 1.6);

  const feel = resolveGestureCurveFeel(params, def);
  const curve = evaluateGestureEnvelope(u, feel, Boolean(def.hasTwoHands));

  const env = curve.armWeight;
  const holdEnv = curve.armWeight;
  const fastEnv = curve.armWeight;
  const headEnv = curve.headWeight;
  const wristLag = curve.wristWeight;
  const leftEnv = curve.leftArmWeight;
  const rightEnv = curve.rightArmWeight;
  const tremorDeg = curve.tremor * 4.5 * amp;
  const phaseLabel = curve.phaseLabel;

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
  let usedPinSolver = false;
  let pinSolvedLeft = false;
  let pinSolvedRight = false;

  const hasUploadedMotion = Boolean(
    params.uploadedMotion && params.uploadedMotion.keyframes.length > 0
  );

  // Helpers scaled by intensity & curve envelope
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
          const dot = Math.min(1, Math.abs(qBone.w));
          const halfAngle = Math.acos(dot);
          if (halfAngle > 1e-4) {
            const sign = qBone.w < 0 ? -1 : 1;
            const sinH = Math.sin(halfAngle);
            const ax = (qBone.x * sign) / sinH;
            const ay = (qBone.y * sign) / sinH;
            const az = (qBone.z * sign) / sinH;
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
        bones.spine = b(s(8) + beat1 * 4 * curve.contactWeight * amp, beat2 * 7 * curve.contactWeight * amp, 0);
        bones.chest = b(s(6), beat1 * 9 * curve.contactWeight * amp, beat2 * 4 * curve.contactWeight * amp);
        bones.head = b(s(-5, headEnv) + beat1 * 7 * curve.contactWeight * amp, -beat2 * 8 * curve.contactWeight * amp, beat1 * 5 * curve.contactWeight * amp);
        bones.rightUpperArm = b(s(-62 + beat1 * 22, rightEnv), s(16, rightEnv), s(-20 - beat2 * 10, rightEnv));
        bones.rightLowerArm = b(s(-82 + beat1 * 18, rightEnv), s(-22, rightEnv), 0);
        bones.rightHand = b(beat1 * 18 * wristLag * amp, 0, beat2 * 10 * wristLag * amp);
        bones.leftUpperArm = b(s(-52 - beat2 * 20, leftEnv), s(-14, leftEnv), s(24 + beat1 * 12, leftEnv));
        bones.leftLowerArm = b(s(-78 - beat2 * 16, leftEnv), s(26, leftEnv), 0);
        bones.leftHand = b(-beat2 * 16 * wristLag * amp, 0, 0);
        break;
      }

      case 'victoryFist': {
        const pump = Math.sin(clampNum((u - 0.14) / 0.65, 0, 1) * Math.PI * 2);
        const lift = fastEnv;
        hipsOffsetY = 0.03 * curve.contactWeight * amp;
        bones.spine = b(s(-8, lift), s(-6, lift), s(4, lift));
        bones.chest = b(s(-10, lift), s(-8, lift), 0);
        bones.head = b(s(-16, headEnv), s(-6, headEnv), s(-5, headEnv));
        bones.rightShoulder = b(0, 0, s(-16, lift));
        bones.rightUpperArm = b(s(-158 + pump * 16, lift), s(16, lift), s(-18, lift));
        bones.rightLowerArm = b(s(-28 - Math.max(0, -pump) * 28, lift), s(22, lift), 0);
        bones.rightHand = b(s(-6, wristLag), s(14, wristLag), 0);
        bones.leftUpperArm = b(s(-32, lift), s(-12, lift), s(22, lift));
        bones.leftLowerArm = b(s(-68, lift), 0, 0);
        break;
      }

      case 'clapping': {
        const clap = Math.abs(Math.sin(u * Math.PI * 6));
        const openW = clap;
        bones.chest = b(s(5), 0, 0);
        bones.head = b(s(4, headEnv) + Math.sin(u * tau * 3) * 4 * curve.contactWeight * amp, 0, 0);
        bones.rightUpperArm = b(s(-56, rightEnv), s(34 - openW * 16, rightEnv), s(24 - openW * 18, rightEnv));
        bones.rightLowerArm = b(s(-86, rightEnv), s(42 - openW * 12, rightEnv), 0);
        bones.rightHand = b(s(-10, wristLag), 0, s(12, wristLag));
        bones.leftUpperArm = b(s(-54, leftEnv), s(-34 + openW * 16, leftEnv), s(-24 + openW * 18, leftEnv));
        bones.leftLowerArm = b(s(-84, leftEnv), s(-42 + openW * 12, leftEnv), 0);
        bones.leftHand = b(s(-10, wristLag), 0, s(-12, wristLag));
        break;
      }

      case 'defeatFist': {
        // Wind-up high -> crisp downward palm-inward scoop across body ("Darn, I missed!") -> slumped settle
        const windUp = smoothstep((u - 0.03) / 0.22) * (1 - smoothstep((u - 0.3) / 0.14));
        const scoop = smoothstep((u - 0.28) / 0.2) * (1 - smoothstep((u - 0.78) / 0.2));
        const scoopArc = Math.sin(clampNum((u - 0.28) / 0.26, 0, 1) * Math.PI);
        hipsOffsetY = -0.048 * scoop * amp;
        bones.spine = b(s(-6, windUp) + s(18, scoop), s(-8, scoop), 0);
        bones.chest = b(s(-4, windUp) + s(14, scoop), s(-14, scoop), 0);
        bones.head = b(s(-8, windUp) + s(24, scoop), s(10, scoop), s(-6, scoop));
        // Right fist starts high-out, scoops downward & across torso palm-inward
        bones.rightUpperArm = b(
          s(-96, windUp) + s(-24, scoop) + scoopArc * -18 * amp,
          s(28, scoop),
          s(-26, windUp) + s(26, scoop)
        );
        bones.rightLowerArm = b(
          s(-98, windUp) + s(-78, scoop) - scoopArc * 22 * amp,
          s(36, scoop),
          0
        );
        bones.rightHand = b(s(14, scoop), s(18, scoop), 0);
        bones.leftUpperArm = b(s(-18, scoop), 0, s(14, scoop));
        bones.leftLowerArm = b(s(-32, scoop), 0, 0);
        break;
      }

      case 'threateningFist': {
        const shake = Math.sin(u * tau * 5);
        bones.spine = b(s(12), s(-10), 0);
        bones.chest = b(s(10), s(-12), 0);
        bones.head = b(s(-6, headEnv) + shake * 3 * curve.contactWeight * amp, s(14, headEnv), 0);
        bones.rightUpperArm = b(s(-98 + shake * 12), s(14), s(-10 + shake * 6));
        bones.rightLowerArm = b(s(-82 + shake * 18), s(18), 0);
        bones.rightHand = b(shake * 14 * wristLag * amp, s(12, wristLag), 0);
        bones.leftUpperArm = b(s(-26), 0, s(16));
        bones.leftLowerArm = b(s(-52), 0, 0);
        break;
      }

      case 'armsCrossed': {
        const breathe = Math.sin(u * tau * 1.5) * 2.5 * curve.contactWeight * amp;
        bones.chest = b(s(-4, holdEnv) + breathe * 0.5, s(-6, holdEnv), 0);
        bones.head = b(s(6, headEnv), s(8, headEnv), s(-6, headEnv));
        bones.rightUpperArm = b(s(-34, rightEnv), s(42, rightEnv), s(28, rightEnv));
        bones.rightLowerArm = b(s(-108, rightEnv), s(38, rightEnv), 0);
        bones.leftUpperArm = b(s(-42, leftEnv), s(-44, leftEnv), s(-28, leftEnv));
        bones.leftLowerArm = b(s(-104, leftEnv), s(-36, leftEnv), 0);
        break;
      }

      case 'handOnHeart': {
        const nod = Math.sin(clampNum((u - 0.22) / 0.55, 0, 1) * Math.PI);
        bones.chest = b(s(6, holdEnv), s(5, holdEnv), 0);
        bones.head = b(s(8 + nod * 10, headEnv), s(-4, headEnv), s(5, headEnv));
        bones.rightUpperArm = b(s(-44, holdEnv), s(44, holdEnv), s(32, holdEnv));
        bones.rightLowerArm = b(s(-116, holdEnv), s(34, holdEnv), 0);
        bones.rightHand = b(s(14, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-10, holdEnv), 0, s(8, holdEnv));
        bones.leftLowerArm = b(s(-22, holdEnv), 0, 0);
        break;
      }

      case 'fistsOnHips': {
        const sass = Math.sin(u * tau * 1.5) * 2.5 * curve.contactWeight * amp;
        bones.spine = b(s(-6, holdEnv), s(-6, holdEnv), s(4, holdEnv) + sass * 0.4);
        bones.chest = b(s(-8, holdEnv), s(-6, holdEnv), s(-3, holdEnv));
        bones.head = b(s(-4, headEnv), s(10, headEnv), s(-9, headEnv) + sass * 0.5);
        bones.rightShoulder = b(0, 0, s(-6, rightEnv));
        bones.leftShoulder = b(0, 0, s(6, leftEnv));
        bones.rightUpperArm = b(s(12, rightEnv), s(28, rightEnv), s(-46, rightEnv));
        bones.rightLowerArm = b(s(-86, rightEnv), s(44, rightEnv), s(18, rightEnv));
        bones.rightHand = b(s(12, wristLag), s(20, wristLag), 0);
        bones.leftUpperArm = b(s(12, leftEnv), s(-28, leftEnv), s(46, leftEnv));
        bones.leftLowerArm = b(s(-86, leftEnv), s(-44, leftEnv), s(-18, leftEnv));
        bones.leftHand = b(s(12, wristLag), s(-20, wristLag), 0);
        break;
      }

      case 'heartClutch': {
        const gasp = Math.sin(clampNum((u - 0.08) / 0.35, 0, 1) * Math.PI);
        hipsOffsetY = 0.018 * gasp * amp;
        bones.spine = b(s(-10, holdEnv) - gasp * 4 * amp, 0, 0);
        bones.chest = b(s(-10, holdEnv), s(6, holdEnv), 0);
        bones.head = b(s(-12, headEnv), s(-6, headEnv), s(7, headEnv));
        bones.rightShoulder = b(0, 0, s(-12, rightEnv));
        bones.leftShoulder = b(0, 0, s(12, leftEnv));
        bones.rightUpperArm = b(s(-46, rightEnv), s(44, rightEnv), s(32, rightEnv));
        bones.rightLowerArm = b(s(-118, rightEnv), s(36, rightEnv), 0);
        bones.rightHand = b(s(12, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-40, leftEnv), s(-40, leftEnv), s(-28, leftEnv));
        bones.leftLowerArm = b(s(-112, leftEnv), s(-34, leftEnv), 0);
        bones.leftHand = b(s(10, wristLag), 0, 0);
        break;
      }

      case 'dustOffShoulders': {
        const brush = Math.sin(u * tau * 2.5);
        bones.spine = b(s(-4, holdEnv), s(10, holdEnv), 0);
        bones.chest = b(s(-5, holdEnv), s(12, holdEnv), s(-4, holdEnv));
        bones.head = b(s(6, headEnv), s(20, headEnv), s(-8, headEnv));
        bones.rightUpperArm = b(s(-58 + brush * 10, holdEnv), s(52 + brush * 12, holdEnv), s(38, holdEnv));
        bones.rightLowerArm = b(s(-116 + brush * 16, holdEnv), s(34, holdEnv), 0);
        bones.rightHand = b(s(8) + brush * 22 * wristLag * amp, 0, brush * 14 * wristLag * amp);
        bones.leftUpperArm = b(s(-8, holdEnv), 0, s(12, holdEnv));
        bones.leftLowerArm = b(s(-18, holdEnv), 0, 0);
        break;
      }

      case 'fistPoundPalm': {
        // Two decisive impacts of right fist into open left palm at u≈0.34 and u≈0.64
        const strike1 = Math.sin(clampNum((u - 0.16) / 0.24, 0, 1) * Math.PI);
        const strike2 = Math.sin(clampNum((u - 0.48) / 0.24, 0, 1) * Math.PI);
        const cockBack = Math.max(strike1, strike2);
        bones.spine = b(s(8, holdEnv), s(-6, holdEnv), 0);
        bones.chest = b(s(8, holdEnv), s(-8, holdEnv), 0);
        bones.head = b(s(6, headEnv) + (1 - cockBack) * 6 * curve.contactWeight * amp, s(8, headEnv), 0);
        bones.leftUpperArm = b(s(-54, leftEnv), s(-34, leftEnv), s(-20, leftEnv));
        bones.leftLowerArm = b(s(-92, leftEnv), s(-52, leftEnv), 0);
        bones.leftHand = b(s(-14, wristLag), s(-24, wristLag), 0);
        bones.rightUpperArm = b(
          s(-56 - cockBack * 20, rightEnv),
          s(34 - cockBack * 16, rightEnv),
          s(20 - cockBack * 20, rightEnv)
        );
        bones.rightLowerArm = b(s(-96 + cockBack * 18, rightEnv), s(32, rightEnv), 0);
        bones.rightHand = b(s(-8, wristLag), 0, 0);
        break;
      }

      case 'airQuotes': {
        const quoteCurl = Math.sin(u * tau * 4);
        bones.chest = b(s(-4, holdEnv), 0, 0);
        bones.head = b(s(-4, headEnv), s(8, headEnv), s(10, headEnv) + quoteCurl * 3 * curve.contactWeight * amp);
        bones.rightUpperArm = b(s(-74, rightEnv), s(-10, rightEnv), s(-34, rightEnv));
        bones.rightLowerArm = b(s(-108 + quoteCurl * 8, rightEnv), s(-28, rightEnv), 0);
        bones.rightHand = b(s(-14) + quoteCurl * 18 * wristLag * amp, 0, 0);
        bones.leftUpperArm = b(s(-74, leftEnv), s(10, leftEnv), s(34, leftEnv));
        bones.leftLowerArm = b(s(-108 + quoteCurl * 8, leftEnv), s(28, leftEnv), 0);
        bones.leftHand = b(s(-14) + quoteCurl * 18 * wristLag * amp, 0, 0);
        break;
      }

      case 'fearCoverEyes':
      case 'fearCoverEyesClosed': {
        const shiver =
          Math.sin(u * tau * (params.gestureId === 'fearCoverEyes' ? 7 : 5)) *
          (params.gestureId === 'fearCoverEyes' ? 2.5 : 1.8) *
          curve.contactWeight *
          amp;
        hipsOffsetY = -0.04 * curve.contactWeight * amp;
        bones.spine = b(s(-10, holdEnv), 0, shiver * 0.5);
        bones.chest = b(s(12, holdEnv), 0, shiver);
        bones.head = b(s(12, headEnv), shiver * 1.5, s(-6, headEnv));
        bones.leftShoulder = b(0, 0, s(14, leftEnv));
        bones.rightShoulder = b(0, 0, s(-14, rightEnv));
        bones.rightUpperArm = b(s(-102, rightEnv), s(30, rightEnv), s(20, rightEnv));
        bones.rightLowerArm = b(s(-128, rightEnv), s(30, rightEnv), 0);
        bones.rightHand = b(s(-12, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-102, leftEnv), s(-30, leftEnv), s(-20, leftEnv));
        bones.leftLowerArm = b(s(-128, leftEnv), s(-30, leftEnv), 0);
        bones.leftHand = b(s(-12, wristLag), 0, 0);
        break;
      }

      case 'handsOnCheeks': {
        hipsOffsetY = 0.015 * curve.contactWeight * amp;
        bones.spine = b(s(-8, holdEnv), 0, 0);
        bones.chest = b(s(-6, holdEnv), 0, 0);
        bones.head = b(s(-10, headEnv), 0, s(4, headEnv));
        bones.leftShoulder = b(0, 0, s(12, leftEnv));
        bones.rightShoulder = b(0, 0, s(-12, rightEnv));
        bones.rightUpperArm = b(s(-94, rightEnv), s(16, rightEnv), s(-26, rightEnv));
        bones.rightLowerArm = b(s(-126, rightEnv), s(24, rightEnv), 0);
        bones.rightHand = b(s(-8, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-94, leftEnv), s(-16, leftEnv), s(26, leftEnv));
        bones.leftLowerArm = b(s(-126, leftEnv), s(-24, leftEnv), 0);
        bones.leftHand = b(s(-8, wristLag), 0, 0);
        break;
      }

      case 'coverEars': {
        const wince = Math.sin(u * tau * 4) * 2.5 * curve.contactWeight * amp;
        hipsOffsetY = -0.03 * curve.contactWeight * amp;
        bones.spine = b(s(8, holdEnv), 0, wince * 0.4);
        bones.chest = b(s(10, holdEnv), 0, 0);
        bones.head = b(s(14, headEnv), wince * 1.4, s(-8, headEnv));
        bones.leftShoulder = b(0, 0, s(18, leftEnv));
        bones.rightShoulder = b(0, 0, s(-18, rightEnv));
        bones.rightUpperArm = b(s(-112, rightEnv), s(10, rightEnv), s(-42, rightEnv));
        bones.rightLowerArm = b(s(-128, rightEnv), s(22, rightEnv), 0);
        bones.rightHand = b(s(-8, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-112, leftEnv), s(-10, leftEnv), s(42, leftEnv));
        bones.leftLowerArm = b(s(-128, leftEnv), s(-22, leftEnv), 0);
        bones.leftHand = b(s(-8, wristLag), 0, 0);
        break;
      }

      case 'disgustCoverMouth': {
        bones.spine = b(s(-10, holdEnv), s(-10, holdEnv), 0);
        bones.chest = b(s(-8, holdEnv), s(-12, holdEnv), s(5, holdEnv));
        bones.head = b(s(-6, headEnv), s(-18, headEnv), s(10, headEnv));
        bones.rightUpperArm = b(s(-86, rightEnv), s(36, rightEnv), s(26, rightEnv));
        bones.rightLowerArm = b(s(-128, rightEnv), s(24, rightEnv), 0);
        bones.leftUpperArm = b(s(-42, leftEnv), s(-12, leftEnv), s(28, leftEnv));
        bones.leftLowerArm = b(s(-32, leftEnv), 0, 0);
        bones.leftHand = b(s(-36, wristLag), 0, 0);
        break;
      }

      case 'yawnCoverMouth': {
        const yawnPeak = Math.sin(clampNum((u - 0.12) / 0.72, 0, 1) * Math.PI);
        bones.spine = b(s(-8 * yawnPeak, 1), 0, 0);
        bones.chest = b(s(-10 * yawnPeak, 1), 0, 0);
        bones.head = b(s(-14 * yawnPeak, 1), s(5, headEnv), s(-6, headEnv));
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
        bones.head = b(s(-8, headEnv), s(-18, headEnv), s(10, headEnv));
        bones.rightUpperArm = b(s(-78), s(24 + wave * 16), s(14 - wave * 16));
        bones.rightLowerArm = b(s(-104 + wave * 14), s(-20 + wave * 28), 0);
        bones.rightHand = b(s(-12, wristLag), 0, wave * 28 * wristLag * amp);
        bones.leftUpperArm = b(s(-12), 0, s(12));
        bones.leftLowerArm = b(s(-26), 0, 0);
        break;
      }

      case 'pinchNoseStink': {
        const wave = Math.sin(u * tau * 3.5);
        bones.spine = b(s(-10, holdEnv), s(-8, holdEnv), 0);
        bones.chest = b(s(-8, holdEnv), s(-10, holdEnv), s(5, holdEnv));
        bones.head = b(s(-8, headEnv), s(-14, headEnv), s(10, headEnv));
        // Left hand pinches nose
        bones.leftUpperArm = b(s(-92, leftEnv), s(-34, leftEnv), s(-22, leftEnv));
        bones.leftLowerArm = b(s(-128, leftEnv), s(-24, leftEnv), 0);
        bones.leftHand = b(s(-8, wristLag), 0, 0);
        // Right hand waves stink away
        bones.rightUpperArm = b(s(-74, rightEnv), s(10 + wave * 16, rightEnv), s(-24 - wave * 18, rightEnv));
        bones.rightLowerArm = b(s(-62 + wave * 22, rightEnv), s(-24 + wave * 24, rightEnv), 0);
        bones.rightHand = b(s(-14, wristLag), 0, wave * 32 * wristLag * amp);
        break;
      }

      case 'laughCoverMouth': {
        const chuckle = Math.sin(u * tau * 5);
        bones.spine = b(s(8) + chuckle * 3 * curve.contactWeight * amp, 0, 0);
        bones.chest = b(s(6) + chuckle * 4 * curve.contactWeight * amp, s(4), 0);
        bones.head = b(s(-6, headEnv) - chuckle * 5 * curve.contactWeight * amp, s(6, headEnv), s(8, headEnv));
        bones.rightShoulder = b(0, 0, chuckle * 4 * curve.contactWeight * amp);
        bones.leftShoulder = b(0, 0, -chuckle * 4 * curve.contactWeight * amp);
        bones.rightUpperArm = b(s(-84), s(36), s(24));
        bones.rightLowerArm = b(s(-126), s(28), 0);
        bones.leftUpperArm = b(s(-32), s(-24), s(-14));
        bones.leftLowerArm = b(s(-82), s(-24), 0);
        break;
      }

      case 'shhhQuiet': {
        bones.spine = b(s(8, holdEnv), s(-4, holdEnv), 0);
        bones.chest = b(s(6, holdEnv), s(-4, holdEnv), 0);
        bones.head = b(s(4, headEnv), s(4, headEnv), s(-5, headEnv));
        bones.rightUpperArm = b(s(-88, holdEnv), s(34, holdEnv), s(22, holdEnv));
        bones.rightLowerArm = b(s(-124, holdEnv), s(26, holdEnv), 0);
        bones.rightHand = b(s(-10, wristLag), s(16, wristLag), 0);
        bones.leftUpperArm = b(s(-12, holdEnv), 0, s(10, holdEnv));
        bones.leftLowerArm = b(s(-24, holdEnv), 0, 0);
        break;
      }

      case 'bellyFull': {
        const pat = 0.5 - 0.5 * Math.cos(u * tau * 3);
        bones.spine = b(s(-12), 0, 0);
        bones.chest = b(s(-10), 0, 0);
        bones.head = b(s(-6, headEnv), Math.sin(u * tau * 1.5) * 6 * curve.contactWeight * amp, s(5, headEnv));
        bones.rightUpperArm = b(s(-26 - pat * 8, rightEnv), s(28, rightEnv), s(18, rightEnv));
        bones.rightLowerArm = b(s(-88 + pat * 16, rightEnv), s(36, rightEnv), 0);
        bones.rightHand = b(s(12 + pat * 14, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-24 - pat * 5, leftEnv), s(-26, leftEnv), s(-18, leftEnv));
        bones.leftLowerArm = b(s(-86 + pat * 10, leftEnv), s(-36, leftEnv), 0);
        bones.leftHand = b(s(12 + pat * 8, wristLag), 0, 0);
        break;
      }

      case 'hungryBellyRub': {
        const rubX = Math.cos(u * tau * 2.5);
        const rubY = Math.sin(u * tau * 2.5);
        bones.spine = b(s(4, holdEnv), 0, rubX * 2 * curve.contactWeight * amp);
        bones.chest = b(s(4, holdEnv), 0, 0);
        bones.head = b(s(-4, headEnv), rubX * 5 * curve.contactWeight * amp, s(8, headEnv));
        bones.rightUpperArm = b(s(-28 + rubY * 8, holdEnv), s(32 + rubX * 10, holdEnv), s(22 + rubX * 8, holdEnv));
        bones.rightLowerArm = b(s(-94 + rubY * 12, holdEnv), s(40, holdEnv), 0);
        bones.rightHand = b(s(14, wristLag), 0, rubX * 8 * wristLag * amp);
        bones.leftUpperArm = b(s(-10, holdEnv), 0, s(8, holdEnv));
        bones.leftLowerArm = b(s(-20, holdEnv), 0, 0);
        break;
      }

      case 'facepalm': {
        const shake = Math.sin(clampNum((u - 0.35) / 0.45, 0, 1) * tau * 1.5);
        bones.spine = b(s(10, holdEnv), 0, 0);
        bones.chest = b(s(8, holdEnv), 0, 0);
        bones.head = b(s(16, headEnv), shake * 12 * curve.contactWeight * amp, s(-6, headEnv));
        bones.rightUpperArm = b(s(-108, holdEnv), s(28, holdEnv), s(16, holdEnv));
        bones.rightLowerArm = b(s(-132, holdEnv), s(26, holdEnv), 0);
        bones.rightHand = b(s(-10, wristLag), 0, 0);
        break;
      }

      case 'stopPalm': {
        bones.spine = b(s(-6, holdEnv), s(10, holdEnv), 0);
        bones.chest = b(s(-4, holdEnv), s(12, holdEnv), 0);
        bones.head = b(s(-2, headEnv), s(-14, headEnv), 0);
        bones.rightUpperArm = b(s(-92, holdEnv), s(4, holdEnv), s(-8, holdEnv));
        bones.rightLowerArm = b(s(-12, holdEnv), s(-8, holdEnv), 0);
        bones.rightHand = b(s(-56, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-16, holdEnv), 0, s(12, holdEnv));
        bones.leftLowerArm = b(s(-32, holdEnv), 0, 0);
        break;
      }

      case 'thatsEnough': {
        // Open flat fingers-together hand turned down at wrist, rotating/slicing back & forth horizontally
        const slice = Math.sin(u * tau * 3.2);
        bones.spine = b(s(4, holdEnv), s(6, holdEnv), 0);
        bones.chest = b(s(4, holdEnv), s(8, holdEnv) + slice * 4 * curve.contactWeight * amp, 0);
        bones.head = b(s(4, headEnv), -slice * 12 * curve.contactWeight * amp, s(-4, headEnv));
        bones.rightUpperArm = b(s(-62, holdEnv), s(10 + slice * 22, holdEnv), s(-18 - slice * 18, holdEnv));
        bones.rightLowerArm = b(s(-56, holdEnv), s(-72, holdEnv), s(-10 - slice * 14, holdEnv));
        // Wrist turned down & sweeping horizontally side-to-side
        bones.rightHand = b(s(22, wristLag), s(slice * 26, wristLag), s(-slice * 24, wristLag));
        bones.leftUpperArm = b(s(-14, holdEnv), 0, s(10, holdEnv));
        bones.leftLowerArm = b(s(-26, holdEnv), 0, 0);
        break;
      }

      case 'calmDown': {
        const press = Math.sin(u * tau * 2.4);
        bones.spine = b(s(4, holdEnv) + press * 2.5 * curve.contactWeight * amp, 0, 0);
        bones.chest = b(s(4, holdEnv), 0, 0);
        bones.head = b(s(4, headEnv) + press * 3 * curve.contactWeight * amp, 0, s(4, headEnv));
        bones.rightUpperArm = b(s(-52 - press * 14, rightEnv), s(6, rightEnv), s(-20, rightEnv));
        bones.rightLowerArm = b(s(-58 + press * 20, rightEnv), s(-76, rightEnv), 0);
        bones.rightHand = b(s(-26 - press * 16, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-52 - press * 14, leftEnv), s(-6, leftEnv), s(20, leftEnv));
        bones.leftLowerArm = b(s(-58 + press * 20, leftEnv), s(76, leftEnv), 0);
        bones.leftHand = b(s(-26 - press * 16, wristLag), 0, 0);
        break;
      }

      case 'thumbsUp': {
        const nod = Math.sin(clampNum((u - 0.2) / 0.55, 0, 1) * Math.PI);
        bones.chest = b(s(-4, holdEnv), s(8, holdEnv), 0);
        bones.head = b(s(4 + nod * 10, headEnv), s(-8, headEnv), s(4, headEnv));
        bones.rightUpperArm = b(s(-64, holdEnv), s(8, holdEnv), s(-14, holdEnv));
        bones.rightLowerArm = b(s(-58, holdEnv), s(18, holdEnv), 0);
        bones.rightHand = b(s(-8, wristLag), 0, 0);
        break;
      }

      case 'thumbsDown': {
        const shake = Math.sin(clampNum((u - 0.22) / 0.55, 0, 1) * tau);
        bones.chest = b(s(4, holdEnv), s(8, holdEnv), 0);
        bones.head = b(s(6, headEnv), shake * 10 * curve.contactWeight * amp, s(-5, headEnv));
        bones.rightUpperArm = b(s(-70, holdEnv), s(8, holdEnv), s(-12, holdEnv));
        bones.rightLowerArm = b(s(-42, holdEnv), s(-110, holdEnv), 0);
        bones.rightHand = b(s(16, wristLag), 0, 0);
        break;
      }

      case 'pointAt': {
        const jab = Math.sin(clampNum((u - 0.16) / 0.55, 0, 1) * Math.PI * 2) * 5;
        bones.spine = b(s(8, holdEnv), s(12, holdEnv), 0);
        bones.chest = b(s(6, holdEnv), s(14, holdEnv), 0);
        bones.head = b(s(-4, headEnv), s(-18, headEnv), 0);
        bones.rightUpperArm = b(s(-92 + jab, holdEnv), s(8, holdEnv), s(-6, holdEnv));
        bones.rightLowerArm = b(s(-14, holdEnv), s(-10, holdEnv), 0);
        bones.leftUpperArm = b(s(-14, holdEnv), 0, s(10, holdEnv));
        bones.leftLowerArm = b(s(-28, holdEnv), 0, 0);
        break;
      }

      case 'twoFingerPoint': {
        bones.spine = b(s(4, holdEnv), s(12, holdEnv), 0);
        bones.chest = b(s(4, holdEnv), s(14, holdEnv), 0);
        bones.head = b(s(-2, headEnv), s(-16, headEnv), s(4, headEnv));
        bones.rightUpperArm = b(s(-84, holdEnv), s(6, holdEnv), s(-14, holdEnv));
        bones.rightLowerArm = b(s(-22, holdEnv), s(-18, holdEnv), 0);
        bones.rightHand = b(s(-6, wristLag), 0, 0);
        break;
      }

      case 'raiseHandHigh': {
        const sway = Math.sin(u * tau * 1.5) * 4;
        bones.spine = b(s(-5, holdEnv), 0, s(4, holdEnv));
        bones.chest = b(s(-6, holdEnv), 0, s(5, holdEnv));
        bones.head = b(s(-10, headEnv), 0, s(-4, headEnv));
        bones.rightShoulder = b(0, 0, s(-18, holdEnv));
        bones.rightUpperArm = b(s(-162, holdEnv), s(6, holdEnv), s(-12 + sway, holdEnv));
        bones.rightLowerArm = b(s(-14, holdEnv), s(8, holdEnv), 0);
        bones.rightHand = b(s(-6, wristLag), 0, sway * wristLag * amp);
        break;
      }

      case 'waveHelp': {
        const wave = Math.sin(u * tau * 4);
        hipsOffsetY = Math.abs(wave) * 0.02 * curve.contactWeight * amp;
        bones.spine = b(s(-6), 0, wave * 4 * curve.contactWeight * amp);
        bones.chest = b(s(-8), 0, wave * 5 * curve.contactWeight * amp);
        bones.head = b(s(-12, headEnv), 0, -wave * 5 * curve.contactWeight * amp);
        bones.rightShoulder = b(0, 0, s(-16, rightEnv));
        bones.leftShoulder = b(0, 0, s(16, leftEnv));
        bones.rightUpperArm = b(s(-148, rightEnv), s(10, rightEnv), s(-26 + wave * 22, rightEnv));
        bones.rightLowerArm = b(s(-28 - wave * 24, rightEnv), 0, 0);
        bones.rightHand = b(0, 0, wave * 22 * wristLag * amp);
        bones.leftUpperArm = b(s(-148, leftEnv), s(-10, leftEnv), s(26 + wave * 22, leftEnv));
        bones.leftLowerArm = b(s(-28 + wave * 24, leftEnv), 0, 0);
        bones.leftHand = b(0, 0, wave * 22 * wristLag * amp);
        break;
      }

      case 'shooAway': {
        const flick = Math.sin(u * tau * 3.5);
        bones.spine = b(s(6), s(-8), 0);
        bones.chest = b(s(6), s(-10) + flick * 6 * curve.contactWeight * amp, 0);
        bones.head = b(s(4, headEnv), s(12, headEnv), s(-6, headEnv));
        bones.rightUpperArm = b(s(-66 + flick * 18, rightEnv), s(10 + flick * 18, rightEnv), s(-18 - flick * 16, rightEnv));
        bones.rightLowerArm = b(s(-68 + flick * 28, rightEnv), s(-28, rightEnv), 0);
        bones.rightHand = b(s(-18, wristLag) + flick * 34 * wristLag * amp, 0, 0);
        bones.leftUpperArm = b(s(-56 + flick * 16, leftEnv), s(-10 + flick * 16, leftEnv), s(18 - flick * 16, leftEnv));
        bones.leftLowerArm = b(s(-64 + flick * 24, leftEnv), s(28, leftEnv), 0);
        bones.leftHand = b(s(-16, wristLag) + flick * 30 * wristLag * amp, 0, 0);
        break;
      }

      case 'beckonCome': {
        const curl = Math.sin(u * tau * 3);
        bones.chest = b(s(5), s(6), 0);
        bones.head = b(s(4, headEnv) + curl * 5 * curve.contactWeight * amp, s(-6, headEnv), s(6, headEnv));
        bones.rightUpperArm = b(s(-74), s(8), s(-10));
        bones.rightLowerArm = b(s(-42 - curl * 32), s(68), 0);
        bones.rightHand = b(s(12, wristLag) + curl * 34 * wristLag * amp, 0, 0);
        break;
      }

      case 'salute': {
        bones.spine = b(s(-5, holdEnv), 0, 0);
        bones.chest = b(s(-6, holdEnv), 0, 0);
        bones.head = b(s(-4, headEnv), 0, 0);
        bones.rightUpperArm = b(s(-98, holdEnv), s(18, holdEnv), s(-44, holdEnv));
        bones.rightLowerArm = b(s(-124, holdEnv), s(22, holdEnv), 0);
        bones.rightHand = b(s(-6, wristLag), 0, s(8, wristLag));
        break;
      }

      case 'taDaPresent': {
        const sweep = smoothstep(clampNum((u - 0.14) / 0.34, 0, 1));
        hipsOffsetY = 0.02 * curve.contactWeight * amp;
        bones.spine = b(s(-8, holdEnv), s(4, holdEnv), 0);
        bones.chest = b(s(-10, holdEnv), s(6, holdEnv), 0);
        bones.head = b(s(-10, headEnv), s(-4, headEnv), s(6, headEnv));
        bones.rightUpperArm = b(s(-54 - sweep * 18, rightEnv), s(22 - sweep * 52, rightEnv), s(12 - sweep * 64, rightEnv));
        bones.rightLowerArm = b(s(-76 + sweep * 46, rightEnv), s(68, rightEnv), 0);
        bones.rightHand = b(s(-18, wristLag), 0, s(-14, wristLag));
        bones.leftUpperArm = b(s(-54 - sweep * 18, leftEnv), s(-22 + sweep * 52, leftEnv), s(-12 + sweep * 64, leftEnv));
        bones.leftLowerArm = b(s(-76 + sweep * 46, leftEnv), s(-68, leftEnv), 0);
        bones.leftHand = b(s(-18, wristLag), 0, s(14, wristLag));
        break;
      }

      case 'blowKiss': {
        const blow = smoothstep(clampNum((u - 0.38) / 0.32, 0, 1));
        bones.spine = b(s(6 * blow, holdEnv), s(-6, holdEnv), 0);
        bones.chest = b(s(6 * blow, holdEnv), s(-6, holdEnv), 0);
        bones.head = b(s(-6 + blow * 10, headEnv), s(8, headEnv), s(10, headEnv));
        bones.rightUpperArm = b(s(-86 + blow * 16, holdEnv), s(34 - blow * 44, holdEnv), s(24 - blow * 42, holdEnv));
        bones.rightLowerArm = b(s(-126 + blow * 82, holdEnv), s(34 + blow * 42, holdEnv), 0);
        bones.rightHand = b(s(-8 - blow * 16, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-12, holdEnv), 0, s(12, holdEnv));
        bones.leftLowerArm = b(s(-24, holdEnv), 0, 0);
        break;
      }

      case 'chefsKiss': {
        const pop = smoothstep(clampNum((u - 0.42) / 0.24, 0, 1));
        bones.chest = b(s(-4 * pop, holdEnv), s(-5, holdEnv), 0);
        bones.head = b(s(-6 * pop, headEnv), s(6, headEnv), s(-8 + pop * 16, headEnv));
        bones.rightUpperArm = b(s(-88 - pop * 12, holdEnv), s(34 - pop * 48, holdEnv), s(24 - pop * 48, holdEnv));
        bones.rightLowerArm = b(s(-126 + pop * 64, holdEnv), s(28 - pop * 18, holdEnv), 0);
        bones.rightHand = b(s(-10 - pop * 14, wristLag), 0, s(pop * 14, wristLag));
        break;
      }

      case 'timeOutT': {
        bones.spine = b(s(4, holdEnv), 0, 0);
        bones.chest = b(s(4, holdEnv), 0, 0);
        bones.head = b(s(2, headEnv), 0, s(-4, headEnv));
        // Left hand horizontal flat palm on top of the "T"
        bones.leftUpperArm = b(s(-68, leftEnv), s(-36, leftEnv), s(-14, leftEnv));
        bones.leftLowerArm = b(s(-84, leftEnv), s(-74, leftEnv), 0);
        bones.leftHand = b(s(-10, wristLag), 0, 0);
        // Right hand vertical upright forming the stem of the "T"
        bones.rightUpperArm = b(s(-56, rightEnv), s(34, rightEnv), s(16, rightEnv));
        bones.rightLowerArm = b(s(-96, rightEnv), s(24, rightEnv), 0);
        bones.rightHand = b(s(-6, wristLag), 0, 0);
        break;
      }

      case 'scratchHead': {
        const scratch = Math.sin(u * tau * 5);
        bones.chest = b(s(4), s(-5), s(4));
        bones.head = b(s(6, headEnv), s(-8, headEnv), s(14, headEnv));
        bones.rightUpperArm = b(s(-118), s(20), s(-36));
        bones.rightLowerArm = b(s(-128 + scratch * 8), s(22), 0);
        bones.rightHand = b(s(14, wristLag) + scratch * 12 * wristLag * amp, 0, scratch * 10 * wristLag * amp);
        bones.leftUpperArm = b(s(-14), 0, s(12));
        bones.leftLowerArm = b(s(-28), 0, 0);
        break;
      }

      case 'strokeChin': {
        const stroke = Math.sin(u * tau * 2.5);
        bones.chest = b(s(5), s(-4), 0);
        bones.head = b(s(8, headEnv) + stroke * 4 * curve.contactWeight * amp, s(6, headEnv), s(-7, headEnv));
        bones.rightUpperArm = b(s(-76), s(36), s(22));
        bones.rightLowerArm = b(s(-126 + stroke * 8), s(28), 0);
        bones.rightHand = b(s(10, wristLag) + stroke * 8 * wristLag * amp, 0, 0);
        break;
      }

      case 'discoveryFinger': {
        hipsOffsetY = 0.02 * curve.contactWeight * amp;
        bones.spine = b(s(-6, holdEnv), 0, 0);
        bones.chest = b(s(-8, holdEnv), s(6, holdEnv), 0);
        bones.head = b(s(-14, headEnv), s(-6, headEnv), s(6, headEnv));
        bones.rightUpperArm = b(s(-126, holdEnv), s(14, holdEnv), s(-20, holdEnv));
        bones.rightLowerArm = b(s(-56, holdEnv), s(22, holdEnv), 0);
        bones.rightHand = b(s(-8, wristLag), s(12, wristLag), 0);
        break;
      }

      case 'chinOnPressedHands': {
        const breathe = Math.sin(u * tau * 1.5) * 2.5 * curve.contactWeight * amp;
        bones.spine = b(s(8, holdEnv), 0, 0);
        bones.chest = b(s(8, holdEnv) + breathe * 0.5, 0, 0);
        bones.head = b(s(12, headEnv) + breathe, 0, s(4, headEnv));
        bones.rightUpperArm = b(s(-68, rightEnv), s(38, rightEnv), s(26, rightEnv));
        bones.rightLowerArm = b(s(-122, rightEnv), s(40, rightEnv), 0);
        bones.rightHand = b(s(-8, wristLag), 0, s(10, wristLag));
        bones.leftUpperArm = b(s(-68, leftEnv), s(-38, leftEnv), s(-26, leftEnv));
        bones.leftLowerArm = b(s(-122, leftEnv), s(-40, leftEnv), 0);
        bones.leftHand = b(s(-8, wristLag), 0, s(-10, wristLag));
        break;
      }

      case 'ponderSupportElbow': {
        const thinkSway = Math.sin(u * tau * 1.2) * 3 * curve.contactWeight * amp;
        bones.chest = b(s(6, holdEnv), s(-6, holdEnv), 0);
        bones.head = b(s(10, headEnv) + thinkSway * 0.6, s(8, headEnv), s(-8, headEnv));
        bones.rightUpperArm = b(s(-72, rightEnv), s(34, rightEnv), s(20, rightEnv));
        bones.rightLowerArm = b(s(-124, rightEnv), s(28, rightEnv), 0);
        bones.rightHand = b(s(10, wristLag), 0, 0);
        bones.leftUpperArm = b(s(-34, leftEnv), s(-46, leftEnv), s(-30, leftEnv));
        bones.leftLowerArm = b(s(-94, leftEnv), s(-32, leftEnv), 0);
        bones.leftHand = b(s(12, wristLag), 0, 0);
        break;
      }

      case 'shrugIDK': {
        const lift = holdEnv;
        bones.chest = b(s(-4, lift), 0, 0);
        bones.head = b(s(4, headEnv), s(8, headEnv), s(16, headEnv));
        bones.leftShoulder = b(0, 0, s(22, leftEnv));
        bones.rightShoulder = b(0, 0, s(-22, rightEnv));
        bones.rightUpperArm = b(s(-32, rightEnv), s(-18, rightEnv), s(-38, rightEnv));
        bones.rightLowerArm = b(s(-84, rightEnv), s(74, rightEnv), 0);
        bones.rightHand = b(s(-18, wristLag), 0, s(-12, wristLag));
        bones.leftUpperArm = b(s(-32, leftEnv), s(18, leftEnv), s(38, leftEnv));
        bones.leftLowerArm = b(s(-84, leftEnv), s(-74, leftEnv), 0);
        bones.leftHand = b(s(-18, wristLag), 0, s(12, wristLag));
        break;
      }

      case 'cupEar': {
        bones.spine = b(s(8, holdEnv), s(-6, holdEnv), s(-4, holdEnv));
        bones.chest = b(s(8, holdEnv), s(-8, holdEnv), s(-4, holdEnv));
        bones.head = b(s(4, headEnv), s(-14, headEnv), s(-10, headEnv));
        bones.rightUpperArm = b(s(-108, holdEnv), s(14, holdEnv), s(-40, holdEnv));
        bones.rightLowerArm = b(s(-128, holdEnv), s(26, holdEnv), 0);
        bones.rightHand = b(s(-10, wristLag), 0, s(12, wristLag));
        bones.leftUpperArm = b(s(-10, holdEnv), 0, s(8, holdEnv));
        bones.leftLowerArm = b(s(-20, holdEnv), 0, 0);
        break;
      }

      case 'fingerWag': {
        const wag = Math.sin(u * tau * 4);
        bones.spine = b(s(6, holdEnv), s(-4, holdEnv), 0);
        bones.chest = b(s(6, holdEnv), s(-6, holdEnv), 0);
        bones.head = b(s(4, headEnv), -wag * 14 * curve.contactWeight * amp, s(-5, headEnv));
        bones.rightUpperArm = b(s(-78, holdEnv), s(14 + wag * 6, holdEnv), s(-18 - wag * 12, holdEnv));
        bones.rightLowerArm = b(s(-94, holdEnv), s(22 + wag * 26, holdEnv), s(-wag * 16, holdEnv));
        bones.rightHand = b(s(-8, wristLag), s(10, wristLag), wag * 24 * wristLag * amp);
        bones.leftUpperArm = b(s(-14, holdEnv), 0, s(12, holdEnv));
        bones.leftLowerArm = b(s(-26, holdEnv), 0, 0);
        break;
      }
    }

    // Apply calibrated character magnetic pin IK + palm orientation + muzzle avoidance
    if (pinSnapshot && params.useCharacterPins !== false && def.pinTargets) {
      if (def.pinTargets.right) {
        const solvedRight = solveGesturePinArmAngles({
          snapshot: pinSnapshot,
          side: 'right',
          spec: def.pinTargets.right,
          contactWeight: curve.rightContactWeight,
          armWeight: curve.rightArmWeight,
          approachArc: curve.approachArc,
          u,
          amp,
          bodyBones: bones,
        });
        if (solvedRight) {
          bones.rightUpperArm = solvedRight.upperArm;
          bones.rightLowerArm = solvedRight.lowerArm;
          bones.rightHand = solvedRight.hand;
          usedPinSolver = true;
          pinSolvedRight = true;
        }
      }
      if (def.pinTargets.left) {
        const solvedLeft = solveGesturePinArmAngles({
          snapshot: pinSnapshot,
          side: 'left',
          spec: def.pinTargets.left,
          contactWeight: curve.leftContactWeight,
          armWeight: curve.leftArmWeight,
          approachArc: curve.approachArc,
          u,
          amp,
          bodyBones: bones,
        });
        if (solvedLeft) {
          bones.leftUpperArm = solvedLeft.upperArm;
          bones.leftLowerArm = solvedLeft.lowerArm;
          bones.leftHand = solvedLeft.hand;
          usedPinSolver = true;
          pinSolvedLeft = true;
        }
      }
    }

    // Apply subtle nervous tremor onto active hands/head when Nervous curve preset is selected
    if (Math.abs(tremorDeg) > 0.05) {
      addBone(bones, 'rightHand', tremorDeg * 0.85, 0, tremorDeg * 0.65);
      addBone(bones, 'leftHand', -tremorDeg * 0.7, 0, tremorDeg * 0.55);
      addBone(bones, 'head', tremorDeg * 0.25, tremorDeg * 0.35, 0);
    }
  }

  const leftHandDef = params.handPoses?.left ?? def.defaultHands.left;
  const rightHandDef = params.handPoses?.right ?? def.defaultHands.right;
  const wristEnv = hasUploadedMotion ? 1 : wristLag;
  if (
    (!pinSolvedLeft || params.handPosesEdited) &&
    (Math.abs(leftHandDef.wristBendDeg ?? 0) > 0.2 ||
      Math.abs(leftHandDef.wristRotateDeg ?? 0) > 0.2 ||
      Math.abs(leftHandDef.wristTiltDeg ?? 0) > 0.2)
  ) {
    // Match rig wrist convention: left = [-bend, +rot, +tilt], right = [-bend, -rot, -tilt]
    addBone(
      bones,
      'leftHand',
      -(leftHandDef.wristBendDeg ?? 0) * wristEnv,
      (leftHandDef.wristRotateDeg ?? 0) * wristEnv,
      (leftHandDef.wristTiltDeg ?? 0) * wristEnv
    );
  }
  if (
    (!pinSolvedRight || params.handPosesEdited) &&
    (Math.abs(rightHandDef.wristBendDeg ?? 0) > 0.2 ||
      Math.abs(rightHandDef.wristRotateDeg ?? 0) > 0.2 ||
      Math.abs(rightHandDef.wristTiltDeg ?? 0) > 0.2)
  ) {
    addBone(
      bones,
      'rightHand',
      -(rightHandDef.wristBendDeg ?? 0) * wristEnv,
      -(rightHandDef.wristRotateDeg ?? 0) * wristEnv,
      -(rightHandDef.wristTiltDeg ?? 0) * wristEnv
    );
  }

  // Prevent negative anticipation curve dips from hyperextending elbows backwards or over-bending wrists
  // (skip pin-IK-solved arms so magnetic face-contact targets retain exact palm-to-pin precision)
  if (!hasUploadedMotion) {
    if (!pinSolvedLeft && bones.leftLowerArm && bones.leftLowerArm[0] > 0) {
      bones.leftLowerArm = [0, bones.leftLowerArm[1], bones.leftLowerArm[2]];
    }
    if (!pinSolvedRight && bones.rightLowerArm && bones.rightLowerArm[0] > 0) {
      bones.rightLowerArm = [0, bones.rightLowerArm[1], bones.rightLowerArm[2]];
    }
    if (!pinSolvedLeft && bones.leftHand) {
      bones.leftHand = [
        clampNum(bones.leftHand[0], -75, 75),
        clampNum(bones.leftHand[1], -115, 115),
        clampNum(bones.leftHand[2], -45, 45),
      ];
    }
    if (!pinSolvedRight && bones.rightHand) {
      bones.rightHand = [
        clampNum(bones.rightHand[0], -75, 75),
        clampNum(bones.rightHand[1], -115, 115),
        clampNum(bones.rightHand[2], -45, 45),
      ];
    }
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

  const activeZones = resolveGestureBodyZones(params, bodyZones);
  const filtered = filterGestureFrameByBodyZones(
    finalBones,
    hipsOffsetY,
    handPoses,
    activeZones,
    omitMutedBones ? 'omit' : 'zero'
  );

  return {
    bones: filtered.bones,
    hipsOffsetY: filtered.hipsOffsetY,
    handPoses: filtered.handPoses,
    phaseLabel,
    usedPinSolver,
    suggestedExpressionId: params.includeExpression ? def.suggestedExpressionId : undefined,
  };
}

/**
 * Bakes the tuned Gesture Designer motion (Mixamo or procedural + pin IK + motion curves +
 * hand finger shapes + sculpted keys) into a CustomMotionPreset ready to layer onto the Story timeline.
 */
export function bakeGestureDesignerToCustomPreset(opts: {
  id: string;
  name: string;
  params: StoryGestureDesignerParams;
  loop: boolean;
  mirror: boolean;
  bodyMask: StoryAnimLayerMask;
  bodyZones?: GestureBodyZones;
  customPresets?: StoryGesturePresetDef[];
  pinSnapshot?: GestureRigPinSnapshot | null;
}): CustomMotionPreset {
  const { id, name, params, loop, mirror, bodyMask, bodyZones, customPresets, pinSnapshot } = opts;
  const resolvedZones = bodyZones ?? params.bodyZones ?? bodyZonesFromMask(bodyMask);
  const effectiveBodyMask = maskFromBodyZones(resolvedZones);
  const rawOutTimes: number[] = [];
  const hasUpload = Boolean(
    params.uploadedMotion && params.uploadedMotion.keyframes.length > 0
  );
  const { start: trimStart, end: trimEnd, span: trimSpan } = resolveGestureTrimRange(params);
  // 20 steps for procedural so anticipation dips, overshoots, and follow-through bake cleanly
  const baseSteps = hasUpload ? 24 : 20;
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
      pinSnapshot,
      bodyZones: resolvedZones,
      omitMutedBones: true,
    });
    const hasHands = Boolean(frame.handPoses.left || frame.handPoses.right);
    return {
      id: `${id}_kf_${idx}`,
      time: tOut,
      bones: frame.bones,
      hipsOffsetY: Math.abs(frame.hipsOffsetY) > 0.0005 ? frame.hipsOffsetY : undefined,
      ...(hasHands ? { handPoses: frame.handPoses } : {}),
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
    upperBodyFriendly: effectiveBodyMask !== 'fullBody',
    defaultBodyMask: effectiveBodyMask,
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

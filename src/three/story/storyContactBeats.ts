import type {
  StoryContactAnchorId,
  StoryCurveInterpolation,
  StoryHandPose,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneKeyframe,
} from '../../types/story';
import { EMPTY_PUPPET_JOINT_POSE } from '../../components/story/storyHelpers';
import { getOppositeContactAnchorId } from './storySmartSnap';

/**
 * Phase 3 — One-Click Contextual Contact Beats:
 * Generates real, scrubbable, editable, undoable timeline keyframes for expressive
 * contact animations (Clap x3, Gasp to Cheek, Cover Mouth, Lounge Behind Head, etc.)
 * mapped contextually to the target anchor selected in the Smart Snap "Stick To" chart.
 */

export type StoryContactBeatId =
  | 'clap3'
  | 'holdPalms'
  | 'gaspCheek'
  | 'doubleCheekShock'
  | 'coverMouth'
  | 'touchNose'
  | 'thinkChin'
  | 'rubEye'
  | 'cupEar'
  | 'handOnCrown'
  | 'loungeBehindHead'
  | 'bothBehindHead'
  | 'handOnHeart'
  | 'bellyLaugh'
  | 'brushShoulder'
  | 'handsOnHips'
  | 'leanOnProp'
  | 'tapFoot3';

export type BeatLimbChoice = 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot';

export interface BeatKeyframeStep {
  /** Normalized offset 0..1 within the beat's total duration */
  u: number;
  /** Partial joint deltas layered onto the character's starting basePose (fallback when no resolvedContact is provided) */
  delta: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
  /**
   * How this step blends against the live `resolvedContact` limb pose when provided:
   * - 'rest': pure starting basePose & baseHandPoses (entry/exit keyframes)
   * - 'contact': exact resolvedContact limb pose + beat's expressive torso/chest/head reaction
   * - 'contactOffset': resolvedContact limb pose + subtle dynamic motion offset (`limbMotionOffset`)
   */
  limbMode?: 'rest' | 'contact' | 'contactOffset';
  /** Relative offset layered onto resolvedContact limbs during animated pulses (e.g. clap open, eye rub, brush sweep) */
  limbMotionOffset?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
  /** Curve interpolation preset entering this keyframe */
  curvePreset?: StoryCurveInterpolation;
}

export interface BeatContactSource {
  anchorId: StoryContactAnchorId;
  limbChoice?: BeatLimbChoice;
  /** If true, adopts the user's selected anchor (e.g. leftCheek vs rightCheek) instead of the default side */
  useSelectedAnchor?: boolean;
  /** Default side used when mirroring torso/head acting deltas for the opposite side */
  defaultSide?: 'left' | 'right';
}

export interface ContactBeatDef {
  id: StoryContactBeatId;
  label: string;
  shortLabel: string;
  description: string;
  durationSec: number;
  anchors: readonly StoryContactAnchorId[];
  /** Semantic Smart Snap anchor + limb source used to dynamically adapt this beat to the live rig & saved custom joins */
  contactSource?: BeatContactSource;
  steps: readonly BeatKeyframeStep[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

const LIMB_PART_IDS: ReadonlySet<StoryPuppetPartId> = new Set([
  'leftShoulder',
  'rightShoulder',
  'leftArm',
  'rightArm',
  'leftLowerArm',
  'rightLowerArm',
  'leftHand',
  'rightHand',
  'leftLeg',
  'rightLeg',
  'leftLowerLeg',
  'rightLowerLeg',
  'leftFoot',
  'rightFoot',
]);

export const CONTACT_BEAT_DEFS: readonly ContactBeatDef[] = [
  {
    id: 'clap3',
    label: 'Clap ×3',
    shortLabel: 'Clap ×3',
    description: 'Brings both palms together three times in front of the chest, then returns to rest.',
    durationSec: 1.6,
    anchors: ['leftPalm', 'rightPalm'],
    contactSource: { anchorId: 'rightPalm', limbChoice: 'bothHands' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.14,
        limbMode: 'contactOffset',
        limbMotionOffset: {
          leftArm: { ryDeg: -18, rzDeg: 14 },
          rightArm: { ryDeg: 18, rzDeg: -14 },
          leftLowerArm: { rxDeg: 12 },
          rightLowerArm: { rxDeg: 12 },
        },
        delta: {
          chest: { rxDeg: 4 },
          leftArm: { rxDeg: -56, ryDeg: 18, rzDeg: 22 },
          rightArm: { rxDeg: -56, ryDeg: -18, rzDeg: -22 },
          leftLowerArm: { rxDeg: -68 },
          rightLowerArm: { rxDeg: -68 },
          leftHand: { rxDeg: 12, ryDeg: -35, rzDeg: 8 },
          rightHand: { rxDeg: 12, ryDeg: 35, rzDeg: -8 },
        },
        curvePreset: 'snappy',
      },
      // Clap 1
      {
        u: 0.24,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 7 },
          leftArm: { rxDeg: -66, ryDeg: 38, rzDeg: 6 },
          rightArm: { rxDeg: -66, ryDeg: -38, rzDeg: -6 },
          leftLowerArm: { rxDeg: -82 },
          rightLowerArm: { rxDeg: -82 },
          leftHand: { rxDeg: 14, ryDeg: -54, rzDeg: 10 },
          rightHand: { rxDeg: 14, ryDeg: 54, rzDeg: -10 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.34,
        limbMode: 'contactOffset',
        limbMotionOffset: {
          leftArm: { ryDeg: -16, rzDeg: 12 },
          rightArm: { ryDeg: 16, rzDeg: -12 },
          leftLowerArm: { rxDeg: 10 },
          rightLowerArm: { rxDeg: 10 },
        },
        delta: {
          chest: { rxDeg: 4 },
          leftArm: { rxDeg: -58, ryDeg: 18, rzDeg: 20 },
          rightArm: { rxDeg: -58, ryDeg: -18, rzDeg: -20 },
          leftLowerArm: { rxDeg: -72 },
          rightLowerArm: { rxDeg: -72 },
          leftHand: { rxDeg: 12, ryDeg: -30, rzDeg: 8 },
          rightHand: { rxDeg: 12, ryDeg: 30, rzDeg: -8 },
        },
        curvePreset: 'snappy',
      },
      // Clap 2
      {
        u: 0.44,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 8 },
          leftArm: { rxDeg: -67, ryDeg: 38, rzDeg: 6 },
          rightArm: { rxDeg: -67, ryDeg: -38, rzDeg: -6 },
          leftLowerArm: { rxDeg: -84 },
          rightLowerArm: { rxDeg: -84 },
          leftHand: { rxDeg: 14, ryDeg: -54, rzDeg: 10 },
          rightHand: { rxDeg: 14, ryDeg: 54, rzDeg: -10 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.54,
        limbMode: 'contactOffset',
        limbMotionOffset: {
          leftArm: { ryDeg: -16, rzDeg: 12 },
          rightArm: { ryDeg: 16, rzDeg: -12 },
          leftLowerArm: { rxDeg: 10 },
          rightLowerArm: { rxDeg: 10 },
        },
        delta: {
          chest: { rxDeg: 4 },
          leftArm: { rxDeg: -58, ryDeg: 18, rzDeg: 20 },
          rightArm: { rxDeg: -58, ryDeg: -18, rzDeg: -20 },
          leftLowerArm: { rxDeg: -72 },
          rightLowerArm: { rxDeg: -72 },
          leftHand: { rxDeg: 12, ryDeg: -30, rzDeg: 8 },
          rightHand: { rxDeg: 12, ryDeg: 30, rzDeg: -8 },
        },
        curvePreset: 'snappy',
      },
      // Clap 3
      {
        u: 0.65,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 9 },
          leftArm: { rxDeg: -68, ryDeg: 39, rzDeg: 5 },
          rightArm: { rxDeg: -68, ryDeg: -39, rzDeg: -5 },
          leftLowerArm: { rxDeg: -85 },
          rightLowerArm: { rxDeg: -85 },
          leftHand: { rxDeg: 14, ryDeg: -56, rzDeg: 10 },
          rightHand: { rxDeg: 14, ryDeg: 56, rzDeg: -10 },
        },
        curvePreset: 'snappy',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'holdPalms',
    label: 'Hold Palms',
    shortLabel: 'Hold Palms',
    description: 'Brings both palms together comfortably in front of the chest, holds, then releases.',
    durationSec: 1.8,
    anchors: ['leftPalm', 'rightPalm'],
    contactSource: { anchorId: 'rightPalm', limbChoice: 'bothHands' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.28,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4 },
          head: { rxDeg: 5 },
          leftArm: { rxDeg: -62, ryDeg: 36, rzDeg: 8 },
          rightArm: { rxDeg: -62, ryDeg: -36, rzDeg: -8 },
          leftLowerArm: { rxDeg: -88 },
          rightLowerArm: { rxDeg: -88 },
          leftHand: { rxDeg: 16, ryDeg: -56, rzDeg: 10 },
          rightHand: { rxDeg: 16, ryDeg: 56, rzDeg: -10 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4 },
          head: { rxDeg: 5 },
          leftArm: { rxDeg: -62, ryDeg: 36, rzDeg: 8 },
          rightArm: { rxDeg: -62, ryDeg: -36, rzDeg: -8 },
          leftLowerArm: { rxDeg: -88 },
          rightLowerArm: { rxDeg: -88 },
          leftHand: { rxDeg: 16, ryDeg: -56, rzDeg: 10 },
          rightHand: { rxDeg: 16, ryDeg: 56, rzDeg: -10 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'gaspCheek',
    label: 'Gasp to Cheek',
    shortLabel: 'Gasp',
    description: 'Quick surprised reaction bringing the hand onto the cheek with a slight lean-back, then back to rest.',
    durationSec: 1.6,
    anchors: ['leftCheek', 'rightCheek'],
    contactSource: {
      anchorId: 'rightCheek',
      limbChoice: 'rightHand',
      useSelectedAnchor: true,
      defaultSide: 'right',
    },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.22,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -6 },
          chest: { rxDeg: -4 },
          head: { rxDeg: -8, rzDeg: 6 },
          rightShoulder: { rzDeg: -10 },
          rightArm: { rxDeg: -96, ryDeg: -26, rzDeg: -24 },
          rightLowerArm: { rxDeg: -122 },
          rightHand: { rxDeg: 24, ryDeg: 46, rzDeg: -22 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.7,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -5 },
          chest: { rxDeg: -3 },
          head: { rxDeg: -6, rzDeg: 8 },
          rightShoulder: { rzDeg: -8 },
          rightArm: { rxDeg: -94, ryDeg: -26, rzDeg: -22 },
          rightLowerArm: { rxDeg: -120 },
          rightHand: { rxDeg: 24, ryDeg: 46, rzDeg: -22 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'doubleCheekShock',
    label: 'Both Cheeks',
    shortLabel: 'Both Cheeks',
    description: 'Classic astonished double-palm framing both cheeks, then relaxes back to rest.',
    durationSec: 1.8,
    anchors: ['leftCheek', 'rightCheek'],
    contactSource: { anchorId: 'rightCheek', limbChoice: 'bothHands' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.22,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -7 },
          head: { rxDeg: -9 },
          leftShoulder: { rzDeg: 10 },
          rightShoulder: { rzDeg: -10 },
          leftArm: { rxDeg: -96, ryDeg: 26, rzDeg: 24 },
          rightArm: { rxDeg: -96, ryDeg: -26, rzDeg: -24 },
          leftLowerArm: { rxDeg: -122 },
          rightLowerArm: { rxDeg: -122 },
          leftHand: { rxDeg: 24, ryDeg: -46, rzDeg: 22 },
          rightHand: { rxDeg: 24, ryDeg: 46, rzDeg: -22 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -5 },
          head: { rxDeg: -6 },
          leftShoulder: { rzDeg: 8 },
          rightShoulder: { rzDeg: -8 },
          leftArm: { rxDeg: -94, ryDeg: 26, rzDeg: 22 },
          rightArm: { rxDeg: -94, ryDeg: -26, rzDeg: -22 },
          leftLowerArm: { rxDeg: -120 },
          rightLowerArm: { rxDeg: -120 },
          leftHand: { rxDeg: 24, ryDeg: -46, rzDeg: 22 },
          rightHand: { rxDeg: 24, ryDeg: 46, rzDeg: -22 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'coverMouth',
    label: 'Cover Mouth',
    shortLabel: 'Cover Mouth',
    description: 'Startled hand comes up over the mouth, holds a beat, then returns to rest.',
    durationSec: 1.7,
    anchors: ['mouth'],
    contactSource: { anchorId: 'mouth', limbChoice: 'leftHand', defaultSide: 'left' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.24,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -5 },
          head: { rxDeg: -6 },
          leftShoulder: { rzDeg: 8 },
          leftArm: { rxDeg: -92, ryDeg: 34, rzDeg: 14 },
          leftLowerArm: { rxDeg: -118 },
          leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 14 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: -4 },
          head: { rxDeg: -4 },
          leftShoulder: { rzDeg: 7 },
          leftArm: { rxDeg: -90, ryDeg: 34, rzDeg: 14 },
          leftLowerArm: { rxDeg: -116 },
          leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 14 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'touchNose',
    label: 'Touch Nose',
    shortLabel: 'Touch Nose',
    description: 'Quick playful tap to the nose and return.',
    durationSec: 1.3,
    anchors: ['nose'],
    contactSource: { anchorId: 'nose', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.34,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: -4, ryDeg: 6 },
          rightArm: { rxDeg: -98, ryDeg: -34, rzDeg: -16 },
          rightLowerArm: { rxDeg: -118 },
          rightHand: { rxDeg: 22, ryDeg: 24, rzDeg: -12 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.58,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: -4, ryDeg: 6 },
          rightArm: { rxDeg: -98, ryDeg: -34, rzDeg: -16 },
          rightLowerArm: { rxDeg: -118 },
          rightHand: { rxDeg: 22, ryDeg: 24, rzDeg: -12 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'thinkChin',
    label: 'Think (Chin)',
    shortLabel: 'Think',
    description: 'Rests hand thoughtfully under the chin with a slight head tilt, then releases.',
    durationSec: 2.0,
    anchors: ['chin'],
    contactSource: { anchorId: 'chin', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.28,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4, ryDeg: -6 },
          head: { rxDeg: 6, ryDeg: -8, rzDeg: -9 },
          rightArm: { rxDeg: -82, ryDeg: -30, rzDeg: -14 },
          rightLowerArm: { rxDeg: -114 },
          rightHand: { rxDeg: 38, ryDeg: 28, rzDeg: -18 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.74,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4, ryDeg: -6 },
          head: { rxDeg: 8, ryDeg: -6, rzDeg: -11 },
          rightArm: { rxDeg: -82, ryDeg: -30, rzDeg: -14 },
          rightLowerArm: { rxDeg: -114 },
          rightHand: { rxDeg: 38, ryDeg: 28, rzDeg: -18 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'rubEye',
    label: 'Rub Eye',
    shortLabel: 'Rub Eye',
    description: 'Gentle tired eye rub with a small side-to-side motion, then returns to rest.',
    durationSec: 1.7,
    anchors: ['leftEye', 'rightEye'],
    contactSource: {
      anchorId: 'leftEye',
      limbChoice: 'leftHand',
      useSelectedAnchor: true,
      defaultSide: 'left',
    },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.28,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: 8, rzDeg: 5 },
          leftArm: { rxDeg: -102, ryDeg: 24, rzDeg: 18 },
          leftLowerArm: { rxDeg: -124 },
          leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 16 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.44,
        limbMode: 'contactOffset',
        limbMotionOffset: {
          leftArm: { ryDeg: 5, rzDeg: -4 },
          leftLowerArm: { rxDeg: -4 },
        },
        delta: {
          head: { rxDeg: 9, rzDeg: 2 },
          leftArm: { rxDeg: -100, ryDeg: 30, rzDeg: 14 },
          leftLowerArm: { rxDeg: -128 },
          leftHand: { rxDeg: 24, ryDeg: -26, rzDeg: 12 },
        },
        curvePreset: 'smooth',
      },
      {
        u: 0.62,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: 8, rzDeg: 6 },
          leftArm: { rxDeg: -103, ryDeg: 22, rzDeg: 20 },
          leftLowerArm: { rxDeg: -122 },
          leftHand: { rxDeg: 26, ryDeg: -32, rzDeg: 16 },
        },
        curvePreset: 'smooth',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'cupEar',
    label: 'Cup Ear',
    shortLabel: 'Cup Ear',
    description: 'Raises hand cleanly to cup the ear and listen, then releases back to rest.',
    durationSec: 1.8,
    anchors: ['leftEar', 'rightEar'],
    contactSource: {
      anchorId: 'rightEar',
      limbChoice: 'rightHand',
      useSelectedAnchor: true,
      defaultSide: 'right',
    },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.28,
        limbMode: 'contact',
        delta: {
          chest: { ryDeg: -10 },
          head: { ryDeg: -14, rzDeg: 8 },
          rightShoulder: { rzDeg: -10 },
          rightArm: { rxDeg: -96, ryDeg: -14, rzDeg: -34 },
          rightLowerArm: { rxDeg: -116 },
          rightHand: { rxDeg: 18, ryDeg: 48, rzDeg: -24 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          chest: { ryDeg: -10 },
          head: { ryDeg: -14, rzDeg: 8 },
          rightShoulder: { rzDeg: -10 },
          rightArm: { rxDeg: -96, ryDeg: -14, rzDeg: -34 },
          rightLowerArm: { rxDeg: -116 },
          rightHand: { rxDeg: 18, ryDeg: 48, rzDeg: -24 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'handOnCrown',
    label: 'Hand on Head',
    shortLabel: 'On Head',
    description: 'Rests palm gently atop the head in disbelief or relief, then lowers back down.',
    durationSec: 1.9,
    anchors: ['crown'],
    contactSource: { anchorId: 'crown', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.3,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: 8, rzDeg: -5 },
          rightShoulder: { rzDeg: -14 },
          rightArm: { rxDeg: -124, ryDeg: -18, rzDeg: -42 },
          rightLowerArm: { rxDeg: -108 },
          rightHand: { rxDeg: 48, ryDeg: 22, rzDeg: -18 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          head: { rxDeg: 8, rzDeg: -5 },
          rightShoulder: { rzDeg: -14 },
          rightArm: { rxDeg: -124, ryDeg: -18, rzDeg: -42 },
          rightLowerArm: { rxDeg: -108 },
          rightHand: { rxDeg: 48, ryDeg: 22, rzDeg: -18 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'loungeBehindHead',
    label: 'Arm Behind Head',
    shortLabel: 'Behind Head',
    description: 'Classic relaxed portrait pose with one hand cupped behind the head and elbow wide.',
    durationSec: 2.2,
    anchors: ['backOfHead'],
    contactSource: { anchorId: 'backOfHead', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.3,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -4, ryDeg: -6 },
          head: { rxDeg: 6, rzDeg: -5 },
          rightShoulder: { rzDeg: -16 },
          rightArm: { rxDeg: -132, ryDeg: -12, rzDeg: -66 },
          rightLowerArm: { rxDeg: -124 },
          rightHand: { rxDeg: 58, ryDeg: 42, rzDeg: -24 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.76,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -4, ryDeg: -6 },
          head: { rxDeg: 6, rzDeg: -5 },
          rightShoulder: { rzDeg: -16 },
          rightArm: { rxDeg: -132, ryDeg: -12, rzDeg: -66 },
          rightLowerArm: { rxDeg: -124 },
          rightHand: { rxDeg: 58, ryDeg: 42, rzDeg: -24 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'bothBehindHead',
    label: 'Both Behind Head',
    shortLabel: 'Both Behind',
    description: 'Interlocks both palms behind the head with wide elbows for a laid-back pose.',
    durationSec: 2.2,
    anchors: ['backOfHead'],
    contactSource: { anchorId: 'backOfHead', limbChoice: 'bothHands' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.3,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -5 },
          head: { rxDeg: 6 },
          leftShoulder: { rzDeg: 16 },
          rightShoulder: { rzDeg: -16 },
          leftArm: { rxDeg: -132, ryDeg: 12, rzDeg: 66 },
          rightArm: { rxDeg: -132, ryDeg: -12, rzDeg: -66 },
          leftLowerArm: { rxDeg: -124 },
          rightLowerArm: { rxDeg: -124 },
          leftHand: { rxDeg: 58, ryDeg: -42, rzDeg: 24 },
          rightHand: { rxDeg: 58, ryDeg: 42, rzDeg: -24 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.76,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -5 },
          head: { rxDeg: 6 },
          leftShoulder: { rzDeg: 16 },
          rightShoulder: { rzDeg: -16 },
          leftArm: { rxDeg: -132, ryDeg: 12, rzDeg: 66 },
          rightArm: { rxDeg: -132, ryDeg: -12, rzDeg: -66 },
          leftLowerArm: { rxDeg: -124 },
          rightLowerArm: { rxDeg: -124 },
          leftHand: { rxDeg: 58, ryDeg: -42, rzDeg: 24 },
          rightHand: { rxDeg: 58, ryDeg: 42, rzDeg: -24 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'handOnHeart',
    label: 'Hand on Heart',
    shortLabel: 'On Heart',
    description: 'Sincere palm pressed warmly over the chest with a gentle nod.',
    durationSec: 1.9,
    anchors: ['chest'],
    contactSource: { anchorId: 'chest', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.3,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4 },
          head: { rxDeg: 10 },
          rightArm: { rxDeg: -62, ryDeg: -42, rzDeg: -12 },
          rightLowerArm: { rxDeg: -96 },
          rightHand: { rxDeg: 16, ryDeg: 42, rzDeg: -14 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: 4 },
          head: { rxDeg: 10 },
          rightArm: { rxDeg: -62, ryDeg: -42, rzDeg: -12 },
          rightLowerArm: { rxDeg: -96 },
          rightHand: { rxDeg: 16, ryDeg: 42, rzDeg: -14 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'bellyLaugh',
    label: 'Belly Laugh',
    shortLabel: 'Belly Laugh',
    description: 'Holds belly with a warm two-beat chuckle bounce, then returns to rest.',
    durationSec: 1.8,
    anchors: ['belly'],
    contactSource: { anchorId: 'belly', limbChoice: 'bothHands' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.24,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: 10 },
          chest: { rxDeg: 8 },
          head: { rxDeg: -12 },
          leftArm: { rxDeg: -38, ryDeg: 28, rzDeg: 12 },
          rightArm: { rxDeg: -38, ryDeg: -28, rzDeg: -12 },
          leftLowerArm: { rxDeg: -72 },
          rightLowerArm: { rxDeg: -72 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.42,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: 2 },
          chest: { rxDeg: -2 },
          head: { rxDeg: -18 },
          leftArm: { rxDeg: -42, ryDeg: 28, rzDeg: 12 },
          rightArm: { rxDeg: -42, ryDeg: -28, rzDeg: -12 },
          leftLowerArm: { rxDeg: -76 },
          rightLowerArm: { rxDeg: -76 },
        },
        curvePreset: 'smooth',
      },
      {
        u: 0.62,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: 10 },
          chest: { rxDeg: 8 },
          head: { rxDeg: -10 },
          leftArm: { rxDeg: -38, ryDeg: 28, rzDeg: 12 },
          rightArm: { rxDeg: -38, ryDeg: -28, rzDeg: -12 },
          leftLowerArm: { rxDeg: -72 },
          rightLowerArm: { rxDeg: -72 },
        },
        curvePreset: 'smooth',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'brushShoulder',
    label: 'Brush Shoulder',
    shortLabel: 'Brush Off',
    description: 'Sweeps the opposite hand cleanly across the shoulder twice, then releases.',
    durationSec: 1.4,
    anchors: ['leftShoulder', 'rightShoulder'],
    contactSource: {
      anchorId: 'rightShoulder',
      limbChoice: 'leftHand',
      useSelectedAnchor: true,
      defaultSide: 'left',
    },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.25,
        limbMode: 'contact',
        delta: {
          chest: { ryDeg: -10 },
          head: { ryDeg: 12 },
          leftArm: { rxDeg: -72, ryDeg: 48, rzDeg: 12 },
          leftLowerArm: { rxDeg: -92 },
          leftHand: { rxDeg: 18, ryDeg: -34, rzDeg: 14 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.45,
        limbMode: 'contactOffset',
        limbMotionOffset: {
          leftArm: { rxDeg: 14, ryDeg: -12, rzDeg: 8 },
          leftLowerArm: { rxDeg: 18 },
        },
        delta: {
          chest: { ryDeg: -6 },
          head: { ryDeg: 10 },
          leftArm: { rxDeg: -56, ryDeg: 34, rzDeg: 20 },
          leftLowerArm: { rxDeg: -68 },
          leftHand: { rxDeg: 10, ryDeg: -20, rzDeg: 8 },
        },
        curvePreset: 'smooth',
      },
      {
        u: 0.65,
        limbMode: 'contact',
        delta: {
          chest: { ryDeg: -10 },
          head: { ryDeg: 12 },
          leftArm: { rxDeg: -72, ryDeg: 48, rzDeg: 12 },
          leftLowerArm: { rxDeg: -92 },
          leftHand: { rxDeg: 18, ryDeg: -34, rzDeg: 14 },
        },
        curvePreset: 'smooth',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'handsOnHips',
    label: 'Hands on Hips',
    shortLabel: 'On Hips',
    description: 'Confident hands-on-hips stance with subtle chest lift, then relaxes back.',
    durationSec: 2.0,
    anchors: ['back', 'butt'],
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.28,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -4 },
          leftArm: { rxDeg: -10, ryDeg: 14, rzDeg: 38 },
          rightArm: { rxDeg: -10, ryDeg: -14, rzDeg: -38 },
          leftLowerArm: { rxDeg: -72, ryDeg: -14 },
          rightLowerArm: { rxDeg: -72, ryDeg: 14 },
          leftHand: { rxDeg: 14, ryDeg: -22, rzDeg: 18 },
          rightHand: { rxDeg: 14, ryDeg: 22, rzDeg: -18 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.74,
        limbMode: 'contact',
        delta: {
          chest: { rxDeg: -4 },
          leftArm: { rxDeg: -10, ryDeg: 14, rzDeg: 38 },
          rightArm: { rxDeg: -10, ryDeg: -14, rzDeg: -38 },
          leftLowerArm: { rxDeg: -72, ryDeg: -14 },
          rightLowerArm: { rxDeg: -72, ryDeg: 14 },
          leftHand: { rxDeg: 14, ryDeg: -22, rzDeg: 18 },
          rightHand: { rxDeg: 14, ryDeg: 22, rzDeg: -18 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'leanOnProp',
    label: 'Lean on Surface',
    shortLabel: 'Lean Prop',
    description: 'Reaches forward to rest a palm cleanly onto a nearby prop surface, holds, and returns.',
    durationSec: 2.0,
    anchors: ['propSurface'],
    contactSource: { anchorId: 'propSurface', limbChoice: 'rightHand', defaultSide: 'right' },
    steps: [
      { u: 0.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
      {
        u: 0.3,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: 10 },
          chest: { rxDeg: 6 },
          rightArm: { rxDeg: -42, ryDeg: -8, rzDeg: -10 },
          rightLowerArm: { rxDeg: -18 },
          rightHand: { rxDeg: 36, ryDeg: 8, rzDeg: 0 },
        },
        curvePreset: 'snappy',
      },
      {
        u: 0.72,
        limbMode: 'contact',
        delta: {
          torso: { rxDeg: 10 },
          chest: { rxDeg: 6 },
          rightArm: { rxDeg: -42, ryDeg: -8, rzDeg: -10 },
          rightLowerArm: { rxDeg: -18 },
          rightHand: { rxDeg: 36, ryDeg: 8, rzDeg: 0 },
        },
        curvePreset: 'linear',
      },
      { u: 1.0, delta: {}, limbMode: 'rest', curvePreset: 'smooth' },
    ],
  },
  {
    id: 'tapFoot3',
    label: 'Tap Foot ×3',
    shortLabel: 'Tap Foot ×3',
    description: 'Playful impatient foot-tap rhythm three times, then settles flat.',
    durationSec: 1.5,
    anchors: ['leftFootSole', 'rightFootSole'],
    steps: [
      { u: 0.0, delta: {}, curvePreset: 'smooth' },
      { u: 0.16, delta: { rightFoot: { rxDeg: -22 } }, curvePreset: 'snappy' },
      { u: 0.3, delta: { rightFoot: { rxDeg: 2 } }, curvePreset: 'snappy' },
      { u: 0.44, delta: { rightFoot: { rxDeg: -22 } }, curvePreset: 'snappy' },
      { u: 0.58, delta: { rightFoot: { rxDeg: 2 } }, curvePreset: 'snappy' },
      { u: 0.72, delta: { rightFoot: { rxDeg: -24 } }, curvePreset: 'snappy' },
      { u: 1.0, delta: {}, curvePreset: 'smooth' },
    ],
  },
];

export const CONTACT_BEAT_BY_ID: Record<StoryContactBeatId, ContactBeatDef> =
  CONTACT_BEAT_DEFS.reduce((acc, def) => {
    acc[def.id] = def;
    return acc;
  }, {} as Record<StoryContactBeatId, ContactBeatDef>);

/**
 * Returns only the 1–2 contact beats relevant to the currently selected Smart Snap anchor.
 * Returns an empty array when no specific anchor is isolated so the panel stays whisper-quiet.
 */
export function getContactBeatsForAnchor(
  anchorId: StoryContactAnchorId | 'auto' | null | undefined
): ContactBeatDef[] {
  if (!anchorId || anchorId === 'auto') return [];
  return CONTACT_BEAT_DEFS.filter((def) => def.anchors.includes(anchorId));
}

export interface ResolvedBeatContact {
  puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
  handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
  usedCustomJoin?: boolean;
}

/**
 * Resolves the exact Smart Snap anchor + limb pair a Quick Beat should pull from, adapting to
 * the user's selected side when applicable (e.g. Left Cheek vs Right Cheek, Left Ear vs Right Ear).
 */
export function resolveBeatContactRequest(
  beatId: StoryContactBeatId,
  selectedAnchor?: StoryContactAnchorId | 'auto' | null
): { anchorId: StoryContactAnchorId; limbChoice: BeatLimbChoice; mirroredActing: boolean } | null {
  const beat = CONTACT_BEAT_BY_ID[beatId];
  const src = beat?.contactSource;
  if (!src) return null;

  let anchorId: StoryContactAnchorId = src.anchorId;
  let limbChoice: BeatLimbChoice = src.limbChoice ?? 'rightHand';
  let mirroredActing = false;

  if (
    src.useSelectedAnchor &&
    selectedAnchor &&
    selectedAnchor !== 'auto' &&
    beat.anchors.includes(selectedAnchor)
  ) {
    anchorId = selectedAnchor;
    const isSelectedOpp = selectedAnchor === getOppositeContactAnchorId(src.anchorId);
    if (isSelectedOpp) {
      if (limbChoice === 'leftHand') limbChoice = 'rightHand';
      else if (limbChoice === 'rightHand') limbChoice = 'leftHand';
      else if (limbChoice === 'leftFoot') limbChoice = 'rightFoot';
      else if (limbChoice === 'rightFoot') limbChoice = 'leftFoot';
      mirroredActing = true;
    }
  }

  return { anchorId, limbChoice, mirroredActing };
}

/**
 * Extracts the non-limb acting deltas (torso, chest, neck, head, hips) from a beat's primary
 * peak `'contact'` step so live Smart Snap IK solves hand/limb contact against the character's
 * leaned or turned upper-body posture rather than an upright neutral head/chest.
 */
export function extractBeatPeakActingDelta(
  beatId: StoryContactBeatId,
  mirroredActing = false
): Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> | undefined {
  const beat = CONTACT_BEAT_BY_ID[beatId];
  if (!beat) return undefined;
  const peakStep = beat.steps.find((s) => s.limbMode === 'contact') ?? beat.steps[1];
  if (!peakStep) return undefined;
  const out: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
  const sign = mirroredActing ? -1 : 1;
  let hasAny = false;
  for (const [rawPart, d] of Object.entries(peakStep.delta) as [
    StoryPuppetPartId,
    Partial<StoryPuppetJointPose> | undefined,
  ][]) {
    if (!d || LIMB_PART_IDS.has(rawPart)) continue;
    out[rawPart] = {
      ...(d.rxDeg !== undefined ? { rxDeg: r1(d.rxDeg) || 0 } : {}),
      ...(d.ryDeg !== undefined ? { ryDeg: r1(d.ryDeg * sign) || 0 } : {}),
      ...(d.rzDeg !== undefined ? { rzDeg: r1(d.rzDeg * sign) || 0 } : {}),
      ...(d.offsetX !== undefined ? { offsetX: r3(d.offsetX * sign) || 0 } : {}),
      ...(d.offsetY !== undefined ? { offsetY: r3(d.offsetY) || 0 } : {}),
      ...(d.offsetZ !== undefined ? { offsetZ: r3(d.offsetZ) || 0 } : {}),
    };
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

export interface BuildContactBeatKeyframesInput {
  beatId: StoryContactBeatId;
  startTimeNorm: number;
  sceneDurationSec: number;
  basePose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  baseHandPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  /** Live Smart Snap / saved custom join pose used to drive limb placement, wrist twist & finger curls */
  resolvedContact?: ResolvedBeatContact | null;
  /** Mirrors torso/chest/head reaction yaw & roll when running a single-hand beat on the opposite side */
  mirroredActing?: boolean;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  idPrefix?: string;
}

const swapLeftRightPartId = (id: StoryPuppetPartId): StoryPuppetPartId => {
  if (id.startsWith('left')) return `right${id.slice(4)}` as StoryPuppetPartId;
  if (id.startsWith('right')) return `left${id.slice(5)}` as StoryPuppetPartId;
  return id;
};

/**
 * Synthesizes real timeline StorySceneKeyframes for a Contact Beat anchored at `startTimeNorm`.
 * When `resolvedContact` is supplied (solved live from the rig + saved custom joins), every
 * beat inherits exact shoulder/arm/elbow/wrist placement and Hand Poser finger/wrist state while
 * keeping its signature expressive timing, torso/head reaction, and rhythmic motion offsets.
 */
export function buildContactBeatKeyframes(
  input: BuildContactBeatKeyframesInput
): { beat: ContactBeatDef; keyframes: StorySceneKeyframe[]; startTime: number; endTime: number } {
  const beat = CONTACT_BEAT_BY_ID[input.beatId];
  const safeDurSec = Math.max(0.5, input.sceneDurationSec || 10);
  const spanNorm = Math.min(0.95, beat.durationSec / safeDurSec);
  const startTime = Math.max(0, Math.min(1 - spanNorm, input.startTimeNorm));
  const endTime = Math.min(1, startTime + spanNorm);
  const basePose = input.basePose ?? {};
  const baseHandPoses = input.baseHandPoses;
  const resolved = input.resolvedContact ?? null;
  const mirrorAct = Boolean(input.mirroredActing);
  const prefix = input.idPrefix ?? `beat_${beat.id}_${Date.now()}`;

  const keyframes: StorySceneKeyframe[] = beat.steps.map((step, idx) => {
    const nextPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
    // Preserve all existing base joints first
    for (const [k, v] of Object.entries(basePose) as [StoryPuppetPartId, StoryPuppetJointPose | undefined][]) {
      if (v) nextPose[k] = { ...v };
    }

    const useResolvedLimbs =
      Boolean(resolved) && (step.limbMode === 'contact' || step.limbMode === 'contactOffset');

    if (useResolvedLimbs && resolved) {
      // 1) Apply expressive non-limb acting deltas (torso, chest, neck, head) layered onto basePose
      for (const [rawPart, d] of Object.entries(step.delta) as [
        StoryPuppetPartId,
        Partial<StoryPuppetJointPose> | undefined,
      ][]) {
        if (!d || LIMB_PART_IDS.has(rawPart)) continue;
        const cur = nextPose[rawPart] ?? { ...EMPTY_PUPPET_JOINT_POSE };
        const rySign = mirrorAct ? -1 : 1;
        const rzSign = mirrorAct ? -1 : 1;
        nextPose[rawPart] = {
          rxDeg: r1(cur.rxDeg + (d.rxDeg ?? 0)),
          ryDeg: r1(cur.ryDeg + (d.ryDeg ?? 0) * rySign),
          rzDeg: r1(cur.rzDeg + (d.rzDeg ?? 0) * rzSign),
          offsetX: r3(cur.offsetX + (d.offsetX ?? 0) * rySign),
          offsetY: r3(cur.offsetY + (d.offsetY ?? 0)),
          offsetZ: r3(cur.offsetZ + (d.offsetZ ?? 0)),
        };
      }

      // 2) Apply exact solved / saved-custom limb joints (verbatim — never stacked twice on basePose!)
      for (const [rawPart, patch] of Object.entries(resolved.puppetPatch) as [
        StoryPuppetPartId,
        Partial<StoryPuppetJointPose> | undefined,
      ][]) {
        if (!patch) continue;
        nextPose[rawPart] = {
          ...EMPTY_PUPPET_JOINT_POSE,
          rxDeg: r1(patch.rxDeg ?? 0),
          ryDeg: r1(patch.ryDeg ?? 0),
          rzDeg: r1(patch.rzDeg ?? 0),
          offsetX: r3(patch.offsetX ?? 0),
          offsetY: r3(patch.offsetY ?? 0),
          offsetZ: r3(patch.offsetZ ?? 0),
        };
      }

      // 3) Layer any subtle rhythmic offset on top of the resolved limb (e.g. clap open, eye rub, brush sweep)
      if (step.limbMode === 'contactOffset' && step.limbMotionOffset) {
        for (const [rawPart, off] of Object.entries(step.limbMotionOffset) as [
          StoryPuppetPartId,
          Partial<StoryPuppetJointPose> | undefined,
        ][]) {
          if (!off) continue;
          const targetPart = mirrorAct ? swapLeftRightPartId(rawPart) : rawPart;
          const cur = nextPose[targetPart] ?? { ...EMPTY_PUPPET_JOINT_POSE };
          const sign = mirrorAct ? -1 : 1;
          nextPose[targetPart] = {
            rxDeg: r1(cur.rxDeg + (off.rxDeg ?? 0)),
            ryDeg: r1(cur.ryDeg + (off.ryDeg ?? 0) * sign),
            rzDeg: r1(cur.rzDeg + (off.rzDeg ?? 0) * sign),
            offsetX: r3(cur.offsetX + (off.offsetX ?? 0) * sign),
            offsetY: r3(cur.offsetY + (off.offsetY ?? 0)),
            offsetZ: r3(cur.offsetZ + (off.offsetZ ?? 0)),
          };
        }
      }
    } else {
      // Pure rest step OR fallback when no live rig contact solution was supplied
      for (const [rawPart, d] of Object.entries(step.delta) as [
        StoryPuppetPartId,
        Partial<StoryPuppetJointPose> | undefined,
      ][]) {
        if (!d) continue;
        const cur = nextPose[rawPart] ?? { ...EMPTY_PUPPET_JOINT_POSE };
        nextPose[rawPart] = {
          rxDeg: r1(cur.rxDeg + (d.rxDeg ?? 0)),
          ryDeg: r1(cur.ryDeg + (d.ryDeg ?? 0)),
          rzDeg: r1(cur.rzDeg + (d.rzDeg ?? 0)),
          offsetX: r3(cur.offsetX + (d.offsetX ?? 0)),
          offsetY: r3(cur.offsetY + (d.offsetY ?? 0)),
          offsetZ: r3(cur.offsetZ + (d.offsetZ ?? 0)),
        };
      }
    }

    // Smoothly animate Hand Poser wrist rotation & finger curls in/out when the resolved contact carries them
    let stepHandPoses: { left?: StoryHandPose; right?: StoryHandPose } | undefined;
    if (resolved?.handPoses && (resolved.handPoses.left || resolved.handPoses.right)) {
      if (useResolvedLimbs) {
        stepHandPoses = {
          left: resolved.handPoses.left
            ? { ...resolved.handPoses.left }
            : baseHandPoses?.left
            ? { ...baseHandPoses.left }
            : undefined,
          right: resolved.handPoses.right
            ? { ...resolved.handPoses.right }
            : baseHandPoses?.right
            ? { ...baseHandPoses.right }
            : undefined,
        };
      } else {
        const neutralHand: StoryHandPose = {
          wristBendDeg: 0,
          wristRotateDeg: 0,
          wristTiltDeg: 0,
          fingerBend: 0.15,
          thumbBend: 0.15,
          indexBend: 0.15,
          middleBend: 0.15,
          ringBend: 0.15,
          pinkyBend: 0.15,
          splay: 0,
        };
        stepHandPoses = {
          left: resolved.handPoses.left
            ? { ...(baseHandPoses?.left ?? neutralHand) }
            : baseHandPoses?.left
            ? { ...baseHandPoses.left }
            : undefined,
          right: resolved.handPoses.right
            ? { ...(baseHandPoses?.right ?? neutralHand) }
            : baseHandPoses?.right
            ? { ...baseHandPoses.right }
            : undefined,
        };
      }
    }

    const t = Math.max(0, Math.min(1, startTime + spanNorm * step.u));
    return {
      id: `${prefix}_${idx}`,
      time: Number(t.toFixed(4)),
      kind: 'pose',
      curvePreset: step.curvePreset ?? 'smooth',
      position: [...input.position] as [number, number, number],
      rotationDeg: [...input.rotationDeg] as [number, number, number],
      scale: [...input.scale] as [number, number, number],
      puppetPose: nextPose,
      ...(stepHandPoses ? { handPoses: stepHandPoses } : {}),
    };
  });

  return { beat, keyframes, startTime, endTime };
}

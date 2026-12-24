import type {
  BonePoseAngles,
  CustomClipSlot,
  CustomMotionPreset,
  StoryPinObstacleActionMode,
  StoryPropActionSettings,
  StoryPropPickupHeight,
} from '../../types/maker';
import { clampNum } from './storyHelpers';
import type { CharacterPinMetrics, TargetPropBounds } from './storyPinPathPlanner';

export type StoryActionDesignerCategory =
  | 'traverse'
  | 'sitRest'
  | 'manipulate'
  | 'transitions';

export type StoryActionDesignerId =
  | 'stepOver'
  | 'jumpOver'
  | 'runningJump'
  | 'vaultOver'
  | 'climbOver'
  | 'dropDown'
  | 'standToSit'
  | 'sitToStand'
  | 'leanAgainst'
  | 'kneelCrouch'
  | 'pickUp'
  | 'putDown'
  | 'reachOpen'
  | 'pushPull'
  | 'pivotTurn'
  | 'stopSettle'
  | 'startStep';

export type ActionPropShapeKind =
  | 'obstacleLow'
  | 'obstacleMed'
  | 'wall'
  | 'ledge'
  | 'seat'
  | 'pickupBox'
  | 'doorHandle'
  | 'pushCrate'
  | 'none';

export interface ActionPoseSculptDelta {
  /** Vertical hips offset in meters (-0.6..+0.8) */
  hipsY?: number;
  /** Forward/back travel offset in meters (-0.8..+0.8) */
  rootZ?: number;
  /** Body yaw turn offset in degrees (-180..+180) */
  bodyYaw?: number;
  /** Torso forward lean offset in degrees (-60..+80) */
  torsoLean?: number;
  /** Torso twist yaw offset in degrees (-60..+60) */
  torsoTwist?: number;
  /** Lead thigh lift offset in degrees (-60..+95, positive = lifts knee higher) */
  leadThighLift?: number;
  /** Lead knee bend offset in degrees (-60..+110, positive = tucks shin higher) */
  leadKneeBend?: number;
  /** Lead foot ankle pitch in degrees (-50..+50, positive = toes up) */
  leadFootAngle?: number;
  /** Trail thigh lift offset in degrees (-60..+95) */
  trailThighLift?: number;
  /** Trail knee bend offset in degrees (-60..+110) */
  trailKneeBend?: number;
  /** Trail foot ankle pitch in degrees (-50..+50) */
  trailFootAngle?: number;
  /** Lead arm forward/up lift in degrees (-80..+120) */
  leadArmLift?: number;
  /** Lead elbow bend in degrees (-40..+110) */
  leadElbowBend?: number;
  /** Trail arm forward/up lift in degrees (-80..+120) */
  trailArmLift?: number;
  /** Trail elbow bend in degrees (-40..+110) */
  trailElbowBend?: number;
}

export interface ActionDesignerKeyframe {
  id: string;
  /** Normalized mini-timeline time (0..1) */
  time: number;
  delta: ActionPoseSculptDelta;
}

export type ActionLimbPinTarget = 'leftFoot' | 'rightFoot' | 'leftHand' | 'rightHand';

export type ActionPinSurfaceMode = 'capture' | 'floor' | 'propApex';

export interface ActionLimbPinSpan {
  id: string;
  limb: ActionLimbPinTarget;
  /** Normalized time (0..1) when limb locks */
  lockTime: number;
  /** Normalized time (0..1) when limb releases */
  releaseTime: number;
  /** World-space anchor [x, y, z] in Action Preview coordinates (prop centered near Z=0) */
  anchor: [number, number, number];
  /** Surface mode: capture exact current pos, snap flat to floor, or track prop apex */
  surface: ActionPinSurfaceMode;
  /** Smooth ramp duration in normalized time (default 0.06) */
  easeNorm?: number;
}

export interface ActionPropCarrySpan {
  hand: 'leftHand' | 'rightHand' | 'bothHands';
  grabTime: number;
  releaseTime: number;
}

export const ACTION_SCULPT_KEYS: (keyof ActionPoseSculptDelta)[] = [
  'hipsY',
  'rootZ',
  'bodyYaw',
  'torsoLean',
  'torsoTwist',
  'leadThighLift',
  'leadKneeBend',
  'leadFootAngle',
  'trailThighLift',
  'trailKneeBend',
  'trailFootAngle',
  'leadArmLift',
  'leadElbowBend',
  'trailArmLift',
  'trailElbowBend',
];

export interface StoryActionDesignerParams {
  actionId: StoryActionDesignerId;
  durationSec: number;
  /** Approach / trigger distance in front of prop center (meters) */
  approachDistance: number;
  /** Anticipation crouch/wind-up intensity (0..1.5) */
  anticipation: number;
  /** Vertical knee/hip clearance lift scale (0.4..1.8) */
  clearanceLift: number;
  /** Forward torso lean intensity (-1..1.5) */
  torsoLean: number;
  /** Hand reach / plant height offset (-0.4..0.5m) */
  handPlantHeight: number;
  /** Arm spread / balance width (0..1.6) */
  armSpread: number;
  /** Landing knee absorption / settle softness (0..1.6) */
  landingAbsorb: number;
  /** Lead side for asymmetric steps/vaults/reaches */
  leadSide: 'left' | 'right';
  /** Turn angle in degrees for pivotTurn (-180..180) */
  turnAngleDeg: number;
  /** Normalized phase boundary: end of anticipation / entry (0.12..0.48) */
  phaseEntryEnd: number;
  /** Normalized phase boundary: end of peak / contact (0.45..0.85) */
  phasePeakEnd: number;
  /** Optional hand-keyed pose sculpt keyframes authored on the Action Designer mini timeline */
  customKeys?: ActionDesignerKeyframe[];
  /** Optional limb lock & release contact pins (2-bone IK pinned to floor, current pos, or prop apex) */
  limbPins?: ActionLimbPinSpan[];
  /** Optional prop carry span (attaches preview prop to hand(s) for Pick Up / Put Down) */
  propCarry?: ActionPropCarrySpan | null;
}

export interface StoryActionDesignerPresetDef {
  id: StoryActionDesignerId;
  category: StoryActionDesignerCategory;
  label: string;
  shortLabel: string;
  description: string;
  slot: CustomClipSlot;
  propShape: ActionPropShapeKind;
  defaultPropHeight: number;
  defaultPropDepth: number;
  defaultPropWidth: number;
  /** Recommended Pin & Path obstacle mode if applicable */
  pinObstacleMode?: StoryPinObstacleActionMode;
  params: StoryActionDesignerParams;
}

export const STORY_ACTION_CATEGORIES: {
  id: StoryActionDesignerCategory;
  label: string;
  shortLabel: string;
  hint: string;
}[] = [
  {
    id: 'traverse',
    label: 'Obstacles & Traversal',
    shortLabel: 'Obstacles',
    hint: 'Step, jump, vault, climb, and drop across measured obstacles',
  },
  {
    id: 'sitRest',
    label: 'Sit & Rest',
    shortLabel: 'Sit & Rest',
    hint: 'Stand-to-sit, sit-to-stand, lean, and kneel with butt/knee contact',
  },
  {
    id: 'manipulate',
    label: 'Pick Up & Manipulate',
    shortLabel: 'Pick Up',
    hint: 'Height-aware pickups, placement, opening, and pushing',
  },
  {
    id: 'transitions',
    label: 'Turns & Transitions',
    shortLabel: 'Turns',
    hint: 'Foot-stepping pivots, smooth braking, and start push-offs',
  },
];

export const DEFAULT_STEP_OVER_STANDOFF_M = 0.14;

/**
 * Computes the exact close-front start Z and far-side landing Z for a Step Over
 * relative to a prop centered at Z = 0 with thickness `propDepthMeters`.
 * Starts the character right at the front face of the obstacle (default 0.14m standoff)
 * so the lead foot lifts straight up over the obstacle without sliding the body forward.
 */
export function computeStepOverEndpoints(
  propDepthMeters: number,
  approachDistance: number = DEFAULT_STEP_OVER_STANDOFF_M
): { startZ: number; endZ: number; frontStandoff: number } {
  const propD = Math.max(0.12, propDepthMeters);
  const frontStandoff = clampNum(approachDistance, 0.08, 1.6);
  const startZ = -(propD * 0.5 + frontStandoff);
  const farMargin = clampNum(frontStandoff + 0.02, 0.14, 0.45);
  const endZ = propD * 0.5 + farMargin;
  return { startZ, endZ, frontStandoff };
}

/**
 * Non-sliding pelvis progression curve for Step Over (`u: 0..1`):
 * - u 0.00..0.28: holds pelvis anchored over the planted back foot right in front of the log
 *   (only ~4% forward balance shift) while the lead knee lifts high over the front bark.
 * - u 0.28..0.60: smoothly shifts pelvis across the log crest as the lead foot reaches and plants
 *   on the far side, pivoting naturally over the locked back foot.
 * - u 0.60..0.88: settles pelvis onto the planted far lead foot while the back foot clears the log.
 * - u 0.88..1.00: finishes balanced recovery on the far side.
 */
export function easeStepOverPelvisProgress(u: number): number {
  const t = clampNum(u, 0, 1);
  const knots: [number, number][] = [
    [0.0, 0.0],
    [0.28, 0.04],
    [0.44, 0.28],
    [0.6, 0.64],
    [0.86, 0.96],
    [1.0, 1.0],
  ];
  for (let i = 0; i < knots.length - 1; i++) {
    const [u0, p0] = knots[i];
    const [u1, p1] = knots[i + 1];
    if (t <= u1) {
      const local = clampNum((t - u0) / Math.max(1e-5, u1 - u0), 0, 1);
      const s = local * local * (3 - 2 * local);
      return p0 + (p1 - p0) * (local * 0.35 + s * 0.65);
    }
  }
  return 1.0;
}

export const STORY_ACTION_DESIGNER_PRESETS: StoryActionDesignerPresetDef[] = [
  // ===================== OBSTACLES & TRAVERSAL =====================
  {
    id: 'stepOver',
    category: 'traverse',
    label: 'Step Over',
    shortLabel: 'Step Over',
    description: 'Start right at the log, lock back foot, lift lead knee cleanly over',
    slot: 'walk',
    propShape: 'obstacleLow',
    defaultPropHeight: 0.34,
    defaultPropDepth: 0.32,
    defaultPropWidth: 1.15,
    pinObstacleMode: 'stepOver',
    params: {
      actionId: 'stepOver',
      durationSec: 1.15,
      approachDistance: DEFAULT_STEP_OVER_STANDOFF_M,
      anticipation: 0.55,
      clearanceLift: 1.05,
      torsoLean: 0.42,
      handPlantHeight: 0,
      armSpread: 0.55,
      landingAbsorb: 0.65,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.62,
    },
  },
  {
    id: 'jumpOver',
    category: 'traverse',
    label: 'Stationary Jump',
    shortLabel: 'Stationary Jump',
    description: 'Two-foot crouch launch, tucked mid-air arc, and spring landing settle',
    slot: 'jump',
    propShape: 'obstacleMed',
    defaultPropHeight: 0.58,
    defaultPropDepth: 0.46,
    defaultPropWidth: 1.1,
    pinObstacleMode: 'hopOver',
    params: {
      actionId: 'jumpOver',
      durationSec: 1.05,
      approachDistance: 0.42,
      anticipation: 1.0,
      clearanceLift: 1.15,
      torsoLean: 0.55,
      handPlantHeight: 0,
      armSpread: 0.85,
      landingAbsorb: 1.0,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.26,
      phasePeakEnd: 0.68,
    },
  },
  {
    id: 'runningJump',
    category: 'traverse',
    label: 'Running Jump',
    shortLabel: 'Running Jump',
    description: 'Run-up strides into single-foot launch ahead of obstacle, split-stride flight & spring landing',
    slot: 'jump',
    propShape: 'obstacleMed',
    defaultPropHeight: 0.56,
    defaultPropDepth: 0.44,
    defaultPropWidth: 1.15,
    pinObstacleMode: 'hopOver',
    params: {
      actionId: 'runningJump',
      durationSec: 1.38,
      approachDistance: 1.45,
      anticipation: 0.9,
      clearanceLift: 1.15,
      torsoLean: 0.72,
      handPlantHeight: 0,
      armSpread: 0.85,
      landingAbsorb: 1.1,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.42,
      phasePeakEnd: 0.74,
    },
  },
  {
    id: 'vaultOver',
    category: 'traverse',
    label: 'Vault Over',
    shortLabel: 'Vault Over',
    description: 'Reach forward, plant hands on top edge, sweep legs over, and land',
    slot: 'jump',
    propShape: 'wall',
    defaultPropHeight: 0.92,
    defaultPropDepth: 0.42,
    defaultPropWidth: 1.35,
    pinObstacleMode: 'vaultOver',
    params: {
      actionId: 'vaultOver',
      durationSec: 1.25,
      approachDistance: 0.62,
      anticipation: 0.88,
      clearanceLift: 1.15,
      torsoLean: 0.95,
      handPlantHeight: 0.04,
      armSpread: 0.9,
      landingAbsorb: 0.95,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.68,
    },
  },
  {
    id: 'climbOver',
    category: 'traverse',
    label: 'Climb / Mantle',
    shortLabel: 'Climb',
    description: 'High dual-hand grab, chest pull-up, knee mantle, and top-out rise',
    slot: 'jump',
    propShape: 'ledge',
    defaultPropHeight: 1.28,
    defaultPropDepth: 0.72,
    defaultPropWidth: 1.45,
    pinObstacleMode: 'vaultOver',
    params: {
      actionId: 'climbOver',
      durationSec: 1.85,
      approachDistance: 0.48,
      anticipation: 0.82,
      clearanceLift: 1.2,
      torsoLean: 0.92,
      handPlantHeight: 0.08,
      armSpread: 0.75,
      landingAbsorb: 0.85,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.74,
    },
  },
  {
    id: 'dropDown',
    category: 'traverse',
    label: 'Drop & Land',
    shortLabel: 'Drop Down',
    description: 'Step off an elevated ledge with controlled knee absorption',
    slot: 'jump',
    propShape: 'ledge',
    defaultPropHeight: 0.82,
    defaultPropDepth: 0.7,
    defaultPropWidth: 1.25,
    params: {
      actionId: 'dropDown',
      durationSec: 1.05,
      approachDistance: 0.25,
      anticipation: 0.45,
      clearanceLift: 0.85,
      torsoLean: 0.5,
      handPlantHeight: 0,
      armSpread: 0.95,
      landingAbsorb: 1.25,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.22,
      phasePeakEnd: 0.62,
    },
  },

  // ===================== SIT & REST =====================
  {
    id: 'standToSit',
    category: 'sitRest',
    label: 'Stand → Sit',
    shortLabel: 'Stand → Sit',
    description: 'Hinge hips back, lower butt cleanly to seat height, and settle',
    slot: 'sit',
    propShape: 'seat',
    defaultPropHeight: 0.48,
    defaultPropDepth: 0.48,
    defaultPropWidth: 0.95,
    params: {
      actionId: 'standToSit',
      durationSec: 1.35,
      approachDistance: 0.36,
      anticipation: 0.75,
      clearanceLift: 1.0,
      torsoLean: 0.68,
      handPlantHeight: 0,
      armSpread: 0.45,
      landingAbsorb: 0.8,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.76,
    },
  },
  {
    id: 'sitToStand',
    category: 'sitRest',
    label: 'Sit → Stand',
    shortLabel: 'Sit → Stand',
    description: 'Lean nose over toes, drive through heels, and rise upright',
    slot: 'idle',
    propShape: 'seat',
    defaultPropHeight: 0.48,
    defaultPropDepth: 0.48,
    defaultPropWidth: 0.95,
    params: {
      actionId: 'sitToStand',
      durationSec: 1.25,
      approachDistance: 0.36,
      anticipation: 0.9,
      clearanceLift: 1.0,
      torsoLean: 0.82,
      handPlantHeight: 0,
      armSpread: 0.4,
      landingAbsorb: 0.55,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.32,
      phasePeakEnd: 0.75,
    },
  },
  {
    id: 'leanAgainst',
    category: 'sitRest',
    label: 'Lean Against',
    shortLabel: 'Lean',
    description: 'Settle shoulder/back comfortably against a wall, post, or rail',
    slot: 'idle',
    propShape: 'wall',
    defaultPropHeight: 1.25,
    defaultPropDepth: 0.32,
    defaultPropWidth: 1.3,
    params: {
      actionId: 'leanAgainst',
      durationSec: 1.3,
      approachDistance: 0.32,
      anticipation: 0.5,
      clearanceLift: 0.8,
      torsoLean: -0.55,
      handPlantHeight: 0,
      armSpread: 0.35,
      landingAbsorb: 0.7,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.3,
      phasePeakEnd: 0.75,
    },
  },
  {
    id: 'kneelCrouch',
    category: 'sitRest',
    label: 'Kneel / Crouch',
    shortLabel: 'Kneel',
    description: 'Drop smoothly to one knee or low inspect crouch',
    slot: 'sneak',
    propShape: 'pickupBox',
    defaultPropHeight: 0.28,
    defaultPropDepth: 0.35,
    defaultPropWidth: 0.45,
    params: {
      actionId: 'kneelCrouch',
      durationSec: 1.35,
      approachDistance: 0.48,
      anticipation: 0.7,
      clearanceLift: 0.95,
      torsoLean: 0.65,
      handPlantHeight: 0,
      armSpread: 0.42,
      landingAbsorb: 0.9,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.74,
    },
  },

  // ===================== PICK UP & MANIPULATE =====================
  {
    id: 'pickUp',
    category: 'manipulate',
    label: 'Pick Up Object',
    shortLabel: 'Pick Up',
    description: 'Height-adaptive bend/reach to grasp an item and lift to carry',
    slot: 'interact',
    propShape: 'pickupBox',
    defaultPropHeight: 0.32,
    defaultPropDepth: 0.32,
    defaultPropWidth: 0.32,
    params: {
      actionId: 'pickUp',
      durationSec: 1.35,
      approachDistance: 0.46,
      anticipation: 0.75,
      clearanceLift: 1.0,
      torsoLean: 0.85,
      handPlantHeight: 0,
      armSpread: 0.45,
      landingAbsorb: 0.65,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.32,
      phasePeakEnd: 0.62,
    },
  },
  {
    id: 'putDown',
    category: 'manipulate',
    label: 'Place / Put Down',
    shortLabel: 'Put Down',
    description: 'Lower carried item onto ground or table height and release',
    slot: 'interact',
    propShape: 'seat',
    defaultPropHeight: 0.74,
    defaultPropDepth: 0.55,
    defaultPropWidth: 0.9,
    params: {
      actionId: 'putDown',
      durationSec: 1.25,
      approachDistance: 0.48,
      anticipation: 0.65,
      clearanceLift: 1.0,
      torsoLean: 0.65,
      handPlantHeight: 0.02,
      armSpread: 0.4,
      landingAbsorb: 0.55,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.3,
      phasePeakEnd: 0.64,
    },
  },
  {
    id: 'reachOpen',
    category: 'manipulate',
    label: 'Reach & Open',
    shortLabel: 'Reach / Open',
    description: 'Extend lead hand to handle/lever height, turn, and pull open',
    slot: 'interact',
    propShape: 'doorHandle',
    defaultPropHeight: 1.0,
    defaultPropDepth: 0.18,
    defaultPropWidth: 0.92,
    params: {
      actionId: 'reachOpen',
      durationSec: 1.2,
      approachDistance: 0.54,
      anticipation: 0.55,
      clearanceLift: 0.9,
      torsoLean: 0.38,
      handPlantHeight: 0,
      armSpread: 0.38,
      landingAbsorb: 0.5,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.3,
      phasePeakEnd: 0.68,
    },
  },
  {
    id: 'pushPull',
    category: 'manipulate',
    label: 'Push / Brace',
    shortLabel: 'Push / Pull',
    description: 'Plant both palms at chest height, drive forward with braced legs',
    slot: 'interact',
    propShape: 'pushCrate',
    defaultPropHeight: 1.02,
    defaultPropDepth: 0.72,
    defaultPropWidth: 0.85,
    params: {
      actionId: 'pushPull',
      durationSec: 1.45,
      approachDistance: 0.56,
      anticipation: 0.9,
      clearanceLift: 0.95,
      torsoLean: 1.05,
      handPlantHeight: 0,
      armSpread: 0.65,
      landingAbsorb: 0.85,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.28,
      phasePeakEnd: 0.74,
    },
  },

  // ===================== TURNS & TRANSITIONS =====================
  {
    id: 'pivotTurn',
    category: 'transitions',
    label: 'Pivot / Turn in Place',
    shortLabel: 'Pivot Turn',
    description: 'Deliberate foot-stepping 90° or 180° turn with head lead',
    slot: 'walk',
    propShape: 'none',
    defaultPropHeight: 0,
    defaultPropDepth: 0,
    defaultPropWidth: 0,
    params: {
      actionId: 'pivotTurn',
      durationSec: 0.95,
      approachDistance: 0,
      anticipation: 0.65,
      clearanceLift: 1.0,
      torsoLean: 0.2,
      handPlantHeight: 0,
      armSpread: 0.45,
      landingAbsorb: 0.6,
      leadSide: 'right',
      turnAngleDeg: 180,
      phaseEntryEnd: 0.25,
      phasePeakEnd: 0.72,
    },
  },
  {
    id: 'stopSettle',
    category: 'transitions',
    label: 'Stop & Settle',
    shortLabel: 'Stop & Settle',
    description: 'Heel-brake plant out of walk/run into relaxed balanced stance',
    slot: 'idle',
    propShape: 'none',
    defaultPropHeight: 0,
    defaultPropDepth: 0,
    defaultPropWidth: 0,
    params: {
      actionId: 'stopSettle',
      durationSec: 0.85,
      approachDistance: 0,
      anticipation: 0.75,
      clearanceLift: 0.85,
      torsoLean: -0.25,
      handPlantHeight: 0,
      armSpread: 0.6,
      landingAbsorb: 0.95,
      leadSide: 'left',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.3,
      phasePeakEnd: 0.68,
    },
  },
  {
    id: 'startStep',
    category: 'transitions',
    label: 'Start Push-Off',
    shortLabel: 'Start Step',
    description: 'Natural forward weight lean and first push-off stride from idle',
    slot: 'walk',
    propShape: 'none',
    defaultPropHeight: 0,
    defaultPropDepth: 0,
    defaultPropWidth: 0,
    params: {
      actionId: 'startStep',
      durationSec: 0.75,
      approachDistance: 0,
      anticipation: 0.7,
      clearanceLift: 0.95,
      torsoLean: 0.55,
      handPlantHeight: 0,
      armSpread: 0.55,
      landingAbsorb: 0.5,
      leadSide: 'right',
      turnAngleDeg: 0,
      phaseEntryEnd: 0.32,
      phasePeakEnd: 0.74,
    },
  },
];

export const STORY_ACTION_OVERRIDES_STORAGE_KEY = 'story_action_designer_overrides_v1';

export function loadStoryActionPresetOverrides(): Partial<
  Record<StoryActionDesignerId, StoryActionDesignerParams>
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORY_ACTION_OVERRIDES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveStoryActionPresetOverrides(
  overrides: Partial<Record<StoryActionDesignerId, StoryActionDesignerParams>>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORY_ACTION_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
}

export function getActionPresetById(id: StoryActionDesignerId): StoryActionDesignerPresetDef {
  return (
    STORY_ACTION_DESIGNER_PRESETS.find((p) => p.id === id) ?? STORY_ACTION_DESIGNER_PRESETS[0]
  );
}

export interface ActionBiomechanicalFit {
  propHeightMeters: number;
  propDepthMeters: number;
  propWidthMeters: number;
  characterHeightMeters: number;
  legLengthMeters: number;
  hipHeightMeters: number;
  heightPctOfLeg: number;
  heightPctOfHip: number;
  status: 'optimal' | 'tight' | 'mismatch';
  recommendedActionId: StoryActionDesignerId;
  recommendedLabel: string;
  pickupHeightZone: StoryPropPickupHeight;
  summary: string;
}

/**
 * Compares measured character proportions against measured (or custom) prop dimensions
 * to recommend the most biomechanically believable interaction.
 */
export function analyzeActionFit(params: {
  actionId: StoryActionDesignerId;
  metrics: CharacterPinMetrics;
  propHeightMeters: number;
  propDepthMeters: number;
  propWidthMeters?: number;
  propBounds?: TargetPropBounds | null;
}): ActionBiomechanicalFit {
  const leg = clampNum(params.metrics.legLengthMeters || 0.78, 0.28, 1.55);
  const hip = clampNum(params.metrics.standingHipsY || leg * 1.08, 0.32, 1.75);
  const charHeight = Math.round(hip * 2.02 * 100) / 100;

  const h = Math.max(0, params.propHeightMeters);
  const d = Math.max(0.05, params.propDepthMeters);
  const w = Math.max(0.1, params.propWidthMeters ?? 0.9);
  const heightPctOfLeg = Math.round((h / leg) * 100);
  const heightPctOfHip = Math.round((h / hip) * 100);

  const pickupHeightZone: StoryPropPickupHeight =
    h < leg * 0.42
      ? 'floor'
      : h < hip * 0.95
      ? 'waist'
      : h < charHeight * 0.85
      ? 'table'
      : 'overhead';

  const preset = getActionPresetById(params.actionId);

  if (preset.category === 'traverse') {
    let rec: StoryActionDesignerId = 'stepOver';
    if (params.actionId === 'dropDown') {
      rec = 'dropDown';
    } else if (h <= leg * 0.58 && d <= leg * 1.05) {
      rec = 'stepOver';
    } else if (h <= leg * 0.92 && d <= leg * 1.15) {
      rec = 'jumpOver';
    } else if (h <= leg * 1.48) {
      rec = 'vaultOver';
    } else {
      rec = 'climbOver';
    }
    const recDef = getActionPresetById(rec);
    const matches =
      rec === params.actionId ||
      params.actionId === 'dropDown' ||
      (rec === 'jumpOver' && params.actionId === 'runningJump');
    const isTight =
      !matches &&
      ((params.actionId === 'stepOver' && h <= leg * 0.68) ||
        ((params.actionId === 'jumpOver' || params.actionId === 'runningJump') && h <= leg * 1.12) ||
        (params.actionId === 'vaultOver' && h <= leg * 1.62));
    return {
      propHeightMeters: h,
      propDepthMeters: d,
      propWidthMeters: w,
      characterHeightMeters: charHeight,
      legLengthMeters: leg,
      hipHeightMeters: hip,
      heightPctOfLeg,
      heightPctOfHip,
      status: matches ? 'optimal' : isTight ? 'tight' : 'mismatch',
      recommendedActionId: rec,
      recommendedLabel: recDef.label,
      pickupHeightZone,
      summary: matches
        ? `${h.toFixed(2)}m (${heightPctOfLeg}% leg) fits ${preset.shortLabel} cleanly`
        : `${h.toFixed(2)}m (${heightPctOfLeg}% leg) — ${recDef.label} fits best`,
    };
  }

  if (preset.category === 'sitRest') {
    const isSit = params.actionId === 'standToSit' || params.actionId === 'sitToStand';
    if (isSit) {
      const ratio = h / leg;
      const status =
        ratio >= 0.35 && ratio <= 0.88
          ? 'optimal'
          : ratio >= 0.22 && ratio <= 1.05
          ? 'tight'
          : 'mismatch';
      const note =
        ratio < 0.35
          ? `Low seat (${h.toFixed(2)}m · deep knee bend)`
          : ratio > 0.88
          ? `Tall perch (${h.toFixed(2)}m · high hop-up)`
          : `Seat ${h.toFixed(2)}m (${heightPctOfLeg}% leg) · natural knee angle`;
      return {
        propHeightMeters: h,
        propDepthMeters: d,
        propWidthMeters: w,
        characterHeightMeters: charHeight,
        legLengthMeters: leg,
        hipHeightMeters: hip,
        heightPctOfLeg,
        heightPctOfHip,
        status,
        recommendedActionId: params.actionId,
        recommendedLabel: preset.label,
        pickupHeightZone,
        summary: note,
      };
    }
    return {
      propHeightMeters: h,
      propDepthMeters: d,
      propWidthMeters: w,
      characterHeightMeters: charHeight,
      legLengthMeters: leg,
      hipHeightMeters: hip,
      heightPctOfLeg,
      heightPctOfHip,
      status: 'optimal',
      recommendedActionId: params.actionId,
      recommendedLabel: preset.label,
      pickupHeightZone,
      summary: `Contact at ${h.toFixed(2)}m (${heightPctOfHip}% hip height)`,
    };
  }

  if (preset.category === 'manipulate') {
    const zoneLabel =
      pickupHeightZone === 'floor'
        ? 'Floor bend'
        : pickupHeightZone === 'waist'
        ? 'Waist reach'
        : pickupHeightZone === 'table'
        ? 'Chest/table reach'
        : 'Overhead reach';
    return {
      propHeightMeters: h,
      propDepthMeters: d,
      propWidthMeters: w,
      characterHeightMeters: charHeight,
      legLengthMeters: leg,
      hipHeightMeters: hip,
      heightPctOfLeg,
      heightPctOfHip,
      status: 'optimal',
      recommendedActionId: params.actionId,
      recommendedLabel: preset.label,
      pickupHeightZone,
      summary: `${zoneLabel} · ${h.toFixed(2)}m target height`,
    };
  }

  return {
    propHeightMeters: 0,
    propDepthMeters: 0,
    propWidthMeters: 0,
    characterHeightMeters: charHeight,
    legLengthMeters: leg,
    hipHeightMeters: hip,
    heightPctOfLeg: 0,
    heightPctOfHip: 0,
    status: 'optimal',
    recommendedActionId: params.actionId,
    recommendedLabel: preset.label,
    pickupHeightZone: 'waist',
    summary: `Character leg ${leg.toFixed(2)}m · hip ${hip.toFixed(2)}m`,
  };
}

export interface ActiveLimbPinVisual {
  id: string;
  limb: ActionLimbPinTarget;
  anchor: [number, number, number];
  weight: number;
}

export interface EvaluatedActionFrame {
  bones: Record<string, BonePoseAngles>;
  hipsOffsetY: number;
  rootOffsetZ: number;
  rootOffsetY: number;
  rootYawDeg: number;
  phaseLabel: 'Approach' | 'Anticipation' | 'Contact / Peak' | 'Recovery';
  /** Active locked contact pins at this frame (for 3D contact ring markers) */
  activeLimbPins: ActiveLimbPinVisual[];
  /** Optional carried prop world position when propCarry is active */
  propCarryPos: [number, number, number] | null;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Shared contact/apex point of the preview prop in Action Designer world coordinates.
 * Used both by 3D prop placement and by 'propApex' hand/foot contact pins.
 */
export function computeActionPropContactPoint(params: {
  propShape: ActionPropShapeKind;
  actionId: StoryActionDesignerId;
  propHeight: number;
  propDepth: number;
  propWidth?: number;
}): [number, number, number] {
  const h = Math.max(0.05, params.propHeight);
  const d = Math.max(0.12, params.propDepth);
  const w = Math.max(0.18, params.propWidth ?? 0.9);
  if (params.propShape === 'seat') {
    return [0, h + 0.02, -0.22 + d * 0.12];
  }
  if (params.propShape === 'obstacleLow') {
    return [0, h + 0.02, 0];
  }
  if (params.propShape === 'doorHandle') {
    return [w * 0.25, h, 0.16];
  }
  if (params.propShape === 'pickupBox') {
    const boxZ = 0.22;
    const crateSize = 0.24;
    if (h > 0.3) {
      const pedH = Math.max(0.08, h - crateSize * 0.5);
      return [0, pedH + crateSize * 0.5, boxZ - 0.04];
    }
    const itemH = Math.max(0.14, h);
    return [0, itemH * 0.55, boxZ];
  }
  if (params.propShape === 'pushCrate') {
    return [0, Math.min(h * 0.78, 1.05), 0.34 - d * 0.5];
  }
  const zCenter =
    params.actionId === 'dropDown' ? -d * 0.35 : params.actionId === 'leanAgainst' ? -0.34 : 0;
  return [0, h + 0.02, zCenter];
}

export function evaluateLimbPinWeight(pin: ActionLimbPinSpan, u: number): number {
  const lockT = clampNum(Math.min(pin.lockTime, pin.releaseTime), 0, 1);
  const relT = clampNum(Math.max(pin.lockTime, pin.releaseTime), 0, 1);
  const ease = clampNum(pin.easeNorm ?? 0.06, 0.01, 0.2);
  if (u >= lockT && u <= relT) return 1;
  if (u < lockT) {
    if (lockT <= 0.001) return 1;
    if (u <= lockT - ease) return 0;
    return smoothstep((u - (lockT - ease)) / ease);
  }
  if (relT >= 0.999) return 1;
  if (u >= relT + ease) return 0;
  return 1 - smoothstep((u - relT) / ease);
}

/**
 * Computes approximate world-space 3D positions of both feet and both hands for an evaluated pose,
 * using the character's measured proportions (leg length & standing hips height).
 */
export function computeActionLimbPositions(
  frame: Pick<EvaluatedActionFrame, 'bones' | 'hipsOffsetY' | 'rootOffsetY' | 'rootOffsetZ' | 'rootYawDeg'>,
  metrics: CharacterPinMetrics
): Record<ActionLimbPinTarget, [number, number, number]> {
  const leg = clampNum(metrics.legLengthMeters || 0.78, 0.28, 1.55);
  const hipBase = clampNum(metrics.standingHipsY || leg * 1.08, 0.32, 1.75);
  const thighLen = leg * 0.51;
  const shinLen = leg * 0.49;
  const ankleClear = Math.max(0.03, hipBase - leg);
  const hipHalfW = leg * 0.14;
  const shoulderHalfW = leg * 0.24;
  const torsoLen = hipBase * 0.56;
  const upperArmLen = leg * 0.38;
  const forearmLen = leg * 0.37;

  const hipsY = hipBase + frame.rootOffsetY + frame.hipsOffsetY;
  const hipsZ = frame.rootOffsetZ;
  const yawRad = frame.rootYawDeg * DEG2RAD;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);

  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    Math.round((lx * cosY + lz * sinY) * 1000) / 1000,
    Math.round(ly * 1000) / 1000,
    Math.round((hipsZ + (-lx * sinY + lz * cosY)) * 1000) / 1000,
  ];

  const solveLegFK = (sideX: number, upper: BonePoseAngles | undefined, lower: BonePoseAngles | undefined) => {
    const a1 = (upper?.[0] ?? 0) * DEG2RAD;
    const a2 = (lower?.[0] ?? 0) * DEG2RAD;
    const kneeZ = -thighLen * Math.sin(a1);
    const kneeY = hipsY - thighLen * Math.cos(a1);
    const ankleZ = kneeZ - shinLen * Math.sin(a1 + a2);
    const ankleY = kneeY - shinLen * Math.cos(a1 + a2) - ankleClear * 0.35;
    return toWorld(sideX, Math.max(0.01, ankleY), ankleZ);
  };

  const torsoPitch =
    ((frame.bones.hips?.[0] ?? 0) + (frame.bones.spine?.[0] ?? 0) + (frame.bones.chest?.[0] ?? 0)) *
    DEG2RAD;
  const shLocalZ = torsoLen * Math.sin(torsoPitch);
  const shY = hipsY + torsoLen * Math.cos(torsoPitch);

  const solveArmFK = (sideX: number, upper: BonePoseAngles | undefined, lower: BonePoseAngles | undefined) => {
    const a1 = (upper?.[0] ?? 0) * DEG2RAD;
    const a2 = (lower?.[0] ?? 0) * DEG2RAD;
    const elbowZ = shLocalZ - upperArmLen * Math.sin(a1);
    const elbowY = shY - upperArmLen * Math.cos(a1);
    const handZ = elbowZ - forearmLen * Math.sin(a1 + a2);
    const handY = elbowY - forearmLen * Math.cos(a1 + a2);
    return toWorld(sideX, handY, handZ);
  };

  return {
    leftFoot: solveLegFK(hipHalfW, frame.bones.leftUpperLeg, frame.bones.leftLowerLeg),
    rightFoot: solveLegFK(-hipHalfW, frame.bones.rightUpperLeg, frame.bones.rightLowerLeg),
    leftHand: solveArmFK(shoulderHalfW, frame.bones.leftUpperArm, frame.bones.leftLowerArm),
    rightHand: solveArmFK(-shoulderHalfW, frame.bones.rightUpperArm, frame.bones.rightLowerArm),
  };
}

/**
 * Analytical 2-bone sagittal leg IK: solves thigh pitch (rx), knee bend (rx >= 0),
 * and flat-foot ankle counter-pitch to keep a foot pinned at (targetLocalZ, targetY).
 */
function solveSagittalLegIK(
  hipY: number,
  targetLocalZ: number,
  targetY: number,
  thighLen: number,
  shinLen: number
): { thighRx: number; kneeRx: number; footRx: number } {
  const dz = targetLocalZ;
  const dy = targetY - hipY;
  const minDist = Math.abs(thighLen - shinLen) + 0.03;
  const maxDist = (thighLen + shinLen) * 0.992;
  const dist = clampNum(Math.hypot(dz, dy), minDist, maxDist);
  const cosKnee = clampNum(
    (dist * dist - thighLen * thighLen - shinLen * shinLen) / (2 * thighLen * shinLen),
    -1,
    1
  );
  const a2 = Math.acos(cosKnee); // >= 0 bends shin backward (anatomical knee flexion)
  const phi = Math.atan2(-dz, -dy);
  const alpha = Math.atan2(shinLen * Math.sin(a2), thighLen + shinLen * Math.cos(a2));
  const a1 = phi - alpha;

  const thighRx = clampNum(a1 * RAD2DEG, -125, 85);
  const kneeRx = clampNum(a2 * RAD2DEG, 0, 145);
  const footRx = clampNum(-(thighRx + kneeRx), -48, 48);
  return { thighRx, kneeRx, footRx };
}

/**
 * Analytical 2-bone sagittal arm IK: solves upper arm pitch (rx) and elbow flexion (rx <= 0)
 * so a hand remains planted on a wall top, ledge, handle, or pickup object.
 */
function solveSagittalArmIK(
  shoulderLocalZ: number,
  shoulderY: number,
  targetLocalZ: number,
  targetY: number,
  upperArmLen: number,
  forearmLen: number
): { upperArmRx: number; elbowRx: number } {
  const dz = targetLocalZ - shoulderLocalZ;
  const dy = targetY - shoulderY;
  const minDist = Math.abs(upperArmLen - forearmLen) + 0.03;
  const maxDist = (upperArmLen + forearmLen) * 0.992;
  const dist = clampNum(Math.hypot(dz, dy), minDist, maxDist);
  const cosElbow = clampNum(
    (dist * dist - upperArmLen * upperArmLen - forearmLen * forearmLen) / (2 * upperArmLen * forearmLen),
    -1,
    1
  );
  const beta = Math.acos(cosElbow); // magnitude of elbow bend
  const a2 = -beta; // negative rx bends forearm forward/inward anatomically
  const phi = Math.atan2(-dz, -dy);
  const alpha = Math.atan2(forearmLen * Math.sin(beta), upperArmLen + forearmLen * Math.cos(beta));
  const a1 = phi + alpha;

  return {
    upperArmRx: clampNum(a1 * RAD2DEG, -165, 85),
    elbowRx: clampNum(a2 * RAD2DEG, -145, 0),
  };
}

/**
 * Captures the ideal 3D anchor point when the user clicks Lock on a foot or hand at time u.
 */
export function resolveLimbPinAnchorForSurface(params: {
  action: StoryActionDesignerParams;
  u: number;
  limb: ActionLimbPinTarget;
  surface: ActionPinSurfaceMode;
  metrics: CharacterPinMetrics;
  propShape: ActionPropShapeKind;
  propHeightMeters: number;
  propDepthMeters: number;
  propWidthMeters?: number;
  mirror?: boolean;
  draftSculptDelta?: ActionPoseSculptDelta | null;
}): [number, number, number] {
  const leg = clampNum(params.metrics.legLengthMeters || 0.78, 0.28, 1.55);
  const isFoot = params.limb === 'leftFoot' || params.limb === 'rightFoot';
  const isLeft = params.limb === 'leftFoot' || params.limb === 'leftHand';
  const sideX = (isLeft ? 1 : -1) * (isFoot ? leg * 0.14 : leg * 0.24);

  if (params.surface === 'propApex' && params.propShape !== 'none') {
    const [px, py, pz] = computeActionPropContactPoint({
      propShape: params.propShape,
      actionId: params.action.actionId,
      propHeight: params.propHeightMeters,
      propDepth: params.propDepthMeters,
      propWidth: params.propWidthMeters,
    });
    const xOut = params.propShape === 'doorHandle' ? px : sideX;
    return [Math.round(xOut * 1000) / 1000, Math.round(py * 1000) / 1000, Math.round(pz * 1000) / 1000];
  }

  // Evaluate current pose WITHOUT existing pins on this limb to capture clean world coordinates
  const frame = evaluateActionDesignerFrame({
    action: params.action,
    u: params.u,
    metrics: params.metrics,
    propHeightMeters: params.propHeightMeters,
    propDepthMeters: params.propDepthMeters,
    mirror: params.mirror,
    draftSculptDelta: params.draftSculptDelta,
  });
  const pos = computeActionLimbPositions(frame, params.metrics)[params.limb];
  if (params.surface === 'floor') {
    return [pos[0], 0.03, pos[2]];
  }
  return pos;
}

function smoothstep(t: number): number {
  const c = clampNum(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function bell(t: number): number {
  return Math.sin(clampNum(t, 0, 1) * Math.PI);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic underdamped second-order spring-damper landing impulse response.
 * Simulates alive post-impact compression, phase-lagged torso/head whip, arm recoil,
 * and soft elastic rebound settle (works cleanly in both live playback and backward scrubbing).
 */
export function computeSpringLandingImpulse(
  recovU: number,
  absorb: number,
  impactScale = 1.0
): {
  hipsDip: number;
  kneeFlexDeg: number;
  torsoWhipDeg: number;
  headBobDeg: number;
  armRecoilDeg: number;
} {
  const t = clampNum(recovU, 0, 1);
  const a = clampNum(absorb, 0, 1.6) * clampNum(impactScale, 0.3, 1.8);
  if (t <= 0.001 || a <= 0.001) {
    return { hipsDip: 0, kneeFlexDeg: 0, torsoWhipDeg: 0, headBobDeg: 0, armRecoilDeg: 0 };
  }
  // Underdamped spring impulse: rapid compression peak around t~0.24, slight elastic rebound around t~0.72, settled by t=1
  const envEnd = 1 - smoothstep(clampNum((t - 0.8) / 0.2, 0, 1));
  const springWave = (phaseShift: number, damp: number, freq: number) => {
    const shifted = Math.max(0, t - phaseShift);
    return Math.exp(-damp * shifted) * Math.sin(freq * shifted) * envEnd;
  };

  // Primary hip/knee absorption wave (positive = compression, tiny negative = elastic rebound)
  const hipWave = springWave(0.0, 4.2, 6.4);
  const torsoWave = springWave(0.04, 3.8, 6.8);
  const headWave = springWave(0.09, 3.4, 7.2);
  const armWave = springWave(0.06, 3.9, 6.6);

  return {
    hipsDip: -0.22 * a * hipWave,
    kneeFlexDeg: Math.max(-8, 62 * a * hipWave),
    torsoWhipDeg: 28 * a * torsoWave,
    headBobDeg: 18 * a * headWave,
    armRecoilDeg: 34 * a * armWave,
  };
}

function b(rx = 0, ry = 0, rz = 0): BonePoseAngles {
  return [rx, ry, rz];
}

function addBone(base: BonePoseAngles | undefined, drx = 0, dry = 0, drz = 0): BonePoseAngles {
  const [rx, ry, rz] = base ?? [0, 0, 0];
  return [rx + drx, ry + dry, rz + drz];
}

export function isSculptDeltaNonZero(delta: ActionPoseSculptDelta | null | undefined): boolean {
  if (!delta) return false;
  for (const k of ACTION_SCULPT_KEYS) {
    if (Math.abs(delta[k] ?? 0) > 0.001) return true;
  }
  return false;
}

/**
 * Smoothly evaluates the hand-keyed pose sculpt offsets at normalized time u (0..1).
 * Implicitly anchors 0% and 100% to neutral (zero offset) unless explicitly keyed near those ends.
 */
export function evaluateActionSculptDelta(
  customKeys: ActionDesignerKeyframe[] | undefined,
  u: number
): ActionPoseSculptDelta {
  if (!customKeys || customKeys.length === 0) return {};
  const clampedU = clampNum(u, 0, 1);
  const sorted = [...customKeys].sort((a, b) => a.time - b.time);
  const anchors: { time: number; delta: ActionPoseSculptDelta }[] = [];
  if (sorted[0].time > 0.015) {
    anchors.push({ time: 0, delta: {} });
  }
  for (const k of sorted) {
    anchors.push({ time: clampNum(k.time, 0, 1), delta: k.delta });
  }
  if (sorted[sorted.length - 1].time < 0.985) {
    anchors.push({ time: 1, delta: {} });
  }

  let left = anchors[0];
  let right = anchors[anchors.length - 1];
  for (let i = 0; i < anchors.length - 1; i++) {
    if (clampedU >= anchors[i].time && clampedU <= anchors[i + 1].time) {
      left = anchors[i];
      right = anchors[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, right.time - left.time);
  const t = smoothstep((clampedU - left.time) / span);

  const out: ActionPoseSculptDelta = {};
  for (const key of ACTION_SCULPT_KEYS) {
    const aVal = left.delta[key] ?? 0;
    const bVal = right.delta[key] ?? 0;
    const v = lerp(aVal, bVal, t);
    if (Math.abs(v) > 0.0005) {
      out[key] = Math.round(v * 1000) / 1000;
    }
  }
  return out;
}

/**
 * Evaluates a continuous, anatomically scaled pose + root trajectory at normalized progress u (0..1)
 * for any Action Designer interaction. Used by BOTH the live locked 3D preview and the timeline baker.
 */
export function evaluateActionDesignerFrame(params: {
  action: StoryActionDesignerParams;
  u: number;
  metrics: CharacterPinMetrics;
  propHeightMeters: number;
  propDepthMeters: number;
  mirror?: boolean;
  /** Optional live unsaved sculpt delta previewed at the current playhead */
  draftSculptDelta?: ActionPoseSculptDelta | null;
}): EvaluatedActionFrame {
  const { action, metrics } = params;
  const u = clampNum(params.u, 0, 1);
  const leg = clampNum(metrics.legLengthMeters || 0.78, 0.28, 1.55);
  const hip = clampNum(metrics.standingHipsY || leg * 1.08, 0.32, 1.75);
  const propH = Math.max(0.05, params.propHeightMeters);
  const propD = Math.max(0.12, params.propDepthMeters);

  const p1 = clampNum(action.phaseEntryEnd, 0.14, 0.46);
  const p2 = clampNum(action.phasePeakEnd, p1 + 0.18, 0.88);
  const entryU = u < p1 ? u / p1 : 1;
  const peakU = u <= p1 ? 0 : u < p2 ? (u - p1) / (p2 - p1) : 1;
  const recovU = u <= p2 ? 0 : (u - p2) / Math.max(0.05, 1 - p2);

  const phaseLabel: EvaluatedActionFrame['phaseLabel'] =
    u < p1 ? 'Anticipation' : u < p2 ? 'Contact / Peak' : 'Recovery';

  const ant = clampNum(action.anticipation, 0, 1.6);
  const lift = clampNum(action.clearanceLift, 0.4, 1.8);
  const lean = clampNum(action.torsoLean, -1, 1.6);
  const spread = clampNum(action.armSpread, 0, 1.6);
  const absorb = clampNum(action.landingAbsorb, 0, 1.6);
  const leadLeft = params.mirror ? action.leadSide !== 'left' : action.leadSide === 'left';
  const sideSign = leadLeft ? 1 : -1;

  const bones: Record<string, BonePoseAngles> = {
    hips: b(0, 0, 0),
    spine: b(0, 0, 0),
    chest: b(0, 0, 0),
    neck: b(0, 0, 0),
    head: b(0, 0, 0),
    leftUpperArm: b(0, 0, 0),
    leftLowerArm: b(0, 0, 0),
    rightUpperArm: b(0, 0, 0),
    rightLowerArm: b(0, 0, 0),
    leftUpperLeg: b(0, 0, 0),
    leftLowerLeg: b(0, 0, 0),
    leftFoot: b(0, 0, 0),
    rightUpperLeg: b(0, 0, 0),
    rightLowerLeg: b(0, 0, 0),
    rightFoot: b(0, 0, 0),
  };

  let hipsOffsetY = 0;
  let rootOffsetZ = 0;
  let rootOffsetY = 0;
  let rootYawDeg = 0;

  const setLeadTrailLegs = (
    lThigh: BonePoseAngles,
    lKnee: BonePoseAngles,
    lFoot: BonePoseAngles,
    tThigh: BonePoseAngles,
    tKnee: BonePoseAngles,
    tFoot: BonePoseAngles
  ) => {
    bones.leftUpperLeg = leadLeft ? lThigh : tThigh;
    bones.leftLowerLeg = leadLeft ? lKnee : tKnee;
    bones.leftFoot = leadLeft ? lFoot : tFoot;
    bones.rightUpperLeg = !leadLeft ? lThigh : tThigh;
    bones.rightLowerLeg = !leadLeft ? lKnee : tKnee;
    bones.rightFoot = !leadLeft ? lFoot : tFoot;
  };

  const setLeadTrailArms = (
    lUp: BonePoseAngles,
    lLo: BonePoseAngles,
    tUp: BonePoseAngles,
    tLo: BonePoseAngles
  ) => {
    bones.leftUpperArm = leadLeft ? lUp : tUp;
    bones.leftLowerArm = leadLeft ? lLo : tLo;
    bones.rightUpperArm = !leadLeft ? lUp : tUp;
    bones.rightLowerArm = !leadLeft ? lLo : tLo;
  };

  const hRatio = clampNum((propH / leg) * lift, 0.2, 1.8);
  const halfCrossZ = propD * 0.5 + clampNum(action.approachDistance, 0.08, 1.8);

  switch (action.actionId) {
    case 'stepOver': {
      const { startZ, endZ } = computeStepOverEndpoints(propD, action.approachDistance);
      const pelvisT = easeStepOverPelvisProgress(u);
      rootOffsetZ = lerp(startZ, endZ, pelvisT);

      // Lead foot swings cleanly from u=0..0.56 (peaking high right over the near edge & crest),
      // while the trail foot stays firmly planted at startZ until weight transfers onto the far foot!
      const leadSwingEnd = clampNum(p2 * 0.9, 0.48, 0.62);
      const trailSwingStart = clampNum(leadSwingEnd, 0.5, 0.66);
      const leadSwingU = clampNum(u / leadSwingEnd, 0, 1);
      const leadArc = bell(leadSwingU);
      const leadReach = smoothstep(clampNum((leadSwingU - 0.3) / 0.55, 0, 1)) * (1 - smoothstep(clampNum((leadSwingU - 0.85) / 0.15, 0, 1)));
      const trailSwingU = clampNum((u - trailSwingStart) / Math.max(0.22, 1 - trailSwingStart), 0, 1);
      const trailArc = bell(trailSwingU);

      const stepFlex = clampNum(42 + hRatio * 48, 38, 92);
      const kneeBend = clampNum(58 + hRatio * 52, 52, 114);

      hipsOffsetY = -0.02 * Math.max(leadArc, trailArc) - 0.018 * bell(recovU) * absorb;
      bones.spine = b(
        (7 + 13 * lean) * Math.max(leadArc, trailArc),
        sideSign * 5 * (leadArc - trailArc),
        sideSign * -4 * (leadArc - trailArc)
      );
      bones.head = b(-5 * Math.max(leadArc, trailArc), 0, 0);

      // Base swing poses for lead and trail legs
      let leadThighPose = b(-stepFlex * leadArc - 10 * leadReach, 0, sideSign * 4 * leadArc);
      let leadKneePose = b(kneeBend * leadArc * (1 - 0.35 * leadReach), 0, 0);
      let leadFootPose = b(-20 * leadArc, 0, 0);

      let trailThighPose = b(-stepFlex * 0.72 * trailArc, 0, -sideSign * 3 * trailArc);
      let trailKneePose = b(kneeBend * 0.98 * trailArc, 0, 0);
      let trailFootPose = b(18 * trailArc, 0, 0);

      // Automatic ground-contact stance planting (zero-slide back foot while lead foot lifts,
      // then planted lead foot on far side while back foot lifts cleanly over the log!).
      // Runs before user sculpt & manual limbPins so custom sculpting and manual pins always win cleanly.
      const thighLen = leg * 0.51;
      const shinLen = leg * 0.49;
      const ankleClear = Math.max(0.03, hip - leg);
      const floorAnkleY = 0.03 + ankleClear * 0.35;
      const maxLegReach = (thighLen + shinLen) * 0.985;

      const trailReleaseEnd = Math.min(0.72, trailSwingStart + 0.07);
      const trailPlantW =
        u <= trailSwingStart - 0.02
          ? 1
          : u >= trailReleaseEnd
          ? 0
          : 1 - smoothstep((u - (trailSwingStart - 0.02)) / Math.max(0.04, trailReleaseEnd - (trailSwingStart - 0.02)));

      const leadPlantStart = Math.max(0.42, leadSwingEnd - 0.06);
      const leadPlantFull = Math.min(0.66, leadSwingEnd + 0.02);
      const leadPlantW =
        u <= leadPlantStart
          ? 0
          : u >= leadPlantFull
          ? 1
          : smoothstep((u - leadPlantStart) / Math.max(0.04, leadPlantFull - leadPlantStart));

      // Natural hip accommodation dip when striding across the log so planted stance feet stay flush on floor
      let stanceDip = 0;
      const initHipsY = hip + rootOffsetY + hipsOffsetY;
      for (const [plantW, footZ] of [
        [trailPlantW, startZ],
        [leadPlantW, endZ],
      ] as const) {
        if (plantW <= 0.005) continue;
        const dz = footZ - rootOffsetZ;
        const dy = floorAnkleY - initHipsY;
        const dist = Math.hypot(dz, dy);
        if (dist > maxLegReach && Math.abs(dz) < maxLegReach * 0.96) {
          const maxVert = Math.sqrt(Math.max(0.01, maxLegReach * maxLegReach - dz * dz));
          const neededHipsY = floorAnkleY + maxVert;
          stanceDip = Math.max(stanceDip, Math.min(leg * 0.28, Math.max(0, initHipsY - neededHipsY) * plantW));
        }
      }
      if (stanceDip > 0.001) {
        hipsOffsetY -= stanceDip;
      }
      const hipsYBase = hip + rootOffsetY + hipsOffsetY;

      if (trailPlantW > 0.005) {
        const solvedTrail = solveSagittalLegIK(hipsYBase, startZ - rootOffsetZ, floorAnkleY, thighLen, shinLen);
        trailThighPose = [
          lerp(trailThighPose[0], solvedTrail.thighRx, trailPlantW),
          trailThighPose[1],
          trailThighPose[2] * (1 - trailPlantW),
        ];
        trailKneePose = [lerp(trailKneePose[0], solvedTrail.kneeRx, trailPlantW), trailKneePose[1], trailKneePose[2]];
        trailFootPose = [lerp(trailFootPose[0], solvedTrail.footRx, trailPlantW), trailFootPose[1], trailFootPose[2]];
      }

      if (leadPlantW > 0.005) {
        const solvedLead = solveSagittalLegIK(hipsYBase, endZ - rootOffsetZ, floorAnkleY, thighLen, shinLen);
        leadThighPose = [
          lerp(leadThighPose[0], solvedLead.thighRx, leadPlantW),
          leadThighPose[1],
          leadThighPose[2] * (1 - leadPlantW),
        ];
        leadKneePose = [lerp(leadKneePose[0], solvedLead.kneeRx, leadPlantW), leadKneePose[1], leadKneePose[2]];
        leadFootPose = [lerp(leadFootPose[0], solvedLead.footRx, leadPlantW), leadFootPose[1], leadFootPose[2]];
      }

      setLeadTrailLegs(
        leadThighPose,
        leadKneePose,
        leadFootPose,
        trailThighPose,
        trailKneePose,
        trailFootPose
      );
      setLeadTrailArms(
        b(18 * leadArc - 14 * trailArc, 0, sideSign * 14 * spread * leadArc),
        b(-26 * leadArc, 0, 0),
        b(-20 * leadArc + 14 * trailArc, 0, -sideSign * 16 * spread * leadArc),
        b(-24 * leadArc, 0, 0)
      );
      break;
    }

    case 'jumpOver': {
      const crouch = bell(entryU) * ant;
      const airArc = bell(peakU);
      const spring = computeSpringLandingImpulse(recovU, absorb, 1.0);
      const jumpPeakY = Math.max(0.28, propH - leg * 0.28 + 0.24) * clampNum(lift, 0.6, 1.5);
      const startZ = -(propD * 0.5 + clampNum(action.approachDistance, 0.12, 1.6));
      const endZ = propD * 0.5 + clampNum(Math.min(action.approachDistance, 0.62), 0.26, 0.72);

      rootOffsetZ =
        u < p1
          ? startZ
          : u < p2
          ? lerp(startZ, endZ, smoothstep(peakU))
          : endZ;
      rootOffsetY = jumpPeakY * airArc;
      hipsOffsetY = -0.14 * crouch + spring.hipsDip;

      const tuck = clampNum(52 + hRatio * 28, 45, 92) * airArc;
      const crouchLeg = 42 * crouch + Math.max(0, spring.kneeFlexDeg * 0.75);
      bones.spine = b(22 * lean * crouch + 16 * lean * airArc + spring.torsoWhipDeg * clampNum(lean, 0.35, 1.4), 0, 0);
      bones.chest = b(10 * crouch + spring.torsoWhipDeg * 0.4, 0, 0);
      bones.head = b(-12 * crouch - 6 * airArc + spring.headBobDeg, 0, 0);

      bones.leftUpperLeg = b(-crouchLeg - tuck, 0, 4 * airArc);
      bones.leftLowerLeg = b(crouchLeg * 1.85 + tuck * 1.25, 0, 0);
      bones.leftFoot = b(18 * airArc - 14 * crouch - Math.max(0, spring.kneeFlexDeg * 0.2), 0, 0);
      bones.rightUpperLeg = b(-crouchLeg - tuck * 0.92, 0, -4 * airArc);
      bones.rightLowerLeg = b(crouchLeg * 1.85 + tuck * 1.18, 0, 0);
      bones.rightFoot = b(18 * airArc - 14 * crouch - Math.max(0, spring.kneeFlexDeg * 0.2), 0, 0);

      const armSwing = 42 * crouch - 92 * airArc + spring.armRecoilDeg;
      bones.leftUpperArm = b(armSwing, 0, (16 + 18 * spread) * airArc + Math.abs(spring.armRecoilDeg) * 0.35);
      bones.leftLowerArm = b(-32 * crouch - 44 * airArc - Math.max(0, spring.armRecoilDeg * 0.7), 0, 0);
      bones.rightUpperArm = b(armSwing, 0, -(16 + 18 * spread) * airArc - Math.abs(spring.armRecoilDeg) * 0.35);
      bones.rightLowerArm = b(-32 * crouch - 44 * airArc - Math.max(0, spring.armRecoilDeg * 0.7), 0, 0);
      break;
    }

    case 'runningJump': {
      // Multi-stride athletic run-up with ground-locked 2-bone IK footsteps:
      // Each planted foot locks solidly to the floor while the body pivots & propels forward over it
      // (zero "pedaling"/sliding), and ONLY on the final propelling foot ahead of the obstacle does
      // the body settle into a loaded spring before launching upward & forward!
      const takeoffStandoff = clampNum(0.32 + propH * 0.24, 0.3, 0.54);
      const runUpStartDist = Math.max(takeoffStandoff + 0.35, clampNum(action.approachDistance, 0.6, 2.8));
      const startZ = -(propD * 0.5 + runUpStartDist);
      const takeoffZ = -(propD * 0.5 + takeoffStandoff);
      const landingZ = propD * 0.5 + clampNum(0.36 + propH * 0.24, 0.34, 0.68);
      const endZ = landingZ + clampNum(0.46, 0.3, 0.72);
      const jumpPeakY = Math.max(0.32, propH - leg * 0.24 + 0.26) * clampNum(lift, 0.65, 1.5);

      const thighLen = leg * 0.51;
      const shinLen = leg * 0.49;
      const ankleClear = Math.max(0.03, hip - leg);
      const floorAnkleY = 0.03 + ankleClear * 0.35;
      const maxLegReach = (thighLen + shinLen) * 0.985;

      const runDist = Math.max(0.35, takeoffZ - startZ);
      const stepEst = clampNum(leg * 0.68, 0.42, 0.62);
      const runSteps = Math.max(2, Math.round(runDist / stepEst));
      const stepStride = runDist / runSteps;

      // World Z coordinates for every ground contact k = 0..runSteps.
      // Parity ensures final propelling step k = runSteps is ALWAYS the lead (takeoff) foot at takeoffZ!
      const stepZAt = (k: number) => lerp(startZ, takeoffZ, k / runSteps);
      const isLeadStep = (k: number) => (runSteps - k) % 2 === 0;

      // Exact stance contact windows in normalized entryU (0..1):
      // Foot k lands ahead of the pelvis at (k - 0.34)/runSteps and stays 100% LOCKED on the floor
      // as the entire body pivots forward over it all the way until (k + 0.64)/runSteps — right as the
      // opposite foot finishes swinging forward and is about to plant at (k + 1 - 0.34)/runSteps!
      // The final propelling step (k = runSteps) locks at (runSteps - 0.34)/runSteps and stays locked through entryU = 1.
      const strikeFrac = 0.34;
      const liftFrac = 0.64;
      const uStrike = (k: number) => (k === 0 ? 0 : (k - strikeFrac) / runSteps);
      const uLift = (k: number) => (k >= runSteps ? 1.0 : (k + liftFrac) / runSteps);

      // Strictly ZERO during all earlier running steps; only compresses once final propelling foot plants!
      const finalStrikeU = uStrike(runSteps);
      const takeoffSpringRaw = smoothstep(clampNum((entryU - finalStrikeU) / Math.max(0.08, 1 - finalStrikeU), 0, 1));
      const takeoffSpring = takeoffSpringRaw * clampNum(ant, 0.25, 1.5);
      const springBlend = clampNum(takeoffSpring, 0, 1);

      const flightParabola = 4 * peakU * (1 - peakU);
      const spring = computeSpringLandingImpulse(recovU, absorb, 1.15);

      // Helper to evaluate a foot's exact world (Z, Y), lock status, and smooth C1 swing peel at any entryU (0..1)
      const evalFootWorldTarget = (
        forLead: boolean,
        eu: number
      ): { footZ: number; footY: number; locked: boolean; contactW: number; stanceT: number; swingT: number } => {
        const contacts: number[] = [];
        for (let k = 0; k <= runSteps; k++) {
          if (isLeadStep(k) === forLead) contacts.push(k);
        }
        // Check if currently locked in any stance contact window
        for (const k of contacts) {
          const sU = uStrike(k);
          const lU = uLift(k);
          if (eu >= sU - 1e-6 && eu <= lU + 1e-6) {
            const stanceT = clampNum((eu - sU) / Math.max(0.04, lU - sU), 0, 1);
            return { footZ: stepZAt(k), footY: floorAnkleY, locked: true, contactW: 1, stanceT, swingT: 0 };
          }
        }
        // Otherwise in swing phase between previous contact (or virtual pre-start contact) and next contact (or post-run)
        let prevK: number | null = null;
        let nextK: number | null = null;
        for (const k of contacts) {
          if (uLift(k) < eu) prevK = k;
          if (nextK === null && uStrike(k) > eu) nextK = k;
        }
        if (prevK === null && nextK !== null) {
          // Initial swing before this leg's first ground strike (foot peels smoothly from behind startZ to stepZAt(nextK))
          const z0 = startZ - stepStride * 0.48;
          const z1 = stepZAt(nextK);
          const swingT = clampNum(eu / Math.max(0.05, uStrike(nextK)), 0, 1);
          const footZ = lerp(z0, z1, smoothstep(swingT));
          const footY = floorAnkleY + leg * 0.25 * Math.pow(Math.sin(swingT * Math.PI), 1.85);
          const contactW = smoothstep(clampNum((swingT - 0.86) / 0.14, 0, 1));
          return { footZ, footY, locked: false, contactW, stanceT: 0, swingT };
        }
        if (prevK !== null && nextK !== null) {
          // Smooth C1 running swing from locked toe-off at stepZAt(prevK) to locked touchdown at stepZAt(nextK)
          // (sin^1.85 guarantees zero vertical velocity at liftoff & touchdown — never snaps up!)
          const t0 = uLift(prevK);
          const t1 = uStrike(nextK);
          const swingT = clampNum((eu - t0) / Math.max(0.05, t1 - t0), 0, 1);
          const footZ = lerp(stepZAt(prevK), stepZAt(nextK), smoothstep(swingT));
          const footY = floorAnkleY + leg * 0.28 * Math.pow(Math.sin(swingT * Math.PI), 1.85);
          const contactW = Math.max(
            1 - smoothstep(clampNum(swingT / 0.14, 0, 1)),
            smoothstep(clampNum((swingT - 0.86) / 0.14, 0, 1))
          );
          return { footZ, footY, locked: false, contactW, stanceT: 0, swingT };
        }
        // After this leg's final run-up push-off (trail leg peels gently off stepZAt(runSteps - 1) and swings into takeoff drive)
        const lastK = prevK ?? Math.max(0, runSteps - 1);
        const t0 = uLift(lastK);
        const driveT = clampNum((eu - t0) / Math.max(0.06, 1 - t0), 0, 1);
        const driveEase = smoothstep(driveT);
        const footZ = lerp(stepZAt(lastK), takeoffZ + 0.04, driveEase);
        const footY = floorAnkleY + leg * 0.26 * driveEase * driveEase;
        const contactW = 1 - smoothstep(clampNum(driveT / 0.18, 0, 1));
        return { footZ, footY, locked: false, contactW, stanceT: 0, swingT: driveT };
      };

      // Helper to solve pelvis accommodation dip + both leg IK poses cleanly at any entryU (reused at eu=1 for seamless launch!)
      const solveRunUpLegsAt = (eu: number, springAmt: number, springB: number) => {
        // Pelvis travels smoothly forward from startZ cleanly over & slightly past takeoffZ (+0.03m pivot)
        const rZ = lerp(startZ, takeoffZ + 0.03, eu);
        const leadTgt = evalFootWorldTarget(true, eu);
        const trailTgt = evalFootWorldTarget(false, eu);

        // Smooth continuous subtle running rhythm (ZERO jump/pop on foot release — never feels like Step 1 is hopping!)
        const stepProgress = eu * runSteps;
        const rY = 0.014 * (0.5 - 0.5 * Math.cos(2 * Math.PI * stepProgress)) * (1 - springB);
        let hOffY = -0.048 - 0.115 * springAmt;

        // Smooth C1 pelvis reach accommodation so locked stance feet stay 100% glued to the floor without any release snap
        const initHipsY = hip + rY + hOffY;
        let stanceDip = 0;
        for (const tgt of [leadTgt, trailTgt]) {
          if (tgt.contactW <= 0.001) continue;
          const dz = tgt.footZ - rZ;
          const dy = tgt.footY - initHipsY;
          const dist = Math.hypot(dz, dy);
          if (dist > maxLegReach && Math.abs(dz) < maxLegReach * 0.96) {
            const maxVert = Math.sqrt(Math.max(0.01, maxLegReach * maxLegReach - dz * dz));
            const neededHipsY = tgt.footY + maxVert;
            stanceDip = Math.max(stanceDip, Math.min(leg * 0.26, Math.max(0, initHipsY - neededHipsY)) * tgt.contactW);
          }
        }
        hOffY -= stanceDip;
        const hipsYBase = hip + rY + hOffY;

        const solveOne = (tgt: ReturnType<typeof evalFootWorldTarget>, isFinalTakeoffFoot: boolean) => {
          const solved = solveSagittalLegIK(hipsYBase, tgt.footZ - rZ, tgt.footY, thighLen, shinLen);
          let footRx = solved.footRx;
          if (tgt.locked) {
            // Flat locked foot through stance; smooth heel-peel toe-push in final 30% of non-takeoff push-off
            if (!isFinalTakeoffFoot && tgt.stanceT > 0.7) {
              footRx += 20 * smoothstep((tgt.stanceT - 0.7) / 0.3);
            }
          } else {
            // Exact C1 continuity across toe-off (matches +20deg at swingT=0) -> toes lifted in mid-swing -> flat strike at swingT=1
            const toeFollow = 20 * (1 - smoothstep(clampNum(tgt.swingT / 0.28, 0, 1)));
            const midClear = -10 * Math.pow(Math.sin(tgt.swingT * Math.PI), 1.6);
            footRx = solved.footRx + toeFollow + midClear;
          }
          return { thighRx: solved.thighRx, kneeRx: solved.kneeRx, footRx };
        };

        const leadSolved = solveOne(leadTgt, eu >= finalStrikeU - 1e-6);
        const trailSolved = solveOne(trailTgt, false);
        return { rZ, rY, hOffY, leadSolved, trailSolved };
      };

      const stepProgress = entryU * runSteps;
      const armPhase = Math.cos((runSteps - stepProgress) * Math.PI); // +1 at lead plant, -1 at trail plant
      const takeoffLeadArm = 32;
      const takeoffTrailArm = -48;
      const leanBase = clampNum(lean, 0.3, 1.4);

      if (u < p1) {
        const solved = solveRunUpLegsAt(entryU, takeoffSpring, springBlend);
        rootOffsetZ = solved.rZ;
        rootOffsetY = solved.rY;
        hipsOffsetY = solved.hOffY;

        bones.spine = b(
          11 * leanBase + 10 * takeoffSpring,
          sideSign * 7 * armPhase * (1 - springBlend),
          0
        );
        bones.chest = b(
          4 * leanBase + 4 * takeoffSpring,
          sideSign * 5 * armPhase * (1 - springBlend),
          0
        );
        bones.head = b(-6 - 4 * springBlend, 0, 0);

        setLeadTrailLegs(
          b(solved.leadSolved.thighRx, 0, 0),
          b(solved.leadSolved.kneeRx, 0, 0),
          b(solved.leadSolved.footRx, 0, 0),
          b(solved.trailSolved.thighRx, 0, 0),
          b(solved.trailSolved.kneeRx, 0, 0),
          b(solved.trailSolved.footRx, 0, 0)
        );
        // Natural opposite athletic run arm swing -> loads smoothly into takeoff drive on the final foot plant
        setLeadTrailArms(
          b(lerp(38 * armPhase, takeoffLeadArm, springBlend), 0, sideSign * (6 + 4 * spread * springBlend)),
          b(lerp(-82, -62, springBlend), 0, 0),
          b(lerp(-38 * armPhase, takeoffTrailArm, springBlend), 0, -sideSign * (6 + 4 * spread * springBlend)),
          b(lerp(-82, -68, springBlend), 0, 0)
        );
      } else if (u < p2) {
        // Ballistic parabolic flight across obstacle, propelling straight off the locked takeoff foot!
        const endRunSpring = clampNum(ant, 0.25, 1.5);
        const endRunBlend = clampNum(endRunSpring, 0, 1);
        const atLaunch = solveRunUpLegsAt(1, endRunSpring, endRunBlend);
        const launchBlend = 1 - smoothstep(clampNum(peakU / 0.16, 0, 1));

        rootOffsetZ = lerp(atLaunch.rZ, landingZ, peakU);
        rootOffsetY = jumpPeakY * flightParabola;
        hipsOffsetY = lerp(-0.04 * (1 - flightParabola), atLaunch.hOffY, launchBlend);

        const pushOff = 1 - smoothstep(clampNum(peakU / 0.32, 0, 1));
        const midAir = bell(peakU);
        const prepLand = smoothstep(clampNum((peakU - 0.62) / 0.38, 0, 1));
        const tuckScale = clampNum(0.85 + hRatio * 0.35, 0.85, 1.4);

        // Opposite (trail) leg drives high forward first to clear the log, then extends to catch the far landing;
        // Takeoff (lead) leg extends powerfully off takeoffZ at launch, then snaps into a tight hurdle tuck over the log!
        const leadAirThigh = lerp(
          34 * pushOff - 52 * tuckScale * Math.sin(clampNum((peakU - 0.22) / 0.78, 0, 1) * Math.PI) + 18 * prepLand,
          atLaunch.leadSolved.thighRx,
          launchBlend
        );
        const leadAirKnee = lerp(
          12 * pushOff + 96 * tuckScale * Math.sin(clampNum((peakU - 0.18) / 0.82, 0, 1) * Math.PI) * (1 - 0.4 * prepLand),
          atLaunch.leadSolved.kneeRx,
          launchBlend
        );
        const trailAirThigh = lerp(
          -78 * tuckScale * Math.sin(clampNum(peakU / 0.86, 0, 1) * Math.PI) - 36 * prepLand,
          atLaunch.trailSolved.thighRx,
          launchBlend
        );
        const trailAirKnee = lerp(
          82 * tuckScale * Math.sin(clampNum(peakU / 0.75, 0, 1) * Math.PI) + 18 * prepLand,
          atLaunch.trailSolved.kneeRx,
          launchBlend
        );

        bones.spine = b(
          lerp((20 + 10 * midAir) * leanBase, 11 * leanBase + 10 * endRunSpring, launchBlend),
          sideSign * (-10 * midAir),
          0
        );
        bones.chest = b(lerp(10 * midAir, 4 * leanBase + 4 * endRunSpring, launchBlend), sideSign * (-6 * midAir), 0);
        bones.head = b(-10 * Math.max(midAir, launchBlend), 0, 0);

        setLeadTrailLegs(
          b(leadAirThigh, 0, sideSign * 5 * midAir),
          b(leadAirKnee, 0, 0),
          b(lerp(28 * pushOff - 14 * midAir, atLaunch.leadSolved.footRx, launchBlend), 0, 0),
          b(trailAirThigh, 0, -sideSign * 5 * midAir),
          b(trailAirKnee, 0, 0),
          b(lerp(-16 * midAir + 10 * prepLand, atLaunch.trailSolved.footRx, launchBlend), 0, 0)
        );
        setLeadTrailArms(
          b(lerp(-86 * midAir + 22 * prepLand, takeoffLeadArm, launchBlend), 0, sideSign * (16 + 16 * spread) * midAir),
          b(lerp(-58 * midAir - 24 * prepLand, -62, launchBlend), 0, 0),
          b(lerp(34 * pushOff - 48 * midAir - 22 * prepLand, takeoffTrailArm, launchBlend), 0, -sideSign * (14 + 14 * spread) * midAir),
          b(lerp(-46 * midAir - 34 * prepLand, -68, launchBlend), 0, 0)
        );
      } else {
        // Far-side landing on trail leg + damped-spring impact jolt + forward run-out settle onto lead leg!
        const runOutEase = smoothstep(recovU);
        rootOffsetZ = lerp(landingZ, endZ, runOutEase);
        rootOffsetY = 0;
        hipsOffsetY = spring.hipsDip;

        const catchLegFlex = Math.max(0, spring.kneeFlexDeg * 0.85);
        const stepThrough = smoothstep(clampNum((recovU - 0.28) / 0.62, 0, 1));
        const settleEnd = 1 - smoothstep(clampNum((recovU - 0.78) / 0.22, 0, 1));

        bones.spine = b(
          (14 * settleEnd + spring.torsoWhipDeg) * clampNum(lean, 0.35, 1.4),
          sideSign * 6 * settleEnd,
          0
        );
        bones.chest = b(spring.torsoWhipDeg * 0.45, 0, 0);
        bones.head = b(spring.headBobDeg - 6 * settleEnd, 0, 0);

        setLeadTrailLegs(
          b((-34 * (1 - stepThrough) - 18 * stepThrough) * settleEnd - catchLegFlex * 0.35, 0, 0),
          b((54 * (1 - stepThrough) + 22 * stepThrough) * settleEnd + catchLegFlex * 0.65, 0, 0),
          b(-10 * settleEnd, 0, 0),
          b((-26 * (1 - stepThrough) + 18 * stepThrough) * settleEnd - catchLegFlex * 0.65, 0, 0),
          b(catchLegFlex * 1.45 + 16 * settleEnd, 0, 0),
          b(-Math.max(0, catchLegFlex * 0.28), 0, 0)
        );
        setLeadTrailArms(
          b(spring.armRecoilDeg * 1.05 - 16 * stepThrough * settleEnd, 0, sideSign * (10 + 10 * spread) * settleEnd),
          b(-42 * settleEnd - Math.max(0, spring.armRecoilDeg * 0.65), 0, 0),
          b(-24 * (1 - stepThrough) * settleEnd + spring.armRecoilDeg * 0.85, 0, -sideSign * (10 + 10 * spread) * settleEnd),
          b(-46 * settleEnd - Math.max(0, spring.armRecoilDeg * 0.6), 0, 0)
        );
      }
      break;
    }

    case 'vaultOver': {
      const crouch = bell(entryU) * ant;
      const vaultArc = bell(peakU);
      const spring = computeSpringLandingImpulse(recovU, absorb, 0.95);
      const vaultPeakY = Math.max(0.32, propH - leg * 0.22 + 0.18) * clampNum(lift, 0.65, 1.45);
      const reachAdj = clampNum(action.handPlantHeight * 50, -25, 25);

      rootOffsetZ =
        u < p1
          ? lerp(-halfCrossZ * 1.05, -propD * 0.45, smoothstep(entryU))
          : u < p2
          ? lerp(-propD * 0.45, halfCrossZ * 0.95, smoothstep(peakU))
          : halfCrossZ * 0.95;
      rootOffsetY = vaultPeakY * vaultArc;
      hipsOffsetY = -0.1 * crouch + spring.hipsDip;

      bones.hips = b(12 * vaultArc, sideSign * 22 * vaultArc, sideSign * -24 * vaultArc);
      bones.spine = b(38 * lean * vaultArc + 18 * crouch + spring.torsoWhipDeg * 0.85, sideSign * -12 * vaultArc, 0);
      bones.chest = b(14 * vaultArc + spring.torsoWhipDeg * 0.35, 0, 0);
      bones.head = b(-18 * vaultArc + spring.headBobDeg, 0, 0);

      // Both hands reach down/forward to plant on the wall top edge during peak
      const plantArm = -78 * vaultArc - 34 * crouch + reachAdj * vaultArc + spring.armRecoilDeg * 0.65;
      bones.leftUpperArm = b(plantArm, 0, (14 + 14 * spread) * vaultArc + Math.abs(spring.armRecoilDeg) * 0.25);
      bones.leftLowerArm = b(-16 * vaultArc - 24 * crouch - Math.max(0, spring.armRecoilDeg * 0.5), 0, 0);
      bones.rightUpperArm = b(plantArm, 0, -(14 + 14 * spread) * vaultArc - Math.abs(spring.armRecoilDeg) * 0.25);
      bones.rightLowerArm = b(-16 * vaultArc - 24 * crouch - Math.max(0, spring.armRecoilDeg * 0.5), 0, 0);

      // Legs tuck & sweep sideways over the barrier, then compress softly on landing
      const tuck = 76 * vaultArc + 32 * crouch + Math.max(0, spring.kneeFlexDeg * 0.72);
      bones.leftUpperLeg = b(-tuck, 0, sideSign * 18 * vaultArc);
      bones.leftLowerLeg = b(tuck * 1.25 + Math.max(0, spring.kneeFlexDeg * 0.5), 0, 0);
      bones.rightUpperLeg = b(-tuck * 0.88, 0, sideSign * 14 * vaultArc);
      bones.rightLowerLeg = b(tuck * 1.15 + Math.max(0, spring.kneeFlexDeg * 0.45), 0, 0);
      break;
    }

    case 'climbOver': {
      const grab = smoothstep(entryU);
      const climb = smoothstep(peakU);
      const topOut = smoothstep(recovU);
      const targetTopY = propH;

      rootOffsetZ =
        u < p1
          ? lerp(-halfCrossZ * 0.95, -propD * 0.55, grab)
          : u < p2
          ? lerp(-propD * 0.55, -propD * 0.1, climb)
          : lerp(-propD * 0.1, propD * 0.15, topOut);
      rootOffsetY =
        u < p1
          ? 0.08 * bell(entryU)
          : u < p2
          ? lerp(0.08, targetTopY * 0.86, climb)
          : lerp(targetTopY * 0.86, targetTopY, topOut);
      hipsOffsetY = -0.06 * bell(entryU) * ant - 0.1 * (1 - topOut) * climb;

      const reachHigh = lerp(0, -135, grab) * (1 - climb) + lerp(-135, -35, climb) * (1 - topOut) + lerp(-35, 0, topOut);
      const pullElbow = -25 * grab - 72 * bell(peakU) - 18 * (1 - topOut);
      bones.leftUpperArm = b(reachHigh, 0, 12 * spread * (1 - topOut));
      bones.leftLowerArm = b(pullElbow, 0, 0);
      bones.rightUpperArm = b(reachHigh, 0, -12 * spread * (1 - topOut));
      bones.rightLowerArm = b(pullElbow, 0, 0);

      bones.spine = b(16 * grab + 34 * lean * bell(peakU) + 18 * (1 - topOut), 0, 0);
      bones.head = b(-22 * grab - 10 * bell(peakU), 0, 0);

      const kneeClimb = 82 * bell(peakU) + 38 * (1 - topOut) * (u > p1 ? 1 : 0);
      setLeadTrailLegs(
        b(-kneeClimb, 0, sideSign * 6 * bell(peakU)),
        b(kneeClimb * 1.22, 0, 0),
        b(-12 * bell(peakU), 0, 0),
        b(-kneeClimb * 0.55, 0, -sideSign * 4 * bell(peakU)),
        b(kneeClimb * 0.85, 0, 0),
        b(16 * bell(peakU), 0, 0)
      );
      break;
    }

    case 'dropDown': {
      const stepOff = smoothstep(entryU);
      const fall = smoothstep(peakU);
      const spring = computeSpringLandingImpulse(recovU, absorb, 1.25);

      rootOffsetZ =
        u < p1
          ? lerp(-propD * 0.2, propD * 0.45, stepOff)
          : u < p2
          ? lerp(propD * 0.45, halfCrossZ + 0.15, fall)
          : halfCrossZ + 0.15;
      rootOffsetY = u < p1 ? propH : u < p2 ? propH * (1 - fall * fall) : 0;
      hipsOffsetY = spring.hipsDip;

      const air = bell(peakU);
      const landFlex = Math.max(0, spring.kneeFlexDeg * 0.85);
      bones.spine = b(12 * air + spring.torsoWhipDeg * clampNum(lean, 0.4, 1.4), 0, 0);
      bones.chest = b(spring.torsoWhipDeg * 0.4, 0, 0);
      bones.head = b(spring.headBobDeg, 0, 0);
      bones.leftUpperLeg = b(-24 * air - landFlex, 0, 4 * air);
      bones.leftLowerLeg = b(40 * air + landFlex * 1.65, 0, 0);
      bones.rightUpperLeg = b(-18 * air - landFlex, 0, -4 * air);
      bones.rightLowerLeg = b(32 * air + landFlex * 1.65, 0, 0);
      bones.leftUpperArm = b(-28 * air + spring.armRecoilDeg, 0, (24 + 20 * spread) * air + Math.abs(spring.armRecoilDeg) * 0.35);
      bones.rightUpperArm = b(-28 * air + spring.armRecoilDeg, 0, -(24 + 20 * spread) * air - Math.abs(spring.armRecoilDeg) * 0.35);
      bones.leftLowerArm = b(-26 * air - Math.max(0, spring.armRecoilDeg * 0.75), 0, 0);
      bones.rightLowerArm = b(-26 * air - Math.max(0, spring.armRecoilDeg * 0.75), 0, 0);
      break;
    }

    case 'standToSit': {
      // Character faces forward (+Z) with seat right behind at -Z, lowers butt smoothly onto seat height
      const tSit = smoothstep(clampNum(u / p2, 0, 1));
      const settle = bell(recovU) * absorb;
      const desiredSeatHipDrop = clampNum(-(hip - propH) * 0.86, -hip * 0.62, -0.1);
      const kneeAngle = clampNum(62 + (1 - propH / leg) * 44, 58, 108);
      const startSeatOffset = clampNum(action.approachDistance - 0.18, 0.04, 1.6);

      rootOffsetZ = lerp(startSeatOffset, -0.02, tSit);
      hipsOffsetY = desiredSeatHipDrop * tSit - 0.025 * settle;
      bones.spine = b(30 * lean * bell(tSit) + 4 * tSit, 0, 0);
      bones.head = b(-10 * bell(tSit), 0, 0);

      bones.leftUpperLeg = b(-kneeAngle * 0.92 * tSit, 0, 5 * tSit);
      bones.leftLowerLeg = b(kneeAngle * tSit, 0, 0);
      bones.leftFoot = b(-6 * tSit, 0, 0);
      bones.rightUpperLeg = b(-kneeAngle * 0.92 * tSit, 0, -5 * tSit);
      bones.rightLowerLeg = b(kneeAngle * tSit, 0, 0);
      bones.rightFoot = b(-6 * tSit, 0, 0);

      // Hands counterbalance slightly forward while descending, then rest on lap
      bones.leftUpperArm = b(-22 * bell(tSit) - 24 * tSit, 0, 8 * spread * bell(tSit));
      bones.leftLowerArm = b(-42 * tSit, 0, 0);
      bones.rightUpperArm = b(-22 * bell(tSit) - 24 * tSit, 0, -8 * spread * bell(tSit));
      bones.rightLowerArm = b(-42 * tSit, 0, 0);
      break;
    }

    case 'sitToStand': {
      const tRise = smoothstep(clampNum((u - p1 * 0.45) / (p2 - p1 * 0.45), 0, 1));
      const seatedAmt = 1 - tRise;
      const noseOverToes = bell(clampNum(u / p2, 0, 1)) * ant;
      const desiredSeatHipDrop = clampNum(-(hip - propH) * 0.86, -hip * 0.62, -0.1);
      const kneeAngle = clampNum(62 + (1 - propH / leg) * 44, 58, 108);
      const endStandOffset = clampNum(action.approachDistance - 0.16, 0.06, 1.6);

      rootOffsetZ = lerp(-0.02, endStandOffset, tRise);
      hipsOffsetY = desiredSeatHipDrop * seatedAmt;
      bones.spine = b(36 * lean * noseOverToes + 4 * seatedAmt, 0, 0);
      bones.head = b(-12 * noseOverToes, 0, 0);

      bones.leftUpperLeg = b(-kneeAngle * 0.92 * seatedAmt, 0, 5 * seatedAmt);
      bones.leftLowerLeg = b(kneeAngle * seatedAmt, 0, 0);
      bones.rightUpperLeg = b(-kneeAngle * 0.92 * seatedAmt, 0, -5 * seatedAmt);
      bones.rightLowerLeg = b(kneeAngle * seatedAmt, 0, 0);

      bones.leftUpperArm = b(-24 * seatedAmt - 26 * noseOverToes, 0, 10 * spread * noseOverToes);
      bones.leftLowerArm = b(-44 * seatedAmt - 20 * noseOverToes, 0, 0);
      bones.rightUpperArm = b(-24 * seatedAmt - 26 * noseOverToes, 0, -10 * spread * noseOverToes);
      bones.rightLowerArm = b(-44 * seatedAmt - 20 * noseOverToes, 0, 0);
      break;
    }

    case 'leanAgainst': {
      const tLean = smoothstep(clampNum(u / p2, 0, 1));
      const startLeanZ = clampNum(action.approachDistance - 0.18, 0.04, 1.6);
      rootOffsetZ = lerp(startLeanZ, -0.06, tLean);
      hipsOffsetY = -0.04 * tLean;
      bones.hips = b(-8 * tLean, sideSign * 10 * tLean, sideSign * 4 * tLean);
      bones.spine = b((-12 + 6 * lean) * tLean, 0, sideSign * -6 * tLean);
      bones.head = b(6 * tLean, sideSign * -8 * tLean, 0);
      setLeadTrailLegs(
        b(-18 * tLean, 0, sideSign * 6 * tLean),
        b(22 * tLean, 0, 0),
        b(-6 * tLean, 0, 0),
        b(-6 * tLean, 0, 0),
        b(8 * tLean, 0, 0),
        b(0, 0, 0)
      );
      bones.leftUpperArm = b(-24 * tLean, 14 * tLean, 8 * tLean);
      bones.leftLowerArm = b(-68 * tLean, 0, 0);
      bones.rightUpperArm = b(-24 * tLean, -14 * tLean, -8 * tLean);
      bones.rightLowerArm = b(-68 * tLean, 0, 0);
      break;
    }

    case 'kneelCrouch': {
      const tDown = smoothstep(clampNum(u / p2, 0, 1));
      rootOffsetZ = -clampNum(action.approachDistance - 0.22, 0, 1.6);
      hipsOffsetY = -leg * 0.44 * tDown;
      bones.spine = b(24 * lean * tDown, 0, 0);
      bones.head = b(-12 * tDown, 0, 0);
      setLeadTrailLegs(
        b(-78 * tDown, 0, 0),
        b(92 * tDown, 0, 0),
        b(-12 * tDown, 0, 0),
        b(14 * tDown, 0, 0),
        b(102 * tDown, 0, 0),
        b(26 * tDown, 0, 0)
      );
      setLeadTrailArms(
        b(-38 * tDown, 0, sideSign * 8 * spread * tDown),
        b(-42 * tDown, 0, 0),
        b(-22 * tDown, 0, -sideSign * 8 * spread * tDown),
        b(-32 * tDown, 0, 0)
      );
      break;
    }

    case 'pickUp':
    case 'putDown': {
      const reachPeak = bell(clampNum(u / p2, 0, 1));
      const holdAfter = action.actionId === 'pickUp' ? smoothstep(recovU) : 1 - smoothstep(entryU);
      const lowFactor = clampNum(1 - propH / (hip * 1.15), 0, 1);
      const highFactor = clampNum((propH - hip * 1.15) / (hip * 0.9), 0, 1);

      rootOffsetZ = -clampNum(action.approachDistance, 0.08, 1.6) + 0.08 * reachPeak;
      hipsOffsetY = -leg * 0.34 * lowFactor * reachPeak;

      const bendDeg = (54 * lowFactor + 14 * (1 - lowFactor) - 18 * highFactor) * clampNum(lean, 0.2, 1.4) * reachPeak;
      bones.spine = b(bendDeg, sideSign * -10 * reachPeak, 0);
      bones.head = b(bendDeg * 0.25 - 24 * highFactor * reachPeak, 0, 0);

      const kneeSq = 56 * lowFactor * reachPeak;
      bones.leftUpperLeg = b(-kneeSq * 0.8, 0, 4 * lowFactor * reachPeak);
      bones.leftLowerLeg = b(kneeSq * 1.35, 0, 0);
      bones.rightUpperLeg = b(-kneeSq * 0.72, 0, -4 * lowFactor * reachPeak);
      bones.rightLowerLeg = b(kneeSq * 1.25, 0, 0);

      const reachArmX = (-58 - 72 * highFactor + 18 * lowFactor) * reachPeak - 36 * holdAfter;
      const carryElbow = -18 * reachPeak - 62 * holdAfter;
      setLeadTrailArms(
        b(reachArmX, 0, sideSign * 8 * spread * reachPeak),
        b(carryElbow, 0, 0),
        b(-28 * reachPeak - 24 * holdAfter, 0, -sideSign * 10 * spread * reachPeak),
        b(-26 * reachPeak - 48 * holdAfter, 0, 0)
      );
      break;
    }

    case 'reachOpen': {
      const reach = bell(clampNum(u / p2, 0, 1));
      const pull = bell(peakU);
      const heightAdj = clampNum(((propH - hip) / hip) * 45, -35, 55);

      rootOffsetZ = -clampNum(action.approachDistance, 0.08, 1.6) - 0.14 * pull;
      bones.spine = b(14 * lean * reach, sideSign * (-14 * reach + 18 * pull), 0);
      setLeadTrailArms(
        b((-74 - heightAdj) * reach, sideSign * -10 * pull, sideSign * 8 * spread * reach),
        b(-18 * reach - 48 * pull, 0, 0),
        b(10 * pull, 0, -sideSign * 10 * spread * reach),
        b(-18 * reach, 0, 0)
      );
      setLeadTrailLegs(
        b(-10 * reach, 0, 0),
        b(14 * reach, 0, 0),
        b(0, 0, 0),
        b(14 * pull, 0, 0),
        b(18 * pull, 0, 0),
        b(0, 0, 0)
      );
      break;
    }

    case 'pushPull': {
      const brace = smoothstep(entryU) * (1 - smoothstep(recovU));
      const drive = bell(peakU);

      rootOffsetZ = -clampNum(action.approachDistance, 0.08, 1.6) + 0.12 * drive;
      hipsOffsetY = -0.1 * brace - 0.05 * drive;
      bones.spine = b((26 + 14 * drive) * lean * brace, 0, 0);
      bones.head = b(-12 * brace, 0, 0);
      bones.leftUpperArm = b((-82 - 10 * drive) * brace, 0, 12 * spread * brace);
      bones.leftLowerArm = b((-36 + 24 * drive) * brace, 0, 0);
      bones.rightUpperArm = b((-82 - 10 * drive) * brace, 0, -12 * spread * brace);
      bones.rightLowerArm = b((-36 + 24 * drive) * brace, 0, 0);
      setLeadTrailLegs(
        b(-34 * brace, 0, 0),
        b(48 * brace, 0, 0),
        b(-8 * brace, 0, 0),
        b(26 * brace + 10 * drive, 0, 0),
        b(20 * brace, 0, 0),
        b(14 * brace, 0, 0)
      );
      break;
    }

    case 'pivotTurn': {
      const turnDeg = clampNum(action.turnAngleDeg || 180, -180, 180) * (params.mirror ? -1 : 1);
      const tTurn = smoothstep(u);
      const step1 = bell(clampNum(u * 2, 0, 1));
      const step2 = bell(clampNum((u - 0.5) * 2, 0, 1));

      rootYawDeg = turnDeg * tTurn;
      hipsOffsetY = -0.025 * Math.max(step1, step2);
      const twistDir = turnDeg >= 0 ? 1 : -1;
      bones.head = b(0, twistDir * 24 * bell(u), 0);
      bones.spine = b(4 * bell(u), twistDir * 14 * bell(u), 0);
      const stepLift = 26 * lift;
      setLeadTrailLegs(
        b(-stepLift * step1, 0, 0),
        b(stepLift * 1.6 * step1, 0, 0),
        b(-10 * step1, 0, 0),
        b(-stepLift * 0.85 * step2, 0, 0),
        b(stepLift * 1.4 * step2, 0, 0),
        b(-10 * step2, 0, 0)
      );
      bones.leftUpperArm = b(12 * (step1 - step2), 0, 10 * spread * bell(u));
      bones.rightUpperArm = b(-12 * (step1 - step2), 0, -10 * spread * bell(u));
      bones.leftLowerArm = b(-18 * bell(u), 0, 0);
      bones.rightLowerArm = b(-18 * bell(u), 0, 0);
      break;
    }

    case 'stopSettle': {
      const brake = bell(clampNum(u / p2, 0, 1));
      const settle = bell(recovU);
      rootOffsetZ = lerp(-0.55, 0, smoothstep(clampNum(u / p2, 0, 1)));
      hipsOffsetY = -0.09 * brake * absorb - 0.02 * settle;
      bones.spine = b((-12 + 10 * lean) * brake, 0, 0);
      setLeadTrailLegs(
        b(-34 * brake, 0, 0),
        b(38 * brake, 0, 0),
        b(-16 * brake, 0, 0),
        b(18 * brake, 0, 0),
        b(24 * brake, 0, 0),
        b(10 * brake, 0, 0)
      );
      bones.leftUpperArm = b(22 * brake, 0, 16 * spread * brake);
      bones.rightUpperArm = b(-16 * brake, 0, -16 * spread * brake);
      bones.leftLowerArm = b(-26 * brake, 0, 0);
      bones.rightLowerArm = b(-26 * brake, 0, 0);
      break;
    }

    case 'startStep': {
      const leanIn = bell(entryU) * ant;
      const push = smoothstep(clampNum((u - p1 * 0.5) / (1 - p1 * 0.5), 0, 1));
      const stride = bell(peakU);
      rootOffsetZ = lerp(-0.2, 0.52, push);
      hipsOffsetY = -0.05 * leanIn - 0.02 * stride;
      bones.spine = b((18 * leanIn + 14 * stride) * clampNum(lean, 0.2, 1.5), 0, 0);
      setLeadTrailLegs(
        b(-38 * stride, 0, 0),
        b(44 * stride, 0, 0),
        b(-12 * stride, 0, 0),
        b(28 * stride, 0, 0),
        b(22 * stride, 0, 0),
        b(18 * stride, 0, 0)
      );
      setLeadTrailArms(
        b(24 * stride, 0, sideSign * 8 * spread * stride),
        b(-22 * stride, 0, 0),
        b(-28 * stride, 0, -sideSign * 8 * spread * stride),
        b(-26 * stride, 0, 0)
      );
      break;
    }
  }

  // Layer hand-keyed pose sculpt offsets (or live unsaved draft sculpt at current playhead)
  const sculpt =
    params.draftSculptDelta !== undefined && params.draftSculptDelta !== null
      ? params.draftSculptDelta
      : evaluateActionSculptDelta(action.customKeys, u);

  if (isSculptDeltaNonZero(sculpt)) {
    hipsOffsetY += sculpt.hipsY ?? 0;
    rootOffsetZ += sculpt.rootZ ?? 0;
    rootYawDeg += (sculpt.bodyYaw ?? 0) * (params.mirror ? -1 : 1);

    const leanD = sculpt.torsoLean ?? 0;
    const twistD = (sculpt.torsoTwist ?? 0) * (params.mirror ? -1 : 1);
    if (Math.abs(leanD) > 0.01 || Math.abs(twistD) > 0.01) {
      bones.spine = addBone(bones.spine, leanD * 0.6, twistD * 0.55, 0);
      bones.chest = addBone(bones.chest, leanD * 0.4, twistD * 0.45, 0);
    }

    const leadThigh = leadLeft ? 'leftUpperLeg' : 'rightUpperLeg';
    const leadKnee = leadLeft ? 'leftLowerLeg' : 'rightLowerLeg';
    const leadFoot = leadLeft ? 'leftFoot' : 'rightFoot';
    const trailThigh = leadLeft ? 'rightUpperLeg' : 'leftUpperLeg';
    const trailKnee = leadLeft ? 'rightLowerLeg' : 'leftLowerLeg';
    const trailFoot = leadLeft ? 'rightFoot' : 'leftFoot';

    const leadArm = leadLeft ? 'leftUpperArm' : 'rightUpperArm';
    const leadElbow = leadLeft ? 'leftLowerArm' : 'rightLowerArm';
    const trailArm = leadLeft ? 'rightUpperArm' : 'leftUpperArm';
    const trailElbow = leadLeft ? 'rightLowerArm' : 'leftLowerArm';

    if (sculpt.leadThighLift) bones[leadThigh] = addBone(bones[leadThigh], -sculpt.leadThighLift, 0, 0);
    if (sculpt.leadKneeBend) bones[leadKnee] = addBone(bones[leadKnee], sculpt.leadKneeBend, 0, 0);
    if (sculpt.leadFootAngle) bones[leadFoot] = addBone(bones[leadFoot], -sculpt.leadFootAngle, 0, 0);

    if (sculpt.trailThighLift) bones[trailThigh] = addBone(bones[trailThigh], -sculpt.trailThighLift, 0, 0);
    if (sculpt.trailKneeBend) bones[trailKnee] = addBone(bones[trailKnee], sculpt.trailKneeBend, 0, 0);
    if (sculpt.trailFootAngle) bones[trailFoot] = addBone(bones[trailFoot], -sculpt.trailFootAngle, 0, 0);

    if (sculpt.leadArmLift) bones[leadArm] = addBone(bones[leadArm], -sculpt.leadArmLift, 0, 0);
    if (sculpt.leadElbowBend) bones[leadElbow] = addBone(bones[leadElbow], -sculpt.leadElbowBend, 0, 0);

    if (sculpt.trailArmLift) bones[trailArm] = addBone(bones[trailArm], -sculpt.trailArmLift, 0, 0);
    if (sculpt.trailElbowBend) bones[trailElbow] = addBone(bones[trailElbow], -sculpt.trailElbowBend, 0, 0);
  }

  // Apply analytical 2-bone IK Limb Lock & Release pins (keeps feet planted behind log or hands planted on wall/ledge)
  const activeLimbPins: ActiveLimbPinVisual[] = [];
  if (action.limbPins && action.limbPins.length > 0) {
    const def = getActionPresetById(action.actionId);
    const thighLen = leg * 0.51;
    const shinLen = leg * 0.49;
    const ankleClear = Math.max(0.03, hip - leg);
    const torsoLen = hip * 0.56;
    const upperArmLen = leg * 0.38;
    const forearmLen = leg * 0.37;
    const yawRad = rootYawDeg * DEG2RAD;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);

    const worldToLocalZ = (wx: number, wz: number): number => {
      const dz = wz - rootOffsetZ;
      return wx * sinY + dz * cosY;
    };

    const resolvedPins: {
      pin: ActionLimbPinSpan;
      w: number;
      targetLimb: ActionLimbPinTarget;
      anchor: [number, number, number];
      localZ: number;
    }[] = [];

    for (const pin of action.limbPins) {
      const w = evaluateLimbPinWeight(pin, u);
      if (w <= 0.001) continue;

      let anchor: [number, number, number] = pin.anchor;
      if (pin.surface === 'propApex' && def.propShape !== 'none') {
        const [, py, pz] = computeActionPropContactPoint({
          propShape: def.propShape,
          actionId: action.actionId,
          propHeight: propH,
          propDepth: propD,
          propWidth: def.defaultPropWidth,
        });
        anchor = [pin.anchor[0], py, pz];
      } else if (pin.surface === 'floor') {
        anchor = [pin.anchor[0], 0.03, pin.anchor[2]];
      }

      const targetLimb: ActionLimbPinTarget = params.mirror
        ? pin.limb === 'leftFoot'
          ? 'rightFoot'
          : pin.limb === 'rightFoot'
          ? 'leftFoot'
          : pin.limb === 'leftHand'
          ? 'rightHand'
          : 'leftHand'
        : pin.limb;

      const localZ = worldToLocalZ(anchor[0], anchor[2]);
      resolvedPins.push({ pin, w, targetLimb, anchor, localZ });
      activeLimbPins.push({ id: pin.id, limb: targetLimb, anchor, weight: w });
    }

    // Natural pelvis reach accommodation: if a locked foot would exceed full leg reach as hips move
    // across a log/obstacle, dip the hips slightly (capped naturally) so the foot stays flush on the floor.
    const maxLegReach = (thighLen + shinLen) * 0.985;
    let extraHipsDip = 0;
    const initialHipsY = hip + rootOffsetY + hipsOffsetY;
    for (const item of resolvedPins) {
      if (item.targetLimb !== 'leftFoot' && item.targetLimb !== 'rightFoot') continue;
      const targetAnkleY = item.anchor[1] + ankleClear * 0.35;
      const dy = targetAnkleY - initialHipsY;
      const dist = Math.hypot(item.localZ, dy);
      if (dist > maxLegReach && Math.abs(item.localZ) < maxLegReach * 0.97) {
        const maxVerticalSpan = Math.sqrt(Math.max(0.01, maxLegReach * maxLegReach - item.localZ * item.localZ));
        const neededHipsY = targetAnkleY + maxVerticalSpan;
        const dip = Math.max(0, initialHipsY - neededHipsY) * item.w;
        extraHipsDip = Math.max(extraHipsDip, Math.min(leg * 0.34, dip));
      }
    }
    if (extraHipsDip > 0.001) {
      hipsOffsetY -= extraHipsDip;
    }

    const hipsWorldY = hip + rootOffsetY + hipsOffsetY;
    const torsoPitch =
      ((bones.hips?.[0] ?? 0) + (bones.spine?.[0] ?? 0) + (bones.chest?.[0] ?? 0)) * DEG2RAD;
    const shoulderLocalZ = torsoLen * Math.sin(torsoPitch);
    const shoulderWorldY = hipsWorldY + torsoLen * Math.cos(torsoPitch);

    for (const { w, targetLimb, anchor, localZ } of resolvedPins) {
      if (targetLimb === 'leftFoot' || targetLimb === 'rightFoot') {
        const solved = solveSagittalLegIK(
          hipsWorldY,
          localZ,
          anchor[1] + ankleClear * 0.35,
          thighLen,
          shinLen
        );
        const uKey = targetLimb === 'leftFoot' ? 'leftUpperLeg' : 'rightUpperLeg';
        const lKey = targetLimb === 'leftFoot' ? 'leftLowerLeg' : 'rightLowerLeg';
        const fKey = targetLimb === 'leftFoot' ? 'leftFoot' : 'rightFoot';
        const curU = bones[uKey] ?? [0, 0, 0];
        const curL = bones[lKey] ?? [0, 0, 0];
        const curF = bones[fKey] ?? [0, 0, 0];
        bones[uKey] = [lerp(curU[0], solved.thighRx, w), curU[1], curU[2] * (1 - w * 0.7)];
        bones[lKey] = [lerp(curL[0], solved.kneeRx, w), curL[1], curL[2]];
        bones[fKey] = [lerp(curF[0], solved.footRx, w), curF[1], curF[2]];
      } else {
        const solved = solveSagittalArmIK(
          shoulderLocalZ,
          shoulderWorldY,
          localZ,
          anchor[1],
          upperArmLen,
          forearmLen
        );
        const uKey = targetLimb === 'leftHand' ? 'leftUpperArm' : 'rightUpperArm';
        const lKey = targetLimb === 'leftHand' ? 'leftLowerArm' : 'rightLowerArm';
        const curU = bones[uKey] ?? [0, 0, 0];
        const curL = bones[lKey] ?? [0, 0, 0];
        bones[uKey] = [lerp(curU[0], solved.upperArmRx, w), curU[1], lerp(curU[2], 0, w * 0.55)];
        bones[lKey] = [lerp(curL[0], solved.elbowRx, w), curL[1], curL[2]];
      }
    }
  }

  // Optional carried prop world position when propCarry is configured (e.g. Pick Up / Put Down)
  let propCarryPos: [number, number, number] | null = null;
  if (action.propCarry) {
    const grabT = clampNum(Math.min(action.propCarry.grabTime, action.propCarry.releaseTime), 0, 1);
    const relT = clampNum(Math.max(action.propCarry.grabTime, action.propCarry.releaseTime), 0, 1);
    const carryEase = 0.05;
    let carryW = 0;
    if (u >= grabT && u <= relT) {
      carryW = 1;
    } else if (u < grabT && u > grabT - carryEase && grabT > 0.001) {
      carryW = smoothstep((u - (grabT - carryEase)) / carryEase);
    } else if (u > relT && u < relT + carryEase && relT < 0.999) {
      carryW = 1 - smoothstep((u - relT) / carryEase);
    }
    if (carryW > 0.005) {
      const def = getActionPresetById(action.actionId);
      const restPos = computeActionPropContactPoint({
        propShape: def.propShape,
        actionId: action.actionId,
        propHeight: propH,
        propDepth: propD,
        propWidth: def.defaultPropWidth,
      });
      const limbs = computeActionLimbPositions(
        { bones, hipsOffsetY, rootOffsetY, rootOffsetZ, rootYawDeg },
        metrics
      );
      const handChoice = action.propCarry.hand;
      const targetPos: [number, number, number] =
        handChoice === 'bothHands'
          ? [
              (limbs.leftHand[0] + limbs.rightHand[0]) * 0.5,
              (limbs.leftHand[1] + limbs.rightHand[1]) * 0.5,
              (limbs.leftHand[2] + limbs.rightHand[2]) * 0.5,
            ]
          : handChoice === 'leftHand'
          ? params.mirror
            ? limbs.rightHand
            : limbs.leftHand
          : params.mirror
          ? limbs.leftHand
          : limbs.rightHand;
      propCarryPos = [
        lerp(restPos[0], targetPos[0], carryW),
        lerp(restPos[1], targetPos[1], carryW),
        lerp(restPos[2], targetPos[2], carryW),
      ];
    }
  }

  return {
    bones,
    hipsOffsetY,
    rootOffsetZ,
    rootOffsetY,
    rootYawDeg,
    phaseLabel,
    activeLimbPins,
    propCarryPos,
  };
}

/**
 * Bakes the currently tuned Action Designer interaction (including hand-keyed pose sculpts and
 * locked limb contact pins) into a real CustomMotionPreset so it plays identically on the Story Stage.
 */
export function bakeActionDesignerToCustomPreset(params: {
  id: string;
  name: string;
  action: StoryActionDesignerParams;
  metrics: CharacterPinMetrics;
  propHeightMeters: number;
  propDepthMeters: number;
  mirror?: boolean;
}): {
  preset: CustomMotionPreset;
  actionSettings: StoryPropActionSettings;
} {
  const def = getActionPresetById(params.action.actionId);
  const rawTimes: number[] = [];
  const baseSteps = 10;
  for (let i = 0; i <= baseSteps; i++) {
    rawTimes.push(i / baseSteps);
  }
  for (const ck of params.action.customKeys ?? []) {
    rawTimes.push(clampNum(ck.time, 0, 1));
  }
  for (const pin of params.action.limbPins ?? []) {
    const lockT = clampNum(Math.min(pin.lockTime, pin.releaseTime), 0, 1);
    const relT = clampNum(Math.max(pin.lockTime, pin.releaseTime), 0, 1);
    const ease = clampNum(pin.easeNorm ?? 0.06, 0.01, 0.2);
    rawTimes.push(clampNum(lockT - ease, 0, 1), lockT, relT, clampNum(relT + ease, 0, 1));
    // Dense samples during active lock span so baked playback keeps foot/hand planted with zero drift
    const span = relT - lockT;
    const subSteps = Math.max(1, Math.ceil(span / 0.08));
    for (let s = 1; s < subSteps; s++) {
      rawTimes.push(lockT + (span * s) / subSteps);
    }
  }
  rawTimes.sort((a, b) => a - b);
  const sampleTimes: number[] = [];
  for (const t of rawTimes) {
    if (sampleTimes.length === 0 || t - sampleTimes[sampleTimes.length - 1] > 0.008) {
      sampleTimes.push(t);
    }
  }
  if (sampleTimes[sampleTimes.length - 1] < 0.999) {
    sampleTimes.push(1);
  }

  const keyframes: CustomMotionPreset['keyframes'] = [];

  for (let i = 0; i < sampleTimes.length; i++) {
    const u = sampleTimes[i];
    const frame = evaluateActionDesignerFrame({
      action: params.action,
      u,
      metrics: params.metrics,
      propHeightMeters: params.propHeightMeters,
      propDepthMeters: params.propDepthMeters,
      mirror: params.mirror,
    });
    const baseHips = frame.bones.hips ?? [0, 0, 0];
    const bonesWithHips: Record<string, BonePoseAngles> = {
      ...frame.bones,
      hips: [baseHips[0], baseHips[1] + frame.rootYawDeg, baseHips[2]],
    };
    keyframes.push({
      id: `akf_${i}`,
      time: Math.round(u * 1000) / 1000,
      bones: bonesWithHips,
      hipsOffsetY: Math.round((frame.hipsOffsetY + frame.rootOffsetY) * 1000) / 1000,
    });
  }

  const preset: CustomMotionPreset = {
    id: params.id,
    name: params.name,
    slot: def.slot,
    category: 'custom',
    duration: Math.max(0.4, params.action.durationSec),
    loop: false,
    easing: 'smooth',
    keyframes,
    updatedAt: new Date().toISOString(),
    blendInSec: 0.2,
    blendOutSec: 0.22,
    sourceType: 'custom',
  };

  const actionSettings: StoryPropActionSettings = {
    ...(def.category === 'traverse'
      ? {
          stepOverHeight: Math.round(params.propHeightMeters * 100) / 100,
        }
      : {}),
    ...(params.action.actionId === 'pivotTurn'
      ? {
          turnStyle: 'pivot',
          turnStepHeight: params.action.clearanceLift,
          turnDeltaDeg: params.action.turnAngleDeg,
        }
      : {}),
    ...(params.action.actionId === 'pickUp' || params.action.actionId === 'putDown'
      ? {
          pickupHeight: analyzeActionFit({
            actionId: params.action.actionId,
            metrics: params.metrics,
            propHeightMeters: params.propHeightMeters,
            propDepthMeters: params.propDepthMeters,
          }).pickupHeightZone,
        }
      : {}),
  };

  return { preset, actionSettings };
}

/**
 * Pure Motion Curve & Realism Engine for the Story Gesture Designer.
 *
 * Replaces flat linear/smoothstep blends with theatrical animation principles:
 * - 5 one-click Curve Presets (Natural, Snappy/Cartoon, Heavy/Dramatic, Nervous/Energetic, Smooth/Gentle)
 * - 3 intuitive Realism Sliders (Anticipation, Snap/Overshoot, Follow-Through) + Hold Time
 * - Head-Leads-Hand timing advance & Humanize L/R phase offset
 * - Zero-allocation deterministic evaluation + SVG path preview builder
 */

export type StoryGestureCurvePresetId =
  | 'natural'
  | 'snappy'
  | 'heavy'
  | 'nervous'
  | 'gentle';

export interface StoryGestureCurveFeel {
  curvePreset: StoryGestureCurvePresetId;
  /** 0..1 — brief dip in opposite direction before rise/strike */
  anticipation: number;
  /** 0..1 — sharper acceleration + elastic overshoot/settle on arrival */
  snapOvershoot: number;
  /** 0..1 — wrist/finger temporal lag behind arm + gentle settle tail */
  followThrough: number;
  /** 0.15..0.85 — fraction of gesture duration spent holding at peak pose */
  holdRatio: number;
  /** Subtle 2-3 frame L/R phase offset on two-handed gestures */
  humanize: boolean;
  /** Head subtly leads hand arrival by ~80-120ms for natural acting */
  headLead: boolean;
}

export interface StoryGestureCurvePresetDef {
  id: StoryGestureCurvePresetId;
  label: string;
  shortLabel: string;
  description: string;
  anticipation: number;
  snapOvershoot: number;
  followThrough: number;
  holdRatio: number;
  /** High-frequency subtle nervous tremor amplitude (0..1) */
  tremorAmp: number;
  /** Rise sharpness exponent */
  easePower: number;
}

export const STORY_GESTURE_CURVE_PRESETS: readonly StoryGestureCurvePresetDef[] = [
  {
    id: 'natural',
    label: 'Natural',
    shortLabel: 'Natural',
    description: 'Balanced ease-in / ease-out with subtle settle.',
    anticipation: 0.18,
    snapOvershoot: 0.22,
    followThrough: 0.35,
    holdRatio: 0.56,
    tremorAmp: 0,
    easePower: 2.2,
  },
  {
    id: 'snappy',
    label: 'Snappy / Cartoon',
    shortLabel: 'Snappy',
    description: 'Quick anticipation dip, crisp snap-in, and bouncy overshoot.',
    anticipation: 0.55,
    snapOvershoot: 0.72,
    followThrough: 0.65,
    holdRatio: 0.54,
    tremorAmp: 0,
    easePower: 3.1,
  },
  {
    id: 'heavy',
    label: 'Heavy / Dramatic',
    shortLabel: 'Heavy',
    description: 'Deep wind-up, weighty slow rise, long dramatic hold.',
    anticipation: 0.65,
    snapOvershoot: 0.14,
    followThrough: 0.5,
    holdRatio: 0.66,
    tremorAmp: 0,
    easePower: 1.85,
  },
  {
    id: 'nervous',
    label: 'Nervous / Energetic',
    shortLabel: 'Nervous',
    description: 'Fast twitchy arrival with lively micro-tremor during hold.',
    anticipation: 0.28,
    snapOvershoot: 0.52,
    followThrough: 0.45,
    holdRatio: 0.52,
    tremorAmp: 0.75,
    easePower: 2.8,
  },
  {
    id: 'gentle',
    label: 'Smooth / Gentle',
    shortLabel: 'Gentle',
    description: 'Soft, graceful float-in with minimal overshoot and soft release.',
    anticipation: 0.05,
    snapOvershoot: 0.04,
    followThrough: 0.42,
    holdRatio: 0.52,
    tremorAmp: 0,
    easePower: 1.5,
  },
];

export const STORY_GESTURE_CURVE_BY_ID: Record<
  StoryGestureCurvePresetId,
  StoryGestureCurvePresetDef
> = STORY_GESTURE_CURVE_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<StoryGestureCurvePresetId, StoryGestureCurvePresetDef>
);

export function getGestureCurvePresetDef(
  id: StoryGestureCurvePresetId | undefined
): StoryGestureCurvePresetDef {
  return (id && STORY_GESTURE_CURVE_BY_ID[id]) || STORY_GESTURE_CURVE_BY_ID.natural;
}

export function createCurveFeelFromPreset(
  presetId: StoryGestureCurvePresetId = 'natural',
  overrides?: Partial<StoryGestureCurveFeel>
): StoryGestureCurveFeel {
  const def = getGestureCurvePresetDef(presetId);
  return {
    curvePreset: def.id,
    anticipation: clamp01(overrides?.anticipation ?? def.anticipation),
    snapOvershoot: clamp01(overrides?.snapOvershoot ?? def.snapOvershoot),
    followThrough: clamp01(overrides?.followThrough ?? def.followThrough),
    holdRatio: clampRange(overrides?.holdRatio ?? def.holdRatio, 0.15, 0.85),
    humanize: overrides?.humanize ?? true,
    headLead: overrides?.headLead ?? true,
  };
}

export interface EvaluatedGestureEnvelope {
  /** Main arm/pose envelope; may dip slightly below 0 during anticipation and slightly > 1 during overshoot */
  armWeight: number;
  /** Clamped 0..1 contact weight (useful for blending IK pin contact cleanly without pulling past pin) */
  contactWeight: number;
  /** Left arm envelope (includes subtle humanize phase lead/lag when two-handed) */
  leftArmWeight: number;
  /** Right arm envelope (includes subtle humanize phase lead/lag when two-handed) */
  rightArmWeight: number;
  /** Clamped 0..1 contact weight for left arm */
  leftContactWeight: number;
  /** Clamped 0..1 contact weight for right arm */
  rightContactWeight: number;
  /** Delayed wrist/finger follow-through envelope */
  wristWeight: number;
  /** Advance-timed head/gaze lead envelope */
  headWeight: number;
  /** Subtle high-frequency tremor value (-1..1 scaled by preset tremorAmp & hold) */
  tremor: number;
  /** 0..1 bell peaking mid-approach (used to clear protruding muzzles & chest during travel) */
  approachArc: number;
  /** Normalized progress within the hold/beat window (0..1) */
  beatProgress: number;
  /** Human-readable phase badge */
  phaseLabel: 'Anticipate' | 'Rise' | 'Overshoot' | 'Hold / Beat' | 'Settle';
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampRange(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function smoothstep01(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a single scalar curve channel at normalized time `u` (0..1).
 * Supports:
 *  - Anticipation wind-up dip (negative excursion at start of rise)
 *  - Power-shaped snap rise
 *  - Damped sinusoidal overshoot settle upon arrival at peak
 *  - Configurable hold plateau
 *  - Smooth release back to 0
 */
export function evaluateSingleCurveChannel(
  u: number,
  feel: StoryGestureCurveFeel,
  presetDef: StoryGestureCurvePresetDef
): { weight: number; contact: number; approachArc: number } {
  const t = clamp01(u);
  const holdSpan = clampRange(feel.holdRatio, 0.15, 0.85);
  const availTransition = 1 - holdSpan;

  // Rise takes ~46% of transition budget, release takes ~54%
  const riseEnd = Math.max(0.08, availTransition * 0.46);
  const releaseStart = Math.min(0.94, riseEnd + holdSpan);

  const antAmp = clamp01(feel.anticipation);
  const overAmp = clamp01(feel.snapOvershoot);
  const easePow = clampRange(
    presetDef.easePower * (0.78 + overAmp * 0.55),
    1.25,
    4.0
  );

  // Anticipation window occupies the first 28%..38% of the rise window when anticipation > 0
  const antWindow = antAmp > 0.02 ? riseEnd * (0.24 + antAmp * 0.16) : 0;
  const maxDip = -0.22 * antAmp;

  if (t < releaseStart) {
    // Rising / holding region
    if (antWindow > 1e-4 && t < antWindow) {
      const p = t / antWindow;
      // Smooth sine dip down and back to 0
      const dip = Math.sin(p * Math.PI) * maxDip;
      return {
        weight: dip,
        contact: 0,
        approachArc: 0,
      };
    }

    if (t < riseEnd) {
      const riseSpan = Math.max(1e-4, riseEnd - antWindow);
      const p = clamp01((t - antWindow) / riseSpan);
      // Asymmetric ease-in-out controlled by easePow (higher snap = faster middle & brisk arrival)
      const smooth = p < 0.5
        ? 0.5 * Math.pow(2 * p, easePow)
        : 1 - 0.5 * Math.pow(2 * (1 - p), easePow);

      // Gentle overshoot begins near end of rise when snapOvershoot is high
      const preOver = overAmp > 0.04 ? Math.sin(Math.pow(p, 2.2) * Math.PI) * 0.08 * overAmp : 0;
      const weight = smooth + preOver;
      return {
        weight,
        contact: clamp01(smooth),
        approachArc: Math.sin(p * Math.PI),
      };
    }

    // Hold window: damped elastic overshoot settle right after riseEnd
    const holdElapsed = t - riseEnd;
    const settleDuration = Math.min(holdSpan * 0.65, 0.24);
    let overshoot = 0;
    if (overAmp > 0.02 && holdElapsed < settleDuration) {
      const s = holdElapsed / Math.max(1e-4, settleDuration);
      // Critically/underdamped ring: positive peak at s≈0.22, gentle settle at s=1
      overshoot =
        Math.sin(s * Math.PI * 1.85) *
        Math.exp(-s * 3.8) *
        (0.24 * overAmp) *
        (1 - s);
    }

    return {
      weight: 1 + overshoot,
      contact: 1,
      approachArc: 0,
    };
  }

  // Release region
  const relSpan = Math.max(1e-4, 1 - releaseStart);
  const p = clamp01((t - releaseStart) / relSpan);
  const out = 1 - smoothstep01(p);
  // Subtle departure arc while hand clears the face/muzzle
  const departArc = Math.sin(p * Math.PI) * 0.65;
  return {
    weight: out,
    contact: clamp01(out),
    approachArc: departArc,
  };
}

/**
 * Evaluates full multi-channel gesture envelope (arms, L/R humanized offset,
 * wrist follow-through lag, head-leads-hand advance, and optional nervous tremor).
 */
export function evaluateGestureEnvelope(
  u: number,
  feel: StoryGestureCurveFeel,
  hasTwoHands = true
): EvaluatedGestureEnvelope {
  const t = clamp01(u);
  const presetDef = getGestureCurvePresetDef(feel.curvePreset);
  const main = evaluateSingleCurveChannel(t, feel, presetDef);

  // Follow-through lag on wrists & fingers (delayed ~2-7% of gesture cycle)
  const lagShift = clamp01(feel.followThrough) * 0.075;
  const wristSample = evaluateSingleCurveChannel(clamp01(t - lagShift), feel, presetDef);
  // Blend a touch of elastic wrist whip during follow-through
  const wristWhip =
    lagShift > 0.005
      ? (main.weight - wristSample.weight) * (0.28 * clamp01(feel.followThrough))
      : 0;
  const wristEndTaper = t > 0.86 ? smoothstep01((1 - t) / 0.14) : 1;
  const wristWeight = (wristSample.weight - wristWhip) * wristEndTaper;

  // Taper phase offsets to 0 at gesture boundaries (u=0 and u=1) so clips start and end seamlessly at rest.
  const shiftEnv = Math.sin(t * Math.PI);

  // Head-leads-hand advance (~5-7% early anticipation on head turn/nod)
  const headLeadShift = feel.headLead ? 0.065 * shiftEnv : 0;
  const headSample = evaluateSingleCurveChannel(
    clamp01(t + headLeadShift),
    {
      ...feel,
      anticipation: feel.anticipation * 0.45,
      snapOvershoot: feel.snapOvershoot * 0.35,
    },
    presetDef
  );

  // Humanize L/R offset: break robotic mirror symmetry by 2-3 frames (~3.5% phase delta)
  let leftArmWeight = main.weight;
  let rightArmWeight = main.weight;
  let leftContactWeight = main.contact;
  let rightContactWeight = main.contact;
  if (feel.humanize && hasTwoHands) {
    const lrShift = 0.028 * shiftEnv;
    const rightCh = evaluateSingleCurveChannel(clamp01(t + lrShift * 0.5), feel, presetDef);
    const leftCh = evaluateSingleCurveChannel(clamp01(t - lrShift), feel, presetDef);
    rightArmWeight = rightCh.weight;
    leftArmWeight = leftCh.weight;
    rightContactWeight = rightCh.contact;
    leftContactWeight = leftCh.contact;
  }

  const holdSpan = clampRange(feel.holdRatio, 0.15, 0.85);
  const riseEnd = Math.max(0.08, (1 - holdSpan) * 0.46);
  const releaseStart = Math.min(0.94, riseEnd + holdSpan);
  const beatProgress = clamp01((t - riseEnd) / Math.max(1e-4, releaseStart - riseEnd));

  // Nervous tremor (subtle high-frequency vibration only during active hold)
  const tremorBase = presetDef.tremorAmp;
  const tremor =
    tremorBase > 0.01
      ? Math.sin(t * Math.PI * 18) * 0.65 * tremorBase * main.contact +
        Math.cos(t * Math.PI * 29) * 0.35 * tremorBase * main.contact
      : 0;

  let phaseLabel: EvaluatedGestureEnvelope['phaseLabel'] = 'Hold / Beat';
  if (main.weight < -0.012) {
    phaseLabel = 'Anticipate';
  } else if (t < riseEnd) {
    phaseLabel = 'Rise';
  } else if (main.weight > 1.03) {
    phaseLabel = 'Overshoot';
  } else if (t >= releaseStart) {
    phaseLabel = 'Settle';
  }

  return {
    armWeight: main.weight,
    contactWeight: main.contact,
    leftArmWeight,
    rightArmWeight,
    leftContactWeight,
    rightContactWeight,
    wristWeight,
    headWeight: headSample.weight,
    tremor,
    approachArc: main.approachArc,
    beatProgress,
    phaseLabel,
  };
}

/**
 * Generates SVG polyline coordinates (`"x,y x,y ..."`) for the compact inline
 * curve visualizer inside the Motion Curves & Realism card.
 */
export function buildGestureCurvePreviewPoints(
  feel: StoryGestureCurveFeel,
  width = 160,
  height = 44,
  samples = 40
): { armPoints: string; wristPoints: string; baselineY: number; peakY: number } {
  const padX = 4;
  const padTop = 7;
  const padBottom = 8;
  const usableW = Math.max(10, width - padX * 2);
  const usableH = Math.max(10, height - padTop - padBottom);
  // Map value range [-0.25 .. 1.25] cleanly inside [height - padBottom .. padTop]
  const minVal = -0.25;
  const maxVal = 1.25;
  const mapY = (v: number) => {
    const norm = clamp01((v - minVal) / (maxVal - minVal));
    return Number((height - padBottom - norm * usableH).toFixed(1));
  };

  const armCoords: string[] = [];
  const wristCoords: string[] = [];
  const count = Math.max(8, samples);
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const x = Number((padX + u * usableW).toFixed(1));
    const ev = evaluateGestureEnvelope(u, feel, false);
    armCoords.push(`${x},${mapY(ev.armWeight)}`);
    wristCoords.push(`${x},${mapY(ev.wristWeight)}`);
  }

  return {
    armPoints: armCoords.join(' '),
    wristPoints: wristCoords.join(' '),
    baselineY: mapY(0),
    peakY: mapY(1),
  };
}

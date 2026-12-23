import type { StoryJawCalibration } from '../../types/story';
import type { FaceParams, MouthShape } from './voiceDirector';

export interface ResolvedJawCalibration {
  active: boolean;
  closePos: number;
  restPos: number;
  openPos: number;
  /** Max allowed raw downward jaw opening (>= 0) for hard anatomical clamping in 3D rigs. */
  maxOpenLimit: number | undefined;
  /** Max allowed raw upward jaw closure (0..1) for hard anatomical clamping in 3D rigs. */
  maxCloseLimit: number | undefined;
}

const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export function hasJawCalibration(cal?: StoryJawCalibration | null): boolean {
  if (!cal) return false;
  return (
    (typeof cal.closePos === 'number' && Number.isFinite(cal.closePos)) ||
    (typeof cal.restPos === 'number' && Number.isFinite(cal.restPos)) ||
    (typeof cal.openPos === 'number' && Number.isFinite(cal.openPos))
  );
}

/**
 * Resolves partial or complete jaw calibration bounds while strictly preserving
 * anatomical ordering: closePos <= restPos <= openPos.
 */
export function resolveJawCalibration(
  cal?: StoryJawCalibration | null
): ResolvedJawCalibration {
  if (!hasJawCalibration(cal)) {
    return {
      active: false,
      closePos: -1,
      restPos: 0,
      openPos: 1,
      maxOpenLimit: undefined,
      maxCloseLimit: undefined,
    };
  }

  const rawClose =
    typeof cal?.closePos === 'number' && Number.isFinite(cal.closePos)
      ? clamp(cal.closePos, -1, 1.2)
      : undefined;
  const rawRest =
    typeof cal?.restPos === 'number' && Number.isFinite(cal.restPos)
      ? clamp(cal.restPos, -1, 1.2)
      : undefined;
  const rawOpen =
    typeof cal?.openPos === 'number' && Number.isFinite(cal.openPos)
      ? clamp(cal.openPos, -1, 1.4)
      : undefined;

  let restPos = rawRest ?? 0;
  if (rawRest === undefined) {
    if (rawClose !== undefined && rawClose > restPos) restPos = rawClose;
    if (rawOpen !== undefined && rawOpen < restPos) restPos = rawOpen;
  }

  const closePos =
    rawClose !== undefined ? Math.min(rawClose, restPos) : Math.min(-1, restPos);
  const openPos =
    rawOpen !== undefined ? Math.max(rawOpen, restPos) : Math.max(1, restPos);

  const hasCloseCap = rawClose !== undefined || rawRest !== undefined;
  const hasOpenCap = rawOpen !== undefined || rawRest !== undefined;

  return {
    active: true,
    closePos: round3(closePos),
    restPos: round3(restPos),
    openPos: round3(openPos),
    maxOpenLimit: hasOpenCap ? round3(Math.max(0, openPos)) : undefined,
    maxCloseLimit: hasCloseCap ? round3(closePos < 0 ? Math.min(1, -closePos) : 0) : undefined,
  };
}

/**
 * Updates one of the three jaw calibration stops (close / rest / open) at a raw jaw value,
 * gently adjusting any other already-saved stop if needed so closePos <= restPos <= openPos always holds.
 */
export function updateJawCalibrationStop(
  current: StoryJawCalibration | undefined | null,
  stop: 'close' | 'rest' | 'open',
  rawValue: number
): StoryJawCalibration {
  const next: StoryJawCalibration = { ...(current ?? {}) };
  const val = round3(clamp(rawValue, -1, stop === 'open' ? 1.4 : 1.2));

  if (stop === 'close') {
    next.closePos = val;
    if (typeof next.restPos === 'number' && next.restPos < val) next.restPos = val;
    if (typeof next.openPos === 'number' && next.openPos < val) next.openPos = val;
  } else if (stop === 'rest') {
    next.restPos = val;
    if (typeof next.closePos === 'number' && next.closePos > val) next.closePos = val;
    if (typeof next.openPos === 'number' && next.openPos < val) next.openPos = val;
  } else {
    next.openPos = val;
    if (typeof next.restPos === 'number' && next.restPos > val) next.restPos = val;
    if (typeof next.closePos === 'number' && next.closePos > val) next.closePos = val;
  }

  return next;
}

/**
 * Maps a normalized jaw command (-1 full close .. 0 rest .. +1 full open) into the
 * character's calibrated raw jaw spectrum [closePos .. restPos .. openPos].
 * Inputs outside [-1, +1] are clamped to [closePos, openPos] so presets never exceed physiology.
 */
export function remapNormalizedJawToRaw(
  normalizedJaw: number,
  cal?: StoryJawCalibration | null
): number {
  if (!hasJawCalibration(cal)) {
    return clamp(normalizedJaw, -1, 1.4);
  }
  const { closePos, restPos, openPos } = resolveJawCalibration(cal);
  if (normalizedJaw < 0) {
    const t = clamp(-normalizedJaw, 0, 1);
    return round3(restPos + (closePos - restPos) * t);
  }
  const t = clamp(normalizedJaw, 0, 1);
  return round3(restPos + (openPos - restPos) * t);
}

/**
 * Remaps a MouthShape's jaw opening & lip-seal closure into the character's calibrated jaw spectrum.
 * Prevents presets like MBP (close=1) from over-closing past closePos and prevents wide vowels
 * (AA/OH) from dropping the jaw past openPos.
 */
export function applyJawCalibrationToMouthShape(
  shape: MouthShape,
  cal?: StoryJawCalibration | null
): MouthShape {
  if (!hasJawCalibration(cal)) return shape;
  const bounds = resolveJawCalibration(cal);
  const out: MouthShape = { ...shape };

  const rawOpenIn = typeof shape.openAh === 'number' ? shape.openAh : 0;
  const rawCloseIn = clamp(typeof shape.close === 'number' ? shape.close : 0, 0, 1);

  let normalizedJaw = rawOpenIn;
  if (rawOpenIn < -0.001) {
    normalizedJaw = clamp(rawOpenIn, -1, 0);
  } else if (rawOpenIn <= 0.005 && rawCloseIn > 0.01) {
    // Closed-mouth visemes like M/B/P specify openAh=0, close=1 — map them cleanly toward closePos
    normalizedJaw = -rawCloseIn;
  }

  const mappedJaw = remapNormalizedJawToRaw(normalizedJaw, cal);
  out.openAh = mappedJaw;

  if (typeof out.jawBoneAmount === 'number' && Number.isFinite(out.jawBoneAmount)) {
    out.jawBoneAmount = Math.max(0, remapNormalizedJawToRaw(out.jawBoneAmount, cal));
  }

  const closeCap = bounds.maxCloseLimit ?? 1;
  if (mappedJaw < -0.001) {
    out.close = round3(Math.min(closeCap, Math.max(0, -mappedJaw)));
  } else if (normalizedJaw > 0.005) {
    out.close = round3(Math.min(rawCloseIn, closeCap) * Math.max(0, 1 - clamp(normalizedJaw, 0, 1)));
  } else {
    out.close = round3(Math.min(rawCloseIn, closeCap));
  }

  return out;
}

/**
 * Remaps an expression's FaceParams jaw & mouthClose channels into the character's calibrated jaw spectrum.
 */
export function applyJawCalibrationToFaceParams<T extends Partial<FaceParams>>(
  face: T,
  cal?: StoryJawCalibration | null
): T {
  if (!hasJawCalibration(cal)) return face;
  if (face.attachMouth === false) return face;

  const bounds = resolveJawCalibration(cal);
  const rawOpenIn = typeof face.mouthOpen === 'number' ? face.mouthOpen : 0;
  const rawCloseIn = clamp(typeof face.mouthClose === 'number' ? face.mouthClose : 0, 0, 1);

  let normalizedJaw = rawOpenIn;
  if (rawOpenIn < -0.001) {
    normalizedJaw = clamp(rawOpenIn, -1, 0);
  } else if (rawOpenIn <= 0.005 && rawCloseIn > 0.01) {
    normalizedJaw = -rawCloseIn;
  }

  const mappedJaw = remapNormalizedJawToRaw(normalizedJaw, cal);
  const closeCap = bounds.maxCloseLimit ?? 1;
  let mappedClose: number;
  if (mappedJaw < -0.001) {
    mappedClose = round3(Math.min(closeCap, Math.max(0, -mappedJaw)));
  } else if (normalizedJaw > 0.005) {
    mappedClose = round3(Math.min(rawCloseIn, closeCap) * Math.max(0, 1 - clamp(normalizedJaw, 0, 1)));
  } else {
    mappedClose = round3(Math.min(rawCloseIn, closeCap));
  }

  return {
    ...face,
    mouthOpen: mappedJaw,
    mouthClose: mappedClose,
  };
}

export interface JawQuickStopOption {
  label: string;
  value: number;
  title: string;
  isActive: (val: number) => boolean;
}

const fmtJawStop = (v: number): string => {
  const clean = Math.abs(v) < 0.005 ? 0 : v;
  return clean > 0 ? `+${clean.toFixed(2)}` : clean.toFixed(2);
};

/**
 * Returns the Full Close / Rest / Open quick-stop buttons with exact calibrated
 * raw limit values in hover tooltips when calibrated.
 */
export function buildJawQuickStops(
  cal?: StoryJawCalibration | null
): readonly JawQuickStopOption[] {
  if (!hasJawCalibration(cal)) {
    return [
      {
        label: 'Full Close',
        value: -1,
        title: 'Default full close (-1.00)',
        isActive: (v) => v <= -0.95,
      },
      {
        label: 'Rest',
        value: 0,
        title: 'Default neutral rest (0.00)',
        isActive: (v) => Math.abs(v) <= 0.03,
      },
      {
        label: 'Open',
        value: 0.85,
        title: 'Default wide open (+0.85)',
        isActive: (v) => v >= 0.72,
      },
    ];
  }
  const resolved = resolveJawCalibration(cal);
  return [
    {
      label: 'Full Close',
      value: -1,
      title: `Saved Close limit (${fmtJawStop(resolved.closePos)})`,
      isActive: (v) => v <= -0.95,
    },
    {
      label: 'Rest',
      value: 0,
      title: `Saved Rest position (${fmtJawStop(resolved.restPos)})`,
      isActive: (v) => Math.abs(v) <= 0.03,
    },
    {
      label: 'Open',
      value: 1,
      title: `Saved Max Open limit (${fmtJawStop(resolved.openPos)})`,
      isActive: (v) => v >= 0.95,
    },
  ];
}

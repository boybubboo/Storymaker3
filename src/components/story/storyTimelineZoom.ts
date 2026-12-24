import { clampNum } from './storyHelpers';

export const MIN_TIMELINE_ZOOM = 1;
export const MAX_TIMELINE_ZOOM = 32;

const ZOOM_LOG_MAX = Math.log(MAX_TIMELINE_ZOOM);

/** Converts a linear 0..100 slider value into a perceptual 1x..32x timeline zoom multiplier. */
export function sliderPctToTimelineZoom(pct: number): number {
  const t = clampNum(pct, 0, 100) / 100;
  const raw = Math.exp(t * ZOOM_LOG_MAX);
  return clampNum(Number(raw.toFixed(2)), MIN_TIMELINE_ZOOM, MAX_TIMELINE_ZOOM);
}

/** Converts a 1x..32x timeline zoom multiplier back into a 0..100 slider position. */
export function timelineZoomToSliderPct(zoom: number): number {
  const z = clampNum(zoom, MIN_TIMELINE_ZOOM, MAX_TIMELINE_ZOOM);
  return clampNum((Math.log(z) / ZOOM_LOG_MAX) * 100, 0, 100);
}

export interface TimelineRulerTick {
  norm: number;
  label: string;
  major: boolean;
}

const NICE_STEP_SECONDS = [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10] as const;

/**
 * Generates ruler ticks scaled to the current timeline magnification so phoneme-level
 * zoom levels (up to 32x) display crisp sub-second and frame-level subdivisions.
 */
export function buildTimelineRulerTicks(
  durationSec: number,
  totalFrames: number,
  zoom: number
): TimelineRulerTick[] {
  const safeDur = Math.max(0.5, durationSec);
  const safeFrames = Math.max(1, totalFrames);
  const safeZoom = clampNum(zoom, MIN_TIMELINE_ZOOM, MAX_TIMELINE_ZOOM);
  const visibleSec = safeDur / safeZoom;
  const targetStep = visibleSec / 10;

  let stepSec: number = NICE_STEP_SECONDS[NICE_STEP_SECONDS.length - 1];
  for (const cand of NICE_STEP_SECONDS) {
    if (cand >= targetStep) {
      stepSec = cand;
      break;
    }
  }

  // Cap total DOM ticks to keep rendering fast even at 32x on 60s timelines
  let minorStep = stepSec * 0.5;
  if (safeDur / minorStep > 240) {
    minorStep = stepSec;
  }
  if (safeDur / minorStep > 240) {
    minorStep = safeDur / 240;
  }

  const count = Math.max(4, Math.floor(safeDur / minorStep + 1e-6));
  const arr: TimelineRulerTick[] = [];
  const decimals = stepSec < 0.1 ? 2 : 1;

  for (let i = 0; i <= count; i++) {
    const sec = Math.min(safeDur, i * minorStep);
    const norm = clampNum(sec / safeDur, 0, 1);
    const fr = Math.round(norm * safeFrames);
    const isMajor = minorStep === stepSec || i % 2 === 0;
    arr.push({
      norm,
      label: safeZoom >= 2 ? `${sec.toFixed(decimals)}s (${fr}f)` : `${sec.toFixed(decimals)}s`,
      major: isMajor,
    });
  }
  return arr;
}

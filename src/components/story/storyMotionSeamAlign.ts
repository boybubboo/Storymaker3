import type {
  CustomClipSlot,
  CustomMotionPreset,
  StoryMotionChainStep,
  StorySceneItem,
} from '../../types/maker';
import { clampNum, resolveMotionChainSpans } from './storyHelpers';
import { extractClipHipsYawTrajectory } from './storyLayerCurveHelpers';

export type PresetForSeamAlign = Pick<
  CustomMotionPreset,
  'id' | 'aiActionRole' | 'duration' | 'keyframes' | 'calibration'
>;

export type SeamPresetResolver = (
  presetId: string | null | undefined,
  slot: CustomClipSlot
) => PresetForSeamAlign | null | undefined;

export interface MotionChainSeamAlignment {
  /** Cumulative root yaw correction (deg) from clips with alignToPrev enabled */
  seamYawDeg: number;
  /** Smoothly decaying vertical hips offset (m) bridging entry height mismatch across blendIn */
  heightBridgeOffsetY: number;
}

export interface MotionSeamDescription {
  hasPrev: boolean;
  /** Signed shortest-angle yaw correction (deg) needed to match previous clip's exit heading */
  yawCorrectionDeg: number;
  /** Signed hips height difference (m) at seam (prevEnd - curStart) */
  heightDeltaM: number;
  /** Whether a blank gap separates this clip from the previous base clip */
  hasGap: boolean;
  /** Short plain-English status string for the inspector */
  summary: string;
}

const HIPS_BONE_KEY_RE = /^(?:mixamorig[:_]?)?(?:hips|pelvis|root)$/i;

export function unwrapShortestYawDeltaDeg(delta: number): number {
  let d = ((delta + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

function getEffectiveLocalNorm(
  step: StoryMotionChainStep,
  elapsedSec: number,
  srcDurSec: number
): number {
  const safeSrc = Math.max(0.15, srcDurSec);
  if (step.holdPose) return 1;
  const raw = elapsedSec / safeSrc;
  return step.loop ? (((raw % 1) + 1) % 1) : clampNum(raw, 0, 1);
}

function sampleKeyframesScalar(
  points: { time: number; value: number }[],
  localNorm: number
): number {
  if (points.length === 0) return 0;
  const t = clampNum(localNorm, 0, 1);
  if (t <= points[0].time) return points[0].value;
  if (t >= points[points.length - 1].time) return points[points.length - 1].value;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (t >= a.time && t <= b.time) {
      const span = Math.max(1e-5, b.time - a.time);
      const u = (t - a.time) / span;
      return a.value + (b.value - a.value) * u;
    }
  }
  return points[points.length - 1].value;
}

/**
 * Extracts unwrapped hips facing yaw (deg) at the exact start and end frames of a clip,
 * accounting for clip mirror, trim offset, playback speed, and saved facingYawDeg calibration.
 */
export function extractClipPoseFacingYawDeg(
  preset: PresetForSeamAlign | null | undefined,
  step: StoryMotionChainStep,
  durationSec: number,
  spanDurationNorm: number
): { startYawDeg: number; endYawDeg: number } {
  const calFacing = preset?.calibration?.facingYawDeg ?? 0;
  const mirrorSign = step.mirror ? -1 : 1;

  if (!preset || !Array.isArray(preset.keyframes) || preset.keyframes.length === 0) {
    const fallback = calFacing * mirrorSign;
    return { startYawDeg: fallback, endYawDeg: fallback };
  }

  const sorted = [...preset.keyframes].sort((a, b) => a.time - b.time);
  const hipsKey = sorted
    .flatMap((kf) => Object.keys(kf.bones ?? {}))
    .find((k) => HIPS_BONE_KEY_RE.test(k));

  if (!hipsKey) {
    const fallback = calFacing * mirrorSign;
    return { startYawDeg: fallback, endYawDeg: fallback };
  }

  const points: { time: number; value: number }[] = [];
  let prevRaw: number | null = null;
  let accum = 0;
  for (const kf of sorted) {
    const raw = kf.bones?.[hipsKey]?.[1];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    if (prevRaw === null) {
      prevRaw = raw;
      accum = raw;
    } else {
      accum += unwrapShortestYawDeltaDeg(raw - prevRaw);
      prevRaw = raw;
    }
    points.push({ time: clampNum(kf.time, 0, 1), value: accum });
  }

  if (points.length === 0) {
    const fallback = calFacing * mirrorSign;
    return { startYawDeg: fallback, endYawDeg: fallback };
  }

  const safeDur = Math.max(0.5, durationSec);
  const speed = Math.max(0.1, step.speed || 1);
  const trimStart = Math.max(0, step.trimStartSec ?? 0);
  const startNorm = getEffectiveLocalNorm(step, trimStart, preset.duration);
  const endNorm = getEffectiveLocalNorm(
    step,
    trimStart + Math.max(0, spanDurationNorm * safeDur * speed),
    preset.duration
  );

  const startYawDeg = (sampleKeyframesScalar(points, startNorm) + calFacing) * mirrorSign;
  const endYawDeg = (sampleKeyframesScalar(points, endNorm) + calFacing) * mirrorSign;

  return { startYawDeg, endYawDeg };
}

/**
 * Extracts hips vertical offset (meters) at the exact start and end frames of a clip,
 * accounting for saved groundOffsetY calibration.
 */
export function extractClipPoseHipsY(
  preset: PresetForSeamAlign | null | undefined,
  step: StoryMotionChainStep,
  durationSec: number,
  spanDurationNorm: number
): { startHipsY: number; endHipsY: number } {
  const groundOffset = preset?.calibration?.groundOffsetY ?? 0;
  if (step.mixControl?.lockRootY || preset?.calibration?.lockRootY) {
    return { startHipsY: groundOffset, endHipsY: groundOffset };
  }

  if (!preset || !Array.isArray(preset.keyframes) || preset.keyframes.length === 0) {
    return { startHipsY: groundOffset, endHipsY: groundOffset };
  }

  const sorted = [...preset.keyframes].sort((a, b) => a.time - b.time);
  const points = sorted.map((kf) => ({
    time: clampNum(kf.time, 0, 1),
    value: typeof kf.hipsOffsetY === 'number' && Number.isFinite(kf.hipsOffsetY) ? kf.hipsOffsetY : 0,
  }));

  const safeDur = Math.max(0.5, durationSec);
  const speed = Math.max(0.1, step.speed || 1);
  const trimStart = Math.max(0, step.trimStartSec ?? 0);
  const startNorm = getEffectiveLocalNorm(step, trimStart, preset.duration);
  const endNorm = getEffectiveLocalNorm(
    step,
    trimStart + Math.max(0, spanDurationNorm * safeDur * speed),
    preset.duration
  );

  return {
    startHipsY: sampleKeyframesScalar(points, startNorm) + groundOffset,
    endHipsY: sampleKeyframesScalar(points, endNorm) + groundOffset,
  };
}

function getSortedBaseSpans(item: Pick<StorySceneItem, 'motionChain'>) {
  const spans = resolveMotionChainSpans(item.motionChain ?? []);
  return spans
    .filter((s) => {
      const mask = s.step.bodyMask ?? 'fullBody';
      return mask === 'fullBody' || mask === 'legsOnly';
    })
    .sort((a, b) => a.startTime - b.startTime);
}

/**
 * Computes deterministic, non-destructive root facing alignment (`seamYawDeg`) and
 * transient hips height bridging (`heightBridgeOffsetY`) for clips with `alignToPrev: true`.
 *
 * Designed to layer cleanly on top of `computeMotionChainYawCarryDeg`:
 * - `computeMotionChainYawCarryDeg` carries internal turns (e.g. Turn Around 180°).
 * - `computeMotionChainSeamAlignment` cancels entry-heading mismatches between clips from
 *   different imports or sources (e.g. a backwards or sideways Mixamo clip) and eases out
 *   any sudden hips vertical jump across the clip's crossfade window.
 */
export function computeMotionChainSeamAlignment(
  item: Pick<StorySceneItem, 'motionChain'>,
  timeNorm: number,
  durationSec: number,
  resolvePreset: SeamPresetResolver
): MotionChainSeamAlignment {
  const baseSpans = getSortedBaseSpans(item);
  if (baseSpans.length < 2) {
    return { seamYawDeg: 0, heightBridgeOffsetY: 0 };
  }

  const safeDur = Math.max(0.5, durationSec);
  let seamYawDeg = 0;
  let carriedYawSoFar = 0;
  let heightBridgeOffsetY = 0;

  let prevTrueExitYaw: number | null = null;
  let prevHipsY: { startHipsY: number; endHipsY: number } | null = null;

  for (let i = 0; i < baseSpans.length; i++) {
    const cur = baseSpans[i];
    const preset = resolvePreset(cur.step.presetId ?? null, cur.step.slot);
    const curFacing = extractClipPoseFacingYawDeg(preset, cur.step, safeDur, cur.durationNorm);
    const curHipsY = extractClipPoseHipsY(preset, cur.step, safeDur, cur.durationNorm);

    if (timeNorm < cur.startTime) break;

    if (i > 0 && cur.step.alignToPrev && prevTrueExitYaw !== null) {
      // Compare previous clip's true world exit heading against this clip's true entry heading
      // (after computeMotionChainYawCarryDeg has already applied any carried turns).
      const curTrueEntryYaw = carriedYawSoFar + seamYawDeg + curFacing.startYawDeg;
      const deltaYaw = unwrapShortestYawDeltaDeg(prevTrueExitYaw - curTrueEntryYaw);
      if (Math.abs(deltaYaw) > 0.25) {
        seamYawDeg += deltaYaw;
      }

      // Apply smooth decaying height bridge across the active clip's blendIn window
      if (
        prevHipsY &&
        timeNorm >= cur.startTime &&
        timeNorm <= cur.startTime + cur.durationNorm &&
        !cur.step.mixControl?.lockRootY
      ) {
        const rawDeltaY = clampNum(prevHipsY.endHipsY - curHipsY.startHipsY, -0.5, 0.5);
        if (Math.abs(rawDeltaY) > 0.005) {
          const bridgeSec = clampNum(Math.max(0.18, cur.step.blendIn || 0.35), 0.18, 1.5);
          const elapsedSec = Math.max(0, (timeNorm - cur.startTime) * safeDur);
          if (elapsedSec < bridgeSec) {
            const u = clampNum(elapsedSec / bridgeSec, 0, 1);
            // Smoothstep decay from 1 -> 0 so character settles gently into Clip B's true height
            const weight = 1 - u * u * (3 - 2 * u);
            heightBridgeOffsetY = rawDeltaY * weight;
          }
        }
      }
    }

    // Track this clip's exit world heading and mirror computeMotionChainYawCarryDeg's turn carry
    prevTrueExitYaw = carriedYawSoFar + seamYawDeg + curFacing.endYawDeg;
    const traj = extractClipHipsYawTrajectory(preset);
    if (traj) {
      carriedYawSoFar += curFacing.endYawDeg - curFacing.startYawDeg;
    }
    prevHipsY = curHipsY;
  }

  return { seamYawDeg, heightBridgeOffsetY };
}

/**
 * Generates a concise diagnostic description of the seam entering `stepId` so the
 * Timeline Clip Inspector can show exact heading and height corrections transparently.
 */
export function describeMotionSeam(
  item: Pick<StorySceneItem, 'motionChain'>,
  stepId: string,
  durationSec: number,
  resolvePreset: SeamPresetResolver
): MotionSeamDescription {
  const baseSpans = getSortedBaseSpans(item);
  const idx = baseSpans.findIndex((s) => s.step.id === stepId);
  if (idx <= 0) {
    return {
      hasPrev: false,
      yawCorrectionDeg: 0,
      heightDeltaM: 0,
      hasGap: false,
      summary: 'First clip in chain',
    };
  }

  const prev = baseSpans[idx - 1];
  const cur = baseSpans[idx];
  const safeDur = Math.max(0.5, durationSec);
  const prevPreset = resolvePreset(prev.step.presetId ?? null, prev.step.slot);
  const curPreset = resolvePreset(cur.step.presetId ?? null, cur.step.slot);

  const prevFacing = extractClipPoseFacingYawDeg(prevPreset, prev.step, safeDur, prev.durationNorm);
  const curFacing = extractClipPoseFacingYawDeg(curPreset, cur.step, safeDur, cur.durationNorm);
  const prevTurnCarried = Boolean(extractClipHipsYawTrajectory(prevPreset));
  const prevCarryDelta = prevTurnCarried ? prevFacing.endYawDeg - prevFacing.startYawDeg : 0;
  // Previous exit minus incoming entry (accounting for yaw already carried out of prev)
  const yawCorrectionDeg = Math.round(
    unwrapShortestYawDeltaDeg(prevFacing.endYawDeg - (prevCarryDelta + curFacing.startYawDeg))
  );

  const prevY = extractClipPoseHipsY(prevPreset, prev.step, safeDur, prev.durationNorm);
  const curY = extractClipPoseHipsY(curPreset, cur.step, safeDur, cur.durationNorm);
  const heightDeltaM = Number(clampNum(prevY.endHipsY - curY.startHipsY, -0.5, 0.5).toFixed(2));

  const prevEnd = prev.startTime + prev.durationNorm;
  const hasGap = cur.startTime - prevEnd > 0.015;

  const parts: string[] = [];
  if (Math.abs(yawCorrectionDeg) >= 2) {
    parts.push(`${yawCorrectionDeg > 0 ? '+' : ''}${yawCorrectionDeg}° facing`);
  }
  if (Math.abs(heightDeltaM) >= 0.02) {
    parts.push(`${heightDeltaM > 0 ? '+' : ''}${heightDeltaM.toFixed(2)}m height`);
  }
  if (parts.length === 0) {
    parts.push('Pose headings match');
  }
  if (hasGap) {
    parts.push('gap before clip');
  }

  return {
    hasPrev: true,
    yawCorrectionDeg,
    heightDeltaM,
    hasGap,
    summary: parts.join(' · '),
  };
}

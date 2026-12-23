import type { StoryMotionChainStep, StorySceneItem, StorySceneState } from '../../types/maker';
import { uid } from '../../utils/terrain';
import { clampNum, resolveMotionChainSpans } from './storyHelpers';
import type { TimelineSelectableTarget } from './storyTimelineClipboard';

export interface SplitMotionResult {
  nextChain: StoryMotionChainStep[];
  createdRightStepIds: string[];
  splitCount: number;
}

export interface ResolvedPlayheadSplitTarget {
  itemId: string;
  stepIds: string[];
  labels: string[];
  fromExplicitSelection: boolean;
}

export function getMinSplitSliceNorm(durationNorm: number, sceneDurationSec: number): number {
  const safeDur = Math.max(0.5, sceneDurationSec);
  const twoFramesOrMinSec = Math.max(0.035, 1 / 24);
  return Math.min(Math.max(0.002, durationNorm * 0.25), Math.max(0.004, twoFramesOrMinSec / safeDur));
}

export function isPlayheadInsideMotionSpan(
  startTime: number,
  durationNorm: number,
  playheadNorm: number,
  sceneDurationSec: number
): boolean {
  const minSlice = getMinSplitSliceNorm(durationNorm, sceneDurationSec);
  return (
    durationNorm >= minSlice * 2 &&
    playheadNorm > startTime + minSlice &&
    playheadNorm < startTime + durationNorm - minSlice
  );
}

export function formatSplitStepLabel(label: string, partNum: number): string {
  const stripped = label.replace(/\s*\(\d+\)\s*$/, '').trim();
  const base = stripped || label || 'Motion';
  return `${base} (${partNum})`;
}

function nextSplitSuffixNumber(label: string, existingLabels: ReadonlyArray<string>): number {
  const stripped = label.replace(/\s*\(\d+\)\s*$/, '').trim();
  let maxNum = 1;
  const matchSelf = label.match(/\((\d+)\)\s*$/);
  if (matchSelf) {
    maxNum = Math.max(maxNum, Number(matchSelf[1]) || 1);
  }
  for (const existing of existingLabels) {
    const existingBase = existing.replace(/\s*\(\d+\)\s*$/, '').trim();
    if (existingBase !== stripped) continue;
    const m = existing.match(/\((\d+)\)\s*$/);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]) || 1);
    }
  }
  return maxNum + 1;
}

export function splitMotionChainStepsAtPlayhead(
  chain: StoryMotionChainStep[],
  targetStepIds: string | string[],
  splitTimeNorm: number,
  sceneDurationSec: number,
  opts?: {
    fallbackMidpointIfOutside?: boolean;
    idFactory?: () => string;
  }
): SplitMotionResult {
  if (!chain || chain.length === 0) {
    return { nextChain: chain ?? [], createdRightStepIds: [], splitCount: 0 };
  }
  const targetSet = new Set(Array.isArray(targetStepIds) ? targetStepIds : [targetStepIds]);
  if (targetSet.size === 0) {
    return { nextChain: chain, createdRightStepIds: [], splitCount: 0 };
  }

  const safeDur = Math.max(0.5, sceneDurationSec);
  const spans = resolveMotionChainSpans(chain);
  const existingLabels = spans.map((sp) => sp.step.label);
  const nextChain: StoryMotionChainStep[] = [];
  const createdRightStepIds: string[] = [];
  const makeId = opts?.idFactory ?? (() => `chain_${uid()}`);

  for (const sp of spans) {
    if (!targetSet.has(sp.step.id)) {
      nextChain.push({
        ...sp.step,
        startTime: sp.startTime,
        durationNorm: sp.durationNorm,
      });
      continue;
    }

    const s = sp.startTime;
    const d = sp.durationNorm;
    const inside = isPlayheadInsideMotionSpan(s, d, splitTimeNorm, safeDur);

    if (!inside && !opts?.fallbackMidpointIfOutside) {
      nextChain.push({
        ...sp.step,
        startTime: s,
        durationNorm: d,
      });
      continue;
    }

    const minSlice = getMinSplitSliceNorm(d, safeDur);
    if (d < minSlice * 2) {
      nextChain.push({
        ...sp.step,
        startTime: s,
        durationNorm: d,
      });
      continue;
    }

    const cut = inside ? clampNum(splitTimeNorm, s + minSlice, s + d - minSlice) : s + d * 0.5;
    const d1 = Math.max(0.004, Number((cut - s).toFixed(5)));
    const d2 = Math.max(0.004, Number((s + d - cut).toFixed(5)));
    const spd = Math.max(0.25, sp.step.speed);
    const origTrimStart = Math.max(0, sp.step.trimStartSec ?? 0);

    let canonicalSourceSec: number;
    let secondTrimStart: number;
    if (sp.step.loop) {
      canonicalSourceSec = Math.max(
        0.25,
        sp.step.sourceDurationSec && sp.step.sourceDurationSec > 0.05
          ? sp.step.sourceDurationSec
          : origTrimStart + d * safeDur * spd
      );
      const rawOffset = origTrimStart + d1 * safeDur * spd;
      secondTrimStart = Number((rawOffset % canonicalSourceSec).toFixed(3));
    } else {
      canonicalSourceSec = Math.max(
        sp.step.sourceDurationSec ?? 0,
        origTrimStart + d * safeDur * spd,
        0.25
      );
      secondTrimStart = Number((origTrimStart + d1 * safeDur * spd).toFixed(3));
    }

    const rightId = makeId();
    const partNum = nextSplitSuffixNumber(sp.step.label, existingLabels);
    const rightLabel = formatSplitStepLabel(sp.step.label, partNum);
    existingLabels.push(rightLabel);

    nextChain.push({
      ...sp.step,
      startTime: s,
      durationNorm: d1,
      sourceDurationSec: canonicalSourceSec,
      trimStartSec: origTrimStart,
    });
    nextChain.push({
      ...sp.step,
      id: rightId,
      label: rightLabel,
      startTime: cut,
      durationNorm: d2,
      sourceDurationSec: canonicalSourceSec,
      trimStartSec: secondTrimStart,
    });
    createdRightStepIds.push(rightId);
  }

  return {
    nextChain,
    createdRightStepIds,
    splitCount: createdRightStepIds.length,
  };
}

export function resolveSplittableMotionTargetsAtPlayhead(
  sceneState: Pick<StorySceneState, 'items' | 'duration'>,
  effectiveSelection: ReadonlyArray<TimelineSelectableTarget>,
  preferredCharacter: StorySceneItem | null | undefined,
  playheadNorm: number
): ResolvedPlayheadSplitTarget | null {
  const safeDur = Math.max(0.5, sceneState.duration || 8);

  // 1. Prioritize explicitly selected motion clips that cross the playhead
  const selectedMotionClips = effectiveSelection.filter(
    (t): t is Extract<TimelineSelectableTarget, { kind: 'motionClip' }> => t.kind === 'motionClip'
  );
  if (selectedMotionClips.length > 0) {
    const byItem = new Map<string, { stepIds: string[]; labels: string[] }>();
    for (const sel of selectedMotionClips) {
      const item = sceneState.items.find((i) => i.id === sel.itemId);
      if (!item?.motionChain?.length) continue;
      const span = resolveMotionChainSpans(item.motionChain).find(
        (sp) => sp.step.id === sel.stepId
      );
      if (!span) continue;
      if (!isPlayheadInsideMotionSpan(span.startTime, span.durationNorm, playheadNorm, safeDur)) {
        continue;
      }
      const bucket = byItem.get(item.id) ?? { stepIds: [], labels: [] };
      if (!bucket.stepIds.includes(span.step.id)) {
        bucket.stepIds.push(span.step.id);
        bucket.labels.push(span.step.label);
      }
      byItem.set(item.id, bucket);
    }
    if (byItem.size > 0) {
      const preferredId = preferredCharacter?.id;
      const chosenId =
        preferredId && byItem.has(preferredId) ? preferredId : Array.from(byItem.keys())[0];
      const chosen = byItem.get(chosenId)!;
      return {
        itemId: chosenId,
        stepIds: chosen.stepIds,
        labels: chosen.labels,
        fromExplicitSelection: true,
      };
    }
  }

  // 2. Otherwise inspect the active target character (or first character with a clip under playhead)
  const candidates: StorySceneItem[] = [];
  if (preferredCharacter && preferredCharacter.kind === 'character') {
    candidates.push(preferredCharacter);
  }
  for (const item of sceneState.items) {
    if (item.kind === 'character' && item.id !== preferredCharacter?.id) {
      candidates.push(item);
    }
  }

  for (const item of candidates) {
    if (!item.motionChain?.length) continue;
    const spans = resolveMotionChainSpans(item.motionChain);
    const matching = spans.filter((sp) =>
      isPlayheadInsideMotionSpan(sp.startTime, sp.durationNorm, playheadNorm, safeDur)
    );
    if (matching.length > 0) {
      return {
        itemId: item.id,
        stepIds: matching.map((sp) => sp.step.id),
        labels: matching.map((sp) => sp.step.label),
        fromExplicitSelection: false,
      };
    }
  }

  return null;
}

import type {
  CustomAssetMeta,
  StoryHandPose,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneKeyframe,
  StorySceneState,
} from '../../../types/maker';
import {
  createDefaultStoryLights,
  createDefaultStoryLook,
  createDefaultStoryScene,
} from '../../../types/maker';
import { upgradeDefaultStorySceneWithCharacter } from '../../../utils/storage/bundledDefaultCharacter';
import { uid } from '../../../utils/terrain';
import { clampNum } from '../storyHelpers';

export type StoryUpdateSceneUndoOpt =
  | boolean
  | {
      recordUndo?: boolean;
      label?: string;
      coalesceKey?: string;
      coalesceWindowMs?: number;
    };

export type StoryUpdateSceneFn = (
  updater: (prev: StorySceneState) => StorySceneState,
  undoOpt?: StoryUpdateSceneUndoOpt
) => void;

export function normalizeStorySceneState(
  raw: StorySceneState | undefined,
  bundledDefaultCharacter?: CustomAssetMeta | null
): StorySceneState {
  const defaultBase = createDefaultStoryScene();
  const base = bundledDefaultCharacter
    ? upgradeDefaultStorySceneWithCharacter(defaultBase, bundledDefaultCharacter)
    : defaultBase;
  if (!raw) return base;
  const normalized: StorySceneState = {
    ...base,
    ...raw,
    lights: raw.lights && raw.lights.length > 0 ? raw.lights : createDefaultStoryLights(),
    look: { ...createDefaultStoryLook(), ...(raw.look ?? {}) },
    cameras: raw.cameras ?? base.cameras,
    items: raw.items ?? base.items,
    fps: raw.fps ?? 30,
    autoKey: Boolean(raw.autoKey),
    timelineZoom: raw.timelineZoom ?? 1,
    smoothPathStrength: raw.smoothPathStrength ?? 0.35,
    cameraLookCues: raw.cameraLookCues ?? [],
    beats: raw.beats ?? base.beats ?? [],
    customVisemeOverrides: raw.customVisemeOverrides ?? {},
    pinPathPlans: raw.pinPathPlans ?? {},
  };
  return bundledDefaultCharacter
    ? upgradeDefaultStorySceneWithCharacter(normalized, bundledDefaultCharacter)
    : normalized;
}

export interface UpsertKeyframePayload {
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  expressionId?: string;
  visemeId?: string;
  faceParams?: StorySceneKeyframe['faceParams'];
  faceHeadPose?: StorySceneKeyframe['faceHeadPose'];
  limbPins?: StorySceneKeyframe['limbPins'];
}

export function upsertKeyframeIntoList(
  keyframes: StorySceneKeyframe[],
  payload: UpsertKeyframePayload,
  kind: 'transform' | 'pose' | 'face',
  tRaw: number,
  minDelta = 0.015
): StorySceneKeyframe[] {
  const t = clampNum(Math.round(tRaw * 1000) / 1000, 0, 1);
  const nearIdx = keyframes.findIndex(
    (kf) => Math.abs(kf.time - t) < minDelta && (kf.kind ?? 'transform') === kind
  );
  const existing = nearIdx >= 0 ? keyframes[nearIdx] : null;
  const mergedLimbPins =
    payload.limbPins !== undefined
      ? { ...(existing?.limbPins ?? {}), ...payload.limbPins }
      : existing?.limbPins
      ? { ...existing.limbPins }
      : undefined;
  const nextKf: StorySceneKeyframe = {
    id: existing ? existing.id : `kf_${uid()}`,
    time: t,
    kind,
    curvePreset: existing?.curvePreset,
    channelCurves: existing?.channelCurves,
    holdPose: existing?.holdPose,
    position: [...payload.position] as [number, number, number],
    rotationDeg: [...payload.rotationDeg] as [number, number, number],
    scale: [...payload.scale] as [number, number, number],
    puppetPose: payload.puppetPose ? { ...payload.puppetPose } : undefined,
    handPoses: payload.handPoses ? { ...payload.handPoses } : undefined,
    expressionId: payload.expressionId,
    visemeId: payload.visemeId,
    faceParams: payload.faceParams ? { ...payload.faceParams } : undefined,
    faceHeadPose: payload.faceHeadPose ? { ...payload.faceHeadPose } : undefined,
    ...(mergedLimbPins && Object.keys(mergedLimbPins).length > 0
      ? { limbPins: mergedLimbPins }
      : {}),
    ...(kind === 'face' && existing?.mouthShape ? { mouthShape: existing.mouthShape } : {}),
  };
  return nearIdx >= 0
    ? keyframes.map((kf, idx) => (idx === nearIdx ? nextKf : kf))
    : [...keyframes, nextKf].sort((a, b) => a.time - b.time);
}

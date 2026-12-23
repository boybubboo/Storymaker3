import type {
  MotionActorTarget,
  SavedPosePreset,
  StoryHandPose,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
} from '../../types/maker';
import { mirrorFullPuppetPose } from '../../three/story/storyMarionetteRig';
import { uid } from '../../utils/terrain';
import { getStoryActorDefaultsKey } from './storyCharacterDefaults';
import {
  evaluateLayeredCharacterMotionAndFace,
  getActiveTargetLayer,
} from './storyLayerCurveHelpers';

const LOCAL_SAVED_POSES_PREFIX = 'story_char_poses_v1:';

export function cloneStoryPuppetPose(
  pose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined {
  if (!pose) return undefined;
  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
  let hasAny = false;
  for (const [partId, val] of Object.entries(pose) as [
    StoryPuppetPartId,
    StoryPuppetJointPose | undefined,
  ][]) {
    if (!val) continue;
    const isNonZero =
      Math.abs(val.rxDeg ?? 0) > 0.005 ||
      Math.abs(val.ryDeg ?? 0) > 0.005 ||
      Math.abs(val.rzDeg ?? 0) > 0.005 ||
      Math.abs(val.offsetX ?? 0) > 0.0005 ||
      Math.abs(val.offsetY ?? 0) > 0.0005 ||
      Math.abs(val.offsetZ ?? 0) > 0.0005;
    if (!isNonZero) continue;
    out[partId] = {
      rxDeg: Number((val.rxDeg ?? 0).toFixed(2)),
      ryDeg: Number((val.ryDeg ?? 0).toFixed(2)),
      rzDeg: Number((val.rzDeg ?? 0).toFixed(2)),
      offsetX: Number((val.offsetX ?? 0).toFixed(4)),
      offsetY: Number((val.offsetY ?? 0).toFixed(4)),
      offsetZ: Number((val.offsetZ ?? 0).toFixed(4)),
    };
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

export function cloneStoryHandPoses(
  hands?: { left?: StoryHandPose; right?: StoryHandPose }
): { left?: StoryHandPose; right?: StoryHandPose } | undefined {
  if (!hands) return undefined;
  const left = hands.left ? { ...hands.left } : undefined;
  const right = hands.right ? { ...hands.right } : undefined;
  if (!left && !right) return undefined;
  return {
    ...(left ? { left } : {}),
    ...(right ? { right } : {}),
  };
}

export function countSavedPoseJoints(pose: Pick<SavedPosePreset, 'storyPuppetPose' | 'bones'>): number {
  if (pose.storyPuppetPose) {
    return Object.keys(pose.storyPuppetPose).length;
  }
  return Object.keys(pose.bones ?? {}).length;
}

export function isStoryCompatibleSavedPose(pose: SavedPosePreset): boolean {
  return Boolean(
    (pose.storyPuppetPose && Object.keys(pose.storyPuppetPose).length > 0) ||
      pose.storyHandPoses?.left ||
      pose.storyHandPoses?.right ||
      pose.handPoses?.left ||
      pose.handPoses?.right ||
      Object.keys(pose.bones ?? {}).length === 0
  );
}

export function extractLiveStoryPoseForSave(
  item: StorySceneItem,
  playhead: number,
  sceneDuration: number
): {
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  jointCount: number;
} {
  const activeLayer = getActiveTargetLayer(item);
  const evalState = evaluateLayeredCharacterMotionAndFace(
    item,
    playhead,
    Math.max(1, sceneDuration || 12)
  );
  const rawPuppet = activeLayer.isBase
    ? evalState.puppetPose ?? activeLayer.puppetPose ?? item.puppetPose
    : activeLayer.puppetPose ?? evalState.puppetPose;
  const rawHands = activeLayer.isBase
    ? evalState.handPoses ?? activeLayer.handPoses ?? item.handPoses
    : activeLayer.handPoses ?? evalState.handPoses;

  const puppetPose = cloneStoryPuppetPose(rawPuppet);
  const handPoses = cloneStoryHandPoses(rawHands);
  return {
    puppetPose,
    handPoses,
    jointCount: puppetPose ? Object.keys(puppetPose).length : 0,
  };
}

export function buildStorySavedPosePreset(params: {
  id?: string;
  name: string;
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  thumbnailDataUrl?: string;
  createdAt?: string;
}): SavedPosePreset {
  const cleanPuppet = cloneStoryPuppetPose(params.puppetPose);
  const cleanHands = cloneStoryHandPoses(params.handPoses);
  return {
    id: params.id ?? `pose_${uid()}`,
    name: params.name.trim() || 'Pose',
    bones: {},
    hipsOffsetY: 0,
    ...(cleanPuppet ? { storyPuppetPose: cleanPuppet } : {}),
    ...(cleanHands ? { storyHandPoses: cleanHands } : {}),
    ...(params.thumbnailDataUrl ? { thumbnailDataUrl: params.thumbnailDataUrl } : {}),
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

export function mirrorStorySavedPose(pose: SavedPosePreset): {
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
} {
  const mirroredPuppet = pose.storyPuppetPose
    ? cloneStoryPuppetPose(mirrorFullPuppetPose(pose.storyPuppetPose))
    : undefined;
  const srcHands = pose.storyHandPoses;
  const mirroredHands = srcHands
    ? cloneStoryHandPoses({
        ...(srcHands.right ? { left: { ...srcHands.right } } : {}),
        ...(srcHands.left ? { right: { ...srcHands.left } } : {}),
      })
    : undefined;
  return {
    puppetPose: mirroredPuppet,
    handPoses: mirroredHands,
  };
}

export function loadLocalStorySavedPoses(
  actorTarget?: MotionActorTarget | null
): SavedPosePreset[] {
  const key = getStoryActorDefaultsKey(actorTarget);
  if (!key || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SAVED_POSES_PREFIX}${key}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedPosePreset[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalStorySavedPoses(
  actorTarget: MotionActorTarget | undefined | null,
  poses: SavedPosePreset[]
): void {
  const key = getStoryActorDefaultsKey(actorTarget);
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_SAVED_POSES_PREFIX}${key}`, JSON.stringify(poses));
  } catch {
    // Quota fallback: keep pose joints & hand data by trimming thumbnail blobs from older items
    try {
      const compact = poses.map((p, idx) =>
        idx < poses.length - 6 ? { ...p, thumbnailDataUrl: undefined } : p
      );
      window.localStorage.setItem(`${LOCAL_SAVED_POSES_PREFIX}${key}`, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function mergeSavedPosesList(
  assetPoses?: ReadonlyArray<SavedPosePreset>,
  localPoses?: ReadonlyArray<SavedPosePreset>
): SavedPosePreset[] {
  const byId = new Map<string, SavedPosePreset>();
  for (const p of assetPoses ?? []) {
    if (p && p.id) byId.set(p.id, p);
  }
  for (const p of localPoses ?? []) {
    if (p && p.id && !byId.has(p.id)) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values());
}

export function resolveCharacterSavedPoses(
  assetSavedPoses: ReadonlyArray<SavedPosePreset> | undefined,
  actorTarget?: MotionActorTarget | null
): SavedPosePreset[] {
  const localPoses = loadLocalStorySavedPoses(actorTarget);
  return mergeSavedPosesList(assetSavedPoses, localPoses).filter(isStoryCompatibleSavedPose);
}

export function upsertSavedPoseInList(
  list: ReadonlyArray<SavedPosePreset>,
  preset: SavedPosePreset
): SavedPosePreset[] {
  const exists = list.some((p) => p.id === preset.id);
  if (exists) {
    return list.map((p) => (p.id === preset.id ? preset : p));
  }
  return [preset, ...list];
}

export function removeSavedPoseFromList(
  list: ReadonlyArray<SavedPosePreset>,
  poseId: string
): SavedPosePreset[] {
  return list.filter((p) => p.id !== poseId);
}

import {
  createDefaultLivingLife,
  type MotionActorTarget,
  type StoryCharacterDefaults,
  type StoryMotionChainStep,
  type StorySceneItem,
  type StorySpringBoneChain,
} from '../../types/maker';
import { uid } from '../../utils/terrain';

type StoryActorTarget = MotionActorTarget;

const LOCAL_DEFAULTS_PREFIX = 'story_char_defaults_v1:';

function deepClone<T>(value: T): T {
  if (value === undefined || value === null) return value;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback below for any non-cloneable values
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getStoryActorDefaultsKey(actorTarget?: StoryActorTarget | null): string | null {
  if (!actorTarget) return null;
  if (actorTarget.kind === 'customAsset') return `custom:${actorTarget.assetId}`;
  if (actorTarget.kind === 'builtInHero') return 'builtInHero';
  if ('entityId' in actorTarget && actorTarget.entityId) {
    return `entity:${actorTarget.entityId}`;
  }
  return null;
}

/**
 * Resolve the CustomAssetMeta id linked to a Story character item or actor target,
 * if one exists.
 */
export function resolveLinkedCustomAssetId(
  actorTarget: StoryActorTarget | undefined | null,
  heroCustomAssetId?: string | null,
  entities?: ReadonlyArray<{ id: string; customAssetId?: string | null }>
): string | undefined {
  if (!actorTarget) return undefined;
  if (actorTarget.kind === 'customAsset') return actorTarget.assetId;
  if (actorTarget.kind === 'builtInHero') return heroCustomAssetId ?? undefined;
  if ('entityId' in actorTarget && actorTarget.entityId) {
    return entities?.find((e) => e.id === actorTarget.entityId)?.customAssetId ?? undefined;
  }
  return undefined;
}

export function extractStoryCharacterDefaults(item: StorySceneItem): StoryCharacterDefaults {
  const defaults: StoryCharacterDefaults = {
    scale: [...item.scale] as [number, number, number],
    rotationDeg: [...item.rotationDeg] as [number, number, number],
    animSlot: item.animSlot,
    animSpeed: item.animSpeed,
    animMirror: Boolean(item.animMirror),
    expressionId: item.expressionId ?? 'neutral',
    puppetMode: item.puppetMode ?? 'FK',
    puppetSymmetry: Boolean(item.puppetSymmetry),
    puppetClamp: item.puppetClamp ?? true,
    keepFeetPlanted: item.keepFeetPlanted ?? true,
    autoBalance: item.autoBalance ?? true,
    livingLife: item.livingLife ? deepClone(item.livingLife) : createDefaultLivingLife(),
    secondaryMotion: item.secondaryMotion
      ? deepClone(item.secondaryMotion)
      : { enabled: false, bounciness: 0.45, damping: 0.55, drag: 0.35 },
    savedAt: new Date().toISOString(),
  };

  if (item.defaultFaceParams && Object.keys(item.defaultFaceParams).length > 0) {
    defaults.defaultFaceParams = deepClone(item.defaultFaceParams);
  }
  if (item.faceParams && Object.keys(item.faceParams).length > 0) {
    defaults.faceParams = deepClone(item.faceParams);
  }
  if (item.faceHeadPose) {
    defaults.faceHeadPose = deepClone(item.faceHeadPose);
  }
  if (item.faceTeethConfig) {
    defaults.faceTeethConfig = deepClone(item.faceTeethConfig);
  }
  if (item.characterVisemeDefaults && Object.keys(item.characterVisemeDefaults).length > 0) {
    defaults.characterVisemeDefaults = deepClone(item.characterVisemeDefaults);
  }
  if (item.lipSyncProfile) {
    defaults.lipSyncProfile = deepClone(item.lipSyncProfile);
  }
  if (item.poseAssist) {
    defaults.poseAssist = deepClone(item.poseAssist);
  }
  if (item.bodyCollision) {
    defaults.bodyCollision = deepClone(item.bodyCollision);
  }
  if (item.puppetPose && Object.keys(item.puppetPose).length > 0) {
    defaults.puppetPose = deepClone(item.puppetPose);
  }
  if (item.handPoses && (item.handPoses.left || item.handPoses.right)) {
    defaults.handPoses = deepClone(item.handPoses);
  }
  if (item.springBoneChains && item.springBoneChains.length > 0) {
    defaults.springBoneChains = deepClone(item.springBoneChains);
  }
  if (item.motionChain && item.motionChain.length > 0) {
    defaults.motionChain = deepClone(item.motionChain);
    defaults.motionChainLoop = item.motionChainLoop;
  }

  return defaults;
}

export function loadLocalStoryCharacterDefaults(
  actorTarget?: StoryActorTarget | null
): StoryCharacterDefaults | null {
  const key = getStoryActorDefaultsKey(actorTarget);
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_DEFAULTS_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoryCharacterDefaults;
  } catch {
    return null;
  }
}

export function saveLocalStoryCharacterDefaults(
  actorTarget: StoryActorTarget | undefined | null,
  defaults: StoryCharacterDefaults
): void {
  const key = getStoryActorDefaultsKey(actorTarget);
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_DEFAULTS_PREFIX}${key}`, JSON.stringify(defaults));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveStoryCharacterDefaults(
  assetMetaDefaults: StoryCharacterDefaults | undefined,
  actorTarget?: StoryActorTarget | null
): StoryCharacterDefaults | null {
  if (assetMetaDefaults) return assetMetaDefaults;
  return loadLocalStoryCharacterDefaults(actorTarget);
}

/**
 * Returns a StorySceneItem patch that applies saved character defaults onto a
 * freshly spawned character (with fresh IDs on cloned spring chains/motion steps).
 */
export function buildStoryCharacterDefaultsPatch(
  defaults: StoryCharacterDefaults
): Partial<StorySceneItem> {
  const patch: Partial<StorySceneItem> = {};

  if (defaults.scale) patch.scale = [...defaults.scale] as [number, number, number];
  if (defaults.rotationDeg) {
    patch.rotationDeg = [...defaults.rotationDeg] as [number, number, number];
  }
  if (defaults.animSlot) patch.animSlot = defaults.animSlot;
  if (typeof defaults.animSpeed === 'number') patch.animSpeed = defaults.animSpeed;
  if (typeof defaults.animMirror === 'boolean') patch.animMirror = defaults.animMirror;
  if (defaults.expressionId) patch.expressionId = defaults.expressionId;
  if (defaults.defaultFaceParams) {
    patch.defaultFaceParams = deepClone(defaults.defaultFaceParams);
  }
  if (defaults.faceParams) {
    patch.faceParams = deepClone(defaults.faceParams);
  } else if (defaults.defaultFaceParams) {
    patch.faceParams = deepClone(defaults.defaultFaceParams);
  }
  if (defaults.faceHeadPose) patch.faceHeadPose = deepClone(defaults.faceHeadPose);
  if (defaults.faceTeethConfig) patch.faceTeethConfig = deepClone(defaults.faceTeethConfig);
  if (defaults.characterVisemeDefaults) {
    patch.characterVisemeDefaults = deepClone(defaults.characterVisemeDefaults);
  }
  if (defaults.lipSyncProfile) patch.lipSyncProfile = deepClone(defaults.lipSyncProfile);
  if (defaults.livingLife) patch.livingLife = deepClone(defaults.livingLife);
  if (defaults.puppetMode) patch.puppetMode = defaults.puppetMode;
  if (typeof defaults.puppetSymmetry === 'boolean') {
    patch.puppetSymmetry = defaults.puppetSymmetry;
  }
  if (typeof defaults.puppetClamp === 'boolean') patch.puppetClamp = defaults.puppetClamp;
  if (typeof defaults.keepFeetPlanted === 'boolean') {
    patch.keepFeetPlanted = defaults.keepFeetPlanted;
  }
  if (typeof defaults.autoBalance === 'boolean') patch.autoBalance = defaults.autoBalance;
  if (defaults.poseAssist) patch.poseAssist = deepClone(defaults.poseAssist);
  if (defaults.bodyCollision) patch.bodyCollision = deepClone(defaults.bodyCollision);
  if (defaults.puppetPose) patch.puppetPose = deepClone(defaults.puppetPose);
  if (defaults.handPoses) patch.handPoses = deepClone(defaults.handPoses);
  if (defaults.secondaryMotion) patch.secondaryMotion = deepClone(defaults.secondaryMotion);
  if (defaults.springBoneChains && defaults.springBoneChains.length > 0) {
    patch.springBoneChains = defaults.springBoneChains.map((c): StorySpringBoneChain => ({
      ...deepClone(c),
      id: `sbone_${uid()}`,
    }));
  }
  if (defaults.motionChain && defaults.motionChain.length > 0) {
    patch.motionChain = defaults.motionChain.map((step): StoryMotionChainStep => ({
      ...deepClone(step),
      id: `mstep_${uid()}`,
    }));
    patch.motionChainLoop = defaults.motionChainLoop;
  }

  return patch;
}

/**
 * Returns a clean pre-customized zeroed patch for a character, clearing all
 * custom poses, face defaults, hand poses, Pose Assist settings, body collision,
 * and secondary motion tweaks while keeping the character in place on stage.
 */
export function buildRevertCharacterToZeroPatch(item: StorySceneItem): Partial<StorySceneItem> {
  const nextMotionChain = item.motionChain?.map((step) => ({
    ...step,
    puppetPose: undefined,
    handPoses: undefined,
    mixControl: step.mixControl ? { ...step.mixControl, handPoses: undefined } : undefined,
  }));

  const nextKeyframes = item.keyframes.map((k) =>
    k.puppetPose || k.handPoses || k.faceHeadPose || k.faceParams || k.expressionId
      ? {
          ...k,
          puppetPose: undefined,
          handPoses: undefined,
          faceHeadPose: undefined,
          faceParams: undefined,
          expressionId: undefined,
        }
      : k
  );

  const nextLayers = item.animationLayers?.map((layer) => ({
    ...layer,
    puppetPose: undefined,
    handPoses: undefined,
    faceHeadPose: undefined,
    expressionId: 'neutral',
    visemeId: 'rest',
    faceParams: undefined,
    keyframes: layer.keyframes.map((k) =>
      k.puppetPose || k.handPoses || k.faceHeadPose || k.faceParams || k.expressionId
        ? {
            ...k,
            puppetPose: undefined,
            handPoses: undefined,
            faceHeadPose: undefined,
            faceParams: undefined,
            expressionId: undefined,
          }
        : k
    ),
  }));

  return {
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    animSlot: 'idle',
    animSpeed: 1,
    animMirror: false,
    expressionId: 'neutral',
    visemeId: 'rest',
    defaultFaceParams: undefined,
    faceParams: undefined,
    faceHeadPose: undefined,
    puppetMode: 'FK',
    puppetSymmetry: false,
    puppetClamp: true,
    keepFeetPlanted: true,
    autoBalance: true,
    poseAssist: undefined,
    bodyCollision: undefined,
    puppetPose: undefined,
    handPoses: undefined,
    livingLife: createDefaultLivingLife(),
    secondaryMotion: {
      enabled: false,
      bounciness: 0.45,
      damping: 0.55,
      drag: 0.35,
    },
    ...(nextMotionChain ? { motionChain: nextMotionChain } : {}),
    keyframes: nextKeyframes,
    ...(nextLayers ? { animationLayers: nextLayers } : {}),
  };
}

export function formatSavedDefaultDate(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return null;
  }
}

/**
 * Merges character-level facial/mouth calibration fields (jaw limits, mouth fit,
 * character viseme defaults, default face params, teeth config) into an existing
 * StoryCharacterDefaults record without disturbing unrelated saved pose/scale defaults.
 */
export function mergeCharacterCalibrationIntoDefaults(
  existing: StoryCharacterDefaults | undefined | null,
  item: StorySceneItem
): StoryCharacterDefaults {
  const base: StoryCharacterDefaults = existing
    ? deepClone(existing)
    : extractStoryCharacterDefaults(item);

  const next: StoryCharacterDefaults = {
    ...base,
    savedAt: new Date().toISOString(),
  };

  if (item.lipSyncProfile) {
    next.lipSyncProfile = deepClone(item.lipSyncProfile);
  } else {
    delete next.lipSyncProfile;
  }

  if (item.characterVisemeDefaults && Object.keys(item.characterVisemeDefaults).length > 0) {
    next.characterVisemeDefaults = deepClone(item.characterVisemeDefaults);
  } else {
    delete next.characterVisemeDefaults;
  }

  if (item.defaultFaceParams && Object.keys(item.defaultFaceParams).length > 0) {
    next.defaultFaceParams = deepClone(item.defaultFaceParams);
  } else {
    delete next.defaultFaceParams;
  }

  if (item.faceTeethConfig && Object.keys(item.faceTeethConfig).length > 0) {
    next.faceTeethConfig = deepClone(item.faceTeethConfig);
  } else {
    delete next.faceTeethConfig;
  }

  return next;
}

/**
 * Before exporting a `.character.zip` to the user's local drive, merges any live
 * Story-stage character tweaks (jaw calibration limits, Mouth Fit, viseme defaults,
 * default face params, teeth config) onto `meta.storyDefaults` so nothing is lost.
 */
export function mergeLiveStoryCharacterTweaksIntoAssetMeta<
  TMeta extends { id: string; name: string; storyDefaults?: StoryCharacterDefaults }
>(
  meta: TMeta,
  storyScene?: { items?: StorySceneItem[] } | null,
  heroCustomAssetId?: string | null,
  entities?: ReadonlyArray<{ id: string; customAssetId?: string | null }>
): TMeta {
  const localFallback = loadLocalStoryCharacterDefaults({
    kind: 'customAsset',
    category: 'hero',
    assetId: meta.id,
    label: meta.name,
  });
  let mergedDefaults: StoryCharacterDefaults | undefined =
    meta.storyDefaults ?? localFallback ?? undefined;

  const liveChar = storyScene?.items?.find((it) => {
    if (it.kind !== 'character') return false;
    const linkedId = resolveLinkedCustomAssetId(it.actorTarget, heroCustomAssetId, entities);
    return linkedId === meta.id;
  });

  if (liveChar) {
    const hasCalibrationTweaks = Boolean(
      liveChar.lipSyncProfile ||
        (liveChar.characterVisemeDefaults &&
          Object.keys(liveChar.characterVisemeDefaults).length > 0) ||
        (liveChar.defaultFaceParams && Object.keys(liveChar.defaultFaceParams).length > 0) ||
        (liveChar.faceTeethConfig && Object.keys(liveChar.faceTeethConfig).length > 0)
    );
    if (hasCalibrationTweaks || mergedDefaults) {
      mergedDefaults = mergeCharacterCalibrationIntoDefaults(mergedDefaults, liveChar);
    }
  }

  if (!mergedDefaults) return meta;
  return {
    ...meta,
    storyDefaults: mergedDefaults,
  };
}


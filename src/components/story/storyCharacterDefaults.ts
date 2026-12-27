import {
  createDefaultLivingLife,
  createDefaultStoryScene,
  type CustomRigSettings,
  type MotionActorTarget,
  type SavedPosePreset,
  type StoryCharacterDefaults,
  type StoryMotionChainStep,
  type StoryPoseAssistSettings,
  type StorySceneItem,
  type StorySceneState,
  type StorySpringBoneChain,
} from '../../types/maker';
import { uid } from '../../utils/terrain';
import {
  extractCustomVisemeMapFromLibrary,
  syncSavedVisemeLibraryWithOverrides,
  type MouthShape,
} from '../../three/animation/voiceDirector';
import { cloneSpringBoneChains } from './springBones/SpringBoneManager';
import { loadLocalStorySavedPoses, mergeSavedPosesList } from './storySavedPoses';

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

/**
 * Removes scene-specific world-space IK limb pins (`pins`) from Pose Assist when saving
 * or loading a reusable character default so characters never spawn with legs/arms yanked
 * toward stale world coordinates. Preserves preferences like naturalize, autoClavicle,
 * intent, physicsMode, and pole twist.
 */
export function sanitizePoseAssistForDefault(
  poseAssist: StoryPoseAssistSettings | undefined
): StoryPoseAssistSettings | undefined {
  if (!poseAssist) return undefined;
  const cloned = deepClone(poseAssist);
  delete cloned.pins;
  return cloned;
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
    defaults.poseAssist = sanitizePoseAssistForDefault(item.poseAssist);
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
  if (defaults.poseAssist) {
    patch.poseAssist = sanitizePoseAssistForDefault(defaults.poseAssist);
  }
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
 * Cross-hydrates `storyDefaults.characterVisemeDefaults` and `rigSettings.visemeLibrary`
 * on a loaded or bundled `CustomAssetMeta` so both Story lip-sync and Motion Studio
 * stay 100% in sync (with `storyDefaults.characterVisemeDefaults` winning over stale
 * stock entries when both exist).
 */
export function crossHydrateCharacterMetaVisemes<
  TMeta extends {
    id: string;
    name: string;
    storyDefaults?: StoryCharacterDefaults;
    rigSettings?: CustomRigSettings;
  }
>(meta: TMeta): TMeta {
  const fromRig = extractCustomVisemeMapFromLibrary(meta.rigSettings?.visemeLibrary);
  const fromDefaults = (meta.storyDefaults?.characterVisemeDefaults ?? {}) as Record<
    string,
    Partial<MouthShape>
  >;
  const mergedKeys = new Set([...Object.keys(fromRig), ...Object.keys(fromDefaults)]);
  if (mergedKeys.size === 0) return meta;

  const unifiedVisemes: Record<string, Partial<MouthShape>> = {};
  for (const k of mergedKeys) {
    unifiedVisemes[k] = deepClone({
      ...(fromRig[k] ?? {}),
      ...(fromDefaults[k] ?? {}),
    });
  }

  const nextStoryDefaults: StoryCharacterDefaults = meta.storyDefaults
    ? {
        ...deepClone(meta.storyDefaults),
        characterVisemeDefaults: unifiedVisemes,
      }
    : {
        expressionId: 'neutral',
        puppetMode: 'FK',
        puppetSymmetry: false,
        puppetClamp: true,
        keepFeetPlanted: true,
        autoBalance: true,
        characterVisemeDefaults: unifiedVisemes,
        savedAt: new Date().toISOString(),
      };

  const syncedLibrary = syncSavedVisemeLibraryWithOverrides(
    meta.rigSettings?.visemeLibrary,
    unifiedVisemes
  );

  const nextRigSettings: CustomRigSettings | undefined = meta.rigSettings
    ? {
        ...meta.rigSettings,
        visemeLibrary: syncedLibrary,
      }
    : undefined;

  return {
    ...meta,
    storyDefaults: nextStoryDefaults,
    ...(nextRigSettings ? { rigSettings: nextRigSettings } : {}),
  };
}

/**
 * Before exporting a `.character.zip` to the user's local drive, merges any live
 * Story-stage character tweaks (jaw calibration limits, Mouth Fit, viseme defaults,
 * pending scene viseme overrides, default face params, teeth config) onto both
 * `meta.storyDefaults` and `meta.rigSettings.visemeLibrary` so nothing is lost.
 */
export function mergeLiveStoryCharacterTweaksIntoAssetMeta<
  TMeta extends {
    id: string;
    name: string;
    storyDefaults?: StoryCharacterDefaults;
    rigSettings?: CustomRigSettings;
    savedPoses?: SavedPosePreset[];
    springBoneChains?: StorySpringBoneChain[];
  }
>(
  meta: TMeta,
  storyScene?: {
    items?: StorySceneItem[];
    customVisemeOverrides?: Record<string, Partial<MouthShape>>;
    visemeStrength?: number;
  } | null,
  heroCustomAssetId?: string | null,
  entities?: ReadonlyArray<{ id: string; customAssetId?: string | null }>
): TMeta {
  const actorTarget: MotionActorTarget = {
    kind: 'customAsset',
    category: 'hero',
    assetId: meta.id,
    label: meta.name,
  };
  const localFallback = loadLocalStoryCharacterDefaults(actorTarget);
  let mergedDefaults: StoryCharacterDefaults | undefined =
    meta.storyDefaults ?? localFallback ?? undefined;

  const liveChar = storyScene?.items?.find((it) => {
    if (it.kind !== 'character') return false;
    if (it.customAssetId === meta.id) return true;
    const linkedId = resolveLinkedCustomAssetId(it.actorTarget, heroCustomAssetId, entities);
    return linkedId === meta.id;
  });

  if (liveChar) {
    const pendingOverrides = storyScene?.customVisemeOverrides ?? {};
    const liveVisemes: Record<string, Partial<MouthShape>> = {
      ...(liveChar.characterVisemeDefaults ?? {}),
      ...pendingOverrides,
    };
    const charWithPending: StorySceneItem =
      Object.keys(liveVisemes).length > 0
        ? { ...liveChar, characterVisemeDefaults: liveVisemes }
        : liveChar;
    const hasCalibrationTweaks = Boolean(
      charWithPending.lipSyncProfile ||
        (charWithPending.characterVisemeDefaults &&
          Object.keys(charWithPending.characterVisemeDefaults).length > 0) ||
        (charWithPending.defaultFaceParams &&
          Object.keys(charWithPending.defaultFaceParams).length > 0) ||
        (charWithPending.faceTeethConfig &&
          Object.keys(charWithPending.faceTeethConfig).length > 0)
    );
    if (hasCalibrationTweaks || mergedDefaults) {
      mergedDefaults = mergeCharacterCalibrationIntoDefaults(mergedDefaults, charWithPending);
    }

    // Backfill non-calibration Story defaults (default pose, hands, head pose, physics,
    // expression, motion chain) if they aren't already saved on storyDefaults, without
    // overwriting an explicit "Save as Default" pose with a mid-animation keyframe.
    if (mergedDefaults) {
      const liveExtracted = extractStoryCharacterDefaults(liveChar);
      const backfilled: StoryCharacterDefaults = { ...mergedDefaults };
      if (!backfilled.puppetPose && liveExtracted.puppetPose) {
        backfilled.puppetPose = liveExtracted.puppetPose;
      }
      if (!backfilled.handPoses && liveExtracted.handPoses) {
        backfilled.handPoses = liveExtracted.handPoses;
      }
      if (!backfilled.faceHeadPose && liveExtracted.faceHeadPose) {
        backfilled.faceHeadPose = liveExtracted.faceHeadPose;
      }
      if (!backfilled.poseAssist && liveExtracted.poseAssist) {
        backfilled.poseAssist = liveExtracted.poseAssist;
      }
      if (!backfilled.bodyCollision && liveExtracted.bodyCollision) {
        backfilled.bodyCollision = liveExtracted.bodyCollision;
      }
      if (!backfilled.livingLife && liveExtracted.livingLife) {
        backfilled.livingLife = liveExtracted.livingLife;
      }
      if (!backfilled.secondaryMotion && liveExtracted.secondaryMotion) {
        backfilled.secondaryMotion = liveExtracted.secondaryMotion;
      }
      if (!backfilled.springBoneChains?.length && liveExtracted.springBoneChains?.length) {
        backfilled.springBoneChains = liveExtracted.springBoneChains;
      }
      if (!backfilled.motionChain?.length && liveExtracted.motionChain?.length) {
        backfilled.motionChain = liveExtracted.motionChain;
        backfilled.motionChainLoop = liveExtracted.motionChainLoop;
      }
      mergedDefaults = backfilled;
    }
  }

  const fromRig = extractCustomVisemeMapFromLibrary(meta.rigSettings?.visemeLibrary);
  const unifiedVisemes: Record<string, Partial<MouthShape>> = {
    ...fromRig,
    ...((localFallback?.characterVisemeDefaults ?? {}) as Record<string, Partial<MouthShape>>),
    ...((meta.storyDefaults?.characterVisemeDefaults ?? {}) as Record<string, Partial<MouthShape>>),
    ...((mergedDefaults?.characterVisemeDefaults ?? {}) as Record<string, Partial<MouthShape>>),
  };

  if (Object.keys(unifiedVisemes).length > 0) {
    mergedDefaults = {
      ...(mergedDefaults ?? {
        expressionId: liveChar?.expressionId ?? 'neutral',
        puppetMode: liveChar?.puppetMode ?? 'FK',
        puppetSymmetry: Boolean(liveChar?.puppetSymmetry),
        puppetClamp: liveChar?.puppetClamp ?? true,
        keepFeetPlanted: liveChar?.keepFeetPlanted ?? true,
        autoBalance: liveChar?.autoBalance ?? true,
        savedAt: new Date().toISOString(),
      }),
      characterVisemeDefaults: deepClone(unifiedVisemes),
    };
  }

  const hasRigVisemes = Object.keys(unifiedVisemes).length > 0;
  let nextRigSettings = meta.rigSettings;
  if (nextRigSettings || hasRigVisemes) {
    const baseRig: CustomRigSettings = nextRigSettings ?? {
      mode: 'procedural',
      boneMap: {},
      limbSwingAxis: 'auto',
      armRelaxAngle: 0,
      armSpreadAngle: 0,
      idleArmSpreadAngle: 0,
      mirrorArmRelax: true,
      mirrorLimbSwing: false,
      motionStrength: 1,
      headMotion: 1,
      facingOffsetDeg: 0,
    };
    const nextIntensity =
      typeof mergedDefaults?.lipSyncProfile?.strength === 'number'
        ? mergedDefaults.lipSyncProfile.strength
        : typeof storyScene?.visemeStrength === 'number'
        ? storyScene.visemeStrength
        : baseRig.visemeMouthIntensity;
    nextRigSettings = {
      ...baseRig,
      ...(hasRigVisemes
        ? {
            visemeLibrary: syncSavedVisemeLibraryWithOverrides(
              baseRig.visemeLibrary,
              unifiedVisemes
            ),
          }
        : {}),
      ...(typeof nextIntensity === 'number' && Number.isFinite(nextIntensity)
        ? { visemeMouthIntensity: nextIntensity }
        : {}),
    };
  }

  // Merge any localStorage-only saved poses from Story Stage into savedPoses
  const localPoses = loadLocalStorySavedPoses(actorTarget);
  const mergedPoses =
    localPoses.length > 0 ? mergeSavedPosesList(meta.savedPoses, localPoses) : meta.savedPoses;

  // Backfill spring chains from live Story character if the asset doesn't already have them
  const nextSpringChains =
    meta.springBoneChains?.length
      ? meta.springBoneChains
      : liveChar?.springBoneChains?.length
      ? cloneSpringBoneChains(liveChar.springBoneChains)
      : meta.springBoneChains;

  if (
    !mergedDefaults &&
    nextRigSettings === meta.rigSettings &&
    mergedPoses === meta.savedPoses &&
    nextSpringChains === meta.springBoneChains
  ) {
    return meta;
  }
  return {
    ...meta,
    ...(mergedDefaults ? { storyDefaults: mergedDefaults } : {}),
    ...(nextRigSettings ? { rigSettings: nextRigSettings } : {}),
    ...(mergedPoses ? { savedPoses: mergedPoses } : {}),
    ...(nextSpringChains ? { springBoneChains: nextSpringChains } : {}),
  };
}

/**
 * Applies saved character defaults and spring chains from an imported `.character.zip`
 * onto any matching character already placed in the active Story scene, clearing
 * stale scene `customVisemeOverrides` keys that would otherwise mask restored shapes.
 */
export function applyImportedCharacterToStoryScene(
  scene: StorySceneState,
  savedMeta: {
    id: string;
    name: string;
    storyDefaults?: StoryCharacterDefaults;
    springBoneChains?: StorySpringBoneChain[];
  },
  heroCustomAssetId?: string | null,
  entities?: ReadonlyArray<{ id: string; customAssetId?: string | null }>
): StorySceneState {
  const defaultsPatch = savedMeta.storyDefaults
    ? buildStoryCharacterDefaultsPatch(savedMeta.storyDefaults)
    : {};
  const hasDefaultsPatch = Object.keys(defaultsPatch).length > 0;
  const hasSpringChains = Boolean(
    savedMeta.springBoneChains && savedMeta.springBoneChains.length > 0
  );

  let updatedAnyChar = false;
  const nextItems = scene.items.map((item) => {
    if (item.kind !== 'character') return item;
    const linkedId =
      item.customAssetId ??
      resolveLinkedCustomAssetId(item.actorTarget, heroCustomAssetId, entities);
    if (linkedId !== savedMeta.id) return item;

    updatedAnyChar = true;
    // Preserve live scene placement, timeline keyframes, speech clips, and motion chains
    // while restoring character-level facial setup, Mouth Fit, jaw limits, and visemes.
    const nextItem: StorySceneItem = { ...item };
    if (defaultsPatch.defaultFaceParams) {
      nextItem.defaultFaceParams = defaultsPatch.defaultFaceParams;
    }
    if (defaultsPatch.faceParams) {
      nextItem.faceParams = defaultsPatch.faceParams;
    }
    if (defaultsPatch.faceHeadPose) {
      nextItem.faceHeadPose = defaultsPatch.faceHeadPose;
    }
    if (defaultsPatch.faceTeethConfig) {
      nextItem.faceTeethConfig = defaultsPatch.faceTeethConfig;
    }
    if (defaultsPatch.characterVisemeDefaults) {
      nextItem.characterVisemeDefaults = defaultsPatch.characterVisemeDefaults;
    }
    if (defaultsPatch.lipSyncProfile) {
      nextItem.lipSyncProfile = defaultsPatch.lipSyncProfile;
    }
    if (defaultsPatch.livingLife) {
      nextItem.livingLife = defaultsPatch.livingLife;
    }
    if (defaultsPatch.secondaryMotion) {
      nextItem.secondaryMotion = defaultsPatch.secondaryMotion;
    }
    if (defaultsPatch.poseAssist) {
      nextItem.poseAssist = defaultsPatch.poseAssist;
    }
    if (defaultsPatch.bodyCollision) {
      nextItem.bodyCollision = defaultsPatch.bodyCollision;
    }
    if (hasSpringChains) {
      nextItem.springBoneChains = cloneSpringBoneChains(savedMeta.springBoneChains);
    }
    return hasDefaultsPatch || hasSpringChains ? nextItem : item;
  });

  if (!updatedAnyChar) return scene;

  let nextOverrides = scene.customVisemeOverrides;
  const restoredVisemes = savedMeta.storyDefaults?.characterVisemeDefaults;
  if (nextOverrides && restoredVisemes && Object.keys(nextOverrides).length > 0) {
    const filtered: Record<string, Partial<MouthShape>> = {};
    let removedAny = false;
    for (const [k, v] of Object.entries(nextOverrides)) {
      if (k in restoredVisemes) {
        removedAny = true;
      } else {
        filtered[k] = v;
      }
    }
    if (removedAny) {
      nextOverrides = filtered;
    }
  }

  return {
    ...scene,
    items: nextItems,
    ...(nextOverrides !== scene.customVisemeOverrides
      ? { customVisemeOverrides: nextOverrides }
      : {}),
  };
}

/**
 * Ensures an explicitly loaded character (from Desktop `.character.zip`, Local Default Folder,
 * or the "Already Saved in This Studio" list) is visibly placed or swapped onto the Story stage
 * with its full saved face rig defaults, visemes, Mouth Fit, poses, and spring chains.
 */
export function placeCharacterMetaInStoryScene(
  scene: StorySceneState | undefined,
  characterMeta: {
    id: string;
    name: string;
    storyDefaults?: StoryCharacterDefaults;
    springBoneChains?: StorySpringBoneChain[];
  },
  heroCustomAssetId?: string | null,
  entities?: ReadonlyArray<{ id: string; customAssetId?: string | null }>
): StorySceneState {
  const baseScene = scene ?? createDefaultStoryScene();

  // 1. If the character is already on stage, refresh its saved face/viseme/rig defaults in place.
  const hasMatch = baseScene.items.some((item) => {
    if (item.kind !== 'character') return false;
    const linkedId =
      item.customAssetId ??
      resolveLinkedCustomAssetId(item.actorTarget, heroCustomAssetId, entities);
    return linkedId === characterMeta.id;
  });
  if (hasMatch) {
    const refreshed = applyImportedCharacterToStoryScene(
      baseScene,
      characterMeta,
      heroCustomAssetId,
      entities
    );
    return {
      ...refreshed,
      items: refreshed.items.map((item) => {
        if (item.kind !== 'character' || !item.poseAssist?.pins) return item;
        const linkedId =
          item.customAssetId ??
          resolveLinkedCustomAssetId(item.actorTarget, heroCustomAssetId, entities);
        if (linkedId !== characterMeta.id) return item;
        return {
          ...item,
          poseAssist: sanitizePoseAssistForDefault(item.poseAssist),
        };
      }),
    };
  }

  const defaultsPatch = characterMeta.storyDefaults
    ? buildStoryCharacterDefaultsPatch(characterMeta.storyDefaults)
    : {};
  const clonedSpringChains = cloneSpringBoneChains(characterMeta.springBoneChains);
  const actorTarget: MotionActorTarget = {
    kind: 'customAsset',
    category: 'hero',
    assetId: characterMeta.id,
    label: characterMeta.name,
  };

  // 2. Otherwise replace the primary hero slot (`story_hero_1`) or untouched Standard Humanoid.
  const swapIndex = baseScene.items.findIndex(
    (item) =>
      item.kind === 'character' &&
      (item.id === 'story_hero_1' ||
        item.actorTarget?.kind === 'standardHumanoid' ||
        item.actorTarget?.kind === 'builtInHero')
  );

  if (swapIndex >= 0) {
    const existing = baseScene.items[swapIndex];
    const nextItem: StorySceneItem = {
      ...existing,
      ...defaultsPatch,
      name: characterMeta.name,
      subtitle: 'Custom studio character',
      actorTarget,
      customAssetId: characterMeta.id,
      visible: true,
      poseAssist: sanitizePoseAssistForDefault(defaultsPatch.poseAssist ?? existing.poseAssist),
      ...(clonedSpringChains.length > 0 ? { springBoneChains: clonedSpringChains } : {}),
    };
    const nextItems = baseScene.items.map((it, idx) => (idx === swapIndex ? nextItem : it));
    return {
      ...baseScene,
      items: nextItems,
    };
  }

  // 3. Fallback: add the character cleanly at world origin without disturbing unrelated actors.
  const starterHero = createDefaultStoryScene().items[0];
  const spawned: StorySceneItem = {
    ...starterHero,
    ...defaultsPatch,
    id: 'story_hero_1',
    name: characterMeta.name,
    subtitle: 'Custom studio character',
    actorTarget,
    customAssetId: characterMeta.id,
    visible: true,
    poseAssist: sanitizePoseAssistForDefault(defaultsPatch.poseAssist ?? starterHero.poseAssist),
    ...(clonedSpringChains.length > 0 ? { springBoneChains: clonedSpringChains } : {}),
  };
  return {
    ...baseScene,
    items: [spawned, ...baseScene.items],
  };
}

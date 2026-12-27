import {
  createDefaultStoryScene,
  type GameProject,
  type StoryCameraItem,
  type StoryLightItem,
  type StoryLightShaft,
  type StorySceneItem,
  type StorySceneState,
} from '../../types/maker';

export const STARTUP_DEFAULTS_PREFS_KEY = 'maker.startupDefaultsPrefs.v1';

export interface StartupDefaultsPrefs {
  /** When true, bypasses local & bundled default character and keeps the native Standard Humanoid. */
  useNativeCharacter: boolean;
  /** When true, bypasses local & bundled default world scene and starts on the native blank scene. */
  useNativeScene: boolean;
  /** Selected filename inside the linked Local Default Folder (e.g. "nigel.character.zip"). */
  localCharacterFile: string | null;
  /** Selected filename inside the linked Local Default Folder (e.g. "default-scene.storymaker.zip"). */
  localSceneFile: string | null;
}

export const DEFAULT_STARTUP_DEFAULTS_PREFS: StartupDefaultsPrefs = {
  useNativeCharacter: false,
  useNativeScene: false,
  localCharacterFile: null,
  localSceneFile: null,
};

export function loadStartupDefaultsPrefs(): StartupDefaultsPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_STARTUP_DEFAULTS_PREFS };
  try {
    const raw = window.localStorage.getItem(STARTUP_DEFAULTS_PREFS_KEY);
    if (!raw) return { ...DEFAULT_STARTUP_DEFAULTS_PREFS };
    const parsed = JSON.parse(raw) as Partial<StartupDefaultsPrefs>;
    return {
      useNativeCharacter: Boolean(parsed.useNativeCharacter),
      useNativeScene: Boolean(parsed.useNativeScene),
      localCharacterFile:
        typeof parsed.localCharacterFile === 'string' && parsed.localCharacterFile.trim()
          ? parsed.localCharacterFile.trim()
          : null,
      localSceneFile:
        typeof parsed.localSceneFile === 'string' && parsed.localSceneFile.trim()
          ? parsed.localSceneFile.trim()
          : null,
    };
  } catch {
    return { ...DEFAULT_STARTUP_DEFAULTS_PREFS };
  }
}

export function saveStartupDefaultsPrefs(prefs: StartupDefaultsPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STARTUP_DEFAULTS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Best effort
  }
}

/**
 * Strips a Story scene down to ONLY the built world (cameras, lights, atmosphere, look,
 * light shafts, stage sense, and static props/FX) with zero characters, zero audio tracks,
 * and zero timeline animation keyframes or cues.
 *
 * A clean untouched `story_hero_1` placeholder (`Standard Humanoid`) is inserted so that
 * whichever Default Character is active (or Native Humanoid when bypassed) spawns cleanly
 * into the world without being baked into the scene file.
 */
export function stripStorySceneToWorldOnly(source?: StorySceneState): StorySceneState {
  const base = createDefaultStoryScene();
  if (!source) return base;

  const keptProps: StorySceneItem[] = [];
  const keptIds = new Set<string>();

  for (const item of source.items ?? []) {
    if (item.kind === 'character' || item.kind === 'audio') continue;
    keptIds.add(item.id);
    keptProps.push({
      ...item,
      keyframes: [],
      attachmentKeys: undefined,
      motionChain: undefined,
      voiceTakes: undefined,
      speechClips: undefined,
      dialogueText: undefined,
      speechAudioClipId: undefined,
      audioClipId: undefined,
      clipStart: 0,
      clipDuration: 1,
      loop: item.kind === 'fx' ? item.loop : false,
    });
  }

  const sanitizedProps = keptProps.map((item) => ({
    ...item,
    parentItemId:
      item.parentItemId && keptIds.has(item.parentItemId) ? item.parentItemId : null,
  }));

  const cameras: StoryCameraItem[] = (source.cameras?.length ? source.cameras : base.cameras).map(
    (cam) => ({
      ...cam,
      lookAtItemId:
        cam.lookAtItemId && keptIds.has(cam.lookAtItemId) ? cam.lookAtItemId : null,
      followItemId:
        cam.followItemId && keptIds.has(cam.followItemId) ? cam.followItemId : null,
    })
  );

  const lights: StoryLightItem[] = (source.lights?.length ? source.lights : base.lights).map(
    (light) => ({
      ...light,
      assignedItemId:
        light.assignedItemId && keptIds.has(light.assignedItemId)
          ? light.assignedItemId
          : null,
    })
  );

  const lightShafts: StoryLightShaft[] | undefined = source.lightShafts?.map((shaft) => ({
    ...shaft,
    anchorItemId:
      shaft.anchorItemId && keptIds.has(shaft.anchorItemId) ? shaft.anchorItemId : null,
  }));

  const validCameraId =
    source.activeCameraId === 'studio' || cameras.some((c) => c.id === source.activeCameraId)
      ? source.activeCameraId
      : 'studio';

  return {
    ...base,
    cameras,
    lights,
    activeCameraId: validCameraId,
    ...(source.studioCamera ? { studioCamera: source.studioCamera } : {}),
    items: [base.items[0], ...sanitizedProps],
    worldImported: Boolean(source.worldImported),
    showGrid: source.showGrid,
    ...(source.showCameraIcons !== undefined ? { showCameraIcons: source.showCameraIcons } : {}),
    ...(source.showLightIcons !== undefined ? { showLightIcons: source.showLightIcons } : {}),
    duration: 10,
    ...(source.fps ? { fps: source.fps } : {}),
    loop: false,
    cameraLookCues: [],
    beats: [],
    customVisemeOverrides: undefined,
    customExpressionOverrides: undefined,
    customExpressionHeadOverrides: undefined,
    pinPathPlans: undefined,
    storyboardDraft: undefined,
    ...(source.look ? { look: source.look } : {}),
    ...(lightShafts && lightShafts.length > 0 ? { lightShafts } : {}),
    ...(source.stageSense ? { stageSense: source.stageSense } : {}),
  };
}

/**
 * Produces a world-only copy of a `GameProject` suitable for saving as a reusable
 * Default Scene template: preserves all built terrain, flora, scatter, props, sky,
 * lighting, and camera framing while stripping characters, audio, and Story timelines.
 */
export function stripProjectToWorldOnlyScene(project: GameProject): GameProject {
  const nextStoryScene = stripStorySceneToWorldOnly(project.storyScene);
  return {
    ...project,
    heroCustomAssetId: undefined,
    savedStorySets: undefined,
    storyScene: {
      ...nextStoryScene,
      worldImported: Boolean(project.storyScene?.worldImported) || (project.levels?.length ?? 0) > 0,
    },
  };
}

/**
 * Ensures the untouched `story_hero_1` slot in a Story scene stays on the native
 * `Standard Humanoid` placeholder when the user enables "Use native character".
 */
export function revertDefaultHeroToNative(scene: StorySceneState): StorySceneState {
  const nativeHero = createDefaultStoryScene().items[0];
  let changed = false;
  const nextItems = scene.items.map((item) => {
    if (
      item.id === 'story_hero_1' &&
      item.kind === 'character' &&
      item.actorTarget?.kind === 'customAsset'
    ) {
      changed = true;
      return {
        ...nativeHero,
        position: item.position,
        rotationDeg: item.rotationDeg,
      };
    }
    return item;
  });
  if (!changed) return scene;
  return { ...scene, items: nextItems };
}

/**
 * Returns true if a filename looks like a character archive or raw character model.
 */
export function isLocalCharacterFilename(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return lower.endsWith('.character.zip') || lower.endsWith('.glb');
}

/**
 * Returns true if a filename looks like a scene/project archive (excluding character zips).
 */
export function isLocalSceneFilename(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (lower.endsWith('.character.zip')) return false;
  return (
    lower.endsWith('.storymaker.zip') ||
    lower.endsWith('.maker') ||
    lower.endsWith('.zip')
  );
}

/**
 * Builds a clean slug filename for a world-only default scene archive inside a folder.
 */
export function toDefaultSceneFilename(sceneName: string): string {
  const slug = sceneName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'default-scene'}.storymaker.zip`;
}

/**
 * Strips archive extensions for clean display in the Startup Defaults panel.
 */
export function formatDefaultEntryLabel(filename: string): string {
  return filename
    .replace(/\.character\.zip$/i, '')
    .replace(/\.storymaker\.zip$/i, '')
    .replace(/\.(zip|glb|maker)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

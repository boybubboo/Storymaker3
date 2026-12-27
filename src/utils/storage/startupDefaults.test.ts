import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultStoryLightShaft,
  createDefaultStoryScene,
  type GameProject,
  type StorySceneState,
} from '../../types/maker';
import { placeCharacterMetaInStoryScene } from '../../components/story/storyCharacterDefaults';
import { upgradeDefaultStorySceneWithCharacter } from './bundledDefaultCharacter';
import {
  formatDefaultEntryLabel,
  isLocalCharacterFilename,
  isLocalSceneFilename,
  revertDefaultHeroToNative,
  stripProjectToWorldOnlyScene,
  stripStorySceneToWorldOnly,
  toDefaultSceneFilename,
} from './startupDefaults';

test('stripStorySceneToWorldOnly removes characters, audio, and timeline animation while preserving world look and props', () => {
  const base = createDefaultStoryScene();
  const scene: StorySceneState = {
    ...base,
    duration: 42,
    loop: true,
    worldImported: true,
    cameraLookCues: [
      { id: 'cue_1', time: 0.2, kind: 'camera', label: 'Cut to hero', cameraId: 'cam_main' },
    ],
    beats: [{ id: 'beat_1', time: 0.5, name: 'Turn around' }],
    customVisemeOverrides: { o: { openAh: 0.8 } },
    customExpressionOverrides: { happy: { smile: 1 } },
    cameras: [
      {
        ...base.cameras[0],
        position: [2, 3, 7],
        lookAtItemId: 'char_nigel',
        followItemId: 'prop_log',
      },
    ],
    lights: [
      {
        ...base.lights[0],
        assignedItemId: 'char_nigel',
        intensity: 2.2,
      },
    ],
    lightShafts: [
      createDefaultStoryLightShaft({
        id: 'shaft_1',
        name: 'Glade Sunbeam',
        anchorItemId: 'char_nigel',
      }),
    ],
    items: [
      {
        ...base.items[0],
        id: 'char_nigel',
        name: 'Nigel',
        actorTarget: {
          kind: 'customAsset',
          category: 'hero',
          assetId: 'nigel_01',
          label: 'Nigel',
        },
        keyframes: [
          {
            id: 'kf_1',
            time: 0.25,
            position: [1, 0, 2],
            rotationDeg: [0, 0, 0],
            scale: [1, 1, 1],
          },
        ],
        dialogueText: 'Hello forest!',
      },
      {
        ...base.items[0],
        id: 'prop_log',
        kind: 'object',
        name: 'Mossy Log',
        parentItemId: 'char_nigel',
        keyframes: [
          {
            id: 'kf_2',
            time: 0.5,
            position: [3, 0, 0],
            rotationDeg: [0, 0, 0],
            scale: [1, 1, 1],
          },
        ],
      },
      {
        ...base.items[0],
        id: 'audio_birds',
        kind: 'audio',
        name: 'Forest Birds',
        audioClipId: 'clip_1',
        keyframes: [],
      },
    ],
  };

  const stripped = stripStorySceneToWorldOnly(scene);

  // Fresh untouched starter placeholder ready for any default character
  assert.equal(stripped.items[0].id, 'story_hero_1');
  assert.equal(stripped.items[0].name, 'Standard Humanoid');
  assert.equal(stripped.items[0].actorTarget?.kind, 'standardHumanoid');

  // Characters & audio removed; static prop preserved with keyframes & dangling parent cleared
  assert.equal(stripped.items.length, 2);
  assert.equal(stripped.items[1].id, 'prop_log');
  assert.equal(stripped.items[1].keyframes.length, 0);
  assert.equal(stripped.items[1].parentItemId, null);

  // Timeline animation cues & overrides stripped
  assert.equal(stripped.duration, 10);
  assert.equal(stripped.loop, false);
  assert.deepEqual(stripped.cameraLookCues, []);
  assert.deepEqual(stripped.beats, []);
  assert.equal(stripped.customVisemeOverrides, undefined);
  assert.equal(stripped.customExpressionOverrides, undefined);

  // Cameras, lights, light shafts keep world look while clearing deleted character links
  assert.deepEqual(stripped.cameras[0].position, [2, 3, 7]);
  assert.equal(stripped.cameras[0].lookAtItemId, null);
  assert.equal(stripped.cameras[0].followItemId, 'prop_log');
  assert.equal(stripped.lights[0].intensity, 2.2);
  assert.equal(stripped.lights[0].assignedItemId, null);
  assert.equal(stripped.lightShafts?.[0].anchorItemId, null);
  assert.equal(stripped.worldImported, true);
});

test('world-only scene pairs independently with default character and reverts cleanly to native hero', () => {
  const baseProject = {
    id: 'proj_forest',
    name: 'Forest Glade',
    heroCustomAssetId: 'nigel_01',
    levels: [{ id: 'lvl_1', name: 'Glade', entities: [] }],
    savedStorySets: [{ id: 'set_1', name: 'Old Shot', items: [] }],
    storyScene: createDefaultStoryScene(),
  } as unknown as GameProject;

  const worldOnly = stripProjectToWorldOnlyScene(baseProject);
  assert.equal(worldOnly.heroCustomAssetId, undefined);
  assert.equal(worldOnly.savedStorySets, undefined);
  assert.equal(worldOnly.levels.length, 1);
  assert.equal(worldOnly.storyScene?.worldImported, true);

  // Independent hero spawns cleanly into the world-only scene
  const withNigel = upgradeDefaultStorySceneWithCharacter(worldOnly.storyScene!, {
    id: 'nigel_01',
    name: 'Nigel',
    fileName: 'nigel.glb',
    category: 'character',
    createdAt: '2026-12-26T00:00:00.000Z',
    byteSize: 16,
    hasSkeleton: true,
    clipMap: {},
    groundOffset: 0,
    defaultScale: 1,
    animSpeed: 1,
    animationClips: [],
  });
  assert.equal(withNigel.items[0].name, 'Nigel');

  // Toggling "Load native character" reverts cleanly to Standard Humanoid
  const reverted = revertDefaultHeroToNative(withNigel);
  assert.equal(reverted.items[0].name, 'Standard Humanoid');
  assert.equal(reverted.items[0].actorTarget?.kind, 'standardHumanoid');
});

test('local folder filename classifiers and formatters handle character and scene archives accurately', () => {
  assert.equal(isLocalCharacterFilename('nigel.character.zip'), true);
  assert.equal(isLocalCharacterFilename('hero.glb'), true);
  assert.equal(isLocalCharacterFilename('forest-glade.storymaker.zip'), false);

  assert.equal(isLocalSceneFilename('forest-glade.storymaker.zip'), true);
  assert.equal(isLocalSceneFilename('default-scene.zip'), true);
  assert.equal(isLocalSceneFilename('nigel.character.zip'), false);
  assert.equal(isLocalSceneFilename('nigel.glb'), false);

  assert.equal(toDefaultSceneFilename('My Forest Glade!'), 'my-forest-glade.storymaker.zip');
  assert.equal(formatDefaultEntryLabel('nigel_hero.character.zip'), 'Nigel Hero');
  assert.equal(formatDefaultEntryLabel('forest-glade.storymaker.zip'), 'Forest Glade');
});

test('placeCharacterMetaInStoryScene always puts the loaded character visibly on stage', () => {
  const nigel = {
    id: 'nigel_01',
    name: 'Nigel',
    storyDefaults: {
      lipSyncProfile: {
        strength: 1,
        jawScale: 0.4,
        widthScale: 0.8,
        roundScale: 1.2,
        offsetMs: -20,
        smoothness: 0.3,
      },
    },
  };

  // Case 1: starter Standard Humanoid gets replaced
  const starter = createDefaultStoryScene();
  const s1 = placeCharacterMetaInStoryScene(starter, nigel);
  assert.equal(s1.items[0].name, 'Nigel');
  assert.equal(s1.items[0].customAssetId, 'nigel_01');
  assert.deepEqual(s1.items[0].actorTarget, {
    kind: 'customAsset',
    category: 'hero',
    assetId: 'nigel_01',
    label: 'Nigel',
  });
  assert.equal(s1.items[0].lipSyncProfile?.jawScale, 0.4);

  // Case 2: previous custom hero in story_hero_1 gets replaced cleanly while preserving position
  const s2Base = {
    ...starter,
    items: [
      {
        ...starter.items[0],
        name: 'Old Hero',
        position: [2, 0, -3] as [number, number, number],
        actorTarget: {
          kind: 'customAsset' as const,
          category: 'hero' as const,
          assetId: 'old_hero_01',
          label: 'Old Hero',
        },
      },
    ],
  };
  const s2 = placeCharacterMetaInStoryScene(s2Base, nigel);
  assert.equal(s2.items[0].name, 'Nigel');
  assert.deepEqual(s2.items[0].position, [2, 0, -3]);
  assert.equal(s2.items[0].actorTarget?.kind === 'customAsset' ? s2.items[0].actorTarget.assetId : '', 'nigel_01');

  // Case 3: scene with no story_hero_1 or starter humanoid spawns Nigel cleanly without deleting other actors
  const s3Base = {
    ...starter,
    items: [
      {
        ...starter.items[0],
        id: 'other_actor',
        name: 'Dragon',
        actorTarget: {
          kind: 'customAsset' as const,
          category: 'hero' as const,
          assetId: 'dragon_01',
          label: 'Dragon',
        },
      },
    ],
  };
  const s3 = placeCharacterMetaInStoryScene(s3Base, nigel);
  assert.equal(s3.items.length, 2);
  assert.equal(s3.items[0].name, 'Nigel');
  assert.equal(s3.items[1].name, 'Dragon');
});

test('placeCharacterMetaInStoryScene clears stale world-space limb pins while preserving Pose Assist preferences', () => {
  const starter = createDefaultStoryScene();
  const staleScene = {
    ...starter,
    items: [
      {
        ...starter.items[0],
        poseAssist: {
          autoClavicle: true,
          naturalize: 0.35,
          pins: {
            leftFoot: { pinned: true, worldPos: [0, 1.4, 0.5] as [number, number, number] },
            rightFoot: { pinned: true, worldPos: [0.2, 1.3, 0.5] as [number, number, number] },
          },
        },
      },
    ],
  };

  const nigelWithStalePins = {
    id: 'nigel_01',
    name: 'Nigel',
    storyDefaults: {
      poseAssist: {
        autoClavicle: true,
        naturalize: 0.4,
        pins: {
          leftFoot: { pinned: true, worldPos: [0, 1.8, 0] as [number, number, number] },
        },
      },
    },
  };

  const placed = placeCharacterMetaInStoryScene(staleScene, nigelWithStalePins);
  assert.equal(placed.items[0].poseAssist?.pins, undefined);
  assert.equal(placed.items[0].poseAssist?.autoClavicle, true);
  assert.equal(placed.items[0].poseAssist?.naturalize, 0.4);
});

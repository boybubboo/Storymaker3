import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultStoryScene, type CustomAssetMeta, type StorySceneState } from '../../types/maker';
import { createDefaultProceduralFaceRigSettings } from '../../three/facialRig/proceduralFaceRig';
import {
  NEUTRAL_MOUTH,
  PHONEME_LIBRARY,
  serializePhonemeLibrary,
} from '../../three/animation/voiceDirector';
import {
  applyImportedCharacterToStoryScene,
  crossHydrateCharacterMetaVisemes,
  mergeLiveStoryCharacterTweaksIntoAssetMeta,
} from '../../components/story/storyCharacterDefaults';
import { buildCharacterArchive } from './makerArchive';
import {
  parseBundledCharacterPayload,
  upgradeDefaultStorySceneWithCharacter,
} from './bundledDefaultCharacter';

test('parseBundledCharacterPayload ignores SPA HTML fallback payloads cleanly', async () => {
  const html = new TextEncoder().encode('<!DOCTYPE html><html><body>App</body></html>').buffer;
  const result = await parseBundledCharacterPayload('nigel.character.zip', html);
  assert.equal(result, null);
});

test('parseBundledCharacterPayload loads a bundled .character.zip with full rig and face data intact', async () => {
  const faceRig = createDefaultProceduralFaceRigSettings();
  faceRig.enabled = true;
  faceRig.showEyes = true;
  faceRig.showEyeballs = true;
  faceRig.upperTeethStyle = 'buck';
  faceRig.tongueStyle = 'curved';

  const nigelMeta: CustomAssetMeta = {
    id: 'nigel_asset_01',
    name: 'Nigel',
    fileName: 'nigel.glb',
    category: 'character',
    createdAt: '2026-12-17T00:00:00.000Z',
    byteSize: 16,
    hasSkeleton: true,
    clipMap: {},
    groundOffset: 0,
    defaultScale: 1,
    animSpeed: 1,
    animationClips: [],
    rigSettings: {
      mode: 'procedural',
      boneMap: { hips: 'mixamorigHips', head: 'mixamorigHead' },
      limbSwingAxis: 'auto',
      jawHingeAxis: 'auto',
      armRelaxAngle: 52,
      armSpreadAngle: 14,
      idleArmSpreadAngle: 14,
      mirrorArmRelax: true,
      mirrorLimbSwing: false,
      motionStrength: 1,
      headMotion: 1,
      facingOffsetDeg: 0,
      slotTuning: {
        walk: {
          speedMultiplier: 1,
          strideLength: 1,
          kneeBend: 1,
          feetSpreadDeg: -6,
          armSwing: 1,
          armSideOffsetDeg: 4,
          bounce: 1,
          torsoLean: 0,
        },
      },
      proceduralFaceRig: faceRig,
      visemeLibrary: [{ id: 'AA', label: 'AA', shape: { openAh: 0.9 } }],
      visemeMouthIntensity: 1.15,
    },
  };

  const fakeGlb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 16, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const archive = await buildCharacterArchive(nigelMeta, fakeGlb, 'Nigel');
  const archiveBuffer = await archive.blob.arrayBuffer();

  const loaded = await parseBundledCharacterPayload('nigel.character.zip', archiveBuffer);
  assert.ok(loaded, 'Expected bundled archive to parse cleanly');
  assert.equal(loaded.meta.name, 'Nigel');
  assert.equal(loaded.meta.rigSettings?.proceduralFaceRig?.enabled, true);
  assert.equal(loaded.meta.rigSettings?.proceduralFaceRig?.upperTeethStyle, 'buck');
  assert.equal(loaded.meta.rigSettings?.proceduralFaceRig?.tongueStyle, 'curved');
  assert.equal(loaded.meta.rigSettings?.visemeLibrary?.length, 1);
  assert.equal(loaded.meta.rigSettings?.slotTuning?.walk?.feetSpreadDeg, -6);
  assert.equal(loaded.buffer.byteLength, 16);
});

test('upgradeDefaultStorySceneWithCharacter replaces untouched Standard Humanoid but leaves custom scenes alone', () => {
  const nigelMeta: CustomAssetMeta = {
    id: 'nigel_asset_01',
    name: 'Nigel',
    fileName: 'nigel.glb',
    category: 'character',
    createdAt: '2026-12-17T00:00:00.000Z',
    byteSize: 16,
    hasSkeleton: true,
    clipMap: {},
    groundOffset: 0,
    defaultScale: 1,
    animSpeed: 1,
    animationClips: [],
  };

  const starter = createDefaultStoryScene();
  const upgraded = upgradeDefaultStorySceneWithCharacter(starter, nigelMeta);
  assert.equal(upgraded.items[0].name, 'Nigel');
  assert.deepEqual(upgraded.items[0].actorTarget, {
    kind: 'customAsset',
    category: 'hero',
    assetId: 'nigel_asset_01',
    label: 'Nigel',
  });

  // User-edited scene with another character name should NOT be overwritten
  const edited = {
    ...starter,
    items: [
      {
        ...starter.items[0],
        name: 'Tiny Magical Dragon',
      },
    ],
  };
  const untouched = upgradeDefaultStorySceneWithCharacter(edited, nigelMeta);
  assert.equal(untouched, edited);
});

test('character viseme overrides, pinOffsets, and Mouth Fit round-trip across export, archive hydrate, and Story scene import', async () => {
  const faceRig = createDefaultProceduralFaceRigSettings();
  faceRig.enabled = true;

  const baseMeta: CustomAssetMeta = {
    id: 'nigel_custom_01',
    name: 'Nigel Four Fingers',
    fileName: 'nigel.glb',
    category: 'character',
    createdAt: '2026-12-23T00:00:00.000Z',
    byteSize: 16,
    hasSkeleton: true,
    clipMap: {},
    groundOffset: 0,
    defaultScale: 1,
    animSpeed: 1,
    animationClips: [],
    rigSettings: {
      mode: 'procedural',
      boneMap: { hips: 'mixamorigHips', head: 'mixamorigHead' },
      limbSwingAxis: 'auto',
      armRelaxAngle: 52,
      armSpreadAngle: 14,
      idleArmSpreadAngle: 14,
      mirrorArmRelax: true,
      mirrorLimbSwing: false,
      motionStrength: 1,
      headMotion: 1,
      facingOffsetDeg: 0,
      proceduralFaceRig: faceRig,
      // Simulate stale stock visemeLibrary on rigSettings while Story scene holds user's hours of viseme work
      visemeLibrary: serializePhonemeLibrary(PHONEME_LIBRARY),
    },
  };

  const scene: StorySceneState = createDefaultStoryScene();
  scene.items[0] = {
    ...scene.items[0],
    name: 'Nigel Four Fingers',
    actorTarget: {
      kind: 'customAsset',
      category: 'hero',
      assetId: baseMeta.id,
      label: baseMeta.name,
    },
    lipSyncProfile: {
      strength: 1,
      jawScale: 0.2,
      widthScale: 0.2,
      roundScale: 1.8,
      offsetMs: -40,
      smoothness: 0.35,
    },
    characterVisemeDefaults: {
      o: {
        ...NEUTRAL_MOUTH,
        openAh: 0.6,
        roundOo: 1.2,
        mouthFunnelO: 0.72,
        pinOffsets: { upperLipMid: [0, 0.014, 0.008] },
      },
    },
  };
  // Simulate an additional phoneme tweaked in Story without yet clicking "Default for Nigel"
  scene.customVisemeOverrides = {
    e: {
      ...NEUTRAL_MOUTH,
      openAh: 0.28,
      wideEe: 0.65,
    },
  };

  const exportMeta = mergeLiveStoryCharacterTweaksIntoAssetMeta(baseMeta, scene, baseMeta.id);
  const fakeGlb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 16, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const archive = await buildCharacterArchive(exportMeta, fakeGlb, 'Nigel');
  const parsed = await parseBundledCharacterPayload('nigel.character.zip', await archive.blob.arrayBuffer());
  assert.ok(parsed, 'Expected character archive to parse');

  const rehydrated = crossHydrateCharacterMetaVisemes(parsed.meta);
  assert.equal(rehydrated.storyDefaults?.lipSyncProfile?.jawScale, 0.2);
  assert.equal(rehydrated.storyDefaults?.characterVisemeDefaults?.o?.mouthFunnelO, 0.72);
  assert.deepEqual(
    rehydrated.storyDefaults?.characterVisemeDefaults?.o?.pinOffsets?.upperLipMid,
    [0, 0.014, 0.008]
  );
  assert.equal(rehydrated.storyDefaults?.characterVisemeDefaults?.e?.wideEe, 0.65);

  const rigO = rehydrated.rigSettings?.visemeLibrary?.find((v) => v.id === 'o')?.shape as
    | { mouthFunnelO?: number; pinOffsets?: { upperLipMid?: [number, number, number] } }
    | undefined;
  assert.equal(rigO?.mouthFunnelO, 0.72);
  assert.deepEqual(rigO?.pinOffsets?.upperLipMid, [0, 0.014, 0.008]);

  // Verify importing back into a Story scene overwrites stale scene item defaults and clears shadowed overrides
  const staleScene: StorySceneState = {
    ...scene,
    customVisemeOverrides: {
      o: { ...NEUTRAL_MOUTH, openAh: 0.99 },
    },
    items: [
      {
        ...scene.items[0],
        characterVisemeDefaults: { o: { ...NEUTRAL_MOUTH, openAh: 0.95 } },
        lipSyncProfile: { strength: 1, jawScale: 1, widthScale: 1, roundScale: 1, offsetMs: -40, smoothness: 0.35 },
      },
    ],
  };
  const restoredScene = applyImportedCharacterToStoryScene(staleScene, rehydrated, rehydrated.id);
  assert.equal(restoredScene.items[0].lipSyncProfile?.jawScale, 0.2);
  assert.equal(restoredScene.items[0].characterVisemeDefaults?.o?.mouthFunnelO, 0.72);
  assert.equal(restoredScene.customVisemeOverrides?.o, undefined);

  // Verify bundled default scene upgrade carries storyDefaults as well
  const upgradedStarter = upgradeDefaultStorySceneWithCharacter(createDefaultStoryScene(), rehydrated);
  assert.equal(upgradedStarter.items[0].lipSyncProfile?.jawScale, 0.2);
  assert.equal(upgradedStarter.items[0].characterVisemeDefaults?.o?.mouthFunnelO, 0.72);
});


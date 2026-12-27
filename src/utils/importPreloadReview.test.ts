import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSuggestedClipName,
  finalizeSelectedPreloadCandidates,
  formatBytesCompact,
  guessAssetCategoryFromFileName,
  guessMotionCategoryForCandidate,
  setAllPreloadCandidatesSelected,
  stripAssetFileExtension,
  togglePreloadCandidate,
  updatePreloadCandidate,
  type PreloadCandidateItem,
} from './importPreloadReview';
import { collectImportedLocomotionPresets } from '../components/story/storyWalkGait';
import type { CustomAssetMeta, CustomMotionPreset } from '../types/maker';

function makeCandidate(
  overrides: Partial<PreloadCandidateItem<{ tag: string }>> & { id: string }
): PreloadCandidateItem<{ tag: string }> {
  return {
    kind: 'motion',
    selected: true,
    name: 'Walk Stride',
    originalName: 'mixamo_walk_stride.fbx',
    slot: 'walk',
    motionCategory: 'travel',
    loop: true,
    payload: { tag: overrides.id },
    ...overrides,
  };
}

function makeLocomotionPreset(
  id: string,
  name: string,
  slot: 'walk' | 'run' = 'walk'
): CustomMotionPreset {
  return {
    id,
    name,
    slot,
    category: 'travel',
    duration: 1.2,
    loop: true,
    easing: 'linear',
    sourceType: 'mixamo',
    keyframes: [
      { id: `${id}_k0`, time: 0, bones: {}, hipsOffsetY: 0 },
      { id: `${id}_k1`, time: 1.2, bones: {}, hipsOffsetY: 0 },
    ],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('stripAssetFileExtension removes common 3D, archive, and audio extensions', () => {
  assert.equal(stripAssetFileExtension('hero_knight.character.zip'), 'hero_knight');
  assert.equal(stripAssetFileExtension('Oak_Tree.GLB'), 'Oak_Tree');
  assert.equal(stripAssetFileExtension('applause_clip.fbx'), 'applause_clip');
  assert.equal(stripAssetFileExtension('forest_wind.wav'), 'forest_wind');
});

test('cleanSuggestedClipName strips vendor prefixes and title-cases names', () => {
  assert.equal(cleanSuggestedClipName('mixamo_happy_walk.fbx'), 'Happy Walk');
  assert.equal(cleanSuggestedClipName('actorcore-confident-strut.glb'), 'Confident Strut');
  assert.equal(cleanSuggestedClipName('   '), 'Untitled Clip');
});

test('guessAssetCategoryFromFileName classifies assets with fallback', () => {
  assert.equal(guessAssetCategoryFromFileName('hero.character.zip'), 'character');
  assert.equal(guessAssetCategoryFromFileName('medieval_castle_gate.glb'), 'building');
  assert.equal(guessAssetCategoryFromFileName('old_oak_tree.glb'), 'tree');
  assert.equal(guessAssetCategoryFromFileName('wild_mushroom.gltf'), 'plant');
  assert.equal(guessAssetCategoryFromFileName('cliff_rock_backdrop.glb'), 'scenery');
  assert.equal(guessAssetCategoryFromFileName('wooden_lantern.glb', 'prop'), 'prop');
});

test('guessMotionCategoryForCandidate maps slots and names to motion library categories', () => {
  assert.equal(guessMotionCategoryForCandidate('walk', 'anything'), 'travel');
  assert.equal(guessMotionCategoryForCandidate('punch', 'anything'), 'combat');
  assert.equal(guessMotionCategoryForCandidate('cheer', 'anything'), 'social');
  assert.equal(guessMotionCategoryForCandidate('dance', 'anything'), 'pleasure');
  assert.equal(guessMotionCategoryForCandidate('dig', 'anything'), 'working');
  assert.equal(guessMotionCategoryForCandidate(undefined, 'Applaud Crowd'), 'social');
  assert.equal(guessMotionCategoryForCandidate(undefined, 'Mystery Move'), 'custom');
});

test('formatBytesCompact formats bytes, kilobytes, and megabytes cleanly', () => {
  assert.equal(formatBytesCompact(0), '');
  assert.equal(formatBytesCompact(512), '512 B');
  assert.equal(formatBytesCompact(2048), '2.0 KB');
  assert.equal(formatBytesCompact(2.5 * 1024 * 1024), '2.50 MB');
});

test('preload candidate selection, renaming, and finalization respect user edits', () => {
  const initial = [
    makeCandidate({ id: 'a', name: 'Walk One', originalName: 'mixamo_walk_one.fbx' }),
    makeCandidate({ id: 'b', name: 'Walk Two', originalName: 'mixamo_walk_two.fbx' }),
    makeCandidate({ id: 'c', name: 'Run Fast', originalName: 'run_fast.fbx', slot: 'run' }),
  ];

  const toggled = togglePreloadCandidate(initial, 'b');
  assert.equal(toggled.find((i) => i.id === 'b')?.selected, false);

  const renamed = updatePreloadCandidate(toggled, 'a', {
    name: 'Hero Catwalk',
    slot: 'walk',
    loop: true,
  });
  const blanked = updatePreloadCandidate(renamed, 'c', { name: '   ' });

  const finalized = finalizeSelectedPreloadCandidates(blanked);
  assert.equal(finalized.length, 2);
  assert.equal(finalized[0].id, 'a');
  assert.equal(finalized[0].name, 'Hero Catwalk');
  assert.equal(finalized[1].id, 'c');
  assert.equal(finalized[1].name, 'Run Fast');

  const noneSelected = setAllPreloadCandidatesSelected(initial, false);
  assert.equal(finalizeSelectedPreloadCandidates(noneSelected).length, 0);
});

test('collectImportedLocomotionPresets deduplicates and drops deleted walk IDs cleanly', () => {
  const walkA = makeLocomotionPreset('walk_a', 'Swagger Walk', 'walk');
  const walkB = makeLocomotionPreset('walk_b', 'Auto Imported Walk', 'walk');
  const runC = makeLocomotionPreset('run_c', 'Hero Sprint', 'run');

  const assets: CustomAssetMeta[] = [
    {
      id: 'char_1',
      name: 'Hero',
      category: 'character',
      fileName: 'hero.glb',
      byteSize: 1000,
      hasSkeleton: true,
      animationClips: [],
      clipMap: {},
      groundOffset: 0,
      defaultScale: 1,
      animSpeed: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      customAnimations: [walkA, walkB],
    },
  ];

  const beforeDelete = collectImportedLocomotionPresets({
    activeCharacterAssetId: 'char_1',
    customAssets: assets,
    customMotionLibrary: [walkB, runC],
  });
  assert.deepEqual(
    beforeDelete.map((p) => p.id).sort(),
    ['run_c', 'walk_a', 'walk_b']
  );

  // Simulate deleting walk_b from both character asset animations and project library
  const deletedIds = new Set(['walk_b']);
  const afterDelete = collectImportedLocomotionPresets({
    activeCharacterAssetId: 'char_1',
    customAssets: assets.map((a) => ({
      ...a,
      customAnimations: (a.customAnimations ?? []).filter((p) => !deletedIds.has(p.id)),
    })),
    customMotionLibrary: [walkB, runC].filter((p) => !deletedIds.has(p.id)),
  });
  assert.deepEqual(
    afterDelete.map((p) => p.id).sort(),
    ['run_c', 'walk_a']
  );
});

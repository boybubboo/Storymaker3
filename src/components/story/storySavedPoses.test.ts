import test from 'node:test';
import assert from 'node:assert/strict';
import type { StorySceneItem } from '../../types/maker';
import {
  buildStorySavedPosePreset,
  countSavedPoseJoints,
  extractLiveStoryPoseForSave,
  mergeSavedPosesList,
  mirrorStorySavedPose,
  removeSavedPoseFromList,
  upsertSavedPoseInList,
} from './storySavedPoses';

function makeTestCharacter(overrides: Partial<StorySceneItem> = {}): StorySceneItem {
  return {
    id: 'char_1',
    name: 'Hero',
    kind: 'character',
    actorTarget: { kind: 'customAsset', category: 'hero', assetId: 'asset_hero', label: 'Hero' },
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    animSlot: 'idle',
    animSpeed: 1,
    loop: true,
    volume: 1,
    clipStart: 0,
    clipDuration: 1,
    keyframes: [],
    ...overrides,
  };
}

test('extractLiveStoryPoseForSave captures puppetPose and handPoses when no animation exists', () => {
  const char = makeTestCharacter({
    puppetPose: {
      leftArm: { rxDeg: 25, ryDeg: -10, rzDeg: 15, offsetX: 0, offsetY: 0, offsetZ: 0 },
      head: { rxDeg: 0, ryDeg: 12, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
    },
    handPoses: {
      left: {
        preset: 'grip',
        fingerBend: 0.75,
        thumbBend: 0.5,
        indexBend: 0.75,
        middleBend: 0.75,
        ringBend: 0.75,
        pinkyBend: 0.75,
      },
    },
  });

  const captured = extractLiveStoryPoseForSave(char, 0, 10);
  assert.equal(captured.jointCount, 2);
  assert.equal(captured.puppetPose?.leftArm?.rxDeg, 25);
  assert.equal(captured.puppetPose?.head?.ryDeg, 12);
  assert.equal(captured.handPoses?.left?.preset, 'grip');

  const preset = buildStorySavedPosePreset({
    id: 'pose_a',
    name: 'Ready Stance',
    puppetPose: captured.puppetPose,
    handPoses: captured.handPoses,
  });
  assert.equal(preset.name, 'Ready Stance');
  assert.equal(countSavedPoseJoints(preset), 2);
  assert.equal(preset.storyPuppetPose?.leftArm?.rxDeg, 25);
  assert.equal(preset.storyHandPoses?.left?.preset, 'grip');
});

test('mirrorStorySavedPose swaps left/right puppet joints and hand poses', () => {
  const preset = buildStorySavedPosePreset({
    id: 'pose_b',
    name: 'Wave Left',
    puppetPose: {
      leftArm: { rxDeg: -40, ryDeg: 10, rzDeg: 20, offsetX: 0, offsetY: 0, offsetZ: 0 },
    },
    handPoses: {
      left: {
        preset: 'open',
        fingerBend: -0.2,
        thumbBend: 0,
        indexBend: -0.2,
        middleBend: -0.2,
        ringBend: -0.2,
        pinkyBend: -0.2,
      },
    },
  });

  const mirrored = mirrorStorySavedPose(preset);
  assert.equal(mirrored.puppetPose?.rightArm?.rxDeg, -40);
  assert.equal(mirrored.puppetPose?.rightArm?.ryDeg, -10);
  assert.equal(mirrored.puppetPose?.rightArm?.rzDeg, -20);
  assert.equal(mirrored.puppetPose?.leftArm, undefined);
  assert.equal(mirrored.handPoses?.right?.preset, 'open');
  assert.equal(mirrored.handPoses?.left, undefined);
});

test('upsertSavedPoseInList, mergeSavedPosesList, and removeSavedPoseFromList manage presets cleanly', () => {
  const p1 = buildStorySavedPosePreset({ id: 'p1', name: 'Pose 1' });
  const p2 = buildStorySavedPosePreset({ id: 'p2', name: 'Pose 2' });
  const list = upsertSavedPoseInList([p1], p2);
  assert.deepEqual(
    list.map((p) => p.id),
    ['p2', 'p1']
  );

  const p1Updated = buildStorySavedPosePreset({ id: 'p1', name: 'Pose 1 Renamed' });
  const updatedList = upsertSavedPoseInList(list, p1Updated);
  assert.equal(updatedList.find((p) => p.id === 'p1')?.name, 'Pose 1 Renamed');

  const merged = mergeSavedPosesList(updatedList, [
    buildStorySavedPosePreset({ id: 'p1', name: 'Old Local Copy' }),
    buildStorySavedPosePreset({ id: 'p3', name: 'Local Only Pose' }),
  ]);
  assert.deepEqual(
    merged.map((p) => p.id),
    ['p2', 'p1', 'p3']
  );
  assert.equal(merged.find((p) => p.id === 'p1')?.name, 'Pose 1 Renamed');

  const trimmed = removeSavedPoseFromList(merged, 'p2');
  assert.deepEqual(
    trimmed.map((p) => p.id),
    ['p1', 'p3']
  );
});

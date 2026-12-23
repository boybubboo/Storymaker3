import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { StoryPuppetJointPose, StorySceneKeyframe } from '../../types/story';
import {
  computeMarionetteFullBodyReachPatch,
  mirrorFullPuppetPose,
  smoothPuppetKeyframes,
} from './storyMarionetteRig';

const pose = (partial: Partial<StoryPuppetJointPose>): StoryPuppetJointPose => ({
  rxDeg: 0,
  ryDeg: 0,
  rzDeg: 0,
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
  ...partial,
});

test('computeMarionetteFullBodyReachPatch engages shoulder, chest, torso, and hips on hand overreach', () => {
  const res = computeMarionetteFullBodyReachPatch({
    draggedPart: 'rightHand',
    startCharPos: new THREE.Vector3(-0.22, 1.05, 0.2),
    targetCharPos: new THREE.Vector3(-0.25, 1.35, 1.15),
    shoulderCharPos: new THREE.Vector3(-0.2, 1.35, 0.0),
    maxArmReach: 0.56,
    clamped: true,
  });

  assert.ok(res.patch.rightShoulder, 'expected clavicle/shoulder follow-through');
  assert.ok(res.patch.chest, 'expected chest lean/twist follow-through');
  assert.ok(res.patch.torso, 'expected torso follow-through');
  assert.ok(res.patch.hips, 'expected hip weight shift on overreach');
  assert.ok(res.shoulderShiftChar.length() > 0.01, 'expected non-zero shoulder shift vector');
});

test('computeMarionetteFullBodyReachPatch distributes head drag across head, neck, and chest', () => {
  const res = computeMarionetteFullBodyReachPatch({
    draggedPart: 'head',
    startCharPos: new THREE.Vector3(0, 1.62, 0),
    targetCharPos: new THREE.Vector3(0.18, 1.56, 0.2),
    clamped: true,
  });

  assert.ok(res.patch.head, 'expected head rotation patch');
  assert.ok(res.patch.neck, 'expected neck follow patch');
  assert.ok(res.patch.chest, 'expected chest follow patch');
});

test('computeMarionetteFullBodyReachPatch distributes chest drag across chest and torso', () => {
  const res = computeMarionetteFullBodyReachPatch({
    draggedPart: 'chest',
    startCharPos: new THREE.Vector3(0, 1.32, 0),
    targetCharPos: new THREE.Vector3(0.14, 1.3, 0.22),
    clamped: true,
  });

  assert.ok(res.patch.chest, 'expected chest patch');
  assert.ok(res.patch.torso, 'expected torso patch');
});

test('mirrorFullPuppetPose swaps left/right joints and negates ryDeg, rzDeg, and offsetX', () => {
  const mirrored = mirrorFullPuppetPose({
    leftArm: pose({ rxDeg: 25, ryDeg: 18, rzDeg: -30, offsetX: 0.12 }),
    hips: pose({ rxDeg: 10, ryDeg: 14, rzDeg: -6, offsetX: 0.08, offsetY: -0.15 }),
  });

  assert.deepEqual(mirrored.rightArm, pose({ rxDeg: 25, ryDeg: -18, rzDeg: 30, offsetX: -0.12 }));
  assert.equal(mirrored.leftArm, undefined);
  assert.deepEqual(
    mirrored.hips,
    pose({ rxDeg: 10, ryDeg: -14, rzDeg: 6, offsetX: -0.08, offsetY: -0.15 })
  );
});

test('smoothPuppetKeyframes smooths interior poses while anchoring first and last keyframes verbatim', () => {
  const makeKf = (id: string, time: number, rxDeg: number): StorySceneKeyframe => ({
    id,
    time,
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    puppetPose: { rightArm: pose({ rxDeg }) },
  });

  const input = [makeKf('k0', 0, 0), makeKf('k1', 0.5, 40), makeKf('k2', 1, 0)];
  const smoothed = smoothPuppetKeyframes(input, 1);

  assert.equal(smoothed[0].puppetPose?.rightArm?.rxDeg, 0);
  assert.equal(smoothed[1].puppetPose?.rightArm?.rxDeg, 20);
  assert.equal(smoothed[2].puppetPose?.rightArm?.rxDeg, 0);
});

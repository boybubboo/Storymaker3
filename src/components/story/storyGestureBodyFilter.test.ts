import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bakeGestureDesignerToCustomPreset,
  bodyZonesFromMask,
  classifyGestureBoneZone,
  composeGestureFrameOverWalkBase,
  createDefaultGestureParams,
  evaluateGestureDesignerFrame,
  maskFromBodyZones,
} from './storyGestureDesigner';

describe('Gesture Designer body-zone filter', () => {
  it('maps between masks and granular body zones', () => {
    const arms = bodyZonesFromMask('armsOnly');
    assert.deepEqual(arms, {
      head: false,
      torso: false,
      leftArm: true,
      rightArm: true,
      legs: false,
    });
    assert.equal(maskFromBodyZones(arms), 'armsOnly');

    const upper = bodyZonesFromMask('upperBody');
    assert.deepEqual(upper, {
      head: true,
      torso: true,
      leftArm: true,
      rightArm: true,
      legs: false,
    });
    assert.equal(maskFromBodyZones(upper), 'upperBody');

    const full = bodyZonesFromMask('fullBody');
    assert.equal(full.legs, true);
    assert.equal(maskFromBodyZones(full), 'fullBody');

    const custom = { head: true, torso: false, leftArm: false, rightArm: true, legs: false };
    assert.equal(maskFromBodyZones(custom), 'upperBody');
  });

  it('classifies standard and Mixamo bone role names cleanly', () => {
    assert.equal(classifyGestureBoneZone('head'), 'head');
    assert.equal(classifyGestureBoneZone('neck'), 'head');
    assert.equal(classifyGestureBoneZone('hips'), 'torso');
    assert.equal(classifyGestureBoneZone('spine'), 'torso');
    assert.equal(classifyGestureBoneZone('chest'), 'torso');
    assert.equal(classifyGestureBoneZone('leftShoulder'), 'leftArm');
    assert.equal(classifyGestureBoneZone('leftUpperArm'), 'leftArm');
    assert.equal(classifyGestureBoneZone('leftHand'), 'leftArm');
    assert.equal(classifyGestureBoneZone('rightUpperArm'), 'rightArm');
    assert.equal(classifyGestureBoneZone('rightForeArm'), 'rightArm');
    assert.equal(classifyGestureBoneZone('leftUpperLeg'), 'legs');
    assert.equal(classifyGestureBoneZone('rightFoot'), 'legs');
    assert.equal(classifyGestureBoneZone('unknownExtraProp'), null);
  });

  it('zeros muted torso/head/leg bones live during evaluateGestureDesignerFrame', () => {
    const params = createDefaultGestureParams('wave');
    const full = evaluateGestureDesignerFrame({
      params,
      u: 0.5,
      bodyZones: bodyZonesFromMask('upperBody'),
    });
    const armsOnly = evaluateGestureDesignerFrame({
      params,
      u: 0.5,
      bodyZones: bodyZonesFromMask('armsOnly'),
    });

    assert.deepEqual(armsOnly.bones.hips, [0, 0, 0]);
    assert.deepEqual(armsOnly.bones.spine, [0, 0, 0]);
    assert.deepEqual(armsOnly.bones.chest, [0, 0, 0]);
    assert.deepEqual(armsOnly.bones.head, [0, 0, 0]);
    assert.deepEqual(armsOnly.bones.neck, [0, 0, 0]);
    assert.equal(armsOnly.hipsOffsetY, 0);
    // Arms still match the full upper-body wave frame
    assert.deepEqual(armsOnly.bones.rightUpperArm, full.bones.rightUpperArm);
    assert.deepEqual(armsOnly.bones.leftUpperArm, full.bones.leftUpperArm);
  });

  it('omits muted bone keys and muted handPoses when baking for timeline layering', () => {
    const params = createDefaultGestureParams('clap');
    const baked = bakeGestureDesignerToCustomPreset({
      id: 'test_clap_arms_only',
      name: 'Clap Arms Only',
      params,
      loop: true,
      mirror: false,
      bodyMask: 'upperBody',
      bodyZones: {
        head: false,
        torso: false,
        leftArm: true,
        rightArm: false,
        legs: false,
      },
    });

    assert.equal(baked.defaultBodyMask, 'armsOnly');
    assert.equal(baked.upperBodyFriendly, true);
    const mid = baked.keyframes[Math.floor(baked.keyframes.length / 2)];
    assert.equal('spine' in mid.bones, false);
    assert.equal('chest' in mid.bones, false);
    assert.equal('hips' in mid.bones, false);
    assert.equal('head' in mid.bones, false);
    assert.equal('rightUpperArm' in mid.bones, false);
    assert.equal('leftUpperArm' in mid.bones, true);
    assert.equal(Boolean(mid.handPoses?.left), true);
    assert.equal(mid.handPoses?.right, undefined);
  });

  it('preserves base walk pose on muted zones when composing live preview over walk', () => {
    const params = createDefaultGestureParams('clap');
    const zones = bodyZonesFromMask('armsOnly');
    const gestureFrame = evaluateGestureDesignerFrame({
      params,
      u: 0.5,
      bodyZones: zones,
    });
    const composed = composeGestureFrameOverWalkBase({
      gestureFrame,
      walkBones: {
        hips: [3, 8, -2],
        spine: [4, -10, 1],
        chest: [2, -6, 0],
        head: [-1, 5, 0],
        leftUpperArm: [20, 0, 10],
        rightUpperArm: [-20, 0, -10],
        leftUpperLeg: [-28, 0, 0],
        rightUpperLeg: [24, 0, 0],
      },
      walkHipsOffsetY: 0.04,
      zones,
    });

    assert.deepEqual(composed.bones.spine, [4, -10, 1]);
    assert.deepEqual(composed.bones.head, [-1, 5, 0]);
    assert.deepEqual(composed.bones.leftUpperLeg, [-28, 0, 0]);
    assert.equal(composed.hipsOffsetY, 0.04);
    assert.deepEqual(composed.bones.leftUpperArm, gestureFrame.bones.leftUpperArm);
    assert.deepEqual(composed.bones.rightUpperArm, gestureFrame.bones.rightUpperArm);
  });
});

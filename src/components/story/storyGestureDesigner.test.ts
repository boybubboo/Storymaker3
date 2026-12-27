import test from 'node:test';
import assert from 'node:assert/strict';
import type { CustomMotionPreset } from '../../types/maker';
import {
  STORY_GESTURE_CATEGORIES,
  STORY_GESTURE_PRESETS,
  bakeGestureDesignerToCustomPreset,
  createCustomGesturePreset,
  createDefaultGestureParams,
  evaluateGestureDesignerFrame,
  evaluateGestureSculptDelta,
  getEffectiveGestureDurationSec,
  getGesturePresetById,
  isBuiltInGestureId,
  resolveGestureTrimRange,
  type StoryGestureId,
} from './storyGestureDesigner';

test('Gesture Designer includes all 30 categorized presets across 4 categories', () => {
  assert.equal(STORY_GESTURE_CATEGORIES.length, 4);
  assert.equal(STORY_GESTURE_PRESETS.length, 30);

  const ids = new Set(STORY_GESTURE_PRESETS.map((p) => p.id));
  assert.equal(ids.size, STORY_GESTURE_PRESETS.length, 'Preset IDs must be unique');

  const requiredIds: StoryGestureId[] = [
    'arguing',
    'victoryFist',
    'clapping',
    'defeatFist',
    'threateningFist',
    'fearCoverEyes',
    'disgustCoverMouth',
    'yawnCoverMouth',
    'scratchHead',
    'strokeChin',
    'discoveryFinger',
    'chinOnPressedHands',
    'waftSmell',
    'laughCoverMouth',
    'stopPalm',
    'bellyFull',
    'thumbsUp',
    'thumbsDown',
    'pointAt',
    'shrugIDK',
    'armsCrossed',
    'ponderSupportElbow',
    'raiseHandHigh',
    'waveHelp',
    'shooAway',
    'twoFingerPoint',
  ];

  for (const id of requiredIds) {
    assert.ok(ids.has(id), `Expected gesture preset "${id}" to exist`);
  }
});

test('Every gesture evaluates finite bone angles and hand poses across 0..1', () => {
  const sampleTimes = [0, 0.25, 0.5, 0.75, 1];
  for (const preset of STORY_GESTURE_PRESETS) {
    const params = createDefaultGestureParams(preset.id);
    for (const u of sampleTimes) {
      const frame = evaluateGestureDesignerFrame({ params, u });
      assert.ok(Number.isFinite(frame.hipsOffsetY), `${preset.id}@${u} hipsOffsetY finite`);
      assert.ok(
        frame.handPoses.left && frame.handPoses.right,
        `${preset.id}@${u} hand poses present`
      );
      for (const [role, rot] of Object.entries(frame.bones)) {
        assert.ok(
          Number.isFinite(rot[0]) && Number.isFinite(rot[1]) && Number.isFinite(rot[2]),
          `${preset.id}@${u} bone ${role} finite`
        );
      }
    }
  }
});

test('Mirroring swaps left and right arm rotations and hand poses cleanly', () => {
  const params = createDefaultGestureParams('pointAt');
  const fBase = evaluateGestureDesignerFrame({ params, u: 0.5, mirror: false });
  const fMir = evaluateGestureDesignerFrame({ params, u: 0.5, mirror: true });

  const baseRightRx = fBase.bones.rightUpperArm?.[0] ?? 0;
  const mirLeftRx = fMir.bones.leftUpperArm?.[0] ?? 0;
  assert.ok(
    Math.abs(baseRightRx - mirLeftRx) < 1e-4,
    `Expected mirrored leftUpperArm.rx (${mirLeftRx}) to match base rightUpperArm.rx (${baseRightRx})`
  );

  assert.equal(
    fMir.handPoses.left?.indexBend,
    fBase.handPoses.right?.indexBend,
    'Mirrored left hand indexBend should match base right hand indexBend'
  );
  assert.equal(
    fMir.handPoses.right?.indexBend,
    fBase.handPoses.left?.indexBend,
    'Mirrored right hand indexBend should match base left hand indexBend'
  );
});

test('Sculpt keyframe interpolation blends smoothly across normalized time', () => {
  const keys = [
    { id: 'k1', time: 0.2, delta: { rightUpperArmRx: 20 } },
    { id: 'k2', time: 0.8, delta: { rightUpperArmRx: -20 } },
  ];
  const atStart = evaluateGestureSculptDelta(keys, 0.2);
  const atMid = evaluateGestureSculptDelta(keys, 0.5);
  const atEnd = evaluateGestureSculptDelta(keys, 0.8);

  assert.ok(Math.abs((atStart.rightUpperArmRx ?? 0) - 20) < 1e-4);
  assert.ok(Math.abs(atMid.rightUpperArmRx ?? 0) < 1e-4);
  assert.ok(Math.abs((atEnd.rightUpperArmRx ?? 0) - -20) < 1e-4);
});

test('Baking a gesture produces a valid CustomMotionPreset preserving bodyMask and hand poses', () => {
  const preset = getGesturePresetById('thumbsUp');
  const params = createDefaultGestureParams(preset.id);
  const baked = bakeGestureDesignerToCustomPreset({
    id: 'test_gesture_thumbs_up',
    name: 'Thumbs Up Test',
    params,
    loop: false,
    mirror: false,
    bodyMask: 'upperBody',
  });

  assert.equal(baked.id, 'test_gesture_thumbs_up');
  assert.equal(baked.category, 'social');
  assert.equal(baked.defaultBodyMask, 'upperBody');
  assert.ok(baked.keyframes.length >= 13);
  assert.ok(baked.duration > 0.5);
  assert.ok(
    baked.keyframes[Math.floor(baked.keyframes.length / 2)].handPoses?.right,
    'Baked gesture keyframes must include right hand pose'
  );
});

const SAMPLE_MIXAMO_CLIP: CustomMotionPreset = {
  id: 'mixamo_wave_clip',
  name: 'Mixamo Wave',
  slot: 'talk',
  category: 'social',
  duration: 6.4,
  loop: false,
  autoCloseLoop: false,
  easing: 'smooth',
  sourceType: 'mixamo',
  sourceFormat: 'fbx',
  updatedAt: '2026-01-01T00:00:00.000Z',
  keyframes: [
    {
      id: 'mk0',
      time: 0,
      bones: { rightUpperArm: [-20, 0, -10], head: [0, 0, 0] },
      hipsOffsetY: 0,
      handPoses: { right: { fingerBend: 0.1, thumbBend: 0.1, indexBend: 0.05 } },
    },
    {
      id: 'mk1',
      time: 0.5,
      bones: { rightUpperArm: [-100, 10, -20], head: [5, 12, 0] },
      hipsOffsetY: 0.04,
      handPoses: { right: { fingerBend: 0.05, thumbBend: 0.1, indexBend: 0.02 } },
    },
    {
      id: 'mk2',
      time: 1,
      bones: { rightUpperArm: [-20, 0, -10], head: [0, 0, 0] },
      hipsOffsetY: 0,
      handPoses: { right: { fingerBend: 0.2, thumbBend: 0.2, indexBend: 0.2 } },
    },
  ],
};

test('Uploaded Mixamo clip layers sculpt keyframes, intensity scaling, and hand overrides cleanly', () => {
  const baseParams = createDefaultGestureParams('arguing');
  const uploadedParams = {
    ...baseParams,
    uploadedMotion: SAMPLE_MIXAMO_CLIP,
    uploadedFileName: 'Natural_Wave.fbx',
    durationSec: 6.4,
    intensity: 1.0,
    handPosesEdited: false,
    customKeys: [
      { id: 'ck1', time: 0.5, delta: { rightUpperArmRx: -15, headRy: 8 } },
    ],
  };

  const frame = evaluateGestureDesignerFrame({ params: uploadedParams, u: 0.5 });
  // Base Mixamo rightUpperArm rx=-100 + sculpt delta -15 = -115
  assert.ok(
    Math.abs((frame.bones.rightUpperArm?.[0] ?? 0) - -115) < 1.0,
    `Expected Mixamo (-100) + sculpt (-15) = -115, got ${frame.bones.rightUpperArm?.[0]}`
  );
  // Base Mixamo head ry=12 + sculpt delta 8 = 20
  assert.ok(
    Math.abs((frame.bones.head?.[1] ?? 0) - 20) < 1.0,
    `Expected Mixamo head ry (12) + sculpt (8) = 20, got ${frame.bones.head?.[1]}`
  );
  // Unedited hand poses should preserve Mixamo clip's sampled right hand pose
  assert.ok(
    Math.abs((frame.handPoses.right?.indexBend ?? 1) - 0.02) < 0.05,
    'Unedited uploaded gesture should use Mixamo sampled hand poses'
  );

  // When user edits hand shape, handPosesEdited takes precedence
  const editedHandFrame = evaluateGestureDesignerFrame({
    params: {
      ...uploadedParams,
      handPosesEdited: true,
      handPoses: {
        ...uploadedParams.handPoses,
        right: { ...uploadedParams.handPoses!.right!, fingerBend: 0.92, indexBend: 0.92 },
      },
    },
    u: 0.5,
  });
  assert.ok(
    Math.abs((editedHandFrame.handPoses.right?.indexBend ?? 0) - 0.92) < 1e-4,
    'User-edited hand shape must override uploaded Mixamo hand pose'
  );

  // Baking preserves mixamo sourceType, extended duration (>5s), and high-density keyframes
  const baked = bakeGestureDesignerToCustomPreset({
    id: 'baked_mixamo_gesture',
    name: 'Arguing (Mixamo)',
    params: uploadedParams,
    loop: false,
    mirror: false,
    bodyMask: 'upperBody',
  });
  assert.equal(baked.sourceType, 'mixamo');
  assert.equal(baked.sourceFormat, 'fbx');
  assert.ok(Math.abs(baked.duration - 6.4) < 1e-4, 'Extended Mixamo duration should be preserved');
  assert.ok(baked.keyframes.length >= 25, 'Baked Mixamo gesture should preserve smooth keyframe density');
});

test('Custom-added gestures can be created, identified, and evaluated with uploaded Mixamo clips', () => {
  const custom = createCustomGesturePreset({
    label: 'Dismissive Flick',
    category: 'react',
    uploadedMotion: SAMPLE_MIXAMO_CLIP,
    uploadedFileName: 'Dismissive_Flick.fbx',
  });

  assert.equal(custom.isCustom, true);
  assert.equal(custom.category, 'react');
  assert.equal(isBuiltInGestureId(custom.id), false);
  assert.equal(isBuiltInGestureId('arguing'), true);

  const found = getGesturePresetById(custom.id, [custom]);
  assert.equal(found.id, custom.id);
  assert.equal(found.label, 'Dismissive Flick');

  const params = createDefaultGestureParams(custom.id, [custom]);
  assert.equal(params.uploadedFileName, 'Dismissive_Flick.fbx');
  assert.ok(Math.abs(params.durationSec - 6.4) < 0.06);

  const midFrame = evaluateGestureDesignerFrame({
    params,
    u: 0.5,
    customPresets: [custom],
  });
  assert.ok(
    Math.abs((midFrame.bones.rightUpperArm?.[0] ?? 0) - -100) < 1.0,
    'Custom gesture should evaluate its uploaded Mixamo motion'
  );
});

test('In/Out trim crops uploaded Mixamo clip duration and remaps baked keyframes accurately', () => {
  const baseParams = createDefaultGestureParams('arguing');
  const trimmedParams = {
    ...baseParams,
    uploadedMotion: SAMPLE_MIXAMO_CLIP,
    uploadedFileName: 'Natural_Wave.fbx',
    durationSec: 4.0,
    trimStart: 0.25,
    trimEnd: 0.75,
  };

  const range = resolveGestureTrimRange(trimmedParams);
  assert.equal(range.isTrimmed, true);
  assert.ok(Math.abs(range.start - 0.25) < 1e-4);
  assert.ok(Math.abs(range.end - 0.75) < 1e-4);
  assert.ok(Math.abs(range.span - 0.5) < 1e-4);

  const effDur = getEffectiveGestureDurationSec(trimmedParams);
  assert.ok(Math.abs(effDur - 2.0) < 1e-4, `Expected trimmed duration 2.0s, got ${effDur}`);

  const baked = bakeGestureDesignerToCustomPreset({
    id: 'baked_trimmed_mixamo',
    name: 'Trimmed Wave',
    params: trimmedParams,
    loop: false,
    mirror: false,
    bodyMask: 'upperBody',
  });
  assert.ok(Math.abs(baked.duration - 2.0) < 1e-4);
  // Output midpoint (tOut=0.5) maps to uSrc = 0.25 + 0.5 * 0.5 = 0.50 (peak rightUpperArm rx=-100)
  const midKey = baked.keyframes.find((k) => Math.abs(k.time - 0.5) < 0.002);
  assert.ok(midKey, 'Expected baked midpoint keyframe');
  assert.ok(
    Math.abs((midKey.bones.rightUpperArm?.[0] ?? 0) - -100) < 1.0,
    `Expected trimmed midpoint rx=-100, got ${midKey.bones.rightUpperArm?.[0]}`
  );
  // Output start (tOut=0) maps to uSrc=0.25 (halfway between -20 and -100 => ~-60), not -20!
  const startKey = baked.keyframes[0];
  assert.ok(
    (startKey.bones.rightUpperArm?.[0] ?? 0) < -45,
    `Expected trimmed start keyframe to skip lead-in (-20), got ${startKey.bones.rightUpperArm?.[0]}`
  );
});

test('Mixamo T-pose import (including colon track names) retargets arm movement cleanly for preview and baked playback', async () => {
  const THREE = await import('three');
  const { convertClipToMotionPreset } = await import('../../three/animation/mixamoMotionImporter');
  const {
    inspectModelSkeleton,
    createDefaultRigSettings,
    ProceduralRigController,
  } = await import('../../three/animation/proceduralRigAnimator');
  const { buildHeroModel } = await import('../../three/proceduralModels');

  const makeMixamoRig = () => {
    const root = new THREE.Group();
    const hips = new THREE.Bone(); hips.name = 'mixamorigHips'; hips.position.set(0, 1.0, 0); root.add(hips);
    const spine = new THREE.Bone(); spine.name = 'mixamorigSpine'; spine.position.set(0, 0.15, 0); hips.add(spine);
    const chest = new THREE.Bone(); chest.name = 'mixamorigSpine2'; chest.position.set(0, 0.25, 0); spine.add(chest);
    const neck = new THREE.Bone(); neck.name = 'mixamorigNeck'; neck.position.set(0, 0.2, 0); chest.add(neck);
    const head = new THREE.Bone(); head.name = 'mixamorigHead'; head.position.set(0, 0.12, 0); neck.add(head);
    const lSh = new THREE.Bone(); lSh.name = 'mixamorigLeftShoulder'; lSh.position.set(0.08, 0.14, 0); chest.add(lSh);
    const lArm = new THREE.Bone(); lArm.name = 'mixamorigLeftArm'; lArm.position.set(0.12, 0, 0); lSh.add(lArm);
    const lFore = new THREE.Bone(); lFore.name = 'mixamorigLeftForeArm'; lFore.position.set(0.28, 0, 0); lArm.add(lFore);
    const lHand = new THREE.Bone(); lHand.name = 'mixamorigLeftHand'; lHand.position.set(0.25, 0, 0); lFore.add(lHand);
    const rSh = new THREE.Bone(); rSh.name = 'mixamorigRightShoulder'; rSh.position.set(-0.08, 0.14, 0); chest.add(rSh);
    const rArm = new THREE.Bone(); rArm.name = 'mixamorigRightArm'; rArm.position.set(-0.12, 0, 0); rSh.add(rArm);
    const rFore = new THREE.Bone(); rFore.name = 'mixamorigRightForeArm'; rFore.position.set(-0.28, 0, 0); rArm.add(rFore);
    const rHand = new THREE.Bone(); rHand.name = 'mixamorigRightHand'; rHand.position.set(-0.25, 0, 0); rFore.add(rHand);
    const lLeg = new THREE.Bone(); lLeg.name = 'mixamorigLeftUpLeg'; lLeg.position.set(0.1, -0.05, 0); hips.add(lLeg);
    const lShin = new THREE.Bone(); lShin.name = 'mixamorigLeftLeg'; lShin.position.set(0, -0.45, 0); lLeg.add(lShin);
    const lFoot = new THREE.Bone(); lFoot.name = 'mixamorigLeftFoot'; lFoot.position.set(0, -0.45, 0); lShin.add(lFoot);
    const rLeg = new THREE.Bone(); rLeg.name = 'mixamorigRightUpLeg'; rLeg.position.set(-0.1, -0.05, 0); hips.add(rLeg);
    const rShin = new THREE.Bone(); rShin.name = 'mixamorigRightLeg'; rShin.position.set(0, -0.45, 0); rLeg.add(rShin);
    const rFoot = new THREE.Bone(); rFoot.name = 'mixamorigRightFoot'; rFoot.position.set(0, -0.45, 0); rShin.add(rFoot);
    root.updateMatrixWorld(true);
    return { root };
  };

  const src = makeMixamoRig();
  const qL0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, THREE.MathUtils.degToRad(-80), 'XYZ'));
  const qL1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-75), 0, THREE.MathUtils.degToRad(-20), 'XYZ'));
  const qR0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, THREE.MathUtils.degToRad(80), 'XYZ'));
  const qR1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-95), 0, THREE.MathUtils.degToRad(15), 'XYZ'));

  // Deliberately include colon-prefixed track names to verify track rebinding guard
  const clip = new THREE.AnimationClip('mixamo.com', 2.0, [
    new THREE.QuaternionKeyframeTrack('mixamorig:LeftArm.quaternion', [0, 1, 2], [...qL0.toArray(), ...qL1.toArray(), ...qL0.toArray()]),
    new THREE.QuaternionKeyframeTrack('mixamorig:RightArm.quaternion', [0, 1, 2], [...qR0.toArray(), ...qR1.toArray(), ...qR0.toArray()]),
  ]);

  const converted = convertClipToMotionPreset({
    source: {
      fileName: 'Wave.fbx',
      format: 'fbx',
      root: src.root,
      clips: [clip],
      diagnostics: [],
      skeletonInfo: inspectModelSkeleton(src.root),
      sourceArmAngleFromDownDeg: 90,
    },
    clipIndex: 0,
    name: 'Wave',
    slot: 'talk',
    universalLibrary: true,
    fitArmRestPose: true,
  });

  assert.equal(converted.warning, undefined);
  assert.equal(converted.preset.canonicalArmRestDeg, 0);
  assert.equal(converted.preset.armFrameVersion, 2);

  const gParams = {
    ...createDefaultGestureParams('arguing'),
    uploadedMotion: converted.preset,
    intensity: 1,
  };
  const f0 = evaluateGestureDesignerFrame({ params: gParams, u: 0 });
  const fMid = evaluateGestureDesignerFrame({ params: gParams, u: 0.5 });

  // Verify T-pose target rig lowers arms at rest and sweeps forward/up at midpoint
  const target = makeMixamoRig();
  const tSettings = createDefaultRigSettings(inspectModelSkeleton(target.root), false);
  const tCtrl = new ProceduralRigController(target.root, target.root, tSettings);
  const getHandPos = (ctrl: InstanceType<typeof ProceduralRigController>, root: InstanceType<typeof THREE.Group>, boneName: string) => {
    root.updateMatrixWorld(true);
    return root.getObjectByName(boneName)!.getWorldPosition(new THREE.Vector3());
  };

  tCtrl.applyPoseSnapshot(
    f0.bones,
    f0.hipsOffsetY,
    converted.preset.hipsHeightRef,
    converted.preset.canonicalArmRestDeg ?? 0,
    true,
    'talk',
    converted.preset.armFrameVersion ?? 2
  );
  const lStart = getHandPos(tCtrl, target.root, tSettings.boneMap.leftHand!);
  assert.ok(lStart.y < 1.2, `Expected arms lowered at rest on T-pose rig, got y=${lStart.y.toFixed(2)}`);

  tCtrl.applyPoseSnapshot(
    fMid.bones,
    fMid.hipsOffsetY,
    converted.preset.hipsHeightRef,
    converted.preset.canonicalArmRestDeg ?? 0,
    true,
    'talk',
    converted.preset.armFrameVersion ?? 2
  );
  const lMid = getHandPos(tCtrl, target.root, tSettings.boneMap.leftHand!);
  assert.ok(lStart.distanceTo(lMid) > 0.35, `Expected strong arm travel (>0.35m), got ${lStart.distanceTo(lMid).toFixed(2)}m`);
  assert.ok(lMid.z > 0.05, `Expected arm gesturing forward (+Z), got z=${lMid.z.toFixed(2)}`);

  // Verify baked preset carries canonical arm frame metadata and drives HeroRig identically
  const baked = bakeGestureDesignerToCustomPreset({
    id: 'baked_retarget_test',
    name: 'Wave Baked',
    params: gParams,
    loop: false,
    mirror: false,
    bodyMask: 'upperBody',
  });
  assert.equal(baked.canonicalArmRestDeg, 0);
  assert.equal(baked.armFrameVersion, 2);
  assert.equal(baked.hipsHeightRef, converted.preset.hipsHeightRef);

  const hero = buildHeroModel('Adventurer', {
    tunic: '#2D9CDB',
    cloak: '#27AE60',
    hair: '#4A3121',
    skin: '#F3C7A4',
  });
  hero.group.updateMatrixWorld(true);
  const hSettings = { ...createDefaultRigSettings(inspectModelSkeleton(hero.group), false), armRelaxAngle: 0 };
  const hCtrl = new ProceduralRigController(hero.group, hero.group, hSettings);
  hCtrl.applyCustomPresetAtTime(baked, 0);
  const heroStart = getHandPos(hCtrl, hero.group, hSettings.boneMap.leftHand!);
  hCtrl.applyCustomPresetAtTime(baked, 0.5);
  const heroMid = getHandPos(hCtrl, hero.group, hSettings.boneMap.leftHand!);
  assert.ok(heroStart.y < 0.9, `Expected HeroRig arms lowered at rest, got y=${heroStart.y.toFixed(2)}`);
  assert.ok(heroStart.distanceTo(heroMid) > 0.35, `Expected strong HeroRig arm movement, got ${heroStart.distanceTo(heroMid).toFixed(2)}m`);
  assert.ok(heroMid.z > 0.05, `Expected HeroRig arm forward (+Z), got z=${heroMid.z.toFixed(2)}`);

  // Verify intensity=0.5 scales uploaded rotations cleanly via quaternion slerp
  const halfFrame = evaluateGestureDesignerFrame({
    params: { ...gParams, intensity: 0.5 },
    u: 0.5,
  });
  assert.ok(
    Math.abs(halfFrame.bones.leftUpperArm?.[0] ?? 0) < Math.abs(fMid.bones.leftUpperArm?.[0] ?? 0) * 0.75,
    'Expected half intensity to smoothly reduce uploaded arm rotation'
  );
});

test('Mixamo import handles duplicate FBXLoader sub-bones, pipe/bracket tracks, and warns on static arms', async () => {
  const THREE = await import('three');
  const { convertClipToMotionPreset } = await import('../../three/animation/mixamoMotionImporter');
  const { inspectModelSkeleton } = await import('../../three/animation/proceduralRigAnimator');

  const root = new THREE.Group();
  const hips = new THREE.Bone(); hips.name = 'mixamorigHips'; hips.position.set(0, 1.0, 0); root.add(hips);
  const spine = new THREE.Bone(); spine.name = 'mixamorigSpine'; spine.position.set(0, 0.2, 0); hips.add(spine);
  const lArmPrimary = new THREE.Bone(); lArmPrimary.name = 'mixamorigLeftArm'; lArmPrimary.position.set(0.18, 0.2, 0); spine.add(lArmPrimary);
  // Simulate FBXLoader.buildSkeleton duplicating a shared bone across two skinned meshes
  const lArmSub = new THREE.Bone(); lArmSub.name = 'mixamorigLeftArm'; lArmPrimary.add(lArmSub);
  const lFore = new THREE.Bone(); lFore.name = 'mixamorigLeftForeArm'; lFore.position.set(0.28, 0, 0); lArmPrimary.add(lFore);
  const lHand = new THREE.Bone(); lHand.name = 'mixamorigLeftHand'; lHand.position.set(0.25, 0, 0); lFore.add(lHand);
  const rArmPrimary = new THREE.Bone(); rArmPrimary.name = 'mixamorigRightArm'; rArmPrimary.position.set(-0.18, 0.2, 0); spine.add(rArmPrimary);
  const rArmSub = new THREE.Bone(); rArmSub.name = 'mixamorigRightArm'; rArmPrimary.add(rArmSub);
  const rFore = new THREE.Bone(); rFore.name = 'mixamorigRightForeArm'; rFore.position.set(-0.28, 0, 0); rArmPrimary.add(rFore);
  const rHand = new THREE.Bone(); rHand.name = 'mixamorigRightHand'; rHand.position.set(-0.25, 0, 0); rFore.add(rHand);
  root.updateMatrixWorld(true);

  const qL0 = new THREE.Quaternion();
  const qL1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-75), 0, 0, 'XYZ'));
  const qR0 = new THREE.Quaternion();
  const qR1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-65), 0, 0, 'XYZ'));

  const movingClip = new THREE.AnimationClip('Armature|Wave', 1.6, [
    new THREE.QuaternionKeyframeTrack('Armature|mixamorig:LeftArm.quaternion', [0, 0.8, 1.6], [...qL0.toArray(), ...qL1.toArray(), ...qL0.toArray()]),
    new THREE.QuaternionKeyframeTrack('.bones[mixamorigRightArm].quaternion', [0, 0.8, 1.6], [...qR0.toArray(), ...qR1.toArray(), ...qR0.toArray()]),
  ]);

  const movingRes = convertClipToMotionPreset({
    source: {
      fileName: 'MultiMeshWave.fbx',
      format: 'fbx',
      root,
      clips: [movingClip],
      diagnostics: [],
      skeletonInfo: inspectModelSkeleton(root),
      sourceArmAngleFromDownDeg: 88,
    },
    clipIndex: 0,
    name: 'MultiMeshWave',
    slot: 'talk',
    universalLibrary: true,
    fitArmRestPose: true,
  });

  const leftAngles = movingRes.preset.keyframes.map((k) => k.bones.leftUpperArm?.[0] ?? 0);
  const rightAngles = movingRes.preset.keyframes.map((k) => k.bones.rightUpperArm?.[0] ?? 0);
  const leftSpan = Math.max(...leftAngles) - Math.min(...leftAngles);
  const rightSpan = Math.max(...rightAngles) - Math.min(...rightAngles);
  assert.ok(leftSpan > 40, `Expected left arm swing >40deg despite duplicate sub-bone & pipe track, got ${leftSpan.toFixed(1)}`);
  assert.ok(rightSpan > 40, `Expected right arm swing >40deg despite duplicate sub-bone & bracket track, got ${rightSpan.toFixed(1)}`);
  assert.equal(movingRes.warning, undefined);

  // Static arm clip should emit a clear diagnostic warning
  const staticClip = new THREE.AnimationClip('StaticPose', 1.0, [
    new THREE.QuaternionKeyframeTrack('mixamorigLeftArm.quaternion', [0, 1], [...qL0.toArray(), ...qL0.toArray()]),
  ]);
  const staticRes = convertClipToMotionPreset({
    source: {
      fileName: 'Static.fbx',
      format: 'fbx',
      root,
      clips: [staticClip],
      diagnostics: [],
      skeletonInfo: inspectModelSkeleton(root),
      sourceArmAngleFromDownDeg: 88,
    },
    clipIndex: 0,
    name: 'Static',
    slot: 'talk',
    universalLibrary: true,
    fitArmRestPose: true,
  });
  assert.ok(staticRes.warning && /did not rotate the arms/i.test(staticRes.warning), `Expected static arm warning, got ${staticRes.warning}`);
});


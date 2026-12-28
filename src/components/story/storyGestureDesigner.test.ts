import test from 'node:test';
import assert from 'node:assert/strict';
import type { CustomMotionPreset } from '../../types/maker';
import {
  STORY_GESTURE_CATEGORIES,
  STORY_GESTURE_CURVE_PRESETS,
  STORY_GESTURE_PRESETS,
  bakeGestureDesignerToCustomPreset,
  buildGestureCurvePreviewPoints,
  createCurveFeelFromPreset,
  createCustomGesturePreset,
  createDefaultGestureParams,
  evaluateGestureDesignerFrame,
  evaluateGestureEnvelope,
  evaluateGestureSculptDelta,
  getEffectiveGestureDurationSec,
  getGesturePresetById,
  isBuiltInGestureId,
  resolveGestureTrimRange,
  type StoryGestureId,
} from './storyGestureDesigner';

test('Gesture Designer includes all 49 categorized presets across 4 categories', () => {
  assert.equal(STORY_GESTURE_CATEGORIES.length, 4);
  assert.equal(STORY_GESTURE_PRESETS.length, 49);

  const ids = new Set(STORY_GESTURE_PRESETS.map((p) => p.id));
  assert.equal(ids.size, STORY_GESTURE_PRESETS.length, 'Preset IDs must be unique');

  const requiredIds: StoryGestureId[] = [
    // Original 30
    'arguing',
    'victoryFist',
    'clapping',
    'defeatFist',
    'threateningFist',
    'armsCrossed',
    'handOnHeart',
    'fearCoverEyes',
    'disgustCoverMouth',
    'yawnCoverMouth',
    'waftSmell',
    'laughCoverMouth',
    'bellyFull',
    'facepalm',
    'stopPalm',
    'thumbsUp',
    'thumbsDown',
    'pointAt',
    'twoFingerPoint',
    'raiseHandHigh',
    'waveHelp',
    'shooAway',
    'beckonCome',
    'salute',
    'scratchHead',
    'strokeChin',
    'discoveryFinger',
    'chinOnPressedHands',
    'ponderSupportElbow',
    'shrugIDK',
    // Newly added 19 presets
    'fearCoverEyesClosed',
    'shhhQuiet',
    'pinchNoseStink',
    'handsOnCheeks',
    'coverEars',
    'blowKiss',
    'cupEar',
    'hungryBellyRub',
    'fistsOnHips',
    'dustOffShoulders',
    'heartClutch',
    'fingerWag',
    'fistPoundPalm',
    'airQuotes',
    'chefsKiss',
    'thatsEnough',
    'calmDown',
    'taDaPresent',
    'timeOutT',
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

test('Motion curve presets and realism sliders drive anticipation dip, overshoot, wrist lag, and humanize L/R', () => {
  assert.equal(STORY_GESTURE_CURVE_PRESETS.length, 5);

  const snappy = createCurveFeelFromPreset('snappy', {
    anticipation: 0.85,
    snapOvershoot: 0.9,
    followThrough: 0.8,
    holdRatio: 0.5,
    humanize: true,
    headLead: true,
  });

  // Sample across 0..1 and check anticipation dip (<0), overshoot (>1), wrist lag, and L/R humanize delta
  let minArm = Infinity;
  let maxArm = -Infinity;
  let maxWristLagDiff = 0;
  let maxLRDiff = 0;
  let maxHeadLeadDiff = 0;

  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const ev = evaluateGestureEnvelope(u, snappy, true);
    minArm = Math.min(minArm, ev.armWeight);
    maxArm = Math.max(maxArm, ev.armWeight);
    maxWristLagDiff = Math.max(maxWristLagDiff, Math.abs(ev.armWeight - ev.wristWeight));
    maxLRDiff = Math.max(maxLRDiff, Math.abs(ev.leftArmWeight - ev.rightArmWeight));
    maxHeadLeadDiff = Math.max(maxHeadLeadDiff, Math.abs(ev.headWeight - ev.armWeight));
  }

  assert.ok(minArm < -0.05, `Expected anticipation dip < -0.05, got ${minArm.toFixed(3)}`);
  assert.ok(maxArm > 1.04, `Expected overshoot > 1.04, got ${maxArm.toFixed(3)}`);
  assert.ok(maxWristLagDiff > 0.1, `Expected wrist follow-through lag diff > 0.1, got ${maxWristLagDiff.toFixed(3)}`);
  assert.ok(maxLRDiff > 0.05, `Expected humanized L/R arm phase diff > 0.05, got ${maxLRDiff.toFixed(3)}`);
  assert.ok(maxHeadLeadDiff > 0.08, `Expected head-lead advance diff > 0.08, got ${maxHeadLeadDiff.toFixed(3)}`);

  // Nervous preset should produce non-zero tremor during hold
  const nervous = createCurveFeelFromPreset('nervous');
  let maxNervousTremor = 0;
  for (let u = 0.35; u <= 0.65; u += 0.03) {
    maxNervousTremor = Math.max(
      maxNervousTremor,
      Math.abs(evaluateGestureEnvelope(u, nervous, false).tremor)
    );
  }
  assert.ok(maxNervousTremor > 0.2, `Nervous curve should produce hold tremor, got ${maxNervousTremor}`);

  // SVG curve preview builds valid polyline points
  const svg = buildGestureCurvePreviewPoints(snappy, 180, 42, 24);
  assert.ok(svg.armPoints.split(' ').length === 25);
  assert.ok(svg.wristPoints.split(' ').length === 25);
});

test('Calibrated magnetic pin-IK tracks raised ears and protruding muzzle accurately in preview and bake', async () => {
  const { buildHeroModel } = await import('../../three/proceduralModels');
  const {
    inspectModelSkeleton,
    createDefaultRigSettings,
    ProceduralRigController,
  } = await import('../../three/animation/proceduralRigAnimator');
  const { captureGestureRigPinSnapshot } = await import('../../three/story/storyGesturePinSolver');
  const THREE = await import('three');

  const hero = buildHeroModel('Adventurer', {
    tunic: '#2D9CDB',
    cloak: '#27AE60',
    hair: '#4A3121',
    skin: '#F3C7A4',
  });
  hero.group.updateMatrixWorld(true);
  const rigSettings = {
    ...createDefaultRigSettings(inspectModelSkeleton(hero.group), false),
    armRelaxAngle: 0,
  };
  const rig = new ProceduralRigController(hero.group, hero.group, rigSettings);

  const { resolveHandPalmCenterWorld } = await import('../../three/story/storySmartSnap');

  // Baseline human pin snapshot (with lowered ear inside HeroModel's chibi arm reach) vs stylized horse-like snapshot (raised ears + forward snout/mouth)
  const snapHuman = captureGestureRigPinSnapshot({
    rig,
    group: hero.group,
    characterKey: 'human_test',
    anchorOffsets: {
      leftEar: [0, -0.14, 0],
      rightEar: [0, -0.14, 0],
    },
  });
  assert.ok(snapHuman, 'Expected valid human pin snapshot');

  const snapHorse = captureGestureRigPinSnapshot({
    rig,
    group: hero.group,
    characterKey: 'horse_test',
    anchorOffsets: {
      leftEar: [0, 0.08, 0],
      rightEar: [0, 0.08, 0],
      mouth: [0, -0.02, 0.24],
      nose: [0, 0.02, 0.26],
    },
  });
  assert.ok(snapHorse, 'Expected valid horse pin snapshot');
  assert.ok(
    snapHorse.muzzleProtrusionZ >= 0.2,
    `Expected muzzle protrusion Z >= 0.2m, got ${snapHorse.muzzleProtrusionZ}`
  );

  // 1) Cover Ears on horse should lift hands significantly higher than on human!
  const earParams = createDefaultGestureParams('coverEars');
  const fHumanEars = evaluateGestureDesignerFrame({
    params: earParams,
    u: 0.5,
    pinSnapshot: snapHuman,
  });
  const fHorseEars = evaluateGestureDesignerFrame({
    params: earParams,
    u: 0.5,
    pinSnapshot: snapHorse,
  });
  assert.equal(fHumanEars.usedPinSolver, true);
  assert.equal(fHorseEars.usedPinSolver, true);

  const measureRightHandPos = (bones: Record<string, [number, number, number]>) => {
    rig.applyPoseSnapshot(bones, 0, undefined, 0, false, 'idle', 2);
    hero.group.updateMatrixWorld(true);
    const out = new THREE.Vector3();
    resolveHandPalmCenterWorld(
      rig.getRoleBoneNode('rightHand')!,
      rig.getRoleBoneNode('rightLowerArm')!,
      out
    );
    return out;
  };

  const humanEarHand = measureRightHandPos(fHumanEars.bones);
  const horseEarHand = measureRightHandPos(fHorseEars.bones);
  assert.ok(
    (snapHorse.pins.rightEar?.posChar[1] ?? 0) > (snapHuman.pins.rightEar?.posChar[1] ?? 0) + 0.18,
    'Horse rightEar pin should be raised above human ear pin'
  );
  assert.ok(
    horseEarHand.y > humanEarHand.y + 0.08,
    `Expected horse coverEars palm higher than human (${horseEarHand.y.toFixed(3)} vs ${humanEarHand.y.toFixed(3)})`
  );

  // 2) Shhh! (mouth pin) on horse should reach further forward (+Z) onto the protruding muzzle!
  const shhhParams = createDefaultGestureParams('shhhQuiet');
  const fHumanShhh = evaluateGestureDesignerFrame({
    params: shhhParams,
    u: 0.5,
    pinSnapshot: snapHuman,
  });
  const fHorseShhh = evaluateGestureDesignerFrame({
    params: shhhParams,
    u: 0.5,
    pinSnapshot: snapHorse,
  });
  const humanMouthHand = measureRightHandPos(fHumanShhh.bones);
  const horseMouthHand = measureRightHandPos(fHorseShhh.bones);
  assert.ok(
    (snapHorse.pins.mouth?.posChar[2] ?? 0) > (snapHuman.pins.mouth?.posChar[2] ?? 0) + 0.2,
    'Horse mouth pin should protrude forward (+Z) ahead of human mouth pin'
  );
  assert.ok(
    horseMouthHand.z > humanMouthHand.z + 0.06,
    `Expected horse shhhQuiet hand further forward (+Z) than human (${horseMouthHand.z.toFixed(3)} vs ${humanMouthHand.z.toFixed(3)})`
  );

  // 3) Cover Eyes Tight preset should keep fingers pressed tightly together (negative splay)
  const closedEyes = createDefaultGestureParams('fearCoverEyesClosed');
  const peekEyes = createDefaultGestureParams('fearCoverEyes');
  assert.ok(
    (closedEyes.handPoses?.right?.splay ?? 0) < -0.15,
    'Cover Eyes Tight should press fingers together'
  );
  assert.ok(
    (peekEyes.handPoses?.right?.splay ?? 0) > 0.15,
    'Cover Eyes Peek Through should splay fingers apart'
  );

  // 4) Baking with pinSnapshot embeds the exact horse-pin angles into timeline keyframes
  const bakedHorse = bakeGestureDesignerToCustomPreset({
    id: 'horse_shhh_baked',
    name: 'Horse Shhh',
    params: shhhParams,
    loop: false,
    mirror: false,
    bodyMask: 'upperBody',
    pinSnapshot: snapHorse,
  });
  const midKf = bakedHorse.keyframes.find((k) => Math.abs(k.time - 0.5) < 0.002);
  assert.ok(midKf, 'Expected midpoint keyframe in baked horse gesture');
  assert.ok(
    Math.abs((midKf.bones.rightUpperArm?.[0] ?? 0) - (fHorseShhh.bones.rightUpperArm?.[0] ?? 0)) < 0.5,
    'Baked keyframe should match live pin-IK evaluation'
  );
});

test('Live 3D Pin Contact Overlay data tracks head rotation, muzzle-clearance arc flare, and mirroring', async () => {
  const { buildHeroModel } = await import('../../three/proceduralModels');
  const {
    inspectModelSkeleton,
    createDefaultRigSettings,
    ProceduralRigController,
  } = await import('../../three/animation/proceduralRigAnimator');
  const {
    GESTURE_PIN_ARC_SAMPLES,
    captureGestureRigPinSnapshot,
    computeGesturePinOverlayData,
  } = await import('../../three/story/storyGesturePinSolver');

  const hero = buildHeroModel('Adventurer', {
    tunic: '#2D9CDB',
    cloak: '#27AE60',
    hair: '#4A3121',
    skin: '#F3C7A4',
  });
  hero.group.updateMatrixWorld(true);
  const rigSettings = {
    ...createDefaultRigSettings(inspectModelSkeleton(hero.group), false),
    armRelaxAngle: 0,
  };
  const rig = new ProceduralRigController(hero.group, hero.group, rigSettings);

  const snapHuman = captureGestureRigPinSnapshot({
    rig,
    group: hero.group,
    characterKey: 'overlay_human',
  });
  const snapHorse = captureGestureRigPinSnapshot({
    rig,
    group: hero.group,
    characterKey: 'overlay_horse',
    anchorOffsets: {
      mouth: [0, -0.02, 0.24],
      nose: [0, 0.02, 0.26],
    },
  });
  assert.ok(snapHuman && snapHorse);

  const shhhSpec = getGesturePresetById('shhhQuiet').pinTargets?.right;
  assert.ok(shhhSpec, 'Expected shhhQuiet to define right pinTarget');

  const humanArc = new Float32Array(GESTURE_PIN_ARC_SAMPLES * 3);
  const horseArc = new Float32Array(GESTURE_PIN_ARC_SAMPLES * 3);
  const mirrorArc = new Float32Array(GESTURE_PIN_ARC_SAMPLES * 3);

  const resHuman = computeGesturePinOverlayData({
    snapshot: snapHuman,
    side: 'right',
    spec: shhhSpec,
    contactWeight: 0.5,
    u: 0.25,
    amp: 1,
    mirror: false,
    bodyBones: { head: [0, 0, 0] },
    outArcPositions: humanArc,
  });
  const resHorse = computeGesturePinOverlayData({
    snapshot: snapHorse,
    side: 'right',
    spec: shhhSpec,
    contactWeight: 0.5,
    u: 0.25,
    amp: 1,
    mirror: false,
    bodyBones: { head: [0, 0, 0] },
    outArcPositions: horseArc,
  });
  assert.ok(resHuman && resHorse);

  for (let i = 0; i < GESTURE_PIN_ARC_SAMPLES * 3; i++) {
    assert.ok(Number.isFinite(humanArc[i]), `humanArc[${i}] must be finite`);
    assert.ok(Number.isFinite(horseArc[i]), `horseArc[${i}] must be finite`);
  }

  assert.equal(resHuman.hasMuzzleClearance, false, 'Human rig should not trigger protruding muzzle clearance flag');
  assert.equal(resHorse.hasMuzzleClearance, true, 'Horse snout offset should activate muzzle clearance arc flag');

  const midIdx = Math.floor(GESTURE_PIN_ARC_SAMPLES / 2) * 3;
  assert.ok(
    horseArc[midIdx + 2] > humanArc[midIdx + 2] + 0.15,
    `Expected horse mid-arc Z (${horseArc[midIdx + 2].toFixed(3)}) to flare further forward than human (${humanArc[midIdx + 2].toFixed(3)})`
  );

  // Turning head right (-35 deg yaw) should shift the mouth pin laterally along X
  const resHeadTurn = computeGesturePinOverlayData({
    snapshot: snapHorse,
    side: 'right',
    spec: shhhSpec,
    contactWeight: 1,
    u: 0.5,
    amp: 1,
    mirror: false,
    bodyBones: { head: [0, -35, 0] },
  });
  assert.ok(resHeadTurn);
  assert.ok(
    Math.abs(resHeadTurn.pinPosChar[0] - resHorse.pinPosChar[0]) > 0.05,
    'Overlay pin position must track live head yaw rotation'
  );

  // Mirroring should invert X cleanly on pin, contact, normal, travel bead, and arc
  const resMirrored = computeGesturePinOverlayData({
    snapshot: snapHorse,
    side: 'right',
    spec: shhhSpec,
    contactWeight: 0.5,
    u: 0.25,
    amp: 1,
    mirror: true,
    bodyBones: { head: [0, 0, 0] },
    outArcPositions: mirrorArc,
  });
  assert.ok(resMirrored);
  assert.ok(Math.abs(resMirrored.contactPosChar[0] + resHorse.contactPosChar[0]) < 1e-4);
  assert.ok(Math.abs(resMirrored.travelBeadChar[0] + resHorse.travelBeadChar[0]) < 1e-4);
  assert.ok(Math.abs(mirrorArc[midIdx] + horseArc[midIdx]) < 1e-4);
});

test('T-pose GLB rig with clavicles and horse face pin offsets lands face contact gestures within 1.5cm of live moving pins', async () => {
  const THREE = await import('three');
  const {
    inspectModelSkeleton,
    createDefaultRigSettings,
    ProceduralRigController,
  } = await import('../../three/animation/proceduralRigAnimator');
  const {
    captureGestureRigPinSnapshot,
    computeGesturePinOverlayData,
  } = await import('../../three/story/storyGesturePinSolver');
  const { resolveHandPalmCenterWorld } = await import('../../three/story/storySmartSnap');
  const { resolveGestureCurveFeel } = await import('./storyGestureDesigner');

  const root = new THREE.Group();
  const hips = new THREE.Bone(); hips.name = 'mixamorigHips'; hips.position.set(0, 0.95, 0); root.add(hips);
  const spine = new THREE.Bone(); spine.name = 'mixamorigSpine'; spine.position.set(0, 0.14, 0); hips.add(spine);
  const chest = new THREE.Bone(); chest.name = 'mixamorigSpine2'; chest.position.set(0, 0.22, 0); spine.add(chest);
  const neck = new THREE.Bone(); neck.name = 'mixamorigNeck'; neck.position.set(0, 0.18, 0); chest.add(neck);
  const head = new THREE.Bone(); head.name = 'mixamorigHead'; head.position.set(0, 0.10, 0); neck.add(head);
  const headTop = new THREE.Bone(); headTop.name = 'mixamorigHeadTop_End'; headTop.position.set(0, 0.22, 0); head.add(headTop);
  const lSh = new THREE.Bone(); lSh.name = 'mixamorigLeftShoulder'; lSh.position.set(0.06, 0.14, 0); chest.add(lSh);
  const lArm = new THREE.Bone(); lArm.name = 'mixamorigLeftArm'; lArm.position.set(0.11, 0, 0); lSh.add(lArm);
  const lFore = new THREE.Bone(); lFore.name = 'mixamorigLeftForeArm'; lFore.position.set(0.28, 0, 0); lArm.add(lFore);
  const lHand = new THREE.Bone(); lHand.name = 'mixamorigLeftHand'; lHand.position.set(0.25, 0, 0); lFore.add(lHand);
  const lMid = new THREE.Bone(); lMid.name = 'mixamorigLeftHandMiddle1'; lMid.position.set(0.08, 0, 0); lHand.add(lMid);
  const rSh = new THREE.Bone(); rSh.name = 'mixamorigRightShoulder'; rSh.position.set(-0.06, 0.14, 0); chest.add(rSh);
  const rArm = new THREE.Bone(); rArm.name = 'mixamorigRightArm'; rArm.position.set(-0.11, 0, 0); rSh.add(rArm);
  const rFore = new THREE.Bone(); rFore.name = 'mixamorigRightForeArm'; rFore.position.set(-0.28, 0, 0); rArm.add(rFore);
  const rHand = new THREE.Bone(); rHand.name = 'mixamorigRightHand'; rHand.position.set(-0.25, 0, 0); rFore.add(rHand);
  const rMid = new THREE.Bone(); rMid.name = 'mixamorigRightHandMiddle1'; rMid.position.set(-0.08, 0, 0); rHand.add(rMid);
  root.updateMatrixWorld(true);

  const rig = new ProceduralRigController(
    root,
    root,
    createDefaultRigSettings(inspectModelSkeleton(root), false)
  );
  const horseOffsets = {
    leftEar: [0, 0.16, 0] as [number, number, number],
    rightEar: [0, 0.16, 0] as [number, number, number],
    mouth: [0, -0.02, 0.14] as [number, number, number],
    nose: [0, 0.02, 0.16] as [number, number, number],
  };
  const snap = captureGestureRigPinSnapshot({
    rig,
    group: root,
    characterKey: 'horse_tpose_exact',
    anchorOffsets: horseOffsets,
  });
  assert.ok(snap, 'Expected valid T-pose pin snapshot');

  // Attach rigid markers on head bone at calibrated rest pins to verify true 3D mesh pin tracking
  rig.applyPoseSnapshot({}, 0, undefined, 0, false, 'idle', 2);
  root.updateMatrixWorld(true);
  const headMarkers: Record<string, InstanceType<typeof THREE.Object3D>> = {};
  for (const [id, pin] of Object.entries(snap.pins)) {
    if (!pin || (pin.group !== 'face' && pin.group !== 'head')) continue;
    const m = new THREE.Object3D();
    m.position.copy(head.worldToLocal(new THREE.Vector3(...pin.posChar)));
    head.add(m);
    headMarkers[id] = m;
  }

  const faceGestures: StoryGestureId[] = [
    'fearCoverEyes',
    'fearCoverEyesClosed',
    'handsOnCheeks',
    'coverEars',
    'disgustCoverMouth',
    'yawnCoverMouth',
    'laughCoverMouth',
    'shhhQuiet',
    'facepalm',
    'salute',
    'blowKiss',
    'chefsKiss',
    'scratchHead',
    'strokeChin',
    'chinOnPressedHands',
    'ponderSupportElbow',
    'cupEar',
  ];

  for (const gid of faceGestures) {
    const preset = getGesturePresetById(gid);
    const params = createDefaultGestureParams(gid);
    const u = gid === 'blowKiss' || gid === 'chefsKiss' ? 0.34 : 0.5;
    const frame = evaluateGestureDesignerFrame({ params, u, pinSnapshot: snap });
    const feel = resolveGestureCurveFeel(params, preset);
    const env = evaluateGestureEnvelope(u, feel, Boolean(preset.hasTwoHands));
    rig.applyPoseSnapshot(frame.bones, frame.hipsOffsetY, undefined, 0, false, 'idle', 2);
    root.updateMatrixWorld(true);

    for (const side of ['right', 'left'] as const) {
      const spec = preset.pinTargets?.[side];
      if (!spec) continue;
      const handNode = rig.getRoleBoneNode(side === 'left' ? 'leftHand' : 'rightHand')!;
      const lowerNode = rig.getRoleBoneNode(side === 'left' ? 'leftLowerArm' : 'rightLowerArm')!;
      const palmW = new THREE.Vector3();
      assert.ok(resolveHandPalmCenterWorld(handNode, lowerNode, palmW) > 0);

      const ov = computeGesturePinOverlayData({
        snapshot: snap,
        side,
        spec,
        contactWeight: side === 'left' ? env.leftContactWeight : env.rightContactWeight,
        u,
        amp: 1,
        mirror: false,
        bodyBones: frame.bones,
        hipsOffsetY: frame.hipsOffsetY,
      });
      assert.ok(ov);

      const liveMarker = headMarkers[spec.anchorId];
      if (liveMarker) {
        const meshPinW = liveMarker.getWorldPosition(new THREE.Vector3());
        const trackErr = new THREE.Vector3(...ov.pinPosChar).distanceTo(meshPinW);
        assert.ok(
          trackErr < 0.002,
          `${gid}/${side} pinTrackErr=${(trackErr * 100).toFixed(2)}cm must be < 0.2cm`
        );
      }

      const contactTarget = new THREE.Vector3(...ov.contactPosChar);
      const palmErr = palmW.distanceTo(contactTarget);
      assert.ok(
        palmErr < 0.015,
        `${gid}/${side} (${spec.anchorId}) palm-to-pin error=${(palmErr * 100).toFixed(2)}cm must be < 1.5cm`
      );
    }
  }
});

test('All procedural gestures prevent elbow hyperextension, extreme wrist twists, boundary snaps, and inverted wrist signs', () => {
  for (const gp of STORY_GESTURE_PRESETS) {
    const params = createDefaultGestureParams(gp.id);
    for (let i = 0; i <= 50; i++) {
      const f = evaluateGestureDesignerFrame({ params, u: i / 50, mirror: false });
      assert.ok((f.bones.leftLowerArm?.[0] ?? 0) <= 0.01, `${gp.id} left elbow hyperextended at u=${i / 50}`);
      assert.ok((f.bones.rightLowerArm?.[0] ?? 0) <= 0.01, `${gp.id} right elbow hyperextended at u=${i / 50}`);
      for (const hk of ['leftHand', 'rightHand'] as const) {
        const h = f.bones[hk];
        if (!h) continue;
        assert.ok(Math.abs(h[0]) <= 76 && Math.abs(h[1]) <= 116 && Math.abs(h[2]) <= 46, `${gp.id} ${hk} extreme: ${JSON.stringify(h)}`);
      }
    }
    const f0 = evaluateGestureDesignerFrame({ params, u: 0, mirror: false });
    const f1 = evaluateGestureDesignerFrame({ params, u: 1, mirror: false });
    for (const k of Object.keys(f0.bones)) {
      const a = f0.bones[k] ?? [0, 0, 0];
      const b = f1.bones[k] ?? [0, 0, 0];
      assert.ok(
        Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5 && Math.abs(a[2] - b[2]) < 0.5,
        `${gp.id} boundary seam on ${k}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`
      );
    }
  }

  // Verify rig wrist sign convention: left = [-bend, +rot, +tilt], right = [-bend, -rot, -tilt]
  const wristParams = {
    ...createDefaultGestureParams('pointAt'),
    handPosesEdited: true,
    handPoses: {
      left: {
        wristBendDeg: 20,
        wristRotateDeg: 15,
        wristTiltDeg: 10,
        fingerBend: 0.2,
        thumbBend: 0.2,
        indexBend: 0.2,
        middleBend: 0.2,
        ringBend: 0.2,
        pinkyBend: 0.2,
      },
      right: {
        wristBendDeg: 20,
        wristRotateDeg: 15,
        wristTiltDeg: 10,
        fingerBend: 0.2,
        thumbBend: 0.2,
        indexBend: 0.2,
        middleBend: 0.2,
        ringBend: 0.2,
        pinkyBend: 0.2,
      },
    },
  };
  const baseZero = evaluateGestureDesignerFrame({
    params: {
      ...wristParams,
      handPoses: {
        left: { ...wristParams.handPoses.left, wristBendDeg: 0, wristRotateDeg: 0, wristTiltDeg: 0 },
        right: { ...wristParams.handPoses.right, wristBendDeg: 0, wristRotateDeg: 0, wristTiltDeg: 0 },
      },
    },
    u: 0.5,
  });
  const withWrist = evaluateGestureDesignerFrame({ params: wristParams, u: 0.5 });
  const dlx = (withWrist.bones.leftHand?.[0] ?? 0) - (baseZero.bones.leftHand?.[0] ?? 0);
  const dly = (withWrist.bones.leftHand?.[1] ?? 0) - (baseZero.bones.leftHand?.[1] ?? 0);
  const dlz = (withWrist.bones.leftHand?.[2] ?? 0) - (baseZero.bones.leftHand?.[2] ?? 0);
  const drx = (withWrist.bones.rightHand?.[0] ?? 0) - (baseZero.bones.rightHand?.[0] ?? 0);
  const dry = (withWrist.bones.rightHand?.[1] ?? 0) - (baseZero.bones.rightHand?.[1] ?? 0);
  const drz = (withWrist.bones.rightHand?.[2] ?? 0) - (baseZero.bones.rightHand?.[2] ?? 0);
  assert.ok(dlx < -15 && dly > 10 && dlz > 5, `leftHand wrist delta wrong sign: [${dlx}, ${dly}, ${dlz}]`);
  assert.ok(drx < -15 && dry < -10 && drz < -5, `rightHand wrist delta wrong sign: [${drx}, ${dry}, ${drz}]`);
});

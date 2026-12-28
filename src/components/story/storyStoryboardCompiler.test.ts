import assert from 'node:assert/strict';
import test from 'node:test';
import type { StorySceneState, StoryStoryboardShot } from '../../types/maker';
import {
  evaluateItemTransformAtTime,
  resolveBaseClipInsertWindow,
  stepTimelineFrame,
} from './storyHelpers';
import {
  bakeSingleStoryboardShotToScene,
  compileStoryboardStateMachine,
} from './storyStoryboardCompiler';
import {
  buildHeuristicStoryboard,
  compileStoryboardToScene,
  parseTurnDeltaDeg,
  splitScriptIntoSequentialBeats,
} from './storyStoryboarder';
import * as THREE from 'three';
import {
  createDefaultPinPathPlan,
  DEFAULT_CHARACTER_PIN_METRICS,
  synthesizePinPathAnimation,
  type TargetPropBounds,
} from './storyPinPathPlanner';
import { resolveSharedPropAnchor } from './storyPropAnchor';
import {
  applyPathWalkFootLock,
  applyStepOverStanceFootLock,
  chooseStepOverLeadSide,
  classifyStepOverStrategy,
  evaluatePathWalkFootLockTargets,
  evaluateStepOverFootTargets,
  evaluateWalkFootLockTargets,
  FULL_BODY_LIMB_CHAINS,
  measureWorldLimbChainLength,
} from '../../three/story/storyFullBodyIK';
import { buildNativeStoryAnimationLibrary } from '../../data/motionLibrary';
import {
  computeMotionChainYawCarryDeg,
  countLimbPinKeyframes,
  evaluateLimbPinsAtTime,
  evaluateLayeredCharacterMotionAndFace,
  evaluateLayeredItemTransform,
  resolveMotionSampleNorm,
  sampleMiniKeyOverlay,
} from './storyLayerCurveHelpers';
import { computeAutoTravelOffsetAtTime, computeFootLockedStepMetrics } from './storyWalkGait';

function makeTestScene(): { scene: StorySceneState; logBounds: TargetPropBounds } {
  // Nigel starts ~3m (10ft) behind the log, which is in front-right at [1.5, 0, 1.5]
  const logBounds: TargetPropBounds = {
    min: [0.3, 0, 1.15],
    max: [2.7, 0.48, 1.85],
    center: [1.5, 0.24, 1.5],
    size: [2.4, 0.48, 0.7],
  };

  const scene: StorySceneState = {
    version: 1,
    duration: 12,
    activeCameraId: 'cam_main',
    cameras: [
      {
        id: 'cam_main',
        name: 'Main Camera',
        position: [4, 2.5, 5],
        target: [0, 1, 0],
        fov: 45,
      },
    ],
    cameraCues: [],
    lights: [],
    items: [
      {
        id: 'char_nigel',
        name: 'Nigel',
        kind: 'character',
        visible: true,
        position: [0.5, 0, -1.6],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        animSlot: 'idle',
        animSpeed: 1,
        keyframes: [],
        motionChain: [],
      },
      {
        id: 'prop_log',
        name: 'Fallen Log',
        kind: 'object',
        visible: true,
        position: [1.5, 0, 1.5],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        animSlot: 'idle',
        animSpeed: 1,
        keyframes: [],
      },
    ],
  } as unknown as StorySceneState;

  return { scene, logBounds };
}

test('compiles sit -> stay seated -> stand up & walk behind -> crouch -> walk back & sit with zero sliding and obstacle detours', () => {
  const { scene, logBounds } = makeTestScene();

  const shots: StoryStoryboardShot[] = [
    {
      id: 's1',
      title: 'Shot 1 · Sit on log',
      beatSummary: 'Nigel walks to the fallen log and sits down on it.',
      durationSec: 4.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'onTop',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_sit',
      motionSpeed: 1.0,
      expressionId: 'neutral',
      cameraFraming: 'medium',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
    {
      id: 's2',
      title: 'Shot 2 · Seated idle',
      beatSummary: 'He stays seated on the log looking around calmly.',
      durationSec: 3.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'onTop',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_sit',
      motionSpeed: 1.0,
      expressionId: 'confused',
      cameraFraming: 'medium',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
    {
      id: 's3',
      title: 'Shot 3 · Get up and walk behind log',
      beatSummary: 'Nigel gets up and walks around to the back of the log.',
      durationSec: 4.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'behind',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_walk',
      motionSpeed: 1.0,
      expressionId: 'neutral',
      cameraFraming: 'wide',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
    {
      id: 's4',
      title: 'Shot 4 · Crouch behind log',
      beatSummary: 'He crouches down behind the log to inspect it closely.',
      durationSec: 3.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'behind',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_idle',
      motionSpeed: 1.0,
      expressionId: 'confused',
      cameraFraming: 'closeup',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
    {
      id: 's5',
      title: 'Shot 5 · Walk back and sit down',
      beatSummary: 'He gets back up, walks back to the front of the log, and sits down.',
      durationSec: 4.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'onTop',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_sit',
      motionSpeed: 1.0,
      expressionId: 'happy',
      cameraFraming: 'medium',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
  ];

  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  assert.ok(nigel, 'Nigel should exist');
  assert.equal(nextScene.duration, 18);

  const chain = nigel.motionChain ?? [];
  assert.ok(chain.length >= 5, 'Should emit explicit transition steps (sit, sit, stand-off, walk, crouch/idle, walk, sit)');

  // Shot 1 Starting-Stage Rule: Nigel begins ALREADY seated on the log at t=0 (no floating or walk-in!)
  const s1Start = evaluateItemTransformAtTime(nigel, 0);
  assert.ok(s1Start.position[1] > 0.3, `Shot 1 must start already seated on log at t=0, got y=${s1Start.position[1]}`);
  assert.ok(
    Math.hypot(s1Start.position[0] - logBounds.center[0], s1Start.position[2] - logBounds.center[2]) < 0.25,
    'Shot 1 must start already centered on the log at t=0'
  );

  // All locomotion steps must have autoTravel: false so spline keyframes control XZ without sliding
  for (const step of chain) {
    if (step.slot === 'walk' || step.slot === 'run') {
      assert.equal(step.autoTravel, false, `Locomotion step ${step.id} must have autoTravel: false`);
    }
  }

  // Shot 2 (t = 4s..7s => norm 4/18..7/18) is seated idle: position must be locked on top of the log with zero sliding!
  const s2Start = evaluateItemTransformAtTime(nigel, 4.2 / 18);
  const s2Mid = evaluateItemTransformAtTime(nigel, 5.5 / 18);
  const s2End = evaluateItemTransformAtTime(nigel, 6.8 / 18);
  assert.ok(s2Mid.position[1] > 0.3, `Expected seated Y on top of log (> 0.3), got ${s2Mid.position[1]}`);
  assert.ok(
    Math.hypot(s2End.position[0] - s2Start.position[0], s2End.position[2] - s2Start.position[2]) < 0.01,
    'Character must NOT slide while seated in Shot 2'
  );

  // Shot 3 (t = 7s..11s): must include a step-off idle transition AND a walk step to behind the log
  const s3StartPos = evaluateItemTransformAtTime(nigel, 7.05 / 18).position;
  const s3EndPos = evaluateItemTransformAtTime(nigel, 10.95 / 18).position;
  assert.ok(s3StartPos[1] > 0.3, 'Starts Shot 3 seated on log');
  assert.ok(s3EndPos[1] < 0.05, `Ends Shot 3 standing on ground behind log, got y=${s3EndPos[1]}`);
  assert.ok(s3EndPos[2] < logBounds.min[2], `Ends Shot 3 behind the log (z < ${logBounds.min[2]}), got z=${s3EndPos[2]}`);

  // Shot 4 (t = 11s..14s): emits crouch puppetPose keyframe
  const hasCrouchPose = (nigel.keyframes ?? []).some(
    (k) => k.kind === 'pose' && (k.puppetPose?.hips?.offsetY ?? 0) < -0.15
  );
  assert.ok(hasCrouchPose, 'Shot 4 should emit a crouch puppet pose keyframe');

  // Shot 5 (t = 14s..18s): returns to sit on top of the log at exact seat contact
  const s5End = evaluateItemTransformAtTime(nigel, 17.9 / 18);
  assert.ok(s5End.position[1] > 0.3, `Expected final seated Y on log (> 0.3), got ${s5End.position[1]}`);
  assert.ok(
    Math.hypot(s5End.position[0] - logBounds.center[0], s5End.position[2] - logBounds.center[2]) < 0.25,
    'Final seated position must be centered on the log'
  );

  // Stage-space cameras: steady tripod (followItemId: null) and deduplicated when framing/side match
  const sbCams = nextScene.cameras.filter((c) => c.id.startsWith('cam_sb_'));
  assert.equal(sbCams.length, 3, 'Should deduplicate identical (medium/threeQuarter) cameras into 3 unique stage cameras');
  for (const c of sbCams) {
    assert.equal(c.followItemId, null, 'Stage cameras should not spin with body-yaw follow');
    assert.equal(c.lookAtItemId, 'char_nigel', 'Stage cameras should stay focused on Nigel');
  }
});

test('supports backward walk, custom walkGait + step-over boost, Stand-Sit blend, and per-shot micro-keys', () => {
  const { scene, logBounds } = makeTestScene();
  const shots: StoryStoryboardShot[] = [
    {
      id: 's_micro',
      title: 'Shot 1 · Back up with over-shoulder glance',
      beatSummary: 'Nigel walks backward toward the log while glancing over his right shoulder.',
      durationSec: 4.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'front',
      propOffset: [0, 0, 0],
      motionPresetId: 'mot_walk',
      walkDirection: 'backward',
      walkGait: { stepLength: 0.85, bob: 0.6, posture: -0.4, kneeLift: 1.2 },
      stepOverLeft: 0.5,
      stepOverRight: 0,
      autoSyncWalkPace: true,
      sitBlendStart: 0,
      sitBlendEnd: 0.6,
      shotKeys: [
        { id: 'k1', t: 0.25, headTurnLRDeg: 45, sitBlend: 0 },
        { id: 'k2', t: 0.85, headTurnLRDeg: 0, sitBlend: 0.6 },
      ],
      motionSpeed: 1.0,
      expressionId: 'neutral',
      cameraFraming: 'medium',
      cameraSide: 'threeQuarter',
      cameraFollow: false,
    },
  ];

  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const walkStep = (nigel.motionChain ?? []).find((s) => s.slot === 'walk');
  assert.ok(walkStep, 'Should emit walk step');
  assert.equal(walkStep.autoTravel, false);
  assert.ok((walkStep.walkGait?.kneeLift ?? 0) > 1.4, 'Step-over lift should boost kneeLift');
  assert.equal(walkStep.walkGait?.posture, -0.4, 'Custom slump posture should be preserved');

  const headLayer = (nigel.animationLayers ?? []).find((l) => l.id === 'layer_head_puppet');
  assert.ok(headLayer && headLayer.keyframes.length >= 2, 'Per-shot micro-keys should emit head keyframes');
  assert.equal(headLayer.keyframes[0].faceHeadPose?.turnLRDeg, 45);
});

test('compiles multi-capsule wide shot (walk forward -> walk backward + glance -> sit) and non-destructive single-shot bake', () => {
  const { scene, logBounds } = makeTestScene();
  const shots: StoryStoryboardShot[] = [
    {
      id: 'shot_wide',
      title: 'Shot 1 · Wide Continuous',
      beatSummary: 'Walks to log, backs up looking over shoulder, sits down',
      durationSec: 6.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'front',
      motionPresetId: 'mot_walk',
      motionSpeed: 1.0,
      expressionId: 'neutral',
      cameraId: 'cam_main',
      cameraMode: 'autoFollow',
      cameraFraming: 'wide',
      cameraSide: 'threeQuarter',
      cameraFollow: true,
      actions: [
        {
          id: 'cap_1',
          motionPresetId: 'mot_walk',
          durationSec: 2.5,
          speed: 1.0,
          walkDirection: 'forward',
          autoSyncWalkPace: true,
        },
        {
          id: 'cap_2',
          motionPresetId: 'mot_walk',
          durationSec: 1.5,
          speed: 0.85,
          walkDirection: 'backward',
          headTurnLRDeg: 42,
          autoSyncWalkPace: true,
        },
        {
          id: 'cap_3',
          motionPresetId: 'mot_sit',
          durationSec: 2.0,
          speed: 1.0,
          sitBlendStart: 0,
          sitBlendEnd: 1,
        },
      ],
    },
    {
      id: 'shot_2',
      title: 'Shot 2 · Hold',
      beatSummary: 'Stays seated',
      durationSec: 2.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'onTop',
      motionPresetId: 'mot_sit',
      motionSpeed: 1.0,
      expressionId: 'happy',
      cameraFraming: 'closeup',
      cameraSide: 'front',
      cameraFollow: false,
    },
  ];

  const { nextScene, shotStartNorm, shotEndNorm } = bakeSingleStoryboardShotToScene(
    'shot_wide',
    shots,
    scene,
    {
      measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
      sampleGroundY: () => 0,
    }
  );

  assert.equal(shotStartNorm, 0);
  assert.equal(shotEndNorm, 0.75);
  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const chain = nigel.motionChain ?? [];
  assert.equal(chain.length, 3, 'Should splice exactly the 3 capsules of Shot 1');
  assert.equal(chain[0].slot, 'walk');
  assert.equal(chain[1].slot, 'walk');
  assert.equal(chain[2].slot, 'sit');

  // Assigned camera 'cam_main' should have autoFollow enabled in world space
  const mainCam = nextScene.cameras.find((c) => c.id === 'cam_main')!;
  assert.equal(mainCam.followItemId, 'char_nigel');
  assert.ok(Array.isArray(mainCam.followOffset), 'Auto-follow camera should have world-space followOffset');
});

test('script breakdown preserves seated continuity and distinguishes standing up in place from walking', () => {
  const { scene } = makeTestScene();
  const script = [
    'nigel is sitting on a log looking around when he hears something that grabs his attention.',
    'where is the sound coming from?',
    'he looks left and right and make a curious and confused face.',
    "then he gets up and as he's standing up he tries to pinpoint where the sound is coming from.",
    'he thinks he knows as he stick his pointed finger in the air.',
  ].join(' ');

  const shots = buildHeuristicStoryboard(script, scene);
  assert.equal(shots.length, 5);
  assert.equal(shots[0].motionPresetId, 'mot_sit', 'Shot 1: sitting on log');
  assert.equal(shots[1].motionPresetId, 'mot_sit', 'Shot 2: stays seated during "where is the sound coming from?"');
  assert.equal(shots[2].motionPresetId, 'mot_sit', 'Shot 3: stays seated while looking left and right');
  assert.equal(shots[3].motionPresetId, 'mot_idle', 'Shot 4: gets up / stands up in place -> Balanced Idle, NOT walk');
  assert.equal(shots[3].sitBlendStart, undefined, 'Shot 4: compiler handles clean stand-up without frozen full-shot sitBlend');
  assert.equal(shots[3].sitBlendEnd, undefined, 'Shot 4: compiler handles clean stand-up without frozen full-shot sitBlend');
  assert.equal(shots[4].motionPresetId, 'mot_idle', 'Shot 5: thinking while standing -> Balanced Idle, NOT walk');
});

test('directs natural 4-shot script: distance walk -> MCU wave -> medium follow sit on log -> closeup turn-to-camera smile', () => {
  const { scene, logBounds } = makeTestScene();
  const script =
    'a character is in the distance and walks towards the camera about 20 steps and we stay on him wide. ' +
    'we cut to a head and shoulders as he stops and waves to us for a few seconds. ' +
    'then he sits down on a log nearby as we follow him with a medium shot. ' +
    'finally we get a last close up as he turns to camera and smiles.';

  const shots = buildHeuristicStoryboard(script, scene);
  assert.equal(shots.length, 4);

  // Shot 1: distant start, walks toward camera ~20 steps, stays wide
  assert.equal(shots[0].motionPresetId, 'mot_walk');
  assert.equal(shots[0].cameraFraming, 'wide');
  assert.equal(shots[0].startInDistance, true);
  assert.equal(shots[0].travelMode, 'towardCamera');
  assert.equal(shots[0].distanceSteps, 20);

  // Shot 2: explicit MCU (head and shoulders), stop & wave, a few seconds
  assert.equal(shots[1].motionPresetId, 'mot_wave');
  assert.equal(shots[1].cameraFraming, 'mcu');
  assert.equal(shots[1].durationSec, 3.0);

  // Shot 3: sits on log with medium FOLLOW camera (not wiped to false!)
  assert.equal(shots[2].motionPresetId, 'mot_sit');
  assert.equal(shots[2].targetPropId, 'prop_log');
  assert.equal(shots[2].cameraFraming, 'medium');
  assert.equal(shots[2].cameraMove, 'follow');
  assert.equal(shots[2].cameraFollow, true);

  // Shot 4: explicit closeup, stays seated, turns to camera and smiles
  assert.equal(shots[3].motionPresetId, 'mot_sit');
  assert.equal(shots[3].cameraFraming, 'closeup');
  assert.equal(shots[3].expressionId, 'happy');
  assert.equal(shots[3].turnToLook, true);

  // Compile and verify real travel distance, follow camera, and keyframed Cam & Look cues
  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const p0 = evaluateItemTransformAtTime(nigel, 0).position;
  const p1 = evaluateItemTransformAtTime(nigel, (shots[0].durationSec - 0.1) / nextScene.duration).position;
  const walkedDist = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
  assert.ok(walkedDist > 4.0, `Shot 1 should physically walk several meters toward camera, got ${walkedDist.toFixed(2)}m`);

  const followCam = nextScene.cameras.find((c) => c.followItemId === 'char_nigel');
  assert.ok(followCam, 'Shot 3 should compile a camera with followItemId enabled');

  const cues = nextScene.cameraLookCues ?? [];
  assert.ok(cues.length >= 4, 'Should emit camera cues for each shot cut');
  assert.ok(
    cues.every((c) => Array.isArray(c.position) && Array.isArray(c.target) && typeof c.fov === 'number'),
    'Compiled camera cues should carry keyframed position/target/fov data'
  );
  const headLayer = (nigel.animationLayers ?? []).find((l) => l.id === 'layer_head_puppet');
  assert.ok(headLayer && headLayer.keyframes.length >= 1, 'Shot 4 turn-to-camera should emit head-turn keyframe');
});

test('selects and compiles distinct extra Mixamo walk variants (Happy Walk vs Sad Walk) onto motionChain', () => {
  const { scene, logBounds } = makeTestScene();
  const extraLibrary = [
    {
      id: 'mixamo_happy_walk',
      name: 'Happy Walk',
      slot: 'walk' as const,
      duration: 1.15,
      loop: true,
      easing: 'linear' as const,
      keyframes: [{ id: 'hw_kf0', time: 0, bones: {} }],
      updatedAt: '2026-01-01T00:00:00.000Z',
      sourceType: 'mixamo' as const,
    },
    {
      id: 'mixamo_sad_walk',
      name: 'Sad Walk',
      slot: 'walk' as const,
      duration: 1.55,
      loop: true,
      easing: 'linear' as const,
      keyframes: [{ id: 'sw_kf0', time: 0, bones: {} }],
      updatedAt: '2026-01-01T00:00:00.000Z',
      sourceType: 'mixamo' as const,
    },
  ];

  const script = [
    'Nigel walks happily forward towards camera 8 steps.',
    'Nigel walks away slowly looking sad and defeated 8 steps.',
  ].join('\n');

  const shots = buildHeuristicStoryboard(script, scene, {}, extraLibrary);
  assert.equal(shots.length, 2);
  assert.equal(shots[0].customMotionPresetId, 'mixamo_happy_walk');
  assert.equal(shots[1].customMotionPresetId, 'mixamo_sad_walk');

  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
    customMotionLibrary: extraLibrary,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const walkSteps = (nigel.motionChain ?? []).filter((s) => s.slot === 'walk');
  assert.ok(walkSteps.some((s) => s.presetId === 'mixamo_happy_walk' && s.label === 'Happy Walk'));
  assert.ok(walkSteps.some((s) => s.presetId === 'mixamo_sad_walk' && s.label === 'Sad Walk'));
});

test('storyboarder skips archived clips and prefers starred go-to takes on equal matches', () => {
  const { scene } = makeTestScene();
  const extraLibrary = [
    {
      id: 'mixamo_sad_archived',
      name: 'Sad Walk',
      slot: 'walk' as const,
      duration: 1.5,
      loop: true,
      easing: 'linear' as const,
      keyframes: [{ id: 'sa_kf0', time: 0, bones: {} }],
      updatedAt: '2026-01-01T00:00:00.000Z',
      sourceType: 'mixamo' as const,
      isArchived: true,
    },
    {
      id: 'mixamo_happy_plain',
      name: 'Happy Walk',
      slot: 'walk' as const,
      duration: 1.2,
      loop: true,
      easing: 'linear' as const,
      keyframes: [{ id: 'hp_kf0', time: 0, bones: {} }],
      updatedAt: '2026-01-01T00:00:00.000Z',
      sourceType: 'mixamo' as const,
    },
    {
      id: 'mixamo_happy_star',
      name: 'Happy Walk',
      slot: 'walk' as const,
      duration: 1.2,
      loop: true,
      easing: 'linear' as const,
      keyframes: [{ id: 'hs_kf0', time: 0, bones: {} }],
      updatedAt: '2026-01-01T00:00:00.000Z',
      sourceType: 'mixamo' as const,
      isFavorite: true,
    },
  ];

  const script = [
    'Nigel walks happily forward towards camera 6 steps.',
    'Nigel walks away slowly looking sad and defeated 6 steps.',
  ].join('\n');

  const shots = buildHeuristicStoryboard(script, scene, {}, extraLibrary);
  assert.equal(shots.length, 2);
  assert.equal(shots[0].customMotionPresetId, 'mixamo_happy_star');
  assert.notEqual(shots[1].customMotionPresetId, 'mixamo_sad_archived');
});

function assertFullBodyMotionInvariants(
  chain: NonNullable<StorySceneState['items'][number]['motionChain']>,
  totalDurationSec: number
) {
  const fullBody = chain.filter((s) => s.bodyMask === 'fullBody');
  assert.ok(fullBody.length > 0, 'Expected at least one fullBody clip');
  for (let i = 0; i < fullBody.length; i++) {
    const s = fullBody[i];
    const start = s.startTime ?? 0;
    const dur = s.durationNorm ?? 0;
    const clipSec = dur * totalDurationSec;
    assert.ok(dur > 0, `Clip ${s.id} must have positive duration`);
    assert.ok(
      (s.blendIn ?? 0) <= clipSec * 0.5 + 0.05 && (s.blendOut ?? 0) <= clipSec * 0.5 + 0.05,
      `Clip ${s.id} blend windows (${s.blendIn}/${s.blendOut}s) must fit inside clip (${clipSec.toFixed(2)}s)`
    );
    if (i > 0) {
      const prev = fullBody[i - 1];
      const prevEnd = (prev.startTime ?? 0) + (prev.durationNorm ?? 0);
      const gap = start - prevEnd;
      assert.ok(Math.abs(gap) <= 0.003, `Unexpected gap/overlap (${gap.toFixed(4)}) between ${prev.presetId} and ${s.presetId}`);
      const isHold = s.slot === 'idle' || s.slot === 'sit';
      if (isHold) {
        assert.notEqual(
          `${prev.presetId}|${prev.speed}`,
          `${s.presetId}|${s.speed}`,
          `Adjacent identical hold clips should be merged (${s.presetId})`
        );
      }
    }
  }
}

test('universal invariants: repeated sit/stand/wave script stays gap-free, close to edge, and free of double transitions', () => {
  const { scene, logBounds } = makeTestScene();
  const script =
    'stand up for 3 seconds then sit down for 3 seconds then stand up for 3 seconds then wave for 3 seconds then sit down for 3 seconds.';
  const shots = buildHeuristicStoryboard(script, scene);
  assert.equal(shots.length, 5, 'Should preserve all 5 explicit sequential beats');

  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  assertFullBodyMotionInvariants(nigel.motionChain ?? [], nextScene.duration);

  // Check stand-up Shot 3 (6s..9s) emits a single clean idle transition (no redundant mot_sit inside Shot 3)
  const sitClips = (nigel.motionChain ?? []).filter((s) => s.slot === 'sit');
  assert.equal(sitClips.length, 2, `Expected exactly 2 sit clips (Shots 2 & 5), got ${sitClips.length}`);

  // Standing in front of the log stays tight against the front edge (not 2–3 ft away)
  const standOff = resolveSharedPropAnchor({
    propPosition: [1.5, 0, 1.5],
    propYawDeg: 0,
    bounds: logBounds,
    side: 'front',
    camPosXZ: [4, 5],
  });
  const distFromLogEdge = Math.hypot(standOff.targetPos[0] - 1.5, standOff.targetPos[2] - 1.5) - logBounds.size[2] * 0.5;
  assert.ok(distFromLogEdge < 0.25, `Expected tight front edge clearance (<0.25m), got ${distFromLogEdge.toFixed(3)}m`);
});

test('rotated props keep tight edge clearance and leaving a prop releases sticky targetPropId', () => {
  const { scene } = makeTestScene();
  // Long log rotated 90° and 45°: AABB expands, but resolved edge distance stays tight
  const log90 = resolveSharedPropAnchor({
    propPosition: [0, 0, 0],
    propYawDeg: 90,
    bounds: {
      min: [-0.35, 0, -1.2],
      max: [0.35, 0.48, 1.2],
      center: [0, 0.24, 0],
      size: [0.7, 0.48, 2.4],
    },
    side: 'front',
    camPosXZ: [5, 0],
  });
  assert.ok(log90.halfDepthAlongFront < 0.45, `90° rotated log should use thin depth, got ${log90.halfDepthAlongFront}`);

  const log45 = resolveSharedPropAnchor({
    propPosition: [0, 0, 0],
    propYawDeg: 45,
    bounds: {
      min: [-1.1, 0, -1.1],
      max: [1.1, 0.48, 1.1],
      center: [0, 0.24, 0],
      size: [2.2, 0.48, 2.2],
      localSize: [2.4, 0.48, 0.7],
    },
    side: 'front',
    camPosXZ: [4, 4],
  });
  assert.ok(log45.halfDepthAlongFront < 0.45, `45° rotated log should use true local depth, got ${log45.halfDepthAlongFront}`);

  // Sit on log -> stand up -> walk away 10 steps: Shot 3 must NOT stay glued to the log
  const walkAwayScript =
    'Nigel sits on the Fallen Log. Then he stands up. Then he walks away 10 steps toward the camera.';
  const shots = buildHeuristicStoryboard(walkAwayScript, scene);
  assert.equal(shots.length, 3);
  assert.equal(shots[0].motionPresetId, 'mot_sit');
  assert.equal(shots[1].motionPresetId, 'mot_idle');
  assert.equal(shots[2].motionPresetId, 'mot_walk');
  assert.equal(shots[2].targetPropId, null, 'Walking away should release sticky prop target');
});

test('universal Step-and-Close bridge emits 2-beat footwork before Shot 5 sit-down and on short standing gaps', () => {
  const { scene, logBounds } = makeTestScene();
  const script =
    'stand up for 3 seconds then sit down for 3 seconds then stand up for 3 seconds then wave for 3 seconds then sit down for 3 seconds.';
  const shots = buildHeuristicStoryboard(script, scene);
  const { nextScene } = compileStoryboardStateMachine(shots, scene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const chain = nigel.motionChain ?? [];
  assertFullBodyMotionInvariants(chain, nextScene.duration);

  // Shot 5 starts at t = 12s / 15s = 0.80. Before mot_sit begins, Nigel must take a grounded 2-beat backward step!
  const poseKfsShot5 = (nigel.keyframes ?? []).filter(
    (k) => k.kind === 'pose' && k.time >= 0.79 && k.time < 0.88
  );
  assert.ok(
    poseKfsShot5.length >= 4,
    `Expected 2-beat Step-and-Close pose keyframes before Shot 5 sit, got ${poseKfsShot5.length}`
  );
  const rightSwingsBack = poseKfsShot5.some((k) => (k.puppetPose?.rightLeg?.rxDeg ?? 0) > 8);
  const endsSquare = poseKfsShot5.some(
    (k) =>
      Math.abs(k.puppetPose?.rightLeg?.rxDeg ?? 99) < 0.5 &&
      Math.abs(k.puppetPose?.leftLeg?.rxDeg ?? 99) < 0.5
  );
  assert.ok(rightSwingsBack, 'Step 1 must swing leading right leg backward');
  assert.ok(endsSquare, 'Step 2 must close trailing leg squarely beside lead leg before lowering');

  // General standing-to-standing 0.45m mismatch also bridges with Step & Close (no walk hijack, no float)
  const gapScene: StorySceneState = {
    ...scene,
    items: scene.items.map((it) =>
      it.id === 'char_nigel' ? { ...it, position: [1.5, 0, 2.45], rotationDeg: [0, 0, 0] } : it
    ),
  };
  const shortGapShots: StoryStoryboardShot[] = [
    {
      id: 'sg1',
      title: 'Shot 1 · Stand',
      beatSummary: 'Stands near log.',
      durationSec: 2.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      motionPresetId: 'mot_idle',
      motionSpeed: 1,
      expressionId: 'neutral',
      cameraFraming: 'medium',
      cameraSide: 'front',
      cameraFollow: false,
    },
    {
      id: 'sg2',
      title: 'Shot 2 · Wave at front edge',
      beatSummary: 'Steps up to log front and waves.',
      durationSec: 3.0,
      characterId: 'char_nigel',
      characterName: 'Nigel',
      targetPropId: 'prop_log',
      targetPropName: 'Fallen Log',
      propSide: 'front',
      motionPresetId: 'mot_wave',
      motionSpeed: 1,
      expressionId: 'happy',
      cameraFraming: 'medium',
      cameraSide: 'front',
      cameraFollow: false,
    },
  ];
  const { nextScene: gapOut } = compileStoryboardStateMachine(shortGapShots, gapScene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });
  const gapNigel = gapOut.items.find((i) => i.id === 'char_nigel')!;
  const gapPoses = (gapNigel.keyframes ?? []).filter((k) => k.kind === 'pose' && k.time >= 0.39);
  assert.ok(gapPoses.length >= 4, `Expected Step-and-Close poses on short standing gap, got ${gapPoses.length}`);
  assert.ok(
    !(gapNigel.motionChain ?? []).some((s) => s.slot === 'walk'),
    'Short <=0.78m gap should use Step-and-Close footwork instead of spinning into a full walk'
  );
  assertFullBodyMotionInvariants(gapNigel.motionChain ?? [], gapOut.duration);
});

test('step-over script walks straight over the prop (no detour, no mot_action sword strike) and continues past', () => {
  const { scene, logBounds } = makeTestScene();
  // Place Nigel behind the Fallen Log (log center at [1.5, 0, 1.5], minZ=1.15, maxZ=1.85)
  const behindScene: StorySceneState = {
    ...scene,
    items: scene.items.map((it) =>
      it.id === 'char_nigel' ? { ...it, position: [1.5, 0, 0.2], rotationDeg: [0, 0, 0] } : it
    ),
  };

  const script = 'walk to the Fallen Log and step over it and keep walking';
  const shots = buildHeuristicStoryboard(script, behindScene);
  assert.ok(shots.length >= 1);
  assert.equal(shots[0].motionPresetId, 'mot_walk', 'Step-over must map to mot_walk, never mot_action sword strike');

  const { nextScene } = compileStoryboardStateMachine(shots, behindScene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });
  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  const chain = nigel.motionChain ?? [];
  assertFullBodyMotionInvariants(chain, nextScene.duration);
  assert.ok(!chain.some((s) => s.slot === 'attack'), 'Step-over must never emit an attack/sword strike clip');
  assert.ok(
    chain.some((s) => s.slot === 'idle' && s.label === 'Step Over Obstacle'),
    'Step-over must emit a neutral mot_idle crossing window so mot_walk never double-bends the legs'
  );
  assert.ok(
    chain.some((s) => s.slot === 'walk'),
    'Step-over shot must still emit walk approach/exit clips around the crossing'
  );

  // Verify straight midline crossing (never detours sideways around the 2.4m log!)
  const midTransform = evaluateItemTransformAtTime(nigel, 0.38);
  assert.ok(
    Math.abs(midTransform.position[0] - logBounds.center[0]) < 0.2,
    `Should cross straight over log midline (x≈${logBounds.center[0]}), got x=${midTransform.position[0]}`
  );
  // Verify root stays firmly GROUNDED (zero mid-air bounding-box levitation!)
  const kfs = (nigel.keyframes ?? []).filter((k) => !k.kind || k.kind === 'transform');
  const maxY = Math.max(...kfs.map((k) => k.position[1]));
  assert.ok(maxY <= 0.05, `Grounded step-over must NOT float root into mid-air, got maxY=${maxY}`);

  // Verify 4-phase biomechanical pose frames (rear-foot anchor -> lead climb toes-up -> far plant -> rear tuck)
  const stepPoses = (nigel.keyframes ?? []).filter((k) => k.kind === 'pose' && k.puppetPose?.leftLeg);
  assert.ok(stepPoses.length >= 6, `Expected 4-phase step-over pose frames, got ${stepPoses.length}`);
  assert.ok(
    stepPoses.every((k) => (k.puppetPose?.hips?.offsetY ?? 0) <= 0.001),
    'Grounded step-over must never emit positive hip offsetY that levitates the character'
  );
  assert.ok(
    stepPoses.some(
      (k) =>
        (k.puppetPose?.leftLeg?.rxDeg ?? 0) <= -32 &&
        (k.puppetPose?.leftFoot?.rxDeg ?? 0) <= -10 &&
        (k.puppetPose?.rightLeg?.rxDeg ?? 0) >= 8 &&
        (k.puppetPose?.rightLowerLeg?.rxDeg ?? 0) <= 12
    ),
    'Expected lead climb phase with toes pitched up and rear stance leg extended flat'
  );
  assert.ok(
    stepPoses.some(
      (k) =>
        (k.puppetPose?.leftLeg?.rxDeg ?? 0) >= 0 &&
        (k.puppetPose?.rightLowerLeg?.rxDeg ?? 0) >= 60 &&
        (k.puppetPose?.rightFoot?.rxDeg ?? 0) >= 12
    ),
    'Expected rear-foot release & knee-tuck clearance phase over the log'
  );

  // Verify Nigel ends cleanly on the opposite (front) side past the log
  const endPos = evaluateItemTransformAtTime(nigel, 0.99).position;
  assert.ok(
    endPos[2] > logBounds.max[2] + 0.8,
    `Expected character to continue walking past the far side of the log (z > ${logBounds.max[2] + 0.8}), got z=${endPos[2]}`
  );
});

test('2-shot "walk to the Fallen Log and then step over it" inherits Fallen Log and triggers grounded foot-lock step-over', () => {
  const { scene, logBounds } = makeTestScene();
  const behindScene: StorySceneState = {
    ...scene,
    items: scene.items.map((it) =>
      it.id === 'char_nigel' ? { ...it, position: [1.5, 0, -0.4], rotationDeg: [0, 0, 0] } : it
    ),
  };

  const shots = buildHeuristicStoryboard(
    'Nigel walks to the Fallen Log and then steps over it.',
    behindScene
  );
  assert.equal(shots.length, 2, `Expected 2 shots, got ${shots.length}`);
  assert.equal(shots[1].title, 'Shot 2 · Step Over');
  assert.equal(shots[1].coreMotionSlotId, 'step_over_obstacle');
  assert.equal(shots[1].motionPresetId, 'mot_walk');
  assert.equal(shots[1].targetPropId, 'prop_log', 'Shot 2 "steps over it" must inherit Fallen Log');
  assert.ok((shots[1].stepOverLeft ?? 0) >= 0.8);

  const { nextScene } = compileStoryboardStateMachine(shots, behindScene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });
  const nigel = nextScene.items.find((i) => i.id === 'char_nigel')!;
  assert.ok(
    (nigel.motionChain ?? []).some((s) => s.slot === 'idle' && s.label === 'Step Over Obstacle'),
    'Expected Step Over Obstacle grounded crossing clip on Shot 2'
  );
  const kfs = (nigel.keyframes ?? []).filter((k) => !k.kind || k.kind === 'transform');
  assert.ok(Math.max(...kfs.map((k) => k.position[1])) <= 0.05);
  const endPos = evaluateItemTransformAtTime(nigel, 0.99).position;
  assert.ok(
    endPos[2] < logBounds.min[2] - 0.6 || endPos[2] > logBounds.max[2] + 0.6,
    `Expected character to finish cleanly on the opposite side of the log, got z=${endPos[2]}`
  );
});

test('turns in place by exact degrees (180° and 270°), walks forward along new facing, and waves without snapping back', () => {
  const script =
    'walk forward 10 steps and then turn around 180° walk another 10 steps turn around 270° and wave';
  const beats = splitScriptIntoSequentialBeats(script);
  assert.equal(beats.length, 5, `Expected 5 sequential beats, got ${JSON.stringify(beats)}`);

  assert.equal(parseTurnDeltaDeg('turn around 180°'), 180);
  assert.equal(parseTurnDeltaDeg('turn around 270°'), 270);
  assert.equal(parseTurnDeltaDeg('turn right 90°'), -90);

  const { scene } = makeTestScene();
  const stageScene: StorySceneState = {
    ...scene,
    items: scene.items
      .filter((it) => it.id === 'char_nigel')
      .map((it) => ({ ...it, position: [0, 0, 0], rotationDeg: [0, 0, 0] })),
  };

  const shots = buildHeuristicStoryboard(script, stageScene);
  assert.equal(shots.length, 5);
  assert.equal(shots[0].motionPresetId, 'mot_walk');
  assert.equal(shots[0].walkDirection, 'forward');
  assert.equal(shots[1].motionPresetId, 'mot_idle');
  assert.equal(shots[1].turnDeltaDeg, 180);
  assert.equal(shots[2].motionPresetId, 'mot_walk');
  assert.equal(shots[2].walkDirection, 'forward');
  assert.equal(shots[3].motionPresetId, 'mot_idle');
  assert.equal(shots[3].turnDeltaDeg, 270);
  assert.equal(shots[4].motionPresetId, 'mot_wave');

  const compiled = compileStoryboardToScene(shots, stageScene, {
    sampleGroundY: () => 0,
  });
  const nigel = compiled.nextScene.items.find((i) => i.id === 'char_nigel')!;
  const totalDur = compiled.nextScene.duration;

  let cursor = 0;
  const ends = shots.map((s) => {
    cursor += Math.max(1.0, s.durationSec);
    return cursor / totalDur;
  });

  // End of Shot 1: walked ~5.5m along +Z, yaw=0
  const at1 = evaluateItemTransformAtTime(nigel, ends[0]);
  assert.ok(at1.position[2] > 4.5, `Shot 1 should walk forward along +Z, got z=${at1.position[2]}`);
  assert.ok(Math.abs(at1.rotationDeg[1]) < 5, `Shot 1 yaw should stay ~0, got ${at1.rotationDeg[1]}`);

  // End of Shot 2: turned in place 180° (z stays ~5.5, yaw ~180°)
  const at2 = evaluateItemTransformAtTime(nigel, ends[1]);
  assert.ok(
    Math.abs(at2.position[2] - at1.position[2]) < 0.1,
    `Shot 2 should turn in place, moved ${Math.abs(at2.position[2] - at1.position[2])}`
  );
  assert.ok(Math.abs(at2.rotationDeg[1] - 180) < 5, `Shot 2 yaw should be ~180, got ${at2.rotationDeg[1]}`);

  // End of Shot 3: walked forward 10 steps along the new 180° facing (back to z ≈ 0!)
  const at3 = evaluateItemTransformAtTime(nigel, ends[2]);
  assert.ok(at3.position[2] < 1.0, `Shot 3 should walk back along -Z when facing 180°, got z=${at3.position[2]}`);
  assert.ok(Math.abs(at3.rotationDeg[1] - 180) < 5, `Shot 3 yaw should stay ~180, got ${at3.rotationDeg[1]}`);

  // End of Shot 4: turned full +270° in place -> yaw = 180 + 270 = 450°
  const at4 = evaluateItemTransformAtTime(nigel, ends[3]);
  assert.ok(Math.abs(at4.rotationDeg[1] - 450) < 5, `Shot 4 yaw should be ~450 (180+270), got ${at4.rotationDeg[1]}`);

  // End of Shot 5: waving in place while keeping the 450° facing
  const at5 = evaluateItemTransformAtTime(nigel, 0.99);
  assert.ok(Math.abs(at5.rotationDeg[1] - 450) < 5, `Shot 5 wave should hold turned yaw ~450, got ${at5.rotationDeg[1]}`);

  // Verify grounded pivot-turn leg pose keyframes were emitted with clear foot lifts and no mid-turn stops
  const poseKfs = (nigel.keyframes ?? []).filter((k) => k.kind === 'pose' && k.puppetPose?.leftLeg);
  assert.ok(poseKfs.length >= 6, `Expected grounded pivot-turn leg keyframes, got ${poseKfs.length}`);

  const leftLiftCount = poseKfs.filter(
    (k) => (k.puppetPose?.leftLeg?.rxDeg ?? 0) <= -20 && (k.puppetPose?.leftLowerLeg?.rxDeg ?? 0) >= 40
  ).length;
  const rightLiftCount = poseKfs.filter(
    (k) => (k.puppetPose?.rightLeg?.rxDeg ?? 0) <= -20 && (k.puppetPose?.rightLowerLeg?.rxDeg ?? 0) >= 40
  ).length;
  assert.ok(leftLiftCount >= 3 && rightLiftCount >= 3, `Expected visible alternating foot lifts (L=${leftLiftCount}, R=${rightLiftCount})`);

  // Verify the 270° turn (Shot 4) rotates smoothly & continuously through the middle without 45° start-stop jerks
  const turn270Start = ends[2];
  const turn270End = ends[3];
  const midSamples = 10;
  const midDeltas: number[] = [];
  for (let i = 0; i < midSamples; i++) {
    const t0 = turn270Start + (turn270End - turn270Start) * (0.2 + (i / midSamples) * 0.55);
    const t1 = turn270Start + (turn270End - turn270Start) * (0.2 + ((i + 1) / midSamples) * 0.55);
    const y0 = evaluateItemTransformAtTime(nigel, t0).rotationDeg[1];
    const y1 = evaluateItemTransformAtTime(nigel, t1).rotationDeg[1];
    midDeltas.push(y1 - y0);
  }
  const minDelta = Math.min(...midDeltas);
  const maxDelta = Math.max(...midDeltas);
  assert.ok(
    minDelta > 8 && maxDelta / minDelta < 1.8,
    `Expected smooth continuous 270° mid-turn rotation without 45° start-stop stalls, got step deltas=${JSON.stringify(midDeltas.map((d) => Number(d.toFixed(1))))}`
  );
});

test('turnStepHeight scales turn-in-place foot lift amplitude (low quick step vs high deliberate step)', () => {
  const { scene } = makeTestScene();
  const baseScene: StorySceneState = {
    ...scene,
    items: scene.items
      .filter((it) => it.id === 'char_nigel')
      .map((it) => ({ ...it, position: [0, 0, 0], rotationDeg: [0, 0, 0] })),
  };
  const lowShots = buildHeuristicStoryboard('turn around 180°', baseScene).map((s) => ({
    ...s,
    turnStepHeight: 0.3,
  }));
  const highShots = buildHeuristicStoryboard('turn around 180°', baseScene).map((s) => ({
    ...s,
    turnStepHeight: 1.5,
  }));

  const lowNigel = compileStoryboardToScene(lowShots, baseScene, { sampleGroundY: () => 0 })
    .nextScene.items.find((i) => i.id === 'char_nigel')!;
  const highNigel = compileStoryboardToScene(highShots, baseScene, { sampleGroundY: () => 0 })
    .nextScene.items.find((i) => i.id === 'char_nigel')!;

  const maxKnee = (it: typeof lowNigel) =>
    Math.max(
      ...(it.keyframes ?? [])
        .filter((k) => k.kind === 'pose')
        .map((k) => Math.max(k.puppetPose?.leftLowerLeg?.rxDeg ?? 0, k.puppetPose?.rightLowerLeg?.rxDeg ?? 0))
    );

  const lowKnee = maxKnee(lowNigel);
  const highKnee = maxKnee(highNigel);
  assert.ok(lowKnee > 8 && lowKnee < 35, `expected low quick turn knee bend ~12-30°, got ${lowKnee}`);
  assert.ok(highKnee > 55, `expected high deliberate turn knee bend >55°, got ${highKnee}`);
});

test('Step Over emits exact obstacle bounds metadata and guarantees both swing feet clear log topY', () => {
  const { scene, logBounds } = makeTestScene();
  const baseScene: StorySceneState = {
    ...scene,
    items: scene.items.map((it) =>
      it.id === 'char_nigel' ? { ...it, position: [1.5, 0, -0.3], rotationDeg: [0, 0, 0] } : it
    ),
  };

  const shots = buildHeuristicStoryboard(
    'Nigel walks forward toward the Fallen Log.\nNigel steps over the Fallen Log and continues forward.',
    baseScene
  );
  const compiled = compileStoryboardStateMachine(shots, baseScene, {
    measureItemBounds: (id) => (id === 'prop_log' ? logBounds : null),
    sampleGroundY: () => 0,
  });

  const nigel = compiled.nextScene.items.find((i) => i.id === 'char_nigel')!;
  const stepClip = (nigel.motionChain ?? []).find((s) => s.label === 'Step Over Obstacle');
  assert.ok(stepClip, 'expected Step Over Obstacle clip');
  assert.ok(stepClip?.actionSettings?.stepOverObstacle, 'expected stepOverObstacle bounds metadata');
  const obs = stepClip!.actionSettings!.stepOverObstacle!;
  assert.ok(Math.abs(obs.topY - logBounds.max[1]) < 0.01, `expected topY=${logBounds.max[1]}, got ${obs.topY}`);
  assert.ok(Math.abs(obs.centerXZ[0] - logBounds.center[0]) < 0.01);
  assert.ok(Math.abs(obs.centerXZ[1] - logBounds.center[2]) < 0.01);
  assert.ok(obs.halfDepth >= 0.3, `expected halfDepth >= 0.3, got ${obs.halfDepth}`);

  // Verify mathematical clearance guarantee across 101 samples for a short-legged character (ankleRestY = 0.06m)
  const ankleRestY = 0.06;
  const minRequiredY = obs.topY + ankleRestY + 0.05;
  let leadEnteredObs = false;
  let trailEnteredObs = false;

  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const res = evaluateStepOverFootTargets({
      u,
      obstacle: obs,
      startXZ: [1.5, 0.3], // intentionally far back — trailPinS must clamp sensibly without dragging
      plantXZ: [1.5, 2.08],
      endXZ: [1.5, 2.55],
      startGroundY: 0,
      plantGroundY: 0,
      endGroundY: 0,
      ankleRestY,
      strategyOverride: 'singleStride',
    });
    if (res.lead.s >= res.sObsMin && res.lead.s <= res.sObsMax) {
      leadEnteredObs = true;
      assert.ok(
        res.lead.y >= minRequiredY,
        `lead foot clips log at u=${u.toFixed(2)}: s=${res.lead.s.toFixed(3)}, y=${res.lead.y.toFixed(3)} < ${minRequiredY.toFixed(3)}`
      );
    }
    if (res.trail.s >= res.sObsMin && res.trail.s <= res.sObsMax) {
      trailEnteredObs = true;
      assert.ok(
        res.trail.y >= minRequiredY,
        `trail foot clips log at u=${u.toFixed(2)}: s=${res.trail.s.toFixed(3)}, y=${res.trail.y.toFixed(3)} < ${minRequiredY.toFixed(3)}`
      );
    }
    // Stance foot must stay grounded flush on floor
    const stance = res.stanceFoot === 'trail' ? res.trail : res.lead;
    assert.ok(Math.abs(stance.y - ankleRestY) < 0.001, `stance foot lifted at u=${u.toFixed(2)}: y=${stance.y}`);
    if (res.stanceFoot === 'trail') {
      assert.ok(
        res.trail.s >= res.sObsMin - 0.37 && res.trail.s <= res.sObsMin - 0.05,
        `trail foot should stay anchored behind near bark, got s=${res.trail.s.toFixed(3)} vs sObsMin=${res.sObsMin.toFixed(3)}`
      );
    } else {
      assert.ok(
        res.lead.s >= res.sObsMax + 0.07 && res.lead.s <= res.sObsMax + 0.21,
        `lead foot should plant snugly past far bark, got s=${res.lead.s.toFixed(3)} vs sObsMax=${res.sObsMax.toFixed(3)}`
      );
    }
    // No mid-handoff IK weight drop flicker around u = 0.54
    if (u >= 0.1 && u <= 0.85) {
      assert.ok(res.lead.weight >= 0.9 && res.trail.weight >= 0.9, `IK weight dropped at u=${u.toFixed(2)}: lead=${res.lead.weight}, trail=${res.trail.weight}`);
    }
  }
  assert.ok(leadEnteredObs && trailEnteredObs, 'both feet should sweep across the obstacle footprint');
});

test('classifyStepOverStrategy selects singleStride for small rocks and 6-phase stepOntoAndOver for large Fallen Logs', () => {
  // Small rock for Nigel (legLength 0.52m) -> singleStride
  const smallRock = classifyStepOverStrategy({
    propHeightMeters: 0.18,
    halfDepth: 0.14,
    legLengthMeters: 0.52,
  });
  assert.equal(smallRock.strategy, 'singleStride');

  // Tall/wide Fallen Log for Nigel (legLength 0.52m) -> stepOntoAndOver
  const chunkyLog = classifyStepOverStrategy({
    propHeightMeters: 0.48,
    halfDepth: 0.35,
    legLengthMeters: 0.52,
  });
  assert.equal(chunkyLog.strategy, 'stepOntoAndOver');

  // Low log for taller human (legLength 0.88m) -> singleStride
  const humanLowLog = classifyStepOverStrategy({
    propHeightMeters: 0.32,
    halfDepth: 0.22,
    legLengthMeters: 0.88,
  });
  assert.equal(humanLowLog.strategy, 'singleStride');

  // Verify full 6-phase climb -> balance on top -> step down far side trajectory for Nigel on Fallen Log
  const logObs = { centerXZ: [1.5, 1.5] as [number, number], topY: 0.48, halfDepth: 0.35 };
  const ankleRestY = 0.062;
  let maxPelvisLift = 0;
  let stoodOnTop = false;
  let sawGroundEntry = false;
  let sawGroundExit = false;

  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const res = evaluateStepOverFootTargets({
      u,
      obstacle: logObs,
      startXZ: [1.5, 0.92],
      plantXZ: [1.5, 2.08],
      endXZ: [1.5, 2.38],
      startGroundY: 0,
      plantGroundY: 0,
      endGroundY: 0,
      ankleRestY,
      legLengthMeters: 0.52,
    });
    assert.equal(res.strategy, 'stepOntoAndOver');
    if (res.pelvisLiftY > maxPelvisLift) maxPelvisLift = res.pelvisLiftY;

    // Entry: trail foot stays pinned on ground at exact entry spot (zero slide!)
    if (u <= 0.1) {
      sawGroundEntry = true;
      assert.ok(Math.abs(res.trail.y - ankleRestY) < 0.005);
      assert.ok(Math.abs(res.trail.s - -0.58) < 0.01, `trail foot slid from entry (-0.58) to ${res.trail.s}`);
    }
    // Mid-crossing balance: both feet seated right on top of the log crest & pelvis raised by log height
    if (u >= 0.42 && u <= 0.44) {
      stoodOnTop = true;
      assert.ok(Math.abs(res.pelvisLiftY - 0.48) < 0.02, `expected pelvis lifted to log height 0.48, got ${res.pelvisLiftY}`);
      assert.ok(res.trail.y >= 0.48 + ankleRestY - 0.02);
    }
    // Step down: lead foot must NOT drop below topY until strictly PAST the far edge sObsMax
    if (u >= 0.54 && u <= 0.74 && res.lead.s < res.sObsMax) {
      assert.ok(
        res.lead.y >= 0.48 + ankleRestY - 0.02,
        `lead foot sank into log while stepping down at u=${u.toFixed(2)}: s=${res.lead.s.toFixed(3)} < ${res.sObsMax.toFixed(3)}, y=${res.lead.y.toFixed(3)}`
      );
    }
    // Exit: pelvis returns cleanly to 0 and both feet rest on grass
    if (u >= 0.94) {
      sawGroundExit = true;
      assert.ok(res.pelvisLiftY <= 0.005);
      assert.ok(Math.abs(res.lead.y - ankleRestY) < 0.005);
      assert.ok(Math.abs(res.trail.y - ankleRestY) < 0.005);
    }
  }
  assert.ok(sawGroundEntry && stoodOnTop && sawGroundExit);
  assert.ok(Math.abs(maxPelvisLift - 0.48) < 0.02);
});

test('chooseStepOverLeadSide keeps the forward-most foot planted and lifts the trailing foot', () => {
  // Walking along +Z: left foot landed forward (closer to log) -> right foot must lead
  assert.equal(
    chooseStepOverLeadSide({
      leftFootXZ: [-0.1, 0.24],
      rightFootXZ: [0.1, -0.18],
      hipXZ: [0, 0],
      dirXZ: [0, 1],
    }),
    'right'
  );

  // Walking along +Z: right foot landed forward (closer to log) -> left foot must lead
  assert.equal(
    chooseStepOverLeadSide({
      leftFootXZ: [-0.1, -0.2],
      rightFootXZ: [0.1, 0.22],
      hipXZ: [0, 0],
      dirXZ: [0, 1],
    }),
    'left'
  );

  // Diagonal crossing along (-1, -1): whichever foot has larger projection along (-1, -1) stays planted
  assert.equal(
    chooseStepOverLeadSide({
      leftFootXZ: [1.0, 1.0],
      rightFootXZ: [0.7, 0.7],
      hipXZ: [0.85, 0.85],
      dirXZ: [-1, -1],
    }),
    'left'
  );
  assert.equal(
    chooseStepOverLeadSide({
      leftFootXZ: [0.7, 0.7],
      rightFootXZ: [1.0, 1.0],
      hipXZ: [0.85, 0.85],
      dirXZ: [-1, -1],
    }),
    'right'
  );
});

test('buildNativeStoryAnimationLibrary exposes standalone Turn Around (180°) motion with monotonic 45° steps', () => {
  const lib = buildNativeStoryAnimationLibrary();
  const turn = lib.find((p) => p.id === 'native_turn_180');
  assert.ok(turn, 'expected native_turn_180 in native Assets animation library');
  assert.equal(turn!.name, 'Turn Around (180°)');
  assert.equal(turn!.loop, false);
  assert.equal(turn!.defaultBodyMask, 'fullBody');
  assert.equal(turn!.upperBodyFriendly, false);
  assert.equal(turn!.coreCategory, 'locomotion_transitions');
  assert.equal(turn!.aiActionRole, 'turn');
  assert.deepEqual(
    turn!.keyframes.map((k) => k.bones.hips?.[1]),
    [0, 45, 90, 135, 180]
  );
});

test('computeMotionChainYawCarryDeg keeps character facing 180° when Sit Down follows Turn Around (180°)', () => {
  const lib = buildNativeStoryAnimationLibrary();
  const resolvePreset = (presetId: string | null | undefined, slot: string) =>
    lib.find((p) => (presetId ? p.id === presetId : p.slot === slot)) ?? null;

  const totalSec = 10;
  const charItem = {
    motionChain: [
      {
        id: 'c1',
        slot: 'idle' as const,
        presetId: 'native_turn_180',
        label: 'Turn Around (180°)',
        speed: 1,
        mirror: false,
        holdPose: false,
        loop: false,
        blendIn: 0.12,
        blendOut: 0.08,
        startTime: 0,
        durationNorm: 1.15 / totalSec,
        bodyMask: 'fullBody' as const,
      },
      {
        id: 'c2',
        slot: 'sit' as const,
        presetId: 'native_sit',
        label: 'Sit Down',
        speed: 1,
        mirror: false,
        holdPose: false,
        loop: true,
        blendIn: 0.25,
        blendOut: 0.25,
        startTime: 1.15 / totalSec,
        durationNorm: 2.0 / totalSec,
        bodyMask: 'fullBody' as const,
      },
      {
        id: 'c3',
        slot: 'idle' as const,
        presetId: 'native_turn_180',
        label: 'Turn Around (180°)',
        speed: 1,
        mirror: false,
        holdPose: false,
        loop: false,
        blendIn: 0.12,
        blendOut: 0.08,
        startTime: 3.15 / totalSec,
        durationNorm: 1.15 / totalSec,
        bodyMask: 'fullBody' as const,
      },
    ],
  };

  // Midpoint of first turn: root rotated +90°, hips cancelled by +90° (zero double-rotation)
  const midTurn = computeMotionChainYawCarryDeg(charItem, (1.15 * 0.5) / totalSec, totalSec, resolvePreset);
  assert.ok(Math.abs(midTurn.carryYawDeg - 90) < 0.5, `expected ~90° mid-turn, got ${midTurn.carryYawDeg}`);
  assert.ok(Math.abs(midTurn.activeCancelHipsYawDeg - 90) < 0.5);

  // Crossfade entry into Sit Down right after Turn 180°: root stays at +180°, outgoing Turn hips cancelled by 180°
  const sitBlend = computeMotionChainYawCarryDeg(charItem, 1.2 / totalSec, totalSec, resolvePreset);
  assert.ok(Math.abs(sitBlend.carryYawDeg - 180) < 0.5, `expected 180° during Sit blend-in, got ${sitBlend.carryYawDeg}`);
  assert.equal(sitBlend.activeCancelHipsYawDeg, 0);
  assert.ok(Math.abs(sitBlend.outgoingCancelHipsYawDeg - 180) < 0.5, `expected outgoing cancel 180°, got ${sitBlend.outgoingCancelHipsYawDeg}`);

  // Middle of Sit Down: character stays facing 180° cleanly
  const midSit = computeMotionChainYawCarryDeg(charItem, 2.2 / totalSec, totalSec, resolvePreset);
  assert.equal(midSit.carryYawDeg, 180);
  assert.equal(midSit.activeCancelHipsYawDeg, 0);

  // After second Turn 180° completes (blank timeline after clips): holds accumulated 360°
  const afterSecond = computeMotionChainYawCarryDeg(charItem, 6.0 / totalSec, totalSec, resolvePreset);
  assert.equal(afterSecond.carryYawDeg, 360);
});

test('resolveMotionSampleNorm flips playback direction cleanly when reverse is enabled', () => {
  assert.equal(resolveMotionSampleNorm(0.25, false), 0.25);
  assert.equal(resolveMotionSampleNorm(0.25, undefined), 0.25);
  assert.equal(resolveMotionSampleNorm(0.25, true), 0.75);
  assert.equal(resolveMotionSampleNorm(0, true), 1);
  assert.equal(resolveMotionSampleNorm(1, true), 0);
  assert.equal(resolveMotionSampleNorm(1.4, true), 0);
  assert.equal(resolveMotionSampleNorm(-0.2, true), 1);
});

test('sampleMiniKeyOverlay interpolates head turn and hips spin yaw with edge clamping', () => {
  const keys = [
    { id: 'k1', timeNorm: 0.15, bones: { head: [0, 50, 0] as [number, number, number], hips: [0, 0, 0] as [number, number, number] }, hipsOffsetY: 0 },
    { id: 'k2', timeNorm: 0.65, bones: { head: [0, 50, 0] as [number, number, number], hips: [0, 180, 0] as [number, number, number] }, hipsOffsetY: 0.2 },
    { id: 'k3', timeNorm: 0.9, bones: { head: [0, 0, 0] as [number, number, number], hips: [0, 180, 0] as [number, number, number] }, hipsOffsetY: 0.2 },
  ];

  // Before first key -> clamped to k1
  const before = sampleMiniKeyOverlay(keys, 0.02)!;
  assert.equal(before.bones.head?.[1], 50);
  assert.equal(before.bones.hips?.[1], 0);
  assert.equal(before.hipsOffsetY, 0);

  // Midpoint between k1 (0.15) and k2 (0.65) -> hips spin = 90°, height = 0.1m
  const midSpin = sampleMiniKeyOverlay(keys, 0.4)!;
  assert.ok(Math.abs((midSpin.bones.hips?.[1] ?? 0) - 90) < 0.01);
  assert.ok(Math.abs(midSpin.hipsOffsetY - 0.1) < 0.001);
  assert.equal(midSpin.bones.head?.[1], 50);

  // Midpoint between k2 (0.65) and k3 (0.9) -> head returns halfway to forward (25°)
  const midReturn = sampleMiniKeyOverlay(keys, 0.775)!;
  assert.ok(Math.abs((midReturn.bones.head?.[1] ?? 0) - 25) < 0.01);

  // After last key -> clamped to k3
  const after = sampleMiniKeyOverlay(keys, 1.0)!;
  assert.equal(after.bones.head?.[1], 0);
  assert.equal(after.bones.hips?.[1], 180);
});

test('computeAutoTravelOffsetAtTime moves backward when step.reverse is true', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;

  const fwdChar = {
    ...baseChar,
    keyframes: [],
    motionChain: [
      {
        id: 'w_fwd',
        slot: 'walk' as const,
        presetId: 'mot_walk',
        label: 'Walk Forward',
        speed: 1,
        mirror: false,
        reverse: false,
        holdPose: false,
        loop: true,
        autoTravel: true,
        blendIn: 0.1,
        blendOut: 0.1,
        startTime: 0,
        durationNorm: 0.5,
      },
    ],
  };

  const backChar = {
    ...baseChar,
    keyframes: [],
    motionChain: [
      {
        ...fwdChar.motionChain[0],
        id: 'w_back',
        label: 'Walk Backward',
        reverse: true,
      },
    ],
  };

  const fwd = computeAutoTravelOffsetAtTime({
    item: fwdChar,
    timeNorm: 0.4,
    durationSec: 6,
    legLengthMeters: 0.85,
    evaluateYawDegAtTime: () => 0,
  });
  const back = computeAutoTravelOffsetAtTime({
    item: backChar,
    timeNorm: 0.4,
    durationSec: 6,
    legLengthMeters: 0.85,
    evaluateYawDegAtTime: () => 0,
  });

  assert.ok(fwd[1] > 0.2, `expected forward +Z travel, got ${fwd[1]}`);
  assert.ok(Math.abs(back[1] + fwd[1]) < 1e-6, `expected exact opposite backward -Z travel, got fwd=${fwd[1]} back=${back[1]}`);
});

test('first timeline walk clip starting at t=0 blends smoothly from idle instead of snapping', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;
  const walkingChar = {
    ...baseChar,
    animSlot: 'idle' as const,
    keyframes: [],
    motionChain: [
      {
        id: 'w_start',
        slot: 'walk' as const,
        presetId: 'mot_walk',
        label: 'Walk Cycle',
        speed: 1,
        mirror: false,
        holdPose: false,
        loop: true,
        autoTravel: true,
        blendIn: 0.3,
        blendOut: 0.25,
        startTime: 0,
        durationNorm: 0.6,
      },
    ],
  };

  const atZero = evaluateLayeredCharacterMotionAndFace(walkingChar, 0, 6);
  assert.ok(atZero.outgoingBase, 'Expected outgoingBase from idle at t=0 so first step never snaps');
  assert.equal(atZero.outgoingBase?.slot, 'idle');
  assert.equal(atZero.outgoingBase?.blendAlpha, 0);

  const midBlend = evaluateLayeredCharacterMotionAndFace(walkingChar, 0.15 / 6, 6);
  assert.ok(midBlend.outgoingBase, 'Expected ongoing idle->walk blend halfway through blendIn');
  assert.ok(
    Math.abs((midBlend.outgoingBase?.blendAlpha ?? 0) - 0.5) < 0.05,
    `Expected ~0.5 blend alpha midway through blendIn, got ${midBlend.outgoingBase?.blendAlpha}`
  );
});

test('computeAutoTravelOffsetAtTime honors isStepReversed preset fallback for backward walks', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;
  const charItem = {
    ...baseChar,
    keyframes: [],
    motionChain: [
      {
        id: 'w_custom',
        slot: 'walk' as const,
        presetId: 'custom_walk_back',
        label: 'Walk (Backward)',
        speed: 1,
        mirror: false,
        holdPose: false,
        loop: true,
        autoTravel: true,
        blendIn: 0.1,
        blendOut: 0.1,
        startTime: 0,
        durationNorm: 0.5,
      },
    ],
  };

  const back = computeAutoTravelOffsetAtTime({
    item: charItem,
    timeNorm: 0.4,
    durationSec: 6,
    legLengthMeters: 0.85,
    evaluateYawDegAtTime: () => 0,
    isStepReversed: (step) => step.presetId === 'custom_walk_back',
  });
  assert.ok(back[1] < -0.2, `expected negative -Z travel via isStepReversed, got ${back[1]}`);
});

test('evaluateWalkFootLockTargets locks planted stance foot flat to ground while pelvis shifts & pulls forward', () => {
  const stepDur = 0.65;
  const stepLen = 0.56;
  const ankleY = 0.08;

  // Step 0 starts cleanly from rest at s = 0 with dead-flat stance foot (no backward snap)
  const s0Start = evaluateWalkFootLockTargets({
    elapsedSec: 0,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
    reverse: false,
  });
  assert.equal(s0Start.stanceFoot, 'leftFoot');
  assert.equal(s0Start.stance.s, 0);
  assert.equal(s0Start.swing.s, 0);
  assert.equal(s0Start.hipS, 0);
  assert.equal(s0Start.stance.anklePitchDeg, 0);

  // Step 1 (rightFoot stance): stance foot stays LOCKED at exact s = +0.5*stepLen across p = 0.05..0.92
  const p05 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.05,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
  });
  const p25 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.25,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
  });
  const p50 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.5,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
  });
  const p75 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.75,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
  });
  const p92 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.92,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
  });

  // Exact world footprint lock (zero sliding!)
  assert.equal(p05.stanceFoot, 'rightFoot');
  assert.ok(Math.abs(p05.stance.s - 0.5 * stepLen) < 1e-6);
  assert.equal(p05.stance.s, p25.stance.s);
  assert.equal(p25.stance.s, p50.stance.s);
  assert.equal(p50.stance.s, p75.stance.s);
  assert.equal(p75.stance.s, p92.stance.s);

  // Dead-flat sole throughout weight-bearing stance [0.14, 0.80]
  assert.equal(p25.stance.anklePitchDeg, 0);
  assert.equal(p50.stance.anklePitchDeg, 0);
  assert.equal(p75.stance.anklePitchDeg, 0);
  assert.ok(Math.abs(p50.stance.y - ankleY) < 1e-6);

  // Heel-strike toes up (negative) & toe-off heel up (positive with ankle forefoot lift)
  assert.ok(p05.stance.anklePitchDeg < 0, 'Expected heel-strike toes up at p=0.05');
  assert.ok(p92.stance.anklePitchDeg > 0, 'Expected toe-off heel up at p=0.92');
  assert.ok(p92.stance.y > ankleY, 'Expected forefoot pivot lift so toes stay flush on ground at toe-off');

  // Pelvis pulls monotonically forward across the locked foot and shifts laterally toward rightFoot (-X)
  assert.ok(p05.hipS < p25.hipS && p25.hipS < p50.hipS && p50.hipS < p75.hipS && p75.hipS < p92.hipS);
  assert.ok(p50.hipLat < -0.015, `Expected pelvis weight shift toward rightFoot (-X), got ${p50.hipLat}`);

  // Swing foot lifts cleanly above ground at mid-swing and travels from 0 to +1.5*stepLen
  assert.ok(p50.swing.y > ankleY + 0.06, `Expected clear swing foot lift, got ${p50.swing.y}`);
  assert.ok(Math.abs(p50.swing.s - 0.75 * stepLen) < 0.01);
});

test('evaluateWalkFootLockTargets supports backward walk with negative locked footprints and flat mid-stance', () => {
  const stepDur = 0.65;
  const stepLen = 0.50;
  const ankleY = 0.08;

  const b25 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.25,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
    reverse: true,
  });
  const b50 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.5,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
    reverse: true,
  });
  const b75 = evaluateWalkFootLockTargets({
    elapsedSec: stepDur * 1.75,
    stepDurationSec: stepDur,
    stepLengthMeters: stepLen,
    legLengthMeters: 0.78,
    groundY: 0,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    yawRad: 0,
    reverse: true,
  });

  // Locked strictly negative footprint along travel axis
  assert.ok(Math.abs(b25.stance.s - -0.5 * stepLen) < 1e-6);
  assert.equal(b25.stance.s, b50.stance.s);
  assert.equal(b50.stance.s, b75.stance.s);
  // Dead-flat sole during backward weight-bearing mid-stance
  assert.equal(b25.stance.anklePitchDeg, 0);
  assert.equal(b50.stance.anklePitchDeg, 0);
  assert.equal(b75.stance.anklePitchDeg, 0);
  // Pelvis pulls steadily backward
  assert.ok(b25.hipS > b50.hipS && b50.hipS > b75.hipS);
});

test('resolveBaseClipInsertWindow inserts at playhead inside an open gap before Sit instead of appending after Sit', () => {
  const existing = [
    { startTime: 0.0, durationNorm: 0.12 }, // Turn 180°
    { startTime: 0.35, durationNorm: 0.20 }, // Sit Down
  ];

  // Playhead in open gap just after Turn 180° (0.125) with 0.15 desired duration -> fits cleanly at 0.125!
  const inserted = resolveBaseClipInsertWindow(existing, 0.125, 0.15);
  assert.ok(Math.abs(inserted.startTime - 0.125) < 1e-6);
  assert.ok(Math.abs(inserted.durationNorm - 0.15) < 1e-6);

  // Desired clip longer than open gap (0.30 > 0.225 available) -> still inserts at 0.125 and trims to fit before Sit!
  const trimmed = resolveBaseClipInsertWindow(existing, 0.125, 0.30);
  assert.ok(Math.abs(trimmed.startTime - 0.125) < 1e-6);
  assert.ok(Math.abs(trimmed.startTime + trimmed.durationNorm - 0.35) < 1e-6);

  // Playhead sitting INSIDE Turn 180° -> falls back to appending after Sit Down (0.55)
  const fallback = resolveBaseClipInsertWindow(existing, 0.06, 0.15);
  assert.ok(Math.abs(fallback.startTime - 0.55) < 1e-6);
});

test('computeAutoTravelOffsetAtTime matches evaluateWalkFootLockTargets at clip end with zero post-walk slide', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;
  const legLen = 0.78;
  const totalSec = 10;
  const walkDurSec = 0.9; // ~1.4 steps
  const charItem = {
    ...baseChar,
    keyframes: [],
    motionChain: [
      {
        id: 'w_back_1step',
        slot: 'walk' as const,
        presetId: 'custom_walk_back',
        label: 'Walk Backward',
        speed: 1,
        reverse: true,
        mirror: false,
        holdPose: false,
        loop: true,
        autoTravel: true,
        blendIn: 0.2,
        blendOut: 0.2,
        startTime: 0.1,
        durationNorm: walkDurSec / totalSec,
      },
    ],
  };

  const metrics = computeFootLockedStepMetrics({
    slot: 'walk',
    speed: 1,
    stepLengthScale: 1,
    legLengthMeters: legLen,
  });
  const stepDurSec = Math.PI / metrics.freqRadPerSec;

  // After Turn 180° (facing yaw = 180° -> forward is -Z, so walking backward moves along +Z!)
  const lockedEnd = evaluateWalkFootLockTargets({
    elapsedSec: walkDurSec,
    stepDurationSec: stepDurSec,
    stepLengthMeters: metrics.metersPerStep,
    legLengthMeters: legLen,
    groundY: 0,
    leftAnkleRestY: 0.08,
    rightAnkleRestY: 0.08,
    yawRad: Math.PI,
    reverse: true,
  });
  const travelAtEnd = computeAutoTravelOffsetAtTime({
    item: charItem,
    timeNorm: 0.1 + walkDurSec / totalSec,
    durationSec: totalSec,
    legLengthMeters: legLen,
    evaluateYawDegAtTime: () => 180,
  });
  const travelLater = computeAutoTravelOffsetAtTime({
    item: charItem,
    timeNorm: 0.6,
    durationSec: totalSec,
    legLengthMeters: legLen,
    evaluateYawDegAtTime: () => 180,
  });

  const expectedWorldZ = lockedEnd.dirXZ[1] * lockedEnd.hipS;
  assert.ok(
    Math.abs(travelAtEnd[1] - expectedWorldZ) < 0.005,
    `Expected auto-travel (${travelAtEnd[1].toFixed(4)}) to match foot-lock hipS (${expectedWorldZ.toFixed(4)}) with zero slide`
  );
  assert.ok(
    Math.abs(travelLater[1] - travelAtEnd[1]) < 1e-6,
    'Character must stay parked at exact end-of-walk position with zero post-clip drift'
  );
});

test('evaluateLimbPinsAtTime applies independent per-limb step-hold keyframes and falls back to static pins', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;

  // 1. No pin keyframes -> falls back cleanly to static poseAssist.pins
  const staticChar = {
    ...baseChar,
    keyframes: [],
    poseAssist: {
      pins: {
        leftFoot: { pinned: true, worldPos: [0.2, 0.08, 0.1] as [number, number, number] },
      },
    },
  };
  assert.equal(countLimbPinKeyframes(staticChar), 0);
  assert.equal(evaluateLimbPinsAtTime(staticChar, 0.4).leftFoot?.pinned, true);
  assert.equal(evaluateLimbPinsAtTime(staticChar, 0.4).rightFoot?.pinned ?? false, false);

  // 2. Per-limb keyed timeline:
  //    t=0.20: lock L Hand & R Hand on the log
  //    t=0.35: lock R Foot independently
  //    t=0.50: unlock L Hand while R Hand and R Foot stay locked
  const keyedChar = {
    ...baseChar,
    poseAssist: {
      pins: {
        leftFoot: { pinned: true, worldPos: [0, 0.08, 0] as [number, number, number] },
      },
    },
    keyframes: [
      {
        id: 'kf_pin_1',
        time: 0.2,
        kind: 'pose' as const,
        position: [0, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        easing: 'linear' as const,
        limbPins: {
          leftHand: { pinned: true, worldPos: [-0.25, 0.62, 1.5] as [number, number, number] },
          rightHand: { pinned: true, worldPos: [0.25, 0.62, 1.5] as [number, number, number] },
        },
      },
      {
        id: 'kf_pin_2',
        time: 0.35,
        kind: 'pose' as const,
        position: [0, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        easing: 'linear' as const,
        limbPins: {
          rightFoot: { pinned: true, worldPos: [0.15, 0.08, 1.0] as [number, number, number] },
        },
      },
      {
        id: 'kf_pin_3',
        time: 0.5,
        kind: 'pose' as const,
        position: [0, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        easing: 'linear' as const,
        limbPins: {
          leftHand: { pinned: false, worldPos: [-0.25, 0.62, 1.5] as [number, number, number] },
        },
      },
    ],
  };

  assert.equal(countLimbPinKeyframes(keyedChar), 3);

  // Before first keyframe for keyed limbs -> unlocked; unkeyed leftFoot falls back to static pin
  const atEarly = evaluateLimbPinsAtTime(keyedChar, 0.1);
  assert.equal(atEarly.leftHand?.pinned ?? false, false);
  assert.equal(atEarly.rightHand?.pinned ?? false, false);
  assert.equal(atEarly.rightFoot?.pinned ?? false, false);
  assert.equal(atEarly.leftFoot?.pinned, true);

  // At t=0.25 -> both hands locked, rightFoot still unlocked
  const atMid1 = evaluateLimbPinsAtTime(keyedChar, 0.25);
  assert.equal(atMid1.leftHand?.pinned, true);
  assert.deepEqual(atMid1.leftHand?.worldPos, [-0.25, 0.62, 1.5]);
  assert.equal(atMid1.rightHand?.pinned, true);
  assert.equal(atMid1.rightFoot?.pinned ?? false, false);

  // At t=0.40 -> hands and rightFoot all locked
  const atMid2 = evaluateLimbPinsAtTime(keyedChar, 0.4);
  assert.equal(atMid2.leftHand?.pinned, true);
  assert.equal(atMid2.rightHand?.pinned, true);
  assert.equal(atMid2.rightFoot?.pinned, true);

  // At t=0.60 -> leftHand unlocked, while rightHand & rightFoot stay locked independently
  const atLate = evaluateLimbPinsAtTime(keyedChar, 0.6);
  assert.equal(atLate.leftHand?.pinned, false);
  assert.equal(atLate.rightHand?.pinned, true);
  assert.equal(atLate.rightFoot?.pinned, true);
});

test('stepTimelineFrame steps exact integer frames with clamping and zero drift', () => {
  const durationSec = 10;
  const fps = 30;
  const totalFrames = durationSec * fps; // 300 frames

  let t = 0;
  for (let i = 0; i < 30; i++) {
    t = stepTimelineFrame(t, durationSec, fps, 1);
  }
  assert.equal(Math.round(t * totalFrames), 30);
  assert.ok(Math.abs(t - 30 / totalFrames) < 1e-12);

  // Jump 10 frames forward and back
  t = stepTimelineFrame(t, durationSec, fps, 10);
  assert.equal(Math.round(t * totalFrames), 40);
  t = stepTimelineFrame(t, durationSec, fps, -10);
  assert.equal(Math.round(t * totalFrames), 30);

  // Clamps cleanly at start and end
  assert.equal(stepTimelineFrame(0.002, durationSec, fps, -5), 0);
  assert.equal(stepTimelineFrame(0.995, durationSec, fps, 10), 1);
});

test('live character handPoses override clip handPoses per side while preserving untouched clip hand', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;

  const charWithClipAndUserHands = {
    ...baseChar,
    handPoses: {
      right: {
        wristBendDeg: 35,
        wristRotateDeg: -45,
        fingerBend: 0.9,
        thumbBend: 0.85,
        indexBend: 0.95,
        middleBend: 0.9,
        ringBend: 0.9,
        pinkyBend: 0.9,
        splay: 0.25,
      },
    },
    motionChain: [
      {
        id: 'step_sit_clip',
        presetId: 'mot_sit',
        label: 'Sit Down',
        slot: 'sit' as const,
        startTime: 0,
        durationNorm: 0.6,
        speed: 1,
        mirror: false,
        loop: false,
        blendIn: 0.2,
        blendOut: 0.2,
        handPoses: {
          left: {
            wristBendDeg: -15,
            wristRotateDeg: 10,
            fingerBend: 0.25,
            thumbBend: 0.25,
            indexBend: 0.25,
            middleBend: 0.25,
            ringBend: 0.25,
            pinkyBend: 0.25,
          },
          right: {
            wristBendDeg: 0,
            wristRotateDeg: 0,
            fingerBend: 0.1,
            thumbBend: 0.1,
            indexBend: 0.1,
            middleBend: 0.1,
            ringBend: 0.1,
            pinkyBend: 0.1,
          },
        },
      },
    ],
  };

  const evaluated = evaluateLayeredCharacterMotionAndFace(charWithClipAndUserHands, 0.3, 10);
  // User's live right hand edit MUST win over the clip's right hand pose
  assert.equal(evaluated.handPoses?.right?.wristBendDeg, 35);
  assert.equal(evaluated.handPoses?.right?.wristRotateDeg, -45);
  assert.equal(evaluated.handPoses?.right?.fingerBend, 0.9);
  assert.equal(evaluated.handPoses?.right?.splay, 0.25);
  // Untouched left hand seamlessly inherits the active clip's left hand pose
  assert.equal(evaluated.handPoses?.left?.wristBendDeg, -15);
  assert.equal(evaluated.handPoses?.left?.fingerBend, 0.25);
});

test('single hand keyframe and upper layer partial hand poses merge per side instead of wiping opposite hand', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;

  const charWithPartialKf = {
    ...baseChar,
    handPoses: {
      left: {
        wristBendDeg: 22,
        wristRotateDeg: 0,
        fingerBend: 0.65,
        thumbBend: 0.6,
        indexBend: 0.7,
        middleBend: 0.65,
        ringBend: 0.65,
        pinkyBend: 0.65,
      },
    },
    keyframes: [
      {
        id: 'kf_hand_r',
        time: 0.25,
        kind: 'pose' as const,
        position: [0, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        handPoses: {
          right: {
            wristBendDeg: -30,
            wristRotateDeg: 50,
            fingerBend: 0.8,
            thumbBend: 0.8,
            indexBend: 0.8,
            middleBend: 0.8,
            ringBend: 0.8,
            pinkyBend: 0.8,
          },
        },
      },
    ],
  };

  const evaluated = evaluateLayeredCharacterMotionAndFace(charWithPartialKf, 0.5, 10);
  assert.equal(evaluated.handPoses?.right?.wristBendDeg, -30);
  assert.equal(evaluated.handPoses?.right?.wristRotateDeg, 50);
  assert.equal(evaluated.handPoses?.left?.wristBendDeg, 22);
  assert.equal(evaluated.handPoses?.left?.fingerBend, 0.65);
});

test('evaluatePathWalkFootLockTargets locks stance foot XZ with zero slide along curved paths and hands off cleanly', () => {
  const stepDur = 0.6;
  const clipTotalSec = stepDur * 4;
  const radius = 2.0;
  const ikLegLen = 0.72;
  const ankleY = 0.08;

  // Quarter-circle curved keyframed path
  const sampleCurvedPath = (tSec: number) => {
    const frac = Math.max(0, Math.min(1, tSec / clipTotalSec));
    const theta = frac * (Math.PI * 0.5);
    const x = radius * Math.sin(theta);
    const z = radius * (1 - Math.cos(theta));
    // Tangent along increasing theta: dx = cos(theta), dz = sin(theta) -> yawRad = atan2(dx, dz)
    const yawRad = Math.atan2(Math.cos(theta), Math.sin(theta));
    return { xz: [x, z] as [number, number], yawRad, groundY: 0 };
  };

  // 1) For every full step k=1,2,3 verify stance foot XZ is bit-for-bit constant across the entire step
  //    AND pelvis stays strictly inside safe geometric leg reach (zero drag!)
  for (let k = 1; k <= 3; k++) {
    let lockedXZ: [number, number] | null = null;
    let lockedFoot: 'leftFoot' | 'rightFoot' | null = null;
    for (let i = 0; i <= 10; i++) {
      const pSample = 0.02 + (i / 10) * 0.96; // inside step k: u ∈ [k - 0.48, k + 0.48]
      const elapsedSec = (k - 0.5 + pSample) * stepDur;
      if (elapsedSec > clipTotalSec) continue;
      const res = evaluatePathWalkFootLockTargets({
        elapsedSec,
        clipTotalSec,
        stepDurationSec: stepDur,
        legLengthMeters: ikLegLen,
        leftAnkleRestY: ankleY,
        rightAnkleRestY: ankleY,
        halfStanceW: 0.1,
        samplePathAtElapsedSec: sampleCurvedPath,
      });
      assert.equal(res.stepIndex, k);
      if (!lockedXZ) {
        lockedXZ = [res.stance.worldPos[0], res.stance.worldPos[2]];
        lockedFoot = res.stanceFoot;
      } else {
        assert.equal(res.stanceFoot, lockedFoot);
        const drift = Math.hypot(
          res.stance.worldPos[0] - lockedXZ[0],
          res.stance.worldPos[2] - lockedXZ[1]
        );
        assert.ok(
          drift < 1e-9,
          `Expected 0.0000m stance foot slide during step ${k}, got ${drift}`
        );
      }
      // Verify 3D hip-to-stance-ankle distance NEVER exceeds safe geometric reach
      const dist3d = Math.hypot(
        res.hipWorldPos[0] - res.stance.worldPos[0],
        res.hipWorldPos[1] - res.stance.worldPos[1],
        res.hipWorldPos[2] - res.stance.worldPos[2]
      );
      assert.ok(
        dist3d <= ikLegLen * 0.965,
        `Expected hip-to-stance distance (${dist3d.toFixed(4)}) <= safe reach (${(ikLegLen * 0.965).toFixed(4)})`
      );
    }
  }

  // 2) Verify seamless swing-to-stance handoff across boundary k=1 -> k=2 (zero pop/slide)
  const endStep1 = evaluatePathWalkFootLockTargets({
    elapsedSec: 1.4999 * stepDur,
    clipTotalSec,
    stepDurationSec: stepDur,
    legLengthMeters: ikLegLen,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    halfStanceW: 0.1,
    samplePathAtElapsedSec: sampleCurvedPath,
  });
  const startStep2 = evaluatePathWalkFootLockTargets({
    elapsedSec: 1.5001 * stepDur,
    clipTotalSec,
    stepDurationSec: stepDur,
    legLengthMeters: ikLegLen,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    halfStanceW: 0.1,
    samplePathAtElapsedSec: sampleCurvedPath,
  });
  assert.equal(startStep2.stanceFoot, endStep1.swingFoot);
  const handoffErr = Math.hypot(
    startStep2.stance.worldPos[0] - endStep1.swing.worldPos[0],
    startStep2.stance.worldPos[2] - endStep1.swing.worldPos[2]
  );
  assert.ok(
    handoffErr < 1e-4,
    `Expected seamless swing-to-stance handoff (<0.1mm), got ${handoffErr.toFixed(6)}m`
  );

  // 3) Verify stepParityOffset: 1 starts with rightFoot planted instead of leftFoot
  const parity0 = evaluatePathWalkFootLockTargets({
    elapsedSec: 0.05,
    clipTotalSec,
    stepDurationSec: stepDur,
    legLengthMeters: ikLegLen,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    halfStanceW: 0.1,
    stepParityOffset: 0,
    samplePathAtElapsedSec: sampleCurvedPath,
  });
  const parity1 = evaluatePathWalkFootLockTargets({
    elapsedSec: 0.05,
    clipTotalSec,
    stepDurationSec: stepDur,
    legLengthMeters: ikLegLen,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    halfStanceW: 0.1,
    stepParityOffset: 1,
    samplePathAtElapsedSec: sampleCurvedPath,
  });
  assert.equal(parity0.stanceFoot, 'leftFoot');
  assert.equal(parity1.stanceFoot, 'rightFoot');
});

test('evaluateStepOverFootTargets keeps planted stance foot locked at 100% weight with zero entry/exit slide', () => {
  const smallRock = { centerXZ: [0, 1.0] as [number, number], topY: 0.22, halfDepth: 0.16 };
  const bigLog = { centerXZ: [0, 1.0] as [number, number], topY: 0.52, halfDepth: 0.34 };

  // Single-stride small rock: trail foot stays bit-for-bit constant at weight=1.0 from u=0..0.53
  let pinnedS: number | null = null;
  for (const u of [0, 0.01, 0.05, 0.2, 0.4, 0.53]) {
    const t = evaluateStepOverFootTargets({
      u,
      obstacle: smallRock,
      startXZ: [0, 0.62],
      plantXZ: [0, 1.32],
      endXZ: [0, 1.56],
      startGroundY: 0,
      plantGroundY: 0,
      endGroundY: 0,
      ankleRestY: 0.08,
      legLengthMeters: 0.78,
      chainExitLocked: true,
    });
    assert.equal(t.strategy, 'singleStride');
    assert.equal(t.stanceFoot, 'trail');
    assert.equal(t.trail.weight, 1.0, `Expected full trail lock weight=1.0 at u=${u}`);
    if (pinnedS === null) pinnedS = t.trail.s;
    else assert.equal(t.trail.s, pinnedS, `Expected zero trail.s slide at u=${u}`);
  }

  // Chained exit keeps lead foot locked at 1.0 all the way to u=0.99 (both small rock & big log)
  const rockExit = evaluateStepOverFootTargets({
    u: 0.99,
    obstacle: smallRock,
    startXZ: [0, 0.62],
    plantXZ: [0, 1.32],
    endXZ: [0, 1.56],
    startGroundY: 0,
    plantGroundY: 0,
    endGroundY: 0,
    ankleRestY: 0.08,
    legLengthMeters: 0.78,
    chainExitLocked: true,
  });
  assert.equal(rockExit.lead.weight, 1.0);

  const logEntry = evaluateStepOverFootTargets({
    u: 0,
    obstacle: bigLog,
    startXZ: [0, 0.48],
    plantXZ: [0, 1.52],
    endXZ: [0, 1.76],
    startGroundY: 0,
    plantGroundY: 0,
    endGroundY: 0,
    ankleRestY: 0.08,
    legLengthMeters: 0.78,
    chainExitLocked: true,
  });
  assert.equal(logEntry.strategy, 'stepOntoAndOver');
  assert.equal(logEntry.trail.weight, 1.0);

  const logExit = evaluateStepOverFootTargets({
    u: 0.99,
    obstacle: bigLog,
    startXZ: [0, 0.48],
    plantXZ: [0, 1.52],
    endXZ: [0, 1.76],
    startGroundY: 0,
    plantGroundY: 0,
    endGroundY: 0,
    ankleRestY: 0.08,
    legLengthMeters: 0.78,
    chainExitLocked: true,
  });
  assert.equal(logExit.lead.weight, 1.0);
});

test('evaluateStepOverFootTargets continues smoothly from mid-air walk lead foot with zero ground snap', () => {
  const smallRock = { centerXZ: [0, 1.0] as [number, number], topY: 0.22, halfDepth: 0.16 };
  const ankleY = 0.08;
  const incomingMidAirY = 0.21; // Walk swing foot already lifted mid-height at seam!

  let prevY = incomingMidAirY;
  for (const u of [0, 0.02, 0.06, 0.12, 0.18]) {
    const res = evaluateStepOverFootTargets({
      u,
      obstacle: smallRock,
      startXZ: [0, 0.62],
      plantXZ: [0, 1.32],
      endXZ: [0, 1.56],
      startGroundY: 0,
      plantGroundY: 0,
      endGroundY: 0,
      ankleRestY: ankleY,
      legLengthMeters: 0.78,
      leadEntryWorldPos: [0.1, incomingMidAirY, 0.64],
      leadEntryAnklePitchDeg: -6,
      trailEntryWorldPos: [-0.1, ankleY, 0.62],
    });
    assert.ok(res.lead.weight >= 0.99, `Expected full lead lock weight >= 0.99 at u=${u}, got ${res.lead.weight}`);
    assert.ok(
      res.lead.y >= incomingMidAirY - 1e-6,
      `Lead foot must NEVER drop below incoming mid-air height (${incomingMidAirY}), got ${res.lead.y} at u=${u}`
    );
    assert.ok(
      res.lead.y >= prevY - 1e-6,
      `Lead foot must rise monotonically from mid-air into clearY (prev ${prevY}, got ${res.lead.y} at u=${u})`
    );
    prevY = res.lead.y;
  }

  // Exact exit handoff into continuing walk: rear foot starts at leadLandS (not snapped forward!)
  const stepDur = 0.6;
  const stanceExit: [number, number, number] = [0.1, ankleY, 1.56];
  const swingExit: [number, number, number] = [-0.1, ankleY, 1.32];
  const walkStart = evaluatePathWalkFootLockTargets({
    elapsedSec: 0,
    clipTotalSec: 2.4,
    stepDurationSec: stepDur,
    legLengthMeters: 0.72,
    leftAnkleRestY: ankleY,
    rightAnkleRestY: ankleY,
    halfStanceW: 0.1,
    initialStanceFootWorldPos: stanceExit,
    initialSwingFootWorldPos: swingExit,
    samplePathAtElapsedSec: (tSec) => ({ xz: [0, 1.56 + tSec * 0.9], yawRad: 0, groundY: 0 }),
  });
  assert.ok(Math.hypot(walkStart.stance.worldPos[0] - stanceExit[0], walkStart.stance.worldPos[2] - stanceExit[2]) < 1e-6);
  assert.ok(Math.hypot(walkStart.swing.worldPos[0] - swingExit[0], walkStart.swing.worldPos[2] - swingExit[2]) < 1e-6);
});

test('evaluateLayeredCharacterMotionAndFace honors previous blendOut and clip overlap symmetrically', () => {
  const { scene } = makeTestScene();
  const baseChar = scene.items.find((i) => i.id === 'char_nigel')!;

  // Case 1: Clip A has blendOut=0.4s, Clip B has blendIn=0s (adjacent) -> still crossfades smoothly over 0.4s!
  const charBlendOut = {
    ...baseChar,
    motionChain: [
      {
        id: 'm_a',
        slot: 'walk' as const,
        presetId: 'mot_walk',
        label: 'Walk',
        speed: 1,
        mirror: false,
        loop: true,
        blendIn: 0.2,
        blendOut: 0.4,
        startTime: 0,
        durationNorm: 0.5,
      },
      {
        id: 'm_b',
        slot: 'idle' as const,
        presetId: 'mot_idle',
        label: 'Step Over Obstacle',
        speed: 1,
        mirror: false,
        loop: false,
        blendIn: 0,
        blendOut: 0.2,
        startTime: 0.5,
        durationNorm: 0.3,
      },
    ],
  };
  const midBlendOut = evaluateLayeredCharacterMotionAndFace(charBlendOut, 0.52, 10); // 0.2s into 0.4s blendOut
  assert.ok(midBlendOut.outgoingBase, 'Expected smooth crossfade driven by previous clip blendOut');
  assert.equal(midBlendOut.outgoingBase?.slot, 'walk');
  assert.ok(Math.abs(midBlendOut.outgoingBase!.blendAlpha - 0.5) < 0.05);

  // Case 2: Clip B dragged to overlap Clip A by 0.6s with tiny blendIn/blendOut -> crossfades across full 0.6s overlap!
  const charOverlap = {
    ...baseChar,
    motionChain: [
      {
        id: 'm_a2',
        slot: 'walk' as const,
        presetId: 'mot_walk',
        label: 'Walk',
        speed: 1,
        mirror: false,
        loop: true,
        blendIn: 0.1,
        blendOut: 0.1,
        startTime: 0,
        durationNorm: 0.5,
      },
      {
        id: 'm_b2',
        slot: 'wave' as const,
        presetId: 'mot_wave',
        label: 'Wave',
        speed: 1,
        mirror: false,
        loop: true,
        blendIn: 0.1,
        blendOut: 0.1,
        startTime: 0.44, // 0.06 * 10s = 0.6s overlap!
        durationNorm: 0.3,
      },
    ],
  };
  const midOverlap = evaluateLayeredCharacterMotionAndFace(charOverlap, 0.47, 10); // 0.3s into 0.6s overlap
  assert.ok(midOverlap.outgoingBase, 'Expected smooth crossfade across dragged clip overlap');
  assert.ok(Math.abs(midOverlap.outgoingBase!.blendAlpha - 0.5) < 0.05);
});

test('Walk -> Step-Over seam preserves exact knee bend, pelvis height, and foot positions with zero 1-frame snap', () => {
  const makeTestRig = () => {
    const root = new THREE.Group();
    const hips = new THREE.Object3D();
    hips.position.set(0, 0.9, 0);
    root.add(hips);
    const lUp = new THREE.Object3D();
    lUp.position.set(0.1, -0.04, 0);
    hips.add(lUp);
    const lLo = new THREE.Object3D();
    lLo.position.set(0, -0.4, 0);
    lUp.add(lLo);
    const lFt = new THREE.Object3D();
    lFt.position.set(0, -0.38, 0);
    lLo.add(lFt);
    const rUp = new THREE.Object3D();
    rUp.position.set(-0.1, -0.04, 0);
    hips.add(rUp);
    const rLo = new THREE.Object3D();
    rLo.position.set(0, -0.4, 0);
    rUp.add(rLo);
    const rFt = new THREE.Object3D();
    rFt.position.set(0, -0.38, 0);
    rLo.add(rFt);
    const bones: Record<string, THREE.Object3D> = {
      hips,
      leftUpperLeg: lUp,
      leftLowerLeg: lLo,
      leftFoot: lFt,
      rightUpperLeg: rUp,
      rightLowerLeg: rLo,
      rightFoot: rFt,
    };
    const reset = () => {
      hips.position.set(0, 0.9, 0);
      hips.quaternion.identity();
      for (const k of [
        'leftUpperLeg',
        'leftLowerLeg',
        'leftFoot',
        'rightUpperLeg',
        'rightLowerLeg',
        'rightFoot',
      ]) {
        bones[k].quaternion.identity();
      }
    };
    const kneeBendDeg = (up: THREE.Object3D, lo: THREE.Object3D, ft: THREE.Object3D) => {
      root.updateMatrixWorld(true);
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      up.getWorldPosition(a);
      lo.getWorldPosition(b);
      ft.getWorldPosition(c);
      const v1 = a.sub(b).normalize();
      const v2 = c.sub(b).normalize();
      const interior = (Math.acos(THREE.MathUtils.clamp(v1.dot(v2), -1, 1)) * 180) / Math.PI;
      return 180 - interior;
    };
    return { root, bones, reset, kneeBendDeg };
  };

  const cases = [
    { name: 'small rock straight', slotSpeedMult: 1.0, overlapNorm: 0, obsHeight: 0.26 },
    { name: 'small rock speedMult=0.85', slotSpeedMult: 0.85, overlapNorm: 0, obsHeight: 0.26 },
    { name: 'small rock overlapped 0.08', slotSpeedMult: 1.0, overlapNorm: 0.08, obsHeight: 0.26 },
    { name: 'tall log stepOntoAndOver', slotSpeedMult: 1.0, overlapNorm: 0, obsHeight: 0.52 },
  ];

  for (const tc of cases) {
    const { scene } = makeTestScene();
    const baseChar = {
      ...scene.items[0],
      position: [0, 0, -2.5] as [number, number, number],
      rotationDeg: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
      keepFeetPlanted: true,
      keyframes: [
        {
          id: 'kf_0',
          time: 0,
          kind: 'transform' as const,
          position: [0, 0, -2.5] as [number, number, number],
          rotationDeg: [0, 0, 0] as [number, number, number],
          scale: [1, 1, 1] as [number, number, number],
        },
      ],
    };
    const obs = {
      id: 'prop_obs',
      name: 'Obstacle',
      min: [-0.4, 0, -0.2] as [number, number, number],
      max: [0.4, tc.obsHeight, 0.2] as [number, number, number],
      center: [0, tc.obsHeight * 0.5, 0] as [number, number, number],
      size: [0.8, tc.obsHeight, 0.4] as [number, number, number],
    };
    const plan = createDefaultPinPathPlan({
      charItem: baseChar,
      redTargetPos: [0, 0, 2.5],
      redTargetYawDeg: 0,
      redTargetItemId: null,
      startTimeNorm: 0.05,
    });
    plan.inputMode = 'pinPath';
    plan.endAction = 'stand';
    plan.obstacleActionMode = 'stepOver';
    plan.stepOverItemIds = ['prop_obs'];

    const res = synthesizePinPathAnimation({
      item: baseChar,
      plan,
      startPos: baseChar.position,
      startYawDeg: 0,
      sceneDurationSec: 6,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      stepOverObstacles: [obs],
      sampleGroundY: () => 0,
    });

    const chain = res.motionChain.map((s) => ({ ...s }));
    const walk = chain.find((s) => s.slot === 'walk')!;
    const so = chain.find((s) => s.label === 'Step Over Obstacle')!;
    assert.ok(walk && so, `${tc.name}: expected walk and Step Over clips`);

    // Verify zero round3 seam gap between adjacent Walk end and Step Over start
    if (tc.overlapNorm === 0) {
      const gap = Math.abs((walk.startTime ?? 0) + (walk.durationNorm ?? 0) - (so.startTime ?? 0));
      assert.ok(gap < 1e-6, `${tc.name}: expected zero seam gap, got ${gap}`);
    } else {
      so.startTime = Math.max(0, (so.startTime ?? 0) - tc.overlapNorm);
      so.durationNorm = (so.durationNorm ?? 0.1) + tc.overlapNorm;
    }

    const compiled = { ...baseChar, keyframes: res.keyframes, motionChain: chain };
    const dur = res.computed.recommendedSceneDurationSec;
    const sStart = so.startTime ?? 0;
    const sDur = so.durationNorm ?? 0.1;
    const pwStart = walk.startTime ?? 0;
    const pwDur = walk.durationNorm ?? 0.2;
    const pwEnd = pwStart + pwDur;

    const rig = makeTestRig();
    const resolver = {
      resolveBone: (role: string) => rig.bones[role] ?? null,
      charRoot: rig.root,
    };
    const footRest = {
      leftAnkleRestY: 0.08,
      rightAnkleRestY: 0.08,
      leftFootRestCharQuat: new THREE.Quaternion(),
      rightFootRestCharQuat: new THREE.Quaternion(),
    };

    const solveAt = (t: number) => {
      const m = evaluateLayeredCharacterMotionAndFace(compiled, t, dur);
      const tr = evaluateLayeredItemTransform(compiled, t, dur);
      rig.reset();
      rig.root.position.set(tr.position[0], tr.position[1], tr.position[2]);
      rig.root.rotation.set(0, THREE.MathUtils.degToRad(tr.rotationDeg[1]), 0);
      rig.root.updateMatrixWorld(true);

      const pwMetrics = computeFootLockedStepMetrics({
        slot: 'walk',
        speed: walk.speed || 1,
        stepLengthScale: walk.walkGait?.stepLength ?? 1,
        legLengthMeters: 0.78,
        slotSpeedMultiplier: tc.slotSpeedMult,
      });
      const pwStepDur = Math.PI / pwMetrics.freqRadPerSec;
      const pwTotalSec = pwDur * dur;
      const samplePath = (tSec: number) => {
        const tn = THREE.MathUtils.clamp(pwStart + tSec / dur, pwStart, pwEnd);
        const tt = evaluateLayeredItemTransform(compiled, tn, dur);
        return {
          xz: [tt.position[0], tt.position[2]] as [number, number],
          yawRad: THREE.MathUtils.degToRad(tt.rotationDeg[1]),
          groundY: 0,
        };
      };

      if (m.activeStep?.label === 'Step Over Obstacle') {
        const u = THREE.MathUtils.clamp((t - sStart) / sDur, 0, 1);
        const startTr = evaluateLayeredItemTransform(compiled, sStart, dur);
        const plantTr = evaluateLayeredItemTransform(compiled, sStart + sDur * 0.54, dur);
        const endTr = evaluateLayeredItemTransform(compiled, sStart + sDur, dur);
        const pwIkLeg = Math.min(
          measureWorldLimbChainLength(resolver, FULL_BODY_LIMB_CHAINS.leftFoot, 0.7),
          measureWorldLimbChainLength(resolver, FULL_BODY_LIMB_CHAINS.rightFoot, 0.7)
        );
        const prevWalkRes = evaluatePathWalkFootLockTargets({
          elapsedSec: THREE.MathUtils.clamp((sStart - pwStart) * dur, 0, pwTotalSec),
          clipTotalSec: pwTotalSec,
          stepDurationSec: pwStepDur,
          legLengthMeters: pwIkLeg,
          leftAnkleRestY: 0.08,
          rightAnkleRestY: 0.08,
          halfStanceW: 0.104,
          samplePathAtElapsedSec: samplePath,
        });
        applyStepOverStanceFootLock({
          resolver,
          groundY: 0,
          legLengthMeters: 0.78,
          spanProgress: u,
          startWorldPos: new THREE.Vector3(startTr.position[0], 0, startTr.position[2]),
          startYawRad: THREE.MathUtils.degToRad(startTr.rotationDeg[1]),
          plantWorldPos: new THREE.Vector3(plantTr.position[0], 0, plantTr.position[2]),
          plantYawRad: THREE.MathUtils.degToRad(plantTr.rotationDeg[1]),
          endWorldPos: new THREE.Vector3(endTr.position[0], 0, endTr.position[2]),
          obstacle: so.actionSettings?.stepOverObstacle,
          leadSide: prevWalkRes.swingFoot === 'leftFoot' ? 'left' : 'right',
          chainExitLocked: true,
          leadEntryWorldPos: prevWalkRes.swing.worldPos,
          leadEntryAnklePitchDeg: prevWalkRes.swing.anklePitchDeg,
          trailEntryWorldPos: prevWalkRes.stance.worldPos,
          entryWalkHip: {
            x: prevWalkRes.hipWorldPos[0],
            z: prevWalkRes.hipWorldPos[2],
            upperLegY: prevWalkRes.hipWorldPos[1],
          },
          footRestMetrics: footRest,
        });
      } else {
        applyPathWalkFootLock({
          resolver,
          elapsedSec: Math.max(0, (t - pwStart) * dur),
          clipTotalSec: pwTotalSec,
          stepDurationSec: pwStepDur,
          legLengthMeters: 0.78,
          blendWeight: 1,
          samplePathAtElapsedSec: samplePath,
          footRestMetrics: footRest,
        });
      }

      const hip = new THREE.Vector3();
      const lFoot = new THREE.Vector3();
      const rFoot = new THREE.Vector3();
      rig.bones.hips.getWorldPosition(hip);
      rig.bones.leftFoot.getWorldPosition(lFoot);
      rig.bones.rightFoot.getWorldPosition(rFoot);
      return {
        hip,
        lFoot,
        rFoot,
        lKnee: rig.kneeBendDeg(rig.bones.leftUpperLeg, rig.bones.leftLowerLeg, rig.bones.leftFoot),
        rKnee: rig.kneeBendDeg(
          rig.bones.rightUpperLeg,
          rig.bones.rightLowerLeg,
          rig.bones.rightFoot
        ),
      };
    };

    const beforeSeam = solveAt(sStart - 1e-6);
    const atSeam = solveAt(sStart);
    assert.ok(
      Math.abs(atSeam.lKnee - beforeSeam.lKnee) < 0.5,
      `${tc.name}: left knee snapped across seam (${beforeSeam.lKnee.toFixed(1)} -> ${atSeam.lKnee.toFixed(1)})`
    );
    assert.ok(
      Math.abs(atSeam.rKnee - beforeSeam.rKnee) < 0.5,
      `${tc.name}: right knee snapped across seam (${beforeSeam.rKnee.toFixed(1)} -> ${atSeam.rKnee.toFixed(1)})`
    );
    assert.ok(
      atSeam.hip.distanceTo(beforeSeam.hip) < 0.005,
      `${tc.name}: pelvis popped across seam (${atSeam.hip.distanceTo(beforeSeam.hip).toFixed(4)}m)`
    );
    assert.ok(
      atSeam.lFoot.distanceTo(beforeSeam.lFoot) < 0.005,
      `${tc.name}: left foot jumped across seam (${atSeam.lFoot.distanceTo(beforeSeam.lFoot).toFixed(4)}m)`
    );
    assert.ok(
      atSeam.rFoot.distanceTo(beforeSeam.rFoot) < 0.005,
      `${tc.name}: right foot jumped across seam (${atSeam.rFoot.distanceTo(beforeSeam.rFoot).toFixed(4)}m)`
    );
  }
});





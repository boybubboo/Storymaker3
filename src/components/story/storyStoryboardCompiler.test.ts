import assert from 'node:assert/strict';
import test from 'node:test';
import type { StorySceneState, StoryStoryboardShot } from '../../types/maker';
import { evaluateItemTransformAtTime } from './storyHelpers';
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
import type { TargetPropBounds } from './storyPinPathPlanner';
import { resolveSharedPropAnchor } from './storyPropAnchor';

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
  assert.ok(chain.some((s) => s.slot === 'walk' && (s.walkGait?.kneeLift ?? 0) > 1.4), 'Step-over walk must boost kneeLift');

  // Verify straight midline crossing (never detours sideways around the 2.4m log!)
  const midTransform = evaluateItemTransformAtTime(nigel, 0.38);
  assert.ok(
    Math.abs(midTransform.position[0] - logBounds.center[0]) < 0.2,
    `Should cross straight over log midline (x≈${logBounds.center[0]}), got x=${midTransform.position[0]}`
  );
  // Verify feet/root arch cleanly above ground while crossing the log
  const kfs = (nigel.keyframes ?? []).filter((k) => !k.kind || k.kind === 'transform');
  const maxY = Math.max(...kfs.map((k) => k.position[1]));
  assert.ok(maxY > 0.15, `Expected upward step-over arch over the log, got maxY=${maxY}`);

  // Verify Nigel ends cleanly on the opposite (front) side past the log
  const endPos = evaluateItemTransformAtTime(nigel, 0.99).position;
  assert.ok(
    endPos[2] > logBounds.max[2] + 0.8,
    `Expected character to continue walking past the far side of the log (z > ${logBounds.max[2] + 0.8}), got z=${endPos[2]}`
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


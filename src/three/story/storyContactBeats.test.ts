import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContactBeatKeyframes,
  CONTACT_BEAT_BY_ID,
  extractBeatPeakActingDelta,
  getContactBeatsForAnchor,
  resolveBeatContactRequest,
} from './storyContactBeats';

test('getContactBeatsForAnchor returns only contextual beats for the selected anchor', () => {
  assert.equal(getContactBeatsForAnchor(null).length, 0);
  assert.equal(getContactBeatsForAnchor('auto').length, 0);

  const palmBeats = getContactBeatsForAnchor('leftPalm');
  assert.deepEqual(
    palmBeats.map((b) => b.id),
    ['clap3', 'holdPalms']
  );

  const cheekBeats = getContactBeatsForAnchor('rightCheek');
  assert.deepEqual(
    cheekBeats.map((b) => b.id),
    ['gaspCheek', 'doubleCheekShock']
  );

  const backHeadBeats = getContactBeatsForAnchor('backOfHead');
  assert.deepEqual(
    backHeadBeats.map((b) => b.id),
    ['loungeBehindHead', 'bothBehindHead']
  );
});

test('buildContactBeatKeyframes generates chronological clap x3 keyframes returning cleanly to basePose', () => {
  const basePose = {
    head: { rxDeg: 5, ryDeg: -4, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };
  const built = buildContactBeatKeyframes({
    beatId: 'clap3',
    startTimeNorm: 0.2,
    sceneDurationSec: 10,
    basePose,
    position: [1, 0, 2],
    rotationDeg: [0, 30, 0],
    scale: [1, 1, 1],
    idPrefix: 'test_clap',
  });

  assert.equal(built.beat.id, 'clap3');
  assert.ok(built.keyframes.length >= 6, 'clap x3 should produce multi-clap keyframes');
  for (let i = 1; i < built.keyframes.length; i++) {
    assert.ok(built.keyframes[i].time > built.keyframes[i - 1].time, 'times must strictly increase');
  }

  // First & last keyframes preserve exact base pose
  const first = built.keyframes[0];
  const last = built.keyframes[built.keyframes.length - 1];
  assert.deepEqual(first.puppetPose, basePose);
  assert.deepEqual(last.puppetPose, basePose);

  // Peak clap brings both arms forward & palms turned inward
  const peak = built.keyframes[2];
  assert.ok((peak.puppetPose?.leftArm?.rxDeg ?? 0) < -50);
  assert.ok((peak.puppetPose?.rightArm?.rxDeg ?? 0) < -50);
  assert.ok((peak.puppetPose?.leftHand?.ryDeg ?? 0) < -40);
  assert.ok((peak.puppetPose?.rightHand?.ryDeg ?? 0) > 40);
});

test('buildContactBeatKeyframes clamps cleanly to scene end when triggered near timeline tail', () => {
  const built = buildContactBeatKeyframes({
    beatId: 'gaspCheek',
    startTimeNorm: 0.96,
    sceneDurationSec: 8,
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
  });

  assert.ok(built.startTime >= 0 && built.endTime <= 1.0);
  assert.ok(built.keyframes[built.keyframes.length - 1].time <= 1.0);
});

test('resolveBeatContactRequest switches side and mirrors acting for opposite-side anchors', () => {
  const rightGasp = resolveBeatContactRequest('gaspCheek', 'rightCheek');
  assert.deepEqual(rightGasp, {
    anchorId: 'rightCheek',
    limbChoice: 'rightHand',
    mirroredActing: false,
  });

  const leftGasp = resolveBeatContactRequest('gaspCheek', 'leftCheek');
  assert.deepEqual(leftGasp, {
    anchorId: 'leftCheek',
    limbChoice: 'leftHand',
    mirroredActing: true,
  });

  const clap = resolveBeatContactRequest('clap3', 'leftPalm');
  assert.deepEqual(clap, {
    anchorId: 'rightPalm',
    limbChoice: 'bothHands',
    mirroredActing: false,
  });

  assert.equal(resolveBeatContactRequest('tapFoot3', 'rightFootSole'), null);
});

test('buildContactBeatKeyframes replays resolvedContact limbs verbatim, layers contactOffset, and animates handPoses', () => {
  const basePose = {
    rightArm: { rxDeg: 25, ryDeg: -10, rzDeg: 15, offsetX: 0, offsetY: 0, offsetZ: 0 },
    head: { rxDeg: 4, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };
  const savedHand = {
    wristBendDeg: 18,
    wristRotateDeg: -82,
    wristTiltDeg: 8,
    fingerBend: 0.42,
    thumbBend: 0.25,
    indexBend: 0.4,
    middleBend: 0.45,
    ringBend: 0.48,
    pinkyBend: 0.5,
    splay: -0.05,
  };
  const baseHand = {
    wristBendDeg: 0,
    wristRotateDeg: 0,
    wristTiltDeg: 0,
    fingerBend: 0.1,
    thumbBend: 0.1,
    indexBend: 0.1,
    middleBend: 0.1,
    ringBend: 0.1,
    pinkyBend: 0.1,
    splay: 0,
  };

  // Gasp to left cheek (mirroredActing: true) with saved resolved contact
  const gasp = buildContactBeatKeyframes({
    beatId: 'gaspCheek',
    startTimeNorm: 0.1,
    sceneDurationSec: 10,
    basePose,
    baseHandPoses: { right: baseHand },
    resolvedContact: {
      puppetPatch: {
        rightArm: { rxDeg: -52, ryDeg: 24, rzDeg: -22 },
        rightLowerArm: { rxDeg: -84, ryDeg: -48, rzDeg: 12 },
        rightHand: { rxDeg: 10, ryDeg: 16, rzDeg: -8 },
      },
      handPoses: { right: savedHand },
      usedCustomJoin: true,
    },
    mirroredActing: false,
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    idPrefix: 'test_gasp',
  });

  // Entry & exit restore exact basePose and baseHandPoses
  assert.deepEqual(gasp.keyframes[0].puppetPose, basePose);
  assert.deepEqual(gasp.keyframes[0].handPoses?.right, baseHand);
  assert.deepEqual(gasp.keyframes[gasp.keyframes.length - 1].puppetPose, basePose);
  assert.deepEqual(gasp.keyframes[gasp.keyframes.length - 1].handPoses?.right, baseHand);

  // Contact peak uses solved rightArm verbatim (NOT double-stacked onto basePose.rightArm rxDeg=25)
  const peak = gasp.keyframes[2];
  assert.equal(peak.puppetPose?.rightArm?.rxDeg, -52);
  assert.equal(peak.puppetPose?.rightLowerArm?.rxDeg, -84);
  assert.deepEqual(peak.handPoses?.right, savedHand);

  // Clap x3 contactOffset layers open offset on top of resolved contact pose
  const clap = buildContactBeatKeyframes({
    beatId: 'clap3',
    startTimeNorm: 0.1,
    sceneDurationSec: 10,
    basePose: {},
    resolvedContact: {
      puppetPatch: {
        leftArm: { rxDeg: -60, ryDeg: 20, rzDeg: -10 },
        rightArm: { rxDeg: -60, ryDeg: -20, rzDeg: 10 },
        leftLowerArm: { rxDeg: -70, ryDeg: 0, rzDeg: 0 },
        rightLowerArm: { rxDeg: -70, ryDeg: 0, rzDeg: 0 },
      },
    },
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    idPrefix: 'test_clap_adaptive',
  });
  const openStep = clap.keyframes[1];
  const closedStep = clap.keyframes[2];
  assert.equal(openStep.puppetPose?.leftArm?.ryDeg, 2); // 20 + (-18)
  assert.equal(openStep.puppetPose?.rightArm?.ryDeg, -2); // -20 + 18
  assert.equal(closedStep.puppetPose?.leftArm?.ryDeg, 20);
  assert.equal(closedStep.puppetPose?.rightArm?.ryDeg, -20);
});

test('extractBeatPeakActingDelta returns peak torso/chest/head acting deltas and mirrors yaw/roll', () => {
  const rightGaspActing = extractBeatPeakActingDelta('gaspCheek', false);
  assert.ok(rightGaspActing?.head);
  assert.ok(rightGaspActing?.chest);
  // Should not include arm/hand limb parts
  assert.equal(rightGaspActing?.rightArm, undefined);
  assert.equal(rightGaspActing?.rightHand, undefined);

  const leftGaspActing = extractBeatPeakActingDelta('gaspCheek', true);
  assert.ok(leftGaspActing?.head);
  assert.equal(leftGaspActing.head.rxDeg, rightGaspActing.head.rxDeg);
  assert.equal((leftGaspActing.head.ryDeg ?? 0) + 0, -(rightGaspActing.head.ryDeg ?? 0) + 0);
  assert.equal((leftGaspActing.head.rzDeg ?? 0) + 0, -(rightGaspActing.head.rzDeg ?? 0) + 0);
  assert.ok(leftGaspActing.chest && rightGaspActing.chest);
  assert.equal((leftGaspActing.chest.ryDeg ?? 0) + 0, -(rightGaspActing.chest.ryDeg ?? 0) + 0);

  // Hands on Hips no longer routes through rear back anchor and arms akimbo pose rests cleanly on hips
  assert.equal(CONTACT_BEAT_BY_ID.handsOnHips.contactSource, undefined);
  const hipsBuilt = buildContactBeatKeyframes({
    beatId: 'handsOnHips',
    startTimeNorm: 0.2,
    sceneDurationSec: 10,
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
  });
  const hipsPeak = hipsBuilt.keyframes[1];
  assert.ok((hipsPeak.puppetPose?.leftArm?.rzDeg ?? 0) > 25);
  assert.ok((hipsPeak.puppetPose?.rightArm?.rzDeg ?? 0) < -25);
  assert.ok((hipsPeak.puppetPose?.leftLowerArm?.rxDeg ?? 0) < -50);
  assert.ok((hipsPeak.puppetPose?.rightLowerArm?.rxDeg ?? 0) < -50);
});

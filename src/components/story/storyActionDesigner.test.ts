import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STORY_ACTION_DESIGNER_PRESETS,
  analyzeActionFit,
  bakeActionDesignerToCustomPreset,
  computeActionLimbPositions,
  computeSpringLandingImpulse,
  evaluateActionDesignerFrame,
  evaluateActionSculptDelta,
  getActionPresetById,
} from './storyActionDesigner';
import { DEFAULT_CHARACTER_PIN_METRICS } from './storyPinPathPlanner';

test('analyzeActionFit recommends stepOver, jumpOver, vaultOver, and climbOver by prop-to-leg ratio', () => {
  const metrics = { ...DEFAULT_CHARACTER_PIN_METRICS, legLengthMeters: 0.8, standingHipsY: 0.86 };

  const lowLog = analyzeActionFit({
    actionId: 'stepOver',
    metrics,
    propHeightMeters: 0.32,
    propDepthMeters: 0.35,
  });
  assert.equal(lowLog.recommendedActionId, 'stepOver');
  assert.equal(lowLog.status, 'optimal');

  const medFence = analyzeActionFit({
    actionId: 'stepOver',
    metrics,
    propHeightMeters: 0.65,
    propDepthMeters: 0.4,
  });
  assert.equal(medFence.recommendedActionId, 'jumpOver');
  assert.equal(medFence.status, 'mismatch');

  const waistWall = analyzeActionFit({
    actionId: 'jumpOver',
    metrics,
    propHeightMeters: 1.05,
    propDepthMeters: 0.45,
  });
  assert.equal(waistWall.recommendedActionId, 'vaultOver');

  const tallLedge = analyzeActionFit({
    actionId: 'vaultOver',
    metrics,
    propHeightMeters: 1.55,
    propDepthMeters: 0.5,
  });
  assert.equal(tallLedge.recommendedActionId, 'climbOver');
});

test('evaluateActionDesignerFrame produces valid finite bone poses for all 17 presets', () => {
  for (const preset of STORY_ACTION_DESIGNER_PRESETS) {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const frame = evaluateActionDesignerFrame({
        action: preset.params,
        u,
        metrics: DEFAULT_CHARACTER_PIN_METRICS,
        propHeightMeters: Math.max(0.1, preset.defaultPropHeight),
        propDepthMeters: Math.max(0.2, preset.defaultPropDepth),
      });
      assert.ok(Number.isFinite(frame.hipsOffsetY), `${preset.id} hipsOffsetY finite at u=${u}`);
      assert.ok(Number.isFinite(frame.rootOffsetZ), `${preset.id} rootOffsetZ finite at u=${u}`);
      assert.ok(Number.isFinite(frame.rootOffsetY), `${preset.id} rootOffsetY finite at u=${u}`);
      assert.ok(Number.isFinite(frame.rootYawDeg), `${preset.id} rootYawDeg finite at u=${u}`);
      assert.ok(Object.keys(frame.bones).length >= 10, `${preset.id} defines full body bones`);
    }
  }
});

test('evaluateActionSculptDelta smoothly interpolates between implicit zero anchors and custom keyframes', () => {
  const keys = [
    { id: 'k1', time: 0.4, delta: { leadThighLift: 40, leadKneeBend: 30 } },
  ];
  const atStart = evaluateActionSculptDelta(keys, 0);
  const atMid = evaluateActionSculptDelta(keys, 0.2);
  const atPeak = evaluateActionSculptDelta(keys, 0.4);
  const atEnd = evaluateActionSculptDelta(keys, 1);

  assert.equal(atStart.leadThighLift ?? 0, 0);
  assert.ok((atMid.leadThighLift ?? 0) > 15 && (atMid.leadThighLift ?? 0) < 25);
  assert.equal(Math.round(atPeak.leadThighLift ?? 0), 40);
  assert.equal(Math.round(atPeak.leadKneeBend ?? 0), 30);
  assert.equal(atEnd.leadThighLift ?? 0, 0);
});

test('evaluateActionDesignerFrame applies draftSculptDelta live on top of base preset pose', () => {
  const stepOver = getActionPresetById('stepOver');
  const base = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0.42,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.34,
    propDepthMeters: 0.32,
  });
  const sculpted = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0.42,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.34,
    propDepthMeters: 0.32,
    draftSculptDelta: { leadThighLift: 35, leadKneeBend: 25, hipsY: 0.12 },
  });

  // Positive leadThighLift pitches thigh more negative on X; positive leadKneeBend pitches lower leg more positive
  assert.ok((sculpted.bones.leftUpperLeg[0] - base.bones.leftUpperLeg[0]) <= -34.9);
  assert.ok((sculpted.bones.leftLowerLeg[0] - base.bones.leftLowerLeg[0]) >= 24.9);
  assert.ok(Math.abs(sculpted.hipsOffsetY - base.hipsOffsetY - 0.12) < 0.001);
});

test('limbPins lock the back foot cleanly behind the log via 2-bone IK and release smoothly', () => {
  const stepOver = getActionPresetById('stepOver');
  const pinnedAction = {
    ...stepOver.params,
    limbPins: [
      {
        id: 'pin_back_foot',
        limb: 'rightFoot' as const,
        lockTime: 0.1,
        releaseTime: 0.6,
        anchor: [-0.11, 0.03, -0.35] as [number, number, number],
        surface: 'floor' as const,
        easeNorm: 0.05,
      },
    ],
  };

  // While hips cross the log at u=0.38 and u=0.52, rightFoot must remain pinned near z=-0.35, y=0.03
  for (const u of [0.25, 0.38, 0.52]) {
    const frame = evaluateActionDesignerFrame({
      action: pinnedAction,
      u,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: 0.34,
      propDepthMeters: 0.32,
    });
    const pos = computeActionLimbPositions(frame, DEFAULT_CHARACTER_PIN_METRICS);
    assert.equal(frame.activeLimbPins.length, 1);
    assert.ok(Math.abs(pos.rightFoot[2] - -0.35) < 0.04, `rightFoot Z stays pinned at u=${u}, got ${pos.rightFoot[2]}`);
    assert.ok(Math.abs(pos.rightFoot[1] - 0.03) < 0.04, `rightFoot Y stays on floor at u=${u}, got ${pos.rightFoot[1]}`);
  }

  // After releaseTime + easeNorm, pin is no longer active
  const afterRelease = evaluateActionDesignerFrame({
    action: pinnedAction,
    u: 0.75,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.34,
    propDepthMeters: 0.32,
  });
  assert.equal(afterRelease.activeLimbPins.length, 0);
});

test('propCarry attaches pickup prop to carrying hand between grabTime and releaseTime', () => {
  const pickUp = getActionPresetById('pickUp');
  const carryAction = {
    ...pickUp.params,
    propCarry: {
      hand: 'rightHand' as const,
      grabTime: 0.45,
      releaseTime: 1,
    },
  };
  const beforeGrab = evaluateActionDesignerFrame({
    action: carryAction,
    u: 0.2,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });
  const whileCarried = evaluateActionDesignerFrame({
    action: carryAction,
    u: 0.85,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });
  assert.equal(beforeGrab.propCarryPos, null);
  assert.ok(whileCarried.propCarryPos !== null);
  assert.ok(Number.isFinite(whileCarried.propCarryPos[1]));
});

test('bakeActionDesignerToCustomPreset preserves exact custom keyframe and limb lock timestamps', () => {
  const vault = getActionPresetById('vaultOver');
  const baked = bakeActionDesignerToCustomPreset({
    id: 'act_vault_test',
    name: 'Vault Over · Wall',
    action: {
      ...vault.params,
      customKeys: [
        { id: 'ck1', time: 0.37, delta: { leadThighLift: 30 } },
        { id: 'ck2', time: 0.63, delta: { trailKneeBend: 24 } },
      ],
      limbPins: [
        {
          id: 'p1',
          limb: 'leftHand',
          lockTime: 0.28,
          releaseTime: 0.64,
          anchor: [0.18, 0.94, 0],
          surface: 'propApex',
        },
      ],
    },
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.96,
    propDepthMeters: 0.42,
  });

  assert.equal(baked.preset.id, 'act_vault_test');
  assert.equal(baked.preset.keyframes[0].time, 0);
  assert.equal(baked.preset.keyframes[baked.preset.keyframes.length - 1].time, 1);
  assert.ok(baked.preset.keyframes.some((kf) => Math.abs(kf.time - 0.37) < 0.002));
  assert.ok(baked.preset.keyframes.some((kf) => Math.abs(kf.time - 0.63) < 0.002));
  assert.ok(baked.preset.keyframes.some((kf) => Math.abs(kf.time - 0.28) < 0.002));
  assert.equal(baked.actionSettings.stepOverHeight, 0.96);
});

test('stepOver starts right at the front face of the log with zero body-sliding and planted stance feet', () => {
  const stepOver = getActionPresetById('stepOver');
  const propD = 0.32;
  const propH = 0.34;
  const f0 = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const fLift = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0.26,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const fCross = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0.48,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const fTrailClear = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0.76,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const fEnd = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 1,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });

  // Character starts right at front face of log (0.16m half-depth + 0.14m standoff = -0.30m)
  assert.ok(Math.abs(f0.rootOffsetZ - -0.3) < 0.02, `expected close startZ ~ -0.30m, got ${f0.rootOffsetZ}`);
  // During initial lead-foot lift (u=0 -> 0.26), pelvis barely translates horizontally (zero body sliding!)
  assert.ok(
    Math.abs(fLift.rootOffsetZ - f0.rootOffsetZ) < 0.04,
    `pelvis must not slide during lead-foot lift; deltaZ=${(fLift.rootOffsetZ - f0.rootOffsetZ).toFixed(3)}`
  );

  // Back foot (rightFoot when leadSide='left') stays firmly planted at startZ on the floor while lead leg lifts & crosses
  for (const [label, frame] of [
    ['u=0.26', fLift],
    ['u=0.48', fCross],
  ] as const) {
    const limbs = computeActionLimbPositions(frame, DEFAULT_CHARACTER_PIN_METRICS);
    assert.ok(
      Math.abs(limbs.rightFoot[2] - f0.rootOffsetZ) < 0.035,
      `back foot Z must stay planted at ${label}, got ${limbs.rightFoot[2]} vs ${f0.rootOffsetZ}`
    );
    assert.ok(
      Math.abs(limbs.rightFoot[1] - 0.03) < 0.035,
      `back foot Y must stay on floor at ${label}, got ${limbs.rightFoot[1]}`
    );
  }

  // Once lead foot lands on far side, it stays planted at endZ while back foot clears the log
  const trailLimbs = computeActionLimbPositions(fTrailClear, DEFAULT_CHARACTER_PIN_METRICS);
  assert.ok(
    Math.abs(trailLimbs.leftFoot[2] - fEnd.rootOffsetZ) < 0.035,
    `lead foot Z must stay planted at far side while trail clears, got ${trailLimbs.leftFoot[2]} vs ${fEnd.rootOffsetZ}`
  );
  assert.ok(
    Math.abs(trailLimbs.leftFoot[1] - 0.03) < 0.035,
    `lead foot Y must stay on floor while trail clears, got ${trailLimbs.leftFoot[1]}`
  );
});

test('jumpOver is renamed Stationary Jump and runningJump begins right at the lead takeoff footstrike, loads spring on locked foot, and launches into split-stride flight', () => {
  const stationary = getActionPresetById('jumpOver');
  const running = getActionPresetById('runningJump');
  const stepOver = getActionPresetById('stepOver');

  assert.equal(stationary.label, 'Stationary Jump');
  assert.equal(running.label, 'Running Jump');
  // Takeoff plant sits further ahead of the obstacle than Step Over's close 0.14m standoff
  assert.ok(running.params.approachDistance > stepOver.params.approachDistance + 0.2);

  const propH = 0.56;
  const propD = 0.38;
  const stepStart = evaluateActionDesignerFrame({
    action: stepOver.params,
    u: 0,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const runStart = evaluateActionDesignerFrame({
    action: running.params,
    u: 0,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const runTakeoffLoaded = evaluateActionDesignerFrame({
    action: running.params,
    u: running.params.phaseEntryEnd - 0.005,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const runFlight = evaluateActionDesignerFrame({
    action: running.params,
    u: 0.46,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const runImpact = evaluateActionDesignerFrame({
    action: running.params,
    u: 0.74,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const runEnd = evaluateActionDesignerFrame({
    action: running.params,
    u: 1,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });

  // Starts further ahead of the obstacle than close-front stepOver
  assert.ok(
    runStart.rootOffsetZ < stepStart.rootOffsetZ - 0.3,
    `runningJump start (${runStart.rootOffsetZ}) should be further ahead of obstacle than stepOver (${stepStart.rootOffsetZ})`
  );

  // Begins mid-stride with lead foot already planted ahead of hips and back foot trailing behind (NOT feet side-by-side)
  const startLimbs = computeActionLimbPositions(runStart, DEFAULT_CHARACTER_PIN_METRICS);
  const loadedLimbs = computeActionLimbPositions(runTakeoffLoaded, DEFAULT_CHARACTER_PIN_METRICS);
  assert.ok(
    startLimbs.leftFoot[2] - startLimbs.rightFoot[2] > 0.35,
    `expected split-stride footstrike at u=0, got foot deltaZ=${(startLimbs.leftFoot[2] - startLimbs.rightFoot[2]).toFixed(3)}`
  );

  // Lead takeoff foot stays 100% LOCKED on the floor while pelvis pivots forward and compresses into the launch spring!
  assert.ok(
    runTakeoffLoaded.rootOffsetZ - runStart.rootOffsetZ > 0.16,
    `pelvis must pivot forward over locked takeoff foot (deltaZ=${(runTakeoffLoaded.rootOffsetZ - runStart.rootOffsetZ).toFixed(3)})`
  );
  assert.ok(
    Math.abs(loadedLimbs.leftFoot[2] - startLimbs.leftFoot[2]) < 0.025,
    `takeoff foot must stay locked in Z (${startLimbs.leftFoot[2].toFixed(3)} -> ${loadedLimbs.leftFoot[2].toFixed(3)})`
  );
  assert.ok(
    Math.abs(startLimbs.leftFoot[1] - 0.03) < 0.04 && Math.abs(loadedLimbs.leftFoot[1] - 0.03) < 0.04,
    `takeoff foot must stay locked on floor Y (${startLimbs.leftFoot[1].toFixed(3)}, ${loadedLimbs.leftFoot[1].toFixed(3)})`
  );
  assert.ok(
    runTakeoffLoaded.hipsOffsetY < runStart.hipsOffsetY - 0.08,
    `takeoff plant must compress into spring before launch (${runTakeoffLoaded.hipsOffsetY} vs ${runStart.hipsOffsetY})`
  );

  // Soft gold takeoff floor ring appears throughout plant and disappears while airborne
  assert.ok(
    runStart.autoGroundContacts.some((c) => c.limb === 'leftFoot' && c.kind === 'takeoff'),
    'Lead takeoff foot should emit a takeoff floor ring at u=0'
  );
  assert.ok(
    runTakeoffLoaded.autoGroundContacts.some((c) => c.limb === 'leftFoot' && c.kind === 'takeoff'),
    'Lead takeoff foot should keep takeoff floor ring through spring load'
  );
  assert.equal(runFlight.autoGroundContacts.length, 0, 'No floor contact rings should appear while airborne');

  // Split-stride hurdle flight above the obstacle
  const flightDiff = Math.abs(runFlight.bones.leftUpperLeg[0] - runFlight.bones.rightUpperLeg[0]);
  assert.ok(flightDiff > 25, `expected split-stride flight pose, got ${flightDiff.toFixed(1)} deg`);
  assert.ok(runFlight.rootOffsetY > 0.25, `expected parabolic flight rootOffsetY > 0.25m, got ${runFlight.rootOffsetY}`);

  // Touchdown continuity across 67% -> 69% (ZERO snap into two-foot squat!)
  const beforeTouchdown = evaluateActionDesignerFrame({
    action: running.params,
    u: running.params.phasePeakEnd - 0.01,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const afterTouchdown = evaluateActionDesignerFrame({
    action: running.params,
    u: running.params.phasePeakEnd + 0.01,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  assert.ok(
    Math.abs(afterTouchdown.bones.leftUpperLeg[0] - beforeTouchdown.bones.leftUpperLeg[0]) < 12,
    `lead leg must not snap across touchdown (${beforeTouchdown.bones.leftUpperLeg[0].toFixed(1)} -> ${afterTouchdown.bones.leftUpperLeg[0].toFixed(1)})`
  );
  assert.ok(
    Math.abs(afterTouchdown.bones.rightUpperLeg[0] - beforeTouchdown.bones.rightUpperLeg[0]) < 12,
    `catch leg must not snap across touchdown (${beforeTouchdown.bones.rightUpperLeg[0].toFixed(1)} -> ${afterTouchdown.bones.rightUpperLeg[0].toFixed(1)})`
  );

  // Hurdler catch foot (rightFoot) LOCKS solidly onto the floor during spring absorption & forward run-out pivot!
  const catchLate = evaluateActionDesignerFrame({
    action: running.params,
    u: 0.92,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: propH,
    propDepthMeters: propD,
  });
  const catchEarlyLimbs = computeActionLimbPositions(afterTouchdown, DEFAULT_CHARACTER_PIN_METRICS);
  const catchLateLimbs = computeActionLimbPositions(catchLate, DEFAULT_CHARACTER_PIN_METRICS);
  assert.ok(
    catchLate.rootOffsetZ - afterTouchdown.rootOffsetZ > 0.3,
    `pelvis must pivot forward over locked catch foot (deltaZ=${(catchLate.rootOffsetZ - afterTouchdown.rootOffsetZ).toFixed(3)})`
  );
  assert.ok(
    Math.abs(catchLateLimbs.rightFoot[2] - catchEarlyLimbs.rightFoot[2]) < 0.025,
    `catch foot must stay locked in Z during landing & run-out (${catchEarlyLimbs.rightFoot[2].toFixed(3)} -> ${catchLateLimbs.rightFoot[2].toFixed(3)})`
  );
  assert.ok(
    Math.abs(catchEarlyLimbs.rightFoot[1] - 0.03) < 0.04 && Math.abs(catchLateLimbs.rightFoot[1] - 0.03) < 0.04,
    `catch foot must stay flush on floor (${catchEarlyLimbs.rightFoot[1].toFixed(3)}, ${catchLateLimbs.rightFoot[1].toFixed(3)})`
  );
  assert.ok(
    afterTouchdown.autoGroundContacts.some((c) => c.limb === 'rightFoot' && c.kind === 'stance'),
    'Locked catch foot should show a subtle stance floor ring on landing'
  );

  // Finishes in an open split-stride running pose (NOT two feet side-by-side!) with spring impact compression
  const endLimbs = computeActionLimbPositions(runEnd, DEFAULT_CHARACTER_PIN_METRICS);
  assert.ok(
    endLimbs.leftFoot[2] - endLimbs.rightFoot[2] > 0.35,
    `Running Jump must finish in an open running stride, got foot deltaZ=${(endLimbs.leftFoot[2] - endLimbs.rightFoot[2]).toFixed(3)}`
  );
  assert.ok(runImpact.hipsOffsetY < -0.05, `expected spring landing hip compression, got ${runImpact.hipsOffsetY}`);
  assert.ok(runEnd.rootOffsetZ > propD * 0.5 + 0.5, `expected far-side run-out finish, got ${runEnd.rootOffsetZ}`);
});

test('Start Distance (approachDistance) shifts starting Z cleanly across obstacle and prop actions', () => {
  for (const id of ['stepOver', 'jumpOver', 'runningJump', 'standToSit', 'pickUp'] as const) {
    const preset = getActionPresetById(id);
    const closer = evaluateActionDesignerFrame({
      action: { ...preset.params, approachDistance: 0.2 },
      u: 0,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: preset.defaultPropHeight,
      propDepthMeters: preset.defaultPropDepth,
    });
    const further = evaluateActionDesignerFrame({
      action: { ...preset.params, approachDistance: 1.4 },
      u: 0,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: preset.defaultPropHeight,
      propDepthMeters: preset.defaultPropDepth,
    });
    assert.ok(
      Math.abs(further.rootOffsetZ) > Math.abs(closer.rootOffsetZ) + 0.8,
      `${id}: further Start Distance (${further.rootOffsetZ}) should be further from prop than closer (${closer.rootOffsetZ})`
    );
  }
});

test('computeSpringLandingImpulse produces damped compression, phase-lagged upper body whip, and zero settle at u=1', () => {
  const impact = computeSpringLandingImpulse(0.18, 1.0, 1.0);
  const late = computeSpringLandingImpulse(1.0, 1.0, 1.0);

  assert.ok(impact.hipsDip < -0.04, `expected hip compression on impact, got ${impact.hipsDip}`);
  assert.ok(impact.torsoWhipDeg > 4, `expected forward torso whip on impact, got ${impact.torsoWhipDeg}`);
  assert.ok(Math.abs(late.hipsDip) < 0.001, `expected spring hip drop to settle to 0 at u=1, got ${late.hipsDip}`);
  assert.ok(Math.abs(late.torsoWhipDeg) < 0.05, `expected spring torso pitch to settle to 0 at u=1, got ${late.torsoWhipDeg}`);
});

test('full-body sculpt deltas drive Head, Neck, Hips, Torso, Shoulders, Arms, Forearms, Wrists, Thighs, and Feet cleanly', () => {
  const throwPreset = getActionPresetById('throwObject');
  const base = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: 0.45,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });

  const sculpted = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: 0.45,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
    draftSculptDelta: {
      headPitch: 20,
      headYaw: -30,
      headRoll: 15,
      neckPitch: 10,
      neckYaw: 12,
      neckRoll: -8,
      hipsPitch: 14,
      hipsRoll: 11,
      torsoSideBend: 18,
      leadShoulderShrug: 22,
      leadShoulderFwdBack: 15,
      leadShoulderTilt: 9,
      leadArmSpread: 40,
      leadArmTwist: 35,
      leadForearmTwist: 50,
      leadForearmFlare: 25,
      leadWristBend: 30,
      leadWristTwist: -40,
      leadWristTilt: 20,
      trailThighSpread: 28,
      trailThighTwist: 18,
      trailFootTurn: 24,
      trailFootRoll: 16,
    },
  });

  // Head & Neck
  assert.ok(Math.abs(sculpted.bones.head[0] - base.bones.head[0] - 20) < 0.01);
  assert.ok(Math.abs(sculpted.bones.head[1] - base.bones.head[1] - -30) < 0.01);
  assert.ok(Math.abs(sculpted.bones.head[2] - base.bones.head[2] - 15) < 0.01);
  assert.ok(Math.abs(sculpted.bones.neck[0] - base.bones.neck[0] - 10) < 0.01);
  assert.ok(Math.abs(sculpted.bones.neck[1] - base.bones.neck[1] - 12) < 0.01);
  assert.ok(Math.abs(sculpted.bones.neck[2] - base.bones.neck[2] - -8) < 0.01);

  // Hips & Spine/Chest side bend
  assert.ok(Math.abs(sculpted.bones.hips[0] - base.bones.hips[0] - 14) < 0.01);
  assert.ok(Math.abs(sculpted.bones.hips[2] - base.bones.hips[2] - 11) < 0.01);
  const sideBendTotal =
    (sculpted.bones.spine[2] - base.bones.spine[2]) +
    (sculpted.bones.chest[2] - base.bones.chest[2]);
  assert.ok(Math.abs(sideBendTotal - 18) < 0.05, `expected total torsoSideBend ~18, got ${sideBendTotal}`);

  // Throw leadSide is 'right'
  assert.equal(throwPreset.params.leadSide, 'right');
  assert.ok(Math.abs(sculpted.bones.rightShoulder[2] - base.bones.rightShoulder[2]) >= 21.9);
  assert.ok(Math.abs(sculpted.bones.rightShoulder[1] - base.bones.rightShoulder[1]) >= 14.9);
  assert.ok(Math.abs(sculpted.bones.rightUpperArm[2] - base.bones.rightUpperArm[2]) >= 39.9);
  assert.ok(Math.abs(sculpted.bones.rightUpperArm[1] - base.bones.rightUpperArm[1]) >= 34.9);
  assert.ok(Math.abs(sculpted.bones.rightLowerArm[1] - base.bones.rightLowerArm[1]) >= 49.9);
  assert.ok(Math.abs(sculpted.bones.rightLowerArm[2] - base.bones.rightLowerArm[2]) >= 24.9);
  assert.ok(Math.abs(sculpted.bones.rightHand[0] - base.bones.rightHand[0] + 30) < 0.05);
  assert.ok(Math.abs(sculpted.bones.rightHand[1] - base.bones.rightHand[1]) >= 39.9);
  assert.ok(Math.abs(sculpted.bones.rightHand[2] - base.bones.rightHand[2]) >= 19.9);

  // Trail leg (left for right-handed throw)
  assert.ok(Math.abs(sculpted.bones.leftUpperLeg[2] - base.bones.leftUpperLeg[2]) >= 27.9);
  assert.ok(Math.abs(sculpted.bones.leftUpperLeg[1] - base.bones.leftUpperLeg[1]) >= 17.9);
  assert.ok(Math.abs(sculpted.bones.leftFoot[1] - base.bones.leftFoot[1]) >= 23.9);
  assert.ok(Math.abs(sculpted.bones.leftFoot[2] - base.bones.leftFoot[2]) >= 15.9);
});

test('throwObject animates hand grip-to-open by default and supports keyframed, draft, and baked hand poses', () => {
  const throwPreset = getActionPresetById('throwObject');

  // Default throw: right throwing hand grips tightly during wind-up (u=0.25) and opens wide at release (u=0.65)
  const windUp = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: 0.25,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });
  const release = evaluateActionDesignerFrame({
    action: throwPreset.params,
    u: 0.65,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });

  assert.ok(
    (windUp.resolvedHandPoses.right.fingerBend ?? 0) > 0.75,
    `expected tight grip during throw wind-up, got ${windUp.resolvedHandPoses.right.fingerBend}`
  );
  assert.ok(
    (release.resolvedHandPoses.right.fingerBend ?? 1) < 0.12,
    `expected open release hand after throw release, got ${release.resolvedHandPoses.right.fingerBend}`
  );

  // Keyframed hand poses interpolate smoothly between customKeys
  const keyedThrow = {
    ...throwPreset.params,
    customKeys: [
      {
        id: 'hk1',
        time: 0.2,
        delta: {},
        handPoses: {
          right: {
            wristBendDeg: -35,
            wristRotateDeg: 20,
            fingerBend: 0.95,
            thumbBend: 0.9,
            indexBend: 0.95,
            middleBend: 0.95,
            ringBend: 0.95,
            pinkyBend: 0.95,
            splay: -0.2,
          },
        },
      },
      {
        id: 'hk2',
        time: 0.6,
        delta: {},
        handPoses: {
          right: {
            wristBendDeg: 45,
            wristRotateDeg: -20,
            fingerBend: 0,
            thumbBend: 0,
            indexBend: 0,
            middleBend: 0,
            ringBend: 0,
            pinkyBend: 0,
            splay: 0.35,
          },
        },
      },
    ],
  };

  const mid = evaluateActionDesignerFrame({
    action: keyedThrow,
    u: 0.4,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });
  assert.ok(
    mid.resolvedHandPoses.right.fingerBend > 0.35 && mid.resolvedHandPoses.right.fingerBend < 0.6,
    `expected midpoint fingerBend ~0.475, got ${mid.resolvedHandPoses.right.fingerBend}`
  );
  assert.ok(
    Math.abs((mid.resolvedHandPoses.right.wristBendDeg ?? 0) - 5) < 3,
    `expected midpoint wristBendDeg ~5, got ${mid.resolvedHandPoses.right.wristBendDeg}`
  );

  // Live draftHandPoses overrides at playhead
  const drafted = evaluateActionDesignerFrame({
    action: keyedThrow,
    u: 0.4,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
    draftHandPoses: {
      left: {
        wristBendDeg: 22,
        wristRotateDeg: 15,
        fingerBend: 0.88,
        thumbBend: 0.1,
        indexBend: 0.9,
        middleBend: 0.9,
        ringBend: 0.9,
        pinkyBend: 0.9,
        splay: -0.3,
      },
    },
  });
  assert.ok(Math.abs((drafted.resolvedHandPoses.left.thumbBend ?? 0) - 0.1) < 0.01);
  assert.ok(Math.abs((drafted.resolvedHandPoses.left.indexBend ?? 0) - 0.9) < 0.01);
  assert.ok(Math.abs((drafted.handPoses.left?.splay ?? 0) - -0.3) < 0.01);

  // Baking preserves per-keyframe handPoses on CustomPoseKeyframes
  const baked = bakeActionDesignerToCustomPreset({
    id: 'act_throw_hand_test',
    name: 'Throw With Hands',
    action: keyedThrow,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
  });
  const kfAt20 = baked.preset.keyframes.find((kf) => Math.abs(kf.time - 0.2) < 0.005);
  const kfAt60 = baked.preset.keyframes.find((kf) => Math.abs(kf.time - 0.6) < 0.005);
  assert.ok(kfAt20?.handPoses?.right, 'baked keyframe at 20% preserves right handPoses');
  assert.ok(kfAt60?.handPoses?.right, 'baked keyframe at 60% preserves right handPoses');
  assert.ok(
    (kfAt20!.handPoses!.right!.indexBend ?? 0) > 0.85,
    `expected curled index at 20%, got ${kfAt20!.handPoses!.right!.indexBend}`
  );
  assert.ok(
    (kfAt60!.handPoses!.right!.indexBend ?? 1) < 0.1,
    `expected open index at 60%, got ${kfAt60!.handPoses!.right!.indexBend}`
  );
});

test('Action Designer wrist signs match rig convention, mirror cleanly across all 18 presets, and avoid climbOver/landing snaps', () => {
  const baseThrow = getActionPresetById('throwObject').params;
  const wristCheck = evaluateActionDesignerFrame({
    action: baseThrow,
    u: 0.5,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
    draftHandPoses: {
      left: {
        wristBendDeg: 20,
        wristRotateDeg: 15,
        wristTiltDeg: 10,
        fingerBend: 0.3,
        thumbBend: 0.2,
        indexBend: 0.3,
        middleBend: 0.3,
        ringBend: 0.3,
        pinkyBend: 0.3,
      },
      right: {
        wristBendDeg: 20,
        wristRotateDeg: 15,
        wristTiltDeg: 10,
        fingerBend: 0.3,
        thumbBend: 0.2,
        indexBend: 0.3,
        middleBend: 0.3,
        ringBend: 0.3,
        pinkyBend: 0.3,
      },
    },
  });
  // Rig convention: left = [-bend, +rot, +tilt], right = [-bend, -rot, -tilt]
  assert.deepEqual(wristCheck.bones.leftHand, [-20, 15, 10]);
  assert.deepEqual(wristCheck.bones.rightHand, [-20, -15, -10]);

  // Sculpt wrist twist/bend uses same rig convention
  const sculptCheck = evaluateActionDesignerFrame({
    action: { ...baseThrow, leadSide: 'right' },
    u: 0.5,
    metrics: DEFAULT_CHARACTER_PIN_METRICS,
    propHeightMeters: 0.24,
    propDepthMeters: 0.24,
    draftSculptDelta: { leadWristBend: 25, leadWristTwist: 18, leadWristTilt: 12 },
    draftHandPoses: {
      right: {
        wristBendDeg: 0,
        wristRotateDeg: 0,
        wristTiltDeg: 0,
        fingerBend: 0.2,
        thumbBend: 0.2,
        indexBend: 0.2,
        middleBend: 0.2,
        ringBend: 0.2,
        pinkyBend: 0.2,
      },
    },
  });
  assert.deepEqual(sculptCheck.bones.rightHand, [-25, -18, -12]);

  // Every preset mirrors L/R antisymmetrically and keeps climbOver arms/knees in safe anatomical range
  for (const preset of STORY_ACTION_DESIGNER_PRESETS) {
    const f = evaluateActionDesignerFrame({
      action: preset.params,
      u: 0.5,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: Math.max(0.1, preset.defaultPropHeight),
      propDepthMeters: Math.max(0.2, preset.defaultPropDepth),
      mirror: false,
    });
    const fm = evaluateActionDesignerFrame({
      action: preset.params,
      u: 0.5,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: Math.max(0.1, preset.defaultPropHeight),
      propDepthMeters: Math.max(0.2, preset.defaultPropDepth),
      mirror: true,
    });
    for (const [lb, rb] of [
      ['leftUpperArm', 'rightUpperArm'],
      ['leftLowerArm', 'rightLowerArm'],
      ['leftUpperLeg', 'rightUpperLeg'],
      ['leftLowerLeg', 'rightLowerLeg'],
      ['leftFoot', 'rightFoot'],
      ['leftHand', 'rightHand'],
    ] as const) {
      const a = f.bones[lb] ?? [0, 0, 0];
      const b = fm.bones[rb] ?? [0, 0, 0];
      assert.ok(
        Math.abs(a[0] - b[0]) < 0.35 && Math.abs(a[1] + b[1]) < 0.35 && Math.abs(a[2] + b[2]) < 0.35,
        `${preset.id} mirror mismatch on ${lb}<->${rb}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`
      );
    }
  }

  // climbOver must never double-add arm elevation past -140° or snap knee > 10° in one 0.01 step
  const climb = getActionPresetById('climbOver');
  let prevKnee = 0;
  for (let i = 0; i <= 100; i++) {
    const f = evaluateActionDesignerFrame({
      action: climb.params,
      u: i / 100,
      metrics: DEFAULT_CHARACTER_PIN_METRICS,
      propHeightMeters: climb.defaultPropHeight,
      propDepthMeters: climb.defaultPropDepth,
    });
    assert.ok((f.bones.leftUpperArm?.[0] ?? 0) >= -140, `climbOver arm too far back: ${f.bones.leftUpperArm?.[0]}`);
    const k = f.bones.leftLowerLeg?.[0] ?? 0;
    assert.ok(k >= 0 && k <= 135, `climbOver knee out of safe range: ${k}`);
    if (i > 0) {
      assert.ok(Math.abs(k - prevKnee) < 10, `climbOver knee snapped at u=${i / 100}: ${prevKnee} -> ${k}`);
    }
    prevKnee = k;
  }

  // Spring landing onset ramps smoothly from zero
  const impact0 = computeSpringLandingImpulse(0, 1, 1.25);
  const impact01 = computeSpringLandingImpulse(0.01, 1, 1.25);
  assert.equal(impact0.kneeFlexDeg, 0);
  assert.ok(impact01.kneeFlexDeg < 2.0, `landing spring jumped too sharply at recovU=0.01: ${impact01.kneeFlexDeg}`);
});

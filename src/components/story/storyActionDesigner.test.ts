import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STORY_ACTION_DESIGNER_PRESETS,
  analyzeActionFit,
  bakeActionDesignerToCustomPreset,
  computeActionLimbPositions,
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

test('evaluateActionDesignerFrame produces valid finite bone poses for all 16 presets', () => {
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


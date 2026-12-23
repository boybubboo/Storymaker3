import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyJawCalibrationToFaceParams,
  applyJawCalibrationToMouthShape,
  hasJawCalibration,
  remapNormalizedJawToRaw,
  resolveJawCalibration,
  updateJawCalibrationStop,
} from './jawCalibration';
import { DEFAULT_FACE, NEUTRAL_MOUTH, type MouthShape } from './voiceDirector';

const approx = (a: number, b: number, eps = 1e-3, msg?: string) => {
  assert.ok(Math.abs(a - b) <= eps, `${msg ?? 'mismatch'}: expected ${a} ≈ ${b}`);
};

test('uncustomized jaw calibration is an identity transform', () => {
  assert.equal(hasJawCalibration(undefined), false);
  assert.equal(hasJawCalibration({}), false);
  const resolved = resolveJawCalibration(undefined);
  assert.equal(resolved.active, false);
  assert.equal(resolved.maxOpenLimit, undefined);
  assert.equal(resolved.maxCloseLimit, undefined);
  approx(remapNormalizedJawToRaw(-1, undefined), -1);
  approx(remapNormalizedJawToRaw(0, undefined), 0);
  approx(remapNormalizedJawToRaw(0.85, undefined), 0.85);
});

test('saved close, rest, and open positions become the new normalized [-1..0..+1] jaw spectrum', () => {
  const cal = { closePos: -0.35, restPos: -0.05, openPos: 0.65 };
  assert.equal(hasJawCalibration(cal), true);
  const resolved = resolveJawCalibration(cal);
  assert.equal(resolved.active, true);
  approx(resolved.closePos, -0.35);
  approx(resolved.restPos, -0.05);
  approx(resolved.openPos, 0.65);
  approx(resolved.maxOpenLimit!, 0.65);
  approx(resolved.maxCloseLimit!, 0.35);

  // Key stops map exactly
  approx(remapNormalizedJawToRaw(-1, cal), -0.35, 1e-3, 'full close');
  approx(remapNormalizedJawToRaw(-0.5, cal), -0.20, 1e-3, 'half close');
  approx(remapNormalizedJawToRaw(0, cal), -0.05, 1e-3, 'rest');
  approx(remapNormalizedJawToRaw(0.5, cal), 0.30, 1e-3, 'half open');
  approx(remapNormalizedJawToRaw(1, cal), 0.65, 1e-3, 'full open');

  // Over-driven presets (>1 or <-1) are hard-capped at calibrated limits
  approx(remapNormalizedJawToRaw(1.4, cal), 0.65, 1e-3, 'over-open capped');
  approx(remapNormalizedJawToRaw(-1.3, cal), -0.35, 1e-3, 'over-close capped');
});

test('applyJawCalibrationToMouthShape prevents MBP over-closing and AA over-opening', () => {
  const cal = { closePos: -0.3, restPos: 0, openPos: 0.55 };

  // M/B/P preset has openAh=0, close=1 -> maps safely to closePos=-0.3 and close=0.3 (never 1.0)
  const mbp: MouthShape = { ...NEUTRAL_MOUTH, openAh: 0, close: 1 };
  const mappedMbp = applyJawCalibrationToMouthShape(mbp, cal);
  approx(mappedMbp.openAh, -0.3, 1e-3, 'MBP openAh');
  approx(mappedMbp.close, 0.3, 1e-3, 'MBP close capped to prevent jaw overlap');

  // Wide AA preset with openAh=1.2 -> capped strictly at openPos=0.55
  const aa: MouthShape = { ...NEUTRAL_MOUTH, openAh: 1.2, close: 0, jawBoneAmount: 1.1 };
  const mappedAa = applyJawCalibrationToMouthShape(aa, cal);
  approx(mappedAa.openAh, 0.55, 1e-3, 'AA openAh capped');
  approx(mappedAa.jawBoneAmount ?? 0, 0.55, 1e-3, 'AA jawBoneAmount capped');
  approx(mappedAa.close, 0, 1e-3, 'AA close cleared');
});

test('applyJawCalibrationToFaceParams remaps expression mouthOpen and caps mouthClose', () => {
  const cal = { closePos: -0.25, restPos: 0.05, openPos: 0.6 };

  const surprised = applyJawCalibrationToFaceParams(
    { ...DEFAULT_FACE, mouthOpen: 1.1, mouthClose: 0, attachMouth: true },
    cal
  );
  approx(surprised.mouthOpen ?? 0, 0.6, 1e-3, 'surprised mouthOpen capped at openPos');

  const sealed = applyJawCalibrationToFaceParams(
    { ...DEFAULT_FACE, mouthOpen: 0, mouthClose: 1, attachMouth: true },
    cal
  );
  approx(sealed.mouthOpen ?? 0, -0.25, 1e-3, 'sealed expression maps to closePos');
  approx(sealed.mouthClose ?? 0, 0.25, 1e-3, 'sealed mouthClose capped');

  // Neutral expression (0) maps to calibrated restPos
  const neutral = applyJawCalibrationToFaceParams(
    { ...DEFAULT_FACE, mouthOpen: 0, mouthClose: 0, attachMouth: true },
    cal
  );
  approx(neutral.mouthOpen ?? 0, 0.05, 1e-3, 'neutral maps to calibrated restPos');
});

test('updateJawCalibrationStop keeps closePos <= restPos <= openPos when updated in any order', () => {
  let cal = updateJawCalibrationStop(undefined, 'open', 0.5);
  cal = updateJawCalibrationStop(cal, 'rest', 0.1);
  cal = updateJawCalibrationStop(cal, 'close', -0.3);
  approx(cal.closePos!, -0.3);
  approx(cal.restPos!, 0.1);
  approx(cal.openPos!, 0.5);

  // Moving close above rest pulls rest up so bounds never invert
  cal = updateJawCalibrationStop(cal, 'close', 0.2);
  approx(cal.closePos!, 0.2);
  approx(cal.restPos!, 0.2);
  approx(cal.openPos!, 0.5);
});

test('positive jaw open steps fade close linearly rather than dropping prematurely', () => {
  const cal = { closePos: -0.4, restPos: 0, openPos: 0.8 };
  const steps = [0.25, 0.5, 0.75, 1.0];
  const expected = [0.3, 0.2, 0.1, 0];

  for (let i = 0; i < steps.length; i++) {
    const mappedShape = applyJawCalibrationToMouthShape(
      { ...NEUTRAL_MOUTH, openAh: steps[i], close: 1 },
      cal
    );
    approx(mappedShape.close, expected[i], 1e-3, `shape close at ${steps[i]}`);

    const mappedFace = applyJawCalibrationToFaceParams(
      { ...DEFAULT_FACE, mouthOpen: steps[i], mouthClose: 1, attachMouth: true },
      cal
    );
    approx(mappedFace.mouthClose ?? 0, expected[i], 1e-3, `face mouthClose at ${steps[i]}`);
  }
});


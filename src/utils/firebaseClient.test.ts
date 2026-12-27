import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampString,
  decodeFirestoreSafeValue,
  encodeFirestoreSafeValue,
  toSafeFirestoreDocId,
} from './firebaseClient';

test('toSafeFirestoreDocId preserves valid IDs and normalizes invalid legacy IDs', () => {
  assert.equal(toSafeFirestoreDocId('proj_abc-123'), 'proj_abc-123');
  const weird = toSafeFirestoreDocId('hero.rig:v2 (final)/mesh');
  assert.match(weird, /^[a-zA-Z0-9_-]+$/);
  assert.ok(weird.length >= 1 && weird.length <= 128);
  assert.equal(weird, toSafeFirestoreDocId('hero.rig:v2 (final)/mesh'));
});

test('encodeFirestoreSafeValue / decodeFirestoreSafeValue losslessly handles nested arrays and undefined fields', () => {
  const sample = {
    name: 'Hero Path',
    omitted: undefined,
    points: [
      [0, 1.5, -2],
      [3.25, 0, 4],
    ],
    strokes: [
      [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
    ],
    badNum: Number.NaN,
    nested: {
      ok: true,
      skip: undefined,
    },
  };

  const encoded = encodeFirestoreSafeValue(sample) as Record<string, unknown>;
  assert.equal('omitted' in encoded, false);
  assert.equal((encoded.nested as Record<string, unknown>).ok, true);
  assert.equal('skip' in (encoded.nested as Record<string, unknown>), false);
  assert.equal(encoded.badNum, 0);

  // Verify no direct nested arrays remain anywhere in encoded structure
  const checkNoNestedArrays = (val: unknown) => {
    if (Array.isArray(val)) {
      for (const item of val) {
        assert.equal(Array.isArray(item), false, 'Nested array must be wrapped for Firestore');
        checkNoNestedArrays(item);
      }
    } else if (val && typeof val === 'object') {
      for (const v of Object.values(val as Record<string, unknown>)) {
        checkNoNestedArrays(v);
      }
    }
  };
  checkNoNestedArrays(encoded);

  const decoded = decodeFirestoreSafeValue<typeof sample>(encoded);
  assert.deepEqual(decoded.points, sample.points);
  assert.deepEqual(decoded.strokes, sample.strokes);
  assert.equal(decoded.name, 'Hero Path');
});

test('clampString enforces blueprint maxLength', () => {
  assert.equal(clampString('abcdef', 4), 'abcd');
  assert.equal(clampString(undefined, 10, 'fallback'), 'fallback');
});

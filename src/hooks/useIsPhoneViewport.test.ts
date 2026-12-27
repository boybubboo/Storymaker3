import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHONE_VIEWPORT_MAX_WIDTH,
  resolveIsPhoneViewport,
} from './useIsPhoneViewport.ts';

test('resolveIsPhoneViewport enables mobile layout for iPhone widths only', () => {
  assert.equal(PHONE_VIEWPORT_MAX_WIDTH, 767);
  assert.equal(resolveIsPhoneViewport(375), true); // iPhone SE / mini
  assert.equal(resolveIsPhoneViewport(390), true); // iPhone 14/15/16
  assert.equal(resolveIsPhoneViewport(430), true); // iPhone Pro Max
  assert.equal(resolveIsPhoneViewport(767), true); // max phone boundary
});

test('resolveIsPhoneViewport leaves iPad and desktop untouched', () => {
  assert.equal(resolveIsPhoneViewport(768), false); // iPad portrait
  assert.equal(resolveIsPhoneViewport(820), false); // iPad Air portrait
  assert.equal(resolveIsPhoneViewport(1024), false); // iPad Pro / laptop
  assert.equal(resolveIsPhoneViewport(1440), false); // desktop
  assert.equal(resolveIsPhoneViewport(0), false);
});

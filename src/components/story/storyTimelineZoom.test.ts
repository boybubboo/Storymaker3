import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimelineRulerTicks,
  MAX_TIMELINE_ZOOM,
  MIN_TIMELINE_ZOOM,
  sliderPctToTimelineZoom,
  timelineZoomToSliderPct,
} from './storyTimelineZoom';

test('timeline zoom slider converts smoothly and round-trips between 1x and 32x', () => {
  assert.equal(sliderPctToTimelineZoom(0), MIN_TIMELINE_ZOOM);
  assert.equal(sliderPctToTimelineZoom(100), MAX_TIMELINE_ZOOM);

  const mid = sliderPctToTimelineZoom(50);
  assert.ok(mid > 5 && mid < 6.5, `50% slider should sit near geometric mean ~5.66x (got ${mid})`);

  for (const z of [1, 2, 4, 8, 16, 24, 32]) {
    const pct = timelineZoomToSliderPct(z);
    const back = sliderPctToTimelineZoom(pct);
    assert.ok(Math.abs(back - z) <= 0.1, `round-trip ${z} -> ${pct}% -> ${back}`);
  }
});

test('buildTimelineRulerTicks scales subdivision density smoothly up to 32x zoom', () => {
  const ticks1x = buildTimelineRulerTicks(18, 540, 1);
  const ticks16x = buildTimelineRulerTicks(18, 540, 16);
  const ticks32x = buildTimelineRulerTicks(18, 540, 32);

  assert.ok(ticks16x.length > ticks1x.length * 4, `Expected much finer ticks at 16x (${ticks16x.length} vs ${ticks1x.length})`);
  assert.ok(ticks32x.length >= ticks16x.length, 'Expected 32x ticks at least as fine as 16x');
  assert.ok(ticks32x.length <= 245, `Tick count should stay bounded for smooth DOM rendering (${ticks32x.length})`);
  assert.ok(ticks32x[1].label.includes('f)'), 'Zoomed ruler ticks should include frame numbers');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDefaultFxEmitterConfig } from '../../data/fxEmitterPresets';
import { getStoryFxCatalogItem } from '../../data/storyFxCatalog';
import type { StoryFxLayer } from '../../types/maker';
import { FxEmitterRuntime } from './fxEmitterRuntime';
import {
  applyFireTemperatureToLayers,
  applyFlameHeightToLayers,
  computeDeterministicGlowLightState,
  findPrimaryGlowLayer,
  FIRE_TEMPERATURE_PRESETS,
  hasFireLayers,
  hasFireOrGlowLayers,
  resolveDefaultGlowLightDistance,
  resolveDefaultGlowLightFlicker,
  resolveDefaultGlowLightIntensity,
  resolveGlowLightRgb,
} from './fxLookHelpers';

test('applyFireTemperatureToLayers re-themes flame, ember, and linked glow tint while keeping smoke untouched', () => {
  const campfire = getStoryFxCatalogItem('story_fx_campfire');
  assert.ok(campfire, 'Campfire catalog item must exist');

  const layers: StoryFxLayer[] = campfire.layers.map((l) => ({
    ...l,
    config: { ...l.config },
  }));

  const blue = FIRE_TEMPERATURE_PRESETS.find((t) => t.id === 'blueFlame')!;
  const smokeBeforeStart = layers.find((l) => l.id === 'smoke')!.config.startColor;
  const smokeBeforeEnd = layers.find((l) => l.id === 'smoke')!.config.endColor;

  const updated = applyFireTemperatureToLayers(layers, blue.id);
  const flames = updated.find((l) => l.id === 'flames')!;
  const embers = updated.find((l) => l.id === 'embers')!;
  const smoke = updated.find((l) => l.id === 'smoke')!;

  assert.equal(flames.config.startColor, blue.flameStart);
  assert.equal(flames.config.endColor, blue.flameEnd);
  assert.equal(flames.config.glowLightColor, blue.lightColor);
  assert.equal(embers.config.startColor, blue.emberStart);
  assert.equal(embers.config.endColor, blue.emberEnd);
  assert.equal(embers.config.glowLightColor, undefined);
  assert.equal(smoke.config.startColor, smokeBeforeStart);
  assert.equal(smoke.config.endColor, smokeBeforeEnd);
});

test('applyFlameHeightToLayers clamps height scale and leaves non-flame layers untouched', () => {
  const campfire = getStoryFxCatalogItem('story_fx_campfire')!;
  const layers: StoryFxLayer[] = campfire.layers.map((l) => ({
    ...l,
    config: { ...l.config },
  }));

  const tall = applyFlameHeightToLayers(layers, 4.2);
  assert.equal(tall.find((l) => l.id === 'flames')!.config.flameHeightScale, 2.5);
  assert.equal(tall.find((l) => l.id === 'embers')!.config.flameHeightScale, undefined);
  assert.equal(tall.find((l) => l.id === 'smoke')!.config.flameHeightScale, undefined);

  const low = applyFlameHeightToLayers(layers, 0.1);
  assert.equal(low.find((l) => l.id === 'flames')!.config.flameHeightScale, 0.35);
});

test('computeDeterministicGlowLightState is deterministic, respects cue envelope, and de-syncs across seeds', () => {
  const cfg = {
    ...createDefaultFxEmitterConfig('fire'),
    glowLightEnabled: true,
    glowLightIntensity: 3.0,
    glowLightDistance: 9.5,
    glowLightFlicker: 0.6,
  };

  const a1 = computeDeterministicGlowLightState({
    elapsed: 4.25,
    seedPhase: 2.1,
    cfg,
    envelopeStrength: 1,
  });
  const a2 = computeDeterministicGlowLightState({
    elapsed: 4.25,
    seedPhase: 2.1,
    cfg,
    envelopeStrength: 1,
  });
  assert.deepEqual(a1, a2, 'Same inputs must yield bit-identical light sample for scrub/export parity');
  assert.equal(a1.distance, 9.5);
  assert.ok(a1.intensity > 0);

  const b = computeDeterministicGlowLightState({
    elapsed: 4.25,
    seedPhase: 7.9,
    cfg,
    envelopeStrength: 1,
  });
  assert.notEqual(a1.intensity, b.intensity, 'Adjacent campfires with different seeds should not flicker in lockstep');

  const muted = computeDeterministicGlowLightState({
    elapsed: 4.25,
    seedPhase: 2.1,
    cfg,
    envelopeStrength: 0,
  });
  assert.equal(muted.intensity, 0);

  const steady = computeDeterministicGlowLightState({
    elapsed: 4.25,
    seedPhase: 2.1,
    cfg: { ...cfg, glowLightFlicker: 0 },
    envelopeStrength: 0.5,
  });
  assert.equal(steady.intensity, 1.5);
  assert.equal(steady.swayOffset[0], 0);
  assert.equal(steady.swayOffset[2], 0);
});

test('resolveGlowLightRgb uses custom tint override or warm-weighted start/end blend', () => {
  const override = resolveGlowLightRgb('#FFFFFF', '#000000', '#336699');
  assert.ok(Math.abs(override[0] - 0x33 / 255) < 1e-4);
  assert.ok(Math.abs(override[1] - 0x66 / 255) < 1e-4);
  assert.ok(Math.abs(override[2] - 0x99 / 255) < 1e-4);

  const blended = resolveGlowLightRgb('#FFFFFF', '#000000');
  assert.ok(Math.abs(blended[0] - 0.42) < 1e-4);
});

test('Story FX glow presets ship with tuned non-zero glow light defaults and layer detection', () => {
  for (const id of [
    'story_fx_campfire',
    'story_fx_fireplace',
    'story_fx_lantern_embers',
    'story_fx_fairy_glitter',
    'story_fx_fireflies',
  ]) {
    const item = getStoryFxCatalogItem(id);
    assert.ok(item, `${id} catalog preset missing`);
    const layers: StoryFxLayer[] = item.layers.map((l) => ({
      ...l,
      config: { ...l.config },
    }));
    assert.equal(hasFireOrGlowLayers(layers), true);
    const primary = findPrimaryGlowLayer(layers);
    assert.ok(primary, `${id} must expose a primary glow layer`);
    assert.equal(primary.config.glowLightEnabled, true);
    assert.ok(resolveDefaultGlowLightIntensity(primary.config) > 0);
    assert.ok(resolveDefaultGlowLightDistance(primary.config) >= 4);
    assert.ok(resolveDefaultGlowLightFlicker(primary.config) > 0);
  }

  const campfireLayers = getStoryFxCatalogItem('story_fx_campfire')!.layers;
  assert.equal(hasFireLayers(campfireLayers), true);
  assert.equal(hasFireLayers(getStoryFxCatalogItem('story_fx_fireflies')!.layers), false);
});

import * as WebGPU from 'three/webgpu';

function withMockCanvasDocument<T>(fn: () => T): T {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    clearRect: noop,
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    arc: noop,
    ellipse: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    createRadialGradient: () => gradStub,
    createLinearGradient: () => gradStub,
    fillStyle: '#fff',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '16px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
  };
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 128,
      height: 128,
      getContext: () => ctxStub,
    }),
  };
  try {
    return fn();
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  }
}

test('FxEmitterRuntime manages shadow-free PointLight, timeline cue fade-out, flameHeightScale, and compiles TSL WGSL/GLSL shaders for fire, smoke, and sparks', () => {
  withMockCanvasDocument(() => {
    const fireCfg = createDefaultFxEmitterConfig('fire');
    const fireRt = new FxEmitterRuntime(fireCfg, 'test-fire-1', false);
    const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    cam.position.set(0, 2, 5);
    cam.updateMatrixWorld();

    const findPointLight = (group: THREE.Group): THREE.PointLight | null => {
      let found: THREE.PointLight | null = null;
      group.traverse((obj) => {
        if ((obj as THREE.PointLight).isPointLight) {
          found = obj as THREE.PointLight;
        }
      });
      return found;
    };

    const light = findPointLight(fireRt.group);
    assert.ok(light, 'Fire preset should mount a dynamic PointLight');
    assert.equal(light.castShadow, false, 'Glow light must never cast shadows for mobile/web performance');
    assert.equal(light.userData.ignoreInHierarchy, true);
    assert.ok(light.intensity > 0);

    // Live Flame Height update scales volumetric fire core without errors
    fireRt.updateConfig({ ...fireCfg, flameHeightScale: 1.8 });
    fireRt.update(0.1, cam);
    const coreGroup = fireRt.group.getObjectByName('VolumetricFireCore');
    assert.ok(coreGroup, 'VolumetricFireCore group should exist on fire preset');
    assert.ok(coreGroup.scale.y > 1.7, `Expected scaled flame height, got ${coreGroup.scale.y}`);

    // Verify upgraded TSL shaders compile to valid WGSL & GLSL for fire, smoke, and sparks
    const smokeRt = new FxEmitterRuntime(createDefaultFxEmitterConfig('smoke'), 'test-smoke-1', false);
    const sparksRt = new FxEmitterRuntime(createDefaultFxEmitterConfig('sparks'), 'test-sparks-1', false);
    for (let i = 0; i < 5; i++) {
      smokeRt.update(0.04, cam);
      sparksRt.update(0.04, cam);
    }

    const fakeCanvas = { width: 1, height: 1, style: {}, addEventListener: () => {} };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const renderer: any = new WebGPU.WebGPURenderer({ canvas: fakeCanvas as any });
    renderer.hasFeature = () => false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    renderer._bindings = { getSharedBindGroup: (g: any) => g };
    renderer.backend.isWebGPUBackend = true;
    renderer.backend.compatibilityMode = false;

    const testCompile = (label: string, mesh: THREE.Mesh) => {
      const scene = new THREE.Scene();
      scene.add(mesh);
      for (const [lang, BuilderCls] of [
        ['WGSL', WebGPU.WGSLNodeBuilder],
        ['GLSL', WebGPU.GLSLNodeBuilder],
      ] as const) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const builder: any = new BuilderCls(mesh, renderer);
        builder.getUniformBufferLimit = () => 65536;
        builder.material = mesh.material;
        builder.scene = scene;
        builder.camera = cam;
        builder.build();
        assert.ok((builder.fragmentShader as string).length > 200, `${label} ${lang} fragment shader built`);
        assert.ok(!(builder.fragmentShader as string).includes('undefined'), `${label} ${lang} clean fragment`);
      }
      scene.remove(mesh);
    };

    const firstMesh = (root: THREE.Object3D): THREE.Mesh => {
      let found: THREE.Mesh | null = null;
      root.traverse((o) => {
        if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
      });
      assert.ok(found, 'Expected mesh in FX runtime');
      return found;
    };

    testCompile('fire', firstMesh(fireRt.group));
    testCompile('volumetricFireCore', firstMesh(coreGroup));
    testCompile('smoke', firstMesh(smokeRt.group));
    testCompile('sparks', firstMesh(sparksRt.group));

    // Timeline Cue exit fades linked PointLight out smoothly toward 0
    fireRt.setExternalEmitEnabled(false);
    for (let i = 0; i < 30; i++) {
      fireRt.update(0.05, cam);
    }
    assert.ok(
      light.intensity < 0.001,
      `Muted / out-of-window emitter must fade its PointLight near zero (got ${light.intensity})`
    );

    // Toggle glowLightEnabled off removes light cleanly
    fireRt.updateConfig({ ...fireCfg, glowLightEnabled: false });
    assert.equal(findPointLight(fireRt.group), null);

    fireRt.dispose();
    smokeRt.dispose();
    sparksRt.dispose();
  });
});

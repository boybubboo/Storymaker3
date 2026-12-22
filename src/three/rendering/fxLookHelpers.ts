import type {
  FxEmitterConfig,
  FxEmitterPresetId,
  StoryFxLayer,
} from '../../types/maker';

export type FireTemperatureId =
  | 'campfireGold'
  | 'cozyHearth'
  | 'torchAmber'
  | 'blueFlame'
  | 'arcaneViolet'
  | 'wildfireEmerald';

export interface FireTemperaturePreset {
  id: FireTemperatureId;
  label: string;
  flameStart: string;
  flameEnd: string;
  emberStart: string;
  emberEnd: string;
  lightColor: string;
  swatchGradient: [string, string];
}

export const FIRE_TEMPERATURE_PRESETS: FireTemperaturePreset[] = [
  {
    id: 'campfireGold',
    label: 'Campfire Gold',
    flameStart: '#FFF3B0',
    flameEnd: '#EA580C',
    emberStart: '#FEF08A',
    emberEnd: '#F97316',
    lightColor: '#FF9E44',
    swatchGradient: ['#FFF3B0', '#EA580C'],
  },
  {
    id: 'cozyHearth',
    label: 'Cozy Hearth',
    flameStart: '#FEF3C7',
    flameEnd: '#D97706',
    emberStart: '#FDE68A',
    emberEnd: '#B45309',
    lightColor: '#FFB35C',
    swatchGradient: ['#FEF3C7', '#D97706'],
  },
  {
    id: 'torchAmber',
    label: 'Deep Crimson',
    flameStart: '#FDE047',
    flameEnd: '#DC2626',
    emberStart: '#FDBA74',
    emberEnd: '#B91C1C',
    lightColor: '#FF6B2B',
    swatchGradient: ['#FDE047', '#DC2626'],
  },
  {
    id: 'blueFlame',
    label: 'Azure Gas',
    flameStart: '#E0F2FE',
    flameEnd: '#2563EB',
    emberStart: '#BAE6FD',
    emberEnd: '#0EA5E9',
    lightColor: '#60A5FA',
    swatchGradient: ['#E0F2FE', '#2563EB'],
  },
  {
    id: 'arcaneViolet',
    label: 'Arcane Violet',
    flameStart: '#FAE8FF',
    flameEnd: '#9333EA',
    emberStart: '#F5D0FE',
    emberEnd: '#A855F7',
    lightColor: '#C084FC',
    swatchGradient: ['#FAE8FF', '#9333EA'],
  },
  {
    id: 'wildfireEmerald',
    label: 'Woodland Jade',
    flameStart: '#ECFCCB',
    flameEnd: '#16A34A',
    emberStart: '#BEF264',
    emberEnd: '#22C55E',
    lightColor: '#4ADE80',
    swatchGradient: ['#ECFCCB', '#16A34A'],
  },
];

const FLAME_PRESETS = new Set<FxEmitterPresetId>([
  'fire',
  'dragonFireBreath',
  'fireball',
  'flamePillar',
]);

const EMBER_OR_GLOW_PRESETS = new Set<FxEmitterPresetId>([
  'sparks',
  'combatSparks',
  'magic',
  'magicSparkleDust',
  'fireflies',
  'forestSpores',
  'healGlowRing',
  'shootingStars',
  'auroraWisps',
]);

export function isFlamePreset(preset: FxEmitterPresetId): boolean {
  return FLAME_PRESETS.has(preset);
}

export function isFireOrGlowPreset(preset: FxEmitterPresetId): boolean {
  return FLAME_PRESETS.has(preset) || EMBER_OR_GLOW_PRESETS.has(preset);
}

export function findPrimaryGlowLayer(layers: StoryFxLayer[]): StoryFxLayer | null {
  if (layers.length === 0) return null;
  const explicitlyLinked = layers.find((l) => l.config.glowLightEnabled);
  if (explicitlyLinked) return explicitlyLinked;
  const flameLayer = layers.find((l) => isFlamePreset(l.config.preset));
  if (flameLayer) return flameLayer;
  const glowLayer = layers.find((l) => isFireOrGlowPreset(l.config.preset));
  return glowLayer ?? null;
}

export function hasFireLayers(layers: StoryFxLayer[]): boolean {
  return layers.some((l) => isFlamePreset(l.config.preset));
}

export function hasFireOrGlowLayers(layers: StoryFxLayer[]): boolean {
  return layers.some((l) => isFireOrGlowPreset(l.config.preset));
}

export function resolveDefaultGlowLightIntensity(cfg: FxEmitterConfig): number {
  if (cfg.glowLightIntensity !== undefined) {
    return Math.max(0, Math.min(8, cfg.glowLightIntensity));
  }
  if (cfg.preset === 'fire' || cfg.preset === 'dragonFireBreath') return 2.5;
  if (cfg.preset === 'fireflies') return 1.0;
  return 1.6;
}

export function resolveDefaultGlowLightDistance(cfg: FxEmitterConfig): number {
  if (cfg.glowLightDistance !== undefined) {
    return Math.max(1, Math.min(24, cfg.glowLightDistance));
  }
  if (cfg.preset === 'fire' || cfg.preset === 'dragonFireBreath') return 8.5;
  if (cfg.preset === 'fireflies') return 5.5;
  return 6.0;
}

export function resolveDefaultGlowLightFlicker(cfg: FxEmitterConfig): number {
  if (cfg.glowLightFlicker !== undefined) {
    return Math.max(0, Math.min(1.5, cfg.glowLightFlicker));
  }
  if (cfg.preset === 'fire' || cfg.preset === 'dragonFireBreath') return 0.45;
  if (cfg.preset === 'sparks' || cfg.preset === 'combatSparks') return 0.3;
  return 0.18;
}

export function applyFireTemperatureToLayers(
  layers: StoryFxLayer[],
  tempId: FireTemperatureId
): StoryFxLayer[] {
  const preset = FIRE_TEMPERATURE_PRESETS.find((t) => t.id === tempId);
  if (!preset) return layers;

  return layers.map((layer) => {
    const p = layer.config.preset;
    if (isFlamePreset(p)) {
      return {
        ...layer,
        config: {
          ...layer.config,
          startColor: preset.flameStart,
          endColor: preset.flameEnd,
          ...(layer.config.glowLightEnabled ? { glowLightColor: preset.lightColor } : {}),
        },
      };
    }
    if (isFireOrGlowPreset(p)) {
      return {
        ...layer,
        config: {
          ...layer.config,
          startColor: preset.emberStart,
          endColor: preset.emberEnd,
          ...(layer.config.glowLightEnabled ? { glowLightColor: preset.lightColor } : {}),
        },
      };
    }
    return layer;
  });
}

export function applyFlameHeightToLayers(
  layers: StoryFxLayer[],
  flameHeightScale: number
): StoryFxLayer[] {
  const clamped = Math.max(0.35, Math.min(2.5, flameHeightScale));
  return layers.map((layer) => {
    if (!isFlamePreset(layer.config.preset)) return layer;
    return {
      ...layer,
      config: {
        ...layer.config,
        flameHeightScale: Number(clamped.toFixed(2)),
      },
    };
  });
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  } else if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [1, 0.65, 0.28];
}

export function resolveGlowLightRgb(
  startColor: string,
  endColor: string,
  overrideColor?: string
): [number, number, number] {
  if (overrideColor && overrideColor.trim()) {
    return parseHexRgb(overrideColor);
  }
  const [sr, sg, sb] = parseHexRgb(startColor);
  const [er, eg, eb] = parseHexRgb(endColor);
  // Warm/rich midpoint leaning toward the vibrant body tint so the light saturates nicely
  return [
    Math.min(1, sr * 0.42 + er * 0.58),
    Math.min(1, sg * 0.42 + eg * 0.58),
    Math.min(1, sb * 0.42 + eb * 0.58),
  ];
}

export interface GlowLightSample {
  intensity: number;
  distance: number;
  rgb: [number, number, number];
  swayOffset: [number, number, number];
}

/**
 * Deterministic flickering PointLight curve driven solely by runtime elapsed time & seed.
 * Guarantees scrubbing, pausing, live playback, and offline video export stay identical.
 */
export function computeDeterministicGlowLightState(params: {
  elapsed: number;
  seedPhase: number;
  cfg: FxEmitterConfig;
  envelopeStrength: number;
}): GlowLightSample {
  const { elapsed, seedPhase, cfg, envelopeStrength } = params;
  const baseIntensity = resolveDefaultGlowLightIntensity(cfg);
  const distance = resolveDefaultGlowLightDistance(cfg);
  const flickerDepth = resolveDefaultGlowLightFlicker(cfg);

  const t = elapsed + seedPhase * 1.37;
  // Smooth organic three-harmonic hearth flicker + subtle ember pop
  const slowWave = Math.sin(t * 2.9) * 0.42 + Math.cos(t * 4.7 + 1.1) * 0.28;
  const fastWave = Math.sin(t * 11.3 + 0.4) * 0.2 + Math.cos(t * 17.7) * 0.1;
  const harmonic = slowWave + fastWave; // roughly [-1, +1]
  const mod = Math.max(0.18, 1 + harmonic * 0.34 * flickerDepth);

  const heightMul = isFlamePreset(cfg.preset)
    ? Math.max(0.35, Math.min(2.5, cfg.flameHeightScale ?? 1))
    : 1;
  const sizeMul = Math.max(0.25, Math.min(3.5, cfg.sizeScale ?? 1));
  const baseY = Math.max(0.18, (cfg.startSize || 0.35) * 0.65 * sizeMul * heightMul);

  const swayAmp = 0.038 * flickerDepth * sizeMul;
  const swayX = swayAmp === 0 ? 0 : Math.sin(t * 6.4) * swayAmp;
  const swayY = swayAmp === 0 ? baseY : baseY + Math.cos(t * 8.1) * swayAmp * 0.65;
  const swayZ = swayAmp === 0 ? 0 : Math.cos(t * 5.7 + 0.8) * swayAmp;

  const clampedEnv = Math.max(0, Math.min(1, envelopeStrength));

  return {
    intensity: baseIntensity * mod * clampedEnv,
    distance,
    rgb: resolveGlowLightRgb(cfg.startColor, cfg.endColor, cfg.glowLightColor),
    swayOffset: [swayX, swayY, swayZ],
  };
}

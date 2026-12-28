import React from 'react';
import {
  ROCK_CLASS_META,
  ROCK_PATTERN_OPTIONS,
  ROCK_SHAPE_OPTIONS,
} from '../../../three/world/rockBuilder';
import type {
  FloraScatterSettings,
  RockPatternKind,
  RockShapeKind,
  TerrainBrush,
  ViewportTool,
} from '../../../types/maker';
import { FieldLabel } from '../../ui/MakerUI';
import { EMBOSSED_TAB_YELLOW } from '../DrawnWorldIcons';

interface WorldTerrainRocksTabProps {
  activeTool: ViewportTool;
  brush: TerrainBrush;
  setTool: (t: ViewportTool) => void;
  setBrush: (b: TerrainBrush) => void;
  brushRadius: number;
  setBrushRadius: (r: number) => void;
  floraCfg: FloraScatterSettings;
  patchFloraSettings: (updater: (cur: FloraScatterSettings) => FloraScatterSettings) => void;
}

export const WorldTerrainRocksTab: React.FC<WorldTerrainRocksTabProps> = ({
  activeTool,
  brush,
  setTool,
  setBrush,
  brushRadius,
  setBrushRadius,
  floraCfg,
  patchFloraSettings,
}) => {
  const rockCfg = floraCfg.rocks;
  const rockBrushActive = activeTool === 'terrain' && brush === 'scatterRock';

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="3D Rock Brush" />
          <span className="text-[10px] font-black uppercase text-[#D99B26] dark:text-[#F3C454]">
            Terrain Objects
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('scatterRock');
          }}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-display font-black uppercase tracking-wide border-2 transition-all ${
            rockBrushActive
              ? EMBOSSED_TAB_YELLOW
              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
          }`}
        >
          {rockBrushActive ? 'Painting 3D Rocks (Active)' : 'Activate 3D Rock Brush'}
        </button>
        <label className="block space-y-0.5 pt-1">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Scatter Radius</span>
            <span className="tabular-nums">{brushRadius.toFixed(0)}m</span>
          </div>
          <input
            type="range"
            min={2}
            max={24}
            step={0.5}
            value={brushRadius}
            onChange={(e) => setBrushRadius(Number(e.target.value))}
            className="w-full accent-[#2BB673]"
          />
        </label>
      </div>

      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="Rock Tiers to Paint" />
          <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
            Tick any mix
          </span>
        </div>

        <div className="space-y-1.5">
          {ROCK_CLASS_META.map((tier) => {
            const enabled = rockCfg.enabledTiers[tier.id];
            return (
              <label
                key={tier.id}
                className={`flex items-start gap-2 p-2 rounded-xl border-2 cursor-pointer transition-colors ${
                  enabled
                    ? 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#2BB673]'
                    : 'bg-[#E6F0E4]/50 dark:bg-[#1B2F23]/40 border-[#365B43]/60 opacity-70'
                }`}
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) =>
                    patchFloraSettings((cur) => ({
                      ...cur,
                      rocks: {
                        ...cur.rocks,
                        enabledTiers: {
                          ...cur.rocks.enabledTiers,
                          [tier.id]: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="mt-0.5 w-3.5 h-3.5 accent-[#2BB673] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold leading-tight">{tier.label}</span>
                    <span className="text-[10px] font-bold text-[#1D8A52] dark:text-[#6EE7B7] shrink-0">
                      {tier.interactionLabel}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug mt-0.5">
                    {tier.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        {ROCK_CLASS_META.some((t) => rockCfg.enabledTiers[t.id]) && (
          <div className="space-y-2 pt-2 border-t border-[#365B43]/60">
            <FieldLabel text="Size Range (Selected Tiers)" />
            {ROCK_CLASS_META.filter((t) => rockCfg.enabledTiers[t.id]).map((tier) => {
              const range = rockCfg.tierScales[tier.id];
              return (
                <div
                  key={tier.id}
                  className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{tier.label}</span>
                    <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                      {range.minSize.toFixed(2)} – {range.maxSize.toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                      <span>Min</span>
                      <input
                        type="range"
                        min={tier.sliderMin}
                        max={tier.sliderMax}
                        step={tier.sliderStep}
                        value={range.minSize}
                        onChange={(e) => {
                          const nextMin = Number(e.target.value);
                          patchFloraSettings((cur) => ({
                            ...cur,
                            rocks: {
                              ...cur.rocks,
                              tierScales: {
                                ...cur.rocks.tierScales,
                                [tier.id]: {
                                  minSize: nextMin,
                                  maxSize: Math.max(nextMin, cur.rocks.tierScales[tier.id].maxSize),
                                },
                              },
                            },
                          }));
                        }}
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                    <label className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                      <span>Max</span>
                      <input
                        type="range"
                        min={tier.sliderMin}
                        max={tier.sliderMax}
                        step={tier.sliderStep}
                        value={range.maxSize}
                        onChange={(e) => {
                          const nextMax = Number(e.target.value);
                          patchFloraSettings((cur) => ({
                            ...cur,
                            rocks: {
                              ...cur.rocks,
                              tierScales: {
                                ...cur.rocks.tierScales,
                                [tier.id]: {
                                  minSize: Math.min(cur.rocks.tierScales[tier.id].minSize, nextMax),
                                  maxSize: nextMax,
                                },
                              },
                            },
                          }));
                        }}
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2.5 pt-2 border-t border-[#365B43]/60">
          <FieldLabel text="Color, Pattern & Shape" />
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'single', label: 'Single Color' },
                { id: 'gradient', label: '2-Color Gradient' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  patchFloraSettings((cur) => ({
                    ...cur,
                    rocks: { ...cur.rocks, colorMode: mode.id },
                  }))
                }
                className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border whitespace-nowrap ${
                  rockCfg.colorMode === mode.id
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] font-bold">
              <span>Color A</span>
              <input
                type="color"
                value={rockCfg.primaryColor}
                onChange={(e) =>
                  patchFloraSettings((cur) => ({
                    ...cur,
                    rocks: { ...cur.rocks, primaryColor: e.target.value },
                  }))
                }
                className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
            {rockCfg.colorMode === 'gradient' && (
              <label className="flex-1 flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] font-bold">
                <span>Color B</span>
                <input
                  type="color"
                  value={rockCfg.secondaryColor}
                  onChange={(e) =>
                    patchFloraSettings((cur) => ({
                      ...cur,
                      rocks: { ...cur.rocks, secondaryColor: e.target.value },
                    }))
                  }
                  className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            )}
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Color Variation</span>
              <span className="tabular-nums">{Math.round(rockCfg.colorVariation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.colorVariation}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, colorVariation: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#2BB673]"
            />
          </label>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold">Rock Pattern</span>
            <select
              value={rockCfg.pattern}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, pattern: e.target.value as RockPatternKind },
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
            >
              {ROCK_PATTERN_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Pattern Noise</span>
              <span className="tabular-nums">{Math.round(rockCfg.patternNoise * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.patternNoise}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, patternNoise: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#2BB673]"
            />
          </label>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold">Shape Style</span>
            <select
              value={rockCfg.shape}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, shape: e.target.value as RockShapeKind },
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
            >
              {ROCK_SHAPE_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Shape Irregularity</span>
              <span className="tabular-nums">{Math.round(rockCfg.shapeVariation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.shapeVariation}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, shapeVariation: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#20B46A]"
            />
          </label>
        </div>
      </div>
    </div>
  );
};

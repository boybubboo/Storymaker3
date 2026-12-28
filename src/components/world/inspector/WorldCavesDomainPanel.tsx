import React, { useState } from 'react';
import { Mountain, Trash2 } from 'lucide-react';
import type {
  CaveGrotto,
  CaveSurfacePresetId,
  TerrainBrush,
  TerrainBrushFalloff,
} from '../../../types/maker';
import { resolveSurfaceVineBrushConfig } from '../../../three/foliage/surfaceVinesBuilder';
import {
  IslandTerrain,
  applyCaveSurfacePresetValues,
  createInitialTerrain,
  sampleTerrainHeight,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldCavesDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  terrain,
  floraCfg,
  patchFloraSettings,
  asideScrollClass,
  controlHintBadge,
}) => {
  const [, setCavePreselectTick] = useState(0);
  const caves = terrain.caves ?? [];
  const selectedCave = caves.find((c) => c.id === store.selectedCaveId) ?? caves[0] ?? null;

  const getCavePaintCfg = (): Record<string, unknown> => {
    if (typeof window === 'undefined') return {};
    return (
      (window as unknown as { __makerCavePaintConfig?: Record<string, unknown> })
        .__makerCavePaintConfig ?? {}
    );
  };

  const getCaveProp = <T,>(key: keyof CaveGrotto, fallback: T): T => {
    if (selectedCave && selectedCave[key] !== undefined) {
      return selectedCave[key] as T;
    }
    const cfg = getCavePaintCfg();
    if (cfg[key as string] !== undefined) {
      return cfg[key as string] as T;
    }
    return fallback;
  };

  const patchCave = (_label: string, patch: Partial<CaveGrotto>, recordUndo = false) => {
    if (typeof window !== 'undefined') {
      const win = window as unknown as { __makerCavePaintConfig?: Record<string, unknown> };
      win.__makerCavePaintConfig = {
        ...(win.__makerCavePaintConfig ?? {}),
        ...patch,
      };
    }
    setCavePreselectTick((n) => n + 1);
    if (selectedCave) {
      store.updateCaveGrotto(selectedCave.id, patch, recordUndo);
    }
  };

  const winFlags = window as unknown as {
    __makerDisableCaveXRay?: boolean;
    __makerForceScareCaveId?: string | null;
  };
  const isXRayOn = winFlags.__makerDisableCaveXRay !== true;

  const caveBrushes: Array<{ id: TerrainBrush; label: string; color: string }> = [
    { id: 'carveCave', label: 'Carve Tunnel', color: '#38BDF8' },
    { id: 'cavePaintMoss', label: 'Paint Moss', color: '#4D8B4C' },
    { id: 'cavePaintPuddles', label: 'Paint Puddles', color: '#0EA5E9' },
    { id: 'cavePaintGrass', label: 'Paint Grass', color: '#22C55E' },
    { id: 'cavePaintStalactites', label: 'Stalactites', color: '#94A3B8' },
    { id: 'cavePaintCrystals', label: 'Crystals', color: '#67E8F9' },
    { id: 'cavePlaceDrips', label: 'Add Drips', color: '#38BDF8' },
    { id: 'cavePlaceBats', label: 'Add Bats', color: '#A855F7' },
    { id: 'cavePlaceTorch', label: 'Add Torch', color: '#F97316' },
    { id: 'paintVines', label: 'Paint Vines', color: '#22C55E' },
    { id: 'paintRoots', label: 'Paint Roots', color: '#92623A' },
    { id: 'eraseVines', label: 'Erase Vines', color: '#EF4444' },
  ];

  const surfacePresets: Array<{ id: CaveSurfacePresetId; label: string }> = [
    { id: 'mossyDrip', label: 'Mossy Drip Cavern' },
    { id: 'crystalSanctum', label: 'Crystal Sanctum' },
    { id: 'floodedPuddle', label: 'Flooded Puddle Grotto' },
    { id: 'stalactiteVault', label: 'Stalactite Vault' },
    { id: 'lushGrotto', label: 'Lush Overgrown Grotto' },
  ];

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Mountain size={16} className="text-[#D99B26] dark:text-[#F3C454]" />
          <h2 className="text-sm font-black text-slate-900 dark:text-[#F7F3E9]">Caves &amp; Grottos</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('carveCave');
          }}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-black border-2 transition-colors ${
            activeTool === 'terrain' && brush === 'carveCave'
              ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#26734D] dark:text-[#F3C454]'
          }`}
        >
          Carve Tunnel
        </button>
      </div>

      {/* Live X-Ray Mountain Cave Carver & Fast Sculpt Performance */}
      <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black text-[#0284C7] dark:text-[#38BDF8]">
            X-Ray Mountain Carver View
          </span>
          <button
            type="button"
            onClick={() => {
              winFlags.__makerDisableCaveXRay = isXRayOn;
              store.updateLevel('toggle cave x-ray view', (l) => ({ ...l }), false);
            }}
            className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black border-2 transition-colors ${
              isXRayOn
                ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-700 dark:text-[#CBE0D2]'
            }`}
          >
            {isXRayOn ? 'X-Ray ON' : 'X-Ray OFF'}
          </button>
        </div>
        <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
          Click a mountain and drag smoothly to sketch a live 3D tunnel curve (<span className="text-cyan-600 dark:text-cyan-400 font-bold">cyan</span> = deep inside, <span className="text-amber-600 dark:text-[#F3C454] font-bold">amber</span> = thin wall, <span className="text-emerald-600 dark:text-[#2BB673] font-bold">green</span> = open exit). Release to build the full cavern; press <span className="font-bold">Esc</span> to cancel mid-drag.
        </p>
        <div className="pt-1.5 border-t-2 border-[#365B43]/60 space-y-1">
          <label className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
            <span>Auto-hide scenery while sculpting</span>
            <input
              type="checkbox"
              checked={(window as unknown as { __makerHideSceneryOnSculpt?: boolean }).__makerHideSceneryOnSculpt === true}
              onChange={(e) => {
                (window as unknown as { __makerHideSceneryOnSculpt?: boolean }).__makerHideSceneryOnSculpt =
                  e.target.checked;
                store.updateLevel('toggle auto-hide scenery on sculpt', (l) => ({ ...l }), false);
              }}
              className="accent-[#F3C454] w-3.5 h-3.5"
            />
          </label>
          <label className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
            <span>Hide all scenery now (Clay View)</span>
            <input
              type="checkbox"
              checked={Boolean((window as unknown as { __makerMinimalSculptAlways?: boolean }).__makerMinimalSculptAlways)}
              onChange={(e) => {
                (window as unknown as { __makerMinimalSculptAlways?: boolean }).__makerMinimalSculptAlways =
                  e.target.checked;
                store.updateLevel('toggle minimal sculpt clay view', (l) => ({ ...l }), false);
              }}
              className="accent-[#F3C454] w-3.5 h-3.5"
            />
          </label>
        </div>
      </div>

      {/* Cave Carver & Multi-Surface Hand-Paint Brush Palette + Brush Size Settings */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <FieldLabel text="Cave Carving & Hand-Paint Brushes" />
        <div className="grid grid-cols-3 gap-1.5">
          {caveBrushes.map((b) => {
            const active = activeTool === 'terrain' && brush === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setTool('terrain');
                  setBrush(b.id);
                }}
                className={`px-2 py-1.5 rounded-xl text-[10px] font-extrabold border-2 transition ${
                  active
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]/70'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        {(brush === 'paintVines' || brush === 'paintRoots' || brush === 'eraseVines') && (() => {
          const vineCfg = resolveSurfaceVineBrushConfig(floraCfg.surfaceVineBrush);
          const vineCount = terrain.surfaceVines?.length ?? 0;
          return (
            <div className="pt-2 border-t-2 border-[#365B43]/60 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel
                  text={
                    brush === 'paintRoots'
                      ? 'Surface Root Painter'
                      : brush === 'eraseVines'
                        ? 'Erase Painted Vines & Roots'
                        : 'Surface Vine Painter'
                  }
                />
                <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] tabular-nums">
                  {vineCount} {vineCount === 1 ? 'strand' : 'strands'}
                </span>
              </div>
              <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
                {brush === 'eraseVines'
                  ? 'Drag over any painted vines or roots on cave rocks, cliffs, or walls to erase them.'
                  : 'Drag directly across cave arches, rock ledges, walls, ceilings, or buildings to grow organic 3D vines & roots.'}
              </p>
              {brush === 'paintVines' && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'hangingIvy', label: 'Hanging Ivy' },
                      { id: 'leafyVine', label: 'Creeping Vine' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            vineStyle: st.id,
                          },
                        }))
                      }
                      className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border-2 ${
                        vineCfg.vineStyle === st.id
                          ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
              {brush === 'paintRoots' && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'gnarledRoot', label: 'Gnarled Wood' },
                      { id: 'mossyRoot', label: 'Mossy Roots' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            rootStyle: st.id,
                          },
                        }))
                      }
                      className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border-2 ${
                        vineCfg.rootStyle === st.id
                          ? 'bg-[#D99B26] border-[#2F503B] text-[#171C18]'
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
              {brush !== 'eraseVines' && (
                <div className="space-y-1.5">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10.5px] font-semibold">
                      <span>Thickness</span>
                      <span className="tabular-nums">{Math.round(vineCfg.thickness * 100)} cm</span>
                    </div>
                    <input
                      type="range"
                      min={0.04}
                      max={0.28}
                      step={0.01}
                      value={vineCfg.thickness}
                      onChange={(e) =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            thickness: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-[#2BB673]"
                    />
                  </label>
                  {brush === 'paintVines' && (
                    <>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10.5px] font-semibold">
                          <span>Leafiness</span>
                          <span className="tabular-nums">{Math.round(vineCfg.leafDensity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={1.5}
                          step={0.05}
                          value={vineCfg.leafDensity}
                          onChange={(e) =>
                            patchFloraSettings((cur) => ({
                              ...cur,
                              surfaceVineBrush: {
                                ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                                leafDensity: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#2BB673]"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10.5px] font-semibold">
                          <span>Hanging Drape</span>
                          <span className="tabular-nums">{vineCfg.hangLength.toFixed(1)}m</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3.2}
                          step={0.1}
                          value={vineCfg.hangLength}
                          onChange={(e) =>
                            patchFloraSettings((cur) => ({
                              ...cur,
                              surfaceVineBrush: {
                                ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                                hangLength: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#2BB673]"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
              {vineCount > 0 && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => store.undoLastSurfaceVineStroke()}
                    className="py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-800 dark:text-[#EFE9DB] hover:border-[#F3C454]"
                  >
                    Undo Last
                  </button>
                  <button
                    type="button"
                    onClick={() => store.clearSurfaceVines()}
                    className="py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* Direct Brush Size, Quick Tunnel Presets, Falloff & Strength inside Caves Panel */}
        <div className="pt-2 border-t-2 border-[#365B43]/60 space-y-2">
          <FieldLabel text="Cave Brush Size & Tunnel Width" />
          <div className="grid grid-cols-4 gap-1">
            {[
              { r: 3.5, label: '3.5m Narrow' },
              { r: 5.0, label: '5m Tunnel' },
              { r: 8.0, label: '8m Cavern' },
              { r: 12.0, label: '12m Hall' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setTool('terrain');
                  setBrushRadius(preset.r);
                }}
                className={`py-1 rounded-lg text-[10px] font-extrabold border-2 transition-colors ${
                  Math.abs(brushRadius - preset.r) < 0.4
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
              <span>Brush Radius (Tunnel Size)</span>
              <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454] font-bold">{brushRadius.toFixed(1)}m</span>
            </div>
            <input
              type="range"
              min={2.5}
              max={16}
              step={0.5}
              value={brushRadius}
              onChange={(e) => setBrushRadius(Number(e.target.value))}
              className="w-full accent-[#F3C454]"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
              <span>Brush Strength</span>
              <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">
                {Math.round(store.terrainBrushStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.05}
              value={store.terrainBrushStrength}
              onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
              className="w-full accent-[#2BB673]"
            />
          </label>

          <div className="grid grid-cols-4 gap-1">
            {(['smooth', 'dome', 'peak', 'plateau'] as TerrainBrushFalloff[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => store.setTerrainBrushFalloff(f)}
                className={`py-1 rounded-lg text-[10px] font-extrabold capitalize border-2 transition-colors ${
                  store.terrainBrushFalloff === f
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Always-Visible Cave Interior Objects Preselector & Editor */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="Cave Objects &amp; Interior Paint" />
          <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400 text-right">
            {selectedCave
              ? 'Updates active cave & next carve'
              : 'Preselect before carving tunnel'}
          </span>
        </div>

        {/* 1. Stalactites (Ceiling Travertine) */}
        {(() => {
          const density = getCaveProp<number>('stalactiteDensity', 0.65);
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle stalactites', {
                        stalactiteDensity: e.target.checked ? (density > 0.05 ? density : 0.65) : 0,
                      })
                    }
                    className="accent-[#F59E0B] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Stalactites (Ceiling)</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Anchored flush into the upper rock ceiling vault, pointing straight down.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-amber-700 dark:text-amber-400 font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('stalactites density', { stalactiteDensity: Number(e.target.value) })}
                    className="w-full accent-[#F59E0B]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 2. Stalagmites (Floor Travertine) */}
        {(() => {
          const density = getCaveProp<number>('stalagmiteDensity', 0.5);
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle stalagmites', {
                        stalagmiteDensity: e.target.checked ? (density > 0.05 ? density : 0.5) : 0,
                      })
                    }
                    className="accent-[#F59E0B] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Stalagmites (Floor)</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Seated flush into left/right rocky floor shoulders; central path stays clear.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-amber-700 dark:text-amber-400 font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('stalagmites density', { stalagmiteDensity: Number(e.target.value) })}
                    className="w-full accent-[#F59E0B]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 3. Glowing Hexagonal Crystals */}
        {(() => {
          const density = getCaveProp<number>('crystalDensity', 0.45);
          const crystalColor = getCaveProp<string>('crystalColor', '#67E8F9');
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle crystals', {
                        crystalDensity: e.target.checked ? (density > 0.05 ? density : 0.45) : 0,
                      })
                    }
                    className="accent-[#67E8F9] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Glowing Crystals</span>
                </label>
                <div className="flex items-center gap-1.5">
                  {isTicked && (
                    <input
                      type="color"
                      value={crystalColor}
                      onChange={(e) => patchCave('crystal color', { crystalColor: e.target.value })}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                      title="Crystal Glow Color"
                    />
                  )}
                  <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                    {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Rooted cleanly along rocky side ledges with inward tilt and mineral glow.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-[#0EA5E9] font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('crystal density', { crystalDensity: Number(e.target.value) })}
                    className="w-full accent-[#67E8F9]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 4. Wall Torches & Lanterns */}
        {(() => {
          const count = getCaveProp<number>('torchCount', 3);
          const isTicked = count > 0;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle torches', {
                        torchCount: e.target.checked ? (count > 0 ? count : 3) : 0,
                      })
                    }
                    className="accent-[#F97316] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Wall Torches &amp; Lanterns</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${count} Torches` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Mounted flush onto the sculpted left/right rock walls, never floating in mid-air.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse (1)</span>
                    <span className="text-orange-600 dark:text-orange-400 font-bold">{count} torches</span>
                    <span>Dense (8)</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={count}
                    onChange={(e) => patchCave('torch count', { torchCount: Number(e.target.value) })}
                    className="w-full accent-[#F97316]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 5. Reflective Floor Puddles */}
        {(() => {
          const density = getCaveProp<number>('puddleDensity', 0.45);
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle puddles', {
                        puddleDensity: e.target.checked ? (density > 0.05 ? density : 0.45) : 0,
                      })
                    }
                    className="accent-[#38BDF8] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Reflective Water Puddles</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Organic shallow reflective pools seated directly on the rocky floor bed.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-[#0284C7] dark:text-[#38BDF8] font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('puddle density', { puddleDensity: Number(e.target.value) })}
                    className="w-full accent-[#38BDF8]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 6. Ceiling Water Drips */}
        {(() => {
          const isTicked = getCaveProp<boolean>('hasCeilingDrips', true) !== false;
          const dripRate = getCaveProp<number>('dripRate', 0.6);
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle ceiling drips', { hasCeilingDrips: e.target.checked }, true)
                    }
                    className="accent-[#38BDF8] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Ceiling Water Drips</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(dripRate * 100)}%` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Drops fall from stalactite tips to the floor below, spawning water ripples.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse (Slow)</span>
                    <span className="text-[#0284C7] dark:text-[#38BDF8] font-bold">{Math.round(dripRate * 100)}%</span>
                    <span>Dense (Rapid)</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={dripRate}
                    onChange={(e) => patchCave('drip rate', { dripRate: Number(e.target.value) })}
                    className="w-full accent-[#38BDF8]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 7. Upside-Down Hanging Bats */}
        {(() => {
          const isTicked = getCaveProp<boolean>('hasHangingBats', true) !== false;
          const batCount = getCaveProp<number>('batCount', 6);
          const scareRadius = getCaveProp<number>('batScareRadius', 6.5);
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle hanging bats', { hasHangingBats: e.target.checked }, true)
                    }
                    className="accent-[#A855F7] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Upside-Down Hanging Bats</span>
                </label>
                <div className="flex items-center gap-1.5">
                  {isTicked && selectedCave && (
                    <button
                      type="button"
                      onClick={() => {
                        winFlags.__makerForceScareCaveId = selectedCave.id;
                        window.setTimeout(() => {
                          if (winFlags.__makerForceScareCaveId === selectedCave.id) {
                            winFlags.__makerForceScareCaveId = null;
                          }
                        }, 4600);
                      }}
                      className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-[#A855F7]/20 border border-[#A855F7]/40 text-purple-800 dark:text-purple-300 hover:bg-[#A855F7]/30"
                    >
                      Scare Bats!
                    </button>
                  )}
                  <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                    {isTicked ? `${batCount} Bats` : 'Off'}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Roost upside-down on the sculpted ceiling crown and scatter when approached.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-1.5">
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                      <span>Sparse (1)</span>
                      <span className="text-purple-700 dark:text-purple-300 font-bold">{batCount} roosting</span>
                      <span>Dense (16)</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={16}
                      step={1}
                      value={batCount}
                      onChange={(e) => patchCave('bat count', { batCount: Number(e.target.value) })}
                      className="w-full accent-[#A855F7]"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                      <span>Scare Distance</span>
                      <span className="text-purple-700 dark:text-purple-300 font-bold">{scareRadius.toFixed(1)}m</span>
                    </div>
                    <input
                      type="range"
                      min={2.5}
                      max={16}
                      step={0.5}
                      value={scareRadius}
                      onChange={(e) => patchCave('bat scare radius', { batScareRadius: Number(e.target.value) })}
                      className="w-full accent-[#A855F7]"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 8. Cave Moss & Lichen */}
        {(() => {
          const density = getCaveProp<number>('mossDensity', 0.65);
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle moss', {
                        mossDensity: e.target.checked ? (density > 0.05 ? density : 0.65) : 0,
                      })
                    }
                    className="accent-[#2BB673] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Cave Moss &amp; Lichen</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-[#9CB0A3] pl-6">
                Damp moss clinging along perimeter base and lower rock wall footing.
              </p>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('moss density', { mossDensity: Number(e.target.value) })}
                    className="w-full accent-[#2BB673]"
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 9. Cave Grass Tufts */}
        {(() => {
          const density = getCaveProp<number>('grassDensity', 0.25);
          const isTicked = density > 0.02;
          return (
            <div className="p-2 rounded-xl bg-[#E6F0E4]/70 dark:bg-[#1B2F23]/60 border border-[#365B43] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTicked}
                    onChange={(e) =>
                      patchCave('toggle grass tufts', {
                        grassDensity: e.target.checked ? (density > 0.05 ? density : 0.25) : 0,
                      })
                    }
                    className="accent-[#22C55E] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Cave Grass Tufts</span>
                </label>
                <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-mono">
                  {isTicked ? `${Math.round(density * 100)}%` : 'Off'}
                </span>
              </div>
              {isTicked && (
                <div className="pl-6 pt-0.5 space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#CBE0D2]">
                    <span>Sparse</span>
                    <span className="text-green-700 dark:text-green-400 font-bold">{Math.round(density * 100)}%</span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1.5}
                    step={0.05}
                    value={density}
                    onChange={(e) => patchCave('grass density', { grassDensity: Number(e.target.value) })}
                    className="w-full accent-[#22C55E]"
                  />
                </div>
              )}
            </div>
          );
        })()}
      </div>

      <div className="space-y-1 max-h-36 overflow-y-auto maker-scroll">
        {caves.length === 0 ? (
          <div className="text-xs text-[#3C5C47] dark:text-[#9CB0A3] p-3 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43]">
            No caves yet — select <strong>Carve Tunnel</strong> and drag inside any mountain or hillside.
          </div>
        ) : (
          caves.map((c, idx) => {
            const active = selectedCave?.id === c.id;
            const nodeCount = c.tunnelNodes?.length ?? 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  store.setSelectedCaveId(c.id);
                  store.focusCameraOnWorldPoint({
                    id: c.id,
                    x: c.x,
                    y: (c.floorElevation ?? sampleTerrainHeight(terrain, c.x, c.z)) + 1.5,
                    z: c.z,
                    distance: 22,
                  });
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs font-extrabold border-2 transition-all shadow-sm ${
                  active
                    ? 'bg-[#F59E0B] border-[#B45309] text-slate-950 ring-2 ring-[#F59E0B]/50'
                    : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43] text-slate-800 dark:text-[#CBE0D2] hover:border-[#F59E0B]/70'
                }`}
              >
                <span className="truncate flex items-center gap-1.5">
                  {active && (
                    <span className="w-2 h-2 rounded-full bg-amber-950 ring-2 ring-white/70 animate-pulse shrink-0" />
                  )}
                  {c.name || `Cave Grotto ${idx + 1}`}
                </span>
                <span className={`text-[10px] tabular-nums ${active ? 'text-amber-950 font-bold' : 'opacity-75'}`}>
                  {nodeCount > 0 ? `${nodeCount} segs · ` : ''}
                  {Math.round(c.x)}, {Math.round(c.z)}
                </span>
              </button>
            );
          })
        )}
      </div>

      {selectedCave && (
        <div className="p-3.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#F59E0B] ring-2 ring-[#F59E0B]/30 space-y-3.5 shadow-md">
          <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-[#365B43]/50">
            <span className="px-2 py-0.5 rounded-md bg-[#F59E0B] text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-sm">
              Active Selected Cave
            </span>
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
              {selectedCave.tunnelNodes?.length ?? 0} Carved Segments
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={selectedCave.name ?? 'Cave Grotto'}
              onChange={(e) => patchCave('rename cave', { name: e.target.value })}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-xs font-extrabold text-slate-900 dark:text-[#F7F3E9]"
            />
            {(selectedCave.tunnelNodes?.length ?? 0) > 1 && (
              <button
                type="button"
                onClick={() => {
                  const trimmed = (selectedCave.tunnelNodes ?? []).slice(0, -1);
                  patchCave('undo last cave segment', { tunnelNodes: trimmed }, true);
                }}
                className="px-2 py-1.5 rounded-xl bg-[#F3C454]/20 border-2 border-[#365B43] text-amber-800 dark:text-[#F3C454] text-[10px] font-black hover:bg-[#F3C454]/30 shrink-0"
                title="Remove last carved tunnel segment"
              >
                Undo Seg
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                store.updateLevel(
                  'delete cave grotto',
                  (lvl) => ({
                    ...lvl,
                    terrain: {
                      ...(lvl.terrain ?? createInitialTerrain()),
                      caves: (lvl.terrain?.caves ?? []).filter((c) => c.id !== selectedCave.id),
                    },
                  }),
                  true
                );
              }}
              className="p-1.5 rounded-xl bg-[#F2545B]/15 border-2 border-[#365B43] text-[#F2545B] hover:bg-[#F2545B]/25 shrink-0"
              title="Delete cave"
            >
              <Trash2 size={13} />
            </button>
          </div>

          {/* Cave Elevation & Position Relative to Mountain */}
          <div className="p-2.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] space-y-2 border-2 border-[#365B43]">
            <FieldLabel text="Cave Elevation & Mountain Position" />
            {(() => {
              const curFloorY =
                selectedCave.floorElevation ??
                selectedCave.tunnelNodes?.[0]?.floorY ??
                Math.max(
                  IslandTerrain.waterLevel + 0.55,
                  Math.min(sampleTerrainHeight(terrain, selectedCave.x, selectedCave.z), 2.5)
                );
              const mountainPeakH = sampleTerrainHeight(terrain, selectedCave.x, selectedCave.z);
              const applyCaveElevation = (nextY: number, recordUndo = false) => {
                const clampedY = Number(nextY.toFixed(2));
                const nextNodes = (selectedCave.tunnelNodes ?? []).map((n) => ({
                  ...n,
                  floorY: clampedY,
                }));
                patchCave(
                  'adjust cave floor elevation',
                  {
                    floorElevation: clampedY,
                    tunnelNodes: nextNodes.length > 0 ? nextNodes : selectedCave.tunnelNodes,
                  },
                  recordUndo
                );
              };
              const shiftCavePosition = (dx: number, dz: number, recordUndo = false) => {
                const nx = Number((selectedCave.x + dx).toFixed(2));
                const nz = Number((selectedCave.z + dz).toFixed(2));
                const nextNodes = (selectedCave.tunnelNodes ?? []).map((n) => ({
                  ...n,
                  x: Number((n.x + dx).toFixed(2)),
                  z: Number((n.z + dz).toFixed(2)),
                }));
                patchCave(
                  'shift cave position relative to mountain',
                  {
                    x: nx,
                    z: nz,
                    tunnelNodes: nextNodes.length > 0 ? nextNodes : selectedCave.tunnelNodes,
                  },
                  recordUndo
                );
              };
              return (
                <div className="space-y-2">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                      <span>Floor Elevation (Y)</span>
                      <span className="tabular-nums text-[#0284C7] dark:text-[#38BDF8] font-bold">
                        {curFloorY.toFixed(1)}m{' '}
                        <span className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] font-normal">
                          ({curFloorY < 0 ? 'Underground · ' : ''}Roof {mountainPeakH.toFixed(1)}m)
                        </span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-18.0}
                      max={16.0}
                      step={0.1}
                      value={curFloorY}
                      onChange={(e) => applyCaveElevation(Number(e.target.value), false)}
                      className="w-full accent-[#38BDF8]"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[10px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                        <span>West / East (X)</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{selectedCave.x.toFixed(1)}m</span>
                      </div>
                      <input
                        type="range"
                        min={-85}
                        max={85}
                        step={0.5}
                        value={selectedCave.x}
                        onChange={(e) => shiftCavePosition(Number(e.target.value) - selectedCave.x, 0, false)}
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[10px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                        <span>North / South (Z)</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{selectedCave.z.toFixed(1)}m</span>
                      </div>
                      <input
                        type="range"
                        min={-85}
                        max={85}
                        step={0.5}
                        value={selectedCave.z}
                        onChange={(e) => shiftCavePosition(0, Number(e.target.value) - selectedCave.z, false)}
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    <button
                      type="button"
                      onClick={() => shiftCavePosition(-1.5, 0, true)}
                      className="py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border border-[#365B43] text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]"
                    >
                      ← West
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftCavePosition(1.5, 0, true)}
                      className="py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border border-[#365B43] text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]"
                    >
                      East →
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftCavePosition(0, -1.5, true)}
                      className="py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border border-[#365B43] text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]"
                    >
                      ↑ North
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftCavePosition(0, 1.5, true)}
                      className="py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border border-[#365B43] text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]"
                    >
                      South ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCaveElevation(1.55, true)}
                      className="py-1 rounded-lg bg-[#F3C454]/20 border border-[#2F503B] text-amber-800 dark:text-[#F3C454] text-[10px] font-black hover:bg-[#F3C454]/30"
                      title="Reset floor elevation to mountain base (1.55m)"
                    >
                      Base Y
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Multi-Surface Cave Presets */}
          <div className="space-y-1.5">
            <FieldLabel text="Multi-Surface Cave Presets" />
            <div className="grid grid-cols-2 gap-1.5">
              {surfacePresets.map((p) => {
                const isActive = selectedCave.surfacePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      patchCave(
                        `apply ${p.label} cave preset`,
                        applyCaveSurfacePresetValues(p.id),
                        true
                      )
                    }
                    className={`px-2 py-1.5 rounded-xl text-[10px] font-extrabold text-left border-2 transition-colors ${
                      isActive
                        ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chamber Dimensions & Interior Spring */}
          <div className="space-y-1.5 pt-2 border-t-2 border-[#365B43]/60">
            <FieldLabel text="Chamber Dimensions &amp; Springs" />
            {[
              { key: 'entranceWidth', label: 'Entrance Width', min: 0.6, max: 2.2, step: 0.05 },
              { key: 'entranceHeight', label: 'Entrance Height', min: 0.6, max: 2.2, step: 0.05 },
              { key: 'archSharpness', label: 'Arch Sharpness', min: 0.1, max: 1.0, step: 0.05 },
              { key: 'cavityDepth', label: 'Chamber Depth', min: 0.6, max: 2.2, step: 0.05 },
              { key: 'cavityWidth', label: 'Chamber Width', min: 0.6, max: 2.2, step: 0.05 },
            ].map((s) => {
              const val = Number((selectedCave as unknown as Record<string, number>)[s.key] ?? 1);
              return (
                <label key={s.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                    <span>{s.label}</span>
                    <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{Math.round(val * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={val}
                    onChange={(e) =>
                      patchCave(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })
                    }
                    className="w-full accent-[#2BB673]"
                  />
                </label>
              );
            })}

            <label className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-[#EFE9DB] cursor-pointer pt-1 border-t border-[#365B43]/60">
              <span>Interior Spring Pool</span>
              <input
                type="checkbox"
                checked={Boolean(selectedCave.hasSpring)}
                onChange={(e) => patchCave('toggle interior spring', { hasSpring: e.target.checked }, true)}
                className="accent-[#38BDF8] w-4 h-4 rounded"
              />
            </label>
          </div>
        </div>
      )}
    </aside>
  );
};

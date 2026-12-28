import React, { useState } from 'react';
import { Flower2, Pencil, Sprout, Trees } from 'lucide-react';
import type { TerrainBrush, TreeScatterSpecies } from '../../../types/maker';
import { BUSH_STARTER_RECIPES } from '../../../three/foliage/bushMakerBuilder';
import {
  FLOWER_STARTER_RECIPES,
  PLANT_STARTER_PRESETS,
} from '../../../three/foliage/plantMakerBuilder';
import { resolveSurfaceVineBrushConfig } from '../../../three/foliage/surfaceVinesBuilder';
import {
  TREE_SCATTER_SPECIES_META,
  createDefaultTreeScatterConfig,
} from '../../../three/world/rockBuilder';
import {
  clearDefaultTreeStyle,
  getTreeStyleChoiceCatalog,
  saveDefaultTreeStyle,
  setAutoApplyDefaultTreeStyles,
  useDefaultTreeStyles,
  type SpawnTreeCategory,
} from '../../../utils/vaults/defaultTreeStyles';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldFloraDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  activeScatterAssetId,
  setScatterAssetId,
  terrain,
  floraCfg,
  patchFloraSettings,
  asideScrollClass,
  controlHintBadge,
}) => {
  const [appliedTreeDefaultsNote, setAppliedTreeDefaultsNote] = useState<'current' | 'all' | null>(null);
  const defaultTreePrefs = useDefaultTreeStyles();

  const floraBrushes: { id: TerrainBrush; label: string }[] = [
    { id: 'scatterTree', label: 'Trees' },
    { id: 'scatterFlower', label: 'Flowers' },
    { id: 'scatterPlant', label: 'Plants' },
    { id: 'scatterCustom', label: 'Custom GLB' },
    { id: 'paintVines', label: 'Paint Vines' },
    { id: 'paintRoots', label: 'Paint Roots' },
    { id: 'eraseVines', label: 'Erase Vines' },
  ];
  const savedFlowers = store.customAssets.filter(
    (a) => a.category === 'plant' && a.plantSubKind === 'flower'
  );
  const savedPlants = store.customAssets.filter(
    (a) => a.category === 'plant' && a.plantSubKind !== 'flower'
  );
  const treeCfg = floraCfg.trees ?? createDefaultTreeScatterConfig();
  const enabledTreeCount = (['pine', 'oak', 'birch'] as TreeScatterSpecies[]).filter((s) =>
    Boolean(treeCfg.enabledSpecies[s])
  ).length;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <div className="flex items-center gap-2">
        <Trees size={16} className="text-[#20B46A]" />
        <h2 className="text-sm font-extrabold">Flora</h2>
      </div>

      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <FieldLabel text="3D Flora Brush" />
        <div className="grid grid-cols-2 gap-1.5">
          {floraBrushes.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                if (b.id === 'scatterCustom' && store.customAssets.length === 0) {
                  store.setShowingAssetVault(true);
                  return;
                }
                setTool('terrain');
                setBrush(b.id);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-extrabold border-2 whitespace-nowrap truncate ${
                activeTool === 'terrain' && brush === b.id
                  ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        {brush === 'scatterCustom' && store.customAssets.length > 0 && (
          <select
            value={activeScatterAssetId}
            onChange={(e) => setScatterAssetId(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
          >
            {store.customAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.category})
              </option>
            ))}
          </select>
        )}

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>{brush === 'eraseVines' ? 'Erase Radius' : 'Scatter Radius'}</span>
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

      {(brush === 'paintVines' || brush === 'paintRoots' || brush === 'eraseVines') && (() => {
        const vineCfg = resolveSurfaceVineBrushConfig(floraCfg.surfaceVineBrush);
        const vineCount = terrain.surfaceVines?.length ?? 0;
        return (
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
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
              <span className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] tabular-nums">
                {vineCount} {vineCount === 1 ? 'strand' : 'strands'}
              </span>
            </div>
            <p className="text-[10.5px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
              {brush === 'eraseVines'
                ? 'Drag across painted vines or roots on any rock, cliff, cave, or building to erase them.'
                : 'Drag directly onto any 3D surface — cave arches, cliffs, boulders, buildings, or ground — to grow clinging vines & roots.'}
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
                    className={`py-1.5 px-2 rounded-xl text-[11px] font-extrabold border-2 ${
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
                    className={`py-1.5 px-2 rounded-xl text-[11px] font-extrabold border-2 ${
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
              <div className="space-y-2">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px] font-semibold">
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
                      <div className="flex justify-between text-[11px] font-semibold">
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
                      <div className="flex justify-between text-[11px] font-semibold">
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
                  className="py-1.5 px-2 rounded-xl text-[11px] font-extrabold bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-800 dark:text-[#EFE9DB] hover:border-[#F3C454]"
                >
                  Undo Last
                </button>
                <button
                  type="button"
                  onClick={() => store.clearSurfaceVines()}
                  className="py-1.5 px-2 rounded-xl text-[11px] font-extrabold bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>
        );
      })()}

      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => store.openTreeMaker()}
          className="py-2 px-1.5 rounded-xl bg-[#20B46A]/15 hover:bg-[#20B46A]/25 border border-[#20B46A]/35 text-[#1D8A52] dark:text-[#6EE7B7] text-[10.5px] font-extrabold inline-flex flex-col items-center justify-center gap-0.5 leading-tight text-center"
        >
          <Trees size={13} />
          <span>Tree Maker</span>
        </button>
        <button
          type="button"
          onClick={() => store.openPlantMaker(undefined, 'flower')}
          className="py-2 px-1.5 rounded-xl bg-[#EC4899]/15 hover:bg-[#EC4899]/25 border border-[#EC4899]/35 text-[#DB2777] dark:text-[#F472B6] text-[10.5px] font-extrabold inline-flex flex-col items-center justify-center gap-0.5 leading-tight text-center"
        >
          <Flower2 size={13} />
          <span>Flower Maker</span>
        </button>
        <button
          type="button"
          onClick={() => store.openPlantMaker(undefined, 'plant')}
          className="py-2 px-1.5 rounded-xl bg-[#16A34A]/15 hover:bg-[#16A34A]/25 border border-[#16A34A]/35 text-[#15803D] dark:text-[#4ADE80] text-[10.5px] font-extrabold inline-flex flex-col items-center justify-center gap-0.5 leading-tight text-center"
        >
          <Sprout size={13} />
          <span>Plant Maker</span>
        </button>
      </div>

      {/* TREES SUB-CONTROLS */}
      {brush === 'scatterTree' && (
        <>
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text="Trees to Paint" />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterTree');
                    patchFloraSettings((cur) => {
                      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                      return {
                        ...cur,
                        trees: {
                          density: curTrees.density,
                          randomness: curTrees.randomness,
                          gnarl: curTrees.gnarl,
                          enabledSpecies: { pine: true, oak: true, birch: true },
                        },
                      };
                    });
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledTreeCount === 3
                      ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  All 3
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterTree');
                    const firstOn =
                      (['pine', 'oak', 'birch'] as TreeScatterSpecies[]).find(
                        (s) => treeCfg.enabledSpecies[s]
                      ) ?? 'pine';
                    patchFloraSettings((cur) => {
                      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                      return {
                        ...cur,
                        trees: {
                          density: curTrees.density,
                          randomness: curTrees.randomness,
                          gnarl: curTrees.gnarl,
                          enabledSpecies: {
                            pine: firstOn === 'pine',
                            oak: firstOn === 'oak',
                            birch: firstOn === 'birch',
                          },
                        },
                      };
                    });
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledTreeCount === 1
                      ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  Single
                </button>
              </div>
            </div>
            <p className="text-[10.5px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
              Tick which trees to brush onto your land (or click a name to solo it).
            </p>

            <div className="space-y-1.5">
              {TREE_SCATTER_SPECIES_META.map((sp) => {
                const isChecked = Boolean(treeCfg.enabledSpecies[sp.id]);
                return (
                  <div
                    key={sp.id}
                    className={`flex items-center gap-2 p-2 rounded-xl border-2 transition-colors ${
                      isChecked
                        ? 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#2BB673]'
                        : 'bg-[#E6F0E4]/50 dark:bg-[#1B2F23]/40 border-[#365B43]/60 opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      aria-label={`Include ${sp.label} in tree brush`}
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        setTool('terrain');
                        setBrush('scatterTree');
                        patchFloraSettings((cur) => {
                          const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                          const nextMap = {
                            ...curTrees.enabledSpecies,
                            [sp.id]: nextChecked,
                          };
                          if (!nextMap.pine && !nextMap.oak && !nextMap.birch) {
                            nextMap[sp.id] = true;
                          }
                          return {
                            ...cur,
                            trees: {
                              ...curTrees,
                              enabledSpecies: nextMap,
                            },
                          };
                        });
                      }}
                      className="w-3.5 h-3.5 accent-[#2BB673] shrink-0 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setTool('terrain');
                        setBrush('scatterTree');
                        patchFloraSettings((cur) => {
                          const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                          return {
                            ...cur,
                            trees: {
                              ...curTrees,
                              enabledSpecies: {
                                pine: sp.id === 'pine',
                                oak: sp.id === 'oak',
                                birch: sp.id === 'birch',
                              },
                            },
                          };
                        });
                      }}
                      title={`Paint only ${sp.label}`}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                          style={{ backgroundColor: sp.accentHex }}
                        />
                        <span className="text-xs font-extrabold leading-tight truncate">
                          {sp.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug mt-0.5 truncate">
                        {sp.description}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
            <FieldLabel text="Tree Brush Controls" />

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span>Tree Spacing</span>
                <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                  {treeCfg.density <= 0.25
                    ? 'Sparse'
                    : treeCfg.density >= 0.75
                    ? 'Dense'
                    : 'Medium'}{' '}
                  ({Math.round(treeCfg.density * 100)}%)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={treeCfg.density}
                onChange={(e) =>
                  patchFloraSettings((cur) => {
                    const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                    return {
                      ...cur,
                      trees: { ...curTrees, density: Number(e.target.value) },
                    };
                  })
                }
                className="w-full accent-[#2BB673]"
              />
              <div className="flex justify-between text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                <span>Sparse</span>
                <span>Dense</span>
              </div>
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span>Tree Variety</span>
                <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                  {treeCfg.randomness <= 0.25
                    ? 'Similar'
                    : treeCfg.randomness >= 0.75
                    ? 'Random'
                    : 'Natural'}{' '}
                  ({Math.round(treeCfg.randomness * 100)}%)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={treeCfg.randomness}
                onChange={(e) =>
                  patchFloraSettings((cur) => {
                    const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                    return {
                      ...cur,
                      trees: { ...curTrees, randomness: Number(e.target.value) },
                    };
                  })
                }
                className="w-full accent-[#2BB673]"
              />
              <div className="flex justify-between text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                <span>Similar</span>
                <span>Random</span>
              </div>
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span>Trunk Gnarl</span>
                <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                  {treeCfg.gnarl <= 0.1
                    ? 'Straight'
                    : treeCfg.gnarl >= 0.65
                    ? 'Gnarled'
                    : 'Curved'}{' '}
                  ({Math.round(treeCfg.gnarl * 100)}%)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={treeCfg.gnarl}
                onChange={(e) =>
                  patchFloraSettings((cur) => {
                    const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                    return {
                      ...cur,
                      trees: { ...curTrees, gnarl: Number(e.target.value) },
                    };
                  })
                }
                className="w-full accent-[#2BB673]"
              />
              <div className="flex justify-between text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                <span>Straight</span>
                <span>Gnarled</span>
              </div>
              <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug pt-0.5">
                Organically twists trunks, sweeps simple curves, or bends into S-curves that straighten back upright.
              </p>
            </label>
          </div>
        </>
      )}

      {/* FLOWERS SUB-CONTROLS */}
      {brush === 'scatterFlower' && (() => {
        const enabledFlowers = floraCfg.flowerEnabledSlots ?? [true, true, true, true];
        const enabledCount = enabledFlowers.filter(Boolean).length;
        return (
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text="Flower Brush Slots" />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterFlower');
                    patchFloraSettings((cur) => ({
                      ...cur,
                      flowerPaintAll: true,
                      flowerEnabledSlots: [true, true, true, true],
                    }));
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledCount === 4
                      ? 'bg-[#EC4899] border-[#2F503B] text-white'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  All 4
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterFlower');
                    patchFloraSettings((cur) => {
                      const soloIdx = Math.max(0, Math.min(3, cur.activeFlowerSlot));
                      return {
                        ...cur,
                        flowerPaintAll: false,
                        flowerEnabledSlots: [
                          soloIdx === 0,
                          soloIdx === 1,
                          soloIdx === 2,
                          soloIdx === 3,
                        ],
                      };
                    });
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledCount === 1
                      ? 'bg-[#EC4899] border-[#2F503B] text-white'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  Single
                </button>
              </div>
            </div>
            <p className="text-[10.5px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
              Tick one flower or any group below, then paint directly on the land map.
            </p>

            <div className="space-y-1.5">
              {floraCfg.flowerSlots.map((slotKey, idx) => {
                const isChecked = enabledFlowers[idx];
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                      isChecked
                        ? 'bg-[#EC4899]/10 border-[#EC4899]/60'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43]/60 opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      aria-label={`Include Flower ${idx + 1} in brush`}
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        setTool('terrain');
                        setBrush('scatterFlower');
                        patchFloraSettings((cur) => {
                          const base = [...(cur.flowerEnabledSlots ?? [true, true, true, true])] as [
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                          ];
                          base[idx] = nextChecked;
                          if (!base.some(Boolean)) {
                            base[idx] = true;
                          }
                          const firstOn = base.findIndex(Boolean);
                          return {
                            ...cur,
                            flowerEnabledSlots: base,
                            flowerPaintAll: base.every(Boolean),
                            activeFlowerSlot: nextChecked ? idx : firstOn >= 0 ? firstOn : 0,
                          };
                        });
                      }}
                      className="accent-[#EC4899] w-3.5 h-3.5 shrink-0 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setTool('terrain');
                        setBrush('scatterFlower');
                        patchFloraSettings((cur) => ({
                          ...cur,
                          flowerPaintAll: false,
                          activeFlowerSlot: idx,
                          flowerEnabledSlots: [idx === 0, idx === 1, idx === 2, idx === 3],
                        }));
                      }}
                      title={`Paint only Flower ${idx + 1}`}
                      className={`w-5 h-5 rounded-md text-[10px] font-extrabold shrink-0 ${
                        isChecked
                          ? 'bg-[#EC4899] text-white'
                          : 'bg-[#D1E2CE] dark:bg-[#0F1C14] text-[#3C5C47] dark:text-[#9CB0A3]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                    <select
                      value={slotKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTool('terrain');
                        setBrush('scatterFlower');
                        patchFloraSettings((cur) => {
                          const nextSlots = [...cur.flowerSlots] as [string, string, string, string];
                          nextSlots[idx] = val;
                          return { ...cur, flowerSlots: nextSlots };
                        });
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-semibold truncate"
                    >
                      <optgroup label="Premade Flowers">
                        {FLOWER_STARTER_RECIPES.map((f) => (
                          <option key={`flower:${f.id}`} value={`flower:${f.id}`}>
                            {f.name}
                          </option>
                        ))}
                      </optgroup>
                      {savedFlowers.length > 0 && (
                        <optgroup label="Your Flower Maker Creations">
                          {savedFlowers.map((a) => (
                            <option key={`asset:${a.id}`} value={`asset:${a.id}`}>
                              {a.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => store.openPlantMaker(undefined, 'flower')}
              className="w-full py-2 px-3 rounded-xl bg-[#EC4899] hover:bg-[#DB2777] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Flower2 size={13} />
              <span>Create Custom Flower</span>
            </button>
          </div>
        );
      })()}

      {/* PLANTS SUB-CONTROLS */}
      {brush === 'scatterPlant' && (() => {
        const enabledPlants = floraCfg.plantEnabledSlots ?? [true, true, true, true];
        const enabledCount = enabledPlants.filter(Boolean).length;
        return (
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text="Plant Brush Slots" />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterPlant');
                    patchFloraSettings((cur) => ({
                      ...cur,
                      plantPaintAll: true,
                      plantEnabledSlots: [true, true, true, true],
                    }));
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledCount === 4
                      ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  All 4
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('scatterPlant');
                    patchFloraSettings((cur) => {
                      const soloIdx = Math.max(0, Math.min(3, cur.activePlantSlot));
                      return {
                        ...cur,
                        plantPaintAll: false,
                        plantEnabledSlots: [
                          soloIdx === 0,
                          soloIdx === 1,
                          soloIdx === 2,
                          soloIdx === 3,
                        ],
                      };
                    });
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap border ${
                    enabledCount === 1
                      ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  Single
                </button>
              </div>
            </div>
            <p className="text-[10.5px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
              Tick one plant or any group below (or click a number to solo it), then paint on the land map.
            </p>

            <div className="space-y-1.5">
              {floraCfg.plantSlots.map((slotKey, idx) => {
                const isChecked = enabledPlants[idx];
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                      isChecked
                        ? 'bg-[#2BB673]/12 border-[#2BB673]/60'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43]/60 opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      aria-label={`Include Plant ${idx + 1} in brush`}
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        setTool('terrain');
                        setBrush('scatterPlant');
                        patchFloraSettings((cur) => {
                          const base = [...(cur.plantEnabledSlots ?? [true, true, true, true])] as [
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                          ];
                          base[idx] = nextChecked;
                          if (!base.some(Boolean)) {
                            base[idx] = true;
                          }
                          const firstOn = base.findIndex(Boolean);
                          return {
                            ...cur,
                            plantEnabledSlots: base,
                            plantPaintAll: base.every(Boolean),
                            activePlantSlot: nextChecked ? idx : firstOn >= 0 ? firstOn : 0,
                          };
                        });
                      }}
                      className="accent-[#16A34A] w-3.5 h-3.5 shrink-0 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setTool('terrain');
                        setBrush('scatterPlant');
                        patchFloraSettings((cur) => ({
                          ...cur,
                          plantPaintAll: false,
                          activePlantSlot: idx,
                          plantEnabledSlots: [idx === 0, idx === 1, idx === 2, idx === 3],
                        }));
                      }}
                      title={`Paint only Plant ${idx + 1}`}
                      className={`w-5 h-5 rounded-md text-[10px] font-extrabold shrink-0 ${
                        isChecked
                          ? 'bg-[#2BB673] text-[#0D1A12]'
                          : 'bg-[#D1E2CE] dark:bg-[#0F1C14] text-[#3C5C47] dark:text-[#9CB0A3]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                    <select
                      value={slotKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTool('terrain');
                        setBrush('scatterPlant');
                        patchFloraSettings((cur) => {
                          const nextSlots = [...cur.plantSlots] as [string, string, string, string];
                          nextSlots[idx] = val;
                          return { ...cur, plantSlots: nextSlots };
                        });
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-semibold truncate"
                    >
                      <optgroup label="Premade Plants">
                        {PLANT_STARTER_PRESETS.map((p) => (
                          <option key={`plant:${p.id}`} value={`plant:${p.id}`}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Oak-Style Bushes">
                        {BUSH_STARTER_RECIPES.map((b) => (
                          <option key={`bush:${b.id}`} value={`bush:${b.id}`}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                      {savedPlants.length > 0 && (
                        <optgroup label="Your Plant &amp; Bush Creations">
                          {savedPlants.map((a) => (
                            <option key={`asset:${a.id}`} value={`asset:${a.id}`}>
                              {a.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => store.openPlantMaker(undefined, 'plant')}
                className="py-2 px-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                <Sprout size={13} />
                <span>Create Plant</span>
              </button>
              <button
                type="button"
                onClick={() => store.openPlantMaker(undefined, 'bush')}
                className="py-2 px-2 rounded-xl bg-[#20B46A] hover:bg-[#179456] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                <Trees size={13} />
                <span>Create Bush</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Persistent Default Spawn Tree Styles */}
      {brush === 'scatterTree' && (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel text="Default Spawn Trees" />
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3C5C47] dark:text-[#CBE0D2] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={defaultTreePrefs.autoApplyOnNewMaps}
                onChange={(e) => setAutoApplyDefaultTreeStyles(e.target.checked)}
                className="accent-[#2BB673]"
              />
              <span>Auto on new maps</span>
            </label>
          </div>
          <p className="text-[11px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
            Pick your default styles so newly spawned trees &amp; lands always use them.
          </p>

          {(
            [
              { slot: 'conifer', title: 'Conifers' },
              { slot: 'oak', title: 'Oaks' },
              { slot: 'birch', title: 'Birches' },
            ] as { slot: SpawnTreeCategory; title: string }[]
          ).map(({ slot, title }) => {
            const savedEntry = defaultTreePrefs.species[slot];
            const catalog = getTreeStyleChoiceCatalog(slot, store.customAssets);
            const stylizedItems = catalog.filter((c) => c.group === 'stylized');
            const ezItems = catalog.filter((c) => c.group === 'ezTree');
            const assetItems = catalog.filter((c) => c.group === 'customAsset');
            const currentSelectValue = savedEntry
              ? savedEntry.presetId && catalog.some((c) => c.id === savedEntry.presetId)
                ? savedEntry.presetId
                : '__custom__'
              : '';

            return (
              <div key={slot} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-[#EFE9DB]">
                    {title}
                  </span>
                  <button
                    type="button"
                    onClick={() => store.openTreeMaker(undefined, slot)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D8A52] dark:text-[#F3C454] hover:underline"
                    title={`Customize ${title} in Tree Maker`}
                  >
                    <Pencil size={10} />
                    <span>Edit in Studio</span>
                  </button>
                </div>
                <select
                  value={currentSelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      clearDefaultTreeStyle(slot);
                      return;
                    }
                    if (val === '__custom__') return;
                    const picked = catalog.find((c) => c.id === val);
                    if (!picked) return;
                    saveDefaultTreeStyle(slot, picked.buildConfig(), picked.label, picked.id);
                    store.applyDefaultTreeStylesToLevels('current');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-semibold focus:outline-none focus:border-[#F3C454]"
                >
                  <option value="">Built-in Default</option>
                  {savedEntry && currentSelectValue === '__custom__' && (
                    <option value="__custom__">Custom · {savedEntry.label}</option>
                  )}
                  {stylizedItems.length > 0 && (
                    <optgroup label="Stylized Canopy Styles">
                      {stylizedItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {ezItems.length > 0 && (
                    <optgroup label="EZ-Tree Branching Styles">
                      {ezItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {assetItems.length > 0 && (
                    <optgroup label="Your Saved Tree Assets">
                      {assetItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            );
          })}

          {Object.keys(defaultTreePrefs.species).length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  store.applyDefaultTreeStylesToLevels('current');
                  setAppliedTreeDefaultsNote('current');
                  window.setTimeout(() => setAppliedTreeDefaultsNote(null), 2000);
                }}
                className="py-1.5 px-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] hover:border-[#F3C454] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-bold transition-colors"
              >
                {appliedTreeDefaultsNote === 'current' ? 'Applied Here' : 'Apply to Land'}
              </button>
              <button
                type="button"
                onClick={() => {
                  store.applyDefaultTreeStylesToLevels('all');
                  setAppliedTreeDefaultsNote('all');
                  window.setTimeout(() => setAppliedTreeDefaultsNote(null), 2000);
                }}
                className="py-1.5 px-2 rounded-xl bg-[#2BB673] hover:bg-[#32C880] border-2 border-[#2F503B] text-[#0D1A12] text-[11px] font-extrabold transition-colors"
              >
                {appliedTreeDefaultsNote === 'all' ? 'Applied to All' : 'Apply to All Lands'}
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

import React from 'react';
import {
  Eraser,
  Lock,
  Paintbrush,
  RotateCcw,
  Trash2,
  Unlock,
  Waves,
} from 'lucide-react';
import type {
  TerrainData,
  WaterEcosystemPropKind,
  WaterMakerConfig,
  WaterSoilType,
} from '../../../types/maker';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import {
  IslandTerrain,
  SCRATCH_WATER_CONFIG,
  WATER_ECOSYSTEM_PRESETS,
  WATER_ECOSYSTEM_PROP_CATALOG,
  WATER_SOIL_OPTIONS,
  WATER_SURFACE_STYLE_META,
  clearAllPaintedWater,
  clearSelectedWaterMask,
  createDefaultDirtAndRoadConfig,
  createDefaultWaterBodies,
  createDefaultWaterMakerConfig,
  createInitialTerrain,
  rebuildPaintedWaterOnTerrain,
  resolveStrokeWaterConfig,
  resolveWaterEcosystemProps,
  selectAllWaterCells,
  waterSoilTypeToLayerIndex,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import { DrawnTextureBrushIcon } from '../DrawnWorldIcons';
import { WaterCrossSectionPreview } from '../WaterCrossSectionPreview';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldWaterDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  setBrushRadius,
  terrain,
  asideScrollClass,
  controlHintBadge,
}) => {
  const waterBodies = terrain.waterBodies ?? createDefaultWaterBodies();
  const selectedWb =
    waterBodies.find((wb) => wb.id === store.selectedWaterBodyId) ?? waterBodies[0] ?? null;
  const paintedStrokes = terrain.paintedWaterStrokes ?? [];
  const highlightedStrokeCount = paintedStrokes.filter((s) => s.highlighted).length;
  const highlightedBodyCount = waterBodies.filter((wb) => wb.highlighted).length;
  const highlightedWaterCellCount = (terrain.selectedWaterMask ?? []).reduce(
    (acc, v) => (v > 0.1 ? acc + 1 : acc),
    0
  );
  const hasWaterHighlight =
    highlightedStrokeCount > 0 || highlightedBodyCount > 0 || highlightedWaterCellCount > 0;
  const firstHighlightedStroke = paintedStrokes.find((s) => s.highlighted);
  const baseWmc: WaterMakerConfig = {
    ...createDefaultWaterMakerConfig(),
    ...(terrain.waterMakerConfig ?? {}),
  };
  const wmc: WaterMakerConfig = firstHighlightedStroke
    ? resolveStrokeWaterConfig(firstHighlightedStroke, baseWmc)
    : baseWmc;
  const ecoProps = resolveWaterEcosystemProps(wmc);
  const paintedWaterCount = paintedStrokes.length;

  const WATER_REBUILD_KEYS: Array<keyof WaterMakerConfig> = [
    'presetId',
    'defaultWidth',
    'depth',
    'lockDepth',
    'waterLevelOffset',
    'bankSlope',
    'bankBench',
    'bedRoughness',
    'edgeRoughness',
    'topRimSoil',
    'bankSoil',
    'bedSoil',
    'topRimAltitude',
    'bankTransitionAltitude',
    'layerContrast',
    'grassOverhangEnabled',
    'surfaceStyle',
    'swampMist',
  ];

  const patchWaterMaker = (
    label: string,
    patch: Partial<WaterMakerConfig>,
    recordUndo = false
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curCfg: WaterMakerConfig = {
          ...createDefaultWaterMakerConfig(),
          ...(base.waterMakerConfig ?? {}),
        };
        const nextCfg: WaterMakerConfig = { ...curCfg, ...patch };
        const curStrokes = base.paintedWaterStrokes ?? [];
        const curBodies = base.waterBodies ?? [];
        const hasHighlightedStrokes = curStrokes.some((s) => s.highlighted);
        const hasHighlightedBodies = curBodies.some((wb) => wb.highlighted);
        const hasHighlightedMask = (base.selectedWaterMask ?? []).some((v) => v > 0.1);
        const isScopedToHighlight =
          hasHighlightedStrokes || hasHighlightedBodies || hasHighlightedMask;

        const hasLiveVisualPatch =
          'waterColor' in patch ||
          'deepColor' in patch ||
          'clarity' in patch ||
          'murkiness' in patch ||
          'opacity' in patch ||
          'foamAmount' in patch ||
          'waveSpeed' in patch ||
          'windRipple' in patch ||
          'flowSpeed' in patch ||
          'swampMist' in patch ||
          'waterLevelOffset' in patch ||
          'depth' in patch ||
          'bankSlope' in patch ||
          'ecosystemProps' in patch;

        const nextStrokes = curStrokes.map((st) => {
          const lockedCfg = resolveStrokeWaterConfig(st, curCfg);
          if (isScopedToHighlight && st.highlighted) {
            return {
              ...st,
              config: {
                ...lockedCfg,
                ...patch,
              },
            };
          }
          return st.config ? st : { ...st, config: lockedCfg };
        });

        const shouldRebuildPainted =
          isScopedToHighlight &&
          hasHighlightedStrokes &&
          (WATER_REBUILD_KEYS.some((k) => k in patch) || 'ecosystemProps' in patch);

        const nextBodies =
          isScopedToHighlight && hasLiveVisualPatch && curBodies.length > 0
            ? curBodies.map((wb) => {
                if (!wb.highlighted) return wb;
                const targetCfg: WaterMakerConfig = {
                  ...curCfg,
                  ...patch,
                };
                return {
                  ...wb,
                  ...('waterColor' in patch ? { waterColor: targetCfg.waterColor } : {}),
                  ...('deepColor' in patch ? { deepMurkColor: targetCfg.deepColor } : {}),
                  ...('clarity' in patch ? { clarity: targetCfg.clarity } : {}),
                  ...('murkiness' in patch ? { murkiness: targetCfg.murkiness } : {}),
                  ...('opacity' in patch ? { opacity: targetCfg.opacity } : {}),
                  ...('foamAmount' in patch ? { foamAmount: targetCfg.foamAmount } : {}),
                  ...('waveSpeed' in patch ? { waveSpeed: targetCfg.waveSpeed } : {}),
                  ...('windRipple' in patch ? { windRipple: targetCfg.windRipple } : {}),
                  ...('flowSpeed' in patch ? { flowSpeed: targetCfg.flowSpeed } : {}),
                  ...('swampMist' in patch ? { swampMist: targetCfg.swampMist } : {}),
                  ...('waterLevelOffset' in patch
                    ? { waterLevelOffset: targetCfg.waterLevelOffset }
                    : {}),
                  ...('depth' in patch ? { depth: targetCfg.depth } : {}),
                  ...('bankSlope' in patch ? { bankSlope: targetCfg.bankSlope } : {}),
                  ...('ecosystemProps' in patch
                    ? { ecosystemProps: resolveWaterEcosystemProps(targetCfg).map((p) => ({ ...p })) }
                    : {}),
                };
              })
            : curBodies;

        const curDirt = base.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
        const nextDirt =
          'bankTintColor' in patch || 'bedTintColor' in patch
            ? {
                ...curDirt,
                ...(patch.bankTintColor ? { shoreEarthColor: patch.bankTintColor } : {}),
                ...(patch.bedTintColor ? { pebbleColor: patch.bedTintColor } : {}),
              }
            : curDirt;

        const curGrass = resolveGrassConfig(lvl.grass);
        const nextGrass =
          'grassOverhangEnabled' in patch || 'layerContrast' in patch
            ? {
                ...curGrass,
                ...('grassOverhangEnabled' in patch
                  ? { underlayerOverhang: Boolean(nextCfg.grassOverhangEnabled) }
                  : {}),
                ...('layerContrast' in patch
                  ? { underlayerContrast: nextCfg.layerContrast }
                  : {}),
              }
            : lvl.grass;

        let nextTerrain: TerrainData = {
          ...base,
          waterMakerConfig: nextCfg,
          paintedWaterStrokes: nextStrokes,
          waterBodies: nextBodies,
          dirtAndRoadConfig: nextDirt,
        };

        if (shouldRebuildPainted) {
          nextTerrain = rebuildPaintedWaterOnTerrain(nextTerrain);
        } else {
          nextTerrain = {
            ...nextTerrain,
            revision: (base.revision ?? 0) + 1,
          };
        }

        return {
          ...lvl,
          ...(nextGrass ? { grass: nextGrass } : {}),
          terrain: nextTerrain,
        };
      },
      recordUndo
    );
  };

  const handleSelectAllWater = () => {
    store.updateLevel(
      'highlight all water in orange',
      (lvl) => ({
        ...lvl,
        terrain: selectAllWaterCells(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const handleClearWaterHighlight = () => {
    store.updateLevel(
      'clear orange water highlight',
      (lvl) => ({
        ...lvl,
        terrain: clearSelectedWaterMask(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const updateEcoProp = (
    kind: WaterEcosystemPropKind,
    propPatch: { enabled?: boolean; density?: number },
    recordUndo = false
  ) => {
    const nextProps = ecoProps.map((slot) =>
      slot.kind === kind ? { ...slot, ...propPatch } : slot
    );
    patchWaterMaker(`update ${kind}`, { ecosystemProps: nextProps }, recordUndo);
  };

  const handleClearAllWater = () => {
    store.updateLevel(
      'clear painted water',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: clearAllPaintedWater(base),
        };
      },
      true
    );
  };

  const addNewWater = (kind: 'lake' | 'river') => {
    const cx = Math.round((Math.random() - 0.5) * 55);
    const cz = Math.round((Math.random() - 0.5) * 55);
    store.addWaterBody(kind, [cx, cz]);
  };

  const handleAutoLayerBanksAndBed = () => {
    store.updateLevel(
      'auto-layer water banks and bed',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const size = base.size;
        const width = size + 1;
        const heights = base.heights;
        const nextLayers = [...base.layers];
        const wLevel = IslandTerrain.waterLevel + Math.max(0, wmc.waterLevelOffset ?? 0.04);
        const rimLayer = waterSoilTypeToLayerIndex(wmc.topRimSoil);
        const bankLayer = waterSoilTypeToLayerIndex(wmc.bankSoil);
        const bedLayer = waterSoilTypeToLayerIndex(wmc.bedSoil);

        const isRiverOrBank = new Uint8Array(width * width);
        for (let r = 0; r < width; r++) {
          for (let c = 0; c < width; c++) {
            const idx = r * width + c;
            const rel = heights[idx] - wLevel;
            if (rel <= wmc.bankTransitionAltitude) {
              nextLayers[idx] = bedLayer;
              isRiverOrBank[idx] = 2;
            } else if (rel < wmc.topRimAltitude) {
              let nearSubmerged = false;
              for (let dr = -2; dr <= 2 && !nearSubmerged; dr++) {
                for (let dcOff = -2; dcOff <= 2; dcOff++) {
                  const nr = r + dr;
                  const nc = c + dcOff;
                  if (nr >= 0 && nr < width && nc >= 0 && nc < width) {
                    if (heights[nr * width + nc] <= wLevel - 0.12) {
                      nearSubmerged = true;
                      break;
                    }
                  }
                }
              }
              if (nearSubmerged) {
                nextLayers[idx] = bankLayer;
                isRiverOrBank[idx] = 1;
              }
            }
          }
        }

        for (let r = 1; r < width - 1; r++) {
          for (let c = 1; c < width - 1; c++) {
            const idx = r * width + c;
            if (isRiverOrBank[idx] !== 0 || heights[idx] < wLevel + 0.05) continue;
            let touchesBank = false;
            for (let dr = -1; dr <= 1 && !touchesBank; dr++) {
              for (let dcOff = -1; dcOff <= 1; dcOff++) {
                if (isRiverOrBank[(r + dr) * width + (c + dcOff)] === 1) {
                  touchesBank = true;
                  break;
                }
              }
            }
            if (touchesBank) {
              nextLayers[idx] = rimLayer;
            }
          }
        }

        const curGrass = resolveGrassConfig(lvl.grass);
        return {
          ...lvl,
          grass: {
            ...curGrass,
            enabled: true,
            quality: curGrass.quality === 'off' ? 'lush' : curGrass.quality,
            underlayerOverhang: wmc.grassOverhangEnabled,
            underlayerContrast: wmc.layerContrast,
          },
          terrain: {
            ...base,
            layers: nextLayers,
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const propGroups: Array<{
    id: 'surfaceAir' | 'bankShallow' | 'bedWater' | 'oceanCoastal';
    title: string;
    accent: string;
  }> = [
    { id: 'surfaceAir', title: 'Surface & Air', accent: 'text-sky-500 dark:text-sky-300' },
    { id: 'bankShallow', title: 'Banks & Shallows', accent: 'text-emerald-600 dark:text-emerald-300' },
    { id: 'bedWater', title: 'Submerged Bed & Fish', accent: 'text-cyan-600 dark:text-cyan-300' },
    { id: 'oceanCoastal', title: 'Ocean & Coastal Reef Life', accent: 'text-teal-600 dark:text-teal-300' },
  ];

  const liveWidth = wmc.defaultWidth ?? 5.5;
  const lockDepthOn = wmc.lockDepth !== false;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Waves size={16} className="text-[#38BDF8] shrink-0" />
          <h2 className="text-sm font-extrabold truncate">Water &amp; Ecosystem Maker</h2>
        </div>
        {paintedWaterCount > 0 && (
          <button
            type="button"
            onClick={handleClearAllWater}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-bold transition shrink-0"
            title="Erase all painted water and restore underlying ground"
          >
            <Trash2 size={11} /> Clear Water
          </button>
        )}
      </div>

      {/* Paint & Erase Water Action Bar */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('carveRiver');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'carveRiver'
                ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0EA5E9]/50'
            }`}
          >
            <Paintbrush size={12} /> River
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('paintWaterLake');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'paintWaterLake'
                ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0284C7]/50'
            }`}
          >
            <Waves size={12} /> Lake / Pond
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('eraseWater');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'eraseWater'
                ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-rose-500/50'
            }`}
          >
            <Eraser size={12} /> Erase
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => addNewWater('river')}
            className="py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#1F2430] text-slate-600 dark:text-slate-300 hover:text-sky-400 transition"
          >
            + Quick River
          </button>
          <button
            type="button"
            onClick={() => addNewWater('lake')}
            className="py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#1F2430] text-slate-600 dark:text-slate-300 hover:text-sky-400 transition"
          >
            + Quick Lake
          </button>
          <button
            type="button"
            data-testid="auto-layer-river-btn"
            onClick={handleAutoLayerBanksAndBed}
            className="py-1 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition"
            title="Apply current Rim, Bank, and Bed soil tiers to all carved shorelines"
          >
            Auto-Layer
          </button>
        </div>
      </div>

      {/* ORANGE HIGHLIGHT SELECTION FOR WATER AREAS */}
      <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#FF8C24] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="Highlight Water to Edit" />
          <span className="px-2 py-0.5 rounded-lg bg-[#FF8C24]/20 border border-[#FF8C24]/60 text-[10px] font-black uppercase text-[#D97706] dark:text-[#FFB366] shrink-0">
            {hasWaterHighlight
              ? `${Math.max(highlightedStrokeCount + highlightedBodyCount, 1)} Highlighted`
              : 'Next Stroke Mode'}
          </span>
        </div>

        <button
          type="button"
          data-testid="water-brush-selectWater"
          onClick={() => {
            setTool('terrain');
            setBrush('selectWater');
          }}
          className={`w-full p-2 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
            activeTool === 'terrain' && brush === 'selectWater'
              ? 'bg-[#FF8C24] border-[#3B1D06] text-[#17110B] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
              : 'bg-[#2A1C11] border-[#FF8C24] text-[#FFF4E6] hover:bg-[#382516] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_3px_0_rgba(10,20,14,0.4)]'
          }`}
        >
          <DrawnTextureBrushIcon texture="selectTexture" size={36} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                HIGHLIGHT WATER
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                  activeTool === 'terrain' && brush === 'selectWater'
                    ? 'bg-[#3B1D06] text-[#FFD099]'
                    : 'bg-[#FF8C24]/25 text-[#FFB366]'
                }`}
              >
                Shaded Orange
              </span>
            </div>
            <div
              className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                activeTool === 'terrain' && brush === 'selectWater'
                  ? 'text-[#3B1D06]'
                  : 'text-[#F5CBA7]'
              }`}
            >
              Brush over any creek, river, pond, or swamp to highlight in orange &amp; tweak ONLY that area
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleSelectAllWater}
            className="py-1.5 px-2 rounded-xl border-2 border-[#FF8C24]/70 bg-[#2A1C11] hover:bg-[#3A2617] text-[#FFD099] text-[10px] font-black uppercase tracking-wide transition-colors"
            title="Highlight all painted water bodies in shaded orange"
          >
            Highlight All Water
          </button>
          <button
            type="button"
            onClick={handleClearWaterHighlight}
            disabled={!hasWaterHighlight}
            className={`py-1.5 px-2 rounded-xl border-2 text-[10px] font-black uppercase tracking-wide transition-colors ${
              hasWaterHighlight
                ? 'border-[#FF8C24] bg-[#FF8C24] hover:bg-[#F97316] text-[#17110B]'
                : 'border-[#365B43]/40 bg-[#E6F0E4]/40 dark:bg-[#182C20]/40 text-slate-400 dark:text-[#667A6E] cursor-not-allowed'
            }`}
            title="Clear the orange water highlight so sliders only configure your next water stroke"
          >
            Clear Orange
          </button>
        </div>

        <p className="text-[10px] font-bold text-[#3C5C47] dark:text-[#E5C8A8] leading-snug">
          {hasWaterHighlight ? (
            <>
              Tweaking sliders or presets below updates <strong className="text-slate-900 dark:text-white">ONLY</strong> the water highlighted in{' '}
              <strong className="text-[#EA580C] dark:text-[#FF8C24]">ORANGE</strong>.
            </>
          ) : (
            <>
              No water highlighted — changing presets or sliders configures your <strong className="text-slate-900 dark:text-white">NEXT</strong> painted water without changing existing water.
            </>
          )}
        </p>
      </div>

      {/* 1. START ECOSYSTEM (PRESETS OR SCRATCH) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="1. Ecosystem (Presets or Scratch)" />
          <button
            type="button"
            onClick={() => {
              patchWaterMaker('start water from scratch', SCRATCH_WATER_CONFIG, true);
              if (!hasWaterHighlight) {
                setTool('terrain');
                setBrush('paintWaterLake');
              }
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold transition shrink-0 ${
              wmc.presetId === 'scratch'
                ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                : 'bg-white dark:bg-[#171A23] border-slate-300/70 dark:border-white/15 hover:border-sky-400'
            }`}
            title="Clear props to a clean neutral water body so you can build your own ecosystem from scratch"
          >
            <RotateCcw size={10} /> Start from Scratch
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          {hasWaterHighlight
            ? 'Presets and controls below update ONLY your orange-highlighted water area live.'
            : 'Pick an ecosystem or Start from Scratch for your next water stroke — existing unhighlighted water stays untouched.'}
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {WATER_ECOSYSTEM_PRESETS.map((preset) => {
            const isSelected = wmc.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  patchWaterMaker(`apply ${preset.label} ecosystem`, preset.config, true);
                  setTool('terrain');
                  setBrush(preset.recommendedBrush);
                  setBrushRadius(Math.max(2, Math.min(20, Math.round(preset.config.defaultWidth * 2) / 2)));
                }}
                className={`px-2 py-1.5 rounded-xl text-left border transition ${
                  isSelected
                    ? 'bg-sky-500/15 dark:bg-sky-500/20 border-sky-400 shadow-sm'
                    : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="text-[10px] font-extrabold leading-tight truncate">
                    {preset.label}
                  </span>
                </div>
                <div className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-2">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. WATER PROFILE & CROSS-SECTION (LIVE) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="2. Water Profile &amp; Shape (Live)" />
        <WaterCrossSectionPreview
          config={wmc}
          onChange={(patch, recordUndo) =>
            patchWaterMaker('adjust water cross-section', patch, recordUndo)
          }
        />

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Channel / Basin Width</span>
            <span className="tabular-nums text-slate-500">{(liveWidth * 2).toFixed(1)}m</span>
          </div>
          <input
            type="range"
            min={1.8}
            max={16.0}
            step={0.2}
            value={liveWidth}
            onChange={(e) => {
              const nextW = Number(e.target.value);
              patchWaterMaker('adjust water width', { defaultWidth: nextW });
              setBrushRadius(Math.max(2, Math.min(24, Math.round(nextW * 2) / 2)));
            }}
            className="w-full accent-[#0EA5E9]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Narrow Creek</span>
            <span>Broad Lake / River</span>
          </div>
        </label>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span>Water Depth (Shallow ↔ Deep)</span>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-slate-500">{wmc.depth.toFixed(2)}m</span>
              <button
                type="button"
                onClick={() =>
                  patchWaterMaker('toggle lock water depth', { lockDepth: !lockDepthOn }, true)
                }
                className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold border transition ${
                  lockDepthOn
                    ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                    : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/15 text-slate-500'
                }`}
                title="Lock uniform bed depth as you paint"
              >
                {lockDepthOn ? <Lock size={9} /> : <Unlock size={9} />}
                {lockDepthOn ? 'Locked' : 'Free'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0.4}
            max={4.5}
            step={0.05}
            value={wmc.depth}
            onChange={(e) => patchWaterMaker('adjust water depth', { depth: Number(e.target.value) })}
            className="w-full accent-[#0EA5E9]"
          />
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Water Surface Altitude</span>
            <span className="tabular-nums text-slate-500">
              +{(wmc.waterLevelOffset ?? 0.04).toFixed(2)}m
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.4}
            step={0.01}
            value={wmc.waterLevelOffset ?? 0.04}
            onChange={(e) =>
              patchWaterMaker('adjust water surface altitude', {
                waterLevelOffset: Number(e.target.value),
              })
            }
            className="w-full accent-[#0EA5E9]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Bank Slope (Steep Drop ↔ Gentle Beach)</span>
            <span className="tabular-nums text-slate-500">
              {Math.round(wmc.bankSlope * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1.0}
            step={0.05}
            value={wmc.bankSlope}
            onChange={(e) =>
              patchWaterMaker('adjust bank slope', { bankSlope: Number(e.target.value) })
            }
            className="w-full accent-[#F59E0B]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Shallow Wading Shelf</span>
            <span className="tabular-nums text-slate-500">
              {Math.round((wmc.bankBench ?? 0.34) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={wmc.bankBench ?? 0.34}
            onChange={(e) =>
              patchWaterMaker('adjust shallow wading shelf', { bankBench: Number(e.target.value) })
            }
            className="w-full accent-[#10B981]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Shore Roughness</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((wmc.edgeRoughness ?? 0.48) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wmc.edgeRoughness ?? 0.48}
              onChange={(e) =>
                patchWaterMaker('adjust shore edge roughness', {
                  edgeRoughness: Number(e.target.value),
                })
              }
              className="w-full accent-[#0EA5E9]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Bed Unevenness</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((wmc.bedRoughness ?? 0.35) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wmc.bedRoughness ?? 0.35}
              onChange={(e) =>
                patchWaterMaker('adjust bed roughness', { bedRoughness: Number(e.target.value) })
              }
              className="w-full accent-[#0EA5E9]"
            />
          </label>
        </div>
      </div>

      {/* 3. BANK & BED SOIL LAYERING (ALTITUDE & CONTRAST) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="3. Bank &amp; Bed Soil Layering (Live)" />

        {/* Tier 1: Top Rim Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              1. Top Rim Soil
            </span>
            <select
              value={wmc.topRimSoil}
              onChange={(e) =>
                patchWaterMaker(
                  'change top rim soil',
                  { topRimSoil: e.target.value as WaterSoilType },
                  true
                )
              }
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-bold border border-slate-300/60 dark:border-white/10"
            >
              {WATER_SOIL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Rim Layer Altitude (above waterline)</span>
              <span className="tabular-nums text-slate-500">
                +{wmc.topRimAltitude.toFixed(2)}m
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.2}
              step={0.05}
              value={wmc.topRimAltitude}
              onChange={(e) =>
                patchWaterMaker('adjust top rim altitude', {
                  topRimAltitude: Number(e.target.value),
                })
              }
              className="w-full accent-[#22C55E]"
            />
          </label>
        </div>

        {/* Tier 2: Bank Slope Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              2. Bank Wall Soil
            </span>
            <select
              value={wmc.bankSoil}
              onChange={(e) =>
                patchWaterMaker(
                  'change bank soil',
                  { bankSoil: e.target.value as WaterSoilType },
                  true
                )
              }
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-bold border border-slate-300/60 dark:border-white/10"
            >
              {WATER_SOIL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Bank → Bed Transition Altitude</span>
              <span className="tabular-nums text-slate-500">
                {wmc.bankTransitionAltitude >= 0 ? '+' : ''}
                {wmc.bankTransitionAltitude.toFixed(2)}m
              </span>
            </div>
            <input
              type="range"
              min={-1.4}
              max={0.2}
              step={0.05}
              value={wmc.bankTransitionAltitude}
              onChange={(e) =>
                patchWaterMaker('adjust bank transition altitude', {
                  bankTransitionAltitude: Number(e.target.value),
                })
              }
              className="w-full accent-[#F59E0B]"
            />
          </label>
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span>Bank Soil Tint</span>
            <input
              type="color"
              value={wmc.bankTintColor}
              onChange={(e) =>
                patchWaterMaker('tint bank soil', { bankTintColor: e.target.value })
              }
              className="w-7 h-4 rounded border-0 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {/* Tier 3: Water Bed Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-sky-600 dark:text-sky-400">
              3. Water Bed Soil
            </span>
            <select
              value={wmc.bedSoil}
              onChange={(e) =>
                patchWaterMaker(
                  'change bed soil',
                  { bedSoil: e.target.value as WaterSoilType },
                  true
                )
              }
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-bold border border-slate-300/60 dark:border-white/10"
            >
              {WATER_SOIL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span>Bed &amp; Pebble Tint</span>
            <input
              type="color"
              value={wmc.bedTintColor}
              onChange={(e) =>
                patchWaterMaker('tint water bed', { bedTintColor: e.target.value })
              }
              className="w-7 h-4 rounded border-0 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {/* Layering Contrast & Overhang */}
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Layering Contrast (Soft Blend ↔ Crisp)</span>
            <span className="tabular-nums text-slate-500">
              {Math.round(wmc.layerContrast * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={1.5}
            step={0.05}
            value={wmc.layerContrast}
            onChange={(e) =>
              patchWaterMaker('adjust soil layer contrast', {
                layerContrast: Number(e.target.value),
              })
            }
            className="w-full accent-[#22C55E]"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
          <span>3D Overhanging Grass Bank Lip</span>
          <input
            type="checkbox"
            checked={wmc.grassOverhangEnabled}
            onChange={(e) =>
              patchWaterMaker(
                'toggle grass bank overhang',
                { grassOverhangEnabled: e.target.checked },
                true
              )
            }
            className="accent-[#22C55E] w-4 h-4"
          />
        </label>
      </div>

      {/* 4. WATER TYPE, SURFACE & COLOR (LIVE) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="4. Water Type, Surface &amp; Color (Live)" />

        <div className="grid grid-cols-3 gap-1">
          {WATER_SURFACE_STYLE_META.map((st) => {
            const active = wmc.surfaceStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => patchWaterMaker(`set ${st.label} water`, st.patch, true)}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold border transition ${
                  active
                    ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white'
                    : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[11px] font-semibold">
            <span>Shallow</span>
            <input
              type="color"
              value={wmc.waterColor}
              onChange={(e) =>
                patchWaterMaker('change shallow water color', { waterColor: e.target.value })
              }
              className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[11px] font-semibold">
            <span>Deep</span>
            <input
              type="color"
              value={wmc.deepColor}
              onChange={(e) =>
                patchWaterMaker('change deep water color', { deepColor: e.target.value })
              }
              className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        {(
          [
            {
              key: 'clarity',
              label: 'See-Through Clarity',
              min: 0,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'murkiness',
              label: 'Murkiness & Silt',
              min: 0,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'opacity',
              label: 'Surface Opacity & Reflection',
              min: 0.25,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'foamAmount',
              label: 'Shoreline Foam & Whitewater',
              min: 0,
              max: 1.5,
              step: 0.05,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'waveSpeed',
              label: 'Wave Speed',
              min: 0.05,
              max: 2.2,
              step: 0.05,
              fmt: (v: number) => `${v.toFixed(2)}×`,
            },
            {
              key: 'windRipple',
              label: 'Wind Ripples',
              min: 0.05,
              max: 1.6,
              step: 0.05,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'flowSpeed',
              label: 'Current Flow Speed',
              min: 0,
              max: 3.0,
              step: 0.05,
              fmt: (v: number) => `${v.toFixed(1)}×`,
            },
          ] as const
        ).map((s) => {
          const val = wmc[s.key];
          return (
            <label key={s.key} className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>{s.label}</span>
                <span className="tabular-nums text-slate-500">{s.fmt(val)}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={val}
                onChange={(e) =>
                  patchWaterMaker(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })
                }
                className="w-full accent-[#0EA5E9]"
              />
            </label>
          );
        })}

        <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer pt-0.5">
          <span>Low Swamp Mist &amp; Surface Haze</span>
          <input
            type="checkbox"
            checked={Boolean(wmc.swampMist)}
            onChange={(e) =>
              patchWaterMaker('toggle swamp mist', { swampMist: e.target.checked }, true)
            }
            className="accent-[#10B981] w-4 h-4"
          />
        </label>
      </div>

      {/* 5. ECOSYSTEM PROPS & WILDLIFE */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-3">
        <FieldLabel text="5. Ecosystem Props &amp; Wildlife (Live)" />
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          Tick what lives in your water and tune each prop&apos;s density—placed automatically on
          the surface, banks, or submerged bed.
        </p>

        {propGroups.map((group) => {
          const items = WATER_ECOSYSTEM_PROP_CATALOG.filter((c) => c.zone === group.id);
          return (
            <div
              key={group.id}
              className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-extrabold uppercase tracking-wide ${group.accent}`}>
                  {group.title}
                </span>
                {group.id === 'oceanCoastal' && (
                  <label className="flex items-center gap-1 text-[9px] font-bold text-slate-500 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(wmc.includeOceanLife)}
                      onChange={(e) =>
                        patchWaterMaker(
                          'toggle ocean shore ecosystem',
                          { includeOceanLife: e.target.checked },
                          true
                        )
                      }
                      className="accent-[#14B8A6] w-3.5 h-3.5"
                    />
                    Ocean Shores
                  </label>
                )}
              </div>

              <div className="space-y-1.5">
                {items.map((item) => {
                  const slot = ecoProps.find((p) => p.kind === item.kind) ?? {
                    id: `wprop-${item.kind}`,
                    kind: item.kind,
                    enabled: false,
                    density: 0.55,
                  };
                  return (
                    <div key={item.kind} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={slot.enabled}
                            onChange={(e) =>
                              updateEcoProp(item.kind, { enabled: e.target.checked }, true)
                            }
                            className="accent-[#0EA5E9] w-3.5 h-3.5 shrink-0"
                          />
                          <span className="truncate" title={item.hint}>
                            {item.label}
                          </span>
                        </label>
                        <span className="tabular-nums text-[10px] text-slate-500 shrink-0">
                          {slot.enabled ? `${Math.round(slot.density * 100)}%` : 'Off'}
                        </span>
                      </div>
                      {slot.enabled && (
                        <div className="flex items-center gap-2 pl-5">
                          <span className="text-[9px] text-slate-400">Sparse</span>
                          <input
                            type="range"
                            min={0.1}
                            max={1.4}
                            step={0.05}
                            value={slot.density}
                            onChange={(e) =>
                              updateEcoProp(item.kind, { density: Number(e.target.value) })
                            }
                            className="flex-1 accent-[#0EA5E9]"
                          />
                          <span className="text-[9px] text-slate-400">Dense</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 6. WATER BODIES IN WORLD */}
      {waterBodies.length > 0 && (
        <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
          <FieldLabel text={`Water Bodies (${waterBodies.length})`} />
          <div className="space-y-1 max-h-32 overflow-y-auto maker-scroll">
            {waterBodies.map((wb) => {
              const active = selectedWb?.id === wb.id;
              return (
                <div
                  key={wb.id}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border transition ${
                    active
                      ? 'bg-sky-500/15 border-sky-400'
                      : 'bg-white dark:bg-[#171A23] border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      store.setSelectedWaterBodyId(wb.id);
                      store.focusCameraOnWorldPoint({
                        id: wb.id,
                        x: wb.center[0],
                        y: IslandTerrain.waterLevel,
                        z: wb.center[1],
                        distance: 32,
                      });
                    }}
                    className="flex items-center gap-2 flex-1 min-w-0 text-left text-[11px] font-bold"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                      style={{ backgroundColor: wb.waterColor }}
                    />
                    <span className="truncate flex-1">{wb.name}</span>
                    <span className="text-[9px] uppercase text-slate-400">{wb.kind}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => store.deleteWaterBody(wb.id)}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-500 transition"
                    title="Remove water body"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};

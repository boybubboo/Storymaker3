import React from 'react';
import { Plus, Sparkles, Sprout, Trash2 } from 'lucide-react';
import type {
  GrassExtraPropKind,
  GrassExtraPropSlot,
  GrassFieldConfig,
  GrassPresetId,
  GrassQuality,
  GrassVarietyKind,
  GrassVarietySlot,
} from '../../../types/maker';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import {
  GRASS_EXTRA_PROP_CATALOG,
  GRASS_PRESETS,
  GRASS_VARIETY_CATALOG,
  clearSelectedGrassMask,
  createInitialTerrain,
  resolveEffectiveGrassPresetConfig,
  resolveGrassExtraProps,
  resolveGrassVarieties,
  resolveGrassZoneConfig,
  selectAllGrassCells,
  snapshotGrassZoneStyle,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import { DrawnTextureBrushIcon } from '../DrawnWorldIcons';
import { SurfaceTextureControls } from '../SurfaceTextureControls';
import { SkeuoHoverTip } from '../WorldBuilderGuide';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldGrassDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  terrain,
  asideScrollClass,
  controlHintBadge,
}) => {
  const currentLevel = store.currentLevel;
  if (!currentLevel) return null;

  const baseGrassCfg = resolveGrassConfig(currentLevel.grass);
  const selectedGrassMask = terrain.selectedGrassMask ?? [];
  let highlightedGrassCellCount = 0;
  let firstHighlightedCellIdx = -1;
  let dominantHighlightedCode = 0;
  const codeCounts = new Map<number, number>();
  for (let i = 0; i < selectedGrassMask.length; i++) {
    if ((selectedGrassMask[i] ?? 0) > 0.1) {
      highlightedGrassCellCount++;
      if (firstHighlightedCellIdx < 0) firstHighlightedCellIdx = i;
      const c = terrain.grassPresetGrid?.[i] ?? 0;
      if (c > 0) {
        const nextCnt = (codeCounts.get(c) ?? 0) + 1;
        codeCounts.set(c, nextCnt);
        if (
          dominantHighlightedCode === 0 ||
          nextCnt > (codeCounts.get(dominantHighlightedCode) ?? 0)
        ) {
          dominantHighlightedCode = c;
        }
      }
    }
  }
  const hasGrassHighlight = highlightedGrassCellCount > 0;
  const grassCfg: GrassFieldConfig = (() => {
    if (!hasGrassHighlight) return baseGrassCfg;
    const zoneResolved =
      dominantHighlightedCode > 0
        ? resolveGrassZoneConfig(dominantHighlightedCode, baseGrassCfg)
        : baseGrassCfg;
    const cellUnderlayerCov =
      firstHighlightedCellIdx >= 0 &&
      typeof terrain.grassUnderlayerGrid?.[firstHighlightedCellIdx] === 'number'
        ? terrain.grassUnderlayerGrid[firstHighlightedCellIdx]
        : zoneResolved.underlayerCoverage ?? baseGrassCfg.underlayerCoverage ?? 1.0;
    return {
      ...zoneResolved,
      underlayerCoverage: cellUnderlayerCov,
    };
  })();
  const grassVarieties = resolveGrassVarieties(grassCfg);
  const grassExtras = resolveGrassExtraProps(grassCfg);
  const activePresetId: GrassPresetId = grassCfg.presetId ?? 'lawn';

  const allocateCustomZoneCode = (
    grid: number[],
    existingZones: Record<number, Partial<GrassFieldConfig>>,
    preferredStart = 8
  ): number => {
    const usedInGrid = new Set<number>();
    for (let i = 0; i < grid.length; i++) {
      const c = grid[i] ?? 0;
      if (c >= 8 && c <= 63) usedInGrid.add(c);
    }
    for (let offset = 0; offset < 56; offset++) {
      const candidate = 8 + (((preferredStart - 8 + offset) % 56 + 56) % 56);
      if (!usedInGrid.has(candidate) && !existingZones[candidate]) {
        return candidate;
      }
    }
    for (let offset = 0; offset < 56; offset++) {
      const candidate = 8 + (((preferredStart - 8 + offset) % 56 + 56) % 56);
      if (!usedInGrid.has(candidate)) {
        return candidate;
      }
    }
    return 8 + ((preferredStart - 7) % 56);
  };

  const patchGrass = (patch: Partial<GrassFieldConfig>, recordUndo = false) => {
    store.updateLevel(
      'adjust stylized grass',
      (lvl) => {
        const prev = resolveGrassConfig(lvl.grass);
        const baseT = lvl.terrain ?? createInitialTerrain();
        const totalCells = (baseT.size + 1) * (baseT.size + 1);
        const selMask = baseT.selectedGrassMask ?? [];
        const hasSelection = selMask.some((v) => (v ?? 0) > 0.1);

        const prevDefaultCov = Math.max(0, Math.min(1, prev.underlayerCoverage ?? 1.0));
        const nextUnderlayerGrid =
          baseT.grassUnderlayerGrid && baseT.grassUnderlayerGrid.length === totalCells
            ? [...baseT.grassUnderlayerGrid]
            : new Array<number>(totalCells).fill(prevDefaultCov);
        const nextPresetGrid =
          baseT.grassPresetGrid && baseT.grassPresetGrid.length === totalCells
            ? [...baseT.grassPresetGrid]
            : new Array<number>(totalCells).fill(0);
        const nextCustomZones: Record<number, Partial<GrassFieldConfig>> = {
          ...(prev.customStyleZones ?? {}),
        };

        const {
          enabled: _en,
          quality: _q,
          viewDistance: _vd,
          presetOverrides: _po,
          customStyleZones: _csz,
          activeZoneCode: _azc,
          underlayerOverhang: _uo,
          underlayerThickness: _ut,
          underlayerContrast: _uc,
          underlayerCoverage: _ucov,
          ...styleFields
        } = patch;
        const hasStyleFields = Object.keys(styleFields).length > 0;
        const hasUnderlayerCov = typeof patch.underlayerCoverage === 'number';

        if (hasSelection) {
          if (hasUnderlayerCov) {
            const targetCov = Math.max(0, Math.min(1, Number(patch.underlayerCoverage)));
            for (let i = 0; i < totalCells; i++) {
              if ((selMask[i] ?? 0) > 0.1) {
                nextUnderlayerGrid[i] = targetCov;
              }
            }
          }

          if (hasStyleFields) {
            let domCode = 0;
            const counts = new Map<number, number>();
            let sharedExclusiveCustomCode = 0;
            for (let i = 0; i < totalCells; i++) {
              const c = nextPresetGrid[i] ?? 0;
              if ((selMask[i] ?? 0) > 0.1 && c > 0) {
                const cnt = (counts.get(c) ?? 0) + 1;
                counts.set(c, cnt);
                if (domCode === 0 || cnt > (counts.get(domCode) ?? 0)) {
                  domCode = c;
                }
              }
            }
            if (domCode >= 8 && counts.size === 1) {
              let usedOutside = false;
              for (let i = 0; i < totalCells; i++) {
                if ((selMask[i] ?? 0) <= 0.1 && nextPresetGrid[i] === domCode) {
                  usedOutside = true;
                  break;
                }
              }
              if (!usedOutside) {
                sharedExclusiveCustomCode = domCode;
              }
            }

            const baseZoneCfg =
              domCode > 0 ? resolveGrassZoneConfig(domCode, prev) : prev;
            const mergedZoneCfg: GrassFieldConfig = {
              ...baseZoneCfg,
              ...styleFields,
              presetId: styleFields.presetId ?? baseZoneCfg.presetId ?? prev.presetId ?? 'lawn',
            };
            const targetCode =
              sharedExclusiveCustomCode >= 8
                ? sharedExclusiveCustomCode
                : allocateCustomZoneCode(
                    nextPresetGrid,
                    nextCustomZones,
                    (prev.activeZoneCode ?? 8) + 1
                  );
            nextCustomZones[targetCode] = snapshotGrassZoneStyle(mergedZoneCfg);

            for (let i = 0; i < totalCells; i++) {
              if ((selMask[i] ?? 0) > 0.1) {
                const hasGrassCell =
                  ((baseT.layers[i] ?? 0) === 0 || (baseT.layers[i] ?? 0) === 4 || (baseT.layers[i] ?? 0) === 9) ||
                  (nextPresetGrid[i] ?? 0) > 0;
                if (hasGrassCell) {
                  nextPresetGrid[i] = targetCode;
                }
              }
            }
          }

          return {
            ...lvl,
            grass: {
              ...prev,
              ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
              ...(patch.quality ? { quality: patch.quality } : {}),
              ...(typeof patch.viewDistance === 'number'
                ? { viewDistance: patch.viewDistance }
                : {}),
              ...(typeof patch.underlayerOverhang === 'boolean'
                ? { underlayerOverhang: patch.underlayerOverhang }
                : {}),
              ...(typeof patch.underlayerThickness === 'number'
                ? { underlayerThickness: patch.underlayerThickness }
                : {}),
              ...(typeof patch.underlayerContrast === 'number'
                ? { underlayerContrast: patch.underlayerContrast }
                : {}),
              customStyleZones: nextCustomZones,
            },
            terrain: {
              ...baseT,
              grassUnderlayerGrid: nextUnderlayerGrid,
              grassPresetGrid: nextPresetGrid,
              revision: (baseT.revision ?? 0) + 1,
            },
          };
        }

        const pid: GrassPresetId = patch.presetId ?? prev.presetId ?? 'lawn';
        const nextPresetOverrides = {
          ...(prev.presetOverrides ?? {}),
          [pid]: {
            ...(prev.presetOverrides?.[pid] ?? {}),
            ...patch,
          },
        };

        const activeCode = prev.activeZoneCode;
        if (activeCode && nextCustomZones[activeCode]) {
          nextCustomZones[activeCode] = {
            ...nextCustomZones[activeCode],
            ...patch,
          };
        }
        for (const [codeStr, zoneCfg] of Object.entries(nextCustomZones)) {
          if (zoneCfg && (zoneCfg.presetId === pid || !zoneCfg.presetId)) {
            nextCustomZones[Number(codeStr)] = {
              ...zoneCfg,
              ...patch,
            };
          }
        }

        const nextBrushGrass: GrassFieldConfig = {
          ...prev,
          ...patch,
          presetId: pid,
          presetOverrides: nextPresetOverrides,
          customStyleZones: nextCustomZones,
        };

        return {
          ...lvl,
          grass: nextBrushGrass,
          terrain: {
            ...baseT,
            grassUnderlayerGrid: nextUnderlayerGrid,
            grassPresetGrid: nextPresetGrid,
            revision: (baseT.revision ?? 0) + 1,
          },
        };
      },
      recordUndo
    );
  };

  const selectGrassPreset = (presetId: GrassPresetId) => {
    store.updateLevel(
      `select grass preset ${presetId}`,
      (lvl) => {
        const prev = resolveGrassConfig(lvl.grass);
        const effective = resolveEffectiveGrassPresetConfig(presetId, prev);
        const keepQuality: GrassQuality =
          prev.enabled && prev.quality !== 'off' ? prev.quality : 'ultra';
        const baseT = lvl.terrain ?? createInitialTerrain();
        const totalCells = (baseT.size + 1) * (baseT.size + 1);
        const selMask = baseT.selectedGrassMask ?? [];
        const hasSelection = selMask.some((v) => (v ?? 0) > 0.1);
        const prevDefaultCov = Math.max(0, Math.min(1, prev.underlayerCoverage ?? 1.0));
        const nextUnderlayerGrid =
          baseT.grassUnderlayerGrid && baseT.grassUnderlayerGrid.length === totalCells
            ? [...baseT.grassUnderlayerGrid]
            : new Array<number>(totalCells).fill(prevDefaultCov);
        const nextPresetGrid =
          baseT.grassPresetGrid && baseT.grassPresetGrid.length === totalCells
            ? [...baseT.grassPresetGrid]
            : new Array<number>(totalCells).fill(0);
        const nextCustomZones: Record<number, Partial<GrassFieldConfig>> = {
          ...(prev.customStyleZones ?? {}),
        };

        if (hasSelection) {
          const targetCode = allocateCustomZoneCode(
            nextPresetGrid,
            nextCustomZones,
            (prev.activeZoneCode ?? 8) + 1
          );
          const zoneCfg: GrassFieldConfig = {
            ...prev,
            ...effective,
            presetId,
          };
          nextCustomZones[targetCode] = snapshotGrassZoneStyle(zoneCfg);
          for (let i = 0; i < totalCells; i++) {
            if ((selMask[i] ?? 0) > 0.1) {
              const hasGrassCell =
                ((baseT.layers[i] ?? 0) === 0 || (baseT.layers[i] ?? 0) === 4 || (baseT.layers[i] ?? 0) === 9) ||
                (nextPresetGrid[i] ?? 0) > 0;
              if (hasGrassCell) {
                nextPresetGrid[i] = targetCode;
              }
            }
          }
          return {
            ...lvl,
            grass: {
              ...prev,
              enabled: true,
              quality: keepQuality,
              customStyleZones: nextCustomZones,
            },
            terrain: {
              ...baseT,
              grassUnderlayerGrid: nextUnderlayerGrid,
              grassPresetGrid: nextPresetGrid,
              revision: (baseT.revision ?? 0) + 1,
            },
          };
        }

        const migratedCodes = new Map<number, number>();
        for (let i = 0; i < totalCells; i++) {
          const hasGrassCell =
            ((baseT.layers[i] ?? 0) === 0 || (baseT.layers[i] ?? 0) === 4 || (baseT.layers[i] ?? 0) === 9) ||
            (nextPresetGrid[i] ?? 0) > 0;
          const c = nextPresetGrid[i] ?? 0;
          if (!hasGrassCell && c === 0) continue;
          if (c >= 1 && (c <= 7 || c === prev.activeZoneCode)) {
            let lockedCode = migratedCodes.get(c);
            if (!lockedCode) {
              lockedCode = allocateCustomZoneCode(nextPresetGrid, nextCustomZones, 8);
              nextCustomZones[lockedCode] = snapshotGrassZoneStyle(
                resolveGrassZoneConfig(c, prev)
              );
              migratedCodes.set(c, lockedCode);
            }
            nextPresetGrid[i] = lockedCode;
          }
        }

        const nextBrushGrass: GrassFieldConfig = {
          ...prev,
          ...effective,
          enabled: true,
          quality: keepQuality,
          presetId,
          presetOverrides: prev.presetOverrides,
        };
        const nextActiveCode = allocateCustomZoneCode(
          nextPresetGrid,
          nextCustomZones,
          (prev.activeZoneCode ?? 8) + 1
        );
        nextCustomZones[nextActiveCode] = snapshotGrassZoneStyle(nextBrushGrass);

        return {
          ...lvl,
          grass: {
            ...nextBrushGrass,
            activeZoneCode: nextActiveCode,
            customStyleZones: nextCustomZones,
          },
          terrain: {
            ...baseT,
            grassUnderlayerGrid: nextUnderlayerGrid,
            grassPresetGrid: nextPresetGrid,
            revision: (baseT.revision ?? 0) + 1,
          },
        };
      },
      true
    );
    if (!hasGrassHighlight) {
      setTool('terrain');
      setBrush('paintGrass');
    }
  };

  const handleSelectAllGrass = () => {
    store.updateLevel(
      'highlight all painted grass in orange',
      (lvl) => ({
        ...lvl,
        terrain: selectAllGrassCells(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const handleClearGrassHighlight = () => {
    store.updateLevel(
      'clear orange grass highlight',
      (lvl) => ({
        ...lvl,
        terrain: clearSelectedGrassMask(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const updateVariety = (
    kind: GrassVarietyKind,
    updates: Partial<GrassVarietySlot>,
    recordUndo = false
  ) => {
    const next = grassVarieties.map((slot) =>
      slot.kind === kind ? { ...slot, ...updates } : slot
    );
    patchGrass({ grassVarieties: next }, recordUndo);
  };

  const updateExtraProp = (
    id: string,
    updates: Partial<GrassExtraPropSlot>,
    recordUndo = false
  ) => {
    const next = grassExtras.map((slot) =>
      slot.id === id ? { ...slot, ...updates } : slot
    );
    patchGrass({ extraProps: next }, recordUndo);
  };

  const addExtraProp = () => {
    const usedKinds = new Set(grassExtras.map((s) => s.kind));
    const nextKind: GrassExtraPropKind =
      GRASS_EXTRA_PROP_CATALOG.find((item) => !usedKinds.has(item.kind))?.kind ?? 'wildflowers';
    const newSlot: GrassExtraPropSlot = {
      id: `gx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: nextKind,
      enabled: true,
      density: 0.7,
    };
    patchGrass({ extraProps: [...grassExtras, newSlot] }, true);
  };

  const removeExtraProp = (id: string) => {
    patchGrass(
      { extraProps: grassExtras.filter((slot) => slot.id !== id) },
      true
    );
  };

  const activeQuality: GrassQuality = grassCfg.enabled ? grassCfg.quality : 'off';
  const qualities: { id: GrassQuality; label: string; caption: string }[] = [
    { id: 'off', label: 'Off', caption: '3D grass is turned off' },
    { id: 'light', label: 'Light', caption: 'Airy scattered blades — super light on performance' },
    { id: 'lush', label: 'Lush', caption: 'Balanced green meadow with visible earth peeks' },
    { id: 'dense', label: 'Dense', caption: 'Thick rich field with multi-blade clusters' },
    { id: 'ultra', label: 'Ultra', caption: 'Plush velvet carpet — completely covers the ground!' },
  ];
  const activeQualityMeta = qualities.find((q) => q.id === activeQuality) ?? qualities[4];

  const mainPresets = GRASS_PRESETS.filter((p) => p.id !== 'scratch');
  const scratchPreset = GRASS_PRESETS.find((p) => p.id === 'scratch');

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sprout size={16} className="text-[#2BB673]" />
          <h2 className="text-sm font-black text-slate-900 dark:text-[#F7F3E9]">
            Grass &amp; Meadows
          </h2>
        </div>
        <span className="text-[11px] font-black tabular-nums text-[#2BB673]">
          {activeQuality === 'off' ? 'Off' : `${activeQualityMeta.label} · ${Math.round(grassCfg.viewDistance)}m`}
        </span>
      </div>

      {/* PAINT & CLEAR GRASS BRUSHES */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <FieldLabel text="Paint 3D Grass" />
        <div className="grid grid-cols-2 gap-2">
          <SkeuoHoverTip
            title="Paint 3D Grass"
            description="Brush lush green **3D GRASS** and your chosen meadow plants over hills and valleys."
            placement="left"
          >
            <button
              type="button"
              onClick={() => {
                setTool('terrain');
                setBrush('paintGrass');
              }}
              className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all ${
                activeTool === 'terrain' && brush === 'paintGrass'
                  ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75)]'
                  : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454]'
              }`}
            >
              <DrawnTextureBrushIcon texture="grass" size={38} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-display font-black uppercase leading-tight">
                  Paint Grass
                </div>
                <div className="text-[10px] font-bold opacity-80 leading-tight mt-0.5">
                  3D Meadow Brush
                </div>
              </div>
            </button>
          </SkeuoHoverTip>

          <SkeuoHoverTip
            title="Clear Grass to Dirt"
            description="Wipes away **3D GRASS** and plants to reveal the natural brown **DIRT** underneath."
            placement="left"
          >
            <button
              type="button"
              onClick={() => {
                setTool('terrain');
                setBrush('paintGrassErase');
              }}
              className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all ${
                activeTool === 'terrain' && brush === 'paintGrassErase'
                  ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75)]'
                  : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454]'
              }`}
            >
              <DrawnTextureBrushIcon texture="dirt" size={38} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-display font-black uppercase leading-tight">
                  Clear Grass
                </div>
                <div className="text-[10px] font-bold opacity-80 leading-tight mt-0.5">
                  Back to Dirt
                </div>
              </div>
            </button>
          </SkeuoHoverTip>
        </div>

        <label className="block space-y-0.5 pt-0.5">
          <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
            <span>Brush Size</span>
            <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{brushRadius.toFixed(0)}m</span>
          </div>
          <input
            type="range"
            min={2}
            max={24}
            step={1}
            value={brushRadius}
            onChange={(e) => setBrushRadius(Number(e.target.value))}
            className="w-full accent-[#2BB673]"
          />
        </label>
      </div>

      {/* ORANGE HIGHLIGHT SELECTION FOR GRASS AREAS */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#FF8C24] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="Highlight Grass Area to Edit" />
          <span className="px-2 py-0.5 rounded-lg bg-[#FF8C24]/20 border border-[#FF8C24]/60 text-[10px] font-black uppercase text-[#D97706] dark:text-[#FFB366] shrink-0">
            {hasGrassHighlight ? `${highlightedGrassCellCount} Highlighted` : 'Next Stroke Mode'}
          </span>
        </div>

        <SkeuoHoverTip
          title="Highlight Grass Brush"
          description="1. Pick **HIGHLIGHT GRASS** and brush over any painted grass strip or patch to highlight it in **SHADED ORANGE**. 2. Tweak any preset, blade height, flora, or underlayment slider below to update **ONLY** that highlighted area!"
          placement="left"
        >
          <button
            type="button"
            data-testid="grass-brush-selectGrass"
            onClick={() => {
              setTool('terrain');
              setBrush('selectGrass');
            }}
            className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
              activeTool === 'terrain' && brush === 'selectGrass'
                ? 'bg-[#FF8C24] border-[#3B1D06] text-[#17110B] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                : 'bg-[#2A1C11] border-[#FF8C24] text-[#FFF4E6] hover:bg-[#382516] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_3px_0_rgba(10,20,14,0.4)]'
            }`}
          >
            <DrawnTextureBrushIcon texture="selectTexture" size={38} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                  HIGHLIGHT GRASS
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                    activeTool === 'terrain' && brush === 'selectGrass'
                      ? 'bg-[#3B1D06] text-[#FFD099]'
                      : 'bg-[#FF8C24]/25 text-[#FFB366]'
                  }`}
                >
                  Shaded Orange
                </span>
              </div>
              <div
                className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                  activeTool === 'terrain' && brush === 'selectGrass'
                    ? 'text-[#3B1D06]'
                    : 'text-[#F5CBA7]'
                }`}
              >
                Brush over painted grass to highlight in orange &amp; adjust ONLY that patch
              </div>
            </div>
          </button>
        </SkeuoHoverTip>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleSelectAllGrass}
            className="py-1.5 px-2 rounded-xl border-2 border-[#FF8C24]/70 bg-[#2A1C11] hover:bg-[#3A2617] text-[#FFD099] text-[10px] font-black uppercase tracking-wide transition-colors"
            title="Highlight every painted grass cell in shaded orange"
          >
            Highlight All Grass
          </button>
          <button
            type="button"
            onClick={handleClearGrassHighlight}
            disabled={!hasGrassHighlight}
            className={`py-1.5 px-2 rounded-xl border-2 text-[10px] font-black uppercase tracking-wide transition-colors ${
              hasGrassHighlight
                ? 'border-[#FF8C24] bg-[#FF8C24] hover:bg-[#F97316] text-[#17110B]'
                : 'border-[#365B43]/40 bg-[#E6F0E4]/40 dark:bg-[#182C20]/40 text-slate-400 dark:text-[#667A6E] cursor-not-allowed'
            }`}
            title="Clear the orange grass highlight so sliders only configure your next grass stroke"
          >
            Clear Orange{hasGrassHighlight ? ` (${highlightedGrassCellCount})` : ''}
          </button>
        </div>

        <p className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#E5C8A8] leading-snug">
          {hasGrassHighlight ? (
            <>
              Presets, blade sliders &amp; underlayment below update <strong className="text-slate-900 dark:text-white">ONLY</strong> the grass highlighted in{' '}
              <strong className="text-[#EA580C] dark:text-[#FF8C24]">ORANGE</strong>.
            </>
          ) : (
            <>
              No grass highlighted — changing presets, sliders or underlayment configures your <strong className="text-slate-900 dark:text-white">NEXT</strong> painted grass without changing previously painted grass.
            </>
          )}
        </p>
      </div>

      {/* 1. GRASS PRESETS (ENDING WITH START FROM SCRATCH) */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between">
          <FieldLabel text="1. Grass Presets" />
          <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
            {hasGrassHighlight ? 'Updates orange area!' : 'Pick & paint strips!'}
          </span>
        </div>
        <p className="text-[10px] font-bold text-[#3C5C47] dark:text-[#A4C7B0] leading-snug -mt-1">
          Each painted patch keeps its own height, colors, grass mix, clover, moss, flowers &amp; underlayment!
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          {mainPresets.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectGrassPreset(preset.id)}
                className={`p-2 rounded-xl border-2 text-left transition-all ${
                  selected
                    ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.65)]'
                    : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/25 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${preset.swatch} 50%, ${preset.accentSwatch} 50%)`,
                    }}
                  />
                  <span className="text-[11px] font-black leading-tight truncate">
                    {preset.label}
                  </span>
                </div>
                <p className="text-[9.5px] font-bold opacity-80 leading-snug mt-1 line-clamp-2">
                  {preset.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {scratchPreset && (
          <button
            type="button"
            onClick={() => selectGrassPreset(scratchPreset.id)}
            className={`w-full p-2 rounded-xl border-2 text-left transition-all flex items-center gap-2.5 ${
              activePresetId === 'scratch'
                ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.65)]'
                : 'bg-[#E6F0E4] dark:bg-[#182C20] border-dashed border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454]'
            }`}
          >
            <Sparkles size={15} className="shrink-0 opacity-85" />
            <div className="min-w-0">
              <div className="text-[11px] font-black leading-tight">{scratchPreset.label}</div>
              <div className="text-[9.5px] font-bold opacity-80 leading-snug">
                {scratchPreset.subtitle}
              </div>
            </div>
          </button>
        )}
      </div>

      {/* 2. GRASS LUSHNESS & BLADE LOOK */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <FieldLabel text="2. Grass Lushness &amp; Blade Style" />
        <div className="grid grid-cols-5 gap-1">
          {qualities.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() =>
                patchGrass(
                  q.id === 'off' ? { enabled: false, quality: 'off' } : { enabled: true, quality: q.id },
                  true
                )
              }
              className={`py-1.5 rounded-xl text-[10px] font-black border-2 transition-colors ${
                activeQuality === q.id
                  ? 'border-[#254230] bg-[#F3C454] text-[#171C18]'
                  : 'border-[#365B43] bg-[#E6F0E4] dark:bg-[#182C20] text-slate-700 dark:text-[#CBE0D2]'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] font-bold text-[#3C5C47] dark:text-[#A4C7B0] leading-snug">
          {activeQualityMeta.caption}
        </p>

        {activeQuality !== 'off' && (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#182C20] border-2 border-[#365B43] text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                <span>Base Green</span>
                <input
                  type="color"
                  value={grassCfg.primaryColor ?? '#54B049'}
                  onChange={(e) => patchGrass({ primaryColor: e.target.value })}
                  className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#182C20] border-2 border-[#365B43] text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                <span>Sunlit Tips</span>
                <input
                  type="color"
                  value={grassCfg.secondaryColor ?? '#98D954'}
                  onChange={(e) => patchGrass({ secondaryColor: e.target.value })}
                  className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            </div>

            {[
              { key: 'grassCoverage', label: 'Grass Thickness / Cover', min: 0.25, max: 2.5, step: 0.05, defaultVal: 1.9, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'bladeHeight', label: 'Grass Height (Short Lawn ↔ Tall)', min: 0.12, max: 1.85, step: 0.02, defaultVal: 0.38, fmt: (v: number) => `${v.toFixed(2)}m` },
              { key: 'bladeWidth', label: 'Blade Thickness', min: 0.001, max: 0.14, step: 0.001, defaultVal: 0.028, fmt: (v: number) => `${(v * 100).toFixed(1)}cm` },
              { key: 'tuftClumpiness', label: 'Clumpiness', min: 0, max: 1, step: 0.05, defaultVal: 0.22, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'carexMix', label: 'Arching Tuft Mix', min: 0, max: 1, step: 0.05, defaultVal: 0.24, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'windWaveStrength', label: 'Wind Breeze Sway', min: 0.2, max: 2.0, step: 0.1, defaultVal: 1.0, fmt: (v: number) => `${Math.round(v * 100)}%` },
            ].map((s) => {
              const val = Number((grassCfg as unknown as Record<string, number>)[s.key] ?? s.defaultVal);
              return (
                <label key={s.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
                    <span>{s.label}</span>
                    <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{s.fmt(val)}</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={val}
                    onChange={(e) => patchGrass({ [s.key]: Number(e.target.value) })}
                    className="w-full accent-[#2BB673]"
                  />
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. TICKABLE GRASS TYPES MIX */}
      {activeQuality !== 'off' && (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center justify-between">
            <FieldLabel text="3. Grass Types Mix" />
            <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
              {grassVarieties.filter((v) => v.enabled).length} ticked
            </span>
          </div>
          <p className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#A4C7B0] leading-snug">
            Tick any grass types to blend together — slide each from Sparse to Dense!
          </p>

          <div className="space-y-1.5">
            {GRASS_VARIETY_CATALOG.map((meta) => {
              const slot = grassVarieties.find((v) => v.kind === meta.kind) ?? {
                kind: meta.kind,
                enabled: meta.kind === 'normal',
                density: 0.7,
              };
              return (
                <div
                  key={meta.kind}
                  className={`p-2 rounded-xl border-2 transition-colors ${
                    slot.enabled
                      ? 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#2BB673]'
                      : 'bg-[#DCE9D9]/70 dark:bg-[#122018] border-[#365B43]/60 opacity-80'
                  }`}
                >
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) => updateVariety(meta.kind, { enabled: e.target.checked }, true)}
                        className="accent-[#2BB673] w-4 h-4 shrink-0"
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-black/25 shrink-0"
                        style={{ backgroundColor: meta.swatch }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-black text-slate-900 dark:text-[#F7F3E9] leading-tight truncate">
                          {meta.label}
                        </div>
                        <div className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] leading-tight truncate">
                          {meta.hint}
                        </div>
                      </div>
                    </div>
                    {slot.enabled && (
                      <span className="text-[10px] font-black tabular-nums text-[#2BB673] shrink-0">
                        {Math.round(slot.density * 100)}%
                      </span>
                    )}
                  </label>

                  {slot.enabled && (
                    <div className="mt-1.5 flex items-center gap-2 pl-6">
                      <span className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">Sparse</span>
                      <input
                        type="range"
                        min={0.15}
                        max={1.45}
                        step={0.05}
                        value={slot.density}
                        onChange={(e) => updateVariety(meta.kind, { density: Number(e.target.value) })}
                        className="flex-1 accent-[#2BB673]"
                      />
                      <span className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">Dense</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. CUSTOM DROPDOWN EXTRA PLANTS & PROPS */}
      {activeQuality !== 'off' && (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center justify-between">
            <FieldLabel text="4. Extra Plants &amp; Props" />
            <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
              {grassExtras.filter((x) => x.enabled).length} active
            </span>
          </div>
          <p className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#A4C7B0] leading-snug">
            Build your own custom list of ferns, mushrooms, flowers, reeds, cattails &amp; pebbles.
          </p>

          {grassExtras.length === 0 ? (
            <div className="p-2.5 rounded-xl border-2 border-dashed border-[#365B43]/60 bg-[#E6F0E4]/60 dark:bg-[#14231A] text-center text-[10.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
              No extras added yet — tap the button below to sprinkle flowers, ferns or mushrooms!
            </div>
          ) : (
            <div className="space-y-1.5">
              {grassExtras.map((slot) => (
                <div
                  key={slot.id}
                  className={`p-2 rounded-xl border-2 space-y-1.5 transition-colors ${
                    slot.enabled
                      ? 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#2BB673]'
                      : 'bg-[#DCE9D9]/70 dark:bg-[#122018] border-[#365B43]/60 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => updateExtraProp(slot.id, { enabled: e.target.checked }, true)}
                      className="accent-[#2BB673] w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <select
                      value={slot.kind}
                      onChange={(e) =>
                        updateExtraProp(slot.id, { kind: e.target.value as GrassExtraPropKind }, true)
                      }
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white/90 dark:bg-[#0F1C14] border border-[#365B43] text-[11px] font-bold text-slate-900 dark:text-[#F7F3E9]"
                    >
                      {GRASS_EXTRA_PROP_CATALOG.map((opt) => (
                        <option key={opt.kind} value={opt.kind}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeExtraProp(slot.id)}
                      title="Remove extra"
                      className="p-1 rounded-lg text-slate-500 hover:text-rose-600 dark:text-[#9CB0A3] dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {slot.enabled && (
                    <div className="flex items-center gap-2 pl-6">
                      <span className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">Sparse</span>
                      <input
                        type="range"
                        min={0.15}
                        max={1.45}
                        step={0.05}
                        value={slot.density}
                        onChange={(e) => updateExtraProp(slot.id, { density: Number(e.target.value) })}
                        className="flex-1 accent-[#2BB673]"
                      />
                      <span className="text-[10px] font-black tabular-nums text-[#2BB673] w-8 text-right">
                        {Math.round(slot.density * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={addExtraProp}
            className="w-full py-2 px-3 rounded-xl border-2 border-[#254230] bg-[#E6F0E4] dark:bg-[#182C20] hover:bg-[#F3C454] hover:text-[#171C18] text-slate-900 dark:text-[#F7F3E9] text-[11px] font-black flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus size={14} />
            Add Extra Plant or Prop
          </button>
        </div>
      )}

      {/* 5. GRASS UNDERLAYMENT TEXTURE, PATCHY COVERAGE & EDGE LIP */}
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
        <FieldLabel text="5. Grass Underlayment &amp; Edge" />
        <p className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#A4C7B0] leading-snug">
          Controls <strong className="text-slate-900 dark:text-white">ONLY</strong> the ground undertexture beneath the 3D grass (3D grass blades stay 100% lush &amp; dense) — make the ground undercoat patchy &amp; sparse or full cover.
        </p>

        {/* Undertexture Sparse / Patchy <-> Dense / Full Cover */}
        <div className="p-2.5 rounded-xl bg-[#E6F0E4] dark:bg-[#16271C] border-2 border-[#365B43]/70 space-y-2">
          <label className="block space-y-1">
            <div className="flex justify-between items-center text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
              <span>Undertexture Cover (Sparse ↔ Dense)</span>
              <span className="tabular-nums text-[#2BB673]">
                {(() => {
                  const cov = grassCfg.underlayerCoverage ?? 1.0;
                  const pct = Math.round(cov * 100);
                  if (cov <= 0.02) return '0% · Bare';
                  if (cov < 0.35) return `${pct}% · Sparse`;
                  if (cov < 0.72) return `${pct}% · Patchy`;
                  if (cov < 0.96) return `${pct}% · Lush`;
                  return '100% · Full';
                })()}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] shrink-0">
                Sparse / Patchy
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={grassCfg.underlayerCoverage ?? 1.0}
                onChange={(e) => patchGrass({ underlayerCoverage: Number(e.target.value) })}
                className="flex-1 accent-[#2BB673]"
              />
              <span className="text-[9.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] shrink-0">
                Dense / Full
              </span>
            </div>
          </label>
          <div className="grid grid-cols-5 gap-1">
            {[
              { label: 'Bare', val: 0 },
              { label: 'Sparse', val: 0.25 },
              { label: 'Patchy', val: 0.52 },
              { label: 'Lush', val: 0.78 },
              { label: 'Full', val: 1.0 },
            ].map((opt) => {
              const active = Math.abs((grassCfg.underlayerCoverage ?? 1.0) - opt.val) < 0.06;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => patchGrass({ underlayerCoverage: opt.val }, true)}
                  className={`py-1 rounded-lg text-[10px] font-black border transition-colors ${
                    active
                      ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                      : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43]/70 text-slate-700 dark:text-[#CBE0D2] hover:border-[#F3C454]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Add / Manage Custom Underlayment Texture right in place */}
        <div className="p-2.5 rounded-xl bg-[#E6F0E4] dark:bg-[#16271C] border-2 border-[#365B43]/70">
          <SurfaceTextureControls
            store={store}
            slot="grass"
            title="Underlayment Texture"
            value={currentLevel.sceneryTextures?.grass}
            onChange={(next, recordUndo) =>
              store.updateLevelSceneryTexture('grass', next, recordUndo)
            }
            accent="#2BB673"
          />
        </div>

        {/* 3D Overhanging Grass-to-Dirt Edge Lip */}
        <div className="space-y-2 pt-1 border-t border-[#365B43]/35">
          <label className="flex items-center justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
            <span>3D Overhanging Grass Lip</span>
            <input
              type="checkbox"
              checked={grassCfg.underlayerOverhang !== false}
              onChange={(e) => patchGrass({ underlayerOverhang: e.target.checked }, true)}
              className="accent-[#2BB673] w-4 h-4"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
              <span>Overhang Lip Thickness</span>
              <span className="tabular-nums text-[#2BB673]">
                {Math.round((grassCfg.underlayerThickness ?? 0.88) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={1.5}
              step={0.05}
              value={grassCfg.underlayerThickness ?? 0.88}
              onChange={(e) => patchGrass({ underlayerThickness: Number(e.target.value) })}
              className="w-full accent-[#2BB673]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold text-slate-800 dark:text-[#EFE9DB]">
              <span>Grass-to-Dirt Edge (Smooth Fade ↔ Sharp Lip)</span>
              <span className="tabular-nums text-[#2BB673]">
                {Math.round((grassCfg.underlayerContrast ?? 0.92) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1.5}
              step={0.05}
              value={grassCfg.underlayerContrast ?? 0.92}
              onChange={(e) => patchGrass({ underlayerContrast: Number(e.target.value) })}
              className="w-full accent-[#2BB673]"
            />
          </label>
        </div>
      </div>
    </aside>
  );
};

import React from 'react';
import { Mountain } from 'lucide-react';
import type {
  GrassFieldConfig,
  TerrainBrush,
  TerrainBrushEdgeStyle,
  TerrainBrushFalloff,
  TerrainTexturePaletteSettings,
  TerrainTextureSlotId,
} from '../../../types/maker';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import {
  applySelectedTextureElevation,
  clearSelectedTextureMask,
  createInitialTerrain,
  resolveTexturePaletteSettings,
  selectAllTickedTextureCells,
} from '../../../utils/terrain';
import { FieldLabel } from '../../ui/MakerUI';
import {
  DrawnBrushTipShapeIcon,
  DrawnSculptBrushIcon,
  DrawnTextureBrushIcon,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../DrawnWorldIcons';
import { SkeuoHoverTip } from '../WorldBuilderGuide';
import type { WorldInspectorPanelContext } from './worldInspectorShared';
import { WorldTerrainMaterialControls } from './WorldTerrainMaterialControls';
import { WorldTerrainRocksTab } from './WorldTerrainRocksTab';

interface WorldTerrainDomainPanelProps {
  ctx: WorldInspectorPanelContext;
  terrainModeTab: 'sculpt' | 'texture' | 'rocks';
  setTerrainModeTab: React.Dispatch<React.SetStateAction<'sculpt' | 'texture' | 'rocks'>>;
}

export const WorldTerrainDomainPanel: React.FC<WorldTerrainDomainPanelProps> = ({
  ctx,
  terrainModeTab,
  setTerrainModeTab,
}) => {
  const {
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
    elevationLimit,
    highlightedCellCount,
    asideScrollClass,
    controlHintBadge,
  } = ctx;

  const { currentLevel } = store;
  if (!currentLevel) return null;

  const grassCfg = resolveGrassConfig(currentLevel.grass);
  const patchGrassEdge = (patch: Partial<GrassFieldConfig>, recordUndo = false) => {
    store.updateLevel(
      'adjust grass-to-dirt edge',
      (lvl) => ({
        ...lvl,
        grass: {
          ...resolveGrassConfig(lvl.grass),
          ...patch,
        },
      }),
      recordUndo
    );
  };

  const pal = resolveTexturePaletteSettings(terrain.texturePaletteSettings);
  const patchTexturePalette = (
    label: string,
    updater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings,
    recordUndo = false
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const currentPal = resolveTexturePaletteSettings(base.texturePaletteSettings);
        const nextPal = updater(currentPal);
        return {
          ...lvl,
          terrain: {
            ...base,
            texturePaletteSettings: nextPal,
          },
        };
      },
      recordUndo
    );
  };

  const handleElevationSliderChange = (
    patch: Partial<
      Pick<
        TerrainTexturePaletteSettings,
        | 'selectedElevationOffset'
        | 'selectedTopElevationOffset'
        | 'selectedBottomElevationOffset'
        | 'selectedEdgeBlend'
        | 'selectedEnvironmentGuard'
      >
    >,
    recordUndo = false
  ) => {
    store.updateLevel(
      'adjust highlighted texture altitude & blend',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curPal = resolveTexturePaletteSettings(base.texturePaletteSettings);
        const nextPal: TerrainTexturePaletteSettings = {
          ...curPal,
          ...patch,
        };
        const elevated = applySelectedTextureElevation(
          { ...base, texturePaletteSettings: nextPal },
          patch
        );
        return {
          ...lvl,
          terrain: {
            ...elevated,
            texturePaletteSettings: nextPal,
          },
        };
      },
      recordUndo
    );
  };

  const handleSelectAllTickedOnLand = () => {
    store.updateLevel(
      'highlight all ticked textures on land',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: selectAllTickedTextureCells(base),
        };
      },
      true
    );
  };

  const handleClearOrangeHighlight = () => {
    store.updateLevel(
      'clear highlighted texture selection',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: clearSelectedTextureMask(base),
        };
      },
      true
    );
  };

  const slotToTextureBrush: Record<TerrainTextureSlotId, TerrainBrush> = {
    grass: 'paintGrass',
    dirt: 'paintDirt',
    soil: 'paintClumpyDirt',
    sand: 'paintSand',
    rocks: 'paintRock',
    snow: 'paintSnow',
    cracks: 'weatherCracks',
    pebbles: 'paintCobble',
    moss: 'paintMoss',
    leaves: 'paintLeaves',
  };

  const selectSingleTickedTexture = (slotId: TerrainTextureSlotId, keepTickedOnly = false) => {
    patchTexturePalette(
      `select ${slotId} texture`,
      (cur) => {
        const exists = Boolean(cur.tickedTextures[slotId]);
        const nextTicked: Partial<Record<TerrainTextureSlotId, boolean>> =
          keepTickedOnly || !exists ? { [slotId]: true } : {};
        return {
          ...cur,
          tickedTextures: nextTicked,
        };
      },
      true
    );
    if (brush !== 'selectTexture') {
      const currentlyTicked = Boolean(pal.tickedTextures[slotId]);
      if (keepTickedOnly || !currentlyTicked) {
        setTool('terrain');
        setBrush(slotToTextureBrush[slotId]);
      }
    }
  };

  const sculptBrushes: {
    id: TerrainBrush;
    label: string;
    subtitle: string;
    iconKind: 'raise' | 'lower' | 'smooth' | 'flatten' | 'bumpy' | 'sculptCracks' | 'erode';
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'raiseGround',
      label: 'RAISE',
      subtitle: 'Lift Hills & Peaks',
      iconKind: 'raise',
      tipTitle: 'Raise Land',
      tipDesc: 'Click and drag to push the ground up into **HILLS**, **RIDGES**, and tall **MOUNTAIN PEAKS**! Pure sculpting — never changes your painted textures.',
    },
    {
      id: 'lowerGround',
      label: 'LOWER',
      subtitle: 'Dig Valleys & Basins',
      iconKind: 'lower',
      tipTitle: 'Lower Land',
      tipDesc: 'Click and drag to dig down into **VALLEYS**, **CANYONS**, trenches, and deep hollows without changing textures.',
    },
    {
      id: 'smoothGround',
      label: 'SMOOTH',
      subtitle: 'Soften Bumps',
      iconKind: 'smooth',
      tipTitle: 'Smooth Slopes',
      tipDesc: 'Gently rounds off sharp or jagged edges into soft, rolling **HILLS** and smooth slopes.',
    },
    {
      id: 'flattenGround',
      label: 'FLATTEN',
      subtitle: 'Level Flat Ground',
      iconKind: 'flatten',
      tipTitle: 'Flatten Ground',
      tipDesc: 'Levels the ground to a flat height where you first click — awesome for **VILLAGES**, **CASTLE TOPS**, and **PATHS**!',
    },
    {
      id: 'proceduralCrag',
      label: 'BUMPY',
      subtitle: 'Sculpt Bumps & Crags',
      iconKind: 'bumpy',
      tipTitle: 'Sculpt Bumps & Crags (Geometry Only)',
      tipDesc: 'Sculpts real 3D **BUMPS** and **CRAGGY LUMPS** on flat ground OR steep mountain walls without painting any texture!',
    },
    {
      id: 'sculptCracks',
      label: 'CRACKS',
      subtitle: 'Carve 3D Crevices',
      iconKind: 'sculptCracks',
      tipTitle: 'Sculpt 3D Cracks (Geometry Only)',
      tipDesc: 'Carves real physical **FINE CRACKS** and **FRACTURE CREVICES** directly into the ground or mountain surface without changing your painted texture!',
    },
    {
      id: 'hydraulicErosion',
      label: 'ERODE',
      subtitle: 'Carve Rain Gullies',
      iconKind: 'erode',
      tipTitle: 'Erode Gullies (Geometry Only)',
      tipDesc: 'Carves natural **RAINWATER GULLIES** and weathered channels down your mountain slopes without altering painted textures.',
    },
  ];

  const tipShapes: {
    id: TerrainBrushFalloff;
    label: string;
    caption: string;
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'smooth',
      label: 'Smooth',
      caption: 'Gentle Slope',
      tipTitle: 'Smooth Brush Tip',
      tipDesc: 'Makes a soft **S-CURVE SLOPE** — great for natural rolling hills and valleys.',
    },
    {
      id: 'dome',
      label: 'Dome',
      caption: 'Round Hill',
      tipTitle: 'Dome Brush Tip',
      tipDesc: 'Makes a chubby **ROUNDED MOUND** — great for puffing up round hills and boulders.',
    },
    {
      id: 'peak',
      label: 'Peak',
      caption: 'Pointy Spire',
      tipTitle: 'Peak Brush Tip',
      tipDesc: 'Makes a sharp **POINTED CONE** — great for tall mountain summits and volcano peaks!',
    },
    {
      id: 'plateau',
      label: 'Plateau',
      caption: 'Flat Mesa',
      tipTitle: 'Plateau Brush Tip',
      tipDesc: 'Makes a **FLAT TOP** with steep sides — use with **RAISE** to build flat-topped mesas and stepped ledges!',
    },
  ];

  const textureBrushes: {
    id: TerrainBrush;
    slotId: TerrainTextureSlotId;
    label: string;
    subtitle: string;
    texKind:
      | 'grass'
      | 'dirt'
      | 'soil'
      | 'sand'
      | 'rocks'
      | 'snow'
      | 'cracks'
      | 'moss'
      | 'pebbles'
      | 'leaves';
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'paintGrass',
      slotId: 'grass',
      label: 'GRASS',
      subtitle: 'Lush Green Turf',
      texKind: 'grass',
      tipTitle: 'Paint Grass',
      tipDesc: 'Paints rich green **GRASS** with crisp up-close blade grain and overhanging sod edges. Tick the top-right box to target **GRASS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintDirt',
      slotId: 'dirt',
      label: 'DIRT',
      subtitle: 'Natural Brown Earth',
      texKind: 'dirt',
      tipTitle: 'Paint Dirt',
      tipDesc: 'Paints warm natural brown **DIRT** for clearings, trails, and riverbanks. Tick the top-right box to target **DIRT** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintClumpyDirt',
      slotId: 'soil',
      label: 'SOIL',
      subtitle: 'Dark Rich Farm Loam',
      texKind: 'soil',
      tipTitle: 'Paint Rich Soil',
      tipDesc: 'Paints darker, rough **SOIL** for growing fields, gardens, and damp forest earth. Tick the top-right box to target **SOIL** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintSand',
      slotId: 'sand',
      label: 'SAND',
      subtitle: 'Golden Beach Sand',
      texKind: 'sand',
      tipTitle: 'Paint Sand',
      tipDesc: 'Paints warm golden **SAND** for beaches, desert dunes, and sandy coves. Tick the top-right box to target **SAND** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintRock',
      slotId: 'rocks',
      label: 'ROCKS',
      subtitle: 'Grey Mountain Stone',
      texKind: 'rocks',
      tipTitle: 'Paint Rocks',
      tipDesc: 'Paints craggy grey **ROCKS** on cliffs, boulders, and mountain ridges. Tick the top-right box to target **ROCKS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintSnow',
      slotId: 'snow',
      label: 'SNOW',
      subtitle: 'Bright Alpine Snow',
      texKind: 'snow',
      tipTitle: 'Paint Snow',
      tipDesc: 'Paints sparkling white **SNOW** on high mountain peaks and winter slopes. Tick the top-right box to target **SNOW** with **SELECT TEXTURE**!',
    },
    {
      id: 'weatherCracks',
      slotId: 'cracks',
      label: 'CRACKS',
      subtitle: 'Surface Fracture Texture',
      texKind: 'cracks',
      tipTitle: 'Paint Cracks (Surface Texture)',
      tipDesc: 'Paints dark **CRACK TEXTURES** and chipped fracture patterns onto any surface. Tick the top-right box to target **CRACKS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintCobble',
      slotId: 'pebbles',
      label: 'PEBBLES',
      subtitle: 'Stony Cobble & Bed',
      texKind: 'pebbles',
      tipTitle: 'Paint Pebbles & Cobble',
      tipDesc: 'Paints rounded **PEBBLES** and stony cobble — awesome for shallow riverbeds and stone paths! Tick the top-right box to target **PEBBLES** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintMoss',
      slotId: 'moss',
      label: 'MOSS',
      subtitle: 'Velvet Forest Moss',
      texKind: 'moss',
      tipTitle: 'Paint Moss',
      tipDesc: 'Paints soft green **MOSS** clumps or thin stained lichen over rocks, walls, and banks. Tick the top-right box to target **MOSS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintLeaves',
      slotId: 'leaves',
      label: 'LEAVES',
      subtitle: 'Autumn Forest Floor',
      texKind: 'leaves',
      tipTitle: 'Paint Fallen Leaves',
      tipDesc: 'Paints crunchy orange and gold **FALLEN LEAVES** under forest trees. Tick the top-right box to target **LEAVES** with **SELECT TEXTURE**!',
    },
  ];

  const brushEdgeOptions: {
    id: TerrainBrushEdgeStyle;
    label: string;
    tip: string;
  }[] = [
    { id: 'auto', label: 'AUTO', tip: 'Automatically matches the edge texture to the material you are painting (bladed for **GRASS**, craggy for **ROCKS**, clumpy for **MOSS** & **SOIL**).' },
    { id: 'bladed', label: 'BLADED', tip: 'Creates a tufted, grassy **BLADED EDGE** around your brush stroke.' },
    { id: 'craggy', label: 'CRAGGY', tip: 'Creates a jagged, chiseled **CRAGGY STONE EDGE** around your brush stroke.' },
    { id: 'clumpy', label: 'CLUMPY', tip: 'Creates organic **CLUMPY PATCHES** along the outer edge of your brush stroke.' },
    { id: 'feathered', label: 'SOFT', tip: 'Smoothly **FEATHERS** and fades the outer edge of your brush stroke.' },
    { id: 'sharp', label: 'CRISP', tip: 'Paints a clean, high-contrast **CRISP EDGE** with minimal feathering.' },
  ];

  const activeTextureEntry =
    textureBrushes.find((t) => t.id === brush) ??
    textureBrushes.find((t) => Boolean(pal.tickedTextures[t.slotId])) ??
    textureBrushes[0];
  const activeSlot: TerrainTextureSlotId = activeTextureEntry.slotId;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Mountain size={16} className="text-[#D99B26] dark:text-[#F3C454]" />
          <h2 className="text-sm font-black text-slate-900 dark:text-[#F7F3E9]">Terrain</h2>
        </div>
        <button
          type="button"
          onClick={() => store.setShowingTerrainEditor(true)}
          className="text-[11px] font-black text-[#26734D] dark:text-[#F3C454] hover:underline"
        >
          Heightmap Studio
        </button>
      </div>

      {/* THREE EMBOSSED TABS: SCULPT | PAINT | ROCKS */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#13261B] border-[3px] border-[#365B43]">
        <button
          type="button"
          data-testid="terrain-tab-sculpt"
          onClick={() => {
            setTerrainModeTab('sculpt');
            setTool('terrain');
            if (!sculptBrushes.some((b) => b.id === brush)) {
              setBrush('raiseGround');
            }
          }}
          className={`py-2 px-1.5 rounded-xl text-[11px] font-display font-black uppercase tracking-wide transition-all whitespace-nowrap ${
            terrainModeTab === 'sculpt'
              ? EMBOSSED_TAB_YELLOW
              : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
          }`}
        >
          Sculpt
        </button>
        <button
          type="button"
          data-testid="terrain-tab-texture"
          onClick={() => {
            setTerrainModeTab('texture');
            setTool('terrain');
            const tickedSlot = (
              Object.keys(pal.tickedTextures) as TerrainTextureSlotId[]
            ).find((k) => Boolean(pal.tickedTextures[k]));
            if (tickedSlot && brush !== 'selectTexture') {
              setBrush(slotToTextureBrush[tickedSlot]);
            } else if (
              !textureBrushes.some((b) => b.id === brush) &&
              brush !== 'selectTexture' &&
              brush !== 'eraseTexture'
            ) {
              setBrush('paintGrass');
              selectSingleTickedTexture('grass', true);
            }
          }}
          className={`py-2 px-1.5 rounded-xl text-[11px] font-display font-black uppercase tracking-wide transition-all whitespace-nowrap ${
            terrainModeTab === 'texture'
              ? EMBOSSED_TAB_YELLOW
              : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
          }`}
        >
          Paint
        </button>
        <button
          type="button"
          data-testid="terrain-tab-rocks"
          onClick={() => {
            setTerrainModeTab('rocks');
            setTool('terrain');
            setBrush('scatterRock');
          }}
          className={`py-2 px-1.5 rounded-xl text-[11px] font-display font-black uppercase tracking-wide transition-all whitespace-nowrap ${
            terrainModeTab === 'rocks'
              ? EMBOSSED_TAB_YELLOW
              : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
          }`}
        >
          Rocks
        </button>
      </div>

      {/* TAB 1: SCULPT LAND */}
      {terrainModeTab === 'sculpt' ? (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
          <div className="flex items-center justify-between">
            <FieldLabel text="7 Pure Sculpt Brushes" />
            <span className="text-[10px] font-black uppercase text-[#26734D] dark:text-[#86EFAC]">
              Shapes Geometry Only
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {sculptBrushes.map((b) => {
              const active = activeTool === 'terrain' && brush === b.id;
              return (
                <SkeuoHoverTip
                  key={b.id}
                  title={b.tipTitle}
                  description={b.tipDesc}
                  placement="left"
                >
                  <button
                    type="button"
                    data-testid={`sculpt-brush-${b.id}`}
                    onClick={() => {
                      setTool('terrain');
                      setBrush(b.id);
                    }}
                    className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
                      active
                        ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                        : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                    }`}
                  >
                    <DrawnSculptBrushIcon kind={b.iconKind} size={42} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                        {b.label}
                      </div>
                      <div
                        className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                          active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                        }`}
                      >
                        {b.subtitle}
                      </div>
                    </div>
                  </button>
                </SkeuoHoverTip>
              );
            })}
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2">
            <div className="flex items-center justify-between">
              <FieldLabel text="Brush Tip Shape" />
              <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
                Changes hill profile
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {tipShapes.map((f) => {
                const active = store.terrainBrushFalloff === f.id;
                return (
                  <SkeuoHoverTip
                    key={f.id}
                    title={f.tipTitle}
                    description={f.tipDesc}
                    placement="left"
                  >
                    <button
                      type="button"
                      onClick={() => store.setTerrainBrushFalloff(f.id)}
                      className={`w-full py-2 px-1 rounded-2xl border-[2.5px] flex flex-col items-center justify-center gap-1 transition-all ${
                        active
                          ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                          : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-800 dark:text-[#DCE8DF] hover:border-[#F3C454]'
                      }`}
                    >
                      <DrawnBrushTipShapeIcon shape={f.id} size={28} />
                      <span className="text-[11px] font-black leading-none">{f.label}</span>
                      <span
                        className={`text-[9px] font-bold leading-none ${
                          active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                        }`}
                      >
                        {f.caption}
                      </span>
                    </button>
                  </SkeuoHoverTip>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Brush Size</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                  {brushRadius.toFixed(0)}m
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={36}
                step={0.5}
                value={brushRadius}
                onChange={(e) => setBrushRadius(Number(e.target.value))}
                className="w-full accent-[#F3C454]"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Sculpt Strength</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                  {Math.round(store.terrainBrushStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1.5}
                step={0.05}
                value={store.terrainBrushStrength}
                onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
                className="w-full accent-[#F3C454]"
              />
            </label>
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50">
            <SkeuoHoverTip
              title="Weather All Mountains (Pure Sculpt)"
              description="Simulates thousands of years of **RAIN** and **ROCKFALL** across every mountain at once — carving natural stream gullies down cliffs and piling talus slopes without altering your painted textures!"
              placement="left"
            >
              <button
                type="button"
                onClick={() => store.erodeAllMountains(0.95)}
                className={`w-full p-2.5 rounded-2xl flex items-center gap-2.5 text-left ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <DrawnSculptBrushIcon kind="weatherAll" size={38} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                    Weather All Mountains
                  </div>
                  <div className="text-[10px] font-bold text-emerald-100 leading-snug mt-0.5">
                    Carves natural rain gullies &amp; slopes on all peaks (pure geometry)!
                  </div>
                </div>
              </button>
            </SkeuoHoverTip>
          </div>
        </div>
      ) : terrainModeTab === 'texture' ? (
        /* TAB 2: PAINT TEXTURE */
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <FieldLabel text="10 Paint Textures" />
                <span className="text-[10px] font-black uppercase text-[#D97706] dark:text-[#FFB366]">
                  Tick [✓] 1 Texture
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#3C5C47] dark:text-[#C8DCD0] leading-snug">
                Select <strong className="text-[#EA580C] dark:text-[#FF8C24]">HIGHLIGHT TEXTURE</strong> in the altitude panel below to adjust.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {textureBrushes.map((t) => {
                const active = activeTool === 'terrain' && brush === t.id;
                const isTicked = Boolean(pal.tickedTextures[t.slotId]);
                return (
                  <SkeuoHoverTip
                    key={t.id}
                    title={t.tipTitle}
                    description={t.tipDesc}
                    placement="left"
                  >
                    <div className="relative">
                      <button
                        type="button"
                        data-testid={`texture-brush-${t.id}`}
                        onClick={() => {
                          setTool('terrain');
                          setBrush(t.id);
                          selectSingleTickedTexture(t.slotId, true);
                        }}
                        className={`w-full p-2.5 pr-7 rounded-2xl border-[3px] flex items-center gap-2 text-left transition-all active:translate-y-[1px] ${
                          active
                            ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                            : isTicked
                            ? 'bg-[#E6F0E4] dark:bg-[#1E2E22] border-[#FF8C24] text-slate-900 dark:text-[#F7F3E9] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                            : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                        }`}
                      >
                        <DrawnTextureBrushIcon texture={t.texKind} size={40} className="shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                            {t.label}
                          </div>
                          <div
                            className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                              active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                            }`}
                          >
                            {t.subtitle}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid={`texture-tick-${t.slotId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectSingleTickedTexture(t.slotId);
                        }}
                        title={`Tick ${t.label} (only 1 texture can be ticked at a time; paints without overwriting other textures)`}
                        aria-label={`Tick ${t.label}`}
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-md border-2 flex items-center justify-center text-[11px] font-black transition-all ${
                          isTicked
                            ? 'bg-[#FF8C24] border-[#2A1402] text-[#17110B] shadow-xs scale-105'
                            : 'bg-[#122117]/80 border-[#4A6B57] text-transparent hover:border-[#FF8C24]'
                        }`}
                      >
                        ✓
                      </button>
                    </div>
                  </SkeuoHoverTip>
                );
              })}
            </div>

            <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                  <span>Paint Brush Size</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                    {brushRadius.toFixed(0)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={36}
                  step={0.5}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="w-full accent-[#F3C454]"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                  <span>Paint Opacity / Strength</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                    {Math.round(store.terrainBrushStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1.5}
                  step={0.05}
                  value={store.terrainBrushStrength}
                  onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
                  className="w-full accent-[#F3C454]"
                />
              </label>

              <div className="pt-2 border-t border-[#365B43]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wide text-slate-800 dark:text-[#EFE9DB]">
                    Brush Outer Edge Texture
                  </span>
                  <span className="text-[10px] font-bold text-[#26734D] dark:text-[#86EFAC]">
                    Shapes stroke border
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {brushEdgeOptions.map((opt) => {
                    const activeEdge = pal.brushEdgeStyle === opt.id;
                    return (
                      <SkeuoHoverTip
                        key={opt.id}
                        title={`${opt.label} Brush Edge`}
                        description={opt.tip}
                        placement="left"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            patchTexturePalette(
                              `set brush edge style ${opt.id}`,
                              (cur) => ({ ...cur, brushEdgeStyle: opt.id }),
                              true
                            )
                          }
                          className={`w-full py-1.5 px-1.5 rounded-xl border-2 text-[10px] font-black uppercase tracking-wide transition-all ${
                            activeEdge
                              ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                              : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-800 dark:text-[#DCE8DF] hover:border-[#F3C454]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      </SkeuoHoverTip>
                    );
                  })}
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                    <span>Edge Texture Noise (Smooth ↔ Tufted/Craggy)</span>
                    <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                      {Math.round(pal.brushEdgeNoise * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={pal.brushEdgeNoise}
                    onChange={(e) =>
                      patchTexturePalette('adjust brush edge noise', (cur) => ({
                        ...cur,
                        brushEdgeNoise: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#2BB673]"
                  />
                </label>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                    <span>Edge Feather / Spread</span>
                    <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                      {Math.round(pal.brushEdgeSpread * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={pal.brushEdgeSpread}
                    onChange={(e) =>
                      patchTexturePalette('adjust brush edge spread', (cur) => ({
                        ...cur,
                        brushEdgeSpread: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#2BB673]"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#FF8C24] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text="Highlighted Texture Altitude & Blend" />
              <span className="px-2 py-0.5 rounded-lg bg-[#FF8C24]/20 border border-[#FF8C24]/60 text-[10px] font-black uppercase text-[#D97706] dark:text-[#FFB366] shrink-0">
                {highlightedCellCount > 0 ? `${highlightedCellCount} Highlighted` : 'No Highlight'}
              </span>
            </div>

            <div className="space-y-2">
              <SkeuoHoverTip
                title="Highlight Texture Brush"
                description="1. Tick the **CHECKBOX** in the top-right corner of any texture above (like **SNOW**, **ROCKS**, or **GRASS**). 2. Pick **HIGHLIGHT TEXTURE** and brush over that area to highlight it in **SHADED ORANGE**. 3. Use the altitude and smoothing sliders below to adjust ONLY that highlighted area."
                placement="left"
              >
                <button
                  type="button"
                  data-testid="texture-brush-selectTexture"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('selectTexture');
                  }}
                  className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
                    activeTool === 'terrain' && brush === 'selectTexture'
                      ? 'bg-[#FF8C24] border-[#3B1D06] text-[#17110B] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                      : 'bg-[#2A1C11] border-[#FF8C24] text-[#FFF4E6] hover:bg-[#382516] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_3px_0_rgba(10,20,14,0.4)]'
                  }`}
                >
                  <DrawnTextureBrushIcon texture="selectTexture" size={40} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                        HIGHLIGHT TEXTURE
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                          activeTool === 'terrain' && brush === 'selectTexture'
                            ? 'bg-[#3B1D06] text-[#FFD099]'
                            : 'bg-[#FF8C24]/25 text-[#FFB366]'
                        }`}
                      >
                        Shaded Orange
                      </span>
                    </div>
                    <div
                      className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                        activeTool === 'terrain' && brush === 'selectTexture'
                          ? 'text-[#3B1D06]'
                          : 'text-[#F5CBA7]'
                      }`}
                    >
                      Brush over ticked texture ({Object.entries(pal.tickedTextures).filter(([, v]) => Boolean(v)).map(([k]) => k.toUpperCase()).join(', ') || activeSlot.toUpperCase()}) to highlight &amp; adjust
                    </div>
                  </div>
                </button>
              </SkeuoHoverTip>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllTickedOnLand}
                  className="py-1.5 px-2 rounded-xl border-2 border-[#FF8C24]/70 bg-[#2A1C11] hover:bg-[#3A2617] text-[#FFD099] text-[10px] font-black uppercase tracking-wide transition-colors"
                  title="Highlight every painted cell matching your ticked texture in shaded orange"
                >
                  Highlight All Ticked
                </button>
                <button
                  type="button"
                  onClick={handleClearOrangeHighlight}
                  disabled={highlightedCellCount === 0}
                  className={`py-1.5 px-2 rounded-xl border-2 text-[10px] font-black uppercase tracking-wide transition-colors ${
                    highlightedCellCount > 0
                      ? 'border-[#FF8C24] bg-[#FF8C24] hover:bg-[#F97316] text-[#17110B]'
                      : 'border-[#365B43]/40 bg-[#E6F0E4]/40 dark:bg-[#182C20]/40 text-slate-400 dark:text-[#667A6E] cursor-not-allowed'
                  }`}
                  title="Clear the orange highlight overlay from the terrain"
                >
                  Clear Orange{highlightedCellCount > 0 ? ` (${highlightedCellCount})` : ''}
                </button>
              </div>
            </div>

            <p className="text-[11px] font-bold text-[#3C5C47] dark:text-[#E5C8A8] leading-snug">
              Raises, lowers, or smooths <strong className="text-slate-900 dark:text-white">ONLY</strong> the area highlighted in{' '}
              <strong className="text-[#EA580C] dark:text-[#FF8C24]">ORANGE</strong> and blends its edges into neighboring textures.
            </p>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Highlighted Texture Altitude</span>
                <span className="tabular-nums text-[#D97706] dark:text-[#FFB366]">
                  {pal.selectedElevationOffset > 0 ? '+' : ''}
                  {pal.selectedElevationOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                min={-elevationLimit}
                max={elevationLimit}
                step={0.1}
                value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedElevationOffset))}
                onChange={(e) =>
                  handleElevationSliderChange({
                    selectedElevationOffset: Number(e.target.value),
                  })
                }
                onPointerUp={() =>
                  handleElevationSliderChange(
                    { selectedElevationOffset: pal.selectedElevationOffset },
                    true
                  )
                }
                className="w-full accent-[#FF8C24]"
              />
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Texture Top Elevation</span>
                <span className="tabular-nums text-[#D97706] dark:text-[#FFB366]">
                  {pal.selectedTopElevationOffset > 0 ? '+' : ''}
                  {pal.selectedTopElevationOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="texture-top-elevation-slider"
                min={-elevationLimit}
                max={elevationLimit}
                step={0.1}
                value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedTopElevationOffset))}
                onChange={(e) =>
                  handleElevationSliderChange({
                    selectedTopElevationOffset: Number(e.target.value),
                  })
                }
                onPointerUp={() =>
                  handleElevationSliderChange(
                    { selectedTopElevationOffset: pal.selectedTopElevationOffset },
                    true
                  )
                }
                className="w-full accent-[#FF8C24]"
              />
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Texture Bottom Elevation</span>
                <span className="tabular-nums text-[#D97706] dark:text-[#FFB366]">
                  {pal.selectedBottomElevationOffset > 0 ? '+' : ''}
                  {pal.selectedBottomElevationOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                data-testid="texture-bottom-elevation-slider"
                min={-elevationLimit}
                max={elevationLimit}
                step={0.1}
                value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedBottomElevationOffset))}
                onChange={(e) =>
                  handleElevationSliderChange({
                    selectedBottomElevationOffset: Number(e.target.value),
                  })
                }
                onPointerUp={() =>
                  handleElevationSliderChange(
                    { selectedBottomElevationOffset: pal.selectedBottomElevationOffset },
                    true
                  )
                }
                className="w-full accent-[#FF8C24]"
              />
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Shape Smoothing &amp; Edge Blend</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                  {pal.selectedEdgeBlend <= 0.04
                    ? 'Original Shape'
                    : pal.selectedEdgeBlend >= 0.76
                    ? 'Smooth Curves'
                    : `${Math.round(pal.selectedEdgeBlend * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.04}
                value={pal.selectedEdgeBlend}
                onChange={(e) =>
                  handleElevationSliderChange({
                    selectedEdgeBlend: Number(e.target.value),
                  })
                }
                onPointerUp={() =>
                  handleElevationSliderChange(
                    { selectedEdgeBlend: pal.selectedEdgeBlend },
                    true
                  )
                }
                className="w-full accent-[#FF8C24]"
              />
              <span className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                Rounds blocky edges into smooth organic curves and softly blends the border.
              </span>
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Neighbor &amp; Environment Guard</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#86EFAC]">
                  {Math.round(pal.selectedEnvironmentGuard * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={pal.selectedEnvironmentGuard}
                onChange={(e) =>
                  handleElevationSliderChange({
                    selectedEnvironmentGuard: Number(e.target.value),
                  })
                }
                onPointerUp={() =>
                  handleElevationSliderChange(
                    { selectedEnvironmentGuard: pal.selectedEnvironmentGuard },
                    true
                  )
                }
                className="w-full accent-[#2BB673]"
              />
              <span className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                Protects competing neighbor textures, steep cliffs &amp; water edges from distortion.
              </span>
            </label>
          </div>

          <WorldTerrainMaterialControls
            activeSlot={activeSlot}
            activeTextureLabel={activeTextureEntry.label}
            pal={pal}
            grassCfg={grassCfg}
            patchTexturePalette={patchTexturePalette}
            patchGrassEdge={patchGrassEdge}
          />
        </div>
      ) : (
        <WorldTerrainRocksTab
          activeTool={activeTool}
          brush={brush}
          setTool={setTool}
          setBrush={setBrush}
          brushRadius={brushRadius}
          setBrushRadius={setBrushRadius}
          floraCfg={floraCfg}
          patchFloraSettings={patchFloraSettings}
        />
      )}
    </aside>
  );
};

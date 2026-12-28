import React, { useMemo } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Box,
  Flower2,
  Layers,
  Lock,
  Minus,
  Mountain,
  Paintbrush,
  Pipette,
  Redo2,
  RotateCcw,
  Sparkles,
  Sprout,
  Trees,
  Undo2,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import type { MakerStore } from '../../store/useMakerStore';
import type {
  GrassQuality,
  ProceduralTerrainConfig,
  ProceduralTerrainPresetId,
  TerrainBrush,
  TerrainBrushFalloff,
  TerrainQualityTier,
} from '../../types/maker';
import { resolveGrassConfig } from '../../three/world/stylizedGrassSystem';
import {
  applySlopeAutoWeathering,
  clearTerrainWeathering,
  createInitialTerrain,
  getEnvironmentType,
} from '../../utils/terrain';
import {
  PROCEDURAL_TERRAIN_PRESETS,
  createDefaultProceduralConfig,
  generateProceduralTerrainFromConfig,
  normalizeProceduralConfig,
} from '../../utils/world/proceduralTerrain';

interface SculptBrushDef {
  id: TerrainBrush;
  label: string;
  shortDesc: string;
  accent: string;
}

const PRIMARY_SCULPT_BRUSHES: SculptBrushDef[] = [
  {
    id: 'raiseGround',
    label: 'Raise',
    shortDesc: 'Lift hills & slopes',
    accent: '#20B46A',
  },
  {
    id: 'lowerGround',
    label: 'Lower',
    shortDesc: 'Carve valleys & basins',
    accent: '#F2545B',
  },
  {
    id: 'flattenGround',
    label: 'Flatten',
    shortDesc: 'Level to target height',
    accent: '#38BDF8',
  },
  {
    id: 'smoothGround',
    label: 'Smooth',
    shortDesc: 'Soften curved banks',
    accent: '#A855F7',
  },
];

const FEATURE_SCULPT_BRUSHES: { id: TerrainBrush; label: string; accent: string }[] = [
  { id: 'plateauCliff', label: 'Cliff Mesa', accent: '#F59E0B' },
  { id: 'carveRiver', label: 'Carve River', accent: '#0EA5E9' },
  { id: 'carveCave', label: 'Carve Cave', accent: '#94A3B8' },
];

const PROCEDURAL_STAMP_BRUSHES: {
  id: TerrainBrush;
  label: string;
  desc: string;
  accent: string;
}[] = [
  { id: 'proceduralRidge', label: 'Ridge Stamp', desc: 'Ridged alpine crest', accent: '#EA580C' },
  { id: 'proceduralMesa', label: 'Mesa Steps', desc: 'Terraced rock shelves', accent: '#D97706' },
  { id: 'proceduralCrag', label: 'Warped Crag', desc: 'Folded rocky outcrop', accent: '#9333EA' },
  { id: 'hydraulicErosion', label: 'Hydraulic Erode', desc: 'Soften & carve gullies', accent: '#0284C7' },
];

const PAINT_BRUSHES: { id: TerrainBrush; label: string; swatch: string }[] = [
  { id: 'paintGrass', label: 'Grass', swatch: '#4F9E3C' },
  { id: 'paintTallGrass', label: 'Long Grass', swatch: '#78BD42' },
  { id: 'paintMoss', label: 'Moss', swatch: '#598A3A' },
  { id: 'paintLeaves', label: 'Leaves', swatch: '#9A5B2C' },
  { id: 'paintDirt', label: 'Dirt', swatch: '#9E7B54' },
  { id: 'paintClumpyDirt', label: 'Clumpy Dirt', swatch: '#5C422C' },
  { id: 'paintSand', label: 'Sand', swatch: '#D9C08B' },
  { id: 'paintCobble', label: 'Cobble', swatch: '#8E8B82' },
  { id: 'paintRock', label: 'Rock', swatch: '#6F737A' },
  { id: 'paintSnow', label: 'Snow', swatch: '#EBF2FA' },
];

const WEATHER_BRUSHES: { id: TerrainBrush; label: string; swatch: string; desc: string }[] = [
  { id: 'weatherCracks', label: 'Cracks', swatch: '#57534E', desc: 'Fractured rock & fissures' },
  { id: 'weatherErode', label: 'Erode Cliff', swatch: '#B45309', desc: 'Chisels & cracks slopes' },
  { id: 'weatherMoss', label: 'Moss', swatch: '#4B8B3B', desc: 'Damp cave & slope lichen' },
  { id: 'weatherScorch', label: 'Scorch', swatch: '#292524', desc: 'Ash & fire soot' },
  { id: 'weatherMud', label: 'Damp Mud', swatch: '#6B4C35', desc: 'Muddy mire & rot' },
  { id: 'weatherFrost', label: 'Frost', swatch: '#BAE6FD', desc: 'Rime frost & snow dust' },
  { id: 'weatherClear', label: 'Clean', swatch: '#CBD5E1', desc: 'Wash away weathering' },
];

const SCATTER_BRUSHES: { id: TerrainBrush; label: string; icon: React.ReactNode }[] = [
  { id: 'scatterTree', label: 'Trees', icon: <Trees size={13} /> },
  { id: 'scatterRock', label: 'Rocks', icon: <Mountain size={13} /> },
  { id: 'scatterFlower', label: 'Flowers', icon: <Flower2 size={13} /> },
  { id: 'scatterPlant', label: 'Plants', icon: <Sprout size={13} /> },
  { id: 'scatterCustom', label: 'Custom GLB', icon: <Box size={13} /> },
];

const FALLOFF_PROFILES: {
  id: TerrainBrushFalloff;
  label: string;
  svgPath: string;
}[] = [
  {
    id: 'smooth',
    label: 'Smooth',
    svgPath: 'M 2 18 C 8 18, 10 3, 18 3 C 26 3, 28 18, 34 18',
  },
  {
    id: 'dome',
    label: 'Dome',
    svgPath: 'M 2 18 Q 5 3, 18 3 Q 31 3, 34 18',
  },
  {
    id: 'peak',
    label: 'Peak',
    svgPath: 'M 2 18 Q 14 15, 18 3 Q 22 15, 34 18',
  },
  {
    id: 'plateau',
    label: 'Flat Top',
    svgPath: 'M 2 18 C 6 18, 8 3, 12 3 L 24 3 C 28 3, 30 18, 34 18',
  },
];

const QUICK_SIZES = [3, 6, 12, 20];

const FLATTEN_PRESETS: { label: string; height: number }[] = [
  { label: 'Riverbed', height: -2.6 },
  { label: 'Shore', height: -0.6 },
  { label: 'Meadow', height: 1.2 },
  { label: 'Highland', height: 5.5 },
];

export function getTerrainBrushLabel(brush: TerrainBrush): string {
  switch (brush) {
    case 'raiseGround':
      return 'Raise';
    case 'lowerGround':
      return 'Lower';
    case 'flattenGround':
      return 'Flatten';
    case 'smoothGround':
      return 'Smooth';
    case 'plateauCliff':
      return 'Cliff';
    case 'carveRiver':
      return 'River';
    case 'carveCave':
      return 'Cave';
    case 'proceduralRidge':
      return 'Ridge Stamp';
    case 'proceduralMesa':
      return 'Mesa Steps';
    case 'proceduralCrag':
      return 'Warped Crag';
    case 'hydraulicErosion':
      return 'Hydraulic Erode';
    case 'paintGrass':
      return 'Grass';
    case 'paintTallGrass':
      return 'Long Grass';
    case 'paintMoss':
      return 'Moss';
    case 'paintLeaves':
      return 'Leaves';
    case 'paintSand':
      return 'Sand';
    case 'paintDirt':
      return 'Dirt';
    case 'paintClumpyDirt':
      return 'Clumpy Dirt';
    case 'paintCobble':
      return 'Cobble';
    case 'paintRock':
      return 'Rock';
    case 'paintSnow':
      return 'Snow';
    case 'weatherMoss':
      return 'Weather Moss';
    case 'weatherCracks':
      return 'Rock Cracks';
    case 'weatherErode':
      return 'Erode Cliff';
    case 'weatherScorch':
      return 'Scorch / Soot';
    case 'weatherMud':
      return 'Damp Mud';
    case 'weatherFrost':
      return 'Rime Frost';
    case 'weatherClear':
      return 'Clean Weathering';
    case 'scatterTree':
      return 'Trees';
    case 'scatterRock':
      return 'Rocks';
    case 'scatterFlower':
      return 'Flowers';
    case 'scatterPlant':
      return 'Plants';
    case 'scatterCustom':
      return 'Custom GLB';
    default:
      return 'Terrain';
  }
}

function PrimaryBrushIcon({ id, size = 15 }: { id: TerrainBrush; size?: number }) {
  switch (id) {
    case 'raiseGround':
      return <ArrowUpFromLine size={size} />;
    case 'lowerGround':
      return <ArrowDownToLine size={size} />;
    case 'flattenGround':
      return <Minus size={size} strokeWidth={2.8} />;
    case 'smoothGround':
      return <Waves size={size} />;
    default:
      return <Mountain size={size} />;
  }
}

export const TerrainEditorModal: React.FC<{
  store: MakerStore;
  onClose: () => void;
}> = ({ store, onClose }) => {
  const level = store.currentLevel;

  const activeScatterAssetId = useMemo(
    () => store.terrainScatterAssetId || store.customAssets[0]?.id || '',
    [store.terrainScatterAssetId, store.customAssets]
  );

  if (!level) return null;

  const envType = getEnvironmentType(level);
  const isOpenWorld = envType === 'openWorld';
  const activeBrush = store.terrainBrush;

  const selectBrush = (brush: TerrainBrush) => {
    if (brush === 'scatterCustom' && store.customAssets.length === 0) {
      store.setShowingAssetVault(true);
      return;
    }
    store.setTerrainBrush(brush);
    store.setWorldTool('terrain');
    if (store.selectedTab !== 'world') {
      store.setSelectedTab('world');
    }
  };

  return (
    <aside
      aria-label="Terrain Maker"
      className="fixed top-16 right-4 bottom-4 w-[368px] max-w-[calc(100vw-2rem)] z-40 flex flex-col rounded-2xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#BAC4BB]/70 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#5A8770]/15 text-[#3E6450] dark:text-[#7FA992] flex items-center justify-center shrink-0">
            <Mountain size={16} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold leading-tight truncate text-[#1A201B] dark:text-[#EEF0EC]">
              Terrain Maker
            </h2>
            <p className="text-[11px] font-semibold text-[#5F6960] dark:text-[#9CA69D] truncate">
              {level.name} · High-Res Heightmap
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!store.canUndo}
            onClick={() => store.undo()}
            title="Undo last stroke"
            className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] disabled:opacity-35 flex items-center justify-center"
          >
            <Undo2 size={13} />
          </button>
          <button
            type="button"
            disabled={!store.canRedo}
            onClick={() => store.redo()}
            title="Redo"
            className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] disabled:opacity-35 flex items-center justify-center"
          >
            <Redo2 size={13} />
          </button>
          {isOpenWorld && (
            <button
              type="button"
              onClick={() => store.resetTerrain()}
              title="Reset terrain to default island"
              className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#C95E5E] flex items-center justify-center"
            >
              <RotateCcw size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close Terrain Maker"
            className="w-7 h-7 rounded-lg bg-[#E7ECE5] dark:bg-[#1E2420] text-[#5F6960] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] flex items-center justify-center"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-4 space-y-4">
        {!isOpenWorld ? (
          <div className="p-4 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-3">
            <div className="text-xs font-extrabold text-[#1A201B] dark:text-[#EEF0EC]">
              Terrain sculpting requires Open World mode
            </div>
            <p className="text-[11px] text-[#555F56] dark:text-[#9CA69D] leading-relaxed">
              This level currently uses the <strong className="capitalize">{envType}</strong> layout. Switch it to Open World to sculpt hills, valleys, riverbanks, and custom heightmaps.
            </p>
            <button
              type="button"
              onClick={() => {
                store.updateLevel('switch to open world', (lvl) => ({
                  ...lvl,
                  environmentType: 'openWorld',
                  cameraMode: lvl.cameraMode === 'sideScroll' ? 'front' : lvl.cameraMode,
                }));
                store.setWorldTool('terrain');
              }}
              className="w-full py-2 px-3 rounded-xl bg-[#5A8770] text-[#F4F7F4] text-xs font-extrabold hover:bg-[#4F7963]"
            >
              Switch Level to Open World
            </button>
          </div>
        ) : (
          <>
            {/* Sculpt Mode Active Banner */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F]">
              <div className="text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
                {store.worldTool === 'terrain'
                  ? `Active: ${getTerrainBrushLabel(activeBrush)} Brush`
                  : 'Brush paused (Move / Select mode)'}
              </div>
              <button
                type="button"
                onClick={() =>
                  store.setWorldTool(store.worldTool === 'terrain' ? 'move' : 'terrain')
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  store.worldTool === 'terrain'
                    ? 'bg-[#5A8770]/18 text-[#3E6450] dark:text-[#7FA992]'
                    : 'bg-[#DEC37E] text-[#1B1D19]'
                }`}
              >
                {store.worldTool === 'terrain' ? 'Sculpting On' : 'Resume Brush'}
              </button>
            </div>

            {/* Primary Heightmap Sculpting Brushes */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                  Heightmap Sculpt
                </span>
                <span className="text-[11px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
                  1.0m curved mesh
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {PRIMARY_SCULPT_BRUSHES.map((b) => {
                  const active = store.worldTool === 'terrain' && activeBrush === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => selectBrush(b.id)}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-[#1A201B] text-[#EEF0EC] dark:bg-white/[0.09] border-transparent shadow-xs'
                          : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB]/70 dark:border-[#2C352F] hover:border-[#5F6960] dark:hover:border-white/[0.16]'
                      }`}
                      style={active ? { boxShadow: `inset 0 0 0 1.5px ${b.accent}` } : undefined}
                    >
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: `${b.accent}22`,
                          color: b.accent,
                        }}
                      >
                        <PrimaryBrushIcon id={b.id} size={14} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold leading-tight">
                          {b.label}
                        </span>
                        <span
                          className={`block text-[10px] mt-0.5 leading-snug ${
                            active
                              ? 'text-[#CBD4CC]'
                              : 'text-[#5F6960] dark:text-[#9CA69D]'
                          }`}
                        >
                          {b.shortDesc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Secondary Specialty Sculpting Brushes */}
              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                {FEATURE_SCULPT_BRUSHES.map((b) => {
                  const active = store.worldTool === 'terrain' && activeBrush === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => selectBrush(b.id)}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-colors whitespace-nowrap ${
                        active
                          ? 'text-white border-transparent'
                          : 'bg-[#E7ECE5] dark:bg-[#161A17] border-transparent text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                      style={active ? { backgroundColor: b.accent } : undefined}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>

              {/* Procedural Noise Stamp Brushes */}
              <div className="pt-1.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                    Procedural Stamps
                  </span>
                  <span className="text-[10px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
                    Seeded noise
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROCEDURAL_STAMP_BRUSHES.map((b) => {
                    const active = store.worldTool === 'terrain' && activeBrush === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        title={b.desc}
                        onClick={() => selectBrush(b.id)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'text-white border-transparent'
                            : 'bg-[#E7ECE5] dark:bg-[#161A17] border-transparent text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                        style={active ? { backgroundColor: b.accent } : undefined}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: active ? '#FFFFFF' : b.accent }}
                        />
                        <span className="text-[11px] font-bold truncate">{b.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Flatten Target Elevation Controls (visible when Flatten is selected) */}
            {activeBrush === 'flattenGround' && (
              <section className="p-3 rounded-2xl bg-[#6398B5]/10 border border-[#6398B5]/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#3A6882] dark:text-[#78AFC9] uppercase tracking-wider">
                    Flatten Target Height
                  </span>
                  <div className="inline-flex rounded-lg bg-[#F3F5F2]/85 dark:bg-[#111412] p-0.5 border border-[#6398B5]/25">
                    <button
                      type="button"
                      onClick={() => store.setTerrainFlattenHeight(null)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        store.terrainFlattenHeight === null
                          ? 'bg-[#6398B5] text-white'
                          : 'text-[#5F6960] dark:text-[#9CA69D]'
                      }`}
                    >
                      <Pipette size={10} />
                      <span>Sample</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        store.setTerrainFlattenHeight(store.terrainFlattenHeight ?? 1.2)
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        store.terrainFlattenHeight !== null
                          ? 'bg-[#6398B5] text-white'
                          : 'text-[#5F6960] dark:text-[#9CA69D]'
                      }`}
                    >
                      <Lock size={10} />
                      <span>Lock</span>
                    </button>
                  </div>
                </div>

                {store.terrainFlattenHeight === null ? (
                  <p className="text-[11px] text-[#555F56] dark:text-[#CBD4CC] leading-snug">
                    Samples elevation where your stroke begins and levels everything you drag over to match that exact height.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>Locked Elevation</span>
                      <span className="tabular-nums text-[#3A6882] dark:text-[#78AFC9]">
                        {store.terrainFlattenHeight >= 0 ? '+' : ''}
                        {store.terrainFlattenHeight.toFixed(1)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-3.4}
                      max={120}
                      step={0.2}
                      value={store.terrainFlattenHeight}
                      onChange={(e) => store.setTerrainFlattenHeight(Number(e.target.value))}
                      className="w-full accent-[#6398B5]"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {FLATTEN_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => store.setTerrainFlattenHeight(p.height)}
                          className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                            Math.abs((store.terrainFlattenHeight ?? 0) - p.height) < 0.15
                              ? 'bg-[#6398B5] text-white border-[#6398B5]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB]/70 dark:border-white/[0.08] text-[#555F56] dark:text-[#CBD4CC]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Brush Size, Strength & Falloff Curve */}
            <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-3">
              {/* Radius */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Brush Size</span>
                  <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                    {store.terrainBrushRadius.toFixed(1)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  step={0.5}
                  value={store.terrainBrushRadius}
                  onChange={(e) => store.setTerrainBrushRadius(Number(e.target.value))}
                  className="w-full accent-[#DEC37E]"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {QUICK_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => store.setTerrainBrushRadius(sz)}
                      className={`py-1 rounded-lg text-[10px] font-bold tabular-nums transition-colors ${
                        Math.abs(store.terrainBrushRadius - sz) < 0.3
                          ? 'bg-[#DEC37E] text-[#1B1D19]'
                          : 'bg-[#F3F5F2] dark:bg-[#111412] text-[#5F6960] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                    >
                      {sz}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Strength */}
              <div className="space-y-1.5 pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Strength</span>
                  <span className="tabular-nums text-[#3E6450] dark:text-[#7FA992]">
                    {Math.round(store.terrainBrushStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  value={store.terrainBrushStrength}
                  onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
                  className="w-full accent-[#5A8770]"
                />
              </div>

              {/* Falloff Profile */}
              <div className="space-y-1.5 pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Curve Falloff</span>
                  <span className="text-[11px] font-semibold text-[#5F6960] dark:text-[#9CA69D] capitalize">
                    {store.terrainBrushFalloff}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {FALLOFF_PROFILES.map((fp) => {
                    const active = store.terrainBrushFalloff === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => store.setTerrainBrushFalloff(fp.id)}
                        className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl border transition-colors ${
                          active
                            ? 'border-[#DEC37E] bg-[#DEC37E]/15 text-[#856A28] dark:text-[#DEC37E]'
                            : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#5F6960] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                        }`}
                      >
                        <svg width="36" height="20" viewBox="0 0 36 20" fill="none">
                          <path
                            d={fp.svgPath}
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="text-[10px] font-bold leading-none">{fp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Surface Paint (Feathered Multi-Material Splatting) */}
            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Paintbrush size={12} className="text-[#856A28] dark:text-[#DEC37E]" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                  Surface Paint (Feathered Blend)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PAINT_BRUSHES.map((pb) => {
                  const active = store.worldTool === 'terrain' && activeBrush === pb.id;
                  const swatchCol =
                    pb.id === 'paintTallGrass'
                      ? level.terrain?.tallGrassPatchColor ?? pb.swatch
                      : pb.swatch;
                  return (
                    <button
                      key={pb.id}
                      type="button"
                      onClick={() => selectBrush(pb.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#DEC37E] bg-[#DEC37E]/15 text-[#856A28] dark:text-[#DEC37E]'
                          : 'border-transparent bg-[#E7ECE5] dark:bg-[#161A17] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: swatchCol }}
                      />
                      <span className="truncate">{pb.label}</span>
                    </button>
                  );
                })}
              </div>
              {/* Custom Color Selector for Long Grass Patches */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/60 dark:border-white/[0.06]">
                <span className="text-[11px] font-bold text-slate-600 dark:text-[#A8B1C6]">
                  Long Grass Patch Color
                </span>
                <div className="flex items-center gap-1.5">
                  {['#78BD42', '#9ED149', '#D6B14E', '#4F9E68', '#B86A3D'].map((hex) => {
                    const currentCol = level.terrain?.tallGrassPatchColor ?? '#78BD42';
                    const selected = currentCol.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          store.updateLevel('set long grass patch color', (lvl) => {
                            const curT = lvl.terrain ?? createInitialTerrain();
                            return {
                              ...lvl,
                              terrain: {
                                ...curT,
                                tallGrassPatchColor: hex,
                                revision: curT.revision + 1,
                              },
                            };
                          })
                        }
                        className={`w-4 h-4 rounded-full border transition-transform ${
                          selected ? 'border-white scale-115 ring-1 ring-[#F59E0B]' : 'border-black/25'
                        }`}
                        style={{ backgroundColor: hex }}
                        title={`Tint long grass patches ${hex}`}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={level.terrain?.tallGrassPatchColor ?? '#78BD42'}
                    onChange={(e) => {
                      const hex = e.target.value;
                      store.updateLevel('set long grass patch color', (lvl) => {
                        const curT = lvl.terrain ?? createInitialTerrain();
                        return {
                          ...lvl,
                          terrain: {
                            ...curT,
                            tallGrassPatchColor: hex,
                            revision: curT.revision + 1,
                          },
                        };
                      });
                    }}
                    className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                    title="Pick custom long grass patch color"
                  />
                </div>
              </div>
            </section>

            {/* Weather & Degrade Ground / Hills / Mountains / Caves */}
            <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles size={12} className="text-[#3E6450] dark:text-[#7FA992]" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                    Weather &amp; Degrade Surfaces
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
                  Hills · Cliffs · Caves
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {WEATHER_BRUSHES.map((wb) => {
                  const active = store.worldTool === 'terrain' && activeBrush === wb.id;
                  return (
                    <button
                      key={wb.id}
                      type="button"
                      title={wb.desc}
                      onClick={() => selectBrush(wb.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-[#5A8770] bg-[#5A8770]/18 text-[#3E6450] dark:text-[#7FA992]'
                          : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: wb.swatch }}
                      />
                      <span className="truncate">{wb.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    store.updateLevel('auto-weather cliffs & caves', (lvl) => ({
                      ...lvl,
                      terrain: applySlopeAutoWeathering(
                        lvl.terrain ?? createInitialTerrain(),
                        store.terrainBrushStrength
                      ),
                    }))
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[#5A8770]/15 hover:bg-[#5A8770]/25 text-[#3E6450] dark:text-[#7FA992] text-[11px] font-extrabold transition-colors"
                >
                  <Wand2 size={12} />
                  <span>Auto-Weather Cliffs &amp; Caves</span>
                </button>
                {Boolean(level.terrain?.weathering) && (
                  <button
                    type="button"
                    onClick={() =>
                      store.updateLevel('clear terrain weathering', (lvl) => ({
                        ...lvl,
                        terrain: clearTerrainWeathering(lvl.terrain ?? createInitialTerrain()),
                      }))
                    }
                    className="py-1.5 px-2.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] hover:text-[#C95E5E] text-[#5F6960] dark:text-[#9CA69D] text-[11px] font-bold"
                  >
                    Clear
                  </button>
                )}
              </div>
            </section>

            {/* Foliage & Prop Scatter */}
            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Sparkles size={12} className="text-[#3E6450] dark:text-[#7FA992]" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                  Scatter Flora & Props
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SCATTER_BRUSHES.map((sb) => {
                  const active = store.worldTool === 'terrain' && activeBrush === sb.id;
                  return (
                    <button
                      key={sb.id}
                      type="button"
                      onClick={() => selectBrush(sb.id)}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                        active
                          ? 'border-[#5A8770] bg-[#5A8770]/15 text-[#3E6450] dark:text-[#7FA992]'
                          : 'border-transparent bg-[#E7ECE5] dark:bg-[#161A17] text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                      }`}
                    >
                      {sb.icon}
                      <span>{sb.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeBrush === 'scatterCustom' && store.customAssets.length > 0 && (
                <select
                  value={activeScatterAssetId}
                  onChange={(e) => store.setTerrainScatterAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#DEC37E]/40 text-xs font-bold"
                >
                  {store.customAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      Custom Model: {a.name}
                    </option>
                  ))}
                </select>
              )}
            </section>

            {/* Procedural World Generator & Triplanar Cliff Shader */}
            {(() => {
              const pCfg = normalizeProceduralConfig(level.terrain?.proceduralConfig);
              const patchProcedural = (
                label: string,
                patch: Partial<ProceduralTerrainConfig>,
                recordUndo = false
              ) => {
                store.updateLevel(
                  label,
                  (lvl) => {
                    const base = lvl.terrain ?? createInitialTerrain();
                    return {
                      ...lvl,
                      terrain: {
                        ...base,
                        proceduralConfig: normalizeProceduralConfig({
                          ...(base.proceduralConfig ?? createDefaultProceduralConfig()),
                          ...patch,
                        }),
                      },
                    };
                  },
                  recordUndo
                );
              };
              const applyPreset = (presetId: ProceduralTerrainPresetId) => {
                const preset = PROCEDURAL_TERRAIN_PRESETS.find((p) => p.id === presetId);
                if (!preset) return;
                patchProcedural(
                  `select ${preset.label} preset`,
                  { ...preset.config, preserveSettlements: pCfg.preserveSettlements },
                  true
                );
              };

              return (
                <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Wand2 size={12} className="text-[#CF8B57]" />
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                        Procedural Landform
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
                      Erosion · Triplanar
                    </span>
                  </div>

                  {/* Presets */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {PROCEDURAL_TERRAIN_PRESETS.map((preset) => {
                      const active = pCfg.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.desc}
                          onClick={() => applyPreset(preset.id)}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-left text-[11px] font-bold transition-colors ${
                            active
                              ? 'text-white border-transparent'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-transparent text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                          }`}
                          style={active ? { backgroundColor: preset.accent } : undefined}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: active ? '#FFFFFF' : preset.accent }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Seed */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#555F56] dark:text-[#CBD4CC] shrink-0">
                      Seed
                    </span>
                    <input
                      type="number"
                      value={pCfg.seed}
                      onChange={(e) =>
                        patchProcedural('set terrain seed', {
                          seed: Number.isFinite(Number(e.target.value)) ? Math.round(Number(e.target.value)) : 1337,
                        })
                      }
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/70 dark:border-white/[0.08] text-xs font-mono font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchProcedural('randomize terrain seed', {
                          seed: Math.floor(1000 + Math.random() * 90000),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] hover:text-[#856A28] dark:hover:text-[#DEC37E] text-[11px] font-bold border border-[#BAC4BB]/70 dark:border-white/[0.08]"
                    >
                      Random
                    </button>
                  </div>

                  {/* Shader & Erosion Sliders */}
                  <div className="space-y-2 pt-1">
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span>Triplanar Cliff Strata</span>
                        <span className="tabular-nums text-[#CF8B57]">
                          {Math.round(pCfg.triplanarStrength * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={pCfg.triplanarStrength}
                        onChange={(e) =>
                          patchProcedural('adjust triplanar strength', {
                            triplanarStrength: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#CF8B57]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span>Micro-Normal Relief</span>
                        <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                          {Math.round(pCfg.microNormalStrength * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={pCfg.microNormalStrength}
                        onChange={(e) =>
                          patchProcedural('adjust micro normal strength', {
                            microNormalStrength: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#DEC37E]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span>Cliff Slope Threshold</span>
                        <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                          {Math.round(pCfg.cliffSlopeThreshold * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.18}
                        max={0.85}
                        step={0.02}
                        value={pCfg.cliffSlopeThreshold}
                        onChange={(e) =>
                          patchProcedural('adjust cliff threshold', {
                            cliffSlopeThreshold: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#DEC37E]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span>Curvature Moss &amp; Erosion</span>
                        <span className="tabular-nums text-[#3E6450] dark:text-[#7FA992]">
                          {Math.round(pCfg.curvatureMoss * 100)}% / {Math.round(pCfg.erosionStrength * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="range"
                          min={0}
                          max={1.25}
                          step={0.05}
                          title="Curvature moss & crevices"
                          value={pCfg.curvatureMoss}
                          onChange={(e) =>
                            patchProcedural('adjust curvature moss', {
                              curvatureMoss: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#5A8770]"
                        />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          title="Thermal/hydraulic erosion strength"
                          value={pCfg.erosionStrength}
                          onChange={(e) =>
                            patchProcedural('adjust erosion strength', {
                              erosionStrength: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#6398B5]"
                        />
                      </div>
                    </label>
                  </div>

                  <label className="flex items-center justify-between gap-2 pt-0.5 cursor-pointer">
                    <span className="text-[11px] font-bold text-[#555F56] dark:text-[#CBD4CC]">
                      Preserve Villages, Caves &amp; Roads
                    </span>
                    <input
                      type="checkbox"
                      checked={pCfg.preserveSettlements}
                      onChange={(e) =>
                        patchProcedural('toggle preserve settlements', {
                          preserveSettlements: e.target.checked,
                        })
                      }
                      className="accent-[#5A8770] w-3.5 h-3.5"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      store.updateLevel('generate procedural landform', (lvl) => {
                        const base = lvl.terrain ?? createInitialTerrain();
                        return {
                          ...lvl,
                          terrain: generateProceduralTerrainFromConfig(base, pCfg, lvl),
                        };
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#CF8B57] hover:opacity-95 text-white text-xs font-extrabold transition-opacity"
                  >
                    <Sparkles size={13} />
                    <span>Generate Procedural Landform</span>
                  </button>
                </section>
              );
            })()}

            {/* Quick Meadow Grass & Chunked Terrain LOD Control */}
            {(() => {
              const g = resolveGrassConfig(level.grass);
              const activeQ: GrassQuality = g.enabled ? g.quality : 'off';
              return (
                <section className="p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                        Meadow Grass &amp; Distance
                      </span>
                      <span className="text-[10px] font-bold text-[#3E6450] dark:text-[#7FA992] tabular-nums">
                        {activeQ === 'off' ? 'Off' : `${Math.round(g.viewDistance)}m`}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(['off', 'light', 'lush', 'dense', 'ultra'] as GrassQuality[]).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() =>
                            store.updateLevel('set grass quality', (lvl) => ({
                              ...lvl,
                              grass: {
                                ...resolveGrassConfig(lvl.grass),
                                enabled: q !== 'off',
                                quality: q,
                              },
                            }))
                          }
                          className={`py-1 rounded-lg text-[10px] font-bold capitalize border transition-colors ${
                            activeQ === q
                              ? 'bg-[#5A8770] text-[#F4F7F4] border-[#5A8770]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-transparent text-[#555F56] dark:text-[#CBD4CC]'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06]">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                        Terrain LOD &amp; Shader Tier
                      </span>
                      <span className="text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] capitalize">
                        {store.terrainQuality}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'performance', label: 'Performance' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'ultra', label: 'Ultra' },
                        ] as { id: TerrainQualityTier; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => store.setTerrainQuality(opt.id)}
                          className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                            store.terrainQuality === opt.id
                              ? 'bg-[#DEC37E] text-[#1B1D19] border-[#DEC37E]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-transparent text-[#555F56] dark:text-[#CBD4CC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              );
            })()}
          </>
        )}
      </div>

      {/* Footer Hint */}
      <div className="shrink-0 px-4 py-2.5 bg-[#E7ECE5] dark:bg-[#0E110F] border-t border-[#BAC4BB]/70 dark:border-white/[0.08] flex items-center gap-2 text-[11px] font-semibold text-[#5F6960] dark:text-[#9CA69D]">
        <Layers size={12} className="shrink-0 text-[#856A28] dark:text-[#DEC37E]" />
        <span>Left-drag terrain to sculpt · Right-drag or drag sky to orbit</span>
      </div>
    </aside>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Car,
  CloudFog,
  CloudSun,
  Crosshair,
  Eraser,
  Film,
  Gamepad2,
  Globe,
  Mountain,
  Palette,
  PanelLeftClose,
  Plus,
  Route,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Sun,
  Trees,
  Waves,
  Wind,
} from 'lucide-react';
import {
  PLATFORMER_CATEGORY_META,
  PLATFORMER_MODULES,
  PLATFORMER_MODULE_DRAG_MIME,
  type PlatformerModuleSpec,
} from '../../data/platformerCatalog';
import { CAR_PRESETS, DRIVING_PHYSICS_PRESETS } from '../../three/gameplay/vehicleModels';
import type { MakerStore } from '../../store/useMakerStore';
import type {
  CarPresetId,
  DrivingPhysicsId,
  EnvironmentType,
  LevelEntity,
  PlatformerAddonCategory,
  PlatformerModuleId,
  PropPresetId,
  ViewportTool,
  WorldDomainId,
} from '../../types/maker';
import {
  createDefaultWaterBodies,
  createInitialTerrain,
  sampleTerrainHeight,
} from '../../utils/terrain';
import { WORLD_TERRAIN_YELLOW, type WorldMapBrushMode } from '../../utils/world/worldMap';
import {
  type AtmosphereSectionId,
  publishGuidanceFromControlEvent,
  publishGuidanceHint,
} from '../../utils/storage/editorPrefs';
import { AtmospherePreviewViewport } from './AtmospherePreviewViewport';
import { LeftAssetsPanel } from './LeftAssetsPanel';
import { PlatformerModuleAnim } from './PlatformerModuleAnim';
import {
  DrawnClearTintIcon,
  DrawnFlagLandIcon,
  DrawnOceanEraseIcon,
  DrawnPaintLandIcon,
  DrawnPickHandIcon,
  DrawnWorldIcon,
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
  type DrawnIconProps,
} from './DrawnWorldIcons';

export type LeftCreationTab = 'build' | 'props' | 'landmarks';
export type LeftPropsSubTab = 'assets' | 'scene';

const ATMOSPHERE_ATTRIBUTES: {
  id: AtmosphereSectionId;
  label: string;
  hint: string;
  accent: string;
  Icon: React.FC<{ size?: number; className?: string }>;
}[] = [
  { id: 'skyTime', label: 'Sky & Time of Day', hint: 'Sun, moon, stars, aurora & clouds', accent: '#6398B5', Icon: CloudSun },
  { id: 'fogMist', label: 'Fog & Ground Mist', hint: 'Rolling mist, edge fade & drift', accent: '#78AFC9', Icon: CloudFog },
  { id: 'weatherWind', label: 'Weather & Wind', hint: 'Rain, snow, storm & wind gusts', accent: '#6398B5', Icon: Wind },
  { id: 'sunRays', label: 'God Rays & Dust', hint: '3D light shafts & floating motes', accent: '#DEC37E', Icon: Sun },
  { id: 'styleBiome', label: 'Visual Style & Biome', hint: 'Shading look & terrain colors', accent: '#9B89B3', Icon: Palette },
  { id: 'postFx', label: 'Post FX & Lighting', hint: 'Bloom glow, vignette & color', accent: '#CF8B57', Icon: Film },
  { id: 'horizonVista', label: '360° Horizon Vista', hint: 'Distant mountains & forest ring', accent: '#5A8770', Icon: Mountain },
];

interface DomainCardMeta {
  id: WorldDomainId;
  label: string;
  hint: string;
  accent: string;
  Icon: React.FC<{ size?: number; className?: string }>;
}

const OPEN_WORLD_LAND_DOMAINS: DomainCardMeta[] = [
  { id: 'select', label: 'Select & Move', hint: 'Pick or drag items', accent: '#8E84B8', Icon: Crosshair },
  { id: 'mountains', label: 'Mountains', hint: 'Peaks, cliffs & rock', accent: '#CF8B57', Icon: Mountain },
  { id: 'water', label: 'Water', hint: 'Lakes, rivers & shore', accent: '#6398B5', Icon: Waves },
  { id: 'caves', label: 'Caves', hint: 'Carve grottos', accent: '#9B89B3', Icon: Mountain },
  { id: 'grass', label: 'Grass', hint: 'Meadows & turf', accent: '#5A8770', Icon: Sprout },
  { id: 'dirtRoads', label: 'Dirt & Roads', hint: 'Paths, trails & stone', accent: '#B88454', Icon: Route },
  { id: 'buildings', label: 'Buildings', hint: 'Walls, roofs & doors', accent: '#CF8B57', Icon: Box },
  { id: 'flora', label: 'Flora', hint: 'Trees, rocks, flowers & plants', accent: '#5A8770', Icon: Trees },
  { id: 'particleFx', label: 'Particle FX', hint: 'Fireflies, embers, mist & bursts', accent: '#DEC37E', Icon: Sparkles },
];

const ARENA_DOMAINS: DomainCardMeta[] = [
  { id: 'select', label: 'Select & Move', hint: 'Pick or arrange items', accent: '#8E84B8', Icon: Crosshair },
  { id: 'buildings', label: 'Buildings & Doors', hint: 'Walls, roofs & gates', accent: '#CF8B57', Icon: Box },
  { id: 'particleFx', label: 'Particle FX', hint: 'Fireflies, embers, magic & sparks', accent: '#DEC37E', Icon: Sparkles },
  { id: 'platformerKit', label: 'Interactive Modules', hint: 'Movers, traps & gates', accent: '#5A8770', Icon: Gamepad2 },
];

export interface WorldLeftCreationPanelProps {
  store: MakerStore;
  envType: EnvironmentType;
  isWorldMapScope: boolean;
  worldMapSelectMode: boolean;
  onWorldMapSelectModeChange: (selectMode: boolean) => void;
  activeTool: ViewportTool;
  setTool: (t: ViewportTool) => void;
  brushRadius: number;
  setBrushRadius: (r: number) => void;
  activeTab: LeftCreationTab;
  setActiveTab: (tab: LeftCreationTab) => void;
  propsSubTab: LeftPropsSubTab;
  setPropsSubTab: (sub: LeftPropsSubTab) => void;
  onSelectDomain: (domainId: WorldDomainId) => void;
  atmosphereSection?: AtmosphereSectionId;
  onSelectAtmosphereSection?: (sec: AtmosphereSectionId) => void;
  onOpenLandSettings: () => void;
  onCollapsePanel: () => void;
  activePlacementAssetId: string | null;
  onSelectPlacementAsset: (assetId: string) => void;
  onFocusPlacedEntity?: (entity: LevelEntity) => void;
  placePlatformerModuleId: PlatformerModuleId | null;
  onSelectPlacePlatformerModule: (spec: PlatformerModuleSpec | null) => void;
  onQuickPlacePlatformerModule: (spec: PlatformerModuleSpec) => void;
  renderSceneContents: () => React.ReactNode;
}

export const WorldLeftCreationPanel: React.FC<WorldLeftCreationPanelProps> = ({
  store,
  envType,
  isWorldMapScope,
  worldMapSelectMode,
  onWorldMapSelectModeChange,
  activeTool,
  setTool,
  brushRadius,
  setBrushRadius,
  activeTab,
  setActiveTab,
  propsSubTab,
  setPropsSubTab,
  onSelectDomain,
  atmosphereSection = 'skyTime',
  onSelectAtmosphereSection,
  onOpenLandSettings,
  onCollapsePanel,
  activePlacementAssetId,
  onSelectPlacementAsset,
  onFocusPlacedEntity,
  placePlatformerModuleId,
  onSelectPlacePlatformerModule,
  onQuickPlacePlatformerModule,
  renderSceneContents,
}) => {
  const { currentLevel } = store;
  const [newLandName, setNewLandName] = useState('');
  const [landmarkQuery, setLandmarkQuery] = useState('');
  const [platCategory, setPlatCategory] = useState<PlatformerAddonCategory | 'all'>('all');
  const [platQuery, setPlatQuery] = useState('');
  const [hoveredPlatId, setHoveredPlatId] = useState<PlatformerModuleId | null>(null);

  const wm = store.resolvedWorldMap;
  const wmRegions = wm?.regions ?? [];
  const isDriving = currentLevel?.gameplayMode === 'driving';
  const isPlatformer = envType === 'sideScroller';
  const is2DView = envType === 'openWorld' && store.worldViewMode === '2d';
  const isAtmosphereActive = store.activeWorldDomain === 'atmosphere';

  const fallbackTerrain = useMemo(() => createInitialTerrain(), []);
  const defaultWaterBodies = useMemo(() => createDefaultWaterBodies(), []);
  const terrain = currentLevel?.terrain ?? fallbackTerrain;
  const lq = landmarkQuery.trim().toLowerCase();
  const waterBodiesInLand = useMemo(
    () =>
      (terrain.waterBodies ?? defaultWaterBodies).filter(
        (wb) => !lq || wb.name.toLowerCase().includes(lq)
      ),
    [terrain.waterBodies, defaultWaterBodies, lq]
  );
  const cavesInLand = useMemo(
    () =>
      (terrain.caves ?? []).filter(
        (c, idx) => !lq || (c.name || `Cave Grotto ${idx + 1}`).toLowerCase().includes(lq)
      ),
    [terrain.caves, lq]
  );
  const roadsInLand = useMemo(
    () =>
      (terrain.roads ?? []).filter(
        (r) => !lq || r.name.toLowerCase().includes(lq)
      ),
    [terrain.roads, lq]
  );

  const inspectedPlatSpec = useMemo(() => {
    const targetId = hoveredPlatId ?? placePlatformerModuleId;
    return targetId ? PLATFORMER_MODULES.find((m) => m.id === targetId) ?? null : null;
  }, [hoveredPlatId, placePlatformerModuleId]);

  const filteredPlatModules = useMemo(() => {
    const q = platQuery.trim().toLowerCase();
    return PLATFORMER_MODULES.filter((m) => {
      if (!q && platCategory !== 'all' && m.category !== platCategory) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.shortDesc.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [platCategory, platQuery]);

  if (!currentLevel) return null;

  // --- MODE 1: WORLD MAP SCOPE (Strictly World Geography & Lands) ---
  if (isWorldMapScope) {
    const paintTools: {
      id: WorldMapBrushMode | 'select';
      label: string;
      swatch: string;
      DrawnIcon: React.FC<DrawnIconProps>;
    }[] = [
      { id: 'terrain', label: 'Paint Land', swatch: WORLD_TERRAIN_YELLOW, DrawnIcon: DrawnPaintLandIcon },
      { id: 'eraseTerrain', label: 'Carve Ocean', swatch: '#6398B5', DrawnIcon: DrawnOceanEraseIcon },
      { id: 'select', label: 'Pick Land', swatch: '#DEC37E', DrawnIcon: DrawnPickHandIcon },
      { id: 'clearLand', label: 'Clear Color', swatch: '#94A3B8', DrawnIcon: DrawnClearTintIcon },
    ];

    const handleCreateLand = () => {
      const created = store.addWorldLandRegion(newLandName.trim() || undefined);
      setNewLandName('');
      if (created) {
        onWorldMapSelectModeChange(false);
        setTool('terrain');
      }
    };

    const brushPresets = [
      { label: 'Small', value: 16, dotPx: 8 },
      { label: 'Medium', value: 42, dotPx: 14 },
      { label: 'Big', value: 84, dotPx: 20 },
    ];

    return (
      <aside
        onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, 'World Map')}
        onFocusCapture={(e) => publishGuidanceFromControlEvent(e, 'World Map')}
        className={`w-full lg:w-[236px] xl:w-[248px] shrink-0 lg:my-3 lg:ml-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-none lg:rounded-2xl flex flex-col min-h-0 overflow-hidden ${EMBOSSED_PANEL_CLASS}`}
      >
        {/* Header */}
        <div className="shrink-0 px-3.5 py-3 border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-2 bg-[#E7ECE5] dark:bg-[#111412]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#DEC37E] border-2 border-[#9B854B]/75 dark:border-[#2C332D] text-[#1B1D19] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
              <DrawnWorldIcon size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-display font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                World Map
              </div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C] truncate">
                2 easy steps to build
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCollapsePanel}
            title="Hide left panel"
            aria-label="Hide left panel"
            className={`p-2 rounded-xl ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <PanelLeftClose size={14} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-4">
          {/* STEP 1: DRAW LAND & OCEAN */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 px-1">
              <span className="px-2 py-0.5 rounded-lg bg-[#DEC37E] border border-[#9B854B]/75 dark:border-[#2C332D] text-[#1B1D19] text-[11px] font-black uppercase tracking-wider shrink-0">
                1
              </span>
              <h3 className="text-sm font-display font-extrabold text-slate-900 dark:text-[#ECEFEA]">
                Draw Your World
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {paintTools.map((item) => {
                const isSelectActive =
                  item.id === 'select' && (worldMapSelectMode || (!is2DView && activeTool !== 'terrain'));
                const isBrushActive =
                  item.id !== 'select' &&
                  !worldMapSelectMode &&
                  (is2DView || activeTool === 'terrain') &&
                  store.worldMapBrushMode === item.id;
                const active = isSelectActive || isBrushActive;
                const DrawnIcon = item.DrawnIcon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'select') {
                        onWorldMapSelectModeChange(true);
                        setTool('move');
                        publishGuidanceHint({
                          badge: 'World Map',
                          title: 'Pick Land Tool',
                          detail:
                            'Click any Land on the map to select it, or double-click a Land to jump inside and build.',
                        });
                      } else {
                        onWorldMapSelectModeChange(false);
                        store.setWorldMapBrushMode(item.id);
                        setTool('terrain');
                        const hintMap: Record<WorldMapBrushMode, { title: string; detail: string }> = {
                          terrain: {
                            title: 'Paint Land Brush',
                            detail:
                              'Click and drag across the blue ocean to draw golden islands and continents.',
                          },
                          eraseTerrain: {
                            title: 'Carve Ocean Brush',
                            detail:
                              'Drag over land or edges to carve bays, rivers, and coastlines back into ocean.',
                          },
                          clearLand: {
                            title: 'Clear Land Color',
                            detail:
                              'Brush over a colored Land to turn it back into plain golden terrain.',
                          },
                          paintLand: {
                            title: 'Color Land Brush',
                            detail:
                              'Brush across golden land to paint territory for your chosen Land.',
                          },
                        };
                        publishGuidanceHint({ badge: 'World Map', ...hintMap[item.id] });
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl text-center ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <DrawnIcon
                      size={28}
                      className={active ? 'text-[#1B1D19]' : 'text-slate-700 dark:text-[#E5E8E4]'}
                    />
                    <span
                      className={`text-xs leading-tight ${
                        active ? 'uppercase font-black tracking-wide' : 'font-extrabold'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Brush Size (Visual Circles + Slider) */}
          <div className="p-2.5 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-slate-800 dark:text-[#ECEFEA]">Brush Size</span>
              <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                {brushRadius}m
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {brushPresets.map((bp) => {
                const isNear = Math.abs(brushRadius - bp.value) <= 8;
                return (
                  <button
                    key={bp.label}
                    type="button"
                    onClick={() => setBrushRadius(bp.value)}
                    className={`py-2 px-2 rounded-xl flex flex-col items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                      isNear ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: bp.dotPx, height: bp.dotPx }}
                    />
                    <span
                      className={`text-[10px] leading-none ${
                        isNear ? 'uppercase font-black tracking-wide' : 'font-extrabold'
                      }`}
                    >
                      {bp.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min={6}
              max={120}
              step={2}
              value={brushRadius}
              data-hint-badge="World Map"
              data-hint-title="World Brush Size"
              data-hint-detail="Slide right for giant continents or left for tiny islands and bridges."
              onChange={(e) => setBrushRadius(Number(e.target.value))}
              className="w-full accent-[#DEC37E]"
            />

            <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer pt-2 border-t border-[#BAC4BB] dark:border-[#2C352F]">
              <span className="text-slate-800 dark:text-[#CFD6D0]">Auto-create Land</span>
              <input
                type="checkbox"
                checked={store.worldMapAutoLand}
                data-hint-badge="World Map"
                data-hint-title="Auto-Create Land"
                data-hint-detail="When ON, painting a Land color over ocean automatically grows new golden land underneath."
                onChange={(e) => store.setWorldMapAutoLand(e.target.checked)}
                className="accent-[#5A8770] w-4 h-4"
              />
            </label>
          </div>

          {/* STEP 2: YOUR LANDS */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-lg bg-[#5A8770] border border-[#3F6351] dark:border-[#2D473A] text-[#F4F7F4] text-[11px] font-black uppercase tracking-wider shrink-0">
                  2
                </span>
                <h3 className="text-sm font-display font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                  Color Your Lands
                </h3>
              </div>
              <span className="text-xs font-extrabold text-[#3E6450] dark:text-[#7FA992] tabular-nums shrink-0">
                {wmRegions.length}
              </span>
            </div>

            {wmRegions.length === 0 ? (
              <div className="p-3 rounded-2xl border-2 border-dashed border-[#BAC4BB] dark:border-[#2C352F] bg-[#5A8770]/10 text-xs font-semibold text-slate-700 dark:text-[#C5CEC7] leading-relaxed">
                Draw golden land on the map first, then add your first Land below!
              </div>
            ) : (
              <div className="space-y-2.5">
                {wmRegions.map((reg) => {
                  const paintingThisLand =
                    !worldMapSelectMode &&
                    (is2DView || activeTool === 'terrain') &&
                    store.worldMapBrushMode === 'paintLand' &&
                    store.selectedWorldLandCode === reg.code;
                  return (
                    <div
                      key={reg.id}
                      className={`flex items-center gap-2 p-2 rounded-2xl border-2 transition-all ${
                        paintingThisLand
                          ? 'bg-[#DEC37E]/16 border-[#DEC37E] shadow-[0_3px_0_rgba(0,0,0,0.35)]'
                          : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onWorldMapSelectModeChange(false);
                          store.setSelectedWorldLandCode(reg.code);
                          store.setWorldMapBrushMode('paintLand');
                          setTool('terrain');
                          publishGuidanceHint({
                            badge: 'Step 2 · Color Land',
                            title: `Painting ${reg.name}`,
                            detail: `Brush across golden land to claim territory for ${reg.name}, or click Open to build inside it!`,
                          });
                        }}
                        title={`Brush ${reg.name}'s color on the map`}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left"
                      >
                        <span className="w-8 h-8 rounded-xl bg-[#F3F5F2] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0">
                          <DrawnFlagLandIcon size={20} accent={reg.colorHex} />
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                          {reg.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          publishGuidanceHint(null);
                          store.enterWorldEditorScope(reg.levelId);
                        }}
                        title={`Go inside ${reg.name} to sculpt hills & add characters`}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] shrink-0 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                      >
                        <span>Open</span>
                        <ArrowRight size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newLandName}
                onChange={(e) => setNewLandName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateLand();
                }}
                placeholder={`Land ${wmRegions.length + 1} name…`}
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold focus:outline-none focus:border-[#DEC37E]"
              />
              <button
                type="button"
                onClick={handleCreateLand}
                className={`px-3 py-2 rounded-xl text-xs inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Plus size={13} strokeWidth={2.8} />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // --- MODE 2: LAND / LEVEL SCOPE ---
  const primaryTabLabel = isPlatformer
    ? 'Platformer Kit'
    : isDriving
    ? 'Garage & Track'
    : envType === 'openWorld'
    ? 'Land Elements'
    : 'Level Kit';

  const spawnDriveProp = (preset: PropPresetId, name: string) => {
    const spawn = currentLevel.startPoint ?? { x: 0.5, y: 0.5 };
    const count = currentLevel.entities.filter((e) => e.propPreset === preset).length;
    const step = 0.04 * (count + 1);
    const pos = {
      x: Math.max(0.1, Math.min(0.9, spawn.x + (count % 2 === 0 ? step : -step))),
      y: Math.max(0.1, Math.min(0.9, spawn.y + step)),
    };
    const created = store.addEntity('prop', name, pos);
    if (created) {
      store.updateEntity(created.id, `spawn ${name}`, (ent) => ({
        ...ent,
        propPreset: preset,
      }));
    }
  };

  const isOrganicPlatformer = envType === 'sideScroller' && currentLevel?.sideScrollerConfig?.platformerStyle === 'organic';
  const landDomainsList =
    envType === 'openWorld' || isOrganicPlatformer
      ? is2DView
        ? OPEN_WORLD_LAND_DOMAINS.filter((d) => d.id !== 'buildings')
        : [...OPEN_WORLD_LAND_DOMAINS, { id: 'platformerKit' as const, label: 'Platformer Kit', hint: 'Movers, vines, traps & pads', accent: '#5A8770', Icon: Gamepad2 }]
      : ARENA_DOMAINS;

  return (
    <aside
      onPointerDownCapture={(e) =>
        publishGuidanceFromControlEvent(
          e,
          isAtmosphereActive
            ? 'Atmosphere'
            : activeTab === 'landmarks'
            ? 'Landmarks'
            : activeTab === 'props'
            ? 'Props & Cast'
            : primaryTabLabel
        )
      }
      onFocusCapture={(e) =>
        publishGuidanceFromControlEvent(
          e,
          isAtmosphereActive
            ? 'Atmosphere'
            : activeTab === 'landmarks'
            ? 'Landmarks'
            : activeTab === 'props'
            ? 'Props & Cast'
            : primaryTabLabel
        )
      }
      className={`w-full lg:w-[272px] xl:w-[288px] shrink-0 lg:my-3 lg:ml-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-none lg:rounded-2xl flex flex-col min-h-0 overflow-hidden ${EMBOSSED_PANEL_CLASS}`}
    >
      {/* Top Primary Mode Switcher: Land Elements | Props & Cast | Landmarks */}
      <div className="shrink-0 p-2 border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center gap-1.5 bg-[#E7ECE5] dark:bg-[#111412]">
        <div className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#DCE3DA] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('build');
              publishGuidanceHint(null);
              if (store.activeWorldDomain === 'atmosphere') {
                onSelectDomain('select');
              }
            }}
            className={`py-1.5 px-1.5 rounded-lg text-[10.5px] transition-colors whitespace-nowrap truncate ${
              !isAtmosphereActive && activeTab === 'build'
                ? 'bg-[#DEC37E] text-[#1B1D19] uppercase font-black tracking-wide shadow-xs'
                : 'font-extrabold text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
            }`}
            title={primaryTabLabel}
          >
            {primaryTabLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('props');
              publishGuidanceHint(null);
              if (store.activeWorldDomain === 'atmosphere') {
                onSelectDomain('select');
              }
            }}
            className={`py-1.5 px-1.5 rounded-lg text-[10.5px] transition-colors whitespace-nowrap truncate ${
              !isAtmosphereActive && activeTab === 'props'
                ? 'bg-[#DEC37E] text-[#1B1D19] uppercase font-black tracking-wide shadow-xs'
                : 'font-extrabold text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Props &amp; Cast
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('landmarks');
              publishGuidanceHint({
                badge: 'Landmarks',
                title: 'Geographical Landmarks',
                detail: 'Click any water body, cave, or trail below to jump straight to it on the map.',
              });
              if (store.activeWorldDomain === 'atmosphere') {
                onSelectDomain('select');
              }
            }}
            className={`py-1.5 px-1.5 rounded-lg text-[10.5px] transition-colors whitespace-nowrap truncate ${
              !isAtmosphereActive && activeTab === 'landmarks'
                ? 'bg-[#DEC37E] text-[#1B1D19] uppercase font-black tracking-wide shadow-xs'
                : 'font-extrabold text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Geographical Landmarks (Water, Caves & Trails)"
          >
            Landmarks
          </button>
        </div>
        <button
          type="button"
          onClick={onCollapsePanel}
          title="Hide left panel to expand viewport"
          aria-label="Hide left panel"
          className={`p-1.5 rounded-xl shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
        >
          <PanelLeftClose size={14} />
        </button>
      </div>

      {/* Tab 1: Land Elements / Build Palette, or Atmosphere View when Atmosphere button is active */}
      {!isAtmosphereActive && activeTab === 'build' ? (
        isPlatformer ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Search & Category Filter */}
            <div className="shrink-0 p-2.5 border-b border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
              <div className="relative">
                <Search
                  size={12}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#9AA39C] pointer-events-none"
                />
                <input
                  type="text"
                  value={platQuery}
                  onChange={(e) => setPlatQuery(e.target.value)}
                  placeholder="Find platforms, vines, traps…"
                  className="w-full pl-7 pr-2.5 py-1.5 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-semibold text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-500 dark:placeholder:text-[#7D867F] focus:outline-none focus:border-[#DEC37E]"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setPlatCategory('all')}
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                    platCategory === 'all' && !platQuery.trim()
                      ? 'bg-[#DEC37E] border-[#9B854B]/75 dark:border-[#2C332D] text-[#1B1D19]'
                      : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#CFD6D0] hover:bg-[#ECEFE9] dark:hover:bg-[#252D28]'
                  }`}
                >
                  All
                </button>
                {PLATFORMER_CATEGORY_META.map((cat) => {
                  const active = platCategory === cat.id && !platQuery.trim();
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPlatCategory(cat.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                        active
                          ? 'text-white border-[#2C352F]'
                          : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#CFD6D0] hover:bg-[#ECEFE9] dark:hover:bg-[#252D28]'
                      }`}
                      style={active ? { backgroundColor: cat.accent } : undefined}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Platformer Modules 2-per-row Animated Square Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2.5">
              {filteredPlatModules.length === 0 ? (
                <div className="p-4 rounded-2xl border-2 border-dashed border-[#BAC4BB] dark:border-[#2C352F] bg-[#E7ECE5] dark:bg-[#161A17] text-center text-xs text-slate-600 dark:text-[#9AA39C]">
                  No mechanics match “{platQuery}”.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredPlatModules.map((spec) => {
                    const armed = placePlatformerModuleId === spec.id;
                    return (
                      <div
                        key={spec.id}
                        draggable
                        onMouseEnter={() => setHoveredPlatId(spec.id)}
                        onMouseLeave={() =>
                          setHoveredPlatId((prev) => (prev === spec.id ? null : prev))
                        }
                        onDragStart={(e) => {
                          e.dataTransfer.setData(PLATFORMER_MODULE_DRAG_MIME, spec.id);
                          e.dataTransfer.setData('text/plain', spec.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className={`relative group rounded-2xl border transition-all cursor-grab active:cursor-grabbing ${
                          armed
                            ? 'bg-[#5A8770]/18 border-[#5A8770] ring-2 ring-[#5A8770]/30 text-slate-950 dark:text-[#ECEFEA]'
                            : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] hover:bg-[#ECEFE9] dark:hover:bg-[#252D28] text-slate-800 dark:text-[#ECEFEA]'
                        }`}
                        title={`${spec.label}: ${spec.shortDesc}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextArmed = armed ? null : spec;
                            onSelectPlacePlatformerModule(nextArmed);
                            if (nextArmed) {
                              publishGuidanceHint({
                                badge: 'Platformer Kit',
                                title: nextArmed.label,
                                detail: `${nextArmed.shortDesc} — Click anywhere in your course to drop it, or drag straight from the tile.`,
                              });
                            } else {
                              publishGuidanceHint(null);
                            }
                          }}
                          onFocus={() => setHoveredPlatId(spec.id)}
                          onBlur={() =>
                            setHoveredPlatId((prev) => (prev === spec.id ? null : prev))
                          }
                          className="w-full p-2 flex flex-col items-center text-center focus:outline-none"
                        >
                          <div className="w-full h-[54px] rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center overflow-hidden text-slate-700 dark:text-[#CFD6D0] group-hover:scale-[1.03] transition-transform">
                            <PlatformerModuleAnim
                              moduleId={spec.id}
                              accent={spec.accent}
                              className="w-[84px] h-[46px]"
                            />
                          </div>
                          <span className="mt-1.5 text-[11px] font-extrabold leading-tight line-clamp-2 min-h-[26px] flex items-center justify-center">
                            {spec.label}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickPlacePlatformerModule(spec);
                          }}
                          title={`Drop ${spec.label} into course`}
                          aria-label={`Quick place ${spec.label}`}
                          className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                            armed
                              ? 'opacity-100 bg-[#5A8770] border-[#3F6351] text-white shadow-xs'
                              : 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[#F3F5F2] dark:bg-[#232925] border-[#BAC4BB] dark:border-[#2C352F] text-[#5A8770] hover:bg-[#5A8770] hover:text-white shadow-xs'
                          }`}
                        >
                          <Plus size={12} strokeWidth={2.6} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {isOrganicPlatformer && (
              <div className="space-y-1.5 p-3 border-t border-[#BAC4BB] dark:border-[#2C352F] shrink-0 bg-[#E7ECE5] dark:bg-[#161A17]">
                <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C]">
                  Terrain &amp; Scenery Brushes
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OPEN_WORLD_LAND_DOMAINS.map((d) => {
                    const Icon = d.Icon;
                    const active = store.activeWorldDomain === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onSelectDomain(d.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] ${EMBOSSED_TAB_BASE} ${
                          active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                        }`}
                      >
                        <Icon size={13} />
                        <span className="truncate">{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Hovered / Armed Detail Bar */}
            <div className="shrink-0 px-2.5 py-2 border-t border-[#BAC4BB] dark:border-[#2C352F] bg-[#E7ECE5] dark:bg-[#111412] min-h-[54px] flex items-center gap-2.5">
              {inspectedPlatSpec ? (
                <>
                  <div className="w-14 h-9 rounded-lg bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0 text-slate-700 dark:text-[#CFD6D0]">
                    <PlatformerModuleAnim
                      moduleId={inspectedPlatSpec.id}
                      accent={inspectedPlatSpec.accent}
                      className="w-12 h-7"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                      {inspectedPlatSpec.label}
                    </div>
                    <div className="text-[10px] leading-snug text-slate-600 dark:text-[#9AA39C] line-clamp-2">
                      {inspectedPlatSpec.shortDesc}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-[11px] leading-snug text-slate-600 dark:text-[#9AA39C]">
                  Hover any tile to preview how it works · Click or drag into your level, or press + to drop.
                </div>
              )}
            </div>

            {/* Footer Shortcuts */}
            <div className="shrink-0 p-2.5 border-t border-[#BAC4BB] dark:border-[#2C352F] grid grid-cols-2 gap-1.5 bg-[#E7ECE5] dark:bg-[#111412]">
              <button
                type="button"
                onClick={() => onSelectDomain('platformerKit')}
                className={`px-2.5 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 normal-case ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Gamepad2 size={12} />
                <span>Jump &amp; Feel</span>
              </button>
              <button
                type="button"
                onClick={onOpenLandSettings}
                className={`px-2.5 py-2 rounded-xl text-xs inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <SlidersHorizontal size={12} />
                <span>Stage Style</span>
              </button>
            </div>
          </div>
        ) : isDriving ? (
          <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-[#ECEFEA]">
                <Car size={15} className="text-[#6398B5]" />
                <span>Vehicle &amp; Handling</span>
              </div>
              <select
                value={currentLevel.drivingConfig?.carId ?? 'trailBuggy'}
                onChange={(e) =>
                  store.updateLevel('change car preset', (lvl) => ({
                    ...lvl,
                    drivingConfig: {
                      carId: e.target.value as CarPresetId,
                      physicsId: lvl.drivingConfig?.physicsId ?? 'arcadeDrift',
                      driverId: lvl.drivingConfig?.driverId ?? 'stunt',
                      cameraView: lvl.drivingConfig?.cameraView ?? 'closeChase',
                      customVehicle: lvl.drivingConfig?.customVehicle,
                    },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-900 dark:text-[#ECEFEA]"
              >
                {CAR_PRESETS.map((c) => (
                  <option key={c.id} value={c.id} className="bg-white dark:bg-[#161A17]">
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={currentLevel.drivingConfig?.physicsId ?? 'arcadeDrift'}
                onChange={(e) =>
                  store.updateLevel('change driving physics', (lvl) => ({
                    ...lvl,
                    drivingConfig: {
                      carId: lvl.drivingConfig?.carId ?? 'trailBuggy',
                      physicsId: e.target.value as DrivingPhysicsId,
                      driverId: lvl.drivingConfig?.driverId ?? 'stunt',
                      cameraView: lvl.drivingConfig?.cameraView ?? 'closeChase',
                      customVehicle: lvl.drivingConfig?.customVehicle,
                    },
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-900 dark:text-[#ECEFEA]"
              >
                {DRIVING_PHYSICS_PRESETS.map((p) => (
                  <option key={p.id} value={p.id} className="bg-white dark:bg-[#161A17]">
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenLandSettings}
                className={`w-full px-3 py-2 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <SlidersHorizontal size={13} />
                <span>Wheels, Wings &amp; Colors</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C]">
                Quick Track Props
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {[
                  { preset: 'boostPad' as PropPresetId, label: 'Add Boost Pad', color: '#6398B5' },
                  { preset: 'ramp' as PropPresetId, label: 'Add Stunt Ramp', color: '#CF8B57' },
                  { preset: 'roadBarrier' as PropPresetId, label: 'Add Hazard Barrier', color: '#D47B7F' },
                  { preset: 'checkpointArch' as PropPresetId, label: 'Add Rally Arch', color: '#5A8770' },
                  { preset: 'flightCube' as PropPresetId, label: 'Add Flight Cube', color: '#DEC37E' },
                ].map((item) => (
                  <button
                    key={item.preset}
                    type="button"
                    onClick={() => spawnDriveProp(item.preset, item.label.replace('Add ', ''))}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <span>{item.label}</span>
                    <Plus size={13} style={{ color: item.color }} />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#BAC4BB] dark:border-[#2C352F]">
              <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C]">
                Terrain &amp; Scenery
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {OPEN_WORLD_LAND_DOMAINS.map((d) => {
                  const Icon = d.Icon;
                  const active = store.activeWorldDomain === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onSelectDomain(d.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] ${EMBOSSED_TAB_BASE} ${
                        active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                      }`}
                    >
                      <Icon size={13} />
                      <span className="truncate">{d.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Standard Open World / Floating Island / Dungeon / Castle / Sci-Fi Left Elements Palette */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-[#8E96AB] px-0.5 pb-0.5">
                {envType === 'openWorld'
                  ? `Form ${currentLevel.name}`
                  : 'Structure & Mechanics'}
              </div>

              {landDomainsList.map((d) => {
                const Icon = d.Icon;
                const active = store.activeWorldDomain === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDomain(d.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-xl border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                      style={
                        active
                          ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                          : { backgroundColor: `${d.accent}22`, color: d.accent }
                      }
                    >
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs leading-tight">{d.label}</div>
                      <div
                        className={`text-[11px] font-semibold truncate ${
                          active ? 'text-[#1B1D19]/80 normal-case tracking-normal' : 'text-slate-600 dark:text-[#9AA39C]'
                        }`}
                      >
                        {d.hint}
                      </div>
                    </div>
                  </button>
                );
              })}

              {!isOrganicPlatformer && envType === 'openWorld' && (
                <button
                  type="button"
                  onClick={() => onSelectDomain('platformerKit')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left ${EMBOSSED_TAB_BASE} ${
                    store.activeWorldDomain === 'platformerKit' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-xl border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                    style={
                      store.activeWorldDomain === 'platformerKit'
                        ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                        : { backgroundColor: '#5A877022', color: '#7FA992' }
                    }
                  >
                    <Gamepad2 size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs leading-tight">Platformer Kit</div>
                    <div
                      className={`text-[11px] font-semibold truncate ${
                        store.activeWorldDomain === 'platformerKit'
                          ? 'text-[#1B1D19]/80 normal-case tracking-normal'
                          : 'text-slate-600 dark:text-[#9AA39C]'
                      }`}
                    >
                      Movers, vines, traps &amp; pads
                    </div>
                  </div>
                </button>
              )}
            </div>

            {/* Clean Footer Actions */}
            <div className="shrink-0 p-2.5 border-t border-[#BAC4BB] dark:border-[#2C352F] grid grid-cols-2 gap-2 bg-[#E7ECE5] dark:bg-[#111412]">
              <button
                type="button"
                onClick={() => store.setShowingFxLibrary(!store.showingFxLibrary)}
                className={`px-2.5 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  store.showingFxLibrary ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <Sparkles size={12} />
                <span>FX Library</span>
              </button>
              <button
                type="button"
                onClick={onOpenLandSettings}
                className={`px-2.5 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <SlidersHorizontal size={12} />
                <span>Land Rules</span>
              </button>
            </div>
          </div>
        )
      ) : isAtmosphereActive ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-3 py-2 border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-2 bg-[#E7ECE5] dark:bg-[#111412]">
            <div className="flex items-center gap-2 min-w-0">
              <CloudSun size={14} className="text-[#78AFC9] shrink-0" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                Atmosphere &amp; Weather
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectDomain('select')}
              className={`px-2 py-0.5 rounded-lg text-[10px] ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              Done
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2.5 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C] px-0.5 pb-0.5">
              Select an attribute to tune on the right
            </div>
            {ATMOSPHERE_ATTRIBUTES.map((attr) => {
              const Icon = attr.Icon;
              const active = atmosphereSection === attr.id && store.activeWorldDomain === 'atmosphere';
              return (
                <button
                  key={attr.id}
                  type="button"
                  onClick={() => {
                    onSelectAtmosphereSection?.(attr.id);
                    onSelectDomain('atmosphere');
                    publishGuidanceHint({
                      badge: 'Atmosphere',
                      title: attr.label,
                      detail: `${attr.hint} — adjust the live sliders and presets in the right panel.`,
                    });
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                    style={
                      active
                        ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                        : { backgroundColor: `${attr.accent}22`, color: attr.accent }
                    }
                  >
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold leading-tight">{attr.label}</div>
                    <div
                      className={`text-[10.5px] truncate ${
                        active ? 'text-[#1B1D19]/80 normal-case tracking-normal' : 'text-slate-600 dark:text-[#9AA39C]'
                      }`}
                    >
                      {attr.hint}
                    </div>
                  </div>
                </button>
              );
            })}

            {currentLevel && !store.isPlaying && (
              <div className="pt-1.5">
                <AtmospherePreviewViewport
                  level={currentLevel}
                  postProcessing={store.currentProject?.postProcessing}
                  activeSection={atmosphereSection}
                />
              </div>
            )}
          </div>

          <div className="shrink-0 p-2.5 border-t border-[#BAC4BB] dark:border-[#2C352F] grid grid-cols-2 gap-1.5 bg-[#E7ECE5] dark:bg-[#111412]">
            <button
              type="button"
              onClick={() => store.setShowingSkybox(true)}
              className={`px-2.5 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <Sun size={12} className="text-[#78AFC9]" />
              <span>Skybox Modal</span>
            </button>
            <button
              type="button"
              onClick={() => store.setShowingPostFx(true)}
              className={`px-2.5 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <Film size={12} className="text-[#DEC37E]" />
              <span>Post FX</span>
            </button>
          </div>
        </div>
      ) : activeTab === 'landmarks' ? (
        /* TAB 3: GEOGRAPHICAL LANDMARKS (Water Bodies, Caves, Trails & Roads) */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 p-2.5 border-b border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#9AA39C] pointer-events-none"
              />
              <input
                type="text"
                value={landmarkQuery}
                onChange={(e) => setLandmarkQuery(e.target.value)}
                placeholder="Search lakes, rivers, caves, trails…"
                className="w-full pl-7 pr-2.5 py-1.5 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-semibold text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-500 dark:placeholder:text-[#7D867F] focus:outline-none focus:border-[#DEC37E]"
              />
            </div>

            {envType === 'openWorld' && (
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => onSelectDomain('water')}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                    store.activeWorldDomain === 'water'
                      ? 'bg-[#6398B5] border-[#4A758D] text-white'
                      : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#4C7A94] dark:text-[#78AFC9]'
                  }`}
                >
                  <Waves size={11} />
                  <span>+ Water</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDomain('caves')}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                    store.activeWorldDomain === 'caves'
                      ? 'bg-[#DEC37E] border-[#9B854B]/75 dark:border-[#2C332D] text-[#1B1D19]'
                      : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#856A28] dark:text-[#DEC37E]'
                  }`}
                >
                  <Mountain size={11} />
                  <span>+ Cave</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDomain('dirtRoads')}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                    store.activeWorldDomain === 'dirtRoads'
                      ? 'bg-[#B88454] border-[#8A613B] text-white'
                      : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#8A613B] dark:text-[#CF8B57]'
                  }`}
                >
                  <Route size={11} />
                  <span>+ Trail</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2.5 space-y-3.5">
            {envType !== 'openWorld' ? (
              <div className="p-4 rounded-2xl border-2 border-dashed border-[#BAC4BB] dark:border-[#2C352F] bg-[#E7ECE5] dark:bg-[#161A17] text-center space-y-1.5">
                <Mountain size={18} className="mx-auto text-slate-500 dark:text-[#9AA39C]" />
                <div className="text-xs font-extrabold text-slate-900 dark:text-[#ECEFEA]">
                  Open World Landmarks
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#9AA39C] leading-snug">
                  Geographical landmarks (lakes, rivers, caves, and trails) are available in Open World lands.
                </p>
              </div>
            ) : (
              <>
                {/* Water Bodies */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA39C] px-1">
                    <span>Water Bodies</span>
                    <span className="tabular-nums">{waterBodiesInLand.length}</span>
                  </div>
                  {waterBodiesInLand.length === 0 ? (
                    <div className="px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                      No water bodies yet. Use + Water above to paint lakes or rivers.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {waterBodiesInLand.map((wb) => {
                        const active =
                          store.selectedWaterBodyId === wb.id && store.activeWorldDomain === 'water';
                        return (
                          <button
                            key={wb.id}
                            type="button"
                            onClick={() => {
                              store.setSelectedEntityID(null);
                              store.setSelectedWaterBodyId(wb.id);
                              onSelectDomain('water');
                              store.focusCameraOnWorldPoint({
                                id: wb.id,
                                x: wb.center[0],
                                y: 0,
                                z: wb.center[1],
                                distance: 26,
                              });
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#6398B5]/15 border-[#6398B5] text-[#4A758D] dark:text-[#78AFC9]'
                                : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] hover:border-[#6398B5]/60'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                              style={{ backgroundColor: wb.waterColor }}
                            />
                            <span className="truncate flex-1">{wb.name}</span>
                            <span className="text-[10px] uppercase opacity-70">{wb.kind}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Caves */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA39C] px-1">
                    <span>Caves &amp; Grottos</span>
                    <span className="tabular-nums">{cavesInLand.length}</span>
                  </div>
                  {cavesInLand.length === 0 ? (
                    <div className="px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                      No caves carved yet. Use + Cave above to carve walk-in grottos.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {cavesInLand.map((c, idx) => {
                        const active =
                          store.selectedCaveId === c.id && store.activeWorldDomain === 'caves';
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              store.setSelectedEntityID(null);
                              store.setSelectedCaveId(c.id);
                              onSelectDomain('caves');
                              store.focusCameraOnWorldPoint({
                                id: c.id,
                                x: c.x,
                                y: sampleTerrainHeight(terrain, c.x, c.z) + 1.5,
                                z: c.z,
                                distance: 20,
                              });
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#DEC37E] border-[#9B854B]/75 dark:border-[#2C332D] text-[#1B1D19]'
                                : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] hover:border-[#DEC37E]'
                            }`}
                          >
                            <Mountain size={14} className={active ? 'text-[#1B1D19] shrink-0' : 'text-[#DEC37E] shrink-0'} />
                            <span className="truncate flex-1">{c.name || `Cave Grotto ${idx + 1}`}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Trails & Roads */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA39C] px-1">
                    <span>Trails &amp; Roads</span>
                    <span className="tabular-nums">{roadsInLand.length}</span>
                  </div>
                  {roadsInLand.length === 0 ? (
                    <div className="px-2.5 py-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                      No trails painted yet. Use + Trail above to draw roads or paths.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {roadsInLand.map((r) => {
                        const active =
                          store.selectedRoadId === r.id && store.activeWorldDomain === 'dirtRoads';
                        const midPt = r.points[Math.floor(r.points.length / 2)] ?? [0, 0];
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              store.setSelectedEntityID(null);
                              store.setSelectedRoadId(r.id);
                              onSelectDomain('dirtRoads');
                              store.focusCameraOnWorldPoint({
                                id: r.id,
                                x: midPt[0],
                                y: sampleTerrainHeight(terrain, midPt[0], midPt[1]) + 1.5,
                                z: midPt[1],
                                distance: 26,
                              });
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#CF8B57]/20 border-[#CF8B57] text-[#8A5A32] dark:text-[#CF8B57]'
                                : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] hover:border-[#CF8B57]/60'
                            }`}
                          >
                            <Route size={14} className="text-[#CF8B57] shrink-0" />
                            <span className="truncate flex-1">{r.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: PROPS & CAST (Asset Library + In Scene Contents) */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-2.5 pt-2 pb-1.5 border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPropsSubTab('assets');
                publishGuidanceHint({
                  badge: 'Props & Cast',
                  title: 'Asset Vault',
                  detail: 'Drag any character, prop, or building straight onto the 3D or 2D map, or click placed characters to magnify.',
                });
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] normal-case ${EMBOSSED_TAB_BASE} ${
                propsSubTab === 'assets' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              Asset Vault ({store.customAssets.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setPropsSubTab('scene');
                publishGuidanceHint({
                  badge: 'Props & Cast',
                  title: 'In This Land',
                  detail: 'Click any placed hero, NPC, prop, or building below to magnify the map right to it.',
                });
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] normal-case ${EMBOSSED_TAB_BASE} ${
                propsSubTab === 'scene' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              In This Land
            </button>
          </div>

          {propsSubTab === 'assets' ? (
            <LeftAssetsPanel
              store={store}
              embedded
              activePlacementAssetId={activePlacementAssetId}
              onSelectPlacementAsset={(asset) => {
                onSelectPlacementAsset(asset.id);
                publishGuidanceHint({
                  badge: 'Props & Cast',
                  title: `Placing ${asset.name}`,
                  detail: 'Drag onto the 3D or 2D map and drop anywhere, or click directly on the ground to place a copy.',
                });
              }}
              onFocusPlacedEntity={onFocusPlacedEntity}
              onEditAssetInObjectMaker={(assetId) => store.openObjectMaker(assetId)}
              onEditAssetInPlantMaker={(assetId) => store.openPlantMaker(assetId)}
              onEditAssetInCharacterMaker={(assetId) => store.openCharacterMaker(assetId)}
              onEditAssetInTreeMaker={(assetId) => store.openTreeMaker(assetId)}
              onCreateNewObject={() => store.openObjectMaker()}
              onCreateNewPlant={() => store.openPlantMaker()}
              onCreateNewCharacter={() => store.openCharacterMaker()}
              onCreateNewTree={() => store.openTreeMaker()}
              onCreateNewBuilding={() => onSelectDomain('buildings')}
              onSwitchToLevelPanel={() => setPropsSubTab('scene')}
              onCollapseLeftPanel={onCollapsePanel}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-3.5">
              {renderSceneContents()}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

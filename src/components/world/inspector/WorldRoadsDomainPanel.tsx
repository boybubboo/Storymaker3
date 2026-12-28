import React from 'react';
import { Eraser, Lock, Paintbrush, Plus, RotateCcw, Route, Trash2, Unlock } from 'lucide-react';
import type {
  DirtAndRoadConfig,
  DirtNoiseKind,
  RoadBorderScatterKind,
  RoadObjectPlacement,
  RoadSpline,
  RoadSurfaceTextureStyle,
  RoadsideSceneryKind,
  RoadsideScenerySlot,
} from '../../../types/maker';
import {
  applyRoadSplineToTerrain,
  clearAllPaintedRoads,
  createDefaultDirtAndRoadConfig,
  createInitialTerrain,
  rebuildPaintedRoadsOnTerrain,
  resolveRoadsideScenery,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import { RoadCrossSectionPreview } from '../RoadCrossSectionPreview';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldRoadsDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  bridgePickActive = false,
  setBridgePickActive,
  bridgePickKind = 'ropeSlatBridge',
  setBridgePickKind,
  bridgeAnchorStart = null,
  setBridgeAnchorStart,
  setBrushRadius,
  terrain,
  asideScrollClass,
  controlHintBadge,
}) => {
  const dc: DirtAndRoadConfig = terrain.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
  const roads = terrain.roads ?? [];
  const selectedRoad = roads.find((r) => r.id === store.selectedRoadId) ?? roads[0] ?? null;
  const paintedStrokeCount = terrain.paintedRoadStrokes?.length ?? 0;

  const ROAD_REBUILD_KEYS: ReadonlyArray<keyof DirtAndRoadConfig> = [
    'defaultRoadWidth',
    'defaultRoadRecess',
    'defaultRoadBankAngle',
    'roadRutDepth',
    'roadCenterCrown',
    'edgeRoughness',
    'lockRoadDepth',
    'roadsideScenery',
  ];

  const patchDirt = (label: string, patch: Partial<DirtAndRoadConfig>, recordUndo = false) => {
    const needsRoadRebuild = ROAD_REBUILD_KEYS.some((k) => k in patch);
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const nextTerrain = {
          ...base,
          dirtAndRoadConfig: {
            ...(base.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig()),
            ...patch,
          },
        };
        return {
          ...lvl,
          terrain:
            needsRoadRebuild && (nextTerrain.paintedRoadStrokes?.length ?? 0) > 0
              ? rebuildPaintedRoadsOnTerrain(nextTerrain)
              : nextTerrain,
        };
      },
      recordUndo
    );
  };

  const handleClearAllRoads = () => {
    store.updateLevel(
      'clear painted roads',
      (lvl) => ({
        ...lvl,
        terrain: clearAllPaintedRoads(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const patchRoad = (_label: string, patch: Partial<RoadSpline>, recordUndo = false, reapply = false) => {
    if (!selectedRoad) return;
    store.updateRoadSpline(selectedRoad.id, patch, reapply, recordUndo);
  };

  const roadsideSlots = resolveRoadsideScenery(dc);
  const updateRoadsideSlot = (
    slotId: string,
    patch: Partial<RoadsideScenerySlot>,
    recordUndo = false
  ) => {
    const next = roadsideSlots.map((slot) =>
      slot.id === slotId ? { ...slot, ...patch } : slot
    );
    patchDirt('update roadside scenery', { roadsideScenery: next }, recordUndo);
  };
  const addRoadsideSlot = () => {
    const next: RoadsideScenerySlot[] = [
      ...roadsideSlots,
      {
        id: `rs-${Date.now().toString(36)}`,
        enabled: true,
        kind: 'ferns',
        density: 0.5,
      },
    ];
    patchDirt('add roadside scenery row', { roadsideScenery: next }, true);
  };
  const removeRoadsideSlot = (slotId: string) => {
    if (roadsideSlots.length <= 1) return;
    patchDirt(
      'remove roadside scenery row',
      { roadsideScenery: roadsideSlots.filter((s) => s.id !== slotId) },
      true
    );
  };

  const scratchRoadPatch: Partial<DirtAndRoadConfig> = {
    lockRoadDepth: true,
    defaultRoadWidth: 3.0,
    defaultRoadRecess: 0.24,
    defaultRoadBankAngle: 0.45,
    roadRutDepth: 0,
    roadCenterCrown: 0,
    heroColor: '#78553C',
    secondaryColor: '#563B28',
    shoreEarthColor: '#5E422E',
    heroAltitudeMix: 0.55,
    secondaryAltitudeMix: 0.45,
    shoreAltitudeMix: 0.35,
    edgeRoughness: 0.55,
    surfaceTextureStyle: 'smooth',
    noiseKind: 'fineLoam',
    noiseContrast: 0.5,
    bumpStrength: 0.55,
    degradeAmount: 0.2,
    roadPuddleObjectsEnabled: false,
    puddleDensity: 0,
    puddleScale: 0.9,
    roadPebblesEnabled: false,
    pebblePlacement: 'random',
    pebbleDensity: 0.45,
    pebbleSpread: 0.6,
    pebbleShapeRandomness: 0.6,
    pebbleColor: '#8B877E',
    pebbleHueVariance: 0.3,
    roadGrassClumpsEnabled: false,
    roadGrassPlacement: 'middle',
    roadGrassDensity: 0.45,
    roadGrassSpread: 0.5,
    roadGrassShapeRandomness: 0.6,
    roadGrassColor: '#5E8B3D',
    roadGrassHueVariance: 0.3,
    roadsideScenery: [
      { id: 'rs-weeds', enabled: false, kind: 'weeds', density: 0.55 },
      { id: 'rs-grass', enabled: false, kind: 'grass', density: 0.65 },
      { id: 'rs-flowers', enabled: false, kind: 'flowers', density: 0.45 },
      { id: 'rs-rocks', enabled: false, kind: 'rocks', density: 0.35 },
    ],
  };

  const roadPresets: { label: string; subtitle: string; patch: Partial<DirtAndRoadConfig> }[] = [
    {
      label: 'Forest Footpath',
      subtitle: 'Middle grass tufts, flowers & rocks',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 2.6,
        defaultRoadRecess: 0.24,
        defaultRoadBankAngle: 0.28,
        roadRutDepth: 0.22,
        roadCenterCrown: 0.42,
        heroColor: '#6D4B33',
        secondaryColor: '#4A3120',
        shoreEarthColor: '#563926',
        heroAltitudeMix: 0.52,
        secondaryAltitudeMix: 0.55,
        shoreAltitudeMix: 0.4,
        edgeRoughness: 0.82,
        surfaceTextureStyle: 'bumpy',
        noiseKind: 'fineLoam',
        noiseContrast: 0.64,
        bumpStrength: 0.64,
        degradeAmount: 0.4,
        roadPuddleObjectsEnabled: false,
        puddleDensity: 0.06,
        puddleScale: 0.85,
        roadPebblesEnabled: true,
        pebblePlacement: 'random',
        pebbleDensity: 0.52,
        pebbleSpread: 0.72,
        pebbleShapeRandomness: 0.7,
        pebbleColor: '#7C7369',
        pebbleHueVariance: 0.35,
        roadGrassClumpsEnabled: true,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 0.62,
        roadGrassSpread: 0.54,
        roadGrassShapeRandomness: 0.72,
        roadGrassColor: '#4E7C36',
        roadGrassHueVariance: 0.36,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: true, kind: 'ferns', density: 0.74 },
          { id: 'rs-grass', enabled: true, kind: 'grass', density: 0.76 },
          { id: 'rs-flowers', enabled: true, kind: 'flowers', density: 0.62 },
          { id: 'rs-rocks', enabled: true, kind: 'rocks', density: 0.38 },
        ],
      },
    },
    {
      label: 'Country Wagon Track',
      subtitle: 'Twin ruts, grassy crown, wild verges',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 3.6,
        defaultRoadRecess: 0.42,
        defaultRoadBankAngle: 0.54,
        roadRutDepth: 0.72,
        roadCenterCrown: 0.68,
        heroColor: '#7A563C',
        secondaryColor: '#543925',
        shoreEarthColor: '#5C3F2C',
        heroAltitudeMix: 0.58,
        secondaryAltitudeMix: 0.48,
        shoreAltitudeMix: 0.32,
        edgeRoughness: 0.72,
        surfaceTextureStyle: 'grooved',
        noiseKind: 'fineLoam',
        noiseContrast: 0.64,
        bumpStrength: 0.68,
        degradeAmount: 0.36,
        roadPuddleObjectsEnabled: true,
        puddleDensity: 0.16,
        puddleScale: 0.9,
        roadPebblesEnabled: true,
        pebblePlacement: 'random',
        pebbleDensity: 0.55,
        pebbleSpread: 0.64,
        pebbleShapeRandomness: 0.65,
        pebbleColor: '#847B71',
        pebbleHueVariance: 0.32,
        roadGrassClumpsEnabled: true,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 0.82,
        roadGrassSpread: 0.48,
        roadGrassShapeRandomness: 0.65,
        roadGrassColor: '#5F8F3D',
        roadGrassHueVariance: 0.34,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: true, kind: 'weeds', density: 0.78 },
          { id: 'rs-grass', enabled: true, kind: 'grass', density: 0.82 },
          { id: 'rs-flowers', enabled: true, kind: 'flowers', density: 0.42 },
          { id: 'rs-rocks', enabled: true, kind: 'rocks', density: 0.28 },
        ],
      },
    },
    {
      label: 'Muddy Rutted Trail',
      subtitle: 'Deep ruts, wet pools, dark mud',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 3.4,
        defaultRoadRecess: 0.56,
        defaultRoadBankAngle: 0.74,
        roadRutDepth: 0.9,
        roadCenterCrown: 0.58,
        heroColor: '#5B3D27',
        secondaryColor: '#3B2516',
        shoreEarthColor: '#462E1D',
        heroAltitudeMix: 0.4,
        secondaryAltitudeMix: 0.68,
        shoreAltitudeMix: 0.62,
        edgeRoughness: 0.76,
        surfaceTextureStyle: 'puddles',
        noiseKind: 'patchy',
        noiseContrast: 0.74,
        bumpStrength: 0.72,
        degradeAmount: 0.56,
        roadPuddleObjectsEnabled: true,
        puddleDensity: 0.92,
        puddleScale: 1.15,
        roadPebblesEnabled: true,
        pebblePlacement: 'random',
        pebbleDensity: 0.48,
        pebbleSpread: 0.65,
        pebbleShapeRandomness: 0.64,
        pebbleColor: '#665E56',
        pebbleHueVariance: 0.28,
        roadGrassClumpsEnabled: true,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 0.58,
        roadGrassSpread: 0.45,
        roadGrassShapeRandomness: 0.7,
        roadGrassColor: '#4D7531',
        roadGrassHueVariance: 0.3,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: true, kind: 'weeds', density: 0.88 },
          { id: 'rs-grass', enabled: true, kind: 'reeds', density: 0.62 },
          { id: 'rs-flowers', enabled: false, kind: 'flowers', density: 0.25 },
          { id: 'rs-rocks', enabled: true, kind: 'rocks', density: 0.38 },
        ],
      },
    },
    {
      label: 'Gravel Village Lane',
      subtitle: 'Crisp bank, packed fine pebbles',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 4.0,
        defaultRoadRecess: 0.28,
        defaultRoadBankAngle: 0.82,
        roadRutDepth: 0.16,
        roadCenterCrown: 0.24,
        heroColor: '#8A735A',
        secondaryColor: '#67533F',
        shoreEarthColor: '#6E5A45',
        heroAltitudeMix: 0.64,
        secondaryAltitudeMix: 0.42,
        shoreAltitudeMix: 0.26,
        edgeRoughness: 0.34,
        surfaceTextureStyle: 'rocky',
        noiseKind: 'rockyGritty',
        noiseContrast: 0.7,
        bumpStrength: 0.82,
        degradeAmount: 0.24,
        roadPuddleObjectsEnabled: false,
        puddleDensity: 0.05,
        puddleScale: 0.8,
        roadPebblesEnabled: true,
        pebblePlacement: 'random',
        pebbleDensity: 1.25,
        pebbleSpread: 0.78,
        pebbleShapeRandomness: 0.68,
        pebbleColor: '#958E85',
        pebbleHueVariance: 0.38,
        roadGrassClumpsEnabled: false,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 0.15,
        roadGrassSpread: 0.4,
        roadGrassShapeRandomness: 0.5,
        roadGrassColor: '#669442',
        roadGrassHueVariance: 0.24,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: false, kind: 'weeds', density: 0.3 },
          { id: 'rs-grass', enabled: true, kind: 'grass', density: 0.55 },
          { id: 'rs-flowers', enabled: true, kind: 'flowers', density: 0.68 },
          { id: 'rs-rocks', enabled: true, kind: 'rocks', density: 0.38 },
        ],
      },
    },
    {
      label: 'Dry Canyon Track',
      subtitle: 'Sharp cut, dusty ochre, rock verges',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 3.4,
        defaultRoadRecess: 0.48,
        defaultRoadBankAngle: 0.88,
        roadRutDepth: 0.52,
        roadCenterCrown: 0.36,
        heroColor: '#9C6C49',
        secondaryColor: '#734C30',
        shoreEarthColor: '#7A5337',
        heroAltitudeMix: 0.72,
        secondaryAltitudeMix: 0.44,
        shoreAltitudeMix: 0.22,
        edgeRoughness: 0.88,
        surfaceTextureStyle: 'rocky',
        noiseKind: 'crackedEarth',
        noiseContrast: 0.82,
        bumpStrength: 0.8,
        degradeAmount: 0.45,
        roadPuddleObjectsEnabled: false,
        puddleDensity: 0,
        puddleScale: 0.8,
        roadPebblesEnabled: true,
        pebblePlacement: 'middle',
        pebbleDensity: 0.92,
        pebbleSpread: 0.62,
        pebbleShapeRandomness: 0.76,
        pebbleColor: '#9B8773',
        pebbleHueVariance: 0.34,
        roadGrassClumpsEnabled: false,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 0.18,
        roadGrassSpread: 0.45,
        roadGrassShapeRandomness: 0.6,
        roadGrassColor: '#858B43',
        roadGrassHueVariance: 0.35,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: true, kind: 'weeds', density: 0.35 },
          { id: 'rs-grass', enabled: false, kind: 'grass', density: 0.25 },
          { id: 'rs-flowers', enabled: false, kind: 'flowers', density: 0.15 },
          { id: 'rs-rocks', enabled: true, kind: 'rocks', density: 0.78 },
        ],
      },
    },
    {
      label: 'Overgrown Woodland',
      subtitle: 'Lush middle turf & dense wildflowers',
      patch: {
        lockRoadDepth: true,
        defaultRoadWidth: 2.8,
        defaultRoadRecess: 0.26,
        defaultRoadBankAngle: 0.3,
        roadRutDepth: 0.46,
        roadCenterCrown: 0.76,
        heroColor: '#704E35',
        secondaryColor: '#4E3422',
        shoreEarthColor: '#573B27',
        heroAltitudeMix: 0.5,
        secondaryAltitudeMix: 0.52,
        shoreAltitudeMix: 0.38,
        edgeRoughness: 0.9,
        surfaceTextureStyle: 'grooved',
        noiseKind: 'patchy',
        noiseContrast: 0.66,
        bumpStrength: 0.64,
        degradeAmount: 0.44,
        roadPuddleObjectsEnabled: true,
        puddleDensity: 0.18,
        puddleScale: 0.85,
        roadPebblesEnabled: true,
        pebblePlacement: 'middle',
        pebbleDensity: 0.42,
        pebbleSpread: 0.52,
        pebbleShapeRandomness: 0.68,
        pebbleColor: '#7D766D',
        pebbleHueVariance: 0.32,
        roadGrassClumpsEnabled: true,
        roadGrassPlacement: 'middle',
        roadGrassDensity: 1.15,
        roadGrassSpread: 0.54,
        roadGrassShapeRandomness: 0.76,
        roadGrassColor: '#589038',
        roadGrassHueVariance: 0.4,
        roadsideScenery: [
          { id: 'rs-weeds', enabled: true, kind: 'weeds', density: 0.95 },
          { id: 'rs-grass', enabled: true, kind: 'grass', density: 0.92 },
          { id: 'rs-flowers', enabled: true, kind: 'flowers', density: 0.85 },
          { id: 'rs-rocks', enabled: true, kind: 'mushrooms', density: 0.45 },
        ],
      },
    },
  ];

  const surfaceStyles: { id: RoadSurfaceTextureStyle; label: string }[] = [
    { id: 'smooth', label: 'Smooth' },
    { id: 'grooved', label: 'Grooved' },
    { id: 'bumpy', label: 'Bumpy' },
    { id: 'puddles', label: 'Puddles' },
    { id: 'rocky', label: 'Rocky' },
  ];

  const roadsideKindOptions: { value: RoadsideSceneryKind; label: string }[] = [
    { value: 'weeds', label: 'Weeds' },
    { value: 'grass', label: 'Long Grass' },
    { value: 'flowers', label: 'Flowers' },
    { value: 'rocks', label: 'Large Rocks' },
    { value: 'ferns', label: 'Ferns' },
    { value: 'bushes', label: 'Bushes' },
    { value: 'berryBush', label: 'Berry Bushes' },
    { value: 'reeds', label: 'Reeds' },
    { value: 'mushrooms', label: 'Mushrooms' },
    { value: 'broadleaf', label: 'Broadleaf' },
    ...(store.customAssets.length > 0 ? [{ value: 'custom' as RoadsideSceneryKind, label: 'Custom Asset' }] : []),
  ];

  const lockDepthOn = dc.lockRoadDepth !== false;
  const activeSurfaceStyle: RoadSurfaceTextureStyle = dc.surfaceTextureStyle ?? 'grooved';
  const roadPuddlesOn = dc.roadPuddleObjectsEnabled !== false;
  const roadPebblesOn = dc.roadPebblesEnabled !== false;
  const roadGrassOn = dc.roadGrassClumpsEnabled !== false;
  const pebblePlacement: RoadObjectPlacement = dc.pebblePlacement ?? 'random';
  const grassPlacement: RoadObjectPlacement = dc.roadGrassPlacement ?? 'middle';
  const liveRoadWidth = dc.defaultRoadWidth ?? 3.0;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Route size={16} className="text-[#C2854E]" />
          <h2 className="text-sm font-extrabold">Road &amp; Trail Maker</h2>
        </div>
        {paintedStrokeCount > 0 && (
          <button
            type="button"
            onClick={handleClearAllRoads}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-bold transition"
            title="Erase all painted roads and restore underlying ground"
          >
            <Trash2 size={11} /> Clear Roads
          </button>
        )}
      </div>

      {/* Paint & Erase Road Action Bar */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('paintRoad');
            }}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1.5 transition ${
              activeTool === 'terrain' && brush === 'paintRoad'
                ? 'bg-[#C2854E] border-[#C2854E] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#C2854E]/50'
            }`}
          >
            <Paintbrush size={13} /> Paint Road
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('eraseRoad');
            }}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1.5 transition ${
              activeTool === 'terrain' && brush === 'eraseRoad'
                ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-rose-500/50'
            }`}
          >
            <Eraser size={13} /> Erase Road
          </button>
        </div>
        {setBridgePickActive && (
          <div className="p-2 rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !bridgePickActive;
                  setBridgePickActive(next);
                  setBridgeAnchorStart?.(null);
                  if (next) setTool('move');
                }}
                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold border transition ${
                  bridgePickActive
                    ? 'bg-amber-600 border-amber-600 text-white shadow-sm'
                    : 'bg-white/90 dark:bg-[#1F2430] border-amber-500/40 text-amber-900 dark:text-amber-200 hover:border-amber-500'
                }`}
              >
                {bridgePickActive ? 'Cancel Tap-to-Bridge' : 'Tap 2 Peaks → Bridge'}
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  ['ropeSlatBridge', 'Rope'],
                  ['timberFootbridge', 'Timber'],
                  ['stoneArchBridge', 'Stone'],
                  ['coveredWoodBridge', 'Covered'],
                  ['logCrossingBridge', 'Log'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBridgePickKind?.(id)}
                  className={`py-1 rounded-md text-[10px] font-bold border transition ${
                    bridgePickKind === id
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-white/80 dark:bg-[#1F2430] border-transparent text-slate-700 dark:text-slate-300 hover:border-amber-500/40'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {bridgePickActive && (
              <div className="text-[10px] font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>
                  {bridgeAnchorStart
                    ? 'Peak 1 anchored — tap Peak 2 to span bridge!'
                    : 'Tap Peak / Bank 1 in the 3D world...'}
                </span>
                {bridgeAnchorStart && (
                  <button
                    type="button"
                    onClick={() => setBridgeAnchorStart?.(null)}
                    className="underline font-bold"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ['paintDirt', 'Paint Loose Dirt'],
              ['paintCobble', 'Paint Cobble'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTool('terrain');
                setBrush(id);
              }}
              className={`py-1 rounded-lg text-[10px] font-bold border ${
                activeTool === 'terrain' && brush === id
                  ? 'bg-slate-700 border-slate-700 text-white'
                  : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-600 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* STEP 1: START FROM SCRATCH OR PICK A PRESET */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="1. Start Style (Presets or Scratch)" />
          <button
            type="button"
            onClick={() => {
              patchDirt('start road from scratch', scratchRoadPatch, true);
              setTool('terrain');
              setBrush('paintRoad');
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#171A23] border border-slate-300/70 dark:border-white/15 hover:border-[#C2854E] text-[10px] font-extrabold transition shrink-0"
            title="Clear selections to a bare road so you can tick and build every detail from scratch"
          >
            <RotateCcw size={10} /> Start from Scratch
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          {paintedStrokeCount > 0
            ? 'Presets & every control below update your painted road live—or paint more roads with these settings.'
            : 'Pick a preset or Start from Scratch, tick your options below, then paint your finished road in one go.'}
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {roadPresets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                patchDirt(`apply ${p.label}`, p.patch, true);
                setTool('terrain');
                setBrush('paintRoad');
              }}
              className="px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-left hover:border-[#C2854E] border border-transparent transition"
            >
              <div className="text-[10px] font-extrabold leading-tight">{p.label}</div>
              <div className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                {p.subtitle}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* STEP 2: ROAD SHAPE & CROSS-SECTION */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="2. Road Shape &amp; Size (Live)" />
        <RoadCrossSectionPreview
          config={dc}
          onChange={(patch, recordUndo) => patchDirt('adjust road cross-section', patch, recordUndo)}
        />

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Road Width (Thin ↔ Wide)</span>
            <span className="tabular-nums text-slate-500">
              {(liveRoadWidth * 2).toFixed(1)}m
            </span>
          </div>
          <input
            type="range"
            min={1.4}
            max={8.0}
            step={0.1}
            value={liveRoadWidth}
            onChange={(e) => {
              const nextW = Number(e.target.value);
              patchDirt('adjust road width', { defaultRoadWidth: nextW });
              setBrushRadius(Math.max(2, Math.round(nextW * 2) / 2));
            }}
            className="w-full accent-[#C2854E]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Narrow Trail</span>
            <span>Wide Road</span>
          </div>
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Road Depth (Shallow ↔ Deep)</span>
            <span className="tabular-nums text-slate-500">
              {(dc.defaultRoadRecess ?? 0.34).toFixed(2)}m
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.1}
            step={0.02}
            value={dc.defaultRoadRecess ?? 0.34}
            onChange={(e) => patchDirt('adjust road depth', { defaultRoadRecess: Number(e.target.value) })}
            className="w-full accent-[#C2854E]"
          />
        </label>

        <button
          type="button"
          onClick={() =>
            patchDirt('toggle lock road depth', { lockRoadDepth: !lockDepthOn }, true)
          }
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
            lockDepthOn
              ? 'bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300'
              : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/10 text-slate-600 dark:text-slate-300'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {lockDepthOn ? <Lock size={13} /> : <Unlock size={13} />}
            <span>{lockDepthOn ? 'Depth Locked (Uniform Road)' : 'Depth Unlocked'}</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider font-extrabold">
            {lockDepthOn ? 'ON' : 'OFF'}
          </span>
        </button>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Edge Shape</span>
            <span className="tabular-nums text-slate-500">
              {(dc.defaultRoadBankAngle ?? 0.48) < 0.33
                ? 'Subtle Taper'
                : (dc.defaultRoadBankAngle ?? 0.48) > 0.68
                ? 'Sharp Drop'
                : 'Medium Bank'}{' '}
              ({Math.round((dc.defaultRoadBankAngle ?? 0.48) * 100)}%)
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={dc.defaultRoadBankAngle ?? 0.48}
            onChange={(e) => patchDirt('adjust road edge shape', { defaultRoadBankAngle: Number(e.target.value) })}
            className="w-full accent-[#F59E0B]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Subtle Taper</span>
            <span>Sharp Drop</span>
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Wheel Ruts</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((dc.roadRutDepth ?? 0.42) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={dc.roadRutDepth ?? 0.42}
              onChange={(e) => patchDirt('adjust wheel ruts', { roadRutDepth: Number(e.target.value) })}
              className="w-full accent-[#EA580C]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Center Crown</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((dc.roadCenterCrown ?? 0.45) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={dc.roadCenterCrown ?? 0.45}
              onChange={(e) => patchDirt('adjust center crown', { roadCenterCrown: Number(e.target.value) })}
              className="w-full accent-[#10B981]"
            />
          </label>
        </div>
      </div>

      {/* STEP 3: DIRT TYPE */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="3. Road Color &amp; Texture" />

        <div className="grid grid-cols-3 gap-1.5">
          <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold">
            <span>Hero</span>
            <input
              type="color"
              value={dc.heroColor}
              onChange={(e) => patchDirt('dirt hero color', { heroColor: e.target.value })}
              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold">
            <span>Deep</span>
            <input
              type="color"
              value={dc.secondaryColor}
              onChange={(e) => patchDirt('dirt deep color', { secondaryColor: e.target.value })}
              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold">
            <span>Shore</span>
            <input
              type="color"
              value={dc.shoreEarthColor ?? '#5C3E2B'}
              onChange={(e) => patchDirt('dirt shore color', { shoreEarthColor: e.target.value })}
              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        <div className="p-2 rounded-xl bg-white/70 dark:bg-[#171A23]/80 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Color Altitude Mix
          </div>
          {(
            [
              { key: 'heroAltitudeMix', label: 'Hero Altitude', fallback: 0.55 },
              { key: 'secondaryAltitudeMix', label: 'Deep Altitude', fallback: 0.45 },
              { key: 'shoreAltitudeMix', label: 'Shore Altitude', fallback: 0.35 },
            ] as const
          ).map((s) => {
            const val = typeof dc[s.key] === 'number' ? (dc[s.key] as number) : s.fallback;
            return (
              <label key={s.key} className="block space-y-0.5">
                <div className="flex justify-between text-[10px] font-semibold">
                  <span>{s.label}</span>
                  <span className="tabular-nums text-slate-500">{Math.round(val * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={val}
                  onChange={(e) => patchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
                  className="w-full accent-[#C2854E]"
                />
              </label>
            );
          })}
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Color Edge Line</span>
            <span className="tabular-nums text-slate-500">
              {(dc.edgeRoughness ?? 0.62) < 0.25
                ? 'Smooth'
                : (dc.edgeRoughness ?? 0.62) > 0.72
                ? 'Fine Debris'
                : 'Natural'}{' '}
              ({Math.round((dc.edgeRoughness ?? 0.62) * 100)}%)
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={dc.edgeRoughness ?? 0.62}
            onChange={(e) => patchDirt('adjust edge roughness', { edgeRoughness: Number(e.target.value) })}
            className="w-full accent-[#C2854E]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Smooth</span>
            <span>Fine Rough Debris</span>
          </div>
        </label>

        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Texture Style (Surface Only)
          </div>
          <div className="grid grid-cols-5 gap-1">
            {surfaceStyles.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => patchDirt(`road texture ${st.label}`, { surfaceTextureStyle: st.id }, true)}
                className={`py-1.5 rounded-lg text-[9.5px] font-bold border transition ${
                  activeSurfaceStyle === st.id
                    ? 'bg-[#C2854E] border-[#C2854E] text-white'
                    : 'bg-white dark:bg-[#171A23] border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <select
          value={dc.noiseKind}
          onChange={(e) => patchDirt('dirt noise kind', { noiseKind: e.target.value as DirtNoiseKind }, true)}
          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-xs font-semibold"
        >
          <option value="fineLoam">Grain: Fine Loam Soil</option>
          <option value="crackedEarth">Grain: Cracked Dry Earth</option>
          <option value="rockyGritty">Grain: Rocky Gritty Grit</option>
          <option value="patchy">Grain: Patchy Wild Trail</option>
        </select>

        {[
          { key: 'noiseContrast', label: 'Color Mix Contrast', min: 0, max: 1, fallback: 0.56 },
          { key: 'bumpStrength', label: 'Soil & Pebble Relief', min: 0, max: 1, fallback: 0.65 },
          { key: 'degradeAmount', label: 'Ground Weathering', min: 0, max: 1, fallback: 0.34 },
        ].map((s) => {
          const raw = (dc as unknown as Record<string, number | undefined>)[s.key];
          const val = typeof raw === 'number' ? raw : s.fallback;
          return (
            <label key={s.key} className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>{s.label}</span>
                <span className="tabular-nums text-slate-500">{Math.round(val * 100)}%</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={0.05}
                value={val}
                onChange={(e) => patchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
                className="w-full accent-[#C2854E]"
              />
            </label>
          );
        })}
      </div>

      {/* STEP 4: ROADSIDE SCENERY */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
        <div className="flex items-center justify-between">
          <FieldLabel text="4. Roadside Scenery (Live)" />
          <button
            type="button"
            onClick={addRoadsideSlot}
            className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-[#171A23] text-[10px] font-bold hover:text-[#C2854E]"
          >
            <Plus size={11} /> Add
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          Tick before painting—or toggle &amp; slide after painting to hide, reveal, or thicken roadside objects live.
        </p>

        <div className="space-y-1.5">
          {roadsideSlots.map((slot) => (
            <div
              key={slot.id}
              className={`p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border ${
                slot.enabled ? 'border-[#C2854E]/40' : 'border-transparent opacity-65'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={slot.enabled}
                  onChange={(e) => updateRoadsideSlot(slot.id, { enabled: e.target.checked }, true)}
                  className="w-3.5 h-3.5 accent-[#C2854E] rounded cursor-pointer shrink-0"
                />
                <select
                  value={slot.kind}
                  onChange={(e) =>
                    updateRoadsideSlot(
                      slot.id,
                      { kind: e.target.value as RoadsideSceneryKind },
                      true
                    )
                  }
                  className="w-[96px] px-1.5 py-1 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-bold shrink-0"
                >
                  {roadsideKindOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="flex-1 flex flex-col min-w-0">
                  <div className="flex justify-between text-[9px] text-slate-400 font-semibold">
                    <span>Sparse</span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-300">
                      {Math.round(slot.density * 100)}%
                    </span>
                    <span>Dense</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1.5}
                    step={0.05}
                    disabled={!slot.enabled}
                    value={slot.density}
                    onChange={(e) =>
                      updateRoadsideSlot(slot.id, { density: Number(e.target.value) })
                    }
                    className="w-full accent-[#10B981] disabled:opacity-40"
                  />
                </div>
                {roadsideSlots.length > 4 && (
                  <button
                    type="button"
                    onClick={() => removeRoadsideSlot(slot.id)}
                    className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                    title="Remove row"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
              {slot.kind === 'custom' && store.customAssets.length > 0 && (
                <select
                  value={slot.customAssetId ?? ''}
                  onChange={(e) =>
                    updateRoadsideSlot(
                      slot.id,
                      { customAssetId: e.target.value || undefined },
                      true
                    )
                  }
                  className="w-full px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-semibold"
                >
                  <option value="">Select custom asset…</option>
                  {store.customAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.category})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* STEP 5: ON-ROAD SURFACE 3D OBJECTS */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="5. On-Road Surface Objects (Live)" />

        {/* 3A. Actual Water Puddles */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-[#171A23] space-y-2">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-[11px] font-extrabold">Water Puddles</span>
            <input
              type="checkbox"
              checked={roadPuddlesOn}
              onChange={(e) =>
                patchDirt('toggle road puddles', { roadPuddleObjectsEnabled: e.target.checked }, true)
              }
              className="w-3.5 h-3.5 accent-[#3B82F6] cursor-pointer"
            />
          </label>
          {roadPuddlesOn && (
            <>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] font-semibold">
                  <span>Puddle Density</span>
                  <span className="tabular-nums text-slate-500">
                    {Math.round((dc.puddleDensity ?? 0) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={dc.puddleDensity ?? 0}
                  onChange={(e) =>
                    patchDirt('adjust puddle density', { puddleDensity: Number(e.target.value) })
                  }
                  className="w-full accent-[#3B82F6]"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] font-semibold">
                  <span>Puddle Size Scale</span>
                  <span className="tabular-nums text-slate-500">
                    {Math.round((dc.puddleScale ?? 1.0) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.05}
                  value={dc.puddleScale ?? 1.0}
                  onChange={(e) =>
                    patchDirt('adjust puddle scale', { puddleScale: Number(e.target.value) })
                  }
                  className="w-full accent-[#3B82F6]"
                />
              </label>
            </>
          )}
        </div>

        {/* 3B. Small Pebbles & Grit */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-[#171A23] space-y-2">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-[11px] font-extrabold">Small Pebbles &amp; Grit</span>
            <input
              type="checkbox"
              checked={roadPebblesOn}
              onChange={(e) =>
                patchDirt('toggle road pebbles', { roadPebblesEnabled: e.target.checked }, true)
              }
              className="w-3.5 h-3.5 accent-[#64748B] cursor-pointer"
            />
          </label>
          {roadPebblesOn && (
            <>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['random', 'Random Across Trail'],
                    ['middle', 'Middle Strip Only'],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => patchDirt('pebble placement', { pebblePlacement: mode }, true)}
                    className={`py-1 rounded-lg text-[9.5px] font-bold border ${
                      pebblePlacement === mode
                        ? 'bg-slate-700 border-slate-700 text-white'
                        : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-semibold">
                <span>Pebble Tint</span>
                <input
                  type="color"
                  value={dc.pebbleColor}
                  onChange={(e) => patchDirt('pebble tint', { pebbleColor: e.target.value })}
                  className="w-5 h-4 rounded border-0 bg-transparent cursor-pointer"
                />
              </div>
              {[
                { key: 'pebbleDensity', label: 'Pebble Density', max: 1.5 },
                { key: 'pebbleSpread', label: 'Cluster Spread', max: 1 },
                { key: 'pebbleShapeRandomness', label: 'Shape Variety', max: 1 },
                { key: 'pebbleHueVariance', label: 'Color Variance', max: 1 },
              ].map((s) => (
                <label key={s.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>{s.label}</span>
                    <span className="tabular-nums text-slate-500">
                      {Math.round(Number((dc as unknown as Record<string, number>)[s.key]) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={s.max}
                    step={0.05}
                    value={Number((dc as unknown as Record<string, number>)[s.key])}
                    onChange={(e) => patchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
                    className="w-full accent-[#64748B]"
                  />
                </label>
              ))}
            </>
          )}
        </div>

        {/* 3C. Clumps of Grass on Road */}
        <div className="p-2.5 rounded-xl bg-white dark:bg-[#171A23] space-y-2">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-[11px] font-extrabold">Clumps of Grass</span>
            <input
              type="checkbox"
              checked={roadGrassOn}
              onChange={(e) =>
                patchDirt('toggle road grass clumps', { roadGrassClumpsEnabled: e.target.checked }, true)
              }
              className="w-3.5 h-3.5 accent-[#10B981] cursor-pointer"
            />
          </label>
          {roadGrassOn && (
            <>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['middle', 'Middle Crown Only'],
                    ['random', 'Random Across Trail'],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => patchDirt('road grass placement', { roadGrassPlacement: mode }, true)}
                    className={`py-1 rounded-lg text-[9.5px] font-bold border ${
                      grassPlacement === mode
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1F2430] text-[10px] font-semibold">
                <span>Grass Clump Tint</span>
                <input
                  type="color"
                  value={dc.roadGrassColor ?? '#5E8B3D'}
                  onChange={(e) => patchDirt('road grass tint', { roadGrassColor: e.target.value })}
                  className="w-5 h-4 rounded border-0 bg-transparent cursor-pointer"
                />
              </div>
              {[
                { key: 'roadGrassDensity', label: 'Clump Density', max: 1.5, fallback: 0.52 },
                { key: 'roadGrassSpread', label: 'Cluster Spread', max: 1, fallback: 0.55 },
                { key: 'roadGrassShapeRandomness', label: 'Shape Variety', max: 1, fallback: 0.62 },
                { key: 'roadGrassHueVariance', label: 'Color Variance', max: 1, fallback: 0.32 },
              ].map((s) => {
                const raw = (dc as unknown as Record<string, number | undefined>)[s.key];
                const val = typeof raw === 'number' ? raw : s.fallback;
                return (
                  <label key={s.key} className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>{s.label}</span>
                      <span className="tabular-nums text-slate-500">{Math.round(val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={s.max}
                      step={0.05}
                      value={val}
                      onChange={(e) => patchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
                      className="w-full accent-[#10B981]"
                    />
                  </label>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Selected Road / Trail Spline */}
      {selectedRoad && (
        <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
          <div className="flex items-center justify-between">
            <FieldLabel text={`Road Spline: ${selectedRoad.name}`} />
          </div>
          {[
            { key: 'width', label: 'Road Width', min: 1.4, max: 6.5, step: 0.2, fmt: (v: number) => `${v.toFixed(1)}m` },
            { key: 'recessDepth', label: 'Bed Recess', min: 0, max: 1.0, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}m` },
            { key: 'bankSlopeAngle', label: 'Edge Shape', min: 0.1, max: 1.0, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'edgeTransition', label: 'Edge Blend', min: 0.1, max: 1.0, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'borderDensity', label: 'Border Flora Density', min: 0, max: 1.5, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'borderRandomness', label: 'Border Randomness', min: 0, max: 1.0, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
          ].map((s) => {
            const val = Number((selectedRoad as unknown as Record<string, number>)[s.key] ?? 0.5);
            return (
              <label key={s.key} className="block space-y-0.5">
                <div className="flex justify-between text-[10px] font-semibold">
                  <span>{s.label}</span>
                  <span className="tabular-nums text-slate-500">{s.fmt(val)}</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={val}
                  onChange={(e) => patchRoad(`adjust road ${s.label}`, { [s.key]: Number(e.target.value) })}
                  className="w-full accent-[#C2854E]"
                />
              </label>
            );
          })}
          <select
            value={selectedRoad.borderScatter}
            onChange={(e) =>
              patchRoad(
                'change border scatter',
                {
                  borderScatter: e.target.value as RoadBorderScatterKind,
                },
                true
              )
            }
            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-xs font-semibold"
          >
            <option value="none">No Road Border</option>
            <option value="wildflowers">Border: Wildflowers</option>
            <option value="grass">Border: Tall Grass</option>
            <option value="boulders">Border: Stones &amp; Rocks</option>
            <option value="mixed">Border: Mixed Foliage</option>
            <option value="custom">Border: Custom Plant/Prop</option>
          </select>
          {selectedRoad.borderScatter === 'custom' && store.customAssets.length > 0 && (
            <select
              value={selectedRoad.borderCustomAssetId ?? ''}
              onChange={(e) =>
                patchRoad('set road border asset', { borderCustomAssetId: e.target.value || undefined }, true)
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-xs font-semibold"
            >
              <option value="">Choose custom asset…</option>
              {store.customAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.category})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() =>
              store.updateLevel(`rebuild road ${selectedRoad.name}`, (lvl) => ({
                ...lvl,
                terrain: applyRoadSplineToTerrain(
                  lvl.terrain ?? createInitialTerrain(),
                  selectedRoad,
                  true
                ),
              }))
            }
            className="w-full py-1.5 rounded-xl bg-[#C2854E] text-white text-[11px] font-extrabold"
          >
            Rebuild Road &amp; Border
          </button>
        </div>
      )}
    </aside>
  );
};

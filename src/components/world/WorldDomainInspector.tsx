import React, { useEffect, useMemo, useState } from 'react';
import type { FloraScatterSettings, LevelEntity } from '../../types/maker';
import { resolveFloraScatterSettings } from '../../three/world/rockBuilder';
import {
  createInitialTerrain,
  getEnvironmentType,
  levelBoardToWorld,
  sampleTerrainHeight,
} from '../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../utils/storage/editorPrefs';
import { AtmosphereInspectorPanel } from './AtmosphereInspectorPanel';
import { getEntityMarkerKey, isCharacterEntityKind } from './castSymbolUtils';
import { EMBOSSED_PANEL_CLASS } from './DrawnWorldIcons';
import type {
  ActiveBlockToolAdjustments,
  WorldDomainInspectorProps,
  WorldInspectorPanelContext,
} from './inspector/worldInspectorShared';
import { WorldMapOverviewPanel } from './inspector/WorldMapOverviewPanel';
import { WorldTerrainDomainPanel } from './inspector/WorldTerrainDomainPanel';
import { WorldWaterDomainPanel } from './inspector/WorldWaterDomainPanel';
import { WorldCavesDomainPanel } from './inspector/WorldCavesDomainPanel';
import { WorldGrassDomainPanel } from './inspector/WorldGrassDomainPanel';
import { WorldRoadsDomainPanel } from './inspector/WorldRoadsDomainPanel';
import { WorldFloraDomainPanel } from './inspector/WorldFloraDomainPanel';
import { WorldEntityBuildingPanel } from './inspector/WorldEntityBuildingPanel';

export type { ActiveBlockToolAdjustments, WorldDomainInspectorProps };

export const WorldDomainInspector: React.FC<WorldDomainInspectorProps> = (props) => {
  const {
    store,
    brush,
    onAddVistaItem,
    atmosphereSection = 'skyTime',
    embedded = false,
  } = props;

  const { currentLevel, currentProject } = store;
  const [terrainModeTab, setTerrainModeTab] = useState<'sculpt' | 'texture' | 'rocks'>('sculpt');

  const domain = store.activeWorldDomain;
  const controlHintBadge = domain === 'atmosphere' ? 'Atmosphere Control' : 'Control Tip';

  useEffect(() => {
    if (domain === 'mountains' && brush === 'scatterRock') {
      setTerrainModeTab('rocks');
    }
  }, [domain, brush]);

  const terrain = useMemo(
    () => currentLevel?.terrain ?? createInitialTerrain(),
    [currentLevel?.terrain]
  );

  const floraCfg = useMemo(
    () => resolveFloraScatterSettings(terrain.floraScatterSettings),
    [terrain.floraScatterSettings]
  );

  const patchFloraSettings = (
    updater: (cur: FloraScatterSettings) => FloraScatterSettings
  ) => {
    store.updateLevel(
      'update flora scatter settings',
      (lvl) => {
        const curTerrain = lvl.terrain ?? createInitialTerrain();
        const curResolved = resolveFloraScatterSettings(curTerrain.floraScatterSettings);
        return {
          ...lvl,
          terrain: {
            ...curTerrain,
            floraScatterSettings: updater(curResolved),
          },
        };
      },
      false
    );
  };

  const elevationLimit = useMemo(() => {
    let minH = Infinity;
    let maxH = -Infinity;
    for (let i = 0; i < terrain.heights.length; i++) {
      const h = terrain.heights[i] ?? 1.15;
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
    const span = Number.isFinite(minH) && Number.isFinite(maxH) ? maxH - minH : 24;
    return Math.max(30, Math.ceil(span + 6));
  }, [terrain.heights]);

  const highlightedCellCount = useMemo(() => {
    const mask = terrain.selectedTextureBaselineMask ?? terrain.selectedTextureMask;
    if (!mask) return 0;
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
      if ((mask[i] ?? 0) > 0.05) count++;
    }
    return count;
  }, [terrain.selectedTextureBaselineMask, terrain.selectedTextureMask]);

  const orderedCharacterIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const a of store.customAssets) {
      if (a.category === 'character' && !seen.has(a.id)) {
        seen.add(a.id);
        ids.push(a.id);
      }
    }
    for (const ent of currentLevel?.entities ?? []) {
      if (isCharacterEntityKind(ent.kind)) {
        const key = getEntityMarkerKey(ent);
        if (!seen.has(key)) {
          seen.add(key);
          ids.push(key);
        }
      }
    }
    return ids;
  }, [store.customAssets, currentLevel?.entities]);

  if (!currentLevel || !currentProject) return null;

  const asideScrollClass = embedded
    ? 'w-full flex-1 min-h-0 overflow-y-auto maker-scroll p-4 space-y-4'
    : 'w-full lg:w-76 shrink-0 lg:h-full lg:min-h-0 bg-[#D3E3D0] dark:bg-[#111F16] border-t-[3px] lg:border-t-0 lg:border-l-[3px] border-[#365B43] lg:overflow-y-auto maker-scroll p-4 space-y-4';
  const asideAtmosphereClass = embedded
    ? 'w-full flex-1 min-h-0 overflow-y-auto maker-scroll p-4 space-y-4'
    : `w-full lg:w-76 shrink-0 lg:my-3 lg:mr-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-none lg:rounded-2xl lg:overflow-y-auto maker-scroll p-4 space-y-4 ${EMBOSSED_PANEL_CLASS}`;
  const asideWorldMapClass = embedded
    ? 'w-full flex-1 min-h-0 flex flex-col overflow-hidden'
    : `w-full lg:w-[236px] xl:w-[248px] shrink-0 lg:my-3 lg:mr-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-none lg:rounded-2xl flex flex-col min-h-0 overflow-hidden ${EMBOSSED_PANEL_CLASS}`;

  if (domain === 'atmosphere') {
    return (
      <aside
        onPointerDownCapture={(e) =>
          publishGuidanceFromControlEvent(e, controlHintBadge)
        }
        onFocusCapture={(e) =>
          publishGuidanceFromControlEvent(e, controlHintBadge)
        }
        className={asideAtmosphereClass}
      >
        <AtmosphereInspectorPanel
          store={store}
          section={atmosphereSection}
          onAddVistaItem={onAddVistaItem}
        />
      </aside>
    );
  }

  const focusEntityCamera = (ent: LevelEntity) => {
    const [wx, wz] = levelBoardToWorld(currentLevel, ent.position);
    const wy = sampleTerrainHeight(terrain, wx, wz) + (ent.elevationY ?? 0);
    store.focusCameraOnWorldPoint({
      id: ent.id,
      x: wx,
      y: wy + 1.2,
      z: wz,
      distance: isCharacterEntityKind(ent.kind) ? 10 : 15,
    });
  };

  const ctx: WorldInspectorPanelContext = {
    ...props,
    terrain,
    floraCfg,
    patchFloraSettings,
    elevationLimit,
    highlightedCellCount,
    orderedCharacterIds,
    asideScrollClass,
    asideWorldMapClass,
    controlHintBadge,
    focusEntityCamera,
  };

  const envType = getEnvironmentType(currentLevel);

  if (envType === 'openWorld' && store.worldEditorScope === 'worldMap') {
    return <WorldMapOverviewPanel ctx={ctx} />;
  }

  if (domain === 'mountains') {
    return (
      <WorldTerrainDomainPanel
        ctx={ctx}
        terrainModeTab={terrainModeTab}
        setTerrainModeTab={setTerrainModeTab}
      />
    );
  }

  if (domain === 'water') {
    return <WorldWaterDomainPanel {...ctx} />;
  }

  if (domain === 'caves') {
    return <WorldCavesDomainPanel {...ctx} />;
  }

  if (domain === 'grass') {
    return <WorldGrassDomainPanel {...ctx} />;
  }

  if (domain === 'dirtRoads') {
    return <WorldRoadsDomainPanel {...ctx} />;
  }

  if (domain === 'flora') {
    return <WorldFloraDomainPanel {...ctx} />;
  }

  return <WorldEntityBuildingPanel {...ctx} />;
};

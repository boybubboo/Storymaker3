import React, { useState } from 'react';
import { ArrowRight, Paintbrush, Plus, Trash2 } from 'lucide-react';
import type { LevelEntity } from '../../../types/maker';
import { disposeObject3D } from '../../../three/islandScene';
import {
  buildAndExportObjectDocToGlb,
  createSavePlinthObjectDoc,
} from '../../../three/rendering/objectMakerBuilder';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { LAND_REGION_PALETTE, WORLD_TERRAIN_YELLOW } from '../../../utils/world/worldMap';
import {
  DrawnFlagLandIcon,
  DrawnFogCloudIcon,
  DrawnSavePlinthIcon,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../DrawnWorldIcons';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldMapOverviewPanel: React.FC<{ ctx: WorldInspectorPanelContext }> = ({ ctx }) => {
  const {
    store,
    setTool,
    embedded = false,
    asideWorldMapClass,
    controlHintBadge,
  } = ctx;
  const { currentProject } = store;
  const [newLandName, setNewLandName] = useState('');

  if (!currentProject) return null;

  const wm = store.resolvedWorldMap;
  const regions = wm?.regions ?? [];
  const selectedRegion =
    regions.find((r) => r.code === store.selectedWorldLandCode) ?? regions[0] ?? null;

  const handleCreateLand = () => {
    const created = store.addWorldLandRegion(newLandName.trim() || undefined);
    setNewLandName('');
    if (created) {
      setTool('terrain');
    }
  };

  const handleCustomizePlinthInEditor = async (targetEntity?: LevelEntity) => {
    const existingId = targetEntity?.customAssetId ?? currentProject.savePlinthAssetId;
    const existingMeta = existingId
      ? store.customAssets.find((a) => a.id === existingId && Boolean(a.objectRecipe))
      : undefined;
    if (existingMeta) {
      store.openObjectMaker(existingMeta.id);
      return;
    }
    const doc = createSavePlinthObjectDoc();
    const { buffer, root } = await buildAndExportObjectDocToGlb(doc);
    disposeObject3D(root);
    const saved = await store.saveGeneratedAsset({
      name: 'Save / Spawn Plinth',
      category: 'prop',
      buffer,
      objectRecipe: doc,
      keepMetricScale: true,
    });
    store.updateProject(
      'link custom save plinth asset',
      (proj) => ({ ...proj, savePlinthAssetId: saved.id }),
      false
    );
    if (targetEntity) {
      store.updateEntity(
        targetEntity.id,
        'assign custom save plinth',
        (ent) => ({ ...ent, propPreset: 'savePlinth', customAssetId: saved.id }),
        false
      );
    }
    store.openObjectMaker(saved.id);
  };

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideWorldMapClass}
    >
      {/* Panel Header */}
      {!embedded && (
        <div className="shrink-0 px-3.5 py-3 border-b-2 border-[#365B43] flex items-center justify-between gap-2 bg-[#D3E3D0] dark:bg-[#111F16]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E6F0E4] dark:bg-[#0F1C14] border-2 border-[#365B43] flex items-center justify-center shrink-0">
              <DrawnFlagLandIcon
                size={22}
                accent={selectedRegion?.colorHex ?? WORLD_TERRAIN_YELLOW}
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-display font-extrabold text-slate-900 dark:text-[#F7F3E9] truncate">
                Land Inspector
              </h2>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-[#9CB0A3] truncate">
                {regions.length} {regions.length === 1 ? 'Land' : 'Lands'} in world
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2.5 space-y-3">
        {/* Selected Land Editor Card */}
        {selectedRegion ? (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center gap-1.5">
              <span
                className="w-6 h-6 rounded-lg border-2 border-black/25 shrink-0"
                style={{ backgroundColor: selectedRegion.colorHex }}
              />
              <input
                type="text"
                value={selectedRegion.name}
                onChange={(e) =>
                  store.updateWorldLandRegion(selectedRegion.id, { name: e.target.value })
                }
                onFocus={() => store.setSelectedWorldLandCode(selectedRegion.code)}
                aria-label="Land name"
                className="flex-1 min-w-0 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-xs font-extrabold text-slate-900 dark:text-[#F7F3E9] outline-none focus:border-[#467355]"
              />
              <button
                type="button"
                onClick={() => store.deleteWorldLandRegion(selectedRegion.id)}
                title="Remove Land"
                aria-label="Remove Land"
                className={`p-1.5 rounded-xl shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:text-rose-500`}
              >
                <Trash2 size={13} />
              </button>
            </div>

            {/* Pick Land Color */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
                Land Color
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {LAND_REGION_PALETTE.map((hex) => {
                  const chosen =
                    selectedRegion.colorHex.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        store.updateWorldLandRegion(selectedRegion.id, { colorHex: hex })
                      }
                      className={`w-6 h-6 rounded-lg border-2 transition-transform ${
                        chosen
                          ? 'border-slate-950 dark:border-white scale-110 shadow-xs'
                          : 'border-black/25 opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={`Color ${hex}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Land Size Scope */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t-2 border-[#2E4D39]">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBE0D2]">
                Land Size
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextR = selectedRegion.worldRadius === 640 ? undefined : 640;
                  store.updateWorldLandRegion(selectedRegion.id, { worldRadius: nextR });
                }}
                className={`px-2 py-1 rounded-xl text-[11px] ${EMBOSSED_TAB_BASE} ${
                  selectedRegion.worldRadius === 640 ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
                title="Switch between normal Land size or the whole world map"
              >
                {selectedRegion.worldRadius === 640 ? 'Whole World' : 'Standard'}
              </button>
            </div>

            {/* Primary Land Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  store.setSelectedWorldLandCode(selectedRegion.code);
                  store.setWorldMapBrushMode('paintLand');
                  setTool('terrain');
                }}
                className={`px-2 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
              >
                <Paintbrush size={12} />
                <span>Paint</span>
              </button>
              <button
                type="button"
                onClick={() => store.enterWorldEditorScope(selectedRegion.levelId)}
                className={`px-2 py-2 rounded-xl text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <span>Build Inside</span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-dashed border-[#365B43] space-y-2 text-center">
            <div className="w-10 h-10 mx-auto rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] flex items-center justify-center">
              <DrawnFlagLandIcon size={24} accent="#2BB673" />
            </div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-[#F7F3E9]">
              No Lands Yet
            </div>
            <p className="text-[11px] font-medium text-slate-600 dark:text-[#CBE0D2] leading-snug">
              Paint golden terrain on the ocean, then create your first Land!
            </p>
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={newLandName}
                onChange={(e) => setNewLandName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateLand();
                }}
                placeholder="Land 1…"
                className="flex-1 min-w-0 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-xs font-bold outline-none focus:border-[#467355]"
              />
              <button
                type="button"
                onClick={handleCreateLand}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Plus size={12} />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}

        {/* Switch Between Lands Quick Chips */}
        {regions.length > 1 && (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="text-[11px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
              Switch Land
            </div>
            <div className="flex flex-wrap gap-1.5">
              {regions.map((reg) => {
                const active = selectedRegion?.id === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => store.setSelectedWorldLandCode(reg.code)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/25 shrink-0"
                      style={{ backgroundColor: reg.colorHex }}
                    />
                    <span className="max-w-[90px] truncate">{reg.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Map Fog & Save Stone */}
        <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="text-[11px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
            Adventure Map Rules
          </div>

          <label className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] cursor-pointer">
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#38BDF8]/18 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <DrawnFogCloudIcon size={16} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-extrabold text-slate-900 dark:text-[#F7F3E9]">
                  Fog of War
                </span>
                <span className="block text-[10px] font-medium text-slate-500 dark:text-[#9CB0A3] truncate">
                  Hide unseen areas
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(currentProject.worldMapFogOfWar)}
              onChange={(e) =>
                store.updateProject('toggle map fog of war', (proj) => ({
                  ...proj,
                  worldMapFogOfWar: e.target.checked,
                }))
              }
              className="accent-[#38BDF8] w-4 h-4 shrink-0"
            />
          </label>

          <button
            type="button"
            onClick={() => void handleCustomizePlinthInEditor()}
            className="w-full flex items-center gap-2 p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] hover:border-[#467355] text-left transition-colors"
          >
            <span className="w-7 h-7 rounded-lg bg-[#F3C454]/20 text-amber-700 dark:text-[#F3C454] flex items-center justify-center shrink-0">
              <DrawnSavePlinthIcon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-extrabold text-slate-900 dark:text-[#F7F3E9]">
                Save Stone
              </span>
              <span className="block text-[10px] font-medium text-slate-500 dark:text-[#9CB0A3] truncate">
                Edit stone look
              </span>
            </span>
            <ArrowRight size={13} className="text-slate-400 shrink-0" />
          </button>
        </div>
      </div>
    </aside>
  );
};

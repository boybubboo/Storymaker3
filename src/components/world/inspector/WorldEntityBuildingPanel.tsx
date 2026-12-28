import React, { useState } from 'react';
import {
  Box,
  Crosshair,
  MapPin,
  MessageCircle,
  Mountain,
  Paintbrush,
  Plus,
  Power,
  Save,
  Shapes,
  Shield,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  Users,
  UserX,
} from 'lucide-react';
import { EntityKindMeta, ruleSentence } from '../../../data/registries';
import { FX_LIBRARY_CATEGORY_LABELS, type FxLibraryCategory } from '../../../data/fxEffectLibrary';
import {
  HERO_START_ENTITY_ID,
  type BeamOrientation,
  type BuildingShapeId,
  type CurveGuidePresetId,
  type DoorConfig,
  type DoorFrameShape,
  type DoorLeafStyle,
  type DoorOpenMode,
  type DoorSlotStyle,
  type FenceStyleId,
  type PropPresetId,
  type RoofStyleId,
  type VistaPropKind,
} from '../../../types/maker';
import {
  BUILDING_MATERIALS,
  BUILDING_SHAPES,
  DEFAULT_DOOR_CONFIG,
  buildBuildingBlockMesh,
  getBuildingShapeBaseSize,
  inferRoofStyleFromMaterial,
  roofStyleToMaterial,
} from '../../../three/architecture/buildingBlocks';
import { computeCurveLength } from '../../../three/rendering/curveGuide';
import { renderObject3DThumbnail } from '../../../three/rendering/gltfAssetManager';
import { disposeObject3D } from '../../../three/islandScene';
import { WEATHERING_PRESETS } from '../../../three/rendering/nodeMaterialUtils';
import {
  buildAndExportObjectDocToGlb,
  createSavePlinthObjectDoc,
  exportObjectGroupToGlbBuffer,
} from '../../../three/rendering/objectMakerBuilder';
import { applyVertexPaintStrokesToObject } from '../../../three/rendering/vertexPainter';
import { getEnvironmentType, levelBoardToWorld, sampleTerrainHeight } from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { isSavePlinthEntity } from '../../../utils/world/worldMapFog';
import { AssetThumbnail } from '../../ui/AssetThumbnail';
import { FieldLabel, MakerCard } from '../../ui/MakerUI';
import { CanopyTreeInspector } from '../CanopyTreeInspector';
import { FxEmitterInspector } from '../FxEmitterInspector';
import { FX_DRAG_MIME } from '../FxLibraryPanel';
import {
  PlatformerModuleInspector,
  PlatformerMovementInspector,
  SideScrollerStyleInspector,
} from '../PlatformerInspectorSection';
import {
  BuildingHouseIcon,
  CharacterShapeIcon,
  PropChairIcon,
  getEntityMarkerKey,
  isBuildingEntity,
  isCharacterEntityKind,
} from '../castSymbolUtils';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

export const WorldEntityBuildingPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  addPaletteMode,
  activeBuildShape,
  setActiveBuildShape,
  setActiveBuildMaterial,
  keepToolAdjustments,
  toggleKeepToolAdjustments,
  activeBlockAdjustments,
  setActiveBlockAdjustments,
  captureEntityIntoActiveTool,
  curveGuideEnabled,
  setCurveGuideEnabled,
  buildingCurve,
  setBuildingCurve,
  curveSpan,
  setCurveSpan,
  curveBend,
  setCurveBend,
  curvePickMode,
  setCurvePickMode,
  curveBlockCount,
  setCurveBlockCount,
  applyBuildingCurvePreset,
  handleStampBuildingCurveBlocks,
  placementGhostSize,
  onOpenChatBubbleForEntity,
  onTriggerFxBurst,
  onSaveEntityToFxLibrary,
  onAddVistaItem,
  allFxTemplates = [],
  placeFxTemplateId = null,
  onSelectPlaceFxTemplate,
  onQuickPlaceFxCenter,
  onDragStartFxTemplate,
  onDragEndFxTemplate,
  isPlacingHero,
  onStartPlaceHero,
  terrain,
  orderedCharacterIds,
  asideScrollClass,
  controlHintBadge,
  focusEntityCamera,
}) => {
  const [savingBuildingAsset, setSavingBuildingAsset] = useState(false);
  const [savedBuildingAssetNote, setSavedBuildingAssetNote] = useState<string | null>(null);
  const [fxCategoryFilter, setFxCategoryFilter] = useState<FxLibraryCategory>('all');
  const [newDialogueLine, setNewDialogueLine] = useState('');

  const { currentLevel, currentEntity, currentProject } = store;
  if (!currentLevel || !currentProject) return null;

  const domain = store.activeWorldDomain;
  const envType = getEnvironmentType(currentLevel);
  const selectedEntityCustom = currentEntity?.customAssetId
    ? store.customAssets.find((a) => a.id === currentEntity.customAssetId) ?? null
    : null;

  const isHeroSelected = store.selectedEntityID === HERO_START_ENTITY_ID;
  const heroCustomAsset = currentProject.heroCustomAssetId
    ? store.customAssets.find((a) => a.id === currentProject.heroCustomAssetId) ?? null
    : null;
  const heroBp =
    store.playFromPoint ??
    currentLevel.startPoint ??
    (envType === 'sideScroller' ? { x: 0.1, y: 0.5 } : { x: 0.14, y: 0.8 });
  const [heroWorldX, heroWorldZ] = levelBoardToWorld(currentLevel, heroBp);
  const heroRotationDeg =
    currentLevel.startRotation ?? (envType === 'sideScroller' ? 90 : 135);

  const showBuildingPlacementInspector =
    !isHeroSelected &&
    !currentEntity &&
    store.worldViewMode === '3d' &&
    (domain === 'buildings' || (activeTool === 'add' && addPaletteMode === 'blocks'));

  return (
    <aside
      onPointerDownCapture={(e) =>
        publishGuidanceFromControlEvent(e, controlHintBadge)
      }
      onFocusCapture={(e) =>
        publishGuidanceFromControlEvent(e, controlHintBadge)
      }
      className={asideScrollClass}
    >
      {isHeroSelected ? (
        <>
          <div className="flex items-center gap-3">
            <AssetThumbnail
              customAsset={heroCustomAsset}
              hero={{
                body: currentProject.heroBody,
                colors: currentProject.heroColors,
              }}
              size={46}
              rounded="rounded-xl"
              alt={currentProject.heroName}
            />
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={currentProject.heroName}
                onChange={(e) =>
                  store.updateProject('rename hero', (p) => ({ ...p, heroName: e.target.value }), false)
                }
                className="w-full text-sm font-extrabold bg-transparent focus:outline-none border-b border-transparent focus:border-[#F3C454]"
              />
              <div className="text-[11px] text-[#1D8A52] dark:text-[#F3C454] font-bold truncate">
                Playable Hero · World Start
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const wy = sampleTerrainHeight(terrain, heroWorldX, heroWorldZ);
                store.focusCameraOnWorldPoint({
                  id: HERO_START_ENTITY_ID,
                  x: heroWorldX,
                  y: wy + 1.1,
                  z: heroWorldZ,
                  distance: 10,
                });
              }}
              title="Focus camera on Hero"
              className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[#1D8A52] dark:text-[#F3C454] shrink-0"
            >
              <Crosshair size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onStartPlaceHero?.()}
            className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 border-[#2F503B] inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors ${
              isPlacingHero
                ? 'bg-[#2BB673] text-[#0D1A12]'
                : 'bg-[#F3C454] hover:bg-[#F7D174] text-[#171C18]'
            }`}
          >
            <MapPin size={13} />
            <span>{isPlacingHero ? 'Click Anywhere on Map to Place…' : 'Place Hero on Map'}</span>
          </button>

          <p className="text-[11px] text-[#3C5C47] dark:text-[#9CB0A3] leading-relaxed">
            Drag your Hero directly in the 3D viewport (Move tool) or click <strong className="text-slate-900 dark:text-[#EFE9DB]">Place Hero on Map</strong> to drop them anywhere on the terrain.
          </p>

          <div className="space-y-3 pt-2 border-t border-[#365B43]/60">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Facing / Turn</span>
                <div className="flex items-center gap-1">
                  {[-90, -45, 45, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        store.rotateHeroStart((Math.round((heroRotationDeg + d) / 45) * 45 + 360) % 360, true)
                      }
                      className="px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold"
                    >
                      {d > 0 ? `+${d}°` : `${d}°`}
                    </button>
                  ))}
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3] ml-1">
                    {Math.round(heroRotationDeg)}°
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={((heroRotationDeg % 360) + 360) % 360}
                onChange={(e) => store.rotateHeroStart(Number(e.target.value), false)}
                className="w-full accent-[#F3C454]"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] flex items-center justify-between text-[11px] font-semibold">
              <span className="text-[#3C5C47] dark:text-[#9CB0A3]">Position</span>
              <span className="tabular-nums">
                X {heroWorldX.toFixed(1)}m · Z {heroWorldZ.toFixed(1)}m
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => store.moveEntity(HERO_START_ENTITY_ID, { x: 0.5, y: 0.5 }, true)}
                className="py-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] hover:border-[#F3C454] text-[11px] font-bold"
              >
                Center on Land
              </button>
              <button
                type="button"
                onClick={() => {
                  store.setSelectedEntityID(null);
                  store.setSelectedTab('character');
                }}
                className="py-2 rounded-xl bg-[#F3C454] hover:bg-[#F7D174] border-2 border-[#2F503B] text-[#171C18] text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                <User size={12} />
                <span>Edit Character</span>
              </button>
            </div>

            <label className="flex items-center justify-between gap-2 pt-1 text-xs font-semibold cursor-pointer">
              <span>Hero spawns in this land</span>
              <input
                type="checkbox"
                checked={currentLevel.hasStart}
                onChange={(e) =>
                  store.updateLevel('toggle hero spawn', (lvl) => ({
                    ...lvl,
                    hasStart: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-[#2BB673]"
              />
            </label>
          </div>
        </>
      ) : currentEntity ? (() => {
        const isChar = isCharacterEntityKind(currentEntity.kind);
        const isBuilding = isBuildingEntity(currentEntity, selectedEntityCustom ?? undefined);
        const dialogueLines: string[] = currentEntity.dialogue.trim()
          ? currentEntity.dialogue.split(/\r?\n/)
          : currentEntity.conversation?.length
          ? currentEntity.conversation.map((c) => c.words).filter(Boolean)
          : [];
        const commitDialogueLines = (nextLines: string[], label: string) => {
          store.updateEntity(currentEntity.id, label, (ent) => ({
            ...ent,
            dialogue: nextLines.join('\n'),
          }));
        };
        const activeRole: 'buddy' | 'enemy' | 'neutralSpeaker' | 'neutralSilent' =
          currentEntity.kind === 'baddie'
            ? 'enemy'
            : currentEntity.isBuddy
            ? 'buddy'
            : currentEntity.dialogue.trim()
            ? 'neutralSpeaker'
            : 'neutralSilent';
        const applyCharacterRole = (
          role: 'buddy' | 'enemy' | 'neutralSpeaker' | 'neutralSilent'
        ) => {
          store.updateEntity(currentEntity.id, `set role to ${role}`, (ent) => {
            if (role === 'enemy') {
              return {
                ...ent,
                kind: 'baddie',
                isBuddy: false,
                critterAttitude: undefined,
                brain: ent.brain || 'Patrol',
                health: Math.max(1, ent.health || 3),
                speed: Math.max(1, ent.speed || 3),
              };
            }
            if (role === 'buddy') {
              return {
                ...ent,
                kind: 'npc',
                isBuddy: true,
                isBoss: false,
                critterAttitude: 'none',
                dialogue:
                  ent.dialogue || "Count me in! Let's stick together on this trail.",
              };
            }
            if (role === 'neutralSpeaker') {
              return {
                ...ent,
                kind: 'npc',
                isBuddy: false,
                isBoss: false,
                dialogue: ent.dialogue || 'Hello, traveler! Enjoy exploring the land.',
              };
            }
            return {
              ...ent,
              kind: 'npc',
              isBuddy: false,
              isBoss: false,
              dialogue: '',
            };
          });
        };

        return (
        <>
          <div className="flex items-center gap-3">
            {isChar ? (
              <div className="w-[46px] h-[46px] rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] flex items-center justify-center shrink-0">
                <CharacterShapeIcon
                  seedId={getEntityMarkerKey(currentEntity)}
                  orderedIds={orderedCharacterIds}
                  size={34}
                />
              </div>
            ) : isBuilding ? (
              <div className="w-[46px] h-[46px] rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] flex items-center justify-center shrink-0">
                <BuildingHouseIcon size={34} />
              </div>
            ) : currentEntity.kind !== 'fxEmitter' &&
              currentEntity.kind !== 'light' &&
              !currentEntity.canopyTree ? (
              <div className="w-[46px] h-[46px] rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] flex items-center justify-center shrink-0">
                <PropChairIcon size={34} />
              </div>
            ) : (
              <AssetThumbnail
                entity={currentEntity}
                customAsset={selectedEntityCustom}
                size={46}
                rounded="rounded-xl"
              />
            )}
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={currentEntity.name}
                onChange={(e) =>
                  store.updateEntity(currentEntity.id, 'rename', (ent) => ({
                    ...ent,
                    name: e.target.value,
                  }))
                }
                className="w-full text-sm font-extrabold bg-transparent focus:outline-none border-b border-transparent focus:border-[#F3C454]"
              />
              <div className="text-[11px] text-[#3C5C47] dark:text-[#9CB0A3] truncate">
                {EntityKindMeta[currentEntity.kind].title}
                {selectedEntityCustom ? ` · ${selectedEntityCustom.name}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => focusEntityCamera(currentEntity)}
              title="Magnify map onto selected item"
              className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[#1D8A52] dark:text-[#F3C454] shrink-0"
            >
              <Crosshair size={14} />
            </button>
          </div>

          {/* Primary Attribute Modifier Trigger */}
          <button
            type="button"
            onClick={() =>
              store.setAttributeModifierTarget({
                kind: 'entity',
                entityId: currentEntity.id,
              })
            }
            className="w-full py-2.5 px-3 rounded-xl bg-[#F3C454] hover:bg-[#F7D174] border-2 border-[#2F503B] text-[#171C18] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs"
          >
            <SlidersHorizontal size={13} />
            <span>Edit Attributes, Role &amp; Dialogue</span>
          </button>

          {/* Character Dialogue List OR Prop/Building Spatial Sliders */}
          {isChar ? (
            <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] space-y-2 border-2 border-[#365B43]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
                  Dialogue Lines
                </span>
                <span className="text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3] tabular-nums">
                  {dialogueLines.length} {dialogueLines.length === 1 ? 'line' : 'lines'}
                </span>
              </div>

              {dialogueLines.length === 0 ? (
                <div className="px-2.5 py-2 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] text-[#3C5C47] dark:text-[#9CB0A3]">
                  No dialogue lines yet. Add a line below for this character to say.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto maker-scroll pr-0.5">
                  {dialogueLines.map((line, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] w-4 text-right tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={line}
                        onChange={(e) => {
                          const next = [...dialogueLines];
                          next[idx] = e.target.value;
                          store.updateEntity(
                            currentEntity.id,
                            'edit dialogue line',
                            (ent) => ({ ...ent, dialogue: next.join('\n') }),
                            false
                          );
                        }}
                        placeholder="Say something…"
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-medium focus:outline-none focus:border-[#F3C454]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = dialogueLines.filter((_, i) => i !== idx);
                          commitDialogueLines(next, 'remove dialogue line');
                        }}
                        title="Remove dialogue line"
                        className="p-1 rounded-lg text-[#3C5C47] dark:text-[#9CB0A3] hover:text-[#F2545B] hover:bg-[#F2545B]/10 shrink-0"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={newDialogueLine}
                  onChange={(e) => setNewDialogueLine(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const trimmed = newDialogueLine.trim();
                      if (!trimmed) return;
                      commitDialogueLines([...dialogueLines, trimmed], 'add dialogue line');
                      setNewDialogueLine('');
                    }
                  }}
                  placeholder="Add dialogue line…"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-medium focus:outline-none focus:border-[#F3C454]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newDialogueLine.trim();
                    if (!trimmed) return;
                    commitDialogueLines([...dialogueLines, trimmed], 'add dialogue line');
                    setNewDialogueLine('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#F3C454] hover:bg-[#F7D174] border border-[#2F503B] text-[#171C18] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus size={12} />
                  <span>Add</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2 border-t border-[#365B43]/60">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Turn</span>
                  <div className="flex items-center gap-1">
                    {[-90, -45, 45, 90].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          const nextRot = (Math.round((currentEntity.rotation + d) / 45) * 45 + 360) % 360;
                          store.updateEntity(currentEntity.id, `rotate ${d}°`, (ent) => ({
                            ...ent,
                            rotation: nextRot,
                          }));
                          if (keepToolAdjustments && (currentEntity.buildingBlock || currentEntity.kind === 'door')) {
                            setActiveBlockAdjustments((prev) => ({ ...prev, rotation: nextRot }));
                          }
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold"
                      >
                        {d > 0 ? `+${d}°` : `${d}°`}
                      </button>
                    ))}
                    <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3] ml-1">
                      {Math.round(currentEntity.rotation)}°
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={currentEntity.rotation}
                  onChange={(e) => {
                    const nextRot = Number(e.target.value);
                    store.updateEntity(currentEntity.id, 'rotate', (ent) => ({ ...ent, rotation: nextRot }), false);
                    if (keepToolAdjustments && (currentEntity.buildingBlock || currentEntity.kind === 'door')) {
                      setActiveBlockAdjustments((prev) => ({ ...prev, rotation: nextRot }));
                    }
                  }}
                  className="w-full accent-[#F3C454]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Elevation (Stack Y)</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">
                    {(currentEntity.elevationY ?? 0).toFixed(2)}m
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: '-2m', delta: -2 },
                    { label: '-0.5m', delta: -0.5 },
                    { label: '0m', delta: null },
                    { label: '+0.5m', delta: 0.5 },
                    { label: '+2m', delta: 2 },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() =>
                        store.updateEntity(currentEntity.id, 'change elevation', (ent) => ({
                          ...ent,
                          elevationY:
                            btn.delta === null
                              ? 0
                              : Number(Math.max(-4, (ent.elevationY ?? 0) + btn.delta).toFixed(2)),
                        }))
                      }
                      className="py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={-2}
                  max={8}
                  step={0.05}
                  value={currentEntity.elevationY ?? 0}
                  onChange={(e) =>
                    store.updateEntity(
                      currentEntity.id,
                      'fine elevation',
                      (ent) => ({ ...ent, elevationY: Number(e.target.value) }),
                      false
                    )
                  }
                  className="w-full accent-[#F3C454]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Size</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">{currentEntity.scale.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.4}
                  step={0.1}
                  value={currentEntity.scale}
                  onChange={(e) => {
                    const nextScale = Number(e.target.value);
                    store.updateEntity(currentEntity.id, 'resize', (ent) => ({ ...ent, scale: nextScale }), false);
                    if (keepToolAdjustments && (currentEntity.buildingBlock || currentEntity.kind === 'door')) {
                      setActiveBlockAdjustments((prev) => ({ ...prev, scale: nextScale }));
                    }
                  }}
                  className="w-full accent-[#2BB673]"
                />
              </div>
            </div>
          )}

          {/* Building Block Inspector */}
          {currentEntity.buildingBlock && (() => {
            const bb = currentEntity.buildingBlock!;
            const [baseW, baseH, baseD] = getBuildingShapeBaseSize(bb.shape);
            const curW = Number((baseW * (bb.scaleX ?? 1)).toFixed(2));
            const curH = Number((baseH * (bb.scaleY ?? 1)).toFixed(2));
            const curD = Number((baseD * (bb.scaleZ ?? 1)).toFixed(2));
            const patchBb = (label: string, patch: Partial<typeof bb>, recordUndo = true) => {
              store.updateEntity(
                currentEntity.id,
                label,
                (ent) => ({
                  ...ent,
                  buildingBlock: { ...(ent.buildingBlock ?? bb), ...patch },
                }),
                recordUndo
              );
              if (keepToolAdjustments) {
                if (patch.shape) setActiveBuildShape(patch.shape);
                if (patch.material) setActiveBuildMaterial(patch.material);
                setActiveBlockAdjustments((prev) => ({
                  ...prev,
                  ...(patch.scaleX !== undefined ? { scaleX: patch.scaleX } : {}),
                  ...(patch.scaleY !== undefined ? { scaleY: patch.scaleY } : {}),
                  ...(patch.scaleZ !== undefined ? { scaleZ: patch.scaleZ } : {}),
                  ...(patch.edgeWear !== undefined ? { edgeWear: patch.edgeWear } : {}),
                  ...(patch.archStyle !== undefined ? { archStyle: patch.archStyle } : {}),
                  ...(patch.windowStyle !== undefined ? { windowStyle: patch.windowStyle } : {}),
                  ...(patch.roofStyle !== undefined ? { roofStyle: patch.roofStyle } : {}),
                  ...(patch.roofMedievalTruss !== undefined ? { roofMedievalTruss: patch.roofMedievalTruss } : {}),
                  ...(patch.beamOrientation !== undefined ? { beamOrientation: patch.beamOrientation } : {}),
                  ...(patch.fenceStyle !== undefined ? { fenceStyle: patch.fenceStyle } : {}),
                }));
              }
            };
            const isWallLike =
              bb.shape === 'wallCube' || bb.shape === 'wallCubeHalf' || bb.shape === 'halfWall';
            return (
              <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
                    Building Block
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!keepToolAdjustments) toggleKeepToolAdjustments();
                        captureEntityIntoActiveTool(currentEntity);
                      }}
                      className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#F3C454]/20 border border-[#F3C454]/60 text-[#8A5B00] dark:text-[#F3C454]"
                    >
                      Use on Tool
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleKeepToolAdjustments()}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                        keepToolAdjustments
                          ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                      }`}
                    >
                      Keep: {keepToolAdjustments ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <select
                  value={bb.shape}
                  onChange={(e) => {
                    const nextShape = e.target.value as BuildingShapeId;
                    patchBb('change block shape', { shape: nextShape });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-semibold"
                >
                  {BUILDING_SHAPES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} — {s.blurb}
                    </option>
                  ))}
                </select>

                <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span>Dimensions</span>
                    <span className="tabular-nums text-[#8A5B00] dark:text-[#F3C454]">
                      {curW.toFixed(2)}×{curH.toFixed(2)}×{curD.toFixed(2)}m
                    </span>
                  </div>
                  {[
                    { label: 'Width (X)', val: curW, base: baseW, key: 'scaleX' },
                    { label: 'Height (Y)', val: curH, base: baseH, key: 'scaleY' },
                    { label: 'Length (Z)', val: curD, base: baseD, key: 'scaleZ' },
                  ].map((d) => (
                    <input
                      key={d.key}
                      type="range"
                      min={0.2}
                      max={6.0}
                      step={0.05}
                      value={d.val}
                      title={d.label}
                      onChange={(e) =>
                        patchBb(`resize ${d.label}`, { [d.key]: Number((Number(e.target.value) / d.base).toFixed(3)) }, false)
                      }
                      className="w-full accent-[#F3C454]"
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {BUILDING_MATERIALS.map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => patchBb('change block material', { material: mat.id })}
                      className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-bold border ${
                        bb.material === mat.id
                          ? 'border-[#2F503B] bg-[#F3C454] text-[#171C18]'
                          : 'border-[#365B43] bg-[#E6F0E4] dark:bg-[#1B2F23] text-slate-900 dark:text-[#EFE9DB]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-black/25 shrink-0"
                        style={{ backgroundColor: mat.swatch }}
                      />
                      <span className="truncate">{mat.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>

                {(isWallLike || bb.material === 'sandstone') && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span>Bevel &amp; Edge Erosion</span>
                      <span className="tabular-nums">
                        {Math.round((bb.edgeWear ?? 0) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={bb.edgeWear ?? (bb.material === 'sandstone' ? 0.35 : 0)}
                      onChange={(e) => patchBb('edge wear', { edgeWear: Number(e.target.value) }, false)}
                      className="w-full accent-[#F3C454]"
                    />
                  </label>
                )}

                {bb.shape === 'archway' && (
                  <div className="grid grid-cols-2 gap-1">
                    {(['arched', 'rectangular'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => patchBb('archway style', { archStyle: st })}
                        className={`py-1 rounded-lg text-[10px] font-bold capitalize border ${
                          (bb.archStyle ?? 'arched') === st
                            ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                            : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}

                {bb.shape === 'windowWall' && (
                  <div className="grid grid-cols-2 gap-1">
                    {(['open', 'barred', 'shuttered', 'paned'] as const).map((wId) => (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => patchBb('window style', { windowStyle: wId })}
                        className={`py-1 rounded-lg text-[10px] font-bold capitalize border ${
                          (bb.windowStyle ?? 'barred') === wId
                            ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                            : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                        }`}
                      >
                        {wId}
                      </button>
                    ))}
                  </div>
                )}

                {(bb.shape === 'roofAFrame' || bb.shape === 'roofSlope') && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'thatched', label: 'Thatched' },
                          { id: 'tiled', label: 'Tiled' },
                          { id: 'shingled', label: 'Shingled' },
                          { id: 'woodSlats', label: 'Wood Slats' },
                        ] as { id: RoofStyleId; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            patchBb('roof style', {
                              roofStyle: opt.id,
                              material: roofStyleToMaterial(opt.id),
                            })
                          }
                          className={`py-1 rounded-lg text-[10px] font-bold border ${
                            (bb.roofStyle ?? inferRoofStyleFromMaterial(bb.material)) === opt.id
                              ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
                      <span>Medieval Timber Truss</span>
                      <input
                        type="checkbox"
                        checked={bb.roofMedievalTruss !== false}
                        onChange={(e) => patchBb('roof truss', { roofMedievalTruss: e.target.checked })}
                        className="accent-[#2BB673]"
                      />
                    </label>
                  </div>
                )}

                {bb.shape === 'fence' && (
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'rail', label: 'Split Rail' },
                        { id: 'picket', label: 'Picket' },
                        { id: 'medieval', label: 'X-Brace' },
                      ] as { id: FenceStyleId; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchBb('fence style', { fenceStyle: opt.id })}
                        className={`py-1 rounded-lg text-[10px] font-bold border ${
                          (bb.fenceStyle ?? 'rail') === opt.id
                            ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                            : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {(bb.shape === 'beamLarge' || bb.shape === 'beamSmall' || bb.shape === 'plankTrim') && (
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'horizontal', label: 'Flat (0°)' },
                        { id: 'vertical', label: 'Upright (90°)' },
                        { id: 'diag45', label: 'Brace (+45°)' },
                        { id: 'diagNeg45', label: 'Brace (-45°)' },
                      ] as { id: BeamOrientation; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchBb('beam pose', { beamOrientation: opt.id })}
                        className={`py-1 rounded-lg text-[10px] font-bold border ${
                          (bb.beamOrientation ?? 'horizontal') === opt.id
                            ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                            : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Door Customizer */}
          {currentEntity.kind === 'door' && (() => {
            const dc = currentEntity.doorConfig;
            const patchDoor = (label: string, patch: Partial<DoorConfig>) => {
              store.updateEntity(currentEntity.id, label, (ent) => ({
                ...ent,
                doorConfig: { ...(ent.doorConfig ?? DEFAULT_DOOR_CONFIG), ...patch },
              }));
            };
            return (
              <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
                    Door Customizer
                  </span>
                  {!dc && (
                    <button
                      type="button"
                      onClick={() => patchDoor('enable modular door', {})}
                      className="px-2 py-0.5 rounded-lg bg-[#F3C454] border border-[#2F503B] text-[#171C18] text-[10px] font-extrabold"
                    >
                      Customize
                    </button>
                  )}
                </div>
                {dc && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={dc.frameShape}
                      onChange={(e) => patchDoor('door frame', { frameShape: e.target.value as DoorFrameShape })}
                      className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-semibold"
                    >
                      <option value="arched">Arched Frame</option>
                      <option value="rectangular">Rect Frame</option>
                    </select>
                    <select
                      value={dc.openMode}
                      onChange={(e) => patchDoor('door mode', { openMode: e.target.value as DoorOpenMode })}
                      className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-semibold"
                    >
                      <option value="hingedSide">Side Swing</option>
                      <option value="doubleSplit">Middle Split</option>
                      <option value="sliding">Sliding Up</option>
                    </select>
                    <select
                      value={dc.leafStyle}
                      onChange={(e) => patchDoor('door leaf', { leafStyle: e.target.value as DoorLeafStyle })}
                      className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-semibold"
                    >
                      <option value="rusticWood">Rustic Wood</option>
                      <option value="woodPlank">Wooden Plank</option>
                      <option value="solidMetal">Solid Iron</option>
                      <option value="ironBars">Metal Bars</option>
                      <option value="jailCage">Jail Cage</option>
                    </select>
                    <select
                      value={dc.slotStyle}
                      onChange={(e) => patchDoor('door slot', { slotStyle: e.target.value as DoorSlotStyle })}
                      className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-[11px] font-semibold"
                    >
                      <option value="none">Solid Leaf</option>
                      <option value="peepSlot">Peep Slot</option>
                      <option value="barredWindow">Barred Window</option>
                    </select>
                  </div>
                )}
              </div>
            );
          })()}

          {(currentEntity.kind === 'prop' || currentEntity.kind === 'checkpoint') && (
            <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
              <select
                value={currentEntity.propPreset ?? ''}
                onChange={(e) =>
                  store.updateEntity(currentEntity.id, 'change prop structure', (ent) => ({
                    ...ent,
                    propPreset: (e.target.value || undefined) as PropPresetId | undefined,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-semibold"
              >
                <option value="">Standard Prop</option>
                <option value="savePlinth">Save / Spawn Plinth (Blue Glow)</option>
                <option value="tavern">Woodland Tavern</option>
                <option value="cottage">Burrow Cottage</option>
                <option value="dock">Lakeside Dock</option>
                <option value="campfire">Campfire Ring</option>
                <option value="craftingBench">Crafting Bench</option>
                <option value="signpost">Trail Signpost</option>
                <option value="choppingLog">Chopping Log (Axe Splits)</option>
                <option value="pullLever">Pull Lever (Switch)</option>
                <option value="pullRope">Pull Rope (Bell / Gate)</option>
                <option value="bed">Cozy Bed (Sleep &amp; Heal)</option>
                <option value="earthMound">Earth Mound (Shovel Dig)</option>
                <option value="gardenPatch">Garden Patch (Water / Hoe / Rake)</option>
                <option value="leafPile">Autumn Leaf Pile (Sweep / Rake)</option>
                <option value="ramp">Timber Stunt Ramp</option>
                <option value="flightCube">Flight Bonus Cube</option>
                <option value="boostPad">Turbo Boost Pad</option>
                <option value="roadBarrier">Road Hazard Barrier</option>
                <option value="checkpointArch">Rally Checkpoint Arch</option>
              </select>

              {isSavePlinthEntity(currentEntity) && (
                <div className="p-2.5 rounded-xl bg-[#0EA5E9]/10 border border-[#38BDF8]/30 space-y-2">
                  <div className="text-[11px] font-extrabold text-[#0284C7] dark:text-[#38BDF8]">
                    Save / Spawn Plinth
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-[#949BB0] leading-snug">
                    Touching this plinth in Play mode saves progress and opens the World Map to fast-travel to any discovered plinth.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const existingId =
                        currentEntity.customAssetId ?? store.currentProject?.savePlinthAssetId;
                      const existingMeta = existingId
                        ? store.customAssets.find(
                            (a) => a.id === existingId && Boolean(a.objectRecipe)
                          )
                        : undefined;
                      if (existingMeta) {
                        if (!currentEntity.customAssetId) {
                          store.updateEntity(
                            currentEntity.id,
                            'link custom save plinth',
                            (ent) => ({
                              ...ent,
                              propPreset: 'savePlinth',
                              customAssetId: existingMeta.id,
                            }),
                            false
                          );
                        }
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
                        'link project save plinth asset',
                        (proj) => ({ ...proj, savePlinthAssetId: saved.id }),
                        false
                      );
                      store.updateEntity(
                        currentEntity.id,
                        'link entity save plinth asset',
                        (ent) => ({
                          ...ent,
                          propPreset: 'savePlinth',
                          customAssetId: saved.id,
                        }),
                        false
                      );
                      store.openObjectMaker(saved.id);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-[11px] font-extrabold transition-colors"
                  >
                    <Shapes size={13} />
                    <span>Modify Plinth in Object Editor</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {currentEntity.kind === 'fxEmitter' && (
            <FxEmitterInspector
              entity={currentEntity}
              store={store}
              onTriggerBurst={onTriggerFxBurst}
              onSaveToLibrary={onSaveEntityToFxLibrary}
            />
          )}

          {currentEntity.canopyTree && (
            <CanopyTreeInspector
              entity={currentEntity}
              store={store}
              onOpenStudio={() => store.openTreeMaker()}
              onOpenVertexPainter={() => store.setVertexPaintTarget(currentEntity.id)}
            />
          )}

          {currentEntity.platformerAddon && (
            <PlatformerModuleInspector store={store} entity={currentEntity} />
          )}

          {/* Roles & Logic (for characters) OR Material & Weathering (for props & buildings) */}
          {isChar ? (
            <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] space-y-2.5 border-2 border-[#365B43]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
                  Roles &amp; Logic
                </span>
                <span className="text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3] tabular-nums">
                  {currentEntity.cards.length} {currentEntity.cards.length === 1 ? 'rule' : 'rules'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'buddy', label: 'Buddy', accent: '#2BB673', Icon: Shield },
                    { id: 'enemy', label: 'Enemy', accent: '#F2545B', Icon: Skull },
                    { id: 'neutralSpeaker', label: 'Speaker', accent: '#F3C454', Icon: Users, darkText: true },
                    { id: 'neutralSilent', label: 'Silent', accent: '#64748B', Icon: UserX },
                  ] as const
                ).map((role) => {
                  const active = activeRole === role.id;
                  const RIcon = role.Icon;
                  const darkText = 'darkText' in role && role.darkText;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => applyCharacterRole(role.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        active
                          ? `${darkText ? 'text-[#171C18]' : 'text-white'} border-[#2F503B]`
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                      }`}
                      style={active ? { backgroundColor: role.accent } : undefined}
                    >
                      <RIcon size={12} />
                      <span>{role.label}</span>
                    </button>
                  );
                })}
              </div>

              {currentEntity.cards.length === 0 ? (
                <div className="px-2.5 py-2 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] text-[#3C5C47] dark:text-[#9CB0A3]">
                  No logic rules yet. Add a rule or open Logic Studio to customize behavior.
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto maker-scroll pr-0.5">
                  {currentEntity.cards.map((card, idx) => {
                    const enabled = card.isEnabled !== false;
                    return (
                      <div
                        key={card.id}
                        className={`flex items-start gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] ${
                          enabled
                            ? 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                            : 'bg-[#E6F0E4]/40 dark:bg-[#1B2F23]/40 border-[#365B43]/40 text-[#3C5C47] dark:text-[#9CB0A3] line-through opacity-70'
                        }`}
                      >
                        <span className="text-[10px] font-bold text-[#1D8A52] dark:text-[#F3C454] tabular-nums mt-0.5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="flex-1 min-w-0 leading-snug break-words">
                          {ruleSentence(card)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            store.updateEntity(currentEntity.id, 'toggle rule', (ent) => ({
                              ...ent,
                              cards: ent.cards.map((c) =>
                                c.id === card.id ? { ...c, isEnabled: !enabled } : c
                              ),
                            }))
                          }
                          title={enabled ? 'Pause rule' : 'Enable rule'}
                          className={`p-1 rounded shrink-0 ${
                            enabled
                              ? 'text-[#2BB673] hover:bg-[#2BB673]/15'
                              : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:bg-black/10'
                          }`}
                        >
                          <Power size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            store.updateEntity(currentEntity.id, 'delete rule', (ent) => ({
                              ...ent,
                              cards: ent.cards.filter((c) => c.id !== card.id),
                            }))
                          }
                          title="Delete rule"
                          className="p-1 rounded text-[#3C5C47] dark:text-[#9CB0A3] hover:text-[#F2545B] hover:bg-[#F2545B]/10 shrink-0"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => store.addEmptyCard(currentEntity.id)}
                className="w-full py-1.5 px-2 rounded-lg bg-[#2BB673]/20 hover:bg-[#2BB673]/30 border border-[#2BB673]/60 text-[#146C43] dark:text-[#6EE7B7] text-[11px] font-bold inline-flex items-center justify-center gap-1"
              >
                <Plus size={12} />
                <span>Add Rule</span>
              </button>
            </div>
          ) : (
            currentEntity.kind !== 'fxEmitter' && currentEntity.kind !== 'light' && (
              <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
                    Material &amp; Weathering
                  </span>
                  {currentEntity.materialVariant && (
                    <button
                      type="button"
                      onClick={() =>
                        store.updateEntity(currentEntity.id, 'reset material', (ent) => ({
                          ...ent,
                          materialVariant: undefined,
                        }))
                      }
                      className="text-[10px] font-bold text-[#1D8A52] dark:text-[#F3C454] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>Tint Color</span>
                  <input
                    type="color"
                    value={currentEntity.materialVariant?.colorHex ?? '#ffffff'}
                    onChange={(e) =>
                      store.updateEntity(
                        currentEntity.id,
                        'tint material',
                        (ent) => ({
                          ...ent,
                          materialVariant: { ...ent.materialVariant, colorHex: e.target.value },
                        }),
                        false
                      )
                    }
                    className="w-7 h-6 rounded border border-[#365B43] bg-transparent cursor-pointer"
                  />
                </div>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Wear Intensity</span>
                    <span className="tabular-nums">
                      {Math.round((currentEntity.materialVariant?.wearFactor ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={currentEntity.materialVariant?.wearFactor ?? 0}
                    onChange={(e) =>
                      store.updateEntity(
                        currentEntity.id,
                        'adjust wear factor',
                        (ent) => ({
                          ...ent,
                          materialVariant: { ...ent.materialVariant, wearFactor: Number(e.target.value) },
                        }),
                        false
                      )
                    }
                    className="w-full accent-[#F3C454]"
                  />
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {WEATHERING_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        store.updateEntity(currentEntity.id, 'weathering preset', (ent) => ({
                          ...ent,
                          materialVariant: {
                            ...ent.materialVariant,
                            weathering: preset.id,
                            weatheringIntensity: ent.materialVariant?.weatheringIntensity ?? 0.65,
                          },
                        }))
                      }
                      className={`py-1 px-1 rounded-lg text-[9px] font-bold truncate border ${
                        (currentEntity.materialVariant?.weathering ?? 'none') === preset.id
                          ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          )}

          {/* Contextual Actions */}
          <div className="pt-2 border-t border-[#365B43]/60 space-y-1.5">
            {(currentEntity.kind === 'npc' || currentEntity.kind === 'baddie' || currentEntity.kind === 'sign') && (
              <button
                type="button"
                onClick={() => onOpenChatBubbleForEntity(currentEntity.id)}
                className="w-full py-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-xs font-bold text-[#0EA5E9] dark:text-[#38BDF8] hover:bg-[#38BDF8]/25 inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle size={13} />
                <span>Customize Chat Bubble</span>
              </button>
            )}

            {currentEntity.kind !== 'fxEmitter' && (
              <button
                type="button"
                onClick={() => store.setVertexPaintTarget(currentEntity.id)}
                className="w-full py-2 rounded-xl bg-[#EC4899]/15 border border-[#EC4899]/40 text-xs font-bold text-[#EC4899] hover:bg-[#EC4899]/25 inline-flex items-center justify-center gap-1.5"
              >
                <Paintbrush size={13} />
                <span>Vertex Paint &amp; Degrade</span>
              </button>
            )}

            {currentEntity.buildingBlock && (
              <button
                type="button"
                disabled={savingBuildingAsset}
                onClick={async () => {
                  if (savingBuildingAsset || !currentEntity.buildingBlock) return;
                  setSavingBuildingAsset(true);
                  let rawGrp: ReturnType<typeof buildBuildingBlockMesh> | null = null;
                  let thumbGrp: ReturnType<typeof buildBuildingBlockMesh> | null = null;
                  try {
                    rawGrp = buildBuildingBlockMesh(currentEntity.buildingBlock, 1, 0);
                    const buffer = await exportObjectGroupToGlbBuffer(rawGrp);
                    thumbGrp = buildBuildingBlockMesh(currentEntity.buildingBlock, 1, 0);
                    if (currentEntity.vertexPaintStrokes?.length) {
                      applyVertexPaintStrokesToObject(thumbGrp, currentEntity.vertexPaintStrokes);
                    }
                    const thumbnailOverride = await renderObject3DThumbnail(thumbGrp);
                    await store.saveGeneratedAsset({
                      name: currentEntity.name,
                      category: 'building',
                      buffer,
                      buildingBlock: JSON.parse(JSON.stringify(currentEntity.buildingBlock)),
                      vertexPaintStrokes: currentEntity.vertexPaintStrokes,
                      thumbnailOverride,
                      keepMetricScale: true,
                    });
                    setSavedBuildingAssetNote(`Saved "${currentEntity.name}"`);
                    window.setTimeout(() => setSavedBuildingAssetNote(null), 2400);
                  } finally {
                    if (rawGrp) disposeObject3D(rawGrp);
                    if (thumbGrp) disposeObject3D(thumbGrp);
                    setSavingBuildingAsset(false);
                  }
                }}
                className="w-full py-2 rounded-xl bg-[#F3C454]/20 border border-[#F3C454]/60 text-xs font-extrabold text-[#8A5B00] dark:text-[#F3C454] hover:bg-[#F3C454]/30 inline-flex items-center justify-center gap-1.5"
              >
                <Save size={13} />
                <span>
                  {savingBuildingAsset ? 'Saving Block…' : savedBuildingAssetNote ?? 'Save Block to Buildings'}
                </span>
              </button>
            )}

            {selectedEntityCustom && (
              <button
                type="button"
                onClick={() => {
                  if (selectedEntityCustom.category === 'plant') store.openPlantMaker(selectedEntityCustom.id);
                  else if (selectedEntityCustom.category === 'character') store.openCharacterMaker(selectedEntityCustom.id);
                  else if (selectedEntityCustom.category === 'tree') store.openTreeMaker(selectedEntityCustom.id);
                  else store.openObjectMaker(selectedEntityCustom.id);
                }}
                className="w-full py-2 rounded-xl bg-[#F3C454] hover:bg-[#F7D174] border-2 border-[#2F503B] text-[#171C18] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                {selectedEntityCustom.category === 'character' ? <User size={13} /> : <Shapes size={13} />}
                <span>Edit Source in Maker</span>
              </button>
            )}

            {(currentEntity.monsterConfig ||
              (!selectedEntityCustom && (currentEntity.kind === 'baddie' || currentEntity.kind === 'npc'))) && (
              <button
                type="button"
                onClick={() =>
                  store.openMonsterMaker({
                    entityId: currentEntity.id,
                    blueprint: currentEntity.monsterConfig ?? undefined,
                  })
                }
                className="w-full py-2 rounded-xl bg-[#EC4899]/15 border border-[#EC4899]/40 text-[#EC4899] hover:bg-[#EC4899]/25 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles size={13} />
                <span>
                  {currentEntity.monsterConfig
                    ? 'Edit in Creature Maker'
                    : 'Make Creature (4/6/8 Legs)'}
                </span>
              </button>
            )}

            {currentEntity.kind !== 'fxEmitter' && (envType === 'openWorld' || envType === 'castle') && (
              <button
                type="button"
                onClick={() => {
                  if (currentEntity.customAssetId) {
                    onAddVistaItem('custom', currentEntity.customAssetId, currentEntity.name);
                    return;
                  }
                  const lower = currentEntity.name.toLowerCase();
                  const mappedKind: VistaPropKind = lower.includes('pine')
                    ? 'pineCluster'
                    : lower.includes('birch')
                    ? 'birchCluster'
                    : lower.includes('tree') || lower.includes('oak')
                    ? 'oakCluster'
                    : lower.includes('tower') || lower.includes('castle') || lower.includes('ruin')
                    ? 'castleRuins'
                    : lower.includes('mountain') || lower.includes('peak')
                    ? 'mountain'
                    : 'boulderRidge';
                  onAddVistaItem(mappedKind, undefined, currentEntity.name);
                }}
                className="w-full py-2 rounded-xl bg-[#2BB673]/20 border border-[#2BB673]/50 text-xs font-bold text-[#146C43] dark:text-[#6EE7B7] hover:bg-[#2BB673]/30 inline-flex items-center justify-center gap-1.5"
              >
                <Mountain size={13} />
                <span>Place Copy on Distant Horizon</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => store.deleteEntity(currentEntity.id)}
              className="w-full py-2 rounded-xl bg-[#F2545B]/15 border border-[#F2545B]/40 text-[11px] font-bold text-[#F2545B] hover:bg-[#F2545B]/25 inline-flex items-center justify-center gap-1"
            >
              <Trash2 size={12} />
              <span>Delete</span>
            </button>
          </div>
        </>
        );
      })() : showBuildingPlacementInspector ? (
        (() => {
          const isDoorTool = activeBuildShape === 'door' || activeBuildShape === 'rusticDoor';
          const [baseW, baseH, baseD] = isDoorTool
            ? [2.0, 2.4, 0.7]
            : getBuildingShapeBaseSize(activeBuildShape);
          const curW = Number((baseW * activeBlockAdjustments.scaleX).toFixed(2));
          const curH = Number((baseH * activeBlockAdjustments.scaleY).toFixed(2));
          const curD = Number((baseD * activeBlockAdjustments.scaleZ).toFixed(2));
          return (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Box size={15} className="text-[#F3C454]" />
                  <h2 className="text-sm font-extrabold">Building Placement</h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleKeepToolAdjustments()}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                    keepToolAdjustments
                      ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                  }`}
                >
                  Keep: {keepToolAdjustments ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
                <div className="text-[11px] font-bold text-[#8A5B00] dark:text-[#F3C454] tabular-nums">
                  Preview: {curW.toFixed(2)}×{curH.toFixed(2)}×{curD.toFixed(2)}m @{' '}
                  {Math.round(activeBlockAdjustments.rotation)}°
                </div>
                {[
                  { label: 'Width (X)', val: curW, base: baseW, key: 'scaleX' },
                  { label: 'Height (Y)', val: curH, base: baseH, key: 'scaleY' },
                  { label: 'Length (Z)', val: curD, base: baseD, key: 'scaleZ' },
                ].map((d) => (
                  <label key={d.key} className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>{d.label}</span>
                      <span className="tabular-nums">{d.val.toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={6.0}
                      step={0.05}
                      value={d.val}
                      onChange={(e) => {
                        if (!keepToolAdjustments) toggleKeepToolAdjustments();
                        setActiveBlockAdjustments((prev) => ({
                          ...prev,
                          [d.key]: Number((Number(e.target.value) / d.base).toFixed(3)),
                        }));
                      }}
                      className="w-full accent-[#F3C454]"
                    />
                  </label>
                ))}
                <div className="grid grid-cols-4 gap-1 pt-1">
                  {[-90, -45, 45, 90].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => {
                        if (!keepToolAdjustments) toggleKeepToolAdjustments();
                        setActiveBlockAdjustments((prev) => ({
                          ...prev,
                          rotation: (Math.round((prev.rotation + delta) / 45) * 45 + 360) % 360,
                        }));
                      }}
                      className="py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-bold"
                    >
                      {delta > 0 ? `+${delta}°` : `${delta}°`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
                <div className="flex items-center justify-between">
                  <FieldLabel text="Curve Placement" />
                  <button
                    type="button"
                    onClick={() => setCurveGuideEnabled((v) => !v)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                      curveGuideEnabled
                        ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                    }`}
                  >
                    {curveGuideEnabled ? 'Active' : 'Enable'}
                  </button>
                </div>
                {curveGuideEnabled && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-1">
                      {(['arc', 'sCurve', 'semiCircle', 'circle', 'free'] as CurveGuidePresetId[]).map(
                        (p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => applyBuildingCurvePreset(p)}
                            className={`py-1 rounded-lg text-[10px] font-bold border ${
                              buildingCurve.preset === p
                                ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                                : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}
                    </div>
                    {buildingCurve.preset !== 'free' ? (
                      <>
                        <label className="block space-y-0.5 text-[10px] font-semibold">
                          <span>Span ({curveSpan}m)</span>
                          <input
                            type="range"
                            min={4}
                            max={28}
                            value={curveSpan}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setCurveSpan(v);
                              applyBuildingCurvePreset(buildingCurve.preset, v, curveBend);
                            }}
                            className="w-full accent-[#2BB673]"
                          />
                        </label>
                        <label className="block space-y-0.5 text-[10px] font-semibold">
                          <span>Bend ({curveBend.toFixed(1)}m)</span>
                          <input
                            type="range"
                            min={-10}
                            max={10}
                            step={0.5}
                            value={curveBend}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setCurveBend(v);
                              applyBuildingCurvePreset(buildingCurve.preset, curveSpan, v);
                            }}
                            className="w-full accent-[#2BB673]"
                          />
                        </label>
                      </>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setCurvePickMode((v) => !v)}
                          className={`flex-1 py-1 rounded-lg text-[10px] font-extrabold border ${
                            curvePickMode
                              ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                          }`}
                        >
                          {curvePickMode ? 'Clicking Terrain…' : 'Pick Points'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBuildingCurve((p) => ({ ...p, points: [] }))}
                          className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[10px] font-bold"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={2}
                        max={36}
                        value={curveBlockCount}
                        onChange={(e) =>
                          setCurveBlockCount(Math.max(2, Math.min(36, Number(e.target.value) || 2)))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-xs font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (buildingCurve.points.length < 2) return;
                          const len = computeCurveLength(buildingCurve);
                          setCurveBlockCount(
                            Math.max(2, Math.min(36, Math.round(len / Math.max(0.4, placementGhostSize[0]))))
                          );
                        }}
                        className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[10px] font-bold"
                      >
                        Auto-Fit
                      </button>
                      <button
                        type="button"
                        disabled={buildingCurve.points.length < 2}
                        onClick={handleStampBuildingCurveBlocks}
                        className="flex-1 py-1 rounded-lg bg-[#2BB673] border border-[#2F503B] disabled:opacity-40 text-[#0D1A12] text-[10px] font-extrabold"
                      >
                        Stamp {curveBlockCount}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()
      ) : domain === 'platformerKit' ? (
        <div className="space-y-3">
          <SideScrollerStyleInspector store={store} level={currentLevel} />
          <PlatformerMovementInspector store={store} level={currentLevel} />
        </div>
      ) : domain === 'particleFx' ? (
        (() => {
          const customCount = allFxTemplates.filter((t) => t.isCustom).length;
          const catTabs: FxLibraryCategory[] = [
            'all',
            'fireHeat',
            'weather',
            'magic',
            'nature',
            'critters',
            ...(customCount > 0 ? (['custom'] as FxLibraryCategory[]) : []),
          ];
          const filteredFx = allFxTemplates.filter(
            (t) => fxCategoryFilter === 'all' || t.category === fxCategoryFilter
          );
          return (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-[#F3C454]" />
                  <h2 className="text-sm font-extrabold">Particle FX</h2>
                </div>
                <button
                  type="button"
                  onClick={() => store.setShowingFxLibrary(!store.showingFxLibrary)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border ${
                    store.showingFxLibrary
                      ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                  }`}
                >
                  {store.showingFxLibrary ? 'Hide Bottom Dock' : 'Open Dock'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {catTabs.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFxCategoryFilter(cat)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      fxCategoryFilter === cat
                        ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3]'
                    }`}
                  >
                    {FX_LIBRARY_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                {filteredFx.map((tpl) => {
                  const armed = placeFxTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(FX_DRAG_MIME, tpl.id);
                        e.dataTransfer.setData('text/plain', tpl.id);
                        e.dataTransfer.effectAllowed = 'copy';
                        onDragStartFxTemplate?.(tpl);
                      }}
                      onDragEnd={() => onDragEndFxTemplate?.()}
                      className={`p-2 rounded-xl border-2 transition-all cursor-grab active:cursor-grabbing ${
                        armed
                          ? 'bg-[#F3C454]/15 border-[#F3C454]'
                          : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43] hover:border-[#F3C454]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectPlaceFxTemplate?.(armed ? null : tpl)}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left"
                        >
                          <span
                            className="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-white"
                            style={{
                              background: `linear-gradient(135deg, ${tpl.accentHex}, ${tpl.secondaryHex})`,
                            }}
                          >
                            <Sparkles size={12} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate">{tpl.name}</div>
                            <div className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] truncate">
                              {armed ? 'Click ground in 3D to drop' : tpl.summary}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickPlaceFxCenter?.(tpl)}
                          title={`Drop ${tpl.name} into center of scene`}
                          className="px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] hover:bg-[#F3C454] hover:border-[#2F503B] hover:text-[#171C18] text-[10px] font-extrabold shrink-0"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()
      ) : (
        <MakerCard padding="p-4" className="!bg-[#D1E2CE] dark:!bg-[#0F1C14] !border-2 !border-[#365B43] space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-[#F3C454]" />
            <h3 className="text-sm font-extrabold">World Job Inspector</h3>
          </div>
          <p className="text-xs text-[#3C5C47] dark:text-[#9CB0A3] leading-relaxed">
            Click any character, chest, door, lake, cave, or trail in the scene (or pick a job from the left panel) to inspect its contextual tools here.
          </p>
          <div className="text-[11px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3] pt-1 tabular-nums">
            <span className="text-[#1D8A52] dark:text-[#F3C454]">{currentLevel.entities.length} objects</span>
            <span> · </span>
            <span className="text-[#2BB673]">{(terrain.waterBodies ?? []).length} water</span>
            <span> · </span>
            <span className="text-[#F3C454]">{(terrain.caves ?? []).length} caves</span>
          </div>
        </MakerCard>
      )}
    </aside>
  );
};

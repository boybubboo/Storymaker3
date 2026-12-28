import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Focus,
  FolderOpen,
  Lightbulb,
  LightbulbOff,
  Link2,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  User,
  Video,
} from 'lucide-react';
import type {
  StoryAttachJoint,
  StoryBeatMarker,
  StoryLeftTab,
  StorySavedSetPreset,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  formatFrameTimecode,
  STORY_ATTACH_JOINTS,
  type StoryModifyContext,
} from '../storyHelpers';
import { buildCameraTimelineSpans } from '../storyCameraTimeline';
import type { AssetCategoryTab } from './StoryLeftShared';

type SceneFilterKind = 'all' | 'character' | 'prop' | 'fx' | 'light' | 'camera';

export interface StoryLeftSceneTabProps {
  sceneState: StorySceneState;
  selectedIds: string[];
  modifyContext: StoryModifyContext;
  onChangeTab: (tab: StoryLeftTab) => void;
  onChangeAssetTab: (tab: AssetCategoryTab) => void;
  onSelectAndFocus: (
    id: string,
    kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera',
    shouldFocus?: boolean
  ) => void;
  onToggleVisibility: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onToggleShowCameraIcons?: () => void;
  onToggleShowLightIcons?: () => void;
  onToggleLock: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onDeleteSceneEntity: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onAttachPropToParent: (
    propId: string,
    parentItemId: string | null,
    attachJoint?: StoryAttachJoint
  ) => void;
  onAddLight: (kind?: 'directional' | 'point') => void;
  onAddLightShaft?: () => void;
  onAddCamera: () => void;
  onSwitchToCamera: (camId: string) => void;
  onResetStudioCamera?: () => void;
  switchLiveOnAdd?: boolean;
  onToggleSwitchLiveOnAdd?: () => void;
  onAddBeatAtPlayhead: () => void;
  onJumpToBeat: (beat: StoryBeatMarker) => void;
  onSelectBeat: (beatId: string) => void;
  savedSets?: StorySavedSetPreset[];
  onSaveStorySet?: (name: string) => void;
  onLoadStorySet?: (setId: string, clearAnimation?: boolean) => void;
  onDeleteStorySet?: (setId: string) => void;
  onResetAnimationKeepSet?: () => void;
  onToggleSoloLight?: (lightId: string) => void;
}

export const StoryLeftSceneTab: React.FC<StoryLeftSceneTabProps> = ({
  sceneState,
  selectedIds,
  modifyContext,
  onChangeTab,
  onChangeAssetTab,
  onSelectAndFocus,
  onToggleVisibility,
  onToggleShowCameraIcons,
  onToggleShowLightIcons,
  onToggleLock,
  onDeleteSceneEntity,
  onAttachPropToParent,
  onAddLight,
  onAddLightShaft,
  onAddCamera,
  onSwitchToCamera,
  onResetStudioCamera,
  switchLiveOnAdd = false,
  onToggleSwitchLiveOnAdd,
  onAddBeatAtPlayhead,
  onJumpToBeat,
  onSelectBeat,
  savedSets = [],
  onSaveStorySet,
  onLoadStorySet,
  onDeleteStorySet,
  onResetAnimationKeepSet,
  onToggleSoloLight,
}) => {
  const [sceneFilter, setSceneFilter] = useState<SceneFilterKind>('all');
  const [sceneSearch, setSceneSearch] = useState('');
  const [dragPropId, setDragPropId] = useState<string | null>(null);
  const [dropCharId, setDropCharId] = useState<string | null>(null);
  const [setsOpen, setSetsOpen] = useState(true);
  const [newSetName, setNewSetName] = useState('');

  const sceneQ = sceneSearch.trim().toLowerCase();
  const characters = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'character' &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ]
  );

  const props = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'object' &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ]
  );

  const unattachedProps = useMemo(
    () => props.filter((p) => !p.parentItemId),
    [props]
  );

  const fxItems = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'fx' &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ]
  );

  const unattachedFxItems = useMemo(
    () => fxItems.filter((f) => !f.parentItemId),
    [fxItems]
  );

  const attachableTargets = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'character' || i.kind === 'object'),
    [sceneState.items]
  );

  const lights = useMemo(
    () =>
      (sceneState.lights ?? []).filter(
        (l) => !sceneQ || l.name.toLowerCase().includes(sceneQ)
      ),
    [sceneState.lights, sceneQ]
  );

  const lightShafts = useMemo(
    () =>
      (sceneState.lightShafts ?? []).filter(
        (s) => !sceneQ || s.name.toLowerCase().includes(sceneQ)
      ),
    [sceneState.lightShafts, sceneQ]
  );

  const cameras = useMemo(
    () =>
      sceneState.cameras.filter(
        (c) => !sceneQ || c.name.toLowerCase().includes(sceneQ)
      ),
    [sceneState.cameras, sceneQ]
  );

  const cameraShotStatus = useMemo(() => {
    const map = new Map<string, string>();
    const cueCounts = new Map<string, number>();
    const moveCounts = new Map<string, number>();

    for (const cue of sceneState.cameraLookCues ?? []) {
      if (cue.kind === 'camera' && cue.cameraId) {
        cueCounts.set(cue.cameraId, (cueCounts.get(cue.cameraId) ?? 0) + 1);
      }
    }

    const { spans } = buildCameraTimelineSpans(
      sceneState.cameraLookCues,
      sceneState.cameras
    );
    for (const span of spans) {
      if (span.isMoving) {
        moveCounts.set(span.cameraId, (moveCounts.get(span.cameraId) ?? 0) + 1);
      }
    }

    for (const cam of sceneState.cameras) {
      const cues = cueCounts.get(cam.id) ?? 0;
      const moves = moveCounts.get(cam.id) ?? 0;
      if (cues === 0) {
        map.set(cam.id, 'Not keyed yet');
      } else if (moves > 0) {
        map.set(cam.id, `Keyed · ${moves} move${moves === 1 ? '' : 's'}`);
      } else {
        map.set(cam.id, cues > 1 ? `Keyed · Static (${cues} keys)` : 'Keyed · Static');
      }
    }
    return map;
  }, [sceneState.cameraLookCues, sceneState.cameras]);

  const renderItemRow = (
    id: string,
    kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera',
    label: string,
    sub: string,
    icon: React.ReactNode,
    visible: boolean,
    locked: boolean,
    opts?: {
      indented?: boolean;
      canDelete?: boolean;
      isCharacterDropTarget?: boolean;
      propItem?: StorySceneItem;
      camIsLive?: boolean;
      onCamView?: () => void;
      isSolo?: boolean;
      onToggleSolo?: () => void;
    }
  ) => {
    const isSelected = selectedIds.includes(id);
    const isDropOver = opts?.isCharacterDropTarget && dropCharId === id;
    const isLiveCam = Boolean(opts?.camIsLive);

    return (
      <div
        key={id}
        draggable={Boolean(opts?.propItem)}
        onDragStart={(e) => {
          if (!opts?.propItem) return;
          setDragPropId(opts.propItem.id);
          e.dataTransfer.setData('text/plain', opts.propItem.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragPropId(null);
          setDropCharId(null);
        }}
        onDragOver={(e) => {
          if (!opts?.isCharacterDropTarget || !dragPropId) return;
          e.preventDefault();
          setDropCharId(id);
        }}
        onDragLeave={() => {
          if (dropCharId === id) setDropCharId(null);
        }}
        onDrop={(e) => {
          if (!opts?.isCharacterDropTarget || !dragPropId) return;
          e.preventDefault();
          onAttachPropToParent(dragPropId, id, 'rightHand');
          setDragPropId(null);
          setDropCharId(null);
        }}
        onClick={() => onSelectAndFocus(id, kind)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onSelectAndFocus(id, kind);
        }}
        className={`group px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
          opts?.indented ? 'ml-5' : ''
        } ${
          isDropOver
            ? 'bg-[#5A8770]/22 border-[#5A8770]'
            : isLiveCam && isSelected
            ? 'bg-[#6398B5]/18 border-[#6398B5] shadow-[inset_3px_0_0_#6398B5] text-slate-900 dark:text-[#ECEFEA]'
            : isLiveCam
            ? 'bg-[#6398B5]/12 border-[#6398B5]/80 shadow-[inset_3px_0_0_#6398B5] text-slate-900 dark:text-[#ECEFEA]'
            : isSelected
            ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
            : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
        }`}
      >
        <span
          className={`shrink-0 ${
            isLiveCam ? 'text-[#3F6B82] dark:text-[#6398B5]' : 'text-[#856A28] dark:text-[#DEC37E]'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-extrabold truncate leading-tight text-slate-900 dark:text-[#ECEFEA]">
              {label}
            </span>
            {isLiveCam && (
              <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-[#6398B5]/20 border border-[#6398B5]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#3F6B82] dark:text-[#8EB6CD] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#6398B5]" />
                Live
              </span>
            )}
          </div>
          <div
            className={`text-[11px] font-medium truncate leading-tight ${
              isLiveCam ? 'text-[#3F6B82] dark:text-[#8EB6CD]' : 'text-slate-600 dark:text-[#9AA39C]'
            }`}
          >
            {sub}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {opts?.onCamView && !isLiveCam && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                opts.onCamView?.();
              }}
              className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border mr-0.5 bg-[#DCE3DA] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5] hover:text-[#3F6B82] dark:hover:text-[#8EB6CD]"
            >
              View
            </button>
          )}
          {opts?.onToggleSolo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                opts.onToggleSolo?.();
              }}
              title={opts.isSolo ? `Exit solo on ${label}` : `Solo ${label} (mute all other lights)`}
              aria-label={opts.isSolo ? `Exit solo on ${label}` : `Solo ${label}`}
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase border mr-0.5 ${
                opts.isSolo
                  ? 'bg-[#DEC37E] text-[#1A160B] border-[#B69A54]'
                  : 'bg-[#DCE3DA] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
              }`}
            >
              S
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectAndFocus(id, kind, true);
            }}
            title={`Frame ${label} in camera view`}
            aria-label={`Frame ${label} in camera view`}
            className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]"
          >
            <Focus size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(id, kind);
            }}
            title={
              kind === 'camera'
                ? visible
                  ? 'Hide camera icon in viewport'
                  : 'Show camera icon in viewport'
                : visible
                ? 'Hide'
                : 'Show'
            }
            aria-label={visible ? `Hide ${label}` : `Show ${label}`}
            className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]"
          >
            {visible ? <Eye size={13} /> : <EyeOff size={13} className="opacity-45" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock(id, kind);
            }}
            title={locked ? 'Unlock' : 'Lock transform'}
            aria-label={locked ? `Unlock ${label}` : `Lock ${label}`}
            className={`p-1 rounded-md transition-colors ${
              locked
                ? 'text-[#DEC37E]'
                : 'text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]'
            }`}
          >
            {locked ? <Lock size={13} /> : <Unlock size={13} className="opacity-65" />}
          </button>
          {opts?.canDelete !== false && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteSceneEntity(id, kind);
              }}
              title={`Delete ${label}`}
              aria-label={`Delete ${label}`}
              className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A]"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Search & Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#9AA39C]"
          />
          <input
            type="text"
            value={sceneSearch}
            onChange={(e) => setSceneSearch(e.target.value)}
            placeholder="Filter scene items..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-semibold text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-400 dark:placeholder:text-[#7E8881] focus:outline-none focus:border-[#DEC37E]"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'character', label: 'Characters' },
              { id: 'prop', label: 'Props' },
              { id: 'fx', label: `FX (${fxItems.length})` },
              { id: 'light', label: 'Lights' },
              { id: 'camera', label: 'Cameras' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSceneFilter(f.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                sceneFilter === f.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Characters + Attached Children */}
      {(sceneFilter === 'all' || sceneFilter === 'character') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Characters ({characters.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('character');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add
            </button>
          </div>

          {characters.length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              No characters in scene. Add one from ASSETS.
            </div>
          ) : (
            <div className="space-y-1.5">
              {characters.map((char) => {
                const children = sceneState.items.filter(
                  (p) =>
                    (p.kind === 'object' || p.kind === 'fx') &&
                    p.parentItemId === char.id &&
                    (!sceneQ || p.name.toLowerCase().includes(sceneQ))
                );
                return (
                  <div key={char.id} className="space-y-1">
                    {renderItemRow(
                      char.id,
                      'sceneItem',
                      char.name,
                      `Motion: ${char.animSlot} · ${children.length} attached`,
                      <User size={14} />,
                      char.visible,
                      Boolean(char.locked),
                      { isCharacterDropTarget: true }
                    )}
                    {children.map((child) => {
                      const jointLabel =
                        STORY_ATTACH_JOINTS.find((j) => j.id === (child.attachJoint ?? 'root'))
                          ?.label ?? 'Root';
                      return renderItemRow(
                        child.id,
                        'sceneItem',
                        child.name,
                        child.kind === 'fx'
                          ? `FX · Attached to ${jointLabel}`
                          : `Attached to ${jointLabel}`,
                        child.kind === 'fx' ? (
                          <Sparkles size={13} style={{ color: child.fxAccentHex ?? '#F3C454' }} />
                        ) : (
                          <Link2 size={13} />
                        ),
                        child.visible,
                        Boolean(child.locked),
                        { indented: true, propItem: child }
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Props */}
      {(sceneFilter === 'all' || sceneFilter === 'prop') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Props ({sceneFilter === 'prop' ? props.length : unattachedProps.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('prop');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add
            </button>
          </div>

          {(sceneFilter === 'prop' ? props : unattachedProps).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Drag props onto a character row above to attach, or add props from ASSETS.
            </div>
          ) : (
            <div className="space-y-1.5">
              {(sceneFilter === 'prop' ? props : unattachedProps).map((prop) => {
                const parentChar = prop.parentItemId
                  ? sceneState.items.find((c) => c.id === prop.parentItemId)
                  : null;
                return (
                  <div key={prop.id} className="space-y-1">
                    {renderItemRow(
                      prop.id,
                      'sceneItem',
                      prop.name,
                      parentChar ? `Attached: ${parentChar.name}` : prop.subtitle ?? 'Scene Prop',
                      <Box size={14} />,
                      prop.visible,
                      Boolean(prop.locked),
                      { propItem: prop }
                    )}
                    {sceneState.items.some((i) => i.kind === 'character') && (
                      <div className="pl-2 pr-1 flex items-center gap-1.5 text-[11px]">
                        <span className="text-slate-600 dark:text-[#9AA39C] font-semibold shrink-0">
                          Attach To:
                        </span>
                        <select
                          aria-label={`Attach ${prop.name} to parent`}
                          value={prop.parentItemId ?? ''}
                          onChange={(e) => {
                            const nextParent = e.target.value || null;
                            onAttachPropToParent(
                              prop.id,
                              nextParent,
                              nextParent ? prop.attachJoint ?? 'rightHand' : 'root'
                            );
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                        >
                          <option value="">World Ground (None)</option>
                          {sceneState.items
                            .filter((i) => i.kind === 'character')
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Particle FX */}
      {(sceneFilter === 'all' || sceneFilter === 'fx') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Particle FX ({sceneFilter === 'fx' ? fxItems.length : unattachedFxItems.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('fx');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add FX
            </button>
          </div>

          {(sceneFilter === 'fx' ? fxItems : unattachedFxItems).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Add fireflies, campfires, steam, birds, or storybook emotes from ASSETS → Particle FX.
            </div>
          ) : (
            <div className="space-y-1.5">
              {(sceneFilter === 'fx' ? fxItems : unattachedFxItems).map((fxItem) => {
                const parentTarget = fxItem.parentItemId
                  ? sceneState.items.find((t) => t.id === fxItem.parentItemId)
                  : null;
                const layerCount = fxItem.fxLayers?.length ?? 1;
                const subText = parentTarget
                  ? `Attached: ${parentTarget.name}`
                  : `${layerCount > 1 ? `${layerCount} layers · ` : ''}${fxItem.subtitle ?? 'Particle FX'}`;
                return (
                  <div key={fxItem.id} className="space-y-1">
                    {renderItemRow(
                      fxItem.id,
                      'sceneItem',
                      fxItem.name,
                      subText,
                      <Sparkles size={14} style={{ color: fxItem.fxAccentHex ?? '#DEC37E' }} />,
                      fxItem.visible,
                      Boolean(fxItem.locked),
                      { propItem: fxItem }
                    )}
                    {attachableTargets.length > 0 && (
                      <div className="pl-2 pr-1 flex items-center gap-1.5 text-[11px]">
                        <span className="text-slate-600 dark:text-[#9AA39C] font-semibold shrink-0">
                          Attach To:
                        </span>
                        <select
                          aria-label={`Attach ${fxItem.name} to character or prop`}
                          value={fxItem.parentItemId ?? ''}
                          onChange={(e) => {
                            const nextParent = e.target.value || null;
                            const targetObj = nextParent
                              ? sceneState.items.find((i) => i.id === nextParent)
                              : null;
                            onAttachPropToParent(
                              fxItem.id,
                              nextParent,
                              nextParent
                                ? targetObj?.kind === 'object'
                                  ? 'root'
                                  : fxItem.attachJoint ?? 'head'
                                : 'root'
                            );
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                        >
                          <option value="">World Space (None)</option>
                          {attachableTargets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.kind === 'character' ? `Character: ${t.name}` : `Prop: ${t.name}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Lights */}
      {(sceneFilter === 'all' || sceneFilter === 'light') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-1 px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Lights ({lights.length + lightShafts.length})
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {sceneState.look.soloLightId && onToggleSoloLight && (
                <button
                  type="button"
                  onClick={() => onToggleSoloLight(sceneState.look.soloLightId!)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  Exit Solo
                </button>
              )}
              {onToggleShowLightIcons && (
                <button
                  type="button"
                  onClick={onToggleShowLightIcons}
                  title={
                    sceneState.showLightIcons === false
                      ? 'Show light source icons when selected'
                      : 'Hide all light source icons (keeps lights shining)'
                  }
                  aria-label={
                    sceneState.showLightIcons === false
                      ? 'Show light source icons'
                      : 'Hide light source icons'
                  }
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border transition-colors ${
                    sceneState.showLightIcons === false
                      ? 'bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]'
                      : 'bg-[#E7ECE5] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                  }`}
                >
                  {sceneState.showLightIcons === false ? (
                    <>
                      <LightbulbOff size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                      <span>Icons Off</span>
                    </>
                  ) : (
                    <>
                      <Lightbulb size={11} />
                      <span>Icons</span>
                    </>
                  )}
                </button>
              )}
              {!lights.some((l) => l.kind === 'directional') && (
                <button
                  type="button"
                  onClick={() => onAddLight('directional')}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                  title="Add a directional Key Sun Light back into the scene"
                >
                  <Sun size={10} />
                  <span>+ Sun</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddLight('point')}
                className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
              >
                + Light
              </button>
              {onAddLightShaft && (
                <button
                  type="button"
                  onClick={onAddLightShaft}
                  className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
                  title="Add a movable volumetric light shaft to the scene"
                >
                  + Shaft
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            {lights.map((l) =>
              renderItemRow(
                l.id,
                'light',
                l.name,
                `${l.kind === 'directional' ? 'Sun (Directional)' : 'Point'} · ${l.intensity.toFixed(1)}`,
                l.kind === 'directional' ? (
                  <Sun size={14} className="text-[#DEC37E]" />
                ) : (
                  <Lightbulb size={14} />
                ),
                l.visible,
                Boolean(l.locked),
                {
                  canDelete: lights.length > 1,
                  isSolo: sceneState.look.soloLightId === l.id,
                  onToggleSolo: onToggleSoloLight ? () => onToggleSoloLight(l.id) : undefined,
                }
              )
            )}
            {lightShafts.map((s) => {
              const anchorName = s.anchorItemId
                ? sceneState.items.find((i) => i.id === s.anchorItemId)?.name
                : null;
              const modeLabel =
                s.sourceMode === 'customLine'
                  ? 'Custom Beam'
                  : anchorName
                  ? `Sun · ${anchorName}`
                  : 'Sun Shaft';
              return renderItemRow(
                s.id,
                'lightShaft',
                s.name,
                `${modeLabel} · ${s.intensity.toFixed(1)}`,
                <Sparkles size={14} style={{ color: s.color }} />,
                s.enabled,
                Boolean(s.locked),
                {
                  canDelete: true,
                }
              );
            })}
          </div>
        </section>
      )}

      {/* Cameras */}
      {(sceneFilter === 'all' || sceneFilter === 'camera') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Cameras ({cameras.length + 1})
            </span>
            <div className="flex items-center gap-1.5">
              {onToggleShowCameraIcons && (
                <button
                  type="button"
                  onClick={onToggleShowCameraIcons}
                  title={
                    sceneState.showCameraIcons !== true
                      ? 'Show selected camera icon in viewport'
                      : 'Hide camera icons in viewport'
                  }
                  aria-label={
                    sceneState.showCameraIcons !== true
                      ? 'Show selected camera icon in viewport'
                      : 'Hide camera icons in viewport'
                  }
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border transition-colors ${
                    sceneState.showCameraIcons === true
                      ? 'bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]'
                      : 'bg-[#E7ECE5] dark:bg-[#191E1B] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                  }`}
                >
                  {sceneState.showCameraIcons !== true ? (
                    <>
                      <EyeOff size={11} className="opacity-75" />
                      <span>Icons Off</span>
                    </>
                  ) : (
                    <>
                      <Eye size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                      <span>Icons On</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onAddCamera}
                className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
              >
                + Add Camera
              </button>
            </div>
          </div>

          {onToggleSwitchLiveOnAdd && (
            <button
              type="button"
              role="switch"
              aria-checked={switchLiveOnAdd}
              onClick={onToggleSwitchLiveOnAdd}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5]/60 flex items-center justify-between gap-2 transition-colors"
            >
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#CDD4CE]">
                Switch live on add
              </span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
                  switchLiveOnAdd
                    ? 'bg-[#6398B5] border-[#4A7C98]'
                    : 'bg-[#DCE3DA] dark:bg-[#191E1B] border-[#BAC4BB] dark:border-[#2C352F]'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                    switchLiveOnAdd ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          )}

          {(() => {
            const sc = sceneState.studioCamera;
            const isStudioMoved = Boolean(
              sc &&
                (Math.hypot(sc.position[0] - 4.8, sc.position[1] - 3.2, sc.position[2] - 6.2) > 0.08 ||
                  Math.hypot(sc.target[0], sc.target[1] - 0.85, sc.target[2]) > 0.08 ||
                  Math.abs((sc.fov ?? 45) - 45) > 0.5)
            );
            return (
              <div
                className={`group/studio w-full rounded-xl border flex items-center justify-between gap-1 transition-colors ${
                  sceneState.activeCameraId === 'studio'
                    ? 'bg-[#5A8770]/16 border-[#5A8770] shadow-[inset_3px_0_0_#5A8770]'
                    : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSwitchToCamera('studio')}
                  className="flex-1 min-w-0 px-2.5 py-2 flex items-center gap-2 text-left"
                >
                  <Video size={14} className="text-[#5A8770] dark:text-[#8BB59D] shrink-0" />
                  <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                    Studio Orbit
                  </span>
                  {sceneState.activeCameraId === 'studio' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-[#5A8770]/20 border border-[#5A8770]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D] shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#5A8770]" />
                      Live
                    </span>
                  )}
                </button>
                {isStudioMoved && onResetStudioCamera && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResetStudioCamera();
                    }}
                    title="Reset Studio Orbit to default view"
                    aria-label="Reset Studio Orbit to default view"
                    className="mr-1.5 p-1 rounded-lg text-slate-500 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#DEC37E] hover:bg-black/5 dark:hover:bg-white/10 opacity-0 group-hover/studio:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E]/70 transition-opacity duration-150 shrink-0"
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>
            );
          })()}

          <div className="space-y-1.5">
            {cameras.map((cam) =>
              renderItemRow(
                cam.id,
                'camera',
                cam.name,
                cameraShotStatus.get(cam.id) ?? 'Not keyed yet',
                <Camera size={14} />,
                cam.visible !== false && sceneState.showCameraIcons === true,
                Boolean(cam.locked),
                {
                  canDelete: cameras.length > 1,
                  camIsLive: sceneState.activeCameraId === cam.id,
                  onCamView: () => onSwitchToCamera(cam.id),
                }
              )
            )}
          </div>
        </section>
      )}

      {/* Story Beats / Shot Markers */}
      {sceneFilter === 'all' && (
        <section className="space-y-1.5 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#262E29]">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
              Story Beats ({(sceneState.beats ?? []).length})
            </span>
            <button
              type="button"
              onClick={onAddBeatAtPlayhead}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add Beat
            </button>
          </div>

          {(sceneState.beats ?? []).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Add Story Beats to mark key moments and jump between shots.
            </div>
          ) : (
            <div className="space-y-1">
              {[...(sceneState.beats ?? [])]
                .sort((a, b) => a.time - b.time)
                .map((beat) => {
                  const isSel =
                    modifyContext?.kind === 'beat' && modifyContext.beatId === beat.id;
                  const camLabel = beat.cameraId
                    ? beat.cameraId === 'studio'
                      ? 'Studio'
                      : sceneState.cameras.find((c) => c.id === beat.cameraId)?.name ?? 'Cam'
                    : null;
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      onClick={() => {
                        onJumpToBeat(beat);
                        onSelectBeat(beat.id);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#5A8770]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Flag size={12} className="text-[#5A8770] dark:text-[#8BB59D] shrink-0" />
                        <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          {beat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {camLabel && (
                          <span className="text-[10px] font-bold text-[#3F6B82] dark:text-[#6398B5]">
                            {camLabel}
                          </span>
                        )}
                        <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#9AA39C]">
                          {formatFrameTimecode(
                            beat.time,
                            sceneState.duration,
                            sceneState.fps ?? 30
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* Reusable Saved Sets & Cast Library */}
      {sceneFilter === 'all' && (onSaveStorySet || onResetAnimationKeepSet) && (
        <section className="space-y-2 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#262E29]">
          <button
            type="button"
            onClick={() => setSetsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-0.5 text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              {setsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span>Saved Sets ({savedSets.length})</span>
            </span>
          </button>

          {setsOpen && (
            <div className="space-y-2">
              {onSaveStorySet && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newSetName}
                    onChange={(e) => setNewSetName(e.target.value)}
                    placeholder="e.g. Forest Glade Set..."
                    className="min-w-0 flex-1 px-2.5 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-900 dark:text-[#ECEFEA] focus:border-[#DEC37E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = newSetName.trim() || `Set ${savedSets.length + 1}`;
                      onSaveStorySet(trimmed);
                      setNewSetName('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                    title="Snapshot current cast, rigged faces, props, cameras, and lighting"
                  >
                    <BookmarkPlus size={12} />
                    <span>Save Set</span>
                  </button>
                </div>
              )}

              {onResetAnimationKeepSet && (
                <button
                  type="button"
                  onClick={onResetAnimationKeepSet}
                  className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  title="Clear motion clips, keyframes & dialogue for a fresh episode while keeping cast, props, cameras & lights"
                >
                  <RotateCcw size={11} className="text-[#5A8770]" />
                  <span>New Episode (Keep Set, Clear Motion)</span>
                </button>
              )}

              {savedSets.length === 0 ? (
                <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                  Save your stage, rigged cast, cameras, and forest lighting once to reuse across episodes.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {savedSets.map((preset) => {
                    const castCount = preset.items.filter((i) => i.kind === 'character').length;
                    const propCount = preset.items.filter((i) => i.kind === 'object').length;
                    return (
                      <div
                        key={preset.id}
                        className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          {preset.thumbnailDataUrl ? (
                            <img
                              src={preset.thumbnailDataUrl}
                              alt={preset.name}
                              className="w-12 h-7 rounded-md object-cover border border-[#BAC4BB] dark:border-[#2C352F] shrink-0"
                            />
                          ) : (
                            <div
                              className="w-12 h-7 rounded-md border border-[#BAC4BB] dark:border-[#2C352F] shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${preset.look.skyColor}, #5A8770)`,
                              }}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                              {preset.name}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                              {castCount} cast · {propCount} props · {preset.cameras.length} cams
                            </div>
                          </div>
                          {onDeleteStorySet && (
                            <button
                              type="button"
                              onClick={() => onDeleteStorySet(preset.id)}
                              title="Delete saved set"
                              className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A] shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                        {onLoadStorySet && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLoadStorySet(preset.id, false)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                            >
                              <FolderOpen size={11} />
                              <span>Load Full</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onLoadStorySet(preset.id, true)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                              title="Load set & cast with a blank timeline for a new episode"
                            >
                              <RotateCcw size={10} />
                              <span>Load Blank Ep</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

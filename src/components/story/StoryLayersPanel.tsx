import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Merge,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { StoryAnimationLayer, StorySceneItem } from '../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import {
  BASE_LAYER_ID,
  getActiveTargetLayer,
  getNormalizedItemLayers,
  LAYER_MASK_OPTIONS,
} from './storyLayerCurveHelpers';

interface StoryLayersPanelProps {
  targetItem: StorySceneItem | null;
  selectedLayerId: string;
  onSelectLayer: (itemId: string, layerId: string) => void;
  onAddLayer: (itemId: string) => void;
  onDuplicateLayer: (itemId: string, layerId: string) => void;
  onMergeLayerDown: (itemId: string, layerId: string) => void;
  onFlattenAllLayers: (itemId: string) => void;
  onDeleteLayer: (itemId: string, layerId: string) => void;
  onUpdateLayer: (
    itemId: string,
    layerId: string,
    patch: Partial<StoryAnimationLayer>
  ) => void;
  onReorderLayers: (
    itemId: string,
    fromUpperIdx: number,
    toUpperIdx: number
  ) => void;
}

export const StoryLayersPanel: React.FC<StoryLayersPanelProps> = ({
  targetItem,
  selectedLayerId,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onMergeLayerDown,
  onFlattenAllLayers,
  onDeleteLayer,
  onUpdateLayer,
  onReorderLayers,
}) => {
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [dragUpperIdx, setDragUpperIdx] = useState<number | null>(null);
  const [dropUpperIdx, setDropUpperIdx] = useState<number | null>(null);

  const layers = useMemo(
    () => (targetItem ? getNormalizedItemLayers(targetItem) : []),
    [targetItem]
  );
  const activeTarget = useMemo(
    () => (targetItem ? getActiveTargetLayer(targetItem) : null),
    [targetItem]
  );

  // Upper layers live at indices 1..N in bottom-to-top stack order; render top-to-bottom above Base.
  const baseLayer = layers[0] ?? null;
  const upperLayersBottomToTop = layers.slice(1);
  const upperLayersTopToBottom = upperLayersBottomToTop
    .map((layer, bottomIdx) => ({ layer, upperIdx: bottomIdx }))
    .reverse();

  const resolvedSelId =
    layers.find((l) => l.id === selectedLayerId)?.id ??
    activeTarget?.id ??
    BASE_LAYER_ID;
  const selectedLayer = layers.find((l) => l.id === resolvedSelId) ?? baseLayer;
  const canMergeDown = Boolean(selectedLayer && !selectedLayer.isBase);
  const canFlatten = upperLayersBottomToTop.length > 0;
  const canDelete = Boolean(selectedLayer && !selectedLayer.isBase);

  if (!targetItem || targetItem.kind === 'audio') {
    return (
      <div className="p-3.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-700 dark:text-[#9AA39C] space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
          <Layers size={14} />
          <span>Animation Layers</span>
        </div>
        <p className="leading-relaxed">
          Select a character or prop in SCENE or the 3D viewport to stack non-destructive animation layers.
        </p>
      </div>
    );
  }

  const startRename = (layer: StoryAnimationLayer) => {
    if (layer.isBase) return;
    setEditingLayerId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = (layer: StoryAnimationLayer) => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== layer.name) {
      onUpdateLayer(targetItem.id, layer.id, { name: trimmed });
    }
    setEditingLayerId(null);
  };

  const renderLayerRow = (
    layer: StoryAnimationLayer,
    opts?: { upperIdx?: number }
  ) => {
    const isTarget = activeTarget?.id === layer.id;
    const isSelected = resolvedSelId === layer.id;
    const isEditing = editingLayerId === layer.id;
    const weightPct = Math.round((layer.weight ?? 1) * 100);
    const maskLabel =
      layer.mask !== 'fullBody'
        ? LAYER_MASK_OPTIONS.find((m) => m.id === layer.mask)?.label
        : null;
    const isDropTarget =
      typeof opts?.upperIdx === 'number' && dropUpperIdx === opts.upperIdx;

    return (
      <div
        key={layer.id}
        draggable={!layer.isBase && !isEditing}
        onDragStart={(e) => {
          if (layer.isBase || typeof opts?.upperIdx !== 'number') return;
          setDragUpperIdx(opts.upperIdx);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', layer.id);
        }}
        onDragOver={(e) => {
          if (layer.isBase || dragUpperIdx === null || typeof opts?.upperIdx !== 'number') return;
          e.preventDefault();
          setDropUpperIdx(opts.upperIdx);
        }}
        onDragLeave={() => {
          if (typeof opts?.upperIdx === 'number' && dropUpperIdx === opts.upperIdx) {
            setDropUpperIdx(null);
          }
        }}
        onDrop={(e) => {
          if (layer.isBase || dragUpperIdx === null || typeof opts?.upperIdx !== 'number') return;
          e.preventDefault();
          if (dragUpperIdx !== opts.upperIdx) {
            onReorderLayers(targetItem.id, dragUpperIdx, opts.upperIdx);
          }
          setDragUpperIdx(null);
          setDropUpperIdx(null);
        }}
        onDragEnd={() => {
          setDragUpperIdx(null);
          setDropUpperIdx(null);
        }}
        onClick={() => onSelectLayer(targetItem.id, layer.id)}
        className={`rounded-xl border-2 p-2.5 space-y-2 cursor-pointer transition-colors ${
          isDropTarget
            ? 'border-[#5A8770] bg-[#5A8770]/20'
            : isSelected || isTarget
            ? 'border-[#DEC37E] bg-[#DEC37E]/15 dark:bg-[#1D201A]'
            : 'border-[#BAC4BB] dark:border-[#2C352F] bg-[#E7ECE5]/80 dark:bg-[#161A17] hover:border-[#DEC37E]/60'
        } ${!layer.visible ? 'opacity-60' : ''}`}
      >
        {/* Row 1: Drag + Target + Name + Quick Toggles */}
        <div className="flex items-center gap-1.5">
          {!layer.isBase ? (
            <span
              title="Drag to reorder layer"
              className="text-slate-500 dark:text-[#9AA39C] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical size={13} />
            </span>
          ) : (
            <span
              title="Pinned Base layer"
              className="text-[#5A8770] shrink-0 px-0.5"
            >
              <Layers size={13} />
            </span>
          )}

          {/* Active Target Indicator */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectLayer(targetItem.id, layer.id);
            }}
            title={
              isTarget
                ? 'Active recording target for keyframes & pose edits'
                : 'Click to target this layer for new keyframes & edits'
            }
            className={`p-0.5 rounded shrink-0 transition-colors ${
              isTarget
                ? 'text-[#856A28] dark:text-[#DEC37E]'
                : 'text-slate-400 dark:text-[#6B756D] hover:text-[#DEC37E]'
            }`}
          >
            <CheckCircle2 size={15} strokeWidth={isTarget ? 2.6 : 1.8} />
          </button>

          {/* Name (Double-Click to rename upper layers) */}
          <div className="min-w-0 flex-1">
            {isEditing ? (
              <input
                type="text"
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => commitRename(layer)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename(layer);
                  if (e.key === 'Escape') setEditingLayerId(null);
                }}
                className="w-full px-2 py-0.5 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#DEC37E] text-xs font-extrabold focus:outline-none"
              />
            ) : (
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startRename(layer);
                }}
                title={layer.isBase ? 'Base layer (core motion & keys)' : 'Double-click to rename'}
                className="flex items-center gap-1.5 min-w-0"
              >
                <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                  {layer.name}
                </span>
                {layer.isBase && (
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#3D6A52] dark:text-[#8BB59D] shrink-0">
                    Core
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Blend Mode Toggle (Override / Additive) */}
          {!layer.isBase && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateLayer(targetItem.id, layer.id, {
                  blendMode: layer.blendMode === 'override' ? 'additive' : 'override',
                });
              }}
              title={
                layer.blendMode === 'override'
                  ? 'Override: replaces underlying layers (click for Additive)'
                  : 'Additive: adds offset on top of underlying layers (click for Override)'
              }
              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase whitespace-nowrap border ${
                layer.blendMode === 'additive'
                  ? 'bg-[#5A8770]/25 border-[#5A8770] text-[#2D4F3E] dark:text-[#8BB59D]'
                  : 'bg-[#F3F5F2] dark:bg-[#191E1B] border-[#BAC4BB] dark:border-[#2C352F] text-[#856A28] dark:text-[#DEC37E]'
              }`}
            >
              {layer.blendMode === 'additive' ? 'Add' : 'Ovr'}
            </button>
          )}

          {/* Solo Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateLayer(targetItem.id, layer.id, { solo: !layer.solo });
            }}
            title={layer.solo ? 'Unsolo layer' : 'Solo layer'}
            className={`w-6 h-6 rounded-lg text-[11px] font-black border flex items-center justify-center shrink-0 ${
              layer.solo
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]'
                : 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            S
          </button>

          {/* Visibility / Mute Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateLayer(targetItem.id, layer.id, { visible: !layer.visible });
            }}
            title={layer.visible ? 'Mute / hide layer' : 'Unmute / show layer'}
            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
              layer.visible
                ? 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-700 dark:text-[#D5DCD6] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                : 'bg-[#3A161A] text-[#FDA4AF] border-[#9F1239]'
            }`}
          >
            {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
        </div>

        {/* Row 2: Weight Slider + Meta Readout */}
        <div
          className="flex items-center gap-2 pl-1"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C] shrink-0">
            Weight
          </span>
          <input
            type="range"
            aria-label={`${layer.name} weight`}
            min={0}
            max={100}
            step={1}
            value={weightPct}
            onChange={(e) =>
              onUpdateLayer(targetItem.id, layer.id, {
                weight: Number(e.target.value) / 100,
              })
            }
            className="flex-1 min-w-0 accent-[#DEC37E] cursor-pointer"
          />
          <span className="w-9 text-right font-mono tabular-nums text-[11px] font-extrabold text-[#856A28] dark:text-[#DEC37E] shrink-0">
            {weightPct}%
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pl-1 text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
          <span className="truncate">
            {layer.keyframes.length} key{layer.keyframes.length === 1 ? '' : 's'}
            {maskLabel ? ` · ${maskLabel}` : ''}
          </span>
          {isTarget && (
            <span className="text-[#856A28] dark:text-[#DEC37E] font-extrabold uppercase tracking-wide shrink-0">
              Target
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar: Stack Actions */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E] truncate">
              {targetItem.name}
            </div>
            <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA39C] truncate">
              Recording to: <span className="text-slate-900 dark:text-[#ECEFEA]">{activeTarget?.name ?? 'Base'}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAddLayer(targetItem.id)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase whitespace-nowrap inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            <Plus size={12} strokeWidth={2.8} />
            <span>New Layer</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={!selectedLayer}
            onClick={() => selectedLayer && onDuplicateLayer(targetItem.id, selectedLayer.id)}
            title="Duplicate selected layer"
            className={`py-1.5 px-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Copy size={11} />
            <span>Copy</span>
          </button>
          <button
            type="button"
            disabled={!canMergeDown}
            onClick={() => selectedLayer && onMergeLayerDown(targetItem.id, selectedLayer.id)}
            title="Merge selected layer into the layer below"
            className={`py-1.5 px-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Merge size={11} />
            <span>Merge</span>
          </button>
          <button
            type="button"
            disabled={!canFlatten}
            onClick={() => onFlattenAllLayers(targetItem.id)}
            title="Flatten / bake all layers down into Base"
            className={`py-1.5 px-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            <Sparkles size={11} />
            <span>Flatten</span>
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => selectedLayer && onDeleteLayer(targetItem.id, selectedLayer.id)}
            title="Delete selected upper layer"
            className={`py-1.5 px-1.5 rounded-xl text-[11px] font-extrabold text-[#E07A85] whitespace-nowrap inline-flex items-center justify-center gap-1 disabled:opacity-35 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
          >
            <Trash2 size={11} />
            <span>Del</span>
          </button>
        </div>
      </div>

      {/* Stack List: Upper Layers Top-to-Bottom -> Base Pinned at Bottom */}
      <div className="space-y-2">
        {upperLayersTopToBottom.map(({ layer, upperIdx }) =>
          renderLayerRow(layer, { upperIdx })
        )}
        {baseLayer && renderLayerRow(baseLayer)}
      </div>

      <div className="text-[11px] text-slate-600 dark:text-[#9AA39C] leading-relaxed px-0.5">
        Double-click upper layers to rename, drag handles to reorder, or tweak Weight, Mask &amp; Fades in MODIFY.
      </div>
    </div>
  );
};

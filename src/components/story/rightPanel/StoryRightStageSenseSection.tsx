import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  Footprints,
  Hand,
  Mountain,
  PackagePlus,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Armchair,
} from 'lucide-react';
import type {
  StoryStageSenseOverride,
  StoryStageSenseTag,
} from '../../../types/story';
import {
  STAGE_SENSE_TAG_META,
  STAGE_SENSE_TAG_ORDER,
  type StageSenseScannedTarget,
} from '../storyStageSense';
import {
  getAvailableDirectActionsForTarget,
  type StageSenseDirectActionId,
} from '../storyStageSenseBridge';

interface StoryRightStageSenseSectionProps {
  target: StageSenseScannedTarget | null;
  override?: StoryStageSenseOverride;
  allTargets: StageSenseScannedTarget[];
  onSelectTarget: (targetId: string) => void;
  onUpdateOverride: (targetId: string, patch: Partial<StoryStageSenseOverride>) => void;
  onResetOverride: (targetId: string) => void;
  onPromoteToSceneProp?: (target: StageSenseScannedTarget) => void;
  onSelectSceneItem?: (itemId: string) => void;
  onRescanFrame?: () => void;
  activeCharacterName?: string | null;
  onDirectAction?: (
    target: StageSenseScannedTarget,
    actionId: StageSenseDirectActionId
  ) => void;
}

const SOURCE_LABELS: Record<StageSenseScannedTarget['sourceKind'], string> = {
  sceneItem: 'Scene Prop',
  worldScatter: 'World Scatter',
  worldEntity: 'World Object',
  worldTerrainCliff: 'Terrain Slope / Wall',
};

const TAG_ICONS: Record<StoryStageSenseTag, React.FC<{ size?: number }>> = {
  pickup: Hand,
  sit: Armchair,
  climb: Mountain,
  stepOver: Footprints,
};

const DIRECT_ACTION_ICONS: Record<StageSenseDirectActionId, React.FC<{ size?: number }>> = {
  walkPickUp: Hand,
  pickUpThrow: Send,
  walkSit: Armchair,
  climbFace: Mountain,
  stepOver: Footprints,
};

const AxisNudgeSlider: React.FC<{
  axis: 'X' | 'Y' | 'Z';
  value: number;
  worldCoord: number;
  onChange: (next: number) => void;
}> = ({ axis, value, worldCoord, onChange }) => (
  <div className="flex items-center gap-2">
    <span className="w-4 text-[10px] font-black text-slate-700 dark:text-[#A4BFA9] shrink-0">
      {axis}
    </span>
    <input
      type="range"
      min={-1.5}
      max={1.5}
      step={0.02}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="flex-1 h-1.5 accent-[#F3C454] cursor-pointer"
    />
    <span className="w-[82px] text-right text-[10px] font-mono tabular-nums text-slate-800 dark:text-[#DCE8DC] shrink-0">
      {value >= 0 ? '+' : ''}
      {value.toFixed(2)}m
      <span className="text-[9px] text-slate-500 dark:text-[#7D9B85] ml-1">
        ({worldCoord.toFixed(1)})
      </span>
    </span>
  </div>
);

export const StoryRightStageSenseSection: React.FC<StoryRightStageSenseSectionProps> = ({
  target,
  override,
  allTargets,
  onSelectTarget,
  onUpdateOverride,
  onResetOverride,
  onPromoteToSceneProp,
  onSelectSceneItem,
  onRescanFrame,
  activeCharacterName,
  onDirectAction,
}) => {
  const [ledgeOpen, setLedgeOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  if (!target) {
    return (
      <div className="space-y-3">
        <div className="p-3.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs text-slate-700 dark:text-[#9CB0A3] leading-relaxed">
          <div className="font-extrabold text-slate-900 dark:text-white mb-1">
            No Interactive Object Selected
          </div>
          Click any glowing object or contact pin in the 3D viewport to edit its categories,
          pin point, or physics behavior.
        </div>
        {allTargets.length > 0 && (
          <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] p-2.5 space-y-1.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              In Frame ({allTargets.length})
            </div>
            <div className="max-h-52 overflow-y-auto maker-scroll space-y-1 pr-0.5">
              {allTargets.slice(0, 20).map((t) => {
                const primaryTag = t.tags[0] ?? 'pickup';
                const meta = STAGE_SENSE_TAG_META[primaryTag];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTarget(t.id)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#E0EDE0]/80 dark:bg-[#13241A] hover:bg-[#CBE0CA] dark:hover:bg-[#1A3324] border border-[#365B43]/70 flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.colorHex }}
                      />
                      <span className="text-xs font-bold truncate text-slate-900 dark:text-[#F4EFE4]">
                        {t.name}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#8DA794] shrink-0">
                      {t.distanceToCamera.toFixed(1)}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  const pinOffset = override?.contactPinOffset ?? [0, 0, 0];
  const ledgeOffset = override?.ledgePinOffset ?? [0, 0, 0];
  const isPinShifted =
    Math.abs(pinOffset[0]) > 0.005 ||
    Math.abs(pinOffset[1]) > 0.005 ||
    Math.abs(pinOffset[2]) > 0.005;
  const isLedgeShifted =
    Math.abs(ledgeOffset[0]) > 0.005 ||
    Math.abs(ledgeOffset[1]) > 0.005 ||
    Math.abs(ledgeOffset[2]) > 0.005;

  const handleToggleTag = (tag: StoryStageSenseTag) => {
    const has = target.tags.includes(tag);
    const nextTags = has
      ? target.tags.filter((t) => t !== tag)
      : [...target.tags, tag];
    // Always keep at least one category active unless user explicitly removes it via disable
    if (nextTags.length === 0) return;
    onUpdateOverride(target.id, { tags: nextTags });
  };

  const handlePinAxis = (axisIndex: 0 | 1 | 2, nextVal: number) => {
    const next: [number, number, number] = [pinOffset[0], pinOffset[1], pinOffset[2]];
    next[axisIndex] = nextVal;
    onUpdateOverride(target.id, { contactPinOffset: next });
  };

  const handleLedgeAxis = (axisIndex: 0 | 1 | 2, nextVal: number) => {
    const next: [number, number, number] = [ledgeOffset[0], ledgeOffset[1], ledgeOffset[2]];
    next[axisIndex] = nextVal;
    onUpdateOverride(target.id, { ledgePinOffset: next });
  };

  return (
    <div className="space-y-3">
      {/* 1. Target Identity & Physical Readout */}
      <div className="rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-2 border-[#365B43] p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900 dark:text-white truncate">
              {target.name}
            </div>
            <div className="text-[10px] font-bold text-emerald-800 dark:text-[#8EB098] mt-0.5">
              {SOURCE_LABELS[target.sourceKind]} · {target.distanceToCamera.toFixed(1)}m from camera
            </div>
          </div>
          {target.hasOverride && (
            <button
              type="button"
              onClick={() => onResetOverride(target.id)}
              title="Reset categories, contact pin & physics to auto-detected values"
              className="px-2 py-1 rounded-lg bg-[#122218] hover:bg-[#1E3628] border border-[#365B43] text-[10px] font-extrabold text-[#F3C454] inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <RotateCcw size={10} />
              <span>Auto</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <div className="rounded-lg bg-[#E4F0E2]/80 dark:bg-[#13241A] border border-[#365B43]/60 px-2 py-1 text-center">
            <div className="text-[9px] font-black uppercase text-slate-500 dark:text-[#7F9E88]">
              Width
            </div>
            <div className="text-[11px] font-mono font-bold tabular-nums text-slate-900 dark:text-[#F4EFE4]">
              {target.size[0].toFixed(2)}m
            </div>
          </div>
          <div className="rounded-lg bg-[#E4F0E2]/80 dark:bg-[#13241A] border border-[#365B43]/60 px-2 py-1 text-center">
            <div className="text-[9px] font-black uppercase text-slate-500 dark:text-[#7F9E88]">
              Height
            </div>
            <div className="text-[11px] font-mono font-bold tabular-nums text-slate-900 dark:text-[#F4EFE4]">
              {target.size[1].toFixed(2)}m
            </div>
          </div>
          <div className="rounded-lg bg-[#E4F0E2]/80 dark:bg-[#13241A] border border-[#365B43]/60 px-2 py-1 text-center">
            <div className="text-[9px] font-black uppercase text-slate-500 dark:text-[#7F9E88]">
              {target.slopeDeg !== undefined ? 'Slope' : 'Depth'}
            </div>
            <div className="text-[11px] font-mono font-bold tabular-nums text-slate-900 dark:text-[#F4EFE4]">
              {target.slopeDeg !== undefined
                ? `${Math.round(target.slopeDeg)}°`
                : `${target.size[2].toFixed(2)}m`}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Categories (Multi-Tag) */}
      <div className="rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-2 border-[#365B43] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Interactive Categories
          </span>
          <span className="text-[10px] font-bold text-slate-600 dark:text-[#84A38D]">
            Multi-select
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {STAGE_SENSE_TAG_ORDER.map((tag) => {
            const meta = STAGE_SENSE_TAG_META[tag];
            const Icon = TAG_ICONS[tag];
            const active = target.tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleToggleTag(tag)}
                title={meta.hint}
                aria-pressed={active}
                style={
                  active
                    ? {
                        borderColor: meta.colorHex,
                        backgroundColor: `${meta.colorHex}26`,
                      }
                    : undefined
                }
                className={`px-2.5 py-2 rounded-lg border-2 flex items-center gap-2 text-left transition-colors ${
                  active
                    ? 'text-slate-900 dark:text-white'
                    : 'bg-[#E2EFE0]/70 dark:bg-[#13241A] border-[#365B43]/70 text-slate-600 dark:text-[#8FA896] hover:border-[#538464]'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: active ? meta.colorHex : '#1A2F22',
                    color: active ? '#0B160F' : meta.colorHex,
                  }}
                >
                  <Icon size={12} />
                </span>
                <span className="text-[11px] font-extrabold leading-tight">
                  {meta.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2B. Contextual One-Click Character Direction (Shows ONLY actions matching active tags) */}
      {onDirectAction && (() => {
        const actions = getAvailableDirectActionsForTarget(target);
        if (actions.length === 0) return null;
        return (
          <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                {activeCharacterName
                  ? `Direct · ${activeCharacterName}`
                  : 'Direct Character Here'}
              </span>
              <span className="text-[9.5px] font-bold text-slate-600 dark:text-[#84A38D] shrink-0">
                1-Click
              </span>
            </div>

            {!activeCharacterName ? (
              <div className="text-[11px] text-slate-600 dark:text-[#91AC99] leading-snug">
                Add or select a character to walk, pick up, sit, or climb here.
              </div>
            ) : (
              <div className="space-y-1.5">
                {actions.map((act) => {
                  const Icon = DIRECT_ACTION_ICONS[act.id];
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onDirectAction(target, act.id)}
                      title={act.shortHint}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#E4F0E2]/85 dark:bg-[#14271C] hover:bg-[#CBE0CA] dark:hover:bg-[#1D3929] border border-[#365B43] hover:border-[#F3C454]/80 flex items-center gap-2.5 text-left transition-colors group"
                    >
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${act.colorHex}26`,
                          border: `1.5px solid ${act.colorHex}`,
                          color: act.colorHex,
                        }}
                      >
                        <Icon size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-extrabold text-slate-900 dark:text-[#F4EFE4] group-hover:text-emerald-950 dark:group-hover:text-[#F3C454] leading-tight">
                          {act.label}
                        </span>
                        <span className="block text-[9.5px] text-slate-600 dark:text-[#8FA997] truncate">
                          {act.shortHint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. Contact Pin Position */}
      <div className="rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-2 border-[#365B43] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Crosshair size={12} />
            <span>Top Contact Pin</span>
          </div>
          {isPinShifted && (
            <button
              type="button"
              onClick={() => onUpdateOverride(target.id, { contactPinOffset: [0, 0, 0] })}
              className="text-[10px] font-extrabold text-amber-800 dark:text-[#F3C454] hover:underline"
            >
              Reset Pin
            </button>
          )}
        </div>

        <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#91AC99]">
          Sets the exact spot where a character sits, grabs, steps over, or starts climbing.
        </p>

        <div className="space-y-1.5">
          <AxisNudgeSlider
            axis="X"
            value={pinOffset[0]}
            worldCoord={target.contactPin[0]}
            onChange={(v) => handlePinAxis(0, v)}
          />
          <AxisNudgeSlider
            axis="Y"
            value={pinOffset[1]}
            worldCoord={target.contactPin[1]}
            onChange={(v) => handlePinAxis(1, v)}
          />
          <AxisNudgeSlider
            axis="Z"
            value={pinOffset[2]}
            worldCoord={target.contactPin[2]}
            onChange={(v) => handlePinAxis(2, v)}
          />
        </div>

        {/* Optional Climb Top Ledge Pin */}
        {target.tags.includes('climb') && target.ledgePin && (
          <div className="pt-2 border-t border-[#365B43]/60">
            <button
              type="button"
              onClick={() => setLedgeOpen((v) => !v)}
              className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-900 dark:text-[#FACC15]"
            >
              <span className="inline-flex items-center gap-1">
                {ledgeOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                Climb Top Ledge Pin
              </span>
              {isLedgeShifted && (
                <span className="text-[9.5px] font-bold text-slate-500 dark:text-[#9CB0A3]">
                  Custom
                </span>
              )}
            </button>
            {ledgeOpen && (
              <div className="mt-2 space-y-1.5">
                <AxisNudgeSlider
                  axis="X"
                  value={ledgeOffset[0]}
                  worldCoord={target.ledgePin[0]}
                  onChange={(v) => handleLedgeAxis(0, v)}
                />
                <AxisNudgeSlider
                  axis="Y"
                  value={ledgeOffset[1]}
                  worldCoord={target.ledgePin[1]}
                  onChange={(v) => handleLedgeAxis(1, v)}
                />
                <AxisNudgeSlider
                  axis="Z"
                  value={ledgeOffset[2]}
                  worldCoord={target.ledgePin[2]}
                  onChange={(v) => handleLedgeAxis(2, v)}
                />
                {isLedgeShifted && (
                  <button
                    type="button"
                    onClick={() => onUpdateOverride(target.id, { ledgePinOffset: [0, 0, 0] })}
                    className="text-[10px] font-extrabold text-amber-800 dark:text-[#FACC15] hover:underline"
                  >
                    Reset Ledge Pin
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Physics & Scene Prop Promotion */}
      <div className="rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border-2 border-[#365B43] p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => onUpdateOverride(target.id, { physicsReady: !target.physicsReady })}
          aria-pressed={target.physicsReady}
          className={`w-full px-2.5 py-2 rounded-lg border-2 flex items-center justify-between gap-2 transition-colors ${
            target.physicsReady
              ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-slate-900 dark:text-white'
              : 'bg-[#E2EFE0]/70 dark:bg-[#13241A] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
          }`}
        >
          <span className="text-left">
            <span className="block text-[11px] font-extrabold">
              Physics on Release / Throw
            </span>
            <span className="block text-[10px] opacity-80">
              {target.physicsReady
                ? 'Drops & bounces with gravity when thrown'
                : 'Static obstacle — stays anchored in place'}
            </span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
              target.physicsReady
                ? 'bg-[#38BDF8] text-[#051824]'
                : 'bg-[#1A2F22] text-[#8DA794]'
            }`}
          >
            {target.physicsReady ? 'On' : 'Off'}
          </span>
        </button>

        {target.sourceKind === 'sceneItem' && onSelectSceneItem ? (
          <button
            type="button"
            onClick={() => onSelectSceneItem(target.sourceId)}
            className="w-full py-2 px-3 rounded-lg bg-[#1A3323] hover:bg-[#234430] border-2 border-[#365B43] text-[#F4EFE4] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sliders size={13} />
            <span>Open Full Prop Inspector</span>
          </button>
        ) : target.sourceKind !== 'worldTerrainCliff' && onPromoteToSceneProp ? (
          <button
            type="button"
            onClick={() => onPromoteToSceneProp(target)}
            className="w-full py-2 px-3 rounded-lg bg-[#F3C454] hover:bg-[#F7CF6E] border-2 border-[#171C18] text-[#171C18] text-xs font-black inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <PackagePlus size={14} />
            <span>Promote to Editable Scene Prop</span>
          </button>
        ) : (
          <div className="text-[10.5px] leading-snug text-slate-600 dark:text-[#91AC99] px-1">
            Terrain cliff points stay synced to your World hills automatically. Adjust the base
            and top ledge pins above to aim where a climb begins and finishes.
          </div>
        )}
      </div>

      {/* 5. Collapsible Nearby Objects in Current Camera Frame */}
      {allTargets.length > 1 && (
        <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setListOpen((v) => !v)}
              className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#A4BFA9] hover:text-slate-900 dark:hover:text-white"
            >
              {listOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <span>Other Objects in Frame ({allTargets.length})</span>
            </button>
            {onRescanFrame && (
              <button
                type="button"
                onClick={onRescanFrame}
                className="text-[10px] font-extrabold text-amber-800 dark:text-[#F3C454] hover:underline inline-flex items-center gap-1"
              >
                <Sparkles size={10} />
                <span>Rescan</span>
              </button>
            )}
          </div>
          {listOpen && (
            <div className="mt-2 max-h-44 overflow-y-auto maker-scroll space-y-1 pr-0.5">
              {allTargets.map((item) => {
                const isSelected = item.id === target.id;
                const primaryMeta = STAGE_SENSE_TAG_META[item.tags[0] ?? 'pickup'];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTarget(item.id)}
                    className={`w-full px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#F3C454]/20 border-[#F3C454] text-slate-900 dark:text-[#F3C454]'
                        : 'bg-[#E2EFE0]/70 dark:bg-[#13241A] border-[#365B43]/60 text-slate-800 dark:text-[#DCE8DC] hover:bg-[#CBE0CA] dark:hover:bg-[#1A3324]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: primaryMeta.colorHex }}
                      />
                      <span className="text-[11px] font-bold truncate">{item.name}</span>
                    </span>
                    <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                      {item.distanceToCamera.toFixed(1)}m
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type {
  CustomClipSlot,
  StoryPinTurnStyle,
  StoryPropActionSettings,
  StoryPropPickupHeight,
  StorySeatSpotPreset,
} from '../../../types/maker';
import { isLocomotionSlot } from '../storyWalkGait';

export interface StoryActionSettingsCardProps {
  slot: CustomClipSlot;
  presetId?: string;
  label?: string;
  settings?: StoryPropActionSettings;
  defaultOpen?: boolean;
  onChange: (next: StoryPropActionSettings) => void;
}

export const StoryActionSettingsCard: React.FC<StoryActionSettingsCardProps> = ({
  slot,
  presetId,
  label,
  settings,
  defaultOpen = false,
  onChange,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  const hint = `${presetId ?? ''} ${label ?? ''}`.toLowerCase();
  const cur: StoryPropActionSettings = settings ?? {};
  const showLocomotion =
    isLocomotionSlot(slot) ||
    slot === 'jump' ||
    cur.turnDeltaDeg !== undefined ||
    cur.turnStepHeight !== undefined ||
    /walk|run|sneak|step|hop|vault|jump|turn|pivot/.test(hint);
  const showSeat = slot === 'sit' || /\bsit|seat|bench|chair|log\b/.test(hint);
  const showInteract =
    slot === 'interact' ||
    slot === 'hold' ||
    slot === 'throw' ||
    slot === 'idle' ||
    /pick|grab|lift|reach|hold|throw|toss|catch|drop/.test(hint);

  if (!showLocomotion && !showSeat && !showInteract) {
    return null;
  }

  const hasAny =
    cur.stepOverHeight !== undefined ||
    cur.throwDistance !== undefined ||
    cur.seatSpotPreset !== undefined ||
    cur.pickupHeight !== undefined ||
    cur.turnStyle !== undefined ||
    cur.turnStepHeight !== undefined ||
    cur.turnStepSpeed !== undefined ||
    cur.turnDeltaDeg !== undefined;

  const patch = (partial: Partial<StoryPropActionSettings>) => {
    onChange({ ...cur, ...partial });
  };

  return (
    <div className="rounded-lg bg-[#E6F0E4]/65 dark:bg-[#0B1710] border border-[#365B43]/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-extrabold text-emerald-900 dark:text-[#DCE8DC] hover:bg-[#365B43]/20 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <SlidersHorizontal size={11} className="text-[#F3C454]" />
          <span>Action Settings</span>
        </span>
        {hasAny && (
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#F3C454]/20 text-[#F3C454] border border-[#F3C454]/40">
            Set
          </span>
        )}
      </button>

      {open && (
        <div className="px-2.5 pb-2.5 pt-1.5 space-y-2 border-t border-[#365B43]/50">
          {showLocomotion && (
            <>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9CB0A3]">Step-Over Height</span>
                  <span className="font-mono text-[#FACC15]">
                    +{(cur.stepOverHeight ?? 0.16).toFixed(2)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.02}
                  value={cur.stepOverHeight ?? 0.16}
                  onChange={(e) => patch({ stepOverHeight: Number(e.target.value) })}
                  className="w-full accent-[#FACC15] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] block">
                  Turn Style
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'smooth', label: 'Smooth' },
                      { id: 'tight', label: 'Tight' },
                      { id: 'pivot', label: 'Pivot' },
                    ] as { id: StoryPinTurnStyle; label: string }[]
                  ).map((opt) => {
                    const active = (cur.turnStyle ?? 'smooth') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patch({ turnStyle: opt.id })}
                        className={`py-1 px-1 rounded text-[9.5px] font-extrabold border ${
                          active
                            ? 'bg-[#F3C454] text-[#0B1710] border-[#D99B26]'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9CB0A3]">Turn Step Lift</span>
                  <span className="font-mono text-[#F3C454]">
                    {(cur.turnStepHeight ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.6}
                  step={0.05}
                  value={cur.turnStepHeight ?? 1.0}
                  onChange={(e) => patch({ turnStepHeight: Number(e.target.value) })}
                  className="w-full accent-[#F3C454] cursor-pointer"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9CB0A3]">Turn Speed</span>
                  <span className="font-mono text-[#4ADE80]">
                    {(cur.turnStepSpeed ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.05}
                  value={cur.turnStepSpeed ?? 1.0}
                  onChange={(e) => patch({ turnStepSpeed: Number(e.target.value) })}
                  className="w-full accent-[#2BB673] cursor-pointer"
                />
              </div>
            </>
          )}

          {showSeat && (
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] block">
                Sitting Location
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'left', label: 'Left' },
                    { id: 'center', label: 'Center' },
                    { id: 'right', label: 'Right' },
                  ] as { id: StorySeatSpotPreset; label: string }[]
                ).map((spot) => {
                  const active = (cur.seatSpotPreset ?? 'center') === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => patch({ seatSpotPreset: spot.id })}
                      className={`py-1 px-1 rounded text-[9.5px] font-extrabold border ${
                        active
                          ? 'bg-[#2BB673] text-[#07140C] border-[#16A34A]'
                          : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                      }`}
                    >
                      {spot.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showInteract && (
            <>
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] block">
                  Pick-Up Height
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'floor', label: 'Floor' },
                      { id: 'waist', label: 'Waist' },
                      { id: 'table', label: 'Table' },
                      { id: 'overhead', label: 'High' },
                    ] as { id: StoryPropPickupHeight; label: string }[]
                  ).map((opt) => {
                    const active = (cur.pickupHeight ?? 'waist') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patch({ pickupHeight: opt.id })}
                        className={`py-1 px-1 rounded text-[9.5px] font-extrabold border ${
                          active
                            ? 'bg-[#38BDF8] text-[#06151F] border-[#0EA5E9]'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9CB0A3]">Throw Distance</span>
                  <span className="font-mono text-[#38BDF8]">
                    {(cur.throwDistance ?? 4.5).toFixed(1)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={cur.throwDistance ?? 4.5}
                  onChange={(e) => patch({ throwDistance: Number(e.target.value) })}
                  className="w-full accent-[#38BDF8] cursor-pointer"
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

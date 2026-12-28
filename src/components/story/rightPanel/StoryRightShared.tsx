import React from 'react';
import type { CustomClipSlot, StoryMaterialFinish } from '../../../types/maker';
import { clampNum } from '../storyHelpers';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';

export const INSPECTOR_SURFACE_CLASSES = {
  card: 'rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden',
  cardPad:
    'p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5',
  subCard:
    'p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB]/80 dark:border-[#262E29] space-y-2',
  subCardTight:
    'p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB]/80 dark:border-[#262E29]',
  subCardFlush:
    'rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB]/80 dark:border-[#262E29] overflow-hidden',
  dividerTop: 'border-t border-[#BAC4BB]/70 dark:border-[#262E29]',
  dividerSub: 'border-t border-[#BAC4BB]/50 dark:border-[#222824]',
  segTrack:
    'bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]',
  segTrackAlt:
    'bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]',
  segTrackSm:
    'bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]',
  input:
    'bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-400 dark:placeholder:text-[#7E8881] focus:outline-none focus:border-[#DEC37E]',
  chipIdle:
    'bg-[#E7ECE5] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#C1CBC2] dark:border-[#2D3630] hover:border-[#9B854B]/70 hover:text-[#8C702D] dark:hover:text-[#DEC37E] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_1.5px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_1px_1.5px_rgba(0,0,0,0.25)]',
  miniBtn:
    'bg-[#E7ECE5] dark:bg-[#1D231F] border border-[#C1CBC2] dark:border-[#323C35] text-slate-700 dark:text-[#D5DCD6] hover:text-slate-950 dark:hover:text-[#F0F2EF] hover:border-[#9B854B]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1px_1.5px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_1.5px_rgba(0,0,0,0.25)]',
} as const;

export const MOTION_SLOTS: { slot: CustomClipSlot; label: string }[] = [
  { slot: 'idle', label: 'Idle' },
  { slot: 'walk', label: 'Walk' },
  { slot: 'run', label: 'Run' },
  { slot: 'jump', label: 'Jump' },
  { slot: 'wave', label: 'Wave' },
  { slot: 'talk', label: 'Talk' },
  { slot: 'attack', label: 'Action' },
  { slot: 'dance', label: 'Dance' },
  { slot: 'sit', label: 'Sit' },
];

export const TEXTURE_FINISHES: { id: StoryMaterialFinish; label: string }[] = [
  { id: 'default', label: 'Original Surface' },
  { id: 'matteClay', label: 'Matte Clay' },
  { id: 'brushedMetal', label: 'Brushed Metal' },
  { id: 'warmWood', label: 'Warm Wood' },
  { id: 'stone', label: 'Carved Stone' },
];

export const SliderNumericPair: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  defaultValue?: number;
  calibratedSafeTrack?: boolean;
  quickStops?: readonly {
    label: string;
    value: number;
    title?: string;
    isActive?: (val: number) => boolean;
  }[];
  onQuickStop?: (value: number) => void;
  onChange: (next: number) => void;
}> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  defaultValue,
  calibratedSafeTrack = false,
  quickStops,
  onQuickStop,
  onChange,
}) => {
  const isBipolar = min < 0 && max > 0;
  const zeroPct = isBipolar ? ((-min) / (max - min)) * 100 : null;
  const clamped = clampNum(value, min, max);
  const resetTarget =
    defaultValue !== undefined
      ? clampNum(defaultValue, min, max)
      : min <= 0 && max >= 0
      ? 0
      : min;
  const handleReset = () => {
    if (Math.abs(value - resetTarget) > 1e-4) {
      if (onQuickStop && quickStops) {
        onQuickStop(resetTarget);
      } else {
        onChange(resetTarget);
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <span
          onDoubleClick={handleReset}
          title={`Double-click to reset to ${resetTarget}${unit}`}
          className="text-slate-800 dark:text-[#E5E8E4] truncate cursor-pointer select-none hover:text-[#8C702D] dark:hover:text-[#DEC37E] transition-colors"
        >
          {label}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={Number(value.toFixed(2))}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed)) onChange(clampNum(parsed, min, max));
            }}
            className="w-16 px-2 py-0.5 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-right font-mono tabular-nums text-xs text-[#8C702D] dark:text-[#DEC37E] focus:outline-none focus:border-[#DEC37E]"
          />
          {unit && <span className="text-[11px] text-slate-500 dark:text-[#9AA39C]">{unit}</span>}
        </div>
      </div>
      <div className="relative flex items-center">
        {calibratedSafeTrack && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 rounded-full border border-[#5A8770]/35 bg-gradient-to-r from-[#5A8770]/22 via-[#DEC37E]/25 to-[#5A8770]/22 shadow-inner"
          >
            <span className="absolute left-0 inset-y-0 w-[2px] rounded-l-full bg-[#5A8770]/65" />
            <span className="absolute right-0 inset-y-0 w-[2px] rounded-r-full bg-[#5A8770]/65" />
          </div>
        )}
        {zeroPct !== null && (
          <span
            aria-hidden="true"
            style={{ left: `${zeroPct}%` }}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-3 rounded-full ${
              calibratedSafeTrack
                ? 'bg-[#B09346] dark:bg-[#DEC37E]/85'
                : 'bg-slate-500/65 dark:bg-[#D5DCD6]/50'
            }`}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          onDoubleClick={handleReset}
          onChange={(e) => onChange(Number(e.target.value))}
          className="relative z-10 w-full bg-transparent accent-[#DEC37E] cursor-pointer"
        />
      </div>
      {quickStops && quickStops.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
          {quickStops.map((stop) => {
            const active = stop.isActive
              ? stop.isActive(value)
              : Math.abs(value - stop.value) < 0.03;
            return (
              <button
                key={stop.label}
                type="button"
                title={stop.title}
                onClick={() => (onQuickStop ? onQuickStop(stop.value) : onChange(stop.value))}
                className={`py-1 px-2 rounded-lg text-[11px] whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                }`}
              >
                {stop.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const Vec3Inputs: React.FC<{
  label: string;
  value: [number, number, number];
  step?: number;
  min?: number;
  max?: number;
  onSnapToGround?: () => void;
  onPlaceAtCenter?: () => void;
  onChange: (next: [number, number, number]) => void;
}> = ({ label, value, step = 0.1, min, max, onSnapToGround, onPlaceAtCenter, onChange }) => {
  const axes = ['X', 'Y', 'Z'] as const;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
          {label}
        </span>
        {(onPlaceAtCenter || onSnapToGround) && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onPlaceAtCenter && (
              <button
                type="button"
                onClick={onPlaceAtCenter}
                title="Place at Center (0, 0, 0)"
                className={`px-2.5 py-1 rounded-lg text-[11px] ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                Center
              </button>
            )}
            {onSnapToGround && (
              <button
                type="button"
                onClick={onSnapToGround}
                className={`px-2.5 py-1 rounded-lg text-[11px] ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} text-[#8C702D] dark:text-[#DEC37E]`}
              >
                Snap to Ground
              </button>
            )}
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {axes.map((axis, idx) => (
          <label
            key={axis}
            className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]"
          >
            <span className="text-[11px] font-extrabold text-[#8C702D] dark:text-[#DEC37E]">
              {axis}
            </span>
            <input
              type="number"
              step={step}
              min={min}
              max={max}
              value={Number(value[idx].toFixed(2))}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (!Number.isFinite(parsed)) return;
                const next: [number, number, number] = [value[0], value[1], value[2]];
                const clamped =
                  min !== undefined && max !== undefined
                    ? clampNum(parsed, min, max)
                    : parsed;
                next[idx] = clamped;
                onChange(next);
              }}
              className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums font-bold focus:outline-none text-right"
            />
          </label>
        ))}
      </div>
    </div>
  );
};

export const DesignerMainStageBar: React.FC<{
  title: string;
  characterName?: string | null;
  stageActive: boolean;
  onToggleStageActive: () => void;
  slowMo: number;
  onChangeSlowMo?: (slowMo: number) => void;
  soloStage?: boolean;
  onToggleSoloStage?: () => void;
  onFocusAngle?: (angle: 'front' | 'side' | 'threeQuarter') => void;
  extraControls?: React.ReactNode;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}> = ({
  title,
  characterName,
  stageActive,
  onToggleStageActive,
  slowMo,
  onChangeSlowMo,
  soloStage = false,
  onToggleSoloStage,
  onFocusAngle,
  extraControls,
  emptyActionLabel,
  onEmptyAction,
}) => {
  if (!characterName) {
    return (
      <div className="rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold truncate text-slate-900 dark:text-[#ECEFEA]">
            {title} · Main Stage Preview
          </div>
          <div className="text-[11px] text-slate-600 dark:text-[#9AA39C]">
            Add a character to the scene to preview live on stage.
          </div>
        </div>
        {emptyActionLabel && onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] px-2.5 py-2 space-y-2">
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={onToggleStageActive}
          title={
            stageActive
              ? 'Live temporary preview active in main viewport — click to pause override'
              : 'Stage preview paused (showing scene timeline) — click to resume live preview'
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] min-w-0 ${EMBOSSED_TAB_BASE} ${
            stageActive
              ? 'bg-[#DEC37E]/22 hover:bg-[#DEC37E]/30 text-[#8C702D] dark:text-[#DEC37E] border-[#9B854B]/55 dark:border-[#DEC37E]/35 font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_1.5px_rgba(0,0,0,0.16)]'
              : EMBOSSED_TAB_DARKER
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              stageActive ? 'bg-[#DEC37E]' : 'bg-slate-400 dark:bg-zinc-600'
            }`}
          />
          <span className="truncate">
            {stageActive ? 'On Stage' : 'Off'} · {characterName}
          </span>
        </button>

        {onFocusAngle && (
          <div className="inline-flex items-center rounded-lg p-0.5 bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] gap-0.5 shrink-0">
            {(
              [
                { id: 'front', label: 'Front' },
                { id: 'side', label: 'Side' },
                { id: 'threeQuarter', label: '3/4' },
              ] as const
            ).map((ang) => (
              <button
                key={ang.id}
                type="button"
                onClick={() => onFocusAngle(ang.id)}
                title={`Frame character ${ang.label} view in main viewport`}
                className={`px-2 py-1 rounded-md text-[11px] whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                {ang.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        {onChangeSlowMo && (
          <div className="inline-flex items-center rounded-lg p-0.5 bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] gap-0.5 shrink-0">
            {([1, 0.5, 0.25, 0.1] as const).map((rate) => {
              const activeRate = Math.abs(slowMo - rate) < 0.02;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onChangeSlowMo(rate)}
                  title={`Slow-mo playback rate ${rate}x`}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono tabular-nums ${EMBOSSED_TAB_BASE} ${
                    activeRate ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                  }`}
                >
                  {rate === 1 ? '1x' : `${rate}x`}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1.5 ml-auto">
          {extraControls}
          {onToggleSoloStage && (
            <button
              type="button"
              onClick={onToggleSoloStage}
              title={
                soloStage
                  ? 'Restore full scene props & other actors'
                  : 'Temporarily hide other props/actors to inspect silhouettes clearly'
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] ${EMBOSSED_TAB_BASE} ${
                soloStage ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
            >
              Solo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

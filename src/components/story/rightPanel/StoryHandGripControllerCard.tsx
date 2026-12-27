import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  Hand,
  RotateCcw,
} from 'lucide-react';
import type { StoryHandGesturePresetId, StoryHandPose } from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { DEFAULT_HAND_POSE } from '../storyHelpers';

export interface StoryHandGripValue {
  wristBendDeg: number;
  wristRotateDeg: number;
  wristTiltDeg?: number;
  fingerBend: number;
  thumbBend: number;
  indexBend: number;
  middleBend: number;
  ringBend: number;
  pinkyBend: number;
  splay?: number;
  preset?: StoryHandGesturePresetId;
}

export function normalizeStoryHandGripValue(
  pose?: Partial<StoryHandPose> | null
): StoryHandGripValue {
  const fb = pose?.fingerBend ?? DEFAULT_HAND_POSE.fingerBend;
  return {
    wristBendDeg: pose?.wristBendDeg ?? 0,
    wristRotateDeg: pose?.wristRotateDeg ?? 0,
    wristTiltDeg: pose?.wristTiltDeg ?? 0,
    fingerBend: fb,
    thumbBend: pose?.thumbBend ?? fb,
    indexBend: pose?.indexBend ?? fb,
    middleBend: pose?.middleBend ?? fb,
    ringBend: pose?.ringBend ?? fb,
    pinkyBend: pose?.pinkyBend ?? fb,
    splay: pose?.splay ?? 0,
    preset: pose?.preset,
  };
}

function formatGripReadout(val: number): string {
  const pct = Math.round(val * 100);
  if (pct < -2) return `${pct}% Ext`;
  if (pct > 2) return `+${pct}% Curl`;
  return '0% Neutral';
}

interface StoryHandGripControllerCardProps {
  left?: Partial<StoryHandPose> | null;
  right?: Partial<StoryHandPose> | null;
  activeSide?: 'left' | 'right' | 'both';
  onChangeActiveSide?: (side: 'left' | 'right' | 'both') => void;
  onUpdateSide: (
    side: 'left' | 'right' | 'both',
    patch: Partial<StoryHandGripValue>
  ) => void;
  onCopyToOpposite?: (fromSide: 'left' | 'right') => void;
  onResetSide?: (side: 'left' | 'right' | 'both') => void;
  collapsible?: boolean;
  defaultOpen?: boolean;
  isOpen?: boolean;
  onToggleOpen?: () => void;
  editedLabel?: string;
  subtitle?: string;
  configured?: boolean;
}

const FINGER_FIELDS: Array<{
  key: 'thumbBend' | 'indexBend' | 'middleBend' | 'ringBend' | 'pinkyBend';
  label: string;
}> = [
  { key: 'thumbBend', label: 'Thumb' },
  { key: 'indexBend', label: 'Index' },
  { key: 'middleBend', label: 'Middle' },
  { key: 'ringBend', label: 'Ring' },
  { key: 'pinkyBend', label: 'Pinky' },
];

export const StoryHandGripControllerCard: React.FC<
  StoryHandGripControllerCardProps
> = ({
  left,
  right,
  activeSide: controlledSide,
  onChangeActiveSide,
  onUpdateSide,
  onCopyToOpposite,
  onResetSide,
  collapsible = false,
  defaultOpen = true,
  isOpen: controlledOpen,
  onToggleOpen,
  editedLabel,
  subtitle,
  configured,
}) => {
  const [internalSide, setInternalSide] = useState<'left' | 'right' | 'both'>('right');
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? internalOpen;
  const toggleOpen = onToggleOpen ?? (() => setInternalOpen((v) => !v));
  const side = controlledSide ?? internalSide;
  const setSide = (next: 'left' | 'right' | 'both') => {
    setInternalSide(next);
    onChangeActiveSide?.(next);
  };

  const lVal = normalizeStoryHandGripValue(left);
  const rVal = normalizeStoryHandGripValue(right);

  const cur: StoryHandGripValue =
    side === 'left'
      ? lVal
      : side === 'right'
      ? rVal
      : {
          wristBendDeg: Math.round(((lVal.wristBendDeg + rVal.wristBendDeg) * 0.5) * 10) / 10,
          wristRotateDeg: Math.round(((lVal.wristRotateDeg + rVal.wristRotateDeg) * 0.5) * 10) / 10,
          wristTiltDeg:
            Math.round((((lVal.wristTiltDeg ?? 0) + (rVal.wristTiltDeg ?? 0)) * 0.5) * 10) / 10,
          fingerBend: (lVal.fingerBend + rVal.fingerBend) * 0.5,
          thumbBend: (lVal.thumbBend + rVal.thumbBend) * 0.5,
          indexBend: (lVal.indexBend + rVal.indexBend) * 0.5,
          middleBend: (lVal.middleBend + rVal.middleBend) * 0.5,
          ringBend: (lVal.ringBend + rVal.ringBend) * 0.5,
          pinkyBend: (lVal.pinkyBend + rVal.pinkyBend) * 0.5,
          splay: ((lVal.splay ?? 0) + (rVal.splay ?? 0)) * 0.5,
        };

  const fourFingerAvg =
    (cur.indexBend + cur.middleBend + cur.ringBend + cur.pinkyBend) * 0.25;
  const pinchAvg = (cur.thumbBend + cur.indexBend) * 0.5;
  const wristTiltVal = cur.wristTiltDeg ?? 0;

  const handleReset = () => {
    if (onResetSide) {
      onResetSide(side);
      return;
    }
    onUpdateSide(side, {
      wristBendDeg: 0,
      wristRotateDeg: 0,
      wristTiltDeg: 0,
      fingerBend: 0,
      thumbBend: 0,
      indexBend: 0,
      middleBend: 0,
      ringBend: 0,
      pinkyBend: 0,
      splay: 0,
      preset: 'open',
    });
  };

  const body = (
    <div className="space-y-2.5">
      {/* Target Side Selector */}
      <div className="grid grid-cols-3 gap-1">
        {(['left', 'right', 'both'] as const).map((opt) => {
          const active = side === opt;
          const label = opt === 'left' ? 'Left Hand' : opt === 'right' ? 'Right Hand' : 'Both Hands';
          return (
            <button
              key={opt}
              type="button"
              onClick={() => setSide(opt)}
              className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold transition-colors ${EMBOSSED_TAB_BASE} ${
                active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* 1. Wrist Bend Forward / Backward & Hand Rotation */}
      <div className="p-2 rounded-xl bg-[#E6F0E4]/65 dark:bg-[#15251B]/90 border border-[#365B43]/80 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
          <span>Wrist Bend, Rotate &amp; Tilt</span>
          <button
            type="button"
            onClick={() => onUpdateSide(side, { wristBendDeg: 0, wristRotateDeg: 0, wristTiltDeg: 0 })}
            className="px-1.5 py-0.5 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:text-[#F3C454]"
            title="Reset wrist bend, rotation & tilt to 0°"
          >
            0°
          </button>
        </div>

        {/* Bend Forward / Backward */}
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>Bend Back / Fwd</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {cur.wristBendDeg > 0 ? `+${Math.round(cur.wristBendDeg)}` : Math.round(cur.wristBendDeg)}°
              </span>
              <button
                type="button"
                onClick={() => onUpdateSide(side, { wristBendDeg: 0 })}
                className="px-1 py-0.2 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
              >
                0
              </button>
            </div>
          </div>
          <input
            type="range"
            min={-90}
            max={90}
            step={1}
            value={cur.wristBendDeg}
            onChange={(e) => onUpdateSide(side, { wristBendDeg: Number(e.target.value) })}
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
          <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
            <span>Backward</span>
            <span>Forward</span>
          </div>
        </div>

        {/* Rotate Hand */}
        <div className="space-y-0.5 pt-1 border-t border-[#365B43]/40">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>Rotate Hand</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {cur.wristRotateDeg > 0 ? `+${Math.round(cur.wristRotateDeg)}` : Math.round(cur.wristRotateDeg)}°
              </span>
              <button
                type="button"
                onClick={() => onUpdateSide(side, { wristRotateDeg: 0 })}
                className="px-1 py-0.2 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
              >
                0
              </button>
            </div>
          </div>
          <input
            type="range"
            min={-120}
            max={120}
            step={1}
            value={cur.wristRotateDeg}
            onChange={(e) => onUpdateSide(side, { wristRotateDeg: Number(e.target.value) })}
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
          <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
            <span>Twist In</span>
            <span>Twist Out</span>
          </div>
        </div>

        {/* Wrist Tilt / Side Wave */}
        <div className="space-y-0.5 pt-1 border-t border-[#365B43]/40">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>Side Tilt / Wave</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {wristTiltVal > 0 ? `+${Math.round(wristTiltVal)}` : Math.round(wristTiltVal)}°
              </span>
              <button
                type="button"
                onClick={() => onUpdateSide(side, { wristTiltDeg: 0 })}
                className="px-1 py-0.2 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
              >
                0
              </button>
            </div>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            step={1}
            value={wristTiltVal}
            onChange={(e) => onUpdateSide(side, { wristTiltDeg: Number(e.target.value) })}
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
          <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
            <span>Pinky Side</span>
            <span>Thumb Side</span>
          </div>
        </div>
      </div>

      {/* 2. Grip Open <-> Closed Slider */}
      <div className="p-2 rounded-xl bg-[#E6F0E4]/65 dark:bg-[#15251B]/90 border border-[#365B43]/80 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span>Grip Open ↔ Closed</span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
              {cur.fingerBend < -0.02
                ? `Open ${Math.round(Math.abs(cur.fingerBend) * 200)}%`
                : cur.fingerBend > 0.02
                ? `Closed ${Math.round(cur.fingerBend * 100)}%`
                : 'Neutral'}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSide(side, {
                  fingerBend: 0,
                  thumbBend: 0,
                  indexBend: 0,
                  middleBend: 0,
                  ringBend: 0,
                  pinkyBend: 0,
                  preset: 'open',
                })
              }
              className="px-1 py-0.2 rounded text-[9px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
            >
              0
            </button>
          </div>
        </div>
        <input
          type="range"
          min={-0.5}
          max={1}
          step={0.01}
          value={cur.fingerBend}
          onChange={(e) => {
            const v = Number(e.target.value);
            onUpdateSide(side, {
              fingerBend: v,
              thumbBend: v,
              indexBend: v,
              middleBend: v,
              ringBend: v,
              pinkyBend: v,
              preset: undefined,
            });
          }}
          className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
        />
        <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
          <span>Grip Open</span>
          <span>Grip Closed</span>
        </div>

        {/* Grouped Finger Controls: 4-Finger Curl & Thumb-Index Pinch */}
        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#365B43]/40">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] font-bold">
              <span>4-Finger Curl</span>
              <span className="font-mono text-[9px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {Math.round(fourFingerAvg * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={1}
              step={0.01}
              value={fourFingerAvg}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateSide(side, {
                  indexBend: v,
                  middleBend: v,
                  ringBend: v,
                  pinkyBend: v,
                  preset: undefined,
                });
              }}
              className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] font-bold">
              <span>Pinch (T+I)</span>
              <span className="font-mono text-[9px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {Math.round(pinchAvg * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={1}
              step={0.01}
              value={pinchAvg}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateSide(side, {
                  thumbBend: v,
                  indexBend: v,
                  preset: undefined,
                });
              }}
              className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
            />
          </div>
        </div>

        {/* Finger Spacing: Together <-> Spread */}
        <div className="space-y-1 pt-1.5 border-t border-[#365B43]/40">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
            <span>Finger Spacing</span>
            <div className="flex items-center gap-1">
              <span className="font-mono text-[9.5px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                {(cur.splay ?? 0) <= -0.05
                  ? `Together ${Math.round(Math.abs(cur.splay ?? 0) * 200)}%`
                  : (cur.splay ?? 0) >= 0.05
                  ? `Spread ${Math.round((cur.splay ?? 0) * 200)}%`
                  : 'Neutral'}
              </span>
              <button
                type="button"
                onClick={() => onUpdateSide(side, { splay: -0.5 })}
                title="Press all fingers close together (no gaps)"
                className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold border transition-colors ${
                  (cur.splay ?? 0) <= -0.4
                    ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                    : 'bg-[#C3D7C0]/60 dark:bg-[#13241A] border-[#365B43] hover:border-[#F3C454] text-slate-700 dark:text-[#DCE8DC]'
                }`}
              >
                Together
              </button>
              <button
                type="button"
                onClick={() => onUpdateSide(side, { splay: 0 })}
                title="Reset finger spacing to neutral (0)"
                className="px-1 py-0.5 rounded text-[8.5px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:border-[#F3C454]"
              >
                0
              </button>
            </div>
          </div>
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.01}
            value={cur.splay ?? 0}
            aria-label="Finger Spacing Together to Spread"
            onChange={(e) =>
              onUpdateSide(side, {
                splay: Number(e.target.value),
                preset: undefined,
              })
            }
            className="w-full accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
          />
          <div className="flex justify-between text-[9px] font-semibold text-slate-500 dark:text-[#7E9988]">
            <span>Fingers Together</span>
            <span>Spread Wide</span>
          </div>
        </div>
      </div>

      {/* 3. Individual Finger Sliders (Extended <-> Curled) */}
      <div className="p-2 rounded-xl bg-[#E6F0E4]/65 dark:bg-[#15251B]/90 border border-[#365B43]/80 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
          <span>Individual Fingers</span>
          <div className="flex items-center gap-1 normal-case tracking-normal">
            <button
              type="button"
              onClick={() =>
                onUpdateSide(side, {
                  fingerBend: 0.04,
                  thumbBend: 0.08,
                  indexBend: 0.04,
                  middleBend: 0.04,
                  ringBend: 0.04,
                  pinkyBend: 0.04,
                  splay: -0.5,
                  preset: 'together',
                })
              }
              title="Flat hand with fingers pressed tightly together (no gaps)"
              className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold border transition-colors ${
                cur.preset === 'together' || ((cur.splay ?? 0) <= -0.4 && cur.fingerBend < 0.15)
                  ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                  : 'bg-[#C3D7C0]/60 dark:bg-[#13241A] border-[#365B43] hover:border-[#F3C454] text-slate-700 dark:text-[#DCE8DC]'
              }`}
            >
              Together
            </button>
            {(
              [
                { label: 'Open', v: 0, p: 'open', s: 0.15 },
                { label: 'Half', v: 0.45, p: undefined, s: undefined },
                { label: 'Fist', v: 1, p: 'fist', s: -0.1 },
              ] as const
            ).map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() =>
                  onUpdateSide(side, {
                    fingerBend: btn.v,
                    thumbBend: btn.v,
                    indexBend: btn.v,
                    middleBend: btn.v,
                    ringBend: btn.v,
                    pinkyBend: btn.v,
                    ...(btn.s !== undefined ? { splay: btn.s } : {}),
                    preset: btn.p,
                  })
                }
                className="px-1.5 py-0.5 rounded text-[8.5px] font-extrabold bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43] hover:border-[#F3C454] text-slate-700 dark:text-[#DCE8DC]"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          {FINGER_FIELDS.map(({ key, label }) => {
            const val = cur[key];
            return (
              <div key={key} className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span>{label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-extrabold text-[#D99B26] dark:text-[#F3C454]">
                      {formatGripReadout(val)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateSide(side, { [key]: 0, preset: undefined })}
                      className="px-1 py-0.2 rounded text-[8px] bg-[#C3D7C0]/60 dark:bg-[#13241A] border border-[#365B43]"
                    >
                      0
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-0.5}
                  max={1}
                  step={0.01}
                  value={val}
                  onChange={(e) =>
                    onUpdateSide(side, { [key]: Number(e.target.value), preset: undefined })
                  }
                  className="w-full accent-[#F3C454] cursor-pointer h-1 bg-[#C3D7C0] dark:bg-[#23382B] rounded"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-1.5">
        {side !== 'both' && onCopyToOpposite && (
          <button
            type="button"
            onClick={() => onCopyToOpposite(side)}
            title={`Mirror this ${side} hand's wrist bend, grip, and fingers to the ${side === 'left' ? 'right' : 'left'} hand`}
            className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <FlipHorizontal2 size={10} />
            <span>Apply Mirror → {side === 'left' ? 'Right' : 'Left'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleReset}
          className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
        >
          <RotateCcw size={10} />
          <span>Reset Hand</span>
        </button>
      </div>
    </div>
  );

  if (collapsible) {
    return (
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={toggleOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]"
        >
          <span className="inline-flex items-center gap-1.5">
            {configured !== undefined && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                  configured
                    ? 'bg-[#2BB673] shadow-[0_0_6px_rgba(43,182,115,0.7)]'
                    : 'bg-[#365B43]/60'
                }`}
                title={configured ? 'Configured' : 'Default'}
              />
            )}
            <Hand size={12} />
            <span>Hand &amp; Grip Controller</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3] normal-case tracking-normal shrink-0 tabular-nums">
            {editedLabel ? <span>{editedLabel}</span> : null}
            {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </span>
        </button>
        {isOpen && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-[#365B43]/50 space-y-2">
            {subtitle && (
              <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3]">{subtitle}</div>
            )}
            {body}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          <Hand size={12} />
          <span>Hand &amp; Grip Controller</span>
        </span>
        {subtitle && (
          <span className="text-[10px] text-slate-600 dark:text-[#9CB0A3]">{subtitle}</span>
        )}
      </div>
      {body}
    </div>
  );
};

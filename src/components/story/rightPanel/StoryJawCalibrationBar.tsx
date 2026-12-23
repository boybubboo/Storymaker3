import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eye, Play, RotateCcw, SlidersHorizontal, Square, X } from 'lucide-react';
import type { StoryJawCalibration } from '../../../types/maker';
import {
  hasJawCalibration,
  remapNormalizedJawToRaw,
  resolveJawCalibration,
  updateJawCalibrationStop,
} from '../../../three/animation/jawCalibration';

export interface JawCalibrationPreviewState {
  characterId: string;
  rawJaw: number;
}

interface StoryJawCalibrationBarProps {
  characterId: string;
  characterName?: string;
  currentNormalizedJaw: number;
  jawCalibration?: StoryJawCalibration;
  jawCalibrationPreview?: JawCalibrationPreviewState | null;
  onChangeJawCalibrationPreview?: (next: JawCalibrationPreviewState | null) => void;
  onSaveJawCalibration: (next: StoryJawCalibration | undefined) => void;
  partLipsActive?: boolean;
  onTogglePartLips?: () => void;
}

const RAW_MIN = -1;
const RAW_MAX = 1.4;
const RAW_SPAN = RAW_MAX - RAW_MIN;

const toPct = (rawVal: number): number =>
  Math.min(100, Math.max(0, ((rawVal - RAW_MIN) / RAW_SPAN) * 100));

const fmtSigned = (v: number): string => {
  const clean = Math.abs(v) < 0.005 ? 0 : v;
  return clean > 0 ? `+${clean.toFixed(2)}` : clean.toFixed(2);
};

const easeInOutSine = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * t);

export const StoryJawCalibrationBar: React.FC<StoryJawCalibrationBarProps> = ({
  characterId,
  characterName,
  currentNormalizedJaw,
  jawCalibration,
  jawCalibrationPreview,
  onChangeJawCalibrationPreview,
  onSaveJawCalibration,
  partLipsActive = false,
  onTogglePartLips,
}) => {
  const [calibrating, setCalibrating] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [savedFlash, setSavedFlash] = useState<'close' | 'rest' | 'open' | 'reset' | null>(null);
  const sweepRafRef = useRef<number | null>(null);

  const isCalibrated = hasJawCalibration(jawCalibration);
  const resolved = resolveJawCalibration(jawCalibration);
  const isPreviewingThisChar =
    (calibrating || sweeping) &&
    jawCalibrationPreview !== null &&
    jawCalibrationPreview !== undefined &&
    jawCalibrationPreview.characterId === characterId;

  const rawPreviewVal = isPreviewingThisChar
    ? jawCalibrationPreview.rawJaw
    : remapNormalizedJawToRaw(currentNormalizedJaw, jawCalibration);

  const cancelSweep = useCallback((clearPreviewWhenIdle: boolean) => {
    if (sweepRafRef.current !== null) {
      cancelAnimationFrame(sweepRafRef.current);
      sweepRafRef.current = null;
    }
    setSweeping(false);
    if (clearPreviewWhenIdle) {
      onChangeJawCalibrationPreview?.(null);
    }
  }, [onChangeJawCalibrationPreview]);

  // Stop raw preview & any active sweep cleanly when unmounting or switching characters
  useEffect(() => {
    return () => {
      if (sweepRafRef.current !== null) {
        cancelAnimationFrame(sweepRafRef.current);
        sweepRafRef.current = null;
      }
      setSweeping(false);
      onChangeJawCalibrationPreview?.(null);
    };
  }, [characterId, onChangeJawCalibrationPreview]);

  // If external preview got cleared or moved to another char, fold cleanly
  useEffect(() => {
    if (
      (calibrating || sweeping) &&
      jawCalibrationPreview &&
      jawCalibrationPreview.characterId !== characterId
    ) {
      if (sweepRafRef.current !== null) {
        cancelAnimationFrame(sweepRafRef.current);
        sweepRafRef.current = null;
      }
      setSweeping(false);
      setCalibrating(false);
    }
  }, [calibrating, sweeping, jawCalibrationPreview, characterId]);

  const startSweep = () => {
    if (sweeping) {
      cancelSweep(!calibrating);
      return;
    }
    if (sweepRafRef.current !== null) {
      cancelAnimationFrame(sweepRafRef.current);
      sweepRafRef.current = null;
    }
    const closeStop = resolved.closePos;
    const restStop = resolved.restPos;
    const openStop = resolved.openPos;
    const returnRaw = calibrating ? rawPreviewVal : restStop;
    const startTime = performance.now();
    const durationMs = 1500;
    setSweeping(true);

    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - startTime) / durationMs));
      let rawJaw: number;
      if (p < 0.25) {
        const u = easeInOutSine(p / 0.25);
        rawJaw = restStop + (closeStop - restStop) * u;
      } else if (p < 0.5) {
        const u = easeInOutSine((p - 0.25) / 0.25);
        rawJaw = closeStop + (restStop - closeStop) * u;
      } else if (p < 0.78) {
        const u = easeInOutSine((p - 0.5) / 0.28);
        rawJaw = restStop + (openStop - restStop) * u;
      } else {
        const u = easeInOutSine((p - 0.78) / 0.22);
        rawJaw = openStop + (returnRaw - openStop) * u;
      }
      onChangeJawCalibrationPreview?.({
        characterId,
        rawJaw: Math.round(rawJaw * 1000) / 1000,
      });
      if (p < 1) {
        sweepRafRef.current = requestAnimationFrame(step);
      } else {
        sweepRafRef.current = null;
        setSweeping(false);
        if (!calibrating) {
          onChangeJawCalibrationPreview?.(null);
        }
      }
    };
    sweepRafRef.current = requestAnimationFrame(step);
  };

  const startCalibrating = () => {
    cancelSweep(false);
    const startRaw = remapNormalizedJawToRaw(currentNormalizedJaw, jawCalibration);
    setCalibrating(true);
    onChangeJawCalibrationPreview?.({ characterId, rawJaw: startRaw });
  };

  const stopCalibrating = () => {
    cancelSweep(false);
    setCalibrating(false);
    onChangeJawCalibrationPreview?.(null);
  };

  const setRawPreview = (nextRaw: number) => {
    cancelSweep(false);
    const clamped = Math.min(RAW_MAX, Math.max(RAW_MIN, Math.round(nextRaw * 100) / 100));
    onChangeJawCalibrationPreview?.({ characterId, rawJaw: clamped });
  };

  const handleCaptureStop = (stop: 'close' | 'rest' | 'open') => {
    const next = updateJawCalibrationStop(jawCalibration, stop, rawPreviewVal);
    onSaveJawCalibration(next);
    setSavedFlash(stop);
    window.setTimeout(() => setSavedFlash((cur) => (cur === stop ? null : cur)), 1100);
  };

  const handleRevertDefault = () => {
    cancelSweep(false);
    onSaveJawCalibration(undefined);
    if (calibrating) {
      setRawPreview(0);
    }
    setSavedFlash('reset');
    window.setTimeout(() => setSavedFlash((cur) => (cur === 'reset' ? null : cur)), 1100);
  };

  if (!calibrating) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1 text-[9.5px]">
        <div className="flex items-center gap-1 min-w-0 truncate">
          {isCalibrated ? (
            <span
              className="font-mono tabular-nums text-[#8B5E00] dark:text-[#F3C454] truncate"
              title={`Calibrated jaw spectrum for ${characterName ?? 'character'}: Close ${fmtSigned(resolved.closePos)} · Rest ${fmtSigned(resolved.restPos)} · Max Open ${fmtSigned(resolved.openPos)}`}
            >
              Limits {fmtSigned(resolved.closePos)} / {fmtSigned(resolved.restPos)} /{' '}
              {fmtSigned(resolved.openPos)}
            </span>
          ) : (
            <span className="text-slate-500 dark:text-[#9CB0A3] truncate">
              Jaw limits: Default
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {onTogglePartLips && (
            <button
              type="button"
              onClick={onTogglePartLips}
              title="Part lips to preview teeth & tongue tracking without changing mouth sliders"
              className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-extrabold transition-colors ${
                partLipsActive
                  ? 'border-[#F3C454] bg-[#F3C454]/25 text-[#8B5E00] dark:text-[#F3C454]'
                  : 'border-[#365B43]/75 bg-[#E6F0E4]/70 dark:bg-[#132319] text-slate-700 dark:text-[#C7DBC9] hover:border-[#F3C454] hover:text-[#8B5E00] dark:hover:text-[#F3C454]'
              }`}
            >
              <Eye size={8.5} />
              <span>Part Lips</span>
            </button>
          )}
          {onChangeJawCalibrationPreview && (
            <button
              type="button"
              onClick={startSweep}
              title={`Preview smooth Close (${fmtSigned(resolved.closePos)}) → Rest (${fmtSigned(resolved.restPos)}) → Max Open (${fmtSigned(resolved.openPos)}) sweep without editing keyframes`}
              className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-extrabold transition-colors ${
                sweeping
                  ? 'border-[#2BB673] bg-[#2BB673]/20 text-[#11643B] dark:text-[#6EE7B7]'
                  : 'border-[#365B43]/75 bg-[#E6F0E4]/70 dark:bg-[#132319] text-slate-700 dark:text-[#C7DBC9] hover:border-[#2BB673] hover:text-[#11643B] dark:hover:text-[#6EE7B7]'
              }`}
            >
              {sweeping ? <Square size={8} /> : <Play size={8} />}
              <span>{sweeping ? 'Stop' : 'Sweep'}</span>
            </button>
          )}
          {isCalibrated && (
            <button
              type="button"
              onClick={handleRevertDefault}
              title="Revert jaw limits to factory default"
              className="px-1.5 py-0.5 rounded border border-[#365B43]/75 bg-[#E6F0E4]/70 dark:bg-[#132319] text-slate-600 dark:text-[#9CB0A3] hover:text-rose-400 hover:border-rose-400/70 inline-flex items-center gap-0.5 font-bold transition-colors"
            >
              <RotateCcw size={9} />
              <span>Default</span>
            </button>
          )}
          <button
            type="button"
            onClick={startCalibrating}
            title="Set Close, Rest, and Max Open jaw limits for this character so presets never over-close or over-open"
            className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 font-extrabold transition-colors ${
              isCalibrated
                ? 'border-[#F3C454]/70 bg-[#F3C454]/15 text-[#8B5E00] dark:text-[#F3C454] hover:bg-[#F3C454]/25'
                : 'border-[#365B43]/75 bg-[#E6F0E4]/70 dark:bg-[#132319] text-slate-700 dark:text-[#C7DBC9] hover:border-[#F3C454] hover:text-[#8B5E00] dark:hover:text-[#F3C454]'
            }`}
          >
            <SlidersHorizontal size={9} />
            <span>{isCalibrated ? 'Edit Limits' : 'Calibrate Limits'}</span>
          </button>
        </div>
      </div>
    );
  }

  const closePct = toPct(resolved.closePos);
  const restPct = toPct(resolved.restPos);
  const openPct = toPct(resolved.openPos);
  const zeroPct = toPct(0);
  const curPct = toPct(rawPreviewVal);

  return (
    <div className="mt-1.5 p-2 rounded-lg bg-[#D7E8D4]/90 dark:bg-[#0D1E15] border border-[#F3C454]/80 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[10px] font-black uppercase tracking-wider text-[#8B5E00] dark:text-[#F3C454] truncate">
          Calibrate Jaw · {characterName?.split(' ')[0] ?? 'Character'}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {onTogglePartLips && (
            <button
              type="button"
              onClick={onTogglePartLips}
              title="Part lips to preview teeth & tongue while calibrating"
              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-extrabold inline-flex items-center gap-0.5 transition-colors ${
                partLipsActive
                  ? 'border-[#F3C454] bg-[#F3C454]/25 text-[#8B5E00] dark:text-[#F3C454]'
                  : 'border-[#365B43]/80 bg-[#E6F0E4]/80 dark:bg-[#15281D] text-slate-700 dark:text-[#DCE8DC] hover:border-[#F3C454]'
              }`}
            >
              <Eye size={8.5} />
              <span>Lips</span>
            </button>
          )}
          {onChangeJawCalibrationPreview && (
            <button
              type="button"
              onClick={startSweep}
              title={`Preview smooth Close → Rest → Max Open sweep`}
              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-extrabold inline-flex items-center gap-0.5 transition-colors ${
                sweeping
                  ? 'border-[#2BB673] bg-[#2BB673]/20 text-[#11643B] dark:text-[#6EE7B7]'
                  : 'border-[#365B43]/80 bg-[#E6F0E4]/80 dark:bg-[#15281D] text-slate-700 dark:text-[#DCE8DC] hover:border-[#2BB673]'
              }`}
            >
              {sweeping ? <Square size={8} /> : <Play size={8} />}
              <span>{sweeping ? 'Stop' : 'Sweep'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={stopCalibrating}
            className="px-2 py-0.5 rounded bg-[#F3C454] text-[#121A14] text-[9.5px] font-black inline-flex items-center gap-0.5 hover:brightness-105 shrink-0"
          >
            <Check size={10} />
            <span>Done</span>
          </button>
        </div>
      </div>

      {/* Raw unclamped jaw preview slider */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span
            onDoubleClick={() => setRawPreview(0)}
            title="Double-click to preview raw 0.00"
            className="text-slate-700 dark:text-[#DCE8DC] cursor-pointer select-none"
          >
            Raw Jaw Preview
          </span>
          <span className="font-mono tabular-nums text-[#8B5E00] dark:text-[#F3C454]">
            {fmtSigned(rawPreviewVal)}
          </span>
        </div>

        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            style={{ left: `${zeroPct}%` }}
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-3 rounded-full bg-slate-500/70 dark:bg-[#DCE8DC]/55"
          />
          <input
            type="range"
            min={RAW_MIN}
            max={RAW_MAX}
            step={0.01}
            value={rawPreviewVal}
            onDoubleClick={() => setRawPreview(0)}
            onChange={(e) => setRawPreview(Number(e.target.value))}
            className="relative z-10 w-full accent-[#F3C454] cursor-pointer"
          />
        </div>

        {/* Visual safe-range spectrum bar */}
        <div className="relative h-2 rounded-full bg-[#15251B]/30 dark:bg-[#07110B] border border-[#365B43]/60 overflow-hidden">
          <div
            style={{
              left: `${closePct}%`,
              width: `${Math.max(1.5, openPct - closePct)}%`,
            }}
            className="absolute inset-y-0 bg-[#2BB673]/55"
            title={`Safe jaw spectrum: ${fmtSigned(resolved.closePos)} to ${fmtSigned(resolved.openPos)}`}
          />
          <span
            style={{ left: `${restPct}%` }}
            className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-[#F3C454]"
            title={`Rest: ${fmtSigned(resolved.restPos)}`}
          />
          <span
            style={{ left: `${curPct}%` }}
            className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow"
          />
        </div>
      </div>

      {/* Save Close / Save Rest / Save Max Open buttons */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            {
              id: 'close' as const,
              label: 'Set Close',
              saved: jawCalibration?.closePos,
              fallback: resolved.closePos,
            },
            {
              id: 'rest' as const,
              label: 'Set Rest',
              saved: jawCalibration?.restPos,
              fallback: resolved.restPos,
            },
            {
              id: 'open' as const,
              label: 'Set Max Open',
              saved: jawCalibration?.openPos,
              fallback: resolved.openPos,
            },
          ] as const
        ).map((btn) => {
          const isSet = typeof btn.saved === 'number';
          const justSaved = savedFlash === btn.id;
          return (
            <div key={btn.id} className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => handleCaptureStop(btn.id)}
                className={`py-1 px-1 rounded text-[9.5px] font-black border transition-colors whitespace-nowrap ${
                  justSaved
                    ? 'bg-[#2BB673] text-[#07140C] border-[#2BB673]'
                    : 'bg-[#E6F0E4] dark:bg-[#15281D] text-slate-800 dark:text-[#ECF5EE] border-[#365B43] hover:border-[#F3C454] hover:text-[#8B5E00] dark:hover:text-[#F3C454]'
                }`}
              >
                {justSaved ? 'Saved ✓' : btn.label}
              </button>
              <button
                type="button"
                onClick={() => setRawPreview(btn.fallback)}
                title={`Preview ${isSet ? 'saved' : 'default'} ${btn.id} (${fmtSigned(btn.fallback)})`}
                className={`text-[9px] font-mono tabular-nums text-center rounded py-0.5 transition-colors ${
                  isSet
                    ? 'text-[#8B5E00] dark:text-[#F3C454] hover:bg-[#F3C454]/15'
                    : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-700 dark:hover:text-[#DCE8DC]'
                }`}
              >
                {isSet ? fmtSigned(btn.saved!) : 'default'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Revert to Default row */}
      <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-[#365B43]/40 text-[9px]">
        <span className="text-slate-600 dark:text-[#9CB0A3] truncate">
          Presets &amp; sliders stay inside saved limits
        </span>
        {isCalibrated ? (
          <button
            type="button"
            onClick={handleRevertDefault}
            className="px-1.5 py-0.5 rounded border border-rose-500/45 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 font-extrabold inline-flex items-center gap-0.5 shrink-0"
          >
            <RotateCcw size={9} />
            <span>{savedFlash === 'reset' ? 'Cleared' : 'Revert Default'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCalibrating}
            className="text-slate-500 dark:text-[#9CB0A3] hover:text-white inline-flex items-center gap-0.5 shrink-0"
          >
            <X size={9} />
            <span>Cancel</span>
          </button>
        )}
      </div>
    </div>
  );
};

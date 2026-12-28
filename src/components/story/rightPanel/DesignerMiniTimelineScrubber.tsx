import React, { useCallback, useRef, useState } from 'react';
import { Hand } from 'lucide-react';

export interface DesignerMiniTimelineKeyMarker {
  id: string;
  timeNorm: number;
  selected?: boolean;
  hasHandPose?: boolean;
  title?: string;
}

export interface DesignerMiniTimelineScrubberProps {
  value: number;
  onChange: (nextNorm: number) => void;
  ariaLabel: string;
  /** Emphasizes the playhead when there is an unkeyed sculpt draft at the current frame */
  hasUnsavedDraft?: boolean;
  /** Optional normalized phase markers (e.g. Action Designer entry/peak lines) */
  phaseMarkers?: number[];
  /** Optional trim window [0..1] */
  trimStart?: number;
  trimEnd?: number;
  /** Renders draggable Trim In / Trim Out bracket handles */
  showTrimHandles?: boolean;
  /** Highlights the trimmed window with a golden border frame */
  showTrimFrame?: boolean;
  trimStartTitle?: string;
  trimEndTitle?: string;
  onTrimStartChange?: (nextNorm: number) => void;
  onTrimEndChange?: (nextNorm: number) => void;
  /** Optional keyframe diamond markers */
  keyframes?: DesignerMiniTimelineKeyMarker[];
  onSelectKeyframe?: (key: DesignerMiniTimelineKeyMarker) => void;
  /** 'below' shows a dedicated keyframe diamond lane below the bar; 'inline' overlays on the track */
  keyframeLayout?: 'below' | 'inline';
  className?: string;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const DesignerMiniTimelineScrubber: React.FC<DesignerMiniTimelineScrubberProps> = ({
  value,
  onChange,
  ariaLabel,
  hasUnsavedDraft = false,
  phaseMarkers,
  trimStart = 0,
  trimEnd = 1,
  showTrimHandles = false,
  showTrimFrame = false,
  trimStartTitle,
  trimEndTitle,
  onTrimStartChange,
  onTrimEndChange,
  keyframes = [],
  onSelectKeyframe,
  keyframeLayout = 'below',
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [draggingMode, setDraggingMode] = useState<'playhead' | 'trimStart' | 'trimEnd' | null>(
    null
  );

  const clampedValue = clamp01(Number.isFinite(value) ? value : 0);
  const clampedStart = clamp01(trimStart);
  const clampedEnd = Math.max(clampedStart, clamp01(trimEnd));
  const trimSpan = Math.max(0, clampedEnd - clampedStart);

  const clientXToNorm = useCallback((clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1) return 0;
    const raw = (clientX - rect.left) / rect.width;
    return clamp01(Math.round(raw * 200) / 200);
  }, []);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setDraggingMode('playhead');
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(clientXToNorm(e.clientX));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMode !== 'playhead') return;
    e.preventDefault();
    onChange(clientXToNorm(e.clientX));
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMode !== 'playhead') return;
    setDraggingMode(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(clamp01(clampedValue + step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(clamp01(clampedValue - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(1);
    }
  };

  const activeFillLeftPct = clampedStart * 100;
  const activeFillWidthPct = Math.max(0, Math.min(clampedEnd, clampedValue) - clampedStart) * 100;
  const showBelowKeyLane = keyframeLayout === 'below' && keyframes.length > 0;
  const hasAnyHandKeyMarker = keyframes.some((kf) => kf.hasHandPose);
  const showInlineKeys = keyframeLayout === 'inline' && keyframes.length > 0;

  return (
    <div className={`select-none ${className}`}>
      {/* Horizontal padding keeps the bold 18px playhead handle unclipped at 0% and 100% */}
      <div className="px-2">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clampedValue * 100)}
          onKeyDown={handleKeyDown}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={() => setDraggingMode(null)}
          className="group relative h-9 flex items-center cursor-ew-resize touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454] rounded-md"
        >
          {/* Fat Recessed Timeline Groove (18px tall) */}
          <div className="relative w-full h-[18px] rounded-md bg-[#B7CEB4] dark:bg-[#13241A] border border-[#365B43]/80 shadow-inner overflow-hidden">
            {/* Subtle 25% / 50% / 75% ruler ticks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/4 top-0 h-2 w-px bg-slate-700/25 dark:bg-[#9CB0A3]/25"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-3 w-px bg-slate-700/35 dark:bg-[#9CB0A3]/35"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3/4 top-0 h-2 w-px bg-slate-700/25 dark:bg-[#9CB0A3]/25"
            />

            {/* Optional Active Trim Window Tint */}
            {showTrimFrame && (
              <div
                style={{
                  left: `${clampedStart * 100}%`,
                  width: `${trimSpan * 100}%`,
                }}
                className="pointer-events-none absolute inset-y-0 bg-[#2E7D4F]/30 dark:bg-[#4ADE80]/20"
              />
            )}

            {/* Active Playback Fill */}
            <div
              style={{
                left: `${activeFillLeftPct}%`,
                width: `${activeFillWidthPct}%`,
              }}
              className="pointer-events-none absolute inset-y-0 bg-gradient-to-r from-[#246A41] to-[#2E8B57] dark:from-[#26A665] dark:to-[#4ADE80]"
            />

            {/* Optional Phase Markers (e.g. Action Entry / Peak) */}
            {phaseMarkers?.map((m, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                style={{ left: `${clamp01(m) * 100}%` }}
                className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-slate-900/40 dark:bg-[#F3C454]/45"
              />
            ))}

            {/* Dimmed Trimmed-Out Regions */}
            {clampedStart > 0.004 && (
              <div
                style={{ left: 0, width: `${clampedStart * 100}%` }}
                className="pointer-events-none absolute inset-y-0 bg-slate-950/50 dark:bg-black/65"
              />
            )}
            {clampedEnd < 0.996 && (
              <div
                style={{ left: `${clampedEnd * 100}%`, right: 0 }}
                className="pointer-events-none absolute inset-y-0 bg-slate-950/50 dark:bg-black/65"
              />
            )}
          </div>

          {/* Golden Trim Frame Overlay */}
          {showTrimFrame && (
            <div
              aria-hidden="true"
              style={{
                left: `${clampedStart * 100}%`,
                width: `${trimSpan * 100}%`,
              }}
              className="pointer-events-none absolute h-[20px] border-y-2 border-[#F3C454]/85 rounded-sm z-10"
            />
          )}

          {/* Inline Keyframe Diamonds (Gesture Designer style) */}
          {showInlineKeys &&
            keyframes.map((kf) => (
              <button
                key={kf.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectKeyframe?.(kf);
                }}
                style={{ left: `${clamp01(kf.timeNorm) * 100}%` }}
                title={kf.title ?? `Jump to keyframe (${Math.round(kf.timeNorm * 100)}%)`}
                className={`absolute -translate-x-1/2 w-3 h-3 rotate-45 border-2 shadow-sm transition-transform hover:scale-125 z-20 ${
                  kf.selected
                    ? 'bg-[#FFF5CC] border-[#0B1B12] ring-2 ring-[#F3C454]'
                    : kf.hasHandPose
                    ? 'bg-[#F3C454] border-[#0B1B12] ring-1 ring-[#38BDF8]'
                    : 'bg-[#F3C454] border-[#0B1B12]'
                }`}
              />
            ))}

          {/* Draggable Trim In / Out Bracket Handles */}
          {showTrimHandles && onTrimStartChange && (
            <button
              type="button"
              aria-label="Drag trim start"
              title={trimStartTitle ?? `Trim Start: ${Math.round(clampedStart * 100)}%`}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setDraggingMode('trimStart');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (draggingMode !== 'trimStart') return;
                e.stopPropagation();
                e.preventDefault();
                onTrimStartChange(clientXToNorm(e.clientX));
              }}
              onPointerUp={(e) => {
                if (draggingMode === 'trimStart') {
                  setDraggingMode(null);
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }
              }}
              onPointerCancel={() => setDraggingMode(null)}
              style={{ left: `${clampedStart * 100}%` }}
              className={`absolute -translate-x-1/2 z-30 w-3.5 h-7 rounded-l-md border-2 border-[#0B1B12] shadow-md cursor-ew-resize flex items-center justify-center touch-none transition-colors ${
                draggingMode === 'trimStart' || clampedStart > 0.005
                  ? 'bg-[#F3C454] hover:bg-[#FFE082]'
                  : 'bg-[#467255] hover:bg-[#F3C454]'
              }`}
            >
              <span className="w-[2px] h-3 rounded-full bg-[#0B1B12]/75" />
            </button>
          )}

          {showTrimHandles && onTrimEndChange && (
            <button
              type="button"
              aria-label="Drag trim end"
              title={trimEndTitle ?? `Trim End: ${Math.round(clampedEnd * 100)}%`}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setDraggingMode('trimEnd');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (draggingMode !== 'trimEnd') return;
                e.stopPropagation();
                e.preventDefault();
                onTrimEndChange(clientXToNorm(e.clientX));
              }}
              onPointerUp={(e) => {
                if (draggingMode === 'trimEnd') {
                  setDraggingMode(null);
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }
              }}
              onPointerCancel={() => setDraggingMode(null)}
              style={{ left: `${clampedEnd * 100}%` }}
              className={`absolute -translate-x-1/2 z-30 w-3.5 h-7 rounded-r-md border-2 border-[#0B1B12] shadow-md cursor-ew-resize flex items-center justify-center touch-none transition-colors ${
                draggingMode === 'trimEnd' || clampedEnd < 0.995
                  ? 'bg-[#F3C454] hover:bg-[#FFE082]'
                  : 'bg-[#467255] hover:bg-[#F3C454]'
              }`}
            >
              <span className="w-[2px] h-3 rounded-full bg-[#0B1B12]/75" />
            </button>
          )}

          {/* Bold, Unmistakable Vertical Needle + Sculpted Grab Playhead */}
          <span
            aria-hidden="true"
            style={{ left: `${clampedValue * 100}%` }}
            className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 w-[3px] rounded-full bg-[#0B1B12]/80 z-20"
          />
          <span
            aria-hidden="true"
            style={{ left: `${clampedValue * 100}%` }}
            className={`pointer-events-none absolute -translate-x-1/2 z-20 w-[18px] h-8 rounded-md border-2 border-[#0B1B12] shadow-[0_2px_7px_rgba(0,0,0,0.45)] flex items-center justify-center gap-[2px] transition-transform duration-100 ${
              draggingMode === 'playhead'
                ? 'scale-110 bg-[#FFE082] ring-2 ring-white/85'
                : hasUnsavedDraft
                ? 'bg-[#F59E0B] ring-2 ring-[#F3C454]/90 group-hover:scale-105'
                : 'bg-[#F3C454] group-hover:bg-[#FFE082] group-hover:scale-105'
            }`}
          >
            <span className="w-[2px] h-3.5 rounded-full bg-[#0B1B12]/80" />
            <span className="w-[2px] h-3.5 rounded-full bg-[#0B1B12]/80" />
          </span>
        </div>

        {/* Dedicated Keyframe Diamond Lane Below (Action & Animation Inspector) */}
        {showBelowKeyLane && (
          <div
            className={`relative mt-0.5 ${hasAnyHandKeyMarker ? 'h-7 pt-0.5' : 'h-5 flex items-center'}`}
          >
            <div
              className={`w-full h-[2px] rounded-full bg-[#365B43]/35 ${
                hasAnyHandKeyMarker ? 'mt-2' : ''
              }`}
            />
            <span
              aria-hidden="true"
              style={{ left: `${clampedValue * 100}%` }}
              className={`pointer-events-none absolute top-0 -translate-x-1/2 w-[2px] bg-[#F3C454]/80 ${
                hasAnyHandKeyMarker ? 'h-5' : 'bottom-0'
              }`}
            />
            {keyframes.map((kf) => (
              <button
                key={kf.id}
                type="button"
                onClick={() => onSelectKeyframe?.(kf)}
                title={kf.title ?? `Keyframe at ${Math.round(kf.timeNorm * 100)}%`}
                style={{ left: `${clamp01(kf.timeNorm) * 100}%` }}
                className={`group/kf absolute -translate-x-1/2 flex flex-col items-center focus:outline-none ${
                  hasAnyHandKeyMarker ? 'top-0.5' : ''
                } ${kf.selected ? 'z-10' : 'z-[1]'}`}
              >
                <span
                  className={`block w-3 h-3 rotate-45 border-2 transition-transform group-hover/kf:scale-125 ${
                    kf.selected
                      ? 'bg-[#FFE082] border-[#0B1B12] ring-2 ring-[#F3C454]/75 scale-110'
                      : kf.hasHandPose
                      ? 'bg-[#F3C454] border-[#0B1B12]/90 ring-1 ring-sky-500 dark:ring-[#38BDF8]'
                      : 'bg-[#F3C454] border-[#0B1B12]/90 opacity-95'
                  }`}
                />
                {kf.hasHandPose && (
                  <Hand
                    size={9}
                    aria-hidden="true"
                    className={`mt-0.5 shrink-0 transition-colors ${
                      kf.selected
                        ? 'text-sky-700 dark:text-[#7DD3FC]'
                        : 'text-sky-700/90 dark:text-[#38BDF8]'
                    }`}
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

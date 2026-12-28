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
  const dragRef = useRef<'playhead' | 'trimStart' | 'trimEnd' | null>(null);
  const playheadGrabOffsetPxRef = useRef<number>(0);
  const [draggingMode, setDraggingMode] = useState<'playhead' | 'trimStart' | 'trimEnd' | null>(
    null
  );

  const clampedValue = clamp01(Number.isFinite(value) ? value : 0);
  const clampedStart = clamp01(trimStart);
  const clampedEnd = Math.max(clampedStart, clamp01(trimEnd));
  const trimSpan = Math.max(0, clampedEnd - clampedStart);

  const clientXToNorm = useCallback(
    (clientX: number, offsetPx = 0, fine = false): number => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1) return 0;
      const raw = (clientX - offsetPx - rect.left) / rect.width;
      const step = fine ? 1000 : 200;
      return clamp01(Math.round(raw * step) / step);
    },
    []
  );

  const endDrag = useCallback((el: HTMLElement | null, pointerId?: number) => {
    dragRef.current = null;
    playheadGrabOffsetPxRef.current = 0;
    setDraggingMode(null);
    if (el && pointerId !== undefined && el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  }, []);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    playheadGrabOffsetPxRef.current = 0;
    dragRef.current = 'playhead';
    setDraggingMode('playhead');
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(clientXToNorm(e.clientX, 0, e.shiftKey));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== 'playhead') return;
    e.preventDefault();
    onChange(clientXToNorm(e.clientX, playheadGrabOffsetPxRef.current, e.shiftKey));
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== 'playhead') return;
    endDrag(e.currentTarget, e.pointerId);
  };

  const handlePlayheadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const el = trackRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const handleCenterX = rect.left + clampedValue * rect.width;
      playheadGrabOffsetPxRef.current = e.clientX - handleCenterX;
    } else {
      playheadGrabOffsetPxRef.current = 0;
    }
    dragRef.current = 'playhead';
    setDraggingMode('playhead');
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePlayheadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== 'playhead') return;
    e.stopPropagation();
    e.preventDefault();
    onChange(clientXToNorm(e.clientX, playheadGrabOffsetPxRef.current, e.shiftKey));
  };

  const handlePlayheadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== 'playhead') return;
    e.stopPropagation();
    endDrag(e.currentTarget, e.pointerId);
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
      {/* Horizontal padding keeps the outward trim brackets and playhead handle unclipped at 0% and 100% */}
      <div className={showTrimHandles ? 'px-4' : 'px-2.5'}>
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
          onPointerCancel={(e) => endDrag(e.currentTarget, e.pointerId)}
          onLostPointerCapture={() => {
            if (dragRef.current === 'playhead') endDrag(null);
          }}
          className="group relative h-9 flex items-center cursor-ew-resize touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E] rounded-md"
        >
          {/* Fat Recessed Timeline Groove (18px tall) */}
          <div className="relative w-full h-[18px] rounded-md bg-[#DCE3DA] dark:bg-[#131915] border border-black/[0.14] dark:border-white/[0.1] shadow-inner overflow-hidden">
            {/* Subtle 25% / 50% / 75% ruler ticks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/4 top-0 h-2 w-px bg-slate-700/20 dark:bg-[#9AA39C]/20"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-3 w-px bg-slate-700/30 dark:bg-[#9AA39C]/30"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3/4 top-0 h-2 w-px bg-slate-700/20 dark:bg-[#9AA39C]/20"
            />

            {/* Optional Active Trim Window Tint */}
            {showTrimFrame && (
              <div
                style={{
                  left: `${clampedStart * 100}%`,
                  width: `${trimSpan * 100}%`,
                }}
                className="pointer-events-none absolute inset-y-0 bg-[#5A8770]/22 dark:bg-[#5A8770]/20"
              />
            )}

            {/* Active Playback Fill */}
            <div
              style={{
                left: `${activeFillLeftPct}%`,
                width: `${activeFillWidthPct}%`,
              }}
              className="pointer-events-none absolute inset-y-0 bg-gradient-to-r from-[#4D7761] to-[#68997F] dark:from-[#48715B] dark:to-[#64947A]"
            />

            {/* Optional Phase Markers (e.g. Action Entry / Peak) */}
            {phaseMarkers?.map((m, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                style={{ left: `${clamp01(m) * 100}%` }}
                className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-slate-900/30 dark:bg-[#DEC37E]/45"
              />
            ))}

            {/* Dimmed Trimmed-Out Regions */}
            {clampedStart > 0.004 && (
              <div
                style={{ left: 0, width: `${clampedStart * 100}%` }}
                className="pointer-events-none absolute inset-y-0 bg-slate-950/40 dark:bg-black/60"
              />
            )}
            {clampedEnd < 0.996 && (
              <div
                style={{ left: `${clampedEnd * 100}%`, right: 0 }}
                className="pointer-events-none absolute inset-y-0 bg-slate-950/40 dark:bg-black/60"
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
              className="pointer-events-none absolute h-[20px] border-y-2 border-[#DEC37E]/80 rounded-sm z-10"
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
                className={`absolute -translate-x-1/2 w-3 h-3 rotate-45 border-[1.5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_2px_rgba(0,0,0,0.3)] transition-transform hover:scale-125 z-20 ${
                  kf.selected
                    ? 'bg-[#EDE0B2] border-[#1B1D19] ring-2 ring-[#DEC37E]'
                    : kf.hasHandPose
                    ? 'bg-[#DEC37E] border-[#1B1D19] ring-1 ring-[#6398B5]'
                    : 'bg-[#DEC37E] border-[#1B1D19]'
                }`}
              />
            ))}

          {/* Draggable Trim In / Out Bracket Handles (anchored outward so they never block the playhead) */}
          {showTrimHandles && onTrimStartChange && (
            <button
              type="button"
              aria-label="Drag trim start"
              title={trimStartTitle ?? `Trim Start: ${Math.round(clampedStart * 100)}%`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                e.preventDefault();
                dragRef.current = 'trimStart';
                setDraggingMode('trimStart');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (dragRef.current !== 'trimStart') return;
                e.stopPropagation();
                e.preventDefault();
                onTrimStartChange(clientXToNorm(e.clientX, 0, e.shiftKey));
              }}
              onPointerUp={(e) => {
                if (dragRef.current !== 'trimStart') return;
                e.stopPropagation();
                endDrag(e.currentTarget, e.pointerId);
              }}
              onPointerCancel={(e) => {
                if (dragRef.current === 'trimStart') endDrag(e.currentTarget, e.pointerId);
              }}
              onLostPointerCapture={() => {
                if (dragRef.current === 'trimStart') endDrag(null);
              }}
              style={{ left: `${clampedStart * 100}%` }}
              className={`absolute -translate-x-full z-30 w-3 h-7 rounded-l-md border border-[#1B1D19] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1.5px_3px_rgba(0,0,0,0.35)] cursor-ew-resize flex items-center justify-center touch-none transition-colors ${
                draggingMode === 'trimStart' || clampedStart > 0.005
                  ? 'bg-[#DEC37E] hover:bg-[#EDE0B2]'
                  : 'bg-[#537361] hover:bg-[#DEC37E]'
              }`}
            >
              <span className="w-[2px] h-3 rounded-full bg-[#1B1D19]/75" />
            </button>
          )}

          {showTrimHandles && onTrimEndChange && (
            <button
              type="button"
              aria-label="Drag trim end"
              title={trimEndTitle ?? `Trim End: ${Math.round(clampedEnd * 100)}%`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                e.preventDefault();
                dragRef.current = 'trimEnd';
                setDraggingMode('trimEnd');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (dragRef.current !== 'trimEnd') return;
                e.stopPropagation();
                e.preventDefault();
                onTrimEndChange(clientXToNorm(e.clientX, 0, e.shiftKey));
              }}
              onPointerUp={(e) => {
                if (dragRef.current !== 'trimEnd') return;
                e.stopPropagation();
                endDrag(e.currentTarget, e.pointerId);
              }}
              onPointerCancel={(e) => {
                if (dragRef.current === 'trimEnd') endDrag(e.currentTarget, e.pointerId);
              }}
              onLostPointerCapture={() => {
                if (dragRef.current === 'trimEnd') endDrag(null);
              }}
              style={{ left: `${clampedEnd * 100}%` }}
              className={`absolute translate-x-0 z-30 w-3 h-7 rounded-r-md border border-[#1B1D19] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1.5px_3px_rgba(0,0,0,0.35)] cursor-ew-resize flex items-center justify-center touch-none transition-colors ${
                draggingMode === 'trimEnd' || clampedEnd < 0.995
                  ? 'bg-[#DEC37E] hover:bg-[#EDE0B2]'
                  : 'bg-[#537361] hover:bg-[#DEC37E]'
              }`}
            >
              <span className="w-[2px] h-3 rounded-full bg-[#1B1D19]/75" />
            </button>
          )}

          {/* Bold Vertical Needle + Directly Grabbable Yellow Playhead (z-40, always on top) */}
          <span
            aria-hidden="true"
            style={{ left: `${clampedValue * 100}%` }}
            className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 w-[3px] rounded-full bg-[#1B1D19]/75 z-20"
          />
          <div
            role="presentation"
            title="Drag playhead to scrub (hold Shift for fine precision)"
            onPointerDown={handlePlayheadPointerDown}
            onPointerMove={handlePlayheadPointerMove}
            onPointerUp={handlePlayheadPointerUp}
            onPointerCancel={(e) => {
              if (dragRef.current === 'playhead') endDrag(e.currentTarget, e.pointerId);
            }}
            onLostPointerCapture={() => {
              if (dragRef.current === 'playhead') endDrag(null);
            }}
            style={{ left: `${clampedValue * 100}%` }}
            className={`absolute -translate-x-1/2 z-40 w-[18px] h-8 rounded-md border border-[#1B1D19] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-1.5px_0_rgba(122,96,30,0.3),0_2px_6px_rgba(0,0,0,0.4)] flex items-center justify-center gap-[2px] touch-none transition-transform duration-75 ${
              draggingMode === 'playhead'
                ? 'cursor-grabbing scale-110 bg-[#EDE0B2] ring-2 ring-white/75'
                : hasUnsavedDraft
                ? 'cursor-grab bg-[#D9A75A] ring-2 ring-[#DEC37E]/85 hover:scale-105'
                : 'cursor-grab bg-[#DEC37E] hover:bg-[#EDE0B2] hover:scale-105'
            }`}
          >
            <span className="pointer-events-none w-[2px] h-3.5 rounded-full bg-[#1B1D19]/75" />
            <span className="pointer-events-none w-[2px] h-3.5 rounded-full bg-[#1B1D19]/75" />
          </div>
        </div>

        {/* Dedicated Keyframe Diamond Lane Below (Action & Animation Inspector) */}
        {showBelowKeyLane && (
          <div
            className={`relative mt-0.5 ${hasAnyHandKeyMarker ? 'h-7 pt-0.5' : 'h-5 flex items-center'}`}
          >
            <div
              className={`w-full h-[2px] rounded-full bg-black/[0.1] dark:bg-white/[0.12] ${
                hasAnyHandKeyMarker ? 'mt-2' : ''
              }`}
            />
            <span
              aria-hidden="true"
              style={{ left: `${clampedValue * 100}%` }}
              className={`pointer-events-none absolute top-0 -translate-x-1/2 w-[2px] bg-[#DEC37E]/80 ${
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
                  className={`block w-3 h-3 rotate-45 border-[1.5px] transition-transform group-hover/kf:scale-125 ${
                    kf.selected
                      ? 'bg-[#EDE0B2] border-[#1B1D19] ring-2 ring-[#DEC37E]/75 scale-110'
                      : kf.hasHandPose
                      ? 'bg-[#DEC37E] border-[#1B1D19]/90 ring-1 ring-[#6398B5]'
                      : 'bg-[#DEC37E] border-[#1B1D19]/90 opacity-95'
                  }`}
                />
                {kf.hasHandPose && (
                  <Hand
                    size={9}
                    aria-hidden="true"
                    className={`mt-0.5 shrink-0 transition-colors ${
                      kf.selected
                        ? 'text-sky-700 dark:text-[#82B8D4]'
                        : 'text-sky-700/90 dark:text-[#6398B5]'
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

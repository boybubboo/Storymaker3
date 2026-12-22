import React, { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, X } from 'lucide-react';
import {
  resetSplitComparePosition,
  setSplitCompareActive,
  setSplitComparePosition,
  useSplitCompare,
} from '../../three/rendering/splitCompareStore';

interface SplitCompareOverlayProps {
  beforeLabel?: string;
  afterLabel?: string;
  /** Optional vertical lift for the bottom bar if a toolbar sits at the bottom edge */
  bottomOffsetClass?: string;
  /** Optional quiet notice when no look/lighting effects are currently enabled */
  inactiveEffectsHint?: string;
}

export const SplitCompareOverlay: React.FC<SplitCompareOverlayProps> = ({
  beforeLabel = 'Before',
  afterLabel = 'After',
  bottomOffsetClass = 'bottom-4',
  inactiveEffectsHint,
}) => {
  const { active, position } = useSplitCompare();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  // Cleanly exit Compare when pressing Escape
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSplitCompareActive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  // Turn off compare cleanly when leaving the viewport (e.g. switching stages)
  useEffect(() => {
    return () => {
      setSplitCompareActive(false);
    };
  }, []);

  if (!active) return null;

  const pct = Math.round(position * 100);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const norm = (clientX - rect.left) / rect.width;
    setSplitComparePosition(norm);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    setDragging(false);
  };

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitComparePosition(position - 0.02);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitComparePosition(position + 0.02);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSplitComparePosition(0.05);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSplitComparePosition(0.95);
    }
  };

  return (
    <div
      ref={containerRef}
      aria-label="Before and After split preview"
      className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden"
    >
      {/* Vertical hairline + draggable grab strip */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Drag to compare before and after lighting"
        aria-valuemin={4}
        aria-valuemax={96}
        aria-valuenow={pct}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={(e) => {
          e.stopPropagation();
          resetSplitComparePosition();
        }}
        onKeyDown={handleSliderKeyDown}
        style={{ left: `${position * 100}%` }}
        className="pointer-events-auto absolute top-0 bottom-0 -ml-4 w-8 cursor-ew-resize group focus-visible:outline-none"
      >
        {/* Crisp luminous 1px divider with subtle dark halo */}
        <div
          className={`absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] transition-colors ${
            dragging ? 'bg-white' : 'bg-white/85 group-hover:bg-white'
          } shadow-[0_0_0_1px_rgba(0,0,0,0.45)]`}
        />

        {/* Contextual side labels near top of divider */}
        {position > 0.14 && (
          <div className="pointer-events-none absolute top-4 right-[calc(50%+10px)] px-2 py-0.5 rounded-md bg-slate-950/80 border border-white/15 text-[11px] font-semibold text-white/90 whitespace-nowrap shadow-md">
            {beforeLabel}
          </div>
        )}
        {position < 0.86 && (
          <div className="pointer-events-none absolute top-4 left-[calc(50%+10px)] px-2 py-0.5 rounded-md bg-slate-950/80 border border-white/15 text-[11px] font-semibold text-white whitespace-nowrap shadow-md">
            {afterLabel}
          </div>
        )}

        {/* Tactile center drag handle */}
        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/88 border text-white shadow-[0_4px_16px_rgba(0,0,0,0.5)] flex items-center justify-center transition-transform ${
            dragging
              ? 'scale-110 border-white'
              : 'border-white/35 group-hover:scale-105 group-hover:border-white/80 group-focus-visible:ring-2 group-focus-visible:ring-white'
          }`}
          title="Drag left or right to compare (double-click to center)"
        >
          <MoveHorizontal size={15} />
        </div>
      </div>

      {/* Quiet bottom-center dismiss & recenter bar */}
      <div
        className={`pointer-events-auto absolute ${bottomOffsetClass} left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/88 border border-white/15 text-white shadow-xl whitespace-nowrap`}
      >
        <span className="text-[11px] font-semibold text-white/85">
          {inactiveEffectsHint ?? 'Split Preview'}
        </span>
        <span aria-hidden="true" className="text-white/30">
          ·
        </span>
        <button
          type="button"
          onClick={resetSplitComparePosition}
          title="Reset divider to center"
          className="text-[11px] font-mono tabular-nums text-white/75 hover:text-white transition-colors"
        >
          {pct}%
        </button>
        <span aria-hidden="true" className="text-white/30">
          ·
        </span>
        <button
          type="button"
          onClick={() => setSplitCompareActive(false)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-white hover:text-amber-300 transition-colors"
        >
          <X size={12} />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';

export interface VolumetricFogShapePatch {
  volumetricFogSoftness?: number;
  volumetricFogSharpness?: number;
  volumetricFogNoise?: number;
  volumetricFogPatchiness?: number;
  volumetricFogSpeed?: number;
}

export interface VolumetricFogTunePopoverProps {
  /** Visual language matching the host panel ('world' slate/sky or 'inspector' forest/emerald). */
  theme?: 'world' | 'inspector';
  /** Preferred side to open relative to the trigger; flips automatically near viewport edges. */
  preferredSide?: 'left' | 'right';
  /** Vertical transition spread in meters (1..25, default 8.5). */
  softness: number;
  /** Edge blur (0) to crisp sculpted banks (1, default 0.3). */
  sharpness: number;
  /** Organic boundary noise & undulation (0..2, default 0.95). */
  noise: number;
  /** Continuous sheet (0) to isolated fog banks (1, default 0.45). */
  patchiness: number;
  /** Mist drift speed multiplier (0..3, default 0.75). */
  speed: number;
  onChange: (patch: VolumetricFogShapePatch) => void;
  onReset?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

const DEFAULT_SOFTNESS = 8.5;
const DEFAULT_SHARPNESS = 0.3;
const DEFAULT_NOISE = 0.95;
const DEFAULT_PATCHINESS = 0.45;
const DEFAULT_SPEED = 0.75;

const POPOVER_WIDTH = 276;
const POPOVER_EST_HEIGHT = 360;
const VIEWPORT_MARGIN = 12;

export const VolumetricFogTunePopover: React.FC<VolumetricFogTunePopoverProps> = ({
  theme = 'world',
  preferredSide = 'right',
  softness,
  sharpness,
  noise,
  patchiness,
  speed,
  onChange,
  onReset,
  disabled = false,
  ariaLabel = 'Tune volumetric mist edge, breakup, and drift',
}) => {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; side: 'left' | 'right' }>({
    top: 0,
    left: 0,
    side: preferredSide,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelH = panelRef.current?.offsetHeight ?? POPOVER_EST_HEIGHT;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 10;

    let side: 'left' | 'right' = preferredSide;
    let left =
      preferredSide === 'left' ? rect.left - POPOVER_WIDTH - gap : rect.right + gap;

    if (side === 'left' && left < VIEWPORT_MARGIN) {
      const rightCandidate = rect.right + gap;
      if (rightCandidate + POPOVER_WIDTH <= vw - VIEWPORT_MARGIN) {
        side = 'right';
        left = rightCandidate;
      } else {
        left = Math.max(
          VIEWPORT_MARGIN,
          Math.min(vw - POPOVER_WIDTH - VIEWPORT_MARGIN, rect.right - POPOVER_WIDTH)
        );
      }
    } else if (side === 'right' && left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
      const leftCandidate = rect.left - POPOVER_WIDTH - gap;
      if (leftCandidate >= VIEWPORT_MARGIN) {
        side = 'left';
        left = leftCandidate;
      } else {
        left = Math.max(VIEWPORT_MARGIN, vw - POPOVER_WIDTH - VIEWPORT_MARGIN);
      }
    }

    const centeredTop = rect.top + rect.height / 2 - panelH / 2;
    const top = Math.max(VIEWPORT_MARGIN, Math.min(vh - panelH - VIEWPORT_MARGIN, centeredTop));
    setCoords({ top, left, side });
  }, [preferredSide]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleReposition = () => updatePosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        clearTimers();
        setPinned(false);
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearTimers();
        setPinned(false);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePosition, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const scheduleOpen = () => {
    if (disabled) return;
    clearTimers();
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 110);
  };

  const scheduleClose = () => {
    clearTimers();
    if (pinned || isDragging) return;
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 190);
  };

  const handleTogglePin = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    clearTimers();
    if (open && pinned) {
      setPinned(false);
      setOpen(false);
    } else {
      setPinned(true);
      setOpen(true);
    }
  };

  const isShapeModified =
    Math.abs(softness - DEFAULT_SOFTNESS) > 0.1 ||
    Math.abs(sharpness - DEFAULT_SHARPNESS) > 0.02 ||
    Math.abs(noise - DEFAULT_NOISE) > 0.02 ||
    Math.abs(patchiness - DEFAULT_PATCHINESS) > 0.02 ||
    Math.abs(speed - DEFAULT_SPEED) > 0.02;

  const isInspector = theme === 'inspector';

  const triggerClasses = isInspector
    ? `inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BB673]/70 ${
        open
          ? 'bg-[#2BB673]/20 text-emerald-950 dark:text-[#6EE7B7] ring-1 ring-[#2BB673]/60'
          : 'bg-emerald-950/[0.06] dark:bg-white/[0.06] text-emerald-900/90 dark:text-[#C8DCD0] hover:bg-[#2BB673]/15 hover:text-emerald-950 dark:hover:text-[#6EE7B7]'
      }`
    : `inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
        open
          ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 ring-1 ring-sky-400/50'
          : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-sky-500/12 hover:text-sky-800 dark:hover:text-sky-300'
      }`;

  const panelClasses = isInspector
    ? 'bg-[#F3F8F2]/95 dark:bg-[#0D1A13]/95 border border-[#365B43]/70 dark:border-[#3E6A4E]/80 text-slate-900 dark:text-[#E8F2EA] shadow-xl shadow-black/25'
    : 'bg-white/95 dark:bg-[#141824]/95 border border-slate-200/90 dark:border-white/12 text-slate-900 dark:text-slate-100 shadow-xl shadow-black/25';

  const dividerClass = isInspector
    ? 'border-emerald-900/10 dark:border-white/10'
    : 'border-slate-200/80 dark:border-white/10';

  const sliderAccent = isInspector ? 'accent-[#2BB673]' : 'accent-[#38BDF8]';

  const handleResetShape = () => {
    if (onReset) {
      onReset();
      return;
    }
    onChange({
      volumetricFogSoftness: DEFAULT_SOFTNESS,
      volumetricFogSharpness: DEFAULT_SHARPNESS,
      volumetricFogNoise: DEFAULT_NOISE,
      volumetricFogPatchiness: DEFAULT_PATCHINESS,
      volumetricFogSpeed: DEFAULT_SPEED,
    });
  };

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Volumetric mist shaping"
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleClose}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: POPOVER_WIDTH,
              zIndex: 9999,
            }}
            className={`rounded-xl p-4 backdrop-blur-md transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${panelClasses}`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-xs font-semibold tracking-tight">Mist Shaping</div>
              <div className="flex items-center gap-1">
                {isShapeModified && (
                  <button
                    type="button"
                    onClick={handleResetShape}
                    title="Reset mist shaping to defaults"
                    aria-label="Reset mist shaping to defaults"
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      isInspector
                        ? 'text-emerald-800/80 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#6EE7B7] hover:bg-black/5 dark:hover:bg-white/5'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <RotateCcw size={10} />
                    <span>Reset</span>
                  </button>
                )}
                {pinned && (
                  <button
                    type="button"
                    onClick={() => {
                      clearTimers();
                      setPinned(false);
                      setOpen(false);
                    }}
                    aria-label="Close mist shaping"
                    className={`rounded-md p-1 transition-colors ${
                      isInspector
                        ? 'text-emerald-800/70 dark:text-[#9CB0A3] hover:bg-black/5 dark:hover:bg-white/10'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Edge & Transition */}
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium opacity-85">Edge Spread</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {softness.toFixed(1)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  step={0.5}
                  value={softness}
                  aria-label="Edge spread"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => onChange({ volumetricFogSoftness: Number(e.target.value) })}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55">
                  <span>Tight</span>
                  <span>Wide</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium opacity-85">Edge Crispness</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {Math.round(sharpness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={sharpness}
                  aria-label="Edge crispness"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => onChange({ volumetricFogSharpness: Number(e.target.value) })}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55">
                  <span>Feathery</span>
                  <span>Sculpted</span>
                </div>
              </div>
            </div>

            {/* Hairline Divider */}
            <div className={`my-3 border-t ${dividerClass}`} />

            {/* Organic Breakup & Drift */}
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium opacity-85">Noise Breakup</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {Math.round(noise * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={noise}
                  aria-label="Noise breakup"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => onChange({ volumetricFogNoise: Number(e.target.value) })}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55">
                  <span>Smooth</span>
                  <span>Billowy</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium opacity-85">Patch Separation</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {Math.round(patchiness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={patchiness}
                  aria-label="Patch separation"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => onChange({ volumetricFogPatchiness: Number(e.target.value) })}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55">
                  <span>Sheet</span>
                  <span>Banks</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium opacity-85">Drift Speed</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {Math.round(speed * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3.0}
                  step={0.05}
                  value={speed}
                  aria-label="Drift speed"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => onChange({ volumetricFogSpeed: Number(e.target.value) })}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55">
                  <span>Still</span>
                  <span>Brisk</span>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onMouseEnter={scheduleOpen}
        onMouseLeave={scheduleClose}
        onClick={handleTogglePin}
        className={`${triggerClasses} ${disabled ? 'opacity-40 pointer-events-none' : ''}`}
      >
        <SlidersHorizontal size={11} className="shrink-0 opacity-80" />
        <span>Shape</span>
      </button>
      {popover}
    </>
  );
};

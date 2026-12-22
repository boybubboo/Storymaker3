import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';

export interface LightShaftTunePopoverProps {
  /** Visual language matching the host panel ('world' slate/amber or 'story' forest/gold). */
  theme?: 'world' | 'story';
  /** Preferred side to open relative to the trigger badge; flips automatically if near viewport edge. */
  preferredSide?: 'left' | 'right';
  /** Shaft edge softness (0.15 = crisp rays, 1.0 = silky diffused haze). */
  softness: number;
  defaultSoftness?: number;
  onChangeSoftness: (next: number) => void;
  /** Dust mote density (0..1 for World Atmosphere, 0.1..1.5 for Story Mode). */
  moteDensity: number;
  defaultMoteDensity?: number;
  moteMin?: number;
  moteMax?: number;
  onChangeMoteDensity: (next: number) => void;
  /** Optional explicit dust motes toggle (used in Story Mode). */
  motesEnabled?: boolean;
  onToggleMotes?: (next: boolean) => void;
  /** Disable opening when parent light shafts are turned off, if desired. */
  disabled?: boolean;
  /** Compact mode shows a shorter badge label for dense inspector headers. */
  compact?: boolean;
  /** Optional custom aria label for trigger button. */
  ariaLabel?: string;
}

const POPOVER_WIDTH = 264;
const POPOVER_EST_HEIGHT = 204;
const VIEWPORT_MARGIN = 12;

export const LightShaftTunePopover: React.FC<LightShaftTunePopoverProps> = ({
  theme = 'world',
  preferredSide = 'left',
  softness,
  defaultSoftness = 0.65,
  onChangeSoftness,
  moteDensity,
  defaultMoteDensity = 0.5,
  moteMin = 0,
  moteMax = 1,
  onChangeMoteDensity,
  motesEnabled,
  onToggleMotes,
  disabled = false,
  compact = false,
  ariaLabel = 'Tune light shaft softness and dust motes',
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
        left = Math.max(VIEWPORT_MARGIN, Math.min(vw - POPOVER_WIDTH - VIEWPORT_MARGIN, rect.right - POPOVER_WIDTH));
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
  }, [open, updatePosition, motesEnabled]);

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

  const softPct = Math.round(softness * 100);
  const effectiveMotesOn = motesEnabled === undefined ? moteDensity > 0.01 : motesEnabled;
  const motePct = effectiveMotesOn ? Math.round(moteDensity * 100) : 0;
  const isModified =
    Math.abs(softness - defaultSoftness) > 0.02 ||
    Math.abs(moteDensity - defaultMoteDensity) > 0.02;

  const isStory = theme === 'story';

  const triggerClasses = isStory
    ? `inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454]/70 ${
        open
          ? 'bg-[#F3C454]/20 text-emerald-950 dark:text-[#F3C454] ring-1 ring-[#F3C454]/60'
          : 'bg-emerald-950/[0.06] dark:bg-white/[0.06] text-emerald-900/90 dark:text-[#C8DCD0] hover:bg-[#F3C454]/15 hover:text-emerald-950 dark:hover:text-[#F3C454]'
      }`
    : `inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
        open
          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-400/50'
          : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-amber-500/12 hover:text-amber-800 dark:hover:text-amber-300'
      }`;

  const panelClasses = isStory
    ? 'bg-[#F3F8F2]/95 dark:bg-[#0D1A13]/95 border border-[#365B43]/70 dark:border-[#3E6A4E]/80 text-slate-900 dark:text-[#E8F2EA] shadow-xl shadow-black/25'
    : 'bg-white/95 dark:bg-[#141824]/95 border border-slate-200/90 dark:border-white/12 text-slate-900 dark:text-slate-100 shadow-xl shadow-black/25';

  const sliderAccent = isStory ? 'accent-[#E8B73E]' : 'accent-[#F59E0B]';

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Light shaft tuning"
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
              <div className="text-xs font-semibold tracking-tight">Light Shaft Tuning</div>
              <div className="flex items-center gap-1">
                {isModified && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSoftness(defaultSoftness);
                      onChangeMoteDensity(defaultMoteDensity);
                    }}
                    title="Reset to default"
                    aria-label="Reset shaft softness and mote density"
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      isStory
                        ? 'text-emerald-800/80 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#F3C454] hover:bg-black/5 dark:hover:bg-white/5'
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
                    aria-label="Close light shaft tuning"
                    className={`rounded-md p-1 transition-colors ${
                      isStory
                        ? 'text-emerald-800/70 dark:text-[#9CB0A3] hover:bg-black/5 dark:hover:bg-white/10'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Shaft Softness */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium opacity-85">Shaft Softness</span>
                <span className="font-mono tabular-nums text-[10px] opacity-70">{softPct}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1.0}
                step={0.05}
                value={softness}
                aria-label="Shaft softness"
                onPointerDown={() => setIsDragging(true)}
                onPointerUp={() => setIsDragging(false)}
                onBlur={() => setIsDragging(false)}
                onChange={(e) => onChangeSoftness(Number(e.target.value))}
                className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
              />
              <div className="flex items-center justify-between text-[10px] opacity-55">
                <span>Crisp</span>
                <span>Diffused</span>
              </div>
            </div>

            {/* Hairline Divider */}
            <div
              className={`my-3 border-t ${
                isStory
                  ? 'border-emerald-900/10 dark:border-white/10'
                  : 'border-slate-200/80 dark:border-white/10'
              }`}
            />

            {/* Dust Motes Density (+ optional toggle in Story Mode) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium opacity-85">Dust Motes</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-[10px] opacity-70">
                    {effectiveMotesOn ? `${motePct}%` : 'Off'}
                  </span>
                  {onToggleMotes && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectiveMotesOn}
                      aria-label="Toggle dust motes"
                      onClick={() => onToggleMotes(!effectiveMotesOn)}
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                        effectiveMotesOn
                          ? isStory
                            ? 'bg-[#3D8B5B]'
                            : 'bg-amber-500'
                          : 'bg-slate-300 dark:bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                          effectiveMotesOn ? 'translate-x-[14px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </button>
                  )}
                </div>
              </div>

              <div className={effectiveMotesOn ? 'opacity-100 transition-opacity' : 'opacity-40 transition-opacity'}>
                <input
                  type="range"
                  min={moteMin}
                  max={moteMax}
                  step={0.05}
                  value={moteDensity}
                  aria-label="Dust mote density"
                  onPointerDown={() => setIsDragging(true)}
                  onPointerUp={() => setIsDragging(false)}
                  onBlur={() => setIsDragging(false)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (onToggleMotes && !effectiveMotesOn && val > moteMin) {
                      onToggleMotes(true);
                    }
                    onChangeMoteDensity(val);
                  }}
                  className={`w-full h-1.5 cursor-pointer ${sliderAccent}`}
                />
                <div className="flex items-center justify-between text-[10px] opacity-55 mt-1">
                  <span>{moteMin === 0 ? 'None' : 'Sparse'}</span>
                  <span>Rich</span>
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
        <span className="tabular-nums">
          {compact ? `${softPct}% · ${motePct}%` : `Soft ${softPct}% · Motes ${motePct}%`}
        </span>
      </button>
      {popover}
    </>
  );
};

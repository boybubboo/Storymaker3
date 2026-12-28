import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  PanelLeft,
  Pause,
  Play,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import type { StoryFps } from '../../types/maker';
import { formatFrameTimecode } from './storyHelpers';

interface StoryMobileTopBarProps {
  leftTabLabel: string;
  leftOpen: boolean;
  onToggleLeft: () => void;
  toolsOpen: boolean;
  onToggleTools: () => void;
  rightOpen: boolean;
  hasSelection: boolean;
  onToggleRight: () => void;
  frameMode: 'full' | '9:16';
  onChangeFrameMode: (mode: 'full' | '9:16') => void;
  children?: React.ReactNode;
}

/**
 * Compact iPhone-only top strip with toggles for the left panel drawer,
 * collapsible tool menu, and right inspector drawer.
 */
export const StoryMobileTopBar: React.FC<StoryMobileTopBarProps> = ({
  leftTabLabel,
  leftOpen,
  onToggleLeft,
  toolsOpen,
  onToggleTools,
  rightOpen,
  hasSelection,
  onToggleRight,
  frameMode,
  onChangeFrameMode,
  children,
}) => {
  return (
    <div className="shrink-0 z-20 bg-[#E7ECE5] dark:bg-[#0E110F] border-b border-[#BAC4BB] dark:border-[#2C352F] select-none">
      <div className="h-11 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={onToggleLeft}
          aria-expanded={leftOpen}
          aria-label={leftOpen ? 'Close studio panel' : 'Open studio panel'}
          className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 transition-all shrink-0 ${
            leftOpen
              ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D]'
              : 'bg-[#E2E7E0] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#C1CBC2] dark:border-[#2D3630] active:bg-[#DCE3DA] dark:active:bg-[#212824]'
          }`}
        >
          <PanelLeft size={14} strokeWidth={2.4} />
          <span className="truncate max-w-[78px]">{leftTabLabel}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTools}
          aria-expanded={toolsOpen}
          aria-label={toolsOpen ? 'Collapse tools menu' : 'Expand tools menu'}
          className={`min-h-[36px] px-3 rounded-xl border text-[11px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1 transition-all shrink-0 ${
            toolsOpen
              ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D]'
              : 'bg-[#E2E7E0] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#C1CBC2] dark:border-[#2D3630] active:bg-[#DCE3DA] dark:active:bg-[#212824]'
          }`}
        >
          <Wrench size={13} strokeWidth={2.4} />
          <span>Tools</span>
          {toolsOpen ? <ChevronUp size={13} strokeWidth={2.6} /> : <ChevronDown size={13} strokeWidth={2.6} />}
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          aria-expanded={rightOpen}
          aria-label={rightOpen ? 'Close inspector panel' : 'Open inspector panel'}
          className={`relative min-h-[36px] px-2.5 rounded-xl border text-[11px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 transition-all shrink-0 ${
            rightOpen
              ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D]'
              : 'bg-[#E2E7E0] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#C1CBC2] dark:border-[#2D3630] active:bg-[#DCE3DA] dark:active:bg-[#212824]'
          }`}
        >
          <SlidersHorizontal size={14} strokeWidth={2.4} />
          <span>Modify</span>
          {hasSelection && !rightOpen && (
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-[#DEC37E] shrink-0"
            />
          )}
        </button>
      </div>

      {toolsOpen && (
        <div className="border-t border-[#BAC4BB] dark:border-[#2C352F] bg-[#DCE3DA] dark:bg-[#111412]">
          <div className="overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {children}
          </div>
          <div className="pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] py-1.5 border-t border-[#BAC4BB] dark:border-[#262E29] flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
              iPhone View
            </span>
            <div className="inline-flex items-center rounded-lg bg-[#E7ECE5] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-0.5">
              <button
                type="button"
                onClick={() => onChangeFrameMode('full')}
                aria-pressed={frameMode === 'full'}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide transition-colors ${
                  frameMode === 'full'
                    ? 'bg-[#DEC37E] text-[#1B1D19]'
                    : 'text-slate-600 dark:text-[#9AA39C]'
                }`}
              >
                Full
              </button>
              <button
                type="button"
                onClick={() => onChangeFrameMode('9:16')}
                aria-pressed={frameMode === '9:16'}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide transition-colors ${
                  frameMode === '9:16'
                    ? 'bg-[#DEC37E] text-[#1B1D19]'
                    : 'text-slate-600 dark:text-[#9AA39C]'
                }`}
              >
                9:16
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface StoryMobileDrawerProps {
  side: 'left' | 'right';
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Slide-over iPhone drawer. Uses a solid dark scrim (no backdrop-blur)
 * so the underlying WebGL canvas never stalls on mobile GPUs.
 */
export const StoryMobileDrawer: React.FC<StoryMobileDrawerProps> = ({
  side,
  title,
  open,
  onClose,
  children,
}) => {
  const isLeft = side === 'left';

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      <div
        className="absolute inset-0 bg-black/55"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal={open ? 'true' : undefined}
        aria-label={title}
        className={`absolute inset-y-0 ${
          isLeft ? 'left-0 w-[min(88vw,340px)] border-r' : 'right-0 w-[min(90vw,360px)] border-l'
        } max-w-full bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ${
          isLeft ? 'pl-[env(safe-area-inset-left)]' : 'pr-[env(safe-area-inset-right)]'
        } transition-transform duration-200 ease-out will-change-transform ${
          open
            ? 'translate-x-0'
            : isLeft
            ? '-translate-x-full'
            : 'translate-x-full'
        }`}
      >
        <div className="shrink-0 h-11 px-3 bg-[#E7ECE5] dark:bg-[#0E110F] border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-2">
          <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E] truncate">
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-9 h-9 rounded-xl bg-[#E2E7E0] dark:bg-[#191E1B] border border-[#C1CBC2] dark:border-[#2D3630] text-slate-700 dark:text-[#CDD4CE] active:border-[#DEC37E] flex items-center justify-center shrink-0"
          >
            <X size={16} strokeWidth={2.6} />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col p-1.5 overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
};

interface StoryMobileTimelineDockProps {
  open: boolean;
  onToggleOpen: () => void;
  isPlaying: boolean;
  playhead: number;
  durationSec: number;
  fps: StoryFps;
  onTogglePlay: () => void;
  onScrub: (timeNorm: number) => void;
  children: React.ReactNode;
}

/**
 * Collapsible bottom timeline bar for iPhone.
 * Stays anchored at the bottom with safe-area padding so the user can
 * play/scrub while collapsed or expand upward for full keyframe editing.
 */
export const StoryMobileTimelineDock: React.FC<StoryMobileTimelineDockProps> = ({
  open,
  onToggleOpen,
  isPlaying,
  playhead,
  durationSec,
  fps,
  onTogglePlay,
  onScrub,
  children,
}) => {
  const timecode = formatFrameTimecode(playhead, durationSec, fps);

  return (
    <div className="shrink-0 z-20 bg-[#E7ECE5] dark:bg-[#0E110F] border-t border-[#BAC4BB] dark:border-[#2C352F] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {open ? (
        <div className="flex flex-col h-[min(46dvh,330px)] min-h-0">
          <div className="shrink-0 h-10 px-2.5 bg-[#E7ECE5] dark:bg-[#0E110F] border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                  isPlaying
                    ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75'
                    : 'bg-[#5A8770] text-[#F4F7F4] border-[#3F6351]'
                }`}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} fill="currentColor" />}
              </button>
              <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                Timeline
              </span>
              <span className="text-[11px] font-mono font-bold tabular-nums text-slate-600 dark:text-[#D5DCD6] truncate">
                {timecode}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Collapse timeline"
              className="min-h-[32px] px-2.5 rounded-lg bg-[#E2E7E0] dark:bg-[#191E1B] border border-[#C1CBC2] dark:border-[#2D3630] text-slate-700 dark:text-[#CDD4CE] text-[11px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1 shrink-0"
            >
              <span>Hide</span>
              <ChevronDown size={13} strokeWidth={2.5} />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {children}
          </div>
        </div>
      ) : (
        <div className="h-12 px-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isPlaying
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75'
                : 'bg-[#5A8770] text-[#F4F7F4] border-[#3F6351]'
            }`}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
          </button>

          <span className="text-[11px] font-mono font-bold tabular-nums text-slate-800 dark:text-[#ECEFEA] shrink-0 min-w-[54px]">
            {timecode}
          </span>

          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={Math.max(0, Math.min(1, playhead))}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            aria-label="Scrub timeline"
            className="flex-1 min-w-0 h-8 accent-[#DEC37E] cursor-pointer"
          />

          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded="false"
            aria-label="Expand timeline"
            className="min-h-[36px] px-2.5 rounded-xl bg-[#E2E7E0] dark:bg-[#191E1B] border border-[#C1CBC2] dark:border-[#2D3630] text-slate-700 dark:text-[#CDD4CE] active:border-[#DEC37E] text-[11px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1 shrink-0"
          >
            <span>Timeline</span>
            <ChevronUp size={13} strokeWidth={2.6} />
          </button>
        </div>
      )}
    </div>
  );
};

export const MaybeMobileTopBar: React.FC<
  StoryMobileTopBarProps & { enabled: boolean }
> = ({ enabled, children, ...props }) =>
  enabled ? <StoryMobileTopBar {...props}>{children}</StoryMobileTopBar> : <>{children}</>;

export const MaybeMobileDrawer: React.FC<
  StoryMobileDrawerProps & { enabled: boolean }
> = ({ enabled, children, ...props }) =>
  enabled ? <StoryMobileDrawer {...props}>{children}</StoryMobileDrawer> : <>{children}</>;

export const MaybeMobileTimelineDock: React.FC<
  StoryMobileTimelineDockProps & { enabled: boolean }
> = ({ enabled, children, ...props }) =>
  enabled ? (
    <StoryMobileTimelineDock {...props}>{children}</StoryMobileTimelineDock>
  ) : (
    <>{children}</>
  );


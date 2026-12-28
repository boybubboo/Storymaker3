import React, { useCallback, useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';

export type ToolHelpAccent = 'sky' | 'gold' | 'emerald' | 'amber';

export interface ToolHelpEntry {
  title: string;
  tag: string;
  shortcut?: string;
  summary: string;
  tip: string;
  accent?: ToolHelpAccent;
}

const ACCENT_STYLES: Record<
  ToolHelpAccent,
  { border: string; badgeBg: string; badgeText: string }
> = {
  sky: {
    border: 'border-[#6398B5]/70',
    badgeBg: 'bg-[#6398B5]/15',
    badgeText: 'text-[#8EC0D8]',
  },
  gold: {
    border: 'border-[#DEC37E]/70',
    badgeBg: 'bg-[#DEC37E]/15',
    badgeText: 'text-[#DEC37E]',
  },
  emerald: {
    border: 'border-[#5A8770]/75',
    badgeBg: 'bg-[#5A8770]/20',
    badgeText: 'text-[#8BB59D]',
  },
  amber: {
    border: 'border-[#CF8B57]/75',
    badgeBg: 'bg-[#CF8B57]/15',
    badgeText: 'text-[#E1A87B]',
  },
};

export function useShowTipsPreference(storageKey: string, defaultValue = true) {
  const [showTips, setShowTipsState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === '0' || saved === 'false') return false;
      if (saved === '1' || saved === 'true') return true;
    } catch {
      // ignore storage errors
    }
    return defaultValue;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, showTips ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [storageKey, showTips]);

  const toggleShowTips = useCallback(() => {
    setShowTipsState((prev) => !prev);
  }, []);

  return { showTips, setShowTips: setShowTipsState, toggleShowTips };
}

export const ToolHoverHelpCard: React.FC<{
  entry: ToolHelpEntry;
  className?: string;
}> = ({ entry, className = '' }) => {
  const accent = ACCENT_STYLES[entry.accent ?? 'sky'];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none w-full max-w-[540px] rounded-2xl bg-[#111412] border-2 px-5 py-4 shadow-[0_14px_36px_rgba(0,0,0,0.58)] ${accent.border} ${className}`}
    >
      <div className="flex items-start justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <h3 className="text-[16px] font-extrabold text-white tracking-tight leading-snug">
            {entry.title}
          </h3>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shrink-0 ${accent.badgeBg} ${accent.badgeText}`}
          >
            {entry.tag}
          </span>
        </div>
        {entry.shortcut && (
          <kbd className="px-2 py-0.5 rounded-md bg-[#1E2420] border border-[#323B35] text-[11px] font-bold text-[#E5E8E4] shrink-0">
            {entry.shortcut}
          </kbd>
        )}
      </div>
      <p className="text-[13.5px] leading-relaxed text-[#D8DFD9] font-medium">
        {entry.summary}
      </p>
      <div className="mt-2.5 pt-2 border-t border-white/[0.08] text-[12px] leading-snug text-[#DEC37E] font-semibold">
        Tip: {entry.tip}
      </div>
    </div>
  );
};

export const ShowTipsToggleButton: React.FC<{
  active: boolean;
  onToggle: () => void;
  variant?: 'sculpt' | 'story';
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  compact?: boolean;
}> = ({
  active,
  onToggle,
  variant = 'sculpt',
  onMouseEnter,
  onMouseLeave,
  compact = false,
}) => {
  const classes =
    variant === 'story'
      ? active
        ? 'h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-[11px] font-semibold transition-all active:translate-y-[0.5px] bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
        : 'h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-[11px] font-semibold transition-all active:translate-y-[0.5px] bg-[#E5EAE3] dark:bg-[#1E2420] text-slate-700 dark:text-zinc-300 border-[#BFC8BF] dark:border-[#323B35] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
      : active
      ? 'h-7 px-2 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors bg-[#DEC37E]/20 text-[#DEC37E] border border-[#DEC37E]/55'
      : 'h-7 px-2 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors text-[#9AA89F] hover:text-white hover:bg-[#232925] border border-transparent';

  return (
    <button
      type="button"
      onClick={onToggle}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      aria-pressed={active}
      aria-label={active ? 'Hide hover tool tips' : 'Show hover tool tips'}
      className={`shrink-0 ${classes}`}
    >
      <HelpCircle size={variant === 'story' ? 12 : 13} strokeWidth={2.4} />
      {!compact && <span className="hidden sm:inline">{active ? 'Tips' : 'Tips Off'}</span>}
    </button>
  );
};

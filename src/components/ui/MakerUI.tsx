import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { StudioTheme } from '../../types/maker';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import { MakerIcon } from './IconMap';

export const MakerCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: string;
}> = ({ children, className = '', padding = 'p-4.5' }) => (
  <div className={`rounded-2xl ${EMBOSSED_PANEL_CLASS} ${padding} ${className}`}>
    {children}
  </div>
);

export const FieldLabel: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => (
  <div
    className={`text-[10.5px] font-bold tracking-[0.08em] uppercase text-slate-600 dark:text-[#9AA89F] ${className}`}
  >
    {text}
  </div>
);

export const IconBadge: React.FC<{
  symbol: string;
  tint?: string;
  size?: number;
}> = ({ symbol, tint = '#5A8770', size = 44 }) => (
  <div
    className="flex items-center justify-center shrink-0 border border-[#BAC4BB] dark:border-[#2C352F]"
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.28),
      backgroundColor: `${tint}20`,
      color: tint,
    }}
  >
    <MakerIcon symbol={symbol} size={Math.round(size * 0.45)} color={tint} />
  </div>
);

export const Pill: React.FC<{
  text: string;
  symbol?: string;
  tint?: string;
}> = ({ text, symbol, tint = '#9AA89F' }) => (
  <span
    className="inline-flex items-center gap-1.5 text-[11px] font-bold leading-none"
    style={{ color: tint }}
  >
    {symbol && <MakerIcon symbol={symbol} size={11} color={tint} />}
    <span>{text}</span>
  </span>
);

export const ThemeToggle: React.FC<{
  theme: StudioTheme;
  onChange: (next: StudioTheme) => void;
  compact?: boolean;
}> = ({ theme, onChange, compact = false }) => (
  <div
    role="group"
    aria-label="Theme mode"
    className="inline-flex items-center p-0.5 rounded-xl bg-[#E3E8E1] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F]"
  >
    <button
      type="button"
      onClick={() => onChange('dark')}
      title="Dark studio mode"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-bold transition-colors ${
        theme === 'dark'
          ? 'bg-[#DEC37E] text-[#1B1D19] border border-[#9B854B]/70 shadow-xs'
          : 'text-slate-700 dark:text-[#9AA89F] hover:text-slate-900 dark:hover:text-white'
      }`}
    >
      <Moon size={13} />
      {!compact && <span>Dark</span>}
    </button>
    <button
      type="button"
      onClick={() => onChange('light')}
      title="Light mode"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-bold transition-colors ${
        theme === 'light'
          ? 'bg-[#DEC37E] text-[#1B1D19] border border-[#9B854B]/70 shadow-xs'
          : 'text-slate-700 dark:text-[#9AA89F] hover:text-slate-900 dark:hover:text-white'
      }`}
    >
      <Sun size={13} />
      {!compact && <span>Light</span>}
    </button>
  </div>
);

export const EmptyHint: React.FC<{
  symbol: string;
  title: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
}> = ({ symbol, title, message, actionTitle, onAction }) => (
  <div className="flex flex-col items-center justify-center text-center py-8 px-4 gap-3">
    <IconBadge symbol={symbol} tint="#DEC37E" size={56} />
    <div className="space-y-1 max-w-sm">
      <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F4F3EE]">{title}</h3>
      <p className="text-xs text-slate-600 dark:text-[#9AA89F] leading-relaxed">{message}</p>
    </div>
    {actionTitle && onAction && (
      <button
        type="button"
        onClick={onAction}
        className={`mt-1 px-4 py-2 rounded-2xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        {actionTitle}
      </button>
    )}
  </div>
);

export const CountTile: React.FC<{
  value: string;
  label: string;
  tint: string;
}> = ({ value, label, tint }) => (
  <div className="rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] p-3 text-left">
    <div className="text-xl font-black tabular-nums" style={{ color: tint }}>
      {value}
    </div>
    <div className="text-[11px] font-bold text-slate-600 dark:text-[#9AA89F]">{label}</div>
  </div>
);

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

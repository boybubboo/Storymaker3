import React from 'react';

export const CompactSliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs font-bold">
      <span className="text-slate-800 dark:text-[#E5E8E4] truncate">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number(value.toFixed(2))}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(min, parsed)));
          }}
          className="w-16 px-2 py-1 rounded-lg bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-right font-mono tabular-nums text-xs text-[#856A28] dark:text-[#DEC37E] focus:outline-none focus:border-[#DEC37E]"
        />
        {unit && <span className="text-[11px] text-slate-500 dark:text-[#9AA39C]">{unit}</span>}
      </div>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-[#DEC37E]"
    />
  </div>
);

export const VisemeMouthGlyph: React.FC<{
  width: number;
  height: number;
  roundness: number;
}> = ({ width, height, roundness }) => {
  const rx = 14 * width;
  const ry = Math.max(1.2, 9 * height);
  const cornerR = ry * roundness;
  return (
    <svg width="36" height="22" viewBox="0 0 36 22" fill="none" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="34"
        height="20"
        rx="6"
        fill="#161A17"
        stroke="#2C352F"
        strokeWidth="1.2"
      />
      <rect
        x={18 - rx}
        y={11 - ry}
        width={rx * 2}
        height={ry * 2}
        rx={Math.max(1.2, cornerR)}
        fill="#8E2936"
        stroke="#DEC37E"
        strokeWidth="1.2"
      />
      {height > 0.25 && (
        <line
          x1={18 - rx * 0.65}
          y1={11 - ry * 0.55}
          x2={18 + rx * 0.65}
          y2={11 - ry * 0.55}
          stroke="#F0F2EF"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const PlantedFeetIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5.5 16.5v-4.5a2 2 0 0 1 2-2h.8a2 2 0 0 1 1.9 1.4l.7 2.6a1.6 1.6 0 0 1-1.5 2H5.5Z" />
    <path d="M18.5 16.5v-4.5a2 2 0 0 0-2-2h-.8a2 2 0 0 0-1.9 1.4l-.7 2.6a1.6 1.6 0 0 0 1.5 2h3.9Z" />
    <line x1="2.5" y1="20" x2="21.5" y2="20" strokeWidth="2.4" />
  </svg>
);

export type AssetCategoryTab = 'all' | 'character' | 'prop' | 'fx' | 'animation' | 'backdrop' | 'audio' | 'import';

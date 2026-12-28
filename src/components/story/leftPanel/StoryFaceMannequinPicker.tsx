import React, { useState } from 'react';

export type StoryFaceRegion =
  | 'head'
  | 'eyebrows'
  | 'eyelids'
  | 'eyes'
  | 'nostrils'
  | 'cheeks'
  | 'upperLip'
  | 'lowerLip'
  | 'upperTeeth'
  | 'lowerTeeth'
  | 'tongue';

export const FACE_REGION_META: Record<
  StoryFaceRegion,
  { label: string; hint: string }
> = {
  head: { label: 'Head', hint: 'Tilt L/R, Tilt Fwd/Back, Turn, Upright Shift' },
  eyebrows: { label: 'Eyebrows', hint: 'Raise, Tilt, Inner, Mid, Outer' },
  eyelids: { label: 'Eyelids', hint: 'Upper Lid, Lower Lid, Angle, Squint' },
  eyes: { label: 'Eyes (Eyeballs)', hint: 'Eye Open, Gaze L/R, Gaze Up/Down' },
  nostrils: { label: 'Nostrils', hint: 'Nostril Flare' },
  cheeks: { label: 'Cheeks', hint: 'Cheek Puff / Hollow' },
  upperLip: { label: 'Upper Lip', hint: 'Upper Lip Lift, Smile, Width' },
  lowerLip: { label: 'Lower Lip', hint: 'Lower Lip Drop, Corners, Seal' },
  upperTeeth: { label: 'Upper Teeth', hint: 'Slide, Depth, Height' },
  lowerTeeth: { label: 'Lower Teeth', hint: 'Slide, Depth, Height' },
  tongue: { label: 'Tongue', hint: 'Tongue Out & Tongue Up (Viseme)' },
};

const ALL_REGIONS: StoryFaceRegion[] = [
  'head',
  'eyebrows',
  'eyelids',
  'eyes',
  'nostrils',
  'cheeks',
  'upperLip',
  'lowerLip',
  'upperTeeth',
  'lowerTeeth',
  'tongue',
];

interface StoryFaceMannequinPickerProps {
  selectedRegion: StoryFaceRegion | null;
  onSelectRegion: (region: StoryFaceRegion) => void;
}

export const StoryFaceMannequinPicker: React.FC<StoryFaceMannequinPickerProps> = ({
  selectedRegion,
  onSelectRegion,
}) => {
  const [hoveredRegion, setHoveredRegion] = useState<StoryFaceRegion | null>(null);
  const activeRegion = hoveredRegion ?? selectedRegion;

  const regionStyle = (region: StoryFaceRegion, baseFill: string, baseStroke: string) => {
    const isSel = selectedRegion === region;
    const isHov = hoveredRegion === region;
    if (isSel) {
      return {
        fill: '#DEC37E',
        fillOpacity: 0.45,
        stroke: '#DEC37E',
        strokeWidth: 2.2,
      };
    }
    if (isHov) {
      return {
        fill: '#5A8770',
        fillOpacity: 0.38,
        stroke: '#8BB59D',
        strokeWidth: 1.8,
      };
    }
    return {
      fill: baseFill,
      fillOpacity: 0.72,
      stroke: baseStroke,
      strokeWidth: 1.2,
    };
  };

  const interactiveProps = (region: StoryFaceRegion) => ({
    onClick: () => onSelectRegion(region),
    onMouseEnter: () => setHoveredRegion(region),
    onMouseLeave: () => setHoveredRegion(null),
    style: { cursor: 'pointer' },
  });

  return (
    <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
          Face Picker
        </span>
        <span className="text-[11px] font-bold text-[#2D4F3E] dark:text-[#8BB59D] truncate">
          {activeRegion ? FACE_REGION_META[activeRegion].label : 'Touch any part'}
        </span>
      </div>

      <div className="flex justify-center">
        <svg
          viewBox="0 0 200 220"
          className="w-44 h-48 select-none drop-shadow-sm"
          role="img"
          aria-label="Interactive face mannequin"
        >
          {/* Head silhouette (clickable for Head Tilt/Turn/Shift) */}
          <path
            d="M 42 82 C 42 30, 158 30, 158 82 L 155 135 C 152 178, 126 204, 100 206 C 74 204, 48 178, 45 135 Z"
            {...interactiveProps('head')}
            {...regionStyle('head', '#1D2420', '#4A594F')}
            fillOpacity={selectedRegion === 'head' ? 0.35 : hoveredRegion === 'head' ? 0.28 : 0.95}
          />

          {/* Ears (non-interactive context) */}
          <ellipse cx="38" cy="108" rx="6" ry="14" fill="#161C18" stroke="#4A594F" strokeWidth="1.5" />
          <ellipse cx="162" cy="108" rx="6" ry="14" fill="#161C18" stroke="#4A594F" strokeWidth="1.5" />

          {/* Cheeks */}
          <g {...interactiveProps('cheeks')}>
            <ellipse
              cx="63"
              cy="128"
              rx="16"
              ry="12"
              {...regionStyle('cheeks', '#2E3A33', '#5A7062')}
            />
            <ellipse
              cx="137"
              cy="128"
              rx="16"
              ry="12"
              {...regionStyle('cheeks', '#2E3A33', '#5A7062')}
            />
          </g>

          {/* Eyebrows */}
          <g {...interactiveProps('eyebrows')}>
            <path
              d="M 55 72 Q 71 62 87 69 Q 71 68 55 75 Z"
              {...regionStyle('eyebrows', '#44574B', '#7B9685')}
            />
            <path
              d="M 145 72 Q 129 62 113 69 Q 129 68 145 75 Z"
              {...regionStyle('eyebrows', '#44574B', '#7B9685')}
            />
          </g>

          {/* Eyelids (upper & lower crescents around eyes) */}
          <g {...interactiveProps('eyelids')}>
            <path
              d="M 56 91 Q 72 78 88 91 Q 72 84 56 91 Z"
              {...regionStyle('eyelids', '#37473D', '#6D8877')}
            />
            <path
              d="M 56 95 Q 72 104 88 95 Q 72 100 56 95 Z"
              {...regionStyle('eyelids', '#37473D', '#6D8877')}
            />
            <path
              d="M 112 91 Q 128 78 144 91 Q 128 84 112 91 Z"
              {...regionStyle('eyelids', '#37473D', '#6D8877')}
            />
            <path
              d="M 112 95 Q 128 104 144 95 Q 128 100 112 95 Z"
              {...regionStyle('eyelids', '#37473D', '#6D8877')}
            />
          </g>

          {/* Eyes (Eyeballs) */}
          <g {...interactiveProps('eyes')}>
            <ellipse
              cx="72"
              cy="93"
              rx="12"
              ry="7"
              {...regionStyle('eyes', '#DCE3DA', '#849E8E')}
            />
            <circle cx="72" cy="93" r="4.2" fill="#1E2922" pointerEvents="none" />
            <circle cx="73.3" cy="91.7" r="1.3" fill="#FFFFFF" pointerEvents="none" />
            <ellipse
              cx="128"
              cy="93"
              rx="12"
              ry="7"
              {...regionStyle('eyes', '#DCE3DA', '#849E8E')}
            />
            <circle cx="128" cy="93" r="4.2" fill="#1E2922" pointerEvents="none" />
            <circle cx="129.3" cy="91.7" r="1.3" fill="#FFFFFF" pointerEvents="none" />
          </g>

          {/* Nose bridge (context) */}
          <path
            d="M 100 84 L 96 118 Q 100 123 104 118 L 100 84"
            fill="none"
            stroke="#5A7062"
            strokeWidth="1.4"
            pointerEvents="none"
          />

          {/* Nostrils */}
          <g {...interactiveProps('nostrils')}>
            <ellipse
              cx="92"
              cy="122"
              rx="5.5"
              ry="4"
              {...regionStyle('nostrils', '#2A3830', '#7B9685')}
            />
            <ellipse
              cx="108"
              cy="122"
              rx="5.5"
              ry="4"
              {...regionStyle('nostrils', '#2A3830', '#7B9685')}
            />
          </g>

          {/* Mouth interior cavity */}
          <path
            d="M 74 152 Q 100 144 126 152 Q 124 176 100 178 Q 76 176 74 152 Z"
            fill="#111513"
            stroke="#36423A"
            strokeWidth="1"
            pointerEvents="none"
          />

          {/* Upper Teeth */}
          <g {...interactiveProps('upperTeeth')}>
            <path
              d="M 80 152 Q 100 149 120 152 L 118 159 Q 100 160 82 159 Z"
              {...regionStyle('upperTeeth', '#E5EAE4', '#98A69D')}
            />
          </g>

          {/* Lower Teeth */}
          <g {...interactiveProps('lowerTeeth')}>
            <path
              d="M 82 168 Q 100 170 118 168 L 117 174 Q 100 176 83 174 Z"
              {...regionStyle('lowerTeeth', '#D8E0D7', '#8B9A90')}
            />
          </g>

          {/* Tongue */}
          <g {...interactiveProps('tongue')}>
            <path
              d="M 86 164 Q 100 159 114 164 Q 112 172 100 172 Q 88 172 86 164 Z"
              {...regionStyle('tongue', '#9E616B', '#B87B85')}
            />
          </g>

          {/* Upper Lip */}
          <g {...interactiveProps('upperLip')}>
            <path
              d="M 71 151 Q 87 141 100 146 Q 113 141 129 151 Q 113 152 100 150 Q 87 152 71 151 Z"
              {...regionStyle('upperLip', '#4A6153', '#849E8E')}
            />
          </g>

          {/* Lower Lip */}
          <g {...interactiveProps('lowerLip')}>
            <path
              d="M 72 153 Q 86 177 100 178 Q 114 177 128 153 Q 114 184 100 185 Q 86 184 72 153 Z"
              {...regionStyle('lowerLip', '#3E5346', '#849E8E')}
            />
          </g>
        </svg>
      </div>

      {activeRegion && (
        <div className="px-2.5 py-1.5 rounded-xl bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-800 dark:text-[#E5E8E4] flex items-center justify-between gap-2">
          <span className="font-extrabold text-[#856A28] dark:text-[#DEC37E] shrink-0">
            {FACE_REGION_META[activeRegion].label}
          </span>
          <span className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
            {FACE_REGION_META[activeRegion].hint}
          </span>
        </div>
      )}

      {/* Quick Part Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {ALL_REGIONS.map((reg) => {
          const active = selectedRegion === reg;
          return (
            <button
              key={reg}
              type="button"
              onClick={() => onSelectRegion(reg)}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                active
                  ? 'bg-[#DEC37E] text-[#1A160B] border-[#B69A54]'
                  : 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#C1CBC2] dark:border-[#2D3630] hover:border-[#9B854B]/70'
              }`}
            >
              {FACE_REGION_META[reg].label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

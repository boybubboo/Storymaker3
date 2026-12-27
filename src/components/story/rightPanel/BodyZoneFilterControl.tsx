import React from 'react';
import type { GestureBodyZone, GestureBodyZones } from '../storyGestureDesigner';

interface BodyZoneFilterControlProps {
  bodyZones: GestureBodyZones;
  onToggleZone: (zone: GestureBodyZone) => void;
  previewBaseMode?: 'stand' | 'walk';
}

const ZONE_META: Record<GestureBodyZone, { label: string; tip: string }> = {
  head: { label: 'Head', tip: 'Head & neck' },
  torso: { label: 'Torso', tip: 'Hips, spine & chest' },
  rightArm: { label: 'R Arm', tip: "Character's right arm & hand (viewer left)" },
  leftArm: { label: 'L Arm', tip: "Character's left arm & hand (viewer right)" },
  legs: { label: 'Legs', tip: 'Legs & feet' },
};

/**
 * Interactive silhouette paired with anatomically aligned body-zone toggles.
 * Clicking either a body region on the figure or its matching button toggles that zone live.
 */
export const BodyZoneFilterControl: React.FC<BodyZoneFilterControlProps> = ({
  bodyZones,
  onToggleZone,
  previewBaseMode = 'stand',
}) => {
  const handleKeyToggle = (e: React.KeyboardEvent, zone: GestureBodyZone) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggleZone(zone);
    }
  };

  const zoneShapeClass = (zone: GestureBodyZone) =>
    bodyZones[zone]
      ? 'fill-[#2BB673] stroke-[#0F3D24] dark:fill-[#2BB673] dark:stroke-[#9AF0C0] opacity-100 cursor-pointer transition-all duration-150 hover:brightness-110'
      : 'fill-[#9BB19A]/35 stroke-[#365B43]/55 dark:fill-[#23382B]/45 dark:stroke-[#4F6E5B]/60 opacity-45 cursor-pointer transition-all duration-150 hover:opacity-80';

  const walkLegsHint = previewBaseMode === 'walk' && !bodyZones.legs;
  const walkTorsoHint = previewBaseMode === 'walk' && !bodyZones.torso;

  const renderZoneButton = (zone: GestureBodyZone, extraCls = '') => {
    const active = bodyZones[zone];
    const meta = ZONE_META[zone];
    return (
      <button
        key={zone}
        type="button"
        aria-pressed={active}
        onClick={() => onToggleZone(zone)}
        title={
          active
            ? `${meta.tip} active — click to mute so underlying motion shows through`
            : `${meta.tip} muted — click to include in this gesture`
        }
        className={`py-1 px-1.5 rounded-md border text-[9.5px] font-extrabold transition-colors whitespace-nowrap leading-tight ${extraCls} ${
          active
            ? 'bg-[#2BB673]/25 border-[#2BB673] text-emerald-950 dark:text-[#9AF0C0]'
            : 'bg-[#E5EFE2]/40 dark:bg-[#0B1710]/70 border-[#365B43]/50 text-slate-500 dark:text-[#6D8576] line-through'
        }`}
      >
        {meta.label}
      </button>
    );
  };

  return (
    <div className="flex items-stretch gap-2 p-1.5 rounded-lg bg-[#C3D7C0]/55 dark:bg-[#0B1710]/85 border border-[#365B43]/65">
      {/* Interactive front-view silhouette (viewer left = character's right arm) */}
      <div
        className="w-[54px] shrink-0 rounded-md bg-[#E5EFE2]/80 dark:bg-[#101F16] border border-[#365B43]/55 flex items-center justify-center p-0.5"
        aria-label="Body filter silhouette preview"
      >
        <svg
          viewBox="0 0 60 80"
          className="w-full h-[64px] overflow-visible"
          role="group"
          aria-label="Click a body part to toggle it"
        >
          {/* Head & Neck */}
          <g
            role="button"
            tabIndex={0}
            aria-label="Toggle head zone"
            aria-pressed={bodyZones.head}
            onClick={() => onToggleZone('head')}
            onKeyDown={(e) => handleKeyToggle(e, 'head')}
            className="focus:outline-none"
          >
            <title>{`${ZONE_META.head.tip} (${bodyZones.head ? 'active' : 'muted'})`}</title>
            <rect x="26" y="19" width="8" height="6" rx="2.5" strokeWidth="1.4" className={zoneShapeClass('head')} />
            <circle cx="30" cy="12" r="8.5" strokeWidth="1.6" className={zoneShapeClass('head')} />
          </g>

          {/* Torso & Hips */}
          <g
            role="button"
            tabIndex={0}
            aria-label="Toggle torso zone"
            aria-pressed={bodyZones.torso}
            onClick={() => onToggleZone('torso')}
            onKeyDown={(e) => handleKeyToggle(e, 'torso')}
            className="focus:outline-none"
          >
            <title>{`${ZONE_META.torso.tip} (${bodyZones.torso ? 'active' : 'muted'})`}</title>
            <path
              d="M21 25.5 C21 24 23 23 30 23 C37 23 39 24 39 25.5 L37.5 47 C37.3 48.5 35.8 49.5 30 49.5 C24.2 49.5 22.7 48.5 22.5 47 Z"
              strokeWidth="1.6"
              strokeDasharray={walkTorsoHint ? '2.5 2' : undefined}
              className={zoneShapeClass('torso')}
            />
          </g>

          {/* Character's Right Arm (viewer left) */}
          <g
            role="button"
            tabIndex={0}
            aria-label="Toggle right arm zone"
            aria-pressed={bodyZones.rightArm}
            onClick={() => onToggleZone('rightArm')}
            onKeyDown={(e) => handleKeyToggle(e, 'rightArm')}
            className="focus:outline-none"
          >
            <title>{`${ZONE_META.rightArm.tip} (${bodyZones.rightArm ? 'active' : 'muted'})`}</title>
            <path
              d="M19.5 25.5 C16.5 25.5 14 28 12.5 34 L9.5 46 C8.8 48.5 12.5 50 13.8 47.2 L17.5 36.5 L19.8 31.5 Z"
              strokeWidth="1.6"
              className={zoneShapeClass('rightArm')}
            />
            <circle cx="11" cy="49.5" r="3" strokeWidth="1.3" className={zoneShapeClass('rightArm')} />
          </g>

          {/* Character's Left Arm (viewer right) */}
          <g
            role="button"
            tabIndex={0}
            aria-label="Toggle left arm zone"
            aria-pressed={bodyZones.leftArm}
            onClick={() => onToggleZone('leftArm')}
            onKeyDown={(e) => handleKeyToggle(e, 'leftArm')}
            className="focus:outline-none"
          >
            <title>{`${ZONE_META.leftArm.tip} (${bodyZones.leftArm ? 'active' : 'muted'})`}</title>
            <path
              d="M40.5 25.5 C43.5 25.5 46 28 47.5 34 L50.5 46 C51.2 48.5 47.5 50 46.2 47.2 L42.5 36.5 L40.2 31.5 Z"
              strokeWidth="1.6"
              className={zoneShapeClass('leftArm')}
            />
            <circle cx="49" cy="49.5" r="3" strokeWidth="1.3" className={zoneShapeClass('leftArm')} />
          </g>

          {/* Legs & Feet */}
          <g
            role="button"
            tabIndex={0}
            aria-label="Toggle legs zone"
            aria-pressed={bodyZones.legs}
            onClick={() => onToggleZone('legs')}
            onKeyDown={(e) => handleKeyToggle(e, 'legs')}
            className="focus:outline-none"
          >
            <title>{`${ZONE_META.legs.tip} (${bodyZones.legs ? 'active' : 'muted'})`}</title>
            <rect
              x="21.5"
              y="50.5"
              width="7.2"
              height="22.5"
              rx="3.4"
              strokeWidth="1.5"
              strokeDasharray={walkLegsHint ? '2.5 2' : undefined}
              className={zoneShapeClass('legs')}
            />
            <rect
              x="31.3"
              y="50.5"
              width="7.2"
              height="22.5"
              rx="3.4"
              strokeWidth="1.5"
              strokeDasharray={walkLegsHint ? '2.5 2' : undefined}
              className={zoneShapeClass('legs')}
            />
            <ellipse
              cx="24.5"
              cy="75"
              rx="4.6"
              ry="2.2"
              strokeWidth="1.3"
              className={zoneShapeClass('legs')}
            />
            <ellipse
              cx="35.5"
              cy="75"
              rx="4.6"
              ry="2.2"
              strokeWidth="1.3"
              className={zoneShapeClass('legs')}
            />
          </g>
        </svg>
      </div>

      {/* Anatomically aligned toggle buttons mirroring the figure */}
      <div className="flex-1 flex flex-col justify-between gap-1 min-w-0">
        {renderZoneButton('head', 'w-full')}
        <div className="grid grid-cols-3 gap-1">
          {renderZoneButton('rightArm')}
          {renderZoneButton('torso')}
          {renderZoneButton('leftArm')}
        </div>
        {renderZoneButton('legs', 'w-full')}
      </div>
    </div>
  );
};

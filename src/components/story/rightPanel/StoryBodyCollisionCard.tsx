import React, { useState } from 'react';
import {
  Box,
  ChevronDown,
  Eye,
  EyeOff,
  RotateCcw,
  Shield,
  UserCheck,
} from 'lucide-react';
import type {
  StoryBodyCollisionSettings,
  StorySceneItem,
} from '../../../types/maker';
import {
  DEFAULT_BODY_COLLISION,
  normalizeBodyCollision,
} from '../../../three/story/storyBodyCollision';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import { SliderNumericPair } from './StoryRightShared';

export interface StoryBodyCollisionCardProps {
  character: StorySceneItem;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  isOpen?: boolean;
  onToggleOpen?: () => void;
}

const BUILD_PRESETS: {
  id: string;
  label: string;
  patch: Partial<StoryBodyCollisionSettings>;
}[] = [
  {
    id: 'slim',
    label: 'Slim',
    patch: {
      clearance: 0.015,
      bellyScale: 0.8,
      chestScale: 0.85,
      hipsScale: 0.85,
      thighScale: 0.82,
      bellyForwardOffset: 0.01,
    },
  },
  {
    id: 'avg',
    label: 'Average',
    patch: {
      clearance: 0.02,
      bellyScale: 1.0,
      chestScale: 1.0,
      hipsScale: 1.0,
      thighScale: 1.0,
      bellyForwardOffset: 0.03,
    },
  },
  {
    id: 'full',
    label: 'Full / Bulky',
    patch: {
      clearance: 0.035,
      bellyScale: 1.38,
      chestScale: 1.25,
      hipsScale: 1.25,
      thighScale: 1.2,
      bellyForwardOffset: 0.08,
    },
  },
];

export const StoryBodyCollisionCard: React.FC<StoryBodyCollisionCardProps> = ({
  character,
  onUpdateSceneItem,
  isOpen: controlledOpen,
  onToggleOpen,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const col = normalizeBodyCollision(character.bodyCollision);
  const [internalOpen, setInternalOpen] = useState(col.enabled);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const toggleOpen = onToggleOpen ?? (() => setInternalOpen((v) => !v));
  const setOpen = (next: boolean) => {
    if (controlledOpen !== undefined) {
      if (next !== controlledOpen) onToggleOpen?.();
    } else {
      setInternalOpen(next);
    }
  };

  const updateCol = (patch: Partial<StoryBodyCollisionSettings>) => {
    onUpdateSceneItem(character.id, {
      bodyCollision: {
        ...col,
        ...patch,
      },
    });
  };

  return (
    <div
      {...hoverBind('bodyCollisionCard')}
      className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden"
    >
      {/* Collapsible Header with 1-Click Master Toggle */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleOpen}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
              col.enabled
                ? 'bg-[#2BB673] shadow-[0_0_6px_rgba(43,182,115,0.7)]'
                : 'bg-[#365B43]/60'
            }`}
            title={col.enabled ? 'Configured' : 'Default (Off)'}
          />
          <Shield size={12} className="text-emerald-700 dark:text-[#2BB673] shrink-0" />
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
            Body Collision
          </span>
          <ChevronDown
            size={13}
            className={`text-[#9CB0A3] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {col.enabled && (
            <button
              type="button"
              {...hoverBind('bodyShowColliders')}
              onClick={() => updateCol({ showColliders: !col.showColliders })}
              title={col.showColliders ? 'Hide 3D body shells' : 'Show 3D body shells in viewport'}
              className={`p-1 rounded-md border transition-colors ${
                col.showColliders
                  ? 'bg-[#2BB673]/25 border-[#2BB673] text-[#6EE7B7]'
                  : 'bg-[#15251B] border-[#365B43] text-[#9CB0A3] hover:text-[#F3C454]'
              }`}
            >
              {col.showColliders ? <Eye size={11} /> : <EyeOff size={11} />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !col.enabled;
              updateCol({
                enabled: next,
                ...(next ? {} : { showColliders: false }),
              });
              if (next) setOpen(true);
            }}
            className={`px-2 py-0.5 rounded text-[10px] font-black ${EMBOSSED_TAB_BASE} ${
              col.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
            }`}
          >
            {col.enabled ? 'Active' : 'Off'}
          </button>
        </div>
      </div>

      {open && (
        <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/60 space-y-2.5">
          {/* Self vs. Solid Prop Contact Toggles */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              {...hoverBind('bodySelfCollision')}
              onClick={() => updateCol({ enabled: true, selfCollision: !col.selfCollision })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                col.enabled && col.selfCollision
                  ? 'bg-[#2BB673]/25 text-emerald-950 dark:text-[#6EE7B7] border-[#2BB673]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70 hover:border-[#F3C454]'
              }`}
            >
              <UserCheck size={11} />
              <span>Self-Body</span>
            </button>
            <button
              type="button"
              {...hoverBind('bodyPropCollision')}
              onClick={() => updateCol({ enabled: true, propCollision: !col.propCollision })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                col.enabled && col.propCollision
                  ? 'bg-[#F3C454]/20 text-amber-950 dark:text-[#F3C454] border-[#F3C454]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70 hover:border-[#F3C454]'
              }`}
            >
              <Box size={11} />
              <span>Solid Props</span>
            </button>
          </div>

          {/* Show 3D Shells Preview Button */}
          <button
            type="button"
            {...hoverBind('bodyShowColliders')}
            onClick={() => updateCol({ showColliders: !col.showColliders })}
            className={`w-full py-1.5 px-2.5 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              col.showColliders ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            {col.showColliders ? <Eye size={12} /> : <EyeOff size={12} />}
            <span>{col.showColliders ? 'Showing 3D Body Shells' : 'Show 3D Body Shells'}</span>
          </button>

          {/* Quick Build Fit Presets */}
          <div className="flex items-center gap-1">
            {BUILD_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => updateCol({ ...p.patch, enabled: true })}
                className="flex-1 py-1 px-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-extrabold text-slate-800 dark:text-[#DCE8DC] transition-colors whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                updateCol({
                  ...DEFAULT_BODY_COLLISION,
                  enabled: col.enabled,
                  showColliders: col.showColliders,
                })
              }
              title="Reset body collision fit sliders to defaults"
              className="p-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-slate-700 dark:text-[#9CB0A3] hover:text-[#F3C454]"
            >
              <RotateCcw size={11} />
            </button>
          </div>

          {/* Live Fit Sliders */}
          <div
            {...hoverBind('bodyCollisionSliders')}
            className="space-y-2 pt-1.5 border-t border-[#365B43]/50"
          >
            <SliderNumericPair
              label="Surface Clearance"
              value={Math.round(col.clearance * 100)}
              min={-5}
              max={15}
              step={1}
              unit="cm"
              onChange={(cm) => updateCol({ clearance: Number((cm / 100).toFixed(3)) })}
            />
            <SliderNumericPair
              label="Belly / Torso Fit"
              value={Number(col.bellyScale.toFixed(2))}
              min={0.5}
              max={2.0}
              step={0.05}
              unit="×"
              onChange={(bellyScale) => updateCol({ bellyScale })}
            />
            <SliderNumericPair
              label="Belly Forward"
              value={Math.round(col.bellyForwardOffset * 100)}
              min={-12}
              max={20}
              step={1}
              unit="cm"
              onChange={(cm) => updateCol({ bellyForwardOffset: Number((cm / 100).toFixed(3)) })}
            />
            <SliderNumericPair
              label="Seat / Bottom Fit"
              value={Number(col.hipsScale.toFixed(2))}
              min={0.5}
              max={2.0}
              step={0.05}
              unit="×"
              onChange={(hipsScale) => updateCol({ hipsScale })}
            />
            <SliderNumericPair
              label="Seat Contact Height"
              value={Math.round(col.seatHeightOffset * 100)}
              min={-18}
              max={18}
              step={1}
              unit="cm"
              onChange={(cm) => updateCol({ seatHeightOffset: Number((cm / 100).toFixed(3)) })}
            />
            <SliderNumericPair
              label="Chest Fit"
              value={Number(col.chestScale.toFixed(2))}
              min={0.5}
              max={2.0}
              step={0.05}
              unit="×"
              onChange={(chestScale) => updateCol({ chestScale })}
            />
            <SliderNumericPair
              label="Thighs Fit"
              value={Number(col.thighScale.toFixed(2))}
              min={0.5}
              max={2.0}
              step={0.05}
              unit="×"
              onChange={(thighScale) => updateCol({ thighScale })}
            />
            <SliderNumericPair
              label="Head Fit"
              value={Number(col.headScale.toFixed(2))}
              min={0.6}
              max={1.8}
              step={0.05}
              unit="×"
              onChange={(headScale) => updateCol({ headScale })}
            />
          </div>
        </div>
      )}
    </div>
  );
};

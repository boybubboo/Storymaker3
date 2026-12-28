import React from 'react';
import { ChevronDown, ChevronRight, Lock, Package, Trash2, Unlock } from 'lucide-react';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import type {
  ActionLimbPinSpan,
  ActionLimbPinTarget,
  ActionPinSurfaceMode,
  ActionPropCarrySpan,
  StoryActionDesignerId,
  StoryActionDesignerParams,
  getActionPresetById,
} from '../../storyActionDesigner';
import { INSPECTOR_SURFACE_CLASSES } from '../StoryRightShared';
import {
  actionAccordionHeaderCls,
  actionAccordionMetaCls,
  actionAccordionTitleCls,
} from './actionDesignerHelpers';

interface ActionLimbLocksCardProps {
  locksOpen: boolean;
  setLocksOpen: React.Dispatch<React.SetStateAction<boolean>>;
  limbPins: ActionLimbPinSpan[];
  params: StoryActionDesignerParams;
  setParams: React.Dispatch<React.SetStateAction<StoryActionDesignerParams>>;
  activePresetDef: ReturnType<typeof getActionPresetById>;
  activeActionId: StoryActionDesignerId;
  pinSurface: ActionPinSurfaceMode;
  setPinSurface: React.Dispatch<React.SetStateAction<ActionPinSurfaceMode>>;
  carryHand: ActionPropCarrySpan['hand'];
  setCarryHand: React.Dispatch<React.SetStateAction<ActionPropCarrySpan['hand']>>;
  timeNorm: number;
  playheadPct: number;
  findActivePinForLimb: (limb: ActionLimbPinTarget) => ActionLimbPinSpan | null;
  handleToggleLimbLock: (limb: ActionLimbPinTarget, surfaceOverride?: ActionPinSurfaceMode) => void;
  handleLockOrReleaseBothHandsToTop: () => void;
  handleRemoveLimbPin: (pinId: string) => void;
  handleTogglePropCarry: () => void;
  handleScrubTo: (nextU: number) => void;
}

export const ActionLimbLocksCard: React.FC<ActionLimbLocksCardProps> = ({
  locksOpen,
  setLocksOpen,
  limbPins,
  params,
  setParams,
  activePresetDef,
  activeActionId,
  pinSurface,
  setPinSurface,
  carryHand,
  setCarryHand,
  timeNorm,
  playheadPct,
  findActivePinForLimb,
  handleToggleLimbLock,
  handleLockOrReleaseBothHandsToTop,
  handleRemoveLimbPin,
  handleTogglePropCarry,
  handleScrubTo,
}) => {
  const sfx = INSPECTOR_SURFACE_CLASSES;

  return (
    <div className={sfx.card}>
      <button
        type="button"
        onClick={() => setLocksOpen((v) => !v)}
        aria-expanded={locksOpen}
        className={actionAccordionHeaderCls(true)}
      >
        <span className={actionAccordionTitleCls(true)}>
          {locksOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
          <span className="truncate">Limb Locks (Pin &amp; Release)</span>
        </span>
        <span className={actionAccordionMetaCls}>
          {limbPins.length === 0 && !params.propCarry
            ? 'None'
            : `${limbPins.length} ${limbPins.length === 1 ? 'pin' : 'pins'}${params.propCarry ? ' · Carry' : ''}`}
        </span>
      </button>

      {locksOpen && (
        <div className={`px-2.5 pb-2.5 pt-2 ${sfx.dividerTop} space-y-2`}>
          {/* Surface Mode Selector */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-medium whitespace-nowrap text-slate-600 dark:text-zinc-400">
              Pin To
            </span>
            <div className={`inline-flex rounded-lg p-0.5 ${sfx.segTrackSm}`}>
              {(
                [
                  { id: 'capture', label: 'Here' },
                  { id: 'floor', label: 'Floor' },
                  ...(activePresetDef.propShape !== 'none'
                    ? [{ id: 'propApex' as const, label: 'Prop Top' }]
                    : []),
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPinSurface(opt.id)}
                  title={
                    opt.id === 'capture'
                      ? 'Lock limb at its exact current 3D position'
                      : opt.id === 'floor'
                      ? 'Pin limb flat onto the floor at its current spot'
                      : 'Pin limb directly onto the obstacle apex / top edge'
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                    pinSurface === opt.id
                      ? 'bg-[#DEC37E] text-[#171C18]'
                      : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2x2 Foot & Hand Lock / Release Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                {
                  limb: 'leftFoot' as const,
                  label: `L Foot (${params.leadSide === 'left' ? 'Lead' : 'Back'})`,
                  isFoot: true,
                },
                {
                  limb: 'rightFoot' as const,
                  label: `R Foot (${params.leadSide === 'right' ? 'Lead' : 'Back'})`,
                  isFoot: true,
                },
                { limb: 'leftHand' as const, label: 'L Hand', isFoot: false },
                { limb: 'rightHand' as const, label: 'R Hand', isFoot: false },
              ] as const
            ).map(({ limb, label, isFoot }) => {
              const activePin = findActivePinForLimb(limb);
              const isLockedNow = Boolean(activePin);
              return (
                <button
                  key={limb}
                  type="button"
                  onClick={() => handleToggleLimbLock(limb)}
                  title={
                    isLockedNow
                      ? `Click to Release ${label} at ${playheadPct}%`
                      : `Click to Lock ${label} starting at ${playheadPct}%`
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors border ${
                    isLockedNow
                      ? isFoot
                        ? 'bg-[#5A8770] text-white border-[#4A705C] shadow-sm'
                        : 'bg-[#6398B5] text-white border-[#4A7791] shadow-sm'
                      : sfx.chipIdle
                  }`}
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    {isLockedNow ? <Unlock size={10} className="shrink-0" /> : <Lock size={10} className="shrink-0" />}
                    <span className="truncate">{isLockedNow ? `Release ${label.split(' ')[0]} ${label.split(' ')[1]}` : label}</span>
                  </span>
                  {isLockedNow && activePin && (
                    <span className="text-[10px] font-mono tabular-nums opacity-90 shrink-0">
                      {Math.round(activePin.lockTime * 100)}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Contextual Quick Helpers: Both Hands on Wall/Ledge OR Grab/Drop Prop */}
          {(activePresetDef.propShape === 'wall' ||
            activePresetDef.propShape === 'ledge' ||
            activeActionId === 'pushPull') && (
            <button
              type="button"
              onClick={handleLockOrReleaseBothHandsToTop}
              className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                findActivePinForLimb('leftHand') && findActivePinForLimb('rightHand')
                  ? EMBOSSED_TAB_YELLOW
                  : EMBOSSED_TAB_DARK
              }`}
            >
              {findActivePinForLimb('leftHand') && findActivePinForLimb('rightHand') ? (
                <>
                  <Unlock size={10} />
                  <span>Release Both Hands at {playheadPct}%</span>
                </>
              ) : (
                <>
                  <Lock size={10} />
                  <span>Plant Both Hands on Prop Top ({playheadPct}%)</span>
                </>
              )}
            </button>
          )}

          {activePresetDef.propShape === 'pickupBox' && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleTogglePropCarry}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  params.propCarry &&
                  timeNorm >= params.propCarry.grabTime - 0.015 &&
                  timeNorm <= params.propCarry.releaseTime + 0.015
                    ? EMBOSSED_TAB_YELLOW
                    : EMBOSSED_TAB_GREEN
                }`}
              >
                <Package size={10} />
                <span>
                  {params.propCarry &&
                  timeNorm >= params.propCarry.grabTime - 0.015 &&
                  timeNorm <= params.propCarry.releaseTime + 0.015
                    ? `Drop Prop at ${playheadPct}%`
                    : `Grab Prop at ${playheadPct}%`}
                </span>
              </button>
              <select
                aria-label="Hand carrying prop"
                value={carryHand}
                onChange={(e) => {
                  const nextHand = e.target.value as ActionPropCarrySpan['hand'];
                  setCarryHand(nextHand);
                  if (params.propCarry) {
                    setParams((prev) => ({
                      ...prev,
                      propCarry: prev.propCarry ? { ...prev.propCarry, hand: nextHand } : null,
                    }));
                  }
                }}
                className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold ${sfx.input}`}
              >
                <option value="rightHand">R Hand</option>
                <option value="leftHand">L Hand</option>
                <option value="bothHands">2 Hands</option>
              </select>
            </div>
          )}

          {/* Active Lock Spans Summary */}
          {(limbPins.length > 0 || params.propCarry) && (
            <div className={`space-y-1 pt-1 ${sfx.dividerSub}`}>
              {limbPins.map((pin) => {
                const isFoot = pin.limb === 'leftFoot' || pin.limb === 'rightFoot';
                const limbTitle =
                  pin.limb === 'leftFoot'
                    ? 'L Foot'
                    : pin.limb === 'rightFoot'
                    ? 'R Foot'
                    : pin.limb === 'leftHand'
                    ? 'L Hand'
                    : 'R Hand';
                const surfLabel =
                  pin.surface === 'floor' ? 'Floor' : pin.surface === 'propApex' ? 'Top' : 'Here';
                return (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px]"
                  >
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-[#DCE2DC] truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isFoot ? 'bg-[#5A8770] dark:bg-[#8BB59D]' : 'bg-[#6398B5] dark:bg-[#8EB6CD]'
                        }`}
                      />
                      <span>
                        {limbTitle} · {surfLabel}
                      </span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums font-bold">
                      <button
                        type="button"
                        onClick={() => handleScrubTo(pin.lockTime)}
                        className="px-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#9AA39C]"
                        title="Jump to Lock frame"
                      >
                        {Math.round(pin.lockTime * 100)}%
                      </button>
                      <span className="opacity-50">→</span>
                      <button
                        type="button"
                        onClick={() => handleScrubTo(pin.releaseTime)}
                        className="px-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#9AA39C]"
                        title="Jump to Release frame"
                      >
                        {Math.round(pin.releaseTime * 100)}%
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveLimbPin(pin.id)}
                        title="Remove this limb lock"
                        className="p-0.5 text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 rounded"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {params.propCarry && (
                <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px]">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-[#DCE2DC] truncate">
                    <span className="w-2 h-2 rounded-full bg-[#A88B44] dark:bg-[#DEC37E] shrink-0" />
                    <span>
                      Carry ({params.propCarry.hand === 'bothHands' ? '2 Hands' : params.propCarry.hand === 'leftHand' ? 'L Hand' : 'R Hand'})
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums font-bold">
                    <button
                      type="button"
                      onClick={() => params.propCarry && handleScrubTo(params.propCarry.grabTime)}
                      className="px-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#9AA39C]"
                    >
                      {Math.round(params.propCarry.grabTime * 100)}%
                    </button>
                    <span className="opacity-50">→</span>
                    <button
                      type="button"
                      onClick={() => params.propCarry && handleScrubTo(params.propCarry.releaseTime)}
                      className="px-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#9AA39C]"
                    >
                      {Math.round(params.propCarry.releaseTime * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, propCarry: null }))}
                      title="Clear prop carry"
                      className="p-0.5 text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 rounded"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </div>
              )}
              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  onClick={() => setParams((prev) => ({ ...prev, limbPins: [], propCarry: null }))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/15 transition-colors whitespace-nowrap"
                >
                  <Trash2 size={10} />
                  <span>Clear All Locks</span>
                </button>
              </div>
            </div>
          )}

          {limbPins.length === 0 && !params.propCarry && (
            <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] leading-snug">
              Lock a foot or hand where it plants, scrub forward while posing the rest of the body, then click <strong className="text-[#856A28] dark:text-[#DEC37E]">Release</strong>.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

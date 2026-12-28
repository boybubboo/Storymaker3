import React from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FlipHorizontal2,
  Layers,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  MOTION_LIBRARY_CATEGORIES,
  type CustomMotionPreset,
  type MotionImportCalibration,
  type MotionLibraryCategory,
  type StoryAnimationFormatBadge,
  type StoryAnimLayerMask,
  type StorySceneItem,
} from '../../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../../world/DrawnWorldIcons';
import { getFormatBadgeStyle } from '../../storyHelpers';
import { LAYER_MASK_OPTIONS } from '../../storyLayerCurveHelpers';
import { SliderNumericPair } from '../StoryRightShared';
import { StoryWalkGaitControls } from '../StoryWalkGaitControls';
import { UP_AXIS_OPTIONS, hasImportFixEdits } from './animInspectorHelpers';

interface AnimMotionAndImportFixSectionsProps {
  motionControlsOpen: boolean;
  setMotionControlsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  importFixOpen: boolean;
  setImportFixOpen: React.Dispatch<React.SetStateAction<boolean>>;
  cal: MotionImportCalibration;
  patchCal: (patch: Partial<MotionImportCalibration>) => void;
  preset: CustomMotionPreset;
  safeDuration: number;
  setDurationSec: React.Dispatch<React.SetStateAction<number>>;
  isStageSynced: boolean;
  pushStagePreview: (
    nextCal: MotionImportCalibration,
    opts?: {
      playing?: boolean;
      timeNorm?: number;
      loop?: boolean;
      charId?: string;
      active?: boolean;
      duration?: number;
    }
  ) => void;
  effectiveViewerCal: MotionImportCalibration;
  handleAutoGround: () => void;
  defaultMask: StoryAnimLayerMask;
  setDefaultMask: React.Dispatch<React.SetStateAction<StoryAnimLayerMask>>;
  activeMaskLabel: string;
  isWalkOrRunSlot: boolean;
  displayBadge: string;
  formatBadge: StoryAnimationFormatBadge;
  name: string;
  setName: React.Dispatch<React.SetStateAction<string>>;
  onOpenMixer?: (
    preset: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  buildResolvedUpdatedPreset: (
    asCopy: boolean,
    categoryOverride?: MotionLibraryCategory,
    calOverride?: MotionImportCalibration
  ) => CustomMotionPreset;
  resolveFinalCal: () => MotionImportCalibration;
  sourceAssetId?: string;
  canDelete: boolean;
  handleDelete: () => Promise<void>;
  characters: StorySceneItem[];
  resolvedCharId: string;
  setTargetCharId: React.Dispatch<React.SetStateAction<string>>;
  category: MotionLibraryCategory;
  handleSelectCategory: (nextCategory: MotionLibraryCategory) => Promise<void>;
  anyCalEdits: boolean;
  setDraftMiniPose: React.Dispatch<
    React.SetStateAction<{
      bones: Partial<Record<string, [number, number, number]>>;
      hipsOffsetY: number;
    } | null>
  >;
  setCal: React.Dispatch<React.SetStateAction<MotionImportCalibration>>;
  setStatusMsg: React.Dispatch<React.SetStateAction<string | null>>;
}

export const AnimMotionAndImportFixSections: React.FC<AnimMotionAndImportFixSectionsProps> = ({
  motionControlsOpen,
  setMotionControlsOpen,
  importFixOpen,
  setImportFixOpen,
  cal,
  patchCal,
  preset,
  safeDuration,
  setDurationSec,
  isStageSynced,
  pushStagePreview,
  effectiveViewerCal,
  handleAutoGround,
  defaultMask,
  setDefaultMask,
  activeMaskLabel,
  isWalkOrRunSlot,
  displayBadge,
  formatBadge,
  name,
  setName,
  onOpenMixer,
  buildResolvedUpdatedPreset,
  resolveFinalCal,
  sourceAssetId,
  canDelete,
  handleDelete,
  characters,
  resolvedCharId,
  setTargetCharId,
  category,
  handleSelectCategory,
  anyCalEdits,
  setDraftMiniPose,
  setCal,
  setStatusMsg,
}) => {
  return (
    <>
      {/* SECTION B: MAIN MOTION CONTROLS */}
      <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
        <button
          type="button"
          onClick={() => setMotionControlsOpen((v) => !v)}
          aria-expanded={motionControlsOpen}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#BAC4BB]/20 dark:hover:bg-[#2C352F]/35 transition-colors"
        >
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#DEC37E] shrink-0">
            {motionControlsOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            <span>Motion Controls</span>
          </span>
          <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9AA39C] truncate">
            {(cal.speed ?? 1).toFixed(2).replace(/0$/, '')}x · {activeMaskLabel}
          </span>
        </button>

        {motionControlsOpen && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2">
            <SliderNumericPair
              label="Clip Speed"
              value={cal.speed ?? 1}
              min={0.25}
              max={2.5}
              step={0.05}
              unit="x"
              onChange={(speed) => patchCal({ speed })}
            />

            <SliderNumericPair
              label="Duration"
              value={safeDuration}
              min={0.3}
              max={10}
              step={0.1}
              unit="s"
              onChange={(v) => {
                setDurationSec(v);
                if (isStageSynced) pushStagePreview(effectiveViewerCal, { duration: v });
              }}
            />

            {/* Quick Motion Toggles: Mirror · Reverse · Auto-Ground */}
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => patchCal({ mirror: !cal.mirror })}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  cal.mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <FlipHorizontal2 size={10} />
                <span>Mirror</span>
              </button>
              <button
                type="button"
                onClick={() => patchCal({ reverse: !cal.reverse })}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                  cal.reverse ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {cal.reverse ? <ArrowLeft size={10} /> : <ArrowRight size={10} />}
                <span>{cal.reverse ? 'Reverse' : 'Forward'}</span>
              </button>
              <button
                type="button"
                onClick={handleAutoGround}
                title="Snap feet flush to the floor"
                className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <ArrowDownToLine size={10} />
                <span>Ground</span>
              </button>
            </div>

            <label className="block space-y-0.5 text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9AA39C]">Body Layer Mask</span>
              <select
                value={defaultMask}
                onChange={(e) => setDefaultMask(e.target.value as StoryAnimLayerMask)}
                className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
              >
                {LAYER_MASK_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <SliderNumericPair
              label="Floor Height Offset"
              value={cal.groundOffsetY ?? 0}
              min={-1.5}
              max={1.5}
              step={0.01}
              unit="m"
              onChange={(groundOffsetY) => patchCal({ groundOffsetY })}
            />

            {/* Walk / Run Gait Controls (Contextual — shown ONLY for Walk & Run clips) */}
            {isWalkOrRunSlot && (
              <div className="pt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
                <StoryWalkGaitControls
                  slot={preset.slot}
                  autoTravel={!cal.lockRootXZ}
                  isBackward={Boolean(cal.reverse)}
                  gait={cal.walkGait}
                  speed={cal.speed ?? 1}
                  onChangeAutoTravel={(next) => patchCal({ lockRootXZ: !next })}
                  onChangeGait={(nextGait, recSpeed) =>
                    patchCal({
                      walkGait: nextGait,
                      ...(recSpeed !== undefined ? { speed: recSpeed } : {}),
                    })
                  }
                  onChangeSpeed={(nextSpeed) => patchCal({ speed: nextSpeed })}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION C: IMPORT FIX & ASSET INFO (Collapsed by Default!) */}
      <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
        <button
          type="button"
          onClick={() => setImportFixOpen((v) => !v)}
          aria-expanded={importFixOpen}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#BAC4BB]/20 dark:hover:bg-[#2C352F]/35 transition-colors"
        >
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-[#DCE2DC] min-w-0">
            {importFixOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            <span className="truncate">Import Fix &amp; Asset Info</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            {hasImportFixEdits(cal) && (
              <span className="text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E]">Tweaked</span>
            )}
            <span
              className={`px-1 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                displayBadge === 'CUSTOM'
                  ? 'bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]/60'
                  : getFormatBadgeStyle(formatBadge)
              }`}
            >
              {displayBadge}
            </span>
          </span>
        </button>

        {importFixOpen && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
            {/* Name, Mix & Delete */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Animation name"
                className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-extrabold focus:border-[#DEC37E] focus:outline-none"
              />
              {onOpenMixer && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenMixer(buildResolvedUpdatedPreset(false, undefined, resolveFinalCal()), formatBadge, sourceAssetId)
                  }
                  title="Blend body parts with another animation in Motion Mixer"
                  className="px-2 py-1 rounded-lg bg-[#6398B5] hover:bg-[#4A7791] text-white border border-[#8EB6CD]/50 text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <Layers size={10} />
                  <span>Mix</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  title="Remove animation"
                  aria-label="Remove animation"
                  className="p-1.5 rounded-lg border border-[#B4535A]/60 bg-[#B4535A]/15 text-[#9A3C42] dark:text-[#D9888D] hover:bg-[#B4535A]/25 shrink-0 transition-colors"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>

            {/* Target Character */}
            {characters.length > 0 && (
              <label className="block space-y-0.5 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#9AA39C]">Preview &amp; Target Character</span>
                <select
                  value={resolvedCharId}
                  onChange={(e) => {
                    setTargetCharId(e.target.value);
                    if (isStageSynced) pushStagePreview(effectiveViewerCal, { charId: e.target.value });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Category */}
            <div className="space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                Library Category
              </div>
              <div className="grid grid-cols-3 gap-1">
                {MOTION_LIBRARY_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => void handleSelectCategory(cat.id)}
                      className={`py-1 px-1 rounded text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                        active
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                          : 'bg-[#F3F5F2] dark:bg-[#111412] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.accent }}
                      />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Axis & Facing Orientation */}
            <div className="space-y-1.5 pt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                Axis &amp; Facing Fix
              </div>
              <div className="grid grid-cols-4 gap-1">
                {UP_AXIS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patchCal({ upAxisMode: opt.id })}
                    className={`py-1 px-0.5 rounded text-[10px] font-extrabold leading-tight ${EMBOSSED_TAB_BASE} ${
                      (cal.upAxisMode ?? 'yUp') === opt.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[0, 90, 180, -90].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => patchCal({ facingYawDeg: deg })}
                    className={`py-0.5 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      Math.abs((cal.facingYawDeg ?? 0) - deg) < 1 ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
              <SliderNumericPair
                label="Facing Rotation"
                value={cal.facingYawDeg ?? 0}
                min={-180}
                max={180}
                step={1}
                unit="°"
                onChange={(facingYawDeg) => patchCal({ facingYawDeg })}
              />
            </div>

            {/* Root Motion & Bounce */}
            <div className="space-y-1.5 pt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                Root Motion &amp; Bounce
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => patchCal({ lockRootXZ: !cal.lockRootXZ })}
                  className={`py-1 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    cal.lockRootXZ ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  Lock XZ: {cal.lockRootXZ ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => patchCal({ lockRootY: !cal.lockRootY })}
                  className={`py-1 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    cal.lockRootY ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  Lock Y: {cal.lockRootY ? 'On' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Vertical Bob Scale"
                value={Math.round((cal.bobScale ?? 1) * 100)}
                min={0}
                max={200}
                step={5}
                unit="%"
                onChange={(pct) => patchCal({ bobScale: pct / 100 })}
              />
              <SliderNumericPair
                label="Hip Rotation"
                value={Math.round((cal.hipRotationWeight ?? 1) * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(pct) => patchCal({ hipRotationWeight: pct / 100 })}
              />
            </div>

            {/* Reset All Tweaks */}
            {anyCalEdits && (
              <button
                type="button"
                onClick={() => {
                  setDraftMiniPose(null);
                  setCal({});
                  if (isStageSynced) pushStagePreview({});
                  setStatusMsg('Reset all animation tweaks.');
                }}
                className="w-full py-1 rounded-lg text-[10px] font-extrabold text-[#9A3C42] dark:text-[#D9888D] bg-[#B4535A]/10 border border-[#B4535A]/35 hover:bg-[#B4535A]/20 inline-flex items-center justify-center gap-1 transition-colors"
              >
                <RotateCcw size={10} />
                <span>Reset All Tweaks to Raw Clip</span>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
};

import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Footprints,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CustomClipSlot,
  CustomMotionPreset,
  CustomRigSettings,
  StoryWalkGaitPresetId,
  StoryWalkGaitSettings,
} from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
} from '../../world/DrawnWorldIcons';
import {
  convertClipToMotionPreset,
  parseMotionAssetFile,
  suggestSlotForMotionClip,
} from '../../../three/animation/mixamoMotionImporter';
import { classifyMotionPresetDeterministically } from '../../project/motionAiClassifier';
import { PreloadReviewModal } from '../../common/PreloadReviewModal';
import {
  cleanSuggestedClipName,
  guessMotionCategoryForCandidate,
  type PreloadCandidateItem,
} from '../../../utils/importPreloadReview';
import {
  DEFAULT_STORY_WALK_GAIT,
  getGaitPresetsForCategory,
  loadStoryWalkGaitPresetOverrides,
  normalizeWalkGait,
  saveStoryWalkGaitPresetOverrides,
  STORY_WALK_GAIT_PRESETS,
  type StoryGaitCategory,
  type StoryWalkGaitPresetOverride,
} from '../storyWalkGait';
import { SliderNumericPair } from './StoryRightShared';

interface StoryWalkGaitControlsProps {
  slot?: CustomClipSlot;
  autoTravel: boolean;
  isBackward?: boolean;
  gait?: StoryWalkGaitSettings | null;
  speed?: number;
  importedPresets?: CustomMotionPreset[];
  activeCustomPresetId?: string | null;
  onSelectCustomPreset?: (preset: CustomMotionPreset | null) => void;
  onSaveCustomPresetGait?: (
    preset: CustomMotionPreset,
    nextGait: StoryWalkGaitSettings,
    nextSpeed: number
  ) => void | Promise<void>;
  onDeleteCustomPresets?: (presetIds: string[]) => void | Promise<void>;
  targetRig?: CustomRigSettings | null;
  onImportCustomPresets?: (presets: CustomMotionPreset[]) => void | Promise<void>;
  onChangeAutoTravel: (next: boolean) => void;
  onChangeGait: (
    next: StoryWalkGaitSettings,
    recommendedSpeed?: number,
    category?: StoryGaitCategory
  ) => void;
  onChangeSpeed?: (nextSpeed: number) => void;
}

const CollapsibleSubGroup: React.FC<{
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, summary, open, onToggle, children }) => (
  <div className="border-t border-[#365B43]/50 first:border-t-0">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full py-1.5 flex items-center justify-between gap-2 text-left text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#C5D8CB] hover:text-amber-800 dark:hover:text-[#F3C454] transition-colors"
    >
      <span className="inline-flex items-center gap-1 min-w-0">
        {open ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
        <span className="truncate">{title}</span>
      </span>
      {summary && (
        <span className="text-[9.5px] font-mono font-semibold normal-case tracking-normal tabular-nums text-slate-500 dark:text-[#8FA797] shrink-0">
          {summary}
        </span>
      )}
    </button>
    {open && <div className="pb-2 pt-0.5 space-y-2">{children}</div>}
  </div>
);

export const StoryWalkGaitControls: React.FC<StoryWalkGaitControlsProps> = ({
  slot,
  autoTravel,
  isBackward = false,
  gait,
  speed,
  importedPresets = [],
  activeCustomPresetId = null,
  onSelectCustomPreset,
  onSaveCustomPresetGait,
  onDeleteCustomPresets,
  targetRig = null,
  onImportCustomPresets,
  onChangeAutoTravel,
  onChangeGait,
  onChangeSpeed,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(true);
  const [manageImportedOpen, setManageImportedOpen] = useState(false);
  const [selectedForDeleteIds, setSelectedForDeleteIds] = useState<string[]>([]);
  const [confirmDeleteActive, setConfirmDeleteActive] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [importingWalks, setImportingWalks] = useState(false);
  const [committingWalkImport, setCommittingWalkImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingWalkPreload, setPendingWalkPreload] = useState<
    PreloadCandidateItem<{
      source: Awaited<ReturnType<typeof parseMotionAssetFile>>;
      clipIndex: number;
      fileName: string;
    }>[] | null
  >(null);
  const [controllersOpen, setControllersOpen] = useState(true);
  const [strideOpen, setStrideOpen] = useState(true);
  const [postureOpen, setPostureOpen] = useState(false);
  const [bodyArmsOpen, setBodyArmsOpen] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [presetOverrides, setPresetOverrides] = useState<
    Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>>
  >(() => loadStoryWalkGaitPresetOverrides());
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const current = normalizeWalkGait(gait);
  const walkPresets = getGaitPresetsForCategory('walk', presetOverrides);
  const runPresets = getGaitPresetsForCategory('run', presetOverrides);
  const importedWalks = importedPresets.filter((p) => p.slot === 'walk');
  const importedRuns = importedPresets.filter((p) => p.slot === 'run');
  const activeCustomPreset = activeCustomPresetId
    ? importedPresets.find((p) => p.id === activeCustomPresetId) ?? null
    : null;
  const allPresets = STORY_WALK_GAIT_PRESETS;
  const fallbackCategory: StoryGaitCategory = slot === 'run' ? 'run' : 'walk';
  const activeCategory: StoryGaitCategory = activeCustomPreset
    ? activeCustomPreset.slot === 'run'
      ? 'run'
      : 'walk'
    : allPresets.find((p) => p.id === current.styleId)?.category ?? fallbackCategory;

  const activePresetBase = activeCustomPreset
    ? {
        id: (activeCustomPreset.slot === 'run' ? 'runNormal' : 'casual') as StoryWalkGaitPresetId,
        category: activeCategory,
        label: activeCustomPreset.name,
        shortLabel: activeCustomPreset.name,
        description: `Imported clip (${activeCustomPreset.duration.toFixed(2)}s cycle) · sliders blend in phase`,
        recommendedSpeed: activeCustomPreset.calibration?.speed ?? 1.0,
        gait: normalizeWalkGait(activeCustomPreset.calibration?.walkGait ?? DEFAULT_STORY_WALK_GAIT),
      }
    : allPresets.find((p) => p.id === current.styleId) ??
      (fallbackCategory === 'run' ? runPresets[0] : walkPresets[0]) ??
      allPresets[0];
  const activePresetId = activePresetBase.id;
  const activePresetOverride = activeCustomPreset
    ? Boolean(activeCustomPreset.calibration?.walkGait) ||
      (activeCustomPreset.calibration?.speed !== undefined &&
        Math.abs(activeCustomPreset.calibration.speed - 1.0) > 0.01)
    : presetOverrides[activePresetId];
  const activeEffectivePreset = activeCustomPreset
    ? activePresetBase
    : {
        ...activePresetBase,
        recommendedSpeed:
          presetOverrides[activePresetId]?.recommendedSpeed ?? activePresetBase.recommendedSpeed,
        gait: presetOverrides[activePresetId]
          ? normalizeWalkGait({
              ...activePresetBase.gait,
              ...presetOverrides[activePresetId]!.gait,
              styleId: activePresetBase.id,
            })
          : activePresetBase.gait,
      };

  const patchGait = (patch: Partial<StoryWalkGaitSettings>) => {
    onChangeGait(
      normalizeWalkGait({
        ...current,
        ...patch,
      }),
      undefined,
      activeCategory
    );
  };

  const handleSelectPresetById = (presetId: StoryWalkGaitPresetId) => {
    const picked =
      walkPresets.find((p) => p.id === presetId) ??
      runPresets.find((p) => p.id === presetId);
    if (!picked) return;
    onSelectCustomPreset?.(null);
    onChangeGait(
      normalizeWalkGait({ ...picked.gait }),
      picked.recommendedSpeed,
      picked.category
    );
  };

  const handleSelectDropdownValue = (value: string) => {
    setConfirmDeleteActive(false);
    if (!value) return;
    if (value.startsWith('custom:')) {
      const customId = value.slice('custom:'.length);
      const pickedCustom = importedPresets.find((p) => p.id === customId);
      if (!pickedCustom) return;
      onSelectCustomPreset?.(pickedCustom);
      return;
    }
    handleSelectPresetById(value as StoryWalkGaitPresetId);
  };

  const validSelectedForDeleteIds = selectedForDeleteIds.filter((id) =>
    importedPresets.some((p) => p.id === id)
  );

  const handleToggleDeleteSelect = (id: string) => {
    setSelectedForDeleteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeletePresets = async (ids: string[]) => {
    if (!onDeleteCustomPresets || ids.length === 0 || deletingBusy) return;
    setDeletingBusy(true);
    try {
      const idSet = new Set(ids);
      if (activeCustomPreset && idSet.has(activeCustomPreset.id)) {
        onSelectCustomPreset?.(null);
        const fallbackId: StoryWalkGaitPresetId =
          activeCustomPreset.slot === 'run' ? 'runNormal' : 'casual';
        const fallbackDef =
          walkPresets.find((p) => p.id === fallbackId) ??
          runPresets.find((p) => p.id === fallbackId);
        if (fallbackDef) {
          onChangeGait(
            normalizeWalkGait({ ...fallbackDef.gait }),
            fallbackDef.recommendedSpeed,
            fallbackDef.category
          );
        }
      }
      await onDeleteCustomPresets(ids);
      setSelectedForDeleteIds((prev) => prev.filter((id) => !idSet.has(id)));
      setConfirmDeleteActive(false);
      setSaveFeedback(ids.length === 1 ? 'Deleted' : `Deleted ${ids.length}`);
      setTimeout(() => setSaveFeedback(null), 1800);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handlePickWalkFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !onImportCustomPresets) return;
    setImportingWalks(true);
    setImportError(null);
    try {
      const candidates: PreloadCandidateItem<{
        source: Awaited<ReturnType<typeof parseMotionAssetFile>>;
        clipIndex: number;
        fileName: string;
      }>[] = [];
      let warning: string | null = null;

      for (const file of Array.from(files)) {
        if (!/\.(fbx|glb|gltf)$/i.test(file.name)) {
          warning = 'Select .fbx, .glb, or .gltf walk/run animation files.';
          continue;
        }
        const parsed = await parseMotionAssetFile(file);
        if (parsed.clips.length === 0) {
          warning = `${file.name} has no animation clips inside.`;
          continue;
        }
        const fileTitle = file.name
          .replace(/\.(fbx|glb|gltf)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();

        for (let ci = 0; ci < parsed.clips.length; ci++) {
          const rawClip = parsed.clips[ci];
          const rawClipName = rawClip.name || '';
          const baseName =
            !rawClipName ||
            /^mixamo\.com$/i.test(rawClipName.trim()) ||
            /^take\s*\d+/i.test(rawClipName)
              ? parsed.clips.length > 1
                ? `${fileTitle} ${ci + 1}`
                : fileTitle
              : rawClipName;
          const cleanName = cleanSuggestedClipName(baseName);
          const suggested = suggestSlotForMotionClip(cleanName);
          const looksLikeRun =
            suggested === 'run' || /\b(run|running|sprint|jog|jogging|dash|gallop)\b/i.test(cleanName);
          const looksLikeWalk =
            suggested === 'walk' || /\b(walk|walking|strut|stroll|march|swagger|sneak|catwalk|limp)\b/i.test(cleanName);
          const resolvedSlot: CustomClipSlot = looksLikeRun
            ? 'run'
            : looksLikeWalk
            ? 'walk'
            : activeCategory === 'run'
            ? 'run'
            : 'walk';

          candidates.push({
            id: `walk_pre_${candidates.length}_${ci}`,
            kind: 'motion',
            selected: true,
            name: cleanName,
            originalName: rawClipName || file.name,
            detail: file.name,
            slot: resolvedSlot,
            motionCategory: guessMotionCategoryForCandidate(resolvedSlot, cleanName),
            loop: true,
            durationSec: rawClip.duration,
            payload: {
              source: parsed,
              clipIndex: ci,
              fileName: file.name,
            },
          });
        }
      }

      if (candidates.length > 0) {
        setPendingWalkPreload(candidates);
      } else {
        setImportError(warning ?? 'No animation clips found in the selected file.');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not read animation file.');
    } finally {
      setImportingWalks(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleConfirmWalkPreload = async (
    selectedItems: PreloadCandidateItem<{
      source: Awaited<ReturnType<typeof parseMotionAssetFile>>;
      clipIndex: number;
      fileName: string;
    }>[]
  ) => {
    if (!onImportCustomPresets || selectedItems.length === 0) {
      setPendingWalkPreload(null);
      return;
    }
    setCommittingWalkImport(true);
    setImportError(null);
    try {
      const builtPresets: CustomMotionPreset[] = [];
      for (const item of selectedItems) {
        const chosenSlot: CustomClipSlot = item.slot ?? (activeCategory === 'run' ? 'run' : 'walk');
        const result = convertClipToMotionPreset({
          source: item.payload.source,
          clipIndex: item.payload.clipIndex,
          name: item.name,
          slot: chosenSlot,
          loop: item.loop !== false,
          universalLibrary: true,
          autoCategorize: true,
          fitArmRestPose: true,
          clampComfortBounds: true,
          lockForwardFacing: false,
          targetRig: targetRig ?? null,
          targetHipsHeightRef: targetRig ? undefined : 0.92,
        });
        const classified = classifyMotionPresetDeterministically({
          ...result.preset,
          name: item.name,
          slot: chosenSlot,
          category: item.motionCategory ?? 'travel',
          loop: item.loop !== false,
        });
        builtPresets.push(classified);
      }

      await onImportCustomPresets(builtPresets);
      setPendingWalkPreload(null);

      const firstLocomotion = builtPresets.find(
        (p) => p.slot === 'walk' || p.slot === 'run'
      );
      if (firstLocomotion) {
        onSelectCustomPreset?.(firstLocomotion);
      }
      setSaveFeedback(
        builtPresets.length === 1 ? 'Walk added' : `Added ${builtPresets.length}`
      );
      setTimeout(() => setSaveFeedback(null), 2000);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not import walk clip.');
    } finally {
      setCommittingWalkImport(false);
    }
  };

  const handleSaveOverPreset = async () => {
    if (activeCustomPreset) {
      await onSaveCustomPresetGait?.(
        activeCustomPreset,
        normalizeWalkGait({ ...current, styleId: activeCustomPreset.slot === 'run' ? 'runNormal' : 'casual' }),
        speed ?? activeEffectivePreset.recommendedSpeed
      );
      setSaveFeedback('Saved!');
      setTimeout(() => setSaveFeedback(null), 1800);
      return;
    }
    const nextOverrides: Partial<Record<StoryWalkGaitPresetId, StoryWalkGaitPresetOverride>> = {
      ...presetOverrides,
      [activePresetId]: {
        recommendedSpeed: speed ?? activeEffectivePreset.recommendedSpeed,
        gait: normalizeWalkGait({ ...current, styleId: activePresetId }),
      },
    };
    setPresetOverrides(nextOverrides);
    saveStoryWalkGaitPresetOverrides(nextOverrides);
    setSaveFeedback('Saved!');
    setTimeout(() => setSaveFeedback(null), 1800);
  };

  const handleResetSinglePreset = async () => {
    if (activeCustomPreset) {
      const neutral = normalizeWalkGait({
        ...DEFAULT_STORY_WALK_GAIT,
        styleId: activeCustomPreset.slot === 'run' ? 'runNormal' : 'casual',
      });
      await onSaveCustomPresetGait?.(activeCustomPreset, neutral, 1.0);
      onChangeGait(neutral, 1.0, activeCustomPreset.slot === 'run' ? 'run' : 'walk');
      setSaveFeedback('Reset');
      setTimeout(() => setSaveFeedback(null), 1600);
      return;
    }
    const nextOverrides = { ...presetOverrides };
    delete nextOverrides[activePresetId];
    setPresetOverrides(nextOverrides);
    saveStoryWalkGaitPresetOverrides(nextOverrides);
    onChangeGait(
      normalizeWalkGait({ ...activePresetBase.gait }),
      activePresetBase.recommendedSpeed,
      activePresetBase.category
    );
    setSaveFeedback('Reset');
    setTimeout(() => setSaveFeedback(null), 1600);
  };

  const effectiveSpeedDisplay = speed ?? activeEffectivePreset.recommendedSpeed;
  const lastPickedByCatRef = useRef<Partial<Record<StoryGaitCategory, string>>>({});

  const activeSelectValue = activeCustomPreset
    ? `custom:${activeCustomPreset.id}`
    : activePresetId;
  lastPickedByCatRef.current[activeCategory] = activeSelectValue;

  const activeGroup =
    activeCategory === 'run'
      ? { id: 'run' as const, label: 'Running', shortLabel: 'Runs', presets: runPresets, imported: importedRuns }
      : { id: 'walk' as const, label: 'Walking', shortLabel: 'Walks', presets: walkPresets, imported: importedWalks };

  const handleSwitchCategory = (nextCat: StoryGaitCategory) => {
    if (nextCat === activeCategory) return;
    setConfirmDeleteActive(false);
    const remembered = lastPickedByCatRef.current[nextCat];
    if (remembered) {
      if (remembered.startsWith('custom:')) {
        const customId = remembered.slice('custom:'.length);
        const found = importedPresets.find((p) => p.id === customId);
        if (found) {
          onSelectCustomPreset?.(found);
          return;
        }
      } else {
        const list = nextCat === 'run' ? runPresets : walkPresets;
        if (list.some((p) => p.id === remembered)) {
          handleSelectPresetById(remembered as StoryWalkGaitPresetId);
          return;
        }
      }
    }
    const fallbackId: StoryWalkGaitPresetId = nextCat === 'run' ? 'runNormal' : 'casual';
    handleSelectPresetById(fallbackId);
  };

  const renderActiveProcOptions = () =>
    activeGroup.presets.map((preset) => {
      const isCustom = Boolean(presetOverrides[preset.id]);
      return (
        <option key={preset.id} value={preset.id}>
          {preset.label}
          {isCustom ? ' *' : ''}
        </option>
      );
    });

  return (
    <div className="space-y-1.5">
      {/* 1. Walk & Run Presets — Compact Walk | Run Toggle + Full-Width Preset Picker */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setPresetsOpen((v) => !v)}
          aria-expanded={presetsOpen}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-950 dark:text-[#F3C454] min-w-0">
            {presetsOpen ? <ChevronDown size={11} className="shrink-0" /> : <ChevronRight size={11} className="shrink-0" />}
            <Sparkles size={10.5} className="shrink-0" />
            <span className="truncate">Walk &amp; Run Presets</span>
          </span>
          <span className="text-[10px] font-extrabold text-emerald-900 dark:text-[#DCE8DC] truncate max-w-[140px]">
            {activePresetBase.shortLabel}
            {activePresetOverride ? ' *' : ''}
          </span>
        </button>

        {presetsOpen && (
          <div className="px-2 pb-2 pt-1.5 border-t border-[#365B43]/50 space-y-1.5">
            {/* Walk | Run Segmented Toggle + Single Spacious Preset Picker */}
            <div className="flex items-center gap-1.5">
              <div
                role="group"
                aria-label="Locomotion mode"
                className="inline-flex items-center p-0.5 rounded-lg bg-[#C0D5BC]/90 dark:bg-[#0A140E] border border-[#365B43]/80 shrink-0"
              >
                {(
                  [
                    { id: 'walk' as const, label: 'Walk' },
                    { id: 'run' as const, label: 'Run' },
                  ] as const
                ).map((mode) => {
                  const isActive = activeCategory === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSwitchCategory(mode.id)}
                      className={`px-2 py-1 rounded-md text-[10px] font-black whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-emerald-900 dark:bg-[#1A3424] text-[#F3C454] shadow-sm'
                          : 'text-slate-700 dark:text-[#8EA696] hover:text-slate-950 dark:hover:text-[#DCE8DC]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <select
                aria-label={`${activeGroup.label} presets`}
                value={activeSelectValue}
                onChange={(e) => handleSelectDropdownValue(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-[11px] font-bold truncate bg-[#E6F0E4] dark:bg-[#172B1F] border border-[#F3C454] text-slate-900 dark:text-[#F4EFE4] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F3C454] transition-colors"
              >
                {activeGroup.imported.length > 0 ? (
                  <>
                    <optgroup label={`Imported ${activeGroup.shortLabel} (${activeGroup.imported.length})`}>
                      {activeGroup.imported.map((imp) => (
                        <option key={imp.id} value={`custom:${imp.id}`}>
                          {imp.name}
                          {imp.calibration?.walkGait ? ' *' : ''}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Procedural Styles">
                      {renderActiveProcOptions()}
                    </optgroup>
                  </>
                ) : (
                  renderActiveProcOptions()
                )}
              </select>
            </div>

            {/* Compact 1-Line Description + Save / Reset */}
            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <span
                className="text-[10px] text-slate-600 dark:text-[#9CB0A3] truncate min-w-0"
                title={activePresetBase.description}
              >
                {activePresetBase.description}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleSaveOverPreset()}
                  className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black inline-flex items-center gap-1 bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-amber-900 dark:text-[#F3C454] whitespace-nowrap"
                  title={`Save your current stride, gait, posture, body motion & speed over "${activePresetBase.shortLabel}"`}
                >
                  <Save size={9.5} />
                  <span>{saveFeedback ?? 'Save'}</span>
                </button>
                {activePresetOverride && (
                  <button
                    type="button"
                    onClick={() => void handleResetSinglePreset()}
                    className="p-1 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-rose-400 text-slate-600 dark:text-[#9CB0A3]"
                    title={
                      activeCustomPreset
                        ? `Reset "${activePresetBase.shortLabel}" sliders back to pure mocap`
                        : `Reset "${activePresetBase.shortLabel}" back to factory default`
                    }
                  >
                    <RotateCcw size={9.5} />
                  </button>
                )}
                {activeCustomPreset && onDeleteCustomPresets && (
                  confirmDeleteActive ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingBusy}
                        onClick={() => void handleDeletePresets([activeCustomPreset.id])}
                        className="px-1.5 py-0.5 rounded-md text-[9.5px] font-black bg-rose-600 text-white hover:bg-rose-500 whitespace-nowrap"
                        title={`Permanently delete "${activeCustomPreset.name}"`}
                      >
                        Delete?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteActive(false)}
                        className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-slate-700 dark:text-[#C5D8CB] whitespace-nowrap"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteActive(true)}
                      className="p-1 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-rose-400 text-rose-700 dark:text-rose-300"
                      title={`Delete imported walk "${activeCustomPreset.name}"`}
                    >
                      <Trash2 size={9.5} />
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Import Walk Action + Bulk Clean Up Imported Walks / Runs Drawer */}
            {(onImportCustomPresets || (importedPresets.length > 0 && onDeleteCustomPresets)) && (
              <div className="pt-1 border-t border-[#365B43]/40 space-y-1">
                {onImportCustomPresets && (
                  <input
                    ref={importInputRef}
                    type="file"
                    multiple
                    accept=".fbx,.glb,.gltf"
                    className="hidden"
                    onChange={(e) => void handlePickWalkFiles(e.target.files)}
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  {onImportCustomPresets ? (
                    <button
                      type="button"
                      disabled={importingWalks}
                      onClick={() => importInputRef.current?.click()}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN} ${
                        importingWalks ? 'opacity-60 cursor-wait' : ''
                      }`}
                      title="Import .FBX, .GLB, or .GLTF walk/run clips directly into Walk Designer"
                    >
                      <Upload size={10.5} />
                      <span>
                        {importingWalks
                          ? 'Reading…'
                          : activeCategory === 'run'
                          ? 'Import Run'
                          : 'Import Walk'}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {importedPresets.length > 0 && onDeleteCustomPresets && (
                    <button
                      type="button"
                      onClick={() => setManageImportedOpen((v) => !v)}
                      aria-expanded={manageImportedOpen}
                      className="py-1 inline-flex items-center gap-1 text-[9.5px] font-extrabold text-slate-700 dark:text-[#B5C9BC] hover:text-amber-800 dark:hover:text-[#F3C454] transition-colors min-w-0"
                    >
                      {manageImportedOpen ? (
                        <ChevronDown size={10} className="shrink-0" />
                      ) : (
                        <ChevronRight size={10} className="shrink-0" />
                      )}
                      <Trash2 size={9.5} className="shrink-0 text-rose-500/80" />
                      <span className="truncate">
                        Clean Up ({importedPresets.length})
                      </span>
                      {validSelectedForDeleteIds.length > 0 && (
                        <span className="font-mono text-[9.5px] tabular-nums text-rose-600 dark:text-rose-300 shrink-0">
                          · {validSelectedForDeleteIds.length}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {importError && (
                  <div className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                    {importError}
                  </div>
                )}

                {manageImportedOpen && importedPresets.length > 0 && onDeleteCustomPresets && (
                  <div className="mt-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[9.5px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedForDeleteIds(importedPresets.map((p) => p.id))
                          }
                          className="font-bold text-slate-700 dark:text-[#C5D8CB] hover:text-amber-800 dark:hover:text-[#F3C454]"
                        >
                          Select All
                        </button>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedForDeleteIds([])}
                          className="font-bold text-slate-500 dark:text-[#8EA696] hover:text-slate-900 dark:hover:text-white"
                        >
                          Clear
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={validSelectedForDeleteIds.length === 0 || deletingBusy}
                        onClick={() => void handleDeletePresets(validSelectedForDeleteIds)}
                        className={`px-2 py-0.5 rounded-md font-black inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                          validSelectedForDeleteIds.length > 0 && !deletingBusy
                            ? 'bg-rose-600 text-white hover:bg-rose-500'
                            : 'bg-[#E6F0E4]/60 dark:bg-[#15251B]/60 text-slate-400 dark:text-[#667B6E] cursor-not-allowed'
                        }`}
                      >
                        <Trash2 size={9.5} />
                        <span>
                          Delete Selected ({validSelectedForDeleteIds.length})
                        </span>
                      </button>
                    </div>

                    <div className="max-h-40 overflow-y-auto maker-scroll divide-y divide-[#365B43]/35 border border-[#365B43]/60 rounded-lg bg-[#E6F0E4]/70 dark:bg-[#122118]">
                      {importedPresets.map((imp) => {
                        const checked = validSelectedForDeleteIds.includes(imp.id);
                        const isActive = activeCustomPreset?.id === imp.id;
                        return (
                          <div
                            key={imp.id}
                            className={`px-2 py-1 flex items-center justify-between gap-1.5 text-[10.5px] ${
                              checked
                                ? 'bg-rose-500/10'
                                : isActive
                                ? 'bg-[#F3C454]/10'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleDeleteSelect(imp.id)}
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                            >
                              {checked ? (
                                <CheckSquare
                                  size={12}
                                  className="shrink-0 text-rose-500"
                                />
                              ) : (
                                <Square
                                  size={12}
                                  className="shrink-0 text-slate-500 dark:text-[#7E9687]"
                                />
                              )}
                              <span className="truncate font-bold text-slate-900 dark:text-[#E7F0EA]">
                                {imp.name}
                              </span>
                              <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-[#8EA696] shrink-0">
                                {imp.slot === 'run' ? 'Run' : 'Walk'} ·{' '}
                                {imp.duration.toFixed(1)}s
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingBusy}
                              onClick={() => void handleDeletePresets([imp.id])}
                              title={`Delete "${imp.name}"`}
                              className="p-1 rounded text-slate-500 hover:text-rose-500 dark:text-[#8EA696] dark:hover:text-rose-300 shrink-0"
                            >
                              <Trash2 size={10.5} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Selected Preset Controllers (with collapsible sub-sections) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setControllersOpen((v) => !v)}
          aria-expanded={controllersOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
            {controllersOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <SlidersHorizontal size={11} className="text-[#F3C454] shrink-0" />
            <span className="truncate">{activePresetBase.label} Controls</span>
          </span>
          <span className="text-[10px] font-mono tabular-nums font-bold text-amber-800 dark:text-[#F3C454] shrink-0">
            {effectiveSpeedDisplay.toFixed(2)}x
          </span>
        </button>

        {controllersOpen && (
          <div className="px-2.5 pb-1.5 pt-1 border-t border-[#365B43]/50">
            <CollapsibleSubGroup
              title="Pace & Stride"
              summary={`${current.stepLength.toFixed(2)}x step`}
              open={strideOpen}
              onToggle={() => setStrideOpen((v) => !v)}
            >
              {onChangeSpeed && speed !== undefined && (
                <SliderNumericPair
                  label="Pace / Speed"
                  value={speed}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  unit="x"
                  defaultValue={activeEffectivePreset.recommendedSpeed}
                  onChange={onChangeSpeed}
                />
              )}
              <SliderNumericPair
                label="Step Length"
                value={current.stepLength}
                min={0.35}
                max={1.65}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.stepLength}
                onChange={(stepLength) => patchGait({ stepLength })}
              />
              <SliderNumericPair
                label="Bounce / Bob"
                value={current.bob}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.bob}
                onChange={(bob) => patchGait({ bob })}
              />
              <SliderNumericPair
                label="Knee Lift"
                value={current.kneeLift}
                min={0.4}
                max={1.7}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.kneeLift}
                onChange={(kneeLift) => patchGait({ kneeLift })}
              />
              <SliderNumericPair
                label="Feet Track (In ↔ Out)"
                value={current.feetSpreadDeg}
                min={-16}
                max={16}
                step={1}
                unit="°"
                defaultValue={activeEffectivePreset.gait.feetSpreadDeg}
                onChange={(feetSpreadDeg) => patchGait({ feetSpreadDeg })}
              />
            </CollapsibleSubGroup>

            <CollapsibleSubGroup
              title="Posture & Head Mood"
              summary={
                current.posture < -0.15
                  ? 'Proud'
                  : current.posture > 0.15
                  ? 'Hunched'
                  : 'Balanced'
              }
              open={postureOpen}
              onToggle={() => setPostureOpen((v) => !v)}
            >
              <SliderNumericPair
                label="Posture (Proud ↔ Hunched)"
                value={current.posture}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.posture}
                onChange={(posture) => patchGait({ posture })}
              />
              <SliderNumericPair
                label="Shoulders Back"
                value={current.shouldersBack}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.shouldersBack}
                onChange={(shouldersBack) => patchGait({ shouldersBack })}
              />
              <SliderNumericPair
                label="Head Tilt (Down ↔ Up)"
                value={current.headTilt}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.headTilt}
                onChange={(headTilt) => patchGait({ headTilt })}
              />
              <SliderNumericPair
                label="Head Sway Rhythm"
                value={current.headSway ?? 0.3}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.headSway ?? 0.3}
                onChange={(headSway) => patchGait({ headSway })}
              />
            </CollapsibleSubGroup>

            <CollapsibleSubGroup
              title="Body Movement & Arms"
              summary={`${current.armSwing.toFixed(1)}x arms`}
              open={bodyArmsOpen}
              onToggle={() => setBodyArmsOpen((v) => !v)}
            >
              <SliderNumericPair
                label="Hip Sway (Side-to-Side)"
                value={current.sway}
                min={0}
                max={2.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.sway}
                onChange={(sway) => patchGait({ sway })}
              />
              <SliderNumericPair
                label="Upper Body Sway"
                value={current.upperBodySway ?? current.sway}
                min={0}
                max={2.5}
                step={0.05}
                unit="x"
                defaultValue={
                  activeEffectivePreset.gait.upperBodySway ?? activeEffectivePreset.gait.sway
                }
                onChange={(upperBodySway) => patchGait({ upperBodySway })}
              />
              <SliderNumericPair
                label="Torso Twist"
                value={current.torsoTwist ?? 1.0}
                min={0}
                max={3.0}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.torsoTwist ?? 1.0}
                onChange={(torsoTwist) => patchGait({ torsoTwist })}
              />
              <SliderNumericPair
                label="Drunk / Stagger Wobble"
                value={current.wobble ?? 0}
                min={0}
                max={1.5}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.wobble ?? 0}
                onChange={(wobble) => patchGait({ wobble })}
              />
              <SliderNumericPair
                label="Arm Swing"
                value={current.armSwing}
                min={0}
                max={1.85}
                step={0.05}
                unit="x"
                defaultValue={activeEffectivePreset.gait.armSwing}
                onChange={(armSwing) => patchGait({ armSwing })}
              />
              <SliderNumericPair
                label="Arm Height (Tuck ↔ Raise)"
                value={current.armHeight ?? 0}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={activeEffectivePreset.gait.armHeight ?? 0}
                onChange={(armHeight) => patchGait({ armHeight })}
              />
            </CollapsibleSubGroup>
          </div>
        )}
      </div>

      {/* 3. Travel & Foot Lock (Collapsible) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setTravelOpen((v) => !v)}
          aria-expanded={travelOpen}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
            {travelOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
            <Footprints size={11} className="text-[#2BB673] shrink-0" />
            <span className="truncate">Travel &amp; Foot Lock</span>
          </span>
          <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
            {autoTravel ? (isBackward ? 'Auto-Back' : 'Auto-Forward') : 'In-Place'}
          </span>
        </button>

        {travelOpen && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-1.5">
            <button
              type="button"
              onClick={() => onChangeAutoTravel(!autoTravel)}
              className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-between gap-1.5 ${EMBOSSED_TAB_BASE} ${
                autoTravel ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Footprints size={12} />
                <span>{isBackward ? 'Move Backward Automatically' : 'Move Forward Automatically'}</span>
              </span>
              <span className="font-mono text-[10px] uppercase">
                {autoTravel ? 'On' : 'In-Place'}
              </span>
            </button>
            <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-tight">
              {autoTravel
                ? 'Travel speed auto-locks to pace, leg length & step length so feet never slide.'
                : 'Moves in place (treadmill) unless you add transform keyframes.'}
            </div>
          </div>
        )}
      </div>

      {pendingWalkPreload && (
        <PreloadReviewModal
          open={Boolean(pendingWalkPreload)}
          title="Review Walks Before Import"
          subtitle="Tick the walks or runs you want to add, rename them, and confirm the Walk or Run slot before loading into Walk Designer."
          confirmLabel="Add to Walk Designer"
          items={pendingWalkPreload}
          busy={committingWalkImport}
          onCancel={() => setPendingWalkPreload(null)}
          onConfirm={(selected) => void handleConfirmWalkPreload(selected)}
        />
      )}
    </div>
  );
};

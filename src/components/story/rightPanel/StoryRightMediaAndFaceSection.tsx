import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FlipHorizontal2, Info, Pause, Play, Plus, Repeat, RotateCcw, Save, Scissors, SkipBack, Sparkles, Trash2 } from 'lucide-react';
import type { MakerStore } from '../../../store/useMakerStore';
import {
  getPhoneme,
  NEUTRAL_MOUTH,
  type MouthShape,
} from '../../../three/animation/voiceDirector';
import type {
  CustomClipSlot,
  CustomMotionPreset,
  StoryAnimLayerMask,
  StoryJawCalibration,
  StoryLipSyncProfile,
  StoryMotionChainStep,
  StoryPropActionSettings,
  StorySceneItem,
  StorySceneState,
  StoryWalkGaitSettings,
} from '../../../types/maker';
import {
  buildJawQuickStops,
  hasJawCalibration,
} from '../../../three/animation/jawCalibration';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { StoryAssetSquareViewer } from '../StoryAssetSquareViewer';
import {
  buildCharacterPhonemeLibrary,
  DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
  STORY_VISEME_CHART,
  type StoryAssetPreviewTarget,
  type StoryMotionPresetDef,
} from '../storyHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import { LAYER_MASK_OPTIONS } from '../storyLayerCurveHelpers';
import {
  collectImportedLocomotionPresets,
  DEFAULT_STORY_WALK_GAIT,
  getWalkGaitPresetById,
  isLocomotionSlot,
  normalizeWalkGait,
} from '../storyWalkGait';
import { StoryFacePinControllers } from './StoryFacePinControllers';
import { DesignerMainStageBar, SliderNumericPair } from './StoryRightShared';
import {
  StoryJawCalibrationBar,
  type JawCalibrationPreviewState,
} from './StoryJawCalibrationBar';
import { DesignerMiniTimelineScrubber } from './DesignerMiniTimelineScrubber';
import { StoryWalkGaitControls } from './StoryWalkGaitControls';
import { StoryActionSettingsCard } from './StoryActionSettingsCard';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from '../storyDesignerPreview';

interface StoryRightMotionPresetSectionProps {
  store: MakerStore;
  preset: StoryMotionPresetDef;
  previewTargetForMotion: StoryAssetPreviewTarget;
  activeCharacter?: StorySceneItem | null;
  characters?: StorySceneItem[];
  designerSlowMo?: number;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  designerSoloStage?: boolean;
  onToggleDesignerSoloStage?: () => void;
  designerStageActive?: boolean;
  onSetDesignerStageActive?: (active: boolean) => void;
  onFocusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  onChangeDesignerPreview?: (next: StoryDesignerPreviewConfig | null) => void;
  returnToPinPath?: boolean;
  onReturnToPinPath?: () => void;
  onOpenActionDesigner?: () => void;
  onOpenPinPath?: () => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onApplyMotionToCharacter: (preset: StoryMotionPresetDef, speed: number, mirror: boolean) => void;
  onAddMotionToChain: (step: StoryMotionChainStep) => void;
}

export const StoryRightMotionPresetSection: React.FC<StoryRightMotionPresetSectionProps> = ({
  store,
  preset,
  previewTargetForMotion,
  activeCharacter = null,
  characters = [],
  designerSlowMo = 1,
  onChangeDesignerSlowMo,
  designerSoloStage = false,
  onToggleDesignerSoloStage,
  designerStageActive,
  onSetDesignerStageActive,
  onFocusDesignerAngle,
  onChangeDesignerPreview,
  onAddAssetToScene,
  onApplyMotionToCharacter,
  onAddMotionToChain,
}) => {
  const isLocoPreset = isLocomotionSlot(preset.slot);
  const [locoSlot, setLocoSlot] = useState<CustomClipSlot>(preset.slot);
  const [presetSpeed, setPresetSpeed] = useState(preset.defaultSpeed);
  const [presetBlendIn, setPresetBlendIn] = useState(0.28);
  const [presetBlendOut, setPresetBlendOut] = useState(0.25);
  const [presetMirror, setPresetMirror] = useState(false);
  const [presetLoop, setPresetLoop] = useState(true);
  const [presetMask, setPresetMask] = useState<StoryAnimLayerMask>('fullBody');
  const [presetAutoTravel, setPresetAutoTravel] = useState(true);
  const [timingOpen, setTimingOpen] = useState(!isLocoPreset);
  const [localStageActive, setLocalStageActive] = useState(true);
  const stageActive = designerStageActive ?? localStageActive;
  const setStageActive = React.useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(stageActive) : next;
      if (onSetDesignerStageActive) {
        onSetDesignerStageActive(resolved);
      } else {
        setLocalStageActive(resolved);
      }
    },
    [onSetDesignerStageActive, stageActive]
  );
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewTimeNorm, setPreviewTimeNorm] = useState(0);
  const [treadmillInPlace, setTreadmillInPlace] = useState(true);
  const [selectedCustomPresetId, setSelectedCustomPresetId] = useState<string | null>(null);
  const initialLocoPreset = () => {
    const def = getWalkGaitPresetById(preset.slot === 'run' ? 'runNormal' : 'casual');
    return def;
  };
  const [presetWalkGait, setPresetWalkGait] = useState<StoryWalkGaitSettings>(() => {
    const def = initialLocoPreset();
    return def ? { ...def.gait } : { stepLength: 1, bob: 1, sway: 0.45, posture: 0, shouldersBack: 0.15, armSwing: 1, kneeLift: 1, feetSpreadDeg: -2, headTilt: 0 };
  });
  const [presetActionSettings, setPresetActionSettings] = useState<StoryPropActionSettings>({});

  const previewTargetChar = activeCharacter ?? characters[0] ?? null;
  const previewCharAssetId =
    previewTargetChar?.actorTarget?.kind === 'customAsset'
      ? previewTargetChar.actorTarget.assetId
      : null;

  const importedLocoPresets = useMemo(
    () =>
      isLocoPreset
        ? collectImportedLocomotionPresets({
            activeCharacterAssetId: previewCharAssetId,
            customAssets: store.customAssets,
            customMotionLibrary: store.currentProject?.customMotionLibrary,
          })
        : [],
    [
      isLocoPreset,
      previewCharAssetId,
      store.customAssets,
      store.currentProject?.customMotionLibrary,
    ]
  );

  useEffect(() => {
    const matchedImported = isLocoPreset
      ? importedLocoPresets.find((p) => p.id === preset.id) ?? null
      : null;
    if (matchedImported) {
      setSelectedCustomPresetId(matchedImported.id);
      setLocoSlot(matchedImported.slot);
      setPresetSpeed(matchedImported.calibration?.speed ?? 1.0);
      setPresetBlendIn(matchedImported.blendInSec ?? 0.28);
      setPresetBlendOut(matchedImported.blendOutSec ?? 0.25);
      setPresetMirror(Boolean(matchedImported.calibration?.mirror));
      setPresetLoop(matchedImported.loop !== false);
      setPresetMask('fullBody');
      setPresetAutoTravel(true);
      setTimingOpen(false);
      setPresetActionSettings({});
      setStageActive(true);
      setPreviewPlaying(true);
      setPreviewTimeNorm(0);
      setPresetWalkGait(
        normalizeWalkGait({
          ...DEFAULT_STORY_WALK_GAIT,
          styleId: matchedImported.slot === 'run' ? 'runNormal' : 'casual',
          ...(matchedImported.calibration?.walkGait ?? {}),
        })
      );
      return;
    }

    const def = getWalkGaitPresetById(preset.slot === 'run' ? 'runNormal' : 'casual');
    setSelectedCustomPresetId(null);
    setLocoSlot(preset.slot);
    setPresetSpeed(isLocoPreset && def ? def.recommendedSpeed : preset.defaultSpeed);
    setPresetBlendIn(0.28);
    setPresetBlendOut(0.25);
    setPresetMirror(false);
    setPresetLoop(true);
    setPresetMask('fullBody');
    setPresetAutoTravel(true);
    setTimingOpen(!isLocoPreset);
    setPresetActionSettings({});
    setStageActive(true);
    setPreviewPlaying(true);
    setPreviewTimeNorm(0);
    if (def) {
      setPresetWalkGait({ ...def.gait });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset.id, preset.slot, preset.defaultSpeed, isLocoPreset]);

  const selectedCustomPreset =
    isLocoPreset && selectedCustomPresetId
      ? importedLocoPresets.find((p) => p.id === selectedCustomPresetId) ?? null
      : null;

  const effectiveSlot: CustomClipSlot = isLocoPreset
    ? selectedCustomPreset
      ? selectedCustomPreset.slot
      : locoSlot
    : preset.slot;
  const activeGaitPresetDef = isLocoPreset && !selectedCustomPreset
    ? getWalkGaitPresetById(presetWalkGait.styleId)
    : undefined;
  const effectiveClipLabel = selectedCustomPreset
    ? selectedCustomPreset.name
    : isLocoPreset && activeGaitPresetDef
    ? activeGaitPresetDef.label
    : preset.label;

  const handleSelectCustomPreset = (picked: CustomMotionPreset | null) => {
    if (!picked) {
      setSelectedCustomPresetId(null);
      return;
    }
    setSelectedCustomPresetId(picked.id);
    setLocoSlot(picked.slot);
    setPresetSpeed(picked.calibration?.speed ?? 1.0);
    setPresetLoop(picked.loop !== false);
    setPresetMirror(Boolean(picked.calibration?.mirror));
    setPresetBlendIn(picked.blendInSec ?? 0.28);
    setPresetBlendOut(picked.blendOutSec ?? 0.25);
    setPresetWalkGait(
      normalizeWalkGait({
        ...DEFAULT_STORY_WALK_GAIT,
        styleId: picked.slot === 'run' ? 'runNormal' : 'casual',
        ...(picked.calibration?.walkGait ?? {}),
      })
    );
    setStageActive(true);
    setPreviewTimeNorm(0);
  };

  const persistCustomLocomotionPreset = async (
    targetPreset: CustomMotionPreset,
    nextCalibrationPatch?: Partial<NonNullable<CustomMotionPreset['calibration']>>
  ) => {
    const ownerAsset = store.customAssets.find((a) =>
      a.customAnimations?.some((p) => p.id === targetPreset.id)
    );
    const charTarget = previewTargetChar?.actorTarget;
    const targetAssetMeta =
      ownerAsset ??
      (charTarget?.kind === 'customAsset'
        ? store.customAssets.find((a) => a.id === charTarget.assetId)
        : undefined);
    const actorTarget =
      charTarget ??
      (targetAssetMeta
        ? {
            kind: 'customAsset' as const,
            category: 'hero' as const,
            assetId: targetAssetMeta.id,
            label: targetAssetMeta.name,
          }
        : {
            kind: 'standardHumanoid' as const,
            category: 'hero' as const,
            label: 'Standard Humanoid',
          });
    const nextCal = nextCalibrationPatch
      ? {
          ...(targetPreset.calibration ?? {}),
          ...nextCalibrationPatch,
        }
      : targetPreset.calibration;
    const updatedPreset: CustomMotionPreset = {
      ...targetPreset,
      ...(nextCal ? { calibration: nextCal } : {}),
      updatedAt: new Date().toISOString(),
    };
    await store.saveUniversalMotionPreset(updatedPreset, actorTarget, targetAssetMeta);
  };

  useEffect(() => {
    if (!onChangeDesignerPreview) return;
    if (!previewTargetChar || !stageActive) {
      onChangeDesignerPreview(null);
      return;
    }
    onChangeDesignerPreview({
      kind: 'walk',
      active: true,
      characterId: previewTargetChar.id,
      presetId: selectedCustomPreset?.id ?? preset.id,
      customPresetId: selectedCustomPreset?.id ?? null,
      label: effectiveClipLabel,
      slot: effectiveSlot,
      speed: presetSpeed,
      slowMo: designerSlowMo,
      mirror: presetMirror,
      walkGait: isLocoPreset ? presetWalkGait : null,
      isLocomotion: isLocoPreset,
      treadmillInPlace,
      loop: presetLoop,
      timeNorm: previewTimeNorm,
      playing: previewPlaying,
      soloStage: designerSoloStage,
      onTimeChange: setPreviewTimeNorm,
      onPlayStateChange: setPreviewPlaying,
    });
  }, [
    onChangeDesignerPreview,
    previewTargetChar,
    stageActive,
    preset.id,
    selectedCustomPreset?.id,
    effectiveClipLabel,
    effectiveSlot,
    presetSpeed,
    designerSlowMo,
    presetMirror,
    isLocoPreset,
    presetWalkGait,
    treadmillInPlace,
    presetLoop,
    previewTimeNorm,
    previewPlaying,
    designerSoloStage,
  ]);

  useEffect(() => {
    return () => {
      onChangeDesignerPreview?.(null);
    };
  }, [onChangeDesignerPreview]);

  return (
    <div className="h-full min-h-0 flex flex-col">
      {/* Main-Stage Live Preview Control Bar & Compact Cycle Scrubber */}
      <div className="shrink-0 p-2 pb-1.5 border-b-2 border-[#365B43]/80 bg-[#C8DEC4]/45 dark:bg-[#0B1710]/85 space-y-1.5">
        <DesignerMainStageBar
          title={isLocoPreset ? 'Walk / Run Designer' : effectiveClipLabel}
          characterName={previewTargetChar?.name}
          stageActive={stageActive}
          onToggleStageActive={() => setStageActive((v) => !v)}
          slowMo={designerSlowMo}
          onChangeSlowMo={onChangeDesignerSlowMo}
          soloStage={designerSoloStage}
          onToggleSoloStage={onToggleDesignerSoloStage}
          onFocusAngle={
            previewTargetChar && onFocusDesignerAngle
              ? (ang) => onFocusDesignerAngle(previewTargetChar.id, ang)
              : undefined
          }
          extraControls={
            isLocoPreset ? (
              <button
                type="button"
                onClick={() => setTreadmillInPlace((v) => !v)}
                title={
                  treadmillInPlace
                    ? 'In-place treadmill preview (click to walk across stage)'
                    : 'Walking across stage (click to keep centered in place)'
                }
                className={`px-2 py-0.5 rounded-md text-[9.5px] font-black border transition-colors ${
                  treadmillInPlace
                    ? 'bg-[#173020] text-[#F3C454] border-[#F3C454]/70'
                    : 'bg-[#E6F0E4]/80 dark:bg-[#132319] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#F3C454]'
                }`}
              >
                {treadmillInPlace ? 'In Place' : 'Walk Stage'}
              </button>
            ) : undefined
          }
          emptyActionLabel="Add Character"
          onEmptyAction={() => onAddAssetToScene(previewTargetForMotion)}
        />

        {previewTargetChar && (
          <div className="rounded-lg bg-[#D1E2CE]/85 dark:bg-[#0F1C14] border border-[#365B43] px-2 py-1.5 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setStageActive(true);
                    setPreviewPlaying((p) => !p);
                  }}
                  title={previewPlaying ? 'Pause cycle preview' : 'Play cycle preview'}
                  className={`p-1 rounded-md shrink-0 transition-colors ${
                    previewPlaying
                      ? 'bg-[#F3C454] text-[#0E2417]'
                      : 'bg-[#2E7D4F] text-white hover:bg-[#35915B]'
                  }`}
                >
                  {previewPlaying ? <Pause size={11} /> : <Play size={11} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageActive(true);
                    setPreviewPlaying(false);
                    setPreviewTimeNorm(0);
                  }}
                  title="Jump to start of cycle"
                  className="p-1 rounded text-slate-700 dark:text-[#A4BFA9] hover:bg-[#365B43]/20 shrink-0"
                >
                  <SkipBack size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => setPresetLoop((l) => !l)}
                  title={presetLoop ? 'Loop cycle On' : 'Loop cycle Off (play once)'}
                  className={`p-1 rounded-md transition-colors shrink-0 ${
                    presetLoop
                      ? 'bg-[#F3C454]/25 text-amber-900 dark:text-[#F3C454]'
                      : 'text-slate-500 dark:text-[#7E9687] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Repeat size={11} />
                </button>
              </div>
              <span className="text-[10px] font-mono tabular-nums font-bold text-slate-700 dark:text-[#DCE8DC] shrink-0">
                {Math.round(previewTimeNorm * 100)}%
              </span>
            </div>
            <DesignerMiniTimelineScrubber
              value={previewTimeNorm}
              onChange={(next) => {
                setStageActive(true);
                setPreviewPlaying(false);
                setPreviewTimeNorm(next);
              }}
              ariaLabel="Scrub motion cycle"
            />
          </div>
        )}
      </div>

      {/* Independently Scrollable Controls Below */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2 space-y-1.5">
        {/* Walk & Run Presets + Active Preset Controllers + Travel & Foot Lock */}
        {isLocoPreset && (
          <StoryWalkGaitControls
            slot={effectiveSlot}
            autoTravel={presetAutoTravel}
            gait={presetWalkGait}
            speed={presetSpeed}
            importedPresets={importedLocoPresets}
            activeCustomPresetId={selectedCustomPreset?.id ?? null}
            onSelectCustomPreset={handleSelectCustomPreset}
            onSaveCustomPresetGait={async (targetCustom, nextGait, nextSpeed) => {
              await persistCustomLocomotionPreset(targetCustom, {
                walkGait: nextGait,
                speed: nextSpeed,
              });
            }}
            onDeleteCustomPresets={async (presetIds) => {
              if (selectedCustomPresetId && presetIds.includes(selectedCustomPresetId)) {
                setSelectedCustomPresetId(null);
              }
              await store.deleteUniversalMotionPresetsBulk(presetIds);
            }}
            targetRig={
              previewCharAssetId
                ? store.customAssets.find((a) => a.id === previewCharAssetId)?.rigSettings ?? null
                : null
            }
            onImportCustomPresets={async (newPresets) => {
              const targetMeta = previewCharAssetId
                ? store.customAssets.find((a) => a.id === previewCharAssetId)
                : undefined;
              const actorTarget =
                previewTargetChar?.actorTarget ??
                (targetMeta
                  ? {
                      kind: 'customAsset' as const,
                      category: 'hero' as const,
                      assetId: targetMeta.id,
                      label: targetMeta.name,
                    }
                  : {
                      kind: 'standardHumanoid' as const,
                      category: 'hero' as const,
                      label: 'Standard Humanoid',
                    });
              for (const p of newPresets) {
                await store.saveUniversalMotionPreset(p, actorTarget, targetMeta);
              }
            }}
            onChangeAutoTravel={setPresetAutoTravel}
            onChangeSpeed={setPresetSpeed}
            onChangeGait={(nextGait, recSpeed, cat) => {
              setPresetWalkGait(nextGait);
              if (recSpeed !== undefined) setPresetSpeed(recSpeed);
              if (cat) setLocoSlot(cat === 'run' ? 'run' : 'walk');
            }}
          />
        )}

        {/* Timing, Blending, Body Mask, Mirror & Loop (Collapsible) */}
        <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
          <button
            type="button"
            onClick={() => setTimingOpen((v) => !v)}
            aria-expanded={timingOpen}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/15 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-slate-900 dark:text-[#DCE8DC] min-w-0">
              {timingOpen ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">
                {isLocoPreset ? 'Timing & Blending' : `${preset.label} Controls`}
              </span>
            </span>
            <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
              {presetSpeed.toFixed(1)}x · {presetLoop ? 'Loop' : 'Once'}
            </span>
          </button>

          {timingOpen && (
            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2.5">
              {!isLocoPreset && (
                <div className="text-[11px] text-slate-600 dark:text-[#9CB0A3]">
                  {preset.category} · {preset.summary}
                </div>
              )}

              {!isLocoPreset && (
                <SliderNumericPair
                  label="Speed"
                  value={presetSpeed}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  unit="x"
                  onChange={setPresetSpeed}
                />
              )}

              <SliderNumericPair
                label="Blend In"
                value={presetBlendIn}
                min={0}
                max={1}
                step={0.05}
                unit="s"
                onChange={setPresetBlendIn}
              />

              <SliderNumericPair
                label="Blend Out"
                value={presetBlendOut}
                min={0}
                max={1}
                step={0.05}
                unit="s"
                onChange={setPresetBlendOut}
              />

              <label className="space-y-1 text-[10px] font-bold block">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Apply to Body Mask</span>
                <select
                  value={presetMask}
                  onChange={(e) => setPresetMask(e.target.value as StoryAnimLayerMask)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
                >
                  {LAYER_MASK_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPresetMirror((m) => !m)}
                  className={`py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                    presetMirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <FlipHorizontal2 size={12} />
                  <span>Mirror L/R</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPresetLoop((l) => !l)}
                  className={`py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                    presetLoop ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span>Loop: {presetLoop ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <StoryActionSettingsCard
          slot={effectiveSlot}
          presetId={preset.id}
          label={effectiveClipLabel}
          settings={presetActionSettings}
          onChange={setPresetActionSettings}
        />
      </div>

      {/* Pinned Primary Actions Footer */}
      <div className="shrink-0 px-2.5 py-2 border-t-2 border-[#365B43]/80 bg-[#C8DEC4]/85 dark:bg-[#0D1A12] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (
              selectedCustomPreset &&
              !(store.currentProject?.customMotionLibrary ?? []).some(
                (p) => p.id === selectedCustomPreset.id
              )
            ) {
              void persistCustomLocomotionPreset(selectedCustomPreset);
            }
            const committedPresetId = selectedCustomPreset
              ? selectedCustomPreset.id
              : isLocoPreset && effectiveSlot === 'run'
              ? 'mot_run'
              : preset.id;
            onAddMotionToChain({
              id: `chain_${uid()}`,
              presetId: committedPresetId,
              label: effectiveClipLabel,
              slot: effectiveSlot,
              speed: presetSpeed,
              blendIn: presetBlendIn,
              blendOut: presetBlendOut,
              mirror: presetMirror,
              loop: presetLoop,
              bodyMask: presetMask,
              ...(selectedCustomPreset
                ? { sourceDurationSec: selectedCustomPreset.duration }
                : {}),
              autoTravel: isLocoPreset ? presetAutoTravel : undefined,
              walkGait: isLocoPreset ? { ...presetWalkGait } : undefined,
              ...(Object.keys(presetActionSettings).length > 0
                ? { actionSettings: { ...presetActionSettings } }
                : {}),
            });
          }}
          className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
        >
          <Plus size={13} />
          <span>Add to Chain</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onApplyMotionToCharacter(
              {
                ...preset,
                id: selectedCustomPreset?.id ?? preset.id,
                slot: effectiveSlot,
                label: effectiveClipLabel,
              },
              presetSpeed,
              presetMirror
            )
          }
          title="Set as Active Character Motion"
          className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
        >
          Set Active
        </button>
      </div>
    </div>
  );
};

interface StoryRightAssetPreviewSectionProps {
  store: MakerStore;
  previewAsset: StoryAssetPreviewTarget;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  onApplyBackdrop: (backdropId: string) => void;
}

export const StoryRightAssetPreviewSection: React.FC<StoryRightAssetPreviewSectionProps> = ({
  store,
  previewAsset,
  onAddAssetToScene,
  onApplyBackdrop,
}) => (
  <div className="space-y-3">
    <StoryAssetSquareViewer
      asset={previewAsset}
      project={store.currentProject}
      currentLevel={store.currentLevel}
      customAssets={store.customAssets}
      onAddAssetToScene={onAddAssetToScene}
    />
    {previewAsset.kind === 'fx' && (
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="text-[11px] text-slate-700 dark:text-[#DCE8DC] leading-relaxed">
          {previewAsset.fxItem.summary}
        </div>
        <div className="flex flex-wrap gap-1">
          {previewAsset.fxItem.layers.map((layer) => (
            <span
              key={layer.id}
              className="px-1.5 py-0.5 rounded bg-[#0B1710] border border-[#365B43] text-[10px] font-bold text-[#DCE8DC] inline-flex items-center gap-1"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: layer.config.startColor }}
              />
              {layer.name}
            </span>
          ))}
        </div>
        <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9CB0A3]">
          Tip: Drag directly onto the 3D scene or click Add to Scene below, then customize colors, movement, layers, or attach to a character/prop.
        </div>
      </div>
    )}
    {previewAsset.kind === 'backdrop' ? (
      <button
        type="button"
        onClick={() => onApplyBackdrop(previewAsset.backdropId)}
        className={`w-full py-2 rounded-xl text-xs font-black ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        Apply Backdrop to Stage
      </button>
    ) : (
      <button
        type="button"
        onClick={() => onAddAssetToScene(previewAsset)}
        className={`w-full py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        <Plus size={13} />
        <span>Add to Scene</span>
      </button>
    )}
  </div>
);

interface StoryRightVisemeSectionProps {
  sceneState: StorySceneState;
  visemeId: string;
  activeCharacter: StorySceneItem | null;
  timelinePhonemeRef?: {
    characterId: string;
    speechClipId: string;
    wordId: string;
    chipId: string;
  } | null;
  onUpdateVisemeOverride: (visemeId: string, patch: Partial<MouthShape>) => void;
  onResetVisemeOverride: (visemeId: string) => void;
  onChangeVisemeStrength: (strength: number) => void;
  onSaveVisemeOverride: (visemeId: string, shape: MouthShape) => void;
  onUpdateTimelineChipPhoneme?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string,
    nextPhonemeId: string
  ) => void;
  onUpdateTimelineChipShape?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string,
    patch: Partial<MouthShape>
  ) => void;
  onResetTimelineChipShape?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
  onSplitTimelineChip?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
  onDeleteTimelineChip?: (
    characterId: string,
    speechClipId: string,
    wordId: string,
    chipId: string
  ) => void;
  onUpdateSceneItem?: (id: string, patch: Partial<StorySceneItem>) => void;
  previewTeethOpenCharId?: string | null;
  onChangePreviewTeethOpenCharId?: (charId: string | null) => void;
  jawCalibrationPreview?: JawCalibrationPreviewState | null;
  onChangeJawCalibrationPreview?: (next: JawCalibrationPreviewState | null) => void;
}

interface VisemeSliderSpec {
  key: keyof MouthShape;
  label: string;
  min: number;
  max: number;
  step: number;
}

const VISEME_SLIDERS_BY_KEY: Record<string, VisemeSliderSpec> = {
  openAh: { key: 'openAh', label: 'Jaw Open / Close (Close ↔ Open)', min: -1, max: 1.4, step: 0.02 },
  wideEe: { key: 'wideEe', label: 'Mouth Wide (Ee)', min: 0, max: 1.2, step: 0.02 },
  roundOo: { key: 'roundOo', label: 'Mouth Round / Pucker (Oo)', min: 0, max: 1.2, step: 0.02 },
  close: { key: 'close', label: 'Lip Seal / Close (M/B/P)', min: 0, max: 1, step: 0.02 },
  smile: { key: 'smile', label: 'Corner Smile', min: -1, max: 1.2, step: 0.02 },
  snarl: { key: 'snarl', label: 'Corner Snarl / Depress', min: -1, max: 1, step: 0.02 },
  mouthSize: { key: 'mouthSize', label: 'Overall Mouth Size', min: -0.65, max: 0.65, step: 0.02 },
  jawForward: { key: 'jawForward', label: 'Jaw Slide In / Out', min: -1, max: 1, step: 0.02 },
  mouthFunnelO: { key: 'mouthFunnelO', label: 'Oval Funnel O', min: 0, max: 1, step: 0.02 },
  pursed: { key: 'pursed', label: 'Pursed Lips', min: 0, max: 1, step: 0.02 },
  cheekPuff: { key: 'cheekPuff', label: 'Cheek Puff', min: -0.35, max: 1, step: 0.02 },
  upperLipRaise: { key: 'upperLipRaise', label: 'Upper Lip Raise / Drop', min: -1, max: 1, step: 0.02 },
  lowerLipRaise: { key: 'lowerLipRaise', label: 'Lower Lip Raise / Drop', min: -1, max: 1, step: 0.02 },
  upperLipRoll: { key: 'upperLipRoll', label: 'Upper Lip Roll / Curl', min: -1, max: 1, step: 0.02 },
  lowerLipRoll: { key: 'lowerLipRoll', label: 'Lower Lip Roll / Tuck', min: -1, max: 1, step: 0.02 },
  upperLipPurse: { key: 'upperLipPurse', label: 'Upper Lip Purse', min: 0, max: 1, step: 0.02 },
  lowerLipPurse: { key: 'lowerLipPurse', label: 'Lower Lip Purse', min: 0, max: 1, step: 0.02 },
  upperMouthCurve: { key: 'upperMouthCurve', label: 'Upper Mouth Arch Curve', min: -1, max: 1, step: 0.02 },
  lipFlatten: { key: 'lipFlatten', label: 'Lip Flatten', min: 0, max: 1, step: 0.02 },
  teeth: { key: 'teeth', label: 'Overall Teeth Show', min: -1, max: 1, step: 0.02 },
  upperTeeth: { key: 'upperTeeth', label: 'Upper Teeth Slide', min: -1, max: 1, step: 0.02 },
  upperTeethCurve: { key: 'upperTeethCurve', label: 'Upper Teeth Arch Curve', min: -1, max: 1, step: 0.02 },
  upperTeethDepth: { key: 'upperTeethDepth', label: 'Upper Teeth Depth', min: -1, max: 1, step: 0.02 },
  upperTeethPitch: { key: 'upperTeethPitch', label: 'Upper Teeth Pitch', min: -1, max: 1, step: 0.02 },
  upperTeethThickness: { key: 'upperTeethThickness', label: 'Upper Teeth Thickness', min: -1, max: 1, step: 0.02 },
  upperTeethWidth: { key: 'upperTeethWidth', label: 'Upper Teeth Width', min: -1, max: 1, step: 0.02 },
  upperTeethSize: { key: 'upperTeethSize', label: 'Upper Teeth Size', min: -1, max: 1, step: 0.02 },
  lowerTeeth: { key: 'lowerTeeth', label: 'Lower Teeth Slide', min: -1, max: 1, step: 0.02 },
  lowerTeethCurve: { key: 'lowerTeethCurve', label: 'Lower Teeth Arch Curve', min: -1.25, max: 1, step: 0.02 },
  lowerTeethDepth: { key: 'lowerTeethDepth', label: 'Lower Teeth Depth', min: -1, max: 1, step: 0.02 },
  lowerTeethPitch: { key: 'lowerTeethPitch', label: 'Lower Teeth Pitch', min: -1, max: 1, step: 0.02 },
  lowerTeethThickness: { key: 'lowerTeethThickness', label: 'Lower Teeth Thickness', min: -1, max: 1, step: 0.02 },
  lowerTeethWidth: { key: 'lowerTeethWidth', label: 'Lower Teeth Width', min: -1, max: 1, step: 0.02 },
  lowerTeethSize: { key: 'lowerTeethSize', label: 'Lower Teeth Size', min: -1, max: 1, step: 0.02 },
  tongueOut: { key: 'tongueOut', label: 'Tongue Out / In', min: -1, max: 1, step: 0.02 },
  tongueLift: { key: 'tongueLift', label: 'Tongue Lift / Drop', min: -1, max: 1, step: 0.02 },
  tongueTip: { key: 'tongueTip', label: 'Tongue Tip Curl', min: -1, max: 1, step: 0.02 },
  tongueWidth: { key: 'tongueWidth', label: 'Tongue Width', min: -1, max: 1, step: 0.02 },
  tongueRootWidth: { key: 'tongueRootWidth', label: 'Tongue Root Width', min: -1, max: 1, step: 0.02 },
  tongueTipWidth: { key: 'tongueTipWidth', label: 'Tongue Tip Width', min: -1, max: 1, step: 0.02 },
  tongueSize: { key: 'tongueSize', label: 'Tongue Size', min: -1, max: 1, step: 0.02 },
};

const VISEME_GROUPS: { id: string; title: string; keys: (keyof MouthShape)[] }[] = [
  {
    id: 'jawMouth',
    title: 'Jaw & Mouth Shape',
    keys: ['openAh', 'wideEe', 'roundOo', 'close', 'smile', 'snarl', 'mouthSize', 'jawForward', 'mouthFunnelO', 'pursed', 'cheekPuff'],
  },
  {
    id: 'lips',
    title: 'Upper & Lower Lips',
    keys: ['upperLipRaise', 'lowerLipRaise', 'upperLipRoll', 'lowerLipRoll', 'upperLipPurse', 'lowerLipPurse', 'upperMouthCurve', 'lipFlatten'],
  },
  {
    id: 'upperTeeth',
    title: 'Upper Teeth',
    keys: ['teeth', 'upperTeeth', 'upperTeethCurve', 'upperTeethDepth', 'upperTeethPitch', 'upperTeethThickness', 'upperTeethWidth', 'upperTeethSize'],
  },
  {
    id: 'lowerTeeth',
    title: 'Lower Teeth',
    keys: ['lowerTeeth', 'lowerTeethCurve', 'lowerTeethDepth', 'lowerTeethPitch', 'lowerTeethThickness', 'lowerTeethWidth', 'lowerTeethSize'],
  },
  {
    id: 'tongue',
    title: 'Tongue',
    keys: ['tongueOut', 'tongueLift', 'tongueTip', 'tongueWidth', 'tongueRootWidth', 'tongueTipWidth', 'tongueSize'],
  },
];

export const StoryRightVisemeSection: React.FC<StoryRightVisemeSectionProps> = ({
  sceneState,
  visemeId,
  activeCharacter,
  timelinePhonemeRef = null,
  onUpdateVisemeOverride,
  onResetVisemeOverride,
  onChangeVisemeStrength,
  onSaveVisemeOverride,
  onUpdateTimelineChipPhoneme,
  onUpdateTimelineChipShape,
  onResetTimelineChipShape,
  onSplitTimelineChip,
  onDeleteTimelineChip,
  onUpdateSceneItem,
  previewTeethOpenCharId = null,
  onChangePreviewTeethOpenCharId,
  jawCalibrationPreview = null,
  onChangeJawCalibrationPreview,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [mouthFitOpen, setMouthFitOpen] = useState(true);
  const [stickyVisemeKeys, setStickyVisemeKeys] = useState<string[]>([]);
  const [frozenUsedVisemeKeys, setFrozenUsedVisemeKeys] = useState<string[] | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    jawMouth: false,
    lips: false,
    upperTeeth: false,
    lowerTeeth: false,
    tongue: false,
  });

  useEffect(() => {
    if (frozenUsedVisemeKeys === null) return;
    const unfreeze = () => setFrozenUsedVisemeKeys(null);
    window.addEventListener('pointerup', unfreeze);
    window.addEventListener('pointercancel', unfreeze);
    window.addEventListener('blur', unfreeze);
    return () => {
      window.removeEventListener('pointerup', unfreeze);
      window.removeEventListener('pointercancel', unfreeze);
      window.removeEventListener('blur', unfreeze);
    };
  }, [frozenUsedVisemeKeys]);

  const toggleTip = (id: string) => setOpenTip((cur) => (cur === id ? null : id));
  const renderTipBtn = (id: string, label: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleTip(id);
      }}
      title={`Show tip for ${label}`}
      className={`p-0.5 rounded-full transition-colors ${
        openTip === id
          ? 'text-[#F3C454] bg-[#F3C454]/15'
          : 'text-slate-500 dark:text-[#9CB0A3] hover:text-[#F3C454]'
      }`}
    >
      <Info size={12} />
    </button>
  );

  const targetChar = useMemo(() => {
    if (timelinePhonemeRef) {
      return sceneState.items.find((i) => i.id === timelinePhonemeRef.characterId) ?? activeCharacter;
    }
    return activeCharacter;
  }, [activeCharacter, sceneState.items, timelinePhonemeRef]);

  const timelineContext = useMemo(() => {
    if (!timelinePhonemeRef || !targetChar) return null;
    const clip = (targetChar.speechClips ?? []).find(
      (c) => c.id === timelinePhonemeRef.speechClipId
    );
    const word = clip?.words.find((w) => w.id === timelinePhonemeRef.wordId);
    const chip = word?.chips.find((c) => c.id === timelinePhonemeRef.chipId);
    if (!clip || !word || !chip) return null;
    return { clip, word, chip };
  }, [targetChar, timelinePhonemeRef]);

  const effectiveVisemeId = timelineContext?.chip.phoneme ?? visemeId;
  const visemeDef =
    STORY_VISEME_CHART.find((v) => v.id === effectiveVisemeId) ?? STORY_VISEME_CHART[0];

  useEffect(() => {
    setStickyVisemeKeys([]);
    setFrozenUsedVisemeKeys(null);
  }, [effectiveVisemeId, timelinePhonemeRef?.chipId, targetChar?.id]);

  const activeVisemeShape = useMemo<MouthShape>(() => {
    const charLib = buildCharacterPhonemeLibrary(targetChar, sceneState.customVisemeOverrides);
    const fromLib = charLib.find((p) => p.id === visemeDef.phonemeId)?.shape ?? getPhoneme(visemeDef.phonemeId).shape;
    const chipCustom = timelineContext?.chip.custom ?? {};
    return { ...NEUTRAL_MOUTH, ...fromLib, ...chipCustom };
  }, [visemeDef, targetChar, sceneState.customVisemeOverrides, timelineContext]);

  const handleSliderPatch = (patch: Partial<MouthShape>) => {
    const mergedPatch: Partial<MouthShape> = { ...patch };
    if ('openAh' in patch && !('close' in patch)) {
      const nextOpen = patch.openAh ?? 0;
      const curClose = activeVisemeShape.close ?? 0;
      if (curClose > 0.005) {
        if (nextOpen < -0.005) {
          mergedPatch.close = 0;
        } else if (nextOpen > 0.005) {
          mergedPatch.close = Math.round(Math.max(0, Math.min(curClose, 1 - nextOpen)) * 100) / 100;
        }
      }
    } else if ('close' in patch && (patch.close ?? 0) > 0.01 && !('openAh' in patch)) {
      if ((activeVisemeShape.openAh ?? 0) > 0.005) {
        mergedPatch.openAh = 0;
      }
    }
    const touchedKeys = Object.keys(mergedPatch).filter((k) => k in VISEME_SLIDERS_BY_KEY);
    if (touchedKeys.length > 0) {
      setStickyVisemeKeys((prev) => {
        const missing = touchedKeys.filter((k) => !prev.includes(k));
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }
    if (timelinePhonemeRef && timelineContext && onUpdateTimelineChipShape) {
      onUpdateTimelineChipShape(
        timelinePhonemeRef.characterId,
        timelinePhonemeRef.speechClipId,
        timelinePhonemeRef.wordId,
        timelinePhonemeRef.chipId,
        mergedPatch
      );
    } else {
      onUpdateVisemeOverride(visemeDef.id, mergedPatch);
    }
  };

  const isVisemeControlUsed = (key: keyof MouthShape): boolean => {
    const v = activeVisemeShape[key];
    return typeof v === 'number' && Math.abs(v) > 0.005;
  };

  const isPreviewPartLips = Boolean(targetChar && previewTeethOpenCharId === targetChar.id);

  useEffect(() => {
    return () => {
      onChangePreviewTeethOpenCharId?.(null);
    };
  }, [targetChar?.id, onChangePreviewTeethOpenCharId]);

  const jawCal = targetChar?.lipSyncProfile?.jawCalibration;
  const jawCalActive = hasJawCalibration(jawCal);
  const activeJawQuickStops = buildJawQuickStops(jawCal);

  const handleSaveJawCalibration = (nextCal: StoryJawCalibration | undefined) => {
    if (!targetChar || !onUpdateSceneItem) return;
    const baseFit: StoryLipSyncProfile = {
      ...DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
      ...(targetChar.lipSyncProfile ?? {}),
    };
    if (nextCal && hasJawCalibration(nextCal)) {
      onUpdateSceneItem(targetChar.id, {
        lipSyncProfile: { ...baseFit, jawCalibration: nextCal },
      });
    } else {
      const cleaned: StoryLipSyncProfile = { ...baseFit };
      delete cleaned.jawCalibration;
      onUpdateSceneItem(targetChar.id, { lipSyncProfile: cleaned });
    }
  };

  const usedVisemeSpecs = useMemo(() => {
    if (frozenUsedVisemeKeys !== null) {
      return frozenUsedVisemeKeys
        .map((k) => VISEME_SLIDERS_BY_KEY[k])
        .filter((s): s is VisemeSliderSpec => Boolean(s));
    }
    const out: VisemeSliderSpec[] = [];
    for (const grp of VISEME_GROUPS) {
      for (const k of grp.keys) {
        if (k === 'openAh' || isVisemeControlUsed(k) || stickyVisemeKeys.includes(k as string)) {
          const spec = VISEME_SLIDERS_BY_KEY[k as string];
          if (spec) out.push(spec);
        }
      }
    }
    return out;
  }, [activeVisemeShape, stickyVisemeKeys, frozenUsedVisemeKeys]);

  return (
    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sparkles size={13} className="text-[#F3C454] shrink-0" />
            <span className="truncate">{visemeDef.label}</span>
          </div>
          <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] truncate">
            {visemeDef.examples} · {targetChar?.name ?? 'Active Character'}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setStickyVisemeKeys([]);
              setFrozenUsedVisemeKeys(null);
              if (timelinePhonemeRef && timelineContext && onResetTimelineChipShape) {
                onResetTimelineChipShape(
                  timelinePhonemeRef.characterId,
                  timelinePhonemeRef.speechClipId,
                  timelinePhonemeRef.wordId,
                  timelinePhonemeRef.chipId
                );
              } else {
                onResetVisemeOverride(visemeDef.id);
              }
              setSavedNotice('Reset');
              setTimeout(() => setSavedNotice(null), 1300);
            }}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Reset phoneme mouth shape"
          >
            <RotateCcw size={10} />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveVisemeOverride(visemeDef.id, activeVisemeShape);
              setSavedNotice('Saved!');
              setTimeout(() => setSavedNotice(null), 1600);
            }}
            {...hoverBind('visemeSaveDefault')}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            title={`Set tweaked mouth shape as ${targetChar?.name ?? 'this character'}'s default pronunciation for ${visemeDef.label}`}
          >
            <Save size={10} />
            <span>
              {savedNotice ?? `Default for ${targetChar?.name?.split(' ')[0] ?? 'Char'}`}
            </span>
          </button>
        </div>
      </div>

      {/* Phase 2: Per-Character Mouth Fit & Lip-Sync Timing */}
      {targetChar && onUpdateSceneItem && (() => {
        const fit: StoryLipSyncProfile = {
          ...DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
          ...(targetChar.lipSyncProfile ?? {}),
        };
        const updateFit = (patch: Partial<StoryLipSyncProfile>) => {
          onUpdateSceneItem(targetChar.id, {
            lipSyncProfile: {
              ...DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
              ...(targetChar.lipSyncProfile ?? {}),
              ...patch,
            },
          });
        };
        return (
          <div
            className="rounded-lg bg-[#E6F0E4]/90 dark:bg-[#0B1710] border-2 border-[#2BB673]/65 overflow-hidden"
            {...hoverBind('mouthFitCard')}
          >
            <div className="px-2 py-1.5 flex items-center justify-between gap-1.5 bg-[#C8DEC4]/60 dark:bg-[#132219]">
              <button
                type="button"
                onClick={() => setMouthFitOpen((o) => !o)}
                className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#4ADE80] flex-1 text-left"
              >
                {mouthFitOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                <span className="truncate">
                  Mouth Fit · {targetChar.name.split(' ')[0]}
                </span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {renderTipBtn('mouthFit', 'Character Mouth Fit')}
                <button
                  type="button"
                  onClick={() => onUpdateSceneItem(targetChar.id, { lipSyncProfile: undefined })}
                  className="px-1.5 py-0.5 rounded bg-[#15251B] border border-[#365B43] text-[9px] font-bold text-[#9CB0A3] hover:text-white"
                  title="Reset mouth fit scales and timing back to defaults"
                >
                  Reset Fit
                </button>
              </div>
            </div>
            {openTip === 'mouthFit' && (
              <div className="px-2 py-1.5 bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border-b border-[#365B43]/60 text-[9.5px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
                Fit every sound to <strong>{targetChar.name}&apos;s unique mouth</strong> in
                seconds without editing each word. Dial in <strong>Jaw</strong>,{' '}
                <strong>Wide (EE)</strong>, and <strong>Round (OO/W)</strong> while scrubbing a
                vowel. Keep <strong>Lead/Lag</strong> near <strong>-40ms</strong> so lips open
                slightly before sound starts.
              </div>
            )}
            {mouthFitOpen && (
              <div className="p-2 space-y-2">
                <div {...hoverBind('mouthFitStrength')}>
                  <SliderNumericPair
                    label="Lip-Sync Strength"
                    value={fit.strength}
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    unit="x"
                    defaultValue={1}
                    onChange={(v) => updateFit({ strength: v })}
                  />
                </div>
                <div {...hoverBind('mouthFitJaw')}>
                  <SliderNumericPair
                    label="Jaw Open Scale"
                    value={fit.jawScale}
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    unit="x"
                    defaultValue={1}
                    onChange={(v) => updateFit({ jawScale: v })}
                  />
                </div>
                <div {...hoverBind('mouthFitWidth')}>
                  <SliderNumericPair
                    label="Wide (EE) Scale"
                    value={fit.widthScale}
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    unit="x"
                    defaultValue={1}
                    onChange={(v) => updateFit({ widthScale: v })}
                  />
                </div>
                <div {...hoverBind('mouthFitRound')}>
                  <SliderNumericPair
                    label="Round (OO / W) Scale"
                    value={fit.roundScale}
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    unit="x"
                    defaultValue={1}
                    onChange={(v) => updateFit({ roundScale: v })}
                  />
                </div>
                <div className="space-y-1 pt-1 border-t border-[#365B43]/50" {...hoverBind('mouthFitOffset')}>
                  <SliderNumericPair
                    label="Timing Lead / Lag"
                    value={fit.offsetMs}
                    min={-200}
                    max={200}
                    step={5}
                    unit="ms"
                    onChange={(v) => updateFit({ offsetMs: Math.round(v) })}
                  />
                  <div className="flex items-center gap-1">
                    {[-60, -40, 0, 40].map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => updateFit({ offsetMs: ms })}
                        className={`flex-1 py-0.5 rounded text-[9px] font-bold border ${
                          Math.round(fit.offsetMs) === ms
                            ? 'bg-[#2BB673] text-[#07140C] border-[#16A34A]'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        {ms > 0 ? `+${ms}` : ms}ms
                      </button>
                    ))}
                  </div>
                </div>
                <div {...hoverBind('mouthFitSmoothness')}>
                  <SliderNumericPair
                    label="Flow Smoothness"
                    value={fit.smoothness}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(v) => updateFit({ smoothness: v })}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Timeline Phoneme Instance Bar (when editing a phoneme selected from Timeline) */}
      {timelineContext && timelinePhonemeRef && (
        <div className="p-2 rounded-lg bg-[#2BB673]/15 border border-[#2BB673]/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="font-black text-emerald-900 dark:text-[#86EFAC] truncate">
              Timeline Word: “{timelineContext.word.text}”
            </span>
            <span className="text-[9px] font-mono text-slate-600 dark:text-[#9CB0A3] shrink-0">
              {timelineContext.clip.name}
            </span>
          </div>
          {onUpdateTimelineChipPhoneme && (
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-bold text-slate-700 dark:text-[#DCE8DC] shrink-0">
                Swap Phoneme
              </span>
              <select
                aria-label="Swap timeline phoneme"
                value={timelineContext.chip.phoneme}
                onChange={(e) =>
                  onUpdateTimelineChipPhoneme(
                    timelinePhonemeRef.characterId,
                    timelinePhonemeRef.speechClipId,
                    timelinePhonemeRef.wordId,
                    timelinePhonemeRef.chipId,
                    e.target.value
                  )
                }
                className="flex-1 min-w-0 px-2 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[10px] font-bold text-slate-900 dark:text-white"
              >
                {STORY_VISEME_CHART.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.examples})
                  </option>
                ))}
              </select>
            </div>
          )}
          {(onSplitTimelineChip || onDeleteTimelineChip) && (
            <div className="flex items-center gap-1.5 pt-0.5">
              {onSplitTimelineChip && (
                <button
                  type="button"
                  onClick={() =>
                    onSplitTimelineChip(
                      timelinePhonemeRef.characterId,
                      timelinePhonemeRef.speechClipId,
                      timelinePhonemeRef.wordId,
                      timelinePhonemeRef.chipId
                    )
                  }
                  title="Split this phoneme chip in half on the timeline"
                  className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Scissors size={10} className="text-[#F3C454]" />
                  <span>Split Chip</span>
                </button>
              )}
              {onDeleteTimelineChip && (
                <button
                  type="button"
                  disabled={timelineContext.word.chips.length <= 1}
                  onClick={() =>
                    onDeleteTimelineChip(
                      timelinePhonemeRef.characterId,
                      timelinePhonemeRef.speechClipId,
                      timelinePhonemeRef.wordId,
                      timelinePhonemeRef.chipId
                    )
                  }
                  title={
                    timelineContext.word.chips.length <= 1
                      ? 'Each word must keep at least one phoneme chip'
                      : 'Remove this phoneme chip and merge its time into its neighbor'
                  }
                  className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} text-rose-400`}
                >
                  <Trash2 size={10} />
                  <span>Remove</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* CONTROLS USED */}
      <div
        className="p-2 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#0B1710] border border-[#F3C454]/70 space-y-2"
        onPointerDownCapture={() => {
          const visibleKeys = usedVisemeSpecs.map((s) => s.key as string);
          if (visibleKeys.length > 0) {
            setStickyVisemeKeys((prev) => {
              const missing = visibleKeys.filter((k) => !prev.includes(k));
              return missing.length > 0 ? [...prev, ...missing] : prev;
            });
          }
        }}
        {...hoverBind('visemeControlsUsed')}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-[#F3C454]">
              Controls Used ({usedVisemeSpecs.length})
            </span>
            {renderTipBtn('controlsUsed', 'Controls Used')}
          </div>
          <span className="text-[9px] text-slate-500 dark:text-[#9CB0A3]">
            Active channels
          </span>
        </div>
        {openTip === 'controlsUsed' && (
          <div className="p-1.5 rounded bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border border-[#365B43]/60 text-[9.5px] leading-snug text-slate-700 dark:text-[#C4D6CA]">
            Only active lip/jaw/teeth channels appear here so edits stay clean. Expand any group
            below to sculpt extra channels, then click <strong>Default for Char</strong> to reuse
            it across every line.
          </div>
        )}

        {usedVisemeSpecs.length > 0 ? (
          <div className="space-y-2">
            {usedVisemeSpecs.map((s) => {
              const rawVal = activeVisemeShape[s.key];
              const numVal = typeof rawVal === 'number' ? rawVal : 0;
              return (
                <div
                  key={s.key}
                  className="p-1.5 rounded-md bg-[#F3C454]/10 border border-[#F3C454]/35"
                >
                  <SliderNumericPair
                    label={s.label}
                    value={numVal}
                    min={s.min}
                    max={s.key === 'openAh' && jawCalActive ? 1 : s.max}
                    step={s.step}
                    calibratedSafeTrack={s.key === 'openAh' && jawCalActive}
                    quickStops={s.key === 'openAh' ? activeJawQuickStops : undefined}
                    onQuickStop={
                      s.key === 'openAh'
                        ? (val) =>
                            handleSliderPatch(
                              (activeVisemeShape.close ?? 0) > 0.005
                                ? { openAh: val, close: 0 }
                                : { openAh: val }
                            )
                        : undefined
                    }
                    onChange={(val) =>
                      handleSliderPatch({ [s.key]: val } as Partial<MouthShape>)
                    }
                  />
                  {s.key === 'openAh' && targetChar && onUpdateSceneItem && (
                    <StoryJawCalibrationBar
                      characterId={targetChar.id}
                      characterName={targetChar.name}
                      currentNormalizedJaw={numVal}
                      jawCalibration={jawCal}
                      jawCalibrationPreview={jawCalibrationPreview}
                      onChangeJawCalibrationPreview={onChangeJawCalibrationPreview}
                      onSaveJawCalibration={handleSaveJawCalibration}
                      partLipsActive={isPreviewPartLips}
                      onTogglePartLips={
                        onChangePreviewTeethOpenCharId
                          ? () =>
                              onChangePreviewTeethOpenCharId(
                                isPreviewPartLips ? null : targetChar.id
                              )
                          : undefined
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-[10px] text-slate-500 dark:text-[#9CB0A3]">
            Rest / Neutral mouth shape. Expand any section below to add lip, teeth, or tongue tweaks.
          </div>
        )}
      </div>

      {/* ALL VISEME CONTROLS (Collapsible sections — keep all sliders mounted so dragging never vanishes or jumps) */}
      <div
        className="space-y-1.5"
        onPointerDownCapture={() => {
          setFrozenUsedVisemeKeys((prev) => prev ?? usedVisemeSpecs.map((s) => s.key as string));
        }}
      >
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
          All Viseme Controls (Expand to Add)
        </div>
        {VISEME_GROUPS.map((grp) => {
          const groupSpecs = grp.keys
            .map((k) => VISEME_SLIDERS_BY_KEY[k as string])
            .filter((s): s is VisemeSliderSpec => Boolean(s));
          const usedCount = grp.keys.filter((k) => isVisemeControlUsed(k)).length;
          const isOpen = Boolean(openGroups[grp.id]);

          return (
            <div
              key={grp.id}
              className="rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/80 overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))
                }
                className="w-full flex items-center justify-between px-2 py-1.5 bg-[#D1E2CE]/60 dark:bg-[#132219] text-left text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC]"
              >
                <span className="flex items-center gap-1.5">
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>{grp.title}</span>
                </span>
                <span className="text-[9px] font-bold">
                  {usedCount > 0 && (
                    <span className="text-[#D99B26] dark:text-[#F3C454] mr-1.5">
                      {usedCount} used
                    </span>
                  )}
                  <span className="text-slate-500 dark:text-[#9CB0A3]">
                    {groupSpecs.length} total
                  </span>
                </span>
              </button>

              {isOpen && (
                <div className="p-2 space-y-2">
                  {groupSpecs.map((s) => {
                    const rawVal = activeVisemeShape[s.key];
                    const numVal = typeof rawVal === 'number' ? rawVal : 0;
                    const active = isVisemeControlUsed(s.key);
                    return (
                      <div
                        key={s.key}
                        className={
                          active
                            ? 'p-1.5 rounded-md bg-[#F3C454]/10 border border-[#F3C454]/35'
                            : undefined
                        }
                      >
                        <SliderNumericPair
                          label={s.label}
                          value={numVal}
                          min={s.min}
                          max={s.key === 'openAh' && jawCalActive ? 1 : s.max}
                          step={s.step}
                          calibratedSafeTrack={s.key === 'openAh' && jawCalActive}
                          quickStops={s.key === 'openAh' ? activeJawQuickStops : undefined}
                          onQuickStop={
                            s.key === 'openAh'
                              ? (val) =>
                                  handleSliderPatch(
                                    (activeVisemeShape.close ?? 0) > 0.005
                                      ? { openAh: val, close: 0 }
                                      : { openAh: val }
                                  )
                              : undefined
                          }
                          onChange={(val) =>
                            handleSliderPatch({
                              [s.key]: val,
                            } as Partial<MouthShape>)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-1 border-t border-[#365B43]/60">
        <SliderNumericPair
          label="Overall Intensity / Strength"
          value={sceneState.visemeStrength ?? 1.0}
          min={0.15}
          max={1.5}
          step={0.05}
          unit="x"
          defaultValue={1}
          onChange={onChangeVisemeStrength}
        />
      </div>

      {/* Yellow Lip Pin Controllers button for Visemes */}
      <div {...hoverBind('visemePinControllers')}>
        <StoryFacePinControllers
          scope="lips"
          pinOffsets={activeVisemeShape.pinOffsets}
          buttonLabel="Lip Pin Controllers"
          onChangePinOffsets={(pinOffsets) => handleSliderPatch({ pinOffsets })}
        />
      </div>
    </div>
  );
};

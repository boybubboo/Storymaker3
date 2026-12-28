import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  ArrowUpDown,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Footprints,
  Hand,
  Info,
  MapPin,
  Navigation,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  StoryPinAnchorPart,
  StoryPinAutoSeatedPreset,
  StoryPinEndAction,
  StoryPinLocomotionStyle,
  StoryPinObstacleActionMode,
  StoryPinPathPlan,
  StoryPinTurnStyle,
  StoryPropPickupHeight,
  StorySceneItem,
  StorySceneState,
  StorySeatSpotPreset,
  StoryVerticalConnector,
  StoryVerticalConnectorKind,
  StoryWalkGaitSettings,
} from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  computePinPathPlanPreview,
  DEFAULT_CHARACTER_PIN_METRICS,
  normalizeSignedDeg,
  PIN_LOCOMOTION_OPTIONS,
  type CharacterPinMetrics,
  type TargetPropBounds,
} from '../storyPinPathPlanner';
import {
  formatPickupHeightLabel,
  resolveEffectivePropSetup,
  resolveSeatSpotLocalX,
} from '../storyPropDefaults';
import {
  getObjectCapabilityDef,
  getObjectCapabilityLiveState,
  OBSTACLE_MODE_SHORT_LABELS,
  resolveObstacleCrossingMode,
} from '../storyObjectCapabilities';
import {
  capabilityToVerticalConnectorKind,
  VERTICAL_CONNECTOR_DEFS,
} from '../storyVerticalConnector';
import {
  DEFAULT_STORY_WALK_GAIT,
  getWalkGaitPresetById,
  normalizeWalkGait,
} from '../storyWalkGait';
import { evaluateLayeredItemTransform } from '../storyLayerCurveHelpers';
import { clampNum } from '../storyHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  loadStoryActionPresetOverrides,
  STORY_ACTION_DEFAULTS_EVENT,
  type StoryActionDesignerId,
  type StoryActionDesignerParams,
} from '../storyActionDesigner';
import type { StageSenseScannedTarget } from '../storyStageSense';
import { findStageSenseObstaclesAlongPath } from '../storyStageSenseBridge';

export interface StoryLeftPinPathTabProps {
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  pinPlan: StoryPinPathPlan | null;
  pinClickMode: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd';
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onInitOrUpdatePlan: (charId: string, patch?: Partial<StoryPinPathPlan>) => void;
  onDeletePlan: (charId: string) => void;
  onSetPinClickMode: (mode: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd') => void;
  onSnapRedToPropTop: (charId: string, propId: string) => void;
  onMatchRedFrontToCamera: (charId: string) => void;
  onProcessPinPath: (charId: string) => void;
  onPreviewSeatContact: (charId: string) => void;
  measureCharacterPinMetrics?: (charId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
  getSurfaceHeightBelow?: (x: number, z: number, startY?: number, excludeId?: string) => number;
  onOpenWalkDesigner?: (charId: string) => void;
  onOpenActionDesigner?: (
    charId: string,
    opts: { actionId?: StoryActionDesignerId; targetPropId?: string | null }
  ) => void;
  stageSenseTargets?: StageSenseScannedTarget[];
}

export const StoryLeftPinPathTab: React.FC<StoryLeftPinPathTabProps> = ({
  sceneState,
  activeCharacter,
  pinPlan,
  pinClickMode,
  selectedPinTarget = 'none',
  onSelectPinTarget,
  onInitOrUpdatePlan,
  onDeletePlan,
  onSetPinClickMode,
  onSnapRedToPropTop,
  onMatchRedFrontToCamera,
  onProcessPinPath,
  onPreviewSeatContact,
  measureCharacterPinMetrics,
  measureItemBounds,
  getSurfaceHeightBelow,
  onOpenWalkDesigner,
  onOpenActionDesigner,
  stageSenseTargets = [],
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [openCustomGait, setOpenCustomGait] = useState(false);
  const [openGlobalObstacleDefault, setOpenGlobalObstacleDefault] = useState(false);
  const [openVerticalConnector, setOpenVerticalConnector] = useState(false);
  const toggleTip = (id: string) => setOpenTip((cur) => (cur === id ? null : id));

  const renderTipBtn = (id: string, label: string) => (
    <button
      type="button"
      onClick={() => toggleTip(id)}
      title={`Show tip for ${label}`}
      className={`p-0.5 rounded-full transition-colors ${
        openTip === id
          ? 'text-[#856A28] dark:text-[#DEC37E] bg-[#DEC37E]/15'
          : 'text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]'
      }`}
    >
      <Info size={12} />
    </button>
  );

  const propsInScene = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'object' && i.visible),
    [sceneState.items]
  );

  const stepOverObstacles = useMemo(() => {
    if (!pinPlan?.stepOverItemIds?.length || !measureItemBounds) return [];
    const out: TargetPropBounds[] = [];
    for (const obsId of pinPlan.stepOverItemIds) {
      const b = measureItemBounds(obsId);
      if (b) out.push(b);
    }
    return out;
  }, [pinPlan?.stepOverItemIds, measureItemBounds]);

  const stageSensePathObstacles = useMemo(() => {
    if (!activeCharacter || !pinPlan || stageSenseTargets.length === 0) return [];
    const startTr = evaluateLayeredItemTransform(
      activeCharacter,
      clampNum(pinPlan.startTimeNorm, 0, 0.85),
      sceneState.duration
    );
    const excludeSceneItemIds = new Set<string>(pinPlan.stepOverItemIds ?? []);
    if (pinPlan.redTargetItemId) excludeSceneItemIds.add(pinPlan.redTargetItemId);
    return findStageSenseObstaclesAlongPath({
      startXZ: [startTr.position[0], startTr.position[2]],
      endXZ: [pinPlan.redTargetPos[0], pinPlan.redTargetPos[2]],
      waypointsXZ: pinPlan.waypoints ?? [],
      stageSenseTargets,
      excludeSceneItemIds,
    });
  }, [activeCharacter, pinPlan, sceneState.duration, stageSenseTargets]);

  const combinedStepOverObstacles = useMemo(
    () => [
      ...stepOverObstacles,
      ...stageSensePathObstacles.map((o) => o.bounds),
    ],
    [stepOverObstacles, stageSensePathObstacles]
  );

  const obstacleCapabilities = useMemo(() => {
    const map: Record<
      string,
      { capability?: import('../../../types/maker').StoryObjectInteractionCapability; capabilityActive?: boolean }
    > = {};
    for (const prop of propsInScene) {
      const setup = resolveEffectivePropSetup(prop);
      if (setup?.capability) {
        map[prop.id] = {
          capability: setup.capability,
          capabilityActive: setup.capabilityActive,
        };
      }
    }
    return map;
  }, [propsInScene]);

  const [savedActionDefaults, setSavedActionDefaults] = useState<
    Partial<Record<StoryActionDesignerId, StoryActionDesignerParams>>
  >(() => loadStoryActionPresetOverrides());

  useEffect(() => {
    const syncDefaults = () => setSavedActionDefaults(loadStoryActionPresetOverrides());
    window.addEventListener(STORY_ACTION_DEFAULTS_EVENT, syncDefaults);
    window.addEventListener('storage', syncDefaults);
    return () => {
      window.removeEventListener(STORY_ACTION_DEFAULTS_EVENT, syncDefaults);
      window.removeEventListener('storage', syncDefaults);
    };
  }, []);

  const previewSummary = useMemo(() => {
    if (!activeCharacter || !pinPlan) return null;
    const metrics = measureCharacterPinMetrics
      ? measureCharacterPinMetrics(activeCharacter.id)
      : DEFAULT_CHARACTER_PIN_METRICS;
    const targetBounds =
      pinPlan.redTargetItemId && measureItemBounds
        ? measureItemBounds(pinPlan.redTargetItemId)
        : null;
    const startTr = evaluateLayeredItemTransform(
      activeCharacter,
      clampNum(pinPlan.startTimeNorm, 0, 0.85),
      sceneState.duration
    );
    return computePinPathPlanPreview({
      plan: pinPlan,
      startPos: startTr.position,
      startYawDeg: startTr.rotationDeg[1],
      sceneDurationSec: sceneState.duration,
      metrics,
      targetBounds,
      stepOverObstacles: combinedStepOverObstacles,
      obstacleCapabilities,
      actionDesignerOverrides: savedActionDefaults,
      sampleGroundY: getSurfaceHeightBelow
        ? (x, z) => getSurfaceHeightBelow(x, z, 20, activeCharacter.id)
        : undefined,
    });
  }, [
    activeCharacter,
    pinPlan,
    sceneState.duration,
    measureCharacterPinMetrics,
    measureItemBounds,
    combinedStepOverObstacles,
    obstacleCapabilities,
    savedActionDefaults,
    getSurfaceHeightBelow,
  ]);

  if (!activeCharacter) {
    return (
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-600 dark:text-[#9AA39C]">
        Select a character in the scene to start Contact Pinning &amp; Path Blocking.
      </div>
    );
  }

  if (!pinPlan) {
    return (
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#2D4F3E] dark:text-[#DEC37E]">
          <Route size={13} />
          <span>Action Chain &amp; Contact Pinning</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
          Pin a <strong>Green Cross (F/B/L/R)</strong> onto any character&apos;s butt, pelvis, or
          feet (ground center), drop a <strong>Red Cross</strong> at a destination or prop, tweak
          either pin with the <strong>Move / Rotate gizmos</strong>, drag the yellow path joints, and
          bake the walk &amp; settle motion automatically.
        </p>
        <p className="text-[10px] text-slate-600 dark:text-[#9AA39C]">
          Markers and path guides stay visible in the editor viewport and are hidden automatically
          during final playback &amp; render.
        </p>
        <button
          type="button"
          onClick={() => onInitOrUpdatePlan(activeCharacter.id)}
          {...hoverBind('pinEnable')}
          className={`w-full py-2 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
        >
          <MapPin size={13} />
          <span>Enable Green &amp; Red Pins for {activeCharacter.name}</span>
        </button>
      </div>
    );
  }

  const update = (patch: Partial<StoryPinPathPlan>) =>
    onInitOrUpdatePlan(activeCharacter.id, patch);

  const inputMode = pinPlan.inputMode ?? 'pinPath';
  const isQuickMove = inputMode === 'quickMove';
  const quickDistM = pinPlan.quickMoveDistanceMeters ?? 2.2;
  const quickEndTurnDeg = pinPlan.quickMoveEndTurnDeg ?? 0;
  const turnStepHeight = pinPlan.turnStepHeight ?? 1.0;
  const turnStepAutoScale = pinPlan.turnStepAutoScale ?? true;

  return (
    <div className="space-y-2.5">
      {/* Header, Mode Toggle & Viewport Pin Visibility */}
      <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-[#2D4F3E] dark:text-[#DEC37E] flex items-center gap-1">
              <Route size={12} />
              <span className="truncate">Action Chain &amp; Walk Designer</span>
            </div>
            <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
              Hidden in Play Show / Render
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => update({ showInViewport: !pinPlan.showInViewport })}
              title={pinPlan.showInViewport ? 'Hide pins in viewport' : 'Show pins in viewport'}
              className={`p-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
                pinPlan.showInViewport ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {pinPlan.showInViewport ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
            <button
              type="button"
              onClick={() => onDeletePlan(activeCharacter.id)}
              title="Clear pin & path plan"
              className={`p-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER} hover:text-[#D9888D]`}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              onSetPinClickMode('none');
              update({ inputMode: 'pinPath' });
            }}
            className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
              !isQuickMove ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
            }`}
          >
            <Route size={11} />
            <span>Pin &amp; Draw Path</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSetPinClickMode('none');
              onSelectPinTarget?.('none');
              update({ inputMode: 'quickMove' });
            }}
            className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
              isQuickMove ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
            }`}
          >
            <Navigation size={11} />
            <span>Quick Move (No Path)</span>
          </button>
        </div>
      </div>

      {isQuickMove ? (
        /* QUICK MOVE & TURN MODE (NO PATH DRAWING REQUIRED) */
        <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#5A8770]/60 space-y-2.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
                1. Quick Walk &amp; Turn
              </span>
              {renderTipBtn('quickMove', 'Quick Walk & Turn')}
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#5A8770]/20 text-[#2D4F3E] dark:text-[#8BB59D] border border-[#5A8770]/40">
              No Path Needed
            </span>
          </div>
          {openTip === 'quickMove' && (
            <div className="p-2 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#5A8770]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
              Walk straight forward or backward from the character&apos;s current spot, optionally
              step over a prop below, and finish with a smooth connected turn—no Red pin or spline
              drawing required. Set Distance to <strong>0m</strong> for an in-place turn.
            </div>
          )}

          {/* Distance Slider & Step Presets */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-700 dark:text-[#DCE2DC]">Walk Distance</span>
              <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                {quickDistM.toFixed(1)}m (~{Math.round(quickDistM / 0.55)} steps)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.1}
              value={quickDistM}
              onChange={(e) => update({ quickMoveDistanceMeters: Number(e.target.value) })}
              className="w-full accent-[#5A8770] cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1">
              {[
                { label: '0m Turn', meters: 0 },
                { label: '3 Steps', meters: 1.65 },
                { label: '6 Steps', meters: 3.3 },
                { label: '10 Steps', meters: 5.5 },
              ].map((preset) => {
                const active = Math.abs(quickDistM - preset.meters) < 0.08;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => update({ quickMoveDistanceMeters: preset.meters })}
                    className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* End Turn Controls */}
          <div className="space-y-1.5 pt-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-700 dark:text-[#DCE2DC] inline-flex items-center gap-1">
                <RotateCw size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                <span>End Turn Angle</span>
              </span>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {quickEndTurnDeg > 0 ? `+${Math.round(quickEndTurnDeg)}` : Math.round(quickEndTurnDeg)}°
              </span>
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {[
                { label: '-90', deg: -90 },
                { label: '0°', deg: 0 },
                { label: '+45', deg: 45 },
                { label: '+90', deg: 90 },
                { label: '180', deg: 180 },
                { label: '270', deg: 270 },
                { label: '360', deg: 360 },
              ].map((ang) => {
                const active = Math.round(quickEndTurnDeg) === ang.deg;
                return (
                  <button
                    key={ang.label}
                    type="button"
                    onClick={() => update({ quickMoveEndTurnDeg: ang.deg })}
                    className={`py-1 px-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {ang.label}
                  </button>
                );
              })}
            </div>
            <input
              type="range"
              min={-360}
              max={360}
              step={15}
              value={quickEndTurnDeg}
              onChange={(e) => update({ quickMoveEndTurnDeg: Number(e.target.value) })}
              className="w-full accent-[#DEC37E] cursor-pointer"
            />
          </div>

          {/* Turn Step Height & Speed Auto-Scale */}
          <div className="space-y-1.5 pt-1 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9AA39C]">Turn Step Lift</span>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {turnStepHeight.toFixed(2)}x
                {previewSummary && Math.abs(quickEndTurnDeg) >= 10
                  ? ` (eff ${previewSummary.turnStepHeight.toFixed(2)}x)`
                  : ''}
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.6}
              step={0.05}
              value={turnStepHeight}
              onChange={(e) => update({ turnStepHeight: Number(e.target.value) })}
              className="w-full accent-[#DEC37E] cursor-pointer"
            />
            <label className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer">
              <span className="text-slate-600 dark:text-[#9AA39C]">
                Auto-Scale Lift with Turn Speed
              </span>
              <input
                type="checkbox"
                checked={turnStepAutoScale}
                onChange={(e) => update({ turnStepAutoScale: e.target.checked })}
                className="accent-[#DEC37E]"
              />
            </label>
          </div>
        </div>
      ) : (
        <>

      {/* 1. GREEN CHARACTER ANCHOR CROSS */}
      <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#5A8770]/60 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
              1. Green Character Mark (Source)
            </span>
            {renderTipBtn('green', 'Green Character Mark')}
          </div>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#5A8770]/20 text-[#2D4F3E] dark:text-[#8BB59D] border border-[#5A8770]/40">
            F/B/L/R
          </span>
        </div>
        {openTip === 'green' && (
          <div className="p-2 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#5A8770]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
            Pick which part locks onto the Red Mark: <strong>Butt / Seat</strong> for logs &amp;
            chairs, <strong>Pelvis</strong> for perched poses, or <strong>Feet</strong> to stop
            standing. The cross letters show facing direction (F = Front).
          </div>
        )}

        <div className="grid grid-cols-3 gap-1" {...hoverBind('pinGreenMark')}>
          {(
            [
              { id: 'butt', label: 'Butt / Seat' },
              { id: 'hips', label: 'Pelvis' },
              { id: 'feet', label: 'Feet' },
            ] as { id: StoryPinAnchorPart; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                update({
                  anchorPart: opt.id,
                  endAction: opt.id === 'feet' ? 'stand' : 'sit',
                  ...(opt.id === 'feet' ? { greenLocalOffset: [0, 0, 0] } : {}),
                })
              }
              className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                pinPlan.anchorPart === opt.id ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="space-y-1" {...hoverBind('pinSeatHeight')}>
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-slate-700 dark:text-[#DCE2DC]">Seat / Contact Height Tune</span>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
              {pinPlan.seatHeightFineTune >= 0 ? '+' : ''}
              {pinPlan.seatHeightFineTune.toFixed(2)}m
            </span>
          </div>
          <input
            type="range"
            min={-0.25}
            max={0.25}
            step={0.01}
            value={pinPlan.seatHeightFineTune}
            onChange={(e) => update({ seatHeightFineTune: Number(e.target.value) })}
            className="w-full accent-[#5A8770] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-1 text-[10px] font-bold" {...hoverBind('pinGreenSpin')}>
          <span className="text-slate-600 dark:text-[#9AA39C]">Green Cross Spin</span>
          <div className="flex items-center gap-1">
            {[0, 90, 180, -90].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => update({ greenYawOffsetDeg: deg })}
                className={`px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                  Math.round(pinPlan.greenYawOffsetDeg) === deg
                    ? EMBOSSED_TAB_GREEN
                    : EMBOSSED_TAB_DARKER
                }`}
              >
                {deg}°
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() =>
              update({
                anchorPart: 'feet',
                endAction: 'stand',
                greenLocalOffset: [0, 0, 0],
              })
            }
            {...hoverBind('pinSnapFeet')}
            className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Snap Green Pin centered under the character's feet on the ground"
          >
            Snap Under Feet
          </button>
          {onSelectPinTarget && (
            <button
              type="button"
              onClick={() =>
                onSelectPinTarget(selectedPinTarget === 'green' ? 'none' : 'green')
              }
              {...hoverBind('pinGreenGizmo')}
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                selectedPinTarget === 'green' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
              title="Attach 3D Move / Rotate Gizmo to Green Pin"
            >
              {selectedPinTarget === 'green' ? 'Gizmo Active (Green)' : 'Tweak Pin (Gizmo)'}
            </button>
          )}
        </div>
      </div>

      {/* 2. RED DESTINATION TARGET CROSS */}
      <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#B4535A]/60 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#9A3C42] dark:text-[#D9888D]">
              2. Red Destination Mark
            </span>
            {renderTipBtn('red', 'Red Destination Mark')}
          </div>
          <span className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C]">
            Click or Drag in 3D
          </span>
        </div>
        {openTip === 'red' && (
          <div className="p-2 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#B4535A]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
            Switch to <strong>Top View (T)</strong> for quick spot placement, or pick a prop below
            to snap onto its exact top surface. Aim the Red <strong>&quot;F&quot;</strong> arrow
            where you want the character looking when they finish.
          </div>
        )}

        <div className="grid grid-cols-1 gap-1">
          <button
            type="button"
            onClick={() =>
              onSetPinClickMode(pinClickMode === 'placeRed' ? 'none' : 'placeRed')
            }
            {...hoverBind('pinRedMark')}
            className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              pinClickMode === 'placeRed' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            <Crosshair size={13} />
            <span>
              {pinClickMode === 'placeRed'
                ? 'Click Ground or Prop in 3D Viewport...'
                : 'Click 3D Surface / Prop to Pin Red Mark'}
            </span>
          </button>
          {onSelectPinTarget && (
            <button
              type="button"
              onClick={() =>
                onSelectPinTarget(selectedPinTarget === 'red' ? 'none' : 'red')
              }
              {...hoverBind('pinRedGizmo')}
              className={`w-full py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                selectedPinTarget === 'red' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
              title="Attach 3D Move / Rotate Gizmo to Red Pin"
            >
              {selectedPinTarget === 'red' ? 'Gizmo Active (Red)' : 'Tweak Red Pin (Move / Rotate Gizmo)'}
            </button>
          )}
        </div>

        {propsInScene.length > 0 && (
          <label className="block space-y-1 text-[10px] font-bold" {...hoverBind('pinSnapPropTop')}>
            <span className="text-slate-600 dark:text-[#9AA39C]">Or Snap Red Pin to Prop Top</span>
            <select
              value={pinPlan.redTargetItemId ?? ''}
              onChange={(e) => {
                if (e.target.value) {
                  onSnapRedToPropTop(activeCharacter.id, e.target.value);
                }
              }}
              className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
            >
              <option value="">Custom 3D Surface Point</option>
              {propsInScene.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Directional F/B/L/R Orientation Controls */}
        <div className="space-y-1.5 pt-1 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
            <span className="text-slate-700 dark:text-[#DCE2DC]">
              Match Red &quot;F&quot; Facing
            </span>
            <span className="font-mono text-[#9A3C42] dark:text-[#D9888D]">
              {Math.round(pinPlan.redTargetYawDeg)}°
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onMatchRedFrontToCamera(activeCharacter.id)}
              {...hoverBind('pinFaceCamera')}
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
              title="Rotate Red Cross so F points straight toward the active camera"
            >
              <Camera size={11} />
              <span>Face Camera</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const startTr = evaluateLayeredItemTransform(
                  activeCharacter,
                  clampNum(pinPlan.startTimeNorm, 0, 0.85),
                  sceneState.duration
                );
                const yaw =
                  (Math.atan2(
                    startTr.position[0] - pinPlan.redTargetPos[0],
                    startTr.position[2] - pinPlan.redTargetPos[2]
                  ) *
                    180) /
                  Math.PI;
                update({ redTargetYawDeg: Math.round(normalizeSignedDeg(yaw)) });
              }}
              {...hoverBind('pinFaceStart')}
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={11} />
              <span>Face Start</span>
            </button>
          </div>

          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={Math.round(normalizeSignedDeg(pinPlan.redTargetYawDeg))}
            onChange={(e) => update({ redTargetYawDeg: Number(e.target.value) })}
            className="w-full accent-[#B4535A] cursor-pointer"
          />

          <div className="grid grid-cols-3 gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <label
                key={axis}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]"
              >
                <span className="text-[10px] font-black text-[#9A3C42] dark:text-[#D9888D]">{axis}</span>
                <input
                  type="number"
                  step={0.05}
                  value={Number(pinPlan.redTargetPos[i].toFixed(2))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    const next: [number, number, number] = [...pinPlan.redTargetPos];
                    next[i] = i === 1 ? Math.max(0, v) : v;
                    update({ redTargetPos: next });
                  }}
                  className="w-full min-w-0 bg-transparent text-[10px] font-mono text-right focus:outline-none"
                />
              </label>
            ))}
          </div>
          {/* One-tap contextual prompt when the Red target prop has a live Action Capability */}
          {(() => {
            if (!pinPlan.redTargetItemId) return null;
            const redProp = propsInScene.find((p) => p.id === pinPlan.redTargetItemId);
            const redSetup = resolveEffectivePropSetup(redProp);
            if (!redProp || !redSetup?.capability || redSetup.capabilityActive === false) return null;
            const capDef = getObjectCapabilityDef(redSetup.capability);
            if (!capDef) return null;

            const climbKind = capabilityToVerticalConnectorKind(redSetup.capability);
            const suggestedEndAction: StoryPinEndAction | null =
              redSetup.capability === 'pickup'
                ? 'pickUp'
                : redSetup.capability === 'throwable'
                ? 'throw'
                : redSetup.capability === 'sit'
                ? 'sit'
                : null;

            const showEndActionPrompt =
              suggestedEndAction !== null && pinPlan.endAction !== suggestedEndAction;
            const showClimbPrompt =
              climbKind !== null &&
              (!pinPlan.verticalConnector?.enabled || pinPlan.verticalConnector.kind !== climbKind);

            if (!showEndActionPrompt && !showClimbPrompt) return null;

            return (
              <div className="mt-1 p-2 rounded-lg bg-[#5A8770]/15 border border-[#5A8770]/55 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-800 dark:text-[#DCE2DC] leading-snug min-w-0">
                  <strong className="text-[#2D4F3E] dark:text-[#8BB59D]">{redProp.name}</strong> is marked{' '}
                  <strong className="text-[#856A28] dark:text-[#DEC37E]">{capDef.shortLabel}</strong>
                </span>
                {showEndActionPrompt && suggestedEndAction && (
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        endAction: suggestedEndAction,
                        ...(suggestedEndAction === 'pickUp' || suggestedEndAction === 'throw'
                          ? {
                              anchorPart: 'feet',
                              ...(redSetup.pickupHeight ? { pickupHeight: redSetup.pickupHeight } : {}),
                              ...(suggestedEndAction === 'throw' && redSetup.throwDistance
                                ? { throwDistance: redSetup.throwDistance }
                                : {}),
                            }
                          : {}),
                      })
                    }
                    className={`px-2 py-1 rounded-lg font-black text-[10px] whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                  >
                    {suggestedEndAction === 'pickUp'
                      ? 'Set Pick Up'
                      : suggestedEndAction === 'throw'
                      ? 'Set Pick Up → Throw'
                      : 'Switch to Sit'}
                  </button>
                )}
                {!showEndActionPrompt && showClimbPrompt && climbKind && (
                  <button
                    type="button"
                    onClick={() => {
                      const vDef = VERTICAL_CONNECTOR_DEFS[climbKind];
                      const sp: [number, number, number] = [...pinPlan.redTargetPos];
                      const ep: [number, number, number] = [
                        sp[0],
                        Number((sp[1] + 2.2).toFixed(2)),
                        sp[2],
                      ];
                      update({
                        endAction: 'stand',
                        anchorPart: 'feet',
                        verticalConnector: {
                          enabled: true,
                          kind: climbKind,
                          startPoint: sp,
                          endPoint: ep,
                          mantleOntoTop: vDef.defaultMantle,
                          pauseBeforeClimbSec: 0.15,
                          speedMultiplier: 1.0,
                        },
                      });
                      setOpenVerticalConnector(true);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#8E7EB5] text-[#111018] font-black text-[10px] whitespace-nowrap shrink-0 hover:brightness-105"
                  >
                    Add {VERTICAL_CONNECTOR_DEFS[climbKind].shortLabel} Climb
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      </div>
        </>
      )}

      {/* 3. GROUND PATH & LOCOMOTION STYLE */}
      <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="text-[10px] font-black uppercase tracking-wider text-[#2D4F3E] dark:text-[#DEC37E] flex items-center gap-1">
            <Footprints size={12} />
            <span>{isQuickMove ? '2. Walk Style & Obstacles' : '3. Walk Path & Motion Style'}</span>
          </div>
          {renderTipBtn('path', 'Walk Path & Motion Style')}
        </div>
        {openTip === 'path' && (
          <div className="p-2 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
            Choose a <strong>Run</strong> or <strong>Walk</strong> style, then click{' '}
            <strong>+ Bend Path</strong> or drag yellow joints in 3D to steer around props.
            For <strong>Walk &amp; Sit</strong>, turn on <strong>Smooth Slowdown</strong> for a
            natural stop before pivoting onto the seat.
          </div>
        )}

        {!isQuickMove && (
          <div className="space-y-1" {...hoverBind('pinWalkAndSit')}>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
              <span>At Destination</span>
              {pinPlan.endAction === 'throw' && (
                <span className="text-[#C9945A] font-extrabold">Pick Up → Throw</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'stand', label: 'Stand', icon: Footprints },
                  { id: 'sit', label: 'Sit', icon: Armchair },
                  { id: 'pickUp', label: 'Pick Up', icon: Hand },
                ] as { id: 'stand' | 'sit' | 'pickUp'; label: string; icon: typeof Armchair }[]
              ).map((act) => {
                const Icon = act.icon;
                const isActive =
                  act.id === 'pickUp'
                    ? pinPlan.endAction === 'pickUp' || pinPlan.endAction === 'throw'
                    : pinPlan.endAction === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      const targetProp = pinPlan.redTargetItemId
                        ? propsInScene.find((p) => p.id === pinPlan.redTargetItemId) ?? null
                        : null;
                      const propSetup = resolveEffectivePropSetup(targetProp);
                      if (act.id === 'stand') {
                        const gy = getSurfaceHeightBelow
                          ? getSurfaceHeightBelow(
                              pinPlan.redTargetPos[0],
                              pinPlan.redTargetPos[2],
                              20,
                              activeCharacter.id
                            )
                          : 0;
                        update({
                          endAction: 'stand',
                          anchorPart: 'feet',
                          greenLocalOffset: [0, 0, 0],
                          redTargetItemId: null,
                          redTargetPos: [
                            pinPlan.redTargetPos[0],
                            Math.max(0, Number(gy.toFixed(3))),
                            pinPlan.redTargetPos[2],
                          ],
                        });
                      } else if (act.id === 'pickUp') {
                        // Never silently wipe an active Throw follow-up when Pick Up is already active
                        if (pinPlan.endAction === 'throw') return;
                        const gy = getSurfaceHeightBelow
                          ? getSurfaceHeightBelow(
                              pinPlan.redTargetPos[0],
                              pinPlan.redTargetPos[2],
                              20,
                              activeCharacter.id
                            )
                          : 0;
                        update({
                          endAction: 'pickUp',
                          anchorPart: 'feet',
                          greenLocalOffset: [0, 0, 0],
                          ...(pinPlan.pickupHeight ?? propSetup?.pickupHeight
                            ? { pickupHeight: pinPlan.pickupHeight ?? propSetup?.pickupHeight }
                            : {}),
                          redTargetPos: [
                            pinPlan.redTargetPos[0],
                            Math.max(0, Number(gy.toFixed(3))),
                            pinPlan.redTargetPos[2],
                          ],
                        });
                      } else {
                        update({
                          endAction: 'sit',
                          anchorPart: pinPlan.anchorPart === 'feet' ? 'butt' : pinPlan.anchorPart,
                          ...(propSetup?.seatSpotPreset && !pinPlan.seatSpotPreset
                            ? { seatSpotPreset: propSetup.seatSpotPreset }
                            : {}),
                        });
                      }
                    }}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold inline-flex flex-col items-center justify-center gap-0.5 ${EMBOSSED_TAB_BASE} ${
                      isActive ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    <Icon size={11} />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {onOpenActionDesigner && activeCharacter && (
          <button
            type="button"
            onClick={() => {
              const mappedAction: StoryActionDesignerId =
                pinPlan.endAction === 'sit'
                  ? 'standToSit'
                  : pinPlan.endAction === 'pickUp'
                  ? 'pickUp'
                  : pinPlan.endAction === 'throw'
                  ? 'throwObject'
                  : 'stopSettle';
              onOpenActionDesigner(activeCharacter.id, {
                actionId: mappedAction,
                targetPropId: pinPlan.redTargetItemId ?? null,
              });
            }}
            className="w-full py-1 px-2 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] flex items-center justify-between gap-1 transition-colors"
          >
            <span className="truncate">Tune Destination in Action Designer</span>
            <ArrowRight size={11} className="shrink-0" />
          </button>
        )}

        <div className="space-y-1 text-[10px] font-bold" {...hoverBind('pinLocomotionStyle')}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-[#9AA39C]">Locomotion Style</span>
            {onOpenWalkDesigner && activeCharacter && (
              <button
                type="button"
                onClick={() => onOpenWalkDesigner(activeCharacter.id)}
                className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#856A28] dark:text-[#DEC37E] hover:underline whitespace-nowrap"
              >
                <span>Tune in Walk Designer</span>
                <ArrowRight size={10} />
              </button>
            )}
          </div>
          <select
            aria-label="Locomotion Style"
            value={pinPlan.locomotionStyle}
            onChange={(e) =>
              update({ locomotionStyle: e.target.value as StoryPinLocomotionStyle })
            }
            className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
          >
            {PIN_LOCOMOTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Walk Direction & Turn Navigation */}
        <div className="grid grid-cols-2 gap-1.5">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] block">
              Direction
            </span>
            <div className="grid grid-cols-2 gap-0.5">
              {(
                [
                  { id: 'forward', label: 'Fwd' },
                  { id: 'backward', label: 'Back' },
                ] as const
              ).map((dir) => {
                const active = (pinPlan.walkDirection ?? 'forward') === dir.id;
                return (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => update({ walkDirection: dir.id })}
                    className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {dir.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] block">
              Turn Style
            </span>
            <div className="grid grid-cols-3 gap-0.5">
              {(
                [
                  { id: 'smooth', label: 'Smth' },
                  { id: 'tight', label: 'Tight' },
                  { id: 'pivot', label: 'Pivot' },
                ] as { id: StoryPinTurnStyle; label: string }[]
              ).map((t) => {
                const active = (pinPlan.turnStyle ?? 'smooth') === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update({ turnStyle: t.id })}
                    title={`Turn style: ${t.id}`}
                    className={`py-1 px-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {!isQuickMove && (
          <div className="space-y-1 pt-1 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9AA39C]">Turn Step Lift</span>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">{turnStepHeight.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.6}
              step={0.05}
              value={turnStepHeight}
              onChange={(e) => update({ turnStepHeight: Number(e.target.value) })}
              className="w-full accent-[#DEC37E] cursor-pointer"
            />
            <label className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer">
              <span className="text-slate-600 dark:text-[#9AA39C]">
                Auto-Scale Lift with Turn Speed
              </span>
              <input
                type="checkbox"
                checked={turnStepAutoScale}
                onChange={(e) => update({ turnStepAutoScale: e.target.checked })}
                className="accent-[#DEC37E]"
              />
            </label>
          </div>
        )}

        {/* Collapsible Custom Gait & Stance */}
        {(() => {
          const locoDef = PIN_LOCOMOTION_OPTIONS.find((o) => o.id === pinPlan.locomotionStyle);
          const basePreset = getWalkGaitPresetById(locoDef?.gaitId ?? 'casual');
          const baseGait = basePreset?.gait ?? DEFAULT_STORY_WALK_GAIT;
          const effGait = normalizeWalkGait({
            ...baseGait,
            ...(pinPlan.customGait ?? {}),
          });
          const hasCustom = Boolean(pinPlan.customGait && Object.keys(pinPlan.customGait).length > 0);
          const patchGait = (patch: Partial<StoryWalkGaitSettings>) =>
            update({ customGait: { ...(pinPlan.customGait ?? {}), ...patch } });
          return (
            <div className="rounded-lg bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenCustomGait((o) => !o)}
                className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-extrabold text-slate-800 dark:text-[#DCE2DC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <span className="inline-flex items-center gap-1">
                  {openCustomGait ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>Customize Gait &amp; Stance</span>
                </span>
                {hasCustom && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border border-[#DEC37E]/40">
                    Custom
                  </span>
                )}
              </button>
              {openCustomGait && (
                <div className="px-2 pb-2 pt-1 space-y-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
                  {(
                    [
                      { key: 'stepLength', label: 'Step Length', min: 0.4, max: 1.6, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                      { key: 'bob', label: 'Bounce (Bob)', min: 0, max: 2, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                      { key: 'kneeLift', label: 'Knee Lift', min: 0.3, max: 1.8, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                      { key: 'posture', label: 'Posture (Lean)', min: -1, max: 1, step: 0.05, fmt: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}` },
                      { key: 'sway', label: 'Side Sway', min: 0, max: 1.8, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                      { key: 'feetSpreadDeg', label: 'Feet Spread', min: -18, max: 22, step: 1, fmt: (v: number) => `${Math.round(v)}°` },
                      { key: 'armSwing', label: 'Arm Swing', min: 0, max: 1.8, step: 0.05, fmt: (v: number) => `${v.toFixed(2)}x` },
                    ] as const
                  ).map((row) => (
                    <div key={row.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="text-slate-600 dark:text-[#9AA39C]">{row.label}</span>
                        <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                          {row.fmt(effGait[row.key] as number)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={row.min}
                        max={row.max}
                        step={row.step}
                        value={effGait[row.key] as number}
                        onChange={(e) => patchGait({ [row.key]: Number(e.target.value) })}
                        className="w-full accent-[#DEC37E] cursor-pointer"
                      />
                    </div>
                  ))}
                  {hasCustom && (
                    <button
                      type="button"
                      onClick={() => update({ customGait: undefined })}
                      className={`w-full py-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                    >
                      Reset Gait to Preset
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {!isQuickMove && (pinPlan.endAction === 'pickUp' || pinPlan.endAction === 'throw') && (
          <div className="space-y-2 pt-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
            {/* Composable Numbered Action Chain Strip: 1. Walk -> 2. Squat & Pick Up -> (+ 3. Wind-Up & Throw) */}
            {previewSummary && previewSummary.chainLinks.length > 0 && (() => {
              const activeHeight: StoryPropPickupHeight =
                pinPlan.pickupHeight ?? previewSummary.pickupHeight ?? 'floor';
              const targetProp = pinPlan.redTargetItemId
                ? propsInScene.find((p) => p.id === pinPlan.redTargetItemId) ?? null
                : null;
              const targetPropSetup = resolveEffectivePropSetup(targetProp);
              const renderPauseControl = (
                colorHex: string,
                pauseVal: number,
                onChangePause: (nextSec: number) => void
              ) => (
                <div className="flex items-center justify-between px-2.5 text-[10px] text-slate-600 dark:text-[#9AA39C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-0.5 h-3 rounded-full"
                      style={{ backgroundColor: `${colorHex}80` }}
                    />
                    <span>Pause</span>
                  </span>
                  <div className="inline-flex items-center gap-1 font-mono">
                    <button
                      type="button"
                      onClick={() => onChangePause(pauseVal - 0.1)}
                      className="w-4 h-4 rounded bg-[#E7ECE5] dark:bg-[#1A1F1B] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#DCE2DC] leading-none hover:border-[#DEC37E]"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-[#856A28] dark:text-[#DEC37E]">
                      {pauseVal.toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangePause(pauseVal + 0.1)}
                      className="w-4 h-4 rounded bg-[#E7ECE5] dark:bg-[#1A1F1B] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-800 dark:text-[#DCE2DC] leading-none hover:border-[#DEC37E]"
                    >
                      +
                    </button>
                  </div>
                </div>
              );

              return (
                <div className="p-2 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                      Action Chain
                    </span>
                    <span className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C]">
                      {previewSummary.chainLinks.length} steps · {previewSummary.totalActionSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="space-y-1">
                    {previewSummary.chainLinks.map((link, idx) => {
                      const isLast = idx === previewSummary.chainLinks.length - 1;
                      const stepTitle =
                        link.kind === 'pickUp'
                          ? `${activeHeight === 'floor' ? 'Squat & Pick Up' : 'Reach & Pick Up'}${
                              targetProp ? ` ${targetProp.name}` : ''
                            }`
                          : link.kind === 'throw'
                          ? `Wind-Up & Throw${targetProp ? ` ${targetProp.name}` : ''}`
                          : link.label;

                      const stepDesignerActionId: StoryActionDesignerId | null =
                        link.kind === 'pickUp'
                          ? 'pickUp'
                          : link.kind === 'throw'
                          ? 'throwObject'
                          : null;
                      const stepHasCustomDefault = Boolean(
                        stepDesignerActionId && savedActionDefaults[stepDesignerActionId]
                      );

                      return (
                        <div key={link.id} className="space-y-1">
                          <div
                            className="rounded-md border bg-[#F3F5F2] dark:bg-[#161A17] p-1.5 space-y-1.5"
                            style={{ borderColor: `${link.colorHex}80` }}
                          >
                            {/* Step Header */}
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-4 h-4 rounded text-[10px] font-black flex items-center justify-center shrink-0 text-[#101311]"
                                  style={{ backgroundColor: link.colorHex }}
                                >
                                  {idx + 1}
                                </span>
                                <span className="text-[10px] font-extrabold text-slate-800 dark:text-[#DCE2DC] truncate">
                                  {stepTitle}
                                </span>
                                {stepHasCustomDefault && (
                                  <span className="text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] shrink-0">
                                    · Custom
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {stepDesignerActionId && onOpenActionDesigner && activeCharacter && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenActionDesigner(activeCharacter.id, {
                                        actionId: stepDesignerActionId,
                                        targetPropId: pinPlan.redTargetItemId ?? null,
                                      })
                                    }
                                    title={`Tweak ${link.kind === 'throw' ? 'Overhand Throw' : 'Pick Up'} in Action Designer and save as your permanent default`}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] hover:bg-[#DEC37E]/15 inline-flex items-center gap-0.5 transition-colors whitespace-nowrap"
                                  >
                                    <SlidersHorizontal size={10} />
                                    <span>Edit</span>
                                  </button>
                                )}
                                <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#9AA39C]">
                                  {link.durationSec.toFixed(2)}s
                                </span>
                                {link.kind === 'throw' && (
                                  <button
                                    type="button"
                                    onClick={() => update({ endAction: 'pickUp' })}
                                    title="Remove Throw follow-up (Pick Up & Carry only)"
                                    className="w-4 h-4 rounded flex items-center justify-center text-slate-500 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white hover:bg-black/15 dark:hover:bg-black/35 transition-colors"
                                  >
                                    <X size={10} />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Step 2 Inline Controls: Hand + Height */}
                            {link.kind === 'pickUp' && (
                              <div className="space-y-1.5 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
                                    Grasp Hand
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {(['right', 'left'] as const).map((side) => {
                                      const active = (pinPlan.actionHand ?? 'right') === side;
                                      return (
                                        <button
                                          key={side}
                                          type="button"
                                          onClick={() => update({ actionHand: side })}
                                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase transition-colors ${EMBOSSED_TAB_BASE} ${
                                            active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                                          }`}
                                          title={`Use ${side} hand for grasp${pinPlan.endAction === 'throw' ? ' & throw' : ''}`}
                                        >
                                          {side === 'right' ? 'R Hand' : 'L Hand'}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                  <div className="grid grid-cols-4 gap-1">
                                  {(
                                    [
                                      { id: 'floor', label: 'Floor' },
                                      { id: 'table', label: 'Table' },
                                      { id: 'waist', label: 'Waist' },
                                      { id: 'overhead', label: 'High' },
                                    ] as { id: StoryPropPickupHeight; label: string }[]
                                  ).map((opt) => {
                                    const active = activeHeight === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => update({ pickupHeight: opt.id })}
                                        className={`py-0.5 px-1 rounded-md text-[10px] font-extrabold border transition-colors ${
                                          active
                                            ? 'bg-[#6398B5] text-[#0E1820] border-[#4F7E99]'
                                            : 'bg-[#E7ECE5] dark:bg-[#1A1F1B] text-slate-800 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5]/60'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Step 3 Inline Controls: Throw Target, Distance, Arc & Ballistics */}
                            {link.kind === 'throw' && (
                              <div className="space-y-1.5 pt-1 border-t border-[#C9945A]/30">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSetPinClickMode(
                                        pinClickMode === 'placeThrowTarget'
                                          ? 'none'
                                          : 'placeThrowTarget'
                                      )
                                    }
                                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-black inline-flex items-center justify-center gap-1 border transition-colors ${
                                      pinClickMode === 'placeThrowTarget'
                                        ? 'bg-[#C9945A] text-[#14100C] border-[#B07E47]'
                                        : 'bg-[#E7ECE5] dark:bg-[#1A1F1B] text-[#8E5B28] dark:text-[#DFB684] border-[#C9945A]/60 hover:border-[#C9945A]'
                                    }`}
                                    title="Click any spot or prop in 3D to aim the throw off-axis; leave empty to throw straight ahead"
                                  >
                                    <Crosshair size={11} />
                                    <span>
                                      {pinClickMode === 'placeThrowTarget'
                                        ? 'Click Scene Target…'
                                        : pinPlan.throwTargetPos
                                        ? 'Move Throw Target'
                                        : 'Pin Custom Target'}
                                    </span>
                                  </button>
                                  {pinPlan.throwTargetPos && (
                                    <button
                                      type="button"
                                      onClick={() => update({ throwTargetPos: null })}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                                      title="Throw straight ahead in facing direction"
                                    >
                                      Straight
                                    </button>
                                  )}
                                </div>

                                {!pinPlan.throwTargetPos && (
                                  <div className="space-y-0.5">
                                    <div className="flex items-center justify-between text-[10px] font-bold">
                                      <span className="text-slate-600 dark:text-[#9AA39C]">Forward Distance</span>
                                      <span className="font-mono text-[#8E5B28] dark:text-[#DFB684]">
                                        {(pinPlan.throwDistance ?? 4.5).toFixed(1)}m
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={1}
                                      max={12}
                                      step={0.5}
                                      value={pinPlan.throwDistance ?? 4.5}
                                      onChange={(e) =>
                                        update({ throwDistance: Number(e.target.value) })
                                      }
                                      className="w-full accent-[#C9945A] cursor-pointer"
                                    />
                                  </div>
                                )}

                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between text-[10px] font-bold">
                                    <span className="text-slate-600 dark:text-[#9AA39C]">Launch Arc</span>
                                    <span className="font-mono text-[#8E5B28] dark:text-[#DFB684]">
                                      {Math.round(pinPlan.throwArcHeightDeg ?? 32)}°
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={10}
                                    max={70}
                                    step={1}
                                    value={pinPlan.throwArcHeightDeg ?? 32}
                                    onChange={(e) =>
                                      update({ throwArcHeightDeg: Number(e.target.value) })
                                    }
                                    className="w-full accent-[#C9945A] cursor-pointer"
                                  />
                                </div>

                                {previewSummary?.throwPhysics && (
                                  <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono text-[#8E5B28] dark:text-[#DFB684]/90">
                                    <span>{previewSummary.throwPhysics.speedMps.toFixed(1)} m/s</span>
                                    <span className="text-slate-500 dark:text-[#9AA39C]/60">·</span>
                                    <span>{previewSummary.throwPhysics.estimatedForceN.toFixed(0)} N</span>
                                    <span className="text-slate-500 dark:text-[#9AA39C]/60">·</span>
                                    <span>{previewSummary.throwPhysics.flightDurationSec.toFixed(2)}s arc</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Pause Gap Between Consecutive Steps */}
                          {!isLast &&
                            renderPauseControl(link.colorHex, link.pauseAfterSec, (nextSec) => {
                              const clamped = Math.round(clampNum(nextSec, 0, 3.0) * 10) / 10;
                              if (link.kind === 'walk') update({ pauseBeforePickUpSec: clamped });
                              else if (link.kind === 'pickUp')
                                update({ pauseBeforeThrowSec: clamped });
                            })}
                        </div>
                      );
                    })}

                    {/* Contextual Follow-Up Trigger: Add Throw right onto the end of Pick Up */}
                    {pinPlan.endAction === 'pickUp' && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center px-2.5">
                          <span className="w-0.5 h-2.5 rounded-full bg-[#C9945A]/45" />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            update({
                              endAction: 'throw',
                              throwDistance:
                                pinPlan.throwDistance ?? targetPropSetup?.throwDistance ?? 5.5,
                              throwArcHeightDeg: pinPlan.throwArcHeightDeg ?? 32,
                            })
                          }
                          className="w-full py-1.5 px-2 rounded-md border border-dashed border-[#C9945A]/65 bg-[#C9945A]/10 hover:bg-[#C9945A]/20 hover:border-[#C9945A] text-[10px] font-extrabold text-[#8E5B28] dark:text-[#DFB684] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Plus size={11} />
                          <Send size={10} />
                          <span>Add Follow-Up: Throw</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {!isQuickMove && pinPlan.endAction === 'sit' && (
          <div className="space-y-1.5 pt-1 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] block">
                Sitting Location
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'left', label: 'Left' },
                    { id: 'center', label: 'Center' },
                    { id: 'right', label: 'Right' },
                  ] as { id: StorySeatSpotPreset; label: string }[]
                ).map((spot) => {
                  const active = (pinPlan.seatSpotPreset ?? 'center') === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        const targetBounds =
                          pinPlan.redTargetItemId && measureItemBounds
                            ? measureItemBounds(pinPlan.redTargetItemId)
                            : null;
                        const widthX = targetBounds?.size[0] ?? 1.6;
                        update({
                          seatSpotPreset: spot.id,
                          seatShiftX: resolveSeatSpotLocalX(spot.id, widthX),
                        });
                      }}
                      className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                        active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                      }`}
                    >
                      {spot.label}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-slate-600 dark:text-[#9AA39C]">Seat Shift (L / R)</span>
                  <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                    {(pinPlan.seatShiftX ?? 0) >= 0 ? '+' : ''}
                    {(pinPlan.seatShiftX ?? 0).toFixed(2)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.02}
                  value={pinPlan.seatShiftX ?? 0}
                  onChange={(e) => update({ seatShiftX: Number(e.target.value) })}
                  className="w-full accent-[#5A8770] cursor-pointer"
                />
              </div>
            </div>
            <div {...hoverBind('pinBackupBeforeSit')} className="space-y-1.5">
              <label className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer">
                <span className="text-slate-700 dark:text-[#DCE2DC]">
                  Turn &amp; Back Up Onto Seat
                </span>
                <input
                  type="checkbox"
                  checked={pinPlan.backupBeforeSit}
                  onChange={(e) => update({ backupBeforeSit: e.target.checked })}
                  className="accent-[#DEC37E]"
                />
              </label>
              {pinPlan.backupBeforeSit && (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-slate-600 dark:text-[#9AA39C]">Approach Clearance</span>
                    <span className="font-mono text-[#8E5B28] dark:text-[#DFB684]">
                      {pinPlan.approachDistance.toFixed(2)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1.25}
                    step={0.03}
                    value={pinPlan.approachDistance}
                    onChange={(e) => update({ approachDistance: Number(e.target.value) })}
                    className="w-full accent-[#C9945A] cursor-pointer"
                  />
                </div>
              )}
            </div>
            <label
              className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer"
              {...hoverBind('pinAutoDecelerate')}
            >
              <span className="text-slate-700 dark:text-[#DCE2DC]">
                Smooth Slowdown Before Seat
              </span>
              <input
                type="checkbox"
                checked={pinPlan.autoDecelerateToSit ?? true}
                onChange={(e) => update({ autoDecelerateToSit: e.target.checked })}
                className="accent-[#DEC37E]"
              />
            </label>
            <label className="block space-y-1 text-[10px] font-bold" {...hoverBind('pinAutoSeatedPose')}>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-[#9AA39C]">Auto Seated Pose</span>
                {renderTipBtn('seatedPose', 'Auto Seated Pose')}
              </div>
              <select
                value={pinPlan.autoSeatedPreset ?? 'handsToLap'}
                onChange={(e) =>
                  update({ autoSeatedPreset: e.target.value as StoryPinAutoSeatedPreset })
                }
                className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold focus:outline-none focus:border-[#DEC37E]"
              >
                <option value="handsToLap">Hands on Lap</option>
                <option value="handsOnKnees">Hands on Knees</option>
                <option value="foldedHands">Folded Hands</option>
                <option value="recline">Relaxed Recline</option>
                <option value="upright">Sit Upright</option>
                <option value="none">None (Default Sit)</option>
              </select>
              {openTip === 'seatedPose' && (
                <div className="p-1.5 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-normal leading-snug text-slate-700 dark:text-[#C4CCC5]">
                  Applies your chosen lap/hand preset strictly to the generated Sit clip (including
                  any tweaks you saved over it). Your arms still return cleanly to neutral afterward.
                </div>
              )}
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]" {...hoverBind('pinStartAndPace')}>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9AA39C]">Start At</span>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {(pinPlan.startTimeNorm * sceneState.duration).toFixed(1)}s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.01}
              value={pinPlan.startTimeNorm}
              onChange={(e) => update({ startTimeNorm: Number(e.target.value) })}
              className="w-full accent-[#DEC37E] cursor-pointer"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9AA39C]">Pace</span>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {pinPlan.speedMultiplier.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.05}
              value={pinPlan.speedMultiplier}
              onChange={(e) => update({ speedMultiplier: Number(e.target.value) })}
              className="w-full accent-[#DEC37E] cursor-pointer"
            />
          </div>
        </div>

        {/* Interactive Waypoints / Path Bend */}
        {!isQuickMove && (
          <div className="flex items-center gap-1 pt-1">
            <button
              type="button"
              onClick={() =>
                onSetPinClickMode(pinClickMode === 'addWaypoint' ? 'none' : 'addWaypoint')
              }
              {...hoverBind('pinBendPath')}
              className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                pinClickMode === 'addWaypoint' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              {pinClickMode === 'addWaypoint'
                ? 'Click Ground to Add Bend...'
                : `+ Bend Path (${pinPlan.waypoints.length})`}
            </button>
            {pinPlan.waypoints.length > 0 && (
              <button
                type="button"
                onClick={() => update({ waypoints: [] })}
                className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                title="Remove manual curve points"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Obstacle Action (Hop / Vault / Step Over / Go Around) */}
        {propsInScene.filter((p) => p.id !== pinPlan.redTargetItemId).length > 0 && (() => {
          const actionMode: StoryPinObstacleActionMode = pinPlan.obstacleActionMode ?? 'stepOver';
          const clearance = pinPlan.obstacleClearance ?? 0.16;
          return (
            <div className="space-y-1.5 pt-1.5 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                    Obstacle Action
                  </span>
                  {renderTipBtn('obstacle', 'Obstacle Action')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!previewSummary || !measureItemBounds) return;
                    const detected: string[] = [];
                    for (const prop of propsInScene) {
                      if (prop.id === pinPlan.redTargetItemId) continue;
                      const b = measureItemBounds(prop.id);
                      if (!b) continue;
                      const hitsPath = previewSummary.walkPathPoints.some(
                        (pt) =>
                          pt[0] >= b.min[0] - 0.3 &&
                          pt[0] <= b.max[0] + 0.3 &&
                          pt[2] >= b.min[2] - 0.3 &&
                          pt[2] <= b.max[2] + 0.3
                      );
                      if (hitsPath) detected.push(prop.id);
                    }
                    const maxSavedClearance = detected.reduce((maxVal, obsId) => {
                      const obs = propsInScene.find((p) => p.id === obsId);
                      const saved = resolveEffectivePropSetup(obs)?.stepOverClearance ?? 0;
                      return Math.max(maxVal, saved);
                    }, 0);
                    const autoOverrides: Record<string, StoryPinObstacleActionMode> = {
                      ...(pinPlan.obstacleModeOverrides ?? {}),
                    };
                    for (const obsId of detected) {
                      const cap = obstacleCapabilities[obsId];
                      const existingAssess = previewSummary.obstacleAssessments.find(
                        (a) => a.propId === obsId
                      );
                      autoOverrides[obsId] = resolveObstacleCrossingMode({
                        propId: obsId,
                        overrideMap: pinPlan.obstacleModeOverrides,
                        propCapability: cap?.capability,
                        propCapabilityActive: cap?.capabilityActive,
                        assessment: existingAssess ?? null,
                        fallbackMode: pinPlan.obstacleActionMode ?? 'stepOver',
                      });
                    }
                    update({
                      stepOverItemIds: detected,
                      obstacleModeOverrides: autoOverrides,
                      ...(maxSavedClearance > 0
                        ? { obstacleClearance: maxSavedClearance }
                        : {}),
                      ...(detected.length > 0 && !pinPlan.obstacleActionMode
                        ? { obstacleActionMode: 'stepOver' as StoryPinObstacleActionMode }
                        : {}),
                    });
                  }}
                  {...hoverBind('pinAutoDetectObstacles')}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                  title="Automatically detect objects/logs along the yellow path"
                >
                  Auto-Detect
                </button>
              </div>
              {stageSensePathObstacles.length > 0 && (
                <div className="px-2 py-1.5 rounded-lg bg-[#5A8770]/15 border border-[#5A8770]/55 text-[10px] text-slate-800 dark:text-[#CBE7D2] flex items-center justify-between gap-2">
                  <span className="truncate">
                    <strong className="text-[#2D4F3E] dark:text-[#8BB59D]">Stage Sense:</strong>{' '}
                    {stageSensePathObstacles.map((o) => o.target.name).join(', ')}
                  </span>
                  <span className="text-[10px] font-black uppercase text-[#2D4F3E] dark:text-[#8BB59D] shrink-0">
                    Auto-Clear
                  </span>
                </div>
              )}
              {openTip === 'obstacle' && (
                <div className="p-2 rounded-lg bg-[#DCE3DA]/60 dark:bg-[#0E110F] border border-[#DEC37E]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5] space-y-0.5">
                  <div>
                    <strong>Hop Over:</strong> High energetic arc over logs during a run.
                  </div>
                  <div>
                    <strong>Vault:</strong> Low, tucked athletic pass across wider obstacles.
                  </div>
                  <div>
                    <strong>Step Over:</strong> Gentle high-knee lift for small rocks or roots.
                  </div>
                  <div>
                    <strong>Go Around:</strong> Sideways detour staying firmly on the ground.
                  </div>
                  <div className="text-slate-600 dark:text-[#9AA39C] pt-0.5">
                    Tip: Hit <strong>Auto-Detect</strong> first, then raise{' '}
                    <strong>Clearance</strong> (+0.20m–0.35m) if boots graze rough meshes.
                  </div>
                </div>
              )}
              {(() => {
                const hasMultiObstacles =
                  (previewSummary?.obstacleAssessments.length ?? 0) >= 2;
                const modeGrid = (
                  <div
                    className={`grid grid-cols-2 gap-1 ${
                      hasMultiObstacles ? 'opacity-75' : ''
                    }`}
                    {...hoverBind('pinObstacleAction')}
                  >
                    {(
                      [
                        { id: 'hopOver', label: 'Hop Over' },
                        { id: 'vaultOver', label: 'Vault' },
                        { id: 'stepOver', label: 'Step Over' },
                        { id: 'goAround', label: 'Go Around' },
                      ] as { id: StoryPinObstacleActionMode; label: string }[]
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => update({ obstacleActionMode: mode.id })}
                        className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                          actionMode === mode.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                );
                if (!hasMultiObstacles) return modeGrid;
                return (
                  <div className="rounded-lg bg-[#DCE3DA]/50 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenGlobalObstacleDefault((v) => !v)}
                      className="w-full px-2 py-1 flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#DCE2DC] transition-colors"
                    >
                      <span className="inline-flex items-center gap-1">
                        {openGlobalObstacleDefault ? (
                          <ChevronDown size={11} />
                        ) : (
                          <ChevronRight size={11} />
                        )}
                        <span>Default for new obstacles</span>
                      </span>
                      <span className="font-mono text-[#856A28] dark:text-[#DEC37E]/85">
                        {OBSTACLE_MODE_SHORT_LABELS[actionMode]}
                      </span>
                    </button>
                    {openGlobalObstacleDefault && (
                      <div className="p-1.5 pt-0.5">{modeGrid}</div>
                    )}
                  </div>
                );
              })()}
              {actionMode === 'stepOver' && (
                <div className="space-y-1.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-slate-600 dark:text-[#9AA39C]">
                        Step Clearance Lift
                      </span>
                      <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                        {(pinPlan.stepOverLiftScale ?? 1.0).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={pinPlan.stepOverLiftScale ?? 1.0}
                      onChange={(e) => update({ stepOverLiftScale: Number(e.target.value) })}
                      className="w-full accent-[#5A8770] cursor-pointer"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-slate-600 dark:text-[#9AA39C]">
                        Front Standoff Margin
                      </span>
                      <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                        {(pinPlan.stepOverStrideMargin ?? 0.14).toFixed(2)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={0.45}
                      step={0.02}
                      value={pinPlan.stepOverStrideMargin ?? 0.14}
                      onChange={(e) => update({ stepOverStrideMargin: Number(e.target.value) })}
                      className="w-full accent-[#5A8770] cursor-pointer"
                    />
                  </div>
                </div>
              )}
              {(actionMode === 'hopOver' || actionMode === 'vaultOver') && (
                <div className="space-y-0.5" {...hoverBind('pinObstacleClearance')}>
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-slate-600 dark:text-[#9AA39C]">Clearance</span>
                    <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">+{clearance.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.65}
                    step={0.02}
                    value={clearance}
                    onChange={(e) => update({ obstacleClearance: Number(e.target.value) })}
                    className="w-full accent-[#DEC37E] cursor-pointer"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-1">
                {propsInScene
                  .filter((p) => p.id !== pinPlan.redTargetItemId)
                  .map((prop) => {
                    const selected = (pinPlan.stepOverItemIds ?? []).includes(prop.id);
                    const savedClearance = resolveEffectivePropSetup(prop)?.stepOverClearance;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => {
                          const curIds = pinPlan.stepOverItemIds ?? [];
                          const nextIds = selected
                            ? curIds.filter((id) => id !== prop.id)
                            : [...curIds, prop.id];
                          update({
                            stepOverItemIds: nextIds,
                            ...(!selected && typeof savedClearance === 'number'
                              ? { obstacleClearance: savedClearance }
                              : {}),
                          });
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
                          selected ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {prop.name}
                      </button>
                    );
                  })}
              </div>

              {/* Live Prop-vs-Leg Clearance Assessment */}
              {previewSummary && previewSummary.obstacleAssessments.length > 0 && (
                <div className="space-y-1">
                  {previewSummary.obstacleAssessments.map((assess, idx) => {
                    const propObj = propsInScene.find((p) => p.id === assess.propId);
                    const propSetupObj = resolveEffectivePropSetup(propObj);
                    const capDef = getObjectCapabilityDef(propSetupObj?.capability);
                    const capLiveState = getObjectCapabilityLiveState(propSetupObj, true);
                    const effectivePropMode = resolveObstacleCrossingMode({
                      propId: assess.propId,
                      overrideMap: pinPlan.obstacleModeOverrides,
                      propCapability: propSetupObj?.capability,
                      propCapabilityActive: propSetupObj?.capabilityActive,
                      assessment: assess,
                      fallbackMode: actionMode,
                    });
                    const isWarn = assess.status === 'tooTall' || assess.status === 'tooWide';
                    const isTight = assess.status === 'tight';
                    const modeLabels: Record<StoryPinObstacleActionMode, string> = {
                      hopOver: 'Hop Over',
                      vaultOver: 'Vault',
                      stepOver: 'Step Over',
                      goAround: 'Go Around',
                    };
                    const setPerObstacleMode = (nextMode: StoryPinObstacleActionMode) => {
                      if (!assess.propId) {
                        update({ obstacleActionMode: nextMode });
                        return;
                      }
                      update({
                        obstacleModeOverrides: {
                          ...(pinPlan.obstacleModeOverrides ?? {}),
                          [assess.propId]: nextMode,
                        },
                      });
                    };
                    return (
                      <div
                        key={assess.propId ?? idx}
                        className={`p-1.5 rounded-lg border text-[10px] leading-snug space-y-1.5 ${
                          isWarn
                            ? 'bg-[#B4535A]/15 border-[#B4535A]/45 text-[#9A3C42] dark:text-[#D9888D]'
                            : isTight
                            ? 'bg-[#DEC37E]/15 border-[#DEC37E]/45 text-[#856A28] dark:text-[#DEC37E]'
                            : 'bg-[#5A8770]/15 border-[#5A8770]/45 text-[#2D4F3E] dark:text-[#8BB59D]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-extrabold">
                          <span className="inline-flex items-center gap-1 truncate">
                            {isWarn || isTight ? (
                              <AlertTriangle size={11} className="shrink-0" />
                            ) : (
                              <CheckCircle2 size={11} className="shrink-0" />
                            )}
                            <span className="truncate">{propObj?.name ?? 'Obstacle'}</span>
                            {capDef && (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase border shrink-0 ${
                                  capLiveState === 'live'
                                    ? 'bg-[#5A8770]/15 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/45'
                                    : 'bg-[#DCE3DA]/65 dark:bg-[#0E110F] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                                }`}
                                title={`Assigned capability: ${capDef.label}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    capLiveState === 'live'
                                      ? 'bg-[#5A8770] dark:bg-[#8BB59D]'
                                      : 'bg-slate-400 dark:bg-[#9AA39C]/60'
                                  }`}
                                />
                                {capDef.shortLabel}
                              </span>
                            )}
                          </span>
                          <span className="uppercase text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#DCE3DA]/70 dark:bg-[#0E110F] shrink-0">
                            {assess.status === 'clearable'
                              ? 'Clearable'
                              : assess.status === 'tight'
                              ? 'Tight Fit'
                              : assess.status === 'tooTall'
                              ? 'Too Tall'
                              : 'Too Wide'}
                          </span>
                        </div>
                        <div className="opacity-90">{assess.summary}</div>
                        {(() => {
                          const matchedSpan = previewSummary.obstacleSpans.find(
                            (sp) =>
                              (assess.propId && sp.propId === assess.propId) ||
                              sp.index === idx
                          );
                          const fit =
                            matchedSpan?.mode === 'stepOver'
                              ? matchedSpan.approachStrideFit
                              : undefined;
                          if (!fit) return null;
                          const overrideKey = assess.propId ?? '';
                          const currentOverride = overrideKey
                            ? pinPlan.obstacleLeadFootOverrides?.[overrideKey]
                            : undefined;
                          const setLeadOverride = (val: 'auto' | 'left' | 'right') => {
                            if (!overrideKey) return;
                            const nextMap = { ...(pinPlan.obstacleLeadFootOverrides ?? {}) };
                            if (val === 'auto') {
                              delete nextMap[overrideKey];
                            } else {
                              nextMap[overrideKey] = val;
                            }
                            update({
                              obstacleLeadFootOverrides:
                                Object.keys(nextMap).length > 0 ? nextMap : undefined,
                            });
                          };
                          return (
                            <div className="flex items-center justify-between gap-1.5 pt-0.5">
                              <span className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C] opacity-90 truncate">
                                Lead:{' '}
                                <span
                                  className={
                                    fit.leadSide === 'left'
                                      ? 'text-[#3F6B82] dark:text-[#8EB6CD] font-bold'
                                      : 'text-[#856A28] dark:text-[#DEC37E] font-bold'
                                  }
                                >
                                  {fit.leadSide === 'left' ? 'Left' : 'Right'}
                                </span>{' '}
                                · {fit.stepCount} {fit.stepCount === 1 ? 'step' : 'steps'} (
                                {fit.adjustedStepLengthScale.toFixed(2)}×)
                              </span>
                              {overrideKey && (
                                <div className="inline-flex items-center rounded bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-0.5 shrink-0">
                                  {(
                                    [
                                      { id: 'auto', label: 'Auto', title: 'Auto-calculate lead foot from path' },
                                      { id: 'left', label: 'L', title: 'Adjust steps so Left foot leads over' },
                                      { id: 'right', label: 'R', title: 'Adjust steps so Right foot leads over' },
                                    ] as const
                                  ).map((opt) => {
                                    const active =
                                      opt.id === 'auto'
                                        ? !currentOverride
                                        : currentOverride === opt.id;
                                    const activeCls =
                                      opt.id === 'left'
                                        ? 'bg-[#6398B5] text-[#0B0D0C]'
                                        : opt.id === 'right'
                                        ? 'bg-[#DEC37E] text-[#111412]'
                                        : 'bg-[#5A8770] text-white';
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setLeadOverride(opt.id)}
                                        title={opt.title}
                                        className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-extrabold leading-none transition-colors ${
                                          active
                                            ? activeCls
                                            : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {/* Per-object crossing mode override */}
                        <div className="grid grid-cols-4 gap-1">
                          {(['stepOver', 'hopOver', 'vaultOver', 'goAround'] as StoryPinObstacleActionMode[]).map(
                            (m) => {
                              const active = effectivePropMode === m;
                              return (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setPerObstacleMode(m)}
                                  className={`py-0.5 px-1 rounded text-[10px] font-extrabold border transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#DEC37E] text-[#111412] border-[#BFA35A]'
                                      : 'bg-[#F3F5F2] dark:bg-[#111412] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70'
                                  }`}
                                  title={`Set ${propObj?.name ?? 'obstacle'} crossing to ${modeLabels[m]}`}
                                >
                                  {OBSTACLE_MODE_SHORT_LABELS[m]}
                                </button>
                              );
                            }
                          )}
                        </div>
                        <div className="flex items-center gap-1 pt-0.5">
                          {isWarn && assess.recommendedMode !== effectivePropMode && (
                            <button
                              type="button"
                              onClick={() => setPerObstacleMode(assess.recommendedMode)}
                              className="flex-1 py-1 px-2 rounded bg-[#DEC37E] text-[#111412] font-extrabold text-[10px] hover:brightness-105 whitespace-nowrap"
                            >
                              Use {modeLabels[assess.recommendedMode]}
                            </button>
                          )}
                          {onOpenActionDesigner && activeCharacter && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetMode = isWarn ? assess.recommendedMode : effectivePropMode;
                                const mappedAction: StoryActionDesignerId =
                                  targetMode === 'vaultOver'
                                    ? 'vaultOver'
                                    : targetMode === 'hopOver'
                                    ? 'jumpOver'
                                    : 'stepOver';
                                onOpenActionDesigner(activeCharacter.id, {
                                  actionId: mappedAction,
                                  targetPropId: assess.propId ?? null,
                                });
                              }}
                              className="flex-1 py-1 px-2 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[#856A28] dark:text-[#DEC37E] font-extrabold text-[10px] inline-flex items-center justify-center gap-1 hover:border-[#DEC37E]/60 whitespace-nowrap"
                            >
                              <span>Tune in Action Designer</span>
                              <ArrowRight size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[10px] text-slate-600 dark:text-[#9AA39C] leading-snug">
                {actionMode === 'goAround'
                  ? 'Yellow path detours cleanly around the selected obstacle.'
                  : actionMode === 'stepOver'
                  ? '4-phase foot-lock step: rear foot anchors while lead leg lifts & pitches toes clear, plants far, then tucks rear foot cleanly over.'
                  : 'Yellow path arcs cleanly over selected obstacles with takeoff crouch, leg lift, and landing bend.'}
              </p>
            </div>
          );
        })()}
      </div>

      {/* 3B. PHASE 3: 2-POINT VERTICAL CONNECTOR (STAIRS · LADDER · ROPE · WALL + MANTLE) */}
      {!isQuickMove && (() => {
        const vc = pinPlan.verticalConnector;
        const vcEnabled = Boolean(vc?.enabled);
        const vp = previewSummary?.verticalPlan ?? null;
        const isExpanded = openVerticalConnector || vcEnabled;
        const activeKind: StoryVerticalConnectorKind = vc?.kind ?? 'ladder';
        const ensureConnector = (patch: Partial<StoryVerticalConnector>) => {
          const sp: [number, number, number] = vc?.startPoint ?? [...pinPlan.redTargetPos];
          const ep: [number, number, number] = vc?.endPoint ?? [
            sp[0],
            Number((sp[1] + 2.2).toFixed(2)),
            sp[2],
          ];
          update({
            verticalConnector: {
              enabled: vc?.enabled ?? true,
              kind: activeKind,
              startPoint: sp,
              endPoint: ep,
              mantleOntoTop: vc?.mantleOntoTop ?? VERTICAL_CONNECTOR_DEFS[activeKind].defaultMantle,
              pauseBeforeClimbSec: vc?.pauseBeforeClimbSec ?? 0.15,
              speedMultiplier: vc?.speedMultiplier ?? 1.0,
              ...patch,
            },
          });
        };

        return (
          <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOpenVerticalConnector((v) => !v)}
                className="flex-1 min-w-0 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-[#BFB4DB] text-left"
              >
                <ArrowUpDown size={12} className="shrink-0" />
                <span className="truncate">Vertical Connector (Climb / Stairs)</span>
                <ChevronDown
                  size={12}
                  className={`text-slate-500 dark:text-[#9AA39C] shrink-0 transition-transform ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (vcEnabled) {
                    update({ verticalConnector: vc ? { ...vc, enabled: false } : null });
                  } else {
                    ensureConnector({ enabled: true });
                    setOpenVerticalConnector(true);
                  }
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border shrink-0 transition-colors ${
                  vcEnabled
                    ? 'bg-[#8E7EB5]/20 text-[#5C4E80] dark:text-[#BFB4DB] border-[#8E7EB5]/55'
                    : 'bg-[#F3F5F2] dark:bg-[#111412] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#8E7EB5]/60'
                }`}
              >
                {vcEnabled ? 'On' : 'Off'}
              </button>
            </div>

            {isExpanded && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {(['stairs', 'ladder', 'rope', 'climbWall'] as StoryVerticalConnectorKind[]).map(
                    (k) => {
                      const def = VERTICAL_CONNECTOR_DEFS[k];
                      const active = activeKind === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() =>
                            ensureConnector({
                              enabled: true,
                              kind: k,
                              mantleOntoTop: def.defaultMantle,
                            })
                          }
                          className={`py-1 px-1 rounded text-[10px] font-extrabold border transition-colors ${
                            active
                              ? 'text-[#111412] border-transparent'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#8E7EB5]/60'
                          }`}
                          style={active ? { backgroundColor: def.colorHex } : undefined}
                        >
                          {def.shortLabel}
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetPinClickMode(
                        pinClickMode === 'placeClimbStart' ? 'none' : 'placeClimbStart'
                      )
                    }
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                      pinClickMode === 'placeClimbStart'
                        ? 'bg-[#6398B5] text-[#0B0D0C] border-[#4A7C97]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] text-[#3F6B82] dark:text-[#8EB6CD] border-[#6398B5]/45 hover:border-[#6398B5]'
                    }`}
                  >
                    <MapPin size={11} />
                    <span>
                      {pinClickMode === 'placeClimbStart' ? 'Click Bottom…' : 'Pin Start'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetPinClickMode(
                        pinClickMode === 'placeClimbEnd' ? 'none' : 'placeClimbEnd'
                      )
                    }
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                      pinClickMode === 'placeClimbEnd'
                        ? 'bg-[#8E7EB5] text-[#0B0D0C] border-[#73649A]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] text-[#5C4E80] dark:text-[#BFB4DB] border-[#8E7EB5]/45 hover:border-[#8E7EB5]'
                    }`}
                  >
                    <MapPin size={11} />
                    <span>{pinClickMode === 'placeClimbEnd' ? 'Click Top…' : 'Pin End'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-[#DCE2DC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        vc?.mantleOntoTop ?? VERTICAL_CONNECTOR_DEFS[activeKind].defaultMantle
                      }
                      onChange={(e) => ensureConnector({ mantleOntoTop: e.target.checked })}
                      className="accent-[#6398B5]"
                    />
                    <span>Mantle onto top ledge</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const sp = vc?.startPoint ?? [...pinPlan.redTargetPos];
                      const ep = vc?.endPoint ?? [sp[0], sp[1] + 2.2, sp[2]];
                      ensureConnector({ startPoint: ep, endPoint: sp });
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-[#5C4E80] dark:text-[#BFB4DB] hover:border-[#8E7EB5]"
                    title="Swap bottom and top pins to switch between climbing Up and climbing Down"
                  >
                    Swap Up/Down
                  </button>
                </div>

                {vp && (
                  <div className="grid grid-cols-3 gap-1 p-1.5 rounded-lg bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#8E7EB5]/35 text-center font-mono">
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 dark:text-[#9AA39C]">Height</div>
                      <div className="text-[10px] font-extrabold text-slate-800 dark:text-[#BFB4DB]">
                        {vp.heightDeltaMeters >= 0 ? '+' : ''}
                        {vp.heightDeltaMeters.toFixed(1)}m
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 dark:text-[#9AA39C]">
                        {vp.kind === 'stairs' ? 'Steps' : 'Rungs'}
                      </div>
                      <div className="text-[10px] font-extrabold text-slate-800 dark:text-[#BFB4DB]">{vp.stepCount}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 dark:text-[#9AA39C]">Time</div>
                      <div className="text-[10px] font-extrabold text-slate-800 dark:text-[#BFB4DB]">
                        {vp.totalDurationSec.toFixed(1)}s
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-[#9AA39C]">
                  <span className="font-bold">Pause before climb</span>
                  <div className="inline-flex items-center gap-1 font-mono">
                    <button
                      type="button"
                      onClick={() =>
                        ensureConnector({
                          pauseBeforeClimbSec: Math.max(
                            0,
                            Math.round(((vc?.pauseBeforeClimbSec ?? 0.15) - 0.1) * 10) / 10
                          ),
                        })
                      }
                      className="w-5 h-5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] leading-none"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-[#856A28] dark:text-[#DEC37E]">
                      {(vc?.pauseBeforeClimbSec ?? 0.15).toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        ensureConnector({
                          pauseBeforeClimbSec: Math.min(
                            3,
                            Math.round(((vc?.pauseBeforeClimbSec ?? 0.15) + 0.1) * 10) / 10
                          ),
                        })
                      }
                      className="w-5 h-5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC] leading-none"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 4. PROCESS / BAKE MOTION */}
      <div className="p-2.5 rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
            {isQuickMove ? '3. Preview & Bake Motion' : '4. Preview & Bake Motion'}
          </span>
          {renderTipBtn('bake', 'Preview & Bake Motion')}
        </div>
        {openTip === 'bake' && (
          <div className="p-2 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#262E29] text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
            Click <strong>Process &amp; Bake Motion</strong> to write the full run, hop, slowdown,
            and sit clips onto the timeline. Use{' '}
            <strong>{isQuickMove ? 'Jump to End Pose' : 'Jump to Final Pin Contact'}</strong> to
            inspect the finish—if you tweak any setting, just bake again to refresh cleanly.
          </div>
        )}
        {previewSummary && (
          <div className="text-[10px] font-mono text-slate-700 dark:text-[#8BB59D] space-y-0.5">
            <div>
              {isQuickMove ? (
                <>
                  {previewSummary.walkDirection === 'backward' ? 'Back' : 'Fwd'}{' '}
                  {previewSummary.walkLengthMeters.toFixed(1)}m · Walk{' '}
                  {previewSummary.walkDurationSec.toFixed(1)}s
                  {previewSummary.endTurnDurationSec > 0
                    ? ` + Turn ${
                        previewSummary.quickMoveEndTurnDeg > 0
                          ? `+${Math.round(previewSummary.quickMoveEndTurnDeg)}`
                          : Math.round(previewSummary.quickMoveEndTurnDeg)
                      }° (${previewSummary.endTurnDurationSec.toFixed(1)}s · Lift ${previewSummary.turnStepHeight.toFixed(2)}x)`
                    : ''}
                </>
              ) : (
                <>
                  Path {previewSummary.walkLengthMeters.toFixed(2)}m ·{' '}
                  {previewSummary.walkDirection === 'backward' ? 'Backward ' : ''}
                  {previewSummary.turnStyle !== 'smooth' ? `(${previewSummary.turnStyle}) ` : ''}
                  Walk {previewSummary.walkDurationSec.toFixed(1)}s +{' '}
                  {pinPlan.endAction === 'pickUp'
                    ? `Pick Up (${formatPickupHeightLabel(previewSummary.pickupHeight)})`
                    : pinPlan.endAction === 'throw'
                    ? `Throw (${previewSummary.throwDistance.toFixed(1)}m)`
                    : 'Settle'}{' '}
                  {previewSummary.pivotBackupSec.toFixed(1)}s
                </>
              )}
            </div>
            {previewSummary.obstacleSpans.length > 0 && (() => {
              const uniqueModes = Array.from(
                new Set(previewSummary.obstacleSpans.map((s) => s.mode))
              );
              const mixedSummary = previewSummary.obstacleSpans
                .map((s) => OBSTACLE_MODE_SHORT_LABELS[s.mode])
                .join(' · ');
              const peakY = Math.max(...previewSummary.obstacleSpans.map((s) => s.peakY));
              return (
                <div className="text-[#856A28] dark:text-[#DEC37E]">
                  {uniqueModes.length > 1
                    ? `${previewSummary.obstacleSpans.length} crossings (${mixedSummary})`
                    : `${previewSummary.obstacleSpans.length} ${OBSTACLE_MODE_SHORT_LABELS[uniqueModes[0]]}${
                        uniqueModes[0] === 'stepOver'
                          ? ` (lift ${(pinPlan.stepOverLiftScale ?? 1).toFixed(2)}x)`
                          : ` arc · peak ${peakY.toFixed(2)}m`
                      }`}
                </div>
              );
            })()}
            {previewSummary.decelerationActive && (
              <div className="text-[#2D4F3E] dark:text-[#8BB59D]">
                Run → walk slowdown active before seat turn
              </div>
            )}
            {!isQuickMove && pinPlan.endAction === 'sit' && previewSummary.autoSeatedPreset !== 'none' && (() => {
              const presetLabels: Record<StoryPinAutoSeatedPreset, string> = {
                none: 'None',
                handsToLap: 'Hands on Lap',
                handsOnKnees: 'Hands on Knees',
                foldedHands: 'Folded Hands',
                recline: 'Relaxed Recline',
                upright: 'Sit Upright',
              };
              return (
                <div className="text-slate-600 dark:text-[#C4CCC5]">
                  Seated pose: {presetLabels[previewSummary.autoSeatedPreset]}
                </div>
              );
            })()}
            {!isQuickMove && pinPlan.endAction === 'sit' && Math.abs(previewSummary.seatedGroundSlopeDelta) > 0.08 && (
              <div className="text-[#8E5B28] dark:text-[#DFB684]">
                Sloped ground delta: {previewSummary.seatedGroundSlopeDelta >= 0 ? '+' : ''}
                {previewSummary.seatedGroundSlopeDelta.toFixed(2)}m at feet
              </div>
            )}
            {previewSummary.autoDetourWaypoint && (
              <div className="text-[#3F6B82] dark:text-[#8EB6CD]">
                Auto-detour active (routes around mesh — drag blue dot in 3D)
              </div>
            )}
            {previewSummary.recommendedSceneDurationSec > sceneState.duration && (
              <div className="text-[#856A28] dark:text-[#DEC37E]">
                Scene expands to {previewSummary.recommendedSceneDurationSec.toFixed(1)}s to prevent foot skating
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            onClick={() => onProcessPinPath(activeCharacter.id)}
            {...hoverBind('pinProcessBake')}
            className={`w-full py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            <Sparkles size={14} />
            <span>Process &amp; Bake Motion</span>
          </button>
          <button
            type="button"
            onClick={() => onPreviewSeatContact(activeCharacter.id)}
            {...hoverBind('pinJumpFinalContact')}
            className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Bake if needed and jump playhead right to the end mark to inspect pose"
          >
            <Play size={11} />
            <span>{isQuickMove ? 'Jump to End Pose' : 'Jump to Final Pin Contact'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

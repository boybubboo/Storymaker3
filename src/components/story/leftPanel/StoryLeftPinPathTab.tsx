import React, { useMemo, useState } from 'react';
import {
  Armchair,
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Footprints,
  Info,
  MapPin,
  Play,
  RotateCcw,
  Route,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  StoryPinAnchorPart,
  StoryPinAutoSeatedPreset,
  StoryPinEndAction,
  StoryPinLocomotionStyle,
  StoryPinObstacleActionMode,
  StoryPinPathPlan,
  StorySceneItem,
  StorySceneState,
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
import { evaluateLayeredItemTransform } from '../storyLayerCurveHelpers';
import { clampNum } from '../storyHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';

export interface StoryLeftPinPathTabProps {
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  pinPlan: StoryPinPathPlan | null;
  pinClickMode: 'none' | 'placeRed' | 'addWaypoint';
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onInitOrUpdatePlan: (charId: string, patch?: Partial<StoryPinPathPlan>) => void;
  onDeletePlan: (charId: string) => void;
  onSetPinClickMode: (mode: 'none' | 'placeRed' | 'addWaypoint') => void;
  onSnapRedToPropTop: (charId: string, propId: string) => void;
  onMatchRedFrontToCamera: (charId: string) => void;
  onProcessPinPath: (charId: string) => void;
  onPreviewSeatContact: (charId: string) => void;
  measureCharacterPinMetrics?: (charId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
  getSurfaceHeightBelow?: (x: number, z: number, startY?: number, excludeId?: string) => number;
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
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [openTip, setOpenTip] = useState<string | null>(null);
  const toggleTip = (id: string) => setOpenTip((cur) => (cur === id ? null : id));

  const renderTipBtn = (id: string, label: string) => (
    <button
      type="button"
      onClick={() => toggleTip(id)}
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
      stepOverObstacles,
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
    stepOverObstacles,
    getSurfaceHeightBelow,
  ]);

  if (!activeCharacter) {
    return (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-slate-600 dark:text-[#9CB0A3]">
        Select a character in the scene to start Contact Pinning &amp; Path Blocking.
      </div>
    );
  }

  if (!pinPlan) {
    return (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          <Route size={13} />
          <span>Contact Pinning &amp; Path Blocking</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
          Pin a <strong>Green Cross (F/B/L/R)</strong> onto any character&apos;s butt, pelvis, or
          feet (ground center), drop a <strong>Red Cross</strong> at a destination or prop, tweak
          either pin with the <strong>Move / Rotate gizmos</strong>, drag the yellow path joints, and
          bake the walk &amp; settle motion automatically.
        </p>
        <p className="text-[10px] text-slate-600 dark:text-[#9CB0A3]">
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

  return (
    <div className="space-y-2.5">
      {/* Header & Viewport Pin Visibility */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] flex items-center gap-1">
              <Route size={12} />
              <span className="truncate">Contact Pin &amp; Path</span>
            </div>
            <div className="text-[10px] text-slate-600 dark:text-[#9CB0A3] truncate">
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
              className={`p-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER} hover:text-[#F2545B]`}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* 1. GREEN CHARACTER ANCHOR CROSS */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#22C55E]/60 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-[#4ADE80]">
              1. Green Character Mark (Source)
            </span>
            {renderTipBtn('green', 'Green Character Mark')}
          </div>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#129A45]/25 text-[#4ADE80] border border-[#22C55E]/40">
            F/B/L/R
          </span>
        </div>
        {openTip === 'green' && (
          <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#22C55E]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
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
            <span className="text-slate-700 dark:text-[#DCE8DC]">Seat / Contact Height Tune</span>
            <span className="font-mono text-[#D99B26] dark:text-[#F3C454]">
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
            className="w-full accent-[#22FF66] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-1 text-[10px] font-bold" {...hoverBind('pinGreenSpin')}>
          <span className="text-slate-600 dark:text-[#9CB0A3]">Green Cross Spin</span>
          <div className="flex items-center gap-1">
            {[0, 90, 180, -90].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => update({ greenYawOffsetDeg: deg })}
                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${
                  Math.round(pinPlan.greenYawOffsetDeg) === deg
                    ? 'bg-[#22C55E] text-[#07140C] border-[#16A34A]'
                    : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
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
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#EF4444]/65 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-800 dark:text-[#FB7185]">
              2. Red Destination Mark
            </span>
            {renderTipBtn('red', 'Red Destination Mark')}
          </div>
          <span className="text-[9px] font-mono text-slate-600 dark:text-[#9CB0A3]">
            Click or Drag in 3D
          </span>
        </div>
        {openTip === 'red' && (
          <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#EF4444]/40 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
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
            <span className="text-slate-600 dark:text-[#9CB0A3]">Or Snap Red Pin to Prop Top</span>
            <select
              value={pinPlan.redTargetItemId ?? ''}
              onChange={(e) => {
                if (e.target.value) {
                  onSnapRedToPropTop(activeCharacter.id, e.target.value);
                }
              }}
              className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none"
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
        <div className="space-y-1.5 pt-1 border-t border-[#365B43]/50">
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
            <span className="text-slate-700 dark:text-[#DCE8DC]">
              Match Red &quot;F&quot; Facing
            </span>
            <span className="font-mono text-[#FB7185]">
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
            className="w-full accent-[#FF3B4E] cursor-pointer"
          />

          <div className="grid grid-cols-3 gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <label
                key={axis}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#365B43]"
              >
                <span className="text-[9px] font-black text-[#FB7185]">{axis}</span>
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
        </div>
      </div>

      {/* 3. GROUND PATH & LOCOMOTION STYLE */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-1">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] flex items-center gap-1">
            <Footprints size={12} />
            <span>3. Walk Path &amp; Motion Style</span>
          </div>
          {renderTipBtn('path', 'Walk Path & Motion Style')}
        </div>
        {openTip === 'path' && (
          <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#365B43]/70 text-[10px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
            Choose a <strong>Run</strong> or <strong>Walk</strong> style, then click{' '}
            <strong>+ Bend Path</strong> or drag yellow joints in 3D to steer around props.
            For <strong>Walk &amp; Sit</strong>, turn on <strong>Smooth Slowdown</strong> for a
            natural stop before pivoting onto the seat.
          </div>
        )}

        <div className="grid grid-cols-2 gap-1" {...hoverBind('pinWalkAndSit')}>
          {(
            [
              { id: 'sit', label: 'Walk & Sit', icon: Armchair },
              { id: 'stand', label: 'Walk & Stand', icon: Footprints },
            ] as { id: StoryPinEndAction; label: string; icon: typeof Armchair }[]
          ).map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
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
                  } else {
                    update({
                      endAction: 'sit',
                      anchorPart: pinPlan.anchorPart === 'feet' ? 'butt' : pinPlan.anchorPart,
                    });
                  }
                }}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  pinPlan.endAction === act.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                }`}
              >
                <Icon size={11} />
                <span>{act.label}</span>
              </button>
            );
          })}
        </div>

        <label className="block space-y-1 text-[10px] font-bold" {...hoverBind('pinLocomotionStyle')}>
          <span className="text-slate-600 dark:text-[#9CB0A3]">Locomotion Style</span>
          <select
            value={pinPlan.locomotionStyle}
            onChange={(e) =>
              update({ locomotionStyle: e.target.value as StoryPinLocomotionStyle })
            }
            className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none"
          >
            {PIN_LOCOMOTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {pinPlan.endAction === 'sit' && (
          <div className="space-y-1.5 pt-1 border-t border-[#365B43]/50">
            <div {...hoverBind('pinBackupBeforeSit')} className="space-y-1.5">
              <label className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer">
                <span className="text-slate-700 dark:text-[#DCE8DC]">
                  Turn &amp; Back Up Onto Seat
                </span>
                <input
                  type="checkbox"
                  checked={pinPlan.backupBeforeSit}
                  onChange={(e) => update({ backupBeforeSit: e.target.checked })}
                  className="accent-[#F3C454]"
                />
              </label>
              {pinPlan.backupBeforeSit && (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-slate-600 dark:text-[#9CB0A3]">Approach Clearance</span>
                    <span className="font-mono text-[#F59E0B]">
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
                    className="w-full accent-[#F59E0B] cursor-pointer"
                  />
                </div>
              )}
            </div>
            <label
              className="flex items-center justify-between gap-2 text-[10px] font-bold cursor-pointer"
              {...hoverBind('pinAutoDecelerate')}
            >
              <span className="text-slate-700 dark:text-[#DCE8DC]">
                Smooth Slowdown Before Seat
              </span>
              <input
                type="checkbox"
                checked={pinPlan.autoDecelerateToSit ?? true}
                onChange={(e) => update({ autoDecelerateToSit: e.target.checked })}
                className="accent-[#F3C454]"
              />
            </label>
            <label className="block space-y-1 text-[10px] font-bold" {...hoverBind('pinAutoSeatedPose')}>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Auto Seated Pose</span>
                {renderTipBtn('seatedPose', 'Auto Seated Pose')}
              </div>
              <select
                value={pinPlan.autoSeatedPreset ?? 'handsToLap'}
                onChange={(e) =>
                  update({ autoSeatedPreset: e.target.value as StoryPinAutoSeatedPreset })
                }
                className="w-full px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold focus:outline-none"
              >
                <option value="handsToLap">Hands on Lap</option>
                <option value="handsOnKnees">Hands on Knees</option>
                <option value="foldedHands">Folded Hands</option>
                <option value="recline">Relaxed Recline</option>
                <option value="upright">Sit Upright</option>
                <option value="none">None (Default Sit)</option>
              </select>
              {openTip === 'seatedPose' && (
                <div className="p-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#365B43]/70 text-[9.5px] font-normal leading-snug text-slate-700 dark:text-[#C4D6CA]">
                  Applies your chosen lap/hand preset strictly to the generated Sit clip (including
                  any tweaks you saved over it). Your arms still return cleanly to neutral afterward.
                </div>
              )}
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#365B43]/50" {...hoverBind('pinStartAndPace')}>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9CB0A3]">Start At</span>
              <span className="font-mono text-[#F3C454]">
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
              className="w-full accent-[#F3C454] cursor-pointer"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9CB0A3]">Pace</span>
              <span className="font-mono text-[#F3C454]">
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
              className="w-full accent-[#F3C454] cursor-pointer"
            />
          </div>
        </div>

        {/* Interactive Waypoints / Path Bend */}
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

        {/* Obstacle Action (Hop / Vault / Step Over / Go Around) */}
        {propsInScene.filter((p) => p.id !== pinPlan.redTargetItemId).length > 0 && (() => {
          const actionMode: StoryPinObstacleActionMode = pinPlan.obstacleActionMode ?? 'stepOver';
          const clearance = pinPlan.obstacleClearance ?? 0.16;
          return (
            <div className="space-y-1.5 pt-1.5 border-t border-[#365B43]/50">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-[#FACC15]">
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
                    update({
                      stepOverItemIds: detected,
                      ...(detected.length > 0 && !pinPlan.obstacleActionMode
                        ? { obstacleActionMode: 'hopOver' as StoryPinObstacleActionMode }
                        : {}),
                    });
                  }}
                  {...hoverBind('pinAutoDetectObstacles')}
                  className={`px-2 py-0.5 rounded text-[9px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                  title="Automatically detect objects/logs along the yellow path"
                >
                  Auto-Detect
                </button>
              </div>
              {openTip === 'obstacle' && (
                <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#FACC15]/40 text-[9.5px] leading-relaxed text-slate-700 dark:text-[#C4D6CA] space-y-0.5">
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
                  <div className="text-slate-600 dark:text-[#9CB0A3] pt-0.5">
                    Tip: Hit <strong>Auto-Detect</strong> first, then raise{' '}
                    <strong>Clearance</strong> (+0.20m–0.35m) if boots graze rough meshes.
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-1" {...hoverBind('pinObstacleAction')}>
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
              {actionMode !== 'goAround' && (
                <div className="space-y-0.5" {...hoverBind('pinObstacleClearance')}>
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-slate-600 dark:text-[#9CB0A3]">Clearance</span>
                    <span className="font-mono text-[#FACC15]">+{clearance.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.55}
                    step={0.02}
                    value={clearance}
                    onChange={(e) => update({ obstacleClearance: Number(e.target.value) })}
                    className="w-full accent-[#FACC15] cursor-pointer"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-1">
                {propsInScene
                  .filter((p) => p.id !== pinPlan.redTargetItemId)
                  .map((prop) => {
                    const selected = (pinPlan.stepOverItemIds ?? []).includes(prop.id);
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => {
                          const curIds = pinPlan.stepOverItemIds ?? [];
                          const nextIds = selected
                            ? curIds.filter((id) => id !== prop.id)
                            : [...curIds, prop.id];
                          update({ stepOverItemIds: nextIds });
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          selected
                            ? 'bg-[#FACC15] text-[#0B1710] border-[#EAB308]'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43] hover:border-[#FACC15]/60'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {prop.name}
                      </button>
                    );
                  })}
              </div>
              <p className="text-[9px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
                {actionMode === 'goAround'
                  ? 'Yellow path detours cleanly around the selected obstacle.'
                  : 'Yellow path arcs cleanly over selected obstacles with takeoff crouch, leg lift, and landing bend.'}
              </p>
            </div>
          );
        })()}
      </div>

      {/* 4. PROCESS / BAKE MOTION */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/80 dark:bg-[#0B1710] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#4ADE80]">
            4. Preview &amp; Bake Motion
          </span>
          {renderTipBtn('bake', 'Preview & Bake Motion')}
        </div>
        {openTip === 'bake' && (
          <div className="p-2 rounded-lg bg-[#E6F0E4] dark:bg-[#0F1C14] border border-[#365B43]/70 text-[9.5px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
            Click <strong>Process &amp; Bake Motion</strong> to write the full run, hop, slowdown,
            and sit clips onto the timeline. Use <strong>Jump to Final Pin Contact</strong> to
            zoom right to the seat and check alignment—if you tweak any pin or clearance, just bake
            again to refresh cleanly.
          </div>
        )}
        {previewSummary && (
          <div className="text-[10px] font-mono text-slate-700 dark:text-[#A7F3D0] space-y-0.5">
            <div>
              Path {previewSummary.walkLengthMeters.toFixed(2)}m · Walk{' '}
              {previewSummary.walkDurationSec.toFixed(1)}s + Settle{' '}
              {previewSummary.pivotBackupSec.toFixed(1)}s
            </div>
            {previewSummary.obstacleSpans.length > 0 && (() => {
              const modeLabels: Record<StoryPinObstacleActionMode, string> = {
                hopOver: 'Hop Over',
                vaultOver: 'Vault',
                stepOver: 'Step Over',
                goAround: 'Go Around',
              };
              const peakY = Math.max(...previewSummary.obstacleSpans.map((s) => s.peakY));
              return (
                <div className="text-[#FACC15]">
                  {previewSummary.obstacleSpans.length}{' '}
                  {modeLabels[previewSummary.obstacleActionMode]} arc
                  {previewSummary.obstacleSpans.length > 1 ? 's' : ''} · peak {peakY.toFixed(2)}m
                </div>
              );
            })()}
            {previewSummary.decelerationActive && (
              <div className="text-[#4ADE80]">
                Run → walk slowdown active before seat turn
              </div>
            )}
            {pinPlan.endAction === 'sit' && previewSummary.autoSeatedPreset !== 'none' && (() => {
              const presetLabels: Record<StoryPinAutoSeatedPreset, string> = {
                none: 'None',
                handsToLap: 'Hands on Lap',
                handsOnKnees: 'Hands on Knees',
                foldedHands: 'Folded Hands',
                recline: 'Relaxed Recline',
                upright: 'Sit Upright',
              };
              return (
                <div className="text-[#C4D6CA]">
                  Seated pose: {presetLabels[previewSummary.autoSeatedPreset]}
                </div>
              );
            })()}
            {pinPlan.endAction === 'sit' && Math.abs(previewSummary.seatedGroundSlopeDelta) > 0.08 && (
              <div className="text-[#F59E0B]">
                Sloped ground delta: {previewSummary.seatedGroundSlopeDelta >= 0 ? '+' : ''}
                {previewSummary.seatedGroundSlopeDelta.toFixed(2)}m at feet
              </div>
            )}
            {previewSummary.autoDetourWaypoint && (
              <div className="text-[#38BDF8]">
                Auto-detour active (routes around mesh — drag blue dot in 3D)
              </div>
            )}
            {previewSummary.recommendedSceneDurationSec > sceneState.duration && (
              <div className="text-[#F3C454]">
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
            className={`w-full py-2 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            <Sparkles size={14} />
            <span>Process &amp; Bake Motion</span>
          </button>
          <button
            type="button"
            onClick={() => onPreviewSeatContact(activeCharacter.id)}
            {...hoverBind('pinJumpFinalContact')}
            className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Bake if needed and jump playhead right to the seated end mark to inspect contact"
          >
            <Play size={11} />
            <span>Jump to Final Pin Contact</span>
          </button>
        </div>
      </div>
    </div>
  );
};

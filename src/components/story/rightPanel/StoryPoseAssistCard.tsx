import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Anchor,
  Camera,
  Eye,
  FlipHorizontal2,
  Footprints,
  KeyRound,
  Lock,
  Pin,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type {
  StoryLimbPinId,
  StoryPoseAssistSettings,
  StoryPoseIntentId,
  StoryRagdollMode,
  StorySceneItem,
} from '../../../types/maker';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  countLimbPinKeyframes,
  evaluateLimbPinsAtTime,
  getActiveTargetLayer,
} from '../storyLayerCurveHelpers';
import { isPuppetPoseSeatedOrReclined } from '../../../three/story/storySmartSnap';

export interface StoryPoseAssistCardProps {
  character: StorySceneItem;
  sceneItems: StorySceneItem[];
  playhead?: number;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onToggleLimbPin: (charId: string, pinId: StoryLimbPinId) => void;
  onKeyLimbPins?: (charId: string) => void;
  onUnpinAllLimbs: (charId: string) => void;
  onCaptureRagdollPose: (charId: string) => void;
  embedded?: boolean;
}

const INTENT_OPTIONS: { id: StoryPoseIntentId; label: string; tip: string }[] = [
  { id: 'neutral', label: 'Neutral', tip: 'Direct anatomical posing without directional bias' },
  { id: 'walk', label: 'Walk', tip: 'Dragging a foot engages opposite arm swing & pelvic twist' },
  { id: 'action', label: 'Action', tip: 'Dropping hips shifts into athletic crouch & guard arms' },
  { id: 'seated', label: 'Seated', tip: 'Lowering torso folds knees & brings arms toward lap' },
  { id: 'social', label: 'Social', tip: 'Soft contrapposto weight shift & relaxed shoulders' },
];

const PHYSICS_OPTIONS: { id: StoryRagdollMode; label: string; tip: string }[] = [
  { id: 'off', label: 'Off', tip: 'Direct keyframed & IK posing' },
  { id: 'settle', label: 'Settle', tip: 'Natural damped spring follow-through on movement' },
  { id: 'ragdoll', label: 'Ragdoll', tip: 'Gravity collapse — capture into an editable pose anytime' },
];

const LIMB_PINS: { id: StoryLimbPinId; label: string; isFoot: boolean }[] = [
  { id: 'leftFoot', label: 'L Foot', isFoot: true },
  { id: 'rightFoot', label: 'R Foot', isFoot: true },
  { id: 'leftHand', label: 'L Hand', isFoot: false },
  { id: 'rightHand', label: 'R Hand', isFoot: false },
];

const POLE_LIMBS: { id: StoryLimbPinId; label: string }[] = [
  { id: 'leftFoot', label: 'L Knee' },
  { id: 'rightFoot', label: 'R Knee' },
  { id: 'leftHand', label: 'L Elbow' },
  { id: 'rightHand', label: 'R Elbow' },
];

const POPOVER_WIDTH = 276;
const POPOVER_EST_HEIGHT = 410;
const VIEWPORT_MARGIN = 12;

export const StoryPoseAssistCard: React.FC<StoryPoseAssistCardProps> = ({
  character,
  sceneItems,
  playhead,
  onUpdateSceneItem,
  onToggleLimbPin,
  onKeyLimbPins,
  onUnpinAllLimbs,
  onCaptureRagdollPose,
  embedded = false,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const assist: StoryPoseAssistSettings = character.poseAssist ?? {};
  const intent: StoryPoseIntentId = assist.intent ?? 'neutral';
  const physicsMode: StoryRagdollMode = assist.physicsMode ?? 'off';
  const autoClavicle = assist.autoClavicle !== false;
  const naturalize = assist.naturalize ?? 0;
  const gazeTarget = assist.gazeTargetId || 'none';
  const showComDot = Boolean(assist.showBalanceDot);
  const showOnionSkin = Boolean(assist.onionSkin);
  const showMotionArc = Boolean(assist.motionArc);
  const poleTwist = assist.poleTwistDeg ?? {};
  const pins =
    typeof playhead === 'number'
      ? evaluateLimbPinsAtTime(character, playhead)
      : assist.pins ?? {};
  const pinKeyCount = countLimbPinKeyframes(character);

  const pinnedCount = LIMB_PINS.filter((p) => pins[p.id]?.pinned).length;
  const isNaturalLimits = character.puppetClamp !== false;
  const isAutoBalance = character.autoBalance !== false;
  const isFeetPlanted = character.keepFeetPlanted !== false;
  const isSeatedOrReclined = isPuppetPoseSeatedOrReclined(
    getActiveTargetLayer(character).puppetPose ?? character.puppetPose
  );

  const hasPolishOverrides =
    !autoClavicle ||
    naturalize > 0.01 ||
    gazeTarget !== 'none' ||
    showComDot ||
    showOnionSkin ||
    showMotionArc ||
    Object.values(poleTwist).some((v) => Math.abs(v ?? 0) > 0.5);

  const hasAnyOverride =
    !isNaturalLimits ||
    !isAutoBalance ||
    !isFeetPlanted ||
    intent !== 'neutral' ||
    physicsMode !== 'off' ||
    pinnedCount > 0 ||
    hasPolishOverrides;

  const patchAssist = useCallback(
    (patch: Partial<StoryPoseAssistSettings>) => {
      onUpdateSceneItem(character.id, {
        poseAssist: {
          ...(character.poseAssist ?? {}),
          ...patch,
        },
      });
    },
    [character.id, character.poseAssist, onUpdateSceneItem]
  );

  // Hover/click Polish popover state (opens to the left of the right inspector)
  const [polishOpen, setPolishOpen] = useState(false);
  const [polishPinned, setPolishPinned] = useState(false);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelH = panelRef.current?.offsetHeight ?? POPOVER_EST_HEIGHT;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 10;

    let left = rect.left - POPOVER_WIDTH - gap;
    if (left < VIEWPORT_MARGIN) {
      const rightCandidate = rect.right + gap;
      left =
        rightCandidate + POPOVER_WIDTH <= vw - VIEWPORT_MARGIN
          ? rightCandidate
          : Math.max(VIEWPORT_MARGIN, vw - POPOVER_WIDTH - VIEWPORT_MARGIN);
    }
    const centeredTop = rect.top + rect.height / 2 - panelH / 2;
    const top = Math.max(VIEWPORT_MARGIN, Math.min(vh - panelH - VIEWPORT_MARGIN, centeredTop));
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!polishOpen) return;
    updatePosition();
  }, [polishOpen, updatePosition]);

  useEffect(() => {
    if (!polishOpen) return;
    const handleReposition = () => updatePosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        clearTimers();
        setPolishPinned(false);
        setPolishOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearTimers();
        setPolishPinned(false);
        setPolishOpen(false);
      }
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [polishOpen, updatePosition, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const scheduleOpen = () => {
    clearTimers();
    if (polishOpen) return;
    openTimerRef.current = window.setTimeout(() => setPolishOpen(true), 120);
  };

  const scheduleClose = () => {
    clearTimers();
    if (polishPinned || isDraggingSlider) return;
    closeTimerRef.current = window.setTimeout(() => setPolishOpen(false), 190);
  };

  const handleResetAll = () => {
    onUpdateSceneItem(character.id, {
      puppetClamp: true,
      autoBalance: true,
      keepFeetPlanted: true,
      poseAssist: {
        intent: 'neutral',
        physicsMode: 'off',
        autoClavicle: true,
        naturalize: 0,
        gazeTargetId: null,
        showBalanceDot: false,
        onionSkin: false,
        motionArc: false,
        poleTwistDeg: {},
        pins: {},
      },
    });
  };

  const handleResetPolish = () => {
    patchAssist({
      autoClavicle: true,
      naturalize: 0,
      gazeTargetId: null,
      showBalanceDot: false,
      onionSkin: false,
      motionArc: false,
      poleTwistDeg: {},
    });
  };

  const gazeCandidates = sceneItems.filter(
    (it) => it.id !== character.id && (it.kind === 'character' || it.kind === 'object')
  );

  const polishPopover =
    polishOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Pose polish and guides"
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleClose}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: POPOVER_WIDTH,
              zIndex: 9999,
            }}
            className="rounded-xl p-3.5 backdrop-blur-md bg-[#F3F8F2]/95 dark:bg-[#0D1A13]/95 border border-[#365B43]/80 text-slate-900 dark:text-[#E8F2EA] shadow-xl shadow-black/30 space-y-3"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black tracking-tight">Pose Polish & Guides</div>
              <div className="flex items-center gap-1">
                {hasPolishOverrides && (
                  <button
                    type="button"
                    onClick={handleResetPolish}
                    title="Reset polish settings"
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-emerald-800/80 dark:text-[#9CB0A3] hover:text-emerald-950 dark:hover:text-[#F3C454] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    <RotateCcw size={10} />
                    <span>Reset</span>
                  </button>
                )}
                {polishPinned && (
                  <button
                    type="button"
                    onClick={() => {
                      clearTimers();
                      setPolishPinned(false);
                      setPolishOpen(false);
                    }}
                    aria-label="Close polish settings"
                    className="rounded-md p-1 text-emerald-800/70 dark:text-[#9CB0A3] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Auto-Clavicle & Naturalize */}
            <div className="space-y-2.5">
              <div
                {...hoverBind('poseAutoClavicle')}
                className="flex items-center justify-between gap-2"
              >
                <span className="text-[11px] font-bold opacity-90">Auto-Clavicle Lift</span>
                <button
                  type="button"
                  onClick={() => patchAssist({ autoClavicle: !autoClavicle })}
                  title="Automatically lifts the collarbone and chest slightly when raising hands overhead"
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition-colors ${
                    autoClavicle
                      ? 'bg-[#2BB673]/25 text-[#1A7F4D] dark:text-[#6EE7B7] border-[#2BB673]/70'
                      : 'bg-black/5 dark:bg-white/5 text-slate-500 dark:text-[#9CB0A3] border-[#365B43]/50'
                  }`}
                >
                  {autoClavicle ? 'On' : 'Off'}
                </button>
              </div>

              <div {...hoverBind('poseNaturalize')} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold opacity-90 inline-flex items-center gap-1">
                    <Sparkles size={11} className="text-[#D99B26] dark:text-[#F3C454]" />
                    <span>Naturalize / Relax</span>
                  </span>
                  <span className="font-mono tabular-nums text-[10px] opacity-75">
                    {Math.round(naturalize * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={naturalize}
                  onPointerDown={() => setIsDraggingSlider(true)}
                  onPointerUp={() => setIsDraggingSlider(false)}
                  onBlur={() => setIsDraggingSlider(false)}
                  onChange={(e) => patchAssist({ naturalize: Number(e.target.value) })}
                  className="w-full h-1.5 cursor-pointer accent-[#2BB673]"
                />
              </div>

              {/* Gaze Magnet */}
              <div {...hoverBind('poseGazeMagnet')} className="space-y-1">
                <label className="text-[11px] font-bold opacity-90 inline-flex items-center gap-1">
                  <Eye size={11} className="text-[#2BB673]" />
                  <span>Gaze / Look-At Magnet</span>
                </label>
                <select
                  value={gazeTarget}
                  onChange={(e) =>
                    patchAssist({ gazeTargetId: e.target.value === 'none' ? null : e.target.value })
                  }
                  className="w-full rounded-lg px-2 py-1 text-[11px] font-bold bg-[#E6F0E4] dark:bg-[#13241A] border border-[#365B43] text-slate-800 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454]"
                >
                  <option value="none">Off (Manual Head)</option>
                  <option value="camera">Active Camera</option>
                  {gazeCandidates.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border-t border-emerald-900/15 dark:border-white/10" />

            {/* Pole Twist Aim (Knee & Elbow Swivel) */}
            <div {...hoverBind('posePoleTwist')} className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <div className="text-[10px] font-black uppercase tracking-wider opacity-70">
                  Knee & Elbow Aim
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      patchAssist({
                        poleTwistDeg: {
                          ...poleTwist,
                          rightFoot: -(poleTwist.leftFoot ?? 0),
                          rightHand: -(poleTwist.leftHand ?? 0),
                        },
                      })
                    }
                    title="Apply Mirror from Left knee & elbow to Right (symmetrical)"
                    className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 hover:bg-[#F3C454]/25 border border-[#365B43]/50 text-[8.5px] font-extrabold inline-flex items-center gap-0.5"
                  >
                    <FlipHorizontal2 size={8} />
                    <span>L→R</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchAssist({
                        poleTwistDeg: {
                          ...poleTwist,
                          leftFoot: -(poleTwist.rightFoot ?? 0),
                          leftHand: -(poleTwist.rightHand ?? 0),
                        },
                      })
                    }
                    title="Apply Mirror from Right knee & elbow to Left (symmetrical)"
                    className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 hover:bg-[#F3C454]/25 border border-[#365B43]/50 text-[8.5px] font-extrabold inline-flex items-center gap-0.5"
                  >
                    <FlipHorizontal2 size={8} />
                    <span>R→L</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {POLE_LIMBS.map((limb) => {
                  const val = poleTwist[limb.id] ?? 0;
                  return (
                    <div key={limb.id} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold opacity-85">{limb.label}</span>
                        <span className="font-mono tabular-nums opacity-70">
                          {val > 0 ? `+${Math.round(val)}°` : `${Math.round(val)}°`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={5}
                        value={val}
                        onPointerDown={() => setIsDraggingSlider(true)}
                        onPointerUp={() => setIsDraggingSlider(false)}
                        onBlur={() => setIsDraggingSlider(false)}
                        onChange={(e) =>
                          patchAssist({
                            poleTwistDeg: {
                              ...poleTwist,
                              [limb.id]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full h-1 cursor-pointer accent-[#F3C454]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-emerald-900/15 dark:border-white/10" />

            {/* Viewport Visual Guides */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider opacity-70">
                3D Viewport Guides
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  {...hoverBind('poseGuideCom')}
                  onClick={() => patchAssist({ showBalanceDot: !showComDot })}
                  title="Show Center-of-Mass balance dot on the floor (emerald when balanced, amber when leaning)"
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                    showComDot
                      ? 'bg-[#2BB673]/25 text-[#1A7F4D] dark:text-[#6EE7B7] border-[#2BB673]'
                      : 'bg-black/5 dark:bg-white/5 text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/50 hover:border-[#2BB673]/60'
                  }`}
                >
                  CoM Dot
                </button>
                <button
                  type="button"
                  {...hoverBind('poseGuideGhosts')}
                  onClick={() => patchAssist({ onionSkin: !showOnionSkin })}
                  title="Show previous (blue) & next (gold) keyframe ghost silhouettes in the 3D scene"
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                    showOnionSkin
                      ? 'bg-[#38BDF8]/20 text-sky-900 dark:text-[#7DD3FC] border-[#38BDF8]/70'
                      : 'bg-black/5 dark:bg-white/5 text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/50 hover:border-[#38BDF8]/60'
                  }`}
                >
                  Ghosts
                </button>
                <button
                  type="button"
                  {...hoverBind('poseGuideArc')}
                  onClick={() => patchAssist({ motionArc: !showMotionArc })}
                  title="Show 3D motion arc trail tracing the character across keyframes"
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                    showMotionArc
                      ? 'bg-[#F3C454]/25 text-amber-950 dark:text-[#F3C454] border-[#F3C454]/80'
                      : 'bg-black/5 dark:bg-white/5 text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/50 hover:border-[#F3C454]/60'
                  }`}
                >
                  Arc
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div
      className={
        embedded
          ? 'group/pose-assist space-y-2.5'
          : 'group/pose-assist p-2.5 rounded-xl bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5'
      }
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        {embedded ? (
          <div
            {...hoverBind('poseAssistCard')}
            className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3] truncate cursor-help"
          >
            Full-Body IK &amp; Physics
          </div>
        ) : (
          <div
            {...hoverBind('poseAssistCard')}
            className="flex items-center gap-1.5 min-w-0 cursor-help"
          >
            <Anchor size={12} className="text-[#2BB673] shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-[#DCE8DC] truncate">
              Pose Assist
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {hasAnyOverride && (
            <button
              type="button"
              onClick={handleResetAll}
              title="Reset Pose Assist to natural defaults"
              aria-label="Reset Pose Assist"
              className="opacity-0 group-hover/pose-assist:opacity-100 focus-visible:opacity-100 transition-opacity p-1 rounded-md text-slate-500 dark:text-[#9CB0A3] hover:text-[#F3C454] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <RotateCcw size={11} />
            </button>
          )}
          <button
            ref={triggerRef}
            type="button"
            aria-label="Open Pose Polish and 3D Guides"
            aria-expanded={polishOpen}
            aria-haspopup="dialog"
            title="Hover or click for Auto-Clavicle, Gaze Magnet, Naturalize, Knee/Elbow Aim & 3D Guides"
            onMouseEnter={() => {
              hoverBind('posePolishPopover').onMouseEnter();
              scheduleOpen();
            }}
            onMouseLeave={() => {
              hoverBind('posePolishPopover').onMouseLeave();
              scheduleClose();
            }}
            onClick={(e) => {
              e.stopPropagation();
              clearTimers();
              if (polishOpen && polishPinned) {
                setPolishPinned(false);
                setPolishOpen(false);
              } else {
                setPolishPinned(true);
                setPolishOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold transition-colors ${
              polishOpen || hasPolishOverrides
                ? 'bg-[#2BB673]/20 text-emerald-950 dark:text-[#6EE7B7] ring-1 ring-[#2BB673]/60'
                : 'bg-emerald-950/[0.06] dark:bg-white/[0.06] text-emerald-900/90 dark:text-[#C8DCD0] hover:bg-[#2BB673]/15'
            }`}
          >
            <SlidersHorizontal size={10} />
            <span>Polish</span>
          </button>
          {polishPopover}
        </div>
      </div>

      {/* 1. Bipedal Joint Limits Switch */}
      <div
        {...hoverBind('poseJointLimits')}
        className="flex items-center justify-between gap-2"
      >
        <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
          Joint Limits
        </span>
        <div className="inline-flex rounded-lg p-0.5 bg-[#C3D7C0]/70 dark:bg-[#13241A] border border-[#365B43]">
          <button
            type="button"
            onClick={() => onUpdateSceneItem(character.id, { puppetClamp: true })}
            title="Natural: Enforces realistic human bipedal joint bounds (one-way knees & elbows)"
            className={`px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 transition-colors ${
              isNaturalLimits
                ? 'bg-[#2BB673] text-[#111B15] shadow-sm'
                : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Lock size={9} />
            <span>Natural</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateSceneItem(character.id, { puppetClamp: false })}
            title="Free: Unlocks all joint limits for stylized or extreme poses"
            className={`px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 transition-colors ${
              !isNaturalLimits
                ? 'bg-[#F3C454] text-[#171C18] shadow-sm'
                : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Unlock size={9} />
            <span>Free</span>
          </button>
        </div>
      </div>

      {/* 2. World-Space Limb Pins */}
      <div {...hoverBind('poseLimbPins')} className="space-y-1">
        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <span className="font-bold text-slate-600 dark:text-[#9CB0A3]">
            Pin Limbs in World
          </span>
          <div className="flex items-center gap-1.5">
            {pinnedCount > 0 && (
              <button
                type="button"
                onClick={() => onUnpinAllLimbs(character.id)}
                title="Release all world-space limb pins"
                className="text-[10px] font-bold text-amber-700 dark:text-[#F3C454] hover:underline"
              >
                Unpin ({pinnedCount})
              </button>
            )}
            {onKeyLimbPins && (
              <button
                type="button"
                onClick={() => onKeyLimbPins(character.id)}
                title="Record current L/R Foot & Hand lock states to the timeline at the playhead"
                className="px-1.5 py-0.5 rounded bg-[#F3C454]/20 hover:bg-[#F3C454] text-amber-800 dark:text-[#F3C454] hover:text-[#171C18] border border-[#F3C454]/60 text-[9.5px] font-extrabold inline-flex items-center gap-0.5 transition-colors whitespace-nowrap"
              >
                <KeyRound size={8.5} />
                <span>{pinKeyCount > 0 ? `Key (${pinKeyCount})` : 'Key'}</span>
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {LIMB_PINS.map((limb) => {
            const active = Boolean(pins[limb.id]?.pinned);
            return (
              <button
                key={limb.id}
                type="button"
                onClick={() => onToggleLimbPin(character.id, limb.id)}
                title={
                  active
                    ? `Unpin ${limb.label} (currently locked in world space)`
                    : `Pin ${limb.label} at its current world spot so hips & torso pivot around it`
                }
                className={`py-1 px-1 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? limb.isFoot
                      ? 'bg-[#2BB673] text-[#111B15] border-[#111B15]/40'
                      : 'bg-[#F3C454] text-[#171C18] border-[#171C18]/40'
                    : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#F3C454]'
                }`}
              >
                <Pin size={9} className={active ? 'rotate-45' : 'opacity-55'} />
                <span>{limb.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Pose Intent Bias */}
      <div {...hoverBind('poseIntent')} className="space-y-1">
        <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
          Pose Intent
        </div>
        <div className="grid grid-cols-5 gap-0.5 p-0.5 rounded-lg bg-[#C3D7C0]/70 dark:bg-[#13241A] border border-[#365B43]">
          {INTENT_OPTIONS.map((opt) => {
            const active = intent === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.tip}
                onClick={() => patchAssist({ intent: opt.id })}
                className={`py-1 rounded-md text-[9.5px] font-black transition-colors ${
                  active
                    ? 'bg-[#F3C454] text-[#171C18] shadow-sm'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-[#DCE8DC]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Balance, Grounding & Physics Assist */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          {...hoverBind('poseAutoBalance')}
          onClick={() =>
            onUpdateSceneItem(character.id, { autoBalance: !isAutoBalance })
          }
          title={
            isSeatedOrReclined
              ? 'Paused automatically while sitting or lying down; resumes when standing'
              : "Counter-balance upper torso over the character's support base"
          }
          className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
            isSeatedOrReclined
              ? 'opacity-55 bg-[#E6F0E4]/55 dark:bg-[#132219] text-slate-500 dark:text-[#8CA896] border-[#365B43]/60'
              : isAutoBalance
              ? 'bg-[#2BB673]/20 text-[#1A7F4D] dark:text-[#6EE7B7] border-[#2BB673]'
              : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70'
          }`}
        >
          <Scale size={11} />
          <span>Auto-Balance</span>
        </button>

        <button
          type="button"
          {...hoverBind('poseFeetPlanted')}
          onClick={() =>
            onUpdateSceneItem(character.id, { keepFeetPlanted: !isFeetPlanted })
          }
          title={
            isSeatedOrReclined
              ? 'Standing foot-lock pauses automatically while sitting or lying down so legs stay relaxed'
              : 'Keep feet grounded on the floor and fold knees naturally when lowering hips'
          }
          className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
            isSeatedOrReclined && isFeetPlanted
              ? 'bg-[#E6F0E4]/65 dark:bg-[#132219] text-slate-600 dark:text-[#9CC7AA] border-[#365B43]/80'
              : isFeetPlanted
              ? 'bg-[#2BB673]/20 text-[#1A7F4D] dark:text-[#6EE7B7] border-[#2BB673]'
              : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70'
          }`}
        >
          <Footprints size={11} />
          <span>{isSeatedOrReclined && isFeetPlanted ? 'Grounded' : 'Feet Planted'}</span>
        </button>
      </div>

      {/* Physics Mode Switch */}
      <div
        {...hoverBind('posePhysicsMode')}
        className="flex items-center justify-between gap-2 pt-0.5"
      >
        <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
          Physics
        </span>
        <div className="inline-flex rounded-lg p-0.5 bg-[#C3D7C0]/70 dark:bg-[#13241A] border border-[#365B43]">
          {PHYSICS_OPTIONS.map((opt) => {
            const active = physicsMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.tip}
                onClick={() => patchAssist({ physicsMode: opt.id })}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black transition-colors ${
                  active
                    ? opt.id === 'ragdoll'
                      ? 'bg-[#F59E0B] text-[#171C18] shadow-sm'
                      : opt.id === 'settle'
                      ? 'bg-[#2BB673] text-[#111B15] shadow-sm'
                      : 'bg-[#E6F0E4] dark:bg-[#23382B] text-slate-900 dark:text-[#DCE8DC]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contextual Ragdoll Bake Button (only appears when Ragdoll is live) */}
      {physicsMode === 'ragdoll' && (
        <button
          type="button"
          {...hoverBind('poseCaptureRagdoll')}
          onClick={() => onCaptureRagdollPose(character.id)}
          title="Freeze the live Ragdoll collapse directly into editable joints & keyframes"
          className="w-full py-1.5 px-2.5 rounded-lg bg-[#F3C454] hover:bg-[#F7D275] text-[#171C18] border border-[#171C18]/40 text-[11px] font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
        >
          <Camera size={12} />
          <span>Capture Ragdoll Pose</span>
        </button>
      )}
    </div>
  );
};

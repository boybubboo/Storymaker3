import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  Hand,
  Info,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  StoryMotionChainStep,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  buildGestureOverlayStep,
  findGestureOverlayOverlap,
  getActiveGestureOverlays,
  STORY_QUICK_GESTURE_OVERLAYS,
  type StoryGestureOverlayPreset,
} from '../storyGestureHelpers';

interface StoryGestureOverlaysCardProps {
  sceneState: StorySceneState;
  sceneItem: StorySceneItem;
  playhead: number;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onUpdateMotionStep?: (
    itemId: string,
    stepId: string,
    patch: Partial<StoryMotionChainStep>
  ) => void;
  onJumpToTime?: (tNorm: number) => void;
  defaultCollapsed?: boolean;
  isOpen?: boolean;
  onToggleOpen?: () => void;
}

export const StoryGestureOverlaysCard: React.FC<StoryGestureOverlaysCardProps> = ({
  sceneState,
  sceneItem,
  playhead,
  onUpdateSceneItem,
  onUpdateMotionStep,
  onJumpToTime,
  defaultCollapsed = false,
  isOpen: controlledOpen,
  onToggleOpen,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const collapsed = controlledOpen !== undefined ? !controlledOpen : internalCollapsed;
  const toggleCollapsed = onToggleOpen ?? (() => setInternalCollapsed((v) => !v));
  const [showTips, setShowTips] = useState(false);
  const [maskMode, setMaskMode] = useState<'armsOnly' | 'upperBody'>('armsOnly');
  const [durationSec, setDurationSec] = useState(2.2);
  const [strength, setStrength] = useState(0.95);
  const [blendSec, setBlendSec] = useState(0.28);
  const [mirror, setMirror] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const safeDur = Math.max(0.5, sceneState.duration || 8);

  const activeOverlays = useMemo(
    () => getActiveGestureOverlays(sceneItem.motionChain),
    [sceneItem.motionChain]
  );

  const previewOverlap = useMemo(() => {
    const startNorm = Math.min(0.96, Math.max(0, playhead));
    const durNorm = Math.min(Math.max(0.04, durationSec / safeDur), Math.max(0.04, 1 - startNorm));
    return findGestureOverlayOverlap(sceneItem.motionChain, startNorm, durNorm);
  }, [durationSec, playhead, safeDur, sceneItem.motionChain]);

  const handleAddGesture = (preset: StoryGestureOverlayPreset) => {
    const step = buildGestureOverlayStep(preset, {
      id: `gest_${uid()}`,
      playhead,
      sceneDurationSec: safeDur,
      durationSec,
      mask: maskMode,
      strength,
      mirror,
      blendSec,
    });
    const nextChain = [...(sceneItem.motionChain ?? []), step];
    onUpdateSceneItem(sceneItem.id, { motionChain: nextChain });

    const sSec = ((step.startTime ?? 0) * safeDur).toFixed(1);
    const eSec = (((step.startTime ?? 0) + (step.durationNorm ?? 0.2)) * safeDur).toFixed(1);
    setFeedback(`✓ Added "${step.label}" (${sSec}s–${eSec}s) · blends back to neutral`);
    setTimeout(() => setFeedback(null), 3200);
  };

  const handleRemoveOverlay = (stepId: string) => {
    const nextChain = (sceneItem.motionChain ?? []).filter((s) => s.id !== stepId);
    onUpdateSceneItem(sceneItem.id, { motionChain: nextChain });
  };

  const handleToggleOverlayMask = (step: StoryMotionChainStep) => {
    const nextMask: 'armsOnly' | 'upperBody' =
      step.bodyMask === 'armsOnly' ? 'upperBody' : 'armsOnly';
    if (onUpdateMotionStep) {
      onUpdateMotionStep(sceneItem.id, step.id, { bodyMask: nextMask });
    } else {
      const nextChain = (sceneItem.motionChain ?? []).map((s) =>
        s.id === step.id ? { ...s, bodyMask: nextMask } : s
      );
      onUpdateSceneItem(sceneItem.id, { motionChain: nextChain });
    }
  };

  const handleToggleOverlayMirror = (step: StoryMotionChainStep) => {
    const nextMirror = !step.mirror;
    if (onUpdateMotionStep) {
      onUpdateMotionStep(sceneItem.id, step.id, { mirror: nextMirror });
    } else {
      const nextChain = (sceneItem.motionChain ?? []).map((s) =>
        s.id === step.id ? { ...s, mirror: nextMirror } : s
      );
      onUpdateSceneItem(sceneItem.id, { motionChain: nextChain });
    }
  };

  return (
    <div
      className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5"
      {...hoverBind('gestureOverlaysSection')}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
              activeOverlays.length > 0
                ? 'bg-[#2BB673] shadow-[0_0_6px_rgba(43,182,115,0.7)]'
                : 'bg-[#365B43]/60'
            }`}
            title={activeOverlays.length > 0 ? `${activeOverlays.length} active overlay(s)` : 'None added yet'}
          />
          <Sparkles size={12} className="text-[#365B43] dark:text-[#F3C454] shrink-0" />
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
            Gesture Overlays
          </span>
          {activeOverlays.length > 0 && (
            <span className="text-[10px] font-bold text-emerald-700 dark:text-[#6EE7B7] shrink-0">
              {activeOverlays.length} active
            </span>
          )}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowTips((v) => !v)}
            className={`p-1 rounded-lg border transition-colors ${
              showTips
                ? 'bg-[#F3C454]/20 border-[#F3C454] text-[#D99B26] dark:text-[#F3C454]'
                : 'border-transparent text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454]'
            }`}
            title="Show tips for Quick Gesture Overlays"
            aria-label="Show gesture overlay tips"
          >
            <Info size={12} />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="p-1 rounded-lg text-slate-600 dark:text-[#9CB0A3] hover:text-[#F3C454] transition-colors"
            title={collapsed ? 'Expand gesture overlays' : 'Collapse gesture overlays'}
          >
            {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>
      </div>

      {showTips && !collapsed && (
        <div className="p-2 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#13241A] border border-[#F3C454]/60 text-[10px] leading-relaxed text-slate-700 dark:text-[#CFE0D4] space-y-1">
          <p className="font-bold text-emerald-950 dark:text-[#F3C454]">
            Tip: Layer gestures after blocking &amp; dialogue
          </p>
          <p>
            Scrub to any word or reaction beat, pick <strong>Arms Only</strong> (keeps seated spine
            locked) or <strong>Upper Body</strong> (adds gentle chest motion), then tap a gesture.
            Every clip automatically fades back to neutral so arms never get stuck.
          </p>
          <p>
            Use <strong>Mirror L/R</strong> for two-character shots so each friend gestures with
            their camera-facing hand.
          </p>
        </div>
      )}

      {!collapsed && (
        <div className="space-y-2">
          {/* Quick Tuning Bar */}
          <div className="p-2 rounded-xl bg-[#E6F0E4]/80 dark:bg-[#15251B]/90 border border-[#365B43]/70 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <div
                className="flex-1 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#C3D7C0]/60 dark:bg-[#0F1C14] border border-[#365B43]/70"
                {...hoverBind('gestureMaskMode')}
              >
                <button
                  type="button"
                  onClick={() => setMaskMode('armsOnly')}
                  className={`py-1 rounded text-[9.5px] font-extrabold transition-colors ${
                    maskMode === 'armsOnly'
                      ? 'bg-[#F3C454] text-[#171C18]'
                      : 'text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  Arms Only
                </button>
                <button
                  type="button"
                  onClick={() => setMaskMode('upperBody')}
                  className={`py-1 rounded text-[9.5px] font-extrabold transition-colors ${
                    maskMode === 'upperBody'
                      ? 'bg-[#F3C454] text-[#171C18]'
                      : 'text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  Upper Body
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMirror((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[9.5px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  mirror ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
                {...hoverBind('gestureMirror')}
              >
                <FlipHorizontal2 size={10} />
                <span>Mirror</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-0.5 text-[9.5px] font-bold" {...hoverBind('gestureDuration')}>
                <div className="flex items-center justify-between text-slate-700 dark:text-[#DCE8DC]">
                  <span>Length</span>
                  <span className="font-mono text-[#8B5E00] dark:text-[#F3C454]">
                    {durationSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={5.0}
                  step={0.1}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full accent-[#F3C454] cursor-pointer"
                />
              </label>

              <label className="space-y-0.5 text-[9.5px] font-bold" {...hoverBind('gestureStrength')}>
                <div className="flex items-center justify-between text-slate-700 dark:text-[#DCE8DC]">
                  <span>Strength</span>
                  <span className="font-mono text-[#8B5E00] dark:text-[#F3C454]">
                    {strength.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.4}
                  step={0.05}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                  className="w-full accent-[#F3C454] cursor-pointer"
                />
              </label>

              <label className="space-y-0.5 text-[9.5px] font-bold" {...hoverBind('gestureFade')}>
                <div className="flex items-center justify-between text-slate-700 dark:text-[#DCE8DC]">
                  <span>Fade</span>
                  <span className="font-mono text-[#8B5E00] dark:text-[#F3C454]">
                    {blendSec.toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.12}
                  max={0.6}
                  step={0.02}
                  value={blendSec}
                  onChange={(e) => setBlendSec(Number(e.target.value))}
                  className="w-full accent-[#F3C454] cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* 1-Click Gesture Grid */}
          <div className="space-y-1" {...hoverBind('gesturePresetButtons')}>
            <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
              <span className="inline-flex items-center gap-1">
                <Hand size={10} className="text-[#365B43] dark:text-[#F3C454]" />
                <span>Add at Playhead ({(playhead * safeDur).toFixed(1)}s)</span>
              </span>
              <span className="font-normal normal-case">Auto blend-back</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {STORY_QUICK_GESTURE_OVERLAYS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleAddGesture(preset)}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold truncate ${EMBOSSED_TAB_BASE} ${
                    preset.defaultMask === 'upperBody' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                  } hover:border-[#F3C454]`}
                  title={`${preset.label}: ${preset.summary}`}
                >
                  {preset.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {previewOverlap && (
            <div className="text-[9.5px] font-semibold text-amber-900 dark:text-amber-300 bg-amber-500/15 px-2 py-1 rounded-lg border border-amber-500/35">
              Heads up: overlaps &ldquo;{previewOverlap.label}&rdquo; — both will blend softly, or scrub past it for a cleaner beat.
            </div>
          )}

          {feedback && (
            <div className="text-[9.5px] font-bold text-emerald-900 dark:text-[#F3C454] bg-emerald-500/15 dark:bg-emerald-950/50 px-2 py-1 rounded-lg border border-emerald-500/30 text-center">
              {feedback}
            </div>
          )}

          {/* Active Gesture Overlays List */}
          {activeOverlays.length > 0 && (
            <div
              className="pt-1.5 border-t border-[#365B43]/50 space-y-1"
              {...hoverBind('gestureActiveList')}
            >
              <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
                <span>Active Gestures ({activeOverlays.length})</span>
                <span className="font-normal normal-case">Click to jump</span>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                {activeOverlays.map((ov) => {
                  const sNorm = ov.startTime ?? 0;
                  const dNorm = ov.durationNorm ?? 0.2;
                  const sSec = (sNorm * safeDur).toFixed(1);
                  const eSec = ((sNorm + dNorm) * safeDur).toFixed(1);
                  const isHere = playhead >= sNorm && playhead <= sNorm + dNorm;
                  return (
                    <div
                      key={ov.id}
                      className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10px] transition-colors ${
                        isHere
                          ? 'bg-[#F3C454]/15 border-[#F3C454] text-slate-900 dark:text-white'
                          : 'bg-[#E6F0E4]/65 dark:bg-[#13241A] border-[#365B43]/70 text-slate-800 dark:text-[#DCE8DC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToTime?.(Math.min(1, sNorm + dNorm * 0.35))}
                        className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                        title="Jump playhead into this gesture overlay"
                      >
                        <span className="font-extrabold truncate">{ov.label}</span>
                        <span className="font-mono text-[9px] text-slate-600 dark:text-[#9CB0A3] shrink-0">
                          {sSec}–{eSec}s
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleOverlayMask(ov)}
                        className="px-1 py-0.5 rounded bg-[#C3D7C0]/70 dark:bg-[#0F1C14] border border-[#365B43] text-[8.5px] font-black uppercase hover:border-[#F3C454] shrink-0"
                        title="Switch between Arms Only and Upper Body mask"
                      >
                        {ov.bodyMask === 'armsOnly' ? 'Arms' : 'Upper'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleOverlayMirror(ov)}
                        className={`p-0.5 rounded border shrink-0 ${
                          ov.mirror
                            ? 'bg-[#F3C454]/25 border-[#F3C454] text-[#D99B26] dark:text-[#F3C454]'
                            : 'border-transparent text-slate-500 dark:text-[#9CB0A3] hover:text-[#F3C454]'
                        }`}
                        title={ov.mirror ? 'Mirrored L/R (click to un-mirror)' : 'Mirror L/R'}
                      >
                        <FlipHorizontal2 size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveOverlay(ov.id)}
                        className="p-0.5 rounded text-rose-600/80 dark:text-rose-400/80 hover:text-rose-500 shrink-0"
                        title="Remove this gesture overlay"
                      >
                        <Trash2 size={11} />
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
  );
};

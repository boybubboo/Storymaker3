import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Clapperboard,
  FileText,
  Film,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CoreMotionSlotBinding,
  CustomMotionPreset,
  StorySceneState,
  StoryScriptActionOverride,
  StoryStoryboardDraft,
  StoryStoryboardShot,
} from '../../../types/maker';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { STORY_EXPRESSION_PRESETS, STORY_MOTION_PRESETS } from '../storyHelpers';
import {
  analyzeScriptActions,
  detectCastAndPropsInScript,
} from '../storyScriptChecker';
import { generateStoryboardFromScript } from '../storyStoryboarder';
import type { StageSenseScannedTarget } from '../storyStageSense';

interface StoryLeftStoryboardTabProps {
  sceneState: StorySceneState;
  draft: StoryStoryboardDraft;
  selectedShotId: string | null;
  onUpdateDraft: (next: StoryStoryboardDraft) => void;
  onSelectShot: (shotId: string) => void;
  onAndAction: () => void;
  autoStageOnGenerate?: boolean;
  onToggleAutoStageOnGenerate?: () => void;
  onFocusCamLookTimeline?: () => void;
  coreMotionBindings?: Record<string, CoreMotionSlotBinding>;
  customMotionLibrary?: CustomMotionPreset[];
  onOpenMotionChart?: () => void;
  stageSenseTargets?: StageSenseScannedTarget[];
}

const SAMPLE_SCRIPT = `Our hero strolls into the clearing, looking around with a curious smirk.
Suddenly he spots something shiny and gasps in surprise!
He laughs, waves warmly toward the camera, and says: "Well, that wasn't part of the plan!"`;

export const StoryLeftStoryboardTab: React.FC<StoryLeftStoryboardTabProps> = ({
  sceneState,
  draft,
  selectedShotId,
  onUpdateDraft,
  onSelectShot,
  onAndAction,
  autoStageOnGenerate = true,
  onToggleAutoStageOnGenerate,
  onFocusCamLookTimeline,
  coreMotionBindings,
  customMotionLibrary,
  onOpenMotionChart,
  stageSenseTargets = [],
}) => {
  const [subTab, setSubTab] = useState<'script' | 'check' | 'board'>(
    draft.shots.length > 0 ? 'board' : 'script'
  );
  const [isGenerating, setIsGenerating] = useState(false);

  const sceneCharacters = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'character'),
    [sceneState.items]
  );
  const sceneProps = useMemo(
    () => sceneState.items.filter((i) => i.kind === 'object' && i.visible),
    [sceneState.items]
  );

  const autoDetected = useMemo(
    () => detectCastAndPropsInScript(draft.scriptText, sceneState),
    [draft.scriptText, sceneState]
  );

  const activeCharIds = draft.selectedCharacterIds ?? autoDetected.characterIds;
  const activePropIds = draft.selectedPropIds ?? autoDetected.propIds;

  const checkReport = useMemo(
    () =>
      analyzeScriptActions({
        scriptText: draft.scriptText,
        sceneState,
        selectedCharacterIds: activeCharIds,
        selectedPropIds: activePropIds,
        coreMotionBindings,
        customMotionLibrary,
        actionOverrides: draft.actionOverrides,
      }),
    [
      draft.scriptText,
      sceneState,
      activeCharIds,
      activePropIds,
      coreMotionBindings,
      customMotionLibrary,
      draft.actionOverrides,
    ]
  );

  const toggleSelectedChar = (charId: string) => {
    const cur = new Set(activeCharIds);
    if (cur.has(charId)) {
      if (cur.size > 1) cur.delete(charId);
    } else {
      cur.add(charId);
    }
    onUpdateDraft({ ...draft, selectedCharacterIds: Array.from(cur) });
  };

  const toggleSelectedProp = (propId: string) => {
    const cur = new Set(activePropIds);
    if (cur.has(propId)) cur.delete(propId);
    else cur.add(propId);
    onUpdateDraft({ ...draft, selectedPropIds: Array.from(cur) });
  };

  const updateActionOverride = (
    beatIndex: number,
    patch: Partial<StoryScriptActionOverride>
  ) => {
    const nextOverrides: Record<number, StoryScriptActionOverride> = {
      ...(draft.actionOverrides ?? {}),
      [beatIndex]: {
        ...(draft.actionOverrides?.[beatIndex] ?? { beatIndex }),
        ...patch,
        beatIndex,
      },
    };
    onUpdateDraft({ ...draft, actionOverrides: nextOverrides });
  };

  const handleRunCheck = () => {
    if (!draft.scriptText.trim()) return;
    onUpdateDraft({
      ...draft,
      selectedCharacterIds: activeCharIds,
      selectedPropIds: activePropIds,
      checkedScriptText: draft.scriptText,
    });
    setSubTab('check');
  };

  const handleGenerateStoryboard = async () => {
    const trimmed = draft.scriptText.trim();
    if (!trimmed) return;
    setIsGenerating(true);
    try {
      const res = await generateStoryboardFromScript(trimmed, sceneState, {
        coreMotionBindings,
        customMotionLibrary,
        selectedCharacterIds: activeCharIds,
        selectedPropIds: activePropIds,
        actionOverrides: draft.actionOverrides,
        stageSenseTargets,
      });
      onUpdateDraft({
        ...draft,
        scriptText: draft.scriptText,
        shots: res.shots,
        generatedBy: res.usedAi ? 'ai' : 'local',
        lastNote: res.note,
        selectedCharacterIds: activeCharIds,
        selectedPropIds: activePropIds,
        checkedScriptText: draft.scriptText,
      });
      setSubTab('board');
      if (res.shots[0]) {
        onSelectShot(res.shots[0].id);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const formatFraming = (f: StoryStoryboardShot['cameraFraming']): string => {
    switch (f) {
      case 'establishing':
        return 'Est.';
      case 'wide':
        return 'Wide';
      case 'medium':
        return 'Med';
      case 'mcu':
        return 'MCU';
      case 'closeup':
        return 'CU';
      case 'extremeCloseup':
        return 'ECU';
      case 'lowAngle':
        return 'Low';
      default:
        return f;
    }
  };

  const formatMove = (shot: StoryStoryboardShot): string => {
    const move = shot.cameraMove ?? (shot.cameraFollow ? 'follow' : 'static');
    switch (move) {
      case 'follow':
        return 'Follow';
      case 'pushIn':
        return 'Push In';
      case 'pullOut':
        return 'Pull Out';
      default:
        return 'Static';
    }
  };

  const moveShot = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.shots.length) return;
    const next = [...draft.shots];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onUpdateDraft({ ...draft, shots: next });
  };

  const deleteShot = (shotId: string) => {
    const next = draft.shots.filter((s) => s.id !== shotId);
    onUpdateDraft({ ...draft, shots: next });
  };

  const addBlankShot = () => {
    const chars = sceneState.items.filter((i) => i.kind === 'character');
    const c = chars[0] ?? null;
    const newShot: StoryStoryboardShot = {
      id: `shot_${uid()}`,
      title: `Shot ${draft.shots.length + 1} · New Beat`,
      beatSummary: 'Character reacts and holds pose',
      durationSec: 2.5,
      characterId: c?.id ?? null,
      characterName: c?.name ?? 'Character',
      motionPresetId: 'mot_idle',
      motionSpeed: 1.0,
      expressionId: 'neutral',
      cameraFraming: 'medium',
      cameraSide: 'front',
      cameraFollow: false,
      lookAtTargetName: 'camera',
    };
    onUpdateDraft({ ...draft, shots: [...draft.shots, newShot] });
    onSelectShot(newShot.id);
  };

  const clearShot = (idx: number) => {
    const prev = idx > 0 ? draft.shots[idx - 1] : null;
    const cur = draft.shots[idx];
    if (!cur) return;
    const cleared: StoryStoryboardShot = {
      id: cur.id,
      title: `Shot ${idx + 1} · Manual`,
      beatSummary: cur.beatSummary,
      durationSec: cur.durationSec,
      characterId: prev?.characterId ?? cur.characterId,
      characterName: prev?.characterName ?? cur.characterName,
      targetPropId: prev?.targetPropId ?? cur.targetPropId ?? null,
      targetPropName: prev?.targetPropName ?? cur.targetPropName ?? null,
      propSide: prev?.propSide ?? 'front',
      propOffset: prev?.propOffset ? [...prev.propOffset] : [0, 0, 0],
      motionPresetId: prev?.motionPresetId === 'mot_sit' ? 'mot_sit' : 'mot_idle',
      walkDirection: 'forward',
      walkGait: undefined,
      stepOverLeft: 0,
      stepOverRight: 0,
      autoSyncWalkPace: true,
      sitBlendStart: prev?.motionPresetId === 'mot_sit' ? 1 : 0,
      sitBlendEnd: prev?.motionPresetId === 'mot_sit' ? 1 : 0,
      shotKeys: [],
      motionSpeed: 1.0,
      expressionId: 'neutral',
      headTiltLRDeg: 0,
      headTiltFBDeg: 0,
      headTurnLRDeg: 0,
      dialogueText: cur.dialogueText,
      cameraFraming: prev?.cameraFraming ?? cur.cameraFraming,
      cameraSide: prev?.cameraSide ?? cur.cameraSide,
      cameraFollow: false,
      lookAtTargetName: prev?.lookAtTargetName ?? cur.lookAtTargetName ?? 'camera',
    };
    const next = [...draft.shots];
    next[idx] = cleared;
    onUpdateDraft({ ...draft, shots: next });
    onSelectShot(cleared.id);
  };

  const totalSec = draft.shots.reduce((sum, s) => sum + s.durationSec, 0);

  const attentionCount = checkReport.missingCount + checkReport.standInCount;

  return (
    <div className="space-y-3">
      {/* Top Sub-Tabs: 1. Script | 2. Check | 3. Board */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
        <button
          type="button"
          onClick={() => setSubTab('script')}
          className={`py-1.5 px-1 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
            subTab === 'script' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
          }`}
        >
          <FileText size={11} />
          <span>Script</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('check')}
          className={`py-1.5 px-1 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
            subTab === 'check' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
          }`}
        >
          <ShieldCheck size={11} />
          <span>Check</span>
          {draft.scriptText.trim() && attentionCount > 0 && (
            <span
              className={`px-1 rounded text-[10px] font-mono leading-tight ${
                checkReport.missingCount > 0
                  ? 'bg-[#B4535A] text-white'
                  : 'bg-[#CF8B57] text-[#1A120A]'
              }`}
            >
              {attentionCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('board')}
          className={`py-1.5 px-1 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
            subTab === 'board' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
          }`}
        >
          <Film size={11} />
          <span>Board ({draft.shots.length})</span>
        </button>
      </div>

      {subTab === 'script' ? (
        <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Story Script
            </span>
            {!draft.scriptText.trim() && (
              <button
                type="button"
                onClick={() => onUpdateDraft({ ...draft, scriptText: SAMPLE_SCRIPT })}
                className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
              >
                Load Sample
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-600 dark:text-[#9AA39C] leading-snug">
            Pick cast and props, write your script, then check actions before generating shots.
          </p>

          {/* Compact Pre-Script Cast & Prop Picker */}
          {(sceneCharacters.length > 0 || sceneProps.length > 0) && (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB]/80 dark:border-[#262E29] space-y-2">
              {sceneCharacters.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                    <span>Cast in Scene</span>
                    <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                      {activeCharIds.length}/{sceneCharacters.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sceneCharacters.map((c) => {
                      const on = activeCharIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleSelectedChar(c.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            on
                              ? 'bg-[#5A8770] text-white border-[#446B57]'
                              : 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2D3630] hover:border-[#5A8770]'
                          }`}
                        >
                          {on ? '✓ ' : '+ '}
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {sceneProps.length > 0 && (
                <div className="space-y-1 pt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#262E29]">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                    <span>Props to Interact With</span>
                    <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                      {activePropIds.length}/{sceneProps.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sceneProps.map((p) => {
                      const on = activePropIds.includes(p.id);
                      const hasSetup = Boolean(p.propSetup?.savedAt || p.propSetup?.role);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleSelectedProp(p.id)}
                          title={
                            hasSetup
                              ? `${p.name} has saved Prop Setup`
                              : `${p.name} — configure seat spot / step-over height / grip in Object Modify`
                          }
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            on
                              ? 'bg-[#DEC37E] text-[#1A160B] border-[#B69A54]'
                              : 'bg-[#F3F5F2] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2D3630] hover:border-[#DEC37E]'
                          }`}
                        >
                          {on ? '✓ ' : '+ '}
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <textarea
            rows={8}
            value={draft.scriptText}
            onChange={(e) => onUpdateDraft({ ...draft, scriptText: e.target.value })}
            placeholder="Write your scene script here...&#10;&#10;Example:&#10;He walks to the log and steps over it, then sits down and waves at the camera..."
            className="w-full px-2.5 py-2 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-medium text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-400 dark:placeholder:text-[#7E8881] leading-relaxed resize-y focus:outline-none focus:border-[#DEC37E]"
          />

          {onToggleAutoStageOnGenerate && (
            <button
              type="button"
              role="switch"
              aria-checked={autoStageOnGenerate}
              onClick={onToggleAutoStageOnGenerate}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70 flex items-center justify-between gap-2 transition-colors"
            >
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#CDD4CE]">
                Auto-stage Shot 1 on generate
              </span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
                  autoStageOnGenerate
                    ? 'bg-[#5A8770] border-[#446B57]'
                    : 'bg-[#DCE3DA] dark:bg-[#191E1B] border-[#BAC4BB] dark:border-[#2C352F]'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                    autoStageOnGenerate ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={!draft.scriptText.trim()}
            onClick={handleRunCheck}
            className={`w-full py-2.5 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              !draft.scriptText.trim() ? EMBOSSED_TAB_DARKER : EMBOSSED_TAB_YELLOW
            }`}
          >
            <ShieldCheck size={14} />
            <span>Check Script Actions</span>
          </button>

          <button
            type="button"
            disabled={isGenerating || !draft.scriptText.trim()}
            onClick={() => void handleGenerateStoryboard()}
            className="w-full py-1 px-2 rounded-lg text-[11px] font-bold text-slate-600 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E] disabled:opacity-40 transition-colors"
          >
            {isGenerating ? 'Breaking Down Shots...' : 'Skip check & generate directly →'}
          </button>

          {onOpenMotionChart && (() => {
            const customCount = Object.values(coreMotionBindings ?? {}).filter(
              (b) => b.sourceKind !== 'native'
            ).length;
            return (
              <button
                type="button"
                onClick={onOpenMotionChart}
                className="w-full py-2 px-2.5 rounded-xl bg-transparent border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70 text-[11px] font-bold text-slate-700 dark:text-[#CDD4CE] hover:text-slate-950 dark:hover:text-white flex items-center justify-between gap-2 transition-colors"
              >
                <span>Core Motion Chart</span>
                <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-[#9AA39C]">
                  {customCount > 0 ? `${customCount} custom` : 'Mixamo / ActorCore'}
                </span>
              </button>
            );
          })()}
        </div>
      ) : subTab === 'check' ? (
        <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#3F6B82] dark:text-[#6398B5]">
              Pre-Flight Check
            </span>
            <button
              type="button"
              onClick={handleRunCheck}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RefreshCw size={10} />
              <span>Re-check</span>
            </button>
          </div>

          {!draft.scriptText.trim() ? (
            <p className="text-xs text-slate-600 dark:text-[#9AA39C]">
              Write a script in <strong>Script</strong> first, then check which motions are ready.
            </p>
          ) : (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="px-2 py-1.5 rounded-xl bg-[#5A8770]/15 border border-[#5A8770]/50">
                  <div className="text-sm font-mono font-extrabold text-[#2D4F3E] dark:text-[#8BB59D]">
                    {checkReport.readyCount}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-[#2D4F3E]/85 dark:text-[#8BB59D]">
                    Ready
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-xl bg-[#DEC37E]/15 border border-[#DEC37E]/50">
                  <div className="text-sm font-mono font-extrabold text-[#856A28] dark:text-[#DEC37E]">
                    {checkReport.standInCount}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-[#856A28]/85 dark:text-[#DEC37E]">
                    Stand-In
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-xl bg-[#B4535A]/15 border border-[#B4535A]/50">
                  <div className="text-sm font-mono font-extrabold text-[#9A3C42] dark:text-[#D9888D]">
                    {checkReport.missingCount}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-[#9A3C42]/85 dark:text-[#D9888D]">
                    Missing
                  </div>
                </div>
              </div>

              {/* Action Items */}
              <div className="space-y-1.5 max-h-[310px] overflow-y-auto pr-0.5">
                {checkReport.items.map((item) => {
                  const isMissing = item.status === 'missing';
                  const isStandIn = item.status === 'standIn';
                  return (
                    <div
                      key={item.beatIndex}
                      className={`p-2.5 rounded-xl border space-y-1.5 ${
                        isMissing
                          ? 'bg-[#B4535A]/12 border-[#B4535A]/55'
                          : isStandIn
                          ? 'bg-[#DEC37E]/12 border-[#DEC37E]/55'
                          : 'bg-[#DCE3DA]/55 dark:bg-[#0E110F] border-[#BAC4BB]/80 dark:border-[#262E29]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            {isMissing ? (
                              <AlertTriangle size={12} className="text-[#B4535A] dark:text-[#D9888D] shrink-0" />
                            ) : isStandIn ? (
                              <AlertTriangle size={12} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
                            ) : (
                              <CheckCircle2 size={12} className="text-[#2D4F3E] dark:text-[#8BB59D] shrink-0" />
                            )}
                            <span className="text-[11px] font-extrabold text-slate-900 dark:text-[#ECEFEA] truncate">
                              #{item.beatIndex + 1} · {item.motionLabel}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-600 dark:text-[#9AA39C] line-clamp-2 mt-0.5 leading-snug">
                            &ldquo;{item.beatText}&rdquo;
                          </p>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase shrink-0 ${
                            isMissing
                              ? 'bg-[#B4535A]/25 text-[#9A3C42] dark:text-[#D9888D]'
                              : isStandIn
                              ? 'bg-[#DEC37E]/25 text-[#735A1F] dark:text-[#DEC37E]'
                              : 'bg-[#5A8770]/25 text-[#2D4F3E] dark:text-[#8BB59D]'
                          }`}
                        >
                          {isMissing ? 'Missing' : isStandIn ? 'Stand-in' : 'Ready'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600 dark:text-[#9AA39C]">
                        <span>{item.characterName}</span>
                        {item.propName && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#F3F5F2] dark:bg-[#191E1B] border border-[#BAC4BB] dark:border-[#2C352F] text-[#856A28] dark:text-[#DEC37E] font-bold">
                            {item.propName}
                            {item.propHasSetup ? ' ✓' : ''}
                          </span>
                        )}
                      </div>

                      {(isMissing || isStandIn) && (
                        <div className="space-y-1.5 pt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#262E29]">
                          <p className="text-[10px] leading-snug text-slate-700 dark:text-[#CDD4CE]">
                            {item.reason}
                          </p>
                          <div className="flex items-center gap-1">
                            <select
                              value={item.motionPresetId}
                              onChange={(e) =>
                                updateActionOverride(item.beatIndex, {
                                  motionPresetId: e.target.value,
                                  coreMotionSlotId: item.coreMotionSlotId,
                                  acceptedStandIn: true,
                                })
                              }
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-900 dark:text-[#ECEFEA]"
                            >
                              {STORY_MOTION_PRESETS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  Use: {p.label}
                                </option>
                              ))}
                            </select>
                            {isStandIn && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateActionOverride(item.beatIndex, {
                                    motionPresetId: item.motionPresetId,
                                    coreMotionSlotId: item.coreMotionSlotId,
                                    acceptedStandIn: true,
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                              >
                                OK
                              </button>
                            )}
                            {onOpenMotionChart && (
                              <button
                                type="button"
                                onClick={onOpenMotionChart}
                                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                                title="Open Core Motion Chart to upload a clip"
                              >
                                <Upload size={10} />
                                <span>Load</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {checkReport.unconfiguredProps.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] text-slate-700 dark:text-[#9AA39C] leading-snug">
                  <strong className="text-[#856A28] dark:text-[#DEC37E]">Tip:</strong>{' '}
                  {checkReport.unconfiguredProps.map((p) => p.name).join(', ')}{' '}
                  {checkReport.unconfiguredProps.length === 1 ? 'has' : 'have'} no saved Prop Setup yet.
                  Select {checkReport.unconfiguredProps.length === 1 ? 'it' : 'them'} to bake seat spots,
                  step-over height, or grip presets once.
                </div>
              )}

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerateStoryboard()}
                className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                  isGenerating ? EMBOSSED_TAB_DARKER : EMBOSSED_TAB_GREEN
                }`}
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Building Storyboard...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>
                      {checkReport.missingCount > 0
                        ? `Generate Anyway (${checkReport.missingCount} missing)`
                        : 'Generate Storyboard'}
                    </span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {(draft.generatedBy || draft.lastNote || draft.scriptText.trim()) && (
            <div
              className={`px-2.5 py-2 rounded-2xl border flex flex-col gap-1 ${
                draft.generatedBy === 'ai'
                  ? 'bg-[#5A8770]/15 border-[#5A8770]/60'
                  : 'bg-[#DEC37E]/15 border-[#DEC37E]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
                    draft.generatedBy === 'ai'
                      ? 'text-[#2D4F3E] dark:text-[#8BB59D]'
                      : 'text-[#856A28] dark:text-[#DEC37E]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      draft.generatedBy === 'ai' ? 'bg-[#5A8770]' : 'bg-[#DEC37E]'
                    }`}
                  />
                  {draft.generatedBy === 'ai' ? 'AI Directed' : 'Local Draft'}
                </span>
                {draft.scriptText.trim() && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void handleGenerateStoryboard()}
                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 disabled:opacity-50 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    {isGenerating ? (
                      <Loader2 size={10} className="animate-spin" />
                    ) : (
                      <RefreshCw size={10} />
                    )}
                    <span>Re-direct</span>
                  </button>
                )}
              </div>
              {draft.lastNote && (
                <p className="text-[11px] text-slate-700 dark:text-[#CDD4CE] leading-snug">
                  {draft.lastNote}
                </p>
              )}
            </div>
          )}

          {draft.shots.length === 0 ? (
            <div className="p-3 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C] space-y-2.5">
              <p>No shots yet. Write a script in Script and generate your storyboard, or add a blank shot.</p>
              <button
                type="button"
                onClick={addBlankShot}
                className={`w-full py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Plus size={13} />
                <span>Add Shot Manually</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {(() => {
                const prevByChar = new Map<string, StoryStoryboardShot>();
                return draft.shots.map((shot, idx) => {
                  const charKey = shot.characterId ?? shot.characterName ?? 'default';
                  const prevShot = prevByChar.get(charKey) ?? null;
                  prevByChar.set(charKey, shot);

                  const isSel = selectedShotId === shot.id;
                  const motionLabel =
                    STORY_MOTION_PRESETS.find((m) => m.id === shot.motionPresetId)?.label ??
                    shot.motionPresetId;
                  const expLabel =
                    STORY_EXPRESSION_PRESETS.find((e) => e.id === shot.expressionId)?.label ??
                    shot.expressionId;

                  let transitionCue: string | null = null;
                  if (prevShot) {
                    const prevSeated = prevShot.motionPresetId === 'mot_sit';
                    const currSeated = shot.motionPresetId === 'mot_sit';
                    const prevProp = prevShot.targetPropName;
                    const currProp = shot.targetPropName;
                    const propChanged =
                      Boolean(prevShot.targetPropId && shot.targetPropId) &&
                      prevShot.targetPropId !== shot.targetPropId;
                    const leftProp = Boolean(prevShot.targetPropId && !shot.targetPropId);
                    const sideChangedHorizontal =
                      Boolean(prevShot.targetPropId && prevShot.targetPropId === shot.targetPropId) &&
                      Boolean(prevShot.propSide && shot.propSide && prevShot.propSide !== shot.propSide) &&
                      !(prevShot.propSide === 'onTop' && shot.propSide === 'front') &&
                      !(prevShot.propSide === 'front' && shot.propSide === 'onTop');

                    if (prevSeated && !currSeated) {
                      transitionCue = prevProp
                        ? `Stands up from ${prevProp}`
                        : 'Stands up';
                    } else if (!prevSeated && currSeated) {
                      transitionCue = currProp ? `Sits onto ${currProp}` : 'Sits down';
                    } else if (propChanged && currProp) {
                      transitionCue = `Moves to ${currProp}`;
                    } else if (leftProp) {
                      transitionCue = prevProp ? `Leaves ${prevProp}` : 'Leaves prop';
                    } else if (sideChangedHorizontal && shot.propSide) {
                      transitionCue = currProp
                        ? `Moves ${shot.propSide} ${currProp}`
                        : `Moves ${shot.propSide}`;
                    }
                  }

                  return (
                    <div
                      key={shot.id}
                      onClick={() => onSelectShot(shot.id)}
                      className={`p-2.5 rounded-2xl border cursor-pointer transition-all space-y-1.5 ${
                        isSel
                          ? 'bg-[#DEC37E]/15 border-[#DEC37E] shadow-sm'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70'
                      }`}
                    >
                      {/* Card Header */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#DCE3DA] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                            {shot.title}
                          </span>
                        </div>
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[10px] font-mono font-bold text-[#2D4F3E] dark:text-[#8BB59D] mr-1">
                            {shot.durationSec.toFixed(1)}s
                          </span>
                          <button
                            type="button"
                            onClick={() => moveShot(idx, -1)}
                            disabled={idx === 0}
                            className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                            title="Move shot up"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveShot(idx, 1)}
                            disabled={idx === draft.shots.length - 1}
                            className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                            title="Move shot down"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => clearShot(idx)}
                            className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]"
                            title="Clear shot (keep slot & inherit previous state)"
                          >
                            <RotateCcw size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteShot(shot.id)}
                            className="p-0.5 rounded text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A]"
                            title="Delete shot"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Thumbnail + Beat Summary */}
                      <div className="flex gap-2 items-start">
                        {shot.thumbnailUrl && (
                          <img
                            src={shot.thumbnailUrl}
                            alt={shot.title}
                            className="w-14 h-10 rounded-lg object-cover border border-[#BAC4BB] dark:border-[#2C352F] shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[11px] text-slate-700 dark:text-[#CDD4CE] line-clamp-2 leading-snug">
                            {shot.beatSummary}
                          </p>
                          {shot.dialogueText && (
                            <p className="text-[11px] italic text-[#856A28] dark:text-[#DEC37E] truncate">
                              &ldquo;{shot.dialogueText}&rdquo;
                            </p>
                          )}
                          {transitionCue && (
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#856A28] dark:text-[#DEC37E] truncate">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#DEC37E] shrink-0" />
                              <span className="truncate">{transitionCue}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Tagged Chips: Camera + Move, Motion, Emotion, Distance/Gaze */}
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      <span className="px-1.5 py-0.5 rounded-md bg-[#6398B5]/15 border border-[#6398B5]/45 text-[10px] font-bold text-[#3F6B82] dark:text-[#8EB6CD] inline-flex items-center gap-1">
                        <Camera size={10} />
                        <span>
                          {formatFraming(shot.cameraFraming)} · {formatMove(shot)}
                        </span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#5A8770]/15 border border-[#5A8770]/45 text-[10px] font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
                        {motionLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#B07D8E]/15 border border-[#B07D8E]/45 text-[10px] font-bold text-[#7C4C5C] dark:text-[#C89BA9]">
                        {expLabel}
                      </span>
                      {shot.distanceSteps && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#DEC37E]/15 border border-[#DEC37E]/45 text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E]">
                          ~{shot.distanceSteps} steps
                        </span>
                      )}
                      {typeof shot.turnDeltaDeg === 'number' && Math.abs(shot.turnDeltaDeg) >= 15 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#5A8770]/15 border border-[#5A8770]/45 text-[10px] font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
                          ↻ {shot.turnDeltaDeg > 0 ? `+${shot.turnDeltaDeg}` : shot.turnDeltaDeg}°
                        </span>
                      )}
                      {shot.turnToLook && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#7E82A8]/15 border border-[#7E82A8]/45 text-[10px] font-bold text-[#4D5275] dark:text-[#A4A8C9]">
                          Turn to cam
                        </span>
                      )}
                    </div>
                  </div>
                  );
                });
              })()}

              <button
                type="button"
                onClick={addBlankShot}
                className={`w-full py-2 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Plus size={12} />
                <span>Add Shot</span>
              </button>
            </div>
          )}

          {draft.shots.length > 0 && (
            <div className="pt-2 border-t border-[#BAC4BB]/70 dark:border-[#262E29] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-[#9AA39C]">
                <span>{draft.shots.length} shots</span>
                <span>Total: {totalSec.toFixed(1)}s</span>
              </div>
              <button
                type="button"
                onClick={onAndAction}
                className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold tracking-wide uppercase inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Clapperboard size={14} />
                <span>AND ACTION! (Send to Timeline)</span>
              </button>
              {onFocusCamLookTimeline && (
                <button
                  type="button"
                  onClick={onFocusCamLookTimeline}
                  className={`w-full py-2 px-2.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Camera size={12} />
                  <span>Open Cam &amp; Look Timeline</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, FlipHorizontal2, Magnet, Play, RotateCcw } from 'lucide-react';
import type {
  StoryContactAnchorId,
  StoryLimbPinId,
  StorySceneItem,
  StorySmartSnapSettings,
} from '../../../types/story';
import {
  CONTACT_ANCHOR_BY_ID,
  CONTACT_ANCHOR_DEFS,
  getCustomJoinKey,
  getOppositeContactAnchorId,
  getOppositeLimbPinId,
  isPuppetPoseSeatedOrReclined,
  normalizeSmartSnapSettings,
  POSTURE_PRESET_DEFS,
  SMART_SNAP_GROUP_COLORS,
  type StoryPosturePresetId,
} from '../../../three/story/storySmartSnap';
import {
  getContactBeatsForAnchor,
  type StoryContactBeatId,
} from '../../../three/story/storyContactBeats';
import { getActiveTargetLayer } from '../storyLayerCurveHelpers';

export interface StorySmartSnapCardProps {
  character: StorySceneItem;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  marionetteMode?: boolean;
  onSetMarionetteMode?: (next: boolean) => void;
  onInsertContactBeat?: (charId: string, beatId: StoryContactBeatId, autoPreview?: boolean) => void;
  onJoinSmartSnapAnchor?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
  ) => boolean;
  onSaveCustomSmartSnapJoin?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
  ) => boolean;
  onMirrorCustomSmartSnapJoin?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice: 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot'
  ) => { anchorId: StoryContactAnchorId; limbId: StoryLimbPinId } | null;
  onApplyPosturePreset?: (charId: string, preset: StoryPosturePresetId) => void;
  standaloneTab?: boolean;
}

const FACE_ANCHORS = CONTACT_ANCHOR_DEFS.filter((d) => d.chartView === 'face');
const BODY_ANCHORS = CONTACT_ANCHOR_DEFS.filter((d) => d.chartView === 'body');

type JoinLimbChoice = 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot';

function defaultJoinLimbForAnchor(anchorId: StoryContactAnchorId): JoinLimbChoice {
  if (anchorId === 'leftPalm') return 'rightHand';
  if (anchorId === 'rightPalm') return 'leftHand';
  const def = CONTACT_ANCHOR_BY_ID[anchorId];
  if (def?.side === 'left' && def.compatibleLimbs.includes('leftHand')) return 'leftHand';
  if (def?.side === 'right' && def.compatibleLimbs.includes('rightHand')) return 'rightHand';
  if (def?.compatibleLimbs.includes('rightHand')) return 'rightHand';
  return def?.compatibleLimbs[0] ?? 'rightHand';
}

function detectActivePosture(
  pose: StorySceneItem['puppetPose']
): StoryPosturePresetId | null {
  if (!pose) return 'stand';
  const hipsRx = pose.hips?.rxDeg ?? 0;
  const hipsRz = pose.hips?.rzDeg ?? 0;
  const hipDrop = (pose.hips?.offsetY ?? 0) + (pose.torso?.offsetY ?? 0);
  if (hipsRx <= -55 && Math.abs(hipsRz) >= 42) return 'onSide';
  if (hipsRx <= -55) return 'lieBack';
  if (hipsRx >= 55) return 'lieFront';
  const thighAvg = ((pose.leftLeg?.rxDeg ?? 0) + (pose.rightLeg?.rxDeg ?? 0)) * 0.5;
  if (thighAvg <= -68 && hipDrop <= -0.25) return 'sit';
  if (hipDrop <= -0.18 && thighAvg <= -28) return 'squat';
  if (Math.abs(hipDrop) < 0.08 && Math.abs(hipsRx) < 12 && Math.abs(thighAvg) < 12) return 'stand';
  return null;
}

export const StorySmartSnapCard: React.FC<StorySmartSnapCardProps> = ({
  character,
  onUpdateSceneItem,
  marionetteMode = false,
  onSetMarionetteMode,
  onInsertContactBeat,
  onJoinSmartSnapAnchor,
  onSaveCustomSmartSnapJoin,
  onMirrorCustomSmartSnapJoin,
  onApplyPosturePreset,
  standaloneTab = false,
}) => {
  const snap = normalizeSmartSnapSettings(character.poseAssist?.smartSnap);
  const [chartTab, setChartTab] = useState<'face' | 'body'>('face');
  const [autoPreviewBeat, setAutoPreviewBeat] = useState(true);
  const [justAddedBeat, setJustAddedBeat] = useState<string | null>(null);
  const [joinLimb, setJoinLimb] = useState<JoinLimbChoice>('rightHand');
  const [joinFeedback, setJoinFeedback] = useState<'ok' | 'miss' | null>(null);
  const [customFeedback, setCustomFeedback] = useState<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const joinTimerRef = useRef<number | null>(null);
  const customTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (joinTimerRef.current !== null) window.clearTimeout(joinTimerRef.current);
      if (customTimerRef.current !== null) window.clearTimeout(customTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (snap.targetAnchor && snap.targetAnchor !== 'auto') {
      setJoinLimb(defaultJoinLimbForAnchor(snap.targetAnchor));
      setJoinFeedback(null);
      setCustomFeedback(null);
    }
  }, [snap.targetAnchor]);

  const activeLayerPose = getActiveTargetLayer(character).puppetPose ?? character.puppetPose;
  const contextualBeats = getContactBeatsForAnchor(snap.targetAnchor);
  const activePosture = detectActivePosture(activeLayerPose);
  const isSeatedOrReclined = isPuppetPoseSeatedOrReclined(activeLayerPose);

  const flashCustom = (msg: string) => {
    setCustomFeedback(msg);
    if (customTimerRef.current !== null) window.clearTimeout(customTimerRef.current);
    customTimerRef.current = window.setTimeout(() => setCustomFeedback(null), 1800);
  };

  const handleRunBeat = (beatId: StoryContactBeatId, label: string) => {
    if (!onInsertContactBeat) return;
    onInsertContactBeat(character.id, beatId, autoPreviewBeat);
    setJustAddedBeat(label);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setJustAddedBeat(null), 1600);
  };

  const handleJoinTarget = () => {
    if (!onJoinSmartSnapAnchor || !snap.targetAnchor || snap.targetAnchor === 'auto') return;
    const ok = onJoinSmartSnapAnchor(character.id, snap.targetAnchor, joinLimb);
    setJoinFeedback(ok ? 'ok' : 'miss');
    if (joinTimerRef.current !== null) window.clearTimeout(joinTimerRef.current);
    joinTimerRef.current = window.setTimeout(() => setJoinFeedback(null), 1500);
  };

  const handleSaveManualJoin = () => {
    if (!onSaveCustomSmartSnapJoin || !snap.targetAnchor || snap.targetAnchor === 'auto') return;
    const ok = onSaveCustomSmartSnapJoin(character.id, snap.targetAnchor, joinLimb);
    if (ok) flashCustom('Saved');
  };

  const handleMirrorManualJoin = () => {
    if (
      !onMirrorCustomSmartSnapJoin ||
      !snap.targetAnchor ||
      snap.targetAnchor === 'auto' ||
      joinLimb === 'bothHands'
    ) {
      return;
    }
    const mirrored = onMirrorCustomSmartSnapJoin(character.id, snap.targetAnchor, joinLimb);
    if (mirrored) {
      const oppDef = CONTACT_ANCHOR_BY_ID[mirrored.anchorId];
      const oppLimbShort =
        mirrored.limbId === 'leftHand'
          ? 'L'
          : mirrored.limbId === 'rightHand'
          ? 'R'
          : mirrored.limbId === 'leftFoot'
          ? 'L Foot'
          : 'R Foot';
      const label =
        mirrored.anchorId !== snap.targetAnchor && oppDef
          ? `Mirrored → ${oppDef.shortLabel}`
          : `Mirrored → ${oppLimbShort}`;
      flashCustom(label);
    }
  };

  const handleResetCustomJoin = () => {
    if (!snap.targetAnchor || snap.targetAnchor === 'auto' || !snap.customJoins) return;
    const nextCustom = { ...snap.customJoins };
    if (joinLimb === 'bothHands') {
      if (snap.targetAnchor === 'leftCheek' || snap.targetAnchor === 'rightCheek') {
        delete nextCustom[getCustomJoinKey('leftCheek', 'leftHand')];
        delete nextCustom[getCustomJoinKey('rightCheek', 'rightHand')];
      } else {
        delete nextCustom[getCustomJoinKey(snap.targetAnchor, 'leftHand')];
        delete nextCustom[getCustomJoinKey(snap.targetAnchor, 'rightHand')];
      }
    } else {
      delete nextCustom[getCustomJoinKey(snap.targetAnchor, joinLimb)];
    }
    patchSnap({
      customJoins: Object.keys(nextCustom).length > 0 ? nextCustom : undefined,
    });
    flashCustom('Reset');
  };

  const hasAnySavedJoinForAnchor = (anchorId: StoryContactAnchorId): boolean => {
    const map = snap.customJoins;
    if (!map) return false;
    const prefix = `${anchorId}:`;
    return Object.keys(map).some((k) => k.startsWith(prefix));
  };

  const patchSnap = (patch: Partial<StorySmartSnapSettings>, enablePuppet?: boolean) => {
    const nextSnap: StorySmartSnapSettings = {
      ...snap,
      ...patch,
    };
    onUpdateSceneItem(character.id, {
      poseAssist: {
        ...(character.poseAssist ?? {}),
        smartSnap: nextSnap,
      },
      ...(enablePuppet ? { puppetMode: 'IK' } : {}),
    });
    if (enablePuppet && !marionetteMode) {
      onSetMarionetteMode?.(true);
    }
  };

  const handleToggleEnabled = () => {
    const nextEnabled = !snap.enabled;
    patchSnap(
      {
        enabled: nextEnabled,
        targetAnchor: nextEnabled ? snap.targetAnchor ?? 'rightCheek' : snap.targetAnchor,
      },
      nextEnabled
    );
  };

  const handlePickAnchor = (id: StoryContactAnchorId | 'auto') => {
    const nextTarget = snap.targetAnchor === id ? null : id;
    patchSnap({ targetAnchor: nextTarget });
  };

  const activeDef =
    snap.targetAnchor && snap.targetAnchor !== 'auto'
      ? CONTACT_ANCHOR_BY_ID[snap.targetAnchor]
      : null;

  const activeLabel =
    snap.targetAnchor === 'auto'
      ? 'Nearest part'
      : activeDef
      ? activeDef.label
      : 'Free drag';

  const activeColor =
    snap.targetAnchor === 'auto'
      ? '#5EC8F2'
      : activeDef
      ? SMART_SNAP_GROUP_COLORS[activeDef.group]
      : '#9CB0A3';

  return (
    <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
      {/* Compact Header Row — stays calm until Live Poser is switched ON */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Magnet
            size={12}
            className={snap.enabled ? 'text-[#F3C454] shrink-0' : 'text-[#2BB673] shrink-0'}
          />
          <div className="min-w-0">
            <div className="text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC] truncate">
              {standaloneTab ? 'Smart Snap' : 'Live Poser'}
            </div>
            {snap.enabled && (
              <div
                className="text-[9.5px] font-bold truncate"
                style={{ color: activeColor }}
              >
                Stick to: {activeLabel}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleEnabled}
          aria-pressed={snap.enabled}
          title={
            snap.enabled
              ? 'Turn off Smart Snap magnets'
              : 'Enable Live Poser with compact color-coded dots and magnetic surface snapping'
          }
          className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-colors shrink-0 ${
            snap.enabled
              ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]/40'
              : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
          }`}
        >
          {snap.enabled ? 'On' : 'Off'}
        </button>
      </div>

      {/* Contextual Smart Snap Drawer — revealed only when Live Poser is active */}
      {snap.enabled && (
        <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/55 space-y-2.5">
          {/* Stick To header + view switch */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
              Stick To
            </span>
            <div className="inline-flex rounded-lg p-0.5 bg-[#C3D7C0]/70 dark:bg-[#13241A] border border-[#365B43]">
              <button
                type="button"
                onClick={() => setChartTab('face')}
                className={`px-2 py-0.5 rounded-md text-[9.5px] font-black transition-colors ${
                  chartTab === 'face'
                    ? 'bg-[#F3C454] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Face &amp; Head
              </button>
              <button
                type="button"
                onClick={() => setChartTab('body')}
                className={`px-2 py-0.5 rounded-md text-[9.5px] font-black transition-colors ${
                  chartTab === 'body'
                    ? 'bg-[#5EC8F2] text-[#0D1A12]'
                    : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Body
              </button>
            </div>
          </div>

          {/* Isolated Target Chart */}
          <div className="relative rounded-lg bg-[#E6F0E4]/70 dark:bg-[#09130D] border border-[#365B43]/80 p-1.5">
            {chartTab === 'face' ? (
              <svg
                viewBox="0 0 100 100"
                className="w-full h-[156px] select-none"
                role="group"
                aria-label="Face and head snap target selector"
              >
                {/* Clean stylized head & neck silhouette */}
                <ellipse
                  cx="50"
                  cy="49"
                  rx="29"
                  ry="34"
                  fill="rgba(54, 91, 67, 0.24)"
                  stroke="rgba(156, 199, 170, 0.45)"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="20"
                  cy="46"
                  rx="4.2"
                  ry="8"
                  fill="rgba(54, 91, 67, 0.22)"
                  stroke="rgba(156, 199, 170, 0.35)"
                  strokeWidth="1"
                />
                <ellipse
                  cx="80"
                  cy="46"
                  rx="4.2"
                  ry="8"
                  fill="rgba(54, 91, 67, 0.22)"
                  stroke="rgba(156, 199, 170, 0.35)"
                  strokeWidth="1"
                />
                <path
                  d="M40 80 L40 94 M60 80 L60 94"
                  stroke="rgba(156, 199, 170, 0.35)"
                  strokeWidth="1.2"
                />
                {/* Subtle facial orientation guides */}
                <line
                  x1="50"
                  y1="18"
                  x2="50"
                  y2="82"
                  stroke="rgba(156, 199, 170, 0.14)"
                  strokeDasharray="2 2"
                  strokeWidth="0.8"
                />
                <path
                  d="M43 64 Q50 67 57 64"
                  fill="none"
                  stroke="rgba(156, 199, 170, 0.32)"
                  strokeWidth="1"
                />
                <text
                  x="84"
                  y="14"
                  textAnchor="middle"
                  fontSize="4.6"
                  fill="rgba(156, 199, 170, 0.72)"
                  fontWeight="700"
                >
                  BACK
                </text>

                {FACE_ANCHORS.map((def) => {
                  const cx = def.chartX ?? 50;
                  const cy = def.chartY ?? 50;
                  const selected = snap.targetAnchor === def.id;
                  const hasSaved = hasAnySavedJoinForAnchor(def.id);
                  const col = SMART_SNAP_GROUP_COLORS[def.group];
                  return (
                    <g
                      key={def.id}
                      onClick={() => handlePickAnchor(def.id)}
                      className="cursor-pointer"
                      role="button"
                      aria-label={`Stick to ${def.label}`}
                      aria-pressed={selected}
                    >
                      <title>
                        {hasSaved ? `${def.label} (custom join saved)` : def.label}
                      </title>
                      <circle cx={cx} cy={cy} r={8.2} fill="transparent" />
                      {hasSaved && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={selected ? 7.6 : 5.3}
                          fill="none"
                          stroke="#34D399"
                          strokeWidth="1.15"
                          opacity={0.92}
                        />
                      )}
                      {selected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={6.2}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.2"
                          opacity={0.95}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={selected ? 4.2 : 3.2}
                        fill={col}
                        stroke="#09130D"
                        strokeWidth="1"
                        opacity={selected ? 1 : 0.78}
                      />
                    </g>
                  );
                })}
              </svg>
            ) : (
              <svg
                viewBox="0 0 100 100"
                className="w-full h-[156px] select-none"
                role="group"
                aria-label="Body snap target selector"
              >
                {/* Clean stylized bipedal torso + limbs silhouette */}
                <circle
                  cx="50"
                  cy="11"
                  r="6.2"
                  fill="rgba(54, 91, 67, 0.25)"
                  stroke="rgba(156, 199, 170, 0.4)"
                  strokeWidth="1"
                />
                <path
                  d="M34 21 L66 21 L62 56 L38 56 Z"
                  fill="rgba(54, 91, 67, 0.25)"
                  stroke="rgba(156, 199, 170, 0.45)"
                  strokeWidth="1.1"
                />
                {/* Arms (exact bilateral symmetry) */}
                <path
                  d="M34 23 L22 39 L16 52 M66 23 L78 39 L84 52"
                  fill="none"
                  stroke="rgba(156, 199, 170, 0.38)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Legs */}
                <path
                  d="M42 56 L39 74 L37 88 M58 56 L61 74 L63 88"
                  fill="none"
                  stroke="rgba(156, 199, 170, 0.38)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="86"
                  y="17"
                  textAnchor="middle"
                  fontSize="4.6"
                  fill="rgba(156, 199, 170, 0.72)"
                  fontWeight="700"
                >
                  BACK
                </text>

                {BODY_ANCHORS.map((def) => {
                  const cx = def.chartX ?? 50;
                  const cy = def.chartY ?? 50;
                  const selected = snap.targetAnchor === def.id;
                  const hasSaved = hasAnySavedJoinForAnchor(def.id);
                  const col = SMART_SNAP_GROUP_COLORS[def.group];
                  return (
                    <g
                      key={def.id}
                      onClick={() => handlePickAnchor(def.id)}
                      className="cursor-pointer"
                      role="button"
                      aria-label={`Stick to ${def.label}`}
                      aria-pressed={selected}
                    >
                      <title>
                        {hasSaved ? `${def.label} (custom join saved)` : def.label}
                      </title>
                      <circle cx={cx} cy={cy} r={8.2} fill="transparent" />
                      {hasSaved && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={selected ? 7.6 : 5.3}
                          fill="none"
                          stroke="#34D399"
                          strokeWidth="1.15"
                          opacity={0.92}
                        />
                      )}
                      {selected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={6.2}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.2"
                          opacity={0.95}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={selected ? 4.3 : 3.3}
                        fill={col}
                        stroke="#09130D"
                        strokeWidth="1"
                        opacity={selected ? 1 : 0.82}
                      />
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Quiet active target readout inside the corner */}
            <div className="mt-1 px-1 flex items-center justify-between gap-2 text-[9.5px]">
              <span className="font-bold text-slate-700 dark:text-[#DCE8DC] inline-flex items-center gap-1.5 truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeColor }}
                />
                <span>{activeLabel}</span>
              </span>
              {snap.targetAnchor && (
                <button
                  type="button"
                  onClick={() => patchSnap({ targetAnchor: null })}
                  className="inline-flex items-center gap-0.5 font-bold text-slate-500 dark:text-[#9CB0A3] hover:text-[#F3C454] shrink-0"
                >
                  <RotateCcw size={9} />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* One-click Auto-Position / Join + Save & Mirror Manual Join */}
          {onJoinSmartSnapAnchor && activeDef && (() => {
            const isCustomActive =
              activeDef.id !== 'propSurface' &&
              Boolean(
                joinLimb === 'bothHands'
                  ? activeDef.id === 'leftCheek' || activeDef.id === 'rightCheek'
                    ? snap.customJoins?.[getCustomJoinKey('leftCheek', 'leftHand')] ||
                      snap.customJoins?.[getCustomJoinKey('rightCheek', 'rightHand')]
                    : snap.customJoins?.[getCustomJoinKey(activeDef.id, 'leftHand')] ||
                      snap.customJoins?.[getCustomJoinKey(activeDef.id, 'rightHand')]
                  : snap.customJoins?.[getCustomJoinKey(activeDef.id, joinLimb)]
              );
            const oppAnchorId = getOppositeContactAnchorId(activeDef.id);
            const oppAnchorDef = CONTACT_ANCHOR_BY_ID[oppAnchorId];
            const oppLimbId =
              joinLimb !== 'bothHands' ? getOppositeLimbPinId(joinLimb) : null;
            const mirrorBtnLabel =
              oppAnchorId !== activeDef.id && oppAnchorDef
                ? `Mirror → ${oppAnchorDef.shortLabel}`
                : oppLimbId === 'leftHand'
                ? 'Mirror → L'
                : oppLimbId === 'rightHand'
                ? 'Mirror → R'
                : oppLimbId === 'leftFoot'
                ? 'Mirror → L Foot'
                : 'Mirror → R Foot';

            return (
              <div className="rounded-lg bg-[#C9DEC6]/75 dark:bg-[#102016] border border-[#365B43] p-1.5 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  {activeDef.compatibleLimbs.includes('leftHand') &&
                    activeDef.compatibleLimbs.includes('rightHand') && (
                      <div className="inline-flex rounded-md p-0.5 bg-[#E6F0E4]/80 dark:bg-[#09130D] border border-[#365B43] shrink-0">
                        {(
                          [
                            { id: 'leftHand', label: 'L' },
                            { id: 'rightHand', label: 'R' },
                            { id: 'bothHands', label: 'Both' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setJoinLimb(opt.id)}
                            aria-pressed={joinLimb === opt.id}
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-black transition-colors ${
                              joinLimb === opt.id
                                ? 'bg-[#5EC8F2] text-[#09130D]'
                                : 'text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  <button
                    type="button"
                    onClick={handleJoinTarget}
                    title={
                      isCustomActive
                        ? `Snap straight to your saved manual ${activeDef.label} join`
                        : `Automatically move the palm center straight onto ${activeDef.label}`
                    }
                    className="flex-1 min-w-0 py-1.5 px-2 rounded-md bg-[#F3C454] hover:bg-[#F7D174] text-[#171C18] border border-[#171C18]/30 text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Magnet size={11} className="shrink-0" />
                    <span className="truncate">
                      {joinFeedback === 'ok'
                        ? `Joined ${activeDef.shortLabel}`
                        : joinFeedback === 'miss'
                        ? 'No target in reach'
                        : `Join ${activeDef.shortLabel}`}
                    </span>
                    {isCustomActive && !joinFeedback && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#0E5A36] shrink-0"
                        title="Using your saved manual join"
                      />
                    )}
                  </button>
                </div>

                {/* Contextual Save & Mirror Manual Join controls */}
                {activeDef.id !== 'propSurface' && onSaveCustomSmartSnapJoin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleSaveManualJoin}
                      title="Save your current manually posed hand/limb as the target for both Auto Join and Magnetic Hover Snap"
                      className={`flex-1 min-w-0 py-1 px-1.5 rounded-md text-[9.5px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                        isCustomActive
                          ? 'bg-[#2BB673]/20 text-emerald-950 dark:text-[#6EE7B7] border-[#2BB673]/75 hover:bg-[#2BB673]/30'
                          : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#34D399]'
                      }`}
                    >
                      {customFeedback === 'Saved' ? (
                        <Check size={10} className="shrink-0 text-[#34D399]" />
                      ) : (
                        <Bookmark size={10} className="shrink-0" />
                      )}
                      <span className="truncate">
                        {customFeedback === 'Saved'
                          ? 'Saved!'
                          : isCustomActive
                          ? 'Update Join'
                          : 'Save Join'}
                      </span>
                    </button>

                    {onMirrorCustomSmartSnapJoin && joinLimb !== 'bothHands' && (
                      <button
                        type="button"
                        onClick={handleMirrorManualJoin}
                        title={`Save and mirror this manual join onto the opposite side (${mirrorBtnLabel})`}
                        className="flex-1 min-w-0 py-1 px-1.5 rounded-md text-[9.5px] font-extrabold border bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#5EC8F2] hover:text-sky-900 dark:hover:text-[#BAE6FD] inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <FlipHorizontal2 size={10} className="shrink-0" />
                        <span className="truncate">
                          {customFeedback && customFeedback.startsWith('Mirrored')
                            ? customFeedback
                            : mirrorBtnLabel}
                        </span>
                      </button>
                    )}

                    {isCustomActive && (
                      <button
                        type="button"
                        onClick={handleResetCustomJoin}
                        title="Remove saved manual join and return to default Smart Snap"
                        className="p-1 rounded-md border bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-500 dark:text-[#9CB0A3] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454] shrink-0 transition-colors"
                        aria-label="Reset custom join"
                      >
                        <RotateCcw size={10} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Contextual One-Click Contact Beats — appears ONLY for the selected target anchor */}
          {onInsertContactBeat && contextualBeats.length > 0 && (
            <div className="rounded-lg bg-[#C9DEC6]/65 dark:bg-[#112117] border border-[#365B43]/80 p-1.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  Quick Beats
                </span>
                <div className="flex items-center gap-1.5">
                  {justAddedBeat && (
                    <span className="text-[9px] font-bold text-emerald-800 dark:text-[#6EE7B7]">
                      {autoPreviewBeat ? `Previewing ${justAddedBeat}` : `Added ${justAddedBeat}`}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setAutoPreviewBeat((v) => !v)}
                    aria-pressed={autoPreviewBeat}
                    title="Automatically play through the beat once right after adding it"
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold border transition-colors ${
                      autoPreviewBeat
                        ? 'bg-[#2BB673]/20 text-emerald-900 dark:text-[#6EE7B7] border-[#2BB673]/60'
                        : 'bg-transparent text-slate-500 dark:text-[#7D9686] border-[#365B43]/60'
                    }`}
                  >
                    Preview
                  </button>
                </div>
              </div>
              <div
                className={
                  contextualBeats.length === 1 ? 'grid grid-cols-1 gap-1' : 'grid grid-cols-2 gap-1'
                }
              >
                {contextualBeats.map((beat) => {
                  const usesSavedJoin = beat.anchors.some(
                    (anchorId) =>
                      hasAnySavedJoinForAnchor(anchorId) ||
                      hasAnySavedJoinForAnchor(getOppositeContactAnchorId(anchorId))
                  );
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      onClick={() => handleRunBeat(beat.id, beat.shortLabel)}
                      title={
                        usesSavedJoin
                          ? `${beat.description} (Adapts to your saved custom join.)`
                          : beat.description
                      }
                      className="px-2 py-1.5 rounded-md bg-[#E6F0E4]/90 dark:bg-[#183022] hover:bg-[#F3C454] text-slate-800 dark:text-[#DCE8DC] hover:text-[#171C18] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-extrabold inline-flex items-center justify-between gap-1 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Play size={9} className="shrink-0" />
                        <span className="truncate">{beat.shortLabel}</span>
                        {usesSavedJoin && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-[9px] opacity-70 shrink-0">
                        {beat.durationSec.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick isolation choices: Prop Surface & Nearest */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handlePickAnchor('propSurface')}
              title="Magnetize hands or feet to the nearest collision-enabled prop surface"
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border transition-colors ${
                snap.targetAnchor === 'propSurface'
                  ? 'bg-[#A78BFA]/25 text-violet-950 dark:text-[#DDD6FE] border-[#A78BFA]'
                  : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#A78BFA]'
              }`}
            >
              Prop Surface
            </button>
            <button
              type="button"
              onClick={() => handlePickAnchor('auto')}
              title="Snap gently to whichever compatible body part or prop is closest"
              className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border transition-colors ${
                snap.targetAnchor === 'auto'
                  ? 'bg-[#5EC8F2]/25 text-sky-950 dark:text-[#BAE6FD] border-[#5EC8F2]'
                  : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#5EC8F2]'
              }`}
            >
              Nearest Part
            </button>
          </div>

          {/* Magnetic Strength */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-slate-600 dark:text-[#9CB0A3]">
                Snap Pull &amp; Palm Turn
              </span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-[#DCE8DC]">
                {Math.round(snap.strength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={snap.strength}
              onChange={(e) => patchSnap({ strength: Number(e.target.value) })}
              className="w-full h-1.5 cursor-pointer accent-[#F3C454]"
            />
          </div>

          {/* Scoped Counterbalance & Standing-Leg Stay — gently dims to Grounded when seated or lying */}
          <div
            className={`flex items-center justify-between gap-2 pt-0.5 transition-opacity ${
              isSeatedOrReclined ? 'opacity-55' : 'opacity-100'
            }`}
          >
            <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              Auto Counterbalance
            </span>
            <button
              type="button"
              onClick={() => patchSnap({ autoCounterbalance: !snap.autoCounterbalance })}
              title={
                isSeatedOrReclined
                  ? 'Paused automatically while sitting or lying down so legs stay relaxed; resumes when standing'
                  : 'Subtly counterbalances shoulders & torso on arm pulls and keeps the standing leg rooted when lifting a foot (Live Poser only)'
              }
              className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition-colors ${
                isSeatedOrReclined
                  ? 'bg-[#E6F0E4]/55 dark:bg-[#132219] text-slate-500 dark:text-[#8CA896] border-[#365B43]/60'
                  : snap.autoCounterbalance
                  ? 'bg-[#2BB673]/25 text-[#1A7F4D] dark:text-[#6EE7B7] border-[#2BB673]'
                  : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-500 dark:text-[#9CB0A3] border-[#365B43]/70'
              }`}
            >
              {isSeatedOrReclined ? 'Grounded' : snap.autoCounterbalance ? 'On' : 'Off'}
            </button>
          </div>

          {/* Single-Drag Posture Continuum (Stand -> Squat -> Sit -> Lie -> Roll) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                Posture Flow
              </span>
              <button
                type="button"
                onClick={() => patchSnap({ postureFlow: snap.postureFlow === false })}
                title="Drag hips, chest, or head down to Squat & Sit, down & back to Lie Down, or pull a shoulder while lying to Roll Over"
                className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition-colors ${
                  snap.postureFlow !== false
                    ? 'bg-[#F3C454]/20 text-amber-900 dark:text-[#F3C454] border-[#F3C454]/70'
                    : 'bg-[#E6F0E4]/75 dark:bg-[#15251B] text-slate-500 dark:text-[#9CB0A3] border-[#365B43]/70'
                }`}
              >
                {snap.postureFlow !== false ? 'On' : 'Off'}
              </button>
            </div>
            {snap.postureFlow !== false && (
              <div className="text-[9px] font-semibold text-slate-500 dark:text-[#7D9686] leading-snug">
                Drag hips, chest, or head down to squat &amp; sit, down &amp; back to lie, or pull a shoulder while lying to roll.
              </div>
            )}
          </div>

          {/* Direct One-Click Body Postures (inside drawer when embedded) */}
          {!standaloneTab && onApplyPosturePreset && (
            <div className="space-y-1 pt-1 border-t border-[#365B43]/45">
              <div className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                Posture
              </div>
              <div className="grid grid-cols-3 gap-1">
                {POSTURE_PRESET_DEFS.map((p) => {
                  const isActive = activePosture === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onApplyPosturePreset(character.id, p.id)}
                      title={p.description}
                      aria-pressed={isActive}
                      className={`py-1 px-1.5 rounded-md text-[10px] font-extrabold border transition-colors ${
                        isActive
                          ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]/35'
                          : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#F3C454]'
                      }`}
                    >
                      {p.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Direct One-Click Body Postures always accessible in standalone Live Poser tab */}
      {standaloneTab && onApplyPosturePreset && (
        <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/55 space-y-1">
          <div className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
            Posture
          </div>
          <div className="grid grid-cols-3 gap-1">
            {POSTURE_PRESET_DEFS.map((p) => {
              const isActive = activePosture === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPosturePreset(character.id, p.id)}
                  title={p.description}
                  aria-pressed={isActive}
                  className={`py-1 px-1.5 rounded-md text-[10px] font-extrabold border transition-colors ${
                    isActive
                      ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]/35'
                      : 'bg-[#E6F0E4]/80 dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43]/80 hover:border-[#F3C454]'
                  }`}
                >
                  {p.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

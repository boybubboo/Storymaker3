import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Crosshair,
  FlipHorizontal2,
  Hand,
  Link2,
  Magnet,
  Play,
  RotateCcw,
  Scan,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  StoryBodyMapConnectSourceId,
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryLimbPinId,
  StoryOrthoViewLockMode,
  StorySceneItem,
  StorySmartSnapSettings,
} from '../../../types/story';
import {
  buildUpdatedAnchorOffsetsMap,
  clearCustomJoinsForAnchor,
  CONTACT_ANCHOR_BY_ID,
  CONTACT_ANCHOR_DEFS,
  getCustomJoinKey,
  getOppositeContactAnchorId,
  getOppositeLimbPinId,
  isFacialContactAnchorId,
  isPuppetPoseSeatedOrReclined,
  normalizeAnchorOffsetVec,
  normalizeSmartSnapSettings,
  POSTURE_PRESET_DEFS,
  SMART_SNAP_GROUP_COLORS,
  type StoryPosturePresetId,
} from '../../../three/story/storySmartSnap';
import {
  getContactBeatsForAnchor,
  type StoryContactBeatId,
} from '../../../three/story/storyContactBeats';
import {
  BODY_MAP_CONNECT_SOURCE_BY_ID,
  BODY_MAP_CONNECT_SOURCES,
  BODY_MAP_ZONE_BY_ID,
  BODY_MAP_ZONES,
  getBodyMapZoneForAnchor,
} from '../../../three/story/storyBodyMap';
import { getActiveTargetLayer } from '../storyLayerCurveHelpers';

export interface CharacterBodyMapUIContext {
  effectiveOffsets: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  effectiveNormals: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  bridgedIds: ReadonlySet<StoryContactAnchorId>;
  assetSavedIds: ReadonlySet<StoryContactAnchorId>;
  hasLinkedAsset: boolean;
  assetName: string | null;
  hasFaceRig: boolean;
}

const EMPTY_ANCHOR_SET: ReadonlySet<StoryContactAnchorId> = new Set();

export interface StorySmartSnapCardProps {
  character: StorySceneItem;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  marionetteMode?: boolean;
  onSetMarionetteMode?: (next: boolean) => void;
  pinAdjustActive?: boolean;
  onSetPinAdjustActive?: (next: boolean) => void;
  pinMirrorPaired?: boolean;
  onSetPinMirrorPaired?: (next: boolean) => void;
  pinPalmPreview?: boolean;
  onSetPinPalmPreview?: (next: boolean) => void;
  pinZone?: StoryBodyMapZoneId | 'all';
  onSetPinZone?: (zone: StoryBodyMapZoneId | 'all') => void;
  pinSurfaceConform?: boolean;
  onSetPinSurfaceConform?: (next: boolean) => void;
  orthoLockMode?: StoryOrthoViewLockMode;
  onChangeOrthoLockMode?: (mode: StoryOrthoViewLockMode) => void;
  bodyMapContext?: CharacterBodyMapUIContext;
  onUpdateAnchorOffset?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    offset: [number, number, number] | null,
    mirrorPaired?: boolean,
    normal?: [number, number, number] | null
  ) => void;
  onResetFacialAnchorOffsets?: (charId: string) => void;
  onResetBodyMapZone?: (charId: string, zoneId: StoryBodyMapZoneId | null) => void;
  onSnapBodyMapPinToMesh?: (charId: string, anchorId: StoryContactAnchorId) => boolean;
  onSnapBodyMapZoneToMesh?: (charId: string, zoneId: StoryBodyMapZoneId) => number;
  onInsertContactBeat?: (charId: string, beatId: StoryContactBeatId, autoPreview?: boolean) => void;
  onJoinSmartSnapAnchor?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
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
  pinAdjustActive = false,
  onSetPinAdjustActive,
  pinMirrorPaired = true,
  onSetPinMirrorPaired,
  pinPalmPreview = true,
  onSetPinPalmPreview,
  pinZone = 'headFace',
  onSetPinZone,
  pinSurfaceConform = true,
  onSetPinSurfaceConform,
  orthoLockMode = 'off',
  onChangeOrthoLockMode,
  bodyMapContext,
  onUpdateAnchorOffset,
  onResetFacialAnchorOffsets,
  onResetBodyMapZone,
  onSnapBodyMapPinToMesh,
  onSnapBodyMapZoneToMesh,
  onInsertContactBeat,
  onJoinSmartSnapAnchor,
  onSaveCustomSmartSnapJoin,
  onMirrorCustomSmartSnapJoin,
  onApplyPosturePreset,
  standaloneTab = false,
}) => {
  const snap = normalizeSmartSnapSettings(character.poseAssist?.smartSnap);
  const effectiveOffsets = bodyMapContext?.effectiveOffsets ?? snap.anchorOffsets ?? {};
  const bridgedIds = bodyMapContext?.bridgedIds ?? EMPTY_ANCHOR_SET;
  const assetSavedIds = bodyMapContext?.assetSavedIds ?? EMPTY_ANCHOR_SET;
  const [chartTab, setChartTab] = useState<'face' | 'body' | 'bodyMap'>('face');
  const [faceChartView, setFaceChartView] = useState<'front' | 'side'>('front');
  const [activeBodyZone, setActiveBodyZone] = useState<StoryBodyMapZoneId>(
    pinZone === 'all' ? 'headFace' : pinZone
  );
  const [connectSourceId, setConnectSourceId] = useState<StoryBodyMapConnectSourceId>('rightPalm');
  const [snapFeedback, setSnapFeedback] = useState<string | null>(null);
  const [autoPreviewBeat, setAutoPreviewBeat] = useState(true);
  const [justAddedBeat, setJustAddedBeat] = useState<string | null>(null);
  const [joinLimb, setJoinLimb] = useState<JoinLimbChoice>('rightHand');
  const [joinFeedback, setJoinFeedback] = useState<'ok' | 'miss' | null>(null);
  const [customFeedback, setCustomFeedback] = useState<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const joinTimerRef = useRef<number | null>(null);
  const customTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (joinTimerRef.current !== null) window.clearTimeout(joinTimerRef.current);
      if (customTimerRef.current !== null) window.clearTimeout(customTimerRef.current);
      if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (pinZone !== 'all' && pinZone !== activeBodyZone) {
      setActiveBodyZone(pinZone);
    }
  }, [pinZone, activeBodyZone]);

  useEffect(() => {
    if (snap.targetAnchor && snap.targetAnchor !== 'auto') {
      setJoinLimb(defaultJoinLimbForAnchor(snap.targetAnchor));
      setJoinFeedback(null);
      setCustomFeedback(null);
      const zoneForTarget = getBodyMapZoneForAnchor(snap.targetAnchor);
      if (chartTab === 'bodyMap' && zoneForTarget && zoneForTarget !== activeBodyZone) {
        setActiveBodyZone(zoneForTarget);
        onSetPinZone?.(zoneForTarget);
      }
    }
  }, [snap.targetAnchor, chartTab, activeBodyZone, onSetPinZone]);

  const flashSnapMsg = (msg: string) => {
    setSnapFeedback(msg);
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => setSnapFeedback(null), 1900);
  };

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
    if (!nextEnabled) {
      onSetPinAdjustActive?.(false);
    }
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
      ? '#8EB6CD'
      : activeDef
      ? SMART_SNAP_GROUP_COLORS[activeDef.group]
      : '#9AA39C';

  return (
    <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
      {/* Compact Header Row — stays calm until Live Poser is switched ON */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Magnet
            size={12}
            className={
              snap.enabled
                ? 'text-[#856A28] dark:text-[#DEC37E] shrink-0'
                : 'text-[#2D4F3E] dark:text-[#8BB59D] shrink-0'
            }
          />
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-[#DCE2DC] truncate">
              {standaloneTab ? 'Smart Snap' : 'Live Poser'}
            </div>
            {snap.enabled && (
              <div
                className="text-[10px] font-bold truncate"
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
          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-colors shrink-0 ${
            snap.enabled
              ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
              : 'bg-[#DCE3DA]/80 dark:bg-[#111412] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
          }`}
        >
          {snap.enabled ? 'On' : 'Off'}
        </button>
      </div>

      {/* Contextual Smart Snap Drawer — revealed only when Live Poser is active */}
      {snap.enabled && (
        <div className="px-2.5 pb-2.5 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-2.5">
          {/* Stick To header + view switch */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
              Stick To
            </span>
            <div className="inline-flex rounded-lg p-0.5 bg-[#DCE3DA]/80 dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F]">
              <button
                type="button"
                onClick={() => {
                  setChartTab('face');
                  onSetPinZone?.('headFace');
                }}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                  chartTab === 'face'
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Face
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartTab('body');
                  onSetPinAdjustActive?.(false);
                }}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                  chartTab === 'body'
                    ? 'bg-[#8EB6CD] text-[#0E110F]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Body
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartTab('bodyMap');
                  onSetPinZone?.(activeBodyZone);
                  onSetPinAdjustActive?.(true);
                  if (!marionetteMode) onSetMarionetteMode?.(true);
                  const zoneDef = BODY_MAP_ZONE_BY_ID[activeBodyZone];
                  if (
                    zoneDef &&
                    (!snap.targetAnchor ||
                      snap.targetAnchor === 'auto' ||
                      !zoneDef.anchorIds.includes(snap.targetAnchor))
                  ) {
                    patchSnap({ targetAnchor: zoneDef.anchorIds[0] }, !marionetteMode);
                  }
                }}
                title="Calibrate permanent 66-pin Character Body Map across Face, Torso, Back, Arms & Legs"
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                  chartTab === 'bodyMap'
                    ? 'bg-[#DFB684] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Body Map
              </button>
            </div>
          </div>

          {/* Isolated Target Chart */}
          <div className="relative rounded-lg bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-1.5">
            {chartTab === 'face' ? (
              <div className="relative">
                {/* Subtle Front / Side Profile toggle for Face & Depth inspection */}
                <div
                  className="absolute top-0.5 right-0.5 z-10 inline-flex rounded p-0.5 bg-[#E7ECE5]/95 dark:bg-[#161A17]/95 border border-[#BAC4BB] dark:border-[#2C352F]"
                  role="group"
                  aria-label="Face chart angle"
                >
                  <button
                    type="button"
                    onClick={() => setFaceChartView('front')}
                    aria-pressed={faceChartView === 'front'}
                    className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-extrabold leading-none whitespace-nowrap shrink-0 transition-colors ${
                      faceChartView === 'front'
                        ? 'bg-[#DEC37E] text-[#171C18]'
                        : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setFaceChartView('side')}
                    aria-pressed={faceChartView === 'side'}
                    title="Inspect vertical Height and forward Depth (e.g. muzzle/nose and tall ears) from the side"
                    className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-extrabold leading-none whitespace-nowrap shrink-0 transition-colors ${
                      faceChartView === 'side'
                        ? 'bg-[#8EB6CD] text-[#0E110F]'
                        : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Side
                  </button>
                </div>

                {faceChartView === 'front' ? (
                  <svg
                    viewBox="0 0 100 100"
                    className="w-full h-[156px] select-none"
                    role="group"
                    aria-label="Face and head front snap target selector"
                  >
                    {/* Clean stylized front head & neck silhouette */}
                    <ellipse
                      cx="50"
                      cy="49"
                      rx="29"
                      ry="34"
                      fill="rgba(154, 163, 156, 0.14)"
                      stroke="rgba(154, 163, 156, 0.42)"
                      strokeWidth="1.2"
                    />
                    <ellipse
                      cx="20"
                      cy="46"
                      rx="4.2"
                      ry="8"
                      fill="rgba(154, 163, 156, 0.12)"
                      stroke="rgba(154, 163, 156, 0.35)"
                      strokeWidth="1"
                    />
                    <ellipse
                      cx="80"
                      cy="46"
                      rx="4.2"
                      ry="8"
                      fill="rgba(154, 163, 156, 0.12)"
                      stroke="rgba(154, 163, 156, 0.35)"
                      strokeWidth="1"
                    />
                    <path
                      d="M40 80 L40 94 M60 80 L60 94"
                      stroke="rgba(154, 163, 156, 0.35)"
                      strokeWidth="1.2"
                    />
                    {/* Subtle facial orientation guides */}
                    <line
                      x1="50"
                      y1="18"
                      x2="50"
                      y2="82"
                      stroke="rgba(154, 163, 156, 0.16)"
                      strokeDasharray="2 2"
                      strokeWidth="0.8"
                    />
                    <path
                      d="M43 64 Q50 67 57 64"
                      fill="none"
                      stroke="rgba(154, 163, 156, 0.32)"
                      strokeWidth="1"
                    />
                    <text
                      x="14"
                      y="14"
                      textAnchor="middle"
                      fontSize="4.5"
                      fill="rgba(154, 163, 156, 0.68)"
                      fontWeight="700"
                    >
                      FRONT
                    </text>

                    {FACE_ANCHORS.map((def) => {
                      const baseCx = def.chartX ?? 50;
                      const baseCy = def.chartY ?? 50;
                      const off = effectiveOffsets[def.id];
                      const dx = off ? off[0] * 42 : 0;
                      const dy = off ? -off[1] * 42 : 0;
                      const cx = Math.max(6, Math.min(94, baseCx + dx));
                      const cy = Math.max(6, Math.min(94, baseCy + dy));
                      const moved = Math.hypot(cx - baseCx, cy - baseCy) > 0.6;
                      const selected = snap.targetAnchor === def.id;
                      const hasSaved = hasAnySavedJoinForAnchor(def.id);
                      const hasPinOffset = Boolean(off);
                      const isBridged = bridgedIds.has(def.id);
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
                            {hasSaved || hasPinOffset
                              ? `${def.label} (${[
                                  hasPinOffset ? 'pin repositioned' : null,
                                  hasSaved ? 'custom join saved' : null,
                                ]
                                  .filter(Boolean)
                                  .join(', ')})`
                              : def.label}
                          </title>
                          {moved && (
                            <>
                              <line
                                x1={baseCx}
                                y1={baseCy}
                                x2={cx}
                                y2={cy}
                                stroke="rgba(201, 148, 90, 0.72)"
                                strokeDasharray="1.5 1.2"
                                strokeWidth="0.9"
                              />
                              <circle
                                cx={baseCx}
                                cy={baseCy}
                                r={1.3}
                                fill="rgba(223, 182, 132, 0.55)"
                              />
                            </>
                          )}
                          <circle cx={cx} cy={cy} r={8.2} fill="transparent" />
                          {(hasSaved || hasPinOffset) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={selected ? 7.6 : 5.3}
                              fill="none"
                              stroke={isBridged && !hasSaved ? '#C9945A' : '#B4535A'}
                              strokeWidth="1.15"
                              strokeDasharray={hasPinOffset && !hasSaved ? '2 1.2' : undefined}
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
                            stroke="#161A17"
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
                    aria-label="Face and head side profile snap target selector"
                  >
                    {/* Clean stylized side-profile silhouette facing right (+Out Depth) */}
                    <path
                      d="M35 80 C24 72, 19 57, 20 43 C21 24, 34 15, 49 15 C63 15, 70 24, 71 36 L72 44 L78 51 L72 55 L73 62 L70 67 L71 72 C68 78, 60 80, 52 79 L48 79 L48 94 M35 80 L35 94"
                      fill="rgba(154, 163, 156, 0.14)"
                      stroke="rgba(154, 163, 156, 0.42)"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                    {/* Subtle ear & mouth profile ticks */}
                    <ellipse
                      cx="38"
                      cy="46"
                      rx="4.2"
                      ry="7.8"
                      fill="rgba(154, 163, 156, 0.12)"
                      stroke="rgba(154, 163, 156, 0.35)"
                      strokeWidth="1"
                    />
                    <path
                      d="M66 64 L72 64"
                      stroke="rgba(154, 163, 156, 0.35)"
                      strokeWidth="1"
                      strokeLinecap="round"
                    />
                    <line
                      x1="48"
                      y1="15"
                      x2="48"
                      y2="82"
                      stroke="rgba(154, 163, 156, 0.16)"
                      strokeDasharray="2 2"
                      strokeWidth="0.8"
                    />
                    <line
                      x1="14"
                      y1="50"
                      x2="90"
                      y2="50"
                      stroke="rgba(154, 163, 156, 0.14)"
                      strokeDasharray="2 2"
                      strokeWidth="0.8"
                    />
                    <text
                      x="12"
                      y="14"
                      textAnchor="start"
                      fontSize="4.3"
                      fill="rgba(154, 163, 156, 0.68)"
                      fontWeight="700"
                    >
                      BACK
                    </text>
                    <text
                      x="89"
                      y="93"
                      textAnchor="end"
                      fontSize="4.3"
                      fill="rgba(142, 182, 205, 0.85)"
                      fontWeight="700"
                    >
                      OUT (+Z) →
                    </text>

                    {(
                      [
                        { id: 'crown' as StoryContactAnchorId, x: 48, y: 15 },
                        { id: 'backOfHead' as StoryContactAnchorId, x: 20, y: 34 },
                        {
                          id: (snap.targetAnchor === 'leftEar' ||
                          (snap.anchorOffsets?.leftEar && !snap.anchorOffsets?.rightEar)
                            ? 'leftEar'
                            : 'rightEar') as StoryContactAnchorId,
                          x: 38,
                          y: 46,
                        },
                        {
                          id: (snap.targetAnchor === 'leftEye' ||
                          (snap.anchorOffsets?.leftEye && !snap.anchorOffsets?.rightEye)
                            ? 'leftEye'
                            : 'rightEye') as StoryContactAnchorId,
                          x: 66,
                          y: 39,
                        },
                        {
                          id: (snap.targetAnchor === 'leftCheek' ||
                          (snap.anchorOffsets?.leftCheek && !snap.anchorOffsets?.rightCheek)
                            ? 'leftCheek'
                            : 'rightCheek') as StoryContactAnchorId,
                          x: 56,
                          y: 56,
                        },
                        { id: 'nose' as StoryContactAnchorId, x: 78, y: 50 },
                        { id: 'mouth' as StoryContactAnchorId, x: 73, y: 64 },
                        { id: 'chin' as StoryContactAnchorId, x: 67, y: 78 },
                      ] as const
                    ).map((slot) => {
                      const def = CONTACT_ANCHOR_BY_ID[slot.id];
                      if (!def) return null;
                      const off = effectiveOffsets[slot.id];
                      const dx = off ? off[2] * 44 : 0; // Depth (+Z forward -> +X in right-facing profile)
                      const dy = off ? -off[1] * 44 : 0; // Height (+Y up -> -Y in SVG)
                      const cx = Math.max(6, Math.min(94, slot.x + dx));
                      const cy = Math.max(6, Math.min(94, slot.y + dy));
                      const moved = Math.hypot(cx - slot.x, cy - slot.y) > 0.6;
                      const oppId = getOppositeContactAnchorId(slot.id);
                      const selected =
                        snap.targetAnchor === slot.id ||
                        (oppId !== slot.id && snap.targetAnchor === oppId);
                      const hasSaved =
                        hasAnySavedJoinForAnchor(slot.id) ||
                        (oppId !== slot.id && hasAnySavedJoinForAnchor(oppId));
                      const hasPinOffset = Boolean(
                        off || (oppId !== slot.id && effectiveOffsets[oppId])
                      );
                      const isBridged =
                        bridgedIds.has(slot.id) || (oppId !== slot.id && bridgedIds.has(oppId));
                      const col = SMART_SNAP_GROUP_COLORS[def.group];
                      return (
                        <g
                          key={slot.id}
                          onClick={() => handlePickAnchor(slot.id)}
                          className="cursor-pointer"
                          role="button"
                          aria-label={`Stick to ${def.label} (side profile)`}
                          aria-pressed={selected}
                        >
                          <title>
                            {hasSaved || hasPinOffset
                              ? `${def.label} (${[
                                  hasPinOffset ? 'pin repositioned' : null,
                                  hasSaved ? 'custom join saved' : null,
                                ]
                                  .filter(Boolean)
                                  .join(', ')})`
                              : def.label}
                          </title>
                          {moved && (
                            <>
                              <line
                                x1={slot.x}
                                y1={slot.y}
                                x2={cx}
                                y2={cy}
                                stroke="rgba(201, 148, 90, 0.72)"
                                strokeDasharray="1.5 1.2"
                                strokeWidth="0.9"
                              />
                              <circle
                                cx={slot.x}
                                cy={slot.y}
                                r={1.3}
                                fill="rgba(223, 182, 132, 0.55)"
                              />
                            </>
                          )}
                          <circle cx={cx} cy={cy} r={8.2} fill="transparent" />
                          {(hasSaved || hasPinOffset) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={selected ? 7.6 : 5.3}
                              fill="none"
                              stroke={isBridged && !hasSaved ? '#C9945A' : '#B4535A'}
                              strokeWidth="1.15"
                              strokeDasharray={hasPinOffset && !hasSaved ? '2 1.2' : undefined}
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
                            stroke="#161A17"
                            strokeWidth="1"
                            opacity={selected ? 1 : 0.78}
                          />
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>
            ) : chartTab === 'body' ? (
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
                  fill="rgba(154, 163, 156, 0.15)"
                  stroke="rgba(154, 163, 156, 0.42)"
                  strokeWidth="1"
                />
                <path
                  d="M34 21 L66 21 L62 56 L38 56 Z"
                  fill="rgba(154, 163, 156, 0.15)"
                  stroke="rgba(154, 163, 156, 0.42)"
                  strokeWidth="1.1"
                />
                {/* Arms (exact bilateral symmetry) */}
                <path
                  d="M34 23 L22 39 L16 52 M66 23 L78 39 L84 52"
                  fill="none"
                  stroke="rgba(154, 163, 156, 0.36)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Legs */}
                <path
                  d="M42 56 L39 74 L37 88 M58 56 L61 74 L63 88"
                  fill="none"
                  stroke="rgba(154, 163, 156, 0.36)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="86"
                  y="17"
                  textAnchor="middle"
                  fontSize="4.6"
                  fill="rgba(154, 163, 156, 0.72)"
                  fontWeight="700"
                >
                  BACK
                </text>

                {BODY_ANCHORS.map((def) => {
                  const cx = def.chartX ?? 50;
                  const cy = def.chartY ?? 50;
                  const selected = snap.targetAnchor === def.id;
                  const hasSaved = hasAnySavedJoinForAnchor(def.id);
                  const hasPinOffset = Boolean(effectiveOffsets[def.id]);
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
                        {hasSaved || hasPinOffset
                          ? `${def.label} (${[
                              hasPinOffset ? 'pin calibrated' : null,
                              hasSaved ? 'custom join saved' : null,
                            ]
                              .filter(Boolean)
                              .join(', ')})`
                          : def.label}
                      </title>
                      <circle cx={cx} cy={cy} r={8.2} fill="transparent" />
                      {(hasSaved || hasPinOffset) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={selected ? 7.6 : 5.3}
                          fill="none"
                          stroke="#B4535A"
                          strokeWidth="1.15"
                          strokeDasharray={hasPinOffset && !hasSaved ? '2 1.2' : undefined}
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
                        stroke="#161A17"
                        strokeWidth="1"
                        opacity={selected ? 1 : 0.82}
                      />
                    </g>
                  );
                })}
              </svg>
            ) : (
              /* Categorized 66-Pin Character Body Map Zone Explorer */
              <div className="space-y-1.5">
                {/* Persistence + Face Rig Auto-Bridge status bar */}
                <div className="flex items-center justify-between gap-1.5 px-0.5 text-[10px]">
                  <span className="font-extrabold text-[#8E5B28] dark:text-[#DFB684] truncate">
                    {bodyMapContext?.hasLinkedAsset
                      ? `Saved to ${bodyMapContext.assetName ?? 'Character'}`
                      : 'Scene Body Map'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {bridgedIds.size > 0 && (
                      <span
                        title="Facial landmarks from Face Setup are automatically synced into this Body Map with zero duplicate work"
                        className="px-1.5 py-0.5 rounded bg-[#C9945A]/15 border border-[#C9945A]/45 text-[#8E5B28] dark:text-[#DFB684] font-extrabold text-[10px] inline-flex items-center gap-1"
                      >
                        <Sparkles size={9} />
                        <span>Face Rig ({bridgedIds.size})</span>
                      </span>
                    )}
                    {onSetPinAdjustActive && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !pinAdjustActive;
                          if (next && !marionetteMode) onSetMarionetteMode?.(true);
                          onSetPinZone?.(activeBodyZone);
                          onSetPinAdjustActive(next);
                        }}
                        aria-pressed={pinAdjustActive}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold transition-colors ${
                          pinAdjustActive
                            ? 'bg-[#C9945A]/20 text-[#8E5B28] dark:text-[#DEC37E] border-[#C9945A]/70'
                            : 'bg-transparent text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                        }`}
                      >
                        {pinAdjustActive ? '3D Pins On' : 'Show 3D Pins'}
                      </button>
                    )}
                  </div>
                </div>

                {/* 5 Anatomical Zone Tabs */}
                <div className="grid grid-cols-5 gap-1">
                  {BODY_MAP_ZONES.map((z) => {
                    const isActive = activeBodyZone === z.id;
                    const calibratedCount = z.anchorIds.filter((id) =>
                      Boolean(effectiveOffsets[id])
                    ).length;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => {
                          setActiveBodyZone(z.id);
                          onSetPinZone?.(z.id);
                          if (!pinAdjustActive) onSetPinAdjustActive?.(true);
                          if (
                            !snap.targetAnchor ||
                            snap.targetAnchor === 'auto' ||
                            !z.anchorIds.includes(snap.targetAnchor)
                          ) {
                            patchSnap({ targetAnchor: z.anchorIds[0] });
                          }
                        }}
                        title={z.label}
                        aria-pressed={isActive}
                        className={`py-1 px-1 rounded-md border text-[10px] font-extrabold transition-colors flex flex-col items-center justify-center leading-tight ${
                          isActive
                            ? 'bg-[#DFB684] text-[#171C18] border-[#A88B44]/50'
                            : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#C4CCC5] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#C9945A]'
                        }`}
                      >
                        <span className="truncate w-full text-center">{z.shortLabel}</span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isActive ? 'text-[#171C18]/80' : 'text-slate-500 dark:text-[#849088]'
                          }`}
                        >
                          {calibratedCount}/{z.anchorIds.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Categorized Pin Buttons for Active Zone */}
                <div className="max-h-[146px] overflow-y-auto pr-0.5 grid grid-cols-2 gap-1">
                  {(BODY_MAP_ZONE_BY_ID[activeBodyZone]?.anchorIds ?? []).map((anchorId) => {
                    const def = CONTACT_ANCHOR_BY_ID[anchorId];
                    if (!def) return null;
                    const selected = snap.targetAnchor === anchorId;
                    const isBridged = bridgedIds.has(anchorId);
                    const isCustomSaved =
                      assetSavedIds.has(anchorId) || Boolean(snap.anchorOffsets?.[anchorId]);
                    const hasOffset = Boolean(effectiveOffsets[anchorId]);
                    return (
                      <button
                        key={anchorId}
                        type="button"
                        onClick={() => {
                          patchSnap({ targetAnchor: anchorId });
                          onSetPinZone?.(activeBodyZone);
                          if (!pinAdjustActive) onSetPinAdjustActive?.(true);
                        }}
                        aria-pressed={selected}
                        title={
                          isBridged
                            ? `${def.label} (auto-synced from Face Setup)`
                            : isCustomSaved
                            ? `${def.label} (calibrated & saved)`
                            : def.label
                        }
                        className={`px-1.5 py-1 rounded-md border text-[10px] font-extrabold text-left inline-flex items-center justify-between gap-1 transition-colors ${
                          selected
                            ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                            : 'bg-[#E7ECE5]/85 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#C9945A]'
                        }`}
                      >
                        <span className="truncate">{def.shortLabel}</span>
                        {hasOffset && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              selected
                                ? 'bg-[#171C18]'
                                : isBridged && !isCustomSaved
                                ? 'bg-[#C9945A]'
                                : 'bg-[#B4535A]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quiet active target readout & Facial Pin adjust toggle inside the corner */}
            <div className="mt-1 px-1 flex items-center justify-between gap-1.5 text-[10px]">
              <span className="font-bold text-slate-700 dark:text-[#DCE2DC] inline-flex items-center gap-1.5 truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeColor }}
                />
                <span className="truncate">{activeLabel}</span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {chartTab === 'face' && onSetPinAdjustActive && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !pinAdjustActive;
                      if (
                        next &&
                        (!snap.targetAnchor ||
                          snap.targetAnchor === 'auto' ||
                          !isFacialContactAnchorId(snap.targetAnchor))
                      ) {
                        patchSnap({ targetAnchor: 'nose' }, !marionetteMode);
                      } else if (next && !marionetteMode) {
                        onSetMarionetteMode?.(true);
                      }
                      onSetPinAdjustActive(next);
                    }}
                    aria-pressed={pinAdjustActive}
                    title="Reposition facial magnetic pins in 3D or by sliders (for animal ears, muzzles, or stylized heads)"
                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors ${
                      pinAdjustActive
                        ? 'bg-[#C9945A]/20 text-[#8E5B28] dark:text-[#DEC37E] border-[#C9945A]/70'
                        : 'bg-transparent text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E]'
                    }`}
                  >
                    <SlidersHorizontal size={9} />
                    <span>{pinAdjustActive ? 'Done Pins' : 'Adjust Pins'}</span>
                  </button>
                )}
                {snap.targetAnchor && (
                  <button
                    type="button"
                    onClick={() => patchSnap({ targetAnchor: null })}
                    className="inline-flex items-center gap-0.5 font-bold text-slate-500 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E] shrink-0"
                  >
                    <RotateCcw size={9} />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Contextual Magnetic Pin Repositioning Drawer — visible in Face Adjust Pins mode OR Body Map tab */}
          {((chartTab === 'face' && pinAdjustActive) || chartTab === 'bodyMap') && (() => {
            const isBodyMapMode = chartTab === 'bodyMap';
            const zoneAnchors = isBodyMapMode
              ? BODY_MAP_ZONE_BY_ID[activeBodyZone]?.anchorIds ?? []
              : FACE_ANCHORS.map((d) => d.id);
            const customCountInZone = zoneAnchors.filter((id) =>
              Boolean(effectiveOffsets[id])
            ).length;
            const editableAnchor =
              activeDef &&
              activeDef.id !== 'propSurface' &&
              (isBodyMapMode || isFacialContactAnchorId(activeDef.id))
                ? activeDef
                : null;
            const currentOff: [number, number, number] = editableAnchor
              ? effectiveOffsets[editableAnchor.id] ?? [0, 0, 0]
              : [0, 0, 0];
            const isBridgedPin = Boolean(editableAnchor && bridgedIds.has(editableAnchor.id));
            const isSavedPin = Boolean(
              editableAnchor &&
                (assetSavedIds.has(editableAnchor.id) || snap.anchorOffsets?.[editableAnchor.id])
            );
            const oppId = editableAnchor ? getOppositeContactAnchorId(editableAnchor.id) : null;
            const hasPair = Boolean(oppId && editableAnchor && oppId !== editableAnchor.id);
            const hasAnyOffsetOnPin =
              Math.abs(currentOff[0]) > 1e-4 ||
              Math.abs(currentOff[1]) > 1e-4 ||
              Math.abs(currentOff[2]) > 1e-4;

            const commitOffset = (nextVec: [number, number, number] | null) => {
              if (!editableAnchor) return;
              const clean = nextVec ? normalizeAnchorOffsetVec(nextVec) : null;
              if (onUpdateAnchorOffset) {
                onUpdateAnchorOffset(character.id, editableAnchor.id, clean, pinMirrorPaired);
              } else {
                patchSnap({
                  anchorOffsets: buildUpdatedAnchorOffsetsMap(
                    snap.anchorOffsets,
                    editableAnchor.id,
                    clean,
                    pinMirrorPaired
                  ),
                  customJoins: clearCustomJoinsForAnchor(
                    snap.customJoins,
                    editableAnchor.id,
                    pinMirrorPaired
                  ),
                });
              }
            };

            const axisRows: Array<{
              idx: 0 | 1 | 2;
              label: string;
              hint: string;
            }> = [
              { idx: 0, label: 'Side (L / R)', hint: 'Shift left (+L) or right (-R) across body' },
              { idx: 1, label: 'Height (Up)', hint: 'Raise (+) or lower (-) vertically' },
              { idx: 2, label: 'Depth (Out)', hint: 'Push forward (+Z) or pull back (-Z)' },
            ];

            return (
              <div className="rounded-lg bg-[#DCE3DA]/80 dark:bg-[#111412] border border-[#C9945A]/50 p-2 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E5B28] dark:text-[#DEC37E] truncate">
                      {editableAnchor ? `${editableAnchor.label} Pin` : 'Pick a pin'}
                    </div>
                    {editableAnchor && (
                      <div className="text-[10px] font-semibold text-slate-600 dark:text-[#849088] truncate">
                        {isBridgedPin && !isSavedPin
                          ? 'Auto-synced from Face Setup'
                          : hasPair && pinMirrorPaired && oppId
                          ? `Mirrored with ${CONTACT_ANCHOR_BY_ID[oppId]?.shortLabel}`
                          : isSavedPin
                          ? 'Calibrated & saved'
                          : 'Bone default spot'}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                    {onSetPinSurfaceConform && (
                      <button
                        type="button"
                        onClick={() => onSetPinSurfaceConform(!pinSurfaceConform)}
                        aria-pressed={pinSurfaceConform}
                        title="Mesh Glue: dragged pins automatically slide across the 3D skin surface and align with outward normals (hold Shift to adjust depth manually)"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                          pinSurfaceConform
                            ? 'bg-[#C9945A]/20 text-[#8E5B28] dark:text-[#DEC37E] border-[#C9945A]/70'
                            : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                        }`}
                      >
                        <Magnet size={9} />
                        <span>Glue</span>
                      </button>
                    )}
                    {onSetPinPalmPreview && (
                      <button
                        type="button"
                        onClick={() => onSetPinPalmPreview(!pinPalmPreview)}
                        aria-pressed={pinPalmPreview}
                        title="Show 3D translucent ghost palm at exact contact distance on the selected pin"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                          pinPalmPreview
                            ? 'bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E] border-[#A88B44]/60'
                            : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                        }`}
                      >
                        <Hand size={9} />
                        <span>Palm</span>
                      </button>
                    )}
                    {editableAnchor && hasPair && onSetPinMirrorPaired && (
                      <button
                        type="button"
                        onClick={() => onSetPinMirrorPaired(!pinMirrorPaired)}
                        aria-pressed={pinMirrorPaired}
                        title="Keep left and right pins symmetric as you move them"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                          pinMirrorPaired
                            ? 'bg-[#DFB684]/20 text-[#8E5B28] dark:text-[#DFB684] border-[#C9945A]/65'
                            : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                        }`}
                      >
                        <FlipHorizontal2 size={9} />
                        <span>Mirror</span>
                      </button>
                    )}
                    {editableAnchor && hasAnyOffsetOnPin && (
                      <button
                        type="button"
                        onClick={() => commitOffset(null)}
                        title={`Reset ${editableAnchor.label} pin to default spot`}
                        className="px-1.5 py-0.5 rounded text-[10px] font-extrabold border bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E] whitespace-nowrap shrink-0 transition-colors"
                      >
                        Reset
                      </button>
                    )}
                    {customCountInZone > 0 &&
                      (isBodyMapMode ? onResetBodyMapZone : onResetFacialAnchorOffsets) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isBodyMapMode && onResetBodyMapZone) {
                              onResetBodyMapZone(character.id, activeBodyZone);
                              flashSnapMsg('Zone reset');
                            } else {
                              onResetFacialAnchorOffsets?.(character.id);
                            }
                          }}
                          title={
                            isBodyMapMode
                              ? `Reset calibrated pins in ${BODY_MAP_ZONE_BY_ID[activeBodyZone]?.label}`
                              : 'Reset all custom facial pin positions for this character'
                          }
                          className="px-1.5 py-0.5 rounded text-[10px] font-extrabold border bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E] whitespace-nowrap shrink-0 transition-colors"
                        >
                          Reset {isBodyMapMode ? 'Zone' : 'All'} ({customCountInZone})
                        </button>
                      )}
                  </div>
                </div>

                {/* Orthographic Profile Lock Switcher — exact flat Front/Side/Top views while panning & zooming */}
                {onChangeOrthoLockMode && (
                  <div className="flex items-center justify-between gap-1.5 rounded-md bg-[#E7ECE5]/75 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] p-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E5B28] dark:text-[#DFB684] inline-flex items-center gap-1 pl-0.5 shrink-0">
                      <Scan size={9} />
                      <span>Profile</span>
                    </span>
                    <div
                      className="grid grid-cols-5 gap-0.5 flex-1 max-w-[205px]"
                      role="group"
                      aria-label="Orthographic profile camera lock"
                    >
                      {(
                        [
                          { id: 'off', label: '3D', title: 'Free 3D perspective camera' },
                          { id: 'front', label: 'Front', title: 'Lock Front orthographic profile (Pan & Zoom stay active)' },
                          { id: 'left', label: 'Left', title: 'Lock Left side orthographic profile (Pan & Zoom stay active)' },
                          { id: 'right', label: 'Right', title: 'Lock Right side orthographic profile (Pan & Zoom stay active)' },
                          { id: 'top', label: 'Top', title: 'Lock Top orthographic profile (Pan & Zoom stay active)' },
                        ] as const
                      ).map((opt) => {
                        const activeOpt = orthoLockMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.title}
                            aria-pressed={activeOpt}
                            onClick={() => onChangeOrthoLockMode(opt.id)}
                            className={`py-0.5 px-1 rounded text-[10px] font-extrabold leading-tight transition-colors ${
                              activeOpt
                                ? opt.id === 'off'
                                  ? 'bg-[#5A8770] text-white'
                                  : 'bg-[#DFB684] text-[#171C18]'
                                : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 1-Click 3D Mesh Raycast Skin Snapping Controls */}
                {(onSnapBodyMapPinToMesh || onSnapBodyMapZoneToMesh) && editableAnchor && (
                  <div className="flex items-center gap-1">
                    {onSnapBodyMapPinToMesh && (
                      <button
                        type="button"
                        onClick={() => {
                          const ok = onSnapBodyMapPinToMesh(character.id, editableAnchor.id);
                          flashSnapMsg(ok ? 'Snapped to skin' : 'No mesh hit');
                        }}
                        title="Raycast this pin straight onto the character's 3D skin mesh and capture its outward surface normal"
                        className="flex-1 py-1 px-1.5 rounded-md border border-[#C9945A]/65 bg-[#C9945A]/15 hover:bg-[#C9945A]/25 text-[#8E5B28] dark:text-[#DFB684] text-[10px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <Crosshair size={10} className="shrink-0" />
                        <span className="truncate">Snap to Skin</span>
                      </button>
                    )}
                    {onSnapBodyMapZoneToMesh && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetZone = isBodyMapMode ? activeBodyZone : 'headFace';
                          const count = onSnapBodyMapZoneToMesh(character.id, targetZone);
                          flashSnapMsg(count > 0 ? `Snapped ${count} pins` : 'No mesh hit');
                        }}
                        title="Automatically raycast every pin in this zone onto the character's 3D skin surface"
                        className="flex-1 py-1 px-1.5 rounded-md border border-[#BAC4BB] dark:border-[#2C352F] bg-[#F3F5F2]/80 dark:bg-[#161A17] hover:border-[#C9945A] text-slate-700 dark:text-[#DCE2DC] text-[10px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <Sparkles size={10} className="shrink-0 text-[#C9945A]" />
                        <span className="truncate">
                          {snapFeedback ??
                            `Snap ${
                              isBodyMapMode
                                ? BODY_MAP_ZONE_BY_ID[activeBodyZone]?.shortLabel ?? 'Zone'
                                : 'Face'
                            }`}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {editableAnchor ? (
                  <div className="space-y-1.5">
                    {axisRows.map((row) => {
                      const val = currentOff[row.idx];
                      return (
                        <div key={row.idx} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                if (Math.abs(val) > 1e-4) {
                                  const next: [number, number, number] = [
                                    currentOff[0],
                                    currentOff[1],
                                    currentOff[2],
                                  ];
                                  next[row.idx] = 0;
                                  commitOffset(next);
                                }
                              }}
                              title={`${row.hint} (click label to zero)`}
                              className="font-bold text-slate-700 dark:text-[#C4CCC5] hover:text-[#856A28] dark:hover:text-[#DEC37E] text-left"
                            >
                              {row.label}
                            </button>
                            <span className="font-mono tabular-nums text-[10px] text-slate-700 dark:text-[#DCE2DC]">
                              {val >= 0 ? `+${val.toFixed(2)}` : val.toFixed(2)}m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-0.95}
                            max={0.95}
                            step={0.005}
                            value={val}
                            onChange={(e) => {
                              const next: [number, number, number] = [
                                currentOff[0],
                                currentOff[1],
                                currentOff[2],
                              ];
                              next[row.idx] = Number(e.target.value);
                              commitOffset(next);
                            }}
                            className="w-full h-1.5 cursor-pointer accent-[#C9945A]"
                          />
                        </div>
                      );
                    })}
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-[#849088] leading-snug pt-0.5">
                      Drag pins on skin to hug mesh · Hold Shift or turn Glue off for Out/Back depth.
                    </div>
                    {hasAnySavedJoinForAnchor(editableAnchor.id) && (
                      <div className="mt-1 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-[#8E5B28] dark:text-[#DFB684] truncate">
                          Saved join overrides this pin
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            patchSnap({
                              customJoins: clearCustomJoinsForAnchor(
                                snap.customJoins,
                                editableAnchor.id,
                                pinMirrorPaired
                              ),
                            });
                            flashCustom('Pin active');
                          }}
                          className="px-1.5 py-0.5 rounded border border-[#C9945A]/60 bg-[#C9945A]/15 text-[#8E5B28] dark:text-[#DFB684] font-extrabold shrink-0 hover:bg-[#C9945A]/25 transition-colors"
                        >
                          Use Pin
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                    Click any pin above or drag a pin directly in 3D to calibrate it.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Connect Part A -> Part B Pose Builder (visible in Body Map tab) */}
          {chartTab === 'bodyMap' && onJoinSmartSnapAnchor && activeDef && activeDef.id !== 'propSurface' && (() => {
            const sourceDef =
              BODY_MAP_CONNECT_SOURCE_BY_ID[connectSourceId] ?? BODY_MAP_CONNECT_SOURCES[0];
            return (
              <div className="rounded-lg bg-[#DCE3DA]/80 dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#DCE2DC] inline-flex items-center gap-1">
                    <Link2 size={10} className="text-[#856A28] dark:text-[#DEC37E]" />
                    <span>Connect Part A → Part B</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={connectSourceId}
                    onChange={(e) =>
                      setConnectSourceId(e.target.value as StoryBodyMapConnectSourceId)
                    }
                    aria-label="Part A source limb and contact surface"
                    className="flex-1 min-w-0 px-1.5 py-1 rounded-md bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-extrabold text-slate-800 dark:text-[#DCE2DC] focus:outline-none focus:border-[#DEC37E]"
                  >
                    {BODY_MAP_CONNECT_SOURCES.map((src) => (
                      <option key={src.id} value={src.id}>
                        {src.label}
                      </option>
                    ))}
                  </select>
                  <ArrowRight size={11} className="text-slate-500 dark:text-[#9AA39C] shrink-0" />
                  <span
                    className="px-1.5 py-1 rounded-md bg-[#F3F5F2]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-extrabold text-slate-800 dark:text-[#DEC37E] truncate max-w-[105px]"
                    title={activeDef.label}
                  >
                    {activeDef.shortLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ok = onJoinSmartSnapAnchor(
                      character.id,
                      activeDef.id,
                      sourceDef.limbChoice,
                      { contactSurface: sourceDef.contactSurface }
                    );
                    setJoinFeedback(ok ? 'ok' : 'miss');
                    if (joinTimerRef.current !== null) window.clearTimeout(joinTimerRef.current);
                    joinTimerRef.current = window.setTimeout(() => setJoinFeedback(null), 1500);
                  }}
                  className="w-full py-1.5 px-2 rounded-md bg-[#DEC37E] hover:bg-[#E7D094] text-[#171C18] border border-[#A88B44]/60 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Magnet size={11} className="shrink-0" />
                  <span className="truncate">
                    {joinFeedback === 'ok'
                      ? `Connected ${sourceDef.shortLabel} → ${activeDef.shortLabel}`
                      : joinFeedback === 'miss'
                      ? 'Out of reach'
                      : `Connect ${sourceDef.shortLabel} → ${activeDef.shortLabel}`}
                  </span>
                </button>
              </div>
            );
          })()}

          {/* One-click Auto-Position / Join + Save & Mirror Manual Join */}
          {chartTab !== 'bodyMap' && onJoinSmartSnapAnchor && activeDef && (() => {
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
              <div className="rounded-lg bg-[#DCE3DA]/80 dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] p-1.5 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  {activeDef.compatibleLimbs.includes('leftHand') &&
                    activeDef.compatibleLimbs.includes('rightHand') && (
                      <div className="inline-flex rounded-md p-0.5 bg-[#F3F5F2]/80 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] shrink-0">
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
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold transition-colors ${
                              joinLimb === opt.id
                                ? 'bg-[#8EB6CD] text-[#0E110F]'
                                : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-white'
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
                    className="flex-1 min-w-0 py-1.5 px-2 rounded-md bg-[#DEC37E] hover:bg-[#E7D094] text-[#171C18] border border-[#A88B44]/60 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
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
                        className="w-1.5 h-1.5 rounded-full bg-[#2D4F3E] shrink-0"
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
                      className={`flex-1 min-w-0 py-1 px-1.5 rounded-md text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                        isCustomActive
                          ? 'bg-[#5A8770]/20 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/65 hover:bg-[#5A8770]/30'
                          : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#5A8770]'
                      }`}
                    >
                      {customFeedback === 'Saved' ? (
                        <Check size={10} className="shrink-0 text-[#5A8770] dark:text-[#8BB59D]" />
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
                        className="flex-1 min-w-0 py-1 px-1.5 rounded-md text-[10px] font-extrabold border bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5] hover:text-[#3F6B82] dark:hover:text-[#8EB6CD] inline-flex items-center justify-center gap-1 transition-colors"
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
                        title={`Clear saved hand pose and snap directly to the ${activeDef.label} pin`}
                        className="px-1.5 py-1 rounded-md border bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] hover:text-[#856A28] dark:hover:text-[#DEC37E] text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                        aria-label="Use pin instead of saved join"
                      >
                        <RotateCcw size={9.5} />
                        <span>Use Pin</span>
                      </button>
                    )}
                  </div>
                )}
                {isCustomActive && (
                  <div className="px-0.5 text-[10px] font-semibold text-[#2D4F3E] dark:text-[#8BB59D] leading-snug">
                    Saved hand pose active (overrides {activeDef.shortLabel} pin). Click Use Pin to follow the pin dot.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Contextual One-Click Contact Beats — appears ONLY for the selected target anchor */}
          {onInsertContactBeat && contextualBeats.length > 0 && (
            <div className="rounded-lg bg-[#DCE3DA]/70 dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] p-1.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
                  Quick Beats
                </span>
                <div className="flex items-center gap-1.5">
                  {justAddedBeat && (
                    <span className="text-[10px] font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
                      {autoPreviewBeat ? `Previewing ${justAddedBeat}` : `Added ${justAddedBeat}`}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setAutoPreviewBeat((v) => !v)}
                    aria-pressed={autoPreviewBeat}
                    title="Automatically play through the beat once right after adding it"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border transition-colors ${
                      autoPreviewBeat
                        ? 'bg-[#5A8770]/20 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]/60'
                        : 'bg-transparent text-slate-500 dark:text-[#849088] border-[#BAC4BB] dark:border-[#2C352F]'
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
                      className="px-2 py-1.5 rounded-md bg-[#F3F5F2]/90 dark:bg-[#161A17] hover:bg-[#DEC37E] text-slate-800 dark:text-[#DCE2DC] hover:text-[#171C18] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#A88B44] text-[10px] font-extrabold inline-flex items-center justify-between gap-1 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Play size={9} className="shrink-0" />
                        <span className="truncate">{beat.shortLabel}</span>
                        {usesSavedJoin && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#5A8770] dark:bg-[#8BB59D] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-[10px] opacity-70 shrink-0">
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
                  ? 'bg-[#8E7EB5]/25 text-[#514275] dark:text-[#BFB4DB] border-[#8E7EB5]'
                  : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#8E7EB5]'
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
                  ? 'bg-[#6398B5]/25 text-[#3F6B82] dark:text-[#8EB6CD] border-[#6398B5]'
                  : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5]'
              }`}
            >
              Nearest Part
            </button>
          </div>

          {/* Magnetic Strength */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-slate-600 dark:text-[#9AA39C]">
                Snap Pull &amp; Palm Turn
              </span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-[#DCE2DC]">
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
              className="w-full h-1.5 cursor-pointer accent-[#DEC37E]"
            />
          </div>

          {/* Scoped Counterbalance & Standing-Leg Stay — gently dims to Grounded when seated or lying */}
          <div
            className={`flex items-center justify-between gap-2 pt-0.5 transition-opacity ${
              isSeatedOrReclined ? 'opacity-55' : 'opacity-100'
            }`}
          >
            <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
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
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition-colors ${
                isSeatedOrReclined
                  ? 'bg-[#DCE3DA]/55 dark:bg-[#111412] text-slate-500 dark:text-[#849088] border-[#BAC4BB]/70 dark:border-[#2C352F]'
                  : snap.autoCounterbalance
                  ? 'bg-[#5A8770]/20 text-[#2D4F3E] dark:text-[#8BB59D] border-[#5A8770]'
                  : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-500 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
              }`}
            >
              {isSeatedOrReclined ? 'Grounded' : snap.autoCounterbalance ? 'On' : 'Off'}
            </button>
          </div>

          {/* Single-Drag Posture Continuum (Stand -> Squat -> Sit -> Lie -> Roll) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
                Posture Flow
              </span>
              <button
                type="button"
                onClick={() => patchSnap({ postureFlow: snap.postureFlow === false })}
                title="Drag hips, chest, or head down to Squat & Sit, down & back to Lie Down, or pull a shoulder while lying to Roll Over"
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition-colors ${
                  snap.postureFlow !== false
                    ? 'bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E] border-[#A88B44]/65'
                    : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-500 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F]'
                }`}
              >
                {snap.postureFlow !== false ? 'On' : 'Off'}
              </button>
            </div>
            {snap.postureFlow !== false && (
              <div className="text-[10px] font-semibold text-slate-500 dark:text-[#849088] leading-snug">
                Drag hips, chest, or head down to squat &amp; sit, down &amp; back to lie, or pull a shoulder while lying to roll.
              </div>
            )}
          </div>

          {/* Direct One-Click Body Postures (inside drawer when embedded) */}
          {!standaloneTab && onApplyPosturePreset && (
            <div className="space-y-1 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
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
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                          : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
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
        <div className="px-2.5 pb-2.5 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F] space-y-1">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C]">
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
                      ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]/60'
                      : 'bg-[#F3F5F2]/80 dark:bg-[#161A17] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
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

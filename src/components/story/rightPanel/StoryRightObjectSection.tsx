import React, { useMemo, useState } from 'react';
import {
  Armchair,
  ArrowDownToLine,
  ChevronDown,
  Eye,
  EyeOff,
  Hand,
  KeyRound,
  Link2,
  Lock,
  Move,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Scale3d,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Unlink,
  Unlock,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  AudioClipMeta,
  CustomClipSlot,
  StoryAttachJoint,
  StoryCollisionTriggerRule,
  StoryHandPose,
  StoryMaterialFinish,
  StoryObjectInteractionCapability,
  StoryPropColliderSettings,
  StoryPropColliderShape,
  StoryPropHandShape,
  StoryPropPhysicsSettings,
  StoryPropPickupHeight,
  StoryPropSetup,
  StoryPropSetupRole,
  StorySceneItem,
  StorySceneState,
  StorySeatSpotPreset,
  StorySecondaryMotionSettings,
} from '../../../types/maker';
import {
  DEFAULT_PROP_COLLIDER,
  normalizePropCollider,
} from '../../../three/story/storyBodyCollision';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  getObjectCapabilityDef,
  getObjectCapabilityLiveState,
  OBJECT_CAPABILITY_DEFS,
  OBJECT_CAPABILITY_GROUPS,
} from '../storyObjectCapabilities';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  clampNum,
  evaluateItemAttachmentAtTime,
  STORY_ATTACH_JOINTS,
  STORY_EXPRESSION_PRESETS,
} from '../storyHelpers';
import {
  createDefaultPropSetup,
  getHandShapeCurlPreset,
  resolveEffectivePropSetup,
  resolveSeatSpotLocalX,
  saveLocalStoryPropDefaults,
} from '../storyPropDefaults';
import { getActiveTargetLayer } from '../storyLayerCurveHelpers';
import { normalizeStoryHandGripValue } from './StoryHandGripControllerCard';
import { MOTION_SLOTS, SliderNumericPair, TEXTURE_FINISHES } from './StoryRightShared';

export interface StoryRightObjectSectionProps {
  sceneState: StorySceneState;
  sceneItem: StorySceneItem;
  playhead: number;
  characters: StorySceneItem[];
  nonAudioTargets: StorySceneItem[];
  audioClips: AudioClipMeta[];
  smoothStrength: number;
  onChangeSmoothStrength: (next: number) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onKeyAttachObject?: (
    itemId: string,
    parentItemId: string,
    attachJoint: StoryAttachJoint,
    fitOverride?: {
      localPosition?: [number, number, number];
      localRotationDeg?: [number, number, number];
      scale?: [number, number, number];
    }
  ) => void;
  onDetachObjectAtPlayhead?: (itemId: string, opts?: { withPhysicsThrow?: boolean }) => void;
  onUpdateAttachmentOffset?: (
    itemId: string,
    patch: {
      localPosition?: [number, number, number];
      localRotationDeg?: [number, number, number];
      scale?: [number, number, number];
    }
  ) => void;
  onDeleteAttachmentKey?: (itemId: string, attachKeyId: string) => void;
  onKeyItemTransform?: (itemId: string) => void;
  onJumpToTime?: (tNorm: number) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    pose: Partial<StoryHandPose>,
    mirrorOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onBakePropPhysics: (itemId: string) => void;
  onSmoothItemPath: (itemId: string, strength: number) => void;
  onDropItemToSurface?: (itemId: string) => void;
}

type TransformSubTab = 'move' | 'rotate' | 'scale';

const PHYSICS_PRESETS: {
  id: string;
  label: string;
  patch: Partial<StoryPropPhysicsSettings>;
}[] = [
  {
    id: 'drop',
    label: 'Drop',
    patch: { gravityScale: 1.0, bounciness: 0.3, friction: 0.6, throwSpeed: 0, throwAngleDeg: 0, spinRate: 45 },
  },
  {
    id: 'toss',
    label: 'Toss',
    patch: { gravityScale: 1.0, bounciness: 0.42, friction: 0.5, throwSpeed: 4.8, throwAngleDeg: 34, spinRate: 180 },
  },
  {
    id: 'bouncy',
    label: 'Bouncy',
    patch: { gravityScale: 1.0, bounciness: 0.82, friction: 0.2, throwSpeed: 3.6, throwAngleDeg: 28, spinRate: 220 },
  },
  {
    id: 'heavy',
    label: 'Heavy',
    patch: { gravityScale: 1.8, bounciness: 0.08, friction: 0.88, throwSpeed: 2.0, throwAngleDeg: 14, spinRate: 30 },
  },
  {
    id: 'float',
    label: 'Float',
    patch: { gravityScale: 0.08, bounciness: 0.25, friction: 0.2, throwSpeed: 1.4, throwAngleDeg: 12, spinRate: 40 },
  },
];

export const StoryRightObjectSection: React.FC<StoryRightObjectSectionProps> = ({
  sceneState,
  sceneItem,
  playhead,
  characters,
  nonAudioTargets,
  audioClips,
  smoothStrength,
  onChangeSmoothStrength,
  onUpdateSceneItem,
  onKeyAttachObject,
  onDetachObjectAtPlayhead,
  onUpdateAttachmentOffset,
  onDeleteAttachmentKey,
  onKeyItemTransform,
  onJumpToTime,
  onUpdateHandPose,
  onBakePropPhysics,
  onSmoothItemPath,
  onDropItemToSurface,
}) => {
  const durationSec = Math.max(0.5, sceneState.duration || 5);
  const attachState = useMemo(
    () => evaluateItemAttachmentAtTime(sceneItem, playhead),
    [sceneItem, playhead]
  );
  const isAttachedNow = Boolean(attachState.parentItemId);

  const [selectedCharId, setSelectedCharId] = useState<string>(
    () => attachState.parentItemId ?? characters[0]?.id ?? ''
  );
  const [selectedJoint, setSelectedJoint] = useState<StoryAttachJoint>(
    () => attachState.attachJoint ?? 'rightHand'
  );

  // Sync draft dropdowns when item's active attachment changes
  const effectiveCharId =
    attachState.parentItemId ??
    (characters.some((c) => c.id === selectedCharId) ? selectedCharId : characters[0]?.id ?? '');
  const effectiveJoint: StoryAttachJoint = attachState.parentItemId
    ? attachState.attachJoint
    : selectedJoint;

  const [fitTab, setFitTab] = useState<TransformSubTab>('move');
  const [worldTab, setWorldTab] = useState<TransformSubTab>('move');
  const [uniformScale, setUniformScale] = useState(true);

  const phys: StoryPropPhysicsSettings = sceneItem.propPhysics ?? {
    mode: 'static',
    gravityScale: 1.0,
    bounciness: 0.42,
    friction: 0.55,
    throwSpeed: 4.2,
    throwAngleDeg: 30,
    throwYawDeg: 0,
    spinRate: 140,
  };
  const isDynamic = phys.mode === 'dynamic';

  const { hoverBind } = useStoryToolHelp();
  const propCol = normalizePropCollider(sceneItem.propCollider);
  const updatePropCol = (patch: Partial<StoryPropColliderSettings>) =>
    onUpdateSceneItem(sceneItem.id, {
      propCollider: { ...propCol, ...patch },
    });

  // Reusable one-time Prop Setup (seat spot, step-over height, throw distance, pick-up height, grip preset)
  const propSetup: StoryPropSetup = useMemo(
    () => ({
      ...createDefaultPropSetup(sceneItem.name),
      ...(resolveEffectivePropSetup(sceneItem) ?? {}),
    }),
    [sceneItem]
  );
  const updatePropSetup = (patch: Partial<StoryPropSetup>) => {
    const next: StoryPropSetup = { ...propSetup, ...patch };
    onUpdateSceneItem(sceneItem.id, { propSetup: next });
  };
  const isLinkedInActionChain = useMemo(() => {
    const plans = sceneState.pinPathPlans;
    if (!plans) return false;
    return Object.values(plans).some(
      (p) =>
        p?.redTargetItemId === sceneItem.id ||
        (p?.stepOverItemIds ?? []).includes(sceneItem.id)
    );
  }, [sceneState.pinPathPlans, sceneItem.id]);
  const capabilityDef = getObjectCapabilityDef(propSetup.capability);
  const capabilityLiveState = getObjectCapabilityLiveState(propSetup, isLinkedInActionChain);
  const [propSetupSavedFlash, setPropSetupSavedFlash] = useState(false);

  // Progressive disclosure — keep the panel calm and uncluttered
  const [openPropSetup, setOpenPropSetup] = useState(false);
  const [openTransform, setOpenTransform] = useState(!isAttachedNow);
  const [openCollider, setOpenCollider] = useState(propCol.enabled);
  const [openPhysics, setOpenPhysics] = useState(isDynamic);
  const [openAppearance, setOpenAppearance] = useState(false);
  const [openMotionTriggers, setOpenMotionTriggers] = useState(false);

  const [newRuleTargetId, setNewRuleTargetId] = useState('');
  const [newRuleActionKind, setNewRuleActionKind] = useState<'motion' | 'expression' | 'sound'>('expression');
  const [newRuleMotionSlot, setNewRuleMotionSlot] = useState<CustomClipSlot>('jump');
  const [newRuleExpressionId, setNewRuleExpressionId] = useState('surprised');
  const [newRuleAudioId, setNewRuleAudioId] = useState('');

  const activeFitPos: [number, number, number] =
    attachState.localPosition ?? sceneItem.position;
  const activeFitRot: [number, number, number] =
    attachState.localRotationDeg ?? sceneItem.rotationDeg;
  const activeFitScale: [number, number, number] =
    attachState.scale ?? sceneItem.scale;

  const updateFit = (patch: {
    localPosition?: [number, number, number];
    localRotationDeg?: [number, number, number];
    scale?: [number, number, number];
  }) => {
    if (onUpdateAttachmentOffset) {
      onUpdateAttachmentOffset(sceneItem.id, patch);
    } else {
      onUpdateSceneItem(sceneItem.id, {
        ...(patch.localPosition ? { position: patch.localPosition } : {}),
        ...(patch.localRotationDeg ? { rotationDeg: patch.localRotationDeg } : {}),
        ...(patch.scale ? { scale: patch.scale } : {}),
      });
    }
  };

  const updatePhys = (patch: Partial<StoryPropPhysicsSettings>) =>
    onUpdateSceneItem(sceneItem.id, { propPhysics: { ...phys, ...patch } });

  const sortedAttachKeys = useMemo(
    () => [...(sceneItem.attachmentKeys ?? [])].sort((a, b) => a.time - b.time),
    [sceneItem.attachmentKeys]
  );

  const attachedCharName = useMemo(() => {
    if (!attachState.parentItemId) return null;
    return characters.find((c) => c.id === attachState.parentItemId)?.name ?? 'Character';
  }, [attachState.parentItemId, characters]);

  const attachedJointMeta = useMemo(
    () => STORY_ATTACH_JOINTS.find((j) => j.id === effectiveJoint),
    [effectiveJoint]
  );

  const handleAttachNow = (targetCharId: string, targetJoint: StoryAttachJoint) => {
    if (!targetCharId) return;
    const spec = STORY_ATTACH_JOINTS.find((j) => j.id === targetJoint);
    const defaultOff: [number, number, number] = spec?.defaultOffset
      ? [...spec.defaultOffset]
      : [0, 0, 0];
    if (onKeyAttachObject) {
      onKeyAttachObject(sceneItem.id, targetCharId, targetJoint, {
        localPosition: isAttachedNow && targetJoint === attachState.attachJoint ? activeFitPos : defaultOff,
        localRotationDeg: isAttachedNow && targetJoint === attachState.attachJoint ? activeFitRot : [0, 0, 0],
        scale: activeFitScale,
      });
    } else {
      onUpdateSceneItem(sceneItem.id, {
        parentItemId: targetCharId,
        attachJoint: targetJoint,
        position: defaultOff,
        rotationDeg: [0, 0, 0],
      });
    }
  };

  const renderAxisSliders = (
    tab: TransformSubTab,
    pos: [number, number, number],
    rot: [number, number, number],
    scl: [number, number, number],
    isLocalFit: boolean,
    onCommit: (next: {
      pos?: [number, number, number];
      rot?: [number, number, number];
      scl?: [number, number, number];
    }) => void
  ) => {
    if (tab === 'move') {
      const span = isLocalFit ? 0.9 : 8;
      const step = isLocalFit ? 0.01 : 0.05;
      const labels = isLocalFit
        ? (['Left / Right (X)', 'Up / Down (Y)', 'Fwd / Back (Z)'] as const)
        : (['Position X', 'Position Y', 'Position Z'] as const);
      return (
        <div className="space-y-2">
          {([0, 1, 2] as const).map((idx) => {
            const center = isLocalFit ? 0 : Math.round(pos[idx] / 4) * 4;
            const min = isLocalFit ? -span : center - span;
            const max = isLocalFit ? span : center + span;
            return (
              <SliderNumericPair
                key={idx}
                label={labels[idx]}
                value={pos[idx]}
                min={min}
                max={max}
                step={step}
                unit="m"
                onChange={(val) => {
                  const next: [number, number, number] = [pos[0], pos[1], pos[2]];
                  next[idx] = Number(val.toFixed(isLocalFit ? 3 : 2));
                  onCommit({ pos: next });
                }}
              />
            );
          })}
        </div>
      );
    }

    if (tab === 'rotate') {
      const labels = ['Tilt X (Pitch)', 'Turn Y (Yaw)', 'Roll Z'] as const;
      return (
        <div className="space-y-2">
          {([0, 1, 2] as const).map((idx) => (
            <SliderNumericPair
              key={idx}
              label={labels[idx]}
              value={clampNum(rot[idx], -180, 180)}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(val) => {
                const next: [number, number, number] = [rot[0], rot[1], rot[2]];
                next[idx] = Number(val.toFixed(1));
                onCommit({ rot: next });
              }}
            />
          ))}
        </div>
      );
    }

    const avgScale = Number(((scl[0] + scl[1] + scl[2]) / 3).toFixed(2));
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
            Proportional Scale
          </span>
          <button
            type="button"
            onClick={() => setUniformScale((v) => !v)}
            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition-colors ${
              uniformScale
                ? 'bg-[#2BB673]/25 border-[#2BB673] text-[#14653E] dark:text-[#4ADE80]'
                : 'bg-[#15251B] border-[#365B43] text-[#9CB0A3]'
            }`}
          >
            {uniformScale ? 'Locked (Uniform)' : 'Free X / Y / Z'}
          </button>
        </div>
        {uniformScale ? (
          <SliderNumericPair
            label="Uniform Size"
            value={avgScale}
            min={0.05}
            max={4}
            step={0.02}
            unit="×"
            onChange={(val) => {
              const s = Number(clampNum(val, 0.05, 10).toFixed(2));
              onCommit({ scl: [s, s, s] });
            }}
          />
        ) : (
          (['Width (X)', 'Height (Y)', 'Depth (Z)'] as const).map((lbl, idx) => (
            <SliderNumericPair
              key={lbl}
              label={lbl}
              value={scl[idx]}
              min={0.05}
              max={4}
              step={0.02}
              unit="×"
              onChange={(val) => {
                const next: [number, number, number] = [scl[0], scl[1], scl[2]];
                next[idx] = Number(clampNum(val, 0.05, 10).toFixed(2));
                onCommit({ scl: next });
              }}
            />
          ))
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      {/* 1. OBJECT IDENTITY BAR */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={sceneItem.name}
            onChange={(e) => onUpdateSceneItem(sceneItem.id, { name: e.target.value })}
            aria-label="Object name"
            className="min-w-0 flex-1 bg-transparent text-xs font-extrabold border-b border-[#365B43]/60 focus:border-[#F3C454] focus:outline-none py-0.5"
          />
          {onKeyItemTransform && (
            <button
              type="button"
              onClick={() => onKeyItemTransform(sceneItem.id)}
              title={`Key object transform at ${(playhead * durationSec).toFixed(2)}s`}
              className={`px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            >
              <KeyRound size={10} />
              <span>+ Key</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateSceneItem(sceneItem.id, { visible: !sceneItem.visible })}
            title={sceneItem.visible ? 'Hide object' : 'Show object'}
            className="p-1.5 rounded-lg bg-[#15251B] border border-[#365B43] text-[#F3C454]"
          >
            {sceneItem.visible ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
          <button
            type="button"
            onClick={() => onUpdateSceneItem(sceneItem.id, { locked: !sceneItem.locked })}
            title={sceneItem.locked ? 'Unlock object' : 'Lock object'}
            className={`p-1.5 rounded-lg border border-[#365B43] ${
              sceneItem.locked
                ? 'bg-[#3C2C0E] text-[#F3C454]'
                : 'bg-[#15251B] text-[#9CB0A3]'
            }`}
          >
            {sceneItem.locked ? <Lock size={12} /> : <Unlock size={12} />}
          </button>
        </div>

        {/* Quick Ground & Center Strip */}
        {!isAttachedNow && (
          <div className="flex items-center gap-1.5">
            {onDropItemToSurface && (
              <button
                type="button"
                onClick={() => onDropItemToSurface(sceneItem.id)}
                className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                title="Drop vertically to rest flush on terrain or prop below"
              >
                <ArrowDownToLine size={11} className="text-[#F3C454]" />
                <span>Drop to Surface</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onUpdateSceneItem(sceneItem.id, { position: [0, 0, 0] })}
              className={`py-1 px-2.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              title="Move object to stage center (0, 0, 0)"
            >
              Center
            </button>
          </div>
        )}
      </div>

      {/* 2. ATTACH OBJECT TO CHARACTER (TIMELINE-KEYED) */}
      <div
        className={`p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 space-y-2.5 transition-colors ${
          isAttachedNow ? 'border-[#2BB673]' : 'border-[#365B43]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Link2 size={12} />
            <span>Attach Object</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold truncate max-w-[165px] ${
              isAttachedNow
                ? 'bg-[#2BB673]/25 text-[#14653E] dark:text-[#4ADE80] border border-[#2BB673]/60'
                : 'bg-[#15251B] text-[#9CB0A3] border border-[#365B43]'
            }`}
          >
            {isAttachedNow
              ? `${attachedCharName} · ${attachedJointMeta?.shortLabel ?? effectiveJoint}`
              : 'Free in World'}
          </span>
        </div>

        {characters.length === 0 ? (
          <p className="text-[11px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
            Add a character to the scene to attach this object to their hand, head, back, waist, or legs.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-1 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Character</span>
                <select
                  value={effectiveCharId}
                  onChange={(e) => {
                    const nextChar = e.target.value;
                    setSelectedCharId(nextChar);
                    if (isAttachedNow && nextChar) {
                      handleAttachNow(nextChar, effectiveJoint);
                    }
                  }}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#9CB0A3]">Body Part</span>
                <select
                  value={effectiveJoint}
                  onChange={(e) => {
                    const nextJoint = e.target.value as StoryAttachJoint;
                    setSelectedJoint(nextJoint);
                    if (isAttachedNow && effectiveCharId) {
                      handleAttachNow(effectiveCharId, nextJoint);
                    }
                  }}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
                >
                  {STORY_ATTACH_JOINTS.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Keyed Attach / Detach / Throw Action Buttons */}
            {!isAttachedNow ? (
              <button
                type="button"
                disabled={!effectiveCharId}
                onClick={() => handleAttachNow(effectiveCharId, effectiveJoint)}
                className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Link2 size={12} />
                <span>Attach &amp; Key at {(playhead * durationSec).toFixed(1)}s</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => handleAttachNow(effectiveCharId, effectiveJoint)}
                  title={`Key attachment state at ${(playhead * durationSec).toFixed(2)}s`}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                >
                  <KeyRound size={10} />
                  <span>Key Here</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDetachObjectAtPlayhead?.(sceneItem.id, { withPhysicsThrow: false })}
                  title="Detach into world space at this exact moment (no pop)"
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  <Unlink size={10} />
                  <span>Detach</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPhysics(true);
                    onDetachObjectAtPlayhead?.(sceneItem.id, { withPhysicsThrow: true });
                  }}
                  title="Detach right here and launch out of character's hand with gravity & throw physics"
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} text-[#F3C454]`}
                >
                  <Send size={10} />
                  <span>Throw</span>
                </button>
              </div>
            )}

            {/* Contextual One-Click Hand Grip Strip (only when attached to Left or Right Hand) */}
            {isAttachedNow &&
              onUpdateHandPose &&
              (effectiveJoint === 'leftHand' || effectiveJoint === 'rightHand') &&
              (() => {
                const targetChar = characters.find((c) => c.id === effectiveCharId);
                if (!targetChar) return null;
                const handSide: 'left' | 'right' =
                  effectiveJoint === 'leftHand' ? 'left' : 'right';
                const activeLayer = getActiveTargetLayer(targetChar);
                const handSource = activeLayer.handPoses ?? targetChar.handPoses;
                const handVal = normalizeStoryHandGripValue(handSource?.[handSide]);
                const curGrip = clampNum(handVal.fingerBend, 0, 1);
                const isWrapped = curGrip > 0.25;

                const applyGripAmount = (amount: number, forceKey: boolean) => {
                  const v = clampNum(amount, 0, 1);
                  if (v <= 0.02) {
                    onUpdateHandPose(
                      targetChar.id,
                      handSide,
                      {
                        fingerBend: 0,
                        thumbBend: 0,
                        indexBend: 0,
                        middleBend: 0,
                        ringBend: 0,
                        pinkyBend: 0,
                        splay: 0,
                        preset: 'open',
                      },
                      false,
                      { forceKey, ignoreSymmetry: true }
                    );
                    return;
                  }
                  // Natural sculpted grip: thumb slightly softer, pinky slightly tighter
                  onUpdateHandPose(
                    targetChar.id,
                    handSide,
                    {
                      fingerBend: Number(v.toFixed(2)),
                      thumbBend: Number(clampNum(v * 0.78, 0, 1).toFixed(2)),
                      indexBend: Number(clampNum(v * 0.96, 0, 1).toFixed(2)),
                      middleBend: Number(clampNum(v * 1.02, 0, 1).toFixed(2)),
                      ringBend: Number(clampNum(v * 1.05, 0, 1).toFixed(2)),
                      pinkyBend: Number(clampNum(v * 1.08, 0, 1).toFixed(2)),
                      splay: -0.05,
                      preset: 'grip',
                    },
                    false,
                    { forceKey, ignoreSymmetry: true }
                  );
                };

                return (
                  <div className="p-2 rounded-lg bg-[#E6F0E4]/70 dark:bg-[#0B1710] border border-[#365B43]/80 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                        <Hand size={11} />
                        <span>{handSide === 'left' ? 'Left' : 'Right'} Hand Grip</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums font-extrabold text-slate-600 dark:text-[#9CB0A3]">
                        {isWrapped ? `${Math.round(curGrip * 100)}% Curled` : 'Open'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyGripAmount(0.78, true)}
                        title={`Curl ${targetChar.name}'s ${handSide} fingers around this object and key the grip at ${(
                          playhead * durationSec
                        ).toFixed(1)}s`}
                        className={`py-1 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                          isWrapped ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
                        }`}
                      >
                        <Hand size={11} />
                        <span>Wrap Fingers</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyGripAmount(0, true)}
                        title={`Relax ${targetChar.name}'s ${handSide} hand back to open and key at ${(
                          playhead * durationSec
                        ).toFixed(1)}s`}
                        className={`py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        <RotateCcw size={10} />
                        <span>Open Hand</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] shrink-0">
                        Tightness
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(curGrip * 100)}
                        onChange={(e) => applyGripAmount(Number(e.target.value) / 100, false)}
                        className="flex-1 accent-[#F3C454] cursor-pointer h-1.5 bg-[#C3D7C0] dark:bg-[#23382B] rounded-lg"
                      />
                    </div>
                  </div>
                );
              })()}

            {/* Fine Placement Fit Sliders (Contextual: shown while attached so user places it just right!) */}
            {isAttachedNow && (
              <div className="pt-2 border-t border-[#365B43]/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#9CB0A3]">
                    Place on {attachedJointMeta?.shortLabel ?? 'Body'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const spec = STORY_ATTACH_JOINTS.find((j) => j.id === effectiveJoint);
                      updateFit({
                        localPosition: spec?.defaultOffset ? [...spec.defaultOffset] : [0, 0, 0],
                        localRotationDeg: [0, 0, 0],
                      });
                    }}
                    title="Reset placement offset & rotation for this body part"
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#9CB0A3] hover:text-[#F3C454]"
                  >
                    <RotateCcw size={10} />
                    <span>Reset Fit</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0B1710] border border-[#365B43]">
                  {(
                    [
                      { id: 'move', label: 'Move', Icon: Move },
                      { id: 'rotate', label: 'Rotate', Icon: RotateCw },
                      { id: 'scale', label: 'Scale', Icon: Scale3d },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFitTab(id)}
                      className={`py-1 rounded-md text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors ${
                        fitTab === id
                          ? 'bg-[#F3C454] text-[#171C18]'
                          : 'text-[#9CB0A3] hover:text-white'
                      }`}
                    >
                      <Icon size={10} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {renderAxisSliders(fitTab, activeFitPos, activeFitRot, activeFitScale, true, ({ pos, rot, scl }) => {
                  updateFit({
                    ...(pos ? { localPosition: pos } : {}),
                    ...(rot ? { localRotationDeg: rot } : {}),
                    ...(scl ? { scale: scl } : {}),
                  });
                })}
              </div>
            )}

            {/* Timeline Attachment Keys List */}
            {sortedAttachKeys.length > 0 && (
              <div className="pt-2 border-t border-[#365B43]/60 space-y-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                  Timeline Attach Keys ({sortedAttachKeys.length})
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                  {sortedAttachKeys.map((k) => {
                    const isCurrent = attachState.activeKey?.id === k.id;
                    const cName = k.parentItemId
                      ? characters.find((c) => c.id === k.parentItemId)?.name ?? 'Char'
                      : null;
                    const jShort =
                      STORY_ATTACH_JOINTS.find((j) => j.id === k.attachJoint)?.shortLabel ??
                      k.attachJoint ??
                      '';
                    return (
                      <div
                        key={k.id}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
                          isCurrent
                            ? 'bg-[#1A3324] border-[#2BB673] text-white'
                            : 'bg-[#0B1710]/80 border-[#365B43]/70 text-[#CBE0D2]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onJumpToTime?.(k.time)}
                          className="flex-1 min-w-0 flex items-center gap-1.5 text-left truncate"
                          title="Click to jump playhead to this attachment key"
                        >
                          <span className="font-mono tabular-nums text-[#F3C454] shrink-0">
                            {(k.time * durationSec).toFixed(1)}s
                          </span>
                          {k.parentItemId ? (
                            <span className="inline-flex items-center gap-1 truncate text-[#4ADE80]">
                              <Link2 size={10} className="shrink-0" />
                              <span className="truncate">
                                {cName} · {jShort}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 truncate text-amber-300">
                              <Unlink size={10} className="shrink-0" />
                              <span>Detached</span>
                            </span>
                          )}
                        </button>
                        {onDeleteAttachmentKey && (
                          <button
                            type="button"
                            onClick={() => onDeleteAttachmentKey(sceneItem.id, k.id)}
                            title="Delete attachment key"
                            className="p-0.5 text-slate-400 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* 2B. ONE-TIME PROP SETUP & PRESETS (SEAT SPOT · STEP-OVER · THROW · GRIP) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <div className="px-2.5 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenPropSetup((v) => !v)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] text-left"
          >
            <Armchair size={12} className="shrink-0" />
            <span className="truncate">Prop Setup &amp; Presets</span>
            <ChevronDown
              size={12}
              className={`text-[#9CB0A3] shrink-0 transition-transform ${openPropSetup ? 'rotate-180' : ''}`}
            />
          </button>
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border shrink-0 inline-flex items-center gap-1 ${
              capabilityLiveState === 'live'
                ? 'bg-[#2BB673]/20 text-[#4ADE80] border-[#2BB673]/60'
                : propSetup.savedAt
                ? 'bg-[#2BB673]/15 text-[#4ADE80] border-[#2BB673]/50'
                : 'bg-[#15251B] text-[#9CB0A3] border-[#365B43]'
            }`}
            title={
              capabilityDef
                ? `${capabilityDef.label} (${capabilityLiveState === 'live' ? 'Live in Action Chain' : 'Paused'})`
                : 'No interaction capability assigned'
            }
          >
            {capabilityLiveState !== 'none' && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  capabilityLiveState === 'live'
                    ? 'bg-[#4ADE80] shadow-[0_0_5px_#4ADE80]'
                    : 'bg-[#9CB0A3]/60'
                }`}
              />
            )}
            <span>{capabilityDef ? capabilityDef.shortLabel : propSetup.role ?? 'obstacle'}</span>
            {propSetup.savedAt ? ' ✓' : ''}
          </span>
        </div>

        {openPropSetup && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2.5">
            <p className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
              Save these once for this prop so Storyboard, Action Chain, and manual clips automatically reuse the right capability, seat spot, step-over height, throw distance, and grip.
            </p>

            {/* Grouped Action Capability Selector + Live Toggle */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                  Action Capability
                </span>
                {capabilityDef && (
                  <button
                    type="button"
                    onClick={() =>
                      updatePropSetup({
                        capabilityActive: propSetup.capabilityActive === false ? true : false,
                      })
                    }
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border inline-flex items-center gap-1 transition-colors ${
                      capabilityLiveState === 'live'
                        ? 'bg-[#2BB673]/20 text-[#4ADE80] border-[#2BB673]/70'
                        : 'bg-[#15251B] text-[#9CB0A3] border-[#365B43] hover:border-[#F3C454]/60'
                    }`}
                    title={
                      capabilityLiveState === 'live'
                        ? 'Live: Action Chain automatically uses this capability'
                        : 'Off: capability is saved but skipped by Action Chain'
                    }
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        capabilityLiveState === 'live'
                          ? 'bg-[#4ADE80] shadow-[0_0_5px_#4ADE80]'
                          : 'bg-[#9CB0A3]/60'
                      }`}
                    />
                    <span>{capabilityLiveState === 'live' ? 'Live' : 'Off'}</span>
                  </button>
                )}
              </div>
              <select
                value={propSetup.capability ?? ''}
                onChange={(e) => {
                  const val = e.target.value as StoryObjectInteractionCapability | '';
                  if (!val) {
                    updatePropSetup({ capability: undefined, capabilityActive: false });
                    return;
                  }
                  const def = getObjectCapabilityDef(val);
                  updatePropSetup({
                    capability: val,
                    capabilityActive: true,
                    ...(def ? { role: def.defaultRole } : {}),
                  });
                }}
                className="w-full px-2 py-1.5 rounded-md bg-[#E6F0E4] dark:bg-[#0B1710] border border-[#365B43] text-[10.5px] font-bold text-slate-900 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454]"
              >
                <option value="">None (use path auto-detect)</option>
                {OBJECT_CAPABILITY_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {OBJECT_CAPABILITY_DEFS.filter((d) => d.group === group.id).map((def) => (
                      <option key={def.id} value={def.id}>
                        {def.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {capabilityDef && (
                <div className="text-[9.5px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
                  {capabilityDef.description}
                </div>
              )}
            </div>

            {/* Role Selector */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                Prop Role
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: 'seat', label: 'Seat' },
                    { id: 'obstacle', label: 'Obst.' },
                    { id: 'handheld', label: 'Hand' },
                    { id: 'surface', label: 'Table' },
                    { id: 'interactive', label: 'Use' },
                  ] as { id: StoryPropSetupRole; label: string }[]
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => updatePropSetup({ role: r.id })}
                    className={`py-1 rounded-md text-[9.5px] font-extrabold border transition-colors ${
                      propSetup.role === r.id
                        ? 'bg-[#F3C454] text-[#07140C] border-[#B48A22]'
                        : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Seat Location Controls */}
            {propSetup.role === 'seat' && (
              <div className="p-2 rounded-lg bg-[#E6F0E4]/70 dark:bg-[#0B1710] border border-[#365B43]/80 space-y-2">
                <div className="text-[9.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
                  Sitting Location
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['left', 'center', 'right'] as StorySeatSpotPreset[]).map((spot) => (
                    <button
                      key={spot}
                      type="button"
                      onClick={() => {
                        const lx = resolveSeatSpotLocalX(spot, 1.8);
                        const cur = propSetup.seatOffset ?? [0, 0, 0];
                        updatePropSetup({
                          seatSpotPreset: spot,
                          seatOffset: [lx, cur[1], cur[2]],
                        });
                      }}
                      className={`py-1 rounded text-[10px] font-extrabold capitalize border ${
                        (propSetup.seatSpotPreset ?? 'center') === spot
                          ? 'bg-[#2BB673] text-[#07140C] border-[#1E8E5A]'
                          : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                      }`}
                    >
                      {spot}
                    </button>
                  ))}
                </div>
                <SliderNumericPair
                  label="Seat Offset X (L/R)"
                  value={propSetup.seatOffset?.[0] ?? 0}
                  min={-1.2}
                  max={1.2}
                  step={0.02}
                  unit="m"
                  onChange={(x) => {
                    const cur = propSetup.seatOffset ?? [0, 0, 0];
                    updatePropSetup({ seatOffset: [x, cur[1], cur[2]] });
                  }}
                />
                <SliderNumericPair
                  label="Seat Height Tune Y"
                  value={propSetup.seatOffset?.[1] ?? 0}
                  min={-0.35}
                  max={0.35}
                  step={0.01}
                  unit="m"
                  onChange={(y) => {
                    const cur = propSetup.seatOffset ?? [0, 0, 0];
                    updatePropSetup({ seatOffset: [cur[0], y, cur[2]] });
                  }}
                />
                <SliderNumericPair
                  label="Facing Offset"
                  value={propSetup.seatYawOffsetDeg ?? 0}
                  min={-180}
                  max={180}
                  step={5}
                  unit="°"
                  onChange={(seatYawOffsetDeg) => updatePropSetup({ seatYawOffsetDeg })}
                />
              </div>
            )}

            {/* Step-Over Height (for Obstacles & Seats like fallen logs) */}
            {(propSetup.role === 'obstacle' || propSetup.role === 'seat') && (
              <SliderNumericPair
                label="Default Step-Over Height"
                value={propSetup.stepOverClearance ?? 0.18}
                min={0.05}
                max={0.65}
                step={0.02}
                unit="m"
                onChange={(stepOverClearance) => updatePropSetup({ stepOverClearance })}
              />
            )}

            {/* Handheld Pick-Up Height, Throw Distance & Grip Preset */}
            {(propSetup.role === 'handheld' || propSetup.role === 'interactive') && (
              <div className="p-2 rounded-lg bg-[#E6F0E4]/70 dark:bg-[#0B1710] border border-[#365B43]/80 space-y-2">
                <div className="space-y-1">
                  <div className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                    Pick-Up Height
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['floor', 'waist', 'table', 'overhead'] as StoryPropPickupHeight[]).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => updatePropSetup({ pickupHeight: h })}
                        className={`py-1 rounded text-[9px] font-extrabold capitalize border ${
                          (propSetup.pickupHeight ?? 'waist') === h
                            ? 'bg-[#38BDF8] text-[#07140C] border-[#0284C7]'
                            : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                        }`}
                      >
                        {h === 'overhead' ? 'High' : h}
                      </button>
                    ))}
                  </div>
                </div>

                {propSetup.role === 'handheld' && (
                  <>
                    <SliderNumericPair
                      label="Default Throw Distance"
                      value={propSetup.throwDistance ?? 4.5}
                      min={1.0}
                      max={12.0}
                      step={0.2}
                      unit="m"
                      onChange={(throwDistance) => updatePropSetup({ throwDistance })}
                    />
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
                        Grip Hand Shape
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(['cup', 'fist', 'pinch', 'palm'] as StoryPropHandShape[]).map((sh) => (
                          <button
                            key={sh}
                            type="button"
                            onClick={() => {
                              const nextGrip = {
                                joint:
                                  propSetup.gripPreset?.joint ??
                                  (effectiveJoint === 'leftHand' ? 'leftHand' : 'rightHand'),
                                localPosition: propSetup.gripPreset?.localPosition ?? [...activeFitPos],
                                localRotationDeg: propSetup.gripPreset?.localRotationDeg ?? [...activeFitRot],
                                handShape: sh,
                              };
                              updatePropSetup({ gripPreset: nextGrip });
                              if (isAttachedNow && onUpdateHandPose && effectiveCharId) {
                                const side = effectiveJoint === 'leftHand' ? 'left' : 'right';
                                onUpdateHandPose(
                                  effectiveCharId,
                                  side,
                                  getHandShapeCurlPreset(sh),
                                  false,
                                  { forceKey: true, ignoreSymmetry: true }
                                );
                              }
                            }}
                            className={`py-1 rounded text-[9.5px] font-extrabold capitalize border ${
                              (propSetup.gripPreset?.handShape ?? 'cup') === sh
                                ? 'bg-[#F3C454] text-[#07140C] border-[#B48A22]'
                                : 'bg-[#15251B] text-[#DCE8DC] border-[#365B43]'
                            }`}
                          >
                            {sh}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isAttachedNow && (effectiveJoint === 'leftHand' || effectiveJoint === 'rightHand') && (
                      <button
                        type="button"
                        onClick={() => {
                          updatePropSetup({
                            gripPreset: {
                              joint: effectiveJoint,
                              localPosition: [...activeFitPos],
                              localRotationDeg: [...activeFitRot],
                              handShape: propSetup.gripPreset?.handShape ?? 'cup',
                            },
                          });
                        }}
                        className={`w-full py-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} text-[#F3C454]`}
                      >
                        Capture Current Hand Fit as Grip Point
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const saved: StoryPropSetup = {
                  ...propSetup,
                  savedAt: new Date().toISOString(),
                };
                onUpdateSceneItem(sceneItem.id, { propSetup: saved });
                saveLocalStoryPropDefaults(sceneItem, saved);
                setPropSetupSavedFlash(true);
                setTimeout(() => setPropSetupSavedFlash(false), 1800);
              }}
              className={`w-full py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            >
              <Sparkles size={12} />
              <span>{propSetupSavedFlash ? '✓ Saved as Prop Default!' : 'Save as Prop Default'}</span>
            </button>
          </div>
        )}
      </div>

      {/* 3. WORLD TRANSFORM SLIDERS (MOVE / ROTATE / SCALE) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenTransform((v) => !v)}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#15251B]/50 transition-colors"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Move size={12} />
            <span>{isAttachedNow ? 'Base Transform' : 'Transform (Move · Rotate · Scale)'}</span>
          </span>
          <ChevronDown
            size={13}
            className={`text-[#9CB0A3] transition-transform ${openTransform ? 'rotate-180' : ''}`}
          />
        </button>

        {openTransform && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-[#365B43]/50 space-y-2.5">
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0B1710] border border-[#365B43]">
              {(
                [
                  { id: 'move', label: 'Move', Icon: Move },
                  { id: 'rotate', label: 'Rotate', Icon: RotateCw },
                  { id: 'scale', label: 'Scale', Icon: Scale3d },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setWorldTab(id)}
                  className={`py-1 rounded-md text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors ${
                    worldTab === id
                      ? 'bg-[#2BB673] text-[#052010]'
                      : 'text-[#9CB0A3] hover:text-white'
                  }`}
                >
                  <Icon size={10} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {renderAxisSliders(
              worldTab,
              sceneItem.position,
              sceneItem.rotationDeg,
              sceneItem.scale,
              false,
              ({ pos, rot, scl }) => {
                onUpdateSceneItem(sceneItem.id, {
                  ...(pos ? { position: pos } : {}),
                  ...(rot ? { rotationDeg: rot } : {}),
                  ...(scl ? { scale: scl } : {}),
                });
              }
            )}

            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              {worldTab === 'rotate' && (
                <button
                  type="button"
                  onClick={() => onUpdateSceneItem(sceneItem.id, { rotationDeg: [0, 0, 0] })}
                  className="text-[10px] font-bold text-[#9CB0A3] hover:text-[#F3C454] inline-flex items-center gap-1"
                >
                  <RotateCcw size={10} />
                  <span>Reset Rotation</span>
                </button>
              )}
              {worldTab === 'scale' && (
                <button
                  type="button"
                  onClick={() => onUpdateSceneItem(sceneItem.id, { scale: [1, 1, 1] })}
                  className="text-[10px] font-bold text-[#9CB0A3] hover:text-[#F3C454] inline-flex items-center gap-1"
                >
                  <RotateCcw size={10} />
                  <span>Reset 1×</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3B. SOLID SURFACE COLLISION (FOR SITTING ON LOGS, RESTING HANDS, STEPPING ON PROPS) */}
      <div
        {...hoverBind('propSolidCollision')}
        className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden"
      >
        <div className="px-2.5 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenCollider((v) => !v)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] text-left"
          >
            <Shield size={12} className="text-sky-600 dark:text-[#38BDF8] shrink-0" />
            <span className="truncate">Solid Collision</span>
            <ChevronDown
              size={12}
              className={`text-[#9CB0A3] shrink-0 transition-transform ${openCollider ? 'rotate-180' : ''}`}
            />
          </button>
          <div className="flex items-center gap-1 shrink-0">
            {propCol.enabled && (
              <button
                type="button"
                onClick={() => updatePropCol({ showCollider: !propCol.showCollider })}
                title={propCol.showCollider ? 'Hide 3D collider preview' : 'Show 3D collider wireframe'}
                className={`p-1 rounded-md border transition-colors ${
                  propCol.showCollider
                    ? 'bg-[#38BDF8]/25 border-[#38BDF8] text-[#7DD3FC]'
                    : 'bg-[#15251B] border-[#365B43] text-[#9CB0A3] hover:text-[#F3C454]'
                }`}
              >
                {propCol.showCollider ? <Eye size={11} /> : <EyeOff size={11} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !propCol.enabled;
                updatePropCol({
                  enabled: next,
                  ...(next ? {} : { showCollider: false }),
                });
                if (next) setOpenCollider(true);
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-black ${EMBOSSED_TAB_BASE} ${
                propCol.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {propCol.enabled ? 'Solid' : 'Off'}
            </button>
          </div>
        </div>

        {openCollider && (
          <div className="px-2.5 pb-2.5 pt-2 border-t border-[#365B43]/50 space-y-2.5">
            {/* Shape Selector */}
            <div {...hoverBind('propColliderShape')} className="space-y-1">
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                Collision Shape
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'box', label: 'Box' },
                    { id: 'cylinder', label: 'Log / Cyl' },
                    { id: 'sphere', label: 'Sphere' },
                  ] as { id: StoryPropColliderShape; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => updatePropCol({ enabled: true, shape: s.id })}
                    className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold border transition-colors ${
                      propCol.shape === s.id
                        ? 'bg-[#F3C454] text-[#171C18] border-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-700 dark:text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Cylinder Orientation Axis (e.g., Horizontal Fallen Log vs Upright Stump) */}
            {propCol.shape === 'cylinder' && (
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { axis: 'x', label: 'X Length' },
                    { axis: 'y', label: 'Y Upright' },
                    { axis: 'z', label: 'Z Depth' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.axis}
                    type="button"
                    onClick={() => updatePropCol({ axis: opt.axis })}
                    className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold border transition-colors ${
                      (propCol.axis ?? 'y') === opt.axis
                        ? 'bg-[#2BB673]/25 text-emerald-950 dark:text-[#6EE7B7] border-[#2BB673]'
                        : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70 hover:border-[#F3C454]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Sit Surface & Show 3D Wireframe Controls */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                {...hoverBind('propSitSurface')}
                onClick={() =>
                  updatePropCol({
                    enabled: true,
                    allowSitSurface: !(propCol.allowSitSurface !== false),
                  })
                }
                className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                  propCol.allowSitSurface !== false
                    ? 'bg-[#F3C454]/20 text-amber-950 dark:text-[#F3C454] border-[#F3C454]'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70'
                }`}
              >
                <Armchair size={11} />
                <span>Sit Surface</span>
              </button>
              <button
                type="button"
                onClick={() => updatePropCol({ showCollider: !propCol.showCollider })}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 border transition-colors ${
                  propCol.showCollider
                    ? 'bg-[#38BDF8]/25 text-sky-950 dark:text-[#7DD3FC] border-[#38BDF8]'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/70 hover:border-[#F3C454]'
                }`}
              >
                {propCol.showCollider ? <Eye size={11} /> : <EyeOff size={11} />}
                <span>{propCol.showCollider ? 'Shell Shown' : 'Show Shell'}</span>
              </button>
            </div>

            {/* Size Scale Sliders */}
            <div className="space-y-2 pt-1.5 border-t border-[#365B43]/50">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                <span>Collider Fit (Size &amp; Offset)</span>
                <button
                  type="button"
                  onClick={() =>
                    updatePropCol({
                      sizeScale: [...DEFAULT_PROP_COLLIDER.sizeScale],
                      offset: [...DEFAULT_PROP_COLLIDER.offset],
                    })
                  }
                  className="inline-flex items-center gap-0.5 text-[9.5px] font-bold hover:text-[#F3C454]"
                >
                  <RotateCcw size={9} />
                  <span>Reset Fit</span>
                </button>
              </div>
              <SliderNumericPair
                label="Width (X)"
                value={Number(propCol.sizeScale[0].toFixed(2))}
                min={0.25}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) =>
                  updatePropCol({ sizeScale: [v, propCol.sizeScale[1], propCol.sizeScale[2]] })
                }
              />
              <SliderNumericPair
                label="Height (Y)"
                value={Number(propCol.sizeScale[1].toFixed(2))}
                min={0.25}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) =>
                  updatePropCol({ sizeScale: [propCol.sizeScale[0], v, propCol.sizeScale[2]] })
                }
              />
              <SliderNumericPair
                label="Depth (Z)"
                value={Number(propCol.sizeScale[2].toFixed(2))}
                min={0.25}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) =>
                  updatePropCol({ sizeScale: [propCol.sizeScale[0], propCol.sizeScale[1], v] })
                }
              />
              <SliderNumericPair
                label="Offset Y (Top Height)"
                value={Number(propCol.offset[1].toFixed(2))}
                min={-1.5}
                max={1.5}
                step={0.02}
                unit="m"
                onChange={(v) =>
                  updatePropCol({ offset: [propCol.offset[0], v, propCol.offset[2]] })
                }
              />
              <SliderNumericPair
                label="Offset X"
                value={Number(propCol.offset[0].toFixed(2))}
                min={-1.5}
                max={1.5}
                step={0.02}
                unit="m"
                onChange={(v) =>
                  updatePropCol({ offset: [v, propCol.offset[1], propCol.offset[2]] })
                }
              />
              <SliderNumericPair
                label="Offset Z"
                value={Number(propCol.offset[2].toFixed(2))}
                min={-1.5}
                max={1.5}
                step={0.02}
                unit="m"
                onChange={(v) =>
                  updatePropCol({ offset: [propCol.offset[0], propCol.offset[1], v] })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* 4. PHYSICS & GRAVITY */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <div className="px-2.5 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenPhysics((v) => !v)}
            className="flex-1 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] text-left"
          >
            <Zap size={12} />
            <span>Physics &amp; Gravity</span>
            <ChevronDown
              size={12}
              className={`text-[#9CB0A3] transition-transform ${openPhysics ? 'rotate-180' : ''}`}
            />
          </button>
          <div className="grid grid-cols-2 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updatePhys({ mode: 'static' })}
              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                !isDynamic ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              Static
            </button>
            <button
              type="button"
              onClick={() => {
                updatePhys({ mode: 'dynamic' });
                setOpenPhysics(true);
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                isDynamic ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              Dynamic
            </button>
          </div>
        </div>

        {openPhysics && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#365B43]/50 space-y-2.5">
            {!isDynamic ? (
              <p className="text-[11px] text-slate-600 dark:text-[#9CB0A3] leading-snug">
                Switch to <strong className="text-[#F3C454]">Dynamic</strong> to simulate gravity drops, hand throws, bounces, and rolling friction onto your timeline.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-5 gap-1">
                  {PHYSICS_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => updatePhys(p.patch)}
                      className="py-1 px-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] hover:border-[#F3C454] text-[10px] font-extrabold text-slate-900 dark:text-[#DCE8DC] transition-colors whitespace-nowrap"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <SliderNumericPair
                  label="Gravity"
                  value={phys.gravityScale}
                  min={0}
                  max={3}
                  step={0.05}
                  unit="×"
                  onChange={(gravityScale) => updatePhys({ gravityScale })}
                />
                <SliderNumericPair
                  label="Bounciness"
                  value={phys.bounciness}
                  min={0}
                  max={0.92}
                  step={0.02}
                  onChange={(bounciness) => updatePhys({ bounciness })}
                />
                <SliderNumericPair
                  label="Friction"
                  value={phys.friction}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(friction) => updatePhys({ friction })}
                />

                <div className="pt-1.5 border-t border-[#365B43]/50 space-y-2">
                  <SliderNumericPair
                    label="Throw Speed"
                    value={phys.throwSpeed ?? 0}
                    min={0}
                    max={12}
                    step={0.2}
                    unit="m/s"
                    onChange={(throwSpeed) => updatePhys({ throwSpeed })}
                  />
                  {(phys.throwSpeed ?? 0) > 0.05 && (
                    <>
                      <SliderNumericPair
                        label="Launch Arc"
                        value={phys.throwAngleDeg ?? 28}
                        min={-30}
                        max={75}
                        step={1}
                        unit="°"
                        onChange={(throwAngleDeg) => updatePhys({ throwAngleDeg })}
                      />
                      <SliderNumericPair
                        label="Throw Direction"
                        value={phys.throwYawDeg ?? 0}
                        min={-180}
                        max={180}
                        step={5}
                        unit="°"
                        onChange={(throwYawDeg) => updatePhys({ throwYawDeg })}
                      />
                    </>
                  )}
                  <SliderNumericPair
                    label="Tumble Spin"
                    value={phys.spinRate ?? 90}
                    min={0}
                    max={360}
                    step={10}
                    unit="°/s"
                    onChange={(spinRate) => updatePhys({ spinRate })}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isAttachedNow && onDetachObjectAtPlayhead) {
                      onDetachObjectAtPlayhead(sceneItem.id, { withPhysicsThrow: true });
                    } else {
                      onBakePropPhysics(sceneItem.id);
                    }
                  }}
                  className={`w-full py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                >
                  {isAttachedNow ? <Send size={12} /> : <Sparkles size={12} />}
                  <span>
                    {isAttachedNow
                      ? `Detach & Throw at ${(playhead * durationSec).toFixed(1)}s`
                      : `Simulate & Bake from ${(playhead * durationSec).toFixed(1)}s`}
                  </span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 5. APPEARANCE & MATERIAL (OPACITY, TINT, ROUGHNESS, FINISH) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenAppearance((v) => !v)}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#15251B]/50 transition-colors"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Palette size={12} />
            <span>Surface &amp; Opacity</span>
          </span>
          <ChevronDown
            size={13}
            className={`text-[#9CB0A3] transition-transform ${openAppearance ? 'rotate-180' : ''}`}
          />
        </button>

        {openAppearance && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#365B43]/50 space-y-2.5">
            <SliderNumericPair
              label="Opacity / Fade"
              value={Math.round((sceneItem.opacity ?? 1) * 100)}
              min={0}
              max={100}
              step={2}
              unit="%"
              onChange={(pct) =>
                onUpdateSceneItem(sceneItem.id, { opacity: clampNum(pct / 100, 0, 1) })
              }
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">
                Tint Color
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={sceneItem.styleTint ?? '#F3C454'}
                  onChange={(e) =>
                    onUpdateSceneItem(sceneItem.id, { styleTint: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer border border-[#365B43] bg-transparent p-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#9CB0A3]">
                  {(sceneItem.styleTint ?? 'Default').toUpperCase()}
                </span>
                {sceneItem.styleTint && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSceneItem(sceneItem.id, { styleTint: undefined })
                    }
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#15251B] border border-[#365B43] text-[#9CB0A3] hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <SliderNumericPair
              label="Roughness / Matte"
              value={sceneItem.roughness ?? 0.65}
              min={0.05}
              max={1}
              step={0.05}
              onChange={(roughness) => onUpdateSceneItem(sceneItem.id, { roughness })}
            />

            <label className="block space-y-1 text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9CB0A3]">Texture Finish</span>
              <select
                value={sceneItem.textureStyle ?? 'default'}
                onChange={(e) =>
                  onUpdateSceneItem(sceneItem.id, {
                    textureStyle: e.target.value as StoryMaterialFinish,
                  })
                }
                className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
              >
                {TEXTURE_FINISHES.map((tex) => (
                  <option key={tex.id} value={tex.id}>
                    {tex.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {/* 6. FOLLOW-THROUGH, PATH SMOOTH & COLLISION TRIGGERS (COLLAPSIBLE) */}
      <div className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenMotionTriggers((v) => !v)}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#15251B]/50 transition-colors"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            <Wind size={12} />
            <span>Sway &amp; Collision Triggers</span>
          </span>
          <ChevronDown
            size={13}
            className={`text-[#9CB0A3] transition-transform ${openMotionTriggers ? 'rotate-180' : ''}`}
          />
        </button>

        {openMotionTriggers && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#365B43]/50 space-y-3">
            {/* Follow-Through */}
            {(() => {
              const sec: StorySecondaryMotionSettings = sceneItem.secondaryMotion ?? {
                enabled: false,
                bounciness: 0.45,
                damping: 0.55,
                drag: 0.35,
              };
              const updateSec = (patch: Partial<StorySecondaryMotionSettings>) =>
                onUpdateSceneItem(sceneItem.id, { secondaryMotion: { ...sec, ...patch } });
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black uppercase tracking-wider text-[#9CB0A3]">
                      Follow-Through Sway
                    </span>
                    <button
                      type="button"
                      onClick={() => updateSec({ enabled: !sec.enabled })}
                      className={`px-2 py-0.5 rounded text-[10px] font-black ${EMBOSSED_TAB_BASE} ${
                        sec.enabled ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                      }`}
                    >
                      {sec.enabled ? 'On' : 'Off'}
                    </button>
                  </div>
                  {sec.enabled && (
                    <div className="space-y-2">
                      <SliderNumericPair
                        label="Bounciness"
                        value={sec.bounciness}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(bounciness) => updateSec({ bounciness })}
                      />
                      <SliderNumericPair
                        label="Damping"
                        value={sec.damping}
                        min={0.05}
                        max={1}
                        step={0.05}
                        onChange={(damping) => updateSec({ damping })}
                      />
                      <SliderNumericPair
                        label="Drag"
                        value={sec.drag}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(drag) => updateSec({ drag })}
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Path Smoothing */}
            {sceneItem.keyframes.length >= 3 && (
              <div className="pt-2 border-t border-[#365B43]/50 space-y-2">
                <SliderNumericPair
                  label="Smooth Path Strength"
                  value={smoothStrength}
                  min={0.05}
                  max={1}
                  step={0.05}
                  onChange={onChangeSmoothStrength}
                />
                <button
                  type="button"
                  onClick={() => onSmoothItemPath(sceneItem.id, smoothStrength)}
                  className={`w-full py-1.5 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Sparkles size={11} className="text-[#F3C454]" />
                  <span>Smooth Keyframes ({sceneItem.keyframes.length})</span>
                </button>
              </div>
            )}

            {/* Collision Trigger Builder */}
            {nonAudioTargets.length > 1 && (() => {
              const otherTargets = nonAudioTargets.filter((t) => t.id !== sceneItem.id);
              const resolvedTargetId =
                newRuleTargetId && otherTargets.some((t) => t.id === newRuleTargetId)
                  ? newRuleTargetId
                  : otherTargets[0]?.id ?? '';
              const existingRules = sceneItem.collisionRules ?? [];
              return (
                <div className="pt-2 border-t border-[#365B43]/50 space-y-2">
                  <div className="text-[10.5px] font-black uppercase tracking-wider text-[#9CB0A3]">
                    Collision Trigger
                  </div>
                  <div className="space-y-1.5 text-[10px] font-bold">
                    <div className="flex items-center gap-1">
                      <span className="text-slate-600 dark:text-[#9CB0A3] shrink-0">When touches</span>
                      <select
                        value={resolvedTargetId}
                        onChange={(e) => setNewRuleTargetId(e.target.value)}
                        className="flex-1 min-w-0 px-1.5 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold"
                      >
                        {otherTargets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={newRuleActionKind}
                        onChange={(e) =>
                          setNewRuleActionKind(e.target.value as 'motion' | 'expression' | 'sound')
                        }
                        className="px-1.5 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold"
                      >
                        <option value="expression">Expression</option>
                        <option value="motion">Motion Clip</option>
                        <option value="sound">Sound FX</option>
                      </select>
                      {newRuleActionKind === 'motion' && (
                        <select
                          value={newRuleMotionSlot}
                          onChange={(e) => setNewRuleMotionSlot(e.target.value as CustomClipSlot)}
                          className="px-1.5 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold"
                        >
                          {MOTION_SLOTS.map((m) => (
                            <option key={m.slot} value={m.slot}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      )}
                      {newRuleActionKind === 'expression' && (
                        <select
                          value={newRuleExpressionId}
                          onChange={(e) => setNewRuleExpressionId(e.target.value)}
                          className="px-1.5 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold"
                        >
                          {STORY_EXPRESSION_PRESETS.map((exp) => (
                            <option key={exp.id} value={exp.id}>
                              {exp.label}
                            </option>
                          ))}
                        </select>
                      )}
                      {newRuleActionKind === 'sound' && (
                        <select
                          value={newRuleAudioId || audioClips[0]?.id || ''}
                          onChange={(e) => setNewRuleAudioId(e.target.value)}
                          className="px-1.5 py-1 rounded bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[11px] font-bold"
                        >
                          {audioClips.length === 0 ? (
                            <option value="">No Sound Clips</option>
                          ) : (
                            audioClips.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))
                          )}
                        </select>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!resolvedTargetId || (newRuleActionKind === 'sound' && audioClips.length === 0)}
                      onClick={() => {
                        const rule: StoryCollisionTriggerRule = {
                          id: `col_${uid()}`,
                          sourceItemId: sceneItem.id,
                          targetItemId: resolvedTargetId,
                          actionKind: newRuleActionKind,
                          motionSlot: newRuleActionKind === 'motion' ? newRuleMotionSlot : undefined,
                          expressionId: newRuleActionKind === 'expression' ? newRuleExpressionId : undefined,
                          audioClipId:
                            newRuleActionKind === 'sound'
                              ? newRuleAudioId || audioClips[0]?.id
                              : undefined,
                        };
                        onUpdateSceneItem(sceneItem.id, {
                          collisionRules: [...existingRules, rule],
                        });
                      }}
                      className={`w-full py-1 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    >
                      <Plus size={11} />
                      <span>Add Trigger Rule</span>
                    </button>
                  </div>

                  {existingRules.length > 0 && (
                    <div className="space-y-1">
                      {existingRules.map((rule) => {
                        const targetName =
                          nonAudioTargets.find((t) => t.id === rule.targetItemId)?.name ?? 'Target';
                        return (
                          <div
                            key={rule.id}
                            className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#0B1710] border border-[#365B43] text-[10px]"
                          >
                            <span className="truncate text-[#CBE0D2]">
                              Hits <strong>{targetName}</strong> →{' '}
                              {rule.actionKind === 'motion'
                                ? rule.motionSlot
                                : rule.actionKind === 'expression'
                                ? rule.expressionId
                                : 'Sound FX'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSceneItem(sceneItem.id, {
                                  collisionRules: existingRules.filter((r) => r.id !== rule.id),
                                })
                              }
                              className="text-slate-400 hover:text-rose-400 shrink-0"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};

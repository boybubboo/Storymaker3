import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  Info,
  Key,
  MousePointer2,
  RotateCcw,
  Save,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Video,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_FACE,
  MOOD_PRESETS,
  type FaceParams,
} from '../../../three/animation/voiceDirector';
import { PROCEDURAL_TEETH_STYLE_OPTIONS } from '../../../three/facialRig/proceduralFaceRig';
import type {
  LiveFaceCalibrationProfile,
  LiveFaceCaptureFrame,
  LiveFaceRigTuning,
} from '../../../three/facialRig/gnmFaceTracker';
import type { ProceduralTeethStyle } from '../../../types/motion';
import type {
  StoryFaceHeadPose,
  StoryFaceTeethConfig,
  StoryJawCalibration,
  StoryLipSyncProfile,
  StorySceneItem,
} from '../../../types/maker';
import {
  buildJawQuickStops,
  hasJawCalibration,
} from '../../../three/animation/jawCalibration';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  FACE_REGION_META,
  type StoryFaceRegion,
} from '../leftPanel/StoryFaceMannequinPicker';
import {
  clampNum,
  DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
  STORY_EXPRESSION_PRESETS,
} from '../storyHelpers';
import { evaluateLayeredCharacterMotionAndFace } from '../storyLayerCurveHelpers';
import {
  getPinIdsForFaceRegion,
  StoryFacePinControllers,
} from './StoryFacePinControllers';
import { SliderNumericPair } from './StoryRightShared';
import {
  StoryJawCalibrationBar,
  type JawCalibrationPreviewState,
} from './StoryJawCalibrationBar';
import { StoryLiveFaceRigPanel } from './StoryLiveFaceRigPanel';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import {
  captureQuickActingBeatOverride,
  findAdjacentFaceKeyTime,
  getFaceBeatCharacterKey,
  loadQuickActingBeatOverrides,
  resolveEffectiveQuickActingBeat,
  saveQuickActingBeatOverrides,
  scaleFaceBeatParams,
  smoothHeadPuppetLayerKeyframes,
  STORY_QUICK_ACTING_BEATS,
  type StoryQuickActingBeat,
  type StoryQuickActingBeatOverridesMap,
} from '../storyFaceActingHelpers';

interface FaceSliderSpec {
  key: keyof FaceParams;
  label: string;
  min: number;
  max: number;
  step: number;
}

const ALL_SLIDERS_BY_KEY: Record<string, FaceSliderSpec> = {
  smile: { key: 'smile', label: 'Smile / Frown', min: -1, max: 1.5, step: 0.02 },
  mouthOpen: { key: 'mouthOpen', label: 'Jaw Open / Close (Close ↔ Open)', min: -1, max: 1.2, step: 0.02 },
  mouthCornerY: { key: 'mouthCornerY', label: 'Corners Up / Down', min: -1, max: 1.2, step: 0.02 },
  mouthWidth: { key: 'mouthWidth', label: 'Mouth Width (Pucker ↔ Wide)', min: -1, max: 1.2, step: 0.02 },
  upperLipLift: { key: 'upperLipLift', label: 'Upper Lip Lift / Sneer', min: -1, max: 1, step: 0.02 },
  lowerLipDrop: { key: 'lowerLipDrop', label: 'Lower Lip Drop / Pout', min: -1, max: 1, step: 0.02 },
  mouthClose: { key: 'mouthClose', label: 'Lip Seal / Mouth Close', min: 0, max: 1, step: 0.02 },
  upperLipRoll: { key: 'upperLipRoll', label: 'Upper Lip Roll / Tuck (Flare ↔ In)', min: -1, max: 1, step: 0.02 },
  lowerLipRoll: { key: 'lowerLipRoll', label: 'Lower Lip Roll / Tuck (Flare ↔ In)', min: -1, max: 1, step: 0.02 },
  lipFlatten: { key: 'lipFlatten', label: 'Flatten Lip Curve', min: 0, max: 1, step: 0.02 },
  upperLipPurse: { key: 'upperLipPurse', label: 'Upper Lip Purse', min: 0, max: 1, step: 0.02 },
  lowerLipPurse: { key: 'lowerLipPurse', label: 'Lower Lip Purse', min: 0, max: 1, step: 0.02 },
  mouthPursed: { key: 'mouthPursed', label: 'Pursed Lips (Whistle / Small O)', min: 0, max: 1, step: 0.02 },
  mouthFunnelO: { key: 'mouthFunnelO', label: 'O Shape (Oval Funnel)', min: 0, max: 1, step: 0.02 },
  upperMouthCurve: { key: 'upperMouthCurve', label: 'Upper Mouth Curve (Down ↔ Arch O)', min: -1, max: 1.25, step: 0.02 },
  jawForward: { key: 'jawForward', label: 'Jaw In / Out (Back ↔ Forward)', min: -1, max: 1, step: 0.02 },
  mouthSize: { key: 'mouthSize', label: 'Mouth Size (Smaller ↔ Larger)', min: -0.65, max: 0.55, step: 0.02 },
  cheekPuff: { key: 'cheekPuff', label: 'Cheek Puff / Hollow', min: -0.5, max: 1, step: 0.02 },
  nostrilFlare: { key: 'nostrilFlare', label: 'Nostril Flare', min: 0, max: 1.5, step: 0.02 },
  eyeOpen: { key: 'eyeOpen', label: 'Overall Eye Open', min: 0, max: 1.5, step: 0.02 },
  upperLidOpen: { key: 'upperLidOpen', label: 'Upper Eyelid Open', min: 0, max: 1.5, step: 0.02 },
  lowerLidOpen: { key: 'lowerLidOpen', label: 'Lower Eyelid Open', min: 0, max: 1.5, step: 0.02 },
  eyelidAngle: { key: 'eyelidAngle', label: 'Eyelid Angle (Uncertain ↔ Displeased)', min: -1, max: 1, step: 0.02 },
  eyeSquint: { key: 'eyeSquint', label: 'Eye Squint', min: 0, max: 1, step: 0.02 },
  eyeYaw: { key: 'eyeYaw', label: 'Eyeball Gaze L / R', min: -1, max: 1, step: 0.02 },
  eyePitch: { key: 'eyePitch', label: 'Eyeball Gaze Down / Up', min: -1, max: 1, step: 0.02 },
  browRaise: { key: 'browRaise', label: 'Brow Raise', min: -1, max: 1.2, step: 0.02 },
  browAngle: { key: 'browAngle', label: 'Brow Tilt / Angle', min: -1, max: 1, step: 0.02 },
  browInner: { key: 'browInner', label: 'Inner Brow', min: -1, max: 1, step: 0.02 },
  browMid: { key: 'browMid', label: 'Mid Brow Arch', min: -1, max: 1, step: 0.02 },
  browOuter: { key: 'browOuter', label: 'Outer Brow Tail', min: -1, max: 1, step: 0.02 },
  upperTeethSlide: { key: 'upperTeethSlide', label: 'Upper Teeth Slide (Up/Down)', min: -1, max: 1, step: 0.02 },
  upperTeethDepth: { key: 'upperTeethDepth', label: 'Upper Teeth Depth (Back/Fwd)', min: -1, max: 1, step: 0.02 },
  upperTeethHeight: { key: 'upperTeethHeight', label: 'Upper Teeth Height', min: -1, max: 1, step: 0.02 },
  lowerTeethSlide: { key: 'lowerTeethSlide', label: 'Lower Teeth Slide (Up/Down)', min: -1, max: 1, step: 0.02 },
  lowerTeethDepth: { key: 'lowerTeethDepth', label: 'Lower Teeth Depth (Back/Fwd)', min: -1, max: 1, step: 0.02 },
  lowerTeethHeight: { key: 'lowerTeethHeight', label: 'Lower Teeth Height', min: -1, max: 1, step: 0.02 },
};

const FACE_GROUP_SPECS: { id: string; title: string; keys: (keyof FaceParams)[] }[] = [
  {
    id: 'mouth',
    title: 'Mouth & Lips',
    keys: ['mouthOpen', 'smile', 'mouthCornerY', 'mouthWidth', 'upperLipLift', 'lowerLipDrop', 'mouthClose'],
  },
  {
    id: 'lipSculpt',
    title: 'Lip Roll, Curl & Shape',
    keys: [
      'upperLipRoll',
      'lowerLipRoll',
      'lipFlatten',
      'upperLipPurse',
      'lowerLipPurse',
      'mouthPursed',
      'mouthFunnelO',
      'upperMouthCurve',
      'jawForward',
      'mouthSize',
    ],
  },
  {
    id: 'cheeksNose',
    title: 'Cheeks & Nostrils',
    keys: ['cheekPuff', 'nostrilFlare'],
  },
  {
    id: 'eyes',
    title: 'Eyes, Eyelids & Eyeballs',
    keys: ['eyeOpen', 'upperLidOpen', 'lowerLidOpen', 'eyelidAngle', 'eyeSquint', 'eyeYaw', 'eyePitch'],
  },
  {
    id: 'brows',
    title: 'Eyebrows',
    keys: ['browRaise', 'browAngle', 'browInner', 'browMid', 'browOuter'],
  },
  {
    id: 'teeth',
    title: 'Upper & Lower Teeth',
    keys: [
      'upperTeethSlide',
      'upperTeethDepth',
      'upperTeethHeight',
      'lowerTeethSlide',
      'lowerTeethDepth',
      'lowerTeethHeight',
    ],
  },
];

const REGION_SLIDER_KEYS: Record<StoryFaceRegion, (keyof FaceParams)[]> = {
  head: [],
  eyebrows: ['browRaise', 'browAngle', 'browInner', 'browMid', 'browOuter'],
  eyelids: ['upperLidOpen', 'lowerLidOpen', 'eyelidAngle', 'eyeSquint'],
  eyes: ['eyeOpen', 'eyeYaw', 'eyePitch'],
  nostrils: ['nostrilFlare'],
  cheeks: ['cheekPuff'],
  upperLip: [
    'mouthOpen',
    'upperLipLift',
    'upperLipRoll',
    'upperLipPurse',
    'upperMouthCurve',
    'lipFlatten',
    'smile',
    'mouthWidth',
    'mouthClose',
  ],
  lowerLip: [
    'mouthOpen',
    'lowerLipDrop',
    'lowerLipRoll',
    'lowerLipPurse',
    'mouthFunnelO',
    'mouthPursed',
    'jawForward',
    'mouthSize',
    'lipFlatten',
    'mouthCornerY',
    'mouthWidth',
    'mouthClose',
  ],
  upperTeeth: ['upperTeethSlide', 'upperTeethDepth', 'upperTeethHeight'],
  lowerTeeth: ['lowerTeethSlide', 'lowerTeethDepth', 'lowerTeethHeight'],
  tongue: [],
};

const MOUTH_OR_TEETH_FACE_KEYS = new Set<keyof FaceParams>([
  'mouthOpen',
  'smile',
  'mouthCornerY',
  'mouthWidth',
  'upperLipLift',
  'lowerLipDrop',
  'mouthClose',
  'upperLipRoll',
  'lowerLipRoll',
  'lipFlatten',
  'upperLipPurse',
  'lowerLipPurse',
  'mouthPursed',
  'mouthFunnelO',
  'upperMouthCurve',
  'jawForward',
  'mouthSize',
  'upperTeethSlide',
  'upperTeethDepth',
  'upperTeethHeight',
  'lowerTeethSlide',
  'lowerTeethDepth',
  'lowerTeethHeight',
]);

interface HeadSliderSpec {
  key: keyof StoryFaceHeadPose;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

const HEAD_SLIDERS: HeadSliderSpec[] = [
  { key: 'tiltLRDeg', label: 'Head Tilt Left / Right', min: -45, max: 45, step: 1, unit: '°' },
  { key: 'tiltFBDeg', label: 'Head Tilt Back / Forward', min: -45, max: 45, step: 1, unit: '°' },
  { key: 'turnLRDeg', label: 'Head Turn Left / Right', min: -75, max: 75, step: 1, unit: '°' },
  { key: 'shiftFB', label: 'Head Shift Forward / Back', min: -0.18, max: 0.18, step: 0.005, unit: 'm' },
  { key: 'shiftLR', label: 'Head Shift Left / Right', min: -0.18, max: 0.18, step: 0.005, unit: 'm' },
];

export type HeadPuppetMode = 'off' | 'preview' | 'armed' | 'record';

export interface HeadPuppetSettings {
  mode: HeadPuppetMode;
  smoothing: number;
  range: number;
  lockTilt: boolean;
  lockTurn: boolean;
}

interface StoryRightFaceStudioProps {
  sceneItem: StorySceneItem;
  playhead: number;
  sceneDuration: number;
  selectedFaceRegion?: StoryFaceRegion | null;
  isExpressionPresetMode?: boolean;
  customExpressionOverrides?: Record<string, Partial<FaceParams>>;
  customExpressionHeadOverrides?: Record<string, Partial<StoryFaceHeadPose>>;
  headPuppet?: HeadPuppetSettings;
  onChangeHeadPuppet?: (patch: Partial<HeadPuppetSettings>) => void;
  onToggleRecordHeadPuppet?: () => void;
  onClearHeadPuppetLayer?: (charId: string) => void;
  liveFaceCamOpen?: boolean;
  liveFaceCaptureRef?: React.MutableRefObject<LiveFaceCaptureFrame | null>;
  previewTeethOpenCharId?: string | null;
  onChangePreviewTeethOpenCharId?: (charId: string | null) => void;
  jawCalibrationPreview?: JawCalibrationPreviewState | null;
  onChangeJawCalibrationPreview?: (next: JawCalibrationPreviewState | null) => void;
  liveFaceTuning?: LiveFaceRigTuning;
  liveFaceCalibration?: LiveFaceCalibrationProfile | null;
  onChangeLiveFaceTuning?: (next: LiveFaceRigTuning) => void;
  onChangeLiveFaceCalibration?: (next: LiveFaceCalibrationProfile | null) => void;
  onOpenLiveFaceCam?: () => void;
  onRecenterLiveFaceHead?: () => void;
  onToggleLiveFaceCam?: () => void;
  onClearLiveFaceCamLayer?: (charId: string) => void;
  onSelectFaceRegion?: (region: StoryFaceRegion | null) => void;
  onExitExpressionPresetMode?: () => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onKeyFaceExpression?: (
    itemId: string,
    expressionId: string,
    faceParams: Partial<FaceParams>
  ) => void;
  onSaveExpressionOverride?: (
    expressionId: string,
    faceParams: Partial<FaceParams>,
    headPose?: Partial<StoryFaceHeadPose> | null
  ) => void;
  onJumpToTime?: (t: number) => void;
}

export const StoryRightFaceStudio: React.FC<StoryRightFaceStudioProps> = ({
  sceneItem,
  playhead,
  sceneDuration,
  selectedFaceRegion = null,
  isExpressionPresetMode = false,
  customExpressionOverrides,
  customExpressionHeadOverrides,
  headPuppet,
  onChangeHeadPuppet,
  onToggleRecordHeadPuppet,
  onClearHeadPuppetLayer,
  liveFaceCamOpen = false,
  liveFaceCaptureRef,
  previewTeethOpenCharId = null,
  onChangePreviewTeethOpenCharId,
  jawCalibrationPreview = null,
  onChangeJawCalibrationPreview,
  liveFaceTuning,
  liveFaceCalibration = null,
  onChangeLiveFaceTuning,
  onChangeLiveFaceCalibration,
  onOpenLiveFaceCam,
  onRecenterLiveFaceHead,
  onToggleLiveFaceCam,
  onClearLiveFaceCamLayer,
  onSelectFaceRegion,
  onExitExpressionPresetMode,
  onUpdateSceneItem,
  onKeyFaceExpression,
  onSaveExpressionOverride,
  onJumpToTime,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [keyedNotice, setKeyedNotice] = useState(false);
  const [savedDefaultNotice, setSavedDefaultNotice] = useState(false);

  const isPreviewPartLips = previewTeethOpenCharId === sceneItem.id;
  useEffect(() => {
    return () => {
      onChangePreviewTeethOpenCharId?.(null);
    };
  }, [sceneItem.id, onChangePreviewTeethOpenCharId]);
  const [smoothedHeadNotice, setSmoothedHeadNotice] = useState(false);
  const [beatStrength, setBeatStrength] = useState(0.85);
  const [protectLipSync, setProtectLipSync] = useState(true);
  const [selectedBeatId, setSelectedBeatId] = useState<string>('smile');
  const [beatOverridesMap, setBeatOverridesMap] = useState<StoryQuickActingBeatOverridesMap>(
    () => loadQuickActingBeatOverrides()
  );
  const [quickBeatEditing, setQuickBeatEditing] = useState(false);
  const [beatSaveNotice, setBeatSaveNotice] = useState<string | null>(null);
  const [stickyFaceKeys, setStickyFaceKeys] = useState<string[]>([]);
  const [stickyHeadKeys, setStickyHeadKeys] = useState<string[]>([]);
  const [frozenUsedFaceKeys, setFrozenUsedFaceKeys] = useState<{
    face: string[];
    head: string[];
  } | null>(null);
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    head: false,
    mouth: false,
    cheeksNose: false,
    eyes: false,
    brows: false,
    teeth: false,
  });

  useEffect(() => {
    if (frozenUsedFaceKeys === null) return;
    const unfreeze = () => setFrozenUsedFaceKeys(null);
    window.addEventListener('pointerup', unfreeze);
    window.addEventListener('pointercancel', unfreeze);
    window.addEventListener('blur', unfreeze);
    return () => {
      window.removeEventListener('pointerup', unfreeze);
      window.removeEventListener('pointercancel', unfreeze);
      window.removeEventListener('blur', unfreeze);
    };
  }, [frozenUsedFaceKeys]);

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

  const prevFaceKeyTime = useMemo(
    () => findAdjacentFaceKeyTime(sceneItem.keyframes, playhead, 'prev'),
    [sceneItem.keyframes, playhead]
  );
  const nextFaceKeyTime = useMemo(
    () => findAdjacentFaceKeyTime(sceneItem.keyframes, playhead, 'next'),
    [sceneItem.keyframes, playhead]
  );

  const beatCharKey = useMemo(() => getFaceBeatCharacterKey(sceneItem), [sceneItem]);
  const charBeatOverrides = beatOverridesMap[beatCharKey] ?? {};
  const effectiveQuickBeats = useMemo(
    () =>
      STORY_QUICK_ACTING_BEATS.map((base) =>
        resolveEffectiveQuickActingBeat(base, charBeatOverrides[base.id])
      ),
    [charBeatOverrides]
  );
  const activeBeat =
    effectiveQuickBeats.find((b) => b.id === selectedBeatId) ?? effectiveQuickBeats[0];
  const activeBeatCustomized = Boolean(charBeatOverrides[activeBeat.id]);

  const handleApplyQuickBeat = (beat: StoryQuickActingBeat) => {
    setSelectedBeatId(beat.id);
    setQuickBeatEditing(true);
    setStickyFaceKeys([]);
    setStickyHeadKeys([]);
    onSelectFaceRegion?.(null);
    const scaled = scaleFaceBeatParams(beat, beatStrength, protectLipSync);
    const nextFaceParams: Partial<FaceParams> = {
      ...(sceneItem.faceParams ?? {}),
      ...scaled,
    };
    const nextHeadPose = beat.headPose
      ? { ...(sceneItem.faceHeadPose ?? {}), ...beat.headPose }
      : sceneItem.faceHeadPose;
    onUpdateSceneItem(sceneItem.id, {
      expressionId: beat.expressionId,
      faceParams: nextFaceParams,
      ...(beat.headPose ? { faceHeadPose: nextHeadPose } : {}),
    });
    if (onKeyFaceExpression) {
      onKeyFaceExpression(sceneItem.id, beat.expressionId, {
        ...effectiveFace,
        ...scaled,
      });
      setKeyedNotice(true);
      setTimeout(() => setKeyedNotice(false), 1200);
    }
  };

  const handleSaveOverQuickBeat = () => {
    const baseBeat =
      STORY_QUICK_ACTING_BEATS.find((b) => b.id === activeBeat.id) ??
      STORY_QUICK_ACTING_BEATS[0];
    const override = captureQuickActingBeatOverride(
      baseBeat,
      effectiveFace,
      effectiveHeadPose
    );
    const nextMap: StoryQuickActingBeatOverridesMap = {
      ...beatOverridesMap,
      [beatCharKey]: {
        ...(beatOverridesMap[beatCharKey] ?? {}),
        [baseBeat.id]: override,
      },
    };
    setBeatOverridesMap(nextMap);
    saveQuickActingBeatOverrides(nextMap);
    setBeatStrength(1.0);
    setBeatSaveNotice(`✓ Saved over "${baseBeat.label}" for ${sceneItem.name} (1.0x)`);
    setTimeout(() => setBeatSaveNotice(null), 3000);
  };

  const handleResetQuickBeat = () => {
    const baseBeat =
      STORY_QUICK_ACTING_BEATS.find((b) => b.id === activeBeat.id) ??
      STORY_QUICK_ACTING_BEATS[0];
    const nextCharMap = { ...(beatOverridesMap[beatCharKey] ?? {}) };
    delete nextCharMap[baseBeat.id];
    const nextMap: StoryQuickActingBeatOverridesMap = {
      ...beatOverridesMap,
      [beatCharKey]: nextCharMap,
    };
    setBeatOverridesMap(nextMap);
    saveQuickActingBeatOverrides(nextMap);
    setBeatSaveNotice(`↺ Reset "${baseBeat.label}" to default`);
    setTimeout(() => setBeatSaveNotice(null), 2400);
  };

  const handleSmoothHeadPuppetLayer = () => {
    const layers = sceneItem.animationLayers ?? [];
    const target = layers.find((l) => l.id === 'layer_head_puppet');
    if (!target || (target.keyframes?.length ?? 0) < 3) return;
    const smoothed = smoothHeadPuppetLayerKeyframes(target.keyframes ?? [], 2);
    const nextLayers = layers.map((l) =>
      l.id === 'layer_head_puppet' ? { ...l, keyframes: smoothed } : l
    );
    onUpdateSceneItem(sceneItem.id, { animationLayers: nextLayers });
    setSmoothedHeadNotice(true);
    setTimeout(() => setSmoothedHeadNotice(false), 1300);
  };

  const evalNow = useMemo(
    () => evaluateLayeredCharacterMotionAndFace(sceneItem, playhead, sceneDuration),
    [sceneItem, playhead, sceneDuration]
  );

  const activeExpressionId = evalNow.expressionId ?? sceneItem.expressionId ?? 'neutral';

  useEffect(() => {
    setStickyFaceKeys([]);
    setStickyHeadKeys([]);
    setFrozenUsedFaceKeys(null);
  }, [sceneItem.id, activeExpressionId]);

  const presetBaseFace = useMemo<Required<FaceParams>>(() => {
    const expPreset = STORY_EXPRESSION_PRESETS.find((e) => e.id === activeExpressionId);
    const moodDef = MOOD_PRESETS.find((m) => m.id === (expPreset?.moodId ?? 'neutral'));
    const savedOverride = customExpressionOverrides?.[activeExpressionId] ?? {};
    const base = {
      ...DEFAULT_FACE,
      ...(moodDef?.face ?? {}),
      ...savedOverride,
    };
    const defFace = sceneItem.defaultFaceParams;
    return {
      ...base,
      upperLidOpen:
        defFace?.upperLidOpen !== undefined
          ? clampNum(
              (base.upperLidOpen ?? DEFAULT_FACE.upperLidOpen) +
                (defFace.upperLidOpen - DEFAULT_FACE.upperLidOpen),
              0,
              1.5
            )
          : base.upperLidOpen,
      lowerLidOpen:
        defFace?.lowerLidOpen !== undefined
          ? clampNum(
              (base.lowerLidOpen ?? DEFAULT_FACE.lowerLidOpen) +
                (defFace.lowerLidOpen - DEFAULT_FACE.lowerLidOpen),
              0,
              1.5
            )
          : base.lowerLidOpen,
    };
  }, [activeExpressionId, customExpressionOverrides, sceneItem.defaultFaceParams]);

  const effectiveFace = useMemo<Required<FaceParams>>(
    () => ({
      ...presetBaseFace,
      ...(evalNow.faceParams ?? sceneItem.faceParams ?? {}),
    }),
    [presetBaseFace, evalNow.faceParams, sceneItem.faceParams]
  );

  const hasFaceKeyNearPlayhead = useMemo(
    () =>
      (sceneItem.keyframes ?? []).some(
        (k) =>
          (k.kind === 'face' || Boolean(k.faceParams) || Boolean(k.expressionId)) &&
          Math.abs(k.time - playhead) <= 0.025
      ),
    [sceneItem.keyframes, playhead]
  );

  const updateFaceField = (patch: Partial<FaceParams>) => {
    const mergedPatch: Partial<FaceParams> = { ...patch };

    // Keep browRaise & browAngle coupled with browInner/Mid/Outer both ways so bone & morph rigs move together
    if ('browRaise' in patch || 'browAngle' in patch) {
      const nextRaise = patch.browRaise ?? effectiveFace.browRaise ?? 0;
      const nextAngle = patch.browAngle ?? effectiveFace.browAngle ?? 0;
      mergedPatch.browInner = clampNum(nextRaise - nextAngle * 0.75, -1, 1);
      mergedPatch.browMid = clampNum(nextRaise - nextAngle * 0.15, -1, 1);
      mergedPatch.browOuter = clampNum(nextRaise + nextAngle * 0.45, -1, 1);
    } else if ('browInner' in patch || 'browMid' in patch || 'browOuter' in patch) {
      const bIn = patch.browInner ?? effectiveFace.browInner ?? 0;
      const bMid = patch.browMid ?? effectiveFace.browMid ?? 0;
      const bOut = patch.browOuter ?? effectiveFace.browOuter ?? 0;
      mergedPatch.browRaise = clampNum((bIn + bMid + bOut) / 3, -1, 1);
      mergedPatch.browAngle = clampNum((bOut - bIn) * 0.65, -1, 1);
    }

    // Keep eyeOpen & eyeSquint coupled with upperLidOpen & lowerLidOpen so both move visibly even after presets
    if ('eyeOpen' in patch && !('upperLidOpen' in patch) && !('lowerLidOpen' in patch)) {
      const eo = patch.eyeOpen ?? 1;
      const sq = patch.eyeSquint ?? effectiveFace.eyeSquint ?? 0;
      mergedPatch.upperLidOpen = clampNum(eo - sq * 0.35, 0, 1.5);
      mergedPatch.lowerLidOpen = clampNum(eo - sq * 0.65, 0, 1.5);
    } else if ('eyeSquint' in patch) {
      const sq = patch.eyeSquint ?? 0;
      const baseOpen = effectiveFace.eyeOpen ?? 1;
      mergedPatch.upperLidOpen = clampNum(baseOpen - sq * 0.35, 0, 1.5);
      mergedPatch.lowerLidOpen = clampNum(baseOpen - sq * 0.65, 0, 1.5);
    }

    // Opposing jaw-open and lip-seal channels linearly yield so neither snaps abruptly across zero
    if ('mouthOpen' in patch && !('mouthClose' in patch)) {
      const nextOpen = patch.mouthOpen ?? 0;
      const curClose = effectiveFace.mouthClose ?? 0;
      if (curClose > 0.005) {
        if (nextOpen < -0.005) {
          mergedPatch.mouthClose = 0;
        } else if (nextOpen > 0.005) {
          mergedPatch.mouthClose = Math.round(Math.max(0, Math.min(curClose, 1 - nextOpen)) * 100) / 100;
        }
      }
    } else if ('mouthClose' in patch && (patch.mouthClose ?? 0) > 0.01 && !('mouthOpen' in patch)) {
      if ((effectiveFace.mouthOpen ?? 0) > 0.005) {
        mergedPatch.mouthOpen = 0;
      }
    }

    // Dragging any Mouth or Teeth slider automatically attaches mouth to the expression so edits show immediately
    const touchesMouthOrTeeth = (Object.keys(patch) as (keyof FaceParams)[]).some((k) =>
      MOUTH_OR_TEETH_FACE_KEYS.has(k)
    );
    if (touchesMouthOrTeeth && !('attachMouth' in patch)) {
      mergedPatch.attachMouth = true;
      setProtectLipSync(false);
    } else if ('attachMouth' in patch) {
      setProtectLipSync(patch.attachMouth === false);
    }

    const touchedKeys = Object.keys(mergedPatch).filter((k) => k in ALL_SLIDERS_BY_KEY);
    if (touchedKeys.length > 0) {
      setStickyFaceKeys((prev) => {
        const missing = touchedKeys.filter((k) => !prev.includes(k));
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }

    const nextOverrides: Partial<FaceParams> = {
      ...(evalNow.faceParams ?? sceneItem.faceParams ?? {}),
      ...mergedPatch,
    };
    onUpdateSceneItem(sceneItem.id, { faceParams: nextOverrides });
  };

  const teethCfg: StoryFaceTeethConfig = sceneItem.faceTeethConfig ?? {};
  const updateTeethConfig = (patch: Partial<StoryFaceTeethConfig>) => {
    onUpdateSceneItem(sceneItem.id, {
      faceTeethConfig: {
        ...teethCfg,
        ...patch,
      },
    });
  };

  const jawCal = sceneItem.lipSyncProfile?.jawCalibration;
  const jawCalActive = hasJawCalibration(jawCal);
  const activeJawQuickStops = buildJawQuickStops(jawCal);

  const handleSaveJawCalibration = (nextCal: StoryJawCalibration | undefined) => {
    const baseFit: StoryLipSyncProfile = {
      ...DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
      ...(sceneItem.lipSyncProfile ?? {}),
    };
    if (nextCal && hasJawCalibration(nextCal)) {
      onUpdateSceneItem(sceneItem.id, {
        lipSyncProfile: { ...baseFit, jawCalibration: nextCal },
      });
    } else {
      const cleaned: StoryLipSyncProfile = { ...baseFit };
      delete cleaned.jawCalibration;
      onUpdateSceneItem(sceneItem.id, { lipSyncProfile: cleaned });
    }
  };

  const exprHeadOverride = customExpressionHeadOverrides?.[activeExpressionId];
  const effectiveHeadPose: Required<StoryFaceHeadPose> = {
    tiltLRDeg: evalNow.faceHeadPose?.tiltLRDeg ?? sceneItem.faceHeadPose?.tiltLRDeg ?? exprHeadOverride?.tiltLRDeg ?? 0,
    tiltFBDeg: evalNow.faceHeadPose?.tiltFBDeg ?? sceneItem.faceHeadPose?.tiltFBDeg ?? exprHeadOverride?.tiltFBDeg ?? 0,
    turnLRDeg: evalNow.faceHeadPose?.turnLRDeg ?? sceneItem.faceHeadPose?.turnLRDeg ?? exprHeadOverride?.turnLRDeg ?? 0,
    shiftFB: evalNow.faceHeadPose?.shiftFB ?? sceneItem.faceHeadPose?.shiftFB ?? exprHeadOverride?.shiftFB ?? 0,
    shiftLR: evalNow.faceHeadPose?.shiftLR ?? sceneItem.faceHeadPose?.shiftLR ?? exprHeadOverride?.shiftLR ?? 0,
  };

  const updateHeadField = (patch: Partial<StoryFaceHeadPose>) => {
    const touchedKeys = Object.keys(patch);
    if (touchedKeys.length > 0) {
      setStickyHeadKeys((prev) => {
        const missing = touchedKeys.filter((k) => !prev.includes(k));
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }
    onUpdateSceneItem(sceneItem.id, {
      faceHeadPose: {
        ...(evalNow.faceHeadPose ?? sceneItem.faceHeadPose ?? {}),
        ...patch,
      },
    });
  };

  const isHeadControlUsed = (key: keyof StoryFaceHeadPose): boolean =>
    Math.abs(effectiveHeadPose[key] ?? 0) > 0.001;

  const usedHeadSpecs = useMemo(() => {
    if (frozenUsedFaceKeys !== null) {
      return HEAD_SLIDERS.filter((s) => frozenUsedFaceKeys.head.includes(s.key));
    }
    return HEAD_SLIDERS.filter(
      (s) => isHeadControlUsed(s.key) || stickyHeadKeys.includes(s.key)
    );
  }, [
    effectiveHeadPose.tiltLRDeg,
    effectiveHeadPose.tiltFBDeg,
    effectiveHeadPose.turnLRDeg,
    effectiveHeadPose.shiftFB,
    effectiveHeadPose.shiftLR,
    stickyHeadKeys,
    frozenUsedFaceKeys,
  ]);

  const isControlUsed = (key: keyof FaceParams): boolean => {
    const defVal = DEFAULT_FACE[key];
    const curVal = effectiveFace[key];
    if (typeof defVal === 'number' && typeof curVal === 'number') {
      return Math.abs(curVal - defVal) > 0.005;
    }
    return false;
  };

  const usedSliderSpecs = useMemo(() => {
    if (frozenUsedFaceKeys !== null) {
      return frozenUsedFaceKeys.face
        .map((k) => ALL_SLIDERS_BY_KEY[k])
        .filter((s): s is FaceSliderSpec => Boolean(s));
    }
    const out: FaceSliderSpec[] = [];
    for (const grp of FACE_GROUP_SPECS) {
      for (const k of grp.keys) {
        if (isControlUsed(k) || stickyFaceKeys.includes(k as string)) {
          const spec = ALL_SLIDERS_BY_KEY[k as string];
          if (spec) out.push(spec);
        }
      }
    }
    return out;
  }, [effectiveFace, stickyFaceKeys, frozenUsedFaceKeys]);

  const activeRegionSpecs = useMemo(() => {
    if (!selectedFaceRegion) return [];
    return (REGION_SLIDER_KEYS[selectedFaceRegion] ?? [])
      .map((k) => ALL_SLIDERS_BY_KEY[k as string])
      .filter((s): s is FaceSliderSpec => Boolean(s));
  }, [selectedFaceRegion]);

  const resetActiveRegion = () => {
    if (!selectedFaceRegion) {
      setStickyFaceKeys([]);
      setStickyHeadKeys([]);
      onUpdateSceneItem(sceneItem.id, { faceParams: undefined, faceHeadPose: undefined });
      return;
    }
    if (selectedFaceRegion === 'head') {
      setStickyHeadKeys([]);
      onUpdateSceneItem(sceneItem.id, {
        faceHeadPose: exprHeadOverride
          ? { tiltLRDeg: 0, tiltFBDeg: 0, turnLRDeg: 0, shiftFB: 0, shiftLR: 0 }
          : undefined,
      });
      return;
    }
    const cur = { ...(evalNow.faceParams ?? sceneItem.faceParams ?? {}) } as Record<string, unknown>;
    for (const k of REGION_SLIDER_KEYS[selectedFaceRegion] ?? []) {
      delete cur[k as string];
    }
    if (selectedFaceRegion === 'upperLip' || selectedFaceRegion === 'lowerLip') {
      delete cur.attachMouth;
    }
    const patch: Partial<StorySceneItem> = {
      faceParams: Object.keys(cur).length > 0 ? (cur as Partial<FaceParams>) : undefined,
    };
    if (selectedFaceRegion === 'upperTeeth') {
      const nextTeeth = { ...teethCfg };
      delete nextTeeth.upperTeethStyle;
      delete nextTeeth.upperTeethGap;
      delete nextTeeth.buckTeethSize;
      delete nextTeeth.buckTeethTopWidth;
      delete nextTeeth.buckTeethBottomWidth;
      delete nextTeeth.buckTeethFlatness;
      delete nextTeeth.fangSize;
      delete nextTeeth.fangSharpness;
      patch.faceTeethConfig = Object.keys(nextTeeth).length > 0 ? nextTeeth : undefined;
    } else if (selectedFaceRegion === 'lowerTeeth') {
      const nextTeeth = { ...teethCfg };
      delete nextTeeth.lowerTeethStyle;
      delete nextTeeth.lowerTeethGap;
      delete nextTeeth.lowerBuckTeethSize;
      delete nextTeeth.lowerBuckTeethTopWidth;
      delete nextTeeth.lowerBuckTeethBottomWidth;
      delete nextTeeth.lowerBuckTeethFlatness;
      delete nextTeeth.lowerFangSize;
      delete nextTeeth.lowerFangSharpness;
      patch.faceTeethConfig = Object.keys(nextTeeth).length > 0 ? nextTeeth : undefined;
    }
    onUpdateSceneItem(sceneItem.id, patch);
  };

  const handleSaveAsDefault = () => {
    if (!onSaveExpressionOverride) return;
    const diff: Partial<FaceParams> = {};
    const diffRec = diff as Record<string, unknown>;
    for (const key of Object.keys(ALL_SLIDERS_BY_KEY) as (keyof FaceParams)[]) {
      const val = effectiveFace[key];
      if (typeof val === 'number') {
        diffRec[key as string] = Number(val.toFixed(3));
      }
    }
    diff.attachMouth = effectiveFace.attachMouth;
    const hasCustomHead =
      Math.abs(effectiveHeadPose.tiltLRDeg) > 0.01 ||
      Math.abs(effectiveHeadPose.tiltFBDeg) > 0.01 ||
      Math.abs(effectiveHeadPose.turnLRDeg) > 0.01 ||
      Math.abs(effectiveHeadPose.shiftFB) > 0.01 ||
      Math.abs(effectiveHeadPose.shiftLR) > 0.01;
    const savedHeadPose: Partial<StoryFaceHeadPose> | null = hasCustomHead
      ? {
          tiltLRDeg: Number(effectiveHeadPose.tiltLRDeg.toFixed(2)),
          tiltFBDeg: Number(effectiveHeadPose.tiltFBDeg.toFixed(2)),
          turnLRDeg: Number(effectiveHeadPose.turnLRDeg.toFixed(2)),
          shiftFB: Number(effectiveHeadPose.shiftFB.toFixed(3)),
          shiftLR: Number(effectiveHeadPose.shiftLR.toFixed(3)),
        }
      : null;
    onSaveExpressionOverride(activeExpressionId, diff, savedHeadPose);
    onUpdateSceneItem(sceneItem.id, { faceParams: undefined, faceHeadPose: undefined });
    setSavedDefaultNotice(true);
    setTimeout(() => setSavedDefaultNotice(false), 1400);
  };

  const isHeadRegion = selectedFaceRegion === 'head';
  const isUpperTeeth = selectedFaceRegion === 'upperTeeth';
  const isLowerTeeth = selectedFaceRegion === 'lowerTeeth';

  return (
    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
      {/* Header + Key / Reset / Save as Default */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <div className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] flex items-center gap-1.5 min-w-0">
          <Smile size={13} className="shrink-0" />
          <span className="truncate">
            {selectedFaceRegion
              ? FACE_REGION_META[selectedFaceRegion].label
              : isExpressionPresetMode
              ? 'Expression Studio'
              : quickBeatEditing
              ? `Face Rig · ${activeBeat.label}`
              : 'Face Rig (Off)'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={resetActiveRegion}
            title={
              selectedFaceRegion
                ? `Reset ${FACE_REGION_META[selectedFaceRegion].label} controls`
                : 'Reset all face tweaks'
            }
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <RotateCcw size={10} />
            <span>Reset</span>
          </button>
          {isExpressionPresetMode && !selectedFaceRegion && onSaveExpressionOverride && (
            <button
              type="button"
              onClick={handleSaveAsDefault}
              {...hoverBind('faceSaveDefault')}
              title="Save current sliders as the new default for this expression preset"
              className={`px-2 py-0.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                savedDefaultNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <Save size={10} />
              <span>{savedDefaultNotice ? 'Saved!' : 'Save Default'}</span>
            </button>
          )}
          {onJumpToTime && (
            <div className="inline-flex items-center gap-0.5" {...hoverBind('faceStepKeys')}>
              <button
                type="button"
                disabled={prevFaceKeyTime === null}
                onClick={() => prevFaceKeyTime !== null && onJumpToTime(prevFaceKeyTime)}
                title="Jump to previous face keyframe"
                className={`p-1 rounded-lg disabled:opacity-35 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <ChevronLeft size={10} />
              </button>
              <button
                type="button"
                disabled={nextFaceKeyTime === null}
                onClick={() => nextFaceKeyTime !== null && onJumpToTime(nextFaceKeyTime)}
                title="Jump to next face keyframe"
                className={`p-1 rounded-lg disabled:opacity-35 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <ChevronRight size={10} />
              </button>
            </div>
          )}
          {onKeyFaceExpression && (
            <button
              type="button"
              onClick={() => {
                onKeyFaceExpression(sceneItem.id, activeExpressionId, effectiveFace);
                setKeyedNotice(true);
                setTimeout(() => setKeyedNotice(false), 1200);
              }}
              {...hoverBind('faceKeyButton')}
              title="Keyframe all current face settings at playhead"
              className={`px-2 py-0.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                hasFaceKeyNearPlayhead || keyedNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
              }`}
            >
              <Key size={10} />
              <span>{keyedNotice ? 'Keyed!' : hasFaceKeyNearPlayhead ? 'Update Key' : 'Key'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Phase 3: One-Click Quick Acting Beats (Lip-Sync Safe) */}
      <div
        className="p-2 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#0B1710] border border-[#365B43]/80 space-y-1.5"
        {...hoverBind('faceQuickBeats')}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] inline-flex items-center gap-1">
            <Sparkles size={11} />
            <span>Quick Acting Beats</span>
          </span>
          <div className="flex items-center gap-1">
            {renderTipBtn('quickBeats', 'Quick Acting Beats')}
          </div>
        </div>
        {openTip === 'quickBeats' && (
          <div className="p-1.5 rounded bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43]/60 text-[9.5px] leading-relaxed text-slate-700 dark:text-[#C4D6CA] space-y-1">
            <p>
              Tap any beat to stamp a smooth facial acting key right at the playhead. Keep{' '}
              <strong>Protect Lips</strong> on while your character is talking so brows &amp; eyes
              act freely without fighting mouth shapes.
            </p>
            <p>
              <strong>Make it yours:</strong> tweak the face sliders &amp; head tilt below until it
              looks perfect, then click <strong>Save Over</strong> to save it for{' '}
              <strong>{sceneItem.name}</strong> (gold dot marks customized beats).
            </p>
          </div>
        )}
        <div className="grid grid-cols-3 gap-1">
          {effectiveQuickBeats.map((beat) => {
            const isSelected = beat.id === activeBeat.id;
            const isCustom = Boolean(charBeatOverrides[beat.id]);
            return (
              <button
                key={beat.id}
                type="button"
                onClick={() => handleApplyQuickBeat(beat)}
                className={`relative py-1 px-1.5 rounded-lg text-[9.5px] font-extrabold truncate ${EMBOSSED_TAB_BASE} ${
                  isSelected
                    ? EMBOSSED_TAB_YELLOW
                    : beat.id === 'neutral'
                    ? EMBOSSED_TAB_DARKER
                    : EMBOSSED_TAB_DARK
                }`}
                title={
                  isCustom
                    ? `Key ${beat.label} (Custom saved for ${sceneItem.name}) at ${(playhead * sceneDuration).toFixed(1)}s`
                    : `Key ${beat.label} at ${(playhead * sceneDuration).toFixed(1)}s`
                }
              >
                {beat.label}
                {isCustom && (
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                      isSelected ? 'bg-[#171C18]' : 'bg-[#F3C454]'
                    }`}
                    title={`Saved custom beat for ${sceneItem.name}`}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-[1fr_auto] items-center gap-2 pt-0.5">
          <div {...hoverBind('faceBeatStrength')} className="flex items-center gap-1.5 text-[9.5px] font-bold">
            <span className="text-slate-600 dark:text-[#9CB0A3] shrink-0">Strength</span>
            <input
              type="range"
              min={0.25}
              max={1.5}
              step={0.05}
              value={beatStrength}
              onChange={(e) => setBeatStrength(Number(e.target.value))}
              className="w-full accent-[#F3C454] cursor-pointer"
            />
            <span className="font-mono text-[#F3C454] w-7 text-right">
              {beatStrength.toFixed(1)}x
            </span>
          </div>
          <label
            className="flex items-center gap-1 text-[9.5px] font-bold text-slate-700 dark:text-[#DCE8DC] cursor-pointer shrink-0"
            {...hoverBind('faceKeepLipSync')}
          >
            <input
              type="checkbox"
              checked={protectLipSync}
              onChange={(e) => setProtectLipSync(e.target.checked)}
              className="accent-[#2BB673]"
            />
            <span>Protect Lips</span>
          </label>
        </div>
        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={handleSaveOverQuickBeat}
            className={`flex-1 py-1 px-2 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-[#F3C454] text-amber-800 dark:text-[#F3C454]`}
            title={`Save current face sliders & head pose over "${activeBeat.label}" for ${sceneItem.name}`}
            {...hoverBind('faceSaveOverBeat')}
          >
            <Save size={10} />
            <span className="truncate">Save Over &ldquo;{activeBeat.label}&rdquo;</span>
          </button>
          {activeBeatCustomized && (
            <button
              type="button"
              onClick={handleResetQuickBeat}
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-bold inline-flex items-center justify-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} hover:border-rose-400 text-slate-600 dark:text-[#9CB0A3]`}
              title={`Reset "${activeBeat.label}" back to factory default`}
              {...hoverBind('faceResetBeat')}
            >
              <RotateCcw size={10} />
              <span>Default</span>
            </button>
          )}
        </div>
        {beatSaveNotice && (
          <div className="text-[9.5px] font-bold text-emerald-900 dark:text-[#F3C454] bg-emerald-500/15 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-500/30 text-center">
            {beatSaveNotice}
          </div>
        )}
      </div>

      {/* Contextual Local Live Face Cam & GNM ONNX/WebGPU Performance Capture */}
      {onToggleLiveFaceCam && (
        <div className="flex items-center gap-1.5" {...hoverBind('faceLiveCam')}>
          <button
            type="button"
            onClick={onToggleLiveFaceCam}
            title="Drive this character's face, eyes, lips, tongue & head live from your webcam locally (supports custom GNM .onnx WebGPU models)"
            className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              liveFaceCamOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
            }`}
          >
            <Video size={12} />
            <span>{liveFaceCamOpen ? 'Live Face Cam Active' : 'Live Face Cam'}</span>
          </button>
          {onClearLiveFaceCamLayer &&
            (sceneItem.animationLayers ?? []).some((l) => l.id === 'layer_live_face_cam') && (
              <button
                type="button"
                onClick={() => onClearLiveFaceCamLayer(sceneItem.id)}
                title="Clear recorded Live Face Cam performance layer"
                className={`p-1.5 rounded-xl ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK} text-rose-400 hover:text-rose-300`}
              >
                <Trash2 size={12} />
              </button>
            )}
        </div>
      )}

      {/* Live Face Rig Signal Readouts, Per-Part Exaggeration/Sensitivity/Resting Bias & Guided Calibration */}
      {liveFaceCaptureRef &&
        liveFaceTuning &&
        onChangeLiveFaceTuning &&
        onChangeLiveFaceCalibration && (
          <StoryLiveFaceRigPanel
            liveFaceCamOpen={liveFaceCamOpen}
            liveFaceCaptureRef={liveFaceCaptureRef}
            tuning={liveFaceTuning}
            calibration={liveFaceCalibration}
            onChangeTuning={onChangeLiveFaceTuning}
            onChangeCalibration={onChangeLiveFaceCalibration}
            onOpenLiveFaceCam={() => {
              if (onOpenLiveFaceCam) {
                onOpenLiveFaceCam();
              } else if (!liveFaceCamOpen) {
                onToggleLiveFaceCam?.();
              }
            }}
            onRecenterHeadPose={onRecenterLiveFaceHead}
          />
        )}

      {/* MODE A: Pure Face Part Selected from Mannequin (NO Expression Preset pollution!) */}
      {selectedFaceRegion && (activeRegionSpecs.length > 0 || isHeadRegion || isUpperTeeth || isLowerTeeth) ? (
        <div className="p-2.5 rounded-lg bg-[#E6F0E4]/80 dark:bg-[#0B1710] border border-[#365B43]/80 space-y-2.5">
          {isHeadRegion && (
            <div className="space-y-2.5">
              {HEAD_SLIDERS.map((s) => (
                <SliderNumericPair
                  key={s.key}
                  label={s.label}
                  value={effectiveHeadPose[s.key]}
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  unit={s.unit}
                  onChange={(v) => updateHeadField({ [s.key]: v })}
                />
              ))}

              {/* Head Puppet Preview & Record on dedicated Head Layer */}
              {headPuppet && onChangeHeadPuppet && (
                <div className="pt-2 border-t border-[#365B43]/60 space-y-2" {...hoverBind('headPuppetSection')}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] inline-flex items-center gap-1">
                      <MousePointer2 size={11} />
                      <span>Head Puppet Control</span>
                      {renderTipBtn('headPuppet', 'Head Puppet Control')}
                    </span>
                    <span className="text-[9px] text-slate-500 dark:text-[#9CB0A3]">
                      Separate Layer
                    </span>
                  </div>
                  {openTip === 'headPuppet' && (
                    <div className="p-1.5 rounded bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43]/60 text-[9.5px] leading-relaxed text-slate-700 dark:text-[#C4D6CA]">
                      Record natural head turns &amp; nods live with your mouse on a separate layer
                      without touching body walks or lip-sync. Click <strong>Record Puppet</strong>,
                      click the viewport to start, click again to stop, then tap{' '}
                      <strong>Smooth Take</strong> to polish jitter.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeHeadPuppet({
                          mode: headPuppet.mode === 'preview' ? 'off' : 'preview',
                        })
                      }
                      {...hoverBind('headPuppetPreview')}
                      className={`py-1.5 px-2 rounded-xl text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                        headPuppet.mode === 'preview' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                      }`}
                      title="Move cursor on screen to smoothly puppet the character's head"
                    >
                      <Eye size={11} />
                      <span>{headPuppet.mode === 'preview' ? 'Stop Preview' : 'Preview Puppet'}</span>
                    </button>
                    {onToggleRecordHeadPuppet && (
                      <button
                        type="button"
                        onClick={onToggleRecordHeadPuppet}
                        {...hoverBind('headPuppetRecord')}
                        className={`py-1.5 px-2 rounded-xl text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                          headPuppet.mode === 'record'
                            ? 'bg-[#EF4444] text-white border-[#B91C1C]'
                            : headPuppet.mode === 'armed'
                            ? 'bg-[#F59E0B] text-[#0B1710] border-[#B45309]'
                            : EMBOSSED_TAB_GREEN
                        }`}
                        title="Arm recording, position cursor in front of face, click viewport to start, click again to stop"
                      >
                        {headPuppet.mode === 'record' ? <Square size={10} /> : <Circle size={10} />}
                        <span>
                          {headPuppet.mode === 'record'
                            ? 'Recording...'
                            : headPuppet.mode === 'armed'
                            ? 'Armed (Click)'
                            : 'Record Puppet'}
                        </span>
                      </button>
                    )}
                  </div>

                  {(headPuppet.mode === 'armed' || headPuppet.mode === 'record') && (
                    <div
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                        headPuppet.mode === 'record'
                          ? 'bg-[#EF4444]/15 border-[#EF4444]/60 text-[#FCA5A5]'
                          : 'bg-[#F59E0B]/15 border-[#F59E0B]/60 text-[#FDE68A]'
                      }`}
                    >
                      {headPuppet.mode === 'armed'
                        ? 'Position cursor in front of face, then click anywhere on the 3D viewport to start recording.'
                        : 'Recording live head motion — click anywhere on the 3D viewport to stop cleanly.'}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5" {...hoverBind('headPuppetLocks')}>
                    <button
                      type="button"
                      onClick={() => onChangeHeadPuppet({ lockTilt: !headPuppet.lockTilt })}
                      className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                        headPuppet.lockTilt ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                      }`}
                    >
                      {headPuppet.lockTilt ? 'Tilt Locked ✓' : 'Lock Tilt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeHeadPuppet({ lockTurn: !headPuppet.lockTurn })}
                      className={`py-1 px-2 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                        headPuppet.lockTurn ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                      }`}
                    >
                      {headPuppet.lockTurn ? 'Turn Locked ✓' : 'Lock Turn'}
                    </button>
                  </div>

                  <SliderNumericPair
                    label="Smoothness"
                    value={headPuppet.smoothing}
                    min={0.04}
                    max={0.45}
                    step={0.01}
                    unit="s"
                    onChange={(smoothing) => onChangeHeadPuppet({ smoothing })}
                  />
                  <SliderNumericPair
                    label="Range / Sensitivity"
                    value={headPuppet.range}
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    unit="x"
                    onChange={(range) => onChangeHeadPuppet({ range })}
                  />

                  {(() => {
                    const puppetLayer = (sceneItem.animationLayers ?? []).find(
                      (l) => l.id === 'layer_head_puppet'
                    );
                    const keyCount = puppetLayer?.keyframes?.length ?? 0;
                    if (keyCount === 0) return null;
                    return (
                      <div className="space-y-1">
                        {keyCount >= 3 && (
                          <button
                            type="button"
                            onClick={handleSmoothHeadPuppetLayer}
                            {...hoverBind('headPuppetSmoothTake')}
                            className={`w-full py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                              smoothedHeadNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
                            }`}
                            title="Gently smooth jitter across your recorded Head Puppet take"
                          >
                            <Wand2 size={11} />
                            <span>
                              {smoothedHeadNotice
                                ? 'Smoothed Take!'
                                : `Smooth Take (${keyCount} keys)`}
                            </span>
                          </button>
                        )}
                        {onClearHeadPuppetLayer && (
                          <button
                            type="button"
                            onClick={() => onClearHeadPuppetLayer(sceneItem.id)}
                            className={`w-full py-1 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER} hover:text-[#F2545B]`}
                            title="Delete the recorded Head Puppet animation layer"
                          >
                            <Trash2 size={11} />
                            <span>Delete Head Puppet Recording</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
          {/* Teeth Type & Shape Controls for Upper / Lower Teeth */}
          {(isUpperTeeth || isLowerTeeth) && (
            <div className="space-y-2 pb-2 border-b border-[#365B43]/50">
              <label className="block space-y-1 text-[10px] font-bold">
                <span className="text-slate-600 dark:text-[#9CB0A3]">
                  {isUpperTeeth ? 'Upper Teeth Type' : 'Lower Teeth Type'}
                </span>
                <select
                  value={
                    isUpperTeeth
                      ? teethCfg.upperTeethStyle ?? 'rounded'
                      : teethCfg.lowerTeethStyle ?? 'rounded'
                  }
                  onChange={(e) => {
                    const style = e.target.value as ProceduralTeethStyle;
                    updateTeethConfig(
                      isUpperTeeth ? { upperTeethStyle: style } : { lowerTeethStyle: style }
                    );
                  }}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
                >
                  {PROCEDURAL_TEETH_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <SliderNumericPair
                label={isUpperTeeth ? 'Upper Root Width' : 'Lower Root Width'}
                value={
                  isUpperTeeth
                    ? teethCfg.buckTeethTopWidth ?? 0.9
                    : teethCfg.lowerBuckTeethTopWidth ?? teethCfg.buckTeethTopWidth ?? 0.9
                }
                min={0.3}
                max={2.0}
                step={0.02}
                onChange={(v) =>
                  updateTeethConfig(
                    isUpperTeeth ? { buckTeethTopWidth: v } : { lowerBuckTeethTopWidth: v }
                  )
                }
              />

              <SliderNumericPair
                label={isUpperTeeth ? 'Upper Tip Width' : 'Lower Tip Width'}
                value={
                  isUpperTeeth
                    ? teethCfg.buckTeethBottomWidth ?? 1.08
                    : teethCfg.lowerBuckTeethBottomWidth ?? teethCfg.buckTeethBottomWidth ?? 1.08
                }
                min={0.3}
                max={2.0}
                step={0.02}
                onChange={(v) =>
                  updateTeethConfig(
                    isUpperTeeth ? { buckTeethBottomWidth: v } : { lowerBuckTeethBottomWidth: v }
                  )
                }
              />

              <SliderNumericPair
                label={isUpperTeeth ? 'Upper Teeth Flatness' : 'Lower Teeth Flatness'}
                value={
                  isUpperTeeth
                    ? teethCfg.buckTeethFlatness ?? 0
                    : teethCfg.lowerBuckTeethFlatness ?? teethCfg.buckTeethFlatness ?? 0
                }
                min={0}
                max={1}
                step={0.02}
                onChange={(v) =>
                  updateTeethConfig(
                    isUpperTeeth ? { buckTeethFlatness: v } : { lowerBuckTeethFlatness: v }
                  )
                }
              />

              <div className="grid grid-cols-2 gap-2">
                <SliderNumericPair
                  label="Teeth Size"
                  value={
                    isUpperTeeth
                      ? teethCfg.buckTeethSize ?? 1.15
                      : teethCfg.lowerBuckTeethSize ?? teethCfg.buckTeethSize ?? 1.15
                  }
                  min={0.4}
                  max={2.0}
                  step={0.02}
                  onChange={(v) =>
                    updateTeethConfig(
                      isUpperTeeth ? { buckTeethSize: v } : { lowerBuckTeethSize: v }
                    )
                  }
                />
                <SliderNumericPair
                  label="Tooth Gap"
                  value={
                    isUpperTeeth
                      ? teethCfg.upperTeethGap ?? 1.0
                      : teethCfg.lowerTeethGap ?? 1.0
                  }
                  min={0}
                  max={2.5}
                  step={0.05}
                  onChange={(v) =>
                    updateTeethConfig(
                      isUpperTeeth ? { upperTeethGap: v } : { lowerTeethGap: v }
                    )
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <SliderNumericPair
                  label="Fang Size"
                  value={
                    isUpperTeeth
                      ? teethCfg.fangSize ?? 1.0
                      : teethCfg.lowerFangSize ?? teethCfg.fangSize ?? 1.0
                  }
                  min={0.5}
                  max={2.0}
                  step={0.02}
                  onChange={(v) =>
                    updateTeethConfig(
                      isUpperTeeth ? { fangSize: v } : { lowerFangSize: v }
                    )
                  }
                />
                <SliderNumericPair
                  label="Fang Sharpness"
                  value={
                    isUpperTeeth
                      ? teethCfg.fangSharpness ?? 0.7
                      : teethCfg.lowerFangSharpness ?? teethCfg.fangSharpness ?? 0.7
                  }
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) =>
                    updateTeethConfig(
                      isUpperTeeth ? { fangSharpness: v } : { lowerFangSharpness: v }
                    )
                  }
                />
              </div>
              {onChangePreviewTeethOpenCharId && (
                <button
                  type="button"
                  onClick={() =>
                    onChangePreviewTeethOpenCharId(isPreviewPartLips ? null : sceneItem.id)
                  }
                  {...hoverBind('facePreviewPartLips')}
                  className={`w-full py-1.5 px-2.5 rounded-lg text-[10px] font-black inline-flex items-center justify-between gap-2 ${EMBOSSED_TAB_BASE} ${
                    isPreviewPartLips ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye size={11} />
                    <span>Part Lips to Preview Teeth</span>
                  </span>
                  <span className="text-[9px] uppercase tracking-wider opacity-85">
                    {isPreviewPartLips ? 'Previewing' : 'Off'}
                  </span>
                </button>
              )}
            </div>
          )}

          {activeRegionSpecs.map((s) => {
            const rawVal = effectiveFace[s.key];
            const numVal = typeof rawVal === 'number' ? rawVal : 0;
            return (
              <div key={s.key}>
                <SliderNumericPair
                  label={s.label}
                  value={numVal}
                  min={s.min}
                  max={s.key === 'mouthOpen' && jawCalActive ? 1 : s.max}
                  step={s.step}
                  calibratedSafeTrack={s.key === 'mouthOpen' && jawCalActive}
                  defaultValue={
                    s.key === 'eyeOpen' || s.key === 'upperLidOpen' || s.key === 'lowerLidOpen'
                      ? 1
                      : 0
                  }
                  quickStops={s.key === 'mouthOpen' ? activeJawQuickStops : undefined}
                  onQuickStop={
                    s.key === 'mouthOpen'
                      ? (val) =>
                          updateFaceField(
                            (effectiveFace.mouthClose ?? 0) > 0.005
                              ? { mouthOpen: val, mouthClose: 0 }
                              : { mouthOpen: val }
                          )
                      : undefined
                  }
                  onChange={(nextVal) =>
                    updateFaceField({ [s.key]: nextVal } as Partial<FaceParams>)
                  }
                />
                {s.key === 'mouthOpen' && (
                  <StoryJawCalibrationBar
                    characterId={sceneItem.id}
                    characterName={sceneItem.name}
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
                              isPreviewPartLips ? null : sceneItem.id
                            )
                        : undefined
                    }
                  />
                )}
              </div>
            );
          })}

          {(selectedFaceRegion === 'upperLip' || selectedFaceRegion === 'lowerLip') && (
            <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#365B43]/40 text-[10px] font-bold cursor-pointer">
              <span className="text-slate-700 dark:text-[#DCE8DC]">
                Attach Mouth to Expression (vs Lip-Sync)
              </span>
              <input
                type="checkbox"
                checked={effectiveFace.attachMouth !== false}
                onChange={(e) => updateFaceField({ attachMouth: e.target.checked })}
                className="accent-[#F3C454]"
              />
            </label>
          )}

          {/* Yellow Pin Controllers button for regions that have facial pins */}
          <StoryFacePinControllers
            scope={getPinIdsForFaceRegion(selectedFaceRegion)}
            pinOffsets={effectiveFace.pinOffsets}
            onChangePinOffsets={(pinOffsets) => updateFaceField({ pinOffsets })}
          />
        </div>
      ) : isExpressionPresetMode || quickBeatEditing ? (
        /* MODE B: Expression / Quick Beat Overview — Base Preset + CONTROLS USED + Collapsible Unused Controls */
        <div className="space-y-2.5">
          <div className="flex items-end gap-1.5">
            <label className="flex-1 space-y-1 text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9CB0A3]">Expression Preset</span>
              <select
                value={activeExpressionId}
                onChange={(e) => {
                  onSelectFaceRegion?.(null);
                  onUpdateSceneItem(sceneItem.id, {
                    expressionId: e.target.value,
                    faceParams: undefined,
                  });
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
              >
                {STORY_EXPRESSION_PRESETS.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                onUpdateSceneItem(sceneItem.id, {
                  expressionId: 'neutral',
                  faceParams: undefined,
                });
                onExitExpressionPresetMode?.();
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              title="Turn Expression off (Neutral)"
            >
              Off
            </button>
          </div>

          {/* CONTROLS USED */}
          <div
            className="p-2 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#0B1710] border border-[#F3C454]/70 space-y-2"
            onPointerDownCapture={() => {
              const visibleFace = usedSliderSpecs.map((s) => s.key as string);
              const visibleHead = usedHeadSpecs.map((s) => s.key as string);
              if (visibleFace.length > 0) {
                setStickyFaceKeys((prev) => {
                  const missing = visibleFace.filter((k) => !prev.includes(k));
                  return missing.length > 0 ? [...prev, ...missing] : prev;
                });
              }
              if (visibleHead.length > 0) {
                setStickyHeadKeys((prev) => {
                  const missing = visibleHead.filter((k) => !prev.includes(k));
                  return missing.length > 0 ? [...prev, ...missing] : prev;
                });
              }
            }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-[#F3C454]">
                Controls Used ({usedSliderSpecs.length + usedHeadSpecs.length})
              </span>
              <span className="text-[9px] text-slate-500 dark:text-[#9CB0A3]">
                Non-default channels
              </span>
            </div>

            {usedSliderSpecs.length > 0 || usedHeadSpecs.length > 0 ? (
              <div className="space-y-2">
                {usedHeadSpecs.map((s) => (
                  <div
                    key={`head_${s.key}`}
                    className="p-1.5 rounded-md bg-[#F3C454]/10 border border-[#F3C454]/35"
                  >
                    <SliderNumericPair
                      label={s.label}
                      value={effectiveHeadPose[s.key]}
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      unit={s.unit}
                      onChange={(v) => updateHeadField({ [s.key]: v })}
                    />
                  </div>
                ))}
                {usedSliderSpecs.map((s) => {
                  const rawVal = effectiveFace[s.key];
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
                        max={s.key === 'mouthOpen' && jawCalActive ? 1 : s.max}
                        step={s.step}
                        calibratedSafeTrack={s.key === 'mouthOpen' && jawCalActive}
                        defaultValue={
                          s.key === 'eyeOpen' ||
                          s.key === 'upperLidOpen' ||
                          s.key === 'lowerLidOpen'
                            ? 1
                            : 0
                        }
                        quickStops={s.key === 'mouthOpen' ? activeJawQuickStops : undefined}
                        onQuickStop={
                          s.key === 'mouthOpen'
                            ? (val) =>
                                updateFaceField(
                                  (effectiveFace.mouthClose ?? 0) > 0.005
                                    ? { mouthOpen: val, mouthClose: 0 }
                                    : { mouthOpen: val }
                                )
                            : undefined
                        }
                        onChange={(nextVal) =>
                          updateFaceField({ [s.key]: nextVal } as Partial<FaceParams>)
                        }
                      />
                      {s.key === 'mouthOpen' && (
                        <StoryJawCalibrationBar
                          characterId={sceneItem.id}
                          characterName={sceneItem.name}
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
                                    isPreviewPartLips ? null : sceneItem.id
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
                All facial controls are at Neutral (0 / default). Expand any section below to tweak
                and promote controls here.
              </div>
            )}
          </div>

          {/* ALL FACIAL CONTROLS (Collapsible sections — freeze Controls Used above during drag so sliders never jump) */}
          <div
            className="space-y-1.5"
            onPointerDownCapture={() => {
              setFrozenUsedFaceKeys(
                (prev) =>
                  prev ?? {
                    face: usedSliderSpecs.map((s) => s.key as string),
                    head: usedHeadSpecs.map((s) => s.key as string),
                  }
              );
            }}
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
              All Facial Controls (Expand to Add)
            </div>

            {/* Head Position & Tilt Collapsible Section */}
            {(() => {
              const usedHeadCount = HEAD_SLIDERS.filter((s) => isHeadControlUsed(s.key)).length;
              const isHeadOpen = Boolean(openGroups.head);
              return (
                <div className="rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, head: !prev.head }))
                    }
                    className="w-full flex items-center justify-between px-2 py-1.5 bg-[#D1E2CE]/60 dark:bg-[#132219] text-left text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC]"
                  >
                    <span className="flex items-center gap-1.5">
                      {isHeadOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <span>Head Tilt, Turn &amp; Shift</span>
                    </span>
                    <span className="text-[9px] font-bold">
                      {usedHeadCount > 0 && (
                        <span className="text-[#D99B26] dark:text-[#F3C454] mr-1.5">
                          {usedHeadCount} used
                        </span>
                      )}
                      <span className="text-slate-500 dark:text-[#9CB0A3]">
                        {HEAD_SLIDERS.length} total
                      </span>
                    </span>
                  </button>
                  {isHeadOpen && (
                    <div className="p-2 space-y-2">
                      {HEAD_SLIDERS.map((s) => {
                        const active = isHeadControlUsed(s.key);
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
                              value={effectiveHeadPose[s.key]}
                              min={s.min}
                              max={s.max}
                              step={s.step}
                              unit={s.unit}
                              onChange={(v) => updateHeadField({ [s.key]: v })}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
            {FACE_GROUP_SPECS.map((grp) => {
              const groupSpecs = grp.keys
                .map((k) => ALL_SLIDERS_BY_KEY[k as string])
                .filter((s): s is FaceSliderSpec => Boolean(s));
              const usedCount = grp.keys.filter((k) => isControlUsed(k)).length;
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
                      {grp.id === 'teeth' && onChangePreviewTeethOpenCharId && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangePreviewTeethOpenCharId(isPreviewPartLips ? null : sceneItem.id)
                          }
                          {...hoverBind('facePreviewPartLips')}
                          className={`w-full py-1.5 px-2.5 rounded-lg text-[10px] font-black inline-flex items-center justify-between gap-2 ${EMBOSSED_TAB_BASE} ${
                            isPreviewPartLips ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Eye size={11} />
                            <span>Part Lips to Preview Teeth</span>
                          </span>
                          <span className="text-[9px] uppercase tracking-wider opacity-85">
                            {isPreviewPartLips ? 'Previewing' : 'Off'}
                          </span>
                        </button>
                      )}
                      {groupSpecs.map((s) => {
                        const rawVal = effectiveFace[s.key];
                        const numVal = typeof rawVal === 'number' ? rawVal : 0;
                        const active = isControlUsed(s.key);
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
                              max={s.key === 'mouthOpen' && jawCalActive ? 1 : s.max}
                              step={s.step}
                              calibratedSafeTrack={s.key === 'mouthOpen' && jawCalActive}
                              defaultValue={
                                s.key === 'eyeOpen' ||
                                s.key === 'upperLidOpen' ||
                                s.key === 'lowerLidOpen'
                                  ? 1
                                  : 0
                              }
                              quickStops={s.key === 'mouthOpen' ? activeJawQuickStops : undefined}
                              onQuickStop={
                                s.key === 'mouthOpen'
                                  ? (val) =>
                                      updateFaceField(
                                        (effectiveFace.mouthClose ?? 0) > 0.005
                                          ? { mouthOpen: val, mouthClose: 0 }
                                          : { mouthOpen: val }
                                      )
                                  : undefined
                              }
                              onChange={(nextVal) =>
                                updateFaceField({ [s.key]: nextVal } as Partial<FaceParams>)
                              }
                            />
                            {s.key === 'mouthOpen' &&
                              !usedSliderSpecs.some((u) => u.key === 'mouthOpen') && (
                                <StoryJawCalibrationBar
                                  characterId={sceneItem.id}
                                  characterName={sceneItem.name}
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
                                            isPreviewPartLips ? null : sceneItem.id
                                          )
                                      : undefined
                                  }
                                />
                              )}
                          </div>
                        );
                      })}

                      {grp.id === 'mouth' && (
                        <label className="flex items-center justify-between gap-2 pt-1 border-t border-[#365B43]/40 text-[10px] font-bold cursor-pointer">
                          <span className="text-slate-700 dark:text-[#DCE8DC]">
                            Attach Mouth to Expression (vs Lip-Sync)
                          </span>
                          <input
                            type="checkbox"
                            checked={effectiveFace.attachMouth !== false}
                            onChange={(e) => updateFaceField({ attachMouth: e.target.checked })}
                            className="accent-[#F3C454]"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Yellow Pin Controllers button for all facial parts with pins */}
          <StoryFacePinControllers
            scope="all"
            pinOffsets={effectiveFace.pinOffsets}
            onChangePinOffsets={(pinOffsets) => updateFaceField({ pinOffsets })}
          />
        </div>
      ) : (
        /* MODE C: Expression is OFF and no mannequin part selected yet */
        <div className="p-3 rounded-lg bg-[#E6F0E4]/75 dark:bg-[#0B1710] border border-[#365B43]/80 text-xs text-slate-600 dark:text-[#9CB0A3] leading-relaxed">
          Expression is <strong className="text-slate-900 dark:text-white">Off</strong>. Touch any
          part on the <strong className="text-slate-900 dark:text-[#F3C454]">Face Mannequin</strong> on
          the left to sculpt from scratch, or click an <strong className="text-slate-900 dark:text-white">Expression Preset</strong>.
        </div>
      )}
    </div>
  );
};

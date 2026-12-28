import type {
  CustomClipSlot,
  StorySceneItem,
  StoryWalkGaitSettings,
} from '../../types/maker';
import type { StoryContactAnchorId } from '../../types/story';
import type {
  ActionHandPoses,
  ActionPoseSculptDelta,
  ActionPropShapeKind,
  StoryActionDesignerParams,
} from './storyActionDesigner';
import type {
  GestureBodyZones,
  GesturePoseSculptDelta,
  StoryGestureDesignerParams,
  StoryGesturePresetDef,
} from './storyGestureDesigner';
import type { GestureRigPinSnapshot } from '../../three/story/storyGesturePinSolver';
import type { CharacterPinMetrics } from './storyPinPathPlanner';

export type StoryDesignerCameraAngle = 'front' | 'side' | 'threeQuarter';

export interface StoryWalkDesignerPreviewConfig {
  kind: 'walk';
  active: boolean;
  characterId: string;
  presetId: string;
  customPresetId?: string | null;
  label: string;
  slot: CustomClipSlot;
  speed: number;
  slowMo: number;
  mirror: boolean;
  walkGait: StoryWalkGaitSettings | null;
  isLocomotion: boolean;
  treadmillInPlace: boolean;
  loop: boolean;
  timeNorm: number;
  playing: boolean;
  soloStage: boolean;
  onTimeChange?: (u: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

export interface StoryActionDesignerPreviewConfig {
  kind: 'action';
  active: boolean;
  characterId: string;
  label: string;
  action: StoryActionDesignerParams;
  metrics: CharacterPinMetrics;
  propShape: ActionPropShapeKind;
  propHeight: number;
  propDepth: number;
  propWidth: number;
  targetPropId?: string | null;
  mirror?: boolean;
  timeNorm: number;
  playing: boolean;
  loop: boolean;
  speed: number;
  slowMo: number;
  soloStage: boolean;
  draftSculptDelta?: ActionPoseSculptDelta | null;
  draftHandPoses?: ActionHandPoses | null;
  /** When set while in the Action Designer Hands tab, smoothly frames the active hand(s) up close */
  focusHandSide?: 'left' | 'right' | 'both' | null;
  onTimeChange?: (u: number, phase: string) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

export interface StoryGestureDesignerPreviewConfig {
  kind: 'gesture';
  active: boolean;
  characterId: string;
  label: string;
  gesture: StoryGestureDesignerParams;
  customPresets?: StoryGesturePresetDef[];
  mirror?: boolean;
  bodyZones?: GestureBodyZones;
  previewBaseMode?: 'stand' | 'walk';
  timeNorm: number;
  playing: boolean;
  loop: boolean;
  speed: number;
  slowMo: number;
  soloStage: boolean;
  draftSculptDelta?: GesturePoseSculptDelta | null;
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  showPinOverlay?: boolean;
  onTogglePinOverlay?: () => void;
  onPinSnapshotReady?: (snapshot: GestureRigPinSnapshot | null) => void;
  onTimeChange?: (u: number, phase: string) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

export type StoryDesignerPreviewConfig =
  | StoryWalkDesignerPreviewConfig
  | StoryActionDesignerPreviewConfig
  | StoryGestureDesignerPreviewConfig;

export function getDesignerPreviewTargetCharacter(
  items: readonly StorySceneItem[],
  preferredCharId?: string | null
): StorySceneItem | null {
  const chars = items.filter((i) => i.kind === 'character');
  if (chars.length === 0) return null;
  if (preferredCharId) {
    const found = chars.find((c) => c.id === preferredCharId);
    if (found) return found;
  }
  return chars[0] ?? null;
}

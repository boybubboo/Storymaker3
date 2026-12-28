import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Music,
  Pause,
  Play,
  Plus,
  RotateCw,
  Volume2,
} from 'lucide-react';
import {
  createMakerRenderer,
  detectSoftwareGl,
  disposeObject3D,
  initMakerRenderer,
  setupSceneEnvironment,
} from '../../three/islandScene';
import {
  getCachedAssetSync,
  instantiateCustomModel,
  loadCustomAssetToCache,
} from '../../three/rendering/gltfAssetManager';
import {
  getRendererMaxTextureArrayLayers,
  isWebGPUFallbackAdapter,
  sanitizeObjectMorphTargets,
} from '../../three/rendering/webglUtils';
import {
  instantiateStudioActor,
  type StudioActorRuntime,
} from '../../three/animation/universalMotionAdapter';
import { buildEntityMesh } from '../../three/proceduralModels';
import { FxEmitterRuntime } from '../../three/rendering/fxEmitterRuntime';
import { AudioEngine } from '../../utils/audio/audio';
import type {
  CustomAssetMeta,
  CustomClipSlot,
  CustomMotionPreset,
  GameLevel,
  GameProject,
  MotionActorTarget,
  MotionImportCalibration,
  StoryWalkGaitSettings,
} from '../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import {
  makeStoryPreviewLevelEntity,
  type StoryAssetPreviewTarget,
} from './storyHelpers';
import { isLocomotionSlot } from './storyWalkGait';
import {
  evaluateActionDesignerFrame,
  type ActionHandPoses,
  type ActionPoseSculptDelta,
  type ActionPropShapeKind,
  type StoryActionDesignerParams,
} from './storyActionDesigner';
import type { StoryContactAnchorId } from '../../types/story';
import { sampleMotionPresetToPose } from '../../three/animation/proceduralRigAnimator';
import {
  composeGestureFrameOverWalkBase,
  evaluateGestureDesignerFrame,
  evaluateGestureEnvelope,
  getGesturePresetById,
  resolveGestureBodyZones,
  resolveGestureCurveFeel,
  resolveGestureTrimRange,
  type GestureBodyZones,
  type GesturePoseSculptDelta,
  type StoryGestureDesignerParams,
  type StoryGesturePresetDef,
} from './storyGestureDesigner';
import {
  GESTURE_PIN_ARC_SAMPLES,
  buildAnchorOffsetsSignature,
  captureGestureRigPinSnapshot,
  computeGesturePinOverlayData,
  type GestureRigPinSnapshot,
} from '../../three/story/storyGesturePinSolver';
import type { CharacterPinMetrics } from './storyPinPathPlanner';

export interface StoryActionPreviewConfig {
  action: StoryActionDesignerParams;
  metrics: CharacterPinMetrics;
  propShape: ActionPropShapeKind;
  propHeight: number;
  propDepth: number;
  propWidth: number;
  mirror?: boolean;
  /** Controlled mini-timeline progress (0..1) */
  timeNorm: number;
  /** Controlled playback state (starts false by default — no auto-play) */
  isPlaying: boolean;
  /** Whether playback loops (false by default — plays once to 100%) */
  loop: boolean;
  /** Playback speed multiplier (0.25..2.5) */
  speed: number;
  /** Optional live unsaved pose sculpt delta previewed at the current scrubbed frame */
  draftSculptDelta?: ActionPoseSculptDelta | null;
  /** Optional live unsaved hand poses previewed at the current scrubbed frame */
  draftHandPoses?: ActionHandPoses | null;
  onTimeChange?: (u: number, phase: string) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

export interface StoryCustomAnimPreviewConfig {
  preset: CustomMotionPreset;
  calibration: MotionImportCalibration;
  timeNorm: number;
  isPlaying: boolean;
  loop: boolean;
  onTimeChange?: (u: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
  onMeasuredMinY?: (minY: number) => void;
}

export interface StoryGesturePreviewConfig {
  gesture: StoryGestureDesignerParams;
  customPresets?: StoryGesturePresetDef[];
  mirror?: boolean;
  bodyZones?: GestureBodyZones;
  previewBaseMode?: 'stand' | 'walk';
  timeNorm: number;
  isPlaying: boolean;
  loop: boolean;
  speed: number;
  draftSculptDelta?: GesturePoseSculptDelta | null;
  characterKey?: string;
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  showPinOverlay?: boolean;
  onTogglePinOverlay?: () => void;
  onPinSnapshotReady?: (snapshot: GestureRigPinSnapshot | null) => void;
  onTimeChange?: (u: number, phase: string) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

type ViewerCameraAngle = 'front' | 'side' | 'threeQuarter';

interface StoryAssetSquareViewerProps {
  asset: StoryAssetPreviewTarget | null;
  project: GameProject | null;
  currentLevel: GameLevel | null;
  customAssets: CustomAssetMeta[];
  onAddAssetToScene: (asset: StoryAssetPreviewTarget) => void;
  forcedSlot?: CustomClipSlot;
  forcedSpeed?: number;
  forcedMirror?: boolean;
  forcedWalkGait?: StoryWalkGaitSettings | null;
  hideInlineControls?: boolean;
  hideHeader?: boolean;
  viewportClassName?: string;
  showCameraAngleButtons?: boolean;
  showSlowMoControls?: boolean;
  defaultCameraAngle?: ViewerCameraAngle;
  actionPreview?: StoryActionPreviewConfig | null;
  customAnimPreview?: StoryCustomAnimPreviewConfig | null;
  gesturePreview?: StoryGesturePreviewConfig | null;
  bottomOverlay?: React.ReactNode;
}

const SLOW_MO_PRESETS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: '1x' },
  { value: 0.5, label: '.5x' },
  { value: 0.25, label: '.25x' },
  { value: 0.1, label: '.1x' },
];

const PREVIEW_SLOTS: { slot: CustomClipSlot; label: string }[] = [
  { slot: 'idle', label: 'Idle' },
  { slot: 'walk', label: 'Walk' },
  { slot: 'run', label: 'Run' },
  { slot: 'jump', label: 'Jump' },
  { slot: 'wave', label: 'Wave' },
  { slot: 'talk', label: 'Talk' },
  { slot: 'attack', label: 'Action' },
  { slot: 'dance', label: 'Dance' },
];

export const StoryAssetSquareViewer: React.FC<StoryAssetSquareViewerProps> = ({
  asset,
  project,
  currentLevel,
  customAssets,
  onAddAssetToScene,
  forcedSlot,
  forcedSpeed,
  forcedMirror = false,
  forcedWalkGait = null,
  hideInlineControls = false,
  hideHeader = false,
  viewportClassName = 'aspect-square',
  showCameraAngleButtons = false,
  showSlowMoControls = false,
  defaultCameraAngle = 'threeQuarter',
  actionPreview = null,
  customAnimPreview = null,
  gesturePreview = null,
  bottomOverlay = null,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [spin, setSpin] = useState(false);
  const [cameraAngle, setCameraAngle] = useState<ViewerCameraAngle>(defaultCameraAngle);
  const [slot, setSlot] = useState<CustomClipSlot>(forcedSlot ?? 'idle');
  const [speed, setSpeed] = useState(forcedSpeed ?? 1);
  const [slowMo, setSlowMo] = useState<number>(1);
  const [scrub, setScrub] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.85);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const applyCameraAngleRef = useRef<((angle: ViewerCameraAngle) => void) | null>(null);

  const effectiveSlot = forcedSlot ?? slot;
  const effectiveSpeed = forcedSpeed ?? speed;

  const stageStateRef = useRef<{
    playing: boolean;
    spin: boolean;
    slot: CustomClipSlot;
    speed: number;
    slowMo: number;
    mirror: boolean;
    walkGait: StoryWalkGaitSettings | null;
    actionPreview: StoryActionPreviewConfig | null;
    customAnimPreview: StoryCustomAnimPreviewConfig | null;
    gesturePreview: StoryGesturePreviewConfig | null;
    linkedCustomAsset: CustomAssetMeta | null;
    scrub: number;
    manualScrub: boolean;
    runtime: StudioActorRuntime | null;
    objectRoot: THREE.Object3D | null;
    fxRuntimes: FxEmitterRuntime[];
  }>({
    playing: true,
    spin: false,
    slot: effectiveSlot,
    speed: effectiveSpeed,
    slowMo: 1,
    mirror: forcedMirror,
    walkGait: forcedWalkGait,
    actionPreview,
    customAnimPreview,
    gesturePreview,
    linkedCustomAsset: null,
    scrub: 0,
    manualScrub: false,
    runtime: null,
    objectRoot: null,
    fxRuntimes: [],
  });

  const resolvedLinkedAssetId =
    asset?.kind === 'character'
      ? asset.actorTarget.kind === 'customAsset'
        ? asset.actorTarget.assetId
        : asset.actorTarget.kind === 'builtInHero'
        ? project?.heroCustomAssetId
        : undefined
      : asset?.kind === 'object'
      ? asset.customAssetId
      : undefined;
  const resolvedLinkedCustomAsset = resolvedLinkedAssetId
    ? customAssets.find((a) => a.id === resolvedLinkedAssetId) ?? null
    : null;

  stageStateRef.current.playing = playing;
  stageStateRef.current.spin = spin;
  stageStateRef.current.slot = effectiveSlot;
  stageStateRef.current.speed = effectiveSpeed;
  stageStateRef.current.slowMo = slowMo;
  stageStateRef.current.mirror = forcedMirror;
  stageStateRef.current.walkGait = forcedWalkGait;
  stageStateRef.current.actionPreview = actionPreview;
  stageStateRef.current.customAnimPreview = customAnimPreview;
  stageStateRef.current.gesturePreview = gesturePreview;
  stageStateRef.current.linkedCustomAsset = resolvedLinkedCustomAsset;

  // Stop any previewed audio clip on asset change / unmount
  useEffect(() => {
    setAudioPlaying(false);
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {
        // ignore
      }
      audioSourceRef.current = null;
    }
    return () => {
      if (audioSourceRef.current) {
        try {
          audioSourceRef.current.stop();
        } catch {
          // ignore
        }
        audioSourceRef.current = null;
      }
    };
  }, [asset?.id]);

  // Persistent WebGPU -> WebGL2 fallback 3D square preview viewport
  useEffect(() => {
    if (asset?.kind === 'audio' || asset?.kind === 'backdrop') return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: WebGPURenderer = createMakerRenderer(isSoftwareGl);
    renderer.setSize(container.clientWidth || 260, container.clientHeight || 260);
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E110F');
    let envTex: THREE.Texture | null = null;

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 260) / Math.max(1, container.clientHeight || 260),
      0.08,
      60
    );
    camera.position.set(1.85, 1.45, 2.75);

    const hemi = new THREE.HemisphereLight('#ECEFEA', '#161A17', 1.0);
    const key = new THREE.DirectionalLight('#FFF7E8', 1.85);
    key.position.set(3.2, 5.2, 3.8);
    const rim = new THREE.DirectionalLight('#DEC37E', 0.72);
    rim.position.set(-3.5, 3.0, -3.2);
    scene.add(hemi, key, rim);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.7, 0.06, 40),
      new THREE.MeshStandardMaterial({ color: '#141916', roughness: 0.88, metalness: 0.06 })
    );
    floor.position.y = -0.03;
    scene.add(floor);

    const grid = new THREE.GridHelper(5.2, 16, '#DEC37E', '#2C352F');
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.22;
    grid.position.y = 0.004;
    scene.add(grid);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    const actionPropGroup = new THREE.Group();
    actionPropGroup.visible = false;
    scene.add(actionPropGroup);

    const propMat = new THREE.MeshStandardMaterial({
      color: '#3B6249',
      roughness: 0.72,
      metalness: 0.08,
    });
    const propEdgeMat = new THREE.MeshStandardMaterial({
      color: '#5D8C6D',
      roughness: 0.55,
      metalness: 0.12,
    });
    const pinMat = new THREE.MeshStandardMaterial({
      color: '#F3C454',
      emissive: '#D99B26',
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.2,
    });
    const footLockMat = new THREE.MeshStandardMaterial({
      color: '#4ADE80',
      emissive: '#16A34A',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.15,
    });
    const handLockMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.15,
    });

    // Pre-allocated 3D contact pin rings (zero GC in render loop)
    const limbPinGroup = new THREE.Group();
    scene.add(limbPinGroup);
    const makeLimbPinMarker = (mat: THREE.Material) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.014, 8, 24), mat);
      ring.rotation.x = Math.PI * 0.5;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), mat);
      g.add(ring, orb);
      g.visible = false;
      limbPinGroup.add(g);
      return g;
    };
    const limbPinMarkers = {
      leftFoot: makeLimbPinMarker(footLockMat),
      rightFoot: makeLimbPinMarker(footLockMat),
      leftHand: makeLimbPinMarker(handLockMat),
      rightHand: makeLimbPinMarker(handLockMat),
    };

    // Subtle flat floor rings showing automatic ground-locked feet while scrubbing
    const autoFootStanceMat = new THREE.MeshBasicMaterial({
      color: '#86EFAC',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const autoFootTakeoffMat = new THREE.MeshBasicMaterial({
      color: '#F3C454',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const makeAutoFootRing = () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.068, 0.098, 28), autoFootStanceMat);
      m.rotation.x = -Math.PI * 0.5;
      m.visible = false;
      limbPinGroup.add(m);
      return m;
    };
    const autoFootRings = {
      leftFoot: makeAutoFootRing(),
      rightFoot: makeAutoFootRing(),
    };

    // Pre-allocated Gesture Designer 3D Pin Contact & Muzzle-Clearance Arc Overlay (zero GC)
    const gesturePinOverlayGroup = new THREE.Group();
    gesturePinOverlayGroup.visible = false;
    scene.add(gesturePinOverlayGroup);

    const gesturePinDotMat = new THREE.MeshBasicMaterial({
      color: '#4ADE80',
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
    });
    const gestureContactRingMat = new THREE.MeshBasicMaterial({
      color: '#34D399',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const gestureNormLineMat = new THREE.LineBasicMaterial({
      color: '#6EE7B7',
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const gestureArcStdMat = new THREE.LineBasicMaterial({
      color: '#34D399',
      transparent: true,
      opacity: 0.78,
      depthTest: false,
      depthWrite: false,
    });
    const gestureArcMuzzleMat = new THREE.LineBasicMaterial({
      color: '#F3C454',
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    });
    const gestureTravelBeadMat = new THREE.MeshBasicMaterial({
      color: '#F3C454',
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
    });
    const gestureContextPinMat = new THREE.MeshBasicMaterial({
      color: '#86EFAC',
      transparent: true,
      opacity: 0.42,
      depthTest: false,
      depthWrite: false,
    });

    const makeGestureSideOverlay = () => {
      const root = new THREE.Group();
      root.visible = false;

      const pinDot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), gesturePinDotMat);
      pinDot.renderOrder = 25;

      const contactRing = new THREE.Mesh(
        new THREE.RingGeometry(0.026, 0.042, 28),
        gestureContactRingMat
      );
      contactRing.renderOrder = 25;

      const normArr = new Float32Array(6);
      const normGeo = new THREE.BufferGeometry();
      const normAttr = new THREE.BufferAttribute(normArr, 3);
      normGeo.setAttribute('position', normAttr);
      const normLine = new THREE.Line(normGeo, gestureNormLineMat);
      normLine.frustumCulled = false;
      normLine.renderOrder = 24;

      const arcArr = new Float32Array(GESTURE_PIN_ARC_SAMPLES * 3);
      const arcGeo = new THREE.BufferGeometry();
      const arcAttr = new THREE.BufferAttribute(arcArr, 3);
      arcGeo.setAttribute('position', arcAttr);
      const arcLine = new THREE.Line(arcGeo, gestureArcStdMat);
      arcLine.frustumCulled = false;
      arcLine.renderOrder = 24;

      const travelBead = new THREE.Mesh(
        new THREE.SphereGeometry(0.016, 10, 10),
        gestureTravelBeadMat
      );
      travelBead.renderOrder = 26;

      root.add(pinDot, contactRing, normLine, arcLine, travelBead);
      gesturePinOverlayGroup.add(root);

      return { root, pinDot, contactRing, normArr, normAttr, arcArr, arcAttr, arcLine, travelBead };
    };

    const gesturePinSides = {
      left: makeGestureSideOverlay(),
      right: makeGestureSideOverlay(),
    };

    const CONTEXT_FACE_PIN_IDS: readonly StoryContactAnchorId[] = [
      'crown',
      'leftEar',
      'rightEar',
      'leftEye',
      'rightEye',
      'nose',
      'leftCheek',
      'rightCheek',
      'mouth',
      'chin',
    ];
    const contextPinDotGeo = new THREE.SphereGeometry(0.009, 8, 8);
    const contextPinDots = CONTEXT_FACE_PIN_IDS.map(() => {
      const m = new THREE.Mesh(contextPinDotGeo, gestureContextPinMat);
      m.visible = false;
      m.renderOrder = 22;
      gesturePinOverlayGroup.add(m);
      return m;
    });

    // Reusable scratch vectors/quaternions for gesture pin overlay updates
    const _ovZAxis = new THREE.Vector3(0, 0, 1);
    const _ovPinPos = new THREE.Vector3();
    const _ovContactPos = new THREE.Vector3();
    const _ovNorm = new THREE.Vector3();
    const _ovBeadPos = new THREE.Vector3();
    const _ovCtxPos = new THREE.Vector3();
    const _ovPivot = new THREE.Vector3();
    const _ovQHead = new THREE.Quaternion();
    const _ovQChest = new THREE.Quaternion();
    const _ovQSpine = new THREE.Quaternion();
    const _ovEuler = new THREE.Euler(0, 0, 0, 'XYZ');

    let carryablePropMesh: THREE.Mesh | null = null;
    const carryRestPos = new THREE.Vector3();

    let lastPropSig = '';
    const syncActionPropProxy = (cfg: StoryActionPreviewConfig | null) => {
      if (!cfg || cfg.propShape === 'none' || cfg.propHeight <= 0.02) {
        actionPropGroup.visible = false;
        carryablePropMesh = null;
        return;
      }
      actionPropGroup.visible = true;
      const w = Math.max(0.18, Math.min(2.2, cfg.propWidth || 0.9));
      const h = Math.max(0.06, Math.min(2.4, cfg.propHeight));
      const d = Math.max(0.12, Math.min(1.6, cfg.propDepth || 0.45));
      const actionId = cfg.action.actionId;
      const sig = `${cfg.propShape}|${actionId}|${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
      if (sig === lastPropSig) return;
      lastPropSig = sig;
      carryablePropMesh = null;

      // Clear previous proxy geometries (materials are shared)
      while (actionPropGroup.children.length > 0) {
        const ch = actionPropGroup.children[0];
        actionPropGroup.remove(ch);
        if ((ch as THREE.Mesh).geometry) {
          (ch as THREE.Mesh).geometry.dispose();
        }
      }

      const addBox = (
        bw: number,
        bh: number,
        bd: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material = propMat
      ) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
        mesh.position.set(x, y, z);
        actionPropGroup.add(mesh);
      };

      let pinX = 0;
      let pinY = h;
      let pinZ = 0;

      if (cfg.propShape === 'seat') {
        const seatZ = -0.22;
        const topThick = Math.min(0.09, h * 0.24);
        addBox(w, topThick, d, 0, h - topThick * 0.5, seatZ, propEdgeMat);
        const legH = Math.max(0.04, h - topThick);
        const legW = 0.06;
        const ox = Math.max(0.08, w * 0.42);
        const oz = Math.max(0.08, d * 0.4);
        addBox(legW, legH, legW, -ox, legH * 0.5, seatZ - oz);
        addBox(legW, legH, legW, ox, legH * 0.5, seatZ - oz);
        addBox(legW, legH, legW, -ox, legH * 0.5, seatZ + oz);
        addBox(legW, legH, legW, ox, legH * 0.5, seatZ + oz);
        // Backrest for chair readability
        const backH = Math.min(0.55, h * 1.1);
        addBox(w, backH, 0.05, 0, h + backH * 0.5, seatZ - d * 0.46, propMat);
        pinY = h + 0.02;
        pinZ = seatZ + d * 0.12;
      } else if (cfg.propShape === 'obstacleLow') {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(h * 0.5, h * 0.5, w, 16),
          propMat
        );
        cyl.rotation.z = Math.PI * 0.5;
        cyl.scale.set(1, 1, d / Math.max(0.06, h));
        cyl.position.set(0, h * 0.5, 0);
        actionPropGroup.add(cyl);
        pinY = h + 0.025;
        pinZ = 0;
      } else if (cfg.propShape === 'doorHandle') {
        const doorZ = 0.28;
        const doorH = Math.max(1.75, h + 0.65);
        addBox(w, doorH, Math.min(0.12, d), 0, doorH * 0.5, doorZ, propMat);
        // Handle bar at target contact height
        addBox(0.16, 0.05, 0.12, w * 0.25, h, doorZ - 0.08, propEdgeMat);
        pinX = w * 0.25;
        pinY = h;
        pinZ = doorZ - 0.12;
      } else if (cfg.propShape === 'pickupBox') {
        const boxZ = 0.22;
        const crateSize = 0.24;
        if (h > 0.3) {
          // Pedestal / table up to propHeight - crateSize*0.5
          const pedH = Math.max(0.08, h - crateSize * 0.5);
          addBox(Math.max(0.55, w), pedH, Math.max(0.42, d), 0, pedH * 0.5, boxZ, propMat);
          const crate = new THREE.Mesh(
            new THREE.BoxGeometry(crateSize, crateSize, crateSize),
            propEdgeMat
          );
          crate.position.set(0, pedH + crateSize * 0.5, boxZ - 0.04);
          actionPropGroup.add(crate);
          carryablePropMesh = crate;
          carryRestPos.copy(crate.position);
          pinY = pedH + crateSize * 0.6;
          pinZ = boxZ - 0.04;
        } else {
          const itemH = Math.max(0.14, h);
          const crate = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, itemH, 0.24),
            propEdgeMat
          );
          crate.position.set(0, itemH * 0.5, boxZ);
          actionPropGroup.add(crate);
          carryablePropMesh = crate;
          carryRestPos.copy(crate.position);
          pinY = itemH + 0.02;
          pinZ = boxZ;
        }
      } else if (cfg.propShape === 'pushCrate') {
        const crateZ = 0.34;
        addBox(w, h, d, 0, h * 0.5, crateZ, propMat);
        addBox(w * 0.92, 0.06, d * 0.92, 0, h - 0.03, crateZ, propEdgeMat);
        pinY = Math.min(h * 0.78, 1.05);
        pinZ = crateZ - d * 0.5;
      } else {
        // barrier / wall / ledge
        const zCenter = actionId === 'dropDown' ? -d * 0.35 : actionId === 'leanAgainst' ? -0.34 : 0;
        addBox(w, h, d, 0, h * 0.5, zCenter, propMat);
        addBox(w + 0.03, 0.04, d + 0.03, 0, h - 0.02, zCenter, propEdgeMat);
        pinY = h + 0.025;
        pinZ = zCenter;
      }

      // Glowing gold contact/apex pin marker + vertical height guide hairline
      const pinOrb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 14), pinMat);
      pinOrb.position.set(pinX, pinY, pinZ);
      actionPropGroup.add(pinOrb);

      const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 24), pinMat);
      pinRing.rotation.x = Math.PI * 0.5;
      pinRing.position.set(pinX, pinY, pinZ);
      actionPropGroup.add(pinRing);

      if (pinY > 0.05) {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.008, pinY, 8),
          pinMat
        );
        stem.position.set(pinX, pinY * 0.5, pinZ);
        actionPropGroup.add(stem);
      }
    };

    let controls: OrbitControls | null = null;
    const bindControls = (domEl: HTMLElement) => {
      controls?.dispose();
      controls = new OrbitControls(camera, domEl);
      controls.target.set(0, 0.85, 0);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 0.9;
      controls.maxDistance = 12;
      controls.update();
    };
    bindControls(renderer.domElement);

    applyCameraAngleRef.current = (angle: ViewerCameraAngle) => {
      if (!controls) return;
      const target = controls.target;
      const currentDist = Math.max(1.85, camera.position.distanceTo(target));
      if (angle === 'front') {
        camera.position.set(target.x, target.y + currentDist * 0.14, target.z + currentDist);
      } else if (angle === 'side') {
        camera.position.set(target.x + currentDist, target.y + currentDist * 0.14, target.z + 0.06);
      } else {
        camera.position.set(
          target.x + currentDist * 0.58,
          target.y + currentDist * 0.24,
          target.z + currentDist * 0.82
        );
      }
      controls.update();
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.round(entry.contentRect.width));
        const h = Math.max(100, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let active = true;
    let rendererReady = false;
    let frameId = 0;
    let lastTime = performance.now();
    let lastSlotApplied: CustomClipSlot = stageStateRef.current.slot;
    let lastScrubEmit = 0;
    let lastActionPhaseEmit = 0;
    let actionU = stageStateRef.current.actionPreview?.timeNorm ?? 0;
    let lastExternalActionU = actionU;
    let wasInActionPreview = false;
    let customAnimU = stageStateRef.current.customAnimPreview?.timeNorm ?? 0;
    let lastExternalCustomAnimU = customAnimU;
    let lastCustomAnimPresetId = stageStateRef.current.customAnimPreview?.preset.id ?? '';
    let lastCustomAnimEmit = 0;
    let lastFootMeasureAt = 0;
    let wasInCustomAnimPreview = false;
    let gestureU = stageStateRef.current.gesturePreview?.timeNorm ?? 0;
    let lastExternalGestureU = gestureU;
    let lastGestureEmit = 0;
    let wasInGesturePreview = false;
    let lastPreviewErrMsg = '';
    const measureBox = new THREE.Box3();
    let phase = 0;

    const afterDraw = (cb: () => void) => {
      frameId = window.setTimeout(cb, 28);
    };

    const disposePreviewFx = () => {
      for (const fx of stageStateRef.current.fxRuntimes) {
        modelGroup.remove(fx.group);
        fx.dispose();
      }
      stageStateRef.current.fxRuntimes = [];
    };

    const loadCurrentAsset = async () => {
      disposePreviewFx();
      disposeObject3D(modelGroup);
      modelGroup.clear();
      stageStateRef.current.runtime = null;
      stageStateRef.current.objectRoot = null;

      const targetAsset = asset ?? {
        kind: 'character' as const,
        id: 'default_char',
        name: 'Standard Humanoid',
        subtitle: 'Default studio actor',
        actorTarget: {
          kind: 'standardHumanoid',
          category: 'hero',
          label: 'Standard Humanoid',
        } as MotionActorTarget,
      };

      if (targetAsset.kind === 'character') {
        if (targetAsset.actorTarget.kind === 'customAsset') {
          const assetId = targetAsset.actorTarget.assetId;
          const meta = customAssets.find((a) => a.id === assetId);
          if (meta && !getCachedAssetSync(meta.id)) {
            await loadCustomAssetToCache(meta.id, meta.category).catch(() => null);
          }
        }
        if (!active) return;
        const runtime = instantiateStudioActor(
          {
            id: targetAsset.id,
            label: targetAsset.name,
            subtitle: targetAsset.subtitle,
            category: targetAsset.actorTarget.category,
            archetype: 'humanoid',
            target: targetAsset.actorTarget,
          },
          project,
          currentLevel,
          customAssets
        );
        if (runtime) {
          runtime.instance.setAction(stageStateRef.current.slot, 0);
          modelGroup.add(runtime.instance.group);
          stageStateRef.current.runtime = runtime;
          lastSlotApplied = stageStateRef.current.slot;
          const centerY = THREE.MathUtils.clamp(runtime.boundsCenter.y, 0.45, 1.45);
          const dist = Math.max(2.25, runtime.radius * 2.85);
          controls?.target.set(0, centerY, 0);
          if (defaultCameraAngle === 'side') {
            camera.position.set(dist, centerY + dist * 0.14, 0.06);
          } else if (defaultCameraAngle === 'front') {
            camera.position.set(0, centerY + dist * 0.14, dist);
          } else {
            camera.position.set(dist * 0.52, centerY + dist * 0.25, dist * 0.88);
          }
          controls?.update();
        }
      } else if (targetAsset.kind === 'object') {
        let obj: THREE.Object3D | null = null;
        if (targetAsset.customAssetId) {
          const meta = customAssets.find((a) => a.id === targetAsset.customAssetId);
          if (meta && !getCachedAssetSync(meta.id)) {
            await loadCustomAssetToCache(meta.id, meta.category).catch(() => null);
          }
          if (!active) return;
          const inst = instantiateCustomModel(targetAsset.customAssetId, meta);
          if (inst) obj = inst.group;
        }
        if (!obj) {
          obj = buildEntityMesh(
            makeStoryPreviewLevelEntity(
              `preview_${targetAsset.id}`,
              targetAsset.name,
              targetAsset.entityKind ?? 'treasure',
              targetAsset.styleTint
            )
          );
        }
        if (obj) {
          modelGroup.add(obj);
          stageStateRef.current.objectRoot = obj;
          const box = new THREE.Box3().setFromObject(obj);
          const center = new THREE.Vector3(0, 0.5, 0);
          const size = new THREE.Vector3(1, 1, 1);
          if (!box.isEmpty()) {
            box.getCenter(center);
            box.getSize(size);
          }
          const maxDim = Math.max(size.x, size.y, size.z, 1);
          controls?.target.copy(center);
          camera.position.set(center.x + maxDim * 1.45, center.y + maxDim * 0.75, center.z + maxDim * 1.75);
          controls?.update();
        }
      } else if (targetAsset.kind === 'fx') {
        const fxGroup = new THREE.Group();
        const runtimes: FxEmitterRuntime[] = [];
        for (const layer of targetAsset.fxItem.layers) {
          if (!layer.enabled) continue;
          const previewCfg = {
            ...layer.config,
            enabled: true,
            // Normalize very high elevations so sky/leaf presets stay framed nicely in the square preview
            elevationY: Math.min(2.2, Math.max(0.05, layer.config.elevationY ?? 0.3)),
            areaRadius: Math.min(3.2, layer.config.areaRadius ?? 2.4),
            areaHeight: Math.min(3.2, layer.config.areaHeight ?? 2.6),
            roamRadius: Math.min(2.8, layer.config.roamRadius ?? 2.4),
          };
          const rt = new FxEmitterRuntime(previewCfg, `preview_${targetAsset.id}_${layer.id}`, false);
          if (layer.offset) {
            rt.group.position.set(layer.offset[0], layer.offset[1], layer.offset[2]);
          }
          fxGroup.add(rt.group);
          runtimes.push(rt);
        }
        modelGroup.add(fxGroup);
        stageStateRef.current.fxRuntimes = runtimes;
        // Pre-warm particles a bit so the preview looks alive immediately
        for (let w = 0; w < 18; w++) {
          for (const rt of runtimes) rt.update(0.04, camera);
        }
        const isWide =
          targetAsset.fxItem.category === 'wildlife' ||
          targetAsset.fxItem.category === 'skyWhimsy' ||
          targetAsset.fxItem.category === 'forestWater';
        const dist = isWide ? 4.4 : 2.5;
        const targetY = isWide ? 1.15 : 0.75;
        controls?.target.set(0, targetY, 0);
        camera.position.set(dist * 0.55, targetY + dist * 0.35, dist * 0.9);
        controls?.update();
      }
      if (rendererReady) {
        sanitizeObjectMorphTargets(scene, {
          maxLayers: getRendererMaxTextureArrayLayers(renderer),
          cloneSharedGeometries: true,
        });
      }
    };

    void loadCurrentAsset();

    let cachedGesturePinSig = '';
    let cachedGesturePinRig: unknown = null;
    let cachedGesturePinSnapshot: GestureRigPinSnapshot | null = null;

    const tick = () => {
      if (!active) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      try {
        const cur = stageStateRef.current;
        syncActionPropProxy(cur.actionPreview);
        if (cur.runtime) {
          const ap = cur.actionPreview;
          if (ap) {
            wasInActionPreview = true;
            cur.runtime.instance.group.scale.x = 1;
            cur.runtime.instance.setWalkGaitOverride?.(cur.walkGait);

            // Sync external scrubber drags immediately
            if (!ap.isPlaying || Math.abs(ap.timeNorm - lastExternalActionU) > 0.002) {
              actionU = THREE.MathUtils.clamp(ap.timeNorm, 0, 1);
              lastExternalActionU = actionU;
            }

            if (ap.isPlaying) {
              const dur = Math.max(0.35, ap.action.durationSec);
              actionU += (dt * Math.max(0.02, ap.speed * cur.slowMo)) / dur;
              if (actionU >= 1) {
                if (ap.loop) {
                  actionU = actionU % 1;
                } else {
                  actionU = 1;
                  lastExternalActionU = 1;
                  const endFrame = evaluateActionDesignerFrame({
                    action: ap.action,
                    u: 1,
                    metrics: ap.metrics,
                    propHeightMeters: ap.propHeight,
                    propDepthMeters: ap.propDepth,
                    mirror: ap.mirror,
                  });
                  ap.onTimeChange?.(1, endFrame.phaseLabel);
                  ap.onPlayStateChange?.(false);
                }
              }
            }

            const frame = evaluateActionDesignerFrame({
              action: ap.action,
              u: actionU,
              metrics: ap.metrics,
              propHeightMeters: ap.propHeight,
              propDepthMeters: ap.propDepth,
              mirror: ap.mirror,
              draftSculptDelta: !ap.isPlaying ? ap.draftSculptDelta : null,
              draftHandPoses: !ap.isPlaying ? ap.draftHandPoses : null,
            });
            cur.runtime.instance.setTestOverride({
              kind: 'poseSnapshot',
              bones: frame.bones,
              hipsOffsetY: frame.hipsOffsetY,
              handPoses: frame.handPoses,
            });
            cur.runtime.instance.proceduralRig?.setHandTestOverride(frame.handPoses);
            cur.runtime.instance.update(0, 1);
            cur.runtime.instance.group.position.set(0, frame.rootOffsetY, frame.rootOffsetZ);
            cur.runtime.instance.group.rotation.y = THREE.MathUtils.degToRad(frame.rootYawDeg);

            // Update 3D contact lock rings for any actively pinned feet/hands
            limbPinMarkers.leftFoot.visible = false;
            limbPinMarkers.rightFoot.visible = false;
            limbPinMarkers.leftHand.visible = false;
            limbPinMarkers.rightHand.visible = false;
            for (const pin of frame.activeLimbPins) {
              const marker = limbPinMarkers[pin.limb];
              if (!marker) continue;
              marker.visible = true;
              marker.position.set(pin.anchor[0], pin.anchor[1], pin.anchor[2]);
              const s = 0.72 + 0.35 * pin.weight;
              marker.scale.set(s, s, s);
            }

            // Update faint floor contact rings for automatic preset ground-locked feet (hidden if manually pinned)
            autoFootRings.leftFoot.visible = false;
            autoFootRings.rightFoot.visible = false;
            for (const contact of frame.autoGroundContacts) {
              if (limbPinMarkers[contact.limb].visible) continue;
              const ring = autoFootRings[contact.limb];
              ring.material = contact.kind === 'takeoff' ? autoFootTakeoffMat : autoFootStanceMat;
              ring.position.set(contact.position[0], contact.position[1], contact.position[2]);
              const rs = 0.86 + 0.16 * contact.weight;
              ring.scale.set(rs, rs, rs);
              ring.visible = true;
            }

            // Move carryable prop along carrying hand when propCarry is active
            if (carryablePropMesh) {
              if (frame.propCarryPos) {
                carryablePropMesh.position.set(
                  frame.propCarryPos[0],
                  frame.propCarryPos[1],
                  frame.propCarryPos[2]
                );
              } else {
                carryablePropMesh.position.copy(carryRestPos);
              }
            }

            if (ap.isPlaying && now - lastActionPhaseEmit > 32) {
              lastActionPhaseEmit = now;
              lastExternalActionU = actionU;
              ap.onTimeChange?.(actionU, frame.phaseLabel);
            }
          } else if (cur.customAnimPreview) {
            const cap = cur.customAnimPreview;
            if (wasInActionPreview) {
              wasInActionPreview = false;
              limbPinMarkers.leftFoot.visible = false;
              limbPinMarkers.rightFoot.visible = false;
              limbPinMarkers.leftHand.visible = false;
              limbPinMarkers.rightHand.visible = false;
              autoFootRings.leftFoot.visible = false;
              autoFootRings.rightFoot.visible = false;
              cur.runtime.instance.group.position.set(0, 0, 0);
              cur.runtime.instance.group.rotation.y = 0;
              cur.runtime.instance.setTestOverride(null);
            }
            wasInCustomAnimPreview = true;

            const trimStart = THREE.MathUtils.clamp(cap.calibration.trimStartNorm ?? 0, 0, 0.95);
            const trimEnd = THREE.MathUtils.clamp(cap.calibration.trimEndNorm ?? 1, trimStart + 0.05, 1);

            if (lastCustomAnimPresetId !== cap.preset.id) {
              lastCustomAnimPresetId = cap.preset.id;
              customAnimU = THREE.MathUtils.clamp(cap.timeNorm, trimStart, trimEnd);
              lastExternalCustomAnimU = cap.timeNorm;
            } else if (!cap.isPlaying || Math.abs(cap.timeNorm - lastExternalCustomAnimU) > 0.002) {
              customAnimU = THREE.MathUtils.clamp(cap.timeNorm, 0, 1);
              lastExternalCustomAnimU = cap.timeNorm;
            }

            if (cap.isPlaying) {
              const clipSpeed = Math.max(0.1, cap.calibration.speed ?? 1);
              const durSec = Math.max(0.25, cap.preset.duration || 1.2) / clipSpeed;
              let nextU = customAnimU + (dt * Math.max(0.02, cur.slowMo)) / durSec;
              if (cap.loop) {
                const span = Math.max(0.05, trimEnd - trimStart);
                if (nextU > trimEnd || nextU < trimStart) {
                  nextU = trimStart + ((((nextU - trimStart) % span) + span) % span);
                }
              } else if (nextU >= trimEnd) {
                nextU = trimEnd;
                lastExternalCustomAnimU = trimEnd;
                cap.onTimeChange?.(trimEnd);
                cap.onPlayStateChange?.(false);
              }
              customAnimU = nextU;
            }

            cur.runtime.instance.group.position.set(0, 0, 0);
            cur.runtime.instance.group.rotation.y = 0;
            cur.runtime.instance.group.scale.x = 1;
            cur.runtime.instance.setTestOverride(null);
            cur.runtime.instance.proceduralRig?.setHandTestOverride(null);

            if (typeof cur.runtime.instance.evaluatePresetPreviewAtTime === 'function') {
              cur.runtime.instance.evaluatePresetPreviewAtTime(
                cap.preset,
                customAnimU,
                cap.calibration,
                cap.calibration.mirror
              );
            } else {
              cur.runtime.instance.setTestOverride({
                kind: 'presetPreview',
                preset: cap.preset,
                timeNorm: customAnimU,
                playing: false,
              });
              cur.runtime.instance.update(0, 1);
            }

            if (cap.isPlaying && now - lastCustomAnimEmit > 32) {
              lastCustomAnimEmit = now;
              lastExternalCustomAnimU = customAnimU;
              cap.onTimeChange?.(customAnimU);
            }

            if (cap.onMeasuredMinY && now - lastFootMeasureAt > 220) {
              lastFootMeasureAt = now;
              cur.runtime.instance.group.updateMatrixWorld(true);
              measureBox.setFromObject(cur.runtime.instance.group);
              if (Number.isFinite(measureBox.min.y)) {
                cap.onMeasuredMinY(measureBox.min.y);
              }
            }
          } else if (cur.gesturePreview) {
            const gp = cur.gesturePreview;
            if (wasInActionPreview) {
              wasInActionPreview = false;
              limbPinMarkers.leftFoot.visible = false;
              limbPinMarkers.rightFoot.visible = false;
              limbPinMarkers.leftHand.visible = false;
              limbPinMarkers.rightHand.visible = false;
              autoFootRings.leftFoot.visible = false;
              autoFootRings.rightFoot.visible = false;
            }
            wasInGesturePreview = true;
            cur.runtime.instance.group.scale.x = 1;
            cur.runtime.instance.group.position.set(0, 0, 0);
            cur.runtime.instance.group.rotation.y = 0;

            const rig = cur.runtime.instance.proceduralRig;
            if (rig) {
              const linkedAsset = cur.linkedCustomAsset;
              const assetBodyMap = linkedAsset?.rigSettings?.bodyMap;
              const faceRig = linkedAsset?.rigSettings?.proceduralFaceRig;
              const bodyMapStamp = `${linkedAsset?.id ?? 'none'}:${assetBodyMap?.updatedAt ?? 0}:${faceRig?.enabled ? 'fr1' : 'fr0'}:${faceRig?.eyeL?.position?.join(',') ?? ''}:${faceRig?.landmarks?.nostrilL?.position?.join(',') ?? ''}:${faceRig?.landmarks?.upperLipMid?.position?.join(',') ?? ''}`;
              const pinSig = `${buildAnchorOffsetsSignature(
                gp.characterKey ?? 'preview',
                gp.anchorOffsets,
                gp.anchorNormals
              )}|bm:${bodyMapStamp}`;
              if (rig !== cachedGesturePinRig || pinSig !== cachedGesturePinSig) {
                cachedGesturePinRig = rig;
                cachedGesturePinSig = pinSig;
                cachedGesturePinSnapshot = captureGestureRigPinSnapshot({
                  rig,
                  group: cur.runtime.instance.group,
                  characterKey: gp.characterKey ?? 'preview',
                  anchorOffsets: gp.anchorOffsets,
                  anchorNormals: gp.anchorNormals,
                  assetBodyMap,
                  faceRig,
                });
                gp.onPinSnapshotReady?.(cachedGesturePinSnapshot);
              }
            }

            const { start: trimStart, end: trimEnd, span: trimSpan } =
              resolveGestureTrimRange(gp.gesture);

            if (!gp.isPlaying || Math.abs(gp.timeNorm - lastExternalGestureU) > 0.002) {
              gestureU = THREE.MathUtils.clamp(gp.timeNorm, 0, 1);
              lastExternalGestureU = gestureU;
            }

            const activeZones = resolveGestureBodyZones(gp.gesture, gp.bodyZones);
            if (gp.isPlaying) {
              if (gestureU < trimStart - 0.001 || gestureU > trimEnd + 0.001) {
                gestureU = trimStart;
              }
              const dur = Math.max(0.4, gp.gesture.durationSec);
              gestureU += (dt * Math.max(0.02, gp.speed * cur.slowMo)) / dur;
              if (gestureU >= trimEnd) {
                if (gp.loop) {
                  gestureU = trimStart + ((gestureU - trimStart) % trimSpan);
                } else {
                  gestureU = trimEnd;
                  lastExternalGestureU = trimEnd;
                  const endFrame = evaluateGestureDesignerFrame({
                    params: gp.gesture,
                    u: trimEnd,
                    mirror: gp.mirror,
                    pinSnapshot: cachedGesturePinSnapshot,
                    bodyZones: activeZones,
                  });
                  gp.onTimeChange?.(trimEnd, endFrame.phaseLabel);
                  gp.onPlayStateChange?.(false);
                }
              }
            }

            const frame = evaluateGestureDesignerFrame({
              params: gp.gesture,
              u: gestureU,
              mirror: gp.mirror,
              draftSculptDelta: !gp.isPlaying ? gp.draftSculptDelta : null,
              pinSnapshot: cachedGesturePinSnapshot,
              bodyZones: activeZones,
            });
            const uploaded = gp.gesture.uploadedMotion;
            let previewBones = frame.bones;
            let previewHipsOffsetY = frame.hipsOffsetY;
            let previewHandPoses = frame.handPoses;
            const walkBasePreset =
              gp.previewBaseMode === 'walk'
                ? rig?.getDefaultPresetForSlot('walk') ?? null
                : null;
            if (walkBasePreset) {
              const walkDur = Math.max(0.4, walkBasePreset.duration || 1.05);
              const gestureDur = Math.max(0.4, gp.gesture.durationSec);
              const walkU = ((gestureU * gestureDur) / walkDur) % 1;
              const walkPose = sampleMotionPresetToPose(walkBasePreset, walkU);
              const composed = composeGestureFrameOverWalkBase({
                gestureFrame: frame,
                walkBones: walkPose.bones,
                walkHipsOffsetY: walkPose.hipsOffsetY,
                walkHandPoses: walkPose.handPoses,
                zones: activeZones,
              });
              previewBones = composed.bones;
              previewHipsOffsetY = composed.hipsOffsetY;
              previewHandPoses = composed.handPoses;
            }
            cur.runtime.instance.setTestOverride({
              kind: 'poseSnapshot',
              bones: previewBones,
              hipsOffsetY: previewHipsOffsetY,
              hipsHeightRef: uploaded?.hipsHeightRef,
              canonicalArmRestDeg: uploaded
                ? uploaded.canonicalArmRestDeg ?? 0
                : 0,
              isMixamoSource: Boolean(uploaded),
              armFrameVersion: uploaded ? uploaded.armFrameVersion ?? 2 : 2,
              handPoses: previewHandPoses,
            });
            cur.runtime.instance.proceduralRig?.setHandTestOverride(previewHandPoses);
            cur.runtime.instance.update(0, 1);

            // Live 3D Pin Contact & Muzzle-Clearance Arc Overlay (zero allocations)
            const showOverlay =
              Boolean(gp.showPinOverlay) &&
              Boolean(cachedGesturePinSnapshot) &&
              gp.gesture.useCharacterPins !== false &&
              !uploaded;
            if (showOverlay && cachedGesturePinSnapshot) {
              const presetDef = getGesturePresetById(gp.gesture.gestureId, gp.customPresets);
              const pinTargets = presetDef.pinTargets;
              if (pinTargets && (pinTargets.left || pinTargets.right)) {
                cur.runtime.instance.group.updateMatrixWorld(true);
                const charMatWorld = cur.runtime.instance.group.matrixWorld;
                const feel = resolveGestureCurveFeel(gp.gesture, presetDef);
                const env = evaluateGestureEnvelope(gestureU, feel, Boolean(presetDef.hasTwoHands));
                const amp = Math.max(0.4, Math.min(1.6, gp.gesture.intensity ?? 1));
                const mirrorFlag = Boolean(gp.mirror);

                gesturePinOverlayGroup.visible = true;

                const updateSideOverlay = (
                  sideKey: 'left' | 'right',
                  spec: NonNullable<typeof pinTargets.left> | undefined,
                  contactW: number
                ) => {
                  const visuals = gesturePinSides[sideKey];
                  if (!spec) {
                    visuals.root.visible = false;
                    return;
                  }
                  const data = computeGesturePinOverlayData({
                    snapshot: cachedGesturePinSnapshot!,
                    side: sideKey,
                    spec,
                    contactWeight: contactW,
                    u: gestureU,
                    amp,
                    mirror: mirrorFlag,
                    bodyBones: frame.bones,
                    hipsOffsetY: frame.hipsOffsetY,
                    outArcPositions: visuals.arcArr,
                  });
                  if (!data) {
                    visuals.root.visible = false;
                    return;
                  }
                  visuals.root.visible = true;

                  _ovPinPos
                    .set(data.pinPosChar[0], data.pinPosChar[1], data.pinPosChar[2])
                    .applyMatrix4(charMatWorld);
                  _ovContactPos
                    .set(data.contactPosChar[0], data.contactPosChar[1], data.contactPosChar[2])
                    .applyMatrix4(charMatWorld);
                  _ovNorm
                    .set(data.pinNormChar[0], data.pinNormChar[1], data.pinNormChar[2])
                    .transformDirection(charMatWorld)
                    .normalize();
                  _ovBeadPos
                    .set(data.travelBeadChar[0], data.travelBeadChar[1], data.travelBeadChar[2])
                    .applyMatrix4(charMatWorld);

                  visuals.pinDot.position.copy(_ovPinPos);
                  visuals.contactRing.position.copy(_ovContactPos);
                  visuals.contactRing.quaternion.setFromUnitVectors(_ovZAxis, _ovNorm);
                  const ringPulse = 0.92 + contactW * 0.16;
                  visuals.contactRing.scale.setScalar(ringPulse);

                  visuals.normArr[0] = _ovPinPos.x;
                  visuals.normArr[1] = _ovPinPos.y;
                  visuals.normArr[2] = _ovPinPos.z;
                  visuals.normArr[3] = _ovContactPos.x;
                  visuals.normArr[4] = _ovContactPos.y;
                  visuals.normArr[5] = _ovContactPos.z;
                  visuals.normAttr.needsUpdate = true;

                  // Transform 16 arc points in-place from character-local to world space
                  for (let i = 0; i < GESTURE_PIN_ARC_SAMPLES; i++) {
                    const idx = i * 3;
                    _ovCtxPos
                      .set(visuals.arcArr[idx], visuals.arcArr[idx + 1], visuals.arcArr[idx + 2])
                      .applyMatrix4(charMatWorld);
                    visuals.arcArr[idx] = _ovCtxPos.x;
                    visuals.arcArr[idx + 1] = _ovCtxPos.y;
                    visuals.arcArr[idx + 2] = _ovCtxPos.z;
                  }
                  visuals.arcAttr.needsUpdate = true;
                  visuals.arcLine.material = data.hasMuzzleClearance
                    ? gestureArcMuzzleMat
                    : gestureArcStdMat;
                  visuals.travelBead.position.copy(_ovBeadPos);
                  visuals.travelBead.visible = contactW > 0.02 && contactW < 0.99;
                };

                updateSideOverlay('left', pinTargets.left, env.leftContactWeight);
                updateSideOverlay('right', pinTargets.right, env.rightContactWeight);

                // Subtle reference dots for calibrated facial pins following live head/chest/spine
                const setRotQuat = (
                  angles: [number, number, number] | undefined,
                  out: THREE.Quaternion
                ) => {
                  if (!angles) return out.identity();
                  _ovEuler.set(
                    THREE.MathUtils.degToRad(angles[0] || 0),
                    THREE.MathUtils.degToRad(angles[1] || 0),
                    THREE.MathUtils.degToRad(angles[2] || 0),
                    'XYZ'
                  );
                  return out.setFromEuler(_ovEuler);
                };
                setRotQuat(frame.bones.head, _ovQHead);
                setRotQuat(frame.bones.chest, _ovQChest);
                setRotQuat(frame.bones.spine, _ovQSpine);

                for (let i = 0; i < CONTEXT_FACE_PIN_IDS.length; i++) {
                  const anchorId = CONTEXT_FACE_PIN_IDS[i];
                  const dotMesh = contextPinDots[i];
                  const pinSnap = cachedGesturePinSnapshot.pins[anchorId];
                  const isActiveTarget =
                    pinTargets.left?.anchorId === anchorId ||
                    pinTargets.right?.anchorId === anchorId;
                  if (!pinSnap || isActiveTarget) {
                    dotMesh.visible = false;
                    continue;
                  }
                  _ovCtxPos.set(pinSnap.posChar[0], pinSnap.posChar[1], pinSnap.posChar[2]);
                  if (cachedGesturePinSnapshot.pivots.head) {
                    const p = cachedGesturePinSnapshot.pivots.head;
                    _ovPivot.set(p[0], p[1], p[2]);
                    _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQHead).add(_ovPivot);
                  }
                  if (cachedGesturePinSnapshot.pivots.chest) {
                    const p = cachedGesturePinSnapshot.pivots.chest;
                    _ovPivot.set(p[0], p[1], p[2]);
                    _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQChest).add(_ovPivot);
                  }
                  if (cachedGesturePinSnapshot.pivots.spine) {
                    const p = cachedGesturePinSnapshot.pivots.spine;
                    _ovPivot.set(p[0], p[1], p[2]);
                    _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQSpine).add(_ovPivot);
                  }
                  if (Math.abs(frame.hipsOffsetY) > 0.0005) {
                    _ovCtxPos.y += frame.hipsOffsetY;
                  }
                  _ovCtxPos.applyMatrix4(charMatWorld);
                  dotMesh.position.copy(_ovCtxPos);
                  dotMesh.visible = true;
                }
              } else {
                gesturePinOverlayGroup.visible = false;
              }
            } else {
              gesturePinOverlayGroup.visible = false;
            }

            if (gp.isPlaying && now - lastGestureEmit > 32) {
              lastGestureEmit = now;
              lastExternalGestureU = gestureU;
              gp.onTimeChange?.(gestureU, frame.phaseLabel);
            }
          } else {
            if (wasInActionPreview || wasInCustomAnimPreview || wasInGesturePreview) {
              wasInActionPreview = false;
              wasInCustomAnimPreview = false;
              wasInGesturePreview = false;
              gesturePinOverlayGroup.visible = false;
              limbPinMarkers.leftFoot.visible = false;
              limbPinMarkers.rightFoot.visible = false;
              limbPinMarkers.leftHand.visible = false;
              limbPinMarkers.rightHand.visible = false;
              autoFootRings.leftFoot.visible = false;
              autoFootRings.rightFoot.visible = false;
              cur.runtime.instance.group.position.set(0, 0, 0);
              cur.runtime.instance.group.rotation.y = 0;
              cur.runtime.instance.setTestOverride(null);
              cur.runtime.instance.proceduralRig?.setHandTestOverride(null);
            }
            cur.runtime.instance.group.scale.x = cur.mirror ? -1 : 1;
            cur.runtime.instance.setWalkGaitOverride?.(
              isLocomotionSlot(cur.slot) ? cur.walkGait : null
            );
            if (cur.slot !== lastSlotApplied) {
              lastSlotApplied = cur.slot;
              cur.runtime.instance.setAction(cur.slot, 0.14);
            }
            if (cur.playing) {
              cur.runtime.instance.setTestOverride(null);
              cur.runtime.instance.update(dt * cur.slowMo, cur.speed);
              if (now - lastScrubEmit > 60 && cur.runtime.instance.proceduralRig) {
                lastScrubEmit = now;
                setScrub(cur.runtime.instance.proceduralRig.getPreviewTimeNorm());
              }
            } else {
              const preset = cur.runtime.instance.proceduralRig?.getDefaultPresetForSlot(cur.slot);
              if (preset) {
                cur.runtime.instance.setTestOverride({
                  kind: 'presetPreview',
                  preset,
                  timeNorm: cur.scrub,
                  playing: false,
                });
              }
              cur.runtime.instance.update(0, cur.speed);
            }
          }
        } else if (cur.fxRuntimes.length > 0) {
          if (cur.playing) {
            const stepDt = Math.min(0.05, dt * cur.slowMo * Math.max(0.1, cur.speed));
            for (const rt of cur.fxRuntimes) {
              rt.update(stepDt, camera);
            }
          }
        } else if (cur.objectRoot && cur.playing) {
          phase += dt * cur.slowMo * cur.speed;
          cur.objectRoot.rotation.y = Math.sin(phase * 0.8) * 0.35;
        }

        if (controls) {
          controls.autoRotate = Boolean(cur.spin);
          controls.autoRotateSpeed = 2.4;
          controls.update();
        }
        renderer.render(scene, camera);
      } catch (err) {
        // Keep preview alive across transient frame errors, while surfacing unexpected failures once
        const msg = err instanceof Error ? err.message : String(err);
        if (lastPreviewErrMsg !== msg) {
          lastPreviewErrMsg = msg;
          console.warn('[StoryAssetSquareViewer] preview frame error:', err);
        }
      } finally {
        if (active) {
          if (isSoftwareGl) afterDraw(tick);
          else frameId = requestAnimationFrame(tick);
        }
      }
    };

    const switchToWebGLFallback = async (): Promise<boolean> => {
      if (!active) return false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      envTex?.dispose();
      envTex = null;
      scene.environment = null;
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      renderer = createMakerRenderer(isSoftwareGl, true);
      renderer.setSize(container.clientWidth || 260, container.clientHeight || 260);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      bindControls(renderer.domElement);
      try {
        await initMakerRenderer(renderer);
        if (!active) return false;
        rendererReady = true;
        sanitizeObjectMorphTargets(scene, {
          maxLayers: getRendererMaxTextureArrayLayers(renderer),
          cloneSharedGeometries: true,
        });
        try {
          envTex = setupSceneEnvironment(scene, renderer);
        } catch {
          // ignore
        }
        return true;
      } catch {
        return false;
      }
    };

    void (async () => {
      let ok = false;
      try {
        await initMakerRenderer(renderer);
        if (!active) return;
        if (!isSoftwareGl && isWebGPUFallbackAdapter(renderer)) {
          ok = await switchToWebGLFallback();
        } else {
          ok = true;
        }
      } catch {
        ok = await switchToWebGLFallback();
      }
      if (!active || !ok) return;
      rendererReady = true;
      sanitizeObjectMorphTargets(scene, {
        maxLayers: getRendererMaxTextureArrayLayers(renderer),
        cloneSharedGeometries: true,
      });
      if (!envTex) {
        try {
          envTex = setupSceneEnvironment(scene, renderer);
        } catch {
          // ignore
        }
      }
      tick();
    })();

    return () => {
      active = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls?.dispose();
      applyCameraAngleRef.current = null;
      disposePreviewFx();
      disposeObject3D(modelGroup);
      disposeObject3D(actionPropGroup);
      disposeObject3D(limbPinGroup);
      disposeObject3D(gesturePinOverlayGroup);
      propMat.dispose();
      propEdgeMat.dispose();
      pinMat.dispose();
      footLockMat.dispose();
      handLockMat.dispose();
      autoFootStanceMat.dispose();
      autoFootTakeoffMat.dispose();
      gesturePinDotMat.dispose();
      gestureContactRingMat.dispose();
      gestureNormLineMat.dispose();
      gestureArcStdMat.dispose();
      gestureArcMuzzleMat.dispose();
      gestureTravelBeadMat.dispose();
      gestureContextPinMat.dispose();
      disposeObject3D(floor);
      disposeObject3D(grid);
      envTex?.dispose();
      scene.environment = null;
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [asset?.id, project?.id, currentLevel?.id, customAssets]);

  const handleToggleAudioPreview = async () => {
    if (asset?.kind !== 'audio') return;
    if (audioPlaying && audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {
        // ignore
      }
      audioSourceRef.current = null;
      setAudioPlaying(false);
      return;
    }
    const res = await AudioEngine.getClipBuffer(asset.audioClip.id);
    if (!res.buffer) return;
    const ctx = AudioEngine.getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = audioVolume;
    src.buffer = res.buffer;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      setAudioPlaying(false);
      audioSourceRef.current = null;
    };
    src.start(0);
    audioSourceRef.current = src;
    setAudioPlaying(true);
  };

  return (
    <div className="space-y-2">
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Asset Preview
            </div>
            <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#F4EFE4]">
              {asset?.name ?? 'Standard Humanoid'}
            </div>
          </div>

          {asset && (
            <button
              type="button"
              onClick={() => onAddAssetToScene(asset)}
              className={`px-2.5 py-1 rounded-xl text-[10.5px] inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            >
              <Plus size={11} />
              <span>{asset.kind === 'backdrop' ? 'Apply Backdrop' : 'Add to Scene'}</span>
            </button>
          )}
        </div>
      )}

      {asset?.kind === 'backdrop' ? (
        <div
          className="w-full aspect-square rounded-2xl border border-[#BAC4BB] dark:border-[#2C352F] flex flex-col items-center justify-center p-4 gap-2 text-center"
          style={{
            background: `linear-gradient(180deg, ${asset.swatchTop}, ${asset.swatchBottom})`,
          }}
        >
          <div className="text-sm font-black text-[#F4EFE4]">{asset.name}</div>
          <div className="text-xs font-semibold text-[#ECEFEA]/85">{asset.subtitle}</div>
          <button
            type="button"
            onClick={() => onAddAssetToScene(asset)}
            className={`mt-2 px-4 py-1.5 rounded-xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            Apply to Viewport
          </button>
        </div>
      ) : asset?.kind === 'audio' ? (
        <div className="w-full aspect-square rounded-2xl bg-[#0E110F] border border-[#2C352F] flex flex-col items-center justify-center p-4 gap-3 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#161A17] border border-[#DEC37E]/70 flex items-center justify-center text-[#DEC37E]">
            <Music size={28} />
          </div>
          <div className="space-y-0.5 max-w-full">
            <div className="text-sm font-black text-[#F4EFE4] truncate">{asset.name}</div>
            <div className="text-xs font-semibold text-[#9AA39C]">{asset.subtitle}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleAudioPreview()}
              className={`px-4 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                audioPlaying ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
              }`}
            >
              {audioPlaying ? <Pause size={13} /> : <Play size={13} />}
              <span>{audioPlaying ? 'Stop' : 'Preview Clip'}</span>
            </button>
          </div>
          <label className="w-full max-w-[200px] flex items-center gap-2 text-xs text-[#E5E8E4]">
            <Volume2 size={14} className="text-[#DEC37E] shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audioVolume}
              onChange={(e) => setAudioVolume(Number(e.target.value))}
              className="w-full accent-[#DEC37E]"
            />
          </label>
        </div>
      ) : (
        <>
          <div className="relative">
            <div
              ref={mountRef}
              className={`w-full ${viewportClassName} rounded-2xl bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden cursor-grab active:cursor-grabbing`}
            />
            {showCameraAngleButtons && (
              <div className="absolute top-2 left-2 inline-flex items-center rounded-xl bg-[#0E110F]/88 backdrop-blur-sm border border-[#2C352F] p-0.5 shadow-sm">
                {(
                  [
                    { id: 'front', label: 'Front' },
                    { id: 'side', label: 'Side' },
                    { id: 'threeQuarter', label: '¾' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      setSpin(false);
                      setCameraAngle(cam.id);
                      applyCameraAngleRef.current?.(cam.id);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors ${
                      cameraAngle === cam.id
                        ? 'bg-[#DEC37E] text-[#1B1D19]'
                        : 'text-[#DCE2DC]/85 hover:text-[#F4EFE4]'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            )}
            {showSlowMoControls && (
              <div
                role="group"
                aria-label="Slow-motion inspection playback"
                title="Slow-motion preview (inspection only — does not alter final clip speed)"
                className="absolute top-2 right-2 inline-flex items-center rounded-xl bg-[#0E110F]/88 backdrop-blur-sm border border-[#2C352F] p-0.5 shadow-sm"
              >
                {SLOW_MO_PRESETS.map((opt) => {
                  const isSelected = Math.abs(slowMo - opt.value) < 0.01;
                  const isSlowActive = isSelected && opt.value < 0.99;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSlowMo(opt.value)}
                      aria-pressed={isSelected}
                      title={
                        opt.value === 1
                          ? 'Normal 1x preview speed'
                          : `Slow-motion ${opt.label} inspection speed`
                      }
                      className={`px-1.5 py-0.5 rounded-lg text-[10px] font-mono tabular-nums font-bold whitespace-nowrap transition-colors ${
                        isSlowActive
                          ? 'bg-[#DEC37E] text-[#1B1D19]'
                          : isSelected
                          ? 'bg-[#242B26] text-[#F4EFE4]'
                          : 'text-[#DCE2DC]/75 hover:text-[#F4EFE4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            {gesturePreview && gesturePreview.onTogglePinOverlay && !gesturePreview.gesture.uploadedMotion && (
              <button
                type="button"
                onClick={gesturePreview.onTogglePinOverlay}
                aria-pressed={Boolean(gesturePreview.showPinOverlay)}
                title={
                  gesturePreview.showPinOverlay
                    ? 'Hide live face/body pin contact & muzzle-clearance arc overlay'
                    : 'Show live face/body pin contact & muzzle-clearance arc overlay'
                }
                className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 shadow-sm transition-colors ${
                  gesturePreview.showPinOverlay
                    ? 'bg-[#17281F]/92 border-[#5A8770] text-[#9BC2AC]'
                    : 'bg-[#0E110F]/88 border-[#2C352F] text-[#DCE2DC]/80 hover:text-[#F4EFE4]'
                }`}
              >
                <Crosshair size={10} />
                <span>Pins</span>
              </button>
            )}
            {bottomOverlay}
            {hideInlineControls && !actionPreview && !customAnimPreview && !gesturePreview && !showSlowMoControls && (
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={`absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[11px] inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  playing ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                }`}
              >
                {playing ? <Pause size={11} /> : <Play size={11} />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
            )}
          </div>

          {hideInlineControls && !actionPreview && !customAnimPreview && !gesturePreview && showSlowMoControls && (
            <div className="mt-1 rounded-xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] px-2 py-1 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                title={playing ? 'Pause cycle preview' : 'Play cycle preview'}
                className={`p-1 rounded-lg shrink-0 ${EMBOSSED_TAB_BASE} ${
                  playing ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                }`}
              >
                {playing ? <Pause size={10} /> : <Play size={10} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = (scrub - 0.02 + 1) % 1;
                  setPlaying(false);
                  setScrub(next);
                  stageStateRef.current.scrub = next;
                }}
                title="Step back 1 frame"
                className="p-0.5 rounded text-slate-700 dark:text-[#9AA39C] hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
              >
                <ChevronLeft size={11} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = (scrub + 0.02) % 1;
                  setPlaying(false);
                  setScrub(next);
                  stageStateRef.current.scrub = next;
                }}
                title="Step forward 1 frame"
                className="p-0.5 rounded text-slate-700 dark:text-[#9AA39C] hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
              >
                <ChevronRight size={11} />
              </button>
              <div className="relative flex-1 h-3.5 flex items-center mx-0.5">
                <div className="w-full h-1.5 rounded-full bg-[#CFD7CE] dark:bg-[#242B26] overflow-hidden">
                  <div
                    style={{ width: `${scrub * 100}%` }}
                    className="h-full bg-[#5A8770]"
                  />
                </div>
                <input
                  type="range"
                  aria-label="Motion cycle scrubber"
                  min={0}
                  max={1}
                  step={0.005}
                  value={scrub}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPlaying(false);
                    setScrub(v);
                    stageStateRef.current.scrub = v;
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
                />
                <span
                  aria-hidden="true"
                  style={{ left: `calc(${scrub * 100}% - 4px)` }}
                  className="pointer-events-none absolute w-2 h-3 rounded-sm bg-[#F4EFE4] dark:bg-white border border-[#2C352F] shadow-sm"
                />
              </div>
              <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-[#9AA39C] w-8 text-right shrink-0">
                {Math.round(scrub * 100)}%
              </span>
            </div>
          )}

          {!hideInlineControls && (
            <div className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                    playing ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
                  }`}
                >
                  {playing ? <Pause size={11} /> : <Play size={11} />}
                  <span>{playing ? 'Pause' : 'Play'}</span>
                </button>

                {(!asset || asset.kind === 'character') && (
                  <select
                    aria-label="Preview motion slot"
                    value={effectiveSlot}
                    onChange={(e) => setSlot(e.target.value as CustomClipSlot)}
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                  >
                    {PREVIEW_SLOTS.map((s) => (
                      <option key={s.slot} value={s.slot}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setSpin((s) => !s)}
                  title="Toggle turntable spin"
                  className={`p-1.5 rounded-lg ${EMBOSSED_TAB_BASE} ${
                    spin ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <RotateCw size={12} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10.5px] font-bold">
                <label className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 dark:text-[#DCE2DC]">Speed</span>
                    <span className="font-mono tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                      {effectiveSpeed.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={effectiveSpeed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    className="w-full accent-[#DEC37E]"
                  />
                </label>

                <label className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 dark:text-[#DCE2DC]">Phase</span>
                    <span className="font-mono tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                      {Math.round(scrub * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={scrub}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setPlaying(false);
                      setScrub(v);
                      stageStateRef.current.scrub = v;
                    }}
                    className="w-full accent-[#5A8770]"
                  />
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

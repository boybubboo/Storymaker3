import * as THREE from 'three';
import type { RigBoneRole } from '../../types/maker';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryHandPose,
  StoryLimbPinId,
  StoryLimbPinState,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneKeyframe,
} from '../../types/story';
import { EMPTY_PUPPET_JOINT_POSE, STORY_PUPPET_PARTS } from '../../components/story/storyHelpers';
import {
  CONTACT_ANCHOR_BY_ID,
  getOppositeContactAnchorId,
  resolveContactAnchorWorld,
  SMART_SNAP_GROUP_COLORS,
} from './storySmartSnap';
import {
  ALL_BODY_MAP_ANCHOR_IDS,
  getBodyMapZoneForAnchor,
} from './storyBodyMap';

/**
 * Animatica Marionette-style 3D Puppet Control Rig:
 * 1) Floating screen-scaled 3D joint dots on the active character with invisible generous hit spheres,
 *    subtle bone-guide lines, pinned anchor halo rings, and hover chain highlights.
 * 2) Full-body drag-to-pose reach solver (spine/chest/clavicle/hip follow-through + 2-bone IK).
 * 3) Full-body pose mirror & multi-keyframe smoothing cleanup utilities.
 * 4) Per-joint 3D motion trail with keyframe beads.
 *
 * All per-frame helpers use pre-allocated module-scope scratch objects to maintain zero GC pressure.
 */

export type MarionetteOnionMode = 'drag' | 'always' | 'off';

export interface MarionetteDotDef {
  partId: StoryPuppetPartId;
  role: RigBoneRole;
  label: string;
  group: 'core' | 'limbEnd' | 'limbMid' | 'shoulder';
  pinId?: StoryLimbPinId;
  baseRadius: number;
  chainHighlight: StoryPuppetPartId[];
}

export const MARIONETTE_DOT_DEFS: readonly MarionetteDotDef[] = [
  {
    partId: 'head',
    role: 'head',
    label: 'Head',
    group: 'core',
    baseRadius: 0.024,
    chainHighlight: ['hips', 'chest', 'neck', 'head'],
  },
  {
    partId: 'neck',
    role: 'neck',
    label: 'Neck',
    group: 'core',
    baseRadius: 0.018,
    chainHighlight: ['hips', 'chest', 'neck', 'head'],
  },
  {
    partId: 'chest',
    role: 'chest',
    label: 'Chest',
    group: 'core',
    baseRadius: 0.025,
    chainHighlight: ['hips', 'chest', 'neck', 'head'],
  },
  {
    partId: 'hips',
    role: 'hips',
    label: 'Hips (Body)',
    group: 'core',
    baseRadius: 0.029,
    chainHighlight: ['hips', 'chest', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'],
  },
  {
    partId: 'leftShoulder',
    role: 'leftShoulder',
    label: 'Left Shoulder',
    group: 'shoulder',
    baseRadius: 0.019,
    chainHighlight: ['chest', 'leftShoulder', 'leftLowerArm', 'leftHand'],
  },
  {
    partId: 'rightShoulder',
    role: 'rightShoulder',
    label: 'Right Shoulder',
    group: 'shoulder',
    baseRadius: 0.019,
    chainHighlight: ['chest', 'rightShoulder', 'rightLowerArm', 'rightHand'],
  },
  {
    partId: 'leftLowerArm',
    role: 'leftLowerArm',
    label: 'Left Elbow',
    group: 'limbMid',
    baseRadius: 0.019,
    chainHighlight: ['leftShoulder', 'leftLowerArm', 'leftHand'],
  },
  {
    partId: 'rightLowerArm',
    role: 'rightLowerArm',
    label: 'Right Elbow',
    group: 'limbMid',
    baseRadius: 0.019,
    chainHighlight: ['rightShoulder', 'rightLowerArm', 'rightHand'],
  },
  {
    partId: 'leftHand',
    role: 'leftHand',
    label: 'Left Palm',
    group: 'limbEnd',
    pinId: 'leftHand',
    baseRadius: 0.024,
    chainHighlight: ['hips', 'chest', 'leftShoulder', 'leftLowerArm', 'leftHand'],
  },
  {
    partId: 'rightHand',
    role: 'rightHand',
    label: 'Right Palm',
    group: 'limbEnd',
    pinId: 'rightHand',
    baseRadius: 0.024,
    chainHighlight: ['hips', 'chest', 'rightShoulder', 'rightLowerArm', 'rightHand'],
  },
  {
    partId: 'leftLowerLeg',
    role: 'leftLowerLeg',
    label: 'Left Knee',
    group: 'limbMid',
    baseRadius: 0.02,
    chainHighlight: ['hips', 'leftLowerLeg', 'leftFoot'],
  },
  {
    partId: 'rightLowerLeg',
    role: 'rightLowerLeg',
    label: 'Right Knee',
    group: 'limbMid',
    baseRadius: 0.02,
    chainHighlight: ['hips', 'rightLowerLeg', 'rightFoot'],
  },
  {
    partId: 'leftFoot',
    role: 'leftFoot',
    label: 'Left Foot',
    group: 'limbEnd',
    pinId: 'leftFoot',
    baseRadius: 0.025,
    chainHighlight: ['hips', 'leftLowerLeg', 'leftFoot'],
  },
  {
    partId: 'rightFoot',
    role: 'rightFoot',
    label: 'Right Foot',
    group: 'limbEnd',
    pinId: 'rightFoot',
    baseRadius: 0.025,
    chainHighlight: ['hips', 'rightLowerLeg', 'rightFoot'],
  },
];

function getMarionetteDotBaseColor(def: MarionetteDotDef): string {
  if (def.group === 'core') return '#F3C454';
  if (def.pinId === 'leftHand' || def.pinId === 'rightHand') return '#5EC8F2';
  if (def.pinId === 'leftFoot' || def.pinId === 'rightFoot') return '#34D399';
  return '#9CC7AA';
}

const MARIONETTE_BONE_LINKS: readonly [StoryPuppetPartId, StoryPuppetPartId][] = [
  ['hips', 'chest'],
  ['chest', 'neck'],
  ['neck', 'head'],
  ['chest', 'leftShoulder'],
  ['leftShoulder', 'leftLowerArm'],
  ['leftLowerArm', 'leftHand'],
  ['chest', 'rightShoulder'],
  ['rightShoulder', 'rightLowerArm'],
  ['rightLowerArm', 'rightHand'],
  ['hips', 'leftLowerLeg'],
  ['leftLowerLeg', 'leftFoot'],
  ['hips', 'rightLowerLeg'],
  ['rightLowerLeg', 'rightFoot'],
];

export interface MarionetteDotVisual {
  def: MarionetteDotDef;
  group: THREE.Group;
  dotMesh: THREE.Mesh;
  dotMat: THREE.MeshBasicMaterial;
  outerRing: THREE.Mesh;
  outerRingMat: THREE.MeshBasicMaterial;
  pinRing: THREE.Mesh;
  pinRingMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  visible: boolean;
}

export const FACIAL_PIN_ANCHOR_IDS: readonly StoryContactAnchorId[] = [
  'crown',
  'backOfHead',
  'leftEye',
  'rightEye',
  'leftEar',
  'rightEar',
  'leftCheek',
  'rightCheek',
  'nose',
  'mouth',
  'chin',
];

export interface FacialPinDotVisual {
  anchorId: StoryContactAnchorId;
  group: THREE.Group;
  dotMesh: THREE.Mesh;
  dotMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  visible: boolean;
}

export interface FacialPinGhostPalmVisual {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  outlineLoop: THREE.LineLoop;
  outlineMat: THREE.LineBasicMaterial;
  centerDot: THREE.Mesh;
  centerDotMat: THREE.MeshBasicMaterial;
  clearanceStem: THREE.Line;
  clearanceStemMat: THREE.LineBasicMaterial;
}

export interface MarionetteOverlayRig {
  root: THREE.Group;
  dots: Map<StoryPuppetPartId, MarionetteDotVisual>;
  hitMeshes: THREE.Mesh[];
  linkLines: THREE.LineSegments;
  linkPosAttr: THREE.BufferAttribute;
  linkColorAttr: THREE.BufferAttribute;
  trailLine: THREE.Line;
  trailPosAttr: THREE.BufferAttribute;
  trailBeads: THREE.InstancedMesh;
  maxTrailBeads: number;
  snapHaloGroup: THREE.Group;
  snapOuterRing: THREE.Mesh;
  snapOuterRingMat: THREE.MeshBasicMaterial;
  snapInnerRing: THREE.Mesh;
  snapInnerRingMat: THREE.MeshBasicMaterial;
  snapCenterDot: THREE.Mesh;
  snapCenterDotMat: THREE.MeshBasicMaterial;
  snapTetherLine: THREE.Line;
  snapTetherPosAttr: THREE.BufferAttribute;
  snapTetherMat: THREE.LineBasicMaterial;
  facialPinsGroup: THREE.Group;
  facialPins: Map<StoryContactAnchorId, FacialPinDotVisual>;
  facialPinGhostPalm: FacialPinGhostPalmVisual;
  dispose: () => void;
}

const MAX_TRAIL_SAMPLES = 64;
const MAX_TRAIL_BEADS = 24;

export function createMarionetteOverlayRig(): MarionetteOverlayRig {
  const root = new THREE.Group();
  root.name = 'StoryMarionetteOverlayRig';
  root.userData.isEditorHelper = true;
  root.visible = false;

  const sphereGeo = new THREE.SphereGeometry(1, 18, 14);
  // Generous invisible hit sphere so compact visible dots remain effortless to grab
  const hitGeo = new THREE.SphereGeometry(3.0, 10, 8);
  const outerRingGeo = new THREE.RingGeometry(1.22, 1.54, 24);
  const pinRingGeo = new THREE.RingGeometry(1.66, 2.08, 28);
  const hitMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.0,
    depthTest: false,
    depthWrite: false,
  });

  const dots = new Map<StoryPuppetPartId, MarionetteDotVisual>();
  const hitMeshes: THREE.Mesh[] = [];

  for (const def of MARIONETTE_DOT_DEFS) {
    const group = new THREE.Group();
    group.name = `MarionetteDot_${def.partId}`;

    const baseColor = getMarionetteDotBaseColor(def);

    const dotMat = new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    });
    const dotMesh = new THREE.Mesh(sphereGeo, dotMat);
    dotMesh.renderOrder = 1002;

    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#102117',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.renderOrder = 1001;

    const pinColor = def.pinId === 'leftFoot' || def.pinId === 'rightFoot' ? '#2BB673' : '#F3C454';
    const pinRingMat = new THREE.MeshBasicMaterial({
      color: pinColor,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const pinRing = new THREE.Mesh(pinRingGeo, pinRingMat);
    pinRing.renderOrder = 1003;
    pinRing.visible = false;

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.marionettePartId = def.partId;
    hitMesh.renderOrder = 1004;
    hitMeshes.push(hitMesh);

    group.add(outerRing, dotMesh, pinRing, hitMesh);
    group.visible = false;
    root.add(group);

    dots.set(def.partId, {
      def,
      group,
      dotMesh,
      dotMat,
      outerRing,
      outerRingMat,
      pinRing,
      pinRingMat,
      hitMesh,
      worldPos: new THREE.Vector3(),
      visible: false,
    });
  }

  // Subtle connecting bone guide lines with per-vertex color for hover chain highlights
  const linkVertCount = MARIONETTE_BONE_LINKS.length * 2;
  const linkPositions = new Float32Array(linkVertCount * 3);
  const linkColors = new Float32Array(linkVertCount * 3);
  const linkPosAttr = new THREE.BufferAttribute(linkPositions, 3);
  const linkColorAttr = new THREE.BufferAttribute(linkColors, 3);
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', linkPosAttr);
  linkGeo.setAttribute('color', linkColorAttr);
  const linkMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.55,
    depthTest: false,
    depthWrite: false,
  });
  const linkLines = new THREE.LineSegments(linkGeo, linkMat);
  linkLines.frustumCulled = false;
  linkLines.renderOrder = 998;
  root.add(linkLines);

  // Active-joint 3D Motion Trail + Keyframe Beads
  const trailPositions = new Float32Array(MAX_TRAIL_SAMPLES * 3);
  const trailPosAttr = new THREE.BufferAttribute(trailPositions, 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', trailPosAttr);
  trailGeo.setDrawRange(0, 0);
  const trailMat = new THREE.LineBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.82,
    depthTest: false,
    depthWrite: false,
  });
  const trailLine = new THREE.Line(trailGeo, trailMat);
  trailLine.frustumCulled = false;
  trailLine.renderOrder = 996;
  trailLine.visible = false;
  root.add(trailLine);

  const beadGeo = new THREE.SphereGeometry(0.022, 12, 10);
  const beadMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const trailBeads = new THREE.InstancedMesh(beadGeo, beadMat, MAX_TRAIL_BEADS);
  trailBeads.count = 0;
  trailBeads.frustumCulled = false;
  trailBeads.renderOrder = 997;
  trailBeads.visible = false;
  root.add(trailBeads);

  // Smart Snap surface-normal magnetic target halo + tether line
  const snapHaloGroup = new THREE.Group();
  snapHaloGroup.name = 'SmartSnapHalo';
  snapHaloGroup.visible = false;

  const snapOuterGeo = new THREE.RingGeometry(0.052, 0.068, 36);
  const snapOuterRingMat = new THREE.MeshBasicMaterial({
    color: '#5EC8F2',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const snapOuterRing = new THREE.Mesh(snapOuterGeo, snapOuterRingMat);
  snapOuterRing.renderOrder = 1006;

  const snapInnerGeo = new THREE.RingGeometry(0.022, 0.032, 28);
  const snapInnerRingMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const snapInnerRing = new THREE.Mesh(snapInnerGeo, snapInnerRingMat);
  snapInnerRing.renderOrder = 1007;

  const snapDotGeo = new THREE.SphereGeometry(0.011, 12, 10);
  const snapCenterDotMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const snapCenterDot = new THREE.Mesh(snapDotGeo, snapCenterDotMat);
  snapCenterDot.renderOrder = 1008;

  snapHaloGroup.add(snapOuterRing, snapInnerRing, snapCenterDot);
  root.add(snapHaloGroup);

  const snapTetherPositions = new Float32Array(6);
  const snapTetherPosAttr = new THREE.BufferAttribute(snapTetherPositions, 3);
  const snapTetherGeo = new THREE.BufferGeometry();
  snapTetherGeo.setAttribute('position', snapTetherPosAttr);
  const snapTetherMat = new THREE.LineBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.72,
    depthTest: false,
    depthWrite: false,
  });
  const snapTetherLine = new THREE.Line(snapTetherGeo, snapTetherMat);
  snapTetherLine.frustumCulled = false;
  snapTetherLine.renderOrder = 1005;
  snapTetherLine.visible = false;
  root.add(snapTetherLine);

  // Adjustable Character Body Map / Facial Magnetic Pins overlay (visible in Adjust Pins / Body Map mode)
  const facialPinsGroup = new THREE.Group();
  facialPinsGroup.name = 'FacialMagneticPinsGroup';
  facialPinsGroup.userData._isMarionetteOverlay = true;
  facialPinsGroup.visible = false;
  root.add(facialPinsGroup);

  const facialPins = new Map<StoryContactAnchorId, FacialPinDotVisual>();
  for (const anchorId of ALL_BODY_MAP_ANCHOR_IDS) {
    const def = CONTACT_ANCHOR_BY_ID[anchorId];
    const baseHex = def ? SMART_SNAP_GROUP_COLORS[def.group] : '#FB923C';
    const pinGrp = new THREE.Group();
    pinGrp.name = `FacialPin_${anchorId}`;
    pinGrp.userData._isMarionetteOverlay = true;
    pinGrp.visible = false;

    const dotMat = new THREE.MeshBasicMaterial({
      color: baseHex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    });
    const dotMesh = new THREE.Mesh(sphereGeo, dotMat);
    dotMesh.renderOrder = 1011;

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#431407',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(outerRingGeo, ringMat);
    ringMesh.renderOrder = 1010;

    pinGrp.add(ringMesh, dotMesh);
    facialPinsGroup.add(pinGrp);

    facialPins.set(anchorId, {
      anchorId,
      group: pinGrp,
      dotMesh,
      dotMat,
      ringMesh,
      ringMat,
      worldPos: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(0, 0, 1),
      visible: false,
    });
  }

  // Procedural translucent Ghost Palm silhouette for Adjust Pins contact preview
  const ghostPalmGroup = new THREE.Group();
  ghostPalmGroup.name = 'FacialPinGhostPalm';
  ghostPalmGroup.visible = false;

  const ghostShape = new THREE.Shape();
  ghostShape.moveTo(-0.026, -0.064);
  ghostShape.lineTo(0.026, -0.064);
  ghostShape.quadraticCurveTo(0.042, -0.036, 0.04, 0.016);
  ghostShape.lineTo(0.04, 0.062);
  ghostShape.quadraticCurveTo(0.032, 0.07, 0.023, 0.062);
  ghostShape.lineTo(0.02, 0.084);
  ghostShape.quadraticCurveTo(0.011, 0.092, 0.004, 0.084);
  ghostShape.lineTo(0.001, 0.092);
  ghostShape.quadraticCurveTo(-0.009, 0.1, -0.016, 0.091);
  ghostShape.lineTo(-0.019, 0.08);
  ghostShape.quadraticCurveTo(-0.029, 0.086, -0.034, 0.074);
  ghostShape.lineTo(-0.035, 0.026);
  ghostShape.quadraticCurveTo(-0.054, 0.028, -0.07, 0.015);
  ghostShape.quadraticCurveTo(-0.078, 0.005, -0.064, -0.006);
  ghostShape.quadraticCurveTo(-0.048, -0.018, -0.036, -0.032);
  ghostShape.quadraticCurveTo(-0.032, -0.052, -0.026, -0.064);

  const ghostFillGeo = new THREE.ShapeGeometry(ghostShape, 6);
  const ghostFillMat = new THREE.MeshBasicMaterial({
    color: '#5EC8F2',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const ghostFillMesh = new THREE.Mesh(ghostFillGeo, ghostFillMat);
  ghostFillMesh.renderOrder = 1009;

  const ghostOutlinePoints = ghostShape.getPoints(4);
  const ghostOutlineGeo = new THREE.BufferGeometry().setFromPoints(ghostOutlinePoints);
  const ghostOutlineMat = new THREE.LineBasicMaterial({
    color: '#7DD3FC',
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false,
  });
  const ghostOutlineLoop = new THREE.LineLoop(ghostOutlineGeo, ghostOutlineMat);
  ghostOutlineLoop.renderOrder = 1012;

  const ghostCenterGeo = new THREE.SphereGeometry(0.0065, 10, 8);
  const ghostCenterMat = new THREE.MeshBasicMaterial({
    color: '#FFE082',
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const ghostCenterDot = new THREE.Mesh(ghostCenterGeo, ghostCenterMat);
  ghostCenterDot.renderOrder = 1013;

  const ghostStemGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const ghostStemMat = new THREE.LineBasicMaterial({
    color: '#FFE082',
    transparent: true,
    opacity: 0.88,
    depthTest: false,
    depthWrite: false,
  });
  const ghostClearanceStem = new THREE.Line(ghostStemGeo, ghostStemMat);
  ghostClearanceStem.renderOrder = 1012;

  ghostPalmGroup.add(ghostFillMesh, ghostOutlineLoop, ghostCenterDot, ghostClearanceStem);
  facialPinsGroup.add(ghostPalmGroup);

  const facialPinGhostPalm: FacialPinGhostPalmVisual = {
    group: ghostPalmGroup,
    fillMesh: ghostFillMesh,
    fillMat: ghostFillMat,
    outlineLoop: ghostOutlineLoop,
    outlineMat: ghostOutlineMat,
    centerDot: ghostCenterDot,
    centerDotMat: ghostCenterMat,
    clearanceStem: ghostClearanceStem,
    clearanceStemMat: ghostStemMat,
  };

  const dispose = () => {
    sphereGeo.dispose();
    hitGeo.dispose();
    outerRingGeo.dispose();
    pinRingGeo.dispose();
    hitMat.dispose();
    linkGeo.dispose();
    linkMat.dispose();
    trailGeo.dispose();
    trailMat.dispose();
    beadGeo.dispose();
    beadMat.dispose();
    snapOuterGeo.dispose();
    snapOuterRingMat.dispose();
    snapInnerGeo.dispose();
    snapInnerRingMat.dispose();
    snapDotGeo.dispose();
    snapCenterDotMat.dispose();
    snapTetherGeo.dispose();
    snapTetherMat.dispose();
    ghostFillGeo.dispose();
    ghostFillMat.dispose();
    ghostOutlineGeo.dispose();
    ghostOutlineMat.dispose();
    ghostCenterGeo.dispose();
    ghostCenterMat.dispose();
    ghostStemGeo.dispose();
    ghostStemMat.dispose();
    dots.forEach((d) => {
      d.dotMat.dispose();
      d.outerRingMat.dispose();
      d.pinRingMat.dispose();
    });
    facialPins.forEach((p) => {
      p.dotMat.dispose();
      p.ringMat.dispose();
    });
  };

  return {
    root,
    dots,
    hitMeshes,
    linkLines,
    linkPosAttr,
    linkColorAttr,
    trailLine,
    trailPosAttr,
    trailBeads,
    maxTrailBeads: MAX_TRAIL_BEADS,
    snapHaloGroup,
    snapOuterRing,
    snapOuterRingMat,
    snapInnerRing,
    snapInnerRingMat,
    snapCenterDot,
    snapCenterDotMat,
    snapTetherLine,
    snapTetherPosAttr,
    snapTetherMat,
    facialPinsGroup,
    facialPins,
    facialPinGhostPalm,
    dispose,
  };
}

// Module-scope zero-GC scratch objects
const _camQuat = new THREE.Quaternion();
const _baseLinkCol = new THREE.Color('#6FA884');
const _hiLinkCol = new THREE.Color('#F3C454');
const _beadMat4 = new THREE.Matrix4();
const _beadPos = new THREE.Vector3();
const _beadScale = new THREE.Vector3(1, 1, 1);
const _beadQuat = new THREE.Quaternion();
const _trailP0 = new THREE.Vector3();
const _trailP1 = new THREE.Vector3();
const _trailEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _trailQuat = new THREE.Quaternion();
const _ghostBasisX = new THREE.Vector3();
const _ghostBasisY = new THREE.Vector3();
const _ghostBasisZ = new THREE.Vector3();
const _ghostRefUp = new THREE.Vector3();
const _ghostMat4 = new THREE.Matrix4();

/**
 * Syncs all 13 Marionette joint dots, camera-facing rings, pinned halos, and hover-highlighted
 * bone links to the character's live evaluated skeleton every frame (zero allocations).
 */
export function syncMarionetteOverlayRig(options: {
  rig: MarionetteOverlayRig;
  visible: boolean;
  camera: THREE.Camera;
  resolveBoneWorldPos: (role: RigBoneRole, out: THREE.Vector3) => boolean;
  hoveredPart: StoryPuppetPartId | null;
  selectedPart: StoryPuppetPartId | null;
  draggingPart: StoryPuppetPartId | null;
  pinnedLimbs: Partial<Record<StoryLimbPinId, StoryLimbPinState>>;
  visualStyle?: 'livePoser' | 'controllerFaint';
}): void {
  const {
    rig,
    visible,
    camera,
    resolveBoneWorldPos,
    hoveredPart,
    selectedPart,
    draggingPart,
    pinnedLimbs,
    visualStyle = 'livePoser',
  } = options;

  rig.root.visible = visible;
  if (!visible) return;

  const isFaint = visualStyle === 'controllerFaint';
  camera.getWorldQuaternion(_camQuat);

  const focusPart = draggingPart ?? hoveredPart ?? selectedPart;
  const focusDef = focusPart
    ? MARIONETTE_DOT_DEFS.find((d) => d.partId === focusPart) ?? null
    : null;
  const highlightSet = focusDef ? focusDef.chainHighlight : null;

  rig.dots.forEach((dot) => {
    const ok = resolveBoneWorldPos(dot.def.role, dot.worldPos);
    dot.visible = ok;
    dot.group.visible = ok;
    if (!ok) return;

    dot.group.position.copy(dot.worldPos);
    // Billboard outer rings toward camera for razor-sharp visual clarity at any angle
    dot.outerRing.quaternion.copy(_camQuat);
    dot.pinRing.quaternion.copy(_camQuat);

    const orthoCam = camera as THREE.OrthographicCamera;
    const dist = orthoCam.isOrthographicCamera
      ? Math.max(0.5, ((orthoCam.top - orthoCam.bottom) / Math.max(0.05, orthoCam.zoom)) * 1.15)
      : Math.max(0.6, camera.position.distanceTo(dot.worldPos));
    const camScale = THREE.MathUtils.clamp(dist * 0.24, 0.45, 2.2);

    const isDragging = draggingPart === dot.def.partId;
    const isHovered = hoveredPart === dot.def.partId;
    const isSelected = selectedPart === dot.def.partId;
    const isInChain = Boolean(highlightSet && highlightSet.includes(dot.def.partId));
    const isPinned = Boolean(dot.def.pinId && pinnedLimbs[dot.def.pinId]?.pinned);

    const styleScale = isFaint ? (isHovered ? 0.92 : isSelected ? 0.85 : 0.62) : 1.0;
    const radiusBoost = isDragging ? 1.38 : isHovered ? 1.24 : isSelected ? 1.15 : 1.0;
    dot.group.scale.setScalar(dot.def.baseRadius * camScale * radiusBoost * styleScale);

    // Pin anchor halo ring
    dot.pinRing.visible = isPinned && (!isFaint || isHovered || isSelected);

    // Color & opacity signaling
    if (isFaint) {
      if (isHovered) {
        dot.dotMat.color.set('#F3C454');
        dot.dotMat.opacity = 0.88;
        dot.outerRingMat.color.set('#FFFFFF');
        dot.outerRingMat.opacity = 0.72;
      } else if (isSelected) {
        dot.dotMat.color.set('#F3C454');
        dot.dotMat.opacity = 0.72;
        dot.outerRingMat.color.set('#F3C454');
        dot.outerRingMat.opacity = 0.45;
      } else {
        dot.dotMat.color.set(getMarionetteDotBaseColor(dot.def));
        dot.dotMat.opacity = 0.24;
        dot.outerRingMat.color.set('#0B1A11');
        dot.outerRingMat.opacity = 0.18;
      }
    } else if (isDragging) {
      dot.dotMat.color.set('#FFE082');
      dot.dotMat.opacity = 1.0;
      dot.outerRingMat.color.set('#F3C454');
      dot.outerRingMat.opacity = 0.95;
    } else if (isHovered || isSelected) {
      dot.dotMat.color.set('#F3C454');
      dot.dotMat.opacity = 0.98;
      dot.outerRingMat.color.set('#FFFFFF');
      dot.outerRingMat.opacity = 0.85;
    } else if (isPinned) {
      const pCol = dot.def.pinId === 'leftFoot' || dot.def.pinId === 'rightFoot' ? '#2BB673' : '#F3C454';
      dot.dotMat.color.set(pCol);
      dot.dotMat.opacity = 0.96;
      dot.outerRingMat.color.set('#0B1A11');
      dot.outerRingMat.opacity = 0.82;
    } else if (isInChain) {
      dot.dotMat.color.set('#D6F0DD');
      dot.dotMat.opacity = 0.9;
      dot.outerRingMat.color.set('#2A4E38');
      dot.outerRingMat.opacity = 0.75;
    } else {
      dot.dotMat.color.set(getMarionetteDotBaseColor(dot.def));
      dot.dotMat.opacity = draggingPart ? 0.36 : 0.88;
      dot.outerRingMat.color.set('#0B1A11');
      dot.outerRingMat.opacity = draggingPart ? 0.3 : 0.74;
    }
  });

  // Update subtle skeleton link lines (whisper-faint in controller mode so character stays unobstructed)
  const linkMat = rig.linkLines.material as THREE.LineBasicMaterial;
  linkMat.opacity = isFaint ? 0.1 : 0.42;

  let vertIdx = 0;
  for (let i = 0; i < MARIONETTE_BONE_LINKS.length; i++) {
    const [aId, bId] = MARIONETTE_BONE_LINKS[i];
    const dotA = rig.dots.get(aId);
    const dotB = rig.dots.get(bId);
    if (dotA?.visible && dotB?.visible) {
      rig.linkPosAttr.setXYZ(vertIdx, dotA.worldPos.x, dotA.worldPos.y, dotA.worldPos.z);
      rig.linkPosAttr.setXYZ(vertIdx + 1, dotB.worldPos.x, dotB.worldPos.y, dotB.worldPos.z);
      const isHi = Boolean(
        !isFaint && highlightSet && highlightSet.includes(aId) && highlightSet.includes(bId)
      );
      const col = isHi ? _hiLinkCol : _baseLinkCol;
      rig.linkColorAttr.setXYZ(vertIdx, col.r, col.g, col.b);
      rig.linkColorAttr.setXYZ(vertIdx + 1, col.r, col.g, col.b);
    } else {
      rig.linkPosAttr.setXYZ(vertIdx, 0, 0, 0);
      rig.linkPosAttr.setXYZ(vertIdx + 1, 0, 0, 0);
    }
    vertIdx += 2;
  }
  rig.linkPosAttr.needsUpdate = true;
  rig.linkColorAttr.needsUpdate = true;
}

const _pickProj = new THREE.Vector3();

/**
 * Picks the exact visible Marionette/Controller dot closest to the pointer in 2D screen pixels.
 * Prevents large overlapping 3D hit spheres from stealing clicks based on Z-depth.
 */
export function pickClosestMarionetteDotScreenSpace(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  camera: THREE.Camera,
  rig: MarionetteOverlayRig,
  maxRadiusPx = 22
): StoryPuppetPartId | null {
  if (!rig.root.visible || rect.width <= 1 || rect.height <= 1) return null;
  const maxDistSq = maxRadiusPx * maxRadiusPx;
  let bestPart: StoryPuppetPartId | null = null;
  let bestScore = Infinity;

  rig.dots.forEach((dot) => {
    if (!dot.visible || !dot.group.visible) return;
    _pickProj.copy(dot.worldPos).project(camera);
    // Skip dots behind the camera clip plane
    if (_pickProj.z < -1 || _pickProj.z > 1) return;
    const sx = rect.left + (_pickProj.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (-_pickProj.y * 0.5 + 0.5) * rect.height;
    const dx = sx - clientX;
    const dy = sy - clientY;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxDistSq) return;
    // Slight preference for dots closer to camera only when screen-space pixels are nearly identical
    const score = distSq + _pickProj.z * 2.5;
    if (score < bestScore) {
      bestScore = score;
      bestPart = dot.def.partId;
    }
  });

  return bestPart;
}

/**
 * Syncs adjustable Character Body Map / Facial magnetic pin dots in 3D (zero GC).
 * Filters visible pins to `visibleZone` (default `'headFace'`) so the 3D viewport stays clean.
 */
export function syncFacialPinOverlay(options: {
  rig: MarionetteOverlayRig;
  visible: boolean;
  camera: THREE.Camera;
  resolveBoneWorldPos: (role: RigBoneRole, out: THREE.Vector3) => boolean;
  resolvePalmWorldPos?: (side: 'left' | 'right', out: THREE.Vector3) => boolean;
  charForwardWorld: THREE.Vector3;
  charRightWorld: THREE.Vector3;
  charUpWorld: THREE.Vector3;
  charScale: number;
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  anchorNormals?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  bridgedAnchorIds?: ReadonlySet<StoryContactAnchorId>;
  selectedAnchor: StoryContactAnchorId | null;
  hoveredAnchor: StoryContactAnchorId | null;
  draggingAnchor: StoryContactAnchorId | null;
  mirrorPaired?: boolean;
  showGhostPalmPreview?: boolean;
  visibleZone?: StoryBodyMapZoneId | 'all';
}): void {
  const {
    rig,
    visible,
    camera,
    resolveBoneWorldPos,
    resolvePalmWorldPos,
    charForwardWorld,
    charRightWorld,
    charUpWorld,
    charScale,
    anchorOffsets,
    anchorNormals,
    bridgedAnchorIds,
    selectedAnchor,
    hoveredAnchor,
    draggingAnchor,
    mirrorPaired = true,
    showGhostPalmPreview = true,
    visibleZone = 'headFace',
  } = options;

  rig.facialPinsGroup.visible = visible;
  if (!visible) {
    rig.facialPinGhostPalm.group.visible = false;
    return;
  }

  camera.getWorldQuaternion(_camQuat);
  const focusAnchor = draggingAnchor ?? hoveredAnchor ?? selectedAnchor;
  const mirroredFocus =
    mirrorPaired && focusAnchor ? getOppositeContactAnchorId(focusAnchor) : null;

  rig.facialPins.forEach((pin) => {
    const inZone =
      visibleZone === 'all' ||
      getBodyMapZoneForAnchor(pin.anchorId) === visibleZone ||
      pin.anchorId === selectedAnchor ||
      pin.anchorId === draggingAnchor;
    if (!inZone) {
      pin.visible = false;
      pin.group.visible = false;
      return;
    }

    const ok = resolveContactAnchorWorld(
      pin.anchorId,
      resolveBoneWorldPos,
      charForwardWorld,
      charRightWorld,
      charUpWorld,
      charScale,
      pin.worldPos,
      pin.worldNormal,
      resolvePalmWorldPos,
      anchorOffsets,
      anchorNormals
    );
    pin.visible = ok;
    pin.group.visible = ok;
    if (!ok) return;

    pin.group.position.copy(pin.worldPos);
    pin.ringMesh.quaternion.copy(_camQuat);

    const orthoPinCam = camera as THREE.OrthographicCamera;
    const dist = orthoPinCam.isOrthographicCamera
      ? Math.max(0.45, ((orthoPinCam.top - orthoPinCam.bottom) / Math.max(0.05, orthoPinCam.zoom)) * 1.15)
      : Math.max(0.45, camera.position.distanceTo(pin.worldPos));
    const camScale = THREE.MathUtils.clamp(dist * 0.2, 0.42, 2.0);
    const isDragging = draggingAnchor === pin.anchorId;
    const isHovered = hoveredAnchor === pin.anchorId;
    const isSelected = selectedAnchor === pin.anchorId;
    const isMirroredTwin =
      Boolean(mirroredFocus && mirroredFocus !== focusAnchor && pin.anchorId === mirroredFocus);
    const isBridged = Boolean(bridgedAnchorIds?.has(pin.anchorId));
    const hasCustom = Boolean(anchorOffsets?.[pin.anchorId]);

    const boost = isDragging ? 1.42 : isHovered || isSelected ? 1.24 : isMirroredTwin ? 1.12 : 0.92;
    pin.group.scale.setScalar(0.014 * camScale * boost);

    // Warm Red / Yellow / Orange pin palette (clearly distinct from blue/green bone dots)
    if (isDragging) {
      pin.dotMat.color.set('#FDE047');
      pin.dotMat.opacity = 1.0;
      pin.ringMat.color.set('#FFFFFF');
      pin.ringMat.opacity = 0.98;
    } else if (isSelected || isHovered) {
      pin.dotMat.color.set('#FACC15');
      pin.dotMat.opacity = 0.98;
      pin.ringMat.color.set('#FFFFFF');
      pin.ringMat.opacity = 0.94;
    } else if (isMirroredTwin) {
      pin.dotMat.color.set('#FB923C');
      pin.dotMat.opacity = 0.96;
      pin.ringMat.color.set('#FEF08A');
      pin.ringMat.opacity = 0.9;
    } else if (hasCustom) {
      pin.dotMat.color.set('#EF4444');
      pin.dotMat.opacity = 0.95;
      pin.ringMat.color.set('#7F1D1D');
      pin.ringMat.opacity = 0.88;
    } else if (isBridged) {
      pin.dotMat.color.set('#F97316');
      pin.dotMat.opacity = 0.93;
      pin.ringMat.color.set('#7C2D12');
      pin.ringMat.opacity = 0.86;
    } else {
      pin.dotMat.color.set('#FB923C');
      pin.dotMat.opacity = draggingAnchor ? 0.44 : 0.84;
      pin.ringMat.color.set('#431407');
      pin.ringMat.opacity = draggingAnchor ? 0.34 : 0.75;
    }
  });

  // Sync temporary Ghost Palm Contact Preview at the exact palm-kiss distance from the focused facial pin
  const ghost = rig.facialPinGhostPalm;
  const focusPin = focusAnchor ? rig.facialPins.get(focusAnchor) : null;
  if (!showGhostPalmPreview || !focusPin || !focusPin.visible) {
    ghost.group.visible = false;
    return;
  }

  const focusDef = CONTACT_ANCHOR_BY_ID[focusPin.anchorId];
  const clearanceMeters = focusDef?.clearanceMeters ?? 0.034;
  const s = Math.max(0.25, charScale || 1);

  _ghostBasisZ.copy(focusPin.worldNormal);
  if (_ghostBasisZ.lengthSq() < 1e-5) {
    _ghostBasisZ.copy(charForwardWorld).normalize();
  } else {
    _ghostBasisZ.normalize();
  }

  // Place palm center at pinPos + normal * clearanceMeters * s so user sees exact surface-kiss distance
  ghost.group.position
    .copy(focusPin.worldPos)
    .addScaledVector(_ghostBasisZ, clearanceMeters * s);

  if (Math.abs(_ghostBasisZ.dot(charUpWorld)) > 0.9) {
    _ghostRefUp.copy(charForwardWorld).negate();
  } else {
    _ghostRefUp.copy(charUpWorld);
  }
  _ghostBasisY
    .copy(_ghostRefUp)
    .addScaledVector(_ghostBasisZ, -_ghostRefUp.dot(_ghostBasisZ));
  if (_ghostBasisY.lengthSq() < 1e-5) {
    _ghostBasisY.copy(charRightWorld);
  } else {
    _ghostBasisY.normalize();
  }
  _ghostBasisX.crossVectors(_ghostBasisY, _ghostBasisZ).normalize();
  _ghostBasisY.crossVectors(_ghostBasisZ, _ghostBasisX).normalize();

  _ghostMat4.makeBasis(_ghostBasisX, _ghostBasisY, _ghostBasisZ);
  ghost.group.quaternion.setFromRotationMatrix(_ghostMat4);

  const handedSign = focusDef?.side === 'left' ? -1 : 1;
  ghost.group.scale.set(handedSign * s, s, s);
  ghost.clearanceStem.scale.set(1, 1, clearanceMeters);

  const isDragActive = Boolean(draggingAnchor);
  ghost.fillMat.color.set(isDragActive ? '#FFE082' : '#5EC8F2');
  ghost.fillMat.opacity = isDragActive ? 0.28 : 0.19;
  ghost.outlineMat.color.set(isDragActive ? '#FFE082' : '#7DD3FC');
  ghost.outlineMat.opacity = isDragActive ? 0.95 : 0.8;
  ghost.group.visible = true;
}

/**
 * Picks the exact visible Facial Magnetic Pin closest to the pointer in 2D screen pixels.
 */
export function pickClosestFacialPinScreenSpace(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  camera: THREE.Camera,
  rig: MarionetteOverlayRig,
  maxRadiusPx = 22
): StoryContactAnchorId | null {
  if (!rig.root.visible || !rig.facialPinsGroup.visible || rect.width <= 1 || rect.height <= 1) {
    return null;
  }
  const maxDistSq = maxRadiusPx * maxRadiusPx;
  let bestAnchor: StoryContactAnchorId | null = null;
  let bestScore = Infinity;

  rig.facialPins.forEach((pin) => {
    if (!pin.visible || !pin.group.visible) return;
    _pickProj.copy(pin.worldPos).project(camera);
    if (_pickProj.z < -1 || _pickProj.z > 1) return;
    const sx = rect.left + (_pickProj.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (-_pickProj.y * 0.5 + 0.5) * rect.height;
    const dx = sx - clientX;
    const dy = sy - clientY;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxDistSq) return;
    const score = distSq + _pickProj.z * 2.5;
    if (score < bestScore) {
      bestScore = score;
      bestAnchor = pin.anchorId;
    }
  });

  return bestAnchor;
}

const _snapZAxis = new THREE.Vector3(0, 0, 1);
const _snapQuat = new THREE.Quaternion();
const _snapNormSafe = new THREE.Vector3();

/**
 * Updates the calm static Smart Snap target halo ring flush to the target's surface normal
 * and shows a subtle magnetic tether while dragging inside capture range (zero allocations).
 */
export function syncSmartSnapPreview(
  rig: MarionetteOverlayRig,
  preview: {
    visible: boolean;
    position: THREE.Vector3;
    normal: THREE.Vector3;
    proximity: number;
    active: boolean;
    tetherFrom?: THREE.Vector3 | null;
    colorHex?: string;
  } | null
): void {
  if (!preview || !preview.visible) {
    rig.snapHaloGroup.visible = false;
    rig.snapTetherLine.visible = false;
    return;
  }

  rig.snapHaloGroup.visible = true;
  rig.snapHaloGroup.position.copy(preview.position);

  _snapNormSafe.copy(preview.normal);
  if (_snapNormSafe.lengthSq() < 1e-5) {
    _snapNormSafe.set(0, 0, 1);
  } else {
    _snapNormSafe.normalize();
  }
  _snapQuat.setFromUnitVectors(_snapZAxis, _snapNormSafe);
  rig.snapHaloGroup.quaternion.copy(_snapQuat);

  const p = THREE.MathUtils.clamp(preview.proximity, 0, 1);
  const scale = preview.active ? 0.85 + (1 - p) * 0.45 : 0.92;
  rig.snapOuterRing.scale.setScalar(scale);
  rig.snapInnerRing.scale.setScalar(preview.active ? 1.0 + p * 0.18 : 0.82);

  const ringColor = preview.colorHex ?? (preview.active ? '#F3C454' : '#5EC8F2');
  rig.snapOuterRingMat.color.set(ringColor);
  rig.snapOuterRingMat.opacity = preview.active ? 0.45 + p * 0.5 : 0.34;
  rig.snapInnerRingMat.color.set(preview.active ? '#FFE082' : ringColor);
  rig.snapInnerRingMat.opacity = preview.active ? 0.65 + p * 0.35 : 0.5;
  rig.snapCenterDotMat.color.set(preview.active ? '#FFE082' : ringColor);
  rig.snapCenterDotMat.opacity = preview.active ? 0.96 : 0.72;

  if (preview.active && preview.tetherFrom) {
    rig.snapTetherPosAttr.setXYZ(0, preview.tetherFrom.x, preview.tetherFrom.y, preview.tetherFrom.z);
    rig.snapTetherPosAttr.setXYZ(1, preview.position.x, preview.position.y, preview.position.z);
    rig.snapTetherPosAttr.needsUpdate = true;
    rig.snapTetherMat.color.set(ringColor);
    rig.snapTetherMat.opacity = 0.25 + p * 0.55;
    rig.snapTetherLine.visible = true;
  } else {
    rig.snapTetherLine.visible = false;
  }
}

/**
 * Estimates a specific joint's approximate world position at a given keyframe so we can
 * draw an informative 3D Motion Trail + keyframe beads for ANY selected/hovered Marionette joint
 * (hips, head, left/right hand, left/right foot).
 */
function estimateJointWorldPosAtKeyframe(
  kf: {
    position: [number, number, number];
    rotationDeg: [number, number, number];
    scale: [number, number, number];
    puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  },
  partId: StoryPuppetPartId,
  out: THREE.Vector3
): THREE.Vector3 {
  const sx = kf.scale?.[0] ?? 1;
  const sy = kf.scale?.[1] ?? 1;
  const sz = kf.scale?.[2] ?? 1;
  _trailEuler.set(
    THREE.MathUtils.degToRad(kf.rotationDeg?.[0] ?? 0),
    THREE.MathUtils.degToRad(kf.rotationDeg?.[1] ?? 0),
    THREE.MathUtils.degToRad(kf.rotationDeg?.[2] ?? 0),
    'YXZ'
  );
  _trailQuat.setFromEuler(_trailEuler);

  const pose = kf.puppetPose;
  const hipOffX = (pose?.hips?.offsetX ?? 0) + (pose?.torso?.offsetX ?? 0);
  const hipOffY = (pose?.hips?.offsetY ?? 0) + (pose?.torso?.offsetY ?? 0);
  const hipOffZ = (pose?.hips?.offsetZ ?? 0) + (pose?.torso?.offsetZ ?? 0);
  const torsoRx = THREE.MathUtils.degToRad((pose?.torso?.rxDeg ?? 0) + (pose?.chest?.rxDeg ?? 0) * 0.6);
  const torsoRy = THREE.MathUtils.degToRad((pose?.torso?.ryDeg ?? 0) + (pose?.chest?.ryDeg ?? 0) * 0.6);
  const torsoRz = THREE.MathUtils.degToRad((pose?.torso?.rzDeg ?? 0) + (pose?.chest?.rzDeg ?? 0) * 0.6);

  const hipX = hipOffX;
  const hipY = Math.max(0.22, 0.92 + hipOffY);
  const hipZ = hipOffZ;

  const chestX = hipX - Math.sin(torsoRz) * 0.44;
  const chestY = hipY + Math.cos(torsoRx) * Math.cos(torsoRz) * 0.44;
  const chestZ = hipZ + Math.sin(torsoRx) * 0.44;

  let lx = hipX;
  let ly = hipY;
  let lz = hipZ;

  if (partId === 'head' || partId === 'neck') {
    lx = chestX - Math.sin(torsoRz) * 0.28;
    ly = chestY + Math.cos(torsoRx) * 0.28;
    lz = chestZ + Math.sin(torsoRx) * 0.28;
  } else if (partId === 'chest' || partId === 'torso') {
    lx = chestX;
    ly = chestY;
    lz = chestZ;
  } else if (partId === 'leftHand' || partId === 'leftLowerArm' || partId === 'leftArm') {
    const side = 1;
    const shX = chestX + Math.cos(torsoRy) * 0.2 * side;
    const shY = chestY - 0.04;
    const shZ = chestZ - Math.sin(torsoRy) * 0.2 * side;
    const aRx = THREE.MathUtils.degToRad(pose?.leftArm?.rxDeg ?? 0);
    const aRz = THREE.MathUtils.degToRad(pose?.leftArm?.rzDeg ?? 0);
    const fRx = THREE.MathUtils.degToRad(pose?.leftLowerArm?.rxDeg ?? 0);
    const len = partId === 'leftLowerArm' ? 0.28 : 0.54;
    const effRx = aRx + (partId === 'leftHand' ? fRx * 0.55 : 0);
    lx = shX + Math.sin(aRz) * len * side + 0.06 * side;
    ly = shY - Math.cos(effRx) * Math.cos(aRz) * len;
    lz = shZ - Math.sin(effRx) * len;
  } else if (partId === 'rightHand' || partId === 'rightLowerArm' || partId === 'rightArm') {
    const side = -1;
    const shX = chestX + Math.cos(torsoRy) * 0.2 * side;
    const shY = chestY - 0.04;
    const shZ = chestZ - Math.sin(torsoRy) * 0.2 * side;
    const aRx = THREE.MathUtils.degToRad(pose?.rightArm?.rxDeg ?? 0);
    const aRz = THREE.MathUtils.degToRad(pose?.rightArm?.rzDeg ?? 0);
    const fRx = THREE.MathUtils.degToRad(pose?.rightLowerArm?.rxDeg ?? 0);
    const len = partId === 'rightLowerArm' ? 0.28 : 0.54;
    const effRx = aRx + (partId === 'rightHand' ? fRx * 0.55 : 0);
    lx = shX + Math.sin(aRz) * len * side + 0.06 * side;
    ly = shY - Math.cos(effRx) * Math.cos(aRz) * len;
    lz = shZ - Math.sin(effRx) * len;
  } else if (partId === 'leftFoot' || partId === 'leftLowerLeg' || partId === 'leftLeg') {
    const lRx = THREE.MathUtils.degToRad(pose?.leftLeg?.rxDeg ?? 0);
    const kRx = THREE.MathUtils.degToRad(pose?.leftLowerLeg?.rxDeg ?? 0);
    const len = partId === 'leftLowerLeg' ? 0.42 : 0.84;
    lx = hipX + 0.11;
    ly = Math.max(0.05, hipY - Math.cos(lRx) * len + Math.max(0, Math.sin(kRx) * 0.14));
    lz = hipZ - Math.sin(lRx) * len * 0.72;
  } else if (partId === 'rightFoot' || partId === 'rightLowerLeg' || partId === 'rightLeg') {
    const rRx = THREE.MathUtils.degToRad(pose?.rightLeg?.rxDeg ?? 0);
    const kRx = THREE.MathUtils.degToRad(pose?.rightLowerLeg?.rxDeg ?? 0);
    const len = partId === 'rightLowerLeg' ? 0.42 : 0.84;
    lx = hipX - 0.11;
    ly = Math.max(0.05, hipY - Math.cos(rRx) * len + Math.max(0, Math.sin(kRx) * 0.14));
    lz = hipZ - Math.sin(rRx) * len * 0.72;
  }

  out.set(lx * sx, ly * sy, lz * sz).applyQuaternion(_trailQuat);
  out.x += kf.position[0];
  out.y += kf.position[1];
  out.z += kf.position[2];
  return out;
}

/**
 * Updates the per-joint 3D Motion Trail + keyframe beads in the Marionette overlay.
 */
export function updateMarionetteJointTrail(
  rig: MarionetteOverlayRig,
  keyframes: StorySceneKeyframe[] | undefined,
  partId: StoryPuppetPartId,
  visible: boolean
): void {
  if (!visible || !keyframes || keyframes.length < 2) {
    rig.trailLine.visible = false;
    rig.trailBeads.visible = false;
    return;
  }
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const sampleCount = Math.min(MAX_TRAIL_SAMPLES, Math.max(12, sorted.length * 8));
  const tMin = sorted[0].time;
  const tMax = sorted[sorted.length - 1].time;
  if (tMax - tMin < 1e-4) {
    rig.trailLine.visible = false;
    rig.trailBeads.visible = false;
    return;
  }

  for (let i = 0; i < sampleCount; i++) {
    const u = i / (sampleCount - 1);
    const t = tMin + (tMax - tMin) * u;
    let idx = 0;
    while (idx < sorted.length - 2 && sorted[idx + 1].time < t) idx++;
    const k0 = sorted[idx];
    const k1 = sorted[Math.min(sorted.length - 1, idx + 1)];
    const span = Math.max(1e-4, k1.time - k0.time);
    const alpha = THREE.MathUtils.clamp((t - k0.time) / span, 0, 1);
    const smooth = alpha * alpha * (3 - 2 * alpha);

    estimateJointWorldPosAtKeyframe(k0, partId, _trailP0);
    estimateJointWorldPosAtKeyframe(k1, partId, _trailP1);
    _trailP0.lerp(_trailP1, smooth);
    rig.trailPosAttr.setXYZ(i, _trailP0.x, _trailP0.y, _trailP0.z);
  }
  rig.trailPosAttr.needsUpdate = true;
  rig.trailLine.geometry.setDrawRange(0, sampleCount);
  rig.trailLine.visible = true;

  const beadCount = Math.min(rig.maxTrailBeads, sorted.length);
  for (let i = 0; i < beadCount; i++) {
    const kf = sorted[Math.floor((i * (sorted.length - 1)) / Math.max(1, beadCount - 1))];
    estimateJointWorldPosAtKeyframe(kf, partId, _beadPos);
    _beadMat4.compose(_beadPos, _beadQuat, _beadScale);
    rig.trailBeads.setMatrixAt(i, _beadMat4);
  }
  rig.trailBeads.count = beadCount;
  rig.trailBeads.instanceMatrix.needsUpdate = true;
  rig.trailBeads.visible = beadCount > 0;
}

/**
 * Full-Body Reach Coupling for Marionette Drag-to-Pose:
 * Computes organic spine/chest/clavicle/hip follow-through when pulling a Hand, Head, or Chest
 * so the whole upper body flows smoothly into a reach instead of locking at a stiff shoulder.
 */
export interface FullBodyReachInput {
  draggedPart: StoryPuppetPartId;
  targetCharPos: THREE.Vector3;
  startCharPos: THREE.Vector3;
  shoulderCharPos?: THREE.Vector3;
  maxArmReach?: number;
  startPoseMap?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  clamped?: boolean;
}

export interface FullBodyReachResult {
  patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
  /** Approximate shift in character-space applied to the shoulder by the spine/hip follow-through */
  shoulderShiftChar: THREE.Vector3;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function clampPartAngles(
  partId: StoryPuppetPartId,
  rx: number,
  ry: number,
  rz: number,
  clamped: boolean
): { rxDeg: number; ryDeg: number; rzDeg: number } {
  const def = STORY_PUPPET_PARTS.find((p) => p.id === partId);
  if (!def || !clamped) {
    return { rxDeg: r1(rx), ryDeg: r1(ry), rzDeg: r1(rz) };
  }
  return {
    rxDeg: r1(THREE.MathUtils.clamp(rx, def.limitsDeg.rx[0], def.limitsDeg.rx[1])),
    ryDeg: r1(THREE.MathUtils.clamp(ry, def.limitsDeg.ry[0], def.limitsDeg.ry[1])),
    rzDeg: r1(THREE.MathUtils.clamp(rz, def.limitsDeg.rz[0], def.limitsDeg.rz[1])),
  };
}

export function computeMarionetteFullBodyReachPatch(
  input: FullBodyReachInput
): FullBodyReachResult {
  const {
    draggedPart,
    targetCharPos,
    startCharPos,
    shoulderCharPos,
    maxArmReach = 0.56,
    startPoseMap,
    clamped = true,
  } = input;

  const patch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>> = {};
  const shoulderShiftChar = new THREE.Vector3(0, 0, 0);

  const deltaX = targetCharPos.x - startCharPos.x;
  const deltaY = targetCharPos.y - startCharPos.y;
  const deltaZ = targetCharPos.z - startCharPos.z;

  const baseOf = (id: StoryPuppetPartId): StoryPuppetJointPose => ({
    ...EMPTY_PUPPET_JOINT_POSE,
    ...(startPoseMap?.[id] ?? {}),
  });

  // 1) Hand pull -> natural clavicle, chest twist/lean, torso follow, and gentle hip shift on overreach
  if ((draggedPart === 'leftHand' || draggedPart === 'rightHand') && shoulderCharPos) {
    const hipsBase = baseOf('hips');
    const isLyingOrReclined =
      Math.abs(hipsBase.rxDeg) >= 32 || Math.abs(hipsBase.rzDeg) >= 32;
    const isLeft = draggedPart === 'leftHand';
    const sideSign = isLeft ? 1 : -1;
    const toTargetX = targetCharPos.x - shoulderCharPos.x;
    const toTargetY = targetCharPos.y - shoulderCharPos.y;
    const toTargetZ = targetCharPos.z - shoulderCharPos.z;
    const dist = Math.hypot(toTargetX, toTargetY, toTargetZ);
    const reachRatio = dist / Math.max(0.25, maxArmReach);

    // When lying on the back/stomach/side, the pelvis and spine rest grounded on the floor:
    // never clamp hips back into standing limits or shift the torso upward off the ground.
    if (isLyingOrReclined) {
      return { patch, shoulderShiftChar };
    }

    // Smooth engagement ramp: subtle follow above 45% reach, full spine pull above 82% reach
    const softFollow = THREE.MathUtils.clamp((reachRatio - 0.45) / 0.55, 0, 1);
    const overreach = Math.max(0, dist - maxArmReach * 0.86);
    const overFactor = THREE.MathUtils.clamp(overreach / 0.42, 0, 1);

    // Direction of reach relative to shoulder
    const dirX = dist > 1e-4 ? toTargetX / dist : 0;
    const dirY = dist > 1e-4 ? toTargetY / dist : 0;
    const dirZ = dist > 1e-4 ? toTargetZ / dist : 0;

    // Clavicle protraction & elevation
    const clavId: StoryPuppetPartId = isLeft ? 'leftShoulder' : 'rightShoulder';
    const clavBase = baseOf(clavId);
    const liftClav = THREE.MathUtils.clamp((toTargetY - 0.02) / 0.42, -0.35, 1);
    const clavRz = clavBase.rzDeg + liftClav * 18 * sideSign;
    const clavRy = clavBase.ryDeg - dirZ * (10 * softFollow + 12 * overFactor) * sideSign;
    const clavRx = clavBase.rxDeg - Math.max(0, liftClav) * 6;
    patch[clavId] = clampPartAngles(clavId, clavRx, clavRy, clavRz, clamped);

    // Chest + Torso twist & lean into the reach
    const chestBase = baseOf('chest');
    const torsoBase = baseOf('torso');
    const pullAmt = softFollow * 0.32 + overFactor * 0.85;

    // Forward/back pitch (reaching forward -> positive torso rxDeg; reaching behind -> subtle lean back)
    const leanPitchDeg = THREE.MathUtils.clamp(
      (deltaZ * 38 + dirZ * 18 * overFactor) * pullAmt,
      -26,
      36
    );
    // Twist toward/away from reach (reaching right hand forward twists chest left = +ry, reaching behind twists right)
    const twistYawDeg = THREE.MathUtils.clamp(
      (-deltaZ * 32 * sideSign - deltaX * 26) * pullAmt,
      -34,
      34
    );
    // Side lean toward reach
    const sideRollDeg = THREE.MathUtils.clamp(
      (-deltaX * 28 - Math.max(0, -dirY) * 8 * sideSign * overFactor) * pullAmt,
      -24,
      24
    );

    if (pullAmt > 0.02) {
      patch.chest = clampPartAngles(
        'chest',
        chestBase.rxDeg + leanPitchDeg * 0.52,
        chestBase.ryDeg + twistYawDeg * 0.58,
        chestBase.rzDeg + sideRollDeg * 0.52,
        clamped
      );
      patch.torso = clampPartAngles(
        'torso',
        torsoBase.rxDeg + leanPitchDeg * 0.48,
        torsoBase.ryDeg + twistYawDeg * 0.42,
        torsoBase.rzDeg + sideRollDeg * 0.48,
        clamped
      );

      // Estimate how much the shoulder moves in character space due to spine lean/twist so 2-bone IK stays accurate
      const pitchRad = THREE.MathUtils.degToRad(leanPitchDeg);
      const yawRad = THREE.MathUtils.degToRad(twistYawDeg);
      const rollRad = THREE.MathUtils.degToRad(sideRollDeg);
      const spineLen = 0.44;
      const shoulderHalfW = 0.2;
      shoulderShiftChar.set(
        -Math.sin(rollRad) * spineLen + (Math.cos(yawRad) - 1) * shoulderHalfW * sideSign,
        (Math.cos(pitchRad) * Math.cos(rollRad) - 1) * spineLen,
        Math.sin(pitchRad) * spineLen - Math.sin(yawRad) * shoulderHalfW * sideSign
      );
    }

    // Overreach weight shift into Hips when pulling far past arm's length
    if (overFactor > 0.08) {
      const shiftX = THREE.MathUtils.clamp(deltaX * 0.36 * overFactor, -0.24, 0.24);
      const shiftY = THREE.MathUtils.clamp(deltaY * 0.28 * overFactor, -0.24, 0.2);
      const shiftZ = THREE.MathUtils.clamp(deltaZ * 0.36 * overFactor, -0.24, 0.24);
      patch.hips = {
        ...clampPartAngles(
          'hips',
          hipsBase.rxDeg + leanPitchDeg * 0.18,
          hipsBase.ryDeg + twistYawDeg * 0.2,
          hipsBase.rzDeg + sideRollDeg * 0.14,
          clamped
        ),
        offsetX: r3(THREE.MathUtils.clamp(hipsBase.offsetX + shiftX, -1.0, 1.0)),
        offsetY: r3(THREE.MathUtils.clamp(hipsBase.offsetY + shiftY, Math.min(-0.92, hipsBase.offsetY), 1.0)),
        offsetZ: r3(THREE.MathUtils.clamp(hipsBase.offsetZ + shiftZ, -1.0, 1.0)),
      };
      shoulderShiftChar.x += shiftX;
      shoulderShiftChar.y += shiftY;
      shoulderShiftChar.z += shiftZ;
    }

    return { patch, shoulderShiftChar };
  }

  // 2) Head / Neck drag -> smooth distributed Head + Neck + gentle Chest follow
  if (draggedPart === 'head' || draggedPart === 'neck') {
    const headBase = baseOf('head');
    const neckBase = baseOf('neck');
    const chestBase = baseOf('chest');
    const pitchDeg = THREE.MathUtils.clamp(-deltaY * 145 + deltaZ * 125, -48, 52);
    const yawDeg = THREE.MathUtils.clamp(deltaX * 155, -65, 65);
    const rollDeg = THREE.MathUtils.clamp(-deltaX * 45, -26, 26);

    patch.head = clampPartAngles(
      'head',
      headBase.rxDeg + pitchDeg * 0.62,
      headBase.ryDeg + yawDeg * 0.65,
      headBase.rzDeg + rollDeg * 0.65,
      clamped
    );
    patch.neck = clampPartAngles(
      'neck',
      neckBase.rxDeg + pitchDeg * 0.38,
      neckBase.ryDeg + yawDeg * 0.35,
      neckBase.rzDeg + rollDeg * 0.35,
      clamped
    );
    patch.chest = clampPartAngles(
      'chest',
      chestBase.rxDeg + pitchDeg * 0.16,
      chestBase.ryDeg + yawDeg * 0.15,
      chestBase.rzDeg + rollDeg * 0.12,
      clamped
    );
    return { patch, shoulderShiftChar };
  }

  // 3) Chest drag -> fluid upper-body lean, arch, and side-bend distributed across Torso + Chest
  if (draggedPart === 'chest') {
    const torsoBase = baseOf('torso');
    const chestBase = baseOf('chest');
    const pitchDeg = THREE.MathUtils.clamp(deltaZ * 135 - deltaY * 65, -42, 55);
    const rollDeg = THREE.MathUtils.clamp(-deltaX * 130, -40, 40);
    const yawDeg = THREE.MathUtils.clamp(deltaX * 35, -30, 30);

    patch.torso = clampPartAngles(
      'torso',
      torsoBase.rxDeg + pitchDeg * 0.56,
      torsoBase.ryDeg + yawDeg * 0.45,
      torsoBase.rzDeg + rollDeg * 0.56,
      clamped
    );
    patch.chest = clampPartAngles(
      'chest',
      chestBase.rxDeg + pitchDeg * 0.44,
      chestBase.ryDeg + yawDeg * 0.55,
      chestBase.rzDeg + rollDeg * 0.44,
      clamped
    );
    return { patch, shoulderShiftChar };
  }

  return { patch, shoulderShiftChar };
}

/**
 * Mirrors an entire puppetPose Left <-> Right symmetrically.
 * Swaps paired left/right joints (negating ryDeg, rzDeg, offsetX) and mirrors center joints in place.
 */
export function mirrorFullPuppetPose(
  pose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  if (!pose) return {};
  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};

  const mirrorJoint = (j: StoryPuppetJointPose): StoryPuppetJointPose => ({
    rxDeg: r1(j.rxDeg) || 0,
    ryDeg: r1(-j.ryDeg) || 0,
    rzDeg: r1(-j.rzDeg) || 0,
    offsetX: r3(-j.offsetX) || 0,
    offsetY: r3(j.offsetY) || 0,
    offsetZ: r3(j.offsetZ) || 0,
  });

  for (const partDef of STORY_PUPPET_PARTS) {
    const src = pose[partDef.id];
    if (!src) continue;
    const targetId = partDef.oppositeId ?? partDef.id;
    out[targetId] = mirrorJoint(src);
  }
  return out;
}

export type StoryMirrorSideScope = 'all' | 'arms' | 'legs';

const ARM_PART_SET = new Set<StoryPuppetPartId>([
  'leftShoulder',
  'rightShoulder',
  'leftArm',
  'rightArm',
  'leftLowerArm',
  'rightLowerArm',
  'leftHand',
  'rightHand',
]);

const LEG_PART_SET = new Set<StoryPuppetPartId>([
  'leftLeg',
  'rightLeg',
  'leftLowerLeg',
  'rightLowerLeg',
  'leftFoot',
  'rightFoot',
]);

/**
 * Copies paired joints from one side (`left` or `right`) onto the opposite side,
 * mirroring ryDeg, rzDeg, and offsetX while keeping the source side and midline joints intact.
 * Supports copying full side (`'all'`) or strictly `'arms'` / `'legs'` limb chains.
 */
export function copyPuppetPoseSideToOpposite(
  pose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined,
  fromSide: 'left' | 'right',
  scope: StoryMirrorSideScope = 'all'
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
  if (pose) {
    for (const [k, v] of Object.entries(pose) as [
      StoryPuppetPartId,
      StoryPuppetJointPose | undefined,
    ][]) {
      if (v) out[k] = { ...v };
    }
  }

  for (const partDef of STORY_PUPPET_PARTS) {
    if (!partDef.oppositeId || !partDef.id.startsWith(fromSide)) continue;
    if (scope === 'arms' && !ARM_PART_SET.has(partDef.id)) continue;
    if (scope === 'legs' && !LEG_PART_SET.has(partDef.id)) continue;
    const src = pose?.[partDef.id];
    if (src) {
      out[partDef.oppositeId] = {
        rxDeg: r1(src.rxDeg) || 0,
        ryDeg: r1(-src.ryDeg) || 0,
        rzDeg: r1(-src.rzDeg) || 0,
        offsetX: r3(-src.offsetX) || 0,
        offsetY: r3(src.offsetY) || 0,
        offsetZ: r3(src.offsetZ) || 0,
      };
    } else {
      delete out[partDef.oppositeId];
    }
  }
  return out;
}

const handEditScore = (hp?: Partial<StoryHandPose> | null): number => {
  if (!hp) return 0;
  return (
    Math.abs(hp.wristBendDeg ?? 0) +
    Math.abs(hp.wristRotateDeg ?? 0) +
    Math.abs(hp.wristTiltDeg ?? 0) +
    (Math.abs((hp.fingerBend ?? 0.15) - 0.15) +
      Math.abs((hp.thumbBend ?? 0.15) - 0.15) +
      Math.abs((hp.indexBend ?? 0.15) - 0.15) +
      Math.abs((hp.middleBend ?? 0.15) - 0.15) +
      Math.abs((hp.ringBend ?? 0.15) - 0.15) +
      Math.abs((hp.pinkyBend ?? 0.15) - 0.15) +
      Math.abs(hp.splay ?? 0)) *
      30
  );
};

/**
 * Picks which side (`left` vs `right`) a one-click Mirror button should copy FROM:
 * prefers the side that actually has pose/hand edits if the other side is unposed,
 * then respects explicit selected side, then falls back to the side with larger edit magnitude.
 */
export function detectPreferredMirrorSourceSide(
  pose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | undefined,
  handPoses: { left?: StoryHandPose; right?: StoryHandPose } | undefined,
  selectedPart?: StoryPuppetPartId | null
): 'left' | 'right' {
  const sideScore = (side: 'left' | 'right'): number => {
    let score = handEditScore(handPoses?.[side]);
    if (!pose) return score;
    for (const partDef of STORY_PUPPET_PARTS) {
      if (!partDef.id.startsWith(side)) continue;
      const j = pose[partDef.id];
      if (!j) continue;
      score +=
        Math.abs(j.rxDeg) +
        Math.abs(j.ryDeg) +
        Math.abs(j.rzDeg) +
        (Math.abs(j.offsetX) + Math.abs(j.offsetY) + Math.abs(j.offsetZ)) * 100;
    }
    return score;
  };

  const leftScore = sideScore('left');
  const rightScore = sideScore('right');
  if (leftScore > 0.5 && rightScore <= 0.5) return 'left';
  if (rightScore > 0.5 && leftScore <= 0.5) return 'right';
  if (selectedPart?.startsWith('left')) return 'left';
  if (selectedPart?.startsWith('right')) return 'right';
  return leftScore >= rightScore ? 'left' : 'right';
}

/**
 * Applies a clean 3-point weighted smoothing pass (0.25 / 0.5 / 0.25) across pose keyframes'
 * puppetPose channels while preserving the first and last pose keyframes verbatim so endpoints
 * never drift. Removes jitter/stiffness in one click (Animatica Smooth Brush style).
 */
export function smoothPuppetKeyframes(
  keyframes: StorySceneKeyframe[],
  passes = 1
): StorySceneKeyframe[] {
  const poseIndices: number[] = [];
  for (let i = 0; i < keyframes.length; i++) {
    if (keyframes[i].puppetPose && Object.keys(keyframes[i].puppetPose!).length > 0) {
      poseIndices.push(i);
    }
  }
  if (poseIndices.length < 3) return keyframes;

  // Sort pose indices chronologically by keyframe time
  poseIndices.sort((a, b) => keyframes[a].time - keyframes[b].time);

  let working = keyframes.map((kf) => ({
    ...kf,
    puppetPose: kf.puppetPose ? { ...kf.puppetPose } : kf.puppetPose,
  }));

  const safePasses = THREE.MathUtils.clamp(Math.round(passes), 1, 4);
  for (let pass = 0; pass < safePasses; pass++) {
    const prevSnapshot = working;
    const nextSnapshot = working.map((kf) => ({
      ...kf,
      puppetPose: kf.puppetPose ? { ...kf.puppetPose } : kf.puppetPose,
    }));

    for (let k = 1; k < poseIndices.length - 1; k++) {
      const idxPrev = poseIndices[k - 1];
      const idxCurr = poseIndices[k];
      const idxNext = poseIndices[k + 1];

      const pPrev = prevSnapshot[idxPrev].puppetPose ?? {};
      const pCurr = prevSnapshot[idxCurr].puppetPose ?? {};
      const pNext = prevSnapshot[idxNext].puppetPose ?? {};

      const partKeys = new Set<StoryPuppetPartId>([
        ...(Object.keys(pPrev) as StoryPuppetPartId[]),
        ...(Object.keys(pCurr) as StoryPuppetPartId[]),
        ...(Object.keys(pNext) as StoryPuppetPartId[]),
      ]);

      const smoothedPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
      partKeys.forEach((pid) => {
        const a = pPrev[pid] ?? EMPTY_PUPPET_JOINT_POSE;
        const b = pCurr[pid] ?? EMPTY_PUPPET_JOINT_POSE;
        const c = pNext[pid] ?? EMPTY_PUPPET_JOINT_POSE;
        smoothedPose[pid] = {
          rxDeg: r1(a.rxDeg * 0.25 + b.rxDeg * 0.5 + c.rxDeg * 0.25),
          ryDeg: r1(a.ryDeg * 0.25 + b.ryDeg * 0.5 + c.ryDeg * 0.25),
          rzDeg: r1(a.rzDeg * 0.25 + b.rzDeg * 0.5 + c.rzDeg * 0.25),
          offsetX: r3(a.offsetX * 0.25 + b.offsetX * 0.5 + c.offsetX * 0.25),
          offsetY: r3(a.offsetY * 0.25 + b.offsetY * 0.5 + c.offsetY * 0.25),
          offsetZ: r3(a.offsetZ * 0.25 + b.offsetZ * 0.5 + c.offsetZ * 0.25),
        };
      });

      nextSnapshot[idxCurr] = {
        ...nextSnapshot[idxCurr],
        puppetPose: smoothedPose,
      };
    }

    working = nextSnapshot;
  }

  return working;
}

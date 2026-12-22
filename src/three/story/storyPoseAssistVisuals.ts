import * as THREE from 'three';
import type { StoryLimbPinId, StorySceneItem } from '../../types/story';

/**
 * Lightweight, zero-GC 3D viewport visual guides for Cascadeur / HumanIK Pose Assist:
 * - Pinned limb world anchors (gold/emerald diamonds + rings)
 * - Center-of-Mass floor balance dot + support-base tether
 * - 3D Motion Arc ribbon tracing the selected character's keyframe path
 * - 3D Ghost Onion-Skin silhouettes (previous keyframe in sky blue, next keyframe in warm gold)
 */
export interface PoseAssistVisualRig {
  root: THREE.Group;
  pinMarkers: Record<StoryLimbPinId, THREE.Group>;
  comGroup: THREE.Group;
  comDotMat: THREE.MeshBasicMaterial;
  comRingMat: THREE.MeshBasicMaterial;
  comTetherLine: THREE.Line;
  comTetherPosAttr: THREE.BufferAttribute;
  motionArcLine: THREE.Line;
  motionArcPosAttr: THREE.BufferAttribute;
  prevGhostLine: THREE.LineSegments;
  prevGhostPosAttr: THREE.BufferAttribute;
  nextGhostLine: THREE.LineSegments;
  nextGhostPosAttr: THREE.BufferAttribute;
  dispose: () => void;
}

const MAX_ARC_SAMPLES = 48;
// 11 bone segments for a clean readable humanoid ghost silhouette (22 vertices)
const GHOST_SEGMENTS = 11;
const GHOST_VERTS = GHOST_SEGMENTS * 2;

export function createPoseAssistVisualRig(): PoseAssistVisualRig {
  const root = new THREE.Group();
  root.name = 'StoryPoseAssistVisuals';
  root.userData.isEditorHelper = true;

  const pinIds: StoryLimbPinId[] = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'];
  const pinMarkers = {} as Record<StoryLimbPinId, THREE.Group>;

  const diamondGeo = new THREE.OctahedronGeometry(0.042, 0);
  const pinRingGeo = new THREE.RingGeometry(0.055, 0.072, 24);
  pinRingGeo.rotateX(-Math.PI / 2);

  for (const pinId of pinIds) {
    const g = new THREE.Group();
    g.name = `PinAnchor_${pinId}`;
    g.userData.storyLimbPinId = pinId;
    const isFoot = pinId === 'leftFoot' || pinId === 'rightFoot';
    const col = isFoot ? '#2BB673' : '#F3C454';
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const diamond = new THREE.Mesh(diamondGeo, mat);
    diamond.renderOrder = 995;
    diamond.userData.storyLimbPinId = pinId;
    const ring = new THREE.Mesh(pinRingGeo, ringMat);
    ring.renderOrder = 994;
    ring.userData.storyLimbPinId = pinId;
    g.add(diamond, ring);
    g.visible = false;
    root.add(g);
    pinMarkers[pinId] = g;
  }

  // Center-of-Mass floor balance dot + tether to support center
  const comGroup = new THREE.Group();
  comGroup.name = 'StoryComBalanceIndicator';
  const comDotGeo = new THREE.CircleGeometry(0.045, 24);
  comDotGeo.rotateX(-Math.PI / 2);
  const comDotMat = new THREE.MeshBasicMaterial({
    color: '#2BB673',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const comDot = new THREE.Mesh(comDotGeo, comDotMat);
  comDot.renderOrder = 992;

  const comRingGeo = new THREE.RingGeometry(0.075, 0.095, 28);
  comRingGeo.rotateX(-Math.PI / 2);
  const comRingMat = new THREE.MeshBasicMaterial({
    color: '#2BB673',
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const comRing = new THREE.Mesh(comRingGeo, comRingMat);
  comRing.renderOrder = 991;
  comGroup.add(comDot, comRing);
  comGroup.visible = false;
  root.add(comGroup);

  const tetherArr = new Float32Array(6);
  const comTetherPosAttr = new THREE.BufferAttribute(tetherArr, 3);
  const comTetherGeo = new THREE.BufferGeometry();
  comTetherGeo.setAttribute('position', comTetherPosAttr);
  const comTetherMat = new THREE.LineBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.75,
    depthTest: false,
    depthWrite: false,
  });
  const comTetherLine = new THREE.Line(comTetherGeo, comTetherMat);
  comTetherLine.frustumCulled = false;
  comTetherLine.renderOrder = 990;
  comTetherLine.visible = false;
  root.add(comTetherLine);

  // Motion Arc Trail
  const arcArr = new Float32Array(MAX_ARC_SAMPLES * 3);
  const motionArcPosAttr = new THREE.BufferAttribute(arcArr, 3);
  const motionArcGeo = new THREE.BufferGeometry();
  motionArcGeo.setAttribute('position', motionArcPosAttr);
  motionArcGeo.setDrawRange(0, 0);
  const motionArcMat = new THREE.LineBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.78,
    depthTest: false,
    depthWrite: false,
  });
  const motionArcLine = new THREE.Line(motionArcGeo, motionArcMat);
  motionArcLine.frustumCulled = false;
  motionArcLine.renderOrder = 988;
  motionArcLine.visible = false;
  root.add(motionArcLine);

  // Previous / Next Keyframe Ghost Onion-Skin Skeletons
  const prevArr = new Float32Array(GHOST_VERTS * 3);
  const prevGhostPosAttr = new THREE.BufferAttribute(prevArr, 3);
  const prevGhostGeo = new THREE.BufferGeometry();
  prevGhostGeo.setAttribute('position', prevGhostPosAttr);
  const prevGhostMat = new THREE.LineBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.45,
    depthTest: false,
    depthWrite: false,
  });
  const prevGhostLine = new THREE.LineSegments(prevGhostGeo, prevGhostMat);
  prevGhostLine.frustumCulled = false;
  prevGhostLine.renderOrder = 986;
  prevGhostLine.visible = false;
  root.add(prevGhostLine);

  const nextArr = new Float32Array(GHOST_VERTS * 3);
  const nextGhostPosAttr = new THREE.BufferAttribute(nextArr, 3);
  const nextGhostGeo = new THREE.BufferGeometry();
  nextGhostGeo.setAttribute('position', nextGhostPosAttr);
  const nextGhostMat = new THREE.LineBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.42,
    depthTest: false,
    depthWrite: false,
  });
  const nextGhostLine = new THREE.LineSegments(nextGhostGeo, nextGhostMat);
  nextGhostLine.frustumCulled = false;
  nextGhostLine.renderOrder = 986;
  nextGhostLine.visible = false;
  root.add(nextGhostLine);

  const dispose = () => {
    diamondGeo.dispose();
    pinRingGeo.dispose();
    comDotGeo.dispose();
    comRingGeo.dispose();
    comDotMat.dispose();
    comRingMat.dispose();
    comTetherGeo.dispose();
    comTetherMat.dispose();
    motionArcGeo.dispose();
    motionArcMat.dispose();
    prevGhostGeo.dispose();
    prevGhostMat.dispose();
    nextGhostGeo.dispose();
    nextGhostMat.dispose();
    for (const pinId of pinIds) {
      pinMarkers[pinId].traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
          obj.material.dispose();
        }
      });
    }
  };

  return {
    root,
    pinMarkers,
    comGroup,
    comDotMat,
    comRingMat,
    comTetherLine,
    comTetherPosAttr,
    motionArcLine,
    motionArcPosAttr,
    prevGhostLine,
    prevGhostPosAttr,
    nextGhostLine,
    nextGhostPosAttr,
    dispose,
  };
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _qRot = new THREE.Quaternion();
const _eRot = new THREE.Euler(0, 0, 0, 'YXZ');

function writeGhostSegment(
  attr: THREE.BufferAttribute,
  segIdx: number,
  a: THREE.Vector3,
  b: THREE.Vector3
): void {
  const i = segIdx * 2;
  attr.setXYZ(i, a.x, a.y, a.z);
  attr.setXYZ(i + 1, b.x, b.y, b.z);
}

/**
 * Writes a clean proportional stick-figure silhouette into a ghost LineSegments buffer
 * using a keyframe's position, yaw, scale, and puppetPose torso/limb angles.
 */
export function updateGhostSilhouetteFromKeyframe(
  attr: THREE.BufferAttribute,
  kf: {
    position: [number, number, number];
    rotationDeg: [number, number, number];
    scale: [number, number, number];
    puppetPose?: StorySceneItem['puppetPose'];
  },
  heightScale = 1.0
): void {
  const sx = (kf.scale?.[0] ?? 1) * heightScale;
  const sy = (kf.scale?.[1] ?? 1) * heightScale;
  const sz = (kf.scale?.[2] ?? 1) * heightScale;
  _eRot.set(
    THREE.MathUtils.degToRad(kf.rotationDeg?.[0] ?? 0),
    THREE.MathUtils.degToRad(kf.rotationDeg?.[1] ?? 0),
    THREE.MathUtils.degToRad(kf.rotationDeg?.[2] ?? 0),
    'YXZ'
  );
  _qRot.setFromEuler(_eRot);

  const hipDrop = (kf.puppetPose?.hips?.offsetY ?? 0) + (kf.puppetPose?.torso?.offsetY ?? 0);
  const torsoPitch = THREE.MathUtils.degToRad(kf.puppetPose?.torso?.rxDeg ?? 0);
  const lLegPitch = THREE.MathUtils.degToRad(kf.puppetPose?.leftLeg?.rxDeg ?? 0);
  const rLegPitch = THREE.MathUtils.degToRad(kf.puppetPose?.rightLeg?.rxDeg ?? 0);
  const lArmPitch = THREE.MathUtils.degToRad(kf.puppetPose?.leftArm?.rxDeg ?? 0);
  const rArmPitch = THREE.MathUtils.degToRad(kf.puppetPose?.rightArm?.rxDeg ?? 0);

  const toWorld = (lx: number, ly: number, lz: number, out: THREE.Vector3) => {
    out.set(lx * sx, ly * sy, lz * sz).applyQuaternion(_qRot);
    out.x += kf.position[0];
    out.y += kf.position[1];
    out.z += kf.position[2];
    return out;
  };

  const hipY = Math.max(0.25, 0.92 + hipDrop);
  const chestY = hipY + 0.44 * Math.cos(torsoPitch);
  const chestZ = 0.44 * Math.sin(torsoPitch);
  const headY = chestY + 0.28;

  const hips = toWorld(0, hipY, 0, new THREE.Vector3());
  const chest = toWorld(0, chestY, chestZ, new THREE.Vector3());
  const head = toWorld(0, headY, chestZ * 1.15, new THREE.Vector3());
  const lShoulder = toWorld(0.2, chestY - 0.04, chestZ, new THREE.Vector3());
  const rShoulder = toWorld(-0.2, chestY - 0.04, chestZ, new THREE.Vector3());
  const lHand = toWorld(
    0.26,
    chestY - 0.52 * Math.cos(lArmPitch),
    chestZ - 0.52 * Math.sin(lArmPitch),
    new THREE.Vector3()
  );
  const rHand = toWorld(
    -0.26,
    chestY - 0.52 * Math.cos(rArmPitch),
    chestZ - 0.52 * Math.sin(rArmPitch),
    new THREE.Vector3()
  );
  const lKnee = toWorld(
    0.11,
    hipY - 0.42 * Math.cos(lLegPitch),
    -0.42 * Math.sin(lLegPitch) + Math.max(0, -hipDrop * 0.45),
    new THREE.Vector3()
  );
  const rKnee = toWorld(
    -0.11,
    hipY - 0.42 * Math.cos(rLegPitch),
    -0.42 * Math.sin(rLegPitch) + Math.max(0, -hipDrop * 0.45),
    new THREE.Vector3()
  );
  const lFoot = toWorld(0.11, 0.05, -0.35 * Math.sin(lLegPitch), new THREE.Vector3());
  const rFoot = toWorld(-0.11, 0.05, -0.35 * Math.sin(rLegPitch), new THREE.Vector3());

  writeGhostSegment(attr, 0, hips, chest);
  writeGhostSegment(attr, 1, chest, head);
  writeGhostSegment(attr, 2, chest, lShoulder);
  writeGhostSegment(attr, 3, chest, rShoulder);
  writeGhostSegment(attr, 4, lShoulder, lHand);
  writeGhostSegment(attr, 5, rShoulder, rHand);
  writeGhostSegment(attr, 6, hips, lKnee);
  writeGhostSegment(attr, 7, lKnee, lFoot);
  writeGhostSegment(attr, 8, hips, rKnee);
  writeGhostSegment(attr, 9, rKnee, rFoot);
  writeGhostSegment(attr, 10, lShoulder, rShoulder);
  attr.needsUpdate = true;
}

/**
 * Updates the 3D Motion Arc curve across the character's keyframes (sampling hips/chest height).
 */
export function updateMotionArcFromKeyframes(
  rig: PoseAssistVisualRig,
  keyframes: StorySceneItem['keyframes'],
  yOffset = 0.95
): void {
  if (!keyframes || keyframes.length < 2) {
    rig.motionArcLine.visible = false;
    return;
  }
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const sampleCount = Math.min(MAX_ARC_SAMPLES, Math.max(8, sorted.length * 6));
  const attr = rig.motionArcPosAttr;

  for (let i = 0; i < sampleCount; i++) {
    const u = i / (sampleCount - 1);
    const tMin = sorted[0].time;
    const tMax = sorted[sorted.length - 1].time;
    const t = tMin + (tMax - tMin) * u;

    // Find segment containing t
    let idx = 0;
    while (idx < sorted.length - 2 && sorted[idx + 1].time < t) {
      idx++;
    }
    const k0 = sorted[idx];
    const k1 = sorted[Math.min(sorted.length - 1, idx + 1)];
    const span = Math.max(1e-4, k1.time - k0.time);
    const alpha = THREE.MathUtils.clamp((t - k0.time) / span, 0, 1);
    const smooth = alpha * alpha * (3 - 2 * alpha);

    _pA.set(
      k0.position[0],
      k0.position[1] + yOffset + (k0.puppetPose?.hips?.offsetY ?? 0),
      k0.position[2]
    );
    _pB.set(
      k1.position[0],
      k1.position[1] + yOffset + (k1.puppetPose?.hips?.offsetY ?? 0),
      k1.position[2]
    );
    _pA.lerp(_pB, smooth);
    attr.setXYZ(i, _pA.x, _pA.y, _pA.z);
  }
  attr.needsUpdate = true;
  rig.motionArcLine.geometry.setDrawRange(0, sampleCount);
  rig.motionArcLine.visible = true;
}

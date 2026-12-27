import * as THREE from 'three';
import type { EvaluatedActionFrame } from '../../components/story/storyActionDesigner';
import type { StoryActionDesignerPreviewConfig } from '../../components/story/storyDesignerPreview';
import {
  evaluateGestureEnvelope,
  getGesturePresetById,
  resolveGestureCurveFeel,
  type StoryGestureDesignerParams,
  type StoryGesturePresetDef,
} from '../../components/story/storyGestureDesigner';
import type { BonePoseAngles } from '../../types/maker';
import type { StoryContactAnchorId } from '../../types/story';
import { disposeObject3D } from '../islandScene';
import {
  GESTURE_PIN_ARC_SAMPLES,
  computeGesturePinOverlayData,
  type GestureRigPinSnapshot,
} from './storyGesturePinSolver';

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

export interface DesignerStageVisualRig {
  root: THREE.Group;
  actionPropGroup: THREE.Group;
  limbPinGroup: THREE.Group;
  gesturePinOverlayGroup: THREE.Group;
  syncActionPropProxy: (
    cfg: StoryActionDesignerPreviewConfig | null,
    baseX: number,
    baseY: number,
    baseZ: number,
    baseYawRad: number
  ) => void;
  updateActionOverlays: (
    frame: EvaluatedActionFrame,
    baseX: number,
    baseY: number,
    baseZ: number,
    baseYawRad: number
  ) => void;
  updateWalkFootRings: (
    leftFootPos: THREE.Vector3 | null,
    rightFootPos: THREE.Vector3 | null,
    groundY: number
  ) => void;
  updateGestureOverlay: (opts: {
    show: boolean;
    snapshot: GestureRigPinSnapshot | null;
    charMatrixWorld: THREE.Matrix4;
    gesture: StoryGestureDesignerParams;
    customPresets?: StoryGesturePresetDef[];
    u: number;
    mirror: boolean;
    bones: Record<string, BonePoseAngles>;
    hipsOffsetY: number;
  }) => void;
  hideActionVisuals: () => void;
  hideGestureVisuals: () => void;
  hideAll: () => void;
  dispose: () => void;
}

export function createDesignerStageVisualRig(): DesignerStageVisualRig {
  const root = new THREE.Group();
  root.name = 'StoryDesignerStageVisuals';

  const actionPropGroup = new THREE.Group();
  actionPropGroup.name = 'DesignerActionProxyProp';
  actionPropGroup.visible = false;
  root.add(actionPropGroup);

  const limbPinGroup = new THREE.Group();
  limbPinGroup.name = 'DesignerLimbPinGroup';
  root.add(limbPinGroup);

  const gesturePinOverlayGroup = new THREE.Group();
  gesturePinOverlayGroup.name = 'DesignerGesturePinOverlay';
  gesturePinOverlayGroup.visible = false;
  root.add(gesturePinOverlayGroup);

  const propMat = new THREE.MeshStandardMaterial({
    color: '#3B6249',
    roughness: 0.72,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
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
    color: '#EF4444',
    emissive: '#B91C1C',
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.15,
  });
  const handLockMat = new THREE.MeshStandardMaterial({
    color: '#F97316',
    emissive: '#C2410C',
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.15,
  });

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

  const autoFootStanceMat = new THREE.MeshBasicMaterial({
    color: '#F97316',
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const autoFootTakeoffMat = new THREE.MeshBasicMaterial({
    color: '#FACC15',
    transparent: true,
    opacity: 0.6,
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

  // Warm Red/Yellow/Orange surface pin + clearance arc palette
  const gesturePinDotMat = new THREE.MeshBasicMaterial({
    color: '#EF4444',
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  });
  const gestureContactRingMat = new THREE.MeshBasicMaterial({
    color: '#F97316',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const gestureNormLineMat = new THREE.LineBasicMaterial({
    color: '#FB923C',
    transparent: true,
    opacity: 0.88,
    depthTest: false,
    depthWrite: false,
  });
  const gestureArcStdMat = new THREE.LineBasicMaterial({
    color: '#F97316',
    transparent: true,
    opacity: 0.82,
    depthTest: false,
    depthWrite: false,
  });
  const gestureArcMuzzleMat = new THREE.LineBasicMaterial({
    color: '#FACC15',
    transparent: true,
    opacity: 0.98,
    depthTest: false,
    depthWrite: false,
  });
  const gestureTravelBeadMat = new THREE.MeshBasicMaterial({
    color: '#FACC15',
    transparent: true,
    opacity: 0.98,
    depthTest: false,
    depthWrite: false,
  });
  const gestureContextPinMat = new THREE.MeshBasicMaterial({
    color: '#FDBA74',
    transparent: true,
    opacity: 0.48,
    depthTest: false,
    depthWrite: false,
  });

  const makeGestureSideOverlay = () => {
    const sideRoot = new THREE.Group();
    sideRoot.visible = false;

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

    sideRoot.add(pinDot, contactRing, normLine, arcLine, travelBead);
    gesturePinOverlayGroup.add(sideRoot);

    return {
      root: sideRoot,
      pinDot,
      contactRing,
      normArr,
      normAttr,
      arcArr,
      arcAttr,
      arcLine,
      travelBead,
    };
  };

  const gesturePinSides = {
    left: makeGestureSideOverlay(),
    right: makeGestureSideOverlay(),
  };

  const contextPinDotGeo = new THREE.SphereGeometry(0.009, 8, 8);
  const contextPinDots = CONTEXT_FACE_PIN_IDS.map(() => {
    const m = new THREE.Mesh(contextPinDotGeo, gestureContextPinMat);
    m.visible = false;
    m.renderOrder = 22;
    gesturePinOverlayGroup.add(m);
    return m;
  });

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

  const syncActionPropProxy = (
    cfg: StoryActionDesignerPreviewConfig | null,
    baseX: number,
    baseY: number,
    baseZ: number,
    baseYawRad: number
  ) => {
    if (!cfg || cfg.propShape === 'none' || cfg.propHeight <= 0.02) {
      actionPropGroup.visible = false;
      carryablePropMesh = null;
      return;
    }
    actionPropGroup.visible = true;
    actionPropGroup.position.set(baseX, baseY, baseZ);
    actionPropGroup.rotation.set(0, baseYawRad, 0);

    const w = Math.max(0.18, Math.min(2.2, cfg.propWidth || 0.9));
    const h = Math.max(0.06, Math.min(2.4, cfg.propHeight));
    const d = Math.max(0.12, Math.min(1.6, cfg.propDepth || 0.45));
    const actionId = cfg.action.actionId;
    const sig = `${cfg.propShape}|${actionId}|${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
    if (sig === lastPropSig) return;
    lastPropSig = sig;
    carryablePropMesh = null;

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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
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
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      actionPropGroup.add(cyl);
      pinY = h + 0.025;
      pinZ = 0;
    } else if (cfg.propShape === 'doorHandle') {
      const doorZ = 0.28;
      const doorH = Math.max(1.75, h + 0.65);
      addBox(w, doorH, Math.min(0.12, d), 0, doorH * 0.5, doorZ, propMat);
      addBox(0.16, 0.05, 0.12, w * 0.25, h, doorZ - 0.08, propEdgeMat);
      pinX = w * 0.25;
      pinY = h;
      pinZ = doorZ - 0.12;
    } else if (cfg.propShape === 'pickupBox') {
      const boxZ = 0.22;
      const crateSize = 0.24;
      if (h > 0.3) {
        const pedH = Math.max(0.08, h - crateSize * 0.5);
        addBox(Math.max(0.55, w), pedH, Math.max(0.42, d), 0, pedH * 0.5, boxZ, propMat);
        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(crateSize, crateSize, crateSize),
          propEdgeMat
        );
        crate.position.set(0, pedH + crateSize * 0.5, boxZ - 0.04);
        crate.castShadow = true;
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
        crate.castShadow = true;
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
      const zCenter = actionId === 'dropDown' ? -d * 0.35 : actionId === 'leanAgainst' ? -0.34 : 0;
      addBox(w, h, d, 0, h * 0.5, zCenter, propMat);
      addBox(w + 0.03, 0.04, d + 0.03, 0, h - 0.02, zCenter, propEdgeMat);
      pinY = h + 0.025;
      pinZ = zCenter;
    }

    const pinOrb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 14), pinMat);
    pinOrb.position.set(pinX, pinY, pinZ);
    actionPropGroup.add(pinOrb);

    const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 24), pinMat);
    pinRing.rotation.x = Math.PI * 0.5;
    pinRing.position.set(pinX, pinY, pinZ);
    actionPropGroup.add(pinRing);

    if (pinY > 0.05) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, pinY, 8), pinMat);
      stem.position.set(pinX, pinY * 0.5, pinZ);
      actionPropGroup.add(stem);
    }
  };

  const updateActionOverlays = (
    frame: EvaluatedActionFrame,
    baseX: number,
    baseY: number,
    baseZ: number,
    baseYawRad: number
  ) => {
    limbPinGroup.visible = true;
    limbPinGroup.position.set(baseX, baseY, baseZ);
    limbPinGroup.rotation.set(0, baseYawRad, 0);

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
  };

  const updateWalkFootRings = (
    leftFootPos: THREE.Vector3 | null,
    rightFootPos: THREE.Vector3 | null,
    groundY: number
  ) => {
    limbPinGroup.visible = true;
    limbPinGroup.position.set(0, 0, 0);
    limbPinGroup.rotation.set(0, 0, 0);
    limbPinMarkers.leftFoot.visible = false;
    limbPinMarkers.rightFoot.visible = false;
    limbPinMarkers.leftHand.visible = false;
    limbPinMarkers.rightHand.visible = false;

    if (leftFootPos) {
      const planted = leftFootPos.y - groundY < 0.16;
      autoFootRings.leftFoot.visible = true;
      autoFootRings.leftFoot.material = planted ? autoFootStanceMat : autoFootTakeoffMat;
      autoFootRings.leftFoot.position.set(leftFootPos.x, groundY + 0.012, leftFootPos.z);
      const s = planted ? 1.0 : 0.72;
      autoFootRings.leftFoot.scale.set(s, s, s);
    } else {
      autoFootRings.leftFoot.visible = false;
    }

    if (rightFootPos) {
      const planted = rightFootPos.y - groundY < 0.16;
      autoFootRings.rightFoot.visible = true;
      autoFootRings.rightFoot.material = planted ? autoFootStanceMat : autoFootTakeoffMat;
      autoFootRings.rightFoot.position.set(rightFootPos.x, groundY + 0.012, rightFootPos.z);
      const s = planted ? 1.0 : 0.72;
      autoFootRings.rightFoot.scale.set(s, s, s);
    } else {
      autoFootRings.rightFoot.visible = false;
    }
  };

  const updateGestureOverlay = (opts: {
    show: boolean;
    snapshot: GestureRigPinSnapshot | null;
    charMatrixWorld: THREE.Matrix4;
    gesture: StoryGestureDesignerParams;
    customPresets?: StoryGesturePresetDef[];
    u: number;
    mirror: boolean;
    bones: Record<string, BonePoseAngles>;
    hipsOffsetY: number;
  }) => {
    if (!opts.show || !opts.snapshot || opts.gesture.useCharacterPins === false || opts.gesture.uploadedMotion) {
      gesturePinOverlayGroup.visible = false;
      return;
    }

    const presetDef = getGesturePresetById(opts.gesture.gestureId, opts.customPresets);
    const pinTargets = presetDef.pinTargets;
    if (!pinTargets || (!pinTargets.left && !pinTargets.right)) {
      gesturePinOverlayGroup.visible = false;
      return;
    }

    const charMatWorld = opts.charMatrixWorld;
    const feel = resolveGestureCurveFeel(opts.gesture, presetDef);
    const env = evaluateGestureEnvelope(opts.u, feel, Boolean(presetDef.hasTwoHands));
    const amp = Math.max(0.4, Math.min(1.6, opts.gesture.intensity ?? 1));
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
        snapshot: opts.snapshot!,
        side: sideKey,
        spec,
        contactWeight: contactW,
        u: opts.u,
        amp,
        mirror: opts.mirror,
        bodyBones: opts.bones,
        hipsOffsetY: opts.hipsOffsetY,
        outArcPositions: visuals.arcArr,
      });
      if (!data) {
        visuals.root.visible = false;
        return;
      }
      visuals.root.visible = true;

      _ovPinPos.set(data.pinPosChar[0], data.pinPosChar[1], data.pinPosChar[2]).applyMatrix4(charMatWorld);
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
      visuals.arcLine.material = data.hasMuzzleClearance ? gestureArcMuzzleMat : gestureArcStdMat;
      visuals.travelBead.position.copy(_ovBeadPos);
      visuals.travelBead.visible = contactW > 0.02 && contactW < 0.99;
    };

    updateSideOverlay('left', pinTargets.left, env.leftContactWeight);
    updateSideOverlay('right', pinTargets.right, env.rightContactWeight);

    const setRotQuat = (angles: [number, number, number] | undefined, out: THREE.Quaternion) => {
      if (!angles) return out.identity();
      _ovEuler.set(
        THREE.MathUtils.degToRad(angles[0] || 0),
        THREE.MathUtils.degToRad(angles[1] || 0),
        THREE.MathUtils.degToRad(angles[2] || 0),
        'XYZ'
      );
      return out.setFromEuler(_ovEuler);
    };
    setRotQuat(opts.bones.head, _ovQHead);
    setRotQuat(opts.bones.chest, _ovQChest);
    setRotQuat(opts.bones.spine, _ovQSpine);

    for (let i = 0; i < CONTEXT_FACE_PIN_IDS.length; i++) {
      const anchorId = CONTEXT_FACE_PIN_IDS[i];
      const dotMesh = contextPinDots[i];
      const pinSnap = opts.snapshot.pins[anchorId];
      const isActiveTarget =
        pinTargets.left?.anchorId === anchorId || pinTargets.right?.anchorId === anchorId;
      if (!pinSnap || isActiveTarget) {
        dotMesh.visible = false;
        continue;
      }
      _ovCtxPos.set(pinSnap.posChar[0], pinSnap.posChar[1], pinSnap.posChar[2]);
      if (opts.snapshot.pivots.head) {
        const p = opts.snapshot.pivots.head;
        _ovPivot.set(p[0], p[1], p[2]);
        _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQHead).add(_ovPivot);
      }
      if (opts.snapshot.pivots.chest) {
        const p = opts.snapshot.pivots.chest;
        _ovPivot.set(p[0], p[1], p[2]);
        _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQChest).add(_ovPivot);
      }
      if (opts.snapshot.pivots.spine) {
        const p = opts.snapshot.pivots.spine;
        _ovPivot.set(p[0], p[1], p[2]);
        _ovCtxPos.sub(_ovPivot).applyQuaternion(_ovQSpine).add(_ovPivot);
      }
      if (Math.abs(opts.hipsOffsetY) > 0.0005) {
        _ovCtxPos.y += opts.hipsOffsetY;
      }
      _ovCtxPos.applyMatrix4(charMatWorld);
      dotMesh.position.copy(_ovCtxPos);
      dotMesh.visible = true;
    }
  };

  const hideActionVisuals = () => {
    actionPropGroup.visible = false;
    limbPinGroup.visible = false;
    limbPinMarkers.leftFoot.visible = false;
    limbPinMarkers.rightFoot.visible = false;
    limbPinMarkers.leftHand.visible = false;
    limbPinMarkers.rightHand.visible = false;
    autoFootRings.leftFoot.visible = false;
    autoFootRings.rightFoot.visible = false;
  };

  const hideGestureVisuals = () => {
    gesturePinOverlayGroup.visible = false;
  };

  const hideAll = () => {
    hideActionVisuals();
    hideGestureVisuals();
  };

  const dispose = () => {
    disposeObject3D(root);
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
  };

  return {
    root,
    actionPropGroup,
    limbPinGroup,
    gesturePinOverlayGroup,
    syncActionPropProxy,
    updateActionOverlays,
    updateWalkFootRings,
    updateGestureOverlay,
    hideActionVisuals,
    hideGestureVisuals,
    hideAll,
    dispose,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  copyPuppetPoseSideToOpposite,
  createMarionetteOverlayRig,
  detectPreferredMirrorSourceSide,
  pickClosestMarionetteDotScreenSpace,
  syncFacialPinOverlay,
  syncMarionetteOverlayRig,
} from './storyMarionetteRig';
import { CONTACT_ANCHOR_BY_ID } from './storySmartSnap';
import { ProceduralRigController } from '../animation/proceduralRigAnimator';
import type { CustomRigSettings } from '../../types/maker';

function buildStandingCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  cam.position.set(0, 1.0, 4.0);
  cam.lookAt(0, 1.0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function projectToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  rect: { left: number; top: number; width: number; height: number }
): { x: number; y: number } {
  const p = worldPos.clone().project(camera);
  return {
    x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
  };
}

test('pickClosestMarionetteDotScreenSpace selects exact body part under cursor without stealing to head', () => {
  const rig = createMarionetteOverlayRig();
  const camera = buildStandingCamera();
  const rect = { left: 100, top: 50, width: 1280, height: 720 };

  const bonePositions: Record<string, THREE.Vector3> = {
    head: new THREE.Vector3(0, 1.65, 0),
    neck: new THREE.Vector3(0, 1.48, 0),
    chest: new THREE.Vector3(0, 1.28, 0),
    spine: new THREE.Vector3(0, 1.12, 0),
    hips: new THREE.Vector3(0, 0.92, 0),
    leftHand: new THREE.Vector3(-0.48, 0.95, 0.15),
    rightHand: new THREE.Vector3(0.48, 0.95, 0.15),
    leftFoot: new THREE.Vector3(-0.16, 0.08, 0),
    rightFoot: new THREE.Vector3(0.16, 0.08, 0),
  };

  syncMarionetteOverlayRig({
    rig,
    visible: true,
    camera,
    resolveBoneWorldPos: (role, out) => {
      const pos = bonePositions[role];
      if (!pos) return false;
      out.copy(pos);
      return true;
    },
    hoveredPart: null,
    selectedPart: null,
    draggingPart: null,
    pinnedLimbs: {},
    visualStyle: 'livePoser',
  });

  // Clicking on hips, chest, neck, leftHand, and head must each pick that exact part
  for (const [role, expectedPart] of [
    ['hips', 'hips'],
    ['chest', 'chest'],
    ['neck', 'neck'],
    ['leftHand', 'leftHand'],
    ['head', 'head'],
    ['rightFoot', 'rightFoot'],
  ] as const) {
    const pt = projectToScreen(bonePositions[role], camera, rect);
    const picked = pickClosestMarionetteDotScreenSpace(pt.x + 2, pt.y - 1, rect, camera, rig, 24);
    assert.equal(picked, expectedPart, `Expected ${expectedPart} when clicking near ${role}`);
  }

  // Clicking far away from any dot returns null
  const miss = pickClosestMarionetteDotScreenSpace(rect.left + 12, rect.top + 12, rect, camera, rig, 24);
  assert.equal(miss, null);
});

test('syncMarionetteOverlayRig applies very faint styling in controllerFaint mode and brightens on hover', () => {
  const rig = createMarionetteOverlayRig();
  const camera = buildStandingCamera();

  syncMarionetteOverlayRig({
    rig,
    visible: true,
    camera,
    resolveBoneWorldPos: (role, out) => {
      if (role === 'hips') {
        out.set(0, 0.92, 0);
        return true;
      }
      if (role === 'head') {
        out.set(0, 1.65, 0);
        return true;
      }
      return false;
    },
    hoveredPart: 'hips',
    selectedPart: null,
    draggingPart: null,
    pinnedLimbs: {},
    visualStyle: 'controllerFaint',
  });

  const headDot = rig.dots.get('head')!;
  const hipsDot = rig.dots.get('hips')!;

  assert.ok(headDot.dotMat.opacity <= 0.3, `Unfocused faint controller dot should be very faint, got ${headDot.dotMat.opacity}`);
  assert.ok(hipsDot.dotMat.opacity >= 0.8, `Hovered faint controller dot should brighten clearly, got ${hipsDot.dotMat.opacity}`);
});

test('copyPuppetPoseSideToOpposite mirrors source arm/hand onto opposite side while preserving source and midline', () => {
  const pose = {
    head: { rxDeg: 5, ryDeg: -10, rzDeg: 2, offsetX: 0, offsetY: 0, offsetZ: 0 },
    rightArm: { rxDeg: -62, ryDeg: 28, rzDeg: -18, offsetX: 0, offsetY: 0, offsetZ: 0 },
    rightLowerArm: { rxDeg: -74, ryDeg: -12, rzDeg: 8, offsetX: 0, offsetY: 0, offsetZ: 0 },
    rightHand: { rxDeg: 10, ryDeg: 40, rzDeg: -6, offsetX: 0, offsetY: 0, offsetZ: 0 },
    leftArm: { rxDeg: 4, ryDeg: 0, rzDeg: 6, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };

  const matched = copyPuppetPoseSideToOpposite(pose, 'right');

  // Source side and midline remain unchanged
  assert.deepEqual(matched.head, pose.head);
  assert.deepEqual(matched.rightArm, pose.rightArm);
  assert.deepEqual(matched.rightHand, pose.rightHand);

  // Opposite side mirrors cleanly (rx preserved, ry/rz negated)
  assert.deepEqual(matched.leftArm, { rxDeg: -62, ryDeg: -28, rzDeg: 18, offsetX: 0, offsetY: 0, offsetZ: 0 });
  assert.deepEqual(matched.leftLowerArm, { rxDeg: -74, ryDeg: 12, rzDeg: -8, offsetX: 0, offsetY: 0, offsetZ: 0 });
  assert.deepEqual(matched.leftHand, { rxDeg: 10, ryDeg: -40, rzDeg: 6, offsetX: 0, offsetY: 0, offsetZ: 0 });
});

test('copyPuppetPoseSideToOpposite supports arms-only scope without overwriting legs', () => {
  const pose = {
    leftArm: { rxDeg: -45, ryDeg: -15, rzDeg: 20, offsetX: 0, offsetY: 0, offsetZ: 0 },
    leftLowerArm: { rxDeg: -80, ryDeg: 10, rzDeg: -5, offsetX: 0, offsetY: 0, offsetZ: 0 },
    leftHand: { rxDeg: 12, ryDeg: -25, rzDeg: 8, offsetX: 0, offsetY: 0, offsetZ: 0 },
    leftLeg: { rxDeg: -30, ryDeg: 5, rzDeg: 10, offsetX: 0, offsetY: 0, offsetZ: 0 },
    rightLeg: { rxDeg: 15, ryDeg: -2, rzDeg: -4, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };

  const armMatched = copyPuppetPoseSideToOpposite(pose, 'left', 'arms');
  assert.deepEqual(armMatched.rightArm, { rxDeg: -45, ryDeg: 15, rzDeg: -20, offsetX: 0, offsetY: 0, offsetZ: 0 });
  assert.deepEqual(armMatched.rightLowerArm, { rxDeg: -80, ryDeg: -10, rzDeg: 5, offsetX: 0, offsetY: 0, offsetZ: 0 });
  assert.deepEqual(armMatched.rightHand, { rxDeg: 12, ryDeg: 25, rzDeg: -8, offsetX: 0, offsetY: 0, offsetZ: 0 });
  // Legs remain untouched
  assert.deepEqual(armMatched.rightLeg, pose.rightLeg);
  assert.deepEqual(armMatched.leftLeg, pose.leftLeg);
});

test('detectPreferredMirrorSourceSide picks the posed side even when another part is selected', () => {
  const leftPosed = {
    leftArm: { rxDeg: -50, ryDeg: 12, rzDeg: 18, offsetX: 0, offsetY: 0, offsetZ: 0 },
    leftLowerArm: { rxDeg: -70, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };
  assert.equal(detectPreferredMirrorSourceSide(leftPosed, undefined, 'hips'), 'left');
  assert.equal(detectPreferredMirrorSourceSide(leftPosed, undefined, 'rightHand'), 'left');

  const rightHandPosedOnly = {
    right: {
      wristBendDeg: 15,
      wristRotateDeg: -40,
      wristTiltDeg: 0,
      fingerBend: 0.5,
      thumbBend: 0.2,
      indexBend: 0.5,
      middleBend: 0.5,
      ringBend: 0.5,
      pinkyBend: 0.5,
      splay: 0,
    },
  };
  assert.equal(detectPreferredMirrorSourceSide(undefined, rightHandPosedOnly, 'leftArm'), 'right');

  // When both sides have edits, explicit selected side wins
  const bothSides = {
    ...leftPosed,
    rightArm: { rxDeg: -50, ryDeg: -12, rzDeg: -18, offsetX: 0, offsetY: 0, offsetZ: 0 },
    rightLowerArm: { rxDeg: -70, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 },
  };
  assert.equal(detectPreferredMirrorSourceSide(bothSides, undefined, 'rightHand'), 'right');
  assert.equal(detectPreferredMirrorSourceSide(bothSides, undefined, 'leftHand'), 'left');
});

test('ProceduralRigAnimator produces exact X-mirror world positions for copied left arm chain', () => {
  const buildRig = (armRestTiltZDeg: number) => {
    const charRoot = new THREE.Group();
    const model = new THREE.Group();
    charRoot.add(model);

    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(0, 0.92, 0);
    const spine = new THREE.Bone();
    spine.name = 'Spine';
    spine.position.set(0, 0.2, 0);
    const chest = new THREE.Bone();
    chest.name = 'Chest';
    chest.position.set(0, 0.2, 0);

    const lShoulder = new THREE.Bone();
    lShoulder.name = 'LShoulder';
    lShoulder.position.set(0.06, 0.08, 0);
    const rShoulder = new THREE.Bone();
    rShoulder.name = 'RShoulder';
    rShoulder.position.set(-0.06, 0.08, 0);

    const lUpper = new THREE.Bone();
    lUpper.name = 'LUpperArm';
    lUpper.position.set(0.12, 0, 0);
    lUpper.rotation.z = THREE.MathUtils.degToRad(armRestTiltZDeg);
    const rUpper = new THREE.Bone();
    rUpper.name = 'RUpperArm';
    rUpper.position.set(-0.12, 0, 0);
    rUpper.rotation.z = THREE.MathUtils.degToRad(-armRestTiltZDeg);

    const lLower = new THREE.Bone();
    lLower.name = 'LLowerArm';
    lLower.position.set(0.28, 0, 0);
    lLower.rotation.y = THREE.MathUtils.degToRad(15);
    const rLower = new THREE.Bone();
    rLower.name = 'RLowerArm';
    rLower.position.set(-0.28, 0, 0);
    rLower.rotation.y = THREE.MathUtils.degToRad(-15);

    const lHand = new THREE.Bone();
    lHand.name = 'LHand';
    lHand.position.set(0.24, 0, 0);
    const rHand = new THREE.Bone();
    rHand.name = 'RHand';
    rHand.position.set(-0.24, 0, 0);

    model.add(hips);
    hips.add(spine);
    spine.add(chest);
    chest.add(lShoulder, rShoulder);
    lShoulder.add(lUpper);
    rShoulder.add(rUpper);
    lUpper.add(lLower);
    rUpper.add(rLower);
    lLower.add(lHand);
    rLower.add(rHand);
    charRoot.updateMatrixWorld(true);

    const settings: CustomRigSettings = {
      mode: 'procedural',
      boneMap: {
        hips: 'Hips',
        spine: 'Spine',
        chest: 'Chest',
        leftShoulder: 'LShoulder',
        leftUpperArm: 'LUpperArm',
        leftLowerArm: 'LLowerArm',
        leftHand: 'LHand',
        rightShoulder: 'RShoulder',
        rightUpperArm: 'RUpperArm',
        rightLowerArm: 'RLowerArm',
        rightHand: 'RHand',
      },
      limbSwingAxis: 'x',
      armRelaxAngle: 0,
      armSpreadAngle: 0,
      idleArmSpreadAngle: 0,
      mirrorArmRelax: true,
      mirrorLimbSwing: false,
      motionStrength: 1,
      headMotion: 0,
      facingOffsetDeg: 0,
    };

    const rig = new ProceduralRigController(charRoot, model, settings);
    return { charRoot, rig, lLower, rLower, lHand, rHand };
  };

  for (const tiltDeg of [0, -35]) {
    const { charRoot, rig, lLower, rLower, lHand, rHand } = buildRig(tiltDeg);
    const pose = {
      leftShoulder: { rxDeg: 4, ryDeg: -8, rzDeg: 10, offsetX: 0, offsetY: 0, offsetZ: 0 },
      leftArm: { rxDeg: -52, ryDeg: -26, rzDeg: 18, offsetX: 0, offsetY: 0, offsetZ: 0 },
      leftLowerArm: { rxDeg: -78, ryDeg: 22, rzDeg: -12, offsetX: 0, offsetY: 0, offsetZ: 0 },
      leftHand: { rxDeg: 14, ryDeg: -34, rzDeg: 11, offsetX: 0, offsetY: 0, offsetZ: 0 },
    };
    const mirrored = copyPuppetPoseSideToOpposite(pose, 'left', 'arms');

    rig.applyCharSpaceAdditiveBoneAngles('leftShoulder', [pose.leftShoulder.rxDeg, pose.leftShoulder.ryDeg, pose.leftShoulder.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('leftUpperArm', [pose.leftArm.rxDeg, pose.leftArm.ryDeg, pose.leftArm.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('leftLowerArm', [pose.leftLowerArm.rxDeg, pose.leftLowerArm.ryDeg, pose.leftLowerArm.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('leftHand', [pose.leftHand.rxDeg, pose.leftHand.ryDeg, pose.leftHand.rzDeg]);

    rig.applyCharSpaceAdditiveBoneAngles('rightShoulder', [mirrored.rightShoulder!.rxDeg, mirrored.rightShoulder!.ryDeg, mirrored.rightShoulder!.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('rightUpperArm', [mirrored.rightArm!.rxDeg, mirrored.rightArm!.ryDeg, mirrored.rightArm!.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('rightLowerArm', [mirrored.rightLowerArm!.rxDeg, mirrored.rightLowerArm!.ryDeg, mirrored.rightLowerArm!.rzDeg]);
    rig.applyCharSpaceAdditiveBoneAngles('rightHand', [mirrored.rightHand!.rxDeg, mirrored.rightHand!.ryDeg, mirrored.rightHand!.rzDeg]);
    charRoot.updateMatrixWorld(true);

    const lw = new THREE.Vector3();
    const rw = new THREE.Vector3();
    const le = new THREE.Vector3();
    const re = new THREE.Vector3();
    lHand.getWorldPosition(lw);
    rHand.getWorldPosition(rw);
    lLower.getWorldPosition(le);
    rLower.getWorldPosition(re);

    assert.ok(Math.abs(lw.x + rw.x) < 1e-3, `tilt=${tiltDeg}: wrist X must mirror (${lw.x} vs ${rw.x})`);
    assert.ok(Math.abs(lw.y - rw.y) < 1e-3, `tilt=${tiltDeg}: wrist Y must match (${lw.y} vs ${rw.y})`);
    assert.ok(Math.abs(lw.z - rw.z) < 1e-3, `tilt=${tiltDeg}: wrist Z must match (${lw.z} vs ${rw.z})`);
    assert.ok(Math.abs(le.x + re.x) < 1e-3, `tilt=${tiltDeg}: elbow X must mirror (${le.x} vs ${re.x})`);
    assert.ok(Math.abs(le.y - re.y) < 1e-3, `tilt=${tiltDeg}: elbow Y must match (${le.y} vs ${re.y})`);
    assert.ok(Math.abs(le.z - re.z) < 1e-3, `tilt=${tiltDeg}: elbow Z must match (${le.z} vs ${re.z})`);
  }
});

test('syncFacialPinOverlay positions Ghost Palm Contact Preview at pinPos + normal * clearanceMeters and honors toggle', () => {
  const rig = createMarionetteOverlayRig();
  const camera = buildStandingCamera();
  const fwd = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);

  const resolveBone = (role: string, out: THREE.Vector3): boolean => {
    if (role === 'head') {
      out.set(0, 1.56, 0);
      return true;
    }
    if (role === 'chest') {
      out.set(0, 1.32, 0);
      return true;
    }
    return false;
  };

  syncFacialPinOverlay({
    rig,
    visible: true,
    camera,
    resolveBoneWorldPos: resolveBone,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1.5,
    anchorOffsets: { nose: [0, -0.02, 0.24] },
    selectedAnchor: 'nose',
    hoveredAnchor: null,
    draggingAnchor: null,
    showGhostPalmPreview: true,
  });

  const nosePin = rig.facialPins.get('nose')!;
  const expectedClearance = CONTACT_ANCHOR_BY_ID.nose.clearanceMeters * 1.5;
  const expectedGhostPos = nosePin.worldPos
    .clone()
    .addScaledVector(nosePin.worldNormal.clone().normalize(), expectedClearance);

  assert.equal(rig.facialPinGhostPalm.group.visible, true);
  assert.ok(
    rig.facialPinGhostPalm.group.position.distanceTo(expectedGhostPos) < 1e-4,
    'ghost palm center must hover cleanly at clearance distance in front of moved muzzle nose pin'
  );
  assert.ok(rig.facialPinGhostPalm.group.scale.x > 0, 'midline anchor defaults to right palm orientation');

  // Left-sided anchor mirrors thumb handedness cleanly (-scaleX)
  syncFacialPinOverlay({
    rig,
    visible: true,
    camera,
    resolveBoneWorldPos: resolveBone,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1,
    selectedAnchor: 'leftEar',
    hoveredAnchor: null,
    draggingAnchor: null,
    showGhostPalmPreview: true,
  });
  assert.ok(rig.facialPinGhostPalm.group.scale.x < 0, 'leftEar mirrors ghost palm thumb to left hand');

  // Turning showGhostPalmPreview off hides only the ghost palm while keeping facial pins visible
  syncFacialPinOverlay({
    rig,
    visible: true,
    camera,
    resolveBoneWorldPos: resolveBone,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1,
    selectedAnchor: 'nose',
    hoveredAnchor: null,
    draggingAnchor: null,
    showGhostPalmPreview: false,
  });
  assert.equal(rig.facialPinsGroup.visible, true);
  assert.equal(rig.facialPinGhostPalm.group.visible, false);
});


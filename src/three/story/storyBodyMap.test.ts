import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { ProceduralFaceRigSettings, RigBoneRole } from '../../types/maker';
import type { StoryContactAnchorId } from '../../types/story';
import {
  ALL_BODY_MAP_ANCHOR_IDS,
  BODY_MAP_CONNECT_SOURCES,
  BODY_MAP_ZONES,
  buildUpdatedCharacterBodyMap,
  deriveBodyMapOffsetsFromFaceRig,
  getBodyMapZoneForAnchor,
  raycastScreenPointToCharacterMesh,
  raycastSnapAnchorToCharacterMesh,
  resetCharacterBodyMapZone,
  resolveEffectiveCharacterBodyMap,
} from './storyBodyMap';
import {
  CONTACT_ANCHOR_BY_ID,
  getOppositeContactAnchorId,
  resolveContactAnchorWorld,
} from './storySmartSnap';

function makeHumanBoneMap(): Partial<Record<RigBoneRole, THREE.Vector3>> {
  return {
    hips: new THREE.Vector3(0, 0.95, 0),
    spine: new THREE.Vector3(0, 1.12, 0),
    chest: new THREE.Vector3(0, 1.32, 0),
    neck: new THREE.Vector3(0, 1.48, 0),
    head: new THREE.Vector3(0, 1.62, 0.01),
    leftShoulder: new THREE.Vector3(0.08, 1.4, 0),
    rightShoulder: new THREE.Vector3(-0.08, 1.4, 0),
    leftUpperArm: new THREE.Vector3(0.19, 1.38, 0),
    rightUpperArm: new THREE.Vector3(-0.19, 1.38, 0),
    leftLowerArm: new THREE.Vector3(0.24, 1.12, 0.02),
    rightLowerArm: new THREE.Vector3(-0.24, 1.12, 0.02),
    leftHand: new THREE.Vector3(0.26, 0.88, 0.04),
    rightHand: new THREE.Vector3(-0.26, 0.88, 0.04),
    leftUpperLeg: new THREE.Vector3(0.11, 0.9, 0),
    rightUpperLeg: new THREE.Vector3(-0.11, 0.9, 0),
    leftLowerLeg: new THREE.Vector3(0.11, 0.48, 0.01),
    rightLowerLeg: new THREE.Vector3(-0.11, 0.48, 0.01),
    leftFoot: new THREE.Vector3(0.11, 0.08, 0),
    rightFoot: new THREE.Vector3(-0.11, 0.08, 0),
  };
}

function makeBoneResolver(map: Partial<Record<RigBoneRole, THREE.Vector3>>) {
  return (role: RigBoneRole, out: THREE.Vector3): boolean => {
    const v = map[role];
    if (!v) return false;
    out.copy(v);
    return true;
  };
}

test('all 66 categorized Body Map pins resolve with unit normals and symmetric L/R mirroring', () => {
  assert.equal(BODY_MAP_ZONES.length, 5);
  assert.ok(ALL_BODY_MAP_ANCHOR_IDS.length >= 65, 'expected at least 65 anatomical pins');

  const uniqueIds = new Set(ALL_BODY_MAP_ANCHOR_IDS);
  assert.equal(uniqueIds.size, ALL_BODY_MAP_ANCHOR_IDS.length, 'no duplicate anchor IDs across zones');

  const bones = makeHumanBoneMap();
  const resolveBone = makeBoneResolver(bones);
  const fwd = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (const id of ALL_BODY_MAP_ANCHOR_IDS) {
    assert.ok(CONTACT_ANCHOR_BY_ID[id], `anchor ${id} must exist in CONTACT_ANCHOR_BY_ID`);
    assert.ok(getBodyMapZoneForAnchor(id), `anchor ${id} must belong to a zone`);

    const ok = resolveContactAnchorWorld(
      id,
      resolveBone,
      fwd,
      right,
      up,
      1,
      pos,
      norm
    );
    assert.equal(ok, true, `anchor ${id} must resolve on standard rig`);
    assert.ok(
      Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z),
      `anchor ${id} pos must be finite`
    );
    assert.ok(
      Math.abs(norm.length() - 1) < 1e-3,
      `anchor ${id} normal must be unit length (got ${norm.length()})`
    );

    const opp = getOppositeContactAnchorId(id);
    assert.equal(
      getOppositeContactAnchorId(opp),
      id,
      `opposite mapping for ${id} <-> ${opp} must be an involution`
    );
  }

  // Verify key requested anatomical pins exist and have sensible relative placement
  const pLeftChest = new THREE.Vector3();
  const pRightChest = new THREE.Vector3();
  const pLeftNostril = new THREE.Vector3();
  const pRightNostril = new THREE.Vector3();
  const pLeftBlade = new THREE.Vector3();
  const pLowerBack = new THREE.Vector3();
  const pLeftButt = new THREE.Vector3();
  const pLeftToes = new THREE.Vector3();
  const pLeftSole = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  resolveContactAnchorWorld('leftChest', resolveBone, fwd, right, up, 1, pLeftChest, nTmp);
  resolveContactAnchorWorld('rightChest', resolveBone, fwd, right, up, 1, pRightChest, nTmp);
  resolveContactAnchorWorld('leftNostril', resolveBone, fwd, right, up, 1, pLeftNostril, nTmp);
  resolveContactAnchorWorld('rightNostril', resolveBone, fwd, right, up, 1, pRightNostril, nTmp);
  resolveContactAnchorWorld('leftShoulderBlade', resolveBone, fwd, right, up, 1, pLeftBlade, nTmp);
  resolveContactAnchorWorld('lowerBack', resolveBone, fwd, right, up, 1, pLowerBack, nTmp);
  resolveContactAnchorWorld('leftButtock', resolveBone, fwd, right, up, 1, pLeftButt, nTmp);
  resolveContactAnchorWorld('leftToeTip', resolveBone, fwd, right, up, 1, pLeftToes, nTmp);
  resolveContactAnchorWorld('leftFootSole', resolveBone, fwd, right, up, 1, pLeftSole, nTmp);

  assert.ok(pLeftChest.x > 0 && pRightChest.x < 0, 'left/right chest should flank center chest');
  assert.ok(pLeftNostril.x > 0 && pRightNostril.x < 0, 'left/right nostrils should flank nose');
  assert.ok(pLeftBlade.z < bones.chest!.z, 'shoulder blade must be on back (-Z)');
  assert.ok(pLowerBack.z < bones.spine!.z, 'lower back must be on back (-Z)');
  assert.ok(pLeftButt.z < bones.hips!.z, 'buttock must be on back (-Z)');
  assert.ok(pLeftToes.z > bones.leftFoot!.z, 'toe tip must be forward of ankle');
  assert.ok(pLeftSole.y < bones.leftFoot!.y, 'foot sole must be below ankle');
  assert.ok(
    BODY_MAP_CONNECT_SOURCES.length >= 11,
    'Connect Part A -> B should expose palms, backs, fingers, soles & toes'
  );
});

test('deriveBodyMapOffsetsFromFaceRig accurately bridges elongated horse muzzle landmarks without duplicate work', () => {
  // Simulate Nigel (anthropomorphic horse) with elongated muzzle (+0.34m forward Z)
  const headOriginToCenterChar: [number, number, number] = [0, 0.1, 0.01];
  const bones = makeHumanBoneMap();
  const headOrigin = bones.head!.clone().sub(
    new THREE.Vector3(headOriginToCenterChar[0], headOriginToCenterChar[1], headOriginToCenterChar[2])
  );
  const neckSpan = bones.head!.distanceTo(bones.chest!);
  const headRadius = THREE.MathUtils.clamp(neckSpan * 0.42, 0.09, 0.28);

  const horseFaceRig = {
    enabled: true,
    eyeL: { position: [0.06, 0.16, 0.14], radius: 0.025 },
    eyeR: { position: [-0.06, 0.16, 0.14], radius: 0.025 },
    landmarks: {
      nostrilL: { position: [0.055, 0.07, 0.34], radius: 0.02 },
      nostrilR: { position: [-0.055, 0.07, 0.34], radius: 0.02 },
      cheekL: { position: [0.095, 0.09, 0.16], radius: 0.03 },
      cheekR: { position: [-0.095, 0.09, 0.16], radius: 0.03 },
      upperLipMid: { position: [0, 0.015, 0.33], radius: 0.02 },
      lowerLipMid: { position: [0, -0.015, 0.31], radius: 0.02 },
    },
  } as unknown as ProceduralFaceRigSettings;

  const bridged = deriveBodyMapOffsetsFromFaceRig({
    faceRig: horseFaceRig,
    headOriginToCenterChar,
    headRadiusChar: headRadius,
  });

  assert.ok(bridged.offsets.leftNostril, 'leftNostril should be auto-bridged');
  assert.ok(bridged.offsets.rightNostril, 'rightNostril should be auto-bridged');
  assert.ok(bridged.offsets.mouth, 'mouth should be auto-bridged from upper/lower lip midpoints');
  assert.ok(bridged.offsets.leftEye && bridged.offsets.rightEye, 'eyes should be auto-bridged');

  // Verify resolveContactAnchorWorld with these bridged offsets lands back on Nigel's exact 3D nostril & mouth!
  const resolveBone = makeBoneResolver(bones);
  const fwd = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const outPos = new THREE.Vector3();
  const outNorm = new THREE.Vector3();

  resolveContactAnchorWorld(
    'leftNostril',
    resolveBone,
    fwd,
    right,
    up,
    1,
    outPos,
    outNorm,
    undefined,
    bridged.offsets
  );
  const expectedNostrilL = headOrigin.clone().add(new THREE.Vector3(0.055, 0.07, 0.34));
  assert.ok(
    outPos.distanceTo(expectedNostrilL) < 0.005,
    `bridged leftNostril should match Face Rig within 5mm (got ${(outPos.distanceTo(expectedNostrilL) * 1000).toFixed(1)}mm)`
  );

  resolveContactAnchorWorld(
    'mouth',
    resolveBone,
    fwd,
    right,
    up,
    1,
    outPos,
    outNorm,
    undefined,
    bridged.offsets
  );
  const expectedMouth = headOrigin.clone().add(new THREE.Vector3(0, 0, 0.32));
  assert.ok(
    outPos.distanceTo(expectedMouth) < 0.005,
    `bridged mouth should match lip midpoint within 5mm (got ${(outPos.distanceTo(expectedMouth) * 1000).toFixed(1)}mm)`
  );
});

test('resolveEffectiveCharacterBodyMap enforces 3-tier precedence and zone reset', () => {
  const faceRig = {
    enabled: true,
    landmarks: {
      nostrilL: { position: [0.05, 0.07, 0.3], radius: 0.02 },
      nostrilR: { position: [-0.05, 0.07, 0.3], radius: 0.02 },
    },
  } as unknown as ProceduralFaceRigSettings;

  // Tier 1: auto-bridged from Face Rig
  const tier1 = resolveEffectiveCharacterBodyMap({ faceRig });
  assert.equal(tier1.bridgedIds.has('leftNostril'), true);
  assert.equal(tier1.assetSavedIds.has('leftNostril'), false);

  // Tier 2: manual override saved on Character Asset beats Face Rig auto-bridge and mirrors L/R
  let assetMap = buildUpdatedCharacterBodyMap(undefined, 'leftNostril', [0.02, 0.01, 0.18], {
    nextNormal: [0.3, 0.1, 0.95],
    mirrorPaired: true,
  });
  assetMap = buildUpdatedCharacterBodyMap(assetMap, 'leftChest', [0.01, 0.02, 0.04], {
    nextNormal: [0.2, 0, 0.98],
    mirrorPaired: false,
  });

  const tier2 = resolveEffectiveCharacterBodyMap({ assetBodyMap: assetMap, faceRig });
  assert.equal(tier2.bridgedIds.has('leftNostril'), false, 'manual override should beat auto-bridge');
  assert.equal(tier2.assetSavedIds.has('leftNostril'), true);
  assert.equal(tier2.assetSavedIds.has('rightNostril'), true, 'mirrored rightNostril should also be saved');
  assert.deepEqual(tier2.anchorOffsets?.rightNostril, [-0.02, 0.01, 0.18]);
  assert.equal(tier2.assetSavedIds.has('leftChest'), true);

  // Resetting only torsoFront clears leftChest while keeping headFace nostrils intact
  const afterResetTorso = resetCharacterBodyMapZone(assetMap, 'torsoFront');
  const afterRes = resolveEffectiveCharacterBodyMap({ assetBodyMap: afterResetTorso, faceRig });
  assert.equal(afterRes.assetSavedIds.has('leftChest'), false);
  assert.equal(afterRes.assetSavedIds.has('leftNostril'), true);

  // Tier 3: per-scene override takes highest precedence
  const tier3 = resolveEffectiveCharacterBodyMap({
    assetBodyMap: assetMap,
    sceneAnchorOffsets: { leftChest: [0.05, 0.05, 0.05] },
    faceRig,
  });
  assert.deepEqual(tier3.anchorOffsets?.leftChest, [0.05, 0.05, 0.05]);
});

test('raycastSnapAnchorToCharacterMesh snaps pins onto 3D skin mesh with outward surface normal', () => {
  const bones = makeHumanBoneMap();
  const resolveBone = makeBoneResolver(bones);
  const charGroup = new THREE.Group();
  // Put a realistic torso sphere skin mesh around chest (radius 0.22m, slightly wider than default 0.14m!)
  const chestSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 16),
    new THREE.MeshBasicMaterial()
  );
  chestSphere.position.copy(bones.chest!);
  charGroup.add(chestSphere);
  charGroup.updateMatrixWorld(true);

  const hit = raycastSnapAnchorToCharacterMesh({
    anchorId: 'chest' as StoryContactAnchorId,
    characterRoot: charGroup,
    resolveBoneWorldPos: resolveBone,
    charForwardWorld: new THREE.Vector3(0, 0, 1),
    charRightWorld: new THREE.Vector3(1, 0, 0),
    charUpWorld: new THREE.Vector3(0, 1, 0),
    charScale: 1,
  });

  assert.ok(hit, 'raycast should hit chest skin mesh');
  assert.ok(
    Math.abs(hit.hitWorldPos[2] - (bones.chest!.z + 0.22)) < 0.015,
    `hit Z should land on the 0.22m front surface of chest sphere (got ${hit.hitWorldPos[2].toFixed(3)})`
  );
  assert.ok(hit.normal[2] > 0.9, `outward normal should face +Z forward (got ${hit.normal.join(',')})`);

  chestSphere.geometry.dispose();
  (chestSphere.material as THREE.Material).dispose();
});

test('raycastScreenPointToCharacterMesh conforms pins flush to skin mesh in both Perspective and Orthographic pan/zoom', () => {
  const headSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 24, 16),
    new THREE.MeshBasicMaterial()
  );
  const headBase = new THREE.Vector3(0, 1.62, 0.01);
  headSphere.position.copy(headBase);
  headSphere.updateMatrixWorld(true);

  const fwd = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);

  // 1) Perspective camera front-center hit
  const persp = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  persp.position.set(0, 1.62, 2.0);
  persp.lookAt(headBase);
  persp.updateMatrixWorld(true);

  const perspHit = raycastScreenPointToCharacterMesh({
    ndcX: 0,
    ndcY: 0,
    camera: persp,
    skinMeshes: [headSphere],
    anchorBaseWorldPos: headBase,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1,
  });
  assert.ok(perspHit, 'perspective raycast should hit front face of head sphere');
  assert.ok(
    Math.abs(perspHit.offset[2] - 0.18) < 0.01,
    `perspective offset[2] should sit flush on 0.18m front surface (got ${perspHit.offset[2].toFixed(3)})`
  );
  assert.ok(perspHit.normal[2] > 0.95, `front normal should point +Z (got ${perspHit.normal.join(',')})`);

  // 2) Orthographic side-profile camera with strong zoom & pan offset (ensures parallel ortho projection stays flush)
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
  ortho.zoom = 2.5;
  ortho.updateProjectionMatrix();
  // Looking from character Left (+X) toward head center with vertical pan (+0.09 up)
  ortho.position.set(3.0, headBase.y + 0.09, headBase.z);
  ortho.lookAt(0, headBase.y + 0.09, headBase.z);
  ortho.updateMatrixWorld(true);

  const orthoHit = raycastScreenPointToCharacterMesh({
    ndcX: 0,
    ndcY: 0,
    camera: ortho,
    skinMeshes: [headSphere],
    anchorBaseWorldPos: headBase,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1,
  });
  assert.ok(orthoHit, 'orthographic side-profile raycast should hit head sphere even after pan/zoom');
  assert.ok(
    Math.abs(orthoHit.offset[1] - 0.09) < 0.01,
    `ortho parallel ray at panned height +0.09 should hit exact +0.09 height (got ${orthoHit.offset[1].toFixed(3)})`
  );
  assert.ok(
    orthoHit.normal[0] > 0.75,
    `side hit normal should point toward +X viewer side (got ${orthoHit.normal.join(',')})`
  );

  // 3) Double-sided inward-facing plane normal should automatically flip toward the camera
  const inwardPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.6),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  );
  // Rotate PlaneGeometry 180 deg around Y so its geometric face normal points -Z (away from +Z camera)
  inwardPlane.rotation.y = Math.PI;
  inwardPlane.position.copy(headBase);
  inwardPlane.updateMatrixWorld(true);

  const flippedHit = raycastScreenPointToCharacterMesh({
    ndcX: 0,
    ndcY: 0,
    camera: persp,
    skinMeshes: [inwardPlane],
    anchorBaseWorldPos: headBase,
    charForwardWorld: fwd,
    charRightWorld: right,
    charUpWorld: up,
    charScale: 1,
  });
  assert.ok(flippedHit, 'double-sided inward mesh should still register hit');
  assert.ok(
    flippedHit.normal[2] > 0.95,
    `inward face normal must flip toward camera +Z (got ${flippedHit.normal.join(',')})`
  );

  headSphere.geometry.dispose();
  (headSphere.material as THREE.Material).dispose();
  inwardPlane.geometry.dispose();
  (inwardPlane.material as THREE.Material).dispose();
});

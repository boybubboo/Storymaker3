import * as THREE from 'three';
import type {
  StoryStageSenseFilterMode,
  StoryStageSenseTag,
} from '../../types/maker';
import {
  STAGE_SENSE_TAG_META,
  resolveTargetDisplayTag,
  type StageSenseScannedTarget,
} from './storyStageSense';

interface TargetVisualEntry {
  group: THREE.Group;
  hullMesh: THREE.Mesh;
  wireLines: THREE.LineSegments;
  pinGroup: THREE.Group;
  pinSphere: THREE.Mesh;
  pinRing: THREE.Mesh;
  pinStem: THREE.Mesh;
  ledgeGroup: THREE.Group;
  ledgeSphere: THREE.Mesh;
  climbLine: THREE.Line;
  hullMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
  pinMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  climbLineMat: THREE.LineBasicMaterial;
  climbLineGeo: THREE.BufferGeometry;
}

/**
 * Lightweight, pooled 3D overlay renderer for Stage Sense interactive world objects.
 * Renders colored glow hulls (Blue=Pick Up, Orange=Sit On, Yellow=Climb, Green=Walk Over),
 * clickable top Contact Pins, and Climb Top-Ledge Pins with zero per-frame allocations.
 */
export class StoryStageSenseVisuals {
  public readonly root: THREE.Group;

  private readonly unitBoxGeo: THREE.BoxGeometry;
  private readonly unitEdgesGeo: THREE.EdgesGeometry;
  private readonly pinSphereGeo: THREE.SphereGeometry;
  private readonly pinRingGeo: THREE.RingGeometry;
  private readonly pinStemGeo: THREE.CylinderGeometry;

  private readonly entries = new Map<string, TargetVisualEntry>();
  private readonly pickTargets: THREE.Object3D[] = [];

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'story_stage_sense_root';
    this.root.visible = false;

    this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.unitEdgesGeo = new THREE.EdgesGeometry(this.unitBoxGeo);
    this.pinSphereGeo = new THREE.SphereGeometry(0.085, 14, 10);
    this.pinRingGeo = new THREE.RingGeometry(0.11, 0.165, 22);
    this.pinRingGeo.rotateX(-Math.PI / 2);
    this.pinStemGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8);
  }

  private createEntry(targetId: string): TargetVisualEntry {
    const group = new THREE.Group();
    group.userData.stageSenseTargetId = targetId;

    const hullMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hullMesh = new THREE.Mesh(this.unitBoxGeo, hullMat);
    hullMesh.renderOrder = 14;
    hullMesh.userData.stageSenseTargetId = targetId;
    group.add(hullMesh);

    const wireMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const wireLines = new THREE.LineSegments(this.unitEdgesGeo, wireMat);
    wireLines.renderOrder = 15;
    group.add(wireLines);

    const pinMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
    });

    const pinGroup = new THREE.Group();
    pinGroup.userData.stageSenseTargetId = targetId;

    const pinRing = new THREE.Mesh(this.pinRingGeo, ringMat);
    pinRing.position.y = 0.015;
    pinRing.renderOrder = 16;
    pinRing.userData.stageSenseTargetId = targetId;
    pinGroup.add(pinRing);

    const pinStem = new THREE.Mesh(this.pinStemGeo, pinMat);
    pinStem.position.y = 0.14;
    pinStem.renderOrder = 16;
    pinStem.userData.stageSenseTargetId = targetId;
    pinGroup.add(pinStem);

    const pinSphere = new THREE.Mesh(this.pinSphereGeo, pinMat);
    pinSphere.position.y = 0.27;
    pinSphere.renderOrder = 17;
    pinSphere.userData.stageSenseTargetId = targetId;
    pinGroup.add(pinSphere);

    group.add(pinGroup);

    const ledgeGroup = new THREE.Group();
    ledgeGroup.visible = false;
    ledgeGroup.userData.stageSenseTargetId = targetId;

    const ledgeSphere = new THREE.Mesh(this.pinSphereGeo, pinMat);
    ledgeSphere.scale.setScalar(0.82);
    ledgeSphere.renderOrder = 17;
    ledgeSphere.userData.stageSenseTargetId = targetId;
    ledgeGroup.add(ledgeSphere);
    group.add(ledgeGroup);

    const climbLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    const climbLineMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const climbLine = new THREE.Line(climbLineGeo, climbLineMat);
    climbLine.visible = false;
    climbLine.renderOrder = 16;
    group.add(climbLine);

    this.root.add(group);

    return {
      group,
      hullMesh,
      wireLines,
      pinGroup,
      pinSphere,
      pinRing,
      pinStem,
      ledgeGroup,
      ledgeSphere,
      climbLine,
      hullMat,
      wireMat,
      pinMat,
      ringMat,
      climbLineMat,
      climbLineGeo,
    };
  }

  private removeEntry(targetId: string) {
    const entry = this.entries.get(targetId);
    if (!entry) return;
    this.root.remove(entry.group);
    entry.hullMat.dispose();
    entry.wireMat.dispose();
    entry.pinMat.dispose();
    entry.ringMat.dispose();
    entry.climbLineMat.dispose();
    entry.climbLineGeo.dispose();
    this.entries.delete(targetId);
  }

  public sync(
    targets: StageSenseScannedTarget[],
    filterMode: StoryStageSenseFilterMode,
    selectedTargetId: string | null,
    isPreviewMode: boolean
  ): void {
    this.pickTargets.length = 0;

    if (isPreviewMode || filterMode === 'off') {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    const activeIds = new Set<string>();

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const displayTag: StoryStageSenseTag | null = resolveTargetDisplayTag(
        target,
        filterMode
      );
      if (!displayTag) continue;

      activeIds.add(target.id);
      let entry = this.entries.get(target.id);
      if (!entry) {
        entry = this.createEntry(target.id);
        this.entries.set(target.id, entry);
      }

      const meta = STAGE_SENSE_TAG_META[displayTag];
      const isSelected = target.id === selectedTargetId;
      const colorHex = meta.colorInt;

      entry.group.visible = true;

      // Glow bounding volume
      const pad = isSelected ? 0.08 : 0.04;
      const sx = Math.max(0.22, target.size[0] + pad);
      const sy = Math.max(0.18, target.size[1] + pad);
      const sz = Math.max(0.22, target.size[2] + pad);

      entry.hullMesh.position.set(target.center[0], target.center[1], target.center[2]);
      entry.hullMesh.scale.set(sx, sy, sz);
      entry.wireLines.position.set(target.center[0], target.center[1], target.center[2]);
      entry.wireLines.scale.set(sx, sy, sz);

      entry.hullMat.color.setHex(colorHex);
      entry.hullMat.opacity = isSelected ? 0.34 : 0.16;
      entry.wireMat.color.setHex(isSelected ? 0xffffff : colorHex);
      entry.wireMat.opacity = isSelected ? 1.0 : 0.85;

      // Primary Contact Pin
      entry.pinGroup.position.set(
        target.contactPin[0],
        target.contactPin[1],
        target.contactPin[2]
      );
      const pinScale = isSelected ? 1.32 : 1.0;
      entry.pinGroup.scale.setScalar(pinScale);
      entry.pinMat.color.setHex(colorHex);
      entry.ringMat.color.setHex(isSelected ? 0xf3c454 : 0xffffff);

      // Top Ledge Pin + guide line for climbable targets
      if (target.ledgePin && (displayTag === 'climb' || isSelected)) {
        entry.ledgeGroup.visible = true;
        entry.ledgeGroup.position.set(
          target.ledgePin[0],
          target.ledgePin[1],
          target.ledgePin[2]
        );
        entry.climbLine.visible = true;
        const posAttr = entry.climbLineGeo.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        posAttr.setXYZ(0, target.contactPin[0], target.contactPin[1] + 0.12, target.contactPin[2]);
        posAttr.setXYZ(1, target.ledgePin[0], target.ledgePin[1], target.ledgePin[2]);
        posAttr.needsUpdate = true;
        entry.climbLineMat.color.setHex(colorHex);
      } else {
        entry.ledgeGroup.visible = false;
        entry.climbLine.visible = false;
      }

      this.pickTargets.push(entry.hullMesh, entry.pinSphere, entry.pinRing);
      if (entry.ledgeGroup.visible) {
        this.pickTargets.push(entry.ledgeSphere);
      }
    }

    // Prune stale entries not in the current active set
    for (const id of Array.from(this.entries.keys())) {
      if (!activeIds.has(id)) {
        this.removeEntry(id);
      }
    }
  }

  public getPickTargets(): THREE.Object3D[] {
    return this.pickTargets;
  }

  public dispose(): void {
    for (const id of Array.from(this.entries.keys())) {
      this.removeEntry(id);
    }
    this.unitBoxGeo.dispose();
    this.unitEdgesGeo.dispose();
    this.pinSphereGeo.dispose();
    this.pinRingGeo.dispose();
    this.pinStemGeo.dispose();
    this.pickTargets.length = 0;
  }
}

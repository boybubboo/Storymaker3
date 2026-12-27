import * as THREE from 'three';
import type {
  EntityKind,
  GameLevel,
  PropPresetId,
  RockSizeClass,
  StorySceneItem,
  StoryStageSenseConfig,
  StoryStageSenseFilterMode,
  StoryStageSenseOverride,
  StoryStageSenseTag,
} from '../../types/maker';
import type { IslandSceneHandles } from '../../three/island/types';
import { levelBoardToWorld } from '../../utils/terrain';
import { sampleStoryWorldGroundY } from './storyTerrainGround';

export interface StageSenseTagMeta {
  id: StoryStageSenseTag;
  label: string;
  shortLabel: string;
  colorHex: string;
  colorInt: number;
  hint: string;
}

export const STAGE_SENSE_TAG_META: Record<StoryStageSenseTag, StageSenseTagMeta> = {
  pickup: {
    id: 'pickup',
    label: 'Pick Up',
    shortLabel: 'Pick Up',
    colorHex: '#38BDF8',
    colorInt: 0x38bdf8,
    hint: 'Small rocks, sticks & portable props that can be lifted and thrown',
  },
  sit: {
    id: 'sit',
    label: 'Sit On',
    shortLabel: 'Sit On',
    colorHex: '#FB923C',
    colorInt: 0xfb923c,
    hint: 'Logs, stumps, boulders & benches with a seat-height top surface',
  },
  climb: {
    id: 'climb',
    label: 'Climb',
    shortLabel: 'Climb',
    colorHex: '#FACC15',
    colorInt: 0xfacc15,
    hint: 'Tall boulders, ledges & steep angled rock faces or mountain walls',
  },
  stepOver: {
    id: 'stepOver',
    label: 'Walk Over',
    shortLabel: 'Walk Over',
    colorHex: '#4ADE80',
    colorInt: 0x4ade80,
    hint: 'Fallen logs, low rocks & obstacles a walking path can step or hop over',
  },
};

export const STAGE_SENSE_TAG_ORDER: StoryStageSenseTag[] = [
  'pickup',
  'sit',
  'climb',
  'stepOver',
];

export const DEFAULT_STAGE_SENSE_CONFIG: StoryStageSenseConfig = {
  filterMode: 'off',
  scanRadiusMeters: 22,
  terrainAwarenessEnabled: true,
  overrides: {},
};

export type StageSenseSourceKind =
  | 'sceneItem'
  | 'worldScatter'
  | 'worldEntity'
  | 'worldTerrainCliff';

export interface StageSenseScannedTarget {
  id: string;
  name: string;
  sourceKind: StageSenseSourceKind;
  /** Original ID in sceneState.items, harvestableScatter, or level.entities */
  sourceId: string;
  /** Center of bounding volume in world coordinates */
  center: [number, number, number];
  /** Full bounding box dimensions (width X, height Y, depth Z) in meters */
  size: [number, number, number];
  /** Grounded bottom Y of the object */
  minY: number;
  /** Top surface Y of the object */
  maxY: number;
  /** Auto-detected interactive tags before user override */
  autoTags: StoryStageSenseTag[];
  /** Effective interactive tags (user override if present, else autoTags) */
  tags: StoryStageSenseTag[];
  /** Primary contact pin position (seat center, grip handle, step-over crest, or climb base) */
  contactPin: [number, number, number];
  /** Base auto contact pin before user offset */
  baseContactPin: [number, number, number];
  /** Top ledge contact pin for climbable faces / tall boulders */
  ledgePin?: [number, number, number];
  baseLedgePin?: [number, number, number];
  /** Surface slope in degrees (especially useful for terrain cliffs & angled rock walls) */
  slopeDeg?: number;
  /** Distance from active camera in meters */
  distanceToCamera: number;
  /** Whether physics (gravity/bounce on drop or throw) should activate on interaction */
  physicsReady: boolean;
  /** Optional metadata for on-demand promotion to a full StorySceneItem */
  promoteMeta?: {
    entityKind?: EntityKind;
    propPreset?: PropPresetId;
    rockClass?: RockSizeClass;
    customAssetId?: string;
    styleTint?: string;
    rotationDeg?: [number, number, number];
    scale?: [number, number, number];
  };
  hasOverride: boolean;
}

export interface StageSenseClassifyInput {
  name: string;
  sourceKind: StageSenseSourceKind;
  entityKind?: EntityKind;
  propPreset?: PropPresetId;
  rockClass?: RockSizeClass;
  width: number;
  height: number;
  depth: number;
  slopeDeg?: number;
  pickupableHint?: boolean;
}

export interface StageSenseClassifyResult {
  tags: StoryStageSenseTag[];
  physicsReady: boolean;
}

const PICKUP_NAME_RE =
  /\b(pebble|small rock|stone|stick|branch|twig|bottle|cup|mug|mug|book|key|gem|coin|apple|fruit|sword|torch|lantern|tool|ball|bowl|hammer|axe|pot|vase|jar|skull|scroll|wand|mushroom)\b/i;
const SIT_NAME_RE =
  /\b(chair|stool|bench|sofa|couch|log|stump|chopping|bed|throne|seat|picnic|boulder|crate|box|chest|ledge|step)\b/i;
const CLIMB_NAME_RE =
  /\b(cliff|wall|mountain|crag|ridge|rock face|pillar|tower|ladder|arch|ruin|spire|boulder|ramp|hill)\b/i;
const STEP_OVER_NAME_RE =
  /\b(log|fallen|barrier|curb|fence|hedge|stump|rock|stone|boulder|branch|root|mound|pipe|beam|plank|step)\b/i;

/**
 * Pure deterministic classifier that assigns one or more interactive Stage Sense tags
 * (`pickup`, `sit`, `climb`, `stepOver`) from an object's dimensions, kind, rock class,
 * slope, and semantic name.
 */
export function classifyStageSenseObject(
  input: StageSenseClassifyInput
): StageSenseClassifyResult {
  const w = Math.max(0.04, input.width);
  const h = Math.max(0.04, input.height);
  const d = Math.max(0.04, input.depth);
  const footprint = Math.max(w, d);
  const maxDim = Math.max(w, h, d);
  const slopeDeg = input.slopeDeg ?? 0;
  const name = input.name || '';

  const tags = new Set<StoryStageSenseTag>();
  let physicsReady = false;

  if (input.sourceKind === 'worldTerrainCliff') {
    if (slopeDeg >= 38 && h >= 1.0) {
      tags.add('climb');
    }
    return { tags: Array.from(tags), physicsReady: false };
  }

  // Rock scatter classification via RockSizeClass
  if (input.rockClass) {
    if (input.rockClass === 'pebble' || (input.rockClass === 'rock' && maxDim <= 0.62)) {
      tags.add('pickup');
      physicsReady = true;
    } else if (input.rockClass === 'rock') {
      tags.add('stepOver');
      if (h >= 0.28 && h <= 0.85 && footprint >= 0.35) tags.add('sit');
      if (maxDim <= 0.72) {
        tags.add('pickup');
        physicsReady = true;
      }
    } else if (input.rockClass === 'boulder') {
      if (h >= 0.3 && h <= 0.95) tags.add('sit');
      if (h <= 1.15) tags.add('stepOver');
      if (h >= 1.0) tags.add('climb');
    } else if (input.rockClass === 'largeBoulder') {
      tags.add('climb');
      if (h <= 1.25) tags.add('sit');
    }
    return { tags: Array.from(tags), physicsReady };
  }

  // Known World prop presets
  if (input.propPreset === 'choppingLog' || input.propPreset === 'bed') {
    tags.add('sit');
    tags.add('stepOver');
  } else if (input.propPreset === 'roadBarrier') {
    tags.add('stepOver');
  } else if (input.propPreset === 'ramp') {
    tags.add('climb');
    tags.add('stepOver');
  } else if (input.propPreset === 'craftingBench' || input.propPreset === 'savePlinth') {
    tags.add('sit');
  }

  // Entity kind hints
  if (
    input.pickupableHint ||
    input.entityKind === 'pickup' ||
    input.entityKind === 'key'
  ) {
    tags.add('pickup');
    physicsReady = true;
  }

  // Dimensional & semantic rules
  if (
    (maxDim <= 0.58 && h <= 0.52) ||
    (PICKUP_NAME_RE.test(name) && maxDim <= 0.95)
  ) {
    tags.add('pickup');
    physicsReady = true;
  }

  // Sit-on height window (roughly knee to hip height, with enough horizontal support)
  if (
    (h >= 0.26 && h <= 0.88 && footprint >= 0.32 && footprint <= 4.2) ||
    (SIT_NAME_RE.test(name) && h >= 0.22 && h <= 1.05)
  ) {
    tags.add('sit');
  }

  // Walk-over / vault obstacle window (low to waist-high, not too massive to step/hop over)
  if (
    (h >= 0.12 && h <= 1.08 && Math.min(w, d) <= 2.4 && footprint >= 0.24) ||
    (STEP_OVER_NAME_RE.test(name) && h >= 0.1 && h <= 1.15)
  ) {
    tags.add('stepOver');
  }

  // Climbable tall surfaces, angled rock faces, cliffs, crates, pillars
  if (
    h >= 1.18 ||
    slopeDeg >= 42 ||
    (CLIMB_NAME_RE.test(name) && h >= 0.95)
  ) {
    tags.add('climb');
  }

  // Exclude very tiny decorative grass/flowers if no tag matched
  return {
    tags: STAGE_SENSE_TAG_ORDER.filter((t) => tags.has(t)),
    physicsReady,
  };
}

/**
 * Picks the display color/tag for an object given the active Stage Sense filter mode.
 */
export function resolveTargetDisplayTag(
  target: StageSenseScannedTarget,
  filterMode: StoryStageSenseFilterMode
): StoryStageSenseTag | null {
  if (filterMode === 'off' || target.tags.length === 0) return null;
  if (filterMode === 'all') {
    // Priority order when showing all: pickup -> sit -> climb -> stepOver
    return target.tags[0] ?? null;
  }
  return target.tags.includes(filterMode) ? filterMode : null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function addOffset(
  base: [number, number, number],
  offset?: [number, number, number]
): [number, number, number] {
  if (!offset) return base;
  return [
    round3(base[0] + offset[0]),
    round3(base[1] + offset[1]),
    round3(base[2] + offset[2]),
  ];
}

function isPointInCameraViewAndRadius(
  point: THREE.Vector3,
  camPos: THREE.Vector3,
  maxRadius: number,
  frustum: THREE.Frustum | null
): { visible: boolean; dist: number } {
  const dist = point.distanceTo(camPos);
  if (dist > maxRadius) return { visible: false, dist };
  if (!frustum) return { visible: true, dist };
  // Give a small generous bounding sphere margin so objects partially at screen edges still register
  _testSphere.center.copy(point);
  _testSphere.radius = 1.15;
  return { visible: frustum.intersectsSphere(_testSphere), dist };
}

const _testPoint = new THREE.Vector3();
const _testSphere = new THREE.Sphere();
const _frustumMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();

export interface ScanStageSenseParams {
  cameraPosition: [number, number, number];
  /** Optional active Three.js camera for exact frame frustum culling */
  camera?: THREE.Camera | null;
  scanRadiusMeters: number;
  sceneItems: StorySceneItem[];
  /** Optional live 3D bounds measurer for Story scene items */
  measureSceneItemBounds?: (
    itemId: string
  ) => {
    center: [number, number, number];
    size: [number, number, number];
    minY: number;
    maxY: number;
  } | null;
  worldImported: boolean;
  currentLevel?: GameLevel | null;
  worldHandles?: IslandSceneHandles | null;
  overrides?: Record<string, StoryStageSenseOverride>;
  maxTargets?: number;
}

/**
 * Scans interactive objects inside the active camera frame and view distance radius:
 * 1) Story scene props (`StorySceneItem` with `kind === 'object'`)
 * 2) Imported World Maker rocks & harvestable scatter (`worldHandles.harvestableScatter`)
 * 3) Imported World Maker placed entities (`currentLevel.entities`)
 * 4) Steep climbable terrain cliff faces (`sampleStoryWorldGroundY`)
 */
export function scanStageSenseTargets(
  params: ScanStageSenseParams
): StageSenseScannedTarget[] {
  const {
    cameraPosition,
    camera,
    scanRadiusMeters,
    sceneItems,
    measureSceneItemBounds,
    worldImported,
    currentLevel,
    worldHandles,
    overrides = {},
    maxTargets = 48,
  } = params;

  const radius = Math.max(6, Math.min(50, scanRadiusMeters || 22));
  const camPos = new THREE.Vector3(cameraPosition[0], cameraPosition[1], cameraPosition[2]);

  let activeFrustum: THREE.Frustum | null = null;
  if (camera) {
    camera.updateMatrixWorld();
    _frustumMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_frustumMatrix);
    activeFrustum = _frustum;
  }

  const results: StageSenseScannedTarget[] = [];

  const pushCandidate = (candidate: Omit<StageSenseScannedTarget, 'tags' | 'contactPin' | 'ledgePin' | 'hasOverride'> & {
    override?: StoryStageSenseOverride;
  }) => {
    const ov = candidate.override;
    if (ov?.disabled) return;
    const effectiveTags =
      ov?.tags !== undefined ? ov.tags : candidate.autoTags;
    if (effectiveTags.length === 0 && !ov) return;

    const finalPhysics =
      ov?.physicsReady !== undefined ? ov.physicsReady : candidate.physicsReady;
    const finalName = ov?.customName?.trim() || candidate.name;
    const finalContactPin = addOffset(candidate.baseContactPin, ov?.contactPinOffset);
    const finalLedgePin = candidate.baseLedgePin
      ? addOffset(candidate.baseLedgePin, ov?.ledgePinOffset)
      : effectiveTags.includes('climb')
      ? addOffset(
          [candidate.center[0], round3(candidate.maxY), candidate.center[2]],
          ov?.ledgePinOffset
        )
      : undefined;

    results.push({
      id: candidate.id,
      name: finalName,
      sourceKind: candidate.sourceKind,
      sourceId: candidate.sourceId,
      center: candidate.center,
      size: candidate.size,
      minY: candidate.minY,
      maxY: candidate.maxY,
      autoTags: candidate.autoTags,
      tags: effectiveTags,
      baseContactPin: candidate.baseContactPin,
      contactPin: finalContactPin,
      baseLedgePin: candidate.baseLedgePin,
      ledgePin: finalLedgePin,
      slopeDeg: candidate.slopeDeg,
      distanceToCamera: candidate.distanceToCamera,
      physicsReady: finalPhysics,
      promoteMeta: candidate.promoteMeta,
      hasOverride: Boolean(ov),
    });
  };

  // 1. Story Scene Props
  for (const item of sceneItems) {
    if (item.kind !== 'object' || !item.visible) continue;
    const measured = measureSceneItemBounds?.(item.id);
    const sx = Math.max(0.12, item.scale?.[0] ?? 1);
    const sy = Math.max(0.12, item.scale?.[1] ?? 1);
    const sz = Math.max(0.12, item.scale?.[2] ?? 1);
    const center: [number, number, number] = measured
      ? measured.center
      : [item.position[0], item.position[1] + sy * 0.5, item.position[2]];
    const size: [number, number, number] = measured
      ? measured.size
      : [sx, sy, sz];
    const minY = measured ? measured.minY : item.position[1];
    const maxY = measured ? measured.maxY : item.position[1] + sy;

    _testPoint.set(center[0], center[1], center[2]);
    const check = isPointInCameraViewAndRadius(_testPoint, camPos, radius, activeFrustum);
    if (!check.visible) continue;

    const cls = classifyStageSenseObject({
      name: item.name,
      sourceKind: 'sceneItem',
      entityKind: item.entityKind,
      width: size[0],
      height: size[1],
      depth: size[2],
    });
    const id = `ss_item_${item.id}`;
    const baseContactPin: [number, number, number] = cls.tags.includes('climb') && !cls.tags.includes('sit')
      ? [round3(center[0]), round3(minY + Math.min(0.65, size[1] * 0.35)), round3(center[2])]
      : [round3(center[0]), round3(maxY), round3(center[2])];
    const baseLedgePin: [number, number, number] | undefined = cls.tags.includes('climb')
      ? [round3(center[0]), round3(maxY), round3(center[2])]
      : undefined;

    pushCandidate({
      id,
      name: item.name,
      sourceKind: 'sceneItem',
      sourceId: item.id,
      center: [round3(center[0]), round3(center[1]), round3(center[2])],
      size: [round3(size[0]), round3(size[1]), round3(size[2])],
      minY: round3(minY),
      maxY: round3(maxY),
      autoTags: cls.tags,
      baseContactPin,
      baseLedgePin,
      distanceToCamera: round3(check.dist),
      physicsReady:
        item.propPhysics?.mode === 'dynamic' ? true : cls.physicsReady,
      override: overrides[id],
    });
  }

  // 2. Imported World Scatter Rocks & Props
  if (worldImported && worldHandles?.harvestableScatter) {
    for (const sc of worldHandles.harvestableScatter) {
      if (sc.collected) continue;
      if (sc.scatterKind !== 'rock' && sc.scatterKind !== 'mushroom') continue;

      const s = Math.max(0.12, sc.size || 0.5);
      const heightMult =
        sc.scatterKind === 'mushroom'
          ? 0.55
          : sc.rockClass === 'largeBoulder'
          ? 1.18
          : sc.rockClass === 'boulder'
          ? 0.85
          : sc.rockClass === 'rock'
          ? 0.65
          : 0.42;
      const width = s * (sc.scatterKind === 'rock' ? 1.15 : 0.6);
      const height = s * heightMult;
      const depth = s * (sc.scatterKind === 'rock' ? 1.05 : 0.6);
      const minY = sc.y;
      const maxY = sc.y + height;
      const center: [number, number, number] = [sc.x, sc.y + height * 0.5, sc.z];

      _testPoint.set(center[0], center[1], center[2]);
      const check = isPointInCameraViewAndRadius(_testPoint, camPos, radius, activeFrustum);
      if (!check.visible) continue;

      const label =
        sc.scatterKind === 'mushroom'
          ? 'Forest Mushroom'
          : sc.rockClass === 'largeBoulder'
          ? 'Large Boulder'
          : sc.rockClass === 'boulder'
          ? 'Boulder'
          : sc.rockClass === 'pebble'
          ? 'Small Stone'
          : 'Field Rock';

      const cls = classifyStageSenseObject({
        name: label,
        sourceKind: 'worldScatter',
        rockClass: sc.scatterKind === 'rock' ? sc.rockClass ?? 'rock' : undefined,
        width,
        height,
        depth,
        pickupableHint: sc.scatterKind === 'mushroom',
      });
      const id = `ss_scatter_${sc.id}`;
      const baseContactPin: [number, number, number] = [
        round3(sc.x),
        round3(maxY),
        round3(sc.z),
      ];
      const baseLedgePin: [number, number, number] | undefined = cls.tags.includes('climb')
        ? [round3(sc.x), round3(maxY), round3(sc.z)]
        : undefined;

      pushCandidate({
        id,
        name: label,
        sourceKind: 'worldScatter',
        sourceId: sc.id,
        center: [round3(center[0]), round3(center[1]), round3(center[2])],
        size: [round3(width), round3(height), round3(depth)],
        minY: round3(minY),
        maxY: round3(maxY),
        autoTags: cls.tags,
        baseContactPin,
        baseLedgePin,
        distanceToCamera: round3(check.dist),
        physicsReady: cls.physicsReady,
        promoteMeta: {
          entityKind: sc.scatterKind === 'mushroom' ? 'pickup' : 'prop',
          rockClass: sc.rockClass,
          scale: [round3(width), round3(height), round3(depth)],
        },
        override: overrides[id],
      });
    }
  }

  // 3. Imported World Placed Entities (Logs, Stumps, Crates, Benches, Pickups, etc.)
  if (worldImported && currentLevel?.entities?.length) {
    for (const ent of currentLevel.entities) {
      if (
        ent.kind === 'hero' ||
        ent.kind === 'npc' ||
        ent.kind === 'baddie' ||
        ent.kind === 'light' ||
        ent.kind === 'fxEmitter' ||
        ent.kind === 'spawner'
      ) {
        continue;
      }
      const [wx, wz] = levelBoardToWorld(currentLevel, ent.position);
      const groundY = sampleStoryWorldGroundY(currentLevel, wx, wz);
      const sc = Math.max(0.25, (ent.scale || 1) * (ent.modelScaleAdjust || 1));
      // Estimate dimensions cleanly from propPreset/kind + scale
      let w = 0.85 * sc;
      let h = 0.75 * sc;
      let d = 0.85 * sc;
      if (ent.kind === 'pickup' || ent.kind === 'key') {
        w = 0.36 * sc;
        h = 0.36 * sc;
        d = 0.36 * sc;
      } else if (ent.propPreset === 'choppingLog') {
        w = 1.2 * sc;
        h = 0.52 * sc;
        d = 0.52 * sc;
      } else if (ent.propPreset === 'bed') {
        w = 1.9 * sc;
        h = 0.62 * sc;
        d = 1.1 * sc;
      } else if (ent.propPreset === 'roadBarrier') {
        w = 1.5 * sc;
        h = 0.78 * sc;
        d = 0.42 * sc;
      } else if (ent.propPreset === 'ramp') {
        w = 1.8 * sc;
        h = 1.25 * sc;
        d = 2.4 * sc;
      } else if (ent.kind === 'platform') {
        w = 2.2 * sc;
        h = 0.5 * sc;
        d = 2.2 * sc;
      } else if (ent.kind === 'scenery') {
        w = 1.1 * sc;
        h = 1.2 * sc;
        d = 1.1 * sc;
      }

      const minY = groundY + (ent.modelOffsetY ?? 0);
      const maxY = minY + h;
      const center: [number, number, number] = [wx, minY + h * 0.5, wz];

      _testPoint.set(center[0], center[1], center[2]);
      const check = isPointInCameraViewAndRadius(_testPoint, camPos, radius, activeFrustum);
      if (!check.visible) continue;

      const cls = classifyStageSenseObject({
        name: ent.name || ent.propPreset || ent.kind,
        sourceKind: 'worldEntity',
        entityKind: ent.kind,
        propPreset: ent.propPreset,
        width: w,
        height: h,
        depth: d,
        pickupableHint: ent.pickupable,
      });
      const id = `ss_ent_${ent.id}`;
      const baseContactPin: [number, number, number] = [
        round3(wx),
        round3(maxY),
        round3(wz),
      ];
      const baseLedgePin: [number, number, number] | undefined = cls.tags.includes('climb')
        ? [round3(wx), round3(maxY), round3(wz)]
        : undefined;

      pushCandidate({
        id,
        name: ent.name || ent.propPreset || 'World Prop',
        sourceKind: 'worldEntity',
        sourceId: ent.id,
        center: [round3(center[0]), round3(center[1]), round3(center[2])],
        size: [round3(w), round3(h), round3(d)],
        minY: round3(minY),
        maxY: round3(maxY),
        autoTags: cls.tags,
        baseContactPin,
        baseLedgePin,
        distanceToCamera: round3(check.dist),
        physicsReady: cls.physicsReady,
        promoteMeta: {
          entityKind: ent.kind,
          propPreset: ent.propPreset,
          customAssetId: ent.customAssetId,
          rotationDeg: [0, ent.rotation || 0, 0],
          scale: [round3(sc), round3(sc), round3(sc)],
        },
        override: overrides[id],
      });
    }
  }

  // 4. Imported World Steep Terrain Cliff / Rock Wall Faces (Climbable Yellow Zones)
  if (worldImported && currentLevel) {
    const step = 2.4;
    const minX = Math.floor((camPos.x - radius) / step) * step;
    const maxX = Math.ceil((camPos.x + radius) / step) * step;
    const minZ = Math.floor((camPos.z - radius) / step) * step;
    const maxZ = Math.ceil((camPos.z + radius) / step) * step;
    const sampleEps = 0.75;
    const cliffSpots: {
      x: number;
      z: number;
      baseY: number;
      topY: number;
      topX: number;
      topZ: number;
      slopeDeg: number;
      dist: number;
    }[] = [];

    for (let x = minX; x <= maxX; x += step) {
      for (let z = minZ; z <= maxZ; z += step) {
        const yC = sampleStoryWorldGroundY(currentLevel, x, z);
        _testPoint.set(x, yC + 0.8, z);
        const check = isPointInCameraViewAndRadius(_testPoint, camPos, radius, activeFrustum);
        if (!check.visible) continue;

        const yPx = sampleStoryWorldGroundY(currentLevel, x + sampleEps, z);
        const yNx = sampleStoryWorldGroundY(currentLevel, x - sampleEps, z);
        const yPz = sampleStoryWorldGroundY(currentLevel, x, z + sampleEps);
        const yNz = sampleStoryWorldGroundY(currentLevel, x, z - sampleEps);

        const gx = (yPx - yNx) / (2 * sampleEps);
        const gz = (yPz - yNz) / (2 * sampleEps);
        const grad = Math.hypot(gx, gz);
        const slopeDeg = THREE.MathUtils.radToDeg(Math.atan(grad));
        if (slopeDeg < 40) continue;

        // Trace slightly upslope & downslope to measure cliff wall rise
        const dirX = gx / Math.max(1e-4, grad);
        const dirZ = gz / Math.max(1e-4, grad);
        const downY = sampleStoryWorldGroundY(currentLevel, x - dirX * 1.1, z - dirZ * 1.1);
        const upX = x + dirX * 1.3;
        const upZ = z + dirZ * 1.3;
        const upY = sampleStoryWorldGroundY(currentLevel, upX, upZ);
        const rise = upY - downY;
        if (rise < 1.15) continue;

        // Deduplicate neighboring cliff cells within 4.0m so cliffs stay clean, not noisy
        const tooClose = cliffSpots.some(
          (c) => Math.hypot(c.x - x, c.z - z) < 4.0
        );
        if (tooClose) continue;

        cliffSpots.push({
          x,
          z,
          baseY: downY,
          topY: upY,
          topX: upX,
          topZ: upZ,
          slopeDeg,
          dist: check.dist,
        });
      }
    }

    cliffSpots
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 6)
      .forEach((cliff, idx) => {
        const rise = Math.max(1.2, cliff.topY - cliff.baseY);
        const id = `ss_cliff_${Math.round(cliff.x)}_${Math.round(cliff.z)}`;
        const cls = classifyStageSenseObject({
          name: `Rock Wall ${idx + 1}`,
          sourceKind: 'worldTerrainCliff',
          width: 2.2,
          height: rise,
          depth: 1.6,
          slopeDeg: cliff.slopeDeg,
        });
        pushCandidate({
          id,
          name: `Rock Wall ${idx + 1}`,
          sourceKind: 'worldTerrainCliff',
          sourceId: id,
          center: [round3(cliff.x), round3(cliff.baseY + rise * 0.5), round3(cliff.z)],
          size: [2.2, round3(rise), 1.6],
          minY: round3(cliff.baseY),
          maxY: round3(cliff.topY),
          autoTags: cls.tags,
          baseContactPin: [round3(cliff.x), round3(cliff.baseY + 0.12), round3(cliff.z)],
          baseLedgePin: [round3(cliff.topX), round3(cliff.topY + 0.05), round3(cliff.topZ)],
          slopeDeg: Math.round(cliff.slopeDeg),
          distanceToCamera: round3(cliff.dist),
          physicsReady: false,
          override: overrides[id],
        });
      });
  }

  results.sort((a, b) => a.distanceToCamera - b.distanceToCamera);
  return results.slice(0, maxTargets);
}

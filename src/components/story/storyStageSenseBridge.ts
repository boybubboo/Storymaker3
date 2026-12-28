import type {
  StoryPinEndAction,
  StoryPinObstacleActionMode,
  StoryPinPathPlan,
  StoryPropPickupHeight,
  StorySceneItem,
  StoryStageSenseTag,
} from '../../types/story';
import { uid } from '../../utils/terrain';
import type { StoryActionDesignerId } from './storyActionDesigner';
import type { TargetPropBounds } from './storyPinPathPlanner';
import { STAGE_SENSE_TAG_META, type StageSenseScannedTarget } from './storyStageSense';

export type StageSenseDirectActionId =
  | 'walkPickUp'
  | 'pickUpThrow'
  | 'walkSit'
  | 'climbFace'
  | 'stepOver';

export interface StageSenseDirectActionDef {
  id: StageSenseDirectActionId;
  requiredTag: StoryStageSenseTag;
  label: string;
  shortHint: string;
  colorHex: string;
}

export const STAGE_SENSE_DIRECT_ACTIONS: StageSenseDirectActionDef[] = [
  {
    id: 'walkPickUp',
    requiredTag: 'pickup',
    label: 'Walk & Pick Up',
    shortHint: 'Walk to object and grab it into hand',
    colorHex: STAGE_SENSE_TAG_META.pickup.colorHex,
  },
  {
    id: 'pickUpThrow',
    requiredTag: 'pickup',
    label: 'Pick Up & Throw',
    shortHint: 'Walk over, grab, and throw with gravity & bounce',
    colorHex: STAGE_SENSE_TAG_META.pickup.colorHex,
  },
  {
    id: 'walkSit',
    requiredTag: 'sit',
    label: 'Walk & Sit Here',
    shortHint: 'Walk to this contact pin and sit smoothly',
    colorHex: STAGE_SENSE_TAG_META.sit.colorHex,
  },
  {
    id: 'climbFace',
    requiredTag: 'climb',
    label: 'Climb Face',
    shortHint: 'Open Climb Designer tuned to this height & ledge',
    colorHex: STAGE_SENSE_TAG_META.climb.colorHex,
  },
  {
    id: 'stepOver',
    requiredTag: 'stepOver',
    label: 'Step / Jump Over',
    shortHint: 'Add to walk path or open Action Designer to clear it',
    colorHex: STAGE_SENSE_TAG_META.stepOver.colorHex,
  },
];

/**
 * Returns ONLY the direct actions that match the target's active Stage Sense tags.
 */
export function getAvailableDirectActionsForTarget(
  target: Pick<StageSenseScannedTarget, 'tags'>
): StageSenseDirectActionDef[] {
  return STAGE_SENSE_DIRECT_ACTIONS.filter((a) => target.tags.includes(a.requiredTag));
}

/**
 * Converts a Stage Sense target (World rock, log, boulder, cliff, or scene prop)
 * into a TargetPropBounds object usable by Pin & Path and Action Designer.
 */
export function stageSenseTargetToBounds(target: StageSenseScannedTarget): TargetPropBounds {
  const halfX = Math.max(0.12, target.size[0] * 0.5);
  const halfZ = Math.max(0.12, target.size[2] * 0.5);
  const minY = target.minY;
  const maxY = Math.max(minY + 0.12, target.maxY);
  return {
    min: [target.center[0] - halfX, minY, target.center[2] - halfZ],
    max: [target.center[0] + halfX, maxY, target.center[2] + halfZ],
    center: [target.center[0], (minY + maxY) * 0.5, target.center[2]],
    size: [halfX * 2, maxY - minY, halfZ * 2],
    localSize: [halfX * 2, maxY - minY, halfZ * 2],
  };
}

function pointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return {
    dist: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)),
    t,
  };
}

export interface DetectedStageSensePathObstacle {
  target: StageSenseScannedTarget;
  bounds: TargetPropBounds;
  recommendedMode: Exclude<StoryPinObstacleActionMode, 'goAround'>;
  progressAlongPath: number;
}

/**
 * Finds scanned Stage Sense `stepOver` or `climb` objects (including unpromoted World logs,
 * rocks, stumps, boulders, and steep terrain ledges) whose footprints intersect a character's
 * Pin & Path route between `startXZ`, optional `waypointsXZ`, and `endXZ`.
 */
export function findStageSenseObstaclesAlongPath(params: {
  startXZ: [number, number];
  endXZ: [number, number];
  waypointsXZ?: [number, number][];
  stageSenseTargets: StageSenseScannedTarget[];
  /** Exclude already-selected scene item IDs or the destination target itself */
  excludeSceneItemIds?: Set<string>;
  excludeTargetIds?: Set<string>;
}): DetectedStageSensePathObstacle[] {
  const {
    startXZ,
    endXZ,
    waypointsXZ = [],
    stageSenseTargets,
    excludeSceneItemIds,
    excludeTargetIds,
  } = params;

  const polyline: [number, number][] = [startXZ, ...waypointsXZ, endXZ];
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    const len = Math.hypot(
      polyline[i + 1][0] - polyline[i][0],
      polyline[i + 1][1] - polyline[i][1]
    );
    segLengths.push(len);
    totalLen += len;
  }
  if (totalLen < 0.45) return [];

  const detected: DetectedStageSensePathObstacle[] = [];

  for (const target of stageSenseTargets) {
    const canCross = target.tags.includes('stepOver') || target.tags.includes('climb');
    if (!canCross) continue;
    if (excludeTargetIds?.has(target.id)) continue;
    if (target.sourceKind === 'sceneItem' && excludeSceneItemIds?.has(target.sourceId)) {
      continue;
    }

    // Ignore targets sitting directly on top of the start or destination point
    const distStart = Math.hypot(
      target.center[0] - startXZ[0],
      target.center[2] - startXZ[1]
    );
    const distEnd = Math.hypot(
      target.center[0] - endXZ[0],
      target.center[2] - endXZ[1]
    );
    const halfFootprint = Math.max(0.22, Math.hypot(target.size[0], target.size[2]) * 0.36);
    if (distStart < halfFootprint + 0.18 || distEnd < halfFootprint + 0.18) {
      continue;
    }

    let bestDist = Infinity;
    let bestProgress = 0;
    let accum = 0;
    for (let i = 0; i < polyline.length - 1; i++) {
      const hit = pointToSegment2D(
        target.center[0],
        target.center[2],
        polyline[i][0],
        polyline[i][1],
        polyline[i + 1][0],
        polyline[i + 1][1]
      );
      if (hit.dist < bestDist) {
        bestDist = hit.dist;
        bestProgress = (accum + hit.t * segLengths[i]) / totalLen;
      }
      accum += segLengths[i];
    }

    const crossingCorridor = halfFootprint + 0.28;
    if (bestDist <= crossingCorridor && bestProgress > 0.06 && bestProgress < 0.94) {
      const h = target.size[1];
      const recommendedMode: Exclude<StoryPinObstacleActionMode, 'goAround'> =
        target.tags.includes('climb') && h >= 0.95
          ? 'vaultOver'
          : h >= 0.62
          ? 'hopOver'
          : 'stepOver';

      detected.push({
        target,
        bounds: stageSenseTargetToBounds(target),
        recommendedMode,
        progressAlongPath: bestProgress,
      });
    }
  }

  detected.sort((a, b) => a.progressAlongPath - b.progressAlongPath);
  return detected;
}

/**
 * Creates a full editable StorySceneItem from a scanned World Scatter or World Entity target
 * so characters can pick it up, throw it with gravity/bounce physics, or sit/climb on it.
 */
export function buildPromotedSceneItemFromStageSense(
  target: StageSenseScannedTarget,
  newId: string,
  forceDynamicPhysics?: boolean
): StorySceneItem {
  const spawnPos: [number, number, number] = [
    target.center[0],
    target.minY,
    target.center[2],
  ];
  const spawnRot: [number, number, number] = target.promoteMeta?.rotationDeg ?? [0, 0, 0];
  const spawnScale: [number, number, number] = target.promoteMeta?.scale ?? [1, 1, 1];
  const useDynamic = forceDynamicPhysics ?? target.physicsReady;

  return {
    id: newId,
    kind: 'object',
    name: target.name,
    subtitle:
      target.sourceKind === 'worldScatter'
        ? 'Promoted from World Scatter'
        : 'Promoted from World Stage',
    customAssetId: target.promoteMeta?.customAssetId,
    entityKind: target.promoteMeta?.entityKind ?? 'prop',
    styleTint: target.promoteMeta?.styleTint,
    roughness: 0.72,
    textureStyle: 'default',
    propPhysics: {
      mode: useDynamic ? 'dynamic' : 'static',
      gravityScale: 1.0,
      bounciness: 0.38,
      friction: 0.58,
      throwSpeed: useDynamic ? 6.2 : 0,
      throwAngleDeg: 32,
      throwYawDeg: 0,
      spinRate: 140,
    },
    position: spawnPos,
    rotationDeg: spawnRot,
    scale: spawnScale,
    visible: true,
    locked: false,
    animSlot: 'idle',
    animSpeed: 1,
    clipStart: 0,
    clipDuration: 1,
    loop: true,
    volume: 1,
    keyframes: [
      {
        id: `kf_${uid()}`,
        time: 0,
        kind: 'transform',
        position: spawnPos,
        rotationDeg: spawnRot,
        scale: spawnScale,
      },
    ],
  };
}

/**
 * Infers the best StoryPropPickupHeight ('floor' | 'waist' | 'table' | 'overhead')
 * from a target's contact pin elevation above ground.
 */
export function inferPickupHeightFromTarget(
  target: StageSenseScannedTarget
): StoryPropPickupHeight {
  const relH = Math.max(0, target.contactPin[1] - target.minY);
  if (relH <= 0.42) return 'floor';
  if (relH <= 0.85) return 'table';
  if (relH <= 1.25) return 'waist';
  return 'overhead';
}

export interface StageSenseDirectPinPatch {
  mode: 'pinPath' | 'actionDesigner';
  pinPatch?: Partial<StoryPinPathPlan>;
  autoBakePinPath?: boolean;
  actionDesignerOpts?: {
    actionId: StoryActionDesignerId;
    propHeightMeters: number;
    propDepthMeters: number;
  };
}

/**
 * Resolves exact Pin & Path or Action Designer settings for a one-click Stage Sense action.
 */
export function resolveStageSenseDirectActionPlan(params: {
  actionId: StageSenseDirectActionId;
  target: StageSenseScannedTarget;
  resolvedSceneItemId: string | null;
  cameraPosition?: [number, number, number] | null;
  characterPosition?: [number, number, number] | null;
  characterYawDeg?: number;
  startTimeNorm?: number;
}): StageSenseDirectPinPatch {
  const {
    actionId,
    target,
    resolvedSceneItemId,
    cameraPosition,
    characterPosition,
    characterYawDeg = 0,
    startTimeNorm = 0,
  } = params;

  const faceCamYaw = cameraPosition
    ? Number(
        (
          (Math.atan2(
            cameraPosition[0] - target.contactPin[0],
            cameraPosition[2] - target.contactPin[2]
          ) *
            180) /
          Math.PI
        ).toFixed(1)
      )
    : characterYawDeg;

  // Natural forward approach direction from character toward target prop (e.g. both facing North)
  const approachDx = characterPosition ? target.contactPin[0] - characterPosition[0] : 0;
  const approachDz = characterPosition ? target.contactPin[2] - characterPosition[2] : 0;
  const approachYawDeg =
    characterPosition && Math.hypot(approachDx, approachDz) > 0.15
      ? Number(((Math.atan2(approachDx, approachDz) * 180) / Math.PI).toFixed(1))
      : characterYawDeg;

  if (actionId === 'walkSit') {
    return {
      mode: 'pinPath',
      autoBakePinPath: true,
      pinPatch: {
        inputMode: 'pinPath',
        endAction: 'sit' as StoryPinEndAction,
        anchorPart: 'butt',
        redTargetPos: [...target.contactPin],
        redTargetItemId: resolvedSceneItemId,
        redTargetYawDeg: faceCamYaw,
        startTimeNorm,
        showInViewport: true,
      },
    };
  }

  if (actionId === 'walkPickUp') {
    return {
      mode: 'pinPath',
      autoBakePinPath: true,
      pinPatch: {
        inputMode: 'pinPath',
        endAction: 'pickUp' as StoryPinEndAction,
        anchorPart: 'feet',
        redTargetPos: [...target.contactPin],
        redTargetItemId: resolvedSceneItemId,
        pickupHeight: inferPickupHeightFromTarget(target),
        redTargetYawDeg: approachYawDeg,
        startTimeNorm,
        showInViewport: true,
      },
    };
  }

  if (actionId === 'pickUpThrow') {
    return {
      mode: 'pinPath',
      autoBakePinPath: true,
      pinPatch: {
        inputMode: 'pinPath',
        endAction: 'throw' as StoryPinEndAction,
        anchorPart: 'feet',
        redTargetPos: [...target.contactPin],
        redTargetItemId: resolvedSceneItemId,
        pickupHeight: inferPickupHeightFromTarget(target),
        throwDistance: 5.5,
        throwArcHeightDeg: 32,
        redTargetYawDeg: approachYawDeg,
        startTimeNorm,
        showInViewport: true,
      },
    };
  }

  if (actionId === 'climbFace') {
    return {
      mode: 'actionDesigner',
      actionDesignerOpts: {
        actionId: 'climbOver',
        propHeightMeters: Math.max(0.75, Number(target.size[1].toFixed(2))),
        propDepthMeters: Math.max(0.45, Number(target.size[2].toFixed(2))),
      },
    };
  }

  // 'stepOver'
  const tallStep = target.size[1] >= 0.62;
  return {
    mode: 'actionDesigner',
    actionDesignerOpts: {
      actionId: tallStep ? 'runningJump' : 'stepOver',
      propHeightMeters: Math.max(0.2, Number(target.size[1].toFixed(2))),
      propDepthMeters: Math.max(0.25, Number(target.size[2].toFixed(2))),
    },
  };
}

/**
 * Formats live in-frame Stage Sense objects into concise manifest lines for
 * the Board AI Maker and Story Director AI prompts.
 */
export function buildStageSenseAiManifestLines(
  targets: StageSenseScannedTarget[]
): string[] {
  if (!targets || targets.length === 0) return [];
  return targets.slice(0, 24).map((t) => {
    const tagDescriptions = t.tags.map((tag) => {
      if (tag === 'pickup') return t.physicsReady ? 'pick up & throw (physics)' : 'pick up';
      if (tag === 'sit') return 'sit on';
      if (tag === 'climb') {
        return t.ledgePin
          ? `climb (top ledge y=${t.ledgePin[1].toFixed(2)}m)`
          : 'climb';
      }
      return 'walk/step over';
    });
    const pin = `[${t.contactPin[0].toFixed(2)}, ${t.contactPin[1].toFixed(2)}, ${t.contactPin[2].toFixed(2)}]`;
    const slopeInfo = t.slopeDeg !== undefined ? `, slope=${Math.round(t.slopeDeg)}°` : '';
    return `- "${t.name}" (${t.sourceKind}, h=${t.size[1].toFixed(2)}m${slopeInfo}, dist=${t.distanceToCamera.toFixed(1)}m) pin=${pin} -> can: [${tagDescriptions.join(', ')}]`;
  });
}

/**
 * Finds a Stage Sense target referenced by name in a storyboard shot (case-insensitive)
 * so Board AI can auto-promote World Scatter rocks, logs, or boulders when compiling.
 */
export function findStageSenseTargetByName(
  targetName: string | null | undefined,
  targets: StageSenseScannedTarget[]
): StageSenseScannedTarget | null {
  if (!targetName || !targets.length) return null;
  const needle = targetName.trim().toLowerCase();
  if (!needle) return null;
  const exact = targets.find((t) => t.name.trim().toLowerCase() === needle);
  if (exact) return exact;
  return (
    targets.find(
      (t) =>
        t.name.trim().toLowerCase().includes(needle) ||
        needle.includes(t.name.trim().toLowerCase())
    ) ?? null
  );
}

// Lightweight live snapshot bridge so ContextualAiModal (Story Director AI) always reads
// the active viewport's scanned Stage Sense objects without extra prop drilling.
let latestStageSenseSnapshot: StageSenseScannedTarget[] = [];

export function setLatestStageSenseSnapshot(targets: StageSenseScannedTarget[]): void {
  latestStageSenseSnapshot = targets;
}

export function getLatestStageSenseSnapshot(): StageSenseScannedTarget[] {
  return latestStageSenseSnapshot;
}

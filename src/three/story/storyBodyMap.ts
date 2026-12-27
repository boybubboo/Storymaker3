import * as THREE from 'three';
import type {
  CharacterBodyMapSettings,
  ProceduralFaceRigSettings,
  RigBoneRole,
} from '../../types/maker';
import type {
  StoryBodyMapConnectSourceId,
  StoryBodyMapZoneId,
  StoryContactAnchorId,
} from '../../types/story';
import {
  buildUpdatedAnchorOffsetsMap,
  CONTACT_ANCHOR_BY_ID,
  getOppositeContactAnchorId,
  mirrorAnchorOffset,
  normalizeAnchorOffsetVec,
  normalizeAnchorOffsetsMap,
  resolveContactAnchorWorld,
} from './storySmartSnap';

/**
 * Unified Character Body Map ("Pin Blueprint") Engine:
 * - Categorizes all 66 anatomical body & facial contact pins into 5 clean zones.
 * - Automatically bridges already-calibrated ProceduralFaceRigSettings landmarks
 *   (eyes, nostrils, cheeks, lips, chin, forehead, temples) with zero duplicate work.
 * - Merges Face Rig auto-bridged pins + permanent character-asset Body Map + per-scene overrides.
 * - Provides 3D mesh raycast Snap-to-Skin with outward surface normal capture.
 * - Defines "Connect Part A -> Part B" source descriptors for palm, back-of-hand,
 *   fingertips, foot-sole, and toe-tip contact posing.
 */

export interface BodyMapZoneDef {
  id: StoryBodyMapZoneId;
  label: string;
  shortLabel: string;
  color: string;
  anchorIds: readonly StoryContactAnchorId[];
}

export const BODY_MAP_ZONES: readonly BodyMapZoneDef[] = [
  {
    id: 'headFace',
    label: 'Head & Face',
    shortLabel: 'Face',
    color: '#F3C454',
    anchorIds: [
      'crown',
      'backOfHead',
      'forehead',
      'rightTemple',
      'leftTemple',
      'rightEar',
      'leftEar',
      'rightEye',
      'leftEye',
      'noseBridge',
      'nose',
      'rightNostril',
      'leftNostril',
      'rightCheek',
      'leftCheek',
      'mouth',
      'chin',
      'frontNeck',
      'backNeck',
    ],
  },
  {
    id: 'torsoFront',
    label: 'Front Torso & Hips',
    shortLabel: 'Torso',
    color: '#9CC7AA',
    anchorIds: [
      'rightShoulder',
      'leftShoulder',
      'rightUnderarm',
      'leftUnderarm',
      'chest',
      'leftChest',
      'rightChest',
      'belly',
      'rightHip',
      'leftHip',
    ],
  },
  {
    id: 'torsoBack',
    label: 'Back & Seat',
    shortLabel: 'Back',
    color: '#A78BFA',
    anchorIds: [
      'rightShoulderBlade',
      'leftShoulderBlade',
      'back',
      'lowerBack',
      'butt',
      'rightButtock',
      'leftButtock',
    ],
  },
  {
    id: 'armsHands',
    label: 'Arms & Hands',
    shortLabel: 'Arms',
    color: '#5EC8F2',
    anchorIds: [
      'rightElbow',
      'leftElbow',
      'rightForearm',
      'leftForearm',
      'rightWrist',
      'leftWrist',
      'rightPalm',
      'leftPalm',
      'rightBackOfHand',
      'leftBackOfHand',
      'rightFingertips',
      'leftFingertips',
    ],
  },
  {
    id: 'legsFeet',
    label: 'Legs & Feet',
    shortLabel: 'Legs',
    color: '#34D399',
    anchorIds: [
      'rightOuterThigh',
      'leftOuterThigh',
      'rightInnerThigh',
      'leftInnerThigh',
      'rightKnee',
      'leftKnee',
      'rightShin',
      'leftShin',
      'rightAnkle',
      'leftAnkle',
      'rightFootTop',
      'leftFootTop',
      'rightHeel',
      'leftHeel',
      'rightFootSole',
      'leftFootSole',
      'rightToeTip',
      'leftToeTip',
    ],
  },
];

export const BODY_MAP_ZONE_BY_ID: Record<StoryBodyMapZoneId, BodyMapZoneDef> =
  BODY_MAP_ZONES.reduce((acc, z) => {
    acc[z.id] = z;
    return acc;
  }, {} as Record<StoryBodyMapZoneId, BodyMapZoneDef>);

export const ALL_BODY_MAP_ANCHOR_IDS: readonly StoryContactAnchorId[] = BODY_MAP_ZONES.flatMap(
  (z) => z.anchorIds
);

const ANCHOR_TO_ZONE: Partial<Record<StoryContactAnchorId, StoryBodyMapZoneId>> = {};
for (const zone of BODY_MAP_ZONES) {
  for (const id of zone.anchorIds) {
    ANCHOR_TO_ZONE[id] = zone.id;
  }
}

export function getBodyMapZoneForAnchor(
  anchorId: StoryContactAnchorId | null | undefined
): StoryBodyMapZoneId {
  if (!anchorId) return 'headFace';
  return ANCHOR_TO_ZONE[anchorId] ?? CONTACT_ANCHOR_BY_ID[anchorId]?.bodyZone ?? 'headFace';
}

export interface BodyMapConnectSourceDef {
  id: StoryBodyMapConnectSourceId;
  label: string;
  shortLabel: string;
  limbChoice: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot';
  contactSurface: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
}

export const BODY_MAP_CONNECT_SOURCES: readonly BodyMapConnectSourceDef[] = [
  {
    id: 'rightPalm',
    label: 'Right Palm',
    shortLabel: 'R Palm',
    limbChoice: 'rightHand',
    contactSurface: 'palm',
  },
  {
    id: 'leftPalm',
    label: 'Left Palm',
    shortLabel: 'L Palm',
    limbChoice: 'leftHand',
    contactSurface: 'palm',
  },
  {
    id: 'bothPalms',
    label: 'Both Palms',
    shortLabel: 'Both Palms',
    limbChoice: 'bothHands',
    contactSurface: 'palm',
  },
  {
    id: 'rightBackOfHand',
    label: 'Right Back of Hand',
    shortLabel: 'R Back Hand',
    limbChoice: 'rightHand',
    contactSurface: 'backOfHand',
  },
  {
    id: 'leftBackOfHand',
    label: 'Left Back of Hand',
    shortLabel: 'L Back Hand',
    limbChoice: 'leftHand',
    contactSurface: 'backOfHand',
  },
  {
    id: 'rightFingertips',
    label: 'Right Fingertips',
    shortLabel: 'R Fingers',
    limbChoice: 'rightHand',
    contactSurface: 'fingertips',
  },
  {
    id: 'leftFingertips',
    label: 'Left Fingertips',
    shortLabel: 'L Fingers',
    limbChoice: 'leftHand',
    contactSurface: 'fingertips',
  },
  {
    id: 'rightFootSole',
    label: 'Right Foot Sole',
    shortLabel: 'R Foot',
    limbChoice: 'rightFoot',
    contactSurface: 'footSole',
  },
  {
    id: 'leftFootSole',
    label: 'Left Foot Sole',
    shortLabel: 'L Foot',
    limbChoice: 'leftFoot',
    contactSurface: 'footSole',
  },
  {
    id: 'rightToeTip',
    label: 'Right Toe Tip',
    shortLabel: 'R Toes',
    limbChoice: 'rightFoot',
    contactSurface: 'toeTip',
  },
  {
    id: 'leftToeTip',
    label: 'Left Toe Tip',
    shortLabel: 'L Toes',
    limbChoice: 'leftFoot',
    contactSurface: 'toeTip',
  },
];

export const BODY_MAP_CONNECT_SOURCE_BY_ID: Record<
  StoryBodyMapConnectSourceId,
  BodyMapConnectSourceDef
> = BODY_MAP_CONNECT_SOURCES.reduce((acc, def) => {
  acc[def.id] = def;
  return acc;
}, {} as Record<StoryBodyMapConnectSourceId, BodyMapConnectSourceDef>);

export function normalizeNormalVec(
  raw: readonly number[] | undefined | null
): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const x = typeof raw[0] === 'number' && Number.isFinite(raw[0]) ? raw[0] : 0;
  const y = typeof raw[1] === 'number' && Number.isFinite(raw[1]) ? raw[1] : 0;
  const z = typeof raw[2] === 'number' && Number.isFinite(raw[2]) ? raw[2] : 0;
  const len = Math.hypot(x, y, z);
  if (len < 1e-4) return null;
  const r3 = (v: number) => {
    const n = Math.round((v / len) * 1000) / 1000;
    return Object.is(n, -0) ? 0 : n;
  };
  return [r3(x), r3(y), r3(z)];
}

export function normalizeAnchorNormalsMap(
  raw: Partial<Record<string, [number, number, number]>> | undefined | null
): Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    const n = normalizeNormalVec(v);
    if (n) {
      out[k as StoryContactAnchorId] = n;
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

export function normalizeCharacterBodyMapSettings(
  raw: CharacterBodyMapSettings | undefined | null
): CharacterBodyMapSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      version: 1,
      autoBridgeFaceRig: true,
    };
  }
  const anchorOffsets = normalizeAnchorOffsetsMap(
    raw.anchorOffsets as Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined
  );
  const anchorNormals = normalizeAnchorNormalsMap(raw.anchorNormals);
  const manualOverrides: Partial<Record<string, boolean>> = {};
  if (raw.manualOverrides && typeof raw.manualOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.manualOverrides)) {
      if (v) manualOverrides[k] = true;
    }
  }
  return {
    version: raw.version ?? 1,
    ...(anchorOffsets ? { anchorOffsets } : {}),
    ...(anchorNormals ? { anchorNormals } : {}),
    ...(Object.keys(manualOverrides).length > 0 ? { manualOverrides } : {}),
    autoBridgeFaceRig: raw.autoBridgeFaceRig !== false,
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function cloneCharacterBodyMapSettings(
  raw: CharacterBodyMapSettings | undefined | null
): CharacterBodyMapSettings | undefined {
  if (!raw) return undefined;
  const norm = normalizeCharacterBodyMapSettings(raw);
  return {
    ...norm,
    ...(norm.anchorOffsets
      ? {
          anchorOffsets: Object.fromEntries(
            Object.entries(norm.anchorOffsets).map(([k, v]) => [k, [...v!] as [number, number, number]])
          ),
        }
      : {}),
    ...(norm.anchorNormals
      ? {
          anchorNormals: Object.fromEntries(
            Object.entries(norm.anchorNormals).map(([k, v]) => [k, [...v!] as [number, number, number]])
          ),
        }
      : {}),
    ...(norm.manualOverrides ? { manualOverrides: { ...norm.manualOverrides } } : {}),
  };
}

/**
 * Updates a single Body Map pin (offset and optional raycast surface normal),
 * automatically mirroring left/right paired pins when `mirrorPaired` is enabled.
 */
export function buildUpdatedCharacterBodyMap(
  current: CharacterBodyMapSettings | undefined | null,
  anchorId: StoryContactAnchorId,
  nextOffset: readonly [number, number, number] | null,
  options?: {
    mirrorPaired?: boolean;
    nextNormal?: readonly [number, number, number] | null;
    markManual?: boolean;
  }
): CharacterBodyMapSettings {
  const base = normalizeCharacterBodyMapSettings(current);
  const mirrorPaired = options?.mirrorPaired !== false;
  const markManual = options?.markManual !== false;
  const opp = getOppositeContactAnchorId(anchorId);
  const hasPair = opp !== anchorId;

  const nextOffsets = buildUpdatedAnchorOffsetsMap(
    base.anchorOffsets as Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined,
    anchorId,
    nextOffset,
    mirrorPaired
  );

  const nextNormalsRaw: Partial<Record<string, [number, number, number]>> = {
    ...(base.anchorNormals ?? {}),
  };
  if (options?.nextNormal !== undefined) {
    const cleanN = normalizeNormalVec(options.nextNormal);
    if (cleanN) {
      nextNormalsRaw[anchorId] = cleanN;
      if (mirrorPaired && hasPair) {
        nextNormalsRaw[opp] = mirrorAnchorOffset(cleanN);
      }
    } else {
      delete nextNormalsRaw[anchorId];
      if (mirrorPaired && hasPair) {
        delete nextNormalsRaw[opp];
      }
    }
  } else if (nextOffset === null) {
    delete nextNormalsRaw[anchorId];
    if (mirrorPaired && hasPair) {
      delete nextNormalsRaw[opp];
    }
  }

  const nextManual: Partial<Record<string, boolean>> = {
    ...(base.manualOverrides ?? {}),
  };
  if (nextOffset !== null && markManual) {
    nextManual[anchorId] = true;
    if (mirrorPaired && hasPair) {
      nextManual[opp] = true;
    }
  } else if (nextOffset === null) {
    delete nextManual[anchorId];
    if (mirrorPaired && hasPair) {
      delete nextManual[opp];
    }
  }

  const cleanNormals = normalizeAnchorNormalsMap(nextNormalsRaw);
  return {
    version: 1,
    ...(nextOffsets ? { anchorOffsets: nextOffsets } : {}),
    ...(cleanNormals ? { anchorNormals: cleanNormals } : {}),
    ...(Object.keys(nextManual).length > 0 ? { manualOverrides: nextManual } : {}),
    autoBridgeFaceRig: base.autoBridgeFaceRig !== false,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Resets all saved Body Map pins within a specific zone (or all zones if `zoneId` is null).
 */
export function resetCharacterBodyMapZone(
  current: CharacterBodyMapSettings | undefined | null,
  zoneId: StoryBodyMapZoneId | null
): CharacterBodyMapSettings {
  const base = normalizeCharacterBodyMapSettings(current);
  if (!zoneId) {
    return {
      version: 1,
      autoBridgeFaceRig: base.autoBridgeFaceRig !== false,
      updatedAt: new Date().toISOString(),
    };
  }
  const zoneIds = new Set<string>(BODY_MAP_ZONE_BY_ID[zoneId]?.anchorIds ?? []);
  const nextOffsets: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
  const nextNormals: Partial<Record<string, [number, number, number]>> = {};
  const nextManual: Partial<Record<string, boolean>> = {};

  for (const [k, v] of Object.entries(base.anchorOffsets ?? {})) {
    if (!zoneIds.has(k) && v) nextOffsets[k as StoryContactAnchorId] = v;
  }
  for (const [k, v] of Object.entries(base.anchorNormals ?? {})) {
    if (!zoneIds.has(k) && v) nextNormals[k] = v;
  }
  for (const [k, v] of Object.entries(base.manualOverrides ?? {})) {
    if (!zoneIds.has(k) && v) nextManual[k] = true;
  }

  const cleanOffsets = normalizeAnchorOffsetsMap(nextOffsets);
  const cleanNormals = normalizeAnchorNormalsMap(nextNormals);
  return {
    version: 1,
    ...(cleanOffsets ? { anchorOffsets: cleanOffsets } : {}),
    ...(cleanNormals ? { anchorNormals: cleanNormals } : {}),
    ...(Object.keys(nextManual).length > 0 ? { manualOverrides: nextManual } : {}),
    autoBridgeFaceRig: base.autoBridgeFaceRig !== false,
    updatedAt: new Date().toISOString(),
  };
}

export interface DerivedFaceRigBodyMap {
  offsets: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
  bridgedAnchorIds: StoryContactAnchorId[];
}

/**
 * Automatically bridges an imported character's already-calibrated ProceduralFaceRigSettings
 * landmarks (`eyeL/R`, `nostrilL/R`, `cheekL/R`, `upperLipMid`, `lowerLipMid`, `browMidL/R`,
 * `browOuterL/R`, `lowerJawPivot`) into exact Body Map `anchorOffsets` so the user NEVER has
 * to re-pin facial features they already placed in Face Setup.
 *
 * Coordinate spaces:
 * - `ProceduralFaceRigSettings` stores positions in character-aligned Head-bone-origin space
 *   (`anchorRoot`: origin at `headBone`, +X = charRight, +Y = charUp, +Z = charForward, in
 *   character-local meters).
 * - `resolveContactAnchorWorld` resolves default head/face pins relative to `resolvedHeadCenter`
 *   using `headRadius = clamp(neckSpan * 0.42, 0.09, 0.28)`.
 * - Therefore, for a calibrated Face Rig point `p` (in Head-bone-origin space), its exact
 *   position relative to `resolvedHeadCenter` is `p - headOriginToCenterChar`, and its exact
 *   `anchorOffset` is `(p - headOriginToCenterChar) - defaultHeadRelPos`!
 */
export function deriveBodyMapOffsetsFromFaceRig(opts: {
  faceRig: ProceduralFaceRigSettings | undefined | null;
  /** Vector from raw Head bone pivot to resolvedHeadCenter in character-local meters (default [0, 0.14, 0]) */
  headOriginToCenterChar?: readonly [number, number, number];
  /** Estimated headRadius in character-local meters (default 0.135) */
  headRadiusChar?: number;
}): DerivedFaceRigBodyMap {
  const { faceRig } = opts;
  if (!faceRig || !faceRig.enabled) {
    return { offsets: {}, bridgedAnchorIds: [] };
  }

  const h2c = opts.headOriginToCenterChar ?? [0, 0.14, 0];
  const r = THREE.MathUtils.clamp(opts.headRadiusChar ?? 0.135, 0.09, 0.28);

  const offsets: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
  const bridgedAnchorIds: StoryContactAnchorId[] = [];

  const registerFromHeadOrigin = (
    anchorId: StoryContactAnchorId,
    targetHeadOriginPos: readonly [number, number, number],
    defaultHeadCenterRel: readonly [number, number, number]
  ) => {
    const rawOff: [number, number, number] = [
      targetHeadOriginPos[0] - h2c[0] - defaultHeadCenterRel[0],
      targetHeadOriginPos[1] - h2c[1] - defaultHeadCenterRel[1],
      targetHeadOriginPos[2] - h2c[2] - defaultHeadCenterRel[2],
    ];
    const clean = normalizeAnchorOffsetVec(rawOff);
    if (clean) {
      offsets[anchorId] = clean;
    }
    bridgedAnchorIds.push(anchorId);
  };

  const validPt = (p?: { position?: [number, number, number] }): p is { position: [number, number, number] } =>
    Boolean(
      p &&
        Array.isArray(p.position) &&
        p.position.length >= 3 &&
        p.position.every((n) => typeof n === 'number' && Number.isFinite(n))
    );

  // 1) Eyes (eyeL / eyeR) — push forward by eye radius onto eyeball front surface
  if (validPt(faceRig.eyeL)) {
    const eyeRad = Number.isFinite(faceRig.eyeL.radius) ? faceRig.eyeL.radius : 0.025;
    registerFromHeadOrigin(
      'leftEye',
      [faceRig.eyeL.position[0], faceRig.eyeL.position[1], faceRig.eyeL.position[2] + eyeRad * 0.85],
      [r * 0.32, r * 0.62, r * 0.88]
    );
  }
  if (validPt(faceRig.eyeR)) {
    const eyeRad = Number.isFinite(faceRig.eyeR.radius) ? faceRig.eyeR.radius : 0.025;
    registerFromHeadOrigin(
      'rightEye',
      [faceRig.eyeR.position[0], faceRig.eyeR.position[1], faceRig.eyeR.position[2] + eyeRad * 0.85],
      [-r * 0.32, r * 0.62, r * 0.88]
    );
  }

  const lm = faceRig.landmarks;
  if (lm) {
    // 2) Nostrils + Nose Tip + Nose Bridge (crucial for horse muzzles like Nigel!)
    if (validPt(lm.nostrilL)) {
      registerFromHeadOrigin('leftNostril', lm.nostrilL.position, [r * 0.2, r * 0.43, r * 1.04]);
    }
    if (validPt(lm.nostrilR)) {
      registerFromHeadOrigin('rightNostril', lm.nostrilR.position, [-r * 0.2, r * 0.43, r * 1.04]);
    }
    if (validPt(lm.nostrilL) && validPt(lm.nostrilR)) {
      const midNostril: [number, number, number] = [
        (lm.nostrilL.position[0] + lm.nostrilR.position[0]) * 0.5,
        (lm.nostrilL.position[1] + lm.nostrilR.position[1]) * 0.5,
        Math.max(lm.nostrilL.position[2], lm.nostrilR.position[2]) + r * 0.08,
      ];
      registerFromHeadOrigin('nose', midNostril, [0, r * 0.48, r * 1.08]);

      if (validPt(faceRig.eyeL) && validPt(faceRig.eyeR)) {
        const eyeMid: [number, number, number] = [
          (faceRig.eyeL.position[0] + faceRig.eyeR.position[0]) * 0.5,
          (faceRig.eyeL.position[1] + faceRig.eyeR.position[1]) * 0.5,
          (faceRig.eyeL.position[2] + faceRig.eyeR.position[2]) * 0.5,
        ];
        const bridgePos: [number, number, number] = [
          (eyeMid[0] + midNostril[0]) * 0.5,
          eyeMid[1] * 0.58 + midNostril[1] * 0.42,
          eyeMid[2] * 0.42 + midNostril[2] * 0.58,
        ];
        registerFromHeadOrigin('noseBridge', bridgePos, [0, r * 0.58, r * 1.0]);
      }
    }

    // 3) Cheeks
    if (validPt(lm.cheekL)) {
      registerFromHeadOrigin('leftCheek', lm.cheekL.position, [r * 0.66, r * 0.36, r * 0.72]);
    }
    if (validPt(lm.cheekR)) {
      registerFromHeadOrigin('rightCheek', lm.cheekR.position, [-r * 0.66, r * 0.36, r * 0.72]);
    }

    // 4) Mouth & Chin from upperLipMid + lowerLipMid
    if (validPt(lm.upperLipMid) && validPt(lm.lowerLipMid)) {
      const mouthPos: [number, number, number] = [
        (lm.upperLipMid.position[0] + lm.lowerLipMid.position[0]) * 0.5,
        (lm.upperLipMid.position[1] + lm.lowerLipMid.position[1]) * 0.5,
        (lm.upperLipMid.position[2] + lm.lowerLipMid.position[2]) * 0.5,
      ];
      registerFromHeadOrigin('mouth', mouthPos, [0, r * 0.24, r * 1.02]);

      const lipSpanY = Math.max(
        0.025,
        Math.abs(lm.upperLipMid.position[1] - lm.lowerLipMid.position[1])
      );
      const chinDrop = THREE.MathUtils.clamp(lipSpanY * 1.15, r * 0.18, r * 0.36);
      const chinPos: [number, number, number] = [
        lm.lowerLipMid.position[0],
        lm.lowerLipMid.position[1] - chinDrop,
        lm.lowerLipMid.position[2] - r * 0.06,
      ];
      registerFromHeadOrigin('chin', chinPos, [0, r * 0.04, r * 0.94]);
    }

    // 5) Forehead & Temples from brow landmarks
    if (validPt(lm.browMidL) && validPt(lm.browMidR)) {
      const foreheadPos: [number, number, number] = [
        (lm.browMidL.position[0] + lm.browMidR.position[0]) * 0.5,
        (lm.browMidL.position[1] + lm.browMidR.position[1]) * 0.5 + r * 0.22,
        Math.max(lm.browMidL.position[2], lm.browMidR.position[2]) - r * 0.04,
      ];
      registerFromHeadOrigin('forehead', foreheadPos, [0, r * 0.92, r * 0.92]);
    }
    if (validPt(lm.browOuterL)) {
      registerFromHeadOrigin(
        'leftTemple',
        [
          lm.browOuterL.position[0] + r * 0.22,
          lm.browOuterL.position[1] + r * 0.04,
          lm.browOuterL.position[2] - r * 0.26,
        ],
        [r * 0.82, r * 0.78, r * 0.45]
      );
    }
    if (validPt(lm.browOuterR)) {
      registerFromHeadOrigin(
        'rightTemple',
        [
          lm.browOuterR.position[0] - r * 0.22,
          lm.browOuterR.position[1] + r * 0.04,
          lm.browOuterR.position[2] - r * 0.26,
        ],
        [-r * 0.82, r * 0.78, r * 0.45]
      );
    }
  }

  return {
    offsets: normalizeAnchorOffsetsMap(offsets) ?? {},
    bridgedAnchorIds,
  };
}

export interface EffectiveBodyMapResolution {
  anchorOffsets: Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined;
  anchorNormals: Partial<Record<StoryContactAnchorId, [number, number, number]>> | undefined;
  /** Pins currently supplied by Face Rig auto-bridge (not overridden manually) */
  bridgedIds: Set<StoryContactAnchorId>;
  /** Pins stored permanently on the character asset */
  assetSavedIds: Set<StoryContactAnchorId>;
}

/**
 * Clean 3-tier precedence merge:
 * 1) Auto-bridged Face Rig offsets (lowest precedence, skipped for any pin in `manualOverrides`)
 * 2) Character asset's saved `rigSettings.bodyMap` (permanent character dataset)
 * 3) Per-scene-item `poseAssist.smartSnap.anchorOffsets` (scene-local overrides)
 */
export function resolveEffectiveCharacterBodyMap(opts: {
  assetBodyMap?: CharacterBodyMapSettings | null;
  sceneAnchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>> | null;
  faceRig?: ProceduralFaceRigSettings | null;
  headOriginToCenterChar?: readonly [number, number, number];
  headRadiusChar?: number;
}): EffectiveBodyMapResolution {
  const bodyMap = normalizeCharacterBodyMapSettings(opts.assetBodyMap);
  const bridgedIds = new Set<StoryContactAnchorId>();
  const assetSavedIds = new Set<StoryContactAnchorId>();

  const mergedOffsets: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};
  const mergedNormals: Partial<Record<StoryContactAnchorId, [number, number, number]>> = {};

  // Tier 1: Auto-bridged Face Rig landmarks (zero duplicate work!)
  if (bodyMap.autoBridgeFaceRig !== false && opts.faceRig?.enabled) {
    const derived = deriveBodyMapOffsetsFromFaceRig({
      faceRig: opts.faceRig,
      headOriginToCenterChar: opts.headOriginToCenterChar,
      headRadiusChar: opts.headRadiusChar,
    });
    for (const id of derived.bridgedAnchorIds) {
      if (bodyMap.manualOverrides?.[id]) continue;
      if (derived.offsets[id]) {
        mergedOffsets[id] = derived.offsets[id];
      }
      bridgedIds.add(id);
    }
  }

  // Tier 2: Character asset permanent Body Map
  if (bodyMap.anchorOffsets) {
    for (const [k, v] of Object.entries(bodyMap.anchorOffsets)) {
      const id = k as StoryContactAnchorId;
      const clean = normalizeAnchorOffsetVec(v);
      if (clean) {
        mergedOffsets[id] = clean;
        assetSavedIds.add(id);
        bridgedIds.delete(id);
      }
    }
  }
  if (bodyMap.anchorNormals) {
    for (const [k, v] of Object.entries(bodyMap.anchorNormals)) {
      const id = k as StoryContactAnchorId;
      const clean = normalizeNormalVec(v);
      if (clean) {
        mergedNormals[id] = clean;
      }
    }
  }

  // Tier 3: Per-scene SmartSnap overrides
  if (opts.sceneAnchorOffsets) {
    for (const [k, v] of Object.entries(opts.sceneAnchorOffsets)) {
      const id = k as StoryContactAnchorId;
      const clean = normalizeAnchorOffsetVec(v);
      if (clean) {
        mergedOffsets[id] = clean;
        bridgedIds.delete(id);
      }
    }
  }

  return {
    anchorOffsets: normalizeAnchorOffsetsMap(mergedOffsets),
    anchorNormals: normalizeAnchorNormalsMap(mergedNormals),
    bridgedIds,
    assetSavedIds,
  };
}

// Reusable scratch objects for zero-GC raycast Snap-to-Mesh
const _snapRaycaster = new THREE.Raycaster();
const _snapBasePos = new THREE.Vector3();
const _snapCurPos = new THREE.Vector3();
const _snapNorm = new THREE.Vector3();
const _snapOrigin = new THREE.Vector3();
const _snapDir = new THREE.Vector3();
const _snapDelta = new THREE.Vector3();
const _snapHitNorm = new THREE.Vector3();
const _snapNormMat = new THREE.Matrix3();

function isSnapTargetCharacterMesh(obj: THREE.Object3D): obj is THREE.Mesh {
  if (!(obj as THREE.Mesh).isMesh || !obj.visible) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    const ud = cur.userData;
    if (
      ud?._isProceduralFaceGizmo ||
      ud?._isStoryHelper ||
      ud?._isColliderPreview ||
      ud?._isMarionetteOverlay ||
      ud?.ignoreBodyMapSnap
    ) {
      return false;
    }
    const nm = (cur.name || '').toLowerCase();
    if (
      nm.includes('gizmo') ||
      nm.includes('marionette') ||
      nm.includes('collider') ||
      nm.includes('helper') ||
      nm.includes('selectionbox') ||
      nm.includes('pinoverlay')
    ) {
      return false;
    }
    cur = cur.parent;
  }
  return true;
}

export function collectCharacterSkinMeshes(characterRoot: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  characterRoot.traverse((obj) => {
    if (isSnapTargetCharacterMesh(obj)) {
      meshes.push(obj);
    }
  });
  return meshes;
}

export interface RaycastSnapPinResult {
  offset: [number, number, number];
  normal: [number, number, number];
  hitWorldPos: [number, number, number];
}

/**
 * Projects an anatomical Body Map pin straight onto the character's actual 3D skin mesh
 * along its outward normal axis, capturing both the exact surface offset and outward normal.
 */
export function raycastSnapAnchorToCharacterMesh(opts: {
  anchorId: StoryContactAnchorId;
  characterRoot: THREE.Object3D;
  skinMeshes?: readonly THREE.Mesh[];
  resolveBoneWorldPos: (role: RigBoneRole, out: THREE.Vector3) => boolean;
  resolvePalmWorldPos?: (side: 'left' | 'right', out: THREE.Vector3) => boolean;
  charForwardWorld: THREE.Vector3;
  charRightWorld: THREE.Vector3;
  charUpWorld: THREE.Vector3;
  charScale: number;
  currentOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
}): RaycastSnapPinResult | null {
  const {
    anchorId,
    characterRoot,
    resolveBoneWorldPos,
    resolvePalmWorldPos,
    charForwardWorld,
    charRightWorld,
    charUpWorld,
    charScale,
    currentOffsets,
  } = opts;

  const s = Math.max(0.25, charScale || 1);

  // Resolve default (zero-offset) anchor base position & outward normal
  if (
    !resolveContactAnchorWorld(
      anchorId,
      resolveBoneWorldPos,
      charForwardWorld,
      charRightWorld,
      charUpWorld,
      s,
      _snapBasePos,
      _snapNorm,
      resolvePalmWorldPos,
      undefined
    )
  ) {
    return null;
  }

  // Also resolve current (possibly already offset) anchor position as raycast center
  _snapCurPos.copy(_snapBasePos);
  const curOff = currentOffsets?.[anchorId];
  if (curOff) {
    _snapCurPos
      .addScaledVector(charRightWorld, curOff[0] * s)
      .addScaledVector(charUpWorld, curOff[1] * s)
      .addScaledVector(charForwardWorld, curOff[2] * s);
  }

  if (_snapNorm.lengthSq() < 1e-5) {
    _snapNorm.copy(charForwardWorld).normalize();
  } else {
    _snapNorm.normalize();
  }

  const meshes = opts.skinMeshes ? [...opts.skinMeshes] : collectCharacterSkinMeshes(characterRoot);
  if (meshes.length === 0) return null;

  characterRoot.updateMatrixWorld(true);

  const probeBackDist = 0.42 * s;
  const maxTravel = 0.72 * s;
  _snapOrigin.copy(_snapCurPos).addScaledVector(_snapNorm, probeBackDist);
  _snapDir.copy(_snapNorm).negate();

  _snapRaycaster.set(_snapOrigin, _snapDir);
  _snapRaycaster.near = 0.005;
  _snapRaycaster.far = maxTravel;

  const hits = _snapRaycaster.intersectObjects(meshes, false);
  if (hits.length === 0) return null;

  // Prefer the first front-facing hit closest to the expected skin depth (never through to opposite side)
  let bestHit = hits[0];
  let bestScore = Infinity;
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    const distFromCur = hit.point.distanceTo(_snapCurPos);
    if (distFromCur > 0.36 * s) continue;
    let facingPenalty = 0;
    if (hit.face) {
      _snapNormMat.getNormalMatrix(hit.object.matrixWorld);
      _snapHitNorm.copy(hit.face.normal).applyMatrix3(_snapNormMat).normalize();
      if (_snapHitNorm.dot(_snapNorm) < 0.05) {
        facingPenalty = 0.15 * s;
      }
    }
    const score = distFromCur + facingPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestHit = hit;
    }
  }

  if (bestHit.point.distanceTo(_snapCurPos) > 0.42 * s) {
    return null;
  }

  _snapDelta.subVectors(bestHit.point, _snapBasePos);
  const invS = 1 / s;
  const rawOffset: [number, number, number] = [
    _snapDelta.dot(charRightWorld) * invS,
    _snapDelta.dot(charUpWorld) * invS,
    _snapDelta.dot(charForwardWorld) * invS,
  ];
  const cleanOffset = normalizeAnchorOffsetVec(rawOffset) ?? [0, 0, 0];

  // Capture outward surface normal in character-local basis
  let cleanNormal: [number, number, number] = [
    _snapNorm.dot(charRightWorld),
    _snapNorm.dot(charUpWorld),
    _snapNorm.dot(charForwardWorld),
  ];
  if (bestHit.face) {
    _snapNormMat.getNormalMatrix(bestHit.object.matrixWorld);
    _snapHitNorm.copy(bestHit.face.normal).applyMatrix3(_snapNormMat).normalize();
    if (_snapHitNorm.dot(_snapNorm) > 0.15) {
      cleanNormal = [
        _snapHitNorm.dot(charRightWorld),
        _snapHitNorm.dot(charUpWorld),
        _snapHitNorm.dot(charForwardWorld),
      ];
    }
  }
  const normalizedN = normalizeNormalVec(cleanNormal) ?? [0, 0, 1];

  return {
    offset: cleanOffset,
    normal: normalizedN,
    hitWorldPos: [bestHit.point.x, bestHit.point.y, bestHit.point.z],
  };
}

// Reusable scratch objects for zero-GC live screen-space mesh drag conform
const _dragRaycaster = new THREE.Raycaster();
const _dragNdc = new THREE.Vector2();
const _dragCamDir = new THREE.Vector3();
const _dragDelta = new THREE.Vector3();
const _dragHitNorm = new THREE.Vector3();
const _dragNormMat = new THREE.Matrix3();

/**
 * Raycasts a screen pointer NDC coordinate through either Perspective or Orthographic camera
 * onto the character's actual visible 3D skin meshes, returning the exact flush `offset` and
 * outward surface `normal` in character-local basis so dragged pins naturally hug the mesh.
 */
export function raycastScreenPointToCharacterMesh(opts: {
  ndcX: number;
  ndcY: number;
  camera: THREE.Camera;
  skinMeshes: THREE.Mesh[];
  anchorBaseWorldPos: THREE.Vector3;
  charForwardWorld: THREE.Vector3;
  charRightWorld: THREE.Vector3;
  charUpWorld: THREE.Vector3;
  charScale: number;
}): RaycastSnapPinResult | null {
  const {
    ndcX,
    ndcY,
    camera,
    skinMeshes,
    anchorBaseWorldPos,
    charForwardWorld,
    charRightWorld,
    charUpWorld,
    charScale,
  } = opts;

  if (!skinMeshes || skinMeshes.length === 0) return null;

  _dragNdc.set(ndcX, ndcY);
  _dragRaycaster.setFromCamera(_dragNdc, camera);
  _dragRaycaster.near = 0.01;
  _dragRaycaster.far = 400;

  const hits = _dragRaycaster.intersectObjects(skinMeshes, false);
  if (hits.length === 0) return null;

  // Closest exterior surface hit along the viewer's ray
  const bestHit = hits[0];
  const s = Math.max(0.25, charScale || 1);
  const invS = 1 / s;

  _dragDelta.subVectors(bestHit.point, anchorBaseWorldPos);
  const rawOffset: [number, number, number] = [
    _dragDelta.dot(charRightWorld) * invS,
    _dragDelta.dot(charUpWorld) * invS,
    _dragDelta.dot(charForwardWorld) * invS,
  ];
  const cleanOffset = normalizeAnchorOffsetVec(rawOffset) ?? [0, 0, 0];

  camera.getWorldDirection(_dragCamDir);
  if (bestHit.face) {
    _dragNormMat.getNormalMatrix(bestHit.object.matrixWorld);
    _dragHitNorm.copy(bestHit.face.normal).applyMatrix3(_dragNormMat).normalize();
    // Ensure double-sided exterior hits always point toward the visible viewer side
    if (_dragHitNorm.dot(_dragCamDir) > 0.05) {
      _dragHitNorm.negate();
    }
  } else {
    _dragHitNorm.copy(_dragCamDir).negate().normalize();
  }

  const rawNormal: [number, number, number] = [
    _dragHitNorm.dot(charRightWorld),
    _dragHitNorm.dot(charUpWorld),
    _dragHitNorm.dot(charForwardWorld),
  ];
  const cleanNormal = normalizeNormalVec(rawNormal) ?? [0, 0, 1];

  return {
    offset: cleanOffset,
    normal: cleanNormal,
    hitWorldPos: [bestHit.point.x, bestHit.point.y, bestHit.point.z],
  };
}


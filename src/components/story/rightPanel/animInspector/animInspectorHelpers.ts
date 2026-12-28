import type {
  CustomMotionPreset,
  MotionImportCalibration,
  MotionLibraryCategory,
  MotionMiniTimelineKey,
  MotionUpAxisFix,
  StoryAnimLayerMask,
} from '../../../../types/maker';

export interface StoryAnimPreviewState {
  active: boolean;
  characterId: string;
  preset: CustomMotionPreset;
  calibration: MotionImportCalibration;
  playing: boolean;
  timeNorm: number;
  loop: boolean;
}

export type PoseScope = 'playhead' | 'clip';
export type BodyRegionId = 'quick' | 'head' | 'arms' | 'hands' | 'legs' | 'torso';
export type SideChoice = 'left' | 'both' | 'right';

export const BODY_REGIONS: ReadonlyArray<{ id: BodyRegionId; label: string }> = [
  { id: 'quick', label: 'Quick' },
  { id: 'head', label: 'Head' },
  { id: 'arms', label: 'Arms' },
  { id: 'hands', label: 'Hands' },
  { id: 'legs', label: 'Legs' },
  { id: 'torso', label: 'Torso' },
];

export const JOINT_OFFSET_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'head', label: 'Head' },
  { id: 'neck', label: 'Neck' },
  { id: 'rightShoulder', label: 'Right Shoulder' },
  { id: 'rightUpperArm', label: 'Right Upper Arm' },
  { id: 'rightLowerArm', label: 'Right Forearm / Elbow' },
  { id: 'rightHand', label: 'Right Hand / Weapon' },
  { id: 'leftShoulder', label: 'Left Shoulder' },
  { id: 'leftUpperArm', label: 'Left Upper Arm' },
  { id: 'leftLowerArm', label: 'Left Forearm / Elbow' },
  { id: 'leftHand', label: 'Left Hand' },
  { id: 'rightUpperLeg', label: 'Right Thigh' },
  { id: 'rightLowerLeg', label: 'Right Shin / Knee' },
  { id: 'rightFoot', label: 'Right Foot / Ankle' },
  { id: 'leftUpperLeg', label: 'Left Thigh' },
  { id: 'leftLowerLeg', label: 'Left Shin / Knee' },
  { id: 'leftFoot', label: 'Left Foot / Ankle' },
  { id: 'chest', label: 'Chest' },
  { id: 'spine', label: 'Spine' },
  { id: 'hips', label: 'Hips / Pelvis' },
];

export const UP_AXIS_OPTIONS: Array<{ id: MotionUpAxisFix; label: string }> = [
  { id: 'yUp', label: 'Y-Up' },
  { id: 'zUpNeg90', label: 'Z -90°' },
  { id: 'zUpPos90', label: 'Z +90°' },
  { id: 'flip180', label: 'Flip 180°' },
];

export const MIRROR_BONE_PAIRS: ReadonlyArray<[string, string]> = [
  ['leftShoulder', 'rightShoulder'],
  ['leftUpperArm', 'rightUpperArm'],
  ['leftLowerArm', 'rightLowerArm'],
  ['leftHand', 'rightHand'],
  ['leftUpperLeg', 'rightUpperLeg'],
  ['leftLowerLeg', 'rightLowerLeg'],
  ['leftFoot', 'rightFoot'],
];

export const MINI_KEY_SNAP_TOL = 0.025;

export function hasVecEdits(v?: [number, number, number] | null): boolean {
  if (!v) return false;
  return Math.abs(v[0] ?? 0) > 0.05 || Math.abs(v[1] ?? 0) > 0.05 || Math.abs(v[2] ?? 0) > 0.05;
}

export function hasHeadCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.headTiltDeg ?? 0) > 0.05 ||
    hasVecEdits(c.jointOffsets?.head) ||
    hasVecEdits(c.jointOffsets?.neck)
  );
}

export function hasArmCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.armSpreadDeg ?? 0) > 0.05 ||
    Math.abs(c.shoulderSpreadDeg ?? 0) > 0.05 ||
    Math.abs(c.leftArmOutDeg ?? 0) > 0.05 ||
    Math.abs(c.rightArmOutDeg ?? 0) > 0.05 ||
    Math.abs(c.leftArmFwdDeg ?? 0) > 0.05 ||
    Math.abs(c.rightArmFwdDeg ?? 0) > 0.05 ||
    hasVecEdits(c.jointOffsets?.leftUpperArm) ||
    hasVecEdits(c.jointOffsets?.rightUpperArm) ||
    hasVecEdits(c.jointOffsets?.leftLowerArm) ||
    hasVecEdits(c.jointOffsets?.rightLowerArm)
  );
}

export function hasHandCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.leftWristBendDeg ?? 0) > 0.05 ||
    Math.abs(c.leftWristRotateDeg ?? 0) > 0.05 ||
    Math.abs(c.rightWristBendDeg ?? 0) > 0.05 ||
    Math.abs(c.rightWristRotateDeg ?? 0) > 0.05 ||
    Boolean(c.handPoses?.left || c.handPoses?.right)
  );
}

export function hasLegCalEdits(c: MotionImportCalibration): boolean {
  return (
    hasVecEdits(c.jointOffsets?.leftUpperLeg) ||
    hasVecEdits(c.jointOffsets?.rightUpperLeg) ||
    hasVecEdits(c.jointOffsets?.leftLowerLeg) ||
    hasVecEdits(c.jointOffsets?.rightLowerLeg) ||
    hasVecEdits(c.jointOffsets?.leftFoot) ||
    hasVecEdits(c.jointOffsets?.rightFoot)
  );
}

export function hasTorsoCalEdits(c: MotionImportCalibration): boolean {
  return (
    Math.abs(c.torsoLeanDeg ?? 0) > 0.05 ||
    (c.intensity !== undefined && Math.abs(c.intensity - 1) > 0.01) ||
    hasVecEdits(c.jointOffsets?.chest) ||
    hasVecEdits(c.jointOffsets?.spine) ||
    hasVecEdits(c.jointOffsets?.hips)
  );
}

export function hasImportFixEdits(c: MotionImportCalibration): boolean {
  return (
    Boolean(c.upAxisMode && c.upAxisMode !== 'yUp') ||
    Math.abs(c.facingYawDeg ?? 0) > 0.5 ||
    Boolean(c.lockRootXZ) ||
    Boolean(c.lockRootY) ||
    (c.bobScale !== undefined && Math.abs(c.bobScale - 1) > 0.01) ||
    (c.hipRotationWeight !== undefined && Math.abs(c.hipRotationWeight - 1) > 0.01)
  );
}

export function hasJointTableEdits(c: MotionImportCalibration): boolean {
  return (
    Object.keys(c.jointOffsets ?? {}).length > 0 ||
    Object.keys(c.jointPosOffsets ?? {}).length > 0
  );
}

export function hasAnyCalEdits(c: MotionImportCalibration): boolean {
  return (
    hasHeadCalEdits(c) ||
    hasArmCalEdits(c) ||
    hasHandCalEdits(c) ||
    hasLegCalEdits(c) ||
    hasTorsoCalEdits(c) ||
    hasJointTableEdits(c) ||
    hasImportFixEdits(c) ||
    Boolean(c.mirror) ||
    Boolean(c.reverse) ||
    Boolean(c.walkGait) ||
    Boolean(c.miniKeys && c.miniKeys.length > 0) ||
    (c.speed !== undefined && Math.abs(c.speed - 1) > 0.01) ||
    Math.abs(c.groundOffsetY ?? 0) > 0.002 ||
    (c.trimStartNorm !== undefined && c.trimStartNorm > 0.005) ||
    (c.trimEndNorm !== undefined && c.trimEndNorm < 0.995)
  );
}

export function normalizeCalibrationForCompare(
  cal?: MotionImportCalibration | null
): Record<string, unknown> {
  if (!cal) return {};
  const entries = Object.entries(cal)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b));
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    if (k === 'jointOffsets' || k === 'jointPosOffsets') {
      const rec = v as Record<string, unknown>;
      const subEntries = Object.entries(rec)
        .filter(([, sv]) => sv !== undefined && sv !== null)
        .sort(([sa], [sb]) => sa.localeCompare(sb));
      if (subEntries.length > 0) {
        out[k] = Object.fromEntries(subEntries);
      }
    } else if (k === 'handPoses') {
      const hp = v as Record<string, unknown>;
      const sub: Record<string, unknown> = {};
      if (hp.left) sub.left = hp.left;
      if (hp.right) sub.right = hp.right;
      if (Object.keys(sub).length > 0) out[k] = sub;
    } else if (k === 'miniKeys') {
      const arr = v as MotionMiniTimelineKey[];
      if (arr.length > 0) {
        out[k] = [...arr]
          .sort((a, b) => a.timeNorm - b.timeNorm)
          .map((mk) => ({
            timeNorm: Number(mk.timeNorm.toFixed(3)),
            bones: mk.bones,
            hipsOffsetY: mk.hipsOffsetY ?? 0,
          }));
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function buildInspectorSignature(opts: {
  name: string;
  duration: number;
  category: MotionLibraryCategory;
  loop: boolean;
  defaultMask: StoryAnimLayerMask;
  cal?: MotionImportCalibration | null;
}): string {
  return JSON.stringify({
    name: opts.name.trim(),
    duration: Number(opts.duration.toFixed(2)),
    category: opts.category,
    loop: opts.loop,
    defaultMask: opts.defaultMask,
    cal: normalizeCalibrationForCompare(opts.cal),
  });
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function cleanBonesMap(
  bones: Partial<Record<string, [number, number, number]>>
): Partial<Record<string, [number, number, number]>> {
  const out: Partial<Record<string, [number, number, number]>> = {};
  for (const [role, rot] of Object.entries(bones)) {
    if (!rot) continue;
    const rx = round1(rot[0] ?? 0);
    const ry = round1(rot[1] ?? 0);
    const rz = round1(rot[2] ?? 0);
    if (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05 || Math.abs(rz) > 0.05) {
      out[role] = [rx, ry, rz];
    }
  }
  return out;
}

export function mirrorBonesMap(
  bones: Partial<Record<string, [number, number, number]>>
): Partial<Record<string, [number, number, number]>> {
  const out: Partial<Record<string, [number, number, number]>> = {};
  const paired = new Set<string>();
  for (const [leftRole, rightRole] of MIRROR_BONE_PAIRS) {
    paired.add(leftRole);
    paired.add(rightRole);
    const l = bones[leftRole];
    const r = bones[rightRole];
    if (r) out[leftRole] = [r[0], -r[1], -r[2]];
    if (l) out[rightRole] = [l[0], -l[1], -l[2]];
  }
  for (const [role, rot] of Object.entries(bones)) {
    if (!rot || paired.has(role)) continue;
    out[role] = [rot[0], -rot[1], -rot[2]];
  }
  return cleanBonesMap(out);
}

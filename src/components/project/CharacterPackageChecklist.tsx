import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Info,
  PackageCheck,
} from 'lucide-react';
import type { CustomAssetMeta } from '../../types/maker';
import { loadStoryGestureVaultSync } from '../story/storyGestureVault';

export interface CharacterPackageChecklistRow {
  id: string;
  label: string;
  status: 'saved' | 'empty' | 'warning';
  detail: string;
  tooltip: string;
}

export interface CharacterPackageReport {
  rows: CharacterPackageChecklistRow[];
  populatedCount: number;
  totalCount: number;
  notes: string[];
}

export function buildCharacterPackageReport(
  meta: CustomAssetMeta,
  mode: 'save' | 'load' | 'rawGlb'
): CharacterPackageReport {
  if (mode === 'rawGlb') {
    const boneCount = meta.boneNames?.length ?? 0;
    const clipCount = meta.animationClips?.length ?? 0;
    return {
      populatedCount: 1,
      totalCount: 8,
      rows: [
        {
          id: 'mesh',
          label: '3D Mesh & Skeleton',
          status: 'saved',
          detail: `${boneCount} bones · ${clipCount} clip${clipCount === 1 ? '' : 's'}`,
          tooltip: 'Raw GLB includes geometry, textures, skeleton bones, and embedded clips only.',
        },
        {
          id: 'bodyRig',
          label: 'Body Rig & Arm Setup',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Use .character.zip to keep bone mapping, arm relax/spread, and hand calibration.',
        },
        {
          id: 'faceRig',
          label: 'Face Rig & Landmarks',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Eyes, eyelids, socket fill, teeth, tongue, and facial pins require .character.zip.',
        },
        {
          id: 'visemes',
          label: 'Visemes & Lip-Sync',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Custom sculpted visemes, Mouth Fit, and jaw limits require .character.zip.',
        },
        {
          id: 'expressions',
          label: 'Expressions & Moods',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Saved mood presets and default facial pose require .character.zip.',
        },
        {
          id: 'defaultPose',
          label: 'Default Pose & Hands',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Saved puppet pose, hand poses, scale, and living life require .character.zip.',
        },
        {
          id: 'springBones',
          label: 'Spring Bones & Physics',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Hair/cloth spring chains and secondary motion require .character.zip.',
        },
        {
          id: 'motions',
          label: 'Saved Poses & Motions',
          status: 'warning',
          detail: 'Not in raw .glb',
          tooltip: 'Saved poses and custom animation slots require .character.zip.',
        },
      ],
      notes: [
        'Raw .glb only contains the 3D model. Always save and reload the .character.zip package to keep your fine-tuned look, face rig, visemes, and poses.',
      ],
    };
  }

  const rig = meta.rigSettings;
  const face = rig?.proceduralFaceRig;
  const sd = meta.storyDefaults;

  const boneCount = meta.boneNames?.length ?? 0;
  const clipCount = meta.animationClips?.length ?? 0;
  const mappedBoneCount = Object.values(rig?.boneMap ?? {}).filter(Boolean).length;
  const hasHandCal = Boolean(rig?.handRigCalibration?.left || rig?.handRigCalibration?.right);
  const handPresetCount = rig?.handGesturePresets
    ? Object.keys(rig.handGesturePresets).length
    : 0;

  const faceOn = Boolean(face?.enabled);
  const landmarkCount = face?.landmarks ? Object.keys(face.landmarks).length : 0;
  const hasEyes = Boolean(faceOn && face?.showEyes);
  const hasMouthInternals = Boolean(faceOn && face?.showMouthInternals);
  const hasClosedPose = Boolean(face?.savedClosedMouthPose);
  const hasTeethCfg = Boolean(sd?.faceTeethConfig && Object.keys(sd.faceTeethConfig).length > 0);
  const eyeballsHidden = Boolean(faceOn && face?.showEyeballs === false);

  const visemeLibCount = rig?.visemeLibrary?.length ?? 0;
  const sculptedVisemeCount = Object.keys(sd?.characterVisemeDefaults ?? {}).length;
  const hasMouthFit = Boolean(sd?.lipSyncProfile);
  const hasMouthIntensity = typeof rig?.visemeMouthIntensity === 'number';

  const moodCount = rig?.voiceMoodPresets?.length ?? 0;
  const defaultFaceCount = Object.keys(sd?.defaultFaceParams ?? {}).length;
  const hasHeadPose = Boolean(sd?.faceHeadPose);

  const puppetJointCount = Object.keys(sd?.puppetPose ?? {}).length;
  const hasHands = Boolean(sd?.handPoses?.left || sd?.handPoses?.right);
  const hasLivingLife = Boolean(sd?.livingLife);
  const hasPoseAssist = Boolean(sd?.poseAssist);
  const hasCollision = Boolean(sd?.bodyCollision);
  const hasDefaultMeta = Boolean(sd);

  const springCount =
    meta.springBoneChains?.length ?? sd?.springBoneChains?.length ?? 0;
  const hasSecondaryMotion = Boolean(sd?.secondaryMotion?.enabled);

  const savedPoseCount = meta.savedPoses?.length ?? 0;
  const customAnimCount = meta.customAnimations?.length ?? 0;
  const slotPresetCount = Object.keys(meta.defaultSlotPresets ?? {}).length;
  const motionChainCount = sd?.motionChain?.length ?? 0;

  const rows: CharacterPackageChecklistRow[] = [
    {
      id: 'mesh',
      label: '3D Mesh & Skeleton',
      status: boneCount > 0 ? 'saved' : 'empty',
      detail: `${boneCount} bones · ${clipCount} clip${clipCount === 1 ? '' : 's'}`,
      tooltip: 'Standalone .glb binary geometry, materials, skeleton hierarchy, and embedded clips.',
    },
    {
      id: 'bodyRig',
      label: 'Body Rig & Arm Setup',
      status: mappedBoneCount > 0 ? 'saved' : 'empty',
      detail:
        mappedBoneCount > 0
          ? `${mappedBoneCount} mapped${hasHandCal ? ' · hand cal' : ''}${
              handPresetCount > 0 ? ` · ${handPresetCount} hand preset${handPresetCount === 1 ? '' : 's'}` : ''
            }`
          : 'No bone map saved yet',
      tooltip:
        'Bone mapping, limb swing axis, arm relax/spread angles, facing offset, default hand grip, and optional hand calibration.',
    },
    {
      id: 'faceRig',
      label: 'Face Rig & Landmarks',
      status: eyeballsHidden ? 'warning' : faceOn ? 'saved' : 'empty',
      detail: faceOn
        ? [
            hasEyes ? 'eyes' : null,
            hasMouthInternals ? 'teeth/tongue' : null,
            landmarkCount > 0 ? `${landmarkCount} pins` : null,
            hasClosedPose ? 'rest mouth' : null,
            hasTeethCfg ? 'teeth cfg' : null,
            eyeballsHidden ? 'eyeballs hidden!' : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Enabled'
        : 'Face rig off',
      tooltip:
        'Eyeballs, eyelids, eye socket fill transforms, teeth/fangs, tongue shape, facial landmark pins, jaw hinge, and saved closed-mouth rest pose.',
    },
    {
      id: 'visemes',
      label: 'Visemes & Lip-Sync',
      status: sculptedVisemeCount > 0 || hasMouthFit ? 'saved' : visemeLibCount > 0 ? 'saved' : 'empty',
      detail:
        visemeLibCount > 0 || sculptedVisemeCount > 0 || hasMouthFit
          ? [
              visemeLibCount > 0 ? `${visemeLibCount} total` : null,
              sculptedVisemeCount > 0 ? `${sculptedVisemeCount} sculpted` : '0 sculpted',
              hasMouthFit ? 'Mouth Fit' : null,
              hasMouthIntensity ? 'intensity' : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : 'None saved yet',
      tooltip:
        'Complete viseme library, custom sculpted viseme shapes (including pending Story tweaks), Mouth Fit profile, jaw limits, and mouth open strength.',
    },
    {
      id: 'expressions',
      label: 'Expressions & Moods',
      status: moodCount > 0 || defaultFaceCount > 0 || hasHeadPose ? 'saved' : 'empty',
      detail:
        moodCount > 0 || defaultFaceCount > 0 || hasHeadPose
          ? [
              moodCount > 0 ? `${moodCount} mood${moodCount === 1 ? '' : 's'}` : null,
              defaultFaceCount > 0 ? `${defaultFaceCount} face params` : null,
              hasHeadPose ? 'head pose' : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : 'Default neutral only',
      tooltip: 'Saved voice mood presets, default facial sliders, expression ID, and head pose.',
    },
    {
      id: 'defaultPose',
      label: 'Default Pose & Hands',
      status:
        puppetJointCount > 0 || hasHands || hasPoseAssist || hasCollision
          ? 'saved'
          : hasDefaultMeta
          ? 'saved'
          : 'empty',
      detail: hasDefaultMeta
        ? [
            puppetJointCount > 0 ? `${puppetJointCount} joints` : null,
            hasHands ? 'hands' : null,
            sd?.animSlot ? sd.animSlot : null,
            hasLivingLife ? 'life' : null,
            hasPoseAssist ? 'assist' : null,
            hasCollision ? 'collision' : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : 'None saved yet',
      tooltip:
        'Saved default pose joints, left/right hand poses, scale, rotation, animation slot/speed, Living Life, Pose Assist, and body collision.',
    },
    {
      id: 'springBones',
      label: 'Spring Bones & Physics',
      status: springCount > 0 || hasSecondaryMotion ? 'saved' : 'empty',
      detail:
        springCount > 0 || hasSecondaryMotion
          ? [
              springCount > 0 ? `${springCount} chain${springCount === 1 ? '' : 's'}` : null,
              hasSecondaryMotion ? 'secondary motion' : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : 'None configured',
      tooltip: 'Hair, clothing, tail, and accessory spring bone chains plus secondary motion physics.',
    },
    {
      id: 'motions',
      label: 'Saved Poses & Motions',
      status:
        savedPoseCount > 0 || customAnimCount > 0 || slotPresetCount > 0 || motionChainCount > 0
          ? 'saved'
          : 'empty',
      detail:
        savedPoseCount > 0 || customAnimCount > 0 || slotPresetCount > 0 || motionChainCount > 0
          ? [
              savedPoseCount > 0 ? `${savedPoseCount} pose${savedPoseCount === 1 ? '' : 's'}` : null,
              customAnimCount > 0 ? `${customAnimCount} custom anim${customAnimCount === 1 ? '' : 's'}` : null,
              slotPresetCount > 0 ? `${slotPresetCount} slot${slotPresetCount === 1 ? '' : 's'}` : null,
              motionChainCount > 0 ? `${motionChainCount} chain step${motionChainCount === 1 ? '' : 's'}` : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : 'None saved yet',
      tooltip:
        'Story saved poses (merged from local storage), custom character animation clips, default slot mappings, and motion chain.',
    },
  ];

  const notes: string[] = [];
  if (eyeballsHidden) {
    notes.push('Eyeballs are currently hidden—unhide them before saving if you want them visible.');
  }
  if (mode === 'save') {
    const gestureVault = loadStoryGestureVaultSync();
    const gCustomCount = gestureVault.customPresets.length;
    const gEditCount = Object.keys(gestureVault.overrides).length;
    if (gCustomCount > 0 || gEditCount > 0) {
      notes.push(
        `Heads up: ${gCustomCount} custom gesture${gCustomCount === 1 ? '' : 's'} & ${gEditCount} Gesture Designer tweak${
          gEditCount === 1 ? '' : 's'
        } live globally in the browser vault (backed up in Full Project .zip, not per-character .character.zip).`
      );
    }
  }
  if (mode === 'load' && sculptedVisemeCount === 0 && visemeLibCount === 0) {
    notes.push('This package contained no saved viseme overrides—double-check it was exported from your latest character.');
  }

  return {
    rows,
    populatedCount: rows.filter((r) => r.status === 'saved').length,
    totalCount: rows.length,
    notes,
  };
}

interface CharacterPackageChecklistProps {
  meta: CustomAssetMeta;
  mode: 'save' | 'load' | 'rawGlb';
  title?: string;
  defaultExpanded?: boolean;
}

export const CharacterPackageChecklist: React.FC<CharacterPackageChecklistProps> = ({
  meta,
  mode,
  title,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const report = buildCharacterPackageReport(meta, mode);
  const hasWarning = report.rows.some((r) => r.status === 'warning');

  const heading =
    title ??
    (mode === 'load'
      ? `Verified inside loaded file (${report.populatedCount}/${report.totalCount})`
      : mode === 'rawGlb'
      ? 'What raw .glb leaves out'
      : `Package contents preview (${report.populatedCount}/${report.totalCount})`);

  const accentClasses =
    mode === 'rawGlb' || hasWarning
      ? 'border-amber-500/35 bg-amber-500/8'
      : mode === 'load'
      ? 'border-[#20B46A]/40 bg-[#20B46A]/10'
      : 'border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#171C26]';

  return (
    <div className={`rounded-xl border overflow-hidden ${accentClasses}`}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {mode === 'rawGlb' || hasWarning ? (
            <AlertTriangle size={13} className="text-amber-500 shrink-0" />
          ) : (
            <PackageCheck size={13} className="text-[#20B46A] shrink-0" />
          )}
          <span className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate">
            {heading}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-[#949BB0] shrink-0">
          <span>{expanded ? 'Hide list' : 'Inspect list'}</span>
          <ChevronDown
            size={12}
            className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-2.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.06] space-y-1.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {report.rows.map((row) => (
              <div
                key={row.id}
                title={row.tooltip}
                className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-slate-50/90 dark:bg-[#12161F]/90 border border-slate-200/60 dark:border-white/[0.05]"
              >
                {row.status === 'saved' ? (
                  <CheckCircle2 size={12} className="text-[#20B46A] shrink-0 mt-0.5" />
                ) : row.status === 'warning' ? (
                  <AlertTriangle size={12} className="text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <Circle size={12} className="text-slate-400 dark:text-[#5B6478] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 leading-tight">
                  <div className="text-[10.5px] font-extrabold text-slate-800 dark:text-[#E7EDF7] truncate">
                    {row.label}
                  </div>
                  <div
                    className={`text-[10px] truncate ${
                      row.status === 'saved'
                        ? 'text-[#15804A] dark:text-[#4ADE80]'
                        : row.status === 'warning'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-500 dark:text-[#7E879C]'
                    }`}
                  >
                    {row.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {report.notes.map((note, idx) => (
            <div
              key={idx}
              className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10.5px] text-amber-800 dark:text-amber-200 leading-snug"
            >
              <Info size={12} className="shrink-0 mt-0.5 text-amber-500" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CopyPlus,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { CustomAssetMeta } from '../../types/maker';

interface CompareRow {
  label: string;
  currentText: string;
  incomingText: string;
  status: 'better' | 'same' | 'lower';
}

function summarizeForCompare(meta: CustomAssetMeta) {
  const rig = meta.rigSettings;
  const face = rig?.proceduralFaceRig;
  const sd = meta.storyDefaults;

  return {
    mappedBones: Object.values(rig?.boneMap ?? {}).filter(Boolean).length,
    faceEnabled: Boolean(face?.enabled),
    landmarkPins: face?.landmarks ? Object.keys(face.landmarks).length : 0,
    closedMouth: Boolean(face?.savedClosedMouthPose),
    visemeTotal: rig?.visemeLibrary?.length ?? 0,
    visemeSculpted: Object.keys(sd?.characterVisemeDefaults ?? {}).length,
    mouthFit: Boolean(sd?.lipSyncProfile),
    moods: rig?.voiceMoodPresets?.length ?? 0,
    poseJoints: Object.keys(sd?.puppetPose ?? {}).length,
    savedPoses: meta.savedPoses?.length ?? 0,
    springChains: meta.springBoneChains?.length ?? sd?.springBoneChains?.length ?? 0,
    customAnims: meta.customAnimations?.length ?? 0,
  };
}

function compareNum(cur: number, inc: number, label: string, unit = ''): CompareRow {
  const suffix = unit ? ` ${unit}` : '';
  return {
    label,
    currentText: `${cur}${suffix}`,
    incomingText: `${inc}${suffix}`,
    status: inc < cur ? 'lower' : inc > cur ? 'better' : 'same',
  };
}

function compareBool(
  cur: boolean,
  inc: boolean,
  label: string,
  yesLabel = 'Saved',
  noLabel = 'None'
): CompareRow {
  return {
    label,
    currentText: cur ? yesLabel : noLabel,
    incomingText: inc ? yesLabel : noLabel,
    status: cur && !inc ? 'lower' : !cur && inc ? 'better' : 'same',
  };
}

interface CharacterLoadCompareCardProps {
  fileName: string;
  currentMeta: CustomAssetMeta;
  incomingMeta: CustomAssetMeta;
  busy?: boolean;
  onConfirmOverwrite: () => void;
  onConfirmAsNewCopy: () => void;
  onCancel: () => void;
}

export const CharacterLoadCompareCard: React.FC<CharacterLoadCompareCardProps> = ({
  fileName,
  currentMeta,
  incomingMeta,
  busy = false,
  onConfirmOverwrite,
  onConfirmAsNewCopy,
  onCancel,
}) => {
  const cur = summarizeForCompare(currentMeta);
  const inc = summarizeForCompare(incomingMeta);

  const rows: CompareRow[] = [
    compareNum(cur.visemeSculpted, inc.visemeSculpted, 'Sculpted Visemes'),
    compareNum(cur.visemeTotal, inc.visemeTotal, 'Viseme Library'),
    compareBool(cur.mouthFit, inc.mouthFit, 'Mouth Fit & Jaw Limits'),
    compareBool(cur.closedMouth, inc.closedMouth, 'Closed-Mouth Pose'),
    compareNum(cur.landmarkPins, inc.landmarkPins, 'Face Landmark Pins'),
    compareNum(cur.moods, inc.moods, 'Expressions / Moods'),
    compareNum(cur.poseJoints, inc.poseJoints, 'Default Pose Joints'),
    compareNum(cur.savedPoses, inc.savedPoses, 'Saved Poses'),
    compareNum(cur.springChains, inc.springChains, 'Spring Chains'),
    compareNum(cur.mappedBones, inc.mappedBones, 'Mapped Bones'),
    compareNum(cur.customAnims, inc.customAnims, 'Custom Motions'),
  ];

  const dropRows = rows.filter((r) => r.status === 'lower');
  const hasDrops = dropRows.length > 0;

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 ${
        hasDrops
          ? 'border-amber-500/45 bg-amber-500/10'
          : 'border-[#20B46A]/40 bg-[#20B46A]/8'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {hasDrops ? (
            <ShieldAlert size={16} className="text-amber-500 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 size={16} className="text-[#20B46A] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
              {hasDrops
                ? `Heads up — "${incomingMeta.name}" has fewer saved details than current`
                : `Ready to update "${currentMeta.name}" from backup`}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-[#A3ACBF] truncate mt-0.5">
              Comparing current character with <span className="font-mono">{fileName}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel character load preview"
          className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[10.5px] ${
              row.status === 'lower'
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-200'
                : row.status === 'better'
                ? 'bg-[#20B46A]/10 border-[#20B46A]/30 text-emerald-900 dark:text-emerald-200'
                : 'bg-white/75 dark:bg-[#12161F]/80 border-slate-200/60 dark:border-white/[0.06] text-slate-700 dark:text-[#C8D0E0]'
            }`}
          >
            <span className="font-bold truncate">{row.label}</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0 font-bold">
              <span className="opacity-75">{row.currentText}</span>
              <ArrowRight size={10} className="opacity-60" />
              <span>{row.incomingText}</span>
              {row.status === 'lower' && (
                <AlertTriangle size={10} className="text-amber-500 ml-0.5" />
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={onConfirmOverwrite}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold text-white disabled:opacity-50 ${
            hasDrops
              ? 'bg-amber-600 hover:bg-amber-700'
              : 'bg-[#20B46A] hover:bg-[#1A9E5C]'
          }`}
        >
          {busy ? 'Loading…' : hasDrops ? 'Replace Anyway' : 'Update Character'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirmAsNewCopy}
          className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-white dark:bg-[#1F2430] hover:bg-slate-100 dark:hover:bg-[#272D3C] border border-slate-200/80 dark:border-white/[0.1] inline-flex items-center gap-1 disabled:opacity-50"
        >
          <CopyPlus size={12} />
          <span>Import as New Copy</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-[#949BB0] hover:text-slate-900 dark:hover:text-white ml-auto"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

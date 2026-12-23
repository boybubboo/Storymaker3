import React, { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Check, X } from 'lucide-react';
import type { SavedPosePreset } from '../../types/maker';

interface StoryViewportPoseControlsProps {
  charId: string;
  charName: string;
  savedPoseCount: number;
  onSavePose: (charId: string, name: string) => SavedPosePreset | null;
  onOpenPosesInAssets?: () => void;
  compact?: boolean;
}

export const StoryViewportPoseControls: React.FC<StoryViewportPoseControlsProps> = ({
  charId,
  charName,
  savedPoseCount,
  onSavePose,
  onOpenPosesInAssets,
  compact = false,
}) => {
  const [openSave, setOpenSave] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOpenSave(false);
  }, [charId]);

  useEffect(() => {
    if (!openSave) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenSave(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenSave(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openSave]);

  useEffect(() => {
    if (!openSave) return;
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(id);
  }, [openSave]);

  const toggleSaveDialog = () => {
    setDraftName(`Pose ${savedPoseCount + 1}`);
    setOpenSave((prev) => !prev);
  };

  const commitSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const created = onSavePose(charId, draftName);
    setOpenSave(false);
    if (created) {
      setSavedFlash(created.name);
      window.setTimeout(() => setSavedFlash(null), 2200);
    }
  };

  const btnSizeClass = compact
    ? 'px-2 py-0.5 text-[10.5px]'
    : 'px-2 py-1 text-[10.5px]';

  return (
    <div ref={rootRef} className="relative inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={toggleSaveDialog}
        title="Save the character's current pose under Assets → Animations → Poses"
        className={`${btnSizeClass} rounded-lg font-bold inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
          savedFlash
            ? 'bg-[#2BB673]/25 text-[#6EE7B7] border-[#2BB673]'
            : openSave
            ? 'bg-[#F3C454] text-[#171C18] border-[#F3C454]'
            : 'bg-[#15261B] text-[#DCE8DC] border-[#365B43] hover:border-[#F3C454] hover:text-[#F3C454]'
        }`}
      >
        {savedFlash ? <Check size={10} /> : <BookmarkPlus size={10} />}
        <span>{savedFlash ? 'Saved' : 'Save Pose'}</span>
      </button>

      {openSave && (
        <form
          onSubmit={commitSave}
          aria-label="Save Pose Name"
          className="absolute bottom-full mb-2 right-0 z-30 w-64 p-3 rounded-xl bg-[#0D1A12]/98 border border-[#365B43] shadow-2xl text-[#F3F5FA] space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#F3C454] truncate">
              Save Pose · {charName}
            </span>
            <button
              type="button"
              onClick={() => setOpenSave(false)}
              aria-label="Close save pose popover"
              className="p-0.5 rounded text-[#9CB0A3] hover:text-white"
            >
              <X size={12} />
            </button>
          </div>
          <input
            ref={inputRef}
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Pose name"
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#15261B] border border-[#365B43] focus:border-[#F3C454] focus:outline-none text-xs font-semibold text-white"
          />
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#9CB0A3]">
            <span>Assets → Animations → Poses</span>
            {onOpenPosesInAssets && (
              <button
                type="button"
                onClick={() => {
                  setOpenSave(false);
                  onOpenPosesInAssets();
                }}
                className="font-bold text-[#F3C454] hover:underline whitespace-nowrap shrink-0"
              >
                Browse
              </button>
            )}
          </div>
          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setOpenSave(false)}
              className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-[#15261B] text-[#B8CEBF] border border-[#365B43] hover:text-white whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-lg text-[10.5px] font-bold bg-[#2BB673] hover:bg-[#34C882] text-[#0D1A12] whitespace-nowrap"
            >
              Save Pose
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

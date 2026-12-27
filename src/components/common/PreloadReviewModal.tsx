import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Repeat,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {
  AssetCategory,
  CustomClipSlot,
  MotionLibraryCategory,
} from '../../types/maker';
import {
  finalizeSelectedPreloadCandidates,
  formatBytesCompact,
  PRELOAD_ASSET_CATEGORY_OPTIONS,
  PRELOAD_AUDIO_KIND_OPTIONS,
  PRELOAD_MOTION_CATEGORY_OPTIONS,
  PRELOAD_MOTION_SLOT_OPTIONS,
  setAllPreloadCandidatesSelected,
  togglePreloadCandidate,
  updatePreloadCandidate,
  type PreloadAudioKind,
  type PreloadCandidateItem,
} from '../../utils/importPreloadReview';

export interface PreloadReviewModalProps<TPayload = unknown> {
  open: boolean;
  title: string;
  subtitle?: string;
  items: PreloadCandidateItem<TPayload>[];
  confirmLabel?: string;
  busy?: boolean;
  showMotionControls?: boolean;
  onCancel: () => void;
  onConfirm: (selectedItems: PreloadCandidateItem<TPayload>[]) => void | Promise<void>;
}

export function PreloadReviewModal<TPayload = unknown>({
  open,
  title,
  subtitle,
  items,
  confirmLabel = 'Import Selected',
  busy = false,
  showMotionControls = true,
  onCancel,
  onConfirm,
}: PreloadReviewModalProps<TPayload>) {
  const [draftItems, setDraftItems] = useState<PreloadCandidateItem<TPayload>[]>(items);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (open) {
      setDraftItems(items);
      setSearchQuery('');
    }
  }, [open, items]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return draftItems;
    return draftItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.originalName.toLowerCase().includes(q) ||
        (item.detail ?? '').toLowerCase().includes(q) ||
        (item.slot ?? '').toLowerCase().includes(q)
    );
  }, [draftItems, searchQuery]);

  if (!open) return null;

  const selectedCount = draftItems.filter((i) => i.selected).length;
  const totalCount = draftItems.length;

  const handleConfirmClick = () => {
    const finalized = finalizeSelectedPreloadCandidates(draftItems);
    if (finalized.length === 0 || busy) return;
    void onConfirm(finalized);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preload-review-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-[#E8F1E7] dark:bg-[#0E1B13] border-2 border-[#365B43] shadow-2xl overflow-hidden text-slate-900 dark:text-[#E7F0EA]">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-[#365B43]/50 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="preload-review-title"
              className="text-base font-extrabold tracking-tight text-slate-900 dark:text-[#F4EFE4] truncate"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#9CB0A3]">
              {subtitle ??
                'Tick the items you want to import and rename or recategorize anything before it enters your library.'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close preload review"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-[#9CB0A3] dark:hover:text-white hover:bg-[#365B43]/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Selection Toolbar */}
        <div className="shrink-0 px-5 py-2.5 border-b border-[#365B43]/40 bg-[#DCE9DA]/70 dark:bg-[#122218]/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-[#DCE8DC]">
              {selectedCount} of {totalCount} selected
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-[#4F6D59]">
              ·
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setDraftItems((prev) => setAllPreloadCandidatesSelected(prev, true))
              }
              className="font-bold text-emerald-800 dark:text-[#F3C454] hover:underline whitespace-nowrap"
            >
              Select All
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setDraftItems((prev) => setAllPreloadCandidatesSelected(prev, false))
              }
              className="font-bold text-slate-600 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              Unselect All
            </button>
          </div>

          {totalCount > 5 && (
            <div className="relative min-w-[180px] flex-1 max-w-[240px]">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#7E9687] pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter items..."
                aria-label="Filter preload items"
                className="w-full pl-7 pr-2.5 py-1 rounded-lg text-xs bg-[#F2F7F1] dark:bg-[#0B1610] border border-[#365B43]/70 text-slate-900 dark:text-[#E7F0EA] placeholder:text-slate-400 dark:placeholder:text-[#6B8574] focus:outline-none focus:border-[#F3C454]"
              />
            </div>
          )}
        </div>

        {/* Item Checklist */}
        <div className="flex-1 min-h-0 overflow-y-auto maker-scroll divide-y divide-[#365B43]/35">
          {filteredItems.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-[#8EA696]">
              No items match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredItems.map((item) => {
              const sizeStr = formatBytesCompact(item.byteSize);
              const metaParts: string[] = [];
              if (item.originalName && item.originalName !== item.name) {
                metaParts.push(item.originalName);
              }
              if (item.durationSec !== undefined && item.durationSec > 0) {
                metaParts.push(`${item.durationSec.toFixed(2)}s`);
              }
              if (sizeStr) metaParts.push(sizeStr);
              if (item.detail) metaParts.push(item.detail);

              return (
                <div
                  key={item.id}
                  className={`px-5 py-3 flex items-start gap-3 transition-colors ${
                    item.selected
                      ? 'bg-transparent'
                      : 'bg-slate-200/40 dark:bg-[#09120C]/65 opacity-60'
                  }`}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setDraftItems((prev) => togglePreloadCandidate(prev, item.id))
                    }
                    aria-label={item.selected ? `Exclude ${item.name}` : `Include ${item.name}`}
                    className="mt-1 shrink-0 text-emerald-800 dark:text-[#F3C454] hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454] rounded"
                  >
                    {item.selected ? <CheckSquare size={17} /> : <Square size={17} className="text-slate-400 dark:text-[#627B6B]" />}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        disabled={busy || !item.selected}
                        value={item.name}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            updatePreloadCandidate(prev, item.id, { name: e.target.value })
                          )
                        }
                        aria-label={`Name for ${item.originalName}`}
                        placeholder="Enter name..."
                        className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg text-xs font-bold bg-[#F6FAF5] dark:bg-[#13241A] border border-[#365B43]/75 text-slate-900 dark:text-[#F4EFE4] focus:outline-none focus:border-[#F3C454] disabled:cursor-not-allowed"
                      />

                      {/* Motion Controls */}
                      {item.kind === 'motion' && showMotionControls && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.slot !== undefined && (
                            <select
                              disabled={busy || !item.selected}
                              aria-label={`Slot for ${item.name}`}
                              value={item.slot}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  updatePreloadCandidate(prev, item.id, {
                                    slot: e.target.value as CustomClipSlot,
                                  })
                                )
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F6FAF5] dark:bg-[#13241A] border border-[#365B43]/75 text-slate-800 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454]"
                            >
                              {!PRELOAD_MOTION_SLOT_OPTIONS.some((o) => o.value === item.slot) && (
                                <option value={item.slot}>{item.slot}</option>
                              )}
                              {PRELOAD_MOTION_SLOT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {item.motionCategory !== undefined && (
                            <select
                              disabled={busy || !item.selected}
                              aria-label={`Category for ${item.name}`}
                              value={item.motionCategory}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  updatePreloadCandidate(prev, item.id, {
                                    motionCategory: e.target.value as MotionLibraryCategory,
                                  })
                                )
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F6FAF5] dark:bg-[#13241A] border border-[#365B43]/75 text-slate-800 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454]"
                            >
                              {PRELOAD_MOTION_CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {item.loop !== undefined && (
                            <button
                              type="button"
                              disabled={busy || !item.selected}
                              onClick={() =>
                                setDraftItems((prev) =>
                                  updatePreloadCandidate(prev, item.id, {
                                    loop: !item.loop,
                                  })
                                )
                              }
                              title={item.loop ? 'Looping clip (click to play once)' : 'Play once (click to loop)'}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border whitespace-nowrap transition-colors ${
                                item.loop
                                  ? 'bg-[#1A3525] text-[#F3C454] border-[#F3C454]/65'
                                  : 'bg-[#F6FAF5] dark:bg-[#13241A] text-slate-600 dark:text-[#9CB0A3] border-[#365B43]/75'
                              }`}
                            >
                              <Repeat size={11} />
                              <span>{item.loop ? 'Loop' : 'Once'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* 3D Asset Category Selector */}
                      {item.kind === 'asset3d' && item.assetCategory !== undefined && (
                        <select
                          disabled={busy || !item.selected}
                          aria-label={`Asset category for ${item.name}`}
                          value={item.assetCategory}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              updatePreloadCandidate(prev, item.id, {
                                assetCategory: e.target.value as AssetCategory,
                              })
                            )
                          }
                          className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F6FAF5] dark:bg-[#13241A] border border-[#365B43]/75 text-slate-800 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454] shrink-0"
                        >
                          {PRELOAD_ASSET_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )}

                      {/* Audio Kind Selector */}
                      {item.kind === 'audio' && item.audioKind !== undefined && (
                        <select
                          disabled={busy || !item.selected}
                          aria-label={`Audio type for ${item.name}`}
                          value={item.audioKind}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              updatePreloadCandidate(prev, item.id, {
                                audioKind: e.target.value as PreloadAudioKind,
                              })
                            )
                          }
                          className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F6FAF5] dark:bg-[#13241A] border border-[#365B43]/75 text-slate-800 dark:text-[#DCE8DC] focus:outline-none focus:border-[#F3C454] shrink-0"
                        >
                          {PRELOAD_AUDIO_KIND_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {metaParts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#8EA696]">
                        {metaParts.map((part, idx) => (
                          <React.Fragment key={`${item.id}_m_${idx}`}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <span className="truncate max-w-[260px]">{part}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#365B43]/50 bg-[#DCE9DA]/80 dark:bg-[#101F16] flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-600 dark:text-[#8EA696]">
            Unchecked items will be skipped.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-[#C5D8CB] bg-[#E8F1E7] dark:bg-[#16291D] border border-[#365B43]/75 hover:border-[#F3C454]/70 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedCount === 0 || busy}
              onClick={handleConfirmClick}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-colors whitespace-nowrap ${
                selectedCount > 0 && !busy
                  ? 'bg-[#F3C454] text-[#0E2417] hover:bg-[#F7D173] shadow-sm'
                  : 'bg-[#365B43]/35 text-slate-400 dark:text-[#6B8574] cursor-not-allowed'
              }`}
            >
              {busy ? 'Importing...' : `${confirmLabel} (${selectedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

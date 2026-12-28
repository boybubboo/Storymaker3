import React from 'react';
import { Loader2, Mic, Play, Search, Square, Upload, X } from 'lucide-react';
import type { AudioAssetKind, AudioClipMeta } from '../../types/maker';
import { formatAudioDuration } from '../../utils/audio/audioVault';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
} from '../world/DrawnWorldIcons';
import {
  AUDIO_BUCKETS,
  MiniWaveform,
  categoriesForKind,
  colorForKind,
  renderBucketIcon,
} from './audioStageHelpers';

interface AudioLibrarySidebarProps {
  kindFilter: AudioAssetKind;
  onChangeKindFilter: (kind: AudioAssetKind) => void;
  bucketCounts: Record<AudioAssetKind, number>;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  categoryFilter: string;
  onChangeCategoryFilter: (cat: string) => void;
  categoryChoices: { id: string; label: string }[];
  speakerFilter: string;
  onChangeSpeakerFilter: (speaker: string) => void;
  availableSpeakers: string[];
  loading: boolean;
  totalClipsCount: number;
  filteredClips: AudioClipMeta[];
  selectedClipId: string | null;
  playingCardClipId: string | null;
  onSelectClip: (clipId: string) => void;
  onCardPreview: (clip: AudioClipMeta, e: React.MouseEvent) => void;
  onRecord: () => void;
  onOpenImport: () => void;
}

export const AudioLibrarySidebar: React.FC<AudioLibrarySidebarProps> = ({
  kindFilter,
  onChangeKindFilter,
  bucketCounts,
  searchQuery,
  onChangeSearchQuery,
  categoryFilter,
  onChangeCategoryFilter,
  categoryChoices,
  speakerFilter,
  onChangeSpeakerFilter,
  availableSpeakers,
  loading,
  totalClipsCount,
  filteredClips,
  selectedClipId,
  playingCardClipId,
  onSelectClip,
  onCardPreview,
  onRecord,
  onOpenImport,
}) => {
  const activeBucketMeta =
    AUDIO_BUCKETS.find((b) => b.id === kindFilter) ?? AUDIO_BUCKETS[1];

  return (
    <aside
      className={`w-full lg:w-[350px] shrink-0 lg:my-3 lg:ml-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-2xl flex flex-col overflow-hidden ${EMBOSSED_PANEL_CLASS}`}
    >
      <div className="p-3 border-b border-[#365B43]/50 space-y-2.5 shrink-0">
        {/* 4-Bucket Segmented Bar */}
        <div
          role="tablist"
          aria-label="Sound categories"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43]"
        >
          {AUDIO_BUCKETS.map((bucket) => {
            const active = kindFilter === bucket.id;
            const count = bucketCounts[bucket.id] ?? 0;
            return (
              <button
                key={bucket.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeKindFilter(bucket.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1E3B29] text-slate-900 dark:text-white border border-[#2F503B] shadow-xs'
                    : 'text-[#41644D] dark:text-[#9CB8A5] hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: bucket.color }}
                  />
                  <span>{bucket.label}</span>
                </span>
                <span className="text-[10px] font-bold opacity-70 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Tag Filter */}
        <div className="flex gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#41644D] dark:text-[#9CB8A5]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder={`Search ${activeBucketMeta.label.toLowerCase()}...`}
              className="w-full pl-7 pr-7 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#41644D] dark:text-[#9CB8A5] hover:text-slate-900 dark:hover:text-white"
              >
                <X size={12} />
              </button>
            )}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => onChangeCategoryFilter(e.target.value)}
            aria-label="Filter by tag"
            className="px-2 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none max-w-[125px]"
          >
            <option value="all" className="bg-white dark:bg-[#15251B]">
              All tags
            </option>
            {categoryChoices.map((c) => (
              <option key={c.id} value={c.id} className="bg-white dark:bg-[#15251B]">
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* Speaker filter only shown on Voice when speakers exist */}
        {kindFilter === 'voice' && availableSpeakers.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#41644D] dark:text-[#9CB8A5] shrink-0">
              Speaker
            </span>
            <select
              value={speakerFilter}
              onChange={(e) => onChangeSpeakerFilter(e.target.value)}
              aria-label="Filter by speaker"
              className="flex-1 min-w-0 px-2.5 py-1 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="all" className="bg-white dark:bg-[#15251B]">
                All speakers
              </option>
              {availableSpeakers.map((sp) => (
                <option key={sp} value={sp} className="bg-white dark:bg-[#15251B]">
                  {sp}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Active Bucket Clip List */}
      <div className="flex-1 min-h-0 overflow-y-auto maker-scroll p-2.5 space-y-1.5">
        {loading && totalClipsCount === 0 ? (
          <div className="p-6 text-center text-xs text-[#41644D] dark:text-[#9CB8A5] flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            <span>Loading sounds...</span>
          </div>
        ) : filteredClips.length === 0 ? (
          <div className="p-5 text-center space-y-3 rounded-xl bg-[#D1E2CE]/60 dark:bg-[#0F1C14]/70 border-2 border-dashed border-[#365B43]/50">
            <div
              className="mx-auto w-9 h-9 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: `${activeBucketMeta.color}2B`,
                color: activeBucketMeta.color,
              }}
            >
              {renderBucketIcon(activeBucketMeta.id, 18)}
            </div>
            <div className="space-y-1">
              <p className="text-xs font-black text-slate-900 dark:text-white">
                No {activeBucketMeta.label.toLowerCase()} clips yet
              </p>
              <p className="text-[11px] font-medium text-[#41644D] dark:text-[#9CB8A5] leading-relaxed">
                {activeBucketMeta.emptyHint}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={onRecord}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Mic size={12} />
                <span>Record</span>
              </button>
              <button
                type="button"
                onClick={onOpenImport}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Upload size={12} />
                <span>Import</span>
              </button>
            </div>
          </div>
        ) : (
          filteredClips.map((clip) => {
            const isSelected = selectedClipId === clip.id;
            const isPlaying = playingCardClipId === clip.id;
            const color = colorForKind(clip.kind);
            const catLabel =
              categoriesForKind(clip.kind).find((c) => c.id === clip.category)?.label ??
              clip.category;
            const effectiveDur =
              clip.trimEndSec !== undefined && clip.trimStartSec !== undefined
                ? Math.max(0.05, clip.trimEndSec - clip.trimStartSec)
                : clip.durationSec;

            return (
              <div
                key={clip.id}
                onClick={() => onSelectClip(clip.id)}
                title={`${clip.name} · ${formatAudioDuration(effectiveDur)} · ${catLabel}${
                  clip.speaker ? ` · ${clip.speaker}` : ''
                }`}
                className={`group relative rounded-xl p-2.5 border-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-white/90 dark:bg-[#1A3324] border-[#2F503B] dark:border-[#6EE7B7]/80 shadow-xs'
                    : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43] hover:border-[#F3C454]/70'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => onCardPreview(clip, e)}
                    aria-label={isPlaying ? `Stop ${clip.name}` : `Play ${clip.name}`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border-2 border-[#2F503B] transition-transform active:scale-95"
                    style={{
                      backgroundColor: isPlaying ? '#F2545B' : color,
                      color: isPlaying ? '#FFFFFF' : '#171C18',
                    }}
                  >
                    {isPlaying ? (
                      <Square size={12} fill="currentColor" />
                    ) : (
                      <Play size={13} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-extrabold truncate text-slate-900 dark:text-white">
                        {clip.name}
                      </span>
                      <span className="text-[10px] font-bold text-[#41644D] dark:text-[#9CB8A5] tabular-nums shrink-0">
                        {formatAudioDuration(effectiveDur)}
                      </span>
                    </div>

                    <div className="my-1">
                      <MiniWaveform peaks={clip.waveformPeaks} color={color} height={20} />
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#41644D] dark:text-[#9CB8A5] truncate">
                      <span>{catLabel}</span>
                      {clip.kind === 'voice' && clip.speaker?.trim() && (
                        <>
                          <span>·</span>
                          <span className="text-[#16A34A] dark:text-[#6EE7B7] truncate">
                            {clip.speaker.trim()}
                          </span>
                        </>
                      )}
                      {clip.loop && (
                        <>
                          <span>·</span>
                          <span>Loop</span>
                        </>
                      )}
                      {clip.kind === 'music' && clip.bpm && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">{clip.bpm} BPM</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

import React from 'react';
import { Activity, Wand2 } from 'lucide-react';
import type { AudioBeatSignature } from '../../types/maker';
import { FieldLabel } from '../ui/MakerUI';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import type { AudioEditorDraft } from './audioStageHelpers';

interface AudioMusicLoopCardProps {
  draft: AudioEditorDraft;
  setDraft: React.Dispatch<React.SetStateAction<AudioEditorDraft>>;
  bufferDuration: number;
  hasDecodedBuffer: boolean;
  beatConfidence: number | null;
  quantizedBarsLabel: string | null;
  onDetectBeats: () => void;
  onTapTempo: () => void;
  onQuantizeLoopToBars: () => void;
}

export const AudioMusicLoopCard: React.FC<AudioMusicLoopCardProps> = ({
  draft,
  setDraft,
  bufferDuration,
  hasDecodedBuffer,
  beatConfidence,
  quantizedBarsLabel,
  onDetectBeats,
  onTapTempo,
  onQuantizeLoopToBars,
}) => (
  <section className={`rounded-2xl p-4 space-y-3 ${EMBOSSED_PANEL_CLASS}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Activity size={14} className="text-[#E0A82C] dark:text-[#F3C454]" />
        <h3 className="text-xs font-black uppercase tracking-wider text-[#17281E] dark:text-[#F4F8F4]">
          Music Beat &amp; Bar Loop
        </h3>
        {beatConfidence !== null && (
          <span className="text-[11px] font-bold text-[#16A34A] dark:text-[#4ADE80] tabular-nums">
            {Math.round(beatConfidence * 100)}% match
          </span>
        )}
        {quantizedBarsLabel && (
          <span className="text-[11px] font-extrabold text-[#B87D14] dark:text-[#F3C454]">
            · {quantizedBarsLabel}
          </span>
        )}
      </div>
      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#17281E] dark:text-[#F4F8F4] cursor-pointer">
        <input
          type="checkbox"
          checked={draft.showBeatGrid}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, showBeatGrid: e.target.checked }))
          }
          className="accent-[#F3C454]"
        />
        <span>Show Grid</span>
      </label>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={!hasDecodedBuffer}
        onClick={onDetectBeats}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs whitespace-nowrap normal-case disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        <Wand2 size={13} />
        <span>Detect BPM</span>
      </button>
      <button
        type="button"
        onClick={onTapTempo}
        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
      >
        Tap Tempo
      </button>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
      <div className="space-y-1">
        <FieldLabel text="Tempo (BPM)" />
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={40}
            max={240}
            step={0.5}
            value={draft.bpm}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                bpm: Math.max(40, Math.min(240, Number(e.target.value) || 120)),
                showBeatGrid: true,
              }))
            }
            className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-extrabold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
          />
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                bpm: Math.max(40, Number((prev.bpm / 2).toFixed(1))),
              }))
            }
            title="Half tempo"
            className={`px-1.5 py-1.5 rounded-lg text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            ÷2
          </button>
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                bpm: Math.min(240, Number((prev.bpm * 2).toFixed(1))),
              }))
            }
            title="Double tempo"
            className={`px-1.5 py-1.5 rounded-lg text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            ×2
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <FieldLabel text="Meter" />
        <select
          value={draft.beatsPerBar}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              beatsPerBar: Number(e.target.value) as AudioBeatSignature,
            }))
          }
          className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
        >
          <option value={3} className="bg-white dark:bg-[#15251B]">
            3 / 4
          </option>
          <option value={4} className="bg-white dark:bg-[#15251B]">
            4 / 4
          </option>
          <option value={6} className="bg-white dark:bg-[#15251B]">
            6 / 8
          </option>
        </select>
      </div>

      <div className="space-y-1">
        <FieldLabel text="Offset (s)" />
        <input
          type="number"
          step={0.01}
          min={0}
          max={bufferDuration}
          value={Number(draft.beatOffsetSec.toFixed(3))}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              beatOffsetSec: Math.max(0, Number(e.target.value) || 0),
            }))
          }
          className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
        />
      </div>

      <button
        type="button"
        disabled={!hasDecodedBuffer}
        onClick={onQuantizeLoopToBars}
        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        <span>Snap Loop to Bars</span>
      </button>
    </div>
  </section>
);

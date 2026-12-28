import React from 'react';
import { Loader2, Play, RotateCcw, Save, Sparkles, Square, Wand2, X } from 'lucide-react';
import type { PreviewFoleyTake } from '../../ai/audioAi';
import { formatAudioDuration } from '../../utils/audio/audioVault';
import { SYNTH_SFX_STARTER_PROMPTS } from '../../utils/audio/audioSynthPatch';
import { matchOrganicFoleyPreset } from '../../utils/audio/organicFoleyEngine';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import { MiniWaveform, colorForKind } from './audioStageHelpers';

interface AudioSynthGeneratorCardProps {
  synthPrompt: string;
  onChangePrompt: (prompt: string) => void;
  synthRetroMode: boolean;
  onChangeRetroMode: (retro: boolean) => void;
  synthBusy: boolean;
  previewTakes: PreviewFoleyTake[];
  previewTakesLabel: string;
  selectedTakeIndex: number;
  playingTakeIndex: number | null;
  onGenerate: (promptOverride?: string, retroOverride?: boolean) => void;
  onPlayTake: (take: PreviewFoleyTake, idx: number) => void;
  onSaveSelectedTake: () => void;
  onDiscardTakes: () => void;
  onClose: () => void;
}

export const AudioSynthGeneratorCard: React.FC<AudioSynthGeneratorCardProps> = ({
  synthPrompt,
  onChangePrompt,
  synthRetroMode,
  onChangeRetroMode,
  synthBusy,
  previewTakes,
  previewTakesLabel,
  selectedTakeIndex,
  playingTakeIndex,
  onGenerate,
  onPlayTake,
  onSaveSelectedTake,
  onDiscardTakes,
  onClose,
}) => (
  <section className={`rounded-2xl p-4 space-y-3 ${EMBOSSED_PANEL_CLASS}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <Wand2 size={15} className="text-[#F3C454]" />
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Quick Procedural Foley
          </h3>
        </div>
        <p className="text-[11px] font-medium text-[#41644D] dark:text-[#9CB8A5]">
          Layers filtered noise and soft tones locally for fast scratch foley (not neural recorded audio).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-[11px] font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={synthRetroMode}
            onChange={(e) => onChangeRetroMode(e.target.checked)}
            className="accent-[#F3C454]"
          />
          <span>Retro</span>
        </label>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Foley Maker"
          className="p-1 rounded-lg text-[#41644D] dark:text-[#9CB8A5] hover:text-slate-900 dark:hover:text-white"
        >
          <X size={14} />
        </button>
      </div>
    </div>

    <div className="flex flex-col sm:flex-row gap-2">
      <input
        type="text"
        value={synthPrompt}
        onChange={(e) => onChangePrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onGenerate();
        }}
        placeholder="Describe a sound (e.g. creek water splash, soft footsteps, rustling leaves)..."
        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
      />
      <button
        type="button"
        disabled={!synthPrompt.trim() || synthBusy}
        onClick={() => onGenerate()}
        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl disabled:opacity-45 text-xs whitespace-nowrap normal-case ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
      >
        {synthBusy ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Sparkles size={13} />
        )}
        <span>{synthBusy ? 'Generating...' : 'Generate 3 Takes'}</span>
      </button>
    </div>

    <div className="flex flex-wrap gap-1.5">
      {SYNTH_SFX_STARTER_PROMPTS.map((starter) => (
        <button
          key={starter.label}
          type="button"
          onClick={() => {
            const nextRetro = starter.retro ?? false;
            onChangePrompt(starter.prompt);
            onChangeRetroMode(nextRetro);
            if (matchOrganicFoleyPreset(starter.prompt, nextRetro)) {
              onGenerate(starter.prompt, nextRetro);
            }
          }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
        >
          {starter.label}
        </button>
      ))}
    </div>

    {/* Compact Take 1 / 2 / 3 Audition Row (only saves the keeper) */}
    {previewTakes.length > 0 && (
      <div className="pt-2 border-t border-[#365B43]/40 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-black text-[#41644D] dark:text-[#9CB8A5]">
            Compare takes for{' '}
            <span className="text-slate-900 dark:text-white">{previewTakesLabel}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={synthBusy}
              onClick={() => onGenerate()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              title="Generate 3 fresh random takes"
            >
              <RotateCcw size={11} />
              <span>Re-roll</span>
            </button>
            <button
              type="button"
              onClick={onSaveSelectedTake}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-black ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            >
              <Save size={11} />
              <span>Save Take {selectedTakeIndex + 1}</span>
            </button>
            <button
              type="button"
              onClick={onDiscardTakes}
              aria-label="Discard preview takes"
              className="p-1 rounded-lg text-[#41644D] dark:text-[#9CB8A5] hover:text-slate-900 dark:hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {previewTakes.map((take, idx) => {
            const isSelected = selectedTakeIndex === idx;
            const isPlaying = playingTakeIndex === idx;
            const color = colorForKind(take.meta.kind);
            return (
              <button
                key={take.meta.id}
                type="button"
                onClick={() => onPlayTake(take, idx)}
                className={`flex items-center gap-2.5 p-2 rounded-xl border-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-white/95 dark:bg-[#1A3324] border-[#F3C454] shadow-xs'
                    : 'bg-[#D1E2CE]/70 dark:bg-[#0F1C14]/80 border-[#365B43] hover:border-[#F3C454]/60'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border-2 border-[#2F503B]"
                  style={{
                    backgroundColor: isPlaying ? '#F2545B' : color,
                    color: isPlaying ? '#FFFFFF' : '#171C18',
                  }}
                >
                  {isPlaying ? (
                    <Square size={10} fill="currentColor" />
                  ) : (
                    <Play size={11} fill="currentColor" className="ml-0.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black text-slate-900 dark:text-white">
                      Take {idx + 1}
                    </span>
                    <span className="text-[10px] font-bold text-[#41644D] dark:text-[#9CB8A5] tabular-nums">
                      {formatAudioDuration(take.meta.durationSec)}
                    </span>
                  </div>
                  <MiniWaveform peaks={take.peaks} color={color} height={16} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    )}
  </section>
);

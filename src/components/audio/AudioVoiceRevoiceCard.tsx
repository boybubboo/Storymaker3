import React from 'react';
import { Loader2, Play, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import {
  TTS_LANGUAGE_OPTIONS,
  TTS_VOCAL_BURST_CHIPS,
  TTS_VOICE_OPTIONS,
  type TtsVoiceName,
} from '../../three/animation/voiceDirector';
import { AudioEngine } from '../../utils/audio/audio';
import { STARTER_VOICE_ARCHETYPES, type VoiceCard } from '../../utils/audio/voiceCards';
import { FieldLabel } from '../ui/MakerUI';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';

interface AudioVoiceRevoiceCardProps {
  speakerName: string;
  voiceCards: VoiceCard[];
  activeVoiceCardId: string | null;
  savingVoiceCard: boolean;
  onChangeSavingVoiceCard: (v: boolean) => void;
  voiceCardDraftName: string;
  onChangeVoiceCardDraftName: (name: string) => void;
  revoiceBaseVoice: TtsVoiceName;
  onChangeRevoiceBaseVoice: (v: TtsVoiceName) => void;
  revoicePersona: string;
  onChangeRevoicePersona: (p: string) => void;
  revoiceLanguage: string;
  onChangeRevoiceLanguage: (l: string) => void;
  revoicePreserveActing: boolean;
  onChangeRevoicePreserveActing: (p: boolean) => void;
  revoiceBusy: boolean;
  revoiceScript: string;
  onChangeRevoiceScript: (s: string) => void;
  revoiceActingNotes: string;
  revoiceLabel: string;
  compareOriginalId: string | null;
  revoiceScriptRef: React.RefObject<HTMLTextAreaElement | null>;
  onApplyVoiceCard: (card: VoiceCard) => void;
  onSaveVoiceCard: () => void;
  onDeleteVoiceCard: (cardId: string) => void;
  onInsertBurstCue: (tag: string) => void;
  onActAndRevoice: (useEditedScript: boolean) => void;
}

export const AudioVoiceRevoiceCard: React.FC<AudioVoiceRevoiceCardProps> = ({
  speakerName,
  voiceCards,
  activeVoiceCardId,
  savingVoiceCard,
  onChangeSavingVoiceCard,
  voiceCardDraftName,
  onChangeVoiceCardDraftName,
  revoiceBaseVoice,
  onChangeRevoiceBaseVoice,
  revoicePersona,
  onChangeRevoicePersona,
  revoiceLanguage,
  onChangeRevoiceLanguage,
  revoicePreserveActing,
  onChangeRevoicePreserveActing,
  revoiceBusy,
  revoiceScript,
  onChangeRevoiceScript,
  revoiceActingNotes,
  revoiceLabel,
  compareOriginalId,
  revoiceScriptRef,
  onApplyVoiceCard,
  onSaveVoiceCard,
  onDeleteVoiceCard,
  onInsertBurstCue,
  onActAndRevoice,
}) => (
  <section className={`rounded-2xl p-4 space-y-3.5 ${EMBOSSED_PANEL_CLASS}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles size={15} className="text-[#2BB673] shrink-0" />
        <div className="min-w-0">
          <h3 className="text-xs font-black uppercase tracking-wider text-[#17281E] dark:text-[#F4F8F4]">
            Act &amp; Re-Voice
          </h3>
          <p className="text-[11px] font-medium text-[#41644D] dark:text-[#9CB8A5]">
            Re-perform this line in a brand-new character voice while keeping your acting and cues.
          </p>
        </div>
      </div>

      {savingVoiceCard ? (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={voiceCardDraftName}
            onChange={(e) => onChangeVoiceCardDraftName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveVoiceCard();
            }}
            placeholder="Character name..."
            className="w-36 px-2.5 py-1 rounded-lg bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-[11px] font-bold text-[#17281E] dark:text-[#F4F8F4]"
          />
          <button
            type="button"
            onClick={onSaveVoiceCard}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => onChangeSavingVoiceCard(false)}
            className="p-1 text-[#41644D] dark:text-[#9CB8A5] hover:text-slate-900 dark:hover:text-white"
            aria-label="Cancel save voice card"
          >
            <X size={13} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            onChangeVoiceCardDraftName(speakerName.trim() || revoiceLabel.trim());
            onChangeSavingVoiceCard(true);
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
          title="Save this persona as a reusable character Voice Card"
        >
          <Save size={12} />
          <span>Save Voice Card</span>
        </button>
      )}
    </div>

    {/* Saved Character Voice Cards */}
    {voiceCards.length > 0 && (
      <div className="space-y-1">
        <FieldLabel text="Saved Character Voices" />
        <div className="flex flex-wrap gap-1.5">
          {voiceCards.map((card) => {
            const active = activeVoiceCardId === card.id;
            return (
              <div
                key={card.id}
                className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-xl text-[11px] font-extrabold border-2 transition ${
                  active
                    ? 'bg-[#2BB673]/25 border-[#2BB673] text-[#14532D] dark:text-[#86EFAC]'
                    : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43]/70 text-[#17281E] dark:text-[#F4F8F4]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyVoiceCard(card)}
                  className="cursor-pointer whitespace-nowrap"
                  title={card.personaStyle}
                >
                  {card.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteVoiceCard(card.id)}
                  aria-label={`Remove ${card.name} voice card`}
                  className="p-0.5 rounded opacity-60 hover:opacity-100"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    )}

    {/* Quick Archetype Picks */}
    <div className="space-y-1">
      <FieldLabel text="Character Archetypes" />
      <div className="flex flex-wrap gap-1.5">
        {STARTER_VOICE_ARCHETYPES.map((arch) => {
          const active = activeVoiceCardId === arch.id;
          return (
            <button
              key={arch.id}
              type="button"
              onClick={() => onApplyVoiceCard(arch)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border-2 cursor-pointer transition ${
                active
                  ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                  : 'bg-[#D1E2CE] dark:bg-[#0F1C14] border-[#365B43]/60 text-[#3C5C47] dark:text-[#A4BFA9] hover:border-[#F3C454]'
              }`}
              title={arch.personaStyle}
            >
              {arch.name}
            </button>
          );
        })}
      </div>
    </div>

    {/* Base Voice + Language + Persona Prompt */}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div className="space-y-1">
        <FieldLabel text="Voice Timber" />
        <select
          value={revoiceBaseVoice}
          onChange={(e) => onChangeRevoiceBaseVoice(e.target.value as TtsVoiceName)}
          className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
        >
          {TTS_VOICE_OPTIONS.map((v) => (
            <option key={v.id} value={v.id} className="bg-white dark:bg-[#15251B]">
              {v.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <FieldLabel text="Language / Accent" />
        <select
          value={revoiceLanguage}
          onChange={(e) => onChangeRevoiceLanguage(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
        >
          {TTS_LANGUAGE_OPTIONS.map((l) => (
            <option key={l.code} value={l.code} className="bg-white dark:bg-[#15251B]">
              {l.label}
            </option>
          ))}
        </select>
      </div>
    </div>

    <div className="space-y-1">
      <FieldLabel text="Character Personality & Tone" />
      <textarea
        rows={2}
        value={revoicePersona}
        onChange={(e) => onChangeRevoicePersona(e.target.value)}
        placeholder="Describe any voice you imagine (e.g. gravelly sleepy old badger, gentle warm chuckles, slow rambling pace)..."
        className="w-full px-3 py-2 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] focus:outline-none focus:border-[#2BB673] resize-none"
      />
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={revoicePreserveActing}
          onChange={(e) => onChangeRevoicePreserveActing(e.target.checked)}
          className="accent-[#2BB673]"
        />
        <span>Keep my emotion, pacing &amp; cues</span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        {compareOriginalId && (
          <button
            type="button"
            onClick={() => {
              AudioEngine.unlock();
              void AudioEngine.playClip(compareOriginalId, {
                channelKey: 'audio_studio_card',
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Compare against the original recorded take"
          >
            <Play size={12} fill="currentColor" />
            <span>Hear Original</span>
          </button>
        )}

        <button
          type="button"
          disabled={revoiceBusy}
          onClick={() => onActAndRevoice(false)}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
        >
          {revoiceBusy ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <Sparkles size={13} />
          )}
          <span>{revoiceBusy ? 'Re-Voicing...' : 'Re-Voice This Clip'}</span>
        </button>
      </div>
    </div>

    {/* Tweak Script & Acting Result Strip */}
    {(revoiceScript || revoiceActingNotes) && (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14]/85 border-2 border-[#365B43]/50 space-y-2">
        {revoiceActingNotes && (
          <div className="text-[11px] font-bold text-[#3C5C47] dark:text-[#A4BFA9]">
            Detected acting:{' '}
            <span className="text-[#17281E] dark:text-[#F4F8F4]">{revoiceActingNotes}</span>
          </div>
        )}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <FieldLabel text="Spoken Line & Vocal Cues" />
            <div className="flex flex-wrap gap-1">
              {TTS_VOCAL_BURST_CHIPS.slice(0, 5).map((chip) => (
                <button
                  key={chip.tag}
                  type="button"
                  onClick={() => onInsertBurstCue(chip.tag)}
                  title={chip.hint}
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/70 dark:bg-[#193022] border border-[#365B43]/40 text-[#17281E] dark:text-[#A4BFA9] hover:border-[#2BB673] cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            ref={revoiceScriptRef}
            rows={2}
            value={revoiceScript}
            onChange={(e) => onChangeRevoiceScript(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#15251B] border border-[#365B43]/60 text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] resize-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={revoiceBusy || !revoiceScript.trim()}
            onClick={() => onActAndRevoice(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            {revoiceBusy ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <RotateCcw size={12} />
            )}
            <span>Regenerate from Edited Line</span>
          </button>
        </div>
      </div>
    )}
  </section>
);

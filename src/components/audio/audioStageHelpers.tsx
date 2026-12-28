import React, { useMemo } from 'react';
import { AudioLines, Mic, Music, Wind } from 'lucide-react';
import type {
  AudioAmbienceCategory,
  AudioAssetKind,
  AudioBeatSignature,
  AudioCategory,
  AudioFadeCurve,
  AudioMusicCategory,
  AudioSfxCategory,
  AudioVoiceCategory,
} from '../../types/maker';

export const AUDIO_BUCKETS: {
  id: AudioAssetKind;
  label: string;
  color: string;
  defaultCategory: AudioCategory;
  defaultLoop: boolean;
  emptyHint: string;
}[] = [
  {
    id: 'voice',
    label: 'Voice',
    color: '#2BB673',
    defaultCategory: 'dialogue',
    defaultLoop: false,
    emptyHint: 'Record dialogue lines, narration, gasps, or animal sounds.',
  },
  {
    id: 'sfx',
    label: 'SFX',
    color: '#38BDF8',
    defaultCategory: 'foley',
    defaultLoop: false,
    emptyHint: 'Import, record, or synthesize footsteps, props, and story foley.',
  },
  {
    id: 'ambience',
    label: 'Ambience',
    color: '#2DD4BF',
    defaultCategory: 'forest',
    defaultLoop: true,
    emptyHint: 'Add looping forest beds, rain, creek water, wind, or hearth crackles.',
  },
  {
    id: 'music',
    label: 'Music',
    color: '#F3C454',
    defaultCategory: 'warm',
    defaultLoop: true,
    emptyHint: 'Import score cues and snap loops tightly to musical bars.',
  },
];

export const VOICE_CATEGORIES: { id: AudioVoiceCategory; label: string }[] = [
  { id: 'dialogue', label: 'Dialogue' },
  { id: 'narration', label: 'Narration' },
  { id: 'animal', label: 'Animal' },
  { id: 'reaction', label: 'Laugh / Gasp' },
  { id: 'custom', label: 'Custom' },
];

export const SFX_CATEGORIES: { id: AudioSfxCategory; label: string }[] = [
  { id: 'foley', label: 'Props & Foley' },
  { id: 'footsteps', label: 'Footsteps' },
  { id: 'nature', label: 'Nature' },
  { id: 'whimsy', label: 'Whimsy' },
  { id: 'impact', label: 'Impact' },
  { id: 'jump', label: 'Hop / Jump' },
  { id: 'hit', label: 'Hit / Bump' },
  { id: 'pickup', label: 'Chime / Pickup' },
  { id: 'magic', label: 'Sparkle' },
  { id: 'ui', label: 'UI' },
  { id: 'environment', label: 'Environment' },
  { id: 'custom', label: 'Custom' },
];

export const AMBIENCE_CATEGORIES: { id: AudioAmbienceCategory; label: string }[] = [
  { id: 'forest', label: 'Forest' },
  { id: 'water', label: 'Water / Creek' },
  { id: 'hearth', label: 'Hearth / Fire' },
  { id: 'weather', label: 'Rain / Wind' },
  { id: 'night', label: 'Night' },
  { id: 'room', label: 'Room Tone' },
  { id: 'custom', label: 'Custom' },
];

export const MUSIC_CATEGORIES: { id: AudioMusicCategory; label: string }[] = [
  { id: 'warm', label: 'Warm' },
  { id: 'playful', label: 'Playful' },
  { id: 'calm', label: 'Calm' },
  { id: 'wonder', label: 'Wonder' },
  { id: 'tense', label: 'Tense' },
  { id: 'ending', label: 'Ending' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'battle', label: 'Battle' },
  { id: 'victory', label: 'Victory' },
  { id: 'mystery', label: 'Mystery' },
  { id: 'custom', label: 'Custom' },
];

export function categoriesForKind(kind: AudioAssetKind): { id: AudioCategory; label: string }[] {
  if (kind === 'voice') return VOICE_CATEGORIES;
  if (kind === 'ambience') return AMBIENCE_CATEGORIES;
  if (kind === 'music') return MUSIC_CATEGORIES;
  return SFX_CATEGORIES;
}

export function colorForKind(kind: AudioAssetKind): string {
  return AUDIO_BUCKETS.find((b) => b.id === kind)?.color ?? '#38BDF8';
}

export function labelForKind(kind: AudioAssetKind): string {
  return AUDIO_BUCKETS.find((b) => b.id === kind)?.label ?? 'SFX';
}

export function renderBucketIcon(kind: AudioAssetKind, size = 14): React.ReactNode {
  if (kind === 'voice') return <Mic size={size} className="shrink-0" />;
  if (kind === 'ambience') return <Wind size={size} className="shrink-0" />;
  if (kind === 'music') return <Music size={size} className="shrink-0" />;
  return <AudioLines size={size} className="shrink-0" />;
}

export interface AudioEditorDraft {
  name: string;
  kind: AudioAssetKind;
  category: AudioCategory;
  speaker: string;
  loop: boolean;
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  fadeCurve: AudioFadeCurve;
  loopCrossfadeSec: number;
  volume: number;
  normalize: boolean;
  bpm: number;
  beatOffsetSec: number;
  beatsPerBar: AudioBeatSignature;
  showBeatGrid: boolean;
}

export const MiniWaveform: React.FC<{
  peaks?: number[];
  color: string;
  height?: number;
}> = ({ peaks, color, height = 26 }) => {
  const bars = useMemo(() => {
    const src =
      peaks && peaks.length > 0 ? peaks : [0.2, 0.5, 0.8, 0.4, 0.7, 0.3, 0.6, 0.25];
    const target = 28;
    const out: number[] = [];
    for (let i = 0; i < target; i++) {
      const idx = Math.min(src.length - 1, Math.floor((i * src.length) / target));
      out.push(Math.max(0.08, src[idx] ?? 0.2));
    }
    return out;
  }, [peaks]);

  return (
    <svg
      viewBox={`0 0 ${bars.length * 4} ${height}`}
      className="w-full shrink-0 overflow-hidden"
      style={{ height }}
      aria-hidden="true"
    >
      {bars.map((v, i) => {
        const barH = Math.max(2, v * (height - 2));
        const y = (height - barH) / 2;
        return (
          <rect
            key={i}
            x={i * 4 + 0.6}
            y={y}
            width={2.6}
            height={barH}
            rx={1}
            fill={color}
            opacity={0.85}
          />
        );
      })}
    </svg>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Copy,
  Loader2,
  Mic,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyAudioScoreToStore,
  buildAudioScoreSnapshot,
} from '../../ai/aiAppliers';
import {
  auditionSynthTakesWithAi,
  runSmartClipCleanupWithAi,
  type PreviewFoleyTake,
} from '../../ai/audioAi';
import {
  setContextualAiPanelOpen,
  useContextualAiPanelState,
  useRegisterStudioAiBridge,
} from '../../ai/studioBridge';
import { ContextualAiPanel } from '../ai/ContextualAiModal';
import type { MakerStore } from '../../store/useMakerStore';
import type {
  AudioAssetKind,
  AudioClipMeta,
} from '../../types/maker';
import { AudioEngine } from '../../utils/audio/audio';
import {
  audioBufferToWavArrayBuffer,
  detectBpmAndBeats,
  extractWaveformPeaks,
  findNearestZeroCrossing,
  generateBeatGrid,
  generateDownbeatGrid,
  quantizeLoopToMeasures,
  renderEditedAudioToWav,
} from '../../utils/audio/audioDsp';
import {
  AUDIO_CLIP_FOCUS_EVENT,
  analyzeUploadedAudio,
  deleteAudioRecord,
  formatAudioDuration,
  getAudioBlobRecord,
  saveAudioMetaOnly,
  saveAudioRecord,
  type AudioClipFocusDetail,
} from '../../utils/audio/audioVault';
import {
  loadSavedVoiceCards,
  removeVoiceCard,
  runActAndRevoice,
  STARTER_VOICE_ARCHETYPES,
  upsertVoiceCard,
  type VoiceCard,
} from '../../utils/audio/voiceCards';
import type { TtsVoiceName } from '../../three/animation/voiceDirector';
import { uid } from '../../utils/terrain';
import { useAudioLibrary } from '../../utils/audio/useAudioLibrary';
import {
  DrawnAudioIcon,
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import {
  AUDIO_BUCKETS,
  type AudioEditorDraft,
  categoriesForKind,
  colorForKind,
  labelForKind,
  renderBucketIcon,
} from '../audio/audioStageHelpers';
import { AudioLibrarySidebar } from '../audio/AudioLibrarySidebar';
import { AudioSynthGeneratorCard } from '../audio/AudioSynthGeneratorCard';
import { AudioWaveformAndDetails } from '../audio/AudioWaveformAndDetails';
import { AudioVoiceRevoiceCard } from '../audio/AudioVoiceRevoiceCard';
import { AudioMusicLoopCard } from '../audio/AudioMusicLoopCard';

export const AudioStage: React.FC<{ store: MakerStore }> = ({ store }) => {
  const aiPanelState = useContextualAiPanelState();
  const { clips, loading, restoreStarterLibrary } = useAudioLibrary();

  const [kindFilter, setKindFilter] = useState<AudioAssetKind>('sfx');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [pendingFocusClip, setPendingFocusClip] = useState<AudioClipMeta | null>(null);
  const [playingCardClipId, setPlayingCardClipId] = useState<string | null>(null);
  const pendingAutoplayClipIdRef = useRef<string | null>(null);

  // Loaded AudioBuffer for waveform & beat analysis
  const [decodedBuffer, setDecodedBuffer] = useState<AudioBuffer | null>(null);
  const [bufferLoading, setBufferLoading] = useState(false);
  const [draft, setDraft] = useState<AudioEditorDraft>({
    name: 'Untitled Clip',
    kind: 'sfx',
    category: 'foley',
    speaker: '',
    loop: false,
    trimStartSec: 0,
    trimEndSec: 1,
    fadeInSec: 0,
    fadeOutSec: 0,
    fadeCurve: 'smooth',
    loopCrossfadeSec: 0,
    volume: 1,
    normalize: false,
    bpm: 120,
    beatOffsetSec: 0,
    beatsPerBar: 4,
    showBeatGrid: false,
  });

  const [beatConfidence, setBeatConfidence] = useState<number | null>(null);
  const [quantizedBarsLabel, setQuantizedBarsLabel] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [scrollFrac, setScrollFrac] = useState<number>(0);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isAuditioning, setIsAuditioning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Mic Recording & File Upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const tapTimesRef = useRef<number[]>([]);

  // Foley Maker & Cleanup State
  const [showSynthDrawer, setShowSynthDrawer] = useState(false);
  const [synthPrompt, setSynthPrompt] = useState('');
  const [synthRetroMode, setSynthRetroMode] = useState(false);
  const [synthBusy, setSynthBusy] = useState(false);
  const [previewTakes, setPreviewTakes] = useState<PreviewFoleyTake[]>([]);
  const [previewTakesLabel, setPreviewTakesLabel] = useState('');
  const [selectedTakeIndex, setSelectedTakeIndex] = useState<number>(0);
  const [playingTakeIndex, setPlayingTakeIndex] = useState<number | null>(null);
  const takeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const takeCtxRef = useRef<AudioContext | null>(null);
  const [autoCleanOnImport, setAutoCleanOnImport] = useState(true);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupSummary, setCleanupSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Act & Re-Voice + Saved Character Voice Cards (Voice tab only)
  const [voiceCards, setVoiceCards] = useState<VoiceCard[]>(() => loadSavedVoiceCards());
  const [revoiceBaseVoice, setRevoiceBaseVoice] = useState<TtsVoiceName>('Charon');
  const [revoicePersona, setRevoicePersona] = useState<string>(
    STARTER_VOICE_ARCHETYPES[0].personaStyle
  );
  const [revoiceLanguage, setRevoiceLanguage] = useState<string>('en-US');
  const [revoicePreserveActing, setRevoicePreserveActing] = useState<boolean>(true);
  const [revoiceBusy, setRevoiceBusy] = useState<boolean>(false);
  const [revoiceScript, setRevoiceScript] = useState<string>('');
  const [revoiceActingNotes, setRevoiceActingNotes] = useState<string>('');
  const [revoiceSourceClipId, setRevoiceSourceClipId] = useState<string | null>(null);
  const [revoiceResultClipId, setRevoiceResultClipId] = useState<string | null>(null);
  const [revoiceLabel, setRevoiceLabel] = useState<string>('');
  const [savingVoiceCard, setSavingVoiceCard] = useState<boolean>(false);
  const [voiceCardDraftName, setVoiceCardDraftName] = useState<string>('');
  const [activeVoiceCardId, setActiveVoiceCardId] = useState<string | null>(null);
  const revoiceScriptRef = useRef<HTMLTextAreaElement | null>(null);

  useRegisterStudioAiBridge({
    id: 'audio-studio-stage',
    context: 'audio',
    title: 'Sound Studio',
    subtitle: 'Trim voice, foley, ambience & music or synthesize custom SFX patches',
    saveLabel: 'Apply Audio Changes',
    getSnapshot: () => buildAudioScoreSnapshot(store, clips),
    applyResult: (rawData, options) => applyAudioScoreToStore(store, rawData, options),
  });

  const bucketCounts = useMemo(() => {
    const counts: Record<AudioAssetKind, number> = {
      voice: 0,
      sfx: 0,
      ambience: 0,
      music: 0,
    };
    for (const c of clips) {
      counts[c.kind] = (counts[c.kind] ?? 0) + 1;
    }
    return counts;
  }, [clips]);

  const availableSpeakers = useMemo(() => {
    const set = new Set<string>();
    for (const c of clips) {
      if (c.kind === 'voice' && c.speaker?.trim()) {
        set.add(c.speaker.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clips]);

  const suggestedCharacterNames = useMemo(() => {
    const set = new Set<string>();
    for (const sp of availableSpeakers) set.add(sp);
    for (const item of store.currentProject?.storyScene?.items ?? []) {
      if (item.kind === 'character' && item.name.trim()) {
        set.add(item.name.trim());
      }
    }
    for (const asset of store.customAssets) {
      if (asset.category === 'character' && asset.name.trim()) {
        set.add(asset.name.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [availableSpeakers, store.currentProject?.storyScene?.items, store.customAssets]);

  // Filtered library list strictly for the active bucket
  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clips.filter((c) => {
      if (c.kind !== kindFilter) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (kindFilter === 'voice' && speakerFilter !== 'all') {
        if ((c.speaker?.trim() || '') !== speakerFilter) return false;
      }
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q) &&
        !(c.speaker ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [clips, kindFilter, categoryFilter, speakerFilter, searchQuery]);

  const selectedClip = useMemo(() => {
    if (selectedClipId) {
      const exact = clips.find((c) => c.id === selectedClipId);
      if (exact && exact.kind === kindFilter) return exact;
      if (pendingFocusClip && pendingFocusClip.id === selectedClipId) {
        return pendingFocusClip;
      }
    }
    return filteredClips[0] ?? null;
  }, [clips, filteredClips, kindFilter, pendingFocusClip, selectedClipId]);

  // Clear pendingFocusClip once IndexedDB reload includes it
  useEffect(() => {
    if (!pendingFocusClip) return;
    if (clips.some((c) => c.id === pendingFocusClip.id)) {
      setPendingFocusClip(null);
    }
  }, [clips, pendingFocusClip]);

  // Stop preview on unmount
  useEffect(() => {
    return () => {
      AudioEngine.stopChannel('audio_studio_editor', 0.03);
      AudioEngine.stopChannel('audio_studio_card', 0.03);
      try {
        takeSourceRef.current?.stop();
      } catch {
        // already stopped
      }
      takeSourceRef.current = null;
      if (takeCtxRef.current) {
        void takeCtxRef.current.close().catch(() => {});
        takeCtxRef.current = null;
      }
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  const focusClipInEditor = useCallback(
    (clip: AudioClipMeta, autoplay = true) => {
      setKindFilter(clip.kind);
      setCategoryFilter('all');
      setSpeakerFilter('all');
      setSearchQuery('');
      setPendingFocusClip(clip);
      setSelectedClipId(clip.id);
      if (autoplay) {
        pendingAutoplayClipIdRef.current = clip.id;
      }
      showNotice(
        autoplay
          ? `Loaded "${clip.name}" — ready to test`
          : `Opened "${clip.name}"`
      );
    },
    [showNotice]
  );

  // Listen for sounds created/selected by the AI panel so they immediately appear in the right-hand editor
  useEffect(() => {
    const onFocusClip = (ev: Event) => {
      const detail = (ev as CustomEvent<AudioClipFocusDetail>).detail;
      if (!detail?.clip?.id) return;
      focusClipInEditor(detail.clip, detail.autoplay);
    };
    window.addEventListener(AUDIO_CLIP_FOCUS_EVENT, onFocusClip);
    return () => window.removeEventListener(AUDIO_CLIP_FOCUS_EVENT, onFocusClip);
  }, [focusClipInEditor]);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  // Load buffer + draft when selected clip changes
  useEffect(() => {
    if (!selectedClip) {
      setDecodedBuffer(null);
      return;
    }
    let cancelled = false;
    setBufferLoading(true);
    setBeatConfidence(null);
    setQuantizedBarsLabel(null);
    setCleanupSummary(null);
    setZoom(1);
    setScrollFrac(0);
    AudioEngine.stopChannel('audio_studio_editor', 0.03);
    setIsAuditioning(false);

    const baseDur = Math.max(0.05, selectedClip.durationSec || 1);
    setDraft({
      name: selectedClip.name,
      kind: selectedClip.kind,
      category: selectedClip.category,
      speaker: selectedClip.speaker ?? '',
      loop: selectedClip.loop,
      trimStartSec: selectedClip.trimStartSec ?? 0,
      trimEndSec: selectedClip.trimEndSec ?? baseDur,
      fadeInSec: selectedClip.fadeInSec ?? 0,
      fadeOutSec: selectedClip.fadeOutSec ?? 0,
      fadeCurve: selectedClip.fadeCurve ?? 'smooth',
      loopCrossfadeSec: selectedClip.loopCrossfadeSec ?? 0,
      volume: selectedClip.volume ?? 1,
      normalize: false,
      bpm: selectedClip.bpm ?? 120,
      beatOffsetSec: selectedClip.beatOffsetSec ?? 0,
      beatsPerBar: selectedClip.beatsPerBar ?? 4,
      showBeatGrid: selectedClip.kind === 'music',
    });
    setPlayheadSec(selectedClip.trimStartSec ?? 0);

    void AudioEngine.getClipBuffer(selectedClip.id).then(({ buffer }) => {
      if (cancelled) return;
      setDecodedBuffer(buffer);
      setBufferLoading(false);
      if (buffer) {
        const safeStart = Math.min(selectedClip.trimStartSec ?? 0, Math.max(0, buffer.duration - 0.05));
        const safeEnd =
          (selectedClip.trimEndSec ?? 0) > 0.05 && (selectedClip.trimEndSec ?? 0) <= buffer.duration
            ? (selectedClip.trimEndSec as number)
            : buffer.duration;
        setDraft((prev) => ({
          ...prev,
          trimStartSec: Math.min(prev.trimStartSec, Math.max(0, buffer.duration - 0.05)),
          trimEndSec:
            prev.trimEndSec > 0.05 && prev.trimEndSec <= buffer.duration
              ? prev.trimEndSec
              : buffer.duration,
        }));
        if (pendingAutoplayClipIdRef.current === selectedClip.id) {
          pendingAutoplayClipIdRef.current = null;
          AudioEngine.unlock();
          setIsAuditioning(true);
          void AudioEngine.playClip(selectedClip.id, {
            channelKey: 'audio_studio_editor',
            loop: Boolean(selectedClip.loop),
            trimStartSec: safeStart,
            trimEndSec: safeEnd,
            fadeInSec: selectedClip.fadeInSec ?? 0,
            fadeOutSec: selectedClip.fadeOutSec ?? 0,
            fadeCurve: selectedClip.fadeCurve ?? 'smooth',
            volume: selectedClip.volume ?? 1,
            onProgress: (sec) => {
              if (!cancelled) setPlayheadSec(sec);
            },
            onEnded: () => {
              if (!cancelled) setIsAuditioning(false);
            },
          }).then((ok) => {
            if (!ok && !cancelled) setIsAuditioning(false);
          });
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedClip?.id]);

  const categoryChoices = useMemo(() => categoriesForKind(kindFilter), [kindFilter]);

  const bufferDuration = decodedBuffer?.duration ?? selectedClip?.durationSec ?? 1;
  const editedLengthSec = Math.max(0.02, draft.trimEndSec - draft.trimStartSec);

  // Compute beat & downbeat times for overlay (Music only)
  const beatGrid = useMemo(() => {
    if (draft.kind !== 'music' || !draft.showBeatGrid || !draft.bpm || draft.bpm < 30) {
      return { beats: [] as number[], downbeats: [] as number[] };
    }
    return {
      beats: generateBeatGrid(bufferDuration, draft.bpm, draft.beatOffsetSec),
      downbeats: generateDownbeatGrid(
        bufferDuration,
        draft.bpm,
        draft.beatOffsetSec,
        draft.beatsPerBar
      ),
    };
  }, [draft.kind, draft.showBeatGrid, draft.bpm, draft.beatOffsetSec, draft.beatsPerBar, bufferDuration]);

  // Playback controls
  const stopEditorAudition = () => {
    AudioEngine.stopChannel('audio_studio_editor', 0.04);
    setIsAuditioning(false);
  };

  const playEditorAudition = async (fromLoopSeamTest = false) => {
    if (!selectedClip) return;
    AudioEngine.unlock();
    const startAt = fromLoopSeamTest
      ? Math.max(draft.trimStartSec, draft.trimEndSec - Math.min(1.5, editedLengthSec * 0.6))
      : draft.trimStartSec;

    setIsAuditioning(true);
    if (fromLoopSeamTest && decodedBuffer) {
      const ok = await AudioEngine.playClip(selectedClip.id, {
        channelKey: 'audio_studio_editor',
        loop: true,
        trimStartSec: draft.trimStartSec,
        trimEndSec: draft.trimEndSec,
        fadeInSec: draft.fadeInSec,
        fadeOutSec: draft.fadeOutSec,
        fadeCurve: draft.fadeCurve,
        volume: draft.volume,
        onProgress: (sec) => setPlayheadSec(sec),
        onEnded: () => setIsAuditioning(false),
      });
      if (!ok) setIsAuditioning(false);
      return;
    }

    const ok = await AudioEngine.playClip(selectedClip.id, {
      channelKey: 'audio_studio_editor',
      loop: draft.loop,
      trimStartSec: startAt,
      trimEndSec: draft.trimEndSec,
      fadeInSec: draft.fadeInSec,
      fadeOutSec: draft.fadeOutSec,
      fadeCurve: draft.fadeCurve,
      volume: draft.volume,
      onProgress: (sec) => setPlayheadSec(sec),
      onEnded: () => setIsAuditioning(false),
    });
    if (!ok) setIsAuditioning(false);
  };

  const handleCardPreview = async (clip: AudioClipMeta, e: React.MouseEvent) => {
    e.stopPropagation();
    AudioEngine.unlock();
    if (playingCardClipId === clip.id) {
      AudioEngine.stopChannel('audio_studio_card', 0.04);
      setPlayingCardClipId(null);
      return;
    }
    setPlayingCardClipId(clip.id);
    const ok = await AudioEngine.playClip(clip.id, {
      channelKey: 'audio_studio_card',
      loop: false,
      onEnded: () => setPlayingCardClipId((cur) => (cur === clip.id ? null : cur)),
    });
    if (!ok) setPlayingCardClipId(null);
  };

  // Beat / BPM / Measure Detection & Quantizing (Music only)
  const handleDetectBeats = () => {
    if (!decodedBuffer) return;
    const res = detectBpmAndBeats(decodedBuffer, draft.beatsPerBar);
    setBeatConfidence(res.confidence);
    setDraft((prev) => ({
      ...prev,
      bpm: res.bpm,
      beatOffsetSec: res.barOffsetSec,
      showBeatGrid: true,
    }));
    showNotice(`Detected ${res.bpm} BPM (${Math.round(res.confidence * 100)}% match)`);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      let totalDiff = 0;
      for (let i = 1; i < recent.length; i++) {
        totalDiff += recent[i] - recent[i - 1];
      }
      const avgMs = totalDiff / (recent.length - 1);
      const bpm = Math.max(50, Math.min(220, Math.round(60000 / avgMs)));
      setDraft((prev) => ({ ...prev, bpm, showBeatGrid: true }));
    }
  };

  const handleQuantizeLoopToBars = () => {
    if (!decodedBuffer) return;
    const q = quantizeLoopToMeasures({
      trimStartSec: draft.trimStartSec,
      trimEndSec: draft.trimEndSec,
      bpm: draft.bpm,
      beatOffsetSec: draft.beatOffsetSec,
      beatsPerBar: draft.beatsPerBar,
      buffer: decodedBuffer,
      zeroCrossingSnap: true,
    });
    setDraft((prev) => ({
      ...prev,
      trimStartSec: q.trimStartSec,
      trimEndSec: q.trimEndSec,
      loop: true,
      loopCrossfadeSec: prev.loopCrossfadeSec > 0 ? prev.loopCrossfadeSec : 0.015,
    }));
    setQuantizedBarsLabel(`${q.barsCount} bar${q.barsCount === 1 ? '' : 's'} @ ${q.bpm} BPM`);
    showNotice(`Snapped loop to ${q.barsCount} bar${q.barsCount === 1 ? '' : 's'}`);
  };

  const handleZeroCrossingSnap = () => {
    if (!decodedBuffer) return;
    const s = findNearestZeroCrossing(decodedBuffer, draft.trimStartSec, 15);
    const e = findNearestZeroCrossing(decodedBuffer, draft.trimEndSec, 15);
    if (e - s >= 0.04) {
      setDraft((prev) => ({
        ...prev,
        trimStartSec: Number(s.toFixed(4)),
        trimEndSec: Number(e.toFixed(4)),
      }));
      showNotice('Aligned cut points to clean silence crossings');
    }
  };

  // Save New Clip (renders WAV) vs Save Changes
  const handleSaveNewEdit = async () => {
    if (!selectedClip || !decodedBuffer) return;
    const rendered = renderEditedAudioToWav(decodedBuffer, {
      trimStartSec: draft.trimStartSec,
      trimEndSec: draft.trimEndSec,
      fadeInSec: draft.fadeInSec,
      fadeOutSec: draft.fadeOutSec,
      fadeCurve: draft.fadeCurve,
      loopCrossfadeSec: draft.loopCrossfadeSec,
      volume: draft.volume,
      normalize: draft.normalize,
    });

    const newId = `audio_${uid()}`;
    const cleanName = draft.name.trim() || `${selectedClip.name} (Edit)`;
    const finalName =
      cleanName === selectedClip.name ? `${cleanName} (Edit)` : cleanName;
    const cleanedSpeaker =
      draft.kind === 'voice' ? draft.speaker.trim() || undefined : undefined;
    const keepBeatMeta = draft.kind === 'music';

    const newMeta: AudioClipMeta = {
      id: newId,
      name: finalName,
      kind: draft.kind,
      category: draft.category,
      speaker: cleanedSpeaker,
      source: 'edited',
      mimeType: 'audio/wav',
      byteSize: rendered.wavBuffer.byteLength,
      durationSec: rendered.durationSec,
      loop: draft.loop,
      trimStartSec: 0,
      trimEndSec: rendered.durationSec,
      fadeInSec: 0,
      fadeOutSec: 0,
      fadeCurve: draft.fadeCurve,
      loopCrossfadeSec: 0,
      volume: 1,
      bpm: keepBeatMeta ? draft.bpm : undefined,
      beatOffsetSec: keepBeatMeta ? 0 : undefined,
      beatsPerBar: keepBeatMeta ? draft.beatsPerBar : undefined,
      waveformPeaks: rendered.peaks,
      parentClipId: selectedClip.id,
      createdAt: new Date().toISOString(),
    };

    await saveAudioRecord(newMeta, rendered.wavBuffer);
    AudioEngine.clearAudioClipCache(newId);
    setKindFilter(newMeta.kind);
    setSelectedClipId(newId);
    showNotice(`Saved new clip "${finalName}" (${formatAudioDuration(rendered.durationSec)})`);
  };

  const handleSaveInPlace = async (): Promise<AudioClipMeta | null> => {
    if (!selectedClip) return null;
    const cleanedSpeaker =
      draft.kind === 'voice' ? draft.speaker.trim() || undefined : undefined;
    const keepBeatMeta = draft.kind === 'music';
    const hasDestructiveEdits =
      decodedBuffer &&
      (Math.abs(draft.trimStartSec) > 0.004 ||
        Math.abs(draft.trimEndSec - decodedBuffer.duration) > 0.004 ||
        draft.fadeInSec > 0.004 ||
        draft.fadeOutSec > 0.004 ||
        draft.loopCrossfadeSec > 0.004 ||
        Math.abs(draft.volume - 1) > 0.02 ||
        draft.normalize);

    if (selectedClip.source !== 'library' && decodedBuffer && hasDestructiveEdits) {
      const rendered = renderEditedAudioToWav(decodedBuffer, {
        trimStartSec: draft.trimStartSec,
        trimEndSec: draft.trimEndSec,
        fadeInSec: draft.fadeInSec,
        fadeOutSec: draft.fadeOutSec,
        fadeCurve: draft.fadeCurve,
        loopCrossfadeSec: draft.loopCrossfadeSec,
        volume: draft.volume,
        normalize: draft.normalize,
      });
      const updated: AudioClipMeta = {
        ...selectedClip,
        name: draft.name.trim() || selectedClip.name,
        kind: draft.kind,
        category: draft.category,
        speaker: cleanedSpeaker,
        loop: draft.loop,
        mimeType: 'audio/wav',
        byteSize: rendered.wavBuffer.byteLength,
        durationSec: rendered.durationSec,
        trimStartSec: 0,
        trimEndSec: rendered.durationSec,
        fadeInSec: 0,
        fadeOutSec: 0,
        fadeCurve: draft.fadeCurve,
        loopCrossfadeSec: 0,
        volume: 1,
        bpm: keepBeatMeta ? draft.bpm : undefined,
        beatOffsetSec: keepBeatMeta ? 0 : undefined,
        beatsPerBar: keepBeatMeta ? draft.beatsPerBar : undefined,
        waveformPeaks: rendered.peaks,
      };
      await saveAudioRecord(updated, rendered.wavBuffer);
      AudioEngine.clearAudioClipCache(selectedClip.id);
      const { buffer } = await AudioEngine.getClipBuffer(selectedClip.id);
      setDecodedBuffer(buffer);
      setKindFilter(updated.kind);
      showNotice(`Saved changes to "${updated.name}"`);
      return updated;
    }

    const updated: AudioClipMeta = {
      ...selectedClip,
      name: draft.name.trim() || selectedClip.name,
      kind: draft.kind,
      category: draft.category,
      speaker: cleanedSpeaker,
      loop: draft.loop,
      trimStartSec: draft.trimStartSec,
      trimEndSec: draft.trimEndSec,
      fadeInSec: draft.fadeInSec,
      fadeOutSec: draft.fadeOutSec,
      fadeCurve: draft.fadeCurve,
      loopCrossfadeSec: draft.loopCrossfadeSec,
      volume: draft.volume,
      bpm: keepBeatMeta ? draft.bpm : undefined,
      beatOffsetSec: keepBeatMeta ? draft.beatOffsetSec : undefined,
      beatsPerBar: keepBeatMeta ? draft.beatsPerBar : undefined,
    };
    await saveAudioMetaOnly(updated);
    AudioEngine.clearAudioClipCache(selectedClip.id);
    setKindFilter(updated.kind);
    showNotice(`Saved settings for "${updated.name}"`);
    return updated;
  };

  const handleSendToStory = async () => {
    if (!selectedClip) return;
    const saved = await handleSaveInPlace();
    if (!saved) return;
    store.setSelectedTab('story');
  };

  const handleResetDraft = () => {
    if (!selectedClip) return;
    const baseDur = Math.max(0.05, decodedBuffer?.duration ?? selectedClip.durationSec ?? 1);
    setDraft({
      name: selectedClip.name,
      kind: selectedClip.kind,
      category: selectedClip.category,
      speaker: selectedClip.speaker ?? '',
      loop: selectedClip.loop,
      trimStartSec: selectedClip.trimStartSec ?? 0,
      trimEndSec: Math.min(baseDur, selectedClip.trimEndSec ?? baseDur),
      fadeInSec: selectedClip.fadeInSec ?? 0,
      fadeOutSec: selectedClip.fadeOutSec ?? 0,
      fadeCurve: selectedClip.fadeCurve ?? 'smooth',
      loopCrossfadeSec: selectedClip.loopCrossfadeSec ?? 0,
      volume: selectedClip.volume ?? 1,
      normalize: false,
      bpm: selectedClip.bpm ?? 120,
      beatOffsetSec: selectedClip.beatOffsetSec ?? 0,
      beatsPerBar: selectedClip.beatsPerBar ?? 4,
      showBeatGrid: selectedClip.kind === 'music',
    });
    setCleanupSummary(null);
    setQuantizedBarsLabel(null);
    showNotice('Reset edits to saved clip');
  };

  const handleDeleteClip = async (clip: AudioClipMeta) => {
    AudioEngine.stopChannel('audio_studio_editor', 0.03);
    AudioEngine.stopChannel('audio_studio_card', 0.03);
    setIsAuditioning(false);
    await deleteAudioRecord(clip.id);
    AudioEngine.clearAudioClipCache(clip.id);
    setConfirmDeleteId(null);
    if (selectedClipId === clip.id) {
      setSelectedClipId(null);
    }
    showNotice(`Deleted "${clip.name}"`);
  };

  // Upload Audio File directly into active bucket
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const bucket = AUDIO_BUCKETS.find((b) => b.id === kindFilter) ?? AUDIO_BUCKETS[1];
    let firstNewId: string | null = null;

    for (const file of Array.from(files)) {
      try {
        const buffer = await file.arrayBuffer();
        const mimeType = file.type || 'audio/mpeg';
        const analysis = await analyzeUploadedAudio(buffer, mimeType);
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Audio';
        const beat =
          analysis.decoded && bucket.id === 'music' ? detectBpmAndBeats(analysis.decoded) : null;

        let storeBuf = buffer;
        let storeMime = mimeType;
        let peaks = analysis.peaks;
        if (analysis.decoded && storeMime.includes('wav')) {
          storeBuf = audioBufferToWavArrayBuffer(analysis.decoded);
          storeMime = 'audio/wav';
          peaks = extractWaveformPeaks(analysis.decoded, 96);
        }

        const id = `audio_${uid()}`;
        let meta: AudioClipMeta = {
          id,
          name: baseName,
          kind: bucket.id,
          category: bucket.defaultCategory,
          source: 'uploaded',
          mimeType: storeMime,
          byteSize: storeBuf.byteLength,
          durationSec: Math.max(0.1, analysis.durationSec),
          loop: bucket.defaultLoop,
          trimStartSec: 0,
          trimEndSec: Math.max(0.1, analysis.durationSec),
          fadeInSec: 0,
          fadeOutSec: 0,
          fadeCurve: 'smooth',
          loopCrossfadeSec: bucket.id === 'ambience' ? 0.04 : 0,
          volume: 1,
          bpm: beat?.bpm,
          beatOffsetSec: beat?.beatOffsetSec,
          beatsPerBar: bucket.id === 'music' ? 4 : undefined,
          waveformPeaks: peaks,
          createdAt: new Date().toISOString(),
        };

        if (autoCleanOnImport && analysis.decoded) {
          const proposal = await runSmartClipCleanupWithAi(meta, analysis.decoded);
          const allowedCats = categoriesForKind(bucket.id);
          const safeCategory = allowedCats.some((c) => c.id === proposal.category)
            ? proposal.category
            : bucket.defaultCategory;
          meta = {
            ...meta,
            name: proposal.name,
            kind: bucket.id,
            category: safeCategory,
            loop: bucket.id === 'voice' ? false : bucket.defaultLoop ? true : proposal.loop,
            trimStartSec: proposal.trimStartSec,
            trimEndSec: proposal.trimEndSec,
            fadeInSec: proposal.fadeInSec,
            fadeOutSec: proposal.fadeOutSec,
            fadeCurve: proposal.fadeCurve,
            loopCrossfadeSec:
              bucket.id === 'ambience' || bucket.id === 'music' ? proposal.loopCrossfadeSec : 0,
            bpm: bucket.id === 'music' ? (proposal.bpm ?? meta.bpm) : undefined,
            beatOffsetSec:
              bucket.id === 'music' ? (proposal.beatOffsetSec ?? meta.beatOffsetSec) : undefined,
            beatsPerBar:
              bucket.id === 'music' ? (proposal.beatsPerBar ?? meta.beatsPerBar ?? 4) : undefined,
          };
        }

        await saveAudioRecord(meta, storeBuf);
        if (!firstNewId) firstNewId = id;
      } catch {
        showNotice(`Could not decode "${file.name}"`);
      }
    }

    if (firstNewId) {
      setSelectedClipId(firstNewId);
      showNotice(
        autoCleanOnImport
          ? `Imported & trimmed silence into ${bucket.label}`
          : `Imported audio into ${bucket.label}`
      );
    }
  };

  // Live Mic Recorder saves straight into active bucket
  const toggleMicRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    const bucket = AUDIO_BUCKETS.find((b) => b.id === kindFilter) ?? AUDIO_BUCKETS[0];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const buf = await blob.arrayBuffer();
        const analysis = await analyzeUploadedAudio(buf, blob.type);
        const id = `audio_${uid()}`;
        let meta: AudioClipMeta = {
          id,
          name: `${bucket.label} ${new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}`,
          kind: bucket.id,
          category: bucket.defaultCategory,
          speaker: bucket.id === 'voice' && speakerFilter !== 'all' ? speakerFilter : undefined,
          source: 'recorded',
          mimeType: blob.type || 'audio/webm',
          byteSize: buf.byteLength,
          durationSec: Math.max(0.1, analysis.durationSec),
          loop: bucket.defaultLoop,
          trimStartSec: 0,
          trimEndSec: Math.max(0.1, analysis.durationSec),
          fadeInSec: 0,
          fadeOutSec: 0,
          fadeCurve: 'smooth',
          loopCrossfadeSec: bucket.id === 'ambience' ? 0.04 : 0,
          volume: 1,
          waveformPeaks: analysis.peaks,
          createdAt: new Date().toISOString(),
        };
        if (autoCleanOnImport && analysis.decoded) {
          const proposal = await runSmartClipCleanupWithAi(meta, analysis.decoded);
          const allowedCats = categoriesForKind(bucket.id);
          const safeCategory = allowedCats.some((c) => c.id === proposal.category)
            ? proposal.category
            : bucket.defaultCategory;
          meta = {
            ...meta,
            kind: bucket.id,
            category: safeCategory,
            loop: bucket.id === 'voice' ? false : bucket.defaultLoop ? true : proposal.loop,
            trimStartSec: proposal.trimStartSec,
            trimEndSec: proposal.trimEndSec,
            fadeInSec: proposal.fadeInSec,
            fadeOutSec: proposal.fadeOutSec,
            loopCrossfadeSec:
              bucket.id === 'ambience' || bucket.id === 'music' ? proposal.loopCrossfadeSec : 0,
            bpm: bucket.id === 'music' ? proposal.bpm : undefined,
            beatOffsetSec: bucket.id === 'music' ? proposal.beatOffsetSec : undefined,
            beatsPerBar: bucket.id === 'music' ? proposal.beatsPerBar : undefined,
          };
        }
        await saveAudioRecord(meta, buf);
        setSelectedClipId(id);
        showNotice(
          autoCleanOnImport
            ? `Saved & trimmed ${bucket.label.toLowerCase()} recording`
            : `Saved ${bucket.label.toLowerCase()} recording`
        );
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      showNotice('Microphone permission unavailable');
    }
  };

  const stopTakePreview = useCallback(() => {
    try {
      takeSourceRef.current?.stop();
    } catch {
      // ignore if ended
    }
    takeSourceRef.current = null;
    setPlayingTakeIndex(null);
  }, []);

  const playTakePreview = useCallback(
    (take: PreviewFoleyTake, index: number) => {
      if (playingTakeIndex === index) {
        stopTakePreview();
        return;
      }
      stopTakePreview();
      AudioEngine.stopChannel('audio_studio_editor', 0.03);
      AudioEngine.stopChannel('audio_studio_card', 0.03);
      setIsAuditioning(false);
      setSelectedTakeIndex(index);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!takeCtxRef.current || takeCtxRef.current.state === 'closed') {
        takeCtxRef.current = new AudioCtx();
      }
      const ctx = takeCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const src = ctx.createBufferSource();
      src.buffer = take.buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        if (takeSourceRef.current === src) {
          takeSourceRef.current = null;
          setPlayingTakeIndex(null);
        }
      };
      takeSourceRef.current = src;
      setPlayingTakeIndex(index);
      src.start(0);
    },
    [playingTakeIndex, stopTakePreview]
  );

  // Foley Maker: generates 3 in-memory preview takes side by side without cluttering the library
  const handleGenerateSynthSfx = async (promptOverride?: string, retroOverride?: boolean) => {
    const activePrompt = (promptOverride ?? synthPrompt).trim();
    const activeRetro = retroOverride ?? synthRetroMode;
    if (!activePrompt || synthBusy) return;
    stopTakePreview();
    setSynthBusy(true);
    setAiError(null);
    try {
      const res = await auditionSynthTakesWithAi({
        prompt: activePrompt,
        retroMode: activeRetro,
        count: 3,
      });
      setPreviewTakes(res.takes);
      setPreviewTakesLabel(res.baseName);
      setSelectedTakeIndex(0);
      if (res.takes[0]) {
        showNotice(`Ready — compare Take 1, 2 & 3 for "${res.baseName}"`);
        playTakePreview(res.takes[0], 0);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Foley generation failed.');
    } finally {
      setSynthBusy(false);
    }
  };

  const handleSaveSelectedTake = async () => {
    const take = previewTakes[selectedTakeIndex];
    if (!take) return;
    stopTakePreview();
    const cleanName = previewTakesLabel.trim() || take.meta.name.replace(/ v\d+$/, '');
    const savedMeta: AudioClipMeta = {
      ...take.meta,
      name: cleanName,
    };
    await saveAudioRecord(savedMeta, take.wavBuffer);
    AudioEngine.clearAudioClipCache(savedMeta.id);
    setPreviewTakes([]);
    setPreviewTakesLabel('');
    focusClipInEditor(savedMeta, false);
    showNotice(`Saved "${savedMeta.name}" to your ${labelForKind(savedMeta.kind)} library`);
  };

  // Smart silence cleanup (keeps the clip inside its current section)
  const handleSmartCleanupSelected = async () => {
    if (!selectedClip || !decodedBuffer || cleanupBusy) return;
    setCleanupBusy(true);
    setAiError(null);
    try {
      const proposal = await runSmartClipCleanupWithAi(selectedClip, decodedBuffer);
      const allowedCats = categoriesForKind(selectedClip.kind);
      const safeCategory = allowedCats.some((c) => c.id === proposal.category)
        ? proposal.category
        : selectedClip.category;

      setDraft((prev) => ({
        ...prev,
        name: proposal.name,
        kind: prev.kind,
        category: safeCategory,
        loop: prev.kind === 'voice' ? false : proposal.loop,
        trimStartSec: proposal.trimStartSec,
        trimEndSec: proposal.trimEndSec,
        fadeInSec: proposal.fadeInSec,
        fadeOutSec: proposal.fadeOutSec,
        fadeCurve: proposal.fadeCurve,
        loopCrossfadeSec:
          prev.kind === 'ambience' || prev.kind === 'music' ? proposal.loopCrossfadeSec : 0,
        normalize: proposal.normalize,
        bpm: prev.kind === 'music' ? (proposal.bpm ?? prev.bpm) : prev.bpm,
        beatOffsetSec:
          prev.kind === 'music'
            ? (proposal.beatOffsetSec ?? prev.beatOffsetSec)
            : prev.beatOffsetSec,
        beatsPerBar:
          prev.kind === 'music'
            ? (proposal.beatsPerBar ?? prev.beatsPerBar)
            : prev.beatsPerBar,
        showBeatGrid: prev.kind === 'music',
      }));
      setCleanupSummary(
        `${proposal.reason}${proposal.normalize ? ' · Balance volume enabled' : ''}`
      );
      showNotice(`Trimmed silence for "${proposal.name}"`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Cleanup failed.');
    } finally {
      setCleanupBusy(false);
    }
  };

  // Auto-load matching saved Voice Card when the selected speaker name matches
  useEffect(() => {
    const sp = draft.speaker.trim().toLowerCase();
    if (!sp || draft.kind !== 'voice') return;
    const match = voiceCards.find((c) => c.name.trim().toLowerCase() === sp);
    if (match && match.id !== activeVoiceCardId) {
      setActiveVoiceCardId(match.id);
      setRevoiceBaseVoice(match.baseVoice);
      setRevoicePersona(match.personaStyle);
      setRevoiceLanguage(match.language || 'en-US');
      setRevoicePreserveActing(match.preserveActing !== false);
      setRevoiceLabel(match.name);
    }
  }, [draft.speaker, draft.kind, voiceCards, activeVoiceCardId]);

  const applyVoiceCard = (card: VoiceCard) => {
    setActiveVoiceCardId(card.id);
    setRevoiceBaseVoice(card.baseVoice);
    setRevoicePersona(card.personaStyle);
    setRevoiceLanguage(card.language || 'en-US');
    setRevoicePreserveActing(card.preserveActing !== false);
    setRevoiceLabel(card.name);
    showNotice(`Loaded voice "${card.name}"`);
  };

  const handleSaveVoiceCard = () => {
    const name = (voiceCardDraftName.trim() || draft.speaker.trim() || revoiceLabel.trim());
    if (!name) {
      setSavingVoiceCard(true);
      return;
    }
    const nextCard: VoiceCard = {
      id: `vcard_${uid()}`,
      name,
      baseVoice: revoiceBaseVoice,
      personaStyle: revoicePersona.trim() || 'Expressive animated character voice.',
      language: revoiceLanguage,
      preserveActing: revoicePreserveActing,
    };
    const nextList = upsertVoiceCard(voiceCards, nextCard);
    setVoiceCards(nextList);
    setActiveVoiceCardId(nextCard.id);
    setRevoiceLabel(name);
    setVoiceCardDraftName('');
    setSavingVoiceCard(false);
    showNotice(`Saved Voice Card for "${name}"`);
  };

  const handleDeleteVoiceCard = (cardId: string) => {
    const nextList = removeVoiceCard(voiceCards, cardId);
    setVoiceCards(nextList);
    if (activeVoiceCardId === cardId) setActiveVoiceCardId(null);
    showNotice('Removed Voice Card');
  };

  const handleInsertBurstCue = (tag: string) => {
    const el = revoiceScriptRef.current;
    if (!el) {
      setRevoiceScript((prev) => `${prev}${prev ? ' ' : ''}${tag}`);
      return;
    }
    const start = el.selectionStart ?? revoiceScript.length;
    const end = el.selectionEnd ?? revoiceScript.length;
    const next = `${revoiceScript.slice(0, start)} ${tag} ${revoiceScript.slice(end)}`
      .replace(/\s+/g, ' ')
      .trimStart();
    setRevoiceScript(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(next.length, start + tag.length + 2);
      el.setSelectionRange(pos, pos);
    });
  };

  const handleActAndRevoice = async (useEditedScript = false) => {
    if (!selectedClip || revoiceBusy) return;
    setRevoiceBusy(true);
    setAiError(null);

    try {
      const sourceId =
        useEditedScript && revoiceSourceClipId ? revoiceSourceClipId : selectedClip.id;
      let audioBuffer: ArrayBuffer | undefined;
      let mimeType = 'audio/wav';

      if (!useEditedScript || revoicePreserveActing) {
        if (sourceId === selectedClip.id && decodedBuffer) {
          const rendered = renderEditedAudioToWav(decodedBuffer, {
            trimStartSec: draft.trimStartSec,
            trimEndSec: draft.trimEndSec,
            fadeInSec: draft.fadeInSec,
            fadeOutSec: draft.fadeOutSec,
            fadeCurve: draft.fadeCurve,
            loopCrossfadeSec: 0,
            volume: draft.volume,
            normalize: draft.normalize,
          });
          audioBuffer = rendered.wavBuffer;
          mimeType = 'audio/wav';
        } else {
          const stored = await getAudioBlobRecord(sourceId);
          if (stored) {
            audioBuffer = stored.buffer;
            mimeType = stored.mimeType || 'audio/wav';
          }
        }
      }

      const result = await runActAndRevoice({
        audioBuffer,
        mimeType,
        voice: revoiceBaseVoice,
        personaStyle: revoicePersona.trim(),
        language: revoiceLanguage,
        preserveActing: revoicePreserveActing,
        scriptOverride: useEditedScript ? revoiceScript.trim() : undefined,
      });

      const analysis = await analyzeUploadedAudio(result.wavBuffer, result.mimeType);
      const newId = `audio_${uid()}`;
      const baseName = (
        clips.find((c) => c.id === sourceId)?.name ||
        draft.name ||
        selectedClip.name
      ).replace(/\s*\([^)]*\)\s*$/, '');
      const tagLabel = revoiceLabel.trim() || revoiceBaseVoice;
      const newName = `${baseName} (${tagLabel})`;

      const newMeta: AudioClipMeta = {
        id: newId,
        name: newName,
        kind: 'voice',
        category: draft.category,
        speaker: draft.speaker.trim() || (revoiceLabel.trim() || undefined),
        source: 'edited',
        mimeType: result.mimeType,
        byteSize: result.wavBuffer.byteLength,
        durationSec: Math.max(0.1, analysis.durationSec),
        loop: false,
        trimStartSec: 0,
        trimEndSec: Math.max(0.1, analysis.durationSec),
        fadeInSec: 0,
        fadeOutSec: 0,
        fadeCurve: 'smooth',
        loopCrossfadeSec: 0,
        volume: 1,
        waveformPeaks: analysis.peaks,
        parentClipId: sourceId,
        createdAt: new Date().toISOString(),
      };

      await saveAudioRecord(newMeta, result.wavBuffer);
      AudioEngine.clearAudioClipCache(newId);

      setRevoiceScript(result.transcript);
      setRevoiceActingNotes(result.actingNotes);
      setRevoiceSourceClipId(sourceId);
      setRevoiceResultClipId(newId);
      setKindFilter('voice');
      setSelectedClipId(newId);

      showNotice(`Created "${newName}" (${formatAudioDuration(newMeta.durationSec)})`);
      AudioEngine.unlock();
      void AudioEngine.playClip(newId, { channelKey: 'audio_studio_editor' });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Act & Re-Voice failed.');
    } finally {
      setRevoiceBusy(false);
    }
  };

  const activeBucketMeta =
    AUDIO_BUCKETS.find((b) => b.id === kindFilter) ?? AUDIO_BUCKETS[1];
  const draftColor = colorForKind(draft.kind);
  const showLoopControls =
    draft.kind === 'ambience' || draft.kind === 'music' || draft.loop;
  const showBeatTools = draft.kind === 'music';
  const showRevoiceStudio = draft.kind === 'voice';
  const compareOriginalId =
    revoiceResultClipId === selectedClip?.id && revoiceSourceClipId
      ? revoiceSourceClipId
      : selectedClip?.parentClipId &&
          clips.some((c) => c.id === selectedClip.parentClipId)
        ? selectedClip.parentClipId
        : null;

  const selectedCategoryLabel = selectedClip
    ? categoriesForKind(selectedClip.kind).find((c) => c.id === selectedClip.category)?.label ??
      selectedClip.category
    : '';

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden">
      {/* Hidden file input scoped to active bucket */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFileUpload(e.target.files);
          e.target.value = '';
        }}
      />
      <datalist id="sound-studio-speakers">
        {suggestedCharacterNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Studio Sub-Header */}
      <div
        className={`shrink-0 mx-2.5 mt-2.5 sm:mx-3 flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl ${EMBOSSED_PANEL_CLASS}`}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 pr-2.5 border-r border-[#365B43]/40">
            <DrawnAudioIcon size={18} className="shrink-0" />
            <span className="text-sm font-black tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
              Sound Studio
            </span>
          </div>

          {statusMessage ? (
            <span className="text-xs font-bold text-[#16A34A] dark:text-[#4ADE80] truncate">
              {statusMessage}
            </span>
          ) : (
            <span className="text-xs font-semibold text-[#41644D] dark:text-[#9CB8A5] truncate hidden sm:inline">
              {activeBucketMeta.emptyHint}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Upload size={13} className="text-[#B87D14] dark:text-[#F3C454]" />
            <span>Import {activeBucketMeta.label}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleMicRecording()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
              recording
                ? 'border-[3px] border-[#991B1B] bg-[#F2545B] text-white animate-pulse'
                : `${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`
            }`}
          >
            {recording ? (
              <Square size={12} fill="currentColor" />
            ) : (
              <Mic size={13} className="text-[#F2545B]" />
            )}
            <span>{recording ? 'Stop Recording' : `Record ${activeBucketMeta.label}`}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSynthDrawer((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs whitespace-nowrap normal-case ${EMBOSSED_TAB_BASE} ${
              showSynthDrawer ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
            }`}
          >
            <Sparkles size={13} />
            <span>Foley Maker</span>
          </button>

          <label
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold text-[#41644D] dark:text-[#9CB8A5] cursor-pointer whitespace-nowrap select-none"
            title="Automatically trim leading and trailing silence when importing or recording"
          >
            <input
              type="checkbox"
              checked={autoCleanOnImport}
              onChange={(e) => setAutoCleanOnImport(e.target.checked)}
              className="accent-[#F3C454]"
            />
            <span>Auto-trim</span>
          </label>

          <button
            type="button"
            onClick={() => {
              void restoreStarterLibrary().then(() => showNotice('Starter sounds restored'));
            }}
            title="Restore built-in starter sound effects and music loops"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
          >
            <RotateCcw size={12} />
            <span className="hidden xl:inline">Starters</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden maker-scroll">
        {/* LEFT SIDEBAR: AI Panel OR 4 Separated Buckets */}
        {aiPanelState.isOpen ? (
          <aside
            className={`w-full lg:w-[350px] shrink-0 lg:my-3 lg:ml-3 lg:h-[calc(100%-1.5rem)] lg:min-h-0 rounded-2xl flex flex-col overflow-hidden ${EMBOSSED_PANEL_CLASS}`}
          >
            <ContextualAiPanel
              store={store}
              initialContext={aiPanelState.preferredContext ?? 'audio'}
              embedded
              onClose={() => setContextualAiPanelOpen(false)}
            />
          </aside>
        ) : (
          <AudioLibrarySidebar
            kindFilter={kindFilter}
            onChangeKindFilter={(kind) => {
              setKindFilter(kind);
              setCategoryFilter('all');
              setSpeakerFilter('all');
            }}
            bucketCounts={bucketCounts}
            searchQuery={searchQuery}
            onChangeSearchQuery={setSearchQuery}
            categoryFilter={categoryFilter}
            onChangeCategoryFilter={setCategoryFilter}
            categoryChoices={categoryChoices}
            speakerFilter={speakerFilter}
            onChangeSpeakerFilter={setSpeakerFilter}
            availableSpeakers={availableSpeakers}
            loading={loading}
            totalClipsCount={clips.length}
            filteredClips={filteredClips}
            selectedClipId={selectedClip?.id ?? null}
            playingCardClipId={playingCardClipId}
            onSelectClip={(id) => {
              setSelectedClipId(id);
              setConfirmDeleteId(null);
            }}
            onCardPreview={(clip, e) => void handleCardPreview(clip, e)}
            onRecord={() => void toggleMicRecording()}
            onOpenImport={() => fileInputRef.current?.click()}
          />
        )}

        {/* RIGHT WORKSPACE: Contextual Editor */}
        <main className="flex-1 min-w-0 lg:h-full lg:min-h-0 overflow-y-auto maker-scroll p-3 sm:p-4 space-y-3.5">
          {aiError && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F2545B]/15 border-2 border-[#F2545B]/50 text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
              <span>{aiError}</span>
              <button
                type="button"
                onClick={() => setAiError(null)}
                aria-label="Dismiss error"
                className="p-0.5 hover:opacity-75"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Collapsible Synth SFX Generator */}
          {showSynthDrawer && (
            <AudioSynthGeneratorCard
              synthPrompt={synthPrompt}
              onChangePrompt={setSynthPrompt}
              synthRetroMode={synthRetroMode}
              onChangeRetroMode={setSynthRetroMode}
              synthBusy={synthBusy}
              previewTakes={previewTakes}
              previewTakesLabel={previewTakesLabel}
              selectedTakeIndex={selectedTakeIndex}
              playingTakeIndex={playingTakeIndex}
              onGenerate={(p, r) => void handleGenerateSynthSfx(p, r)}
              onPlayTake={playTakePreview}
              onSaveSelectedTake={() => void handleSaveSelectedTake()}
              onDiscardTakes={() => {
                stopTakePreview();
                setPreviewTakes([]);
                setPreviewTakesLabel('');
              }}
              onClose={() => {
                stopTakePreview();
                setShowSynthDrawer(false);
              }}
            />
          )}

          {!selectedClip ? (
            <div
              className={`rounded-2xl p-10 text-center space-y-4 ${EMBOSSED_PANEL_CLASS}`}
            >
              <div
                className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center border-2 border-[#2F503B]"
                style={{
                  backgroundColor: `${activeBucketMeta.color}30`,
                  color: activeBucketMeta.color,
                }}
              >
                {renderBucketIcon(activeBucketMeta.id, 24)}
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {activeBucketMeta.label} Library
                </h2>
                <p className="text-xs font-medium text-[#41644D] dark:text-[#9CB8A5] leading-relaxed">
                  {activeBucketMeta.emptyHint}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleMicRecording()}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                >
                  <Mic size={14} />
                  <span>Record {activeBucketMeta.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Upload size={14} />
                  <span>Import Audio</span>
                </button>
                {activeBucketMeta.id === 'sfx' && (
                  <button
                    type="button"
                    onClick={() => setShowSynthDrawer(true)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                  >
                    <Sparkles size={14} />
                    <span>Foley Maker</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Selected Clip Summary + Send to Story */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 ${EMBOSSED_PANEL_CLASS}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl border-2 border-[#2F503B] flex items-center justify-center shrink-0 text-[#171C18]"
                    style={{ backgroundColor: draftColor }}
                  >
                    {renderBucketIcon(draft.kind, 18)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black truncate text-[#17281E] dark:text-[#F4F8F4]">
                      {draft.name || selectedClip.name}
                    </div>
                    <div className="text-xs font-semibold text-[#3C5C47] dark:text-[#A4BFA9] tabular-nums truncate">
                      {labelForKind(selectedClip.kind)} · {selectedCategoryLabel}
                      {selectedClip.kind === 'voice' && draft.speaker.trim()
                        ? ` · ${draft.speaker.trim()}`
                        : ''}
                      {' · '}
                      <span className="text-[#17281E] dark:text-[#F4F8F4] font-bold">
                        {formatAudioDuration(editedLengthSec)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!decodedBuffer || cleanupBusy}
                    onClick={() => void handleSmartCleanupSelected()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs whitespace-nowrap disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                    title="Trim head and tail silence and add gentle fades automatically"
                  >
                    {cleanupBusy ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Wand2 size={13} />
                    )}
                    <span>{cleanupBusy ? 'Cleaning...' : 'Clean Silence'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendToStory()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                    title="Save edits and open Story mode to place this audio clip"
                  >
                    <Clapperboard size={13} />
                    <span>Send to Story</span>
                  </button>
                </div>
              </div>

              {cleanupSummary && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#2BB673]/15 border-2 border-[#2BB673]/45 text-xs font-bold text-[#14532D] dark:text-[#86EFAC]">
                  <span>{cleanupSummary}</span>
                  <button
                    type="button"
                    onClick={() => setCleanupSummary(null)}
                    aria-label="Dismiss cleanup notice"
                    className="p-0.5 hover:opacity-75"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              <AudioWaveformAndDetails
                theme={store.theme}
                selectedClip={selectedClip}
                decodedBuffer={decodedBuffer}
                bufferLoading={bufferLoading}
                bufferDuration={bufferDuration}
                editedLengthSec={editedLengthSec}
                draft={draft}
                setDraft={setDraft}
                beatGrid={beatGrid}
                zoom={zoom}
                onChangeZoom={setZoom}
                scrollFrac={scrollFrac}
                onChangeScrollFrac={setScrollFrac}
                playheadSec={playheadSec}
                onChangePlayheadSec={setPlayheadSec}
                isAuditioning={isAuditioning}
                showLoopControls={showLoopControls}
                onPlayAudition={(seam) => void playEditorAudition(seam)}
                onStopAudition={stopEditorAudition}
                onZeroCrossingSnap={handleZeroCrossingSnap}
                onResetDraft={handleResetDraft}
              />

              {showRevoiceStudio && (
                <AudioVoiceRevoiceCard
                  speakerName={draft.speaker}
                  voiceCards={voiceCards}
                  activeVoiceCardId={activeVoiceCardId}
                  savingVoiceCard={savingVoiceCard}
                  onChangeSavingVoiceCard={setSavingVoiceCard}
                  voiceCardDraftName={voiceCardDraftName}
                  onChangeVoiceCardDraftName={setVoiceCardDraftName}
                  revoiceBaseVoice={revoiceBaseVoice}
                  onChangeRevoiceBaseVoice={setRevoiceBaseVoice}
                  revoicePersona={revoicePersona}
                  onChangeRevoicePersona={(p) => {
                    setRevoicePersona(p);
                    setActiveVoiceCardId(null);
                  }}
                  revoiceLanguage={revoiceLanguage}
                  onChangeRevoiceLanguage={setRevoiceLanguage}
                  revoicePreserveActing={revoicePreserveActing}
                  onChangeRevoicePreserveActing={setRevoicePreserveActing}
                  revoiceBusy={revoiceBusy}
                  revoiceScript={revoiceScript}
                  onChangeRevoiceScript={setRevoiceScript}
                  revoiceActingNotes={revoiceActingNotes}
                  revoiceLabel={revoiceLabel}
                  compareOriginalId={compareOriginalId}
                  revoiceScriptRef={revoiceScriptRef}
                  onApplyVoiceCard={applyVoiceCard}
                  onSaveVoiceCard={handleSaveVoiceCard}
                  onDeleteVoiceCard={handleDeleteVoiceCard}
                  onInsertBurstCue={handleInsertBurstCue}
                  onActAndRevoice={(useEdited) => void handleActAndRevoice(useEdited)}
                />
              )}

              {showBeatTools && (
                <AudioMusicLoopCard
                  draft={draft}
                  setDraft={setDraft}
                  bufferDuration={bufferDuration}
                  hasDecodedBuffer={Boolean(decodedBuffer)}
                  beatConfidence={beatConfidence}
                  quantizedBarsLabel={quantizedBarsLabel}
                  onDetectBeats={handleDetectBeats}
                  onTapTempo={handleTapTempo}
                  onQuantizeLoopToBars={handleQuantizeLoopToBars}
                />
              )}

              {/* Save Footer */}
              <section
                className={`rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 ${EMBOSSED_PANEL_CLASS}`}
              >
                <div>
                  {confirmDeleteId === selectedClip.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                        Delete this clip?
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteClip(selectedClip)}
                        className="px-2.5 py-1 rounded-lg text-xs font-black bg-[#F2545B] text-white"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedClip.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#B91C1C] dark:text-[#FCA5A5] ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!decodedBuffer}
                    onClick={() => void handleSaveNewEdit()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  >
                    <Copy size={13} />
                    <span>Save as New Clip</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSaveInPlace()}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                  >
                    <Save size={13} />
                    <span>
                      {selectedClip.source === 'library' ? 'Save Settings' : 'Save Changes'}
                    </span>
                  </button>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

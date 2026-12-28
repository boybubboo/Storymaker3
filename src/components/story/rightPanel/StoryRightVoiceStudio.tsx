import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileAudio,
  FileText,
  Info,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  useAiPreferences,
  type GeminiTtsModelId,
} from '../../../ai/aiPreferences';
import type {
  AudioClipMeta,
  StorySceneItem,
  StorySpeechTrackClip,
  StoryVoiceSourceKind,
  StoryVoiceTake,
} from '../../../types/maker';
import {
  computeEnvelope,
  decodeBase64ToUint8Array,
  extractSpokenScriptForAlignment,
  findVoicedSpans,
  moodToSpeechStyle,
  TEST_DIALOGUE_SCRIPT,
  TTS_LANGUAGE_OPTIONS,
  TTS_STYLE_PRESETS,
  TTS_VOCAL_BURST_CHIPS,
  TTS_VOICE_OPTIONS,
  type DialogueWord,
  type TtsSpeakerConfig,
  type TtsVoiceName,
} from '../../../three/animation/voiceDirector';
import {
  alignedWordsToDialogueWords,
  type AlignedWordInput,
} from '../../../three/animation/coarticulation';
import {
  alignWordsWithAudioFeatures,
  analyzeAudioSnapFeatures,
  type AudioSnapFeatures,
} from '../../../utils/audio/waveformSnapping';
import { AudioEngine } from '../../../utils/audio/audio';
import {
  analyzeUploadedAudio,
  getAudioBlobRecord,
  saveAudioRecord,
} from '../../../utils/audio/audioVault';
import { uid } from '../../../utils/terrain';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  DEFAULT_CHARACTER_LIP_SYNC_PROFILE,
  estimateDialogueDurationSec,
} from '../storyHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';

const DUAL_SPEAKER_SAMPLE = `Alex: Hey! Did you hear the news? <gasp>
Sam: |yeah| Wait <chuckle> — say that again with feeling!`;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${m}:${rem}`;
}

export interface StoryRightVoiceStudioProps {
  mode: StoryVoiceSourceKind;
  character: StorySceneItem;
  playhead: number;
  sceneDuration: number;
  onChangeMode: (mode: StoryVoiceSourceKind) => void;
  onCloseToFaceRig: () => void;
  onUpdateCharacter: (charId: string, patch: Partial<StorySceneItem>) => void;
  onInsertSpeechClip: (
    charId: string,
    clip: StorySpeechTrackClip,
    mode: 'voiceOnly' | 'phonemesOnly' | 'voiceAndPhonemes',
    options?: { autoReactFace?: boolean; audioEnv?: Float32Array | null }
  ) => void;
}

export const StoryRightVoiceStudio: React.FC<StoryRightVoiceStudioProps> = ({
  mode,
  character,
  playhead,
  sceneDuration,
  onChangeMode,
  onCloseToFaceRig,
  onUpdateCharacter,
  onInsertSpeechClip,
}) => {
  const [aiPrefs, updateAiPrefs] = useAiPreferences();
  const { hoverBind } = useStoryToolHelp();

  // Collapsible sections & individual collapsible transcriptions
  const [audioSectionOpen, setAudioSectionOpen] = useState(true);
  const [transcriptsSectionOpen, setTranscriptsSectionOpen] = useState(true);
  const [syncPolishOpen, setSyncPolishOpen] = useState(true);
  const [realigningClipId, setRealigningClipId] = useState<string | null>(null);
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [expandedTranscriptIds, setExpandedTranscriptIds] = useState<Record<string, boolean>>({});
  const [showAllSources, setShowAllSources] = useState(false);

  const toggleTip = (id: string) => setOpenTip((cur) => (cur === id ? null : id));
  const renderTipBtn = (id: string, label: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleTip(id);
      }}
      title={`Show tip for ${label}`}
      className={`p-0.5 rounded-full transition-colors ${
        openTip === id
          ? 'text-[#856A28] dark:text-[#DEC37E] bg-[#DEC37E]/15'
          : 'text-slate-500 dark:text-[#9AA39C] hover:text-[#856A28] dark:hover:text-[#DEC37E]'
      }`}
    >
      <Info size={12} />
    </button>
  );

  // Selected take & feedback
  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(null);
  const [playingTakeId, setPlayingTakeId] = useState<string | null>(null);
  const [transcribingTakeId, setTranscribingTakeId] = useState<string | null>(null);
  const [insertingTakeId, setInsertingTakeId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Recorder state
  const [countdownSec, setCountdownSec] = useState<0 | 3 | 5>(3);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null);
  const [autoTranscribeOnStop, setAutoTranscribeOnStop] = useState<boolean>(true);
  const [autoReactFace, setAutoReactFace] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micPeak, setMicPeak] = useState(0);
  const [isMonitoringMic, setIsMonitoringMic] = useState(false);

  // Upload state
  const [uploadBusy, setUploadBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // TTS state
  const [ttsMode, setTtsMode] = useState<'single' | 'multi'>('single');
  const [ttsScript, setTtsScript] = useState<string>(
    character.dialogueText?.trim() || ''
  );
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceName>('Kore');
  const [ttsStyle, setTtsStyle] = useState<string>(() =>
    moodToSpeechStyle(character.expressionId ?? 'neutral')
  );
  const [ttsStyleTouched, setTtsStyleTouched] = useState(false);
  const [ttsLanguage, setTtsLanguage] = useState<string>('en-US');
  const [ttsCustomLang, setTtsCustomLang] = useState<string>('');
  const [ttsUseTemp, setTtsUseTemp] = useState(false);
  const [ttsTemp, setTtsTemp] = useState(0.75);
  const [ttsSeed, setTtsSeed] = useState('');
  const [ttsBusy, setTtsBusy] = useState(false);
  const [speakerA, setSpeakerA] = useState<TtsSpeakerConfig>({
    speaker: character.name || 'Alex',
    voice: 'Kore',
    style: 'Warm, expressive character performance',
  });
  const [speakerB, setSpeakerB] = useState<TtsSpeakerConfig>({
    speaker: 'Partner',
    voice: 'Puck',
    style: 'Upbeat, responsive conversational tone',
  });
  const ttsScriptRef = useRef<HTMLTextAreaElement | null>(null);

  // Internal audio/recorder refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const pausedAccumMsRef = useRef<number>(0);
  const pauseStartMsRef = useRef<number>(0);
  const countdownTimerRef = useRef<number | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const takesRef = useRef<StoryVoiceTake[]>(character.voiceTakes ?? []);
  takesRef.current = character.voiceTakes ?? [];

  const allTakes = useMemo(() => character.voiceTakes ?? [], [character.voiceTakes]);
  const visibleTakes = useMemo(
    () => (showAllSources ? allTakes : allTakes.filter((t) => t.source === mode)),
    [allTakes, mode, showAllSources]
  );

  useEffect(() => {
    if (!ttsStyleTouched) {
      setTtsStyle(moodToSpeechStyle(character.expressionId ?? 'neutral'));
    }
  }, [character.expressionId, ttsStyleTouched]);

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const stopPreviewAudio = useCallback(() => {
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.stop();
        previewSourceRef.current.disconnect();
      } catch {
        /* already stopped */
      }
      previewSourceRef.current = null;
    }
    setPlayingTakeId(null);
  }, []);

  const teardownMic = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setCountdownRemaining(null);
    setIsRecording(false);
    setIsPaused(false);
    setIsMonitoringMic(false);
    setMicLevel(0);
    setMicPeak(0);
  }, []);

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      teardownMic();
    };
  }, [stopPreviewAudio, teardownMic]);

  // Update character takes helper
  const commitTakes = useCallback(
    (updater: (prev: StoryVoiceTake[]) => StoryVoiceTake[]) => {
      const next = updater(takesRef.current);
      takesRef.current = next;
      onUpdateCharacter(character.id, { voiceTakes: next });
    },
    [character.id, onUpdateCharacter]
  );

  // Play / Stop a saved take
  const handleTogglePlayTake = useCallback(
    async (take: StoryVoiceTake) => {
      if (playingTakeId === take.id) {
        stopPreviewAudio();
        return;
      }
      stopPreviewAudio();
      if (!take.audioClipId) return;
      try {
        const res = await AudioEngine.getClipBuffer(take.audioClipId);
        if (!res.buffer) {
          setErrorMsg('Audio clip buffer could not be decoded.');
          return;
        }
        const ctx = AudioEngine.getContext();
        if (!ctx) return;
        if (ctx.state === 'suspended') await ctx.resume();
        const src = ctx.createBufferSource();
        src.buffer = res.buffer;
        src.connect(ctx.destination);
        src.onended = () => {
          if (previewSourceRef.current === src) {
            previewSourceRef.current = null;
            setPlayingTakeId(null);
          }
        };
        src.start(0);
        previewSourceRef.current = src;
        setPlayingTakeId(take.id);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to play audio clip.');
      }
    },
    [playingTakeId, stopPreviewAudio]
  );

  // Transcribe a saved take using server-side Gemini 3.5 Transcribe
  const handleTranscribeTake = useCallback(
    async (take: StoryVoiceTake) => {
      if (!take.audioClipId || transcribingTakeId) return;
      setErrorMsg(null);
      setTranscribingTakeId(take.id);
      try {
        const blobRec = await getAudioBlobRecord(take.audioClipId);
        if (!blobRec) {
          throw new Error('Could not load saved audio bytes for transcription.');
        }
        const audioBase64 = arrayBufferToBase64(blobRec.buffer);
        const resp = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: blobRec.mimeType || 'audio/webm',
            apiKey: aiPrefs.geminiApiKey || undefined,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!resp.ok) {
          throw new Error(data.error || `Transcription failed (${resp.status}).`);
        }
        const text = (data.text ?? '').trim();
        commitTakes((prev) =>
          prev.map((t) => (t.id === take.id ? { ...t, transcript: text } : t))
        );
        setExpandedTranscriptIds((prev) => ({ ...prev, [take.id]: true }));
        setTranscriptsSectionOpen(true);
        flashNotice(text ? 'Audio transcribed to text!' : 'No speech detected in clip.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Audio transcription failed.');
      } finally {
        setTranscribingTakeId(null);
      }
    },
    [aiPrefs.geminiApiKey, commitTakes, flashNotice, transcribingTakeId]
  );

  // Start mic level meter on a MediaStream
  const startMeterLoop = useCallback((stream: MediaStream) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
    }
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.72;
    source.connect(analyser);
    analyserRef.current = analyser;
    const data = new Uint8Array(analyser.fftSize);
    let localPeak = 0;

    const tick = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / data.length);
      const norm = Math.min(1, rms * 4.2);
      localPeak = Math.max(norm, localPeak * 0.965);
      setMicLevel(norm);
      setMicPeak(localPeak);
      meterRafRef.current = requestAnimationFrame(tick);
    };
    meterRafRef.current = requestAnimationFrame(tick);
  }, []);

  const ensureMicStream = useCallback(async (): Promise<MediaStream | null> => {
    if (mediaStreamRef.current) return mediaStreamRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      setIsMonitoringMic(true);
      startMeterLoop(stream);
      return stream;
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : 'Unable to access microphone.'
      );
      return null;
    }
  }, [startMeterLoop]);

  const beginActualRecording = useCallback(
    async (stream: MediaStream) => {
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((m) => MediaRecorder.isTypeSupported(m)) || ''
          : '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        setIsPaused(false);

        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        recordedChunksRef.current = [];
        if (blob.size < 256) {
          setErrorMsg('Recording was too short to save.');
          return;
        }

        try {
          const arrayBuf = await blob.arrayBuffer();
          const analyzed = await analyzeUploadedAudio(arrayBuf, mime);
          const count = takesRef.current.filter((t) => t.source === 'record').length + 1;
          const takeName = `${character.name} Take ${count}`;
          const clipId = `voice_rec_${uid()}`;
          const clipMeta: AudioClipMeta = {
            id: clipId,
            name: takeName,
            kind: 'sfx',
            category: 'custom',
            source: 'recorded',
            mimeType: mime,
            durationSec: Math.max(0.3, analyzed.durationSec || recordElapsedSec || 1),
            byteSize: arrayBuf.byteLength,
            loop: false,
            waveformPeaks: analyzed.peaks,
            createdAt: new Date().toISOString(),
          };
          await saveAudioRecord(clipMeta, arrayBuf);

          const newTake: StoryVoiceTake = {
            id: `vtake_${uid()}`,
            name: takeName,
            source: 'record',
            audioClipId: clipId,
            durationSec: clipMeta.durationSec,
            transcript: '',
            createdAt: clipMeta.createdAt,
          };
          commitTakes((prev) => [newTake, ...prev]);
          setSelectedTakeId(newTake.id);
          setAudioSectionOpen(true);
          flashNotice(`Saved "${takeName}" (${formatDuration(clipMeta.durationSec)})`);

          if (autoTranscribeOnStop) {
            void handleTranscribeTake(newTake);
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to save recording.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);
      setIsPaused(false);
      recordStartMsRef.current = performance.now();
      pausedAccumMsRef.current = 0;
      setRecordElapsedSec(0);
      recordTimerRef.current = window.setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          const elapsed =
            (performance.now() - recordStartMsRef.current - pausedAccumMsRef.current) / 1000;
          setRecordElapsedSec(Math.max(0, elapsed));
        }
      }, 100);
    },
    [autoTranscribeOnStop, character.name, commitTakes, flashNotice, handleTranscribeTake, recordElapsedSec]
  );

  const handleStartRecord = useCallback(async () => {
    setErrorMsg(null);
    stopPreviewAudio();
    const stream = await ensureMicStream();
    if (!stream) return;

    if (countdownSec > 0) {
      let rem = countdownSec;
      setCountdownRemaining(rem);
      countdownTimerRef.current = window.setInterval(() => {
        rem -= 1;
        if (rem <= 0) {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdownRemaining(null);
          void beginActualRecording(stream);
        } else {
          setCountdownRemaining(rem);
        }
      }, 1000);
    } else {
      await beginActualRecording(stream);
    }
  }, [beginActualRecording, countdownSec, ensureMicStream, stopPreviewAudio]);

  const handleTogglePauseRecord = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      pauseStartMsRef.current = performance.now();
      setIsPaused(true);
    } else if (rec.state === 'paused') {
      pausedAccumMsRef.current += performance.now() - pauseStartMsRef.current;
      rec.resume();
      setIsPaused(false);
    }
  }, []);

  const handleStopRecord = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setCountdownRemaining(null);
      return;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }, []);

  // Upload Audio File handler
  const handleUploadAudioFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setErrorMsg(null);
      setUploadBusy(true);
      try {
        for (const file of Array.from(files)) {
          const buf = await file.arrayBuffer();
          const mime = file.type || 'audio/mpeg';
          const analyzed = await analyzeUploadedAudio(buf, mime);
          const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Voice';
          const clipId = `voice_up_${uid()}`;
          const clipMeta: AudioClipMeta = {
            id: clipId,
            name: cleanName,
            kind: 'sfx',
            category: 'custom',
            source: 'uploaded',
            mimeType: mime,
            durationSec: Math.max(0.3, analyzed.durationSec || 2),
            byteSize: buf.byteLength,
            loop: false,
            waveformPeaks: analyzed.peaks,
            createdAt: new Date().toISOString(),
          };
          await saveAudioRecord(clipMeta, buf);

          const newTake: StoryVoiceTake = {
            id: `vtake_${uid()}`,
            name: cleanName,
            source: 'upload',
            audioClipId: clipId,
            durationSec: clipMeta.durationSec,
            transcript: '',
            createdAt: clipMeta.createdAt,
          };
          commitTakes((prev) => [newTake, ...prev]);
          setSelectedTakeId(newTake.id);
          setAudioSectionOpen(true);
          flashNotice(`Uploaded "${cleanName}" (${formatDuration(clipMeta.durationSec)})`);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to upload audio file.');
      } finally {
        setUploadBusy(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [commitTakes, flashNotice]
  );

  // Insert expressive vocal tag into TTS script
  const insertTtsTag = (tag: string) => {
    const el = ttsScriptRef.current;
    if (!el) {
      setTtsScript((prev) => (prev.trimEnd() ? `${prev.trimEnd()} ${tag} ` : `${tag} `));
      return;
    }
    const start = el.selectionStart ?? ttsScript.length;
    const end = el.selectionEnd ?? ttsScript.length;
    const before = ttsScript.slice(0, start);
    const after = ttsScript.slice(end);
    const needLead = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const needTrail = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
    const insertion = `${needLead}${tag}${needTrail}`;
    const next = `${before}${insertion}${after}`;
    setTtsScript(next);
    requestAnimationFrame(() => {
      el.focus();
      const caret = before.length + insertion.length;
      el.setSelectionRange(caret, caret);
    });
  };

  // Generate Gemini TTS Voice
  const handleGenerateTts = useCallback(async () => {
    const trimmed = ttsScript.trim();
    if (!trimmed || ttsBusy) return;
    setErrorMsg(null);
    setTtsBusy(true);
    try {
      const effectiveLang =
        ttsLanguage === '__custom__' ? ttsCustomLang.trim() || 'en-US' : ttsLanguage;
      const hasMultiTags = /<(laugh|gasp|breath|sigh|chuckle)>|\|[^|\n]+\|/i.test(trimmed);
      const model: GeminiTtsModelId =
        ttsMode === 'multi' || hasMultiTags ? 'gemini-3.8-flash-tts' : aiPrefs.geminiTtsModel;
      const parsedSeed =
        ttsSeed.trim() !== '' && Number.isFinite(Number(ttsSeed))
          ? Math.max(0, Math.floor(Number(ttsSeed)))
          : undefined;

      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          voice: ttsVoice,
          style: ttsStyle.trim() || moodToSpeechStyle(character.expressionId ?? 'neutral'),
          model,
          language: effectiveLang,
          mode: ttsMode,
          speakers:
            ttsMode === 'multi'
              ? [
                  {
                    speaker: speakerA.speaker.trim() || character.name || 'Alex',
                    voice: speakerA.voice,
                    style: speakerA.style?.trim() || undefined,
                    language: effectiveLang,
                  },
                  {
                    speaker: speakerB.speaker.trim() || 'Partner',
                    voice: speakerB.voice,
                    style: speakerB.style?.trim() || undefined,
                    language: effectiveLang,
                  },
                ]
              : undefined,
          temperature: ttsUseTemp ? ttsTemp : undefined,
          seed: parsedSeed,
          apiKey: aiPrefs.geminiApiKey || undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        voice?: string;
        error?: string;
      };
      if (!resp.ok || !data.audioBase64) {
        throw new Error(data.error || `Gemini TTS failed (${resp.status}).`);
      }

      const bytes = decodeBase64ToUint8Array(data.audioBase64);
      const mime = data.mimeType || 'audio/wav';
      const analyzed = await analyzeUploadedAudio(bytes.buffer, mime);
      const count = takesRef.current.filter((t) => t.source === 'tts').length + 1;
      const takeName = `${character.name} TTS ${count} (${ttsVoice})`;
      const clipId = `voice_tts_${uid()}`;
      const clipMeta: AudioClipMeta = {
        id: clipId,
        name: takeName,
        kind: 'sfx',
        category: 'custom',
        source: 'recorded',
        mimeType: mime,
        durationSec: Math.max(0.35, analyzed.durationSec || estimateDialogueDurationSec(trimmed)),
        byteSize: bytes.byteLength,
        loop: false,
        waveformPeaks: analyzed.peaks,
        createdAt: new Date().toISOString(),
      };
      await saveAudioRecord(clipMeta, bytes.buffer);

      const newTake: StoryVoiceTake = {
        id: `vtake_${uid()}`,
        name: takeName,
        source: 'tts',
        audioClipId: clipId,
        durationSec: clipMeta.durationSec,
        transcript: trimmed,
        createdAt: clipMeta.createdAt,
        ttsVoice: data.voice || ttsVoice,
        ttsStyle: ttsStyle.trim() || undefined,
      };
      commitTakes((prev) => [newTake, ...prev]);
      setSelectedTakeId(newTake.id);
      setExpandedTranscriptIds((prev) => ({ ...prev, [newTake.id]: true }));
      setAudioSectionOpen(true);
      setTranscriptsSectionOpen(true);
      flashNotice(`Generated "${takeName}" (${formatDuration(clipMeta.durationSec)})`);
      void handleTogglePlayTake(newTake);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gemini TTS generation failed.');
    } finally {
      setTtsBusy(false);
    }
  }, [
    aiPrefs.geminiApiKey,
    aiPrefs.geminiTtsModel,
    character.expressionId,
    character.name,
    commitTakes,
    flashNotice,
    handleTogglePlayTake,
    speakerA,
    speakerB,
    ttsBusy,
    ttsCustomLang,
    ttsLanguage,
    ttsMode,
    ttsScript,
    ttsSeed,
    ttsStyle,
    ttsTemp,
    ttsUseTemp,
    ttsVoice,
  ]);

  const requestSpeechAlignment = useCallback(
    async (
      audioClipId: string | undefined,
      spokenText: string,
      durationSec: number,
      spans: [number, number][],
      audioEnv: Float32Array | null,
      snapFeatures: AudioSnapFeatures | null
    ): Promise<{ words: DialogueWord[]; alignedBy: 'ai' | 'local' }> => {
      if (audioClipId) {
        try {
          const blobRec = await getAudioBlobRecord(audioClipId);
          if (blobRec && blobRec.buffer.byteLength <= 11 * 1024 * 1024) {
            const audioBase64 = arrayBufferToBase64(blobRec.buffer);
            const resp = await fetch('/api/align-speech', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: blobRec.mimeType || 'audio/wav',
                script: spokenText,
                durationSec,
                apiKey: aiPrefs.geminiApiKey || undefined,
              }),
            });
            if (resp.ok) {
              const data = (await resp.json().catch(() => ({}))) as {
                words?: AlignedWordInput[];
              };
              const mapped = alignedWordsToDialogueWords(data.words ?? [], durationSec);
              if (mapped.length > 0) {
                return { words: mapped, alignedBy: 'ai' };
              }
            }
          }
        } catch {
          // Gracefully fall back to client-side acoustic onset/valley aligner
        }
      }

      const fallbackWords = alignWordsWithAudioFeatures(
        spokenText,
        spans.length > 0 ? spans : [[0, durationSec]],
        durationSec,
        audioEnv,
        snapFeatures
      );
      return { words: fallbackWords, alignedBy: 'local' };
    },
    [aiPrefs.geminiApiKey]
  );

  // Build words + phonemes/visemes and insert to Story Timeline at playhead
  const handleInsertTakeToTimeline = useCallback(
    async (
      take: StoryVoiceTake,
      insertMode: 'voiceOnly' | 'phonemesOnly' | 'voiceAndPhonemes'
    ) => {
      setErrorMsg(null);
      if (insertMode === 'voiceOnly' && !take.audioClipId) {
        setErrorMsg('This slot has no audio recording to insert.');
        return;
      }
      if (insertMode !== 'voiceOnly' && !take.transcript.trim()) {
        setErrorMsg('Transcribe or enter dialogue text first to generate phonemes.');
        return;
      }

      setInsertingTakeId(take.id);
      try {
        let durationSec = take.durationSec;
        let audioEnv: Float32Array | null = null;
        let spans: [number, number][] = [];
        let snapFeatures: AudioSnapFeatures | null = null;

        if (take.audioClipId) {
          const res = await AudioEngine.getClipBuffer(take.audioClipId);
          if (res.buffer) {
            durationSec = Math.max(0.3, res.buffer.duration);
            const ch = res.buffer.getChannelData(0);
            audioEnv = computeEnvelope(ch, res.buffer.sampleRate);
            spans = findVoicedSpans(audioEnv);
            snapFeatures = analyzeAudioSnapFeatures(res.buffer);
          }
        }

        const spokenText = extractSpokenScriptForAlignment(take.transcript, true);
        if (!durationSec || durationSec < 0.25) {
          durationSec = Math.max(0.8, estimateDialogueDurationSec(spokenText || 'hello'));
        }

        let words: DialogueWord[] = [];
        let alignedBy: 'ai' | 'local' | undefined;
        if (insertMode !== 'voiceOnly') {
          const alignment = await requestSpeechAlignment(
            take.audioClipId,
            spokenText || take.transcript.trim(),
            durationSec,
            spans,
            audioEnv,
            snapFeatures
          );
          words = alignment.words;
          alignedBy = alignment.alignedBy;
        }

        const speechClip: StorySpeechTrackClip = {
          id: `speech_${uid()}`,
          characterId: character.id,
          name: take.name,
          source: take.source,
          audioClipId: insertMode === 'phonemesOnly' ? undefined : take.audioClipId,
          startTimeNorm: Math.min(0.96, Math.max(0, playhead)),
          durationSec,
          dialogueText: insertMode === 'voiceOnly' ? '' : take.transcript.trim(),
          words,
          volume: 1,
          muted: false,
          alignedBy,
        };

        onInsertSpeechClip(character.id, speechClip, insertMode, {
          autoReactFace,
          audioEnv,
        });
        const atSec = (playhead * sceneDuration).toFixed(1);
        const alignTag = alignedBy === 'ai' ? ' (AI ms-aligned)' : alignedBy === 'local' ? ' (waveform-aligned)' : '';
        const reactSuffix = autoReactFace ? ' + auto facial reactions' : '';
        flashNotice(
          insertMode === 'voiceOnly'
            ? `Inserted voice at ${atSec}s${reactSuffix}`
            : insertMode === 'phonemesOnly'
            ? `Inserted ${words.length} words & phonemes at ${atSec}s${alignTag}${reactSuffix}`
            : `Inserted voice + ${words.length} lip-sync words at ${atSec}s${alignTag}${reactSuffix}`
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to insert onto timeline.');
      } finally {
        setInsertingTakeId(null);
      }
    },
    [
      autoReactFace,
      character.id,
      flashNotice,
      onInsertSpeechClip,
      playhead,
      requestSpeechAlignment,
      sceneDuration,
    ]
  );

  // Add a blank manual dialogue transcription slot (useful when user wants pure text→phonemes)
  const handleAddManualTranscript = () => {
    const count = allTakes.length + 1;
    const newTake: StoryVoiceTake = {
      id: `vtake_${uid()}`,
      name: `${character.name} Line ${count}`,
      source: mode,
      durationSec: 2.0,
      transcript: '',
      createdAt: new Date().toISOString(),
    };
    commitTakes((prev) => [newTake, ...prev]);
    setExpandedTranscriptIds((prev) => ({ ...prev, [newTake.id]: true }));
    setTranscriptsSectionOpen(true);
    setSelectedTakeId(newTake.id);
  };

  const handleRenameTake = (takeId: string, name: string) => {
    commitTakes((prev) => prev.map((t) => (t.id === takeId ? { ...t, name } : t)));
  };

  const handleUpdateTakeTranscript = (takeId: string, transcript: string) => {
    commitTakes((prev) => prev.map((t) => (t.id === takeId ? { ...t, transcript } : t)));
  };

  const handleDeleteTake = (takeId: string) => {
    if (playingTakeId === takeId) stopPreviewAudio();
    commitTakes((prev) => prev.filter((t) => t.id !== takeId));
    if (selectedTakeId === takeId) setSelectedTakeId(null);
  };

  // Phase 2: Per-clip update & waveform re-alignment for speech clips already on the timeline
  const handleUpdateTimelineSpeechClip = useCallback(
    (clipId: string, patch: Partial<StorySpeechTrackClip>) => {
      const next = (character.speechClips ?? []).map((sc) =>
        sc.id === clipId ? { ...sc, ...patch } : sc
      );
      onUpdateCharacter(character.id, { speechClips: next });
    },
    [character.id, character.speechClips, onUpdateCharacter]
  );

  const handleRealignTimelineSpeechClip = useCallback(
    async (clip: StorySpeechTrackClip) => {
      if (realigningClipId) return;
      const text = (clip.dialogueText ?? '').trim();
      if (!text) {
        setErrorMsg('This speech clip has no dialogue text to align.');
        return;
      }
      setErrorMsg(null);
      setRealigningClipId(clip.id);
      try {
        let durationSec = Math.max(0.3, clip.durationSec);
        let audioEnv: Float32Array | null = null;
        let spans: [number, number][] = [];
        let snapFeatures: AudioSnapFeatures | null = null;

        if (clip.audioClipId) {
          const res = await AudioEngine.getClipBuffer(clip.audioClipId);
          if (res.buffer) {
            durationSec = Math.max(0.3, res.buffer.duration);
            audioEnv = computeEnvelope(res.buffer.getChannelData(0), res.buffer.sampleRate);
            spans = findVoicedSpans(audioEnv);
            snapFeatures = analyzeAudioSnapFeatures(res.buffer);
          }
        }
        const spokenText = extractSpokenScriptForAlignment(text, true);
        const { words, alignedBy } = await requestSpeechAlignment(
          clip.audioClipId,
          spokenText || text,
          durationSec,
          spans,
          audioEnv,
          snapFeatures
        );
        handleUpdateTimelineSpeechClip(clip.id, { words, durationSec, alignedBy });
        flashNotice(
          alignedBy === 'ai'
            ? `AI millisecond-aligned ${words.length} words on "${clip.name}"`
            : `Waveform-aligned ${words.length} words on "${clip.name}"`
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to re-align speech clip.');
      } finally {
        setRealigningClipId(null);
      }
    },
    [flashNotice, handleUpdateTimelineSpeechClip, realigningClipId, requestSpeechAlignment]
  );

  const meterSegments = 18;
  const activeSegments = Math.round(micLevel * meterSegments);
  const peakSegment = Math.round(micPeak * meterSegments);

  const audioSectionTitle =
    mode === 'record'
      ? 'Recorded Audio'
      : mode === 'upload'
      ? 'Uploaded Audio'
      : 'Generated Voices';

  return (
    <div className="space-y-3">
      {/* Contextual Top Bar: Back to Face Rig + Mode Switcher */}
      <div className="p-2 rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCloseToFaceRig}
            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <ArrowLeft size={11} />
            <span>Face Rig</span>
          </button>
          <span className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C]">
            Playhead {(playhead * sceneDuration).toFixed(1)}s
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1" {...hoverBind('voiceModeTabs')}>
          {(
            [
              { id: 'record', label: 'Record', icon: Mic },
              { id: 'upload', label: 'Upload', icon: Upload },
              { id: 'tts', label: 'Gemini TTS', icon: Sparkles },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMode(m.id)}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                }`}
              >
                <Icon size={11} />
                <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Auto-Expressions from Vocal Cues & Audio Peaks Toggle */}
        <label
          title="Automatically adds subtle brow, squint & head-accent keys to the Emotions track for vocal cues (<laugh>, <gasp>, <sigh>, !, ?) and loud audio peaks"
          {...hoverBind('voiceAutoReact')}
          className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] cursor-pointer"
        >
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-[#DCE2DC]">
            <Sparkles size={11} className="text-[#B07D8E] dark:text-[#D9B1BE] shrink-0" />
            <span>Auto-React Face on Insert</span>
            {renderTipBtn('autoReact', 'Auto-React Face on Insert')}
          </span>
          <input
            type="checkbox"
            checked={autoReactFace}
            onChange={(e) => setAutoReactFace(e.target.checked)}
            className="accent-[#B07D8E]"
          />
        </label>
        {openTip === 'autoReact' && (
          <div className="p-2 rounded-lg bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#B07D8E]/40 text-[10px] leading-snug text-slate-700 dark:text-[#C4CCC5]">
            Reads <strong>&lt;laugh&gt;</strong>, <strong>&lt;gasp&gt;</strong>,{' '}
            <strong>&lt;sigh&gt;</strong>, <strong>!</strong>, <strong>?</strong>, and loud audio
            peaks to add natural eyebrow &amp; head-tilt keys—without touching your mouth lip-sync.
          </div>
        )}
      </div>

      {/* Inline Status / Error Feedback */}
      {statusNotice && (
        <div className="px-2.5 py-1.5 rounded-xl bg-[#5A8770]/20 border border-[#5A8770]/60 text-[11px] font-bold text-[#2D4F3E] dark:text-[#8BB59D]">
          {statusNotice}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="px-2.5 py-2 rounded-xl bg-[#B4535A]/15 border border-[#B4535A]/50 text-[11px] text-[#9A3C42] dark:text-[#D9888D] flex items-start gap-1.5"
        >
          <AlertTriangle size={13} className="shrink-0 text-[#B4535A] dark:text-[#D9888D] mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {/* ==================== MODE 1: RECORD VOICE ==================== */}
      {mode === 'record' && (
        <div
          className="p-2.5 rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5"
          {...hoverBind('voiceRecorder')}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Mic size={13} className="text-[#856A28] dark:text-[#DEC37E]" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#DCE2DC]">
                Voice Recorder
              </span>
              {renderTipBtn('record', 'Voice Recorder')}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-[#9AA39C]">
                Countdown
              </span>
              {([0, 3, 5] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={isRecording || countdownRemaining !== null}
                  onClick={() => setCountdownSec(sec)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${
                    countdownSec === sec
                      ? 'bg-[#DEC37E] text-[#171C18] border-[#A88B44]'
                      : 'bg-[#F3F5F2] dark:bg-[#111412] text-slate-700 dark:text-[#DCE2DC] border-[#BAC4BB] dark:border-[#2C352F]'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          {/* Countdown Banner when armed */}
          {countdownRemaining !== null && (
            <div className="py-3 rounded-xl bg-[#DEC37E]/20 border border-[#DEC37E] text-center space-y-0.5 animate-pulse">
              <div className="text-2xl font-extrabold font-mono text-[#856A28] dark:text-[#DEC37E]">
                {countdownRemaining}
              </div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-[#DCE2DC]">
                Get ready to speak...
              </div>
            </div>
          )}

          {/* Live Mic Level Meter */}
          <div className="p-2 rounded-lg bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-slate-700 dark:text-[#9AA39C] flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isRecording && !isPaused
                      ? 'bg-[#B4535A] animate-pulse'
                      : isMonitoringMic
                      ? 'bg-[#5A8770]'
                      : 'bg-slate-500'
                  }`}
                />
                <span>
                  {isRecording
                    ? isPaused
                      ? 'Paused'
                      : `Recording · ${formatDuration(recordElapsedSec)}`
                    : isMonitoringMic
                    ? 'Mic Live'
                    : 'Mic Level'}
                </span>
              </span>
              {!isRecording && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMonitoringMic) {
                      teardownMic();
                    } else {
                      void ensureMicStream();
                    }
                  }}
                  className="text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] hover:underline"
                >
                  {isMonitoringMic ? 'Release Mic' : 'Test Mic'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-0.5 h-3 items-end">
              {Array.from({ length: meterSegments }).map((_, idx) => {
                const lit = idx < activeSegments;
                const isPeak = idx === peakSegment - 1 && peakSegment > 0;
                const colorClass =
                  idx >= 15
                    ? 'bg-[#B4535A]'
                    : idx >= 11
                    ? 'bg-[#DEC37E]'
                    : 'bg-[#5A8770]';
                return (
                  <div
                    key={idx}
                    className={`h-full rounded-[2px] transition-opacity duration-75 ${
                      lit || isPeak ? colorClass : 'bg-[#BAC4BB]/45 dark:bg-[#2C352F]/60'
                    } ${isPeak && !lit ? 'opacity-80' : lit ? 'opacity-100' : 'opacity-40'}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Recording Transport Suite */}
          <div className="grid grid-cols-3 gap-1.5">
            {!isRecording && countdownRemaining === null ? (
              <button
                type="button"
                onClick={() => void handleStartRecord()}
                className="col-span-2 py-2 rounded-xl bg-[#B4535A] hover:bg-[#9E454C] border border-[#8E3A40] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                <span>Record Voice</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleStopRecord}
                  className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  <Square size={11} />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  disabled={countdownRemaining !== null}
                  onClick={handleTogglePauseRecord}
                  className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  {isPaused ? <Play size={11} /> : <Pause size={11} />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={!visibleTakes[0]?.audioClipId}
              onClick={() => {
                const target =
                  visibleTakes.find((t) => t.id === selectedTakeId) ?? visibleTakes[0];
                if (target) void handleTogglePlayTake(target);
              }}
              className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            >
              {playingTakeId ? <Square size={11} /> : <Play size={11} />}
              <span>{playingTakeId ? 'Stop' : 'Play'}</span>
            </button>
          </div>

          <label className="flex items-center gap-2 text-[10px] font-bold text-slate-700 dark:text-[#9AA39C] cursor-pointer">
            <input
              type="checkbox"
              checked={autoTranscribeOnStop}
              onChange={(e) => setAutoTranscribeOnStop(e.target.checked)}
              className="accent-[#DEC37E]"
            />
            <span>Auto-transcribe speech to text when recording stops</span>
          </label>
        </div>
      )}

      {/* ==================== MODE 2: UPLOAD VOICE ==================== */}
      {mode === 'upload' && (
        <div
          className="p-2.5 rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5"
          {...hoverBind('voiceUpload')}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <Upload size={13} className="text-[#856A28] dark:text-[#DEC37E]" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#DCE2DC]">
                Upload Voice Audio
              </span>
            </div>
            {renderTipBtn('upload', 'Upload Voice Audio')}
          </div>
          {openTip === 'upload' && (
            <div className="p-1.5 rounded bg-[#DCE3DA]/70 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] leading-snug text-slate-700 dark:text-[#C4CCC5]">
              Import MP3, WAV, M4A, OGG, or WebM. Next, hit <strong>Transcribe</strong> in the list
              below, review any words, and click <strong>Insert Voice + Phoneme Lip-Sync</strong>.
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*"
            multiple
            className="hidden"
            onChange={(e) => void handleUploadAudioFiles(e.target.files)}
          />

          <button
            type="button"
            disabled={uploadBusy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 px-3 rounded-xl border border-dashed border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] bg-[#DCE3DA]/60 dark:bg-[#0E110F] flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            {uploadBusy ? (
              <Loader2 size={18} className="animate-spin text-[#856A28] dark:text-[#DEC37E]" />
            ) : (
              <FileAudio size={18} className="text-[#856A28] dark:text-[#DEC37E]" />
            )}
            <span className="text-xs font-extrabold text-slate-900 dark:text-[#DCE2DC]">
              {uploadBusy ? 'Analyzing audio...' : 'Choose Voice File(s)'}
            </span>
            <span className="text-[10px] text-slate-600 dark:text-[#9AA39C]">
              MP3, WAV, M4A, OGG, or WebM · Then transcribe &amp; lip-sync below
            </span>
          </button>
        </div>
      )}

      {/* ==================== MODE 3: GOOGLE GEMINI TTS ==================== */}
      {mode === 'tts' && (
        <div
          className="p-2.5 rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5"
          {...hoverBind('voiceTts')}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Volume2 size={13} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#DCE2DC] truncate">
                Google Gemini TTS
              </span>
              {renderTipBtn('tts', 'Google Gemini TTS')}
            </div>
            <div className="inline-flex rounded-lg bg-[#DCE3DA]/80 dark:bg-[#0E110F] p-0.5 border border-[#BAC4BB] dark:border-[#2C352F]">
              <button
                type="button"
                onClick={() => setTtsMode('single')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                  ttsMode === 'single'
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#DCE2DC]'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => setTtsMode('multi')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-0.5 ${
                  ttsMode === 'multi'
                    ? 'bg-[#DEC37E] text-[#171C18]'
                    : 'text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#DCE2DC]'
                }`}
              >
                <Users size={9} />
                <span>2 Voices</span>
              </button>
            </div>
          </div>

          {/* Script Editor */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-slate-700 dark:text-[#DCE2DC]">
                Dialogue Script for {character.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTtsScript(ttsMode === 'multi' ? DUAL_SPEAKER_SAMPLE : TEST_DIALOGUE_SCRIPT)
                  }
                  className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E]"
                >
                  Sample
                </button>
                {ttsScript && (
                  <button
                    type="button"
                    onClick={() => setTtsScript('')}
                    className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] text-slate-600 dark:text-[#9AA39C]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <textarea
              ref={ttsScriptRef}
              rows={3}
              value={ttsScript}
              onChange={(e) => setTtsScript(e.target.value)}
              placeholder={`Write what ${character.name} should say...`}
              className="w-full p-2 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] focus:border-[#DEC37E] focus:outline-none text-xs font-medium text-slate-900 dark:text-[#DCE2DC] resize-y"
            />
            <div className="flex flex-wrap gap-1">
              {TTS_VOCAL_BURST_CHIPS.map((chip) => (
                <button
                  key={chip.tag}
                  type="button"
                  title={chip.hint}
                  onClick={() => insertTtsTag(chip.tag)}
                  className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-mono font-bold text-slate-800 dark:text-[#DCE2DC]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Voice & Mood / Style Direction */}
          {ttsMode === 'single' ? (
            <div className="space-y-2 p-2 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
                  Character Voice
                </label>
                <select
                  value={ttsVoice}
                  onChange={(e) => setTtsVoice(e.target.value as TtsVoiceName)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#DCE2DC]"
                >
                  {TTS_VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-600 dark:text-[#9AA39C]">
                  {TTS_VOICE_OPTIONS.find((v) => v.id === ttsVoice)?.hint}
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-600 dark:text-[#9AA39C]">
                    Mood, Tone &amp; Emphasis Direction
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTtsStyleTouched(false);
                      setTtsStyle(moodToSpeechStyle(character.expressionId ?? 'neutral'));
                    }}
                    className="text-[10px] font-extrabold text-[#856A28] dark:text-[#DEC37E] hover:underline"
                  >
                    Match Expression
                  </button>
                </div>
                <input
                  type="text"
                  value={ttsStyle}
                  onChange={(e) => {
                    setTtsStyleTouched(true);
                    setTtsStyle(e.target.value);
                  }}
                  placeholder="e.g. Excited, warm, slightly breathless..."
                  className="w-full px-2 py-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-900 dark:text-[#DCE2DC]"
                />
                <div className="flex flex-wrap gap-1">
                  {TTS_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setTtsStyleTouched(true);
                        setTtsStyle(preset.style);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                        ttsStyle === preset.style
                          ? 'bg-[#DEC37E]/25 border-[#DEC37E] text-[#856A28] dark:text-[#DEC37E]'
                          : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#DCE2DC]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 p-2 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
              {[
                { label: 'Speaker A', state: speakerA, setter: setSpeakerA },
                { label: 'Speaker B', state: speakerB, setter: setSpeakerB },
              ].map(({ label, state, setter }) => (
                <div key={label} className="space-y-1">
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      type="text"
                      value={state.speaker}
                      onChange={(e) => setter({ ...state, speaker: e.target.value })}
                      placeholder={label}
                      className="px-2 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-900 dark:text-[#DCE2DC]"
                    />
                    <select
                      value={state.voice}
                      onChange={(e) =>
                        setter({ ...state, voice: e.target.value as TtsVoiceName })
                      }
                      className="px-1.5 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-900 dark:text-[#DCE2DC]"
                    >
                      {TTS_VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={state.style ?? ''}
                    onChange={(e) => setter({ ...state, style: e.target.value })}
                    placeholder="Delivery mood/style..."
                    className="w-full px-2 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] text-slate-800 dark:text-[#DCE2DC]"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Language & Advanced Model Controls */}
          <details className="p-2 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F]">
            <summary className="cursor-pointer flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#DCE2DC]">
              <span className="inline-flex items-center gap-1">
                <Settings2 size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                <span>Language, Model &amp; Expressiveness</span>
              </span>
              <span className="font-mono text-[10px] text-slate-600 dark:text-[#9AA39C]">{ttsLanguage}</span>
            </summary>
            <div className="pt-2 mt-1.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] space-y-2">
              <select
                aria-label="TTS Language"
                value={ttsLanguage}
                onChange={(e) => setTtsLanguage(e.target.value)}
                className="w-full px-2 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-900 dark:text-[#DCE2DC]"
              >
                {TTS_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} ({lang.code})
                  </option>
                ))}
                <option value="__custom__">Custom BCP-47...</option>
              </select>
              {ttsLanguage === '__custom__' && (
                <input
                  type="text"
                  value={ttsCustomLang}
                  onChange={(e) => setTtsCustomLang(e.target.value)}
                  placeholder="e.g. en-GB or es-MX"
                  className="w-full px-2 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-mono text-slate-900 dark:text-[#DCE2DC]"
                />
              )}
              <select
                aria-label="Gemini TTS Model"
                value={aiPrefs.geminiTtsModel}
                onChange={(e) =>
                  updateAiPrefs({ geminiTtsModel: e.target.value as GeminiTtsModelId })
                }
                className="w-full px-2 py-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-900 dark:text-[#DCE2DC]"
              >
                <option value="gemini-3.8-flash-lite-tts">
                  gemini-3.8-flash-lite-tts (Fast)
                </option>
                <option value="gemini-3.8-flash-tts">
                  gemini-3.8-flash-tts (Expressive / Vocal Tags)
                </option>
              </select>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <label className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-[#9AA39C]">
                    <input
                      type="checkbox"
                      checked={ttsUseTemp}
                      onChange={(e) => setTtsUseTemp(e.target.checked)}
                      className="accent-[#DEC37E]"
                    />
                    <span>Expressiveness (Temp)</span>
                  </label>
                  <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                    {ttsUseTemp ? ttsTemp.toFixed(2) : 'Auto'}
                  </span>
                </div>
                {ttsUseTemp && (
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={ttsTemp}
                    onChange={(e) => setTtsTemp(Number(e.target.value))}
                    className="w-full h-1.5 accent-[#DEC37E] cursor-pointer"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">Seed (optional)</span>
                <input
                  type="number"
                  min={0}
                  value={ttsSeed}
                  onChange={(e) => setTtsSeed(e.target.value)}
                  placeholder="Random"
                  className="w-24 px-2 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-mono text-slate-900 dark:text-[#DCE2DC]"
                />
              </div>
            </div>
          </details>

          <button
            type="button"
            disabled={!ttsScript.trim() || ttsBusy}
            onClick={() => void handleGenerateTts()}
            className={`w-full py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            {ttsBusy ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Synthesizing Voice...</span>
              </>
            ) : (
              <>
                <Sparkles size={13} />
                <span>Generate Voice Take</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* ==================== COLLAPSIBLE SECTION 1: AUDIO SLOTS ==================== */}
      <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
        <button
          type="button"
          onClick={() => setAudioSectionOpen((o) => !o)}
          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left bg-[#DCE3DA]/70 dark:bg-[#121613]"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#DCE2DC]">
            {audioSectionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <FileAudio size={12} className="text-[#856A28] dark:text-[#DEC37E]" />
            <span>{audioSectionTitle}</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-mono font-extrabold text-[#856A28] dark:text-[#DEC37E]">
            {visibleTakes.filter((t) => Boolean(t.audioClipId)).length}
          </span>
        </button>

        {audioSectionOpen && (
          <div className="p-2 space-y-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
            {allTakes.length > visibleTakes.length && (
              <div className="flex items-center justify-between text-[10px] px-0.5">
                <span className="text-slate-600 dark:text-[#9AA39C]">
                  Showing {mode.toUpperCase()} takes
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllSources((s) => !s)}
                  className="font-bold text-[#856A28] dark:text-[#DEC37E] hover:underline"
                >
                  {showAllSources ? 'Filter current mode' : `Show all (${allTakes.length})`}
                </button>
              </div>
            )}

            {visibleTakes.filter((t) => Boolean(t.audioClipId)).length === 0 ? (
              <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] px-1 py-1">
                {mode === 'record'
                  ? 'Hit Record Voice above to capture your first take.'
                  : mode === 'upload'
                  ? 'Upload an audio file above to create a voice slot.'
                  : 'Write a script and click Generate Voice Take above.'}
              </div>
            ) : (
              visibleTakes
                .filter((t) => Boolean(t.audioClipId))
                .map((take) => {
                  const isPlaying = playingTakeId === take.id;
                  const isTranscribing = transcribingTakeId === take.id;
                  const isInserting = insertingTakeId === take.id;
                  return (
                    <div
                      key={take.id}
                      onClick={() => setSelectedTakeId(take.id)}
                      className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                        selectedTakeId === take.id
                          ? 'bg-[#DEC37E]/15 border-[#DEC37E]'
                          : 'bg-[#DCE3DA]/65 dark:bg-[#0E110F] border-[#BAC4BB] dark:border-[#2C352F]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label="Voice take name"
                          value={take.name}
                          onChange={(e) => handleRenameTake(take.id, e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-transparent hover:bg-black/10 focus:bg-black/15 text-[11px] font-extrabold text-slate-900 dark:text-[#DCE2DC] focus:outline-none"
                        />
                        <span className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C] shrink-0">
                          {formatDuration(take.durationSec)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleTogglePlayTake(take);
                          }}
                          title={isPlaying ? 'Stop preview' : 'Play voice clip'}
                          className="p-1 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[#856A28] dark:text-[#DEC37E] hover:border-[#DEC37E]"
                        >
                          {isPlaying ? <Square size={10} /> : <Play size={10} />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTake(take.id);
                          }}
                          title="Delete take"
                          className="p-1 rounded text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A] dark:hover:text-[#D9888D]"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          disabled={isTranscribing}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleTranscribeTake(take);
                          }}
                          className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-50 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                        >
                          {isTranscribing ? (
                            <Loader2 size={10} className="animate-spin" />
                          ) : (
                            <Wand2 size={10} />
                          )}
                          <span>{take.transcript ? 'Re-Transcribe' : 'Transcribe'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isInserting}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleInsertTakeToTimeline(take, 'voiceOnly');
                          }}
                          className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-50 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                        >
                          <Plus size={10} />
                          <span>Insert Voice</span>
                        </button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}
      </div>

      {/* ==================== COLLAPSIBLE SECTION 2: TRANSCRIPTIONS ==================== */}
      <div className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden">
        <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-[#DCE3DA]/70 dark:bg-[#121613]">
          <button
            type="button"
            onClick={() => setTranscriptsSectionOpen((o) => !o)}
            className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-[#DCE2DC] flex-1 text-left"
          >
            {transcriptsSectionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <FileText size={12} className="text-[#5A8770] dark:text-[#8BB59D]" />
            <span>Transcriptions</span>
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddManualTranscript}
              title="Add dialogue text block"
              className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-extrabold text-slate-700 dark:text-[#DCE2DC] inline-flex items-center gap-0.5"
            >
              <Plus size={9} />
              <span>New</span>
            </button>
            <span className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-mono font-extrabold text-[#2D4F3E] dark:text-[#8BB59D]">
              {visibleTakes.length}
            </span>
          </div>
        </div>

        {transcriptsSectionOpen && (
          <div className="p-2 space-y-1.5 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
            {visibleTakes.length === 0 ? (
              <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] px-1 py-1">
                Transcribed or typed dialogue lines will appear here. Each dialogue line collapses to stay compact.
              </div>
            ) : (
              visibleTakes.map((take) => {
                const isOpen = expandedTranscriptIds[take.id] ?? false;
                const isInserting = insertingTakeId === take.id;
                const previewText = take.transcript.trim() || 'Click to add or transcribe dialogue...';
                return (
                  <div
                    key={`tr_${take.id}`}
                    className="rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden"
                  >
                    {/* Individually Collapsible Transcription Row Header */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTranscriptIds((prev) => ({
                          ...prev,
                          [take.id]: !isOpen,
                        }))
                      }
                      className="w-full px-2 py-1.5 flex items-center gap-1.5 text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      {isOpen ? (
                        <ChevronDown size={11} className="shrink-0 text-[#856A28] dark:text-[#DEC37E]" />
                      ) : (
                        <ChevronRight size={11} className="shrink-0 text-[#9AA39C]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-extrabold text-slate-900 dark:text-[#DCE2DC] truncate">
                          {take.name}
                        </div>
                        {!isOpen && (
                          <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                            {previewText}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-[#2D4F3E] dark:text-[#8BB59D] shrink-0">
                        {take.transcript.trim()
                          ? `${take.transcript.trim().split(/\s+/).length}w`
                          : 'Empty'}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-2 pb-2 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] space-y-2">
                        <textarea
                          rows={3}
                          value={take.transcript}
                          onChange={(e) =>
                            handleUpdateTakeTranscript(take.id, e.target.value)
                          }
                          placeholder="Transcribed dialogue appears here — edit freely before converting to phonemes..."
                          className="w-full p-2 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] focus:border-[#DEC37E] focus:outline-none text-[11px] leading-relaxed text-slate-900 dark:text-[#DCE2DC] resize-y"
                        />

                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            disabled={!take.transcript.trim() || isInserting}
                            onClick={() =>
                              void handleInsertTakeToTimeline(take, 'phonemesOnly')
                            }
                            className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                          >
                            <Wand2 size={11} />
                            <span>Insert Dialogue &amp; Phonemes to Timeline</span>
                          </button>

                          {take.audioClipId && (
                            <button
                              type="button"
                              disabled={!take.transcript.trim() || isInserting}
                              onClick={() =>
                                void handleInsertTakeToTimeline(take, 'voiceAndPhonemes')
                              }
                              className={`w-full py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                            >
                              {isInserting ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Plus size={11} />
                              )}
                              <span>Insert Voice + Phoneme Lip-Sync at Playhead</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* ==================== PHASE 2: ON-TIMELINE SYNC & POLISH ==================== */}
      {(character.speechClips?.length ?? 0) > 0 && (
        <div
          className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#5A8770]/65 overflow-hidden"
          {...hoverBind('voiceSyncPolish')}
        >
          <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-[#DCE3DA]/70 dark:bg-[#121613]">
            <button
              type="button"
              onClick={() => setSyncPolishOpen((o) => !o)}
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D] flex-1 text-left"
            >
              {syncPolishOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <span>On-Timeline Sync</span>
            </button>
            <div className="flex items-center gap-1.5">
              {renderTipBtn('syncPolish', 'On-Timeline Sync')}
              <span className="px-1.5 py-0.5 rounded bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-mono font-extrabold text-[#2D4F3E] dark:text-[#8BB59D]">
                {character.speechClips!.length}
              </span>
            </div>
          </div>
          {openTip === 'syncPolish' && (
            <div className="px-2.5 py-2 bg-[#DCE3DA]/65 dark:bg-[#0E110F] border-t border-[#BAC4BB]/60 dark:border-[#2C352F] text-[10px] leading-relaxed text-slate-700 dark:text-[#C4CCC5]">
              Fine-tune lips on takes already placed on the timeline. Slide{' '}
              <strong>Offset (ms)</strong> negative (e.g. <strong>-40ms</strong>) so lips open
              slightly before sound hits, or tap <strong>Re-Align</strong> to re-snap words to the
              audio waveform.
            </div>
          )}
          {syncPolishOpen && (
            <div className="p-2 space-y-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]">
              {character.speechClips!.map((sc) => {
                const effectiveOffset =
                  sc.lipSyncOffsetMs ??
                  character.lipSyncProfile?.offsetMs ??
                  DEFAULT_CHARACTER_LIP_SYNC_PROFILE.offsetMs;
                const isRealigning = realigningClipId === sc.id;
                return (
                  <div
                    key={sc.id}
                    className="p-2 rounded-lg bg-[#DCE3DA]/65 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-[10px] font-extrabold text-slate-900 dark:text-[#DCE2DC] truncate">
                          {sc.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-600 dark:text-[#9AA39C]">
                          @{(sc.startTimeNorm * sceneDuration).toFixed(1)}s · {sc.durationSec.toFixed(1)}s · {sc.words.length}w
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateTimelineSpeechClip(sc.id, { muted: !sc.muted })
                          }
                          title={sc.muted ? 'Unmute audio' : 'Mute audio (keep lip-sync)'}
                          className={`p-1 rounded border ${
                            sc.muted
                              ? 'bg-[#B4535A]/20 border-[#B4535A]/60 text-[#9A3C42] dark:text-[#D9888D]'
                              : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] text-[#2D4F3E] dark:text-[#8BB59D]'
                          }`}
                        >
                          {sc.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                        </button>
                        <button
                          type="button"
                          disabled={isRealigning || !sc.dialogueText.trim()}
                          onClick={() => void handleRealignTimelineSpeechClip(sc)}
                          {...hoverBind('voiceRealignAudio')}
                          className={`px-1.5 py-1 rounded text-[10px] font-extrabold inline-flex items-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                          title="Re-snap words & syllables to this clip's audio waveform"
                        >
                          {isRealigning ? (
                            <Loader2 size={10} className="animate-spin" />
                          ) : (
                            <Wand2 size={10} className="text-[#856A28] dark:text-[#DEC37E]" />
                          )}
                          <span>Re-Align</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-0.5" {...hoverBind('voiceClipOffset')}>
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="text-slate-600 dark:text-[#9AA39C]">
                          Lip-Sync Offset
                        </span>
                        <span className="font-mono text-[#2D4F3E] dark:text-[#8BB59D]">
                          {effectiveOffset > 0 ? `+${effectiveOffset}` : effectiveOffset}ms
                          {sc.lipSyncOffsetMs === undefined ? ' (char default)' : ''}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-200}
                        max={200}
                        step={5}
                        value={effectiveOffset}
                        onChange={(e) =>
                          handleUpdateTimelineSpeechClip(sc.id, {
                            lipSyncOffsetMs: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#5A8770] cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

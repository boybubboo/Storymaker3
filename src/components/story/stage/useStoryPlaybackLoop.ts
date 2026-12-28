import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import type {
  StorySceneItem,
  StorySceneState,
  StorySpeechTrackClip,
  StoryViewAngle,
} from '../../../types/maker';
import { AudioEngine } from '../../../utils/audio/audio';
import type { JawCalibrationPreviewState } from '../rightPanel/StoryJawCalibrationBar';
import { clampNum } from '../storyHelpers';
import type { StorySeamLoopWindow } from '../StoryTimeline';
import type { StoryViewportActions } from '../StoryViewport3D';
import type { StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStoryPlaybackLoopArgs {
  sceneState: StorySceneState;
  isPlaying: boolean;
  isRecording: boolean;
  playhead: number;
  playheadRef: React.MutableRefObject<number>;
  seamLoopWindowRef: React.MutableRefObject<StorySeamLoopWindow | null>;
  activeAudioNodesRef: React.MutableRefObject<AudioBufferSourceNode[]>;
  triggeredAudioThisLoopRef: React.MutableRefObject<Set<string>>;
  viewportActionsRef: React.RefObject<StoryViewportActions | null>;
  stopAllSceneAudio: () => void;
  updateStoryScene: StoryUpdateSceneFn;
  handleApplyLookPreset: (presetId: string, recordUndo?: boolean) => void;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRecording: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveViewAngle: React.Dispatch<React.SetStateAction<StoryViewAngle | null>>;
  setCameraPoseDirty: React.Dispatch<React.SetStateAction<boolean>>;
  setJawCalibrationPreview: React.Dispatch<React.SetStateAction<JawCalibrationPreviewState | null>>;
}

export function useStoryPlaybackLoop({
  sceneState,
  isPlaying,
  isRecording,
  playhead,
  playheadRef,
  seamLoopWindowRef,
  activeAudioNodesRef,
  triggeredAudioThisLoopRef,
  viewportActionsRef,
  stopAllSceneAudio,
  updateStoryScene,
  handleApplyLookPreset,
  setPlayhead,
  setIsPlaying,
  setIsRecording,
  setActiveViewAngle,
  setCameraPoseDirty,
  setJawCalibrationPreview,
}: UseStoryPlaybackLoopArgs) {
  const activeCameraIdRef = useRef(sceneState.activeCameraId);
  activeCameraIdRef.current = sceneState.activeCameraId;
  const lastCueSyncPlayheadRef = useRef(playhead);

  const handleSelectActiveCamera = useCallback(
    (camId: string) => {
      setActiveViewAngle(null);
      lastCueSyncPlayheadRef.current = playheadRef.current;
      activeCameraIdRef.current = camId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
      updateStoryScene(
        (prev) => (prev.activeCameraId === camId ? prev : { ...prev, activeCameraId: camId }),
        false
      );
    },
    [playheadRef, setActiveViewAngle, setCameraPoseDirty, updateStoryScene, viewportActionsRef]
  );

  // Timeline playback loop + multi-track audio triggers + Camera/Look Cues
  useEffect(() => {
    if (!isPlaying) {
      stopAllSceneAudio();
      return;
    }
    setJawCalibrationPreview(null);

    let active = true;
    let rafId = 0;
    let lastTs = performance.now();
    let curNorm = playheadRef.current;

    const triggerAudioItem = async (item: StorySceneItem) => {
      if (!item.audioClipId || !item.visible) return;
      const res = await AudioEngine.getClipBuffer(item.audioClipId);
      if (!active || !res.buffer) return;
      const ctx = AudioEngine.getContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = clampNum(item.volume, 0, 1);
      src.buffer = res.buffer;
      src.connect(gain);
      gain.connect(ctx.destination);

      const trimStart = clampNum(item.clipTrimStart ?? 0, 0, 0.85);
      const offsetSec = trimStart * res.buffer.duration;
      const playDurSec = Math.max(0.05, item.clipDuration * sceneState.duration);
      src.loop = Boolean(item.loop);
      if (src.loop) {
        src.start(0, offsetSec);
      } else {
        const remaining = Math.max(0.05, res.buffer.duration - offsetSec);
        src.start(0, offsetSec, Math.min(playDurSec, remaining));
      }
      activeAudioNodesRef.current.push(src);
    };

    const triggerSpeechClipAudio = async (
      clip: StorySpeechTrackClip,
      initialOffsetSec = 0
    ) => {
      if (!clip.audioClipId || clip.muted) return;
      const res = await AudioEngine.getClipBuffer(clip.audioClipId);
      if (!active || !res.buffer) return;
      const ctx = AudioEngine.getContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const offset = clampNum(initialOffsetSec, 0, Math.max(0, res.buffer.duration - 0.02));
      const remaining = Math.max(
        0.04,
        Math.min(clip.durationSec - offset, res.buffer.duration - offset)
      );
      if (remaining <= 0.03) return;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = clampNum(clip.volume ?? 1, 0, 1);
      src.buffer = res.buffer;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0, offset, remaining);
      activeAudioNodesRef.current.push(src);
    };

    // If starting playback mid-way through any speech clip, start its audio at the exact playhead offset
    const startTimeSec = curNorm * Math.max(0.5, sceneState.duration);
    for (const item of sceneState.items) {
      if (!item.visible || item.kind !== 'character' || !item.speechClips?.length) continue;
      for (const sc of item.speechClips) {
        if (!sc.audioClipId || sc.muted) continue;
        const scStartSec =
          clampNum(sc.startTimeNorm, 0, 0.99) * Math.max(0.5, sceneState.duration);
        const scEndSec = scStartSec + Math.max(0.25, sc.durationSec);
        if (startTimeSec >= scStartSec && startTimeSec < scEndSec - 0.04) {
          const speechKey = `speechClip:${item.id}:${sc.id}`;
          triggeredAudioThisLoopRef.current.add(speechKey);
          void triggerSpeechClipAudio(sc, startTimeSec - scStartSec);
        }
      }
    }

    let smoothedDt = 1 / 60;
    let hasFirstTick = false;
    const step = (now: number) => {
      if (!active) return;
      if (!hasFirstTick) {
        hasFirstTick = true;
        lastTs = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const rawDt = Math.max(0.001, (now - lastTs) / 1000);
      lastTs = now;
      // Gently damp sudden frame hitches (e.g. shader compile / GC pause) while staying frame-accurate
      const clampedDt = Math.min(0.045, rawDt);
      smoothedDt = rawDt > 0.05 ? smoothedDt * 0.65 + clampedDt * 0.35 : clampedDt;
      const dt = smoothedDt;
      const dur = Math.max(0.5, sceneState.duration);
      const prevNorm = curNorm;
      const activeSeam = !isRecording ? seamLoopWindowRef.current : null;
      const playbackRate = activeSeam ? activeSeam.speed : 1;
      let nextNorm = curNorm + (dt * playbackRate) / dur;

      if (activeSeam) {
        if (nextNorm < activeSeam.startNorm || nextNorm >= activeSeam.endNorm) {
          nextNorm = activeSeam.startNorm;
        }
      } else if (nextNorm >= 1) {
        if (sceneState.loop && !isRecording) {
          nextNorm = nextNorm % 1;
          stopAllSceneAudio();
          triggeredAudioThisLoopRef.current.clear();
        } else {
          nextNorm = 1;
          curNorm = 1;
          setPlayhead(1);
          setIsPlaying(false);
          if (isRecording) setIsRecording(false);
          return;
        }
      }

      // Trigger Audio Clips & Character Speech Audio Clips (muted during slow-mo Seam Loop inspection)
      for (const item of activeSeam ? [] : sceneState.items) {
        if (!item.visible) continue;
        if (item.kind === 'audio' && item.audioClipId) {
          const already = triggeredAudioThisLoopRef.current.has(item.id);
          const crossedStart =
            (prevNorm <= item.clipStart && nextNorm >= item.clipStart) ||
            (nextNorm < prevNorm && item.clipStart <= nextNorm);
          if (!already && crossedStart) {
            triggeredAudioThisLoopRef.current.add(item.id);
            void triggerAudioItem(item);
          }
        } else if (item.kind === 'character') {
          if (item.speechClips && item.speechClips.length > 0) {
            for (const sc of item.speechClips) {
              if (!sc.audioClipId || sc.muted) continue;
              const speechKey = `speechClip:${item.id}:${sc.id}`;
              const already = triggeredAudioThisLoopRef.current.has(speechKey);
              const scStart = clampNum(sc.startTimeNorm, 0, 0.99);
              const crossedStart =
                (prevNorm <= scStart && nextNorm >= scStart) ||
                (nextNorm < prevNorm && scStart <= nextNorm);
              if (!already && crossedStart) {
                triggeredAudioThisLoopRef.current.add(speechKey);
                void triggerSpeechClipAudio(sc, 0);
              }
            }
          } else if (item.speechAudioClipId) {
            const speechKey = `speech:${item.id}`;
            const already = triggeredAudioThisLoopRef.current.has(speechKey);
            const diagStart = clampNum(item.dialogueStartNorm ?? 0.04, 0, 0.94);
            const crossedStart =
              (prevNorm <= diagStart && nextNorm >= diagStart) ||
              (nextNorm < prevNorm && diagStart <= nextNorm);
            if (!already && crossedStart) {
              triggeredAudioThisLoopRef.current.add(speechKey);
              void triggerAudioItem({
                ...item,
                audioClipId: item.speechAudioClipId,
                loop: false,
                clipTrimStart: 0,
                clipDuration: item.dialogueDurationNorm ?? 0.5,
              });
            }
          }
        }
      }

      // Evaluate Camera & Look Cues (handle crossing, loop wrap, and t=0 start cleanly)
      const camCues = (sceneState.cameraLookCues ?? [])
        .filter((c) => c.kind === 'camera' && c.cameraId)
        .sort((a, b) => a.time - b.time);
      if (camCues.length > 0 && activeCameraIdRef.current !== 'studio') {
        let desiredCamId: string | null = null;
        for (const c of camCues) {
          if (c.time <= nextNorm + 0.0005) desiredCamId = c.cameraId!;
        }
        if (desiredCamId && desiredCamId !== activeCameraIdRef.current) {
          activeCameraIdRef.current = desiredCamId;
          updateStoryScene(
            (prev) =>
              prev.activeCameraId === desiredCamId ? prev : { ...prev, activeCameraId: desiredCamId! },
            false
          );
        }
      }
      for (const cue of sceneState.cameraLookCues ?? []) {
        const crossed =
          (prevNorm < cue.time && nextNorm >= cue.time) ||
          (nextNorm < prevNorm && cue.time <= nextNorm);
        if (!crossed) continue;
        if (cue.kind === 'look' && cue.lookPresetId) {
          handleApplyLookPreset(cue.lookPresetId, false);
        }
      }

      curNorm = nextNorm;
      setPlayhead(nextNorm);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stopAllSceneAudio();
    };
  }, [
    activeAudioNodesRef,
    handleApplyLookPreset,
    isPlaying,
    isRecording,
    playheadRef,
    sceneState.cameraLookCues,
    sceneState.duration,
    sceneState.items,
    sceneState.loop,
    seamLoopWindowRef,
    setIsPlaying,
    setIsRecording,
    setJawCalibrationPreview,
    setPlayhead,
    stopAllSceneAudio,
    triggeredAudioThisLoopRef,
    updateStoryScene,
  ]);

  // Sync director camera cuts ONLY when scrubbing the playhead (never override manual camera switching!)
  useEffect(() => {
    const playheadMoved = Math.abs(playhead - lastCueSyncPlayheadRef.current) > 0.0005;
    if (!playheadMoved) return;
    lastCueSyncPlayheadRef.current = playhead;
    if (isPlaying || activeCameraIdRef.current === 'studio') return;
    const camCues = (sceneState.cameraLookCues ?? [])
      .filter((c) => c.kind === 'camera' && c.cameraId)
      .sort((a, b) => a.time - b.time);
    if (camCues.length === 0) return;
    let desiredCamId: string | null = null;
    for (const c of camCues) {
      if (c.time <= playhead + 0.0005) desiredCamId = c.cameraId!;
    }
    if (desiredCamId && desiredCamId !== activeCameraIdRef.current) {
      activeCameraIdRef.current = desiredCamId;
      updateStoryScene(
        (prev) =>
          prev.activeCameraId === desiredCamId ? prev : { ...prev, activeCameraId: desiredCamId! },
        false
      );
    }
  }, [playhead, isPlaying, sceneState.cameraLookCues, updateStoryScene]);

  return {
    activeCameraIdRef,
    lastCueSyncPlayheadRef,
    handleSelectActiveCamera,
  };
}

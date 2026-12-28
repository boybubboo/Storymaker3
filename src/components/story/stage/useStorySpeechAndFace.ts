import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeEnvelope,
  type DialogueWord,
  type MouthShape,
} from '../../../three/animation/voiceDirector';
import type {
  StoryLeftTab,
  StorySceneItem,
  StorySceneKeyframe,
  StorySceneState,
  StorySpeechTrackClip,
  StoryVoiceSourceKind,
} from '../../../types/maker';
import { AudioEngine } from '../../../utils/audio/audio';
import type { StoryFaceRegion } from '../leftPanel/StoryFaceMannequinPicker';
import type { StoryAnimateSubTab } from '../leftPanel/StoryLeftAnimateTab';
import {
  buildCharacterPhonemeLibrary,
  buildDialoguePerformanceTrack,
  clampNum,
  estimateDialogueDurationSec,
  evaluateDialoguePerformanceAtSec,
  type StoryModifyContext,
} from '../storyHelpers';
import { commitLayerPatchToItem, getActiveTargetLayer } from '../storyLayerCurveHelpers';
import {
  buildVocalReactionsForClip,
  deleteSpeechPhonemeChip,
  generateVocalReactionKeyframes,
  playStoryAudioScrubGrain,
  splitSpeechPhonemeChip,
} from '../storySpeechEnhancements';
import { upsertKeyframeIntoList, type StoryUpdateSceneFn } from './storyStageHelpers';

export interface UseStorySpeechAndFaceArgs {
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  isRecording: boolean;
  audioScrubEnabled: boolean;
  modifyContext: StoryModifyContext;
  playheadRef: React.RefObject<number>;
  updateStoryScene: StoryUpdateSceneFn;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setLeftTab: React.Dispatch<React.SetStateAction<StoryLeftTab>>;
  setAnimateSubTab: React.Dispatch<React.SetStateAction<StoryAnimateSubTab>>;
  setModifyContext: React.Dispatch<React.SetStateAction<StoryModifyContext>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
}

export function useStorySpeechAndFace({
  sceneState,
  activeCharacter,
  isRecording,
  audioScrubEnabled,
  modifyContext,
  playheadRef,
  updateStoryScene,
  setSelectedIds,
  setLeftTab,
  setAnimateSubTab,
  setModifyContext,
  setIsPlaying,
  setPlayhead,
}: UseStorySpeechAndFaceArgs) {
  const [selectedFaceRegion, setSelectedFaceRegion] = useState<StoryFaceRegion | null>(null);
  const [isExpressionPresetMode, setIsExpressionPresetMode] = useState<boolean>(false);
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [speakingTargetId, setSpeakingTargetId] = useState<string | null>(null);
  const [speakingMouth, setSpeakingMouth] = useState<Partial<MouthShape> | null>(null);
  const [speakingMeta, setSpeakingMeta] = useState<{
    energy: number;
    headPitchMod: number;
    headYawMod: number;
    headRollMod: number;
    browRaiseMod: number;
  } | null>(null);

  const speechAudioRef = useRef<AudioBufferSourceNode | null>(null);
  const speechTimerRef = useRef<number | null>(null);

  const stopSpeechPreview = useCallback(() => {
    if (speechTimerRef.current !== null) {
      window.clearInterval(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    if (speechAudioRef.current) {
      try {
        speechAudioRef.current.stop();
      } catch {
        // ignore
      }
      speechAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeakingPreview(false);
    setSpeakingTargetId(null);
    setSpeakingMouth(null);
    setSpeakingMeta(null);
  }, []);

  useEffect(
    () => () => {
      stopSpeechPreview();
    },
    [stopSpeechPreview]
  );

  // Speech / Audio Preview driver (timed word lip-sync + audio envelope head/brow acting)
  const handlePreviewSpeech = useCallback(async () => {
    if (isSpeakingPreview) {
      stopSpeechPreview();
      return;
    }
    if (!activeCharacter) return;
    const targetId = activeCharacter.id;
    const text = activeCharacter.dialogueText?.trim() ?? '';
    const clipId = activeCharacter.speechAudioClipId;
    if (!text && !clipId) return;

    setIsSpeakingPreview(true);
    setSpeakingTargetId(targetId);

    const startPerformanceLoop = (durationMs: number, audioEnv?: Float32Array) => {
      const durationSec = Math.max(0.4, durationMs / 1000);
      const effectiveText = text || 'oh ah m ba la oo ee';
      const track = buildDialoguePerformanceTrack(effectiveText, durationSec, audioEnv);
      const startedAt = performance.now();

      const applyFrame = () => {
        const elapsedSec = (performance.now() - startedAt) / 1000;
        const evalPerf = evaluateDialoguePerformanceAtSec(
          track,
          elapsedSec,
          audioEnv,
          sceneState.customVisemeOverrides
        );
        setSpeakingMouth(evalPerf.mouth);
        setSpeakingMeta({
          energy: evalPerf.energy,
          headPitchMod: evalPerf.headPitchMod,
          headYawMod: evalPerf.headYawMod,
          headRollMod: evalPerf.headRollMod,
          browRaiseMod: evalPerf.browRaiseMod,
        });
        if (elapsedSec * 1000 >= durationMs) {
          stopSpeechPreview();
        }
      };
      applyFrame();
      speechTimerRef.current = window.setInterval(applyFrame, 33);
    };

    if (clipId) {
      const res = await AudioEngine.getClipBuffer(clipId);
      if (res.buffer) {
        const ctx = AudioEngine.getContext();
        if (ctx) {
          if (ctx.state === 'suspended') await ctx.resume();
          const chData = res.buffer.getChannelData(0);
          const audioEnv = computeEnvelope(chData, res.buffer.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = res.buffer;
          src.connect(ctx.destination);
          src.onended = () => stopSpeechPreview();
          src.start(0);
          speechAudioRef.current = src;
          startPerformanceLoop(Math.max(400, res.buffer.duration * 1000), audioEnv);
          return;
        }
      }
    }

    const estMs = Math.max(900, estimateDialogueDurationSec(text) * 1000);
    if (text && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.onend = () => stopSpeechPreview();
        utter.onerror = () => stopSpeechPreview();
        window.speechSynthesis.speak(utter);
        startPerformanceLoop(estMs);
        return;
      } catch {
        // fallback timer below
      }
    }

    startPerformanceLoop(estMs);
  }, [activeCharacter, isSpeakingPreview, sceneState.customVisemeOverrides, stopSpeechPreview]);

  // Voice Studio & Timeline Lip-Sync Clip Handlers
  const handleOpenVoiceStudio = useCallback(
    (mode: StoryVoiceSourceKind, charId: string) => {
      setSelectedIds([charId]);
      setLeftTab('animate');
      setAnimateSubTab('face');
      setModifyContext({ kind: 'voiceStudio', mode, characterId: charId });
    },
    [setAnimateSubTab, setLeftTab, setModifyContext, setSelectedIds]
  );

  const handleInsertSpeechClip = useCallback(
    (
      charId: string,
      clip: StorySpeechTrackClip,
      insertMode: 'voiceOnly' | 'phonemesOnly' | 'voiceAndPhonemes',
      options?: { autoReactFace?: boolean; audioEnv?: Float32Array | null }
    ) => {
      updateStoryScene(
        (prev) => {
          const curDur = Math.max(1, prev.duration);
          const startSec = clampNum(clip.startTimeNorm, 0, 0.98) * curDur;
          const endSec = startSec + Math.max(0.3, clip.durationSec);
          const nextDuration = endSec > curDur ? Math.ceil(endSec + 0.5) : curDur;
          const adjustedStartNorm = clampNum(startSec / nextDuration, 0, 0.98);
          const placedClip: StorySpeechTrackClip = {
            ...clip,
            startTimeNorm: adjustedStartNorm,
          };

          let addedReactions = false;

          const items = prev.items.map((it) => {
            if (it.id !== charId) return it;
            const existing = [...(it.speechClips ?? [])];
            let effectiveClip = placedClip;
            let nextClips: StorySpeechTrackClip[];

            // If inserting phonemes right where a voice-only clip sits, merge them neatly!
            if (insertMode === 'phonemesOnly') {
              const mergeIdx = existing.findIndex(
                (c) =>
                  c.audioClipId &&
                  c.words.length === 0 &&
                  Math.abs(c.startTimeNorm * curDur - startSec) < 0.45
              );
              if (mergeIdx >= 0) {
                const target = existing[mergeIdx];
                effectiveClip = {
                  ...target,
                  startTimeNorm: clampNum((target.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                  dialogueText: placedClip.dialogueText,
                  words: placedClip.words,
                  durationSec: Math.max(target.durationSec, placedClip.durationSec),
                };
                existing[mergeIdx] = effectiveClip;
                nextClips = existing;
              } else {
                const rescaled =
                  nextDuration !== curDur
                    ? existing.map((c) => ({
                        ...c,
                        startTimeNorm: clampNum((c.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                      }))
                    : existing;
                nextClips = [...rescaled, placedClip];
              }
            } else {
              // If scene duration expanded, rescale existing clip startTimeNorm so they stay at exact timestamps
              const rescaled =
                nextDuration !== curDur
                  ? existing.map((c) => ({
                      ...c,
                      startTimeNorm: clampNum((c.startTimeNorm * curDur) / nextDuration, 0, 0.98),
                    }))
                  : existing;
              nextClips = [...rescaled, placedClip];
            }

            let updatedItem: StorySceneItem = {
              ...it,
              speechClips: nextClips,
            };

            if (options?.autoReactFace) {
              const reactKfs = generateVocalReactionKeyframes({
                clip: effectiveClip,
                sceneDurationSec: nextDuration,
                audioEnv: options.audioEnv,
                baseExpressionId: it.expressionId ?? 'neutral',
                baseFaceParams: it.faceParams,
                baseHeadPose: it.faceHeadPose,
              });
              if (reactKfs.length > 0) {
                addedReactions = true;
                const activeLayer = getActiveTargetLayer(updatedItem);
                const prefix = `kf_vreact_${effectiveClip.id}_`;
                const kept = (activeLayer.keyframes ?? []).filter(
                  (k) => !k.id.startsWith(prefix)
                );
                const mergedKfs = [...kept, ...reactKfs].sort((a, b) => a.time - b.time);
                updatedItem = commitLayerPatchToItem(updatedItem, activeLayer.id, (layer) => ({
                  ...layer,
                  keyframes: mergedKfs,
                }));
              }
            }

            return updatedItem;
          });

          return {
            ...prev,
            duration: nextDuration,
            timelineVisibleTracks: {
              ...(prev.timelineVisibleTracks ?? {}),
              audio: true,
              ...(addedReactions ? { emotions: true } : {}),
            },
            items,
          };
        },
        {
          label:
            insertMode === 'voiceOnly'
              ? 'Insert Voice to Timeline'
              : insertMode === 'phonemesOnly'
              ? 'Insert Phonemes to Timeline'
              : 'Insert Voice & Lip-Sync',
        }
      );
    },
    [updateStoryScene]
  );

  const handleMoveSpeechClip = useCallback(
    (charId: string, clipId: string, nextStartNorm: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id === clipId
                      ? { ...sc, startTimeNorm: clampNum(nextStartNorm, 0, 0.98) }
                      : sc
                  ),
                }
          ),
        }),
        { label: 'Move Speech Clip', coalesceKey: `story:speechMove:${clipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateSpeechClipWords = useCallback(
    (charId: string, clipId: string, nextWords: DialogueWord[]) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id === clipId ? { ...sc, words: nextWords } : sc
                  ),
                }
          ),
        }),
        { label: 'Re-Time Speech Words & Phonemes', coalesceKey: `story:speechTiming:${clipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleGenerateSpeechClipReactions = useCallback(
    (charId: string, clipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      if (!charItem || !clip) return;

      void buildVocalReactionsForClip({
        clip,
        sceneDurationSec: Math.max(0.5, sceneState.duration),
        baseExpressionId: charItem.expressionId ?? 'neutral',
        baseFaceParams: charItem.faceParams,
        baseHeadPose: charItem.faceHeadPose,
      }).then((reactKfs) => {
        if (reactKfs.length === 0) return;
        updateStoryScene(
          (prev) => ({
            ...prev,
            timelineVisibleTracks: {
              ...(prev.timelineVisibleTracks ?? {}),
              emotions: true,
            },
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const activeLayer = getActiveTargetLayer(it);
              const prefix = `kf_vreact_${clipId}_`;
              const kept = (activeLayer.keyframes ?? []).filter((k) => !k.id.startsWith(prefix));
              const mergedKfs = [...kept, ...reactKfs].sort((a, b) => a.time - b.time);
              return commitLayerPatchToItem(it, activeLayer.id, (layer) => ({
                ...layer,
                keyframes: mergedKfs,
              }));
            }),
          }),
          { label: 'Auto-Generate Vocal Expressions' }
        );
      });
    },
    [sceneState.duration, sceneState.items, updateStoryScene]
  );

  const handleApplyCharacterExpression = useCallback(
    (charId: string, expressionId: string) => {
      stopSpeechPreview();
      setSelectedFaceRegion(null);
      setIsExpressionPresetMode(true);
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const activeLayer = getActiveTargetLayer(it);
            const updatedBase = activeLayer.isBase
              ? { ...it, expressionId, visemeId: 'rest', faceParams: undefined }
              : { ...it, expressionId, visemeId: 'rest' };
            return commitLayerPatchToItem(updatedBase, activeLayer.id, (layer) => {
              const hasFaceKfs = layer.keyframes.some(
                (k) =>
                  k.kind === 'face' ||
                  Boolean(k.expressionId) ||
                  Boolean(k.faceParams) ||
                  Boolean(k.visemeId) ||
                  Boolean(k.mouthShape)
              );
              const nextLayer = {
                ...layer,
                expressionId,
                visemeId: 'rest',
                faceParams: undefined,
              };
              if (prev.autoKey || isRecording || hasFaceKfs) {
                nextLayer.keyframes = upsertKeyframeIntoList(
                  layer.keyframes,
                  {
                    position: layer.isBase ? it.position : [0, 0, 0],
                    rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                    scale: layer.isBase ? it.scale : [1, 1, 1],
                    puppetPose: layer.puppetPose,
                    handPoses: layer.handPoses,
                    expressionId,
                    visemeId: 'rest',
                    faceParams: undefined,
                  },
                  'face',
                  tNow,
                  0.025
                );
              }
              return nextLayer;
            });
          }),
        }),
        { label: `Set Expression: ${expressionId}` }
      );
      setSelectedIds([charId]);
      if (modifyContext?.kind === 'viseme') {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [
      isRecording,
      modifyContext,
      playheadRef,
      setModifyContext,
      setSelectedIds,
      stopSpeechPreview,
      updateStoryScene,
    ]
  );

  const handleResetFaceToNeutral = useCallback(
    (charId: string) => {
      stopSpeechPreview();
      setSelectedFaceRegion(null);
      setIsExpressionPresetMode(true);
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const isOpenMouthOverride = (ov?: Partial<MouthShape>) =>
        Boolean(ov && ((ov.openAh ?? 0) > 0.02 || (ov.jawBoneAmount ?? 0) > 0.02));
      updateStoryScene(
        (prev) => {
          const nextSceneVisemes = { ...(prev.customVisemeOverrides ?? {}) };
          if (isOpenMouthOverride(nextSceneVisemes.rest)) {
            delete nextSceneVisemes.rest;
          }
          return {
            ...prev,
            customVisemeOverrides: nextSceneVisemes,
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const noSpeech = (it.speechClips?.length ?? 0) === 0;
              const nextCharDefs = it.characterVisemeDefaults
                ? { ...it.characterVisemeDefaults }
                : undefined;
              if (nextCharDefs && isOpenMouthOverride(nextCharDefs.rest)) {
                delete nextCharDefs.rest;
              }
              const stripFaceFields = (k: StorySceneKeyframe): StorySceneKeyframe => {
                const copy = { ...k };
                delete copy.expressionId;
                delete copy.faceParams;
                delete copy.mouthShape;
                delete copy.faceHeadPose;
                copy.visemeId = 'rest';
                return copy;
              };
              const resetKfs = (list: StorySceneKeyframe[]) => {
                if (noSpeech) {
                  return list
                    .filter((k) => k.kind !== 'face')
                    .map(stripFaceFields);
                }
                const cleaned = list.map((k) => {
                  if (Math.abs(k.time - tNow) <= 0.03 || k.visemeId || k.mouthShape) {
                    const copy = { ...k };
                    delete copy.mouthShape;
                    if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                    return copy;
                  }
                  return k;
                });
                return upsertKeyframeIntoList(
                  cleaned,
                  {
                    position: it.position,
                    rotationDeg: it.rotationDeg,
                    scale: it.scale,
                    puppetPose: it.puppetPose,
                    handPoses: it.handPoses,
                    expressionId: 'neutral',
                    visemeId: 'rest',
                    faceParams: undefined,
                    faceHeadPose: undefined,
                  },
                  'face',
                  tNow,
                  0.025
                );
              };
              const nextLayers = (it.animationLayers ?? []).map((layer) => ({
                ...layer,
                expressionId: 'neutral',
                visemeId: 'rest',
                faceParams: undefined,
                faceHeadPose: undefined,
                keyframes: noSpeech
                  ? layer.keyframes.filter((k) => k.kind !== 'face').map(stripFaceFields)
                  : layer.isBase
                  ? resetKfs(layer.keyframes)
                  : layer.keyframes.map((k) => {
                      const copy = { ...k };
                      delete copy.mouthShape;
                      if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                      return copy;
                    }),
              }));
              return {
                ...it,
                expressionId: 'neutral',
                visemeId: 'rest',
                faceParams: undefined,
                faceHeadPose: undefined,
                ...(nextCharDefs ? { characterVisemeDefaults: nextCharDefs } : {}),
                keyframes: resetKfs(it.keyframes ?? []),
                animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
              };
            }),
          };
        },
        { label: 'Reset Face to Neutral' }
      );
      setSelectedIds([charId]);
      if (modifyContext?.kind === 'viseme') {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [modifyContext, playheadRef, setModifyContext, setSelectedIds, stopSpeechPreview, updateStoryScene]
  );

  const handleDeleteSpeechClip = useCallback(
    (charId: string, clipId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const remainingSpeech = (it.speechClips ?? []).filter((sc) => sc.id !== clipId);
            const noSpeechLeft = remainingSpeech.length === 0;
            const reactPrefix = `kf_vreact_${clipId}_`;
            const cleanKf = (k: StorySceneKeyframe): StorySceneKeyframe => {
              if (!noSpeechLeft) return k;
              const copy = { ...k };
              if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
              delete copy.mouthShape;
              return copy;
            };
            const nextLayers = (it.animationLayers ?? []).map((layer) => ({
              ...layer,
              ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
              keyframes: layer.keyframes
                .filter((k) => !k.id.startsWith(reactPrefix))
                .map(cleanKf),
            }));
            return {
              ...it,
              speechClips: remainingSpeech,
              ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
              keyframes: (it.keyframes ?? [])
                .filter((k) => !k.id.startsWith(reactPrefix))
                .map(cleanKf),
              animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
            };
          }),
        }),
        { label: 'Remove Speech Clip' }
      );
      if (modifyContext?.kind === 'viseme' && modifyContext.speechClipId === clipId) {
        setModifyContext({ kind: 'sceneItem', itemId: charId });
      }
    },
    [modifyContext, setModifyContext, updateStoryScene]
  );

  const handleSelectTimelinePhoneme = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      phonemeId: string,
      centerTimeNorm: number
    ) => {
      setIsPlaying(false);
      setPlayhead(centerTimeNorm);
      if (audioScrubEnabled) {
        playStoryAudioScrubGrain(sceneState, centerTimeNorm);
      }
      setSelectedIds([charId]);
      setLeftTab('animate');
      setAnimateSubTab('face');
      setModifyContext({
        kind: 'viseme',
        visemeId: phonemeId,
        characterId: charId,
        speechClipId: clipId,
        wordId,
        chipId,
      });
    },
    [
      audioScrubEnabled,
      sceneState,
      setAnimateSubTab,
      setIsPlaying,
      setLeftTab,
      setModifyContext,
      setPlayhead,
      setSelectedIds,
    ]
  );

  const handleUpdateTimelineChipPhoneme = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      nextPhonemeId: string
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId
                      ? sc
                      : {
                          ...sc,
                          words: sc.words.map((w) =>
                            w.id !== wordId
                              ? w
                              : {
                                  ...w,
                                  chips: w.chips.map((c) =>
                                    c.id !== chipId
                                      ? c
                                      : { ...c, phoneme: nextPhonemeId, custom: undefined }
                                  ),
                                }
                          ),
                        }
                  ),
                }
          ),
        }),
        { label: 'Change Timeline Phoneme' }
      );
      setModifyContext((prev) =>
        prev?.kind === 'viseme' && prev.chipId === chipId
          ? { ...prev, visemeId: nextPhonemeId }
          : prev
      );
    },
    [setModifyContext, updateStoryScene]
  );

  const handleUpdateTimelineChipShape = useCallback(
    (
      charId: string,
      clipId: string,
      wordId: string,
      chipId: string,
      patch: Partial<MouthShape>
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            const charLib = buildCharacterPhonemeLibrary(it, prev.customVisemeOverrides);
            return {
              ...it,
              speechClips: (it.speechClips ?? []).map((sc) =>
                sc.id !== clipId
                  ? sc
                  : {
                      ...sc,
                      words: sc.words.map((w) =>
                        w.id !== wordId
                          ? w
                          : {
                              ...w,
                              chips: w.chips.map((c) => {
                                if (c.id !== chipId) return c;
                                const baseShape =
                                  charLib.find((p) => p.id === c.phoneme)?.shape ??
                                  charLib[0].shape;
                                return {
                                  ...c,
                                  custom: {
                                    ...baseShape,
                                    ...(c.custom ?? {}),
                                    ...patch,
                                  },
                                };
                              }),
                            }
                      ),
                    }
              ),
            };
          }),
        }),
        { label: 'Edit Timeline Phoneme Mouth', coalesceKey: `story:chipShape:${chipId}` }
      );
    },
    [updateStoryScene]
  );

  const handleResetTimelineChipShape = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId
                      ? sc
                      : {
                          ...sc,
                          words: sc.words.map((w) =>
                            w.id !== wordId
                              ? w
                              : {
                                  ...w,
                                  chips: w.chips.map((c) =>
                                    c.id !== chipId ? c : { ...c, custom: undefined }
                                  ),
                                }
                          ),
                        }
                  ),
                }
          ),
        }),
        { label: 'Reset Timeline Phoneme Mouth' }
      );
    },
    [updateStoryScene]
  );

  const handleSplitTimelineChip = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      const word = clip?.words.find((w) => w.id === wordId);
      const chip = word?.chips.find((c) => c.id === chipId);
      if (!clip || !word || !chip) return;
      const res = splitSpeechPhonemeChip(clip.words, wordId, chipId);
      if (!res.newChipId) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId ? sc : { ...sc, words: res.words }
                  ),
                }
          ),
        }),
        { label: 'Split Timeline Phoneme' }
      );
      const dur = Math.max(0.5, sceneState.duration);
      const centerSec = word.start + res.centerFrac * Math.max(0.02, word.end - word.start);
      const centerNorm = clampNum(clip.startTimeNorm + centerSec / dur, 0, 1);
      handleSelectTimelinePhoneme(charId, clipId, wordId, res.newChipId, chip.phoneme, centerNorm);
    },
    [handleSelectTimelinePhoneme, sceneState.duration, sceneState.items, updateStoryScene]
  );

  const handleDeleteTimelineChip = useCallback(
    (charId: string, clipId: string, wordId: string, chipId: string) => {
      const charItem = sceneState.items.find((it) => it.id === charId);
      const clip = charItem?.speechClips?.find((sc) => sc.id === clipId);
      const word = clip?.words.find((w) => w.id === wordId);
      if (!clip || !word || word.chips.length <= 1) return;
      const res = deleteSpeechPhonemeChip(clip.words, wordId, chipId);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id !== charId
              ? it
              : {
                  ...it,
                  speechClips: (it.speechClips ?? []).map((sc) =>
                    sc.id !== clipId ? sc : { ...sc, words: res.words }
                  ),
                }
          ),
        }),
        { label: 'Delete Timeline Phoneme' }
      );
      if (res.fallbackChipId && res.fallbackPhoneme) {
        const dur = Math.max(0.5, sceneState.duration);
        const midSec = (word.start + word.end) * 0.5;
        handleSelectTimelinePhoneme(
          charId,
          clipId,
          wordId,
          res.fallbackChipId,
          res.fallbackPhoneme,
          clampNum(clip.startTimeNorm + midSec / dur, 0, 1)
        );
      }
    },
    [handleSelectTimelinePhoneme, sceneState.duration, sceneState.items, updateStoryScene]
  );

  return {
    selectedFaceRegion,
    setSelectedFaceRegion,
    isExpressionPresetMode,
    setIsExpressionPresetMode,
    isSpeakingPreview,
    speakingTargetId,
    speakingMouth,
    speakingMeta,
    stopSpeechPreview,
    handlePreviewSpeech,
    handleOpenVoiceStudio,
    handleInsertSpeechClip,
    handleMoveSpeechClip,
    handleUpdateSpeechClipWords,
    handleGenerateSpeechClipReactions,
    handleApplyCharacterExpression,
    handleResetFaceToNeutral,
    handleDeleteSpeechClip,
    handleSelectTimelinePhoneme,
    handleUpdateTimelineChipPhoneme,
    handleUpdateTimelineChipShape,
    handleResetTimelineChipShape,
    handleSplitTimelineChip,
    handleDeleteTimelineChip,
  };
}

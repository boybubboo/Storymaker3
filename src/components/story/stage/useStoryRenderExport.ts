import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  buildStoryExportFilename,
  createDefaultStoryRenderExport,
  downloadBlobUrl,
  getVideoBitrate,
  pickSupportedVideoMime,
  resolveExportRange,
  type StoryRenderExportSettings,
  type StoryRenderProgress,
  type StoryRenderResult,
  type StoryStillPreviewResult,
} from '../../../three/story/storyCinemaExport';
import type { StorySceneState } from '../../../types/maker';
import type { StoryViewportActions } from '../StoryViewport3D';

export interface UseStoryRenderExportArgs {
  sceneState: Pick<StorySceneState, 'activeCameraId' | 'cameras' | 'duration'>;
  viewportActionsRef: React.RefObject<StoryViewportActions | null>;
  playheadRef: React.RefObject<number>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setPlayhead: React.Dispatch<React.SetStateAction<number>>;
}

export function useStoryRenderExport({
  sceneState,
  viewportActionsRef,
  playheadRef,
  setIsPlaying,
  setPlayhead,
}: UseStoryRenderExportArgs) {
  const [renderExportSettings, setRenderExportSettings] = useState<StoryRenderExportSettings>(
    () => createDefaultStoryRenderExport()
  );
  const [stillPreview, setStillPreview] = useState<StoryStillPreviewResult | null>(null);
  const [isRenderingStill, setIsRenderingStill] = useState(false);
  const [renderProgress, setRenderProgress] = useState<StoryRenderProgress | null>(null);
  const [renderResult, setRenderResult] = useState<StoryRenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const cancelVideoRenderRef = useRef(false);
  const renderResultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    renderResultUrlRef.current = renderResult?.url ?? null;
  }, [renderResult]);

  useEffect(() => {
    return () => {
      cancelVideoRenderRef.current = true;
      if (renderResultUrlRef.current) {
        URL.revokeObjectURL(renderResultUrlRef.current);
      }
    };
  }, []);

  const handleUpdateRenderExportSettings = useCallback(
    (patch: Partial<StoryRenderExportSettings>) => {
      setRenderExportSettings((prev) => ({ ...prev, ...patch }));
      setRenderError(null);
    },
    []
  );

  const handleClearRenderResult = useCallback(() => {
    setRenderResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handlePreviewStill = useCallback(async () => {
    const actions = viewportActionsRef.current;
    if (!actions || isRenderingStill || renderProgress) return;
    setIsPlaying(false);
    setRenderError(null);
    setIsRenderingStill(true);
    try {
      const result = await actions.renderCinemaStill(renderExportSettings, playheadRef.current);
      if (!result) {
        setRenderError('Viewport is still warming up. Please try again in a moment.');
        return;
      }
      setStillPreview(result);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Failed to render still preview.');
    } finally {
      setIsRenderingStill(false);
    }
  }, [isRenderingStill, playheadRef, renderExportSettings, renderProgress, setIsPlaying, viewportActionsRef]);

  const handleCancelVideoRender = useCallback(() => {
    cancelVideoRenderRef.current = true;
  }, []);

  const handleStartVideoRender = useCallback(async () => {
    const actions = viewportActionsRef.current;
    if (!actions || isRenderingStill || renderProgress) return;

    setIsPlaying(false);
    setRenderError(null);
    cancelVideoRenderRef.current = false;

    const settings = renderExportSettings;
    const savedPlayhead = playheadRef.current;
    const clipDuration = Math.max(0.25, sceneState.duration || 5);
    const range = resolveExportRange(settings, clipDuration);
    const fps = settings.fps;
    const totalFrames = Math.max(1, Math.round(range.durationSec * fps));
    const dtSec = 1 / fps;
    const shutterSpanNorm = (dtSec * 0.5) / clipDuration;
    const startedAt = performance.now();

    const session = actions.beginOfflineRenderSession(settings);
    if (!session) {
      setRenderError('Viewport is busy or not ready yet. Please try again in a moment.');
      return;
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = session.width;
    exportCanvas.height = session.height;

    const baseTitle =
      sceneState.activeCameraId && sceneState.activeCameraId !== 'studio'
        ? sceneState.cameras.find((c) => c.id === sceneState.activeCameraId)?.name ?? 'story-movie'
        : 'story-movie';

    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;

    setRenderProgress({
      phase: 'preparing',
      currentFrame: 0,
      totalFrames,
      percent: 1,
      elapsedSec: 0,
      etaSec: 0,
      width: session.width,
      height: session.height,
    });

    try {
      if (settings.format === 'pngZip') {
        const zip = new JSZip();
        const folder = zip.folder('frames') ?? zip;
        const padLen = Math.max(4, String(totalFrames).length);

        for (let i = 0; i < totalFrames; i++) {
          if (cancelVideoRenderRef.current) break;
          const tSec = range.startSec + i * dtSec;
          const tNorm = Math.max(0, Math.min(1, tSec / clipDuration));

          await session.renderFrame({
            playheadNorm: tNorm,
            targetCanvas: exportCanvas,
            durationSec: clipDuration,
            dtSec,
            samples: settings.motionBlurSamples,
            shutterSpanNorm,
            warmupFrames: i === 0 ? 2 : 0,
            allowCameraBreath: true,
          });

          const blob = await new Promise<Blob | null>((resolve) =>
            exportCanvas.toBlob(resolve, 'image/png')
          );
          if (blob) {
            folder.file(`frame_${String(i + 1).padStart(padLen, '0')}.png`, blob);
          }

          const elapsedSec = (performance.now() - startedAt) / 1000;
          const avgPerFrame = elapsedSec / (i + 1);
          const etaSec = Math.max(0, avgPerFrame * (totalFrames - (i + 1)));
          setRenderProgress({
            phase: 'rendering',
            currentFrame: i + 1,
            totalFrames,
            percent: ((i + 1) / totalFrames) * 90,
            elapsedSec,
            etaSec,
            width: session.width,
            height: session.height,
          });
          setPlayhead(tNorm);
        }

        if (cancelVideoRenderRef.current) return;

        setRenderProgress({
          phase: 'zipping',
          currentFrame: totalFrames,
          totalFrames,
          percent: 94,
          elapsedSec: (performance.now() - startedAt) / 1000,
          etaSec: 0,
          width: session.width,
          height: session.height,
        });

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(zipBlob);
        const filename = buildStoryExportFilename(baseTitle, 'zip');
        setRenderResult((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            url,
            filename,
            format: 'pngZip',
            mimeType: 'application/zip',
            width: session.width,
            height: session.height,
            fps,
            frameCount: totalFrames,
            durationSec: range.durationSec,
            sizeBytes: zipBlob.size,
            elapsedSec: (performance.now() - startedAt) / 1000,
          };
        });
        downloadBlobUrl(url, filename);
      } else {
        const mimeInfo = pickSupportedVideoMime(settings.format);
        const bitrate = getVideoBitrate(settings.quality);

        // Zero-frame-drop captureStream(0) + manual requestFrame() per rendered frame
        stream = exportCanvas.captureStream(0);
        const videoTrack = stream.getVideoTracks()[0] as MediaStreamTrack & {
          requestFrame?: () => void;
        };
        const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';
        if (!supportsManualFrame) {
          stream.getTracks().forEach((t) => t.stop());
          stream = exportCanvas.captureStream(fps);
        }

        const chunks: Blob[] = [];
        try {
          recorder = new MediaRecorder(stream, {
            mimeType: mimeInfo.mimeType,
            videoBitsPerSecond: bitrate,
          });
        } catch {
          recorder = new MediaRecorder(stream);
        }

        const stoppedPromise = new Promise<void>((resolve) => {
          if (!recorder) return resolve();
          recorder.onstop = () => resolve();
        });

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.start(Math.max(100, Math.round(1000 / Math.max(1, fps))));

        for (let i = 0; i < totalFrames; i++) {
          if (cancelVideoRenderRef.current) break;
          const tSec = range.startSec + i * dtSec;
          const tNorm = Math.max(0, Math.min(1, tSec / clipDuration));

          await session.renderFrame({
            playheadNorm: tNorm,
            targetCanvas: exportCanvas,
            durationSec: clipDuration,
            dtSec,
            samples: settings.motionBlurSamples,
            shutterSpanNorm,
            warmupFrames: i === 0 ? 2 : 0,
            allowCameraBreath: true,
          });

          if (supportsManualFrame) {
            videoTrack.requestFrame?.();
            // Brief yield so the encoder consumes each frame cleanly without dropping
            await new Promise<void>((resolve) => setTimeout(resolve, Math.round(1000 / fps)));
          } else {
            await new Promise<void>((resolve) => setTimeout(resolve, Math.round(1000 / fps)));
          }

          const elapsedSec = (performance.now() - startedAt) / 1000;
          const avgPerFrame = elapsedSec / (i + 1);
          const etaSec = Math.max(0, avgPerFrame * (totalFrames - (i + 1)));
          setRenderProgress({
            phase: 'rendering',
            currentFrame: i + 1,
            totalFrames,
            percent: ((i + 1) / totalFrames) * 95,
            elapsedSec,
            etaSec,
            width: session.width,
            height: session.height,
          });
          setPlayhead(tNorm);
        }

        setRenderProgress({
          phase: 'encoding',
          currentFrame: totalFrames,
          totalFrames,
          percent: 98,
          elapsedSec: (performance.now() - startedAt) / 1000,
          etaSec: 0,
          width: session.width,
          height: session.height,
        });

        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        await stoppedPromise;

        if (cancelVideoRenderRef.current) return;

        const outMime = recorder.mimeType || mimeInfo.mimeType;
        const blob = new Blob(chunks, { type: outMime });
        const url = URL.createObjectURL(blob);
        const filename = buildStoryExportFilename(baseTitle, mimeInfo.extension);
        setRenderResult((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            url,
            filename,
            format: mimeInfo.extension,
            mimeType: outMime,
            width: session.width,
            height: session.height,
            fps,
            frameCount: totalFrames,
            durationSec: range.durationSec,
            sizeBytes: blob.size,
            elapsedSec: (performance.now() - startedAt) / 1000,
            usedFallbackMime: mimeInfo.usedFallback,
          };
        });
        downloadBlobUrl(url, filename);
      }
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stream?.getTracks().forEach((t) => t.stop());
      session.dispose();
      setPlayhead(savedPlayhead);
      setRenderProgress(null);
      cancelVideoRenderRef.current = false;
    }
  }, [
    isRenderingStill,
    playheadRef,
    renderExportSettings,
    renderProgress,
    sceneState.activeCameraId,
    sceneState.cameras,
    sceneState.duration,
    setIsPlaying,
    setPlayhead,
    viewportActionsRef,
  ]);

  return {
    renderExportSettings,
    stillPreview,
    setStillPreview,
    isRenderingStill,
    renderProgress,
    renderResult,
    renderError,
    handleUpdateRenderExportSettings,
    handleClearRenderResult,
    handlePreviewStill,
    handleCancelVideoRender,
    handleStartVideoRender,
  };
}

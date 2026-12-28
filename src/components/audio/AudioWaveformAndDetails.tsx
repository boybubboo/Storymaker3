import React, { useCallback, useEffect, useRef } from 'react';
import { Disc3, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import type {
  AudioAssetKind,
  AudioCategory,
  AudioClipMeta,
  AudioFadeCurve,
} from '../../types/maker';
import { FieldLabel } from '../ui/MakerUI';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
} from '../world/DrawnWorldIcons';
import {
  AUDIO_BUCKETS,
  type AudioEditorDraft,
  categoriesForKind,
  colorForKind,
} from './audioStageHelpers';

interface AudioWaveformAndDetailsProps {
  theme: 'light' | 'dark' | string;
  selectedClip: AudioClipMeta;
  decodedBuffer: AudioBuffer | null;
  bufferLoading: boolean;
  bufferDuration: number;
  editedLengthSec: number;
  draft: AudioEditorDraft;
  setDraft: React.Dispatch<React.SetStateAction<AudioEditorDraft>>;
  beatGrid: { beats: number[]; downbeats: number[] };
  zoom: number;
  onChangeZoom: (z: number) => void;
  scrollFrac: number;
  onChangeScrollFrac: (s: number) => void;
  playheadSec: number;
  onChangePlayheadSec: (sec: number) => void;
  isAuditioning: boolean;
  showLoopControls: boolean;
  onPlayAudition: (fromLoopSeamTest: boolean) => void;
  onStopAudition: () => void;
  onZeroCrossingSnap: () => void;
  onResetDraft: () => void;
}

export const AudioWaveformAndDetails: React.FC<AudioWaveformAndDetailsProps> = ({
  theme,
  selectedClip,
  decodedBuffer,
  bufferLoading,
  bufferDuration,
  editedLengthSec,
  draft,
  setDraft,
  beatGrid,
  zoom,
  onChangeZoom,
  scrollFrac,
  onChangeScrollFrac,
  playheadSec,
  onChangePlayheadSec,
  isAuditioning,
  showLoopControls,
  onPlayAudition,
  onStopAudition,
  onZeroCrossingSnap,
  onResetDraft,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragHandleRef = useRef<'start' | 'end' | 'playhead' | null>(null);
  const draftColor = colorForKind(draft.kind);
  const draftCategories = categoriesForKind(draft.kind);

  // Draw High-DPI Waveform + Fades + Trim + Beat/Bar Grid
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const isDark = theme === 'dark';
    ctx.fillStyle = isDark ? '#0B1710' : '#EBF4E9';
    ctx.fillRect(0, 0, w, h);

    const totalDur = Math.max(0.05, bufferDuration);
    const visibleDur = totalDur / Math.max(1, zoom);
    const viewStart = Math.max(
      0,
      Math.min(totalDur - visibleDur, scrollFrac * (totalDur - visibleDur))
    );
    const viewEnd = Math.min(totalDur, viewStart + visibleDur);
    const timeToX = (t: number) =>
      ((t - viewStart) / Math.max(0.001, viewEnd - viewStart)) * w;

    const midY = h * 0.54;
    const waveHalfH = h * 0.37;
    ctx.strokeStyle = isDark ? 'rgba(156, 184, 165, 0.16)' : 'rgba(54, 91, 67, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Beat & Bar Gridlines (Music only)
    if (draft.kind === 'music' && draft.showBeatGrid && beatGrid.beats.length > 0) {
      const downbeatSet = new Set(beatGrid.downbeats.map((t) => t.toFixed(3)));
      for (const bt of beatGrid.beats) {
        if (bt < viewStart - 0.01 || bt > viewEnd + 0.01) continue;
        const x = timeToX(bt);
        const isBar = downbeatSet.has(bt.toFixed(3));
        ctx.strokeStyle = isBar
          ? isDark
            ? 'rgba(243, 196, 84, 0.38)'
            : 'rgba(184, 125, 20, 0.38)'
          : isDark
            ? 'rgba(156, 184, 165, 0.16)'
            : 'rgba(54, 91, 67, 0.15)';
        ctx.lineWidth = isBar ? 1.3 : 1;
        ctx.beginPath();
        ctx.moveTo(x, 18);
        ctx.lineTo(x, h);
        ctx.stroke();

        if (isBar) {
          const barIdx =
            beatGrid.downbeats.findIndex((d) => Math.abs(d - bt) < 0.015) + 1;
          if (barIdx > 0) {
            ctx.fillStyle = isDark ? '#F3C454' : '#B87D14';
            ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
            ctx.fillText(`B${barIdx}`, x + 3, 12);
          }
        }
      }
    }

    const barStep = 3;
    const barCount = Math.floor(w / barStep);
    const accent = colorForKind(draft.kind);
    const mutedBar = isDark ? 'rgba(156, 184, 165, 0.28)' : 'rgba(54, 91, 67, 0.25)';

    if (decodedBuffer) {
      const data = decodedBuffer.getChannelData(0);
      const sr = decodedBuffer.sampleRate;
      for (let i = 0; i < barCount; i++) {
        const t0 = viewStart + (i / barCount) * visibleDur;
        const t1 = viewStart + ((i + 1) / barCount) * visibleDur;
        const s0 = Math.max(0, Math.floor(t0 * sr));
        const s1 = Math.min(data.length, Math.max(s0 + 1, Math.floor(t1 * sr)));
        let peak = 0;
        const stride = Math.max(1, Math.floor((s1 - s0) / 32));
        for (let s = s0; s < s1; s += stride) {
          const v = Math.abs(data[s]);
          if (v > peak) peak = v;
        }
        const tMid = (t0 + t1) * 0.5;
        const inSelection = tMid >= draft.trimStartSec && tMid <= draft.trimEndSec;

        let envMult = 1;
        if (inSelection) {
          if (draft.fadeInSec > 0 && tMid - draft.trimStartSec < draft.fadeInSec) {
            const p = (tMid - draft.trimStartSec) / draft.fadeInSec;
            envMult *= draft.fadeCurve === 'linear' ? p : 0.5 - 0.5 * Math.cos(Math.PI * p);
          }
          if (draft.fadeOutSec > 0 && draft.trimEndSec - tMid < draft.fadeOutSec) {
            const p = (draft.trimEndSec - tMid) / draft.fadeOutSec;
            envMult *= draft.fadeCurve === 'linear' ? p : 0.5 - 0.5 * Math.cos(Math.PI * p);
          }
        }

        const amp = Math.max(1.5, Math.min(1, peak * draft.volume) * envMult * waveHalfH);
        ctx.fillStyle = inSelection ? accent : mutedBar;
        ctx.fillRect(i * barStep, midY - amp, 2, amp * 2);
      }
    } else if (selectedClip?.waveformPeaks?.length) {
      const peaks = selectedClip.waveformPeaks;
      for (let i = 0; i < barCount; i++) {
        const tMid = viewStart + ((i + 0.5) / barCount) * visibleDur;
        const idx = Math.min(peaks.length - 1, Math.floor((tMid / totalDur) * peaks.length));
        const inSelection = tMid >= draft.trimStartSec && tMid <= draft.trimEndSec;
        const amp = Math.max(2, peaks[idx] * waveHalfH);
        ctx.fillStyle = inSelection ? accent : mutedBar;
        ctx.fillRect(i * barStep, midY - amp, 2, amp * 2);
      }
    }

    const startX = timeToX(draft.trimStartSec);
    const endX = timeToX(draft.trimEndSec);
    ctx.fillStyle = isDark ? 'rgba(6, 14, 9, 0.62)' : 'rgba(209, 226, 206, 0.62)';
    if (startX > 0) ctx.fillRect(0, 0, Math.min(w, startX), h);
    if (endX < w) ctx.fillRect(Math.max(0, endX), 0, w - Math.max(0, endX), h);

    if (draft.fadeInSec > 0.01) {
      const fadeInEndX = timeToX(Math.min(draft.trimEndSec, draft.trimStartSec + draft.fadeInSec));
      ctx.strokeStyle = '#2BB673';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const steps = 16;
      for (let k = 0; k <= steps; k++) {
        const p = k / steps;
        const x = startX + (fadeInEndX - startX) * p;
        const env = draft.fadeCurve === 'linear' ? p : 0.5 - 0.5 * Math.cos(Math.PI * p);
        const topY = midY - waveHalfH * env;
        if (k === 0) ctx.moveTo(x, midY);
        else ctx.lineTo(x, topY);
      }
      ctx.stroke();
    }

    if (draft.fadeOutSec > 0.01) {
      const fadeOutStartX = timeToX(
        Math.max(draft.trimStartSec, draft.trimEndSec - draft.fadeOutSec)
      );
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const steps = 16;
      for (let k = 0; k <= steps; k++) {
        const p = k / steps;
        const x = fadeOutStartX + (endX - fadeOutStartX) * p;
        const env = draft.fadeCurve === 'linear' ? 1 - p : 0.5 + 0.5 * Math.cos(Math.PI * p);
        const topY = midY - waveHalfH * env;
        if (k === 0) ctx.moveTo(x, midY - waveHalfH);
        else ctx.lineTo(x, topY);
      }
      ctx.stroke();
    }

    const drawTrimHandle = (x: number, color: string, label: string) => {
      if (x < -12 || x > w + 12) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(x - 10, 0, 20, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, 11);
      ctx.textAlign = 'left';
    };
    drawTrimHandle(startX, '#2BB673', 'IN');
    drawTrimHandle(endX, '#F59E0B', 'OUT');

    const phX = timeToX(playheadSec);
    if (phX >= 0 && phX <= w) {
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(phX, 0);
      ctx.lineTo(phX, h);
      ctx.stroke();
    }

    ctx.restore();
  }, [
    decodedBuffer,
    selectedClip,
    bufferDuration,
    draft,
    beatGrid,
    zoom,
    scrollFrac,
    playheadSec,
    theme,
  ]);

  const xToTime = useCallback(
    (clientX: number): number => {
      const canvas = canvasRef.current;
      if (!canvas) return 0;
      const rect = canvas.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const totalDur = Math.max(0.05, bufferDuration);
      const visibleDur = totalDur / Math.max(1, zoom);
      const viewStart = Math.max(
        0,
        Math.min(totalDur - visibleDur, scrollFrac * (totalDur - visibleDur))
      );
      return Math.max(0, Math.min(totalDur, viewStart + frac * visibleDur));
    },
    [bufferDuration, zoom, scrollFrac]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const t = xToTime(e.clientX);
    const totalDur = Math.max(0.05, bufferDuration);
    const tol = (totalDur / Math.max(1, zoom)) * 0.03;

    if (Math.abs(t - draft.trimStartSec) <= tol) {
      dragHandleRef.current = 'start';
    } else if (Math.abs(t - draft.trimEndSec) <= tol) {
      dragHandleRef.current = 'end';
    } else {
      dragHandleRef.current = 'playhead';
      onChangePlayheadSec(t);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragHandleRef.current) return;
    const t = xToTime(e.clientX);
    if (dragHandleRef.current === 'start') {
      setDraft((prev) => ({
        ...prev,
        trimStartSec: Number(Math.max(0, Math.min(prev.trimEndSec - 0.05, t)).toFixed(3)),
      }));
    } else if (dragHandleRef.current === 'end') {
      setDraft((prev) => ({
        ...prev,
        trimEndSec: Number(
          Math.min(bufferDuration, Math.max(prev.trimStartSec + 0.05, t)).toFixed(3)
        ),
      }));
    } else {
      onChangePlayheadSec(t);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragHandleRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* Waveform Canvas & Transport */}
      <section className={`rounded-2xl p-3.5 space-y-3 ${EMBOSSED_PANEL_CLASS}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (isAuditioning ? onStopAudition() : onPlayAudition(false))}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                isAuditioning
                  ? 'bg-[#EF4444] border-[#7F1D1D] text-white font-extrabold hover:bg-[#DC2626]'
                  : EMBOSSED_TAB_GREEN
              }`}
            >
              {isAuditioning ? (
                <>
                  <Pause size={13} fill="currentColor" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play size={13} fill="currentColor" />
                  <span>Play</span>
                </>
              )}
            </button>

            {showLoopControls && (
              <button
                type="button"
                onClick={() => onPlayAudition(true)}
                title="Hear the end of your loop wrap seamlessly back to the start"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Disc3 size={13} className="text-[#F3C454]" />
                <span>Test Loop Seam</span>
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={draft.loop}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, loop: e.target.checked }))
                }
                className="accent-[#F3C454]"
              />
              <span>Loop</span>
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
            <span className="text-[#3C5C47] dark:text-[#A4BFA9]">Zoom {zoom}x</span>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={zoom}
              onChange={(e) => onChangeZoom(Number(e.target.value))}
              className="w-24 accent-[#F3C454]"
              aria-label="Waveform zoom"
            />
          </div>
        </div>

        {/* Interactive Waveform Canvas */}
        <div
          className="relative rounded-xl overflow-hidden border-[3px] bg-[#EBF4E9] dark:bg-[#0B1710]"
          style={{ borderColor: draftColor }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className="w-full h-44 block cursor-crosshair touch-none"
          />
          {bufferLoading && (
            <div className="absolute inset-0 bg-[#0A160E]/60 flex items-center justify-center text-xs font-bold text-white">
              Decoding waveform...
            </div>
          )}
        </div>

        {zoom > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#3C5C47] dark:text-[#A4BFA9] whitespace-nowrap">
              Pan View
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={scrollFrac}
              onChange={(e) => onChangeScrollFrac(Number(e.target.value))}
              className="flex-1 accent-[#F3C454]"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#3C5C47] dark:text-[#A4BFA9] tabular-nums">
          <span>Drag green IN / amber OUT handles to trim</span>
          <span>
            {playheadSec.toFixed(2)}s · {draft.trimStartSec.toFixed(2)}s →{' '}
            {draft.trimEndSec.toFixed(2)}s ({editedLengthSec.toFixed(2)}s)
          </span>
        </div>
      </section>

      {/* Contextual Trim & Details Card */}
      <section className={`rounded-2xl p-4 space-y-3.5 ${EMBOSSED_PANEL_CLASS}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          <div className="space-y-1">
            <FieldLabel text="Clip Name" />
            <input
              type="text"
              value={draft.name}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, name: e.target.value }))
              }
              className="w-full px-3 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] focus:outline-none focus:ring-2 focus:ring-[#F3C454]/60"
            />
          </div>

          <div className="space-y-1">
            <FieldLabel text="Section" />
            <select
              value={draft.kind}
              onChange={(e) => {
                const nextKind = e.target.value as AudioAssetKind;
                const nextBucket =
                  AUDIO_BUCKETS.find((b) => b.id === nextKind) ?? AUDIO_BUCKETS[1];
                setDraft((prev) => ({
                  ...prev,
                  kind: nextKind,
                  category: nextBucket.defaultCategory,
                  loop: nextBucket.defaultLoop,
                  showBeatGrid: nextKind === 'music',
                }));
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
            >
              {AUDIO_BUCKETS.map((b) => (
                <option key={b.id} value={b.id} className="bg-white dark:bg-[#15251B]">
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel text="Tag" />
            <select
              value={draft.category}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  category: e.target.value as AudioCategory,
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
            >
              {draftCategories.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-white dark:bg-[#15251B]">
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          {draft.kind === 'voice' ? (
            <div className="space-y-1">
              <FieldLabel text="Speaker" />
              <input
                type="text"
                list="sound-studio-speakers"
                value={draft.speaker}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, speaker: e.target.value }))
                }
                placeholder="Character name..."
                className="w-full px-3 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] focus:outline-none focus:ring-2 focus:ring-[#2BB673]/60"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <FieldLabel text="Fade Curve" />
              <select
                value={draft.fadeCurve}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    fadeCurve: e.target.value as AudioFadeCurve,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4]"
              >
                <option value="smooth" className="bg-white dark:bg-[#15251B]">
                  Smooth Cosine
                </option>
                <option value="linear" className="bg-white dark:bg-[#15251B]">
                  Linear Ramp
                </option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 pt-2 border-t-2 border-[#365B43]/40">
          <div className="space-y-1">
            <FieldLabel text="Start (s)" />
            <input
              type="number"
              step={0.05}
              min={0}
              max={Math.max(0, draft.trimEndSec - 0.05)}
              value={Number(draft.trimStartSec.toFixed(3))}
              onChange={(e) => {
                const v = Math.max(
                  0,
                  Math.min(draft.trimEndSec - 0.05, Number(e.target.value) || 0)
                );
                setDraft((prev) => ({ ...prev, trimStartSec: v }));
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
            />
          </div>
          <div className="space-y-1">
            <FieldLabel text="End (s)" />
            <input
              type="number"
              step={0.05}
              min={draft.trimStartSec + 0.05}
              max={bufferDuration}
              value={Number(draft.trimEndSec.toFixed(3))}
              onChange={(e) => {
                const v = Math.min(
                  bufferDuration,
                  Math.max(
                    draft.trimStartSec + 0.05,
                    Number(e.target.value) || bufferDuration
                  )
                );
                setDraft((prev) => ({ ...prev, trimEndSec: v }));
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
            />
          </div>
          <div className="space-y-1">
            <FieldLabel text="Length" />
            <div className="px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-extrabold tabular-nums text-[#17281E] dark:text-[#F4F8F4]">
              {editedLengthSec.toFixed(2)}s
            </div>
          </div>
          <div className="space-y-1">
            <FieldLabel text="Fade In (s)" />
            <input
              type="number"
              step={0.02}
              min={0}
              max={Math.min(4, Number((editedLengthSec * 0.45).toFixed(2)))}
              value={Number(draft.fadeInSec.toFixed(2))}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  fadeInSec: Math.max(
                    0,
                    Math.min(editedLengthSec * 0.45, Number(e.target.value) || 0)
                  ),
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
            />
          </div>
          <div className="space-y-1">
            <FieldLabel text="Fade Out (s)" />
            <input
              type="number"
              step={0.02}
              min={0}
              max={Math.min(4, Number((editedLengthSec * 0.45).toFixed(2)))}
              value={Number(draft.fadeOutSec.toFixed(2))}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  fadeOutSec: Math.max(
                    0,
                    Math.min(editedLengthSec * 0.45, Number(e.target.value) || 0)
                  ),
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold tabular-nums text-[#17281E] dark:text-[#F4F8F4]"
            />
          </div>
          {showLoopControls && (
            <div className="space-y-1">
              <FieldLabel
                text={`Loop Crossfade (${Math.round(draft.loopCrossfadeSec * 1000)}ms)`}
              />
              <input
                type="range"
                min={0}
                max={0.12}
                step={0.005}
                value={draft.loopCrossfadeSec}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    loopCrossfadeSec: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#2DD4BF] mt-2"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#365B43]/30">
          <div className="flex items-center gap-2 min-w-[200px]">
            <Volume2 size={14} className="text-[#3C5C47] dark:text-[#A4BFA9] shrink-0" />
            <input
              type="range"
              min={0.1}
              max={1.8}
              step={0.05}
              value={draft.volume}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, volume: Number(e.target.value) }))
              }
              aria-label="Clip volume"
              className="w-32 accent-[#F3C454]"
            />
            <span className="text-xs font-extrabold tabular-nums w-10 text-[#17281E] dark:text-[#F4F8F4]">
              {Math.round(draft.volume * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs font-bold text-[#17281E] dark:text-[#F4F8F4] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.normalize}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, normalize: e.target.checked }))
                }
                className="accent-[#F3C454]"
              />
              <span>Balance Volume</span>
            </label>

            <button
              type="button"
              disabled={!decodedBuffer}
              onClick={onZeroCrossingSnap}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold disabled:opacity-45 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              title="Align start and end cuts to silence crossings to prevent clicks"
            >
              Clean Cut Points
            </button>

            <button
              type="button"
              onClick={onResetDraft}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>
    </>
  );
};

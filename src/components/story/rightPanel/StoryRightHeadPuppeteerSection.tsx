import React, { useMemo, useState } from 'react';
import {
  Circle,
  Eye,
  Lock,
  MousePointer2,
  Square,
  Trash2,
  Unlock,
  User,
  Wand2,
} from 'lucide-react';
import type { StorySceneItem, StorySceneState } from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { smoothHeadPuppetLayerKeyframes } from '../storyFaceActingHelpers';
import { useStoryToolHelp } from '../StoryToolHelpContext';
import type { HeadPuppetSettings } from './StoryRightFaceStudio';
import { SliderNumericPair } from './StoryRightShared';

interface StoryRightHeadPuppeteerSectionProps {
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  initialCharacterId?: string;
  headPuppet?: HeadPuppetSettings;
  onSelectCharacter?: (charId: string) => void;
  onChangeHeadPuppet?: (patch: Partial<HeadPuppetSettings>) => void;
  onToggleRecordHeadPuppet?: () => void;
  onClearHeadPuppetLayer?: (charId: string) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
}

export const StoryRightHeadPuppeteerSection: React.FC<
  StoryRightHeadPuppeteerSectionProps
> = ({
  sceneState,
  activeCharacter,
  initialCharacterId,
  headPuppet,
  onSelectCharacter,
  onChangeHeadPuppet,
  onToggleRecordHeadPuppet,
  onClearHeadPuppetLayer,
  onUpdateSceneItem,
}) => {
  const { hoverBind } = useStoryToolHelp();
  const [smoothedNotice, setSmoothedNotice] = useState(false);

  const characters = useMemo(
    () => sceneState.items.filter((item) => item.kind === 'character'),
    [sceneState.items]
  );

  const targetChar = useMemo(() => {
    if (activeCharacter && activeCharacter.kind === 'character') {
      return activeCharacter;
    }
    if (initialCharacterId) {
      const found = characters.find((c) => c.id === initialCharacterId);
      if (found) return found;
    }
    return characters[0] ?? null;
  }, [activeCharacter, initialCharacterId, characters]);

  const puppetLayer = useMemo(
    () =>
      (targetChar?.animationLayers ?? []).find((l) => l.id === 'layer_head_puppet') ??
      null,
    [targetChar]
  );
  const keyCount = puppetLayer?.keyframes?.length ?? 0;

  const handleSmoothTake = () => {
    if (!targetChar || !puppetLayer || keyCount < 3) return;
    const smoothed = smoothHeadPuppetLayerKeyframes(puppetLayer.keyframes ?? [], 2);
    const nextLayers = (targetChar.animationLayers ?? []).map((layer) =>
      layer.id === 'layer_head_puppet' ? { ...layer, keyframes: smoothed } : layer
    );
    onUpdateSceneItem(targetChar.id, { animationLayers: nextLayers });
    setSmoothedNotice(true);
    setTimeout(() => setSmoothedNotice(false), 1400);
  };

  if (!targetChar) {
    return (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs text-slate-700 dark:text-[#9CB0A3] leading-relaxed">
        Add a character to the scene to record live mouse-driven head performance.
      </div>
    );
  }

  const mode = headPuppet?.mode ?? 'off';
  const smoothing = headPuppet?.smoothing ?? 0.14;
  const range = headPuppet?.range ?? 1.0;
  const lockTilt = headPuppet?.lockTilt ?? false;
  const lockTurn = headPuppet?.lockTurn ?? false;

  return (
    <div className="space-y-3" {...hoverBind('headPuppetSection')}>
      {/* Character Picker (if multiple characters exist) */}
      {characters.length > 1 && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] flex items-center gap-2">
          <User size={13} className="text-emerald-900 dark:text-[#F3C454] shrink-0" />
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3] shrink-0">
            Actor
          </span>
          <select
            aria-label="Select character for Head Puppeteer"
            value={targetChar.id}
            onChange={(e) => {
              if (e.target.value) onSelectCharacter?.(e.target.value);
            }}
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Primary Live Control Card */}
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0">
            <MousePointer2 size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
              Live Cursor Head Performance
            </div>
            <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9CB0A3] mt-0.5">
              Records head turns &amp; nods on a separate layer — keeping walks, gestures, and
              lip-sync untouched.
            </p>
          </div>
        </div>

        {/* Preview & Record Actions */}
        {headPuppet && onChangeHeadPuppet && (
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() =>
                onChangeHeadPuppet({
                  mode: mode === 'preview' ? 'off' : 'preview',
                })
              }
              {...hoverBind('headPuppetPreview')}
              className={`py-2 px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                mode === 'preview' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
              title="Move your mouse across the viewport to rehearse head turns and nods"
            >
              <Eye size={12} />
              <span>{mode === 'preview' ? 'Stop Preview' : 'Preview Cursor'}</span>
            </button>

            {onToggleRecordHeadPuppet && (
              <button
                type="button"
                onClick={onToggleRecordHeadPuppet}
                {...hoverBind('headPuppetRecord')}
                className={`py-2 px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                  mode === 'record'
                    ? 'bg-[#EF4444] text-white border-[#B91C1C]'
                    : mode === 'armed'
                    ? 'bg-[#F59E0B] text-[#0B1710] border-[#B45309]'
                    : EMBOSSED_TAB_GREEN
                }`}
                title="Arm recording, then click anywhere inside the 3D viewport to start and click again to stop"
              >
                {mode === 'record' ? <Square size={11} /> : <Circle size={11} />}
                <span>
                  {mode === 'record'
                    ? 'Stop Recording'
                    : mode === 'armed'
                    ? 'Armed — Click View'
                    : 'Record Head'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Contextual Live Prompt */}
        {mode === 'preview' && (
          <div className="px-2.5 py-2 rounded-lg bg-[#F3C454]/15 border border-[#F3C454]/60 text-[10.5px] font-bold text-amber-950 dark:text-[#FDE68A] leading-snug">
            Move your cursor across the 3D viewport to rehearse head motion.
          </div>
        )}
        {mode === 'armed' && (
          <div className="px-2.5 py-2 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/60 text-[10.5px] font-bold text-amber-950 dark:text-[#FDE68A] leading-snug">
            Center your cursor over the character, then <strong>click the 3D viewport</strong> to
            start recording.
          </div>
        )}
        {mode === 'record' && (
          <div className="px-2.5 py-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/60 text-[10.5px] font-bold text-red-900 dark:text-[#FCA5A5] leading-snug">
            Recording live head motion on a separate layer — <strong>click the 3D viewport</strong>{' '}
            to finish cleanly.
          </div>
        )}
      </div>

      {/* Motion Feel & Axis Locks */}
      {headPuppet && onChangeHeadPuppet && (
        <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Feel &amp; Axis Locks
          </div>

          <div className="grid grid-cols-2 gap-1.5" {...hoverBind('headPuppetLocks')}>
            <button
              type="button"
              onClick={() => onChangeHeadPuppet({ lockTilt: !lockTilt })}
              className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                lockTilt ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
              title="Lock up/down head nodding so only left/right turns record"
            >
              {lockTilt ? <Lock size={10} /> : <Unlock size={10} />}
              <span>{lockTilt ? 'Tilt Locked' : 'Lock Tilt'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeHeadPuppet({ lockTurn: !lockTurn })}
              className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                lockTurn ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
              title="Lock left/right head turning so only up/down nods record"
            >
              {lockTurn ? <Lock size={10} /> : <Unlock size={10} />}
              <span>{lockTurn ? 'Turn Locked' : 'Lock Turn'}</span>
            </button>
          </div>

          <SliderNumericPair
            label="Smoothness"
            value={smoothing}
            min={0.04}
            max={0.45}
            step={0.01}
            unit="s"
            onChange={(next) => onChangeHeadPuppet({ smoothing: next })}
          />
          <SliderNumericPair
            label="Range / Sensitivity"
            value={range}
            min={0.3}
            max={1.8}
            step={0.05}
            unit="x"
            onChange={(next) => onChangeHeadPuppet({ range: next })}
          />
        </div>
      )}

      {/* Recorded Head Layer Card */}
      {keyCount > 0 && (
        <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              Recorded Head Layer
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-[#9CB0A3]">
              {keyCount} keys
            </span>
          </div>

          {keyCount >= 3 && (
            <button
              type="button"
              onClick={handleSmoothTake}
              {...hoverBind('headPuppetSmoothTake')}
              className={`w-full py-1.5 px-2 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                smoothedNotice ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_YELLOW
              }`}
              title="Gently smooth out hand jitter across your recorded head take"
            >
              <Wand2 size={12} />
              <span>{smoothedNotice ? 'Take Smoothed!' : 'Smooth Take'}</span>
            </button>
          )}

          {onClearHeadPuppetLayer && (
            <button
              type="button"
              onClick={() => onClearHeadPuppetLayer(targetChar.id)}
              className={`w-full py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER} hover:text-[#F2545B]`}
              title="Remove the separate recorded Head Puppet layer"
            >
              <Trash2 size={11} />
              <span>Delete Recording</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

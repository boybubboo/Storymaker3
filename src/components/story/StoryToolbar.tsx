import React, { useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ChevronDown,
  Clapperboard,
  Compass,
  Eye,
  EyeOff,
  Footprints,
  Globe,
  Grid3X3,
  Hand,
  Lightbulb,
  LightbulbOff,
  Lock,
  Maximize2,
  MousePointer2,
  Move,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scan,
  ScanSearch,
  Search,
  Sparkles,
  Undo2,
  Unlock,
  UserPen,
  Video,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  StoryCameraItem,
  StoryOrthoViewLockMode,
  StoryStageSenseConfig,
  StoryStageSenseFilterMode,
  StoryStageSenseTag,
  StoryTransformTool,
  StoryViewAngle,
} from '../../types/story';
import {
  DEFAULT_STAGE_SENSE_CONFIG,
  STAGE_SENSE_TAG_META,
  STAGE_SENSE_TAG_ORDER,
  type StageSenseScannedTarget,
} from './storyStageSense';
import { ShowTipsToggleButton } from '../ui/ToolHoverHelpCard';
import { useStoryToolHelp } from './StoryToolHelpContext';
import type { StoryHelpId } from './storyToolHelp';

interface StoryToolbarProps {
  transformTool: StoryTransformTool;
  onSelectTransformTool: (tool: StoryTransformTool) => void;
  activeViewAngle?: StoryViewAngle | null;
  onSnapViewAngle: (angle: StoryViewAngle) => void;
  viewLocked: boolean;
  onToggleViewLocked: () => void;
  orthoLockMode?: StoryOrthoViewLockMode;
  onToggleOrthoLock?: () => void;
  onFocusSelected: () => void;
  hasSelection: boolean;
  onAddCamera: () => void;
  cameras: StoryCameraItem[];
  activeCameraId: string;
  onSelectCamera: (id: string) => void;
  studioCameraMoved?: boolean;
  onResetStudioCamera?: () => void;
  worldImported: boolean;
  onToggleWorldImport: () => void;
  onEditWorldFromStory?: () => void;
  onEditCharacterFromStory?: () => void;
  selectedCharacterLabel?: string | null;
  canEditSelectedCharacter?: boolean;
  showGrid: boolean;
  onToggleGrid: () => void;
  showCameraIcons?: boolean;
  onToggleCameraIcons?: () => void;
  showLightIcons?: boolean;
  onToggleLightIcons?: () => void;
  panMode: boolean;
  onTogglePanMode: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  onUndo: () => void;
  onRedo: () => void;
  onOpenAiDirector?: () => void;
  isRenderPanelOpen?: boolean;
  cinemaActive?: boolean;
  onToggleRenderPanel?: () => void;
  isPreviewMode: boolean;
  onTogglePreviewMode: () => void;
  stageSenseConfig?: StoryStageSenseConfig;
  stageSenseTargets?: StageSenseScannedTarget[];
  onChangeStageSense?: (patch: Partial<StoryStageSenseConfig>) => void;
  onRescanStageSense?: () => void;
  isPhoneViewport?: boolean;
}

const SymbolButton: React.FC<{
  label: string;
  helpId?: StoryHelpId;
  active?: boolean;
  disabled?: boolean;
  accent?: 'yellow' | 'green' | 'orange';
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, helpId, active = false, disabled = false, accent = 'yellow', onClick, children }) => {
  const { showTips, hoverBind } = useStoryToolHelp();
  const activeStyle =
    accent === 'green'
      ? 'bg-[#5A8770] text-[#F4F7F4] border-[#3F6351] dark:border-[#2D473A] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1.5px_0_rgba(16,36,26,0.36),0_1.5px_2px_rgba(0,0,0,0.22)]'
      : accent === 'orange'
      ? 'bg-[#CF8B57] text-[#1B1D19] border-[#965F36] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1.5px_0_rgba(105,60,24,0.32),0_1.5px_2px_rgba(0,0,0,0.22)]'
      : 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]';

  return (
    <div
      className="relative group shrink-0"
      {...(helpId ? hoverBind(helpId) : {})}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={showTips && helpId ? undefined : label}
        aria-label={label}
        aria-pressed={active}
        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all active:translate-y-[0.5px] disabled:opacity-35 disabled:cursor-not-allowed ${
          active
            ? activeStyle
            : 'bg-[#E5EAE3] dark:bg-[#1E2420] border-[#BFC8BF] dark:border-[#323B35] text-slate-700 dark:text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
        }`}
      >
        {children}
      </button>
      {!(showTips && helpId) && (
        <span
          role="tooltip"
          className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100 absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 px-2.5 py-1 rounded-lg bg-[#111412] border border-white/10 text-zinc-100 text-[11px] font-semibold whitespace-nowrap shadow-lg"
        >
          {label}
        </span>
      )}
    </div>
  );
};

const ThickDivider: React.FC = () => (
  <div aria-hidden="true" className="w-px h-4 bg-black/[0.12] dark:bg-white/[0.1] mx-1.5 shrink-0" />
);

const ViewLetterGlyph: React.FC<{ letter: StoryViewAngle | '3D' }> = ({ letter }) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect
      x="1.5"
      y="1.5"
      width="13"
      height="13"
      rx="3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeOpacity="0.55"
    />
    <text
      x="8"
      y={letter === '3D' ? '10.9' : '11.2'}
      textAnchor="middle"
      fill="currentColor"
      fontSize={letter === '3D' ? '7.2' : '9.2'}
      fontWeight="900"
      fontFamily="ui-sans-serif, system-ui, sans-serif"
    >
      {letter}
    </text>
  </svg>
);

export const StoryToolbar: React.FC<StoryToolbarProps> = ({
  transformTool,
  onSelectTransformTool,
  activeViewAngle = null,
  onSnapViewAngle,
  viewLocked,
  onToggleViewLocked,
  orthoLockMode = 'off',
  onToggleOrthoLock,
  onFocusSelected,
  hasSelection,
  onAddCamera,
  cameras,
  activeCameraId,
  onSelectCamera,
  studioCameraMoved = false,
  onResetStudioCamera,
  worldImported,
  onToggleWorldImport,
  onEditWorldFromStory,
  onEditCharacterFromStory,
  selectedCharacterLabel,
  canEditSelectedCharacter = false,
  showGrid,
  onToggleGrid,
  showCameraIcons = false,
  onToggleCameraIcons,
  showLightIcons = true,
  onToggleLightIcons,
  panMode,
  onTogglePanMode,
  onZoomIn,
  onZoomOut,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  onOpenAiDirector,
  isRenderPanelOpen = false,
  cinemaActive = false,
  onToggleRenderPanel,
  isPreviewMode,
  onTogglePreviewMode,
  stageSenseConfig,
  stageSenseTargets = [],
  onChangeStageSense,
  onRescanStageSense,
  isPhoneViewport = false,
}) => {
  const { showTips, toggleShowTips, hoverBind } = useStoryToolHelp();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherBtnRef = useRef<HTMLButtonElement | null>(null);
  const [switcherPos, setSwitcherPos] = useState<{ top: number; left: number }>({
    top: 120,
    left: 240,
  });

  const [stageSenseOpen, setStageSenseOpen] = useState(false);
  const stageSenseBtnRef = useRef<HTMLButtonElement | null>(null);
  const [stageSensePos, setStageSensePos] = useState<{ top: number; left: number }>({
    top: 120,
    left: 360,
  });

  const [overlaysOpen, setOverlaysOpen] = useState(false);
  const overlaysBtnRef = useRef<HTMLButtonElement | null>(null);
  const [overlaysPos, setOverlaysPos] = useState<{ top: number; left: number }>({
    top: 120,
    left: 420,
  });

  const [angleMenuOpen, setAngleMenuOpen] = useState(false);
  const angleBtnRef = useRef<HTMLButtonElement | null>(null);
  const [angleMenuPos, setAngleMenuPos] = useState<{ top: number; left: number }>({
    top: 120,
    left: 190,
  });

  const hasCustomOverlayState =
    showGrid || showCameraIcons === true || showLightIcons === false;

  const effectiveStageSense: StoryStageSenseConfig = {
    ...DEFAULT_STAGE_SENSE_CONFIG,
    ...(stageSenseConfig ?? {}),
  };
  const stageSenseActive = effectiveStageSense.filterMode !== 'off';
  const stageSenseAccentHex =
    effectiveStageSense.filterMode === 'all'
      ? '#DEC37E'
      : effectiveStageSense.filterMode !== 'off'
      ? STAGE_SENSE_TAG_META[effectiveStageSense.filterMode].colorHex
      : null;
  const stageSenseCounts: Record<StoryStageSenseTag, number> = {
    pickup: 0,
    sit: 0,
    climb: 0,
    stepOver: 0,
  };
  for (const t of stageSenseTargets) {
    for (const tag of t.tags) {
      stageSenseCounts[tag] += 1;
    }
  }
  const activeStageSenseLabel =
    effectiveStageSense.filterMode === 'off'
      ? 'Off'
      : effectiveStageSense.filterMode === 'all'
      ? 'All Interactive'
      : STAGE_SENSE_TAG_META[effectiveStageSense.filterMode].label;

  const activeCameraLabel =
    activeCameraId === 'studio'
      ? 'Studio Orbit'
      : cameras.find((c) => c.id === activeCameraId)?.name ?? 'Camera';

  return (
    <div
      role="toolbar"
      aria-label="Story Studio Tools"
      className={
        isPhoneViewport
          ? 'shrink-0 h-12 min-w-max px-2.5 bg-[#E7ECE5] dark:bg-[#0E110F] flex items-center justify-between gap-2 select-none z-20'
          : 'shrink-0 h-11 px-3 bg-[#E7ECE5] dark:bg-[#0E110F] border-b border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-2 select-none z-20'
      }
    >
      <div
        className={
          isPhoneViewport
            ? 'flex items-center gap-1.5 shrink-0'
            : 'min-w-0 flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
        }
      >
        {/* Global Story Undo / Redo */}
        <SymbolButton
          helpId="undo"
          label={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
          disabled={!canUndo}
          onClick={onUndo}
        >
          <Undo2 size={14} strokeWidth={2.4} />
        </SymbolButton>
        <SymbolButton
          helpId="redo"
          label={redoLabel ? `Redo: ${redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
          disabled={!canRedo}
          onClick={onRedo}
        >
          <Redo2 size={14} strokeWidth={2.4} />
        </SymbolButton>

        <ThickDivider />

        {/* Transform Tools */}
        <SymbolButton
          helpId="selectTool"
          label="Select (Pointer)"
          active={transformTool === 'select'}
          onClick={() => onSelectTransformTool('select')}
        >
          <MousePointer2 size={14} strokeWidth={2.4} />
        </SymbolButton>
        <SymbolButton
          helpId="moveTool"
          label="Move"
          active={transformTool === 'move'}
          onClick={() => onSelectTransformTool('move')}
        >
          <Move size={14} strokeWidth={2.4} />
        </SymbolButton>
        <SymbolButton
          helpId="rotateTool"
          label="Rotate"
          active={transformTool === 'rotate'}
          onClick={() => onSelectTransformTool('rotate')}
        >
          <RotateCw size={14} strokeWidth={2.4} />
        </SymbolButton>
        <SymbolButton
          helpId="scaleTool"
          label="Scale"
          active={transformTool === 'scale'}
          onClick={() => onSelectTransformTool('scale')}
        >
          <Maximize2 size={13} strokeWidth={2.4} />
        </SymbolButton>

        <ThickDivider />

        {/* Compact Camera Angle & Lock Selector */}
        <div className="relative group shrink-0">
          <button
            ref={angleBtnRef}
            type="button"
            onClick={() => {
              const next = !angleMenuOpen;
              if (next && angleBtnRef.current) {
                const r = angleBtnRef.current.getBoundingClientRect();
                setAngleMenuPos({
                  top: Math.round(r.bottom + 6),
                  left: Math.min(Math.round(r.left), Math.max(8, window.innerWidth - 268)),
                });
              }
              setSwitcherOpen(false);
              setOverlaysOpen(false);
              setStageSenseOpen(false);
              setAngleMenuOpen(next);
            }}
            title={
              showTips
                ? undefined
                : `Camera Angle & Locks (${activeViewAngle ?? '3D'}${
                    orthoLockMode !== 'off' ? ` · Ortho ${orthoLockMode.toUpperCase()}` : ''
                  }${viewLocked ? ' · Locked' : ''})`
            }
            aria-label="Camera Angle & Locks"
            aria-expanded={angleMenuOpen}
            className={`h-8 px-2 rounded-lg border flex items-center gap-1.5 transition-all active:translate-y-[0.5px] ${
              orthoLockMode !== 'off'
                ? 'bg-[#CF8B57] text-[#1B1D19] border-[#965F36] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1.5px_0_rgba(105,60,24,0.32),0_1.5px_2px_rgba(0,0,0,0.22)]'
                : viewLocked || activeViewAngle || angleMenuOpen
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                : 'bg-[#E5EAE3] dark:bg-[#1E2420] border-[#BFC8BF] dark:border-[#323B35] text-slate-700 dark:text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
            }`}
          >
            {activeViewAngle ? (
              <ViewLetterGlyph letter={activeViewAngle} />
            ) : (
              <Compass size={14} strokeWidth={2.2} />
            )}
            {viewLocked && <Lock size={11} strokeWidth={2.6} />}
            {orthoLockMode !== 'off' && <Scan size={11} strokeWidth={2.6} />}
            <ChevronDown size={11} strokeWidth={2.4} />
          </button>
          {!showTips && (
            <span
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100 absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 px-2.5 py-1 rounded-lg bg-[#111412] border border-white/10 text-zinc-100 text-[11px] font-semibold whitespace-nowrap shadow-lg"
            >
              Angle: {activeViewAngle ?? '3D'}
              {orthoLockMode !== 'off' ? ` · Ortho ${orthoLockMode.toUpperCase()}` : ''}
              {viewLocked ? ' · Locked' : ''}
            </span>
          )}
        </div>

        <ThickDivider />

        {/* Focus Selected + Add Camera + Camera Switcher */}
        <SymbolButton
          helpId="focusSelected"
          label={hasSelection ? 'Focus Selected' : 'Focus Center (0,0,0)'}
          disabled={viewLocked}
          onClick={onFocusSelected}
        >
          <Search size={14} strokeWidth={2.4} />
        </SymbolButton>

        <SymbolButton helpId="addCamera" label="Add Camera to Scene" onClick={onAddCamera}>
          <span className="relative inline-flex items-center justify-center">
            <Camera size={14} strokeWidth={2.3} />
            <Plus
              size={8}
              strokeWidth={3.2}
              className="absolute -top-1 -right-1.5 text-[#DEC37E]"
            />
          </span>
        </SymbolButton>

        <div className="relative group shrink-0" {...hoverBind('cameraSwitcher')}>
          <button
            ref={switcherBtnRef}
            type="button"
            onClick={() => {
              const next = !switcherOpen;
              if (next && switcherBtnRef.current) {
                const r = switcherBtnRef.current.getBoundingClientRect();
                setSwitcherPos({
                  top: Math.round(r.bottom + 6),
                  left: Math.min(Math.round(r.left), Math.max(8, window.innerWidth - 220)),
                });
              }
              setOverlaysOpen(false);
              setStageSenseOpen(false);
              setAngleMenuOpen(false);
              setSwitcherOpen(next);
            }}
            title={showTips ? undefined : `Camera Switcher (${activeCameraLabel})`}
            aria-label={`Camera Switcher (${activeCameraLabel})`}
            aria-expanded={switcherOpen}
            className={`h-8 px-2 rounded-lg border flex items-center gap-1 transition-all active:translate-y-[0.5px] ${
              activeCameraId !== 'studio' || switcherOpen
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                : 'bg-[#E5EAE3] dark:bg-[#1E2420] border-[#BFC8BF] dark:border-[#323B35] text-slate-700 dark:text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
            }`}
          >
            <Video size={14} strokeWidth={2.2} />
            <ChevronDown size={11} strokeWidth={2.4} />
          </button>
          {!showTips && (
            <span
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100 absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 px-2.5 py-1 rounded-lg bg-[#111412] border border-white/10 text-zinc-100 text-[11px] font-semibold whitespace-nowrap shadow-lg"
            >
              Camera Switcher: {activeCameraLabel}
            </span>
          )}
        </div>

        <ThickDivider />

        {/* World Globe -> Open Movie Set (Shape Your Land) with Cast & Exact Camera + Hide World toggle */}
        <SymbolButton
          helpId="worldBridge"
          label={
            worldImported
              ? 'Open Movie Set in Shape Your Land (Story Cast & Camera)'
              : 'Take Cast to Movie Set (Shape Your Land) with Current Framing'
          }
          active={worldImported}
          accent="green"
          onClick={onEditWorldFromStory ?? onToggleWorldImport}
        >
          <Globe size={14} strokeWidth={2.3} />
        </SymbolButton>

        {worldImported && (
          <SymbolButton
            helpId="hideWorld"
            label="Hide World Stage in Story"
            active={false}
            onClick={onToggleWorldImport}
          >
            <EyeOff size={13} strokeWidth={2.3} />
          </SymbolButton>
        )}

        {onEditCharacterFromStory && (
          <SymbolButton
            helpId="characterBridge"
            label={
              canEditSelectedCharacter && selectedCharacterLabel
                ? `Send "${selectedCharacterLabel}" to Character Maker`
                : 'Select or add a character to edit in Character Maker'
            }
            disabled={!canEditSelectedCharacter}
            onClick={onEditCharacterFromStory}
          >
            <UserPen size={14} strokeWidth={2.3} />
          </SymbolButton>
        )}

        <ThickDivider />

        {/* Zoom, Pan & Compact Viewport Overlays Popover */}
        <SymbolButton helpId="zoomIn" label="Zoom In" disabled={viewLocked} onClick={onZoomIn}>
          <ZoomIn size={14} strokeWidth={2.3} />
        </SymbolButton>
        <SymbolButton helpId="zoomOut" label="Zoom Out" disabled={viewLocked} onClick={onZoomOut}>
          <ZoomOut size={14} strokeWidth={2.3} />
        </SymbolButton>
        <SymbolButton
          helpId="panMode"
          label={viewLocked ? 'View Locked (Pan Disabled)' : 'Pan View (or hold Ctrl + drag)'}
          active={panMode && !viewLocked}
          disabled={viewLocked}
          onClick={onTogglePanMode}
        >
          <Hand size={14} strokeWidth={2.3} />
        </SymbolButton>

        <div className="relative group shrink-0">
          <button
            ref={overlaysBtnRef}
            type="button"
            onClick={() => {
              const next = !overlaysOpen;
              if (next && overlaysBtnRef.current) {
                const r = overlaysBtnRef.current.getBoundingClientRect();
                setOverlaysPos({
                  top: Math.round(r.bottom + 6),
                  left: Math.min(Math.round(r.left), Math.max(8, window.innerWidth - 256)),
                });
              }
              setSwitcherOpen(false);
              setStageSenseOpen(false);
              setAngleMenuOpen(false);
              setOverlaysOpen(next);
            }}
            title={showTips ? undefined : 'Viewport Overlays (Grid, Camera Icons, Light Icons)'}
            aria-label="Viewport Overlays"
            aria-expanded={overlaysOpen}
            className={`h-8 px-2 rounded-lg border flex items-center gap-1.5 transition-all active:translate-y-[0.5px] ${
              overlaysOpen
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                : 'bg-[#E5EAE3] dark:bg-[#1E2420] border-[#BFC8BF] dark:border-[#323B35] text-slate-700 dark:text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
            }`}
          >
            <Eye size={14} strokeWidth={2.2} />
            {hasCustomOverlayState && !overlaysOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#DEC37E] shrink-0" />
            )}
            <ChevronDown size={11} strokeWidth={2.4} />
          </button>
          {!showTips && (
            <span
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100 absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 px-2.5 py-1 rounded-lg bg-[#111412] border border-white/10 text-zinc-100 text-[11px] font-semibold whitespace-nowrap shadow-lg"
            >
              Viewport Overlays
            </span>
          )}
        </div>

        {onChangeStageSense && (
          <div className="relative group shrink-0">
            <button
              ref={stageSenseBtnRef}
              type="button"
              onClick={() => {
                const next = !stageSenseOpen;
                if (next && stageSenseBtnRef.current) {
                  const r = stageSenseBtnRef.current.getBoundingClientRect();
                  setStageSensePos({
                    top: Math.round(r.bottom + 6),
                    left: Math.min(Math.round(r.left), Math.max(8, window.innerWidth - 268)),
                  });
                }
                setSwitcherOpen(false);
                setOverlaysOpen(false);
                setAngleMenuOpen(false);
                setStageSenseOpen(next);
              }}
              title={`Stage Sense Interactive Filter (${activeStageSenseLabel})`}
              aria-label={`Stage Sense Interactive Filter (${activeStageSenseLabel})`}
              aria-expanded={stageSenseOpen}
              style={
                stageSenseAccentHex
                  ? {
                      borderColor: stageSenseAccentHex,
                      backgroundColor: `${stageSenseAccentHex}28`,
                      color: stageSenseAccentHex,
                    }
                  : undefined
              }
              className={`h-8 px-2 rounded-lg border flex items-center gap-1 transition-all active:translate-y-[0.5px] ${
                stageSenseActive
                  ? ''
                  : stageSenseOpen
                  ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                  : 'bg-[#E5EAE3] dark:bg-[#1E2420] border-[#BFC8BF] dark:border-[#323B35] text-slate-700 dark:text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
              }`}
            >
              <ScanSearch size={14} strokeWidth={2.2} />
              {stageSenseActive && (
                <span className="text-[11px] font-bold leading-none tabular-nums">
                  {stageSenseTargets.length}
                </span>
              )}
              <ChevronDown size={11} strokeWidth={2.4} />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100 absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 px-2.5 py-1 rounded-lg bg-[#111412] border border-white/10 text-zinc-100 text-[11px] font-semibold whitespace-nowrap shadow-lg"
            >
              Stage Sense: {activeStageSenseLabel}
            </span>
          </div>
        )}

        {onOpenAiDirector && (
          <>
            <ThickDivider />
            <button
              type="button"
              onClick={onOpenAiDirector}
              {...hoverBind('aiDirector')}
              title={
                showTips
                  ? undefined
                  : 'Open Story Director AI — Direct characters, dialogue, layered clips & cameras from a script'
              }
              className="shrink-0 h-8 px-3 rounded-lg border border-[#BFC8BF] dark:border-[#323B35] bg-[#E5EAE3] dark:bg-[#1E2420] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/75 dark:hover:border-[#DEC37E]/55 text-[#866C2B] dark:text-[#DEC37E] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] active:translate-y-[0.5px] flex items-center gap-1.5 text-xs font-bold transition-all"
            >
              <Sparkles size={13} strokeWidth={2.2} />
              <span className="hidden xl:inline">AI Direct</span>
            </button>
          </>
        )}
      </div>

      {/* Right-aligned Tips Toggle, Render Settings & Play Show Preview Buttons */}
      <div className="shrink-0 flex items-center gap-2 pl-2 border-l border-black/[0.09] dark:border-white/[0.08]">
        <ShowTipsToggleButton
          active={showTips}
          onToggle={toggleShowTips}
          variant="story"
          {...hoverBind('showTips')}
        />
        {onToggleRenderPanel && (
          <button
            type="button"
            onClick={onToggleRenderPanel}
            {...hoverBind('renderPanel')}
            aria-pressed={isRenderPanelOpen}
            title={
              showTips
                ? undefined
                : 'Cinema Render Settings — GI, Ambient Occlusion, Contact Shadows, LUT & Color Grade'
            }
            className={`shrink-0 h-8 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-bold transition-all active:translate-y-[0.5px] ${
              isRenderPanelOpen
                ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                : cinemaActive
                ? 'bg-[#DEC37E]/20 text-[#7A6124] dark:text-[#DEC37E] border-[#DEC37E]/45 hover:bg-[#DEC37E]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_1px_2px_rgba(0,0,0,0.16)]'
                : 'bg-[#E5EAE3] dark:bg-[#1E2420] text-slate-700 dark:text-zinc-200 border-[#BFC8BF] dark:border-[#323B35] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-1px_0_rgba(0,0,0,0.1),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.25)] hover:bg-[#ECEFE9] dark:hover:bg-[#262E29] hover:border-[#9B854B]/70 dark:hover:border-[#DEC37E]/50 hover:text-slate-950 dark:hover:text-[#DEC37E]'
            }`}
          >
            <Clapperboard size={13} strokeWidth={2.2} />
            <span>Render</span>
          </button>
        )}
        <button
          type="button"
          onClick={onTogglePreviewMode}
          {...hoverBind('playShow')}
          title={showTips ? undefined : 'Play Show — Fullscreen stage playback (Esc to return)'}
          className={`shrink-0 h-8 px-4 rounded-lg border flex items-center gap-1.5 text-xs font-extrabold tracking-wide transition-all active:translate-y-[0.5px] ${
            isPreviewMode
              ? 'bg-[#DEC37E] hover:bg-[#E5CC8D] text-[#1B1D19] border-[#9B854B]/75 dark:border-[#2C332D] shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
              : 'bg-[#5A8770] hover:bg-[#4F7963] text-[#F4F7F4] border-[#3F6351] dark:border-[#2D473A] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1.5px_0_rgba(16,36,26,0.36),0_1.5px_2px_rgba(0,0,0,0.22)]'
          }`}
        >
          <Play size={12} fill="currentColor" />
          <span>Play Show</span>
        </button>
      </div>

      {/* Fixed Camera Switcher Menu */}
      {switcherOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setSwitcherOpen(false)} />
          <div
            role="menu"
            aria-label="Camera Switcher"
            style={{ top: switcherPos.top, left: switcherPos.left }}
            className="fixed z-50 w-52 rounded-xl bg-[#F4F6F3] dark:bg-[#161917] border border-black/[0.1] dark:border-white/[0.1] shadow-2xl py-1.5"
          >
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C702D] dark:text-[#DEC37E]">
              Active Camera View
            </div>
            <div
              className={`group/studio flex items-center justify-between ${
                activeCameraId === 'studio'
                  ? 'bg-[#DEC37E]/15 text-[#7D6325] dark:text-[#DEC37E]'
                  : 'text-slate-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectCamera('studio');
                  setSwitcherOpen(false);
                }}
                className="flex-1 min-w-0 px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-left"
              >
                <span className="truncate">Studio Orbit (Free)</span>
                {activeCameraId === 'studio' && <span className="w-2 h-2 rounded-full bg-[#DEC37E] shrink-0" />}
              </button>
              {studioCameraMoved && onResetStudioCamera && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onResetStudioCamera();
                    setSwitcherOpen(false);
                  }}
                  title="Reset Studio Orbit to default view"
                  aria-label="Reset Studio Orbit to default view"
                  className="mr-1.5 p-1 rounded-md text-slate-500 dark:text-zinc-400 hover:text-[#DEC37E] hover:bg-black/10 dark:hover:bg-white/10 opacity-0 group-hover/studio:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E]/70 transition-opacity duration-150 shrink-0"
                >
                  <RotateCcw size={11} />
                </button>
              )}
            </div>
            {cameras.map((cam) => {
              const active = activeCameraId === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectCamera(cam.id);
                    setSwitcherOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-left ${
                    active
                      ? 'bg-[#DEC37E]/15 text-[#7D6325] dark:text-[#DEC37E]'
                      : 'text-slate-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="truncate">{cam.name}</span>
                  {active && <span className="w-2 h-2 rounded-full bg-[#DEC37E] shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Fixed Stage Sense Interactive Filter & Terrain Awareness Menu */}
      {stageSenseOpen && onChangeStageSense && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setStageSenseOpen(false)} />
          <div
            role="menu"
            aria-label="Stage Sense Interactive Filter"
            style={{ top: stageSensePos.top, left: stageSensePos.left }}
            className="fixed z-50 w-64 rounded-xl bg-[#F4F6F3] dark:bg-[#161917] border border-black/[0.1] dark:border-white/[0.1] shadow-2xl p-2.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C702D] dark:text-[#DEC37E]">
                  Stage Sense Filter
                </div>
                <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                  Interactive objects in camera view
                </div>
              </div>
              {onRescanStageSense && (
                <button
                  type="button"
                  onClick={() => onRescanStageSense()}
                  title="Rescan interactive objects inside current camera frame"
                  className="px-2 py-1 rounded-md bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/[0.08] dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 text-[10px] font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <RefreshCw size={10} />
                  <span>Rescan</span>
                </button>
              )}
            </div>

            {/* Filter Mode Options */}
            <div className="space-y-1">
              {(
                [
                  { id: 'off', label: 'Off (Clean Stage)', color: '#7D8B81', count: null },
                  {
                    id: 'all',
                    label: 'All Interactive',
                    color: '#DEC37E',
                    count: stageSenseTargets.length,
                  },
                  ...STAGE_SENSE_TAG_ORDER.map((tag) => ({
                    id: tag as StoryStageSenseFilterMode,
                    label: STAGE_SENSE_TAG_META[tag].label,
                    color: STAGE_SENSE_TAG_META[tag].colorHex,
                    count: stageSenseCounts[tag],
                  })),
                ] as Array<{
                  id: StoryStageSenseFilterMode;
                  label: string;
                  color: string;
                  count: number | null;
                }>
              ).map((opt) => {
                const active = effectiveStageSense.filterMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => {
                      onChangeStageSense({ filterMode: opt.id });
                      if (opt.id !== 'off') {
                        onRescanStageSense?.();
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'bg-[#DEC37E]/15 border-[#DEC37E]/60 text-slate-900 dark:text-zinc-100'
                        : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {opt.count !== null && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 shrink-0">
                        {stageSenseActive ? opt.count : '—'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Camera Distance Radius */}
            <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-700 dark:text-zinc-300">
                <span>Frame Scan Distance</span>
                <span className="font-mono tabular-nums text-[#8C702D] dark:text-[#DEC37E]">
                  {Math.round(effectiveStageSense.scanRadiusMeters)}m
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={45}
                step={1}
                value={effectiveStageSense.scanRadiusMeters}
                onChange={(e) =>
                  onChangeStageSense({ scanRadiusMeters: parseFloat(e.target.value) })
                }
                className="w-full h-1.5 accent-[#DEC37E] cursor-pointer"
              />
            </div>

            {/* Terrain Foot-IK Toggle */}
            <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() =>
                  onChangeStageSense({
                    terrainAwarenessEnabled: effectiveStageSense.terrainAwarenessEnabled === false,
                  })
                }
                aria-pressed={effectiveStageSense.terrainAwarenessEnabled !== false}
                className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                  effectiveStageSense.terrainAwarenessEnabled !== false
                    ? 'bg-[#5A8770]/15 border-[#5A8770]/50 text-slate-900 dark:text-zinc-100'
                    : 'bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] text-slate-500 dark:text-zinc-400'
                }`}
              >
                <span className="flex items-center gap-2 text-left min-w-0">
                  <Footprints
                    size={13}
                    className={
                      effectiveStageSense.terrainAwarenessEnabled !== false
                        ? 'text-[#4F7963] dark:text-[#7FA992] shrink-0'
                        : 'text-slate-400 dark:text-zinc-500 shrink-0'
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold leading-tight">
                      Terrain Foot-IK
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                      Adapts feet &amp; lean on slopes
                    </span>
                  </span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                    effectiveStageSense.terrainAwarenessEnabled !== false
                      ? 'bg-[#5A8770] text-[#F4F7F4]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {effectiveStageSense.terrainAwarenessEnabled !== false ? 'On' : 'Off'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}
      {/* Fixed Viewport Overlays Menu */}
      {overlaysOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOverlaysOpen(false)} />
          <div
            role="menu"
            aria-label="Viewport Overlays"
            style={{ top: overlaysPos.top, left: overlaysPos.left }}
            className="fixed z-50 w-60 rounded-xl bg-[#F4F6F3] dark:bg-[#161917] border border-black/[0.1] dark:border-white/[0.1] shadow-2xl p-2 space-y-1.5"
          >
            <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C702D] dark:text-[#DEC37E]">
              Viewport Overlays
            </div>

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={showGrid}
              onClick={onToggleGrid}
              {...hoverBind('toggleGrid')}
              className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                showGrid
                  ? 'bg-[#DEC37E]/15 border-[#DEC37E]/60 text-slate-900 dark:text-zinc-100'
                  : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Grid3X3 size={14} strokeWidth={2.2} className={showGrid ? 'text-[#8C702D] dark:text-[#DEC37E]' : 'opacity-70'} />
                <span className="truncate">Yellow Floor Grid</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                  showGrid
                    ? 'bg-[#DEC37E] text-[#1B1D19]'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                }`}
              >
                {showGrid ? 'On' : 'Off'}
              </span>
            </button>

            {onToggleCameraIcons && (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={showCameraIcons === true}
                onClick={onToggleCameraIcons}
                {...hoverBind('toggleCameraIcons')}
                className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                  showCameraIcons
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]/60 text-slate-900 dark:text-zinc-100'
                    : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {showCameraIcons ? (
                    <Camera size={14} strokeWidth={2.2} className="text-[#8C702D] dark:text-[#DEC37E]" />
                  ) : (
                    <CameraOff size={14} strokeWidth={2.2} className="opacity-70" />
                  )}
                  <span className="truncate">Camera Icons</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                    showCameraIcons
                      ? 'bg-[#DEC37E] text-[#1B1D19]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {showCameraIcons ? 'On' : 'Off'}
                </span>
              </button>
            )}

            {onToggleLightIcons && (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={showLightIcons !== false}
                onClick={onToggleLightIcons}
                {...hoverBind('toggleLightIcons')}
                className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                  showLightIcons !== false
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]/60 text-slate-900 dark:text-zinc-100'
                    : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {showLightIcons !== false ? (
                    <Lightbulb size={14} strokeWidth={2.2} className="text-[#8C702D] dark:text-[#DEC37E]" />
                  ) : (
                    <LightbulbOff size={14} strokeWidth={2.2} className="opacity-70" />
                  )}
                  <span className="truncate">Light Icons</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                    showLightIcons !== false
                      ? 'bg-[#DEC37E] text-[#1B1D19]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {showLightIcons !== false ? 'On' : 'Off'}
                </span>
              </button>
            )}
          </div>
        </>
      )}
      {/* Fixed Camera Angle & Lock Menu */}
      {angleMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAngleMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Camera Angle & Locks"
            style={{ top: angleMenuPos.top, left: angleMenuPos.left }}
            className="fixed z-50 w-64 rounded-xl bg-[#F4F6F3] dark:bg-[#161917] border border-black/[0.1] dark:border-white/[0.1] shadow-2xl p-2.5 space-y-2.5"
          >
            <div className="px-0.5 flex items-center justify-between">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C702D] dark:text-[#DEC37E]">
                Camera Angle
              </div>
              <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-zinc-400">
                {activeViewAngle ?? '3D'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { key: 'F', short: 'Front', helpId: 'viewFront' },
                  { key: 'B', short: 'Back', helpId: 'viewBack' },
                  { key: 'T', short: 'Top', helpId: 'viewTop' },
                  { key: 'L', short: 'Left', helpId: 'viewLeft' },
                  { key: 'R', short: 'Right', helpId: 'viewRight' },
                  { key: 'H', short: 'Head', helpId: 'viewHead' },
                ] as const
              ).map((v) => {
                const active = activeViewAngle === v.key;
                return (
                  <button
                    key={v.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => onSnapViewAngle(v.key)}
                    {...hoverBind(v.helpId)}
                    className={`px-2 py-2 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[#DEC37E] text-[#1B1D19] border-[#9B854B]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28)]'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.08] dark:border-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.07] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <ViewLetterGlyph letter={v.key} />
                    <span className="truncate">{v.short}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] space-y-1.5">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={viewLocked}
                onClick={onToggleViewLocked}
                {...hoverBind('viewLock')}
                className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                  viewLocked
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E]/60 text-slate-900 dark:text-zinc-100'
                    : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {viewLocked ? (
                    <Lock size={13} strokeWidth={2.4} className="text-[#8C702D] dark:text-[#DEC37E] shrink-0" />
                  ) : (
                    <Unlock size={13} strokeWidth={2.2} className="opacity-70 shrink-0" />
                  )}
                  <span className="truncate">Lock Camera View</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                    viewLocked
                      ? 'bg-[#DEC37E] text-[#1B1D19]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {viewLocked ? 'On' : 'Off'}
                </span>
              </button>

              {onToggleOrthoLock && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={orthoLockMode !== 'off'}
                  onClick={onToggleOrthoLock}
                  className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                    orthoLockMode !== 'off'
                      ? 'bg-[#CF8B57]/18 border-[#CF8B57]/60 text-slate-900 dark:text-zinc-100'
                      : 'bg-black/[0.025] dark:bg-white/[0.03] border-transparent text-slate-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Scan
                      size={13}
                      strokeWidth={2.4}
                      className={
                        orthoLockMode !== 'off'
                          ? 'text-[#B56E3A] dark:text-[#CF8B57] shrink-0'
                          : 'opacity-70 shrink-0'
                      }
                    />
                    <span className="truncate">Ortho Profile Lock</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${
                      orthoLockMode !== 'off'
                        ? 'bg-[#CF8B57] text-[#1B1D19]'
                        : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {orthoLockMode !== 'off' ? orthoLockMode : 'Off'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

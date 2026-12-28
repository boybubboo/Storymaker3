import React, { useMemo, useState } from 'react';
import {
  Bird,
  Bug,
  CloudFog,
  CloudRain,
  Droplets,
  Flame,
  GripVertical,
  Leaf,
  Plus,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  FX_LIBRARY_CATEGORY_LABELS,
  type FxLibraryCategory,
  type FxLibraryIconKey,
  type FxLibraryTemplate,
} from '../../data/fxEffectLibrary';

interface FxLibraryPanelProps {
  templates: FxLibraryTemplate[];
  activePlaceTemplateId: string | null;
  wideMode?: boolean;
  onSelectPlaceTemplate: (template: FxLibraryTemplate | null) => void;
  onQuickPlaceCenter: (template: FxLibraryTemplate) => void;
  onDragStartTemplate: (template: FxLibraryTemplate) => void;
  onDragEndTemplate: () => void;
  onDeleteCustomTemplate: (templateId: string) => void;
  onClose: () => void;
}

export const FX_DRAG_MIME = 'application/x-maker-fx-template';

const CATEGORY_TABS: FxLibraryCategory[] = [
  'all',
  'fireHeat',
  'weather',
  'magic',
  'nature',
  'critters',
  'custom',
];

function FxTemplateGlyph({ icon, size = 16 }: { icon: FxLibraryIconKey; size?: number }) {
  switch (icon) {
    case 'flame':
      return <Flame size={size} />;
    case 'cloudRain':
      return <CloudRain size={size} />;
    case 'sparkles':
      return <Sparkles size={size} />;
    case 'bug':
      return <Bug size={size} />;
    case 'bird':
      return <Bird size={size} />;
    case 'droplets':
      return <Droplets size={size} />;
    case 'leaf':
      return <Leaf size={size} />;
    case 'snowflake':
      return <Snowflake size={size} />;
    case 'cloudFog':
      return <CloudFog size={size} />;
    case 'zap':
      return <Zap size={size} />;
    case 'sun':
      return <Sun size={size} />;
    case 'wind':
      return <Wind size={size} />;
  }
}

export const FxLibraryPanel: React.FC<FxLibraryPanelProps> = ({
  templates,
  activePlaceTemplateId,
  wideMode = false,
  onSelectPlaceTemplate,
  onQuickPlaceCenter,
  onDragStartTemplate,
  onDragEndTemplate,
  onDeleteCustomTemplate,
  onClose,
}) => {
  const [category, setCategory] = useState<FxLibraryCategory>('all');
  const [query, setQuery] = useState('');

  const customCount = useMemo(
    () => templates.filter((t) => t.isCustom).length,
    [templates]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.summary.toLowerCase().includes(q) ||
        tpl.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [templates, category, query]);

  const categoryButtons = (
    <div className="flex items-center gap-1 overflow-x-auto pb-0.5 maker-scroll">
      {CATEGORY_TABS.map((cat) => {
        if (cat === 'custom' && customCount === 0) return null;
        const active = category === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
              active
                ? 'bg-[#DEC37E] border-[#B49A52] text-[#1B1D19]'
                : 'bg-[#E7ECE5] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
            }`}
          >
            {FX_LIBRARY_CATEGORY_LABELS[cat]}
            {cat === 'custom' && customCount > 0 ? ` (${customCount})` : ''}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`rounded-2xl bg-[#F3F5F2] dark:bg-[#111412] border-2 border-[#BAC4BB] dark:border-[#2C352F] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_0_rgba(0,0,0,0.42)] ${
        wideMode ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
      }`}
    >
      {/* Header row (combines category tabs inline when wideMode is active) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-[#DEC37E]/15 border border-[#DEC37E]/40 text-[#856A28] dark:text-[#DEC37E] flex items-center justify-center">
            <Sparkles size={13} />
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#1A201B] dark:text-[#EEF0EC] leading-tight">
              Particle FX Library
            </div>
            {!wideMode && (
              <div className="text-[10px] font-medium text-[#555F56] dark:text-[#9CA69D]">
                Drag any effect directly onto the 3D scene — or click a card to stamp it
              </div>
            )}
          </div>
        </div>

        {wideMode && <div className="flex-1 min-w-0 px-1">{categoryButtons}</div>}

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <Search
              size={12}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#555F56] dark:text-[#9CA69D]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter FX..."
              className="w-32 sm:w-36 pl-7 pr-2.5 py-1 rounded-lg bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] text-[#1A201B] dark:text-[#EEF0EC] text-[11px] font-semibold outline-none focus:border-[#DEC37E]"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-[#EEF0EC] hover:bg-[#E2E7E0] dark:hover:bg-[#1E2420]"
            title="Close FX Library"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Category tabs on separate row only when narrow */}
      {!wideMode && categoryButtons}

      {/* Draggable FX Cards strip */}
      {filtered.length === 0 ? (
        <div className="py-3 text-center text-xs font-semibold text-[#5F6960] dark:text-[#9CA69D]">
          No particle effects match "{query}".
        </div>
      ) : (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 maker-scroll">
          {filtered.map((tpl) => {
            const isSelectedForClickDrop = activePlaceTemplateId === tpl.id;
            const layerCount = tpl.layers.length;
            return (
              <div
                key={tpl.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(FX_DRAG_MIME, tpl.id);
                  e.dataTransfer.setData('text/plain', tpl.id);
                  e.dataTransfer.effectAllowed = 'copy';
                  onDragStartTemplate(tpl);
                }}
                onDragEnd={() => onDragEndTemplate()}
                onClick={() =>
                  onSelectPlaceTemplate(isSelectedForClickDrop ? null : tpl)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlaceTemplate(isSelectedForClickDrop ? null : tpl);
                  }
                }}
                className={`group relative shrink-0 rounded-xl border text-left transition-all cursor-grab active:cursor-grabbing select-none ${
                  wideMode ? 'w-44 p-2' : 'w-44 p-2.5'
                } ${
                  isSelectedForClickDrop
                    ? 'bg-[#DEC37E]/15 border-[#DEC37E] ring-1 ring-[#DEC37E]/50'
                    : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/70 hover:bg-[#ECEFE9] dark:hover:bg-[#1E2420]'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`rounded-lg shrink-0 flex items-center justify-center text-white shadow-sm ${
                        wideMode ? 'w-7 h-7' : 'w-8 h-8'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${tpl.accentHex}, ${tpl.secondaryHex})`,
                      }}
                    >
                      <FxTemplateGlyph icon={tpl.icon} size={wideMode ? 14 : 15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#1A201B] dark:text-[#EEF0EC] truncate">
                        {tpl.name}
                      </div>
                      <div className="text-[10px] font-semibold text-[#555F56] dark:text-[#9CA69D]">
                        {layerCount > 1 ? `${layerCount} FX layers` : '1 FX emitter'}
                      </div>
                    </div>
                  </div>
                  <GripVertical
                    size={13}
                    className="shrink-0 text-[#5F6960] dark:text-[#6E786F] group-hover:text-[#DEC37E] mt-0.5"
                  />
                </div>

                <p
                  className={`text-[10px] leading-snug text-[#555F56] dark:text-[#9CA69D] ${
                    wideMode ? 'mt-1 line-clamp-1' : 'mt-1.5 line-clamp-2'
                  }`}
                >
                  {tpl.summary}
                </p>

                <div className={`flex items-center justify-between gap-1 ${wideMode ? 'mt-1' : 'mt-2'}`}>
                  <span
                    className="text-[10px] font-bold"
                    style={{ color: isSelectedForClickDrop ? '#DEC37E' : tpl.accentHex }}
                  >
                    {isSelectedForClickDrop ? 'Click scene to place' : 'Drag to scene'}
                  </span>
                  <div className="flex items-center gap-1">
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomTemplate(tpl.id);
                        }}
                        className="p-1 rounded-md text-[#5F6960] dark:text-[#9CA69D] hover:text-[#C95E5E] hover:bg-[#C95E5E]/10"
                        title="Delete saved effect"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickPlaceCenter(tpl);
                      }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#E7ECE5] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] hover:bg-[#DEC37E] hover:text-[#1B1D19] hover:border-[#B49A52] text-[10px] font-bold text-[#1A201B] dark:text-[#EEF0EC] transition-colors"
                      title={`Place ${tpl.name} near center of scene`}
                    >
                      <Plus size={10} />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

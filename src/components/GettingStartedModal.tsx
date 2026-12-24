import {
  ArrowRight,
  Compass,
  FilePlus2,
  FolderOpen,
  GitFork,
  History,
  MapPin,
  Mountain,
  Search,
  Wand2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { type BuilderCategory, PRESETS, searchPresets } from '../standards/presets';

interface GettingStartedModalProps {
  hasPriorAutosave: boolean;
  priorAutosaveTitle?: string;
  savedDesignsCount: number;
  onSelectPreset: (presetId: string) => void;
  onOpenBuilder: (category: BuilderCategory) => void;
  onStartBlank: () => void;
  onResumeAutosave: () => void;
  onOpenDesignLibrary: () => void;
}

const CATEGORY_CARDS: {
  id: BuilderCategory;
  title: string;
  subtitle: string;
  standardsNote: string;
  builderBtnLabel: string;
}[] = [
  {
    id: 'interstate',
    title: 'Interstate',
    subtitle: 'Freeways, HOV / Express Lanes, On & Off Ramps, C-D Splits & System Interchanges',
    standardsNote: 'AASHTO Green Book Ch. 8 & 10 · MUTCD Figs. 3B-8–3B-10',
    builderBtnLabel: 'Open Custom Interstate Builder',
  },
  {
    id: 'intersection',
    title: 'Intersection',
    subtitle: 'Signalized 4-Way, T-Intersections, Roundabouts, SPUI/CFI, Bike, Red Bus & TRAX LRT',
    standardsNote: 'AASHTO Green Book Ch. 9 · MUTCD Ch. 3B/3C/8B · PROWAG',
    builderBtnLabel: 'Open Custom Intersection Builder',
  },
  {
    id: 'rural_highway',
    title: 'Rural Highway',
    subtitle: '2-Lane Highways, 2+1 Passing Lanes, Winding Canyons, River Bridges & Escape Ramps',
    standardsNote: 'AASHTO Green Book Ch. 3, 6 & 7 · UDOT Rural Standards',
    builderBtnLabel: 'Open Custom Rural Highway Builder',
  },
];

export function GettingStartedModal({
  hasPriorAutosave,
  priorAutosaveTitle,
  savedDesignsCount,
  onSelectPreset,
  onOpenBuilder,
  onStartBlank,
  onResumeAutosave,
  onOpenDesignLibrary,
}: GettingStartedModalProps) {
  const [activeCategory, setActiveCategory] = useState<BuilderCategory>('interstate');
  const [searchQuery, setSearchQuery] = useState('');
  useModalEscape(onStartBlank);

  const activeMeta = CATEGORY_CARDS.find((c) => c.id === activeCategory)!;
  const visiblePresets = searchPresets(searchQuery, activeCategory);
  const isSearching = searchQuery.trim().length > 0;

  return (
    <div
      id="getting-started-modal"
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gs-title"
      onClick={onStartBlank}
    >
      <div className="modal-card gs-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="gs-header">
          <div>
            <div className="gs-eyebrow">UDOT · FHWA MUTCD 11th Edition · AASHTO Green Book</div>
            <h2 id="gs-title" className="gs-title">
              Getting Started — Choose a Roadway Builder
            </h2>
            <p className="gs-subtitle">
              Select a roadway environment below to launch its custom guided builder or search real Utah intersections &amp; standards presets by road or city.
            </p>
          </div>
          <button
            id="gs-close-btn"
            type="button"
            className="btn icon-only"
            onClick={onStartBlank}
            aria-label="Close and start on blank sheet"
            title="Start on Blank Sheet"
          >
            <X size={15} />
          </button>
        </div>

        <div className="gs-body">
          {/* 1. Three Primary Roadway Builder Options */}
          <div className="gs-category-grid" role="tablist" aria-label="Roadway builder categories">
            {CATEGORY_CARDS.map((cat) => {
              const isSelected = activeCategory === cat.id;
              const count = PRESETS.filter((p) => p.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  id={`gs-cat-${cat.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`gs-category-card ${isSelected ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <div className="gs-cat-top">
                    <div className={`gs-cat-icon ${cat.id}`}>
                      {cat.id === 'interstate' ? (
                        <Compass size={17} />
                      ) : cat.id === 'intersection' ? (
                        <GitFork size={17} />
                      ) : (
                        <Mountain size={17} />
                      )}
                    </div>
                    <span className="gs-cat-count">{count} presets</span>
                  </div>
                  <div className="gs-cat-title">{cat.title}</div>
                  <div className="gs-cat-desc">{cat.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* 2. Custom Builder Banner for Selected Category */}
          <div className="gs-builder-banner">
            <div className="gs-builder-banner-info">
              <div className="gs-builder-banner-title">
                Custom {activeMeta.title} Builder Wizard
              </div>
              <div className="gs-builder-banner-sub">
                {activeCategory === 'intersection'
                  ? 'Configure bidirectional travel lanes (EB/WB & NB/SB), left/right turn pockets, green bike lanes, and light rail or red bus lanes.'
                  : activeCategory === 'interstate'
                    ? 'Configure mainline lanes, HOV / Express lanes, median barrier, and AASHTO on-ramp / off-ramp designs.'
                    : 'Configure 2-lane or 4-lane rural cross-sections, 2+1 passing lanes, shoulders, rumble strips, canyon curves, bridges & truck ramps.'}
              </div>
            </div>
            <button
              id="gs-open-builder-btn"
              type="button"
              className="btn primary"
              onClick={() => onOpenBuilder(activeCategory)}
            >
              <Wand2 size={14} />
              {activeMeta.builderBtnLabel}
            </button>
          </div>

          {/* 3. Searchable Presets (Filter by Intersection, Road, or City) */}
          <div className="gs-presets-section">
            <div className="gs-presets-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span>
                {isSearching
                  ? `Matching Presets (${visiblePresets.length})`
                  : `${activeMeta.title} Presets (${visiblePresets.length})`}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 220px', maxWidth: 320, position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, color: 'var(--ink-muted)', pointerEvents: 'none' }} />
                <input
                  id="gs-preset-search"
                  type="text"
                  className="insp-input"
                  style={{ width: '100%', paddingLeft: 28, paddingRight: searchQuery ? 26 : 10, height: 28, fontSize: 12 }}
                  placeholder="Search by intersection or city (e.g. Moab, Ogden)…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: 6,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--ink-muted)',
                      cursor: 'pointer',
                      padding: 2,
                      display: 'flex',
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              {!isSearching && <span className="gs-standards-pill">{activeMeta.standardsNote}</span>}
            </div>
            <div className="gs-preset-grid">
              {visiblePresets.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', padding: '18px 12px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 12.5 }}>
                  No presets matched &ldquo;{searchQuery}&rdquo;. Try a road name (US-89, Harrison, I-15) or city (Ogden, Layton, Moab, Price, Provo, Orem, St. George).
                </div>
              ) : (
                visiblePresets.map((preset) => (
                  <button
                    key={preset.id}
                    id={`gs-preset-${preset.id}`}
                    type="button"
                    className="gs-preset-card"
                    onClick={() => onSelectPreset(preset.id)}
                  >
                    <div className="gs-preset-head">
                      <span className="gs-preset-name">{preset.name}</span>
                      <ArrowRight size={14} className="gs-preset-arrow" />
                    </div>
                    {preset.city && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--accent)', marginBottom: 4 }}>
                        <MapPin size={11} />
                        {preset.city}, UT
                      </div>
                    )}
                    <div className="gs-preset-desc">{preset.description}</div>
                    <div className="gs-preset-tags">
                      {preset.tags.map((tag) => (
                        <span key={tag} className="gs-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="gs-footer">
          <div className="gs-footer-left">
            {hasPriorAutosave && (
              <button
                id="gs-resume-btn"
                type="button"
                className="btn"
                onClick={onResumeAutosave}
                title={priorAutosaveTitle ? `Resume "${priorAutosaveTitle}"` : 'Resume previous session'}
              >
                <History size={13} color="var(--accent)" />
                Resume Last Session
              </button>
            )}
            <button
              id="gs-open-library-btn"
              type="button"
              className="btn"
              onClick={onOpenDesignLibrary}
            >
              <FolderOpen size={13} />
              Import / Saved{savedDesignsCount > 0 ? ` (${savedDesignsCount})` : ''}
            </button>
          </div>
          <button id="gs-blank-sheet-btn" type="button" className="btn" onClick={onStartBlank}>
            <FilePlus2 size={13} />
            Start with Blank Sheet
          </button>
        </div>
      </div>
    </div>
  );
}

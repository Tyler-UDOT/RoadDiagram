import { Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface CommandPaletteAction {
  id: string;
  title: string;
  subtitle: string;
  category: 'Add Road' | 'Add Feature / Sign' | 'Preset' | 'View & Tools';
  keywords: string;
  run: () => void;
}

export function CommandPaletteModal({
  actions,
  onClose,
}: {
  actions: CommandPaletteAction[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 18);
    const terms = q.split(/\s+/);
    return actions
      .filter((a) => {
        const hay = `${a.title} ${a.subtitle} ${a.category} ${a.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 24);
  }, [actions, query]);

  const execute = (act: CommandPaletteAction | undefined) => {
    if (!act) return;
    act.run();
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onClick={onClose}
    >
      <div
        className="cmd-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[activeIdx]);
          }
        }}
      >
        <div className="cmd-header">
          <Search size={15} color="var(--ink-muted)" />
          <input
            ref={inputRef}
            className="cmd-input"
            type="text"
            placeholder="Search blocks, signs, presets, QA overlay, export… (↑↓ Enter)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            aria-label="Search commands and roadway items"
          />
          <button type="button" className="btn icon-only" onClick={onClose} aria-label="Close command palette">
            <X size={14} />
          </button>
        </div>

        <div className="cmd-list" role="listbox">
          {filtered.length === 0 ? (
            <div className="cmd-empty">No matching blocks, signs, or commands for &ldquo;{query}&rdquo;.</div>
          ) : (
            filtered.map((act, idx) => (
              <button
                key={act.id}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={`cmd-item ${idx === activeIdx ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => execute(act)}
              >
                <div className="cmd-item-main">
                  <span className="cmd-item-title">{act.title}</span>
                  <span className="cmd-item-sub">{act.subtitle}</span>
                </div>
                <span className="cmd-item-cat">{act.category}</span>
              </button>
            ))
          )}
        </div>

        <div className="cmd-footer">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={12} color="var(--accent)" />
            Press <kbd>Ctrl+K</kbd> anytime to add roads, signs, or toggle overlays
          </span>
          <span>{filtered.length} shown</span>
        </div>
      </div>
    </div>
  );
}

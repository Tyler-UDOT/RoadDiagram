import {
  ChevronDown,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Layers,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PRESETS } from '../standards/presets';
import type {
  DisplayUnit,
  ScaleMode,
  SheetSettings,
  UiMode,
  VisualStyle,
} from '../types/road';

interface TopBarProps {
  sheet: SheetSettings;
  effectiveScaleLabel: string;
  canUndo: boolean;
  canRedo: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCommandPalette: () => void;
  onUpdateSheet: (patch: Partial<SheetSettings>) => void;
  onChangeScaleMode: (mode: ScaleMode) => void;
  onLoadPreset: (presetId: string) => void;
  onOpenGettingStarted: () => void;
  onOpenWizard: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveJson: () => void;
  onOpenJson: () => void;
  onOpenExport: () => void;
  onQuickExportSvg: () => void;
}

export function TopBar({
  sheet,
  effectiveScaleLabel,
  canUndo,
  canRedo,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  onOpenCommandPalette,
  onUpdateSheet,
  onChangeScaleMode,
  onLoadPreset,
  onOpenGettingStarted,
  onOpenWizard,
  onUndo,
  onRedo,
  onSaveJson,
  onOpenJson,
  onOpenExport,
  onQuickExportSvg,
}: TopBarProps) {
  const [sheetPopOpen, setSheetPopOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sheetPopOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setSheetPopOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [sheetPopOpen]);

  const unitFactor = sheet.displayUnit === 'ft' ? 12 : 1;
  const dispW = Number((sheet.widthIn / unitFactor).toFixed(2));
  const dispH = Number((sheet.heightIn / unitFactor).toFixed(2));
  const scaleShort =
    sheet.scaleMode === 'real_life'
      ? 'Real 1:1'
      : sheet.scaleMode === 'fit_to_page'
        ? 'Fit Page'
        : 'Tabletop';

  const setDim = (axis: 'widthIn' | 'heightIn', raw: string) => {
    const num = parseFloat(raw);
    if (!Number.isFinite(num) || num <= 0) return;
    const inches = Math.max(6, Math.min(360, num * unitFactor));
    onUpdateSheet({ [axis]: inches });
  };

  return (
    <header className="topbar" role="banner">
      {/* Left Panel Toggle + Brand */}
      <div className="topbar-group">
        <button
          id="toggle-left-panel-btn"
          type="button"
          className={`btn icon-only ${leftOpen ? '' : 'primary'}`}
          onClick={onToggleLeft}
          title={leftOpen ? 'Hide Left Palette' : 'Show Left Palette'}
          aria-label="Toggle left palette"
        >
          <PanelLeft size={14} />
        </button>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
              <path d="M2 13L6 3M14 13L10 3" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M8 3V6M8 8.5V11.5" stroke="#F5C400" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div className="brand-text">
            <h1 className="brand-title">RoadCraft TTC</h1>
            <span className="brand-subtitle">UDOT · MUTCD 11th</span>
          </div>
        </div>
      </div>

      {/* Getting Started + Presets + Guided Builder + Ctrl+K Quick Search */}
      <div className="topbar-group">
        <button
          id="open-getting-started-btn"
          type="button"
          className="btn icon-only"
          onClick={onOpenGettingStarted}
          title="Getting Started / New Sheet & Roadway Builders"
          aria-label="Open Getting Started screen"
        >
          <FilePlus2 size={13} color="var(--accent)" />
        </button>
        <select
          id="preset-select"
          className="topbar-select"
          style={{ width: 112 }}
          aria-label="Load roadway preset"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              onLoadPreset(e.target.value);
              e.target.value = '';
            }
          }}
        >
          <option value="" disabled>
            Presets ({PRESETS.length})…
          </option>
          <optgroup label="Interstate">
            {PRESETS.filter((p) => p.category === 'interstate').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Intersection">
            {PRESETS.filter((p) => p.category === 'intersection').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Rural Highway">
            {PRESETS.filter((p) => p.category === 'rural_highway').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        </select>
        <button
          id="open-wizard-btn"
          type="button"
          className="btn"
          onClick={onOpenWizard}
          title="Guided Intersection, Interstate & Rural Builder Wizard"
        >
          <Wand2 size={13} color="var(--accent)" />
          Wizard
        </button>
        <button
          id="open-cmd-palette-btn"
          type="button"
          className="btn"
          onClick={onOpenCommandPalette}
          title="Quick Search & Command Palette (Ctrl+K)"
        >
          <Search size={12} color="var(--ink-muted)" />
          <span>Quick Find</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, opacity: 0.65 }}>⌘K</span>
        </button>
      </div>

      <div className="topbar-divider" />

      {/* Style Toggle */}
      <div className="segmented" role="group" aria-label="Visual rendering style">
        <button
          id="style-textured-btn"
          type="button"
          className={sheet.visualStyle === 'textured' ? 'active' : ''}
          onClick={() => onUpdateSheet({ visualStyle: 'textured' as VisualStyle })}
          title="Textured realistic asphalt, concrete, grass, river & rock"
        >
          <Sparkles size={12} />
          Textured
        </button>
        <button
          id="style-vector-btn"
          type="button"
          className={sheet.visualStyle === 'vector' ? 'active' : ''}
          onClick={() => onUpdateSheet({ visualStyle: 'vector' as VisualStyle })}
          title="Clean flat NACTO/CAD vector style"
        >
          <Layers size={12} />
          Vector
        </button>
      </div>

      {/* Simple vs Engineer Mode Toggle */}
      <div className="segmented" role="group" aria-label="Interface complexity mode">
        <button
          id="mode-simple-btn"
          type="button"
          className={sheet.uiMode === 'simple' ? 'active' : ''}
          onClick={() => onUpdateSheet({ uiMode: 'simple' as UiMode })}
          title="Simple mode: streamlined controls for quick training mat creation"
        >
          Simple
        </button>
        <button
          id="mode-engineer-btn"
          type="button"
          className={sheet.uiMode === 'engineer' ? 'active' : ''}
          onClick={() => onUpdateSheet({ uiMode: 'engineer' as UiMode })}
          title="Engineer mode: unlocks skew angles, APWA utility offsets, lighting spacing, layers & UDOT QA"
        >
          Engineer
        </button>
      </div>

      {/* Decluttered Sheet & Scale Popover */}
      <div className="sheet-popover-wrap" ref={popRef}>
        <button
          id="sheet-scale-popover-btn"
          type="button"
          className={`btn ${sheetPopOpen ? 'primary' : ''}`}
          onClick={() => setSheetPopOpen((v) => !v)}
          title="Sheet Size, Scale Mode & Printed Lane Width"
        >
          <SlidersHorizontal size={12} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
            {dispW}×{dispH}{sheet.displayUnit}
          </span>
          <span style={{ fontSize: 10, opacity: 0.75 }}>· {scaleShort}</span>
          <ChevronDown size={12} />
        </button>

        {sheetPopOpen && (
          <div className="sheet-popover" role="dialog" aria-label="Sheet size and scale settings">
            <div className="sheet-popover-title">Scale Mode</div>
            <div className="segmented" role="group" aria-label="Scale mode">
              <button
                id="scale-real-btn"
                type="button"
                className={sheet.scaleMode === 'real_life' ? 'active' : ''}
                onClick={() => onChangeScaleMode('real_life')}
              >
                Real-Life
              </button>
              <button
                id="scale-fit-btn"
                type="button"
                className={sheet.scaleMode === 'fit_to_page' ? 'active' : ''}
                onClick={() => onChangeScaleMode('fit_to_page')}
              >
                Fit Page
              </button>
              <button
                id="scale-tabletop-btn"
                type="button"
                className={sheet.scaleMode === 'tabletop' ? 'active' : ''}
                onClick={() => onChangeScaleMode('tabletop')}
              >
                Tabletop
              </button>
            </div>

            <div className="sheet-popover-title">Printout Dimensions</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                id="sheet-width-input"
                className="insp-input mono"
                style={{ width: 64 }}
                type="number"
                min={sheet.displayUnit === 'ft' ? 1 : 8}
                max={sheet.displayUnit === 'ft' ? 30 : 360}
                step={sheet.displayUnit === 'ft' ? 0.5 : 1}
                value={dispW}
                onChange={(e) => setDim('widthIn', e.target.value)}
                aria-label="Printout width"
              />
              <span style={{ color: 'var(--ink-muted)', fontSize: 11 }}>×</span>
              <input
                id="sheet-height-input"
                className="insp-input mono"
                style={{ width: 64 }}
                type="number"
                min={sheet.displayUnit === 'ft' ? 0.5 : 6}
                max={sheet.displayUnit === 'ft' ? 20 : 240}
                step={sheet.displayUnit === 'ft' ? 0.5 : 1}
                value={dispH}
                onChange={(e) => setDim('heightIn', e.target.value)}
                aria-label="Printout height"
              />
              <select
                id="sheet-unit-select"
                className="insp-select"
                style={{ width: 58 }}
                value={sheet.displayUnit}
                onChange={(e) => onUpdateSheet({ displayUnit: e.target.value as DisplayUnit })}
                aria-label="Printout dimension unit"
              >
                <option value="ft">ft</option>
                <option value="in">in</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="insp-label">Printed 12&apos; Lane (in)</span>
              <input
                id="lane-width-input"
                className="insp-input mono"
                style={{ width: 68 }}
                type="number"
                min={0.5}
                max={6}
                step={0.1}
                value={sheet.printedLaneWidthIn}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v) && v >= 0.4 && v <= 8) {
                    onUpdateSheet({ printedLaneWidthIn: v });
                  }
                }}
                aria-label="Printed 12-foot lane width in inches"
              />
            </div>

            <div className="callout ok" style={{ margin: 0, fontSize: 11 }}>
              Active Scale: <strong style={{ fontFamily: 'var(--font-mono)' }}>{effectiveScaleLabel}</strong>
            </div>
          </div>
        )}
      </div>

      <div className="topbar-spacer" />

      {/* Undo/Redo + I/O + Exports + Right Panel Toggle */}
      <div className="topbar-group">
        <button id="undo-btn" type="button" className="btn icon-only" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Undo2 size={13} />
        </button>
        <button id="redo-btn" type="button" className="btn icon-only" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
          <Redo2 size={13} />
        </button>
        <button id="open-json-btn" type="button" className="btn icon-only" onClick={onOpenJson} title="Import Design or Open Saved Designs (Ctrl+O)" aria-label="Import or open saved designs">
          <FolderOpen size={13} />
        </button>
        <button id="save-json-btn" type="button" className="btn icon-only" onClick={onSaveJson} title="Save Design & Export .roadmat.json (Ctrl+S)" aria-label="Save and export design">
          <Save size={13} />
        </button>
        <button id="quick-export-svg-btn" type="button" className="btn" style={{ padding: '0 7px' }} onClick={onQuickExportSvg} title="Download Layered SVG">
          <FileCode2 size={13} />
          SVG
        </button>
        <button id="open-export-btn" type="button" className="btn primary" style={{ padding: '0 9px' }} onClick={onOpenExport} title="Export PDF, Instructor Key & Scaled Cutouts">
          <Download size={13} />
          Export
        </button>
        <button
          id="toggle-right-panel-btn"
          type="button"
          className={`btn icon-only ${rightOpen ? '' : 'primary'}`}
          onClick={onToggleRight}
          title={rightOpen ? 'Hide Inspector Panel' : 'Show Inspector Panel'}
          aria-label="Toggle inspector panel"
        >
          <PanelRight size={14} />
        </button>
      </div>
    </header>
  );
}

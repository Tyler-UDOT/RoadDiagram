import {
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Layers,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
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
  const unitFactor = sheet.displayUnit === 'ft' ? 12 : 1;
  const dispW = Number((sheet.widthIn / unitFactor).toFixed(2));
  const dispH = Number((sheet.heightIn / unitFactor).toFixed(2));

  const setDim = (axis: 'widthIn' | 'heightIn', raw: string) => {
    const num = parseFloat(raw);
    if (!Number.isFinite(num) || num <= 0) return;
    const inches = Math.max(6, Math.min(360, num * unitFactor));
    onUpdateSheet({ [axis]: inches });
  };

  return (
    <header className="topbar" role="banner">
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

      {/* Getting Started + Categorized Presets + Guided Builder Wizard */}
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
          style={{ width: 106 }}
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
      </div>

      <div className="topbar-divider" />

      {/* 3-Mode Scale Selector: Real-Life | Fit to Page | Tabletop */}
      <div className="segmented" role="group" aria-label="Scale mode">
        <button
          id="scale-real-btn"
          type="button"
          className={sheet.scaleMode === 'real_life' ? 'active' : ''}
          onClick={() => onChangeScaleMode('real_life')}
          title="Real-Life 1:1 Scale: true Green Book/MUTCD longitudinal lengths at target lane width"
        >
          Real-Life
        </button>
        <button
          id="scale-fit-btn"
          type="button"
          className={sheet.scaleMode === 'fit_to_page' ? 'active' : ''}
          onClick={() => onChangeScaleMode('fit_to_page')}
          title="Fit to Page: auto-scales the entire network uniformly inside your printout size"
        >
          Fit Page
        </button>
        <button
          id="scale-tabletop-btn"
          type="button"
          className={sheet.scaleMode === 'tabletop' ? 'active' : ''}
          onClick={() => onChangeScaleMode('tabletop')}
          title="Tabletop Training Scale: locks miniature lane width (2.5 in) and compresses straights with // callouts"
        >
          Tabletop
        </button>
      </div>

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
          title="Engineer mode: unlocks skew angles, custom lane widths, barriers, layer manager & UDOT compliance audit"
        >
          Engineer
        </button>
      </div>

      <div className="topbar-divider" />

      {/* Custom Printout Size & Lane Width */}
      <div className="topbar-group">
        <div className="topbar-field" title="Custom printout width × height">
          <input
            id="sheet-width-input"
            className="topbar-num-input"
            style={{ width: 32 }}
            type="number"
            min={sheet.displayUnit === 'ft' ? 1 : 8}
            max={sheet.displayUnit === 'ft' ? 30 : 360}
            step={sheet.displayUnit === 'ft' ? 0.5 : 1}
            value={dispW}
            onChange={(e) => setDim('widthIn', e.target.value)}
            aria-label="Printout width"
          />
          <span style={{ color: 'var(--ink-muted)', fontSize: 10 }}>×</span>
          <input
            id="sheet-height-input"
            className="topbar-num-input"
            style={{ width: 32 }}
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
            className="topbar-select compact"
            value={sheet.displayUnit}
            onChange={(e) => onUpdateSheet({ displayUnit: e.target.value as DisplayUnit })}
            aria-label="Printout dimension unit"
          >
            <option value="ft">ft</option>
            <option value="in">in</option>
          </select>
        </div>

        <div className="topbar-field" title="Printed width of a standard 12 ft lane (inches)">
          <span className="topbar-field-label">L</span>
          <input
            id="lane-width-input"
            className="topbar-num-input"
            style={{ width: 34 }}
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
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-secondary)' }}>&quot;</span>
        </div>

        <div className="scale-readout" title="Active printed engineering scale">
          {effectiveScaleLabel}
        </div>
      </div>

      <div className="topbar-spacer" />

      {/* Undo/Redo + I/O + Exports */}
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
        <button id="open-export-btn" type="button" className="btn primary" style={{ padding: '0 8px' }} onClick={onOpenExport} title="Export PDF, Instructor Key & Scaled Cutouts">
          <Download size={13} />
          Export
        </button>
      </div>
    </header>
  );
}

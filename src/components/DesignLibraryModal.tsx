import {
  AlertTriangle,
  Bookmark,
  Check,
  ClipboardCopy,
  Download,
  FileJson2,
  FolderOpen,
  HardDrive,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import {
  loadDesignFile,
  parseDesignJson,
  saveProjectJson,
  serializeDesignJson,
  slugifyFilename,
  type ParsedDesignResult,
  type SavedDesignEntry,
} from '../export/projectIo';
import type { CustomBlockTemplate, ProjectState } from '../types/road';

export type DesignModalTab = 'save' | 'import' | 'library';

interface DesignLibraryModalProps {
  initialTab?: DesignModalTab;
  initialPendingImport?: ParsedDesignResult | null;
  project: ProjectState;
  customBlocks: CustomBlockTemplate[];
  savedDesigns: SavedDesignEntry[];
  activeDesignId: string | null;
  onSaveToLibrary: (name: string, description: string, overwriteId?: string) => void;
  onOpenSavedDesign: (entry: SavedDesignEntry) => void;
  onDeleteSavedDesign: (id: string) => void;
  onImportDesign: (parsed: ParsedDesignResult, includeCustomBlocks: boolean) => void;
  onUpdateTitleSubtitle: (title: string, subtitle: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function formatDims(wIn: number, hIn: number): string {
  const wFt = wIn / 12;
  const hFt = hIn / 12;
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  return `${fmt(wFt)} ft × ${fmt(hFt)} ft`;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function DesignLibraryModal({
  initialTab = 'save',
  initialPendingImport = null,
  project,
  customBlocks,
  savedDesigns,
  activeDesignId,
  onSaveToLibrary,
  onOpenSavedDesign,
  onDeleteSavedDesign,
  onImportDesign,
  onUpdateTitleSubtitle,
  onClose,
  onNotify,
}: DesignLibraryModalProps) {
  const [tab, setTab] = useState<DesignModalTab>(initialPendingImport ? 'import' : initialTab);
  useModalEscape(onClose);
  const [designName, setDesignName] = useState(project.sheet.title || 'Untitled Road Diagram');
  const [designNotes, setDesignNotes] = useState(project.sheet.subtitle || '');
  const [includeMyBlocks, setIncludeMyBlocks] = useState(true);
  const [copiedJson, setCopiedJson] = useState(false);

  // Import state
  const [isDragging, setIsDragging] = useState(false);
  const [pendingImport, setPendingImport] = useState<ParsedDesignResult | null>(initialPendingImport);
  const [importError, setImportError] = useState<string | null>(null);
  const [importCustomBlocks, setImportCustomBlocks] = useState(true);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeEntry = savedDesigns.find((d) => d.id === activeDesignId) ?? null;

  const handleExportFile = () => {
    const cleanName = designName.trim() || project.sheet.title || 'road-diagram';
    onUpdateTitleSubtitle(cleanName, designNotes);
    saveProjectJson(project, `${slugifyFilename(cleanName)}.roadmat.json`, {
      name: cleanName,
      description: designNotes,
      customBlocks: includeMyBlocks ? customBlocks : undefined,
    });
    onNotify(`Exported "${cleanName}.roadmat.json"`);
  };

  const handleSaveBrowser = (overwriteExisting: boolean) => {
    const cleanName = designName.trim() || 'Untitled Road Diagram';
    onSaveToLibrary(cleanName, designNotes, overwriteExisting && activeEntry ? activeEntry.id : undefined);
  };

  const handleCopyJson = async () => {
    try {
      const json = serializeDesignJson(project, {
        name: designName.trim() || project.sheet.title,
        description: designNotes,
        customBlocks: includeMyBlocks ? customBlocks : undefined,
      });
      await navigator.clipboard.writeText(json);
      setCopiedJson(true);
      onNotify('Copied design JSON to clipboard');
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      onNotify('Clipboard access blocked — use Export .roadmat.json File instead');
    }
  };

  const handleFileSelected = async (file: File) => {
    setImportError(null);
    try {
      const parsed = await loadDesignFile(file);
      setPendingImport(parsed);
      setImportCustomBlocks(parsed.customBlocks.length > 0);
    } catch (err) {
      setPendingImport(null);
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleParsePasted = () => {
    setImportError(null);
    if (!pasteText.trim()) {
      setImportError('Paste a .roadmat.json design snippet first.');
      return;
    }
    try {
      const parsed = parseDesignJson(pasteText);
      setPendingImport(parsed);
      setImportCustomBlocks(parsed.customBlocks.length > 0);
    } catch (err) {
      setPendingImport(null);
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="designs-modal-title"
      onClick={onClose}
    >
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileJson2 size={16} color="var(--accent)" />
            <h2 id="designs-modal-title">Save, Export &amp; Import Designs</h2>
          </div>
          <button type="button" className="btn icon-only" onClick={onClose} aria-label="Close designs modal">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {/* Top Tabs */}
          <div className="segmented full" role="tablist" aria-label="Design storage actions">
            <button
              id="designs-tab-save"
              type="button"
              role="tab"
              aria-selected={tab === 'save'}
              className={tab === 'save' ? 'active' : ''}
              onClick={() => setTab('save')}
            >
              <Download size={13} />
              Save &amp; Export
            </button>
            <button
              id="designs-tab-import"
              type="button"
              role="tab"
              aria-selected={tab === 'import'}
              className={tab === 'import' ? 'active' : ''}
              onClick={() => setTab('import')}
            >
              <Upload size={13} />
              Import File
            </button>
            <button
              id="designs-tab-library"
              type="button"
              role="tab"
              aria-selected={tab === 'library'}
              className={tab === 'library' ? 'active' : ''}
              onClick={() => setTab('library')}
            >
              <Bookmark size={13} />
              Saved Designs ({savedDesigns.length})
            </button>
          </div>

          {/* TAB 1: SAVE & EXPORT */}
          {tab === 'save' && (
            <div className="design-tab-panel">
              <div className="callout ok">
                Current Canvas: <strong>{project.blocks.length} blocks</strong> ·{' '}
                <strong>{project.connections.length} links</strong> ·{' '}
                <strong>{(project.assets ?? []).length} assets</strong> ·{' '}
                <strong>{formatDims(project.sheet.widthIn, project.sheet.heightIn)}</strong>
              </div>

              <div className="design-form-group">
                <label className="design-field-label" htmlFor="design-name-input">
                  Design Name
                </label>
                <input
                  id="design-name-input"
                  className="insp-input"
                  style={{ width: '100%', textAlign: 'left' }}
                  type="text"
                  value={designName}
                  onChange={(e) => setDesignName(e.target.value)}
                  placeholder="e.g. I-15 Exit 298 Work Zone"
                />
              </div>

              <div className="design-form-group">
                <label className="design-field-label" htmlFor="design-notes-input">
                  Notes / Subtitle (saved in file &amp; title block)
                </label>
                <input
                  id="design-notes-input"
                  className="insp-input"
                  style={{ width: '100%', textAlign: 'left' }}
                  type="text"
                  value={designNotes}
                  onChange={(e) => setDesignNotes(e.target.value)}
                  placeholder="Optional training notes or scenario description"
                />
              </div>

              {customBlocks.length > 0 && (
                <label
                  className="toggle-row"
                  style={{ padding: '7px 10px', background: 'var(--surface-subtle)', borderRadius: 6 }}
                >
                  <span className="insp-label">
                    Include my <strong>{customBlocks.length} custom block(s)</strong> in exported file
                  </span>
                  <input
                    type="checkbox"
                    checked={includeMyBlocks}
                    onChange={(e) => setIncludeMyBlocks(e.target.checked)}
                  />
                </label>
              )}

              <div className="design-action-grid">
                <div className="design-action-card">
                  <div className="design-action-head">
                    <Download size={16} color="var(--accent)" />
                    <div>
                      <div className="design-action-title">Export Portable File</div>
                      <div className="design-action-sub">
                        Downloads <code>.roadmat.json</code> to back up, share, or resume on any device.
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <button
                      id="export-design-file-btn"
                      type="button"
                      className="btn primary"
                      style={{ flex: 1 }}
                      onClick={handleExportFile}
                    >
                      <Download size={13} />
                      Download .roadmat.json
                    </button>
                    <button
                      id="copy-design-json-btn"
                      type="button"
                      className="btn"
                      onClick={handleCopyJson}
                      title="Copy full design JSON to clipboard"
                    >
                      {copiedJson ? <Check size={13} color="#16A34A" /> : <ClipboardCopy size={13} />}
                      {copiedJson ? 'Copied' : 'Copy JSON'}
                    </button>
                  </div>
                </div>

                <div className="design-action-card">
                  <div className="design-action-head">
                    <HardDrive size={16} color="var(--accent)" />
                    <div>
                      <div className="design-action-title">Save to Browser Library</div>
                      <div className="design-action-sub">
                        Keeps named snapshots right in this browser so you can switch designs in one click.
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    {activeEntry ? (
                      <>
                        <button
                          id="update-saved-design-btn"
                          type="button"
                          className="btn"
                          style={{ flex: 1 }}
                          onClick={() => handleSaveBrowser(true)}
                        >
                          Update &ldquo;{activeEntry.name}&rdquo;
                        </button>
                        <button
                          id="save-new-design-btn"
                          type="button"
                          className="btn"
                          onClick={() => handleSaveBrowser(false)}
                        >
                          Save as New
                        </button>
                      </>
                    ) : (
                      <button
                        id="save-to-library-btn"
                        type="button"
                        className="btn"
                        style={{ flex: 1 }}
                        onClick={() => handleSaveBrowser(false)}
                      >
                        <Bookmark size={13} />
                        Save to Browser Library
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IMPORT DESIGN FILE */}
          {tab === 'import' && (
            <div className="design-tab-panel">
              <div
                id="design-import-dropzone"
                className={`design-dropzone ${isDragging ? 'dragging' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileSelected(f);
                }}
              >
                <Upload size={22} color="var(--accent)" />
                <div className="design-dropzone-title">
                  Drop a <code>.roadmat.json</code> file here, or click to browse
                </div>
                <div className="design-dropzone-sub">
                  Supports v2 RoadCraft design bundles and legacy v1 project JSON files.
                </div>
              </div>

              <input
                ref={fileInputRef}
                id="design-modal-file-input"
                type="file"
                accept=".json,.roadmat.json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelected(f);
                  e.target.value = '';
                }}
              />

              {/* Optional Paste JSON toggle */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  id="toggle-paste-json-btn"
                  type="button"
                  className="btn"
                  onClick={() => setShowPasteBox((v) => !v)}
                >
                  {showPasteBox ? 'Hide Paste JSON' : 'Or Paste Design JSON…'}
                </button>
                {pendingImport && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPendingImport(null);
                      setImportError(null);
                    }}
                  >
                    Clear Preview
                  </button>
                )}
              </div>

              {showPasteBox && (
                <div className="design-paste-box">
                  <textarea
                    id="paste-design-json-textarea"
                    className="design-textarea"
                    rows={5}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder='Paste exported .roadmat.json content here…'
                  />
                  <button
                    id="parse-pasted-json-btn"
                    type="button"
                    className="btn"
                    onClick={handleParsePasted}
                  >
                    Validate &amp; Preview JSON
                  </button>
                </div>
              )}

              {importError && (
                <div className="callout warn" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={15} />
                  <span>{importError}</span>
                </div>
              )}

              {/* Validated Import Preview Card */}
              {pendingImport && (
                <div id="import-preview-card" className="design-preview-card">
                  <div className="design-preview-title">{pendingImport.meta.name}</div>
                  {pendingImport.meta.description && (
                    <div className="design-preview-desc">{pendingImport.meta.description}</div>
                  )}
                  <div className="design-preview-badges">
                    <span>{pendingImport.meta.blockCount} blocks</span>
                    <span>{pendingImport.meta.connectionCount} links</span>
                    <span>{pendingImport.meta.assetCount} assets</span>
                    <span>{formatDims(pendingImport.meta.sheetWidthIn, pendingImport.meta.sheetHeightIn)}</span>
                    <span>{pendingImport.meta.scaleMode.replace(/_/g, ' ').toUpperCase()}</span>
                  </div>
                  <div className="design-preview-date">Saved: {formatDate(pendingImport.meta.savedAt)}</div>

                  {pendingImport.warnings.length > 0 && (
                    <div className="callout warn" style={{ marginTop: 6 }}>
                      {pendingImport.warnings.join(' ')}
                    </div>
                  )}

                  {pendingImport.customBlocks.length > 0 && (
                    <label className="toggle-row" style={{ marginTop: 6 }}>
                      <span className="insp-label">
                        Also import <strong>{pendingImport.customBlocks.length} bundled custom block(s)</strong> into My Blocks
                      </span>
                      <input
                        type="checkbox"
                        checked={importCustomBlocks}
                        onChange={(e) => setImportCustomBlocks(e.target.checked)}
                      />
                    </label>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      id="confirm-import-design-btn"
                      type="button"
                      className="btn primary"
                      style={{ flex: 1 }}
                      onClick={() => {
                        onImportDesign(pendingImport, importCustomBlocks);
                        onClose();
                      }}
                    >
                      <FolderOpen size={13} />
                      Open Design on Canvas
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SAVED DESIGNS LIBRARY */}
          {tab === 'library' && (
            <div className="design-tab-panel">
              {savedDesigns.length === 0 ? (
                <div className="design-empty-library">
                  <Bookmark size={22} color="var(--ink-muted)" />
                  <div style={{ fontWeight: 600 }}>No saved designs in your browser library yet</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Use the <strong>Save &amp; Export</strong> tab to save named versions of your road diagrams for quick recall later.
                  </div>
                  <button type="button" className="btn primary" onClick={() => setTab('save')}>
                    Save Current Design
                  </button>
                </div>
              ) : (
                <div className="design-library-list">
                  {savedDesigns.map((entry) => {
                    const isActive = entry.id === activeDesignId;
                    return (
                      <div
                        key={entry.id}
                        className={`design-library-item ${isActive ? 'active' : ''}`}
                      >
                        <div className="design-library-info">
                          <div className="design-library-name">
                            {entry.name}
                            {isActive && <span className="design-active-pill">Active</span>}
                          </div>
                          <div className="design-library-meta">
                            {entry.blockCount} blocks · {formatDims(entry.sheetWidthIn, entry.sheetHeightIn)} ·{' '}
                            {entry.scaleMode.replace(/_/g, ' ')} · Saved {formatDate(entry.savedAt)}
                          </div>
                        </div>
                        <div className="design-library-actions">
                          <button
                            type="button"
                            className="btn primary"
                            onClick={() => {
                              onOpenSavedDesign(entry);
                              onClose();
                            }}
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            className="btn icon-only"
                            title="Export this saved design to .roadmat.json"
                            aria-label={`Export ${entry.name}`}
                            onClick={() => {
                              saveProjectJson(entry.project, `${slugifyFilename(entry.name)}.roadmat.json`, {
                                name: entry.name,
                                description: entry.description,
                              });
                              onNotify(`Exported "${entry.name}.roadmat.json"`);
                            }}
                          >
                            <Download size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn icon-only"
                            title="Delete saved design"
                            aria-label={`Delete ${entry.name}`}
                            onClick={() => onDeleteSavedDesign(entry.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <span style={{ fontSize: 11, color: 'var(--ink-muted)', marginRight: 'auto' }}>
            Tip: Press <code>Ctrl+S</code> to quick-save, <code>Ctrl+O</code> to import, or drag any{' '}
            <code>.roadmat.json</code> onto the canvas.
          </span>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

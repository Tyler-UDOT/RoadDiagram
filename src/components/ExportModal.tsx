import {
  ClipboardCheck,
  DraftingCompass,
  FileCode2,
  FileImage,
  FileJson2,
  FileSpreadsheet,
  FileText,
  Grid2x2,
  Layers,
  Scissors,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { useModalEscape } from '../hooks/useModalEscape';
import { downloadDxfFile } from '../export/exportDxf';
import {
  ENGINEERING_SHEET_SIZES,
  exportEngineeringPlanSetPdf,
  exportEngineeringSingleSheetPdf,
  type EngineeringSheetSize,
} from '../export/exportEngineeringPlan';
import {
  exportInstructorKeyPdf,
  exportScaledCutoutSheetPdf,
} from '../export/exportInstructorPack';
import {
  exportPosterTiledPdf,
  exportTexturedPlotterPdf,
  exportVectorPlotterPdf,
} from '../export/exportPdf';
import { downloadSvgFile } from '../export/exportSvg';
import { saveProjectJson } from '../export/projectIo';
import type { CustomBlockTemplate, ProjectState } from '../types/road';

type ExportMode =
  | 'eng_single_pdf'
  | 'eng_plan_set_pdf'
  | 'dxf'
  | 'vector_pdf'
  | 'textured_pdf'
  | 'poster_pdf'
  | 'svg'
  | 'design_json'
  | 'instructor_key'
  | 'cutout_sheet';

interface ExportModalProps {
  project: ProjectState;
  customBlocks?: CustomBlockTemplate[];
  includeSolution: boolean;
  onChangeIncludeSolution: (v: boolean) => void;
  getExportSvg: () => SVGSVGElement | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({
  project,
  customBlocks,
  includeSolution,
  onChangeIncludeSolution,
  getExportSvg,
  onClose,
  onNotify,
}: ExportModalProps) {
  const { sheet } = project;
  useModalEscape(onClose);
  const eff = computeEffectiveSheetScale(
    sheet,
    project.blocks,
    project.workZones,
    project.assets ?? [],
    project.dimensions ?? [],
  );
  const [mode, setMode] = useState<ExportMode>(
    sheet.visualStyle === 'engineering'
      ? 'eng_plan_set_pdf'
      : sheet.visualStyle === 'textured'
        ? 'textured_pdf'
        : 'vector_pdf',
  );
  const [engSize, setEngSize] = useState<EngineeringSheetSize>('ansi_b');
  const [paper, setPaper] = useState<'tabloid' | 'letter'>('tabloid');
  const [busy, setBusy] = useState(false);

  const safeSlug =
    sheet.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'road-diagram';

  const pw = paper === 'tabloid' ? 17 : 11;
  const ph = paper === 'tabloid' ? 11 : 8.5;
  const stepW = pw - 1.35;
  const stepH = ph - 1.35;
  const tileCols = Math.max(1, Math.ceil((sheet.widthIn - 0.35) / stepW));
  const tileRows = Math.max(1, Math.ceil((sheet.heightIn - 0.35) / stepH));
  const totalPages = tileCols * tileRows;

  const sizeLabel =
    sheet.displayUnit === 'ft'
      ? `${(sheet.widthIn / 12).toFixed(sheet.widthIn % 12 === 0 ? 0 : 1)} ft × ${(sheet.heightIn / 12).toFixed(sheet.heightIn % 12 === 0 ? 0 : 1)} ft`
      : `${sheet.widthIn}" × ${sheet.heightIn}"`;

  const handleRun = async () => {
    setBusy(true);
    try {
      if (mode === 'dxf') {
        downloadDxfFile(project, `${safeSlug}.dxf`);
        onNotify(`Saved AutoCAD / OpenRoads layered DXF "${safeSlug}.dxf" (12 NCS/UDOT layers)`);
        onClose();
        return;
      }
      if (mode === 'design_json') {
        saveProjectJson(project, `${safeSlug}.roadmat.json`, {
          name: sheet.title,
          description: sheet.subtitle,
          customBlocks,
        });
        onNotify(`Exported editable design "${safeSlug}.roadmat.json"`);
        onClose();
        return;
      }
      if (mode === 'instructor_key') {
        exportInstructorKeyPdf(project, `${safeSlug}-instructor-key.pdf`);
        onNotify('Saved UDOT Instructor Answer Key PDF');
        onClose();
        return;
      }
      if (mode === 'cutout_sheet') {
        exportScaledCutoutSheetPdf(project, `${safeSlug}-cutouts.pdf`);
        onNotify('Saved 1:1 Scale-Matched TTC Cutout Sheet PDF');
        onClose();
        return;
      }

      const svgEl = getExportSvg();
      if (!svgEl) {
        onNotify('Export SVG element not ready.');
        return;
      }
      if (mode === 'eng_single_pdf') {
        await exportEngineeringSingleSheetPdf(
          svgEl,
          project,
          engSize,
          `${safeSlug}-plan-C101-${engSize}.pdf`,
        );
        onNotify(`Saved Engineering Plan Sheet PDF (${ENGINEERING_SHEET_SIZES[engSize].label})`);
      } else if (mode === 'eng_plan_set_pdf') {
        await exportEngineeringPlanSetPdf(
          svgEl,
          project,
          engSize,
          `${safeSlug}-plan-set-${engSize}.pdf`,
        );
        onNotify(`Saved 3-Sheet UDOT Engineering Plan Set PDF (${ENGINEERING_SHEET_SIZES[engSize].label})`);
      } else if (mode === 'svg') {
        downloadSvgFile(svgEl, `${safeSlug}.svg`);
        onNotify(`Saved layered SVG (${sizeLabel})`);
      } else if (mode === 'vector_pdf') {
        await exportVectorPlotterPdf(svgEl, sheet, `${safeSlug}-vector.pdf`);
        onNotify(`Saved exact-scale Vector PDF (${sizeLabel})`);
      } else if (mode === 'textured_pdf') {
        await exportTexturedPlotterPdf(svgEl, sheet, `${safeSlug}-textured.pdf`, 110);
        onNotify(`Saved exact-scale Textured PDF (${sizeLabel})`);
      } else {
        const count = await exportPosterTiledPdf(svgEl, sheet, `${safeSlug}-poster-${paper}.pdf`, {
          paper,
        });
        onNotify(`Saved ${count}-page poster-tiled PDF (${paper === 'tabloid' ? '11×17' : '8.5×11'})`);
      }
      onClose();
    } catch (err) {
      onNotify(`Export error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const buttonLabel = busy
    ? 'Generating…'
    : mode === 'dxf'
      ? 'Download .dxf'
      : mode === 'eng_plan_set_pdf'
        ? 'Download 3-Sheet Plan Set PDF'
        : mode === 'eng_single_pdf'
          ? 'Download Plan Sheet PDF'
          : mode === 'svg'
            ? 'Download SVG'
            : mode === 'design_json'
              ? 'Download .roadmat.json'
              : 'Download PDF';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="export-modal-title" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="export-modal-title">Export Engineering Plans, CAD &amp; Training Mats ({sizeLabel})</h2>
          <button type="button" className="btn icon-only" onClick={onClose} aria-label="Close export modal">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="callout ok">
            Active Scale: <strong>{eff.engineeringScaleLabel}</strong> (12&apos; lane ={' '}
            <strong>{eff.effectiveLaneWidthIn.toFixed(2)}&quot;</strong>) · Mode:{' '}
            <strong>{sheet.scaleMode.replace(/_/g, ' ').toUpperCase()}</strong>
          </div>

          {/* Toggle Blank Trainee Mat vs Graded Instructor Overlay */}
          <label className="toggle-row" style={{ padding: '6px 10px', background: 'var(--surface-subtle)', borderRadius: 6 }}>
            <span className="insp-label">
              <strong>Include Instructor Solution Overlay</strong> (cones, arrow boards, signs)
            </span>
            <input
              type="checkbox"
              checked={includeSolution}
              onChange={(e) => onChangeIncludeSolution(e.target.checked)}
            />
          </label>

          {/* Phase 6: Road Engineering Drawings & CAD Exports */}
          <button type="button" className={`export-option ${mode === 'eng_plan_set_pdf' ? 'selected' : ''}`} onClick={() => setMode('eng_plan_set_pdf')}>
            <div className="export-option-icon"><FileSpreadsheet size={18} /></div>
            <div>
              <div className="export-option-title">3-Sheet Engineering Plan Set PDF (G-001 / C-101 / Q-101)</div>
              <div className="export-option-desc">
                UDOT-style multi-sheet package: Cover &amp; Typical Cross-Section (G-001), Vector Roadway Plan (C-101), and BOM Quantities &amp; QA Audit (Q-101).
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'eng_single_pdf' ? 'selected' : ''}`} onClick={() => setMode('eng_single_pdf')}>
            <div className="export-option-icon"><DraftingCompass size={18} /></div>
            <div>
              <div className="export-option-title">Engineering Plan Sheet PDF (Single Sheet C-101)</div>
              <div className="export-option-desc">
                Standard civil plan sheet with double CAD border, alphanumeric grid, title block, and PE stamp area.
              </div>
            </div>
          </button>

          {(mode === 'eng_plan_set_pdf' || mode === 'eng_single_pdf') && (
            <div className="insp-row" style={{ paddingLeft: 48 }}>
              <span className="insp-label">Engineering Sheet Size</span>
              <div className="segmented">
                {(Object.keys(ENGINEERING_SHEET_SIZES) as EngineeringSheetSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={engSize === sz ? 'active' : ''}
                    onClick={() => setEngSize(sz)}
                  >
                    {ENGINEERING_SHEET_SIZES[sz].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button type="button" className={`export-option ${mode === 'dxf' ? 'selected' : ''}`} onClick={() => setMode('dxf')}>
            <div className="export-option-icon"><Layers size={18} /></div>
            <div>
              <div className="export-option-title">AutoCAD / OpenRoads Layered DXF (.dxf)</div>
              <div className="export-option-desc">
                Pure vector ASCII DXF (1:1 world feet) with 12 NCS/UDOT CAD layers (<code>C-ROAD-CL</code>, <code>C-ROAD-EOP</code>, <code>C-UTIL-*</code>, <code>C-LITE-POLE</code>, <code>C-PROP-ROW</code>, <code>C-ANNO-STA</code>).
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'vector_pdf' ? 'selected' : ''}`} onClick={() => setMode('vector_pdf')}>
            <div className="export-option-icon"><FileText size={18} /></div>
            <div>
              <div className="export-option-title">Exact-Scale Vector Plotter PDF (Single Sheet)</div>
              <div className="export-option-desc">
                Crisp vector PDF at {sheet.widthIn}&quot;×{sheet.heightIn}&quot; for wide-format roll plotters.
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'textured_pdf' ? 'selected' : ''}`} onClick={() => setMode('textured_pdf')}>
            <div className="export-option-icon"><FileImage size={18} /></div>
            <div>
              <div className="export-option-title">Exact-Scale Textured Plotter PDF (Single Sheet)</div>
              <div className="export-option-desc">
                Preserves asphalt, concrete, river water, canyon sandstone, and gravel textures in safe high-DPI strips.
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'poster_pdf' ? 'selected' : ''}`} onClick={() => setMode('poster_pdf')}>
            <div className="export-option-icon"><Grid2x2 size={18} /></div>
            <div>
              <div className="export-option-title">Multi-Page Poster-Tiled PDF (Office Printer)</div>
              <div className="export-option-desc">
                Splits into <strong>{totalPages} sheets</strong> ({tileRows}×{tileCols}) with cut lines, 0.35&quot; overlap &amp; crosshairs.
              </div>
            </div>
          </button>

          {mode === 'poster_pdf' && (
            <div className="insp-row" style={{ paddingLeft: 48 }}>
              <span className="insp-label">Tile Paper Size</span>
              <div className="segmented">
                <button type="button" className={paper === 'tabloid' ? 'active' : ''} onClick={() => setPaper('tabloid')}>11×17 Tabloid</button>
                <button type="button" className={paper === 'letter' ? 'active' : ''} onClick={() => setPaper('letter')}>8.5×11 Letter</button>
              </div>
            </div>
          )}

          <button type="button" className={`export-option ${mode === 'svg' ? 'selected' : ''}`} onClick={() => setMode('svg')}>
            <div className="export-option-icon"><FileCode2 size={18} /></div>
            <div>
              <div className="export-option-title">Layered Vector SVG</div>
              <div className="export-option-desc">
                Exact <code>width=&quot;{sheet.widthIn}in&quot; height=&quot;{sheet.heightIn}in&quot;</code> with named CAD/Illustrator layers.
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'design_json' ? 'selected' : ''}`} onClick={() => setMode('design_json')}>
            <div className="export-option-icon"><FileJson2 size={18} /></div>
            <div>
              <div className="export-option-title">Editable Design File (.roadmat.json)</div>
              <div className="export-option-desc">
                Saves every block, connection, safety asset, scale setting &amp; custom block so you can re-import and continue editing later.
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'instructor_key' ? 'selected' : ''}`} onClick={() => setMode('instructor_key')}>
            <div className="export-option-icon"><ClipboardCheck size={18} /></div>
            <div>
              <div className="export-option-title">UDOT Instructor Answer Key PDF</div>
              <div className="export-option-desc">
                Auto-calculated UDOT TC Series / Part 6 tapers, buffer spaces, A/B/C sign spacing, compliance advisories &amp; checklist for every block.
              </div>
            </div>
          </button>

          <button type="button" className={`export-option ${mode === 'cutout_sheet' ? 'selected' : ''}`} onClick={() => setMode('cutout_sheet')}>
            <div className="export-option-icon"><Scissors size={18} /></div>
            <div>
              <div className="export-option-title">Matching Scaled TTC Cutout Sheet PDF</div>
              <div className="export-option-desc">
                Printable 2D MUTCD Part 6 signs, UTA bus relocation signs, arrow boards, Type III barricades &amp; cones matched to your active scale.
              </div>
            </div>
          </button>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button id="confirm-export-btn" type="button" className="btn primary" onClick={handleRun} disabled={busy}>
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

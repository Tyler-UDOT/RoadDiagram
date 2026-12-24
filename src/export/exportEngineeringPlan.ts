import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { computeCrossSectionLayout } from '../engine/crossSection';
import { computeQuantityTakeoff } from '../engine/quantityTakeoff';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { UDOT_COLORS } from '../standards/udotMutcd';
import { runUdotComplianceCheck } from '../standards/validator';
import type { ProjectState } from '../types/road';

export type EngineeringSheetSize = 'ansi_b' | 'ansi_d' | 'arch_d';

export const ENGINEERING_SHEET_SIZES: Record<
  EngineeringSheetSize,
  { label: string; widthIn: number; heightIn: number }
> = {
  ansi_b: { label: '11" × 17" (ANSI B Half-Size)', widthIn: 17, heightIn: 11 },
  ansi_d: { label: '22" × 34" (ANSI D Civil)', widthIn: 34, heightIn: 22 },
  arch_d: { label: '24" × 36" (ARCH D Full-Size)', widthIn: 36, heightIn: 24 },
};

function drawCadSheetFrame(
  pdf: jsPDF,
  wIn: number,
  hIn: number,
  sheetNo: string,
  sheetTitle: string,
  project: ProjectState,
  scaleLabel: string,
) {
  const m = 0.35;
  const inner = 0.5;
  const k = wIn / 17; // proportional scale factor (1.0 on 11x17, ~2.0 on 22x34/24x36)

  // Double-line CAD border
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.022 * k);
  pdf.rect(m, m, wIn - m * 2, hIn - m * 2);
  pdf.setLineWidth(0.012 * k);
  pdf.rect(inner, inner, wIn - inner * 2, hIn - inner * 2);

  // UDOT-style bottom-right title block
  const tbW = 5.4 * k;
  const tbH = 1.15 * k;
  const tbX = wIn - inner - tbW;
  const tbY = hIn - inner - tbH;

  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.016 * k);
  pdf.rect(tbX, tbY, tbW, tbH, 'FD');

  // Orange agency accent stripe
  pdf.setFillColor(217, 95, 2);
  pdf.rect(tbX, tbY, 0.12 * k, tbH, 'F');

  // Column dividers
  const col1 = tbX + tbW * 0.68;
  const col2 = tbX + tbW * 0.85;
  pdf.line(col1, tbY, col1, tbY + tbH);
  pdf.line(col2, tbY, col2, tbY + tbH);
  pdf.line(col1, tbY + tbH * 0.5, tbX + tbW, tbY + tbH * 0.5);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.5 * k);
  pdf.setTextColor(217, 95, 2);
  pdf.text(
    project.sheet.standardsProfile === 'udot'
      ? 'UTAH DEPARTMENT OF TRANSPORTATION · ENGINEERING PLAN SET'
      : 'FHWA / AASHTO ROADWAY ENGINEERING PLAN SET',
    tbX + 0.22 * k,
    tbY + 0.22 * k,
  );

  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(10.5 * k);
  pdf.text(project.sheet.title.slice(0, 42), tbX + 0.22 * k, tbY + 0.48 * k);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2 * k);
  pdf.setTextColor(71, 85, 105);
  pdf.text(sheetTitle.slice(0, 52), tbX + 0.22 * k, tbY + 0.72 * k);

  pdf.setFont('courier', 'normal');
  pdf.setFontSize(6.2 * k);
  pdf.text(
    `DATE: ${new Date().toISOString().slice(0, 10)} · REV 0 · UDOT RDM / MUTCD 11TH`,
    tbX + 0.22 * k,
    tbY + 0.98 * k,
  );

  // Scale box
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5.5 * k);
  pdf.setTextColor(100, 116, 139);
  pdf.text('SCALE', col1 + 0.08 * k, tbY + 0.18 * k);
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(7.5 * k);
  pdf.setTextColor(15, 23, 42);
  pdf.text(scaleLabel.slice(0, 14), col1 + 0.08 * k, tbY + 0.42 * k);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5.5 * k);
  pdf.setTextColor(100, 116, 139);
  pdf.text('STATUS', col1 + 0.08 * k, tbY + tbH * 0.5 + 0.18 * k);
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(6.5 * k);
  pdf.setTextColor(100, 116, 139);
  pdf.text('PRELIM', col1 + 0.08 * k, tbY + tbH * 0.5 + 0.42 * k);

  // Sheet number box
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5.5 * k);
  pdf.setTextColor(100, 116, 139);
  pdf.text('SHEET', col2 + (tbW * 0.15) / 2, tbY + 0.18 * k, { align: 'center' });
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(12 * k);
  pdf.setTextColor(15, 23, 42);
  pdf.text(sheetNo, col2 + (tbW * 0.15) / 2, tbY + 0.46 * k, { align: 'center' });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5.5 * k);
  pdf.setTextColor(100, 116, 139);
  pdf.text('BLOCKS', col2 + (tbW * 0.15) / 2, tbY + tbH * 0.5 + 0.18 * k, { align: 'center' });
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(8.5 * k);
  pdf.setTextColor(15, 23, 42);
  pdf.text(String(project.blocks.length), col2 + (tbW * 0.15) / 2, tbY + tbH * 0.5 + 0.44 * k, {
    align: 'center',
  });
}

function cloneSvgForEngineeringPdf(svgElement: SVGSVGElement): SVGSVGElement {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  const uiLayer = clone.querySelector('#interactive-ui-layer');
  if (uiLayer) uiLayer.remove();

  const replaceMap: Record<string, string> = {
    'url(#pat-asphalt)': '#F8FAFC',
    'url(#pat-asphalt-dark)': '#F1F5F9',
    'url(#pat-concrete)': '#FFFFFF',
    'url(#pat-grass)': '#FFFFFF',
    'url(#pat-apron)': '#E2E8F0',
    'url(#pat-water)': '#E0F2FE',
    'url(#pat-rock)': '#F1F5F9',
    'url(#pat-gravel)': '#F8FAFC',
    'url(#pat-workzone-hatch)': '#FDE68A',
  };

  clone.querySelectorAll('[fill]').forEach((el) => {
    const f = el.getAttribute('fill');
    if (f && replaceMap[f]) el.setAttribute('fill', replaceMap[f]);
  });
  clone.querySelectorAll('defs pattern').forEach((p) => p.remove());
  return clone;
}

async function embedSvgInPlanFrame(
  pdf: jsPDF,
  svgElement: SVGSVGElement,
  wIn: number,
  hIn: number,
) {
  const inner = 0.62;
  const k = wIn / 17;
  const availW = wIn - inner * 2;
  const availH = hIn - inner * 2 - 1.25 * k;

  const cleanSvg = cloneSvgForEngineeringPdf(svgElement);
  const vb = (cleanSvg.getAttribute('viewBox') ?? '0 0 345.6 115.2').split(/\s+/).map(Number);
  const vbW = vb[2] || 345.6;
  const vbH = vb[3] || 115.2;
  const aspect = vbW / vbH;

  let drawW = availW;
  let drawH = drawW / aspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * aspect;
  }
  const drawX = inner + (availW - drawW) / 2;
  const drawY = inner + (availH - drawH) / 2;

  cleanSvg.style.position = 'fixed';
  cleanSvg.style.left = '-99999px';
  document.body.appendChild(cleanSvg);
  try {
    await (
      pdf as unknown as {
        svg: (el: Element, opts: { x: number; y: number; width: number; height: number }) => Promise<void>;
      }
    ).svg(cleanSvg, { x: drawX, y: drawY, width: drawW, height: drawH });
  } finally {
    document.body.removeChild(cleanSvg);
  }
}

/**
 * Exports a single civil Engineering Plan Sheet PDF (11×17, 22×34, or 24×36)
 * with double-line CAD border, UDOT Title Block (C-101), and vector roadway plan.
 */
export async function exportEngineeringSingleSheetPdf(
  svgElement: SVGSVGElement,
  project: ProjectState,
  size: EngineeringSheetSize,
  filename: string,
): Promise<void> {
  const dim = ENGINEERING_SHEET_SIZES[size];
  const eff = computeEffectiveSheetScale(
    project.sheet,
    project.blocks,
    project.workZones,
    project.assets ?? [],
    project.dimensions ?? [],
  );

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'in',
    format: [dim.widthIn, dim.heightIn],
    compress: true,
  });

  await embedSvgInPlanFrame(pdf, svgElement, dim.widthIn, dim.heightIn);
  drawCadSheetFrame(
    pdf,
    dim.widthIn,
    dim.heightIn,
    'C-101',
    'ROADWAY PLAN VIEW — GEOMETRY, STRIPING & UTILITIES',
    project,
    eff.engineeringScaleLabel,
  );

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

/**
 * Exports a 3-Sheet Civil Engineering Plan Set PDF:
 *   - Sheet G-001: Cover Sheet, Design Criteria, Typical Cross-Section & Symbol Legend
 *   - Sheet C-101: Roadway Plan View (Vector CAD Linework)
 *   - Sheet Q-101: Quantities / Bill of Materials (BOM) & UDOT Compliance Audit
 */
export async function exportEngineeringPlanSetPdf(
  svgElement: SVGSVGElement,
  project: ProjectState,
  size: EngineeringSheetSize,
  filename: string,
): Promise<void> {
  const dim = ENGINEERING_SHEET_SIZES[size];
  const wIn = dim.widthIn;
  const hIn = dim.heightIn;
  const inner = 0.5;
  const k = wIn / 17;
  const eff = computeEffectiveSheetScale(
    project.sheet,
    project.blocks,
    project.workZones,
    project.assets ?? [],
    project.dimensions ?? [],
  );

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'in',
    format: [wIn, hIn],
    compress: true,
  });

  // =========================================================================
  // SHEET G-001: COVER SHEET, DESIGN CRITERIA & TYPICAL CROSS-SECTION
  // =========================================================================
  drawCadSheetFrame(
    pdf,
    wIn,
    hIn,
    'G-001',
    'COVER SHEET, TYPICAL CROSS-SECTION & LEGEND',
    project,
    'NTS / AS SHOWN',
  );

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20 * k);
  pdf.setTextColor(15, 23, 42);
  pdf.text(project.sheet.title, 0.85 * k, 1.35 * k);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5 * k);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    project.sheet.subtitle || 'Roadway Geometry, Pavement Markings, Subsurface Utilities & Traffic Control',
    0.85 * k,
    1.72 * k,
  );

  // Sheet Index Box
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.015 * k);
  pdf.rect(0.85 * k, 2.1 * k, 5.2 * k, 2.1 * k);
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0.85 * k, 2.1 * k, 5.2 * k, 0.34 * k, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5 * k);
  pdf.text('INDEX OF SHEETS', 1.0 * k, 2.33 * k);

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(8.5 * k);
  const sheetIndex = [
    ['G-001', 'Cover Sheet, Typical Cross-Section & Symbol Legend'],
    ['C-101', 'Roadway Plan View — Geometry, Striping & Utilities'],
    ['Q-101', 'Quantity Takeoff (BOM) & UDOT Compliance Audit'],
  ];
  sheetIndex.forEach(([no, desc], idx) => {
    const y = (2.82 + idx * 0.42) * k;
    pdf.setFont('courier', 'bold');
    pdf.text(no, 1.02 * k, y);
    pdf.setFont('helvetica', 'normal');
    pdf.text(desc, 1.8 * k, y);
  });

  // Design Criteria Box
  const maxSpeed = project.blocks.reduce((m, b) => Math.max(m, b.profile.speedLimit || 35), 35);
  const totalCorridorFt = project.blocks.reduce((sum, b) => sum + (b.realLengthFt ?? b.length), 0);
  pdf.rect(6.4 * k, 2.1 * k, 5.2 * k, 2.1 * k);
  pdf.setFillColor(15, 23, 42);
  pdf.rect(6.4 * k, 2.1 * k, 5.2 * k, 0.34 * k, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5 * k);
  pdf.text('DESIGN CRITERIA SUMMARY', 6.55 * k, 2.33 * k);

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5 * k);
  const criteria = [
    `Standards Profile: ${project.sheet.standardsProfile === 'udot' ? 'UDOT Design Manual / Utah MUTCD' : 'FHWA MUTCD 11th Ed. / AASHTO Green Book'}`,
    `Design Speed: ${maxSpeed} mph   ·   Corridor Length: ${Math.round(totalCorridorFt)} LF`,
    `Roadway Segments: ${project.blocks.length}   ·   Joints: ${project.connections.length}   ·   Work Zones: ${project.workZones.length}`,
    `Plan Scale: ${eff.engineeringScaleLabel} (${dim.label})`,
  ];
  criteria.forEach((line, idx) => {
    pdf.text(line, 6.55 * k, (2.82 + idx * 0.36) * k);
  });

  // Vector Typical Cross-Section Diagram (from first roadway block)
  const primaryBlock =
    project.blocks.find((b) => b.type !== 'intersection_4way' && b.type !== 'intersection_t') ??
    project.blocks[0];
  if (primaryBlock) {
    const lay = computeCrossSectionLayout(primaryBlock.profile);
    const secX = 0.85 * k;
    const secY = 4.65 * k;
    const secW = 10.75 * k;
    const secH = 3.8 * k;
    pdf.rect(secX, secY, secW, secH);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(secX, secY, secW, 0.34 * k, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5 * k);
    pdf.text(
      `TYPICAL CROSS-SECTION — ${primaryBlock.label.toUpperCase()} (${lay.totalWidth.toFixed(0)}' TOTAL / ${lay.asphaltWidth.toFixed(0)}' PAVED)`,
      secX + 0.16 * k,
      secY + 0.23 * k,
    );

    const span = Math.max(40, lay.outerBottom - lay.outerTop + 12);
    const scaleX = (secW - 1.2 * k) / span;
    const mapX = (ft: number) => secX + 0.6 * k + (ft - (lay.outerTop - 6)) * scaleX;
    const roadY = secY + 2.25 * k;

    // Draw each band cleanly in vector PDF
    const bands = [...lay.top.bands, ...lay.bottom.bands];
    for (const band of bands) {
      const bx0 = mapX(Math.min(band.y0, band.y1));
      const bw = Math.max(0.05 * k, Math.abs(band.y1 - band.y0) * scaleX);
      if (band.kind === 'bike') pdf.setFillColor(187, 247, 208);
      else if (band.kind === 'bus') pdf.setFillColor(254, 202, 202);
      else if (band.kind === 'park_strip') pdf.setFillColor(209, 250, 229);
      else if (band.kind === 'sidewalk' || band.kind === 'curb') pdf.setFillColor(226, 232, 240);
      else pdf.setFillColor(241, 245, 249);
      pdf.setDrawColor(15, 23, 42);
      pdf.setLineWidth(0.01 * k);
      pdf.rect(bx0, roadY - 0.18 * k, bw, 0.22 * k, 'FD');

      if (bw >= 0.42 * k) {
        pdf.setTextColor(15, 23, 42);
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(6 * k);
        pdf.text(`${band.width.toFixed(0)}'`, bx0 + bw / 2, roadY - 0.26 * k, { align: 'center' });
      }
    }

    // Centerline marker
    const clX = mapX(0);
    pdf.setDrawColor(217, 95, 2);
    pdf.setLineWidth(0.015 * k);
    pdf.line(clX, roadY - 0.85 * k, clX, roadY + 0.55 * k);
    pdf.setTextColor(217, 95, 2);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(7.5 * k);
    pdf.text('CL', clX, roadY - 0.92 * k, { align: 'center' });
  }

  // APWA Utility & Striping Legend Box (right side of G-001)
  const legX = 12.0 * k;
  const legY = 2.1 * k;
  const legW = wIn - inner - legX - 0.35 * k;
  const legH = 6.35 * k;
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.015 * k);
  pdf.rect(legX, legY, legW, legH);
  pdf.setFillColor(15, 23, 42);
  pdf.rect(legX, legY, legW, 0.34 * k, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5 * k);
  pdf.text('STANDARD LEGEND', legX + 0.16 * k, legY + 0.23 * k);

  const legendItems: Array<{ label: string; rgb: [number, number, number] }> = [
    { label: 'Pavement Edge / Curb (C-ROAD-EOP)', rgb: [15, 23, 42] },
    { label: 'Centerline / Median (C-ROAD-CL)', rgb: [180, 83, 9] },
    { label: 'UDOT ATMS / ITS Fiber (APWA Orange)', rgb: [249, 115, 22] },
    { label: 'Culinary Water Main (APWA Blue)', rgb: [37, 99, 235] },
    { label: 'Storm Drain / Sewer (APWA Green)', rgb: [22, 163, 74] },
    { label: 'Natural Gas High-Press (APWA Yellow)', rgb: [202, 138, 4] },
    { label: 'Underground Electric (APWA Red)', rgb: [220, 38, 38] },
    { label: 'Right-of-Way / PUE (C-PROP-ROW)', rgb: [185, 28, 28] },
  ];
  legendItems.forEach((item, idx) => {
    const y = (2.85 + idx * 0.52) * k;
    pdf.setDrawColor(...item.rgb);
    pdf.setLineWidth(0.03 * k);
    pdf.line(legX + 0.2 * k, y - 0.05 * k, legX + 0.85 * k, y - 0.05 * k);
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5 * k);
    pdf.text(item.label, legX + 1.0 * k, y);
  });

  // =========================================================================
  // SHEET C-101: ROADWAY PLAN VIEW (VECTOR CAD LINEWORK)
  // =========================================================================
  pdf.addPage([wIn, hIn], 'landscape');
  await embedSvgInPlanFrame(pdf, svgElement, wIn, hIn);
  drawCadSheetFrame(
    pdf,
    wIn,
    hIn,
    'C-101',
    'ROADWAY PLAN VIEW — GEOMETRY, STRIPING & UTILITIES',
    project,
    eff.engineeringScaleLabel,
  );

  // =========================================================================
  // SHEET Q-101: QUANTITIES / BOM SCHEDULE & UDOT COMPLIANCE AUDIT
  // =========================================================================
  pdf.addPage([wIn, hIn], 'landscape');
  drawCadSheetFrame(
    pdf,
    wIn,
    hIn,
    'Q-101',
    'QUANTITIES / BILL OF MATERIALS (BOM) & UDOT QA AUDIT',
    project,
    'SCHEDULE',
  );

  const bom = computeQuantityTakeoff(project.blocks, project.workZones, project.assets ?? []);
  const findings = runUdotComplianceCheck(project);

  // Left half: BOM Quantity Takeoff Table
  const bomX = 0.85 * k;
  const bomY = 1.05 * k;
  const bomW = 8.4 * k;
  pdf.setFillColor(15, 23, 42);
  pdf.rect(bomX, bomY, bomW, 0.38 * k, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9 * k);
  pdf.text('ESTIMATED QUANTITIES & MATERIALS SCHEDULE (UDOT PAY ITEMS)', bomX + 0.16 * k, bomY + 0.25 * k);

  let rowY = bomY + 0.65 * k;
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(7.5 * k);
  pdf.setTextColor(71, 85, 105);
  pdf.text('CATEGORY', bomX + 0.12 * k, rowY);
  pdf.text('ITEM DESCRIPTION', bomX + 1.75 * k, rowY);
  pdf.text('QUANTITY', bomX + bomW - 0.16 * k, rowY, { align: 'right' });
  rowY += 0.14 * k;
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.01 * k);
  pdf.line(bomX, rowY, bomX + bomW, rowY);
  rowY += 0.26 * k;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.8 * k);
  for (const item of bom.rows.slice(0, 22)) {
    pdf.setTextColor(100, 116, 139);
    pdf.text(item.category.slice(0, 14), bomX + 0.12 * k, rowY);
    pdf.setTextColor(15, 23, 42);
    pdf.text(item.item.slice(0, 42), bomX + 1.75 * k, rowY);
    pdf.setFont('courier', 'bold');
    pdf.text(`${item.quantity.toLocaleString()} ${item.unit}`, bomX + bomW - 0.16 * k, rowY, {
      align: 'right',
    });
    pdf.setFont('helvetica', 'normal');
    rowY += 0.30 * k;
  }

  // Right half: UDOT / AASHTO Compliance Audit
  const qaX = 9.65 * k;
  const qaW = wIn - inner - qaX - 0.35 * k;
  pdf.setFillColor(15, 23, 42);
  pdf.rect(qaX, bomY, qaW, 0.38 * k, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9 * k);
  pdf.text('UDOT / AASHTO / MUTCD COMPLIANCE AUDIT', qaX + 0.16 * k, bomY + 0.25 * k);

  let qaY = bomY + 0.72 * k;
  for (const f of findings.slice(0, 18)) {
    const badgeColor: [number, number, number] =
      f.level === 'warn' ? [217, 119, 6] : [22, 163, 74];
    pdf.setFillColor(...badgeColor);
    pdf.rect(qaX + 0.12 * k, qaY - 0.14 * k, 0.62 * k, 0.2 * k, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(6.5 * k);
    pdf.text(f.level.toUpperCase(), qaX + 0.43 * k, qaY, { align: 'center' });

    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.6 * k);
    const wrapped = pdf.splitTextToSize(`${f.title} — ${f.detail} (${f.citation})`, qaW - 0.95 * k);
    pdf.text(wrapped.slice(0, 2), qaX + 0.86 * k, qaY);
    qaY += (0.28 * Math.min(2, wrapped.length) + 0.14) * k;
  }

  // Keep UDOT_COLORS referenced cleanly for palette consistency
  void UDOT_COLORS;
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

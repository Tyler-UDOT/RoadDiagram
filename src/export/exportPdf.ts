import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { UDOT_COLORS } from '../standards/udotMutcd';
import type { SheetSettings } from '../types/road';
import { buildStandaloneSvgString } from './exportSvg';

/**
 * Replaces canvas-image <pattern> fills with matching flat solid colors so svg2pdf.js
 * generates crisp, infinite-resolution vector PDFs without unsupported pattern crashes.
 */
function cloneForVectorPdf(svgElement: SVGSVGElement): SVGSVGElement {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  const uiLayer = clone.querySelector('#interactive-ui-layer');
  if (uiLayer) uiLayer.remove();

  const replaceMap: Record<string, { color: string; opacity?: string }> = {
    'url(#pat-asphalt)': { color: UDOT_COLORS.vectorAsphalt },
    'url(#pat-asphalt-dark)': { color: UDOT_COLORS.vectorShoulder },
    'url(#pat-concrete)': { color: UDOT_COLORS.vectorSidewalk },
    'url(#pat-grass)': { color: UDOT_COLORS.vectorGrass },
    'url(#pat-apron)': { color: UDOT_COLORS.vectorApron },
    'url(#pat-water)': { color: '#7CC0E2' },
    'url(#pat-rock)': { color: '#C2AA96' },
    'url(#pat-gravel)': { color: '#CEC6B8' },
    'url(#pat-workzone-hatch)': { color: '#F06A1A', opacity: '0.22' },
  };

  clone.querySelectorAll('[fill]').forEach((el) => {
    const f = el.getAttribute('fill');
    if (f && replaceMap[f]) {
      el.setAttribute('fill', replaceMap[f].color);
      if (replaceMap[f].opacity) el.setAttribute('fill-opacity', replaceMap[f].opacity);
    }
  });

  clone.querySelectorAll('[stroke]').forEach((el) => {
    const s = el.getAttribute('stroke');
    if (s && replaceMap[s]) {
      el.setAttribute('stroke', replaceMap[s].color);
      if (replaceMap[s].opacity) el.setAttribute('stroke-opacity', replaceMap[s].opacity);
    }
  });

  // Remove only <pattern> defs so svg2pdf ignores unsupported raster patterns while preserving <marker>/<clipPath>
  clone.querySelectorAll('defs pattern').forEach((p) => p.remove());

  return clone;
}

/**
 * Safely rasterizes an SVG region into a PNG data URL with canvas size capped <= 4096px
 * to prevent memory allocation crashes on large custom plotter sheets (e.g., 6 ft × 2 ft).
 */
async function renderSvgRegionToPng(
  svgString: string,
  viewBox: { x: number; y: number; w: number; h: number },
  targetPxW: number,
  targetPxH: number,
): Promise<string> {
  const maxDim = 4096;
  const scale = Math.min(1, maxDim / Math.max(targetPxW, targetPxH));
  const cw = Math.max(1, Math.round(targetPxW * scale));
  const ch = Math.max(1, Math.round(targetPxH * scale));

  // Rewrite SVG root width/height/viewBox to focus on the requested slice
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const root = doc.documentElement;
  root.setAttribute('width', String(cw));
  root.setAttribute('height', String(ch));
  root.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);
  const serialized = new XMLSerializer().serializeToString(root);

  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function exportVectorPlotterPdf(
  svgElement: SVGSVGElement,
  sheet: SheetSettings,
  filename: string,
): Promise<void> {
  const w = sheet.widthIn;
  const h = sheet.heightIn;
  const orientation = w >= h ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'in',
    format: [w, h],
    compress: true,
  });

  const cleanSvg = cloneForVectorPdf(svgElement);
  // Temporarily attach offscreen so svg2pdf can compute bounding boxes if needed
  cleanSvg.style.position = 'fixed';
  cleanSvg.style.left = '-99999px';
  document.body.appendChild(cleanSvg);
  try {
    await (pdf as unknown as { svg: (el: Element, opts: { x: number; y: number; width: number; height: number }) => Promise<void> }).svg(
      cleanSvg,
      { x: 0, y: 0, width: w, height: h },
    );
  } finally {
    document.body.removeChild(cleanSvg);
  }
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export async function exportTexturedPlotterPdf(
  svgElement: SVGSVGElement,
  sheet: SheetSettings,
  filename: string,
  dpi = 120,
): Promise<void> {
  const w = sheet.widthIn;
  const h = sheet.heightIn;
  const vbAttr = svgElement.getAttribute('viewBox') || `0 0 ${w} ${h}`;
  const [, , vbW, vbH] = vbAttr.split(/\s+/).map(Number);

  const orientation = w >= h ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'in',
    format: [w, h],
    compress: true,
  });

  const svgString = buildStandaloneSvgString(svgElement);

  // Tile horizontally/vertically so each canvas <= 3600px (safe everywhere!)
  const tileInW = Math.max(12, Math.min(w, 3600 / dpi));
  const tileInH = Math.max(12, Math.min(h, 3600 / dpi));
  const cols = Math.ceil(w / tileInW);
  const rows = Math.ceil(h / tileInH);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ix = c * tileInW;
      const iy = r * tileInH;
      const iw = Math.min(tileInW, w - ix);
      const ih = Math.min(tileInH, h - iy);
      const vx = (ix / w) * vbW;
      const vy = (iy / h) * vbH;
      const vw = (iw / w) * vbW;
      const vh = (ih / h) * vbH;

      const dataUrl = await renderSvgRegionToPng(
        svgString,
        { x: vx, y: vy, w: vw, h: vh },
        iw * dpi,
        ih * dpi,
      );
      pdf.addImage(dataUrl, 'PNG', ix, iy, iw, ih, undefined, 'FAST');
    }
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export interface PosterTileOptions {
  paper: 'tabloid' | 'letter'; // 11×17 or 8.5×11
  marginIn?: number;
  overlapIn?: number;
  dpi?: number;
}

/**
 * Multi-page poster-tiled PDF for offices without a wide-format plotter:
 * slices the exact full-scale map onto Letter/Tabloid pages with cut lines,
 * tape overlap, registration crosshairs, and grid labels (R1-C1, R1-C2, ...).
 */
export async function exportPosterTiledPdf(
  svgElement: SVGSVGElement,
  sheet: SheetSettings,
  filename: string,
  opts: PosterTileOptions,
): Promise<number> {
  const pw = opts.paper === 'tabloid' ? 17 : 11;
  const ph = opts.paper === 'tabloid' ? 11 : 8.5;
  const margin = opts.marginIn ?? 0.5;
  const overlap = opts.overlapIn ?? 0.35;
  const dpi = opts.dpi ?? 140;

  const usableW = pw - margin * 2;
  const usableH = ph - margin * 2;
  const stepW = usableW - overlap;
  const stepH = usableH - overlap;

  const cols = Math.max(1, Math.ceil((sheet.widthIn - overlap) / stepW));
  const rows = Math.max(1, Math.ceil((sheet.heightIn - overlap) / stepH));

  const vbAttr = svgElement.getAttribute('viewBox') || `0 0 ${sheet.widthIn} ${sheet.heightIn}`;
  const [, , vbW, vbH] = vbAttr.split(/\s+/).map(Number);
  const svgString = buildStandaloneSvgString(svgElement);

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'in',
    format: [pw, ph],
    compress: true,
  });

  let pageNum = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (pageNum > 0) pdf.addPage([pw, ph], 'landscape');
      pageNum += 1;

      const ix = c * stepW;
      const iy = r * stepH;
      const iw = Math.min(usableW, sheet.widthIn - ix);
      const ih = Math.min(usableH, sheet.heightIn - iy);

      const vx = (ix / sheet.widthIn) * vbW;
      const vy = (iy / sheet.heightIn) * vbH;
      const vw = (iw / sheet.widthIn) * vbW;
      const vh = (ih / sheet.heightIn) * vbH;

      const dataUrl = await renderSvgRegionToPng(
        svgString,
        { x: vx, y: vy, w: vw, h: vh },
        iw * dpi,
        ih * dpi,
      );
      pdf.addImage(dataUrl, 'PNG', margin, margin, iw, ih, undefined, 'FAST');

      // Dashed cut border + corner registration crosshairs
      pdf.setDrawColor(120, 128, 140);
      pdf.setLineWidth(0.012);
      pdf.setLineDashPattern([0.12, 0.08], 0);
      pdf.rect(margin, margin, iw, ih);
      pdf.setLineDashPattern([], 0);

      // Corner crosshairs
      const mark = 0.2;
      for (const [cx, cy] of [
        [margin, margin],
        [margin + iw, margin],
        [margin, margin + ih],
        [margin + iw, margin + ih],
      ]) {
        pdf.line(cx - mark, cy, cx + mark, cy);
        pdf.line(cx, cy - mark, cx, cy + mark);
      }

      // Sheet tile label in margin
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(60, 68, 82);
      pdf.text(
        `${sheet.title}  ·  Tile R${r + 1}-C${c + 1} (Page ${pageNum}/${rows * cols})  ·  1:1 Scale (12' lane = ${sheet.printedLaneWidthIn}")  ·  Overlap ${overlap}"`,
        margin,
        margin - 0.16,
      );
    }
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  return pageNum;
}

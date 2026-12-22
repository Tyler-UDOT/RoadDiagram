import { jsPDF } from 'jspdf';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { computeTtcMetrics, UDOT_CHECKLIST } from '../standards/udotMutcd';
import { runUdotComplianceCheck } from '../standards/validator';
import type { ProjectState } from '../types/road';

/**
 * Generates a companion 1-to-2 page UDOT TC Series / Utah MUTCD Part 6 Instructor Answer Key PDF
 * with auto-calculated taper lengths, buffer spaces, A/B/C sign spacing, cone spacing, and compliance notes
 * for every block on the current training mat.
 */
export function exportInstructorKeyPdf(project: ProjectState, filename: string): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'in', format: 'letter', compress: true });
  const { sheet, blocks, connections } = project;
  const eff = computeEffectiveSheetScale(sheet, blocks, project.workZones, project.assets ?? [], project.dimensions ?? []);
  const findings = runUdotComplianceCheck(project);

  // Header Banner
  pdf.setFillColor(26, 34, 48);
  pdf.rect(0, 0, 8.5, 0.92, 'F');
  pdf.setFillColor(217, 95, 2);
  pdf.rect(0, 0.92, 8.5, 0.06, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text('INSTRUCTOR ANSWER KEY & UDOT TTC REFERENCE', 0.5, 0.42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(
    `${sheet.title}  ·  ${sheet.standardsProfile === 'udot' ? 'UDOT / Utah MUTCD' : 'FHWA MUTCD 11th Ed.'}  ·  Scale: ${eff.engineeringScaleLabel} (12' lane = ${eff.effectiveLaneWidthIn.toFixed(2)}")`,
    0.5,
    0.7,
  );

  let y = 1.25;
  pdf.setTextColor(26, 34, 48);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('1. Per-Block UDOT TC Series / Part 6 TTC Calculations', 0.5, y);
  y += 0.22;

  // Table header
  pdf.setFillColor(236, 238, 242);
  pdf.rect(0.5, y - 0.14, 7.5, 0.24, 'F');
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'bold');
  const cols = [0.55, 2.35, 3.05, 3.8, 4.65, 5.45, 6.45, 7.25];
  const headers = ['Roadway Block', 'Speed', 'Merge L', 'Shift L/2', 'Buffer', 'Signs A/B/C', 'Taper Cones', 'Tangent'];
  headers.forEach((h, i) => pdf.text(h, cols[i], y));
  y += 0.2;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  for (const b of blocks) {
    if (y > 9.8) {
      pdf.addPage();
      y = 0.7;
    }
    const ttc = computeTtcMetrics(b.profile.speedLimit, b.profile.laneWidth || 12, b.profile.roadClass);
    pdf.text(b.label.slice(0, 26), cols[0], y);
    pdf.text(`${ttc.speedLimitMph} mph`, cols[1], y);
    pdf.text(`${ttc.mergingTaperFt}'`, cols[2], y);
    pdf.text(`${ttc.shiftingTaperFt}'`, cols[3], y);
    pdf.text(`${ttc.bufferSpaceFt}'`, cols[4], y);
    pdf.text(`${ttc.signA}/${ttc.signB}/${ttc.signC}`, cols[5], y);
    pdf.text(`${ttc.taperConeSpacingFt}' max`, cols[6], y);
    pdf.text(`${ttc.tangentConeSpacingFt}' max`, cols[7], y);
    pdf.setDrawColor(225, 228, 234);
    pdf.line(0.5, y + 0.06, 8.0, y + 0.06);
    y += 0.22;
  }

  // Auto-Transitions Summary
  const activeConns = connections.filter((c) => c.spec.kind !== 'flush');
  if (activeConns.length > 0) {
    y += 0.18;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('2. Automatic Transitions & Taper Requirements', 0.5, y);
    y += 0.22;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    for (const c of activeConns) {
      if (y > 9.8) {
        pdf.addPage();
        y = 0.7;
      }
      pdf.text(`• ${c.spec.summary} — Full MUTCD L = ${c.spec.realMutcdTaperFt} ft (${c.spec.citation})`, 0.6, y);
      y += 0.19;
    }
  }

  // Engineering Advisories
  y += 0.2;
  if (y > 9.0) {
    pdf.addPage();
    y = 0.7;
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('3. UDOT / PROWAG Inspection Advisories for This Scenario', 0.5, y);
  y += 0.22;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  for (const f of findings.slice(0, 8)) {
    const prefix = f.level === 'warn' ? '[CHECK] ' : '[INFO] ';
    const lines = pdf.splitTextToSize(`${prefix}${f.title}: ${f.detail} (${f.citation})`, 7.3);
    pdf.text(lines, 0.6, y);
    y += lines.length * 0.16 + 0.06;
  }

  // Field Inspection Checklist
  y += 0.15;
  if (y > 8.6) {
    pdf.addPage();
    y = 0.7;
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('4. UDOT Field Inspection Verification Checklist', 0.5, y);
  y += 0.22;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  for (const item of UDOT_CHECKLIST) {
    const lines = pdf.splitTextToSize(`[  ]  ${item}`, 7.3);
    pdf.text(lines, 0.6, y);
    y += lines.length * 0.15 + 0.05;
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

/**
 * Generates a scale-matched 1-page Letter PDF of printable 2D MUTCD Part 6 TTC cutout tokens
 * calibrated to the active diagram's exact printed scale!
 */
export function exportScaledCutoutSheetPdf(project: ProjectState, filename: string): void {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'in', format: 'letter', compress: true });
  const { sheet, blocks } = project;
  const eff = computeEffectiveSheetScale(sheet, blocks, project.workZones, project.assets ?? [], project.dimensions ?? []);
  // Clamp token visual size gently so cutouts remain scissors-usable even on zoomed-out Fit-to-Page maps
  const ipf = Math.max(0.08, Math.min(0.32, eff.effectiveInchesPerFoot));

  pdf.setFillColor(26, 34, 48);
  pdf.rect(0, 0, 11, 0.72, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('MATCHING SCALED TTC CUTOUT SHEET (PRINT AT 100% / ACTUAL SIZE)', 0.45, 0.34);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(
    `Scenario: ${sheet.title}  ·  Calibrated Scale: ${eff.engineeringScaleLabel} (12' lane = ${eff.effectiveLaneWidthIn.toFixed(2)}")  ·  Cut along dashed lines`,
    0.45,
    0.56,
  );

  // 1. MUTCD Part 6 Orange Diamond Advance Warning Signs (real 48"x48" -> 4 ft diamond)
  const signs = [
    ['ROAD WORK', 'AHEAD'],
    ['RIGHT LANE', 'CLOSED AHEAD'],
    ['LEFT LANE', 'CLOSED AHEAD'],
    ['SIDEWALK', 'CLOSED'],
    ['BIKE LANE', 'CLOSED'],
    ['DETOUR', 'AHEAD'],
    ['FLAGGER', 'AHEAD'],
    ['MERGE', 'LEFT'],
  ];

  let sx = 0.95;
  const sy = 1.65;
  const signHalf = Math.max(0.45, Math.min(0.75, 3.2 * ipf));
  pdf.setTextColor(26, 34, 48);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text('MUTCD Part 6 Advance Warning Signs (W20 / W21 Series)', 0.45, 1.02);

  for (const [l1, l2] of signs) {
    // Dashed cut box
    pdf.setDrawColor(160, 168, 178);
    pdf.setLineDashPattern([0.05, 0.05], 0);
    pdf.rect(sx - signHalf - 0.08, sy - signHalf - 0.08, (signHalf + 0.08) * 2, (signHalf + 0.08) * 2);
    pdf.setLineDashPattern([], 0);

    // Orange diamond
    pdf.setFillColor(249, 115, 22);
    pdf.setDrawColor(20, 20, 20);
    pdf.setLineWidth(0.02);
    pdf.triangle(sx, sy - signHalf, sx + signHalf, sy, sx - signHalf, sy, 'FD');
    pdf.triangle(sx, sy + signHalf, sx + signHalf, sy, sx - signHalf, sy, 'FD');
    pdf.setFillColor(249, 115, 22);
    pdf.line(sx - signHalf + 0.03, sy, sx + signHalf - 0.03, sy);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.5);
    pdf.setTextColor(20, 20, 20);
    pdf.text(l1, sx, sy - 0.05, { align: 'center' });
    pdf.text(l2, sx, sy + 0.1, { align: 'center' });
    sx += signHalf * 2 + 0.32;
  }

  // 2. Rectangular Regulatory / Pedestrian / Transit Signs
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(26, 34, 48);
  pdf.text('TPAR, Pedestrian Detour & UTA Transit Signs', 0.45, 2.72);

  const rectSigns = [
    { bg: [255, 255, 255], fg: [20, 20, 20], t1: 'SIDEWALK CLOSED', t2: 'USE OTHER SIDE' },
    { bg: [249, 115, 22], fg: [20, 20, 20], t1: 'DETOUR', t2: '→ → →' },
    { bg: [249, 115, 22], fg: [20, 20, 20], t1: 'DETOUR', t2: '← ← ←' },
    { bg: [30, 64, 175], fg: [255, 255, 255], t1: 'UTA BUS STOP', t2: 'TEMP RELOCATED' },
    { bg: [250, 204, 21], fg: [20, 20, 20], t1: 'TEMP ADA', t2: 'CURB RAMP' },
  ];

  let rx = 0.5;
  const ry = 2.95;
  for (const rs of rectSigns) {
    const rw = 1.65;
    const rh = 0.72;
    pdf.setFillColor(rs.bg[0], rs.bg[1], rs.bg[2]);
    pdf.setDrawColor(26, 34, 48);
    pdf.setLineWidth(0.02);
    pdf.rect(rx, ry, rw, rh, 'FD');
    pdf.setTextColor(rs.fg[0], rs.fg[1], rs.fg[2]);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text(rs.t1, rx + rw / 2, ry + 0.3, { align: 'center' });
    pdf.setFontSize(7.5);
    pdf.text(rs.t2, rx + rw / 2, ry + 0.52, { align: 'center' });
    rx += rw + 0.28;
  }

  // 3. Scaled Equipment Cutouts (Arrow Board, Type III Barricades, TMA Shadow Truck, Channelizing Cones)
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(26, 34, 48);
  pdf.text('Scale-Matched Equipment & Channelizing Devices', 0.45, 4.15);

  // Arrow boards (2x)
  const abW = Math.max(1.2, 8 * ipf);
  const abH = Math.max(0.55, 4 * ipf);
  for (let i = 0; i < 2; i++) {
    const ax = 0.5 + i * (abW + 0.3);
    const ay = 4.35;
    pdf.setFillColor(24, 24, 27);
    pdf.setDrawColor(245, 196, 0);
    pdf.setLineWidth(0.03);
    pdf.rect(ax, ay, abW, abH, 'FD');
    pdf.setTextColor(250, 204, 21);
    pdf.setFontSize(9);
    pdf.text('ARROW BOARD →', ax + abW / 2, ay + abH / 2 + 0.04, { align: 'center' });
  }

  // Type III Barricades (4x)
  const barW = Math.max(1.1, 8 * ipf);
  const barH = 0.34;
  for (let i = 0; i < 4; i++) {
    const bx = 0.5 + i * (barW + 0.25);
    const by = 5.45;
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(26, 34, 48);
    pdf.setLineWidth(0.015);
    pdf.rect(bx, by, barW, barH, 'FD');
    pdf.setFillColor(249, 115, 22);
    for (let s = 0; s < 4; s++) {
      pdf.rect(bx + 0.08 + s * (barW / 4), by, barW / 8, barH, 'F');
    }
    pdf.setTextColor(70, 80, 95);
    pdf.setFontSize(6.5);
    pdf.text('TYPE III BARRICADE', bx + barW / 2, by + barH + 0.14, { align: 'center' });
  }

  // Cones / Drums Grid (24 tokens)
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(26, 34, 48);
  pdf.text('28" Traffic Cones / Channelizing Drums (24×)', 0.45, 6.42);
  const cr = Math.max(0.16, Math.min(0.24, 1.1 * ipf));
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      const cx = 0.72 + col * 0.82;
      const cy = 6.8 + row * 0.68;
      pdf.setFillColor(30, 41, 59);
      pdf.rect(cx - cr, cy - cr, cr * 2, cr * 2, 'F');
      pdf.setFillColor(249, 115, 22);
      pdf.circle(cx, cy, cr * 0.78, 'F');
      pdf.setFillColor(255, 255, 255);
      pdf.circle(cx, cy, cr * 0.32, 'F');
    }
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

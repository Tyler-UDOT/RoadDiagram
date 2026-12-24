import { computeBlockLightingPoles, computeCurvedLightingPoles } from '../engine/corridorFeatures';
import { computeCorridorStationing, formatStation } from '../engine/corridorGraph';
import { computeCrossSectionLayout } from '../engine/crossSection';
import { resolveIntersectionGeometry } from '../engine/intersectionGeometry';
import { getCurveExitLocal } from '../engine/ports';
import type { ProjectState, RoadBlock, UtilityKind } from '../types/road';

export interface DxfLayerDef {
  name: string;
  aciColor: number;
}

/**
 * Standard NCS / UDOT Civil CAD Layers for AutoCAD & Bentley OpenRoads Designer.
 */
export const UDOT_DXF_LAYERS: DxfLayerDef[] = [
  { name: 'C-ROAD-CL', aciColor: 2 }, // Yellow
  { name: 'C-ROAD-EOP', aciColor: 7 }, // White/Black
  { name: 'C-ROAD-CURB', aciColor: 4 }, // Cyan
  { name: 'C-UTIL-WATR', aciColor: 5 }, // Blue
  { name: 'C-UTIL-STRM', aciColor: 3 }, // Green
  { name: 'C-UTIL-SWR', aciColor: 3 }, // Green
  { name: 'C-UTIL-GAS', aciColor: 2 }, // Yellow
  { name: 'C-UTIL-ELEC', aciColor: 1 }, // Red
  { name: 'C-UTIL-ITS', aciColor: 30 }, // Orange
  { name: 'C-LITE-POLE', aciColor: 6 }, // Magenta
  { name: 'C-PROP-ROW', aciColor: 1 }, // Red
  { name: 'C-ANNO-STA', aciColor: 7 }, // White/Black
];

function utilityLayerName(kind: UtilityKind): string {
  switch (kind) {
    case 'water':
      return 'C-UTIL-WATR';
    case 'storm':
      return 'C-UTIL-STRM';
    case 'sewer':
      return 'C-UTIL-SWR';
    case 'gas':
      return 'C-UTIL-GAS';
    case 'electric':
      return 'C-UTIL-ELEC';
    case 'fiber_its':
      return 'C-UTIL-ITS';
  }
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(3) : '0.000';
}

function toCadWorld(block: RoadBlock, lx: number, ly: number): { x: number; y: number } {
  const rad = ((block.rotation || 0) * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const wx = block.x + lx * cosR - ly * sinR;
  const wy = block.y + lx * sinR + ly * cosR;
  // Convert SVG Y-down to standard CAD Y-up coordinate system (world feet)
  return { x: wx, y: -wy };
}

function normDeg(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

/**
 * Generates a clean ASCII AutoCAD R12 / OpenRoads Designer DXF string in world feet (Y-up)
 * organized onto standard NCS / UDOT civil engineering layers.
 */
export function buildDxfString(project: ProjectState): string {
  const out: string[] = [];
  const push = (code: number, value: string | number) => {
    out.push(String(code), String(value));
  };

  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    push(0, 'LINE');
    push(8, layer);
    push(10, fmt(x1));
    push(20, fmt(y1));
    push(30, '0.000');
    push(11, fmt(x2));
    push(21, fmt(y2));
    push(31, '0.000');
  };

  const addCircle = (layer: string, cx: number, cy: number, r: number) => {
    push(0, 'CIRCLE');
    push(8, layer);
    push(10, fmt(cx));
    push(20, fmt(cy));
    push(30, '0.000');
    push(40, fmt(Math.max(0.1, r)));
  };

  const addArc = (layer: string, cx: number, cy: number, r: number, startDeg: number, endDeg: number) => {
    if (r <= 0.5) return;
    push(0, 'ARC');
    push(8, layer);
    push(10, fmt(cx));
    push(20, fmt(cy));
    push(30, '0.000');
    push(40, fmt(r));
    push(50, fmt(normDeg(startDeg)));
    push(51, fmt(normDeg(endDeg)));
  };

  const addText = (layer: string, x: number, y: number, height: number, text: string, rotDeg = 0) => {
    const clean = text.replace(/[\r\n]+/g, ' ').trim();
    if (!clean) return;
    push(0, 'TEXT');
    push(8, layer);
    push(10, fmt(x));
    push(20, fmt(y));
    push(30, '0.000');
    push(40, fmt(Math.max(0.5, height)));
    push(1, clean);
    if (Math.abs(rotDeg) > 0.01) push(50, fmt(normDeg(rotDeg)));
  };

  // --- HEADER SECTION (Feet units, R12 AC1009 for universal AutoCAD/OpenRoads/Civil3D compatibility) ---
  push(0, 'SECTION');
  push(2, 'HEADER');
  push(9, '$ACADVER');
  push(1, 'AC1009');
  push(9, '$INSUNITS');
  push(70, 2); // 2 = Feet
  push(0, 'ENDSEC');

  // --- TABLES SECTION (NCS / UDOT Civil CAD Layers) ---
  push(0, 'SECTION');
  push(2, 'TABLES');
  push(0, 'TABLE');
  push(2, 'LAYER');
  push(70, UDOT_DXF_LAYERS.length);
  for (const lyr of UDOT_DXF_LAYERS) {
    push(0, 'LAYER');
    push(2, lyr.name);
    push(70, 0);
    push(62, lyr.aciColor);
    push(6, 'CONTINUOUS');
  }
  push(0, 'ENDTAB');
  push(0, 'ENDSEC');

  // --- ENTITIES SECTION ---
  push(0, 'SECTION');
  push(2, 'ENTITIES');

  for (const block of project.blocks) {
    const halfLen = (block.length || 60) / 2;

    if (block.type === 'curve') {
      const c = getCurveExitLocal(block);
      const lay = computeCrossSectionLayout(block.profile);
      const center = toCadWorld(block, 0, c.dir * c.radius);
      const rot = block.rotation || 0;
      const halfSweepDeg = (c.sweepRad * 180) / Math.PI / 2;
      // In SVG Y-down, right turn (dir=1) has center at +y, arc around -90 deg; in CAD Y-up, center is at -y, arc around +90 deg!
      const baseDeg = c.dir === 1 ? 90 - rot : 270 - rot;
      const startDeg = baseDeg - halfSweepDeg;
      const endDeg = baseDeg + halfSweepDeg;
      const rAtY = (y: number) => c.radius - c.dir * y;

      addArc('C-ROAD-CL', center.x, center.y, c.radius, startDeg, endDeg);
      addArc('C-ROAD-EOP', center.x, center.y, rAtY(lay.asphaltTop), startDeg, endDeg);
      addArc('C-ROAD-EOP', center.x, center.y, rAtY(lay.asphaltBottom), startDeg, endDeg);
      for (const side of [lay.top, lay.bottom]) {
        for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
          addArc('C-ROAD-EOP', center.x, center.y, rAtY(side.travelLaneBands[i].y1), startDeg, endDeg);
        }
        if (side.curbBand) {
          addArc('C-ROAD-CURB', center.x, center.y, rAtY(side.curbBand.y1), startDeg, endDeg);
        }
        if (side.sidewalkBand) {
          addArc('C-ROAD-CURB', center.x, center.y, rAtY(side.sidewalkBand.y0), startDeg, endDeg);
          addArc('C-ROAD-CURB', center.x, center.y, rAtY(side.sidewalkBand.y1), startDeg, endDeg);
        }
      }

      // Curved utilities
      for (const u of block.utilities ?? []) {
        const rU = rAtY(u.offsetFt);
        addArc(utilityLayerName(u.kind), center.x, center.y, rU, startDeg, endDeg);
      }

      // Curved lighting
      for (const pole of computeCurvedLightingPoles(block)) {
        const p = toCadWorld(block, pole.x, pole.y);
        addCircle('C-LITE-POLE', p.x, p.y, 0.9);
      }

      // Curved R/W
      if (block.civilFeatures?.showRowLines) {
        const off = block.civilFeatures.rowOffsetFt ?? 10;
        addArc('C-PROP-ROW', center.x, center.y, rAtY(lay.outerTop - off), startDeg, endDeg);
        addArc('C-PROP-ROW', center.x, center.y, rAtY(lay.outerBottom + off), startDeg, endDeg);
      }
      continue;
    }

    if (block.type === 'intersection_4way' || block.type === 'intersection_t') {
      const geom = resolveIntersectionGeometry(block);
      const legAngles: Array<{ key: 'west' | 'east' | 'north' | 'south'; angle: number }> = [
        { key: 'west', angle: 0 },
        { key: 'east', angle: 180 },
        { key: 'north', angle: 90 + geom.skewOffset },
        { key: 'south', angle: 270 + geom.skewOffset },
      ];

      for (const { key, angle } of legAngles) {
        const leg = geom.legs[key];
        if (!leg.enabled) continue;
        const edges = geom.edges[key];
        const aRad = (angle * Math.PI) / 180;
        const rotPt = (lx: number, ly: number) =>
          toCadWorld(
            block,
            lx * Math.cos(aRad) - ly * Math.sin(aRad),
            lx * Math.sin(aRad) + ly * Math.cos(aRad),
          );

        // Leg centerline
        const cl0 = rotPt(-halfLen, 0);
        const cl1 = rotPt(0, 0);
        addLine('C-ROAD-CL', cl0.x, cl0.y, cl1.x, cl1.y);

        // Outbound & inbound pavement edges
        const out0 = rotPt(-halfLen, -edges.outEdge);
        const out1 = rotPt(-geom.boxW, -edges.outEdge);
        addLine('C-ROAD-EOP', out0.x, out0.y, out1.x, out1.y);

        const in0 = rotPt(-halfLen, edges.inMidEdge);
        const in1 = rotPt(-geom.boxW, edges.inBoxEdge);
        addLine('C-ROAD-EOP', in0.x, in0.y, in1.x, in1.y);

        // Outer sidewalk limits
        const swPad = 2.5 + edges.parkStripW + edges.swW;
        if (edges.swW > 0) {
          const swT0 = rotPt(-halfLen, -(edges.outEdge + swPad));
          const swT1 = rotPt(-geom.boxW, -(edges.outEdge + swPad));
          addLine('C-ROAD-CURB', swT0.x, swT0.y, swT1.x, swT1.y);
          const swB0 = rotPt(-halfLen, edges.inMidEdge + swPad);
          const swB1 = rotPt(-geom.boxW, edges.inBoxEdge + swPad);
          addLine('C-ROAD-CURB', swB0.x, swB0.y, swB1.x, swB1.y);
        }
      }

      const lblPt = toCadWorld(block, 0, 0);
      addText('C-ANNO-STA', lblPt.x, lblPt.y, 2.2, block.label);
      continue;
    }

    // Standard straight / corridor / interchange / bridge blocks
    const lay = computeCrossSectionLayout(block.profile);
    const emitLocalHLine = (layer: string, y: number, x0 = -halfLen, x1 = halfLen) => {
      const p0 = toCadWorld(block, x0, y);
      const p1 = toCadWorld(block, x1, y);
      addLine(layer, p0.x, p0.y, p1.x, p1.y);
    };

    // Centerline & pavement edges
    emitLocalHLine('C-ROAD-CL', 0);
    emitLocalHLine('C-ROAD-EOP', lay.asphaltTop);
    emitLocalHLine('C-ROAD-EOP', lay.asphaltBottom);

    for (const side of [lay.top, lay.bottom]) {
      for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
        emitLocalHLine('C-ROAD-EOP', side.travelLaneBands[i].y1);
      }
      if (side.curbBand) {
        emitLocalHLine('C-ROAD-CURB', side.curbBand.y1);
      }
      if (side.sidewalkBand) {
        emitLocalHLine('C-ROAD-CURB', side.sidewalkBand.y0);
        emitLocalHLine('C-ROAD-CURB', side.sidewalkBand.y1);
      }
    }

    // Subsurface APWA Utilities
    for (const u of block.utilities ?? []) {
      const lyr = utilityLayerName(u.kind);
      emitLocalHLine(lyr, u.offsetFt);
      const mid = toCadWorld(block, 0, u.offsetFt - 1.2);
      addText(lyr, mid.x, mid.y, 1.4, `${u.label} (${u.sueLevel})`, -(block.rotation || 0));
    }

    // Roadway Lighting Poles
    for (const pole of computeBlockLightingPoles(block)) {
      const p = toCadWorld(block, pole.x, pole.y);
      addCircle('C-LITE-POLE', p.x, p.y, 0.9);
      if (pole.armLenFt > 0 && pole.armDirY !== 0) {
        const tip = toCadWorld(block, pole.x, pole.y + pole.armDirY * pole.armLenFt);
        addLine('C-LITE-POLE', p.x, p.y, tip.x, tip.y);
      }
    }

    // Right-of-Way (R/W) Lines
    if (block.civilFeatures?.showRowLines) {
      const off = block.civilFeatures.rowOffsetFt ?? 10;
      emitLocalHLine('C-PROP-ROW', lay.outerTop - off);
      emitLocalHLine('C-PROP-ROW', lay.outerBottom + off);
      const rowT = toCadWorld(block, 0, lay.outerTop - off - 1.4);
      const rowB = toCadWorld(block, 0, lay.outerBottom + off + 2.2);
      addText('C-PROP-ROW', rowT.x, rowT.y, 1.6, 'R/W', -(block.rotation || 0));
      addText('C-PROP-ROW', rowB.x, rowB.y, 1.6, 'R/W', -(block.rotation || 0));
    }
  }

  // Corridor Stationing Ticks & Labels
  const stationMap = computeCorridorStationing(project.blocks, project.connections);
  const interval = Math.max(25, project.sheet.stationIntervalFt || 50);
  for (const block of project.blocks) {
    const entry = stationMap.get(block.id);
    if (!entry) continue;
    const isInt = block.type === 'intersection_4way' || block.type === 'intersection_t';
    if (isInt) {
      const p = toCadWorld(block, 0, 0);
      addText('C-ANNO-STA', p.x + 2, p.y + 2, 1.8, `STA ${entry.startLabel}`);
      continue;
    }
    const len = block.length;
    const startSta = entry.stationStartFt;
    const firstTick = Math.ceil(startSta / interval) * interval;
    for (let sta = firstTick; sta <= entry.stationEndFt + 0.01; sta += interval) {
      const dist = sta - startSta;
      const localX = -len / 2 + dist;
      const t1 = toCadWorld(block, localX, -2.2);
      const t2 = toCadWorld(block, localX, 2.2);
      const lbl = toCadWorld(block, localX, -4.2);
      addLine('C-ANNO-STA', t1.x, t1.y, t2.x, t2.y);
      addText('C-ANNO-STA', lbl.x, lbl.y, 1.8, formatStation(sta), -(block.rotation || 0));
    }
  }

  push(0, 'ENDSEC');
  push(0, 'EOF');

  return `${out.join('\n')}\n`;
}

export function downloadDxfFile(project: ProjectState, filename: string): void {
  const content = buildDxfString(project);
  const blob = new Blob([content], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.dxf') ? filename : `${filename}.dxf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

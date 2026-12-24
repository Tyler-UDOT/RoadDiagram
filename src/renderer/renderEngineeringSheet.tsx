import { computeCrossSectionLayout } from '../engine/crossSection';
import { resolveIntersectionGeometry } from '../engine/intersectionGeometry';
import type { RoadBlock, SheetSettings } from '../types/road';

const SHEET_DATE = new Date().toISOString().slice(0, 10);

interface EngineeringSheetOverlayProps {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  viewBoxX: number;
  viewBoxY: number;
  viewBoxWidthFt: number;
  viewBoxHeightFt: number;
  effectiveFeetPerInch: number;
  sheetNumber?: string;
}

/**
 * Phase 6: Official UDOT-Style Road Engineering Plan Sheet Frame, Auto-Dimension Callouts,
 * North Arrow, Graphic Bar Scale, CAD Symbol Legend, and Engineering Title Block.
 * Rendered directly inside RoadMapSvg whenever `sheet.visualStyle === 'engineering'`.
 */
export function EngineeringSheetOverlay({
  sheet,
  blocks,
  viewBoxX,
  viewBoxY,
  viewBoxWidthFt,
  viewBoxHeightFt,
  effectiveFeetPerInch,
  sheetNumber = 'C-101',
}: EngineeringSheetOverlayProps) {
  const s = Math.max(0.75, Math.min(3.6, viewBoxWidthFt / 345.6));
  const pad = 2.6 * s;
  const innerPad = 4.2 * s;
  const x0 = viewBoxX + pad;
  const y0 = viewBoxY + pad;
  const w = Math.max(20, viewBoxWidthFt - pad * 2);
  const h = Math.max(20, viewBoxHeightFt - pad * 2);

  const ix0 = viewBoxX + innerPad;
  const iy0 = viewBoxY + innerPad;
  const iw = Math.max(16, viewBoxWidthFt - innerPad * 2);
  const ih = Math.max(16, viewBoxHeightFt - innerPad * 2);

  // Title block dimensions (bottom-right)
  const tbW = Math.min(iw * 0.44, 112 * s);
  const tbH = Math.min(ih * 0.24, 22 * s);
  const tbX = ix0 + iw - tbW;
  const tbY = iy0 + ih - tbH;

  // Compact CAD Symbol Legend (bottom-left)
  const legW = Math.min(iw * 0.34, 82 * s);
  const legH = Math.min(ih * 0.20, 17.5 * s);
  const legX = ix0 + 2 * s;
  const legY = iy0 + ih - legH - 1.5 * s;

  // North Arrow (top-right inside frame)
  const naX = ix0 + iw - 9.5 * s;
  const naY = iy0 + 10.5 * s;

  // Graphic Bar Scale (bottom-center-left, next to legend)
  const barFt = effectiveFeetPerInch >= 60 ? 100 : effectiveFeetPerInch >= 25 ? 40 : 20;
  const barX = legX + legW + 6 * s;
  const barY = iy0 + ih - 6.5 * s;

  const maxSpeed = blocks.reduce((m, b) => Math.max(m, b.profile.speedLimit || 35), 35);
  const dateStr = SHEET_DATE;

  // Alphanumeric border grid ticks (1-8 across top/bottom, A-D along left/right)
  const cols = 8;
  const rows = 4;
  const rowLabels = ['A', 'B', 'C', 'D'];

  return (
    <g id="layer-engineering-plan-sheet" pointerEvents="none">
      {/* 1. Auto-Generated CAD Plan Dimension & Curb-Radius Callouts */}
      <g id="cad-auto-callouts">
        {blocks.map((b) => {
          if (b.type === 'intersection_4way' || b.type === 'intersection_t') {
            const geom = resolveIntersectionGeometry(b);
            const rFt = geom.legs.west.curbRadiusFt || 14;
            return (
              <g
                key={`cad-int-${b.id}`}
                transform={`translate(${b.x} ${b.y}) rotate(${b.rotation || 0})`}
                fontFamily="JetBrains Mono, monospace"
                fill="#0F172A"
              >
                {/* Intersection centerline crosshair */}
                <line x1={-geom.boxW - 6} y1={0} x2={geom.boxE + 6} y2={0} stroke="#0F172A" strokeWidth={0.22 * s} strokeDasharray={`${3 * s} ${1.5 * s} ${0.8 * s} ${1.5 * s}`} opacity={0.55} />
                <line x1={0} y1={-geom.boxN - 6} x2={0} y2={geom.boxS + 6} stroke="#0F172A" strokeWidth={0.22 * s} strokeDasharray={`${3 * s} ${1.5 * s} ${0.8 * s} ${1.5 * s}`} opacity={0.55} />
                {/* Curb return radius leader callout */}
                <text
                  x={geom.boxE + 5}
                  y={geom.boxS + 5}
                  fontSize={1.9 * s}
                  fontWeight={700}
                >
                  {`R=${rFt}' TYP`}
                </text>
              </g>
            );
          }

          if (
            b.type === 'urban_street' ||
            b.type === 'rural_highway' ||
            b.type === 'interstate' ||
            b.type === 'rural_passing_lane'
          ) {
            const lay = computeCrossSectionLayout(b.profile);
            const totalW = lay.totalWidth.toFixed(0);
            const pavedW = lay.asphaltWidth.toFixed(0);
            return (
              <g
                key={`cad-str-${b.id}`}
                transform={`translate(${b.x} ${b.y}) rotate(${b.rotation || 0})`}
                fontFamily="JetBrains Mono, monospace"
                fill="#0F172A"
              >
                {/* Cross-section total width dimension line at block center */}
                <line x1={0} y1={lay.asphaltTop} x2={0} y2={lay.asphaltBottom} stroke="#1D4ED8" strokeWidth={0.24 * s} />
                <line x1={-1.4 * s} y1={lay.asphaltTop} x2={1.4 * s} y2={lay.asphaltTop} stroke="#1D4ED8" strokeWidth={0.24 * s} />
                <line x1={-1.4 * s} y1={lay.asphaltBottom} x2={1.4 * s} y2={lay.asphaltBottom} stroke="#1D4ED8" strokeWidth={0.24 * s} />
                <rect
                  x={2 * s}
                  y={lay.asphaltTop - 3.8 * s}
                  width={26 * s}
                  height={3.2 * s}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={0.18 * s}
                  opacity={0.95}
                />
                <text
                  x={3 * s}
                  y={lay.asphaltTop - 1.7 * s}
                  fontSize={1.7 * s}
                  fontWeight={700}
                  fill="#1D4ED8"
                >
                  {`PAVED ${pavedW}' / ROW ${totalW}'`}
                </text>
                {/* CL symbol */}
                <text
                  x={-b.length / 2 + 3}
                  y={-1.2 * s}
                  fontSize={2.1 * s}
                  fontWeight={700}
                  fill="#0F172A"
                  opacity={0.8}
                >
                  ℄
                </text>
              </g>
            );
          }

          return null;
        })}
      </g>

      {/* 2. Official Double-Line Civil CAD Border & Alphanumeric Grid */}
      <g id="cad-sheet-border">
        <rect x={x0} y={y0} width={w} height={h} fill="none" stroke="#0F172A" strokeWidth={0.5 * s} />
        <rect x={ix0} y={iy0} width={iw} height={ih} fill="none" stroke="#0F172A" strokeWidth={0.28 * s} />

        {/* Column ticks 1..8 */}
        {Array.from({ length: cols }).map((_, i) => {
          const cx = ix0 + ((i + 0.5) / cols) * iw;
          const divX = ix0 + ((i + 1) / cols) * iw;
          return (
            <g key={`col-${i}`} fontFamily="JetBrains Mono, monospace" fontSize={1.35 * s} fill="#334155" fontWeight={700}>
              <text x={cx} y={y0 + (innerPad - pad) * 0.72} textAnchor="middle">{i + 1}</text>
              <text x={cx} y={iy0 + ih + (innerPad - pad) * 0.76} textAnchor="middle">{i + 1}</text>
              {i < cols - 1 && (
                <>
                  <line x1={divX} y1={y0} x2={divX} y2={iy0} stroke="#64748B" strokeWidth={0.18 * s} />
                  <line x1={divX} y1={iy0 + ih} x2={divX} y2={y0 + h} stroke="#64748B" strokeWidth={0.18 * s} />
                </>
              )}
            </g>
          );
        })}

        {/* Row ticks A..D */}
        {Array.from({ length: rows }).map((_, i) => {
          const cy = iy0 + ((i + 0.5) / rows) * ih;
          const divY = iy0 + ((i + 1) / rows) * ih;
          return (
            <g key={`row-${i}`} fontFamily="JetBrains Mono, monospace" fontSize={1.35 * s} fill="#334155" fontWeight={700}>
              <text x={x0 + (innerPad - pad) * 0.52} y={cy + 0.45 * s} textAnchor="middle">{rowLabels[i]}</text>
              <text x={ix0 + iw + (innerPad - pad) * 0.52} y={cy + 0.45 * s} textAnchor="middle">{rowLabels[i]}</text>
              {i < rows - 1 && (
                <>
                  <line x1={x0} y1={divY} x2={ix0} y2={divY} stroke="#64748B" strokeWidth={0.18 * s} />
                  <line x1={ix0 + iw} y1={divY} x2={x0 + w} y2={divY} stroke="#64748B" strokeWidth={0.18 * s} />
                </>
              )}
            </g>
          );
        })}
      </g>

      {/* 3. Civil North Arrow (Top-Right inside CAD frame) */}
      <g id="cad-north-arrow" transform={`translate(${naX} ${naY})`}>
        <circle cx={0} cy={0} r={5.4 * s} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.3 * s} />
        <polygon points={`0,${-4.6 * s} ${-1.9 * s},${1.8 * s} 0,${0.6 * s}`} fill="#0F172A" />
        <polygon points={`0,${-4.6 * s} ${1.9 * s},${1.8 * s} 0,${0.6 * s}`} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.22 * s} />
        <text
          x={0}
          y={4.2 * s}
          textAnchor="middle"
          fontSize={2.3 * s}
          fontWeight={800}
          fontFamily="JetBrains Mono, monospace"
          fill="#0F172A"
        >
          N
        </text>
      </g>

      {/* 4. Graphic Engineering Bar Scale */}
      {barX + barFt < tbX - 4 * s && (
        <g id="cad-bar-scale" transform={`translate(${barX} ${barY})`}>
          <rect x={-1.5 * s} y={-4.6 * s} width={barFt + 6 * s} height={8.8 * s} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={0.2 * s} opacity={0.94} />
          <text x={0} y={-2.2 * s} fontSize={1.55 * s} fontWeight={700} fontFamily="JetBrains Mono, monospace" fill="#0F172A">
            {`GRAPHIC SCALE: 1" = ${effectiveFeetPerInch.toFixed(0)}'`}
          </text>
          <rect x={0} y={-0.6 * s} width={barFt / 4} height={1.4 * s} fill="#0F172A" stroke="#0F172A" strokeWidth={0.18 * s} />
          <rect x={barFt / 4} y={-0.6 * s} width={barFt / 4} height={1.4 * s} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.18 * s} />
          <rect x={barFt / 2} y={-0.6 * s} width={barFt / 2} height={1.4 * s} fill="#0F172A" stroke="#0F172A" strokeWidth={0.18 * s} />
          <text x={0} y={2.8 * s} fontSize={1.4 * s} fontFamily="JetBrains Mono, monospace" fill="#0F172A">0</text>
          <text x={barFt / 2} y={2.8 * s} textAnchor="middle" fontSize={1.4 * s} fontFamily="JetBrains Mono, monospace" fill="#0F172A">{barFt / 2}</text>
          <text x={barFt} y={2.8 * s} textAnchor="end" fontSize={1.4 * s} fontFamily="JetBrains Mono, monospace" fill="#0F172A">{`${barFt} FT`}</text>
        </g>
      )}

      {/* 5. Compact CAD Standard Symbol Legend (Bottom-Left) */}
      <g id="cad-symbol-legend" transform={`translate(${legX} ${legY})`} fontFamily="JetBrains Mono, monospace">
        <rect x={0} y={0} width={legW} height={legH} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.3 * s} />
        <rect x={0} y={0} width={legW} height={3.2 * s} fill="#0F172A" />
        <text x={1.8 * s} y={2.2 * s} fontSize={1.5 * s} fontWeight={800} fill="#FFFFFF">
          PLAN LEGEND (UDOT / APWA)
        </text>
        {[
          { y: 5.5, color: '#0F172A', dash: 'none', label: 'EOP / CURB / LANE' },
          { y: 8.2, color: '#B45309', dash: 'none', label: 'CENTERLINE / MEDIAN' },
          { y: 10.9, color: '#2563EB', dash: '3 1.5', label: 'W — CULINARY WATER' },
          { y: 13.6, color: '#F97316', dash: '3 1.2 0.8 1.2', label: 'ITS — UDOT ATMS FIBER' },
          { y: 16.0, color: '#DC2626', dash: '4 1.5 0.8 1.5', label: 'R/W — RIGHT-OF-WAY' },
        ].map((item) => (
          <g key={item.label}>
            <line
              x1={2 * s}
              y1={item.y * s}
              x2={11 * s}
              y2={item.y * s}
              stroke={item.color}
              strokeWidth={0.45 * s}
              strokeDasharray={item.dash === 'none' ? undefined : item.dash}
            />
            <text x={13 * s} y={(item.y + 0.5) * s} fontSize={1.4 * s} fontWeight={600} fill="#0F172A">
              {item.label}
            </text>
          </g>
        ))}
      </g>

      {/* 6. Official UDOT-Style Engineering Title Block (Bottom-Right) */}
      <g id="cad-title-block" transform={`translate(${tbX} ${tbY})`} fontFamily="Inter, Arial, sans-serif">
        <rect x={0} y={0} width={tbW} height={tbH} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.42 * s} />
        {/* Left agency accent band */}
        <rect x={0} y={0} width={2.2 * s} height={tbH} fill="#D95F02" />
        {/* Vertical dividers */}
        <line x1={tbW * 0.64} y1={0} x2={tbW * 0.64} y2={tbH} stroke="#0F172A" strokeWidth={0.28 * s} />
        <line x1={tbW * 0.84} y1={0} x2={tbW * 0.84} y2={tbH} stroke="#0F172A" strokeWidth={0.28 * s} />
        {/* Horizontal dividers in middle & right boxes */}
        <line x1={tbW * 0.64} y1={tbH * 0.5} x2={tbW} y2={tbH * 0.5} stroke="#0F172A" strokeWidth={0.24 * s} />
        <line x1={2.2 * s} y1={tbH * 0.62} x2={tbW * 0.64} y2={tbH * 0.62} stroke="#CBD5E1" strokeWidth={0.2 * s} />

        {/* Project Title & Corridor */}
        <text x={4.2 * s} y={3.8 * s} fontSize={1.35 * s} fontWeight={800} fill="#D95F02" letterSpacing="0.06em">
          {sheet.standardsProfile === 'udot' ? 'UTAH DEPARTMENT OF TRANSPORTATION · ROADWAY PLAN' : 'FHWA / AASHTO ROADWAY ENGINEERING PLAN'}
        </text>
        <text x={4.2 * s} y={8.2 * s} fontSize={2.6 * s} fontWeight={800} fill="#0F172A">
          {sheet.title.slice(0, 44)}
        </text>
        <text x={4.2 * s} y={11.8 * s} fontSize={1.55 * s} fontWeight={500} fill="#475569">
          {(sheet.subtitle || 'Roadway Geometry, Striping, Utilities & Traffic Control').slice(0, 56)}
        </text>
        <text x={4.2 * s} y={16.8 * s} fontSize={1.35 * s} fontFamily="JetBrains Mono, monospace" fontWeight={600} fill="#334155">
          {`DESIGN SPEED: ${maxSpeed} MPH · STDS: UDOT RDM / AASHTO / MUTCD 11TH`}
        </text>
        <text x={4.2 * s} y={20.0 * s} fontSize={1.25 * s} fontFamily="JetBrains Mono, monospace" fill="#64748B">
          {`DATE: ${dateStr} · REV 0 — PRELIMINARY ENGINEERING PLAN`}
        </text>

        {/* Middle Metadata Column: Scale & PE Stamp */}
        <text x={tbW * 0.66} y={3.6 * s} fontSize={1.25 * s} fontWeight={700} fill="#64748B">SCALE</text>
        <text x={tbW * 0.66} y={7.8 * s} fontSize={2.0 * s} fontFamily="JetBrains Mono, monospace" fontWeight={800} fill="#0F172A">
          {`1" = ${effectiveFeetPerInch.toFixed(0)}'`}
        </text>
        <text x={tbW * 0.66} y={tbH * 0.5 + 3.4 * s} fontSize={1.2 * s} fontWeight={700} fill="#64748B">PE / REVIEW</text>
        <text x={tbW * 0.66} y={tbH * 0.5 + 7.4 * s} fontSize={1.35 * s} fontFamily="JetBrains Mono, monospace" fill="#94A3B8">
          FOR REVIEW
        </text>

        {/* Right Sheet Number Column */}
        <text x={tbW * 0.92} y={3.6 * s} textAnchor="middle" fontSize={1.25 * s} fontWeight={700} fill="#64748B">SHEET</text>
        <text x={tbW * 0.92} y={8.6 * s} textAnchor="middle" fontSize={3.1 * s} fontFamily="JetBrains Mono, monospace" fontWeight={800} fill="#0F172A">
          {sheetNumber}
        </text>
        <text x={tbW * 0.92} y={tbH * 0.5 + 3.6 * s} textAnchor="middle" fontSize={1.2 * s} fontWeight={700} fill="#64748B">BLOCKS</text>
        <text x={tbW * 0.92} y={tbH * 0.5 + 7.8 * s} textAnchor="middle" fontSize={1.85 * s} fontFamily="JetBrains Mono, monospace" fontWeight={700} fill="#0F172A">
          {String(blocks.length)}
        </text>
      </g>
    </g>
  );
}

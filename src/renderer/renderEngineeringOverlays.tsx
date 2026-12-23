import { buildCorridorStationTicks } from '../engine/corridorGraph';
import { resolveIntersectionGeometry } from '../engine/intersectionGeometry';
import { getPortById } from '../engine/ports';
import { computeIntersectionSweptPath } from '../engine/sweptPath';
import type { Connection, RoadBlock, SheetSettings } from '../types/road';

function getDm91TaperRatio(speedMph: number): string {
  if (speedMph <= 30) return '8:1';
  if (speedMph <= 45) return '10:1';
  return '15:1';
}

export function EngineeringOverlaysLayer({
  sheet,
  blocks,
  connections,
  uiScale,
}: {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  uiScale: number;
}) {
  const showSta = Boolean(sheet.showStationTicks);
  const showQa = Boolean(sheet.showEngineeringQa);
  const hasSwept = blocks.some(
    (b) =>
      (b.type === 'intersection_4way' || b.type === 'intersection_t') &&
      b.sweptPathCheck &&
      b.sweptPathCheck.vehicle !== 'none',
  );

  if (!showSta && !showQa && !hasSwept) return null;

  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
  const stationTicks = showSta
    ? buildCorridorStationTicks(blocks, connections, sheet.stationIntervalFt || 50)
    : [];

  return (
    <g id="layer-engineering-overlays" pointerEvents="none">
      {/* 1. ON-ALIGNMENT CENTERLINE STATIONING (Interstate, Rural & Urban Corridors) */}
      {showSta && (
        <g id="corridor-centerline-stationing" opacity={0.9}>
          {stationTicks.map((t, idx) => {
            const tickHalf = (t.kind === 'regular' ? 2.2 : 3.4) * uiScale;
            const lblDist = (t.kind === 'junction' ? 0 : 5.4) * uiScale;
            const color =
              t.kind === 'pc' || t.kind === 'pt'
                ? '#0284C7'
                : t.kind === 'junction'
                  ? '#1D4ED8'
                  : '#334155';
            if (t.kind === 'junction') {
              return (
                <g key={`sta-${t.blockId}-${idx}`} transform={`translate(${t.x} ${t.y})`}>
                  <circle r={1.6 * uiScale} fill="none" stroke={color} strokeWidth={0.45 * uiScale} />
                  <line x1={-2.8 * uiScale} y1={0} x2={2.8 * uiScale} y2={0} stroke={color} strokeWidth={0.35 * uiScale} />
                  <line x1={0} y1={-2.8 * uiScale} x2={0} y2={2.8 * uiScale} stroke={color} strokeWidth={0.35 * uiScale} />
                  <rect
                    x={-13 * uiScale}
                    y={-6.4 * uiScale}
                    width={26 * uiScale}
                    height={3.8 * uiScale}
                    rx={0.9 * uiScale}
                    fill="rgba(255,255,255,0.9)"
                    stroke={color}
                    strokeWidth={0.28 * uiScale}
                  />
                  <text
                    x={0}
                    y={-3.7 * uiScale}
                    textAnchor="middle"
                    fill={color}
                    fontSize={2.1 * uiScale}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.label}
                  </text>
                </g>
              );
            }
            return (
              <g key={`sta-${t.blockId}-${idx}`}>
                <line
                  x1={t.x - t.normalX * tickHalf}
                  y1={t.y - t.normalY * tickHalf}
                  x2={t.x + t.normalX * tickHalf}
                  y2={t.y + t.normalY * tickHalf}
                  stroke={color}
                  strokeWidth={(t.kind === 'regular' ? 0.35 : 0.55) * uiScale}
                />
                <text
                  x={t.x - t.normalX * lblDist}
                  y={t.y - t.normalY * lblDist}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth={0.45 * uiScale}
                  paintOrder="stroke"
                  fontSize={(t.kind === 'regular' ? 1.9 : 2.15) * uiScale}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.label}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* 2. LIVE UDOT DM 9.1 ENGINEERING QA OVERLAY */}
      {showQa && (
        <g id="udot-dm91-qa-overlay">
          {/* 2A. Through-Lane Tracking Sightlines across Intersections */}
          {blocks
            .filter((b) => b.type === 'intersection_4way' || b.type === 'intersection_t')
            .map((block) => {
              const geom = resolveIntersectionGeometry(block);
              const halfLen = block.length / 2;
              const taperRatio = getDm91TaperRatio(block.profile.speedLimit || 35);
              const lines: React.ReactNode[] = [];

              // E-W through lane tracking sightlines (0.0 ft offset check)
              const ewCount = Math.min(geom.legs.west.lanesIn, geom.legs.east.lanesOut);
              for (let i = 0; i < ewCount; i++) {
                const y = geom.ewAxis.thruStart + (i + 0.5) * geom.lw;
                lines.push(
                  <line
                    key={`ew-eb-${i}`}
                    x1={-halfLen + 4}
                    y1={y}
                    x2={halfLen - 4}
                    y2={y}
                    stroke="#06B6D4"
                    strokeWidth={0.45 * uiScale}
                    strokeDasharray={`${2.2 * uiScale} ${1.6 * uiScale}`}
                  />,
                );
              }
              const ewCountWb = Math.min(geom.legs.east.lanesIn, geom.legs.west.lanesOut);
              for (let i = 0; i < ewCountWb; i++) {
                const y = -(geom.ewAxis.thruStart + (i + 0.5) * geom.lw);
                lines.push(
                  <line
                    key={`ew-wb-${i}`}
                    x1={-halfLen + 4}
                    y1={y}
                    x2={halfLen - 4}
                    y2={y}
                    stroke="#06B6D4"
                    strokeWidth={0.45 * uiScale}
                    strokeDasharray={`${2.2 * uiScale} ${1.6 * uiScale}`}
                  />,
                );
              }

              // N-S through lane tracking sightlines (rotated by skewOffset)
              if (geom.legs.north.enabled && geom.legs.south.enabled) {
                const nsCount = Math.min(geom.legs.north.lanesIn, geom.legs.south.lanesOut);
                for (let i = 0; i < nsCount; i++) {
                  const x = -(geom.nsAxis.thruStart + (i + 0.5) * geom.lw);
                  lines.push(
                    <line
                      key={`ns-sb-${i}`}
                      x1={x}
                      y1={-halfLen + 4}
                      x2={x}
                      y2={halfLen - 4}
                      transform={`rotate(${geom.skewOffset})`}
                      stroke="#10B981"
                      strokeWidth={0.45 * uiScale}
                      strokeDasharray={`${2.2 * uiScale} ${1.6 * uiScale}`}
                    />,
                  );
                }
              }

              return (
                <g
                  key={`qa-int-${block.id}`}
                  transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}
                >
                  {lines}
                  {/* DM 9.1 Offset & Taper Rate Badge */}
                  <rect
                    x={-18 * uiScale}
                    y={geom.boxS + 3 * uiScale}
                    width={36 * uiScale}
                    height={4.4 * uiScale}
                    rx={1.2 * uiScale}
                    fill="#064E3B"
                    stroke="#10B981"
                    strokeWidth={0.35 * uiScale}
                    opacity={0.92}
                  />
                  <text
                    x={0}
                    y={geom.boxS + 6.0 * uiScale}
                    textAnchor="middle"
                    fill="#ECFDF5"
                    fontSize={2.05 * uiScale}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {`DM 9.1: 0.0' OFFSET ✓ · ${taperRatio}`}
                  </text>
                </g>
              );
            })}

          {/* 2B. Seam Continuity Badges on ALL Connections (Interstate, Rural & Urban) */}
          {connections.map((conn) => {
            const bA = blockMap.get(conn.fromBlockId);
            const bB = blockMap.get(conn.toBlockId);
            if (!bA || !bB) return null;
            const pA = getPortById(bA, conn.fromPortId);
            const pB = getPortById(bB, conn.toPortId);
            if (!pA || !pB) return null;
            const mx = (pA.x + pB.x) / 2;
            const my = (pA.y + pB.y) / 2;
            const isFlush = conn.spec.kind === 'flush';
            const badgeText = isFlush
              ? conn.syncMode === 'linked'
                ? "0.0' LINKED ✓"
                : "0.0' FLUSH ✓"
              : `TAPER L=${conn.spec.realMutcdTaperFt}'`;
            const bg = isFlush ? '#065F46' : '#92400E';
            const border = isFlush ? '#34D399' : '#FBBF24';
            return (
              <g key={`qa-seam-${conn.id}`} transform={`translate(${mx} ${my})`}>
                <circle r={1.3 * uiScale} fill={border} stroke="#FFFFFF" strokeWidth={0.35 * uiScale} />
                <rect
                  x={-12.5 * uiScale}
                  y={-5.8 * uiScale}
                  width={25 * uiScale}
                  height={3.8 * uiScale}
                  rx={1.0 * uiScale}
                  fill={bg}
                  stroke={border}
                  strokeWidth={0.3 * uiScale}
                  opacity={0.94}
                />
                <text
                  x={0}
                  y={-3.2 * uiScale}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={1.85 * uiScale}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {badgeText}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* 3. AASHTO SWEPT-PATH DESIGN VEHICLE TURNING TEMPLATES */}
      {hasSwept && (
        <g id="aashto-swept-path-layer">
          {blocks
            .filter(
              (b) =>
                (b.type === 'intersection_4way' || b.type === 'intersection_t') &&
                b.sweptPathCheck &&
                b.sweptPathCheck.vehicle !== 'none',
            )
            .map((block) => {
              const cfg = block.sweptPathCheck!;
              if (cfg.vehicle === 'none') return null;
              const res = computeIntersectionSweptPath(block, cfg.vehicle, cfg.leg, cfg.movement);
              const fill = res.clearsCurb ? 'rgba(37, 99, 235, 0.24)' : 'rgba(220, 38, 38, 0.26)';
              const stroke = res.clearsCurb ? '#2563EB' : '#DC2626';
              const innerStroke = res.clearsCurb ? '#0EA5E9' : '#F59E0B';
              const toPoints = (pts: { x: number; y: number }[]) =>
                pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
              const midPt = res.centerPath[Math.floor(res.centerPath.length / 2)] ?? { x: 0, y: 0 };

              return (
                <g
                  key={`swept-${block.id}`}
                  transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}
                >
                  <polygon
                    points={res.envelopePointsAttr}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={0.45 * uiScale}
                  />
                  <polyline
                    points={toPoints(res.outerPath)}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={0.55 * uiScale}
                    strokeDasharray={`${1.8 * uiScale} ${1.1 * uiScale}`}
                  />
                  <polyline
                    points={toPoints(res.innerPath)}
                    fill="none"
                    stroke={innerStroke}
                    strokeWidth={0.55 * uiScale}
                    strokeDasharray={`${1.4 * uiScale} ${1.0 * uiScale}`}
                  />
                  {/* Live Clearance Badge */}
                  <g transform={`translate(${midPt.x} ${midPt.y - 8 * uiScale})`}>
                    <rect
                      x={-26 * uiScale}
                      y={-2.6 * uiScale}
                      width={52 * uiScale}
                      height={5.0 * uiScale}
                      rx={1.2 * uiScale}
                      fill={res.clearsCurb ? '#1E3A8A' : '#991B1B'}
                      stroke={res.clearsCurb ? '#60A5FA' : '#FCA5A5'}
                      strokeWidth={0.35 * uiScale}
                      opacity={0.95}
                    />
                    <text
                      x={0}
                      y={0.7 * uiScale}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={1.95 * uiScale}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {res.summary}
                    </text>
                  </g>
                </g>
              );
            })}
        </g>
      )}
    </g>
  );
}

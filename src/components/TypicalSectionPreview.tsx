import { APWA_UTILITY_META } from '../engine/corridorFeatures';
import { computeCrossSectionLayout } from '../engine/crossSection';
import type { RoadBlock } from '../types/road';

/**
 * Live OpenRoads-style Typical Cross-Section Cut View (Side Elevation).
 * Shows 2% pavement crown, lanes, median/barrier/LRT, bus/bike lanes, curb & gutter,
 * sidewalk, buried APWA utility trenches, and Right-of-Way (R/W) limits in real time.
 */
export function TypicalSectionPreview({
  block,
  isEngineer,
}: {
  block: RoadBlock;
  isEngineer: boolean;
}) {
  const lay = computeCrossSectionLayout(block.profile);
  const cf = block.civilFeatures;
  const rowPad = cf?.showRowLines ? cf.rowOffsetFt ?? 10 : 6;
  const minX = lay.outerTop - rowPad - 4;
  const maxX = lay.outerBottom + rowPad + 4;
  const spanX = Math.max(40, maxX - minX);

  const svgW = 264;
  const svgH = 112;
  const scaleX = (svgW - 16) / spanX;
  const toX = (ft: number) => 8 + (ft - minX) * scaleX;
  const baseY = 56; // road crown elevation
  const crownDrop = 3.2;

  const bandColor = (kind: string): string => {
    switch (kind) {
      case 'thru':
      case 'left_turn':
      case 'right_turn':
        return '#475569';
      case 'hov':
        return '#334155';
      case 'hov_buffer':
        return '#64748B';
      case 'bus':
        return '#B91C1C';
      case 'bus_buffer':
        return '#94A3B8';
      case 'bike':
        return '#15803D';
      case 'bike_buffer':
        return '#86EFAC';
      case 'shoulder':
      case 'parking':
        return '#64748B';
      case 'curb':
        return '#CBD5E1';
      case 'sidewalk':
      case 'trail':
        return '#E2E8F0';
      case 'park_strip':
        return '#84CC16';
      default:
        return '#94A3B8';
    }
  };

  const allBands = [...lay.top.bands, ...lay.bottom.bands];
  const utils = block.utilities ?? [];

  return (
    <div
      style={{
        background: '#F8FAFC',
        border: '1px solid var(--border-subtle)',
        borderRadius: 8,
        padding: '6px 6px 4px',
        marginBottom: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 3,
          padding: '0 2px',
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Typical Cross-Section
        </span>
        <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#2563EB' }}>
          {`${lay.totalWidth.toFixed(0)}' Total · ${lay.asphaltWidth.toFixed(0)}' Paved`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        width="100%"
        height={svgH}
        style={{ display: 'block', borderRadius: 5, background: '#EFF6FF' }}
        aria-label="Live typical roadway cross-section"
      >
        {/* Subgrade earth fill */}
        <rect x={0} y={baseY + 2} width={svgW} height={svgH - baseY} fill="#E7E0D3" />
        {/* Crushed aggregate road base under asphalt */}
        <rect
          x={toX(lay.asphaltTop)}
          y={baseY + 3}
          width={Math.max(2, toX(lay.asphaltBottom) - toX(lay.asphaltTop))}
          height={6}
          fill="#9CA3AF"
        />

        {/* Centerline dashed vertical reference */}
        <line
          x1={toX(0)}
          y1={12}
          x2={toX(0)}
          y2={svgH - 6}
          stroke="#64748B"
          strokeWidth={0.7}
          strokeDasharray="3 2"
        />
        <text x={toX(0)} y={10} textAnchor="middle" fill="#475569" fontSize={7.5} fontWeight={700} fontFamily="JetBrains Mono, monospace">
          CL
        </text>

        {/* Median structure */}
        {lay.medianHalfWidth > 0.1 && (
          <g>
            <rect
              x={toX(-lay.medianHalfWidth)}
              y={
                block.profile.medianType === 'jersey_barrier'
                  ? baseY - 8
                  : block.profile.medianType === 'raised' || block.profile.medianType === 'light_rail'
                    ? baseY - 3.5
                    : baseY
              }
              width={Math.max(2, toX(lay.medianHalfWidth) - toX(-lay.medianHalfWidth))}
              height={
                block.profile.medianType === 'jersey_barrier'
                  ? 11
                  : block.profile.medianType === 'raised' || block.profile.medianType === 'light_rail'
                    ? 6.5
                    : 3.5
              }
              fill={
                block.profile.medianType === 'depressed_grass'
                  ? '#84CC16'
                  : block.profile.medianType === 'light_rail'
                    ? '#CBD5E1'
                    : block.profile.medianType === 'twltl' || block.profile.medianType === 'painted'
                      ? '#475569'
                      : '#94A3B8'
              }
              stroke="#334155"
              strokeWidth={0.5}
            />
            {block.profile.medianType === 'light_rail' && (
              <>
                <line x1={toX(-3.5)} y1={baseY - 4.5} x2={toX(-3.5)} y2={baseY - 3} stroke="#0F172A" strokeWidth={1.2} />
                <line x1={toX(3.5)} y1={baseY - 4.5} x2={toX(3.5)} y2={baseY - 3} stroke="#0F172A" strokeWidth={1.2} />
              </>
            )}
          </g>
        )}

        {/* Pavement, curb & sidewalk bands with subtle 2% crown slope */}
        {allBands.map((b, idx) => {
          const xL = toX(Math.min(b.y0, b.y1));
          const xR = toX(Math.max(b.y0, b.y1));
          const w = Math.max(1.2, xR - xL);
          const isRaised = b.kind === 'curb' || b.kind === 'sidewalk' || b.kind === 'trail' || b.kind === 'park_strip';
          const distRatio = Math.min(1, Math.abs((b.y0 + b.y1) / 2) / Math.max(12, Math.abs(lay.asphaltBottom)));
          const yTop = isRaised ? baseY - 2.6 + distRatio * 1.4 : baseY + distRatio * crownDrop;
          const h = isRaised ? 5.6 : 4.2;
          return (
            <g key={idx}>
              <rect
                x={xL}
                y={yTop}
                width={w}
                height={h}
                fill={bandColor(b.kind)}
                stroke="#1E293B"
                strokeWidth={0.35}
              />
              {w >= 13 && (b.kind === 'thru' || b.kind === 'bus' || b.kind === 'bike' || b.kind === 'hov') && (
                <text
                  x={xL + w / 2}
                  y={yTop - 3}
                  textAnchor="middle"
                  fill="#334155"
                  fontSize={6.5}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {b.kind === 'bus' ? 'BUS' : b.kind === 'bike' ? 'BIKE' : b.kind === 'hov' ? 'EXP' : `${b.width}'`}
                </text>
              )}
            </g>
          );
        })}

        {/* 2% Crown callout in Engineer mode */}
        {isEngineer && (
          <text x={toX(lay.asphaltBottom * 0.45)} y={baseY - 12} textAnchor="middle" fill="#64748B" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
            2.0% →
          </text>
        )}

        {/* Sound Walls in elevation */}
        {cf?.soundWallSide && cf.soundWallSide !== 'none' && (
          <>
            {(cf.soundWallSide === 'top' || cf.soundWallSide === 'both') && (
              <rect x={toX(lay.outerTop - 3.5) - 1.5} y={baseY - 18} width={3} height={20} fill="#64748B" stroke="#1E293B" strokeWidth={0.5} />
            )}
            {(cf.soundWallSide === 'bottom' || cf.soundWallSide === 'both') && (
              <rect x={toX(lay.outerBottom + 3.5) - 1.5} y={baseY - 18} width={3} height={20} fill="#64748B" stroke="#1E293B" strokeWidth={0.5} />
            )}
          </>
        )}

        {/* R/W Boundary Vertical Lines */}
        {cf?.showRowLines && (
          <>
            {[lay.outerTop - (cf.rowOffsetFt ?? 10), lay.outerBottom + (cf.rowOffsetFt ?? 10)].map((rx, i) => (
              <g key={i}>
                <line x1={toX(rx)} y1={14} x2={toX(rx)} y2={svgH - 4} stroke="#DB2777" strokeWidth={1.1} strokeDasharray="4 2 1 2" />
                <text x={toX(rx)} y={11} textAnchor="middle" fill="#BE185D" fontSize={7} fontWeight={800} fontFamily="JetBrains Mono, monospace">
                  R/W
                </text>
              </g>
            ))}
          </>
        )}

        {/* Buried APWA Utility Trenches (Circles in Subgrade!) */}
        {utils.map((u) => {
          const meta = APWA_UTILITY_META[u.kind];
          const ux = toX(u.offsetFt);
          const depthPx = Math.min(34, Math.max(12, (u.depthFt ?? meta.defaultDepthFt) * 3.8));
          const uy = baseY + 6 + depthPx;
          return (
            <g key={u.id}>
              <line x1={ux} y1={baseY + 4} x2={ux} y2={uy - 3.5} stroke={meta.color} strokeWidth={0.5} strokeDasharray="1.5 1.5" opacity={0.65} />
              <circle cx={ux} cy={uy} r={3.6} fill="#FFFFFF" stroke={meta.color} strokeWidth={1.4} />
              <text
                x={ux}
                y={uy + 8.5}
                textAnchor="middle"
                fill={meta.color}
                fontSize={6.2}
                fontWeight={800}
                fontFamily="JetBrains Mono, monospace"
              >
                {meta.code}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

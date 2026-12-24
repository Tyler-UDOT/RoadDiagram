import { MUTCD_LINE, UDOT_COLORS } from '../standards/udotMutcd';
import type { CrosswalkStyle, DwsColor, RampType } from '../types/road';

export type MutcdArrowKind =
  | 'thru'
  | 'left'
  | 'right'
  | 'thru_left'
  | 'thru_right'
  | 'merge_left'
  | 'merge_right';

/**
 * Pure vector MUTCD pavement arrow centered at (x, y), pointing toward +X when angle=0.
 * Sized in real-world feet (~7.5 ft long).
 */
export function MutcdArrow({
  x,
  y,
  angle = 0,
  kind,
  color = '#FFFFFF',
  scale = 1,
}: {
  x: number;
  y: number;
  angle?: number;
  kind: MutcdArrowKind;
  color?: string;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} fill={color}>
      {kind === 'thru' && (
        <path d="M -3.8 -0.65 L 0.9 -0.65 L 0.9 -1.9 L 4.0 0 L 0.9 1.9 L 0.9 0.65 L -3.8 0.65 Z" />
      )}
      {kind === 'left' && (
        <path d="M -3.6 0.65 L -0.4 0.65 Q 1.6 0.65 1.6 -1.3 L 1.6 -1.8 L 2.9 -1.8 L 0.95 -4.1 L -1.0 -1.8 L 0.3 -1.8 L 0.3 -1.1 Q 0.3 -0.65 -0.4 -0.65 L -3.6 -0.65 Z" />
      )}
      {kind === 'right' && (
        <path d="M -3.6 -0.65 L -0.4 -0.65 Q 1.6 -0.65 1.6 1.3 L 1.6 1.8 L 2.9 1.8 L 0.95 4.1 L -1.0 1.8 L 0.3 1.8 L 0.3 1.1 Q 0.3 0.65 -0.4 0.65 L -3.6 0.65 Z" />
      )}
      {kind === 'thru_left' && (
        <g>
          <path d="M -4.2 -0.6 L 1.2 -0.6 L 1.2 -1.75 L 4.1 0 L 1.2 1.75 L 1.2 0.6 L -4.2 0.6 Z" />
          <path d="M -2.2 -0.2 Q -0.4 -0.2 -0.4 -1.9 L -0.4 -2.2 L 0.7 -2.2 L -1.0 -4.2 L -2.7 -2.2 L -1.6 -2.2 L -1.6 -1.5 Q -1.6 -0.8 -2.8 -0.6 Z" />
        </g>
      )}
      {kind === 'thru_right' && (
        <g>
          <path d="M -4.2 -0.6 L 1.2 -0.6 L 1.2 -1.75 L 4.1 0 L 1.2 1.75 L 1.2 0.6 L -4.2 0.6 Z" />
          <path d="M -2.2 0.2 Q -0.4 0.2 -0.4 1.9 L -0.4 2.2 L 0.7 2.2 L -1.0 4.2 L -2.7 2.2 L -1.6 2.2 L -1.6 1.5 Q -1.6 0.8 -2.8 0.6 Z" />
        </g>
      )}
      {/* MUTCD Fig. 3B-14 curved lane-reduction arrow (curves toward -Y / left) */}
      {kind === 'merge_left' && (
        <path d="M -4.6 1.8 C -2.2 1.8 -0.8 0.8 0.9 -1.1 L -0.15 -2.0 L 4.0 -3.2 L 2.25 0.6 L 1.35 -0.2 C -0.45 2.0 -2.1 3.1 -4.6 3.1 Z" />
      )}
      {/* Curves toward +Y / right */}
      {kind === 'merge_right' && (
        <path d="M -4.6 -1.8 C -2.2 -1.8 -0.8 -0.8 0.9 1.1 L -0.15 2.0 L 4.0 3.2 L 2.25 -0.6 L 1.35 0.2 C -0.45 -2.0 -2.1 -3.1 -4.6 -3.1 Z" />
      )}
    </g>
  );
}

/**
 * Crisp MUTCD bicycle pavement stencil + directional arrow, pointing +X when angle=0.
 */
export function MutcdBikeSymbol({
  x,
  y,
  angle = 0,
  color = '#FFFFFF',
  scale = 1,
  withArrow = true,
}: {
  x: number;
  y: number;
  angle?: number;
  color?: string;
  scale?: number;
  withArrow?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
      {/* Wheels */}
      <circle cx={-1.65} cy={0} r={0.95} fill="none" stroke={color} strokeWidth={0.28} />
      <circle cx={1.65} cy={0} r={0.95} fill="none" stroke={color} strokeWidth={0.28} />
      {/* Frame */}
      <path
        d="M -1.65 0 L -0.25 -1.15 L 1.1 -1.0 L 1.65 0 M -0.25 -1.15 L 0.25 0 L -1.65 0 M 0.25 0 L 1.1 -1.0 M 0.9 -1.55 L 1.35 -1.55 M -0.6 -1.45 L 0.1 -1.45"
        fill="none"
        stroke={color}
        strokeWidth={0.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {withArrow && (
        <path
          d="M 3.2 -0.3 L 4.6 -0.3 L 4.6 -0.95 L 6.0 0 L 4.6 0.95 L 4.6 0.3 L 3.2 0.3 Z"
          fill={color}
        />
      )}
    </g>
  );
}

/**
 * Elongated MUTCD HOV / Express Lane diamond symbol (◊).
 */
export function MutcdDiamond({
  x,
  y,
  angle = 0,
  color = '#FFFFFF',
  length = 8.5,
  width = 3.2,
}: {
  x: number;
  y: number;
  angle?: number;
  color?: string;
  length?: number;
  width?: number;
}) {
  const hl = length / 2;
  const hw = width / 2;
  const iw = Math.max(0.4, hw - 0.65);
  const il = Math.max(1.2, hl - 1.55);
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d={`M ${-hl} 0 L 0 ${-hw} L ${hl} 0 L 0 ${hw} Z M ${-il} 0 L 0 ${-iw} L ${il} 0 L 0 ${iw} Z`}
        fill={color}
        fillRule="evenodd"
      />
    </g>
  );
}

/**
 * Clean elongated MUTCD pavement word legend ('ONLY', 'BUS ONLY', 'EXIT ONLY', 'EXPRESS', 'HOV 2+', 'XING').
 */
export function MutcdLegend({
  x,
  y,
  angle = 0,
  text,
  color = '#FFFFFF',
  fontSize = 3.4,
  scaleX = 0.72,
}: {
  x: number;
  y: number;
  angle?: number;
  text: string;
  color?: string;
  fontSize?: number;
  scaleX?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scaleX} 1)`}>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontFamily="Inter, Arial, sans-serif"
        fontWeight={800}
        fontSize={fontSize}
        letterSpacing="0.06em"
      >
        {text}
      </text>
    </g>
  );
}

/**
 * PROWAG / UDOT 24-inch Detectable Warning Surface pad with rendered truncated domes.
 */
export function DwsPad({
  x,
  y,
  width,
  depth = MUTCD_LINE.dwsDepthFt,
  angle = 0,
  color = 'yellow',
}: {
  x: number;
  y: number;
  width: number;
  depth?: number;
  angle?: number;
  color?: DwsColor;
}) {
  const fill = color === 'yellow' ? UDOT_COLORS.dwsYellow : UDOT_COLORS.dwsCharcoal;
  const domeFill = color === 'yellow' ? UDOT_COLORS.dwsYellowDark : '#676D77';
  const stroke = color === 'yellow' ? '#8C6C00' : '#1F2329';
  const cols = Math.max(3, Math.floor(width / 0.65));
  const rows = Math.max(2, Math.floor(depth / 0.65));
  const dots: { cx: number; cy: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      dots.push({
        cx: -width / 2 + ((c + 0.5) / cols) * width,
        cy: -depth / 2 + ((r + 0.5) / rows) * depth,
      });
    }
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect
        x={-width / 2}
        y={-depth / 2}
        width={width}
        height={depth}
        fill={fill}
        stroke={stroke}
        strokeWidth={0.14}
        rx={0.12}
      />
      {dots.map((d, i) => (
        <circle key={i} cx={d.cx} cy={d.cy} r={0.15} fill={domeFill} />
      ))}
    </g>
  );
}

/**
 * UDOT Pedestrian Access Ramp with concrete slope wings, landing lines, and 24" truncated-dome DWS pad.
 * Local orientation: centered on the back-of-curb opening (x=0, y=0), road lies toward +Y.
 */
export function CurbRamp({
  x,
  y,
  angle = 0,
  rampType = 'perpendicular_dual',
  dwsColor = 'yellow',
  width = 5.0,
  depth = 5.2,
}: {
  x: number;
  y: number;
  angle?: number;
  rampType?: RampType;
  dwsColor?: DwsColor;
  width?: number;
  depth?: number;
}) {
  const flare = rampType === 'blended' ? 0.6 : 2.2;
  const hw = width / 2;
  const concrete = '#E3E5E3';
  const wing = '#CFD2CE';
  const edge = '#686D73';

  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {/* Ramp apron & flared side wings */}
      {rampType !== 'parallel' && (
        <>
          <polygon
            points={`${-hw},0 ${-hw - flare},0 ${-hw},${-depth}`}
            fill={wing}
            stroke={edge}
            strokeWidth={0.14}
          />
          <polygon
            points={`${hw},0 ${hw + flare},0 ${hw},${-depth}`}
            fill={wing}
            stroke={edge}
            strokeWidth={0.14}
          />
        </>
      )}
      <rect
        x={-hw}
        y={-depth}
        width={width}
        height={depth}
        fill={concrete}
        stroke={edge}
        strokeWidth={0.14}
      />
      {/* Top landing joint */}
      <line
        x1={-hw}
        y1={-depth}
        x2={hw}
        y2={-depth}
        stroke={edge}
        strokeWidth={0.16}
      />
      {/* Subtle slope shading line */}
      {rampType === 'parallel' ? (
        <path
          d={`M ${-hw - 2.6} ${-depth * 0.5} L ${-hw} ${-depth * 0.5} M ${hw} ${-depth * 0.5} L ${hw + 2.6} ${-depth * 0.5}`}
          stroke={edge}
          strokeWidth={0.14}
        />
      ) : (
        <line
          x1={-hw}
          y1={-MUTCD_LINE.dwsDepthFt - 0.15}
          x2={hw}
          y2={-MUTCD_LINE.dwsDepthFt - 0.15}
          stroke={edge}
          strokeWidth={0.1}
          strokeDasharray="0.45 0.35"
        />
      )}
      {/* 24" full-width DWS pad flush with curb line */}
      <DwsPad
        x={0}
        y={-MUTCD_LINE.dwsDepthFt / 2 - 0.08}
        width={width - 0.2}
        depth={MUTCD_LINE.dwsDepthFt}
        color={dwsColor}
      />
    </g>
  );
}

/**
 * Clips a 45° diagonal parallelogram strip (shifted by offset `c` along X from y = -hh..+hh)
 * against the crosswalk interior rectangle `[-hs, hs] × [-hh, hh]` without needing SVG clipPath IDs.
 */
function clipDiagonalStripe(
  c0: number,
  c1: number,
  hs: number,
  hh: number,
): string | null {
  // Strip is bounded by lines: x - y = c0 and x - y = c1 (45° slope)
  // Compute polygon by intersecting with x in [-hs, hs] and y in [-hh, hh]
  let poly: Array<[number, number]> = [
    [c0 - hh, -hh],
    [c1 - hh, -hh],
    [c1 + hh, hh],
    [c0 + hh, hh],
  ];
  const clipHalfPlane = (
    pts: Array<[number, number]>,
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number],
  ): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const currIn = inside(curr);
      const prevIn = inside(prev);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };
  poly = clipHalfPlane(
    poly,
    ([px]) => px >= -hs,
    ([x1, y1], [x2, y2]) => {
      const t = (-hs - x1) / (x2 - x1 || 1e-6);
      return [-hs, y1 + t * (y2 - y1)];
    },
  );
  poly = clipHalfPlane(
    poly,
    ([px]) => px <= hs,
    ([x1, y1], [x2, y2]) => {
      const t = (hs - x1) / (x2 - x1 || 1e-6);
      return [hs, y1 + t * (y2 - y1)];
    },
  );
  if (poly.length < 3) return null;
  return poly.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' ');
}

/**
 * FHWA MUTCD 11th Ed. / UDOT DM 9.3 / NACTO Crosswalk Renderer (9 Crossing Types):
 *  - continental: High-visibility 24" longitudinal bars (no transverse lines — true MUTCD Fig. 3C-1)
 *  - ladder: UDOT DM 9.3 Special Emphasis (24" longitudinal bars framed by 12" transverse borders)
 *  - parallel: Standard two 12" parallel transverse lines
 *  - zebra: 45° diagonal zebra bars framed by 12" transverse borders
 *  - bar_pairs: MUTCD 11th Ed. paired high-visibility longitudinal bars
 *  - utah_school: Utah MUTCD Part 7 fluorescent yellow-green school crossing
 *  - raised_table: Raised crosswalk / speed table with approach ramp chevrons + continental bars
 *  - brick_aesthetic: Stamped brick / paver crosswalk framed by 12" solid white borders (MUTCD Sec. 3C.03)
 *  - bike_crossbike: Pedestrian continental crosswalk + green dashed bicycle crossbike lane (NACTO)
 * Drawn centered at (x, y), bars span curb-to-curb along X (`spanLength`), crosswalk width along Y (`width`).
 */
export function Crosswalk({
  x,
  y,
  spanLength,
  width = MUTCD_LINE.crosswalkWidthFt,
  angle = 0,
  style = 'continental',
  color = '#FFFFFF',
}: {
  x: number;
  y: number;
  spanLength: number;
  width?: number;
  angle?: number;
  style?: CrosswalkStyle;
  color?: string;
}) {
  const hw = width / 2;
  const hs = spanLength / 2;
  const barW = MUTCD_LINE.crosswalkBar24in;
  const gap = MUTCD_LINE.crosswalkGap24in;
  const step = barW + gap;
  const count = Math.max(2, Math.floor((spanLength - 1.5) / step));
  const totalUsed = (count - 1) * step + barW;
  const start = -totalUsed / 2;
  const borderW = MUTCD_LINE.crosswalkBorder12in; // 12" transverse lines per UDOT DM 9.3 / MUTCD 3C.03
  const innerH = Math.max(1, width - borderW);
  const innerHalf = innerH / 2;

  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {/* 1. Standard Parallel Transverse Lines */}
      {style === 'parallel' && (
        <>
          <line x1={-hs} y1={-hw} x2={hs} y2={-hw} stroke={color} strokeWidth={borderW} />
          <line x1={-hs} y1={hw} x2={hs} y2={hw} stroke={color} strokeWidth={borderW} />
        </>
      )}

      {/* 2. True MUTCD Continental (24" longitudinal bars, NO transverse border lines) */}
      {style === 'continental' &&
        Array.from({ length: count }).map((_, i) => (
          <rect
            key={i}
            x={start + i * step}
            y={-hw}
            width={barW}
            height={width}
            fill={color}
          />
        ))}

      {/* 3. Ladder / UDOT DM 9.3 Special Emphasis (12" transverse borders + 24" longitudinal bars) */}
      {style === 'ladder' && (
        <>
          <line x1={-hs} y1={-hw} x2={hs} y2={-hw} stroke={color} strokeWidth={borderW} />
          <line x1={-hs} y1={hw} x2={hs} y2={hw} stroke={color} strokeWidth={borderW} />
          {Array.from({ length: count }).map((_, i) => (
            <rect
              key={i}
              x={start + i * step}
              y={-innerHalf}
              width={barW}
              height={innerH}
              fill={color}
            />
          ))}
        </>
      )}

      {/* 4. Diagonal Zebra (45° angled stripes framed by 12" transverse lines) */}
      {style === 'zebra' && (() => {
        const stripeW = 1.85;
        const stripeStep = 3.9;
        const polys: React.ReactNode[] = [];
        const range = hs + innerHalf + stripeStep;
        for (let c = -range; c <= range; c += stripeStep) {
          const pts = clipDiagonalStripe(c, c + stripeW, hs - 0.3, innerHalf);
          if (pts) {
            polys.push(<polygon key={`zb-${c.toFixed(1)}`} points={pts} fill={color} />);
          }
        }
        return (
          <>
            <line x1={-hs} y1={-hw} x2={hs} y2={-hw} stroke={color} strokeWidth={borderW} />
            <line x1={-hs} y1={hw} x2={hs} y2={hw} stroke={color} strokeWidth={borderW} />
            {polys}
          </>
        );
      })()}

      {/* 5. Bar Pairs (MUTCD 11th Ed. Fig. 3C-1 — twin 14" bars per pair, wheel-path avoidant) */}
      {style === 'bar_pairs' && (() => {
        const subW = 1.1;
        const innerGap = 0.65;
        const pairW = subW * 2 + innerGap;
        const pairGap = 3.1;
        const pairStep = pairW + pairGap;
        const pairCount = Math.max(2, Math.floor((spanLength - 1.2) / pairStep));
        const used = (pairCount - 1) * pairStep + pairW;
        const x0 = -used / 2;
        return Array.from({ length: pairCount }).map((_, i) => {
          const px = x0 + i * pairStep;
          return (
            <g key={`bp-${i}`} fill={color}>
              <rect x={px} y={-hw} width={subW} height={width} />
              <rect x={px + subW + innerGap} y={-hw} width={subW} height={width} />
            </g>
          );
        });
      })()}

      {/* 6. Utah School Crossing (Utah MUTCD Part 7: high-vis white bars + fluorescent YG emphasis borders) */}
      {style === 'utah_school' && (
        <>
          <line x1={-hs} y1={-hw} x2={hs} y2={-hw} stroke={color} strokeWidth={borderW} />
          <line x1={-hs} y1={hw} x2={hs} y2={hw} stroke={color} strokeWidth={borderW} />
          {Array.from({ length: count }).map((_, i) => (
            <rect
              key={i}
              x={start + i * step}
              y={-innerHalf}
              width={barW}
              height={innerH}
              fill={color}
            />
          ))}
          <line x1={-hs} y1={-hw - 0.65} x2={hs} y2={-hw - 0.65} stroke="#C7E600" strokeWidth={0.48} />
          <line x1={-hs} y1={hw + 0.65} x2={hs} y2={hw + 0.65} stroke="#C7E600" strokeWidth={0.48} />
        </>
      )}

      {/* 7. Raised Crosswalk / Speed Table (MUTCD Fig. 3B-30: concrete table deck + ramp chevrons + continental bars) */}
      {style === 'raised_table' && (() => {
        const rampDepth = 2.3;
        const chevStep = 4.6;
        const chevCount = Math.max(2, Math.floor((spanLength - 2.4) / chevStep));
        const chevUsed = (chevCount - 1) * chevStep;
        const chevStart = -chevUsed / 2;
        return (
          <>
            {/* Sloped approach ramps on both sides */}
            <rect
              x={-hs}
              y={-hw - rampDepth}
              width={spanLength}
              height={rampDepth}
              fill="#94A3B8"
              opacity={0.62}
            />
            <rect
              x={-hs}
              y={hw}
              width={spanLength}
              height={rampDepth}
              fill="#94A3B8"
              opacity={0.62}
            />
            {/* Raised flat concrete deck */}
            <rect
              x={-hs}
              y={-hw}
              width={spanLength}
              height={width}
              fill="#CBD5E1"
              opacity={0.46}
              stroke="#64748B"
              strokeWidth={0.22}
            />
            {/* Speed-table ramp triangles pointing up onto the raised deck */}
            {Array.from({ length: chevCount }).map((_, i) => {
              const cx = chevStart + i * chevStep;
              return (
                <g key={`rc-${i}`} fill={color} opacity={0.94}>
                  <polygon
                    points={`${cx - 1.1},${-hw - rampDepth + 0.25} ${cx + 1.1},${-hw - rampDepth + 0.25} ${cx},${-hw - 0.2}`}
                  />
                  <polygon
                    points={`${cx - 1.1},${hw + rampDepth - 0.25} ${cx + 1.1},${hw + rampDepth - 0.25} ${cx},${hw + 0.2}`}
                  />
                </g>
              );
            })}
            {/* High-visibility continental bars across raised top */}
            {Array.from({ length: count }).map((_, i) => (
              <rect
                key={`rtb-${i}`}
                x={start + i * step}
                y={-hw + 0.45}
                width={barW}
                height={Math.max(1, width - 0.9)}
                fill={color}
              />
            ))}
          </>
        );
      })()}

      {/* 8. Stamped Brick / Aesthetic Paver Crosswalk (MUTCD Sec. 3C.03: brick infill framed by 12" white borders) */}
      {style === 'brick_aesthetic' && (() => {
        const courseCount = Math.max(3, Math.round(innerH / 1.8));
        const courseH = innerH / courseCount;
        const brickLines: React.ReactNode[] = [];
        for (let r = 1; r < courseCount; r++) {
          const ry = -innerHalf + r * courseH;
          brickLines.push(
            <line
              key={`br-h-${r}`}
              x1={-hs}
              y1={ry}
              x2={hs}
              y2={ry}
              stroke="#7C2D12"
              strokeWidth={0.14}
              opacity={0.45}
            />,
          );
        }
        for (let r = 0; r < courseCount; r++) {
          const ry0 = -innerHalf + r * courseH;
          const ry1 = ry0 + courseH;
          const shift = (r % 2) * 1.4;
          for (let bx = -hs + shift + 1.4; bx < hs - 0.5; bx += 2.8) {
            brickLines.push(
              <line
                key={`br-v-${r}-${bx.toFixed(1)}`}
                x1={bx}
                y1={ry0}
                x2={bx}
                y2={ry1}
                stroke="#7C2D12"
                strokeWidth={0.12}
                opacity={0.38}
              />,
            );
          }
        }
        return (
          <>
            <rect
              x={-hs}
              y={-innerHalf}
              width={spanLength}
              height={innerH}
              fill="#B4533C"
              opacity={0.82}
            />
            {brickLines}
            <line x1={-hs} y1={-hw} x2={hs} y2={-hw} stroke={color} strokeWidth={borderW} />
            <line x1={-hs} y1={hw} x2={hs} y2={hw} stroke={color} strokeWidth={borderW} />
          </>
        );
      })()}

      {/* 9. Pedestrian Continental + Green Dashed Bike Crossbike (MUTCD 11th Ed. Sec. 3H.06 / NACTO) */}
      {style === 'bike_crossbike' && (() => {
        const bikeH = Math.min(4.0, Math.max(2.6, width * 0.38));
        const pedH = Math.max(3.0, width - bikeH - 0.5);
        const pedY0 = -hw;
        const bikeY0 = hw - bikeH;
        const dashW = 2.0;
        const dashGap = 1.8;
        const dashStep = dashW + dashGap;
        const dashCount = Math.max(2, Math.floor((spanLength - 1.0) / dashStep));
        const dashUsed = (dashCount - 1) * dashStep + dashW;
        const dashStart = -dashUsed / 2;
        return (
          <>
            {/* Pedestrian continental bars */}
            {Array.from({ length: count }).map((_, i) => (
              <rect
                key={`cb-p-${i}`}
                x={start + i * step}
                y={pedY0}
                width={barW}
                height={pedH}
                fill={color}
              />
            ))}
            {/* Green bike conflict blocks ("elephant's feet") */}
            {Array.from({ length: dashCount }).map((_, i) => (
              <rect
                key={`cb-g-${i}`}
                x={dashStart + i * dashStep}
                y={bikeY0}
                width={dashW}
                height={bikeH}
                fill={UDOT_COLORS.bikeGreen}
                opacity={0.88}
              />
            ))}
            {/* Crisp white dashed borders flanking the green crossbike */}
            <line
              x1={-hs}
              y1={bikeY0}
              x2={hs}
              y2={bikeY0}
              stroke={color}
              strokeWidth={0.42}
              strokeDasharray="2 1.8"
            />
            <line
              x1={-hs}
              y1={hw}
              x2={hs}
              y2={hw}
              stroke={color}
              strokeWidth={0.42}
              strokeDasharray="2 1.8"
            />
          </>
        );
      })()}
    </g>
  );
}

/**
 * MUTCD White Triangular Yield Line ("Shark's Teeth") across spanLength along X, pointing toward +Y or -Y.
 */
export function YieldSharkTeeth({
  x,
  y,
  spanLength,
  angle = 0,
  color = '#FFFFFF',
}: {
  x: number;
  y: number;
  spanLength: number;
  angle?: number;
  color?: string;
}) {
  const baseW = 1.6;
  const h = 2.4;
  const gap = 0.8;
  const step = baseW + gap;
  const count = Math.max(2, Math.floor(spanLength / step));
  const used = (count - 1) * step + baseW;
  const start = -used / 2;

  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} fill={color}>
      {Array.from({ length: count }).map((_, i) => {
        const bx = start + i * step;
        return <polygon key={i} points={`${bx},${h / 2} ${bx + baseW},${h / 2} ${bx + baseW / 2},${-h / 2}`} />;
      })}
    </g>
  );
}

/**
 * UTA TRAX Light Rail trackway segment centered at y = 0 along [x0, x1].
 * Standard gauge 4'-8.5" (4.708 ft), with optional dynamic envelope hatching & station platform.
 */
export function LightRailTrack({
  x0,
  x1,
  yCenter = 0,
  dynamicEnvelope = true,
  platform = false,
  embedInAsphalt = false,
}: {
  x0: number;
  x1: number;
  yCenter?: number;
  dynamicEnvelope?: boolean;
  platform?: boolean;
  embedInAsphalt?: boolean;
}) {
  const len = x1 - x0;
  if (len <= 0) return null;
  const hg = MUTCD_LINE.railGaugeFt / 2;
  const env = MUTCD_LINE.dynamicEnvelopeHalfFt;
  const tieSpacing = 2.5;
  const tieCount = Math.floor(len / tieSpacing);

  return (
    <g transform={`translate(0 ${yCenter})`}>
      {!embedInAsphalt && (
        <rect x={x0} y={-env - 0.8} width={len} height={(env + 0.8) * 2} fill={UDOT_COLORS.railBallast} />
      )}
      {dynamicEnvelope && (
        <>
          <line
            x1={x0}
            y1={-env}
            x2={x1}
            y2={-env}
            stroke={UDOT_COLORS.railEnvelope}
            strokeWidth={0.35}
            strokeDasharray="2 1.5"
          />
          <line
            x1={x0}
            y1={env}
            x2={x1}
            y2={env}
            stroke={UDOT_COLORS.railEnvelope}
            strokeWidth={0.35}
            strokeDasharray="2 1.5"
          />
          {/* Subtle diagonal envelope ticks */}
          {Array.from({ length: Math.max(0, Math.floor(len / 5)) }).map((_, i) => {
            const tx = x0 + i * 5 + 1;
            return (
              <g key={i} stroke="rgba(242,169,0,0.45)" strokeWidth={0.22}>
                <line x1={tx} y1={-env} x2={tx + 1.4} y2={-env + 1.4} />
                <line x1={tx} y1={env} x2={tx + 1.4} y2={env - 1.4} />
              </g>
            );
          })}
        </>
      )}
      {/* Ties */}
      {!embedInAsphalt &&
        Array.from({ length: tieCount }).map((_, i) => {
          const tx = x0 + (i + 0.5) * tieSpacing;
          return (
            <rect
              key={i}
              x={tx - 0.4}
              y={-hg - 1.4}
              width={0.8}
              height={MUTCD_LINE.railGaugeFt + 2.8}
              fill="#7A7368"
            />
          );
        })}
      {/* Dual standard-gauge steel rails */}
      <line x1={x0} y1={-hg} x2={x1} y2={-hg} stroke={UDOT_COLORS.railSteel} strokeWidth={0.42} />
      <line x1={x0} y1={hg} x2={x1} y2={hg} stroke={UDOT_COLORS.railSteel} strokeWidth={0.42} />
      <line x1={x0} y1={-hg} x2={x1} y2={-hg} stroke="#8E96A0" strokeWidth={0.14} />
      <line x1={x0} y1={hg} x2={x1} y2={hg} stroke="#8E96A0" strokeWidth={0.14} />

      {/* Optional UTA TRAX Station Platform Strip */}
      {platform && len > 24 && (
        <g>
          <rect
            x={x0 + len * 0.18}
            y={-env - 4.5}
            width={len * 0.64}
            height={3.6}
            fill="#D8DAD8"
            stroke="#73787E"
            strokeWidth={0.22}
          />
          <rect
            x={x0 + len * 0.18}
            y={-env - 1.7}
            width={len * 0.64}
            height={0.85}
            fill={UDOT_COLORS.dwsYellow}
          />
          <text
            x={x0 + len * 0.5}
            y={-env - 2.9}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#2B3340"
            fontFamily="Inter, Arial, sans-serif"
            fontSize={1.7}
            fontWeight={700}
            letterSpacing="0.08em"
          >
            TRAX STATION
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * Schematic compression break indicator (//) for tabletop scale mode.
 */
export function BreakIndicator({
  x,
  yTop,
  yBottom,
}: {
  x: number;
  yTop: number;
  yBottom: number;
}) {
  const pad = 2.0;
  return (
    <g stroke="#1A2230" strokeWidth={0.45} opacity={0.55}>
      <line x1={x - 1.2} y1={yTop - pad} x2={x + 1.2} y2={yBottom + pad} stroke="#FFFFFF" strokeWidth={1.6} />
      <line x1={x - 2.0} y1={yTop - pad} x2={x + 0.4} y2={yBottom + pad} />
      <line x1={x - 0.4} y1={yTop - pad} x2={x + 2.0} y2={yBottom + pad} />
    </g>
  );
}

/**
 * MUTCD Type 3 Bridge-End Hazard Object Marker (OM-3L / OM-3R, Sec. 2C.63)
 */
export function BridgeObjectMarker({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-1.1} y={-1.35} width={2.2} height={2.7} rx={0.25} fill="#F5C400" stroke="#1A2230" strokeWidth={0.22} />
      <line x1={-0.85} y1={-0.85} x2={0.85} y2={0.15} stroke="#1A2230" strokeWidth={0.42} />
      <line x1={-0.85} y1={0.15} x2={0.85} y2={1.1} stroke="#1A2230" strokeWidth={0.42} />
    </g>
  );
}

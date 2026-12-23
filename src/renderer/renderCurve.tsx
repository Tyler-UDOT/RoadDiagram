import { computeCrossSectionLayout } from '../engine/crossSection';
import { getCurveExitLocal } from '../engine/ports';
import { MUTCD_LINE } from '../standards/udotMutcd';
import type { RoadBlock } from '../types/road';
import type { LayerBuckets } from './layerTypes';
import { MutcdBikeSymbol, MutcdDiamond } from './symbols';
import type { RenderPalette } from './theme';

function arcStripPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  a0: number,
  a1: number,
): string {
  const x0o = cx + rOuter * Math.cos(a0);
  const y0o = cy + rOuter * Math.sin(a0);
  const x1o = cx + rOuter * Math.cos(a1);
  const y1o = cy + rOuter * Math.sin(a1);
  const x1i = cx + rInner * Math.cos(a1);
  const y1i = cy + rInner * Math.sin(a1);
  const x0i = cx + rInner * Math.cos(a0);
  const y0i = cy + rInner * Math.sin(a0);
  const sweep = a1 > a0 ? 1 : 0;
  const revSweep = 1 - sweep;
  return `M ${x0o} ${y0o} A ${rOuter} ${rOuter} 0 0 ${sweep} ${x1o} ${y1o} L ${x1i} ${y1i} A ${rInner} ${rInner} 0 0 ${revSweep} ${x0i} ${y0i} Z`;
}

function arcLinePath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const sweep = a1 > a0 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 0 ${sweep} ${x1} ${y1}`;
}

export function renderCurveBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const c = getCurveExitLocal(block);
  const layout = computeCrossSectionLayout(block.profile);
  const cx = 0;
  const cy = c.dir * c.radius;
  const halfSweep = c.sweepRad / 2;
  const a0 = c.dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
  const a1 = c.dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;
  const rAtY = (y: number) => c.radius - c.dir * y;
  const k = `crv-${block.id}`;

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  // Asphalt ribbon + distinct curved paved shoulders
  buckets.asphalt.push(
    wrap(
      `${k}-asph`,
      <g>
        <path
          d={arcStripPath(
            cx,
            cy,
            Math.min(rAtY(layout.asphaltTop), rAtY(layout.asphaltBottom)),
            Math.max(rAtY(layout.asphaltTop), rAtY(layout.asphaltBottom)),
            a0,
            a1,
          )}
          fill={palette.asphalt}
        />
        {layout.top.shoulderBand && (
          <path
            d={arcStripPath(
              cx,
              cy,
              Math.min(rAtY(layout.top.shoulderBand.y0), rAtY(layout.top.shoulderBand.y1)),
              Math.max(rAtY(layout.top.shoulderBand.y0), rAtY(layout.top.shoulderBand.y1)),
              a0,
              a1,
            )}
            fill={palette.shoulder}
          />
        )}
        {layout.bottom.shoulderBand && (
          <path
            d={arcStripPath(
              cx,
              cy,
              Math.min(rAtY(layout.bottom.shoulderBand.y0), rAtY(layout.bottom.shoulderBand.y1)),
              Math.max(rAtY(layout.bottom.shoulderBand.y0), rAtY(layout.bottom.shoulderBand.y1)),
              a0,
              a1,
            )}
            fill={palette.shoulder}
          />
        )}
      </g>,
    ),
  );

  // Curbs & sidewalks
  for (const side of [layout.top, layout.bottom]) {
    if (side.curbBand) {
      const rA = rAtY(side.curbBand.y0);
      const rB = rAtY(side.curbBand.y1);
      buckets.curbs.push(
        wrap(
          `${k}-cb-${side.sign}`,
          <path
            d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
            fill={palette.curb}
            stroke={palette.curbLine}
            strokeWidth={0.18}
          />,
        ),
      );
    }
    if (side.parkStripBand) {
      const rA = rAtY(side.parkStripBand.y0);
      const rB = rAtY(side.parkStripBand.y1);
      buckets.landscape.push(
        wrap(
          `${k}-pk-${side.sign}`,
          <path
            d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
            fill={palette.parkStrip}
            stroke={palette.curbLine}
            strokeWidth={0.12}
          />,
        ),
      );
    }
    if (side.sidewalkBand) {
      const rA = rAtY(side.sidewalkBand.y0);
      const rB = rAtY(side.sidewalkBand.y1);
      buckets.curbs.push(
        wrap(
          `${k}-sw-${side.sign}`,
          <path
            d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
            fill={palette.sidewalk}
            stroke={palette.curbLine}
            strokeWidth={0.16}
          />,
        ),
      );
    }
    if (side.bikeBand) {
      const rA = rAtY(side.bikeBand.y0);
      const rB = rAtY(side.bikeBand.y1);
      const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
      if (spec.bikeGreenPaint) {
        buckets.colored.push(
          wrap(
            `${k}-bk-${side.sign}`,
            <path
              d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
              fill={palette.bikeGreen}
              opacity={0.8}
            />,
          ),
        );
      }
      const rMid = (rA + rB) / 2;
      const aMid = (a0 + a1) / 2;
      buckets.markings.push(
        wrap(
          `${k}-bksym-${side.sign}`,
          <MutcdBikeSymbol
            x={cx + rMid * Math.cos(aMid)}
            y={cy + rMid * Math.sin(aMid)}
            angle={((aMid + (c.dir === 1 ? Math.PI / 2 : -Math.PI / 2)) * 180) / Math.PI + (side.sign === -1 ? 180 : 0)}
            scale={0.72}
          />,
        ),
      );
    }
    if (side.busBand) {
      const rA = rAtY(side.busBand.y0);
      const rB = rAtY(side.busBand.y1);
      const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
      if (spec.busRedPaint) {
        buckets.colored.push(
          wrap(
            `${k}-bus-${side.sign}`,
            <path
              d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
              fill={palette.busRed}
              opacity={0.8}
            />,
          ),
        );
      }
    }
    if (side.hovBand) {
      const rSep = rAtY(side.hovBand.y1);
      const rMid = rAtY((side.hovBand.y0 + side.hovBand.y1) / 2);
      const aMid = (a0 + a1) / 2;
      buckets.markings.push(
        wrap(
          `${k}-hov-${side.sign}`,
          <g>
            <path
              d={arcLinePath(cx, cy, rSep - 0.38, a0, a1)}
              fill="none"
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.wide8in * 0.75}
            />
            <path
              d={arcLinePath(cx, cy, rSep + 0.38, a0, a1)}
              fill="none"
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.wide8in * 0.75}
            />
            <MutcdDiamond
              x={cx + rMid * Math.cos(aMid)}
              y={cy + rMid * Math.sin(aMid)}
              angle={((aMid + (c.dir === 1 ? Math.PI / 2 : -Math.PI / 2)) * 180) / Math.PI}
              length={7.5}
              width={2.8}
            />
          </g>,
        ),
      );
    }
  }

  // Centerline & lane lines
  const lines: React.ReactNode[] = [];
  if (layout.medianHalfWidth > 0.5) {
    const rA = rAtY(-layout.medianHalfWidth);
    const rB = rAtY(layout.medianHalfWidth);
    if (block.profile.medianType === 'jersey_barrier' || block.profile.medianType === 'raised') {
      buckets.curbs.push(
        wrap(
          `${k}-med`,
          <path
            d={arcStripPath(cx, cy, Math.min(rA, rB), Math.max(rA, rB), a0, a1)}
            fill={palette.medianRaised}
            stroke={palette.curbLine}
            strokeWidth={0.2}
          />,
        ),
      );
    }
    lines.push(
      <path key="m1" d={arcLinePath(cx, cy, rA, a0, a1)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
      <path key="m2" d={arcLinePath(cx, cy, rB, a0, a1)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
    );
  } else {
    lines.push(
      <path key="cl1" d={arcLinePath(cx, cy, c.radius - 0.35, a0, a1)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
      <path key="cl2" d={arcLinePath(cx, cy, c.radius + 0.35, a0, a1)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    );
  }

  for (const side of [layout.top, layout.bottom]) {
    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      const r = rAtY(side.travelLaneBands[i].y1);
      lines.push(
        <path
          key={`ll-${side.sign}-${i}`}
          d={arcLinePath(cx, cy, r, a0, a1)}
          fill="none"
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="10 30"
        />,
      );
    }
    if (side.bikeBand) {
      lines.push(
        <path
          key={`bked-${side.sign}`}
          d={arcLinePath(cx, cy, rAtY(side.bikeBand.y0), a0, a1)}
          fill="none"
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.edge6in}
        />,
      );
    }
    if (side.shoulderBand || !side.curbBand) {
      const edgeOff = side.shoulderBand ? side.shoulderBand.y0 : side.asphaltEdge - side.sign * 0.45;
      lines.push(
        <path
          key={`ed-${side.sign}`}
          d={arcLinePath(cx, cy, rAtY(edgeOff), a0, a1)}
          fill="none"
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.edge6in}
        />,
      );
    }
  }

  buckets.markings.push(wrap(`${k}-lines`, <g>{lines}</g>));
}

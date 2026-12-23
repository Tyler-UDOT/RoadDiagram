import type { ReactNode } from 'react';
import { computeCrossSectionLayout } from '../engine/crossSection';
import type { SideLayout } from '../engine/crossSection';
import { getRealBlockLengthFt } from '../engine/scaleEngine';
import { MUTCD_LINE, UDOT_COLORS } from '../standards/udotMutcd';
import type { RoadBlock, SideSpec } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { RoadsideBarrierStrip } from './renderSafetyAndAssets';
import {
  BreakIndicator,
  Crosswalk,
  CurbRamp,
  DwsPad,
  LightRailTrack,
  MutcdArrow,
  MutcdBikeSymbol,
  MutcdDiamond,
  MutcdLegend,
} from './symbols';
import type { RenderPalette } from './theme';

function wrapTransform(block: RoadBlock, key: string, node: ReactNode): ReactNode {
  return (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );
}

/**
 * Draws the median / centerline treatment along [x0, x1] at y=0.
 */
function renderMedian(
  block: RoadBlock,
  x0: number,
  x1: number,
  palette: RenderPalette,
  buckets: LayerBuckets,
  k: string,
) {
  const len = x1 - x0;
  const layout = computeCrossSectionLayout(block.profile);
  const hw = layout.medianHalfWidth;
  const mt = block.profile.medianType;
  const lw = MUTCD_LINE.normal4in;
  const dg = MUTCD_LINE.doubleGap4in / 2 + lw / 2;

  if (mt === 'double_yellow') {
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-dy`,
        <g stroke={palette.yellow} strokeWidth={lw}>
          <line x1={x0} y1={-dg} x2={x1} y2={-dg} />
          <line x1={x0} y1={dg} x2={x1} y2={dg} />
        </g>,
      ),
    );
  } else if (mt === 'passing_both') {
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-pb`,
        <line
          x1={x0}
          y1={0}
          x2={x1}
          y2={0}
          stroke={palette.yellow}
          strokeWidth={lw}
          strokeDasharray={`${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`}
        />,
      ),
    );
  } else if (mt === 'passing_eb' || mt === 'passing_wb') {
    const solidTop = mt === 'passing_eb';
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-p1`,
        <g stroke={palette.yellow} strokeWidth={lw}>
          <line
            x1={x0}
            y1={-dg}
            x2={x1}
            y2={-dg}
            strokeDasharray={solidTop ? undefined : `${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`}
          />
          <line
            x1={x0}
            y1={dg}
            x2={x1}
            y2={dg}
            strokeDasharray={solidTop ? `${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}` : undefined}
          />
        </g>,
      ),
    );
  } else if (mt === 'twltl' && hw > 1) {
    // Two-Way Left-Turn Lane (MUTCD Fig. 3B-7)
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-twltl`,
        <g>
          <g stroke={palette.yellow} strokeWidth={lw}>
            <line x1={x0} y1={-hw} x2={x1} y2={-hw} />
            <line
              x1={x0}
              y1={-hw + 0.7}
              x2={x1}
              y2={-hw + 0.7}
              strokeDasharray={`${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`}
            />
            <line x1={x0} y1={hw} x2={x1} y2={hw} />
            <line
              x1={x0}
              y1={hw - 0.7}
              x2={x1}
              y2={hw - 0.7}
              strokeDasharray={`${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`}
            />
          </g>
          {len >= 42 && (
            <>
              <MutcdArrow x={x0 + len * 0.3} y={0.6} angle={0} kind="left" scale={0.78} color={palette.white} />
              <MutcdArrow x={x0 + len * 0.7} y={-0.6} angle={180} kind="left" scale={0.78} color={palette.white} />
            </>
          )}
        </g>,
      ),
    );
  } else if (mt === 'painted' && hw > 1) {
    const hatchCount = Math.floor(len / 8);
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-painted`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.wide8in * 0.75}>
          <line x1={x0} y1={-hw} x2={x1} y2={-hw} />
          <line x1={x0} y1={hw} x2={x1} y2={hw} />
          {Array.from({ length: hatchCount }).map((_, i) => {
            const hx = x0 + i * 8 + 2;
            return (
              <line
                key={i}
                x1={hx}
                y1={-hw + 0.3}
                x2={hx + 4.2}
                y2={hw - 0.3}
                strokeWidth={0.7}
              />
            );
          })}
        </g>,
      ),
    );
  } else if (mt === 'raised' && hw > 1) {
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-raised`,
        <g>
          <rect
            x={x0}
            y={-hw}
            width={len}
            height={hw * 2}
            fill={palette.medianRaised}
            stroke={palette.curbLine}
            strokeWidth={0.22}
          />
          {hw > 2.8 && (
            <rect
              x={x0 + 1}
              y={-hw + 1.4}
              width={Math.max(0, len - 2)}
              height={Math.max(0, (hw - 1.4) * 2)}
              fill={palette.parkStrip}
            />
          )}
        </g>,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-raised-lines`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
          <line x1={x0} y1={-hw - 0.25} x2={x1} y2={-hw - 0.25} />
          <line x1={x0} y1={hw + 0.25} x2={x1} y2={hw + 0.25} />
        </g>,
      ),
    );
  } else if (mt === 'jersey_barrier' && hw > 0.5) {
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-jersey`,
        <g>
          <rect x={x0} y={-hw} width={len} height={hw * 2} fill={UDOT_COLORS.barrierShadow} />
          <rect
            x={x0}
            y={-hw * 0.72}
            width={len}
            height={hw * 1.44}
            fill={UDOT_COLORS.barrierConcrete}
            stroke="#6C7178"
            strokeWidth={0.18}
          />
          <line x1={x0} y1={0} x2={x1} y2={0} stroke="#8B9097" strokeWidth={0.22} />
          {/* Barrier panel joints */}
          {Array.from({ length: Math.max(0, Math.floor(len / 12)) }).map((_, i) => (
            <line
              key={i}
              x1={x0 + (i + 1) * 12}
              y1={-hw}
              x2={x0 + (i + 1) * 12}
              y2={hw}
              stroke="#7A7F86"
              strokeWidth={0.12}
            />
          ))}
        </g>,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-jersey-yel`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={x0} y1={-hw - 0.55} x2={x1} y2={-hw - 0.55} />
          <line x1={x0} y1={hw + 0.55} x2={x1} y2={hw + 0.55} />
        </g>,
      ),
    );
  } else if (mt === 'flex_lane' && hw > 1) {
    // UDOT Reversible Flex Lanes (e.g., Pioneer Crossing / 5400 South):
    // double-dashed yellow lines on both edges + overhead signal gantry ↓ / ✕ indicator!
    const flexDir = block.profile.flexDirection ?? 'eb';
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-flex`,
        <g>
          <g stroke={palette.yellow} strokeWidth={lw} strokeDasharray="10 14">
            <line x1={x0} y1={-hw} x2={x1} y2={-hw} />
            <line x1={x0} y1={-hw + 0.72} x2={x1} y2={-hw + 0.72} />
            <line x1={x0} y1={hw} x2={x1} y2={hw} />
            <line x1={x0} y1={hw - 0.72} x2={x1} y2={hw - 0.72} />
          </g>
          <MutcdArrow x={x0 + len * 0.35} y={0} angle={flexDir === 'eb' ? 0 : 180} kind="thru" scale={0.78} color="#22C55E" />
          <MutcdLegend x={x0 + len * 0.65} y={0} angle={0} text="FLEX LANE" fontSize={2.3} color="#FFFFFF" scaleX={0.8} />
          {/* Subtle overhead gantry sign bridge bar */}
          <line x1={0} y1={-hw - 2} x2={0} y2={hw + 2} stroke="#475569" strokeWidth={0.7} opacity={0.65} />
          <rect x={-2.2} y={-2.2} width={4.4} height={4.4} rx={0.4} fill="#18181B" stroke="#94A3B8" strokeWidth={0.22} />
          <text x={0} y={0.2} textAnchor="middle" dominantBaseline="central" fill="#22C55E" fontSize={2.6} fontWeight={800}>
            {flexDir === 'eb' ? '→' : '←'}
          </text>
        </g>,
      ),
    );
  } else if (mt === 'cable_barrier' && hw > 0.5) {
    buckets.landscape.push(
      wrapTransform(
        block,
        `${k}-cb-med`,
        <rect x={x0} y={-hw} width={len} height={hw * 2} fill={palette.grass} />,
      ),
    );
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-cb-strip`,
        <RoadsideBarrierStrip x0={x0} x1={x1} y={0} type="cable" />,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-cb-yel`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={x0} y1={-hw - 0.35} x2={x1} y2={-hw - 0.35} />
          <line x1={x0} y1={hw + 0.35} x2={x1} y2={hw + 0.35} />
        </g>,
      ),
    );
  } else if (mt === 'depressed_grass' && hw > 1) {
    buckets.landscape.push(
      wrapTransform(
        block,
        `${k}-dgrass`,
        <rect x={x0} y={-hw} width={len} height={hw * 2} fill={palette.grass} />,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-dgrass-yel`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={x0} y1={-hw - 0.35} x2={x1} y2={-hw - 0.35} />
          <line x1={x0} y1={hw + 0.35} x2={x1} y2={hw + 0.35} />
        </g>,
      ),
    );
  } else if (mt === 'light_rail') {
    buckets.rail.push(
      wrapTransform(
        block,
        `${k}-rail-med`,
        <LightRailTrack
          x0={x0}
          x1={x1}
          yCenter={0}
          dynamicEnvelope={block.profile.lightRailDynamicEnvelope}
          platform={block.profile.lightRailPlatform}
        />,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-rail-ed`,
        <g stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={x0} y1={-hw} x2={x1} y2={-hw} />
          <line x1={x0} y1={hw} x2={x1} y2={hw} />
        </g>,
      ),
    );
  }

  // Optional UDOT Rural Centerline Rumble Strips (milled grooves along y=0)
  if (block.profile.centerlineRumbleStrips && hw < 0.5) {
    const rCount = Math.floor(len / 1.5);
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-cl-rumble`,
        <g stroke="rgba(26, 34, 48, 0.45)" strokeWidth={0.45}>
          {Array.from({ length: rCount }).map((_, i) => {
            const rx = x0 + i * 1.5 + 0.5;
            return <line key={i} x1={rx} y1={-0.65} x2={rx} y2={0.65} />;
          })}
        </g>,
      ),
    );
  }
}

function renderSideBands(
  block: RoadBlock,
  side: SideLayout,
  spec: SideSpec,
  x0: number,
  x1: number,
  palette: RenderPalette,
  buckets: LayerBuckets,
  k: string,
  travelAngle: number,
) {
  const len = x1 - x0;
  const driveways = (block.driveways ?? []).filter((d) =>
    side.sign === -1 ? d.side === 'top' : d.side === 'bottom',
  );

  // Colored pavement overlays (green bike lane, red bus lane)
  if (side.bikeBand && spec.bikeGreenPaint) {
    const by = Math.min(side.bikeBand.y0, side.bikeBand.y1);
    const bh = side.bikeBand.width;
    // Render solid green, switching to dashed conflict zone across driveways!
    const segs: { s: number; e: number; dashed: boolean }[] = [];
    const sorted = [...driveways].sort((a, b) => a.offsetRatio - b.offsetRatio);
    let cursor = x0;
    for (const d of sorted) {
      const cx = x0 + d.offsetRatio * len;
      const d0 = Math.max(cursor, cx - d.widthFt / 2 - 2);
      const d1 = Math.min(x1, cx + d.widthFt / 2 + 2);
      if (d0 > cursor) segs.push({ s: cursor, e: d0, dashed: false });
      if (d1 > d0) segs.push({ s: d0, e: d1, dashed: true });
      cursor = Math.max(cursor, d1);
    }
    if (cursor < x1) segs.push({ s: cursor, e: x1, dashed: false });

    buckets.colored.push(
      wrapTransform(
        block,
        `${k}-bike-bg`,
        <g>
          {segs.map((sg, idx) =>
            sg.dashed ? (
              <line
                key={idx}
                x1={sg.s}
                y1={by + bh / 2}
                x2={sg.e}
                y2={by + bh / 2}
                stroke={palette.bikeGreen}
                strokeWidth={bh}
                strokeDasharray={`${MUTCD_LINE.bikeConflictLen} ${MUTCD_LINE.bikeConflictGap}`}
                opacity={0.92}
              />
            ) : (
              <rect
                key={idx}
                x={sg.s}
                y={by}
                width={sg.e - sg.s}
                height={bh}
                fill={palette.bikeGreen}
                opacity={palette.isTextured ? 0.72 : 0.88}
              />
            ),
          )}
        </g>,
      ),
    );
  }

  if (side.busBand && spec.busRedPaint) {
    const by = Math.min(side.busBand.y0, side.busBand.y1);
    const bh = side.busBand.width;
    buckets.colored.push(
      wrapTransform(
        block,
        `${k}-bus-bg`,
        <rect
          x={x0}
          y={by}
          width={len}
          height={bh}
          fill={palette.busRed}
          opacity={palette.isTextured ? 0.72 : 0.86}
        />,
      ),
    );
  }

  // Park strip, curb & gutter, sidewalk, multipurpose trail
  if (side.parkStripBand) {
    const py = Math.min(side.parkStripBand.y0, side.parkStripBand.y1);
    buckets.landscape.push(
      wrapTransform(
        block,
        `${k}-park`,
        <rect
          x={x0}
          y={py}
          width={len}
          height={side.parkStripBand.width}
          fill={palette.parkStrip}
          stroke={palette.curbLine}
          strokeWidth={0.12}
        />,
      ),
    );
  }

  if (side.curbBand) {
    const cy = Math.min(side.curbBand.y0, side.curbBand.y1);
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-curb`,
        <g>
          <rect x={x0} y={cy} width={len} height={side.curbBand.width} fill={palette.curb} />
          {/* Gutter flow line */}
          <line
            x1={x0}
            y1={side.curbBand.y0 + side.sign * 1.1}
            x2={x1}
            y2={side.curbBand.y0 + side.sign * 1.1}
            stroke={palette.curbLine}
            strokeWidth={0.14}
            opacity={0.65}
          />
          <line
            x1={x0}
            y1={side.curbBand.y1}
            x2={x1}
            y2={side.curbBand.y1}
            stroke={palette.curbLine}
            strokeWidth={0.22}
          />
        </g>,
      ),
    );
  }

  if (side.sidewalkBand) {
    const sy = Math.min(side.sidewalkBand.y0, side.sidewalkBand.y1);
    const sh = side.sidewalkBand.width;
    const jointCount = Math.floor(len / 5);
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-sw`,
        <g>
          <rect
            x={x0}
            y={sy}
            width={len}
            height={sh}
            fill={palette.sidewalk}
            stroke={palette.curbLine}
            strokeWidth={0.16}
          />
          {Array.from({ length: jointCount }).map((_, i) => (
            <line
              key={i}
              x1={x0 + (i + 1) * 5}
              y1={sy}
              x2={x0 + (i + 1) * 5}
              y2={sy + sh}
              stroke={palette.jointStroke}
              strokeWidth={0.14}
            />
          ))}
        </g>,
      ),
    );
  }

  if (side.trailBand) {
    const ty = Math.min(side.trailBand.y0, side.trailBand.y1);
    const th = side.trailBand.width;
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-trail`,
        <g>
          <rect
            x={x0}
            y={ty}
            width={len}
            height={th}
            fill={palette.trail}
            stroke="#4F545B"
            strokeWidth={0.16}
          />
          <line
            x1={x0}
            y1={ty + th / 2}
            x2={x1}
            y2={ty + th / 2}
            stroke={palette.yellow}
            strokeWidth={0.28}
            strokeDasharray="6 6"
          />
          {len > 36 && (
            <MutcdLegend
              x={x0 + len * 0.5}
              y={ty + th / 2 - side.sign * (th * 0.25)}
              text="MULTI-USE TRAIL"
              color="rgba(255,255,255,0.65)"
              fontSize={1.8}
              scaleX={0.85}
            />
          )}
        </g>,
      ),
    );
  }

  // Business Access Driveways (UDOT R930-6: continuous ADA sidewalk across apron)
  for (const d of driveways) {
    const cx = x0 + d.offsetRatio * len;
    const hw = d.widthFt / 2;
    const flare = d.flareFt || 6;
    const apronEdge = side.asphaltEdge;
    const swOuter = side.sidewalkBand ? side.sidewalkBand.y1 : side.curbOuterEdge + side.sign * 10;
    const extOuter = swOuter + side.sign * 16;

    buckets.asphalt.push(
      wrapTransform(
        block,
        `${k}-dw-asph-${d.id}`,
        <polygon
          points={`${cx - hw - flare},${apronEdge} ${cx + hw + flare},${apronEdge} ${cx + hw},${extOuter} ${cx - hw},${extOuter}`}
          fill={palette.asphalt}
        />,
      ),
    );
    if (side.curbBand) {
      // Concrete curb-cut apron + continuous ADA sidewalk across driveway
      buckets.curbs.push(
        wrapTransform(
          block,
          `${k}-dw-apron-${d.id}`,
          <g>
            <polygon
              points={`${cx - hw - flare},${apronEdge} ${cx + hw + flare},${apronEdge} ${cx + hw},${side.curbOuterEdge} ${cx - hw},${side.curbOuterEdge}`}
              fill="#D4D6D4"
              stroke={palette.curbLine}
              strokeWidth={0.16}
            />
            {side.sidewalkBand && (
              <rect
                x={cx - hw}
                y={Math.min(side.sidewalkBand.y0, side.sidewalkBand.y1)}
                width={d.widthFt}
                height={side.sidewalkBand.width}
                fill={palette.sidewalk}
                stroke={palette.curbLine}
                strokeWidth={0.16}
              />
            )}
            {/* Subtle lane dividers inside commercial driveway */}
            <line
              x1={cx}
              y1={swOuter + side.sign * 1.2}
              x2={cx}
              y2={extOuter - side.sign * 1.5}
              stroke={palette.yellow}
              strokeWidth={0.28}
              strokeDasharray="4 3"
            />
            {d.rightInRightOut && (
              <polygon
                points={`${cx},${apronEdge + side.sign * 1.5} ${cx - 4.5},${side.curbOuterEdge + side.sign * 8} ${cx + 4.5},${side.curbOuterEdge + side.sign * 8}`}
                fill={palette.medianRaised}
                stroke={palette.curbLine}
                strokeWidth={0.18}
              />
            )}
          </g>,
        ),
      );
    }
  }

  // Lane markings: HOV, through lanes, bus, bike buffer, bike, parking, shoulder edge + rumble strips
  const markingChildren: ReactNode[] = [];

  // HOV / UDOT Express Lane separation (UDOT DM 10.5: 4 ft outside-to-outside buffer with 10" lines)
  if (side.hovBand) {
    const sepY = side.hovBand.y1;
    const midY = (side.hovBand.y0 + side.hovBand.y1) / 2;
    const isExpressDotted = spec.hovType === 'express_dotted_access';
    const isDouble = spec.hovType === 'buffer_double_white';
    const isBarrier = spec.hovType === 'barrier';
    const lw10 = MUTCD_LINE.express10in;

    if (isBarrier) {
      markingChildren.push(
        <rect
          key="hov-bar"
          x={x0}
          y={sepY - 0.75}
          width={len}
          height={1.5}
          fill={UDOT_COLORS.barrierConcrete}
          stroke="#6A6F76"
          strokeWidth={0.14}
        />,
      );
    } else if (isDouble && side.hovBufferBand) {
      // UDOT DM 10.5: 4 ft (outside-to-outside) Express Lane buffer bounded by double 10" solid white lines
      const yInner = side.hovBufferBand.y0 + side.sign * (lw10 / 2);
      const yOuter = side.hovBufferBand.y1 - side.sign * (lw10 / 2);
      markingChildren.push(
        <g key="hov-dw" stroke={palette.white} strokeWidth={lw10}>
          <line x1={x0} y1={yInner} x2={x1} y2={yInner} />
          <line x1={x0} y1={yOuter} x2={x1} y2={yOuter} />
        </g>,
      );
    } else if (isExpressDotted && side.hovBufferBand) {
      // UDOT DM 10.5 Express Lane access opening: 10" dotted white line along the GP-lane edge of the 4 ft buffer
      const yOuter = side.hovBufferBand.y1 - side.sign * (lw10 / 2);
      markingChildren.push(
        <line
          key="hov-dot"
          x1={x0}
          y1={yOuter}
          x2={x1}
          y2={yOuter}
          stroke={palette.white}
          strokeWidth={lw10}
          strokeDasharray={`${MUTCD_LINE.expressAccessLen} ${MUTCD_LINE.expressAccessGap}`}
        />,
      );
    } else {
      markingChildren.push(
        <line
          key="hov-cont"
          x1={x0}
          y1={sepY}
          x2={x1}
          y2={sepY}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in * 0.7}
          strokeDasharray="10 30"
        />,
      );
    }

    // Diamonds & legend
    const diamondCount = Math.max(1, Math.floor(len / 52));
    for (let i = 0; i < diamondCount; i++) {
      const dx = x0 + ((i + 0.5) / diamondCount) * len;
      markingChildren.push(
        <MutcdDiamond key={`dm-${i}`} x={dx} y={midY} angle={travelAngle} color={palette.white} length={8.2} width={3.0} />,
      );
    }
    if (len >= 58) {
      markingChildren.push(
        <MutcdLegend
          key="hov-lbl"
          x={x0 + len * 0.5}
          y={midY}
          angle={0}
          text={isDouble || isExpressDotted ? 'EXPRESS' : 'HOV 2+'}
          color={palette.white}
          fontSize={2.6}
          scaleX={0.78}
        />,
      );
    }
  }

  // Through / turn lane lines
  for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
    const b = side.travelLaneBands[i];
    const next = side.travelLaneBands[i + 1];
    const isTurnSep = b.kind !== next.kind;
    markingChildren.push(
      <line
        key={`tl-${i}`}
        x1={x0}
        y1={b.y1}
        x2={x1}
        y2={b.y1}
        stroke={palette.white}
        strokeWidth={isTurnSep ? MUTCD_LINE.wide8in : MUTCD_LINE.normal4in}
        strokeDasharray={isTurnSep ? undefined : `${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`}
      />,
    );
  }

  // Center Median Bus Lane outer boundary (y1 separates median busway from travel lanes) & BUS ONLY legend
  if (side.busBand) {
    markingChildren.push(
      <line
        key="bus-sep"
        x1={x0}
        y1={side.busBand.y1}
        x2={x1}
        y2={side.busBand.y1}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.wide8in}
      />,
    );
    const midY = (side.busBand.y0 + side.busBand.y1) / 2;
    const busLblCount = Math.max(1, Math.floor(len / 56));
    for (let i = 0; i < busLblCount; i++) {
      const bx = x0 + ((i + 0.5) / busLblCount) * len;
      markingChildren.push(
        <MutcdLegend
          key={`bus-lbl-${i}`}
          x={bx}
          y={midY}
          angle={0}
          text="BUS ONLY"
          color={palette.white}
          fontSize={2.7}
          scaleX={0.76}
        />,
      );
    }
  }

  // Median Transit Separator Buffer (aligns with carved intersection left-turn bays on BRT/LRT corridors)
  if (side.busBufferBand) {
    const by = Math.min(side.busBufferBand.y0, side.busBufferBand.y1);
    const bh = side.busBufferBand.width;
    markingChildren.push(
      <g key="bus-buf">
        <rect
          x={x0}
          y={by}
          width={len}
          height={bh}
          fill={palette.medianRaised}
          stroke={palette.curbLine}
          strokeWidth={0.22}
        />
        <line
          x1={x0}
          y1={side.busBufferBand.y1}
          x2={x1}
          y2={side.busBufferBand.y1}
          stroke={palette.yellow}
          strokeWidth={MUTCD_LINE.normal4in}
        />
      </g>,
    );
  }

  // Bike buffer hatching
  if (side.bikeBufferBand) {
    const b0 = side.bikeBufferBand.y0;
    const b1 = side.bikeBufferBand.y1;
    const hatchCount = Math.floor(len / 6);
    markingChildren.push(
      <g key="bike-buf" stroke={palette.white} strokeWidth={0.28}>
        <line x1={x0} y1={b0} x2={x1} y2={b0} />
        <line x1={x0} y1={b1} x2={x1} y2={b1} />
        {Array.from({ length: hatchCount }).map((_, i) => (
          <line key={i} x1={x0 + i * 6 + 1} y1={b0} x2={x0 + i * 6 + 3.5} y2={b1} />
        ))}
      </g>,
    );
  }

  // Bike lane line & bike symbol
  if (side.bikeBand) {
    markingChildren.push(
      <line
        key="bike-edge"
        x1={x0}
        y1={side.bikeBand.y0}
        x2={x1}
        y2={side.bikeBand.y0}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.edge6in}
      />,
    );
    const midY = (side.bikeBand.y0 + side.bikeBand.y1) / 2;
    const count = Math.max(1, Math.floor(len / 48));
    for (let i = 0; i < count; i++) {
      const bx = x0 + ((i + 0.5) / count) * len;
      markingChildren.push(
        <MutcdBikeSymbol key={`bs-${i}`} x={bx} y={midY} angle={travelAngle} scale={0.78} color={palette.white} />,
      );
    }
  }

  // Parking ticks
  if (side.parkingBand) {
    markingChildren.push(
      <line
        key="park-line"
        x1={x0}
        y1={side.parkingBand.y0}
        x2={x1}
        y2={side.parkingBand.y0}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.normal4in}
      />,
    );
    const stalls = Math.floor(len / 22);
    for (let i = 1; i < stalls; i++) {
      const px = x0 + i * 22;
      markingChildren.push(
        <line
          key={`pk-${i}`}
          x1={px}
          y1={side.parkingBand.y0}
          x2={px}
          y2={side.parkingBand.y0 + side.sign * 2.2}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
        />,
      );
    }
  }

  // Shoulder white edge line & rumble strips (UDOT rural/interstate), plus fallback 6" white edge line on uncurbed roads
  if (side.shoulderBand) {
    const edY = side.shoulderBand.y0;
    markingChildren.push(
      <line
        key="sh-edge"
        x1={x0}
        y1={edY}
        x2={x1}
        y2={edY}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.edge6in}
      />,
    );
    if (spec.rumbleStrips) {
      const rCount = Math.floor(len / 1.5);
      for (let i = 0; i < rCount; i++) {
        const rx = x0 + i * 1.5 + 0.5;
        markingChildren.push(
          <line
            key={`rm-${i}`}
            x1={rx}
            y1={edY + side.sign * 0.55}
            x2={rx}
            y2={edY + side.sign * 1.45}
            stroke="rgba(30, 33, 38, 0.45)"
            strokeWidth={0.45}
          />,
        );
      }
    }
  } else if (!side.curbBand && !side.bikeBand && !side.parkingBand) {
    markingChildren.push(
      <line
        key="uncurbed-edge"
        x1={x0}
        y1={side.asphaltEdge - side.sign * 0.45}
        x2={x1}
        y2={side.asphaltEdge - side.sign * 0.45}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.edge6in}
      />,
    );
  }

  buckets.markings.push(wrapTransform(block, `${k}-mk`, <g>{markingChildren}</g>));
}

export function renderStraightBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const len = block.length;
  const layout = computeCrossSectionLayout(block.profile);
  const k = `blk-${block.id}`;

  // Asphalt base
  buckets.asphalt.push(
    wrapTransform(
      block,
      `${k}-asph`,
      <g>
        <rect
          x={x0}
          y={layout.asphaltTop}
          width={len}
          height={layout.asphaltWidth}
          fill={palette.asphalt}
        />
        {layout.top.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(layout.top.shoulderBand.y0, layout.top.shoulderBand.y1)}
            width={len}
            height={layout.top.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}
        {layout.bottom.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(layout.bottom.shoulderBand.y0, layout.bottom.shoulderBand.y1)}
            width={len}
            height={layout.bottom.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}
      </g>,
    ),
  );

  renderMedian(block, x0, x1, palette, buckets, k);
  renderSideBands(block, layout.top, block.profile.top, x0, x1, palette, buckets, `${k}-top`, 180);
  renderSideBands(block, layout.bottom, block.profile.bottom, x0, x1, palette, buckets, `${k}-bot`, 0);

  // Special overlays for rural_passing_lane (AASHTO Green Book Ch. 3 / MUTCD Sec. 3B.04 2+1 passing zone!)
  if (block.type === 'rural_passing_lane' && len >= 60) {
    const passDir = block.passingDirection ?? 'eb';
    const outerSide = passDir === 'eb' ? layout.bottom : layout.top;
    const innerEdge = outerSide.travelLaneBands[0];
    const outerEdge = outerSide.travelLaneBands[outerSide.travelLaneBands.length - 1];
    if (innerEdge && outerEdge && outerSide.travelLaneBands.length >= 2) {
      buckets.markings.push(
        wrapTransform(
          block,
          `${k}-pass-arrows`,
          <g>
            <MutcdArrow
              x={x0 + len * 0.22}
              y={(innerEdge.y0 + innerEdge.y1) / 2}
              angle={passDir === 'eb' ? 0 : 180}
              kind="thru"
              scale={0.76}
              color={palette.white}
            />
            <MutcdArrow
              x={x0 + len * 0.22}
              y={(outerEdge.y0 + outerEdge.y1) / 2}
              angle={passDir === 'eb' ? 0 : 180}
              kind="thru"
              scale={0.76}
              color={palette.white}
            />
            <MutcdLegend
              x={x0 + len * 0.54}
              y={(innerEdge.y0 + innerEdge.y1) / 2}
              text="PASSING LANE"
              color={palette.white}
              fontSize={2.15}
              scaleX={0.8}
            />
            <MutcdLegend
              x={x0 + len * 0.54}
              y={(outerEdge.y0 + outerEdge.y1) / 2}
              text="KEEP RIGHT"
              color={palette.white}
              fontSize={2.05}
              scaleX={0.8}
            />
          </g>,
        ),
      );
    }
  }

  // Special overlay for trail_crossing (mid-block trail / school crossing with curb ramps + DWS)
  if (block.type === 'trail_crossing') {
    const cStyle = block.trailCrosswalkStyle ?? 'utah_school';
    const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-tcross`,
        <g>
          <Crosswalk
            x={0}
            y={0}
            spanLength={layout.asphaltWidth - 1}
            width={MUTCD_LINE.crosswalkWidthFt}
            angle={90}
            style={cStyle}
            color={palette.white}
          />
          {/* Advance stop / yield bars */}
          <line
            x1={-MUTCD_LINE.crosswalkWidthFt / 2 - 4}
            y1={layout.bottom.medianEdge + 0.5}
            x2={-MUTCD_LINE.crosswalkWidthFt / 2 - 4}
            y2={layout.asphaltBottom - 0.5}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.stopBar24in}
          />
          <line
            x1={MUTCD_LINE.crosswalkWidthFt / 2 + 4}
            y1={layout.top.medianEdge - 0.5}
            x2={MUTCD_LINE.crosswalkWidthFt / 2 + 4}
            y2={layout.asphaltTop + 0.5}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.stopBar24in}
          />
        </g>,
      ),
    );
    // Vertical connecting trail + curb ramps + DWS pads
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-tpath`,
        <g>
          <rect x={-5} y={layout.outerTop - 16} width={10} height={16} fill={palette.trail} />
          <rect x={-5} y={layout.outerBottom} width={10} height={16} fill={palette.trail} />
          <line
            x1={0}
            y1={layout.outerTop - 16}
            x2={0}
            y2={layout.outerTop}
            stroke={palette.yellow}
            strokeWidth={0.28}
            strokeDasharray="4 4"
          />
          <line
            x1={0}
            y1={layout.outerBottom}
            x2={0}
            y2={layout.outerBottom + 16}
            stroke={palette.yellow}
            strokeWidth={0.28}
            strokeDasharray="4 4"
          />
        </g>,
      ),
    );
    buckets.ramps.push(
      wrapTransform(
        block,
        `${k}-tramps`,
        <g>
          <CurbRamp
            x={0}
            y={layout.asphaltTop}
            angle={180}
            rampType={block.rampType ?? 'perpendicular_dual'}
            dwsColor={dwsColor}
            width={8}
            depth={4.8}
          />
          <CurbRamp
            x={0}
            y={layout.asphaltBottom}
            angle={0}
            rampType={block.rampType ?? 'perpendicular_dual'}
            dwsColor={dwsColor}
            width={8}
            depth={4.8}
          />
          {block.hasRrfbBeacons && (
            <>
              <circle cx={-6.5} cy={layout.asphaltTop - 3} r={1.1} fill="#F5C400" stroke="#1A2230" strokeWidth={0.25} />
              <circle cx={6.5} cy={layout.asphaltBottom + 3} r={1.1} fill="#F5C400" stroke="#1A2230" strokeWidth={0.25} />
            </>
          )}
        </g>,
      ),
    );
  }

  // Optional embedded light rail (when medianType !== 'light_rail' but lightRail flag is set)
  if (block.profile.lightRail && block.profile.medianType !== 'light_rail') {
    buckets.rail.push(
      wrapTransform(
        block,
        `${k}-rail-emb`,
        <LightRailTrack
          x0={x0}
          x1={x1}
          yCenter={0}
          dynamicEnvelope={block.profile.lightRailDynamicEnvelope}
          platform={false}
          embedInAsphalt
        />,
      ),
    );
  }

  // Roadside Safety Barriers attached to top/bottom edges (guardrail, concrete, cable, delineators)
  if (block.profile.top.barrierType && block.profile.top.barrierType !== 'none') {
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-bar-top`,
        <RoadsideBarrierStrip
          x0={x0 + 1}
          x1={x1 - 1}
          y={layout.asphaltTop - 1.2}
          type={block.profile.top.barrierType}
          sign={-1}
        />,
      ),
    );
  }
  if (block.profile.bottom.barrierType && block.profile.bottom.barrierType !== 'none') {
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-bar-bot`,
        <RoadsideBarrierStrip
          x0={x0 + 1}
          x1={x1 - 1}
          y={layout.asphaltBottom + 1.2}
          type={block.profile.bottom.barrierType}
          sign={1}
        />,
      ),
    );
  }

  // Traditional Right-Side Bus Stops (non-bus-lane curbside stops & recessed bus pullout bays!)
  for (const bs of block.busStops ?? []) {
    const sign = bs.side === 'top' ? -1 : 1;
    const edgeY = sign === 1 ? layout.asphaltBottom : layout.asphaltTop;
    const swOuter = sign === 1 ? layout.outerBottom : layout.outerTop;
    const bx = x0 + bs.offsetRatio * len;
    const bLen = Math.min(len * 0.6, Math.max(22, bs.lengthFt || 34));
    const hb = bLen / 2;
    const bayDepth = bs.pulloutBay ? 9.5 : 0;

    if (bs.pulloutBay) {
      // UDOT DM 9.7 / DM 15.1: asymmetric 4:1 entry taper and 3:1 exit taper
      const entryT = Math.min(16, bayDepth * 1.6);
      const exitT = Math.min(12, bayDepth * 1.2);
      const leftT = sign === 1 ? entryT : exitT;
      const rightT = sign === 1 ? exitT : entryT;
      buckets.asphalt.push(
        wrapTransform(
          block,
          `${k}-bsp-bay-${bs.id}`,
          <polygon
            points={`${bx - hb - leftT},${edgeY} ${bx - hb},${edgeY + sign * bayDepth} ${bx + hb},${edgeY + sign * bayDepth} ${bx + hb + rightT},${edgeY}`}
            fill={palette.asphalt}
          />,
        ),
      );
    }
    const padY = edgeY + sign * (bayDepth + 0.3);
    buckets.curbs.push(
      wrapTransform(
        block,
        `${k}-bsp-pad-${bs.id}`,
        <g>
          {/* Yellow no-parking curb stripe along bus stop */}
          <line
            x1={bx - hb}
            y1={edgeY + sign * bayDepth}
            x2={bx + hb}
            y2={edgeY + sign * bayDepth}
            stroke="#F5C400"
            strokeWidth={0.85}
          />
          {/* Concrete ADA boarding pad + DWS */}
          <rect
            x={bx - hb + 2}
            y={sign === 1 ? padY : padY - 5.5}
            width={bLen - 4}
            height={5.5}
            fill={palette.sidewalk}
            stroke={palette.curbLine}
            strokeWidth={0.18}
          />
          <DwsPad x={bx} y={edgeY + sign * (bayDepth + 1.2)} width={Math.min(10, bLen - 8)} depth={1.6} color={ctx.defaultDwsColor} />
          {/* Optional UTA Bus Shelter */}
          {bs.hasShelter && (
            <g transform={`translate(${bx} ${swOuter + sign * (bayDepth + 3.2)})`}>
              <rect x={-6.5} y={-2.2} width={13} height={4.4} rx={0.4} fill="#1E40AF" stroke="#FFFFFF" strokeWidth={0.25} opacity={0.92} />
              <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={1.65} fontWeight={800} fontFamily="Inter, Arial, sans-serif">
                BUS STOP
              </text>
            </g>
          )}
        </g>,
      ),
    );
    buckets.markings.push(
      wrapTransform(
        block,
        `${k}-bsp-mk-${bs.id}`,
        <MutcdLegend
          x={bx}
          y={edgeY + sign * (bs.pulloutBay ? bayDepth * 0.5 : -4.2)}
          angle={0}
          text="BUS STOP"
          fontSize={2.2}
          color="#FFFFFF"
          scaleX={0.82}
        />,
      ),
    );
  }

  // Schematic tabletop compression break indicator & real-world distance callout pill
  const realLen = getRealBlockLengthFt(block);
  const showCompressedBadge =
    ctx.scaleMode === 'tabletop' && ctx.showRealDistanceCallouts && realLen > block.length * 1.35;

  if ((block.showBreakMarks || showCompressedBadge) && ctx.showBreakIndicators) {
    const placeBelow = block.y + layout.outerTop < 10;
    const badgeY = placeBelow ? layout.outerBottom + 4.2 : layout.outerTop - 4.2;
    buckets.annotations.push(
      wrapTransform(
        block,
        `${k}-brk`,
        <g>
          {block.showBreakMarks && <BreakIndicator x={0} yTop={layout.outerTop} yBottom={layout.outerBottom} />}
          {showCompressedBadge && (
            <g transform={`translate(0 ${badgeY})`}>
              <rect x={-14} y={-2.2} width={28} height={4.4} rx={0.9} fill="rgba(26,34,48,0.88)" />
              <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FDE047" fontSize={1.9} fontWeight={700} fontFamily="JetBrains Mono, monospace">
                // {Math.round(realLen)}&apos; REAL
              </text>
            </g>
          )}
        </g>,
      ),
    );
  }
}

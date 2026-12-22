import { computeCrossSectionLayout } from '../engine/crossSection';
import { getEntranceRampMeta, getExitRampMeta, MUTCD_LINE, UDOT_COLORS } from '../standards/udotMutcd';
import type { RoadBlock } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { Crosswalk, DwsPad, MutcdArrow, MutcdDiamond, MutcdLegend } from './symbols';
import type { RenderPalette } from './theme';

function renderMainlineWithExpress(
  block: RoadBlock,
  x0: number,
  x1: number,
  palette: RenderPalette,
  buckets: LayerBuckets,
  k: string,
  activeRampSides: Set<1 | -1>,
) {
  const layout = computeCrossSectionLayout(block.profile);
  const len = x1 - x0;
  const hw = layout.medianHalfWidth;
  const expressAccess = block.expressDottedAccess !== false;

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  buckets.asphalt.push(
    wrap(
      `${k}-ml-asph`,
      <g>
        <rect x={x0} y={layout.asphaltTop} width={len} height={layout.asphaltWidth} fill={palette.asphalt} />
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

  // Jersey barrier / median
  if (hw > 0.5) {
    buckets.curbs.push(
      wrap(
        `${k}-ml-med`,
        <g>
          <rect x={x0} y={-hw} width={len} height={hw * 2} fill={UDOT_COLORS.barrierShadow} />
          <rect
            x={x0}
            y={-hw * 0.7}
            width={len}
            height={hw * 1.4}
            fill={block.profile.medianType === 'depressed_grass' ? palette.grass : UDOT_COLORS.barrierConcrete}
            stroke="#6C7178"
            strokeWidth={0.18}
          />
        </g>,
      ),
    );
  }

  const mk: React.ReactNode[] = [];
  if (hw > 0.5) {
    mk.push(
      <line key="my1" x1={x0} y1={-hw - 0.5} x2={x1} y2={-hw - 0.5} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
      <line key="my2" x1={x0} y1={hw + 0.5} x2={x1} y2={hw + 0.5} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
    );
  } else {
    mk.push(
      <line key="cy1" x1={x0} y1={-0.35} x2={x1} y2={-0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
      <line key="cy2" x1={x0} y1={0.35} x2={x1} y2={0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    );
  }

  for (const side of [layout.top, layout.bottom]) {
    const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
    const tAngle = side.sign === -1 ? 180 : 0;
    // HOV / UDOT Express Lane (DM 10.5: 4 ft buffer with 10" lines; dotted GP edge in access zones)
    if (side.hovBand) {
      const lw10 = MUTCD_LINE.express10in;
      const midY = (side.hovBand.y0 + side.hovBand.y1) / 2;
      const buf = side.hovBufferBand;
      const yInner = buf ? buf.y0 + side.sign * (lw10 / 2) : side.hovBand.y1 - 0.5;
      const yOuter = buf ? buf.y1 - side.sign * (lw10 / 2) : side.hovBand.y1 + 0.5;
      if (expressAccess) {
        mk.push(
          <line
            key={`ex-acc-${side.sign}`}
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
        mk.push(
          <g key={`ex-dw-${side.sign}`} stroke={palette.white} strokeWidth={lw10}>
            <line x1={x0} y1={yInner} x2={x1} y2={yInner} />
            <line x1={x0} y1={yOuter} x2={x1} y2={yOuter} />
          </g>,
        );
      }
      mk.push(
        <MutcdDiamond key={`ex-dm-${side.sign}`} x={x0 + len * 0.5} y={midY} angle={tAngle} length={8.2} width={3.0} />,
      );
    }

    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      const y = side.travelLaneBands[i].y1;
      mk.push(
        <line
          key={`ml-ll-${side.sign}-${i}`}
          x1={x0}
          y1={y}
          x2={x1}
          y2={y}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="10 30"
        />,
      );
    }

    // MUTCD Sec. 3B.06 continuous 6" white outside shoulder edge line + rumble strips on any side without a ramp
    if (!activeRampSides.has(side.sign)) {
      const edY = side.shoulderBand ? side.shoulderBand.y0 : side.asphaltEdge - side.sign * 0.45;
      mk.push(
        <line
          key={`ml-ed-${side.sign}`}
          x1={x0}
          y1={edY}
          x2={x1}
          y2={edY}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.edge6in}
        />,
      );
      if (side.shoulderBand && spec.rumbleStrips) {
        const rCount = Math.floor(len / 1.8);
        for (let i = 0; i < rCount; i++) {
          const rx = x0 + i * 1.8 + 0.6;
          mk.push(
            <line
              key={`ml-rm-${side.sign}-${i}`}
              x1={rx}
              y1={edY + side.sign * 0.55}
              x2={rx}
              y2={edY + side.sign * 1.45}
              stroke="rgba(30, 33, 38, 0.42)"
              strokeWidth={0.42}
            />,
          );
        }
      }
    }
  }

  buckets.markings.push(wrap(`${k}-ml-mk`, <g>{mk}</g>));
  return layout;
}

export function renderExitRampBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const design = block.exitRampDesign ?? 'parallel_decel_1lane';
  const meta = getExitRampMeta(design);
  const rampLanes = block.rampLanes ?? meta.defaultLanes;
  const isLeft = design === 'left_exit' || block.rampSide === 'top';
  const sign = isLeft ? -1 : 1;
  const k = `exr-${block.id}`;

  const sides: (1 | -1)[] =
    block.rampSide === 'both' ? [1, -1] : isLeft ? [-1] : [1];
  const layout = renderMainlineWithExpress(block, x0, x1, palette, buckets, k, new Set(sides));
  const sideLayout = sides[0] === 1 ? layout.bottom : layout.top;
  const laneStartY = sideLayout.travelLaneBands[sideLayout.travelLaneBands.length - 1]?.y1 ?? sideLayout.asphaltEdge;
  const shW = sideLayout.shoulderBand?.width ?? 6;
  const rampW = rampLanes * 12;
  const isLoop = design === 'loop_exit';
  const isParallel =
    design === 'parallel_decel_1lane' ||
    design === 'two_lane_optional' ||
    design === 'loop_exit' ||
    design === 'cd_split';
  const isLaneDrop = design === 'lane_drop_1lane' || design === 'two_lane_drop' || design === 'two_lane_optional';
  const isCd = design === 'cd_split';

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  const yBase = Math.abs(laneStartY);
  const xTaperStart = x0 + block.length * 0.14;
  const xDecelEnd = x0 + block.length * 0.56;
  const xGoreNose = x0 + block.length * 0.64;
  const xExitEnd = x1;
  const yRampOuter = yBase + (isLoop ? 22 : 12) + Math.min(rampW, 14);
  const yRampInnerEnd = Math.max(yBase + 6, yRampOuter - rampW);

  const rampAsphPath = isLoop
    ? `M ${xTaperStart} ${yBase - 2} L ${xDecelEnd} ${yBase + rampW + shW} C ${xGoreNose + 18} ${yBase + rampW + 6}, ${xExitEnd - 4} ${yBase + rampW + 18}, ${xExitEnd} ${yRampOuter} L ${xExitEnd - rampW - 8} ${yRampOuter} C ${xExitEnd - rampW - 6} ${yBase + rampW + 22}, ${xGoreNose} ${yBase + rampW + 12}, ${xDecelEnd - 12} ${yBase + rampW} L ${xTaperStart} ${yBase + 1} Z`
    : isCd
      ? `M ${xTaperStart} ${yBase - 1} L ${xExitEnd} ${yBase + rampW + 18} L ${xExitEnd} ${yBase + rampW + 18 + rampW + shW} L ${xDecelEnd - 10} ${yBase + rampW + shW + 2} L ${xTaperStart} ${yBase + 1} Z`
      : `M ${xTaperStart} ${yBase - 1} L ${xDecelEnd} ${yBase + (isParallel ? rampW + 1 : 6)} L ${xExitEnd} ${yRampOuter} L ${xExitEnd} ${yRampOuter + shW} L ${xGoreNose} ${yBase + rampW + 16} L ${xTaperStart + 12} ${yBase + rampW + shW * 0.8} L ${xTaperStart} ${yBase + shW * 0.5} Z`;

  // Clean wedge neutral gore between mainline edge and diverging ramp
  const goreApexX = xDecelEnd - 4;
  const goreApexY = yBase;
  const goreTopX = xGoreNose + 12;
  const goreTopY = yBase;
  const goreBotX = isLoop ? xGoreNose + 16 : xGoreNose + 14;
  const goreBotY = isLoop ? yBase + 12 : yBase + 11;

  const sideTransform = (s: 1 | -1) => (s === 1 ? 'scale(1 1)' : block.rampSide === 'both' ? 'scale(-1 -1)' : `scale(1 ${s})`);

  buckets.asphalt.push(
    wrap(
      `${k}-ramp-asph`,
      <g>
        {sides.map((s) => (
          <g key={s} transform={sideTransform(s)}>
            <path d={rampAsphPath} fill={palette.asphalt} />
            {isCd && (
              <rect
                x={goreApexX + 4}
                y={yBase + 2}
                width={xExitEnd - goreApexX - 4}
                height={3.2}
                fill={UDOT_COLORS.barrierConcrete}
                stroke="#6C7178"
                strokeWidth={0.22}
              />
            )}
          </g>
        ))}
      </g>,
    ),
  );

  // Gore markings, dotted extension / EXIT ONLY lane-drop lines, yellow inside & white outside ramp edges, chevrons & arrows!
  const chevrons: React.ReactNode[] = [];
  if (block.goreChevrons !== false) {
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 0.8);
      const gx = goreApexX + t * (goreTopX - goreApexX);
      const gyBot = goreApexY + t * (goreBotY - goreApexY);
      chevrons.push(
        <polyline
          key={i}
          points={`${gx + 1.8},${goreTopY + 0.4} ${gx - 1.5},${(goreTopY + gyBot) / 2} ${gx + 1.8},${gyBot - 0.3}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.55}
        />,
      );
    }
  }

  buckets.markings.push(
    wrap(
      `${k}-ramp-mk`,
      <g>
        {sides.map((s) => (
          <g key={s} transform={sideTransform(s)}>
            {/* Mainline white shoulder edge line continuing downstream past gore */}
            <line x1={x0} y1={yBase} x2={xTaperStart} y2={yBase} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />
            <line x1={goreApexX} y1={yBase} x2={x1} y2={yBase} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />

            {/* Parallel decel dotted extension line (4" dotted white per UDOT DM 10.4) */}
            {isParallel && !isLaneDrop && (
              <line
                x1={xTaperStart}
                y1={yBase}
                x2={goreApexX}
                y2={yBase}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
                strokeDasharray={`${MUTCD_LINE.dottedLen} ${MUTCD_LINE.dottedGap}`}
              />
            )}
            {isLaneDrop && (
              <>
                <line
                  x1={x0}
                  y1={Math.max(4, yBase - 12)}
                  x2={goreApexX}
                  y2={Math.max(4, yBase - 12)}
                  stroke={palette.white}
                  strokeWidth={MUTCD_LINE.wide8in}
                  strokeDasharray={`${MUTCD_LINE.dottedLen} ${MUTCD_LINE.dottedGap}`}
                />
                <MutcdLegend
                  x={x0 + block.length * 0.28}
                  y={Math.max(4, yBase - 6)}
                  angle={sign === -1 ? 180 : 0}
                  text="EXIT ONLY"
                  fontSize={2.4}
                  color={palette.white}
                  scaleX={0.78}
                />
              </>
            )}

            {/* Triangular Neutral Gore (MUTCD Sec. 3B.05 8" solid white channelizing lines) */}
            <polyline
              points={`${goreTopX},${goreTopY} ${goreApexX},${goreApexY} ${goreBotX},${goreBotY}`}
              fill="none"
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.wide8in}
            />
            {chevrons}

            {/* MUTCD Sec. 3B.06 / UDOT DM 10.4 solid yellow left ramp edge line downstream of neutral gore */}
            {!isLoop && (
              <line
                x1={goreBotX}
                y1={goreBotY}
                x2={xExitEnd}
                y2={yRampInnerEnd}
                stroke={palette.yellow}
                strokeWidth={MUTCD_LINE.normal4in}
              />
            )}

            {/* Outer ramp solid white right edge line */}
            <line
              x1={xTaperStart}
              y1={yBase + 1}
              x2={goreApexX}
              y2={yBase + rampW + 1}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
            />
            {!isLoop && (
              <line
                x1={goreApexX}
                y1={yBase + rampW + 1}
                x2={xExitEnd}
                y2={yRampOuter}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
              />
            )}
            {/* Two-lane exit lane line */}
            {rampLanes === 2 && !isLoop && (
              <line
                x1={goreApexX + 2}
                y1={yBase + 6.2}
                x2={xExitEnd}
                y2={(yRampInnerEnd + yRampOuter) / 2}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
                strokeDasharray="6 8"
              />
            )}

            {/* Optional lane split arrow only on 2-lane optional exit (UDOT DM 10.4: no turn arrow on standard 1-lane exits) */}
            {design === 'two_lane_optional' && (
              <MutcdArrow
                x={xDecelEnd - 12}
                y={yBase + 5.6}
                angle={12}
                kind="thru_right"
                scale={0.72}
                color={palette.white}
              />
            )}
            {/* Ramp label */}
            <g
              transform={`translate(${x0 + 16} ${yBase + rampW + 12}) ${s === -1 ? (block.rampSide === 'both' ? 'scale(-1 -1)' : 'scale(1 -1)') : ''}`}
            >
              <text
                x={0}
                y={0}
                textAnchor={s === -1 && block.rampSide === 'both' ? 'end' : 'start'}
                fill={palette.isTextured ? '#FFFFFF' : '#1A2230'}
                fontSize={2.4}
                fontWeight={700}
                fontFamily="Inter, Arial, sans-serif"
              >
                {meta.shortLabel}
              </text>
            </g>
          </g>
        ))}
      </g>,
    ),
  );
}

export function renderEntranceRampBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const design = block.entranceRampDesign ?? 'parallel_accel_1lane';
  const meta = getEntranceRampMeta(design);
  const rampLanes = block.rampLanes ?? meta.defaultLanes;
  const isLeft = design === 'left_hov_slip' || block.rampSide === 'top';
  const sides: (1 | -1)[] = block.rampSide === 'both' ? [1, -1] : isLeft ? [-1] : [1];
  const sign = sides[0];
  const k = `enr-${block.id}`;

  const layout = renderMainlineWithExpress(block, x0, x1, palette, buckets, k, new Set(sides));
  const sideLayout = sign === 1 ? layout.bottom : layout.top;
  const laneStartY = sideLayout.travelLaneBands[sideLayout.travelLaneBands.length - 1]?.y1 ?? sideLayout.asphaltEdge;
  const shW = sideLayout.shoulderBand?.width ?? 6;
  const rampW = rampLanes * 12;
  const yBase = Math.abs(laneStartY);
  const isMetered = design === 'metered_hov_bypass';
  const isLaneAdd = design === 'lane_add_1lane' || design === 'two_lane_parallel_add';
  const isLoop = design === 'loop_entrance';
  const isParallel =
    design === 'parallel_accel_1lane' ||
    design === 'two_lane_parallel_add' ||
    design === 'loop_entrance' ||
    design === 'metered_hov_bypass';

  const xMergeGore = x0 + block.length * 0.36;
  const xAccelEnd = x0 + block.length * 0.86;
  const yRampStart = yBase + (isLoop ? 22 : 12) + Math.min(rampW, 14);

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  // Ramp asphalt merging into mainline acceleration lane
  const rampPath = `M ${x0} ${yRampStart} L ${xMergeGore} ${yBase + 2} L ${xAccelEnd} ${yBase + (isLaneAdd ? rampW : 0)} L ${x1} ${yBase + (isLaneAdd ? rampW : 0)} L ${x1} ${yBase + (isLaneAdd ? rampW + shW : shW)} L ${xMergeGore - 10} ${yBase + rampW + shW + 2} L ${x0} ${yRampStart + shW + 4} Z`;
  const sideTransform = (s: 1 | -1) => (s === 1 ? 'scale(1 1)' : block.rampSide === 'both' ? 'scale(-1 -1)' : `scale(1 ${s})`);

  buckets.asphalt.push(
    wrap(
      `${k}-en-asph`,
      <g>
        {sides.map((s) => (
          <g key={s} transform={sideTransform(s)}>
            <path d={rampPath} fill={palette.asphalt} />
          </g>
        ))}
      </g>,
    ),
  );

  // Gore lines, yellow left & white right ramp edges, accel dotted separation, downstream shoulder edge, merge arrow & Metered HOV Bypass!
  const goreApexX = xMergeGore + 6;
  const goreTopX = xMergeGore - 14;
  const goreBotX = xMergeGore - 14;

  buckets.markings.push(
    wrap(
      `${k}-en-mk`,
      <g>
        {sides.map((s) => (
          <g key={s} transform={sideTransform(s)}>
            {/* Upstream mainline white shoulder edge line */}
            <line x1={x0} y1={yBase} x2={goreApexX} y2={yBase} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />
            {isParallel && !isLaneAdd && (
              <line
                x1={goreApexX}
                y1={yBase}
                x2={xAccelEnd}
                y2={yBase}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
                strokeDasharray={`${MUTCD_LINE.dottedLen} ${MUTCD_LINE.dottedGap}`}
              />
            )}
            {!isParallel && !isLaneAdd && (
              <line
                x1={goreApexX}
                y1={yBase}
                x2={xAccelEnd}
                y2={yBase}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
                strokeDasharray="3 9"
              />
            )}
            {isLaneAdd && (
              <line
                x1={goreApexX}
                y1={yBase}
                x2={x1}
                y2={yBase}
                stroke={palette.white}
                strokeWidth={MUTCD_LINE.normal4in}
                strokeDasharray="10 30"
              />
            )}
            {/* Downstream mainline 6" white shoulder edge line continuing to east port! */}
            <line
              x1={isLaneAdd ? xMergeGore : xAccelEnd}
              y1={isLaneAdd ? yBase + rampW : yBase}
              x2={x1}
              y2={isLaneAdd ? yBase + rampW : yBase}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.edge6in}
            />

            {/* UDOT DM 10.2 incoming ramp 4" solid yellow left edge line & 4" solid white right edge line */}
            <line
              x1={x0}
              y1={yRampStart + 0.35}
              x2={goreBotX}
              y2={yBase + 10}
              stroke={palette.yellow}
              strokeWidth={MUTCD_LINE.normal4in}
            />
            <polyline
              points={`${x0},${yRampStart + Math.min(rampW, 13)} ${xMergeGore - 4},${yBase + rampW + 0.5} ${xAccelEnd},${yBase + (isLaneAdd ? rampW : 0)}`}
              fill="none"
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
            />

            {/* Triangular Entrance Gore */}
            <polyline
              points={`${goreTopX},${yBase} ${goreApexX},${yBase} ${goreBotX},${yBase + 10}`}
              fill="none"
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.wide8in}
            />
            {block.goreChevrons !== false && (
              <>
                <polyline points={`${goreApexX - 6},${yBase + 0.5} ${goreApexX - 3},${yBase + 2.5} ${goreApexX - 6},${yBase + 4.5}`} fill="none" stroke={palette.white} strokeWidth={0.5} />
                <polyline points={`${goreApexX - 11},${yBase + 0.5} ${goreApexX - 8},${yBase + 4} ${goreApexX - 11},${yBase + 7.5}`} fill="none" stroke={palette.white} strokeWidth={0.5} />
              </>
            )}

            {/* Curved Merge Arrow only for 2-lane tapered ramp merge (UDOT DM 10.2: no arrow on standard 1-lane parallel entrance) */}
            {design === 'two_lane_tapered_merge' && (
              <MutcdArrow
                x={xAccelEnd - 12}
                y={yBase + 5.6}
                angle={0}
                kind="merge_left"
                scale={0.78}
                color={palette.white}
              />
            )}

            {/* UDOT Metered On-Ramp w/ Stop Bars + HOV Bypass Diamond Lane */}
            {isMetered && (
              <g>
                {/* Lane divider separating SOV metered lane & HOV bypass lane */}
                <line
                  x1={x0 + 4}
                  y1={yRampStart - 4}
                  x2={xMergeGore - 10}
                  y2={yBase + 10}
                  stroke={palette.white}
                  strokeWidth={MUTCD_LINE.wide8in}
                />
                {/* Metered Stop Bar */}
                <line
                  x1={x0 + 18}
                  y1={yRampStart - 10}
                  x2={x0 + 23}
                  y2={yRampStart - 1}
                  stroke={palette.white}
                  strokeWidth={MUTCD_LINE.stopBar24in}
                />
                {/* HOV Bypass Diamond */}
                <MutcdDiamond
                  x={x0 + 12}
                  y={yRampStart + 3}
                  angle={-26}
                  length={6.2}
                  width={2.5}
                  color={palette.white}
                />
                {/* Ramp meter signal pole dot */}
                <circle cx={x0 + 20} cy={yRampStart - 12.5} r={1.2} fill={UDOT_COLORS.dwsYellow} stroke="#1A2230" strokeWidth={0.25} />
                <g
                  transform={`translate(${x0 + 28} ${yRampStart + 7}) ${s === -1 ? (block.rampSide === 'both' ? 'scale(-1 -1)' : 'scale(1 -1)') : ''}`}
                >
                  <text
                    x={0}
                    y={0}
                    textAnchor={s === -1 && block.rampSide === 'both' ? 'end' : 'start'}
                    fill={palette.isTextured ? '#FFFFFF' : UDOT_COLORS.inkDark}
                    fontSize={2.1}
                    fontWeight={700}
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    METER + HOV BYPASS
                  </text>
                </g>
              </g>
            )}

            {!isMetered && (
              <g
                transform={`translate(${x1 - 22} ${yBase + rampW + 11}) ${s === -1 ? (block.rampSide === 'both' ? 'scale(-1 -1)' : 'scale(1 -1)') : ''}`}
              >
                <text
                  x={0}
                  y={0}
                  textAnchor={s === -1 && block.rampSide === 'both' ? 'start' : 'end'}
                  fill={palette.isTextured ? '#FFFFFF' : '#1A2230'}
                  fontSize={2.4}
                  fontWeight={700}
                  fontFamily="Inter, Arial, sans-serif"
                >
                  {meta.shortLabel}
                </text>
              </g>
            )}
          </g>
        ))}
      </g>,
    ),
  );
}

/**
 * Diverging Diamond Interchange (DDI) — iconic UDOT design (e.g., I-15 / Pioneer Crossing / Bangerter)!
 * Traffic smoothly crosses to opposite side across the central bridge deck between two signalized crossovers,
 * complete with concrete bridge parapets, raised crossover channelizing islands, multi-lane guide lines & pedestrian refuge.
 */
export function renderDdiBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const layout = computeCrossSectionLayout(block.profile);
  const hw = Math.max(24, Math.max(Math.abs(layout.asphaltTop), Math.abs(layout.asphaltBottom)));
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const xCross1 = -block.length * 0.28;
  const xCross2 = block.length * 0.28;
  const k = `ddi-${block.id}`;

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  // Outer sidewalk envelope + bridge parapets
  buckets.curbs.push(
    wrap(
      `${k}-sw`,
      <g>
        <rect
          x={x0}
          y={-(hw + 6)}
          width={block.length}
          height={(hw + 6) * 2}
          fill={palette.sidewalk}
          stroke={palette.curbLine}
          strokeWidth={0.22}
        />
        {/* Concrete overpass bridge parapets along central span */}
        <rect x={xCross1 + 6} y={-(hw + 2.4)} width={xCross2 - xCross1 - 12} height={2.4} fill={UDOT_COLORS.barrierConcrete} stroke="#475569" strokeWidth={0.25} />
        <rect x={xCross1 + 6} y={hw} width={xCross2 - xCross1 - 12} height={2.4} fill={UDOT_COLORS.barrierConcrete} stroke="#475569" strokeWidth={0.25} />
      </g>,
    ),
  );
  buckets.asphalt.push(
    wrap(
      `${k}-asph`,
      <g>
        <rect x={x0} y={-hw} width={block.length} height={hw * 2} fill={palette.asphalt} />
        {/* Bridge deck expansion joints */}
        <line x1={xCross1 + 6} y1={-hw} x2={xCross1 + 6} y2={hw} stroke="#475569" strokeWidth={0.6} />
        <line x1={xCross2 - 6} y1={-hw} x2={xCross2 - 6} y2={hw} stroke="#475569" strokeWidth={0.6} />
        {/* Median raised splitter islands & triangular crossover noses */}
        <rect x={xCross1 + 12} y={-4} width={xCross2 - xCross1 - 24} height={8} fill={palette.grass} stroke={palette.curbLine} strokeWidth={0.35} rx={3} />
        <polygon points={`${x0 + 2},-2.4 ${xCross1 - 12},0 ${x0 + 2},2.4`} fill={palette.medianRaised} stroke={palette.curbLine} strokeWidth={0.25} />
        <polygon points={`${x1 - 2},-2.4 ${xCross2 + 12},0 ${x1 - 2},2.4`} fill={palette.medianRaised} stroke={palette.curbLine} strokeWidth={0.25} />
      </g>,
    ),
  );
  buckets.ramps.push(
    wrap(
      `${k}-dws`,
      <g>
        {/* Central pedestrian refuge path with yellow DWS pads */}
        <rect x={-5} y={-4} width={10} height={8} fill={palette.sidewalk} />
        <DwsPad x={0} y={-3.2} width={8} depth={1.6} color={dwsColor} />
        <DwsPad x={0} y={3.2} width={8} depth={1.6} color={dwsColor} />
      </g>,
    ),
  );

  // Reversed-side crossing paths (EB sweeps to top half across bridge, WB sweeps to bottom half!) + multi-lane white dashes
  buckets.markings.push(
    wrap(
      `${k}-mk`,
      <g fill="none">
        {/* EB yellow inside edge + multi-lane dashed white separator */}
        <path
          d={`M ${x0} 5 C ${xCross1 - 10} 5, ${xCross1 + 10} -5, 0 -5 C ${xCross2 - 10} -5, ${xCross2 + 10} 5, ${x1} 5`}
          stroke={palette.yellow}
          strokeWidth={0.45}
        />
        <path
          d={`M ${x0} 14 C ${xCross1 - 12} 14, ${xCross1 + 12} -14, 0 -14 C ${xCross2 - 12} -14, ${xCross2 + 12} 14, ${x1} 14`}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="6 6"
        />
        {/* WB yellow inside edge + multi-lane dashed white separator */}
        <path
          d={`M ${x0} -5 C ${xCross1 - 10} -5, ${xCross1 + 10} 5, 0 5 C ${xCross2 - 10} 5, ${xCross2 + 10} -5, ${x1} -5`}
          stroke={palette.yellow}
          strokeWidth={0.45}
        />
        <path
          d={`M ${x0} -14 C ${xCross1 - 12} -14, ${xCross1 + 12} 14, 0 14 C ${xCross2 - 12} 14, ${xCross2 + 12} -14, ${x1} -14`}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="6 6"
        />
        {/* Pedestrian crosswalks connecting outer sidewalks to center DDI refuge (MUTCD Fig. 3B-31) */}
        <Crosswalk x={0} y={-(hw + 4) / 2} spanLength={hw - 5} width={7} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={0} y={(hw + 4) / 2} spanLength={hw - 5} width={7} angle={90} style="continental" color={palette.white} />
        {/* Signalized crossover stop bars */}
        <line x1={xCross1 - 11} y1={2.5} x2={xCross1 - 11} y2={hw - 1} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={xCross2 + 11} y1={-hw + 1} x2={xCross2 + 11} y2={-2.5} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={xCross1 + 11} y1={2.5} x2={xCross1 + 11} y2={hw - 1} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={xCross2 - 11} y1={-hw + 1} x2={xCross2 - 11} y2={-2.5} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        {/* Reversed direction arrows on central bridge */}
        <MutcdArrow x={-14} y={-10} angle={0} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={-14} y={-19} angle={0} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={14} y={10} angle={180} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={14} y={19} angle={180} kind="thru" scale={0.68} color={palette.white} />
        <g transform="translate(0 0)">
          <rect x={-9} y={-2.2} width={18} height={4.4} rx={0.9} fill="rgba(26, 34, 48, 0.88)" />
          <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={2.05} fontWeight={800} fontFamily="Inter, Arial, sans-serif" letterSpacing="0.04em">
            UDOT DDI
          </text>
        </g>
      </g>,
    ),
  );
}

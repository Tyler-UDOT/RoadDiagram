import { MUTCD_LINE, UDOT_COLORS } from '../standards/udotMutcd';
import type { IntersectionLegConfig, RoadBlock } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import {
  Crosswalk,
  CurbRamp,
  LightRailTrack,
  MutcdArrow,
  MutcdBikeSymbol,
  MutcdLegend,
} from './symbols';
import type { RenderPalette } from './theme';

interface AxisGeometry {
  lw: number;
  bikeW: number;
  busW: number;
  hasLrt: boolean;
  hasBus: boolean;
  sharedCenterLeftBay: boolean;
  maxLeft: number;
  baseMedHalf: number;
  lrtHalf: number;
  busStart: number;
  busEnd: number;
  thruStart: number;
}

interface LegEdges {
  hasOutBike: boolean;
  hasInBike: boolean;
  hasOutBus: boolean;
  hasInBus: boolean;
  thruEndIn: number;
  thruEndOut: number;
  inMidEdge: number; // midblock curb (no right-turn pocket)
  inBoxEdge: number; // flared curb at intersection box (with right-turn pocket)
  outEdge: number; // tight receiving curb (zero giant shoulder!)
  rtWidth: number;
  swW: number;
}

function getBaseMedianWidth(leg: IntersectionLegConfig): number {
  if (leg.medianType === 'none' || leg.medianType === 'double_yellow') return 0;
  if (leg.medianType === 'twltl' || leg.medianType === 'flex_lane') {
    return Math.max(11, leg.medianWidth || 12);
  }
  return Math.max(4, leg.medianWidth || 6);
}

/**
 * Computes shared axis lateral coordinates so opposing through lanes, median bus lanes,
 * and bike lanes cross the intersection with 0.0 ft lateral offset (UDOT DM 9.1 Note C).
 */
function computeAxisGeometry(
  legA: IntersectionLegConfig,
  legB: IntersectionLegConfig,
  lw: number,
  hasLrt: boolean,
): AxisGeometry {
  const bikeW = MUTCD_LINE.bikeWidthFt; // 6 ft standard (UDOT DM 4.7 Table 1)
  const busW = Math.max(11, lw);
  const hasBus = Boolean((legA.enabled && legA.busLane) || (legB.enabled && legB.busLane));
  const maxLeft = Math.max(
    legA.enabled ? Math.max(0, legA.leftTurnLanes) : 0,
    legB.enabled ? Math.max(0, legB.leftTurnLanes) : 0,
  );
  const baseMedW = Math.max(
    legA.enabled ? getBaseMedianWidth(legA) : 0,
    legB.enabled ? getBaseMedianWidth(legB) : 0,
  );
  const baseMedHalf = baseMedW / 2;

  if (!hasLrt && !hasBus) {
    // Opposing left-turn pockets sit head-to-head in the shared center bay [-thruStart, +thruStart]
    const sharedCenterLeftBay = maxLeft > 0;
    const thruStart = Math.max(baseMedHalf, (maxLeft * lw) / 2);
    return {
      lw,
      bikeW,
      busW,
      hasLrt: false,
      hasBus: false,
      sharedCenterLeftBay,
      maxLeft,
      baseMedHalf,
      lrtHalf: 0,
      busStart: 0,
      busEnd: 0,
      thruStart,
    };
  }

  // Center-running LRT and/or Median Busway: left-turn pockets sit outside the transitway
  const lrtHalf = hasLrt ? Math.max(14, baseMedW) / 2 : baseMedHalf;
  const busStart = lrtHalf;
  const busEnd = lrtHalf + (hasBus ? busW : 0);
  const thruStart = busEnd + maxLeft * lw;
  return {
    lw,
    bikeW,
    busW,
    hasLrt,
    hasBus,
    sharedCenterLeftBay: false,
    maxLeft,
    baseMedHalf,
    lrtHalf,
    busStart,
    busEnd,
    thruStart,
  };
}

function computeLegEdges(
  leg: IntersectionLegConfig,
  oppLeg: IntersectionLegConfig,
  axis: AxisGeometry,
): LegEdges {
  const hasInBike = Boolean(leg.enabled && leg.bikeLane);
  const hasOutBike = Boolean(leg.enabled && (leg.bikeLane || (oppLeg.enabled && oppLeg.bikeLane)));
  const hasInBus = Boolean(leg.enabled && leg.busLane);
  const hasOutBus = Boolean(leg.enabled && oppLeg.enabled && oppLeg.busLane);

  const thruEndIn = axis.thruStart + Math.max(1, leg.lanesIn) * axis.lw;
  const thruEndOut = axis.thruStart + Math.max(1, leg.lanesOut) * axis.lw;
  const inMidEdge = thruEndIn + (hasInBike ? axis.bikeW : 0);
  const rtWidth = Math.max(0, leg.rightTurnLanes) * axis.lw;
  const inBoxEdge = inMidEdge + rtWidth;
  const outEdge = thruEndOut + (hasOutBike ? axis.bikeW : 0);
  const swW = Math.max(0, leg.sidewalkWidth || 6);

  return {
    hasOutBike,
    hasInBike,
    hasOutBus,
    hasInBus,
    thruEndIn,
    thruEndOut,
    inMidEdge,
    inBoxEdge,
    outEdge,
    rtWidth,
    swW,
  };
}

function defaultLeg(lanesIn = 2, lanesOut = 2, bike = false, bus = false): IntersectionLegConfig {
  return {
    enabled: true,
    lanesIn,
    lanesOut,
    leftTurnLanes: 1,
    rightTurnLanes: 0,
    busLane: bus,
    busRedPaint: true,
    bikeLane: bike,
    bikeGreenPaint: true,
    bikeTreatment: bike ? 'keyhole_pocket' : 'none',
    twoStageBikeBox: false,
    medianType: 'double_yellow',
    medianWidth: 0,
    crosswalkStyle: 'continental',
    hasCrosswalk: true,
    sidewalkWidth: 6,
    multipurposeTrail: false,
    curbRadiusFt: 14,
    lightRail: false,
  };
}

/**
 * Computes finite right-turn pocket x-stations in local leg coordinates
 * (xOuter = -halfLen -> xStop -> xBox = -boxDist).
 * Extending block.length extends the normal midblock street upstream of xRtTaperStart
 * and NEVER stretches the turn pocket.
 */
function computeRightPocketStations(
  leg: IntersectionLegConfig,
  xOuter: number,
  xStop: number,
): { hasPocket: boolean; xTaperStart: number; xGapStart: number; xSolidStart: number } {
  if (leg.rightTurnLanes <= 0) {
    return { hasPocket: false, xTaperStart: xStop, xGapStart: xStop, xSolidStart: xStop };
  }
  const avail = Math.max(0, xStop - xOuter);
  if (avail < 10) {
    return { hasPocket: true, xTaperStart: xOuter, xGapStart: xOuter, xSolidStart: xOuter };
  }
  const maxStorage = Math.min(Math.max(20, leg.turnBayLengthFt ?? 36), 44);
  const storageLen = Math.min(avail * 0.56, maxStorage);
  const remAfterStorage = Math.max(0, avail - storageLen);
  const gapLen = Math.min(remAfterStorage * 0.48, 16);
  const remAfterGap = Math.max(0, remAfterStorage - gapLen);
  const taperLen = Math.min(remAfterGap, 18);

  const xSolidStart = xStop - storageLen;
  const xGapStart = xSolidStart - gapLen;
  const xTaperStart = xGapStart - taperLen;
  return { hasPocket: true, xTaperStart, xGapStart, xSolidStart };
}

/**
 * Builds a single-leg flared polygon in local leg coords (xOuter..xEnd),
 * expanding laterally by `pad` outside both curb edges.
 */
function buildFlaredLegPolygon(
  xOuter: number,
  xEnd: number,
  outEdge: number,
  inMidEdge: number,
  inBoxEdge: number,
  hasPocket: boolean,
  xTaperStart: number,
  xGapStart: number,
  pad: number,
): string {
  const yTop = -(outEdge + pad);
  const yBotMid = inMidEdge + pad;
  const yBotBox = inBoxEdge + pad;
  if (!hasPocket || inBoxEdge <= inMidEdge + 0.05 || xTaperStart >= xEnd - 0.5) {
    return `${xOuter},${yTop} ${xEnd},${yTop} ${xEnd},${yBotBox} ${xOuter},${yBotBox}`;
  }
  const xt0 = Math.max(xOuter, xTaperStart);
  const xt1 = Math.max(xt0, Math.min(xEnd, xGapStart));
  return [
    `${xOuter},${yTop}`,
    `${xEnd},${yTop}`,
    `${xEnd},${yBotBox}`,
    `${xt1},${yBotBox}`,
    `${xt0},${yBotMid}`,
    `${xOuter},${yBotMid}`,
  ].join(' ');
}

export function renderIntersectionBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const isT = block.type === 'intersection_t';
  const branchSide = block.tBranchSide ?? 'south';
  const lw = Math.max(10, Math.min(12, block.profile.laneWidth || 12));
  const halfLen = block.length / 2;
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const rampType = block.rampType ?? 'perpendicular_dual';
  const k = `int-${block.id}`;

  const westLeg =
    block.legs?.west ??
    defaultLeg(
      block.profile.bottom.lanes,
      block.profile.top.lanes,
      block.profile.bottom.bikeLane,
      block.profile.bottom.busLane,
    );
  const eastLeg =
    block.legs?.east ??
    defaultLeg(
      block.profile.top.lanes,
      block.profile.bottom.lanes,
      block.profile.top.bikeLane,
      block.profile.top.busLane,
    );
  const northLeg: IntersectionLegConfig = {
    ...(block.legs?.north ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'north',
  };
  const southLeg: IntersectionLegConfig = {
    ...(block.legs?.south ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'south',
  };

  const lrtAxis = block.lightRailAxis ?? 'ew';
  const hasEwLrt = Boolean((block.profile.lightRail && lrtAxis === 'ew') || westLeg.lightRail || eastLeg.lightRail);
  const hasNsLrt = Boolean((block.profile.lightRail && lrtAxis === 'ns') || northLeg.lightRail || southLeg.lightRail);

  const ewAxis = computeAxisGeometry(westLeg, eastLeg, lw, hasEwLrt);
  const nsAxis = computeAxisGeometry(northLeg, southLeg, lw, hasNsLrt);

  const westEdges = computeLegEdges(westLeg, eastLeg, ewAxis);
  const eastEdges = computeLegEdges(eastLeg, westLeg, ewAxis);
  const northEdges = computeLegEdges(northLeg, southLeg, nsAxis);
  const southEdges = computeLegEdges(southLeg, northLeg, nsAxis);

  // Tight asymmetric intersection box bounds (no oversized empty shoulders!)
  const boxW = Math.max(
    northLeg.enabled ? northEdges.inBoxEdge : 0,
    southLeg.enabled ? southEdges.outEdge : 0,
    12,
  );
  const boxE = Math.max(
    northLeg.enabled ? northEdges.outEdge : 0,
    southLeg.enabled ? southEdges.inBoxEdge : 0,
    12,
  );
  const boxN = Math.max(westEdges.outEdge, eastEdges.inBoxEdge, 12);
  const boxS = Math.max(westEdges.inBoxEdge, eastEdges.outEdge, 12);

  const curbW = MUTCD_LINE.curbGutterPanFt;
  const maxSw = Math.max(westEdges.swW, eastEdges.swW, northEdges.swW, southEdges.swW, 6);
  const skewOffset = (block.skewAngleDeg ?? 90) - 90;

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  // Precompute crosswalk/stop/pocket stations for each leg so asphalt, curb, sidewalk, and markings share exact coordinates
  type LegKey = 'west' | 'east' | 'north' | 'south';
  interface LegSpec {
    name: LegKey;
    leg: IntersectionLegConfig;
    oppLeg: IntersectionLegConfig;
    axis: AxisGeometry;
    edges: LegEdges;
    angle: number;
    boxDist: number;
    xOuter: number;
    xBox: number;
    xwW: number;
    xCross: number;
    xCrossBack: number;
    xStop: number;
    rt: { hasPocket: boolean; xTaperStart: number; xGapStart: number; xSolidStart: number };
  }

  const buildLegSpec = (
    name: LegKey,
    leg: IntersectionLegConfig,
    oppLeg: IntersectionLegConfig,
    axis: AxisGeometry,
    edges: LegEdges,
    baseAngle: number,
    boxDist: number,
  ): LegSpec => {
    const angle = name === 'north' || name === 'south' ? baseAngle + skewOffset : baseAngle;
    const xOuter = -halfLen;
    const xBox = -boxDist;
    const armLen = Math.max(0, xBox - xOuter);
    const xwW = Math.min(MUTCD_LINE.crosswalkWidthFt, Math.max(5.5, armLen - 0.8));
    const xCross = Math.max(xOuter + xwW / 2 + 0.3, xBox - xwW / 2 - 0.8);
    const xCrossBack = xCross - xwW / 2 - 0.6;
    const xStop = Math.max(xOuter + 3, xCross - xwW / 2 - MUTCD_LINE.stopBarSetbackFt);
    const rt = computeRightPocketStations(leg, xOuter, xStop);
    return { name, leg, oppLeg, axis, edges, angle, boxDist, xOuter, xBox, xwW, xCross, xCrossBack, xStop, rt };
  };

  const legSpecs: LegSpec[] = [
    buildLegSpec('west', westLeg, eastLeg, ewAxis, westEdges, 0, boxW + 3),
    buildLegSpec('east', eastLeg, westLeg, ewAxis, eastEdges, 180, boxE + 3),
    buildLegSpec('north', northLeg, southLeg, nsAxis, northEdges, 90, boxN + 3),
    buildLegSpec('south', southLeg, northLeg, nsAxis, southEdges, 270, boxS + 3),
  ];

  // 1. Per-leg flared Sidewalk & Curb backing polygons + Center Box backing
  const swShapes: React.ReactNode[] = [];
  const curbShapes: React.ReactNode[] = [];
  const asphShapes: React.ReactNode[] = [];

  // Center box backing for sidewalk, curb, and asphalt
  const boxPadSw = curbW + maxSw;
  swShapes.push(
    <rect
      key="box-sw"
      x={-(boxW + boxPadSw)}
      y={-(boxN + boxPadSw)}
      width={boxW + boxE + boxPadSw * 2}
      height={boxN + boxS + boxPadSw * 2}
    />,
  );
  curbShapes.push(
    <rect
      key="box-curb"
      x={-(boxW + curbW)}
      y={-(boxN + curbW)}
      width={boxW + boxE + curbW * 2}
      height={boxN + boxS + curbW * 2}
    />,
  );
  asphShapes.push(
    <rect key="box-asph" x={-boxW} y={-boxN} width={boxW + boxE} height={boxN + boxS} fill={palette.asphalt} />,
  );

  for (const s of legSpecs) {
    if (!s.leg.enabled) continue;
    const xEnd = 0; // overlap cleanly into center box
    const swPoly = buildFlaredLegPolygon(
      s.xOuter,
      xEnd,
      s.edges.outEdge,
      s.edges.inMidEdge,
      s.edges.inBoxEdge,
      s.rt.hasPocket,
      s.rt.xTaperStart,
      s.rt.xGapStart,
      curbW + s.edges.swW,
    );
    const curbPoly = buildFlaredLegPolygon(
      s.xOuter,
      xEnd,
      s.edges.outEdge,
      s.edges.inMidEdge,
      s.edges.inBoxEdge,
      s.rt.hasPocket,
      s.rt.xTaperStart,
      s.rt.xGapStart,
      curbW,
    );
    const asphPoly = buildFlaredLegPolygon(
      s.xOuter,
      xEnd,
      s.edges.outEdge,
      s.edges.inMidEdge,
      s.edges.inBoxEdge,
      s.rt.hasPocket,
      s.rt.xTaperStart,
      s.rt.xGapStart,
      0,
    );

    swShapes.push(<polygon key={`sw-${s.name}`} points={swPoly} transform={`rotate(${s.angle})`} />);
    curbShapes.push(<polygon key={`cb-${s.name}`} points={curbPoly} transform={`rotate(${s.angle})`} />);
    asphShapes.push(
      <polygon key={`as-${s.name}`} points={asphPoly} fill={palette.asphalt} transform={`rotate(${s.angle})`} />,
    );
  }

  buckets.curbs.push(
    wrap(
      `${k}-sw-base`,
      <g>
        <g fill={palette.sidewalk} stroke={palette.curbLine} strokeWidth={0.18}>
          {swShapes}
        </g>
        <g fill={palette.curb} stroke={palette.curbLine} strokeWidth={0.16}>
          {curbShapes}
        </g>
      </g>,
    ),
  );

  // 2. Rounded Corner Curb Returns (tight to each corner's exact meeting edges!) + ADA Curb Ramps
  const cornerFillets: React.ReactNode[] = [];
  const corners = [
    {
      id: 'nw',
      cx: -northEdges.inBoxEdge,
      cy: -westEdges.outEdge,
      sx: -1 as const,
      sy: -1 as const,
      en: northLeg.enabled,
    },
    {
      id: 'ne',
      cx: northEdges.outEdge,
      cy: -eastEdges.inBoxEdge,
      sx: 1 as const,
      sy: -1 as const,
      en: northLeg.enabled,
    },
    {
      id: 'sw',
      cx: -southEdges.outEdge,
      cy: westEdges.inBoxEdge,
      sx: -1 as const,
      sy: 1 as const,
      en: southLeg.enabled,
    },
    {
      id: 'se',
      cx: southEdges.inBoxEdge,
      cy: eastEdges.outEdge,
      sx: 1 as const,
      sy: 1 as const,
      en: southLeg.enabled,
    },
  ];

  for (const c of corners) {
    if (!c.en) continue;
    const maxR = Math.max(4, Math.min(12, halfLen - Math.abs(c.cx) - 4, halfLen - Math.abs(c.cy) - 4));
    const r = maxR;
    const sweep = c.sx * c.sy > 0 ? 1 : 0;
    cornerFillets.push(
      <path
        key={`fillet-${c.id}`}
        d={`M ${c.cx} ${c.cy} L ${c.cx + c.sx * r} ${c.cy} A ${r} ${r} 0 0 ${sweep} ${c.cx} ${c.cy + c.sy * r} Z`}
        fill={palette.asphalt}
      />,
      <path
        key={`fillet-curb-${c.id}`}
        d={`M ${c.cx + c.sx * r} ${c.cy} A ${r} ${r} 0 0 ${sweep} ${c.cx} ${c.cy + c.sy * r}`}
        fill="none"
        stroke={palette.curbLine}
        strokeWidth={0.45}
      />,
    );

    if (rampType === 'diagonal_apex') {
      const ang = Math.atan2(-c.sy, -c.sx) * (180 / Math.PI) - 90;
      buckets.ramps.push(
        wrap(
          `${k}-rmp-d-${c.id}`,
          <CurbRamp
            x={c.cx + c.sx * (r * 0.36)}
            y={c.cy + c.sy * (r * 0.36)}
            angle={ang}
            rampType="diagonal_apex"
            dwsColor={dwsColor}
            width={4.6}
            depth={4.6}
          />,
        ),
      );
    }
  }

  buckets.asphalt.push(
    wrap(
      `${k}-asph`,
      <g>
        {asphShapes}
        {cornerFillets}
      </g>,
    ),
  );

  // 3. Center Box Median Busway Extension Guides (connects opposing median bus lanes straight through!)
  if (ewAxis.hasBus) {
    const bw = ewAxis.busW;
    const yIn = ewAxis.busStart + bw / 2;
    const yOut = -(ewAxis.busStart + bw / 2);
    const showRed = westLeg.busRedPaint || eastLeg.busRedPaint;
    if (showRed) {
      buckets.colored.push(
        wrap(
          `${k}-ew-bus-box`,
          <g stroke={palette.busRed} strokeWidth={bw * 0.86} strokeDasharray="3.5 3.5" opacity={0.62}>
            {westLeg.busLane && <line x1={-boxW - 2} y1={yIn} x2={boxE + 2} y2={yIn} />}
            {eastLeg.busLane && <line x1={-boxW - 2} y1={yOut} x2={boxE + 2} y2={yOut} />}
          </g>,
        ),
      );
    }
  }
  if (nsAxis.hasBus && (northLeg.enabled || southLeg.enabled)) {
    const bw = nsAxis.busW;
    const yIn = nsAxis.busStart + bw / 2;
    const yOut = -(nsAxis.busStart + bw / 2);
    const showRed = northLeg.busRedPaint || southLeg.busRedPaint;
    if (showRed) {
      buckets.colored.push(
        wrap(
          `${k}-ns-bus-box`,
          <g
            transform={`rotate(${90 + skewOffset})`}
            stroke={palette.busRed}
            strokeWidth={bw * 0.86}
            strokeDasharray="3.5 3.5"
            opacity={0.62}
          >
            {northLeg.enabled && northLeg.busLane && <line x1={-boxN - 2} y1={yIn} x2={boxS + 2} y2={yIn} />}
            {southLeg.enabled && southLeg.busLane && <line x1={-boxN - 2} y1={yOut} x2={boxS + 2} y2={yOut} />}
          </g>,
        ),
      );
    }
  }

  // 4. Render each leg's lanes, finite turn pockets, median busway, straight bike lane, crosswalk, ramps & markings
  for (const spec of legSpecs) {
    const { name, leg, oppLeg, axis, edges, angle, xOuter, xBox, xwW, xCross, xCrossBack, xStop, rt } = spec;
    if (!leg.enabled) continue;
    const armLen = xBox - xOuter;
    if (armLen < 1) continue;

    const mk: React.ReactNode[] = [];
    const col: React.ReactNode[] = [];
    const rmp: React.ReactNode[] = [];

    const availUpstream = Math.max(0, xStop - xOuter);

    // 4a. Crosswalk spanning strictly from this leg's outbound curb to inbound curb (UDOT DM 9.3)
    if (leg.hasCrosswalk) {
      const spanLen = Math.max(6, edges.outEdge + edges.inBoxEdge - 1.2);
      const yMid = (edges.inBoxEdge - edges.outEdge) / 2;
      mk.push(
        <Crosswalk
          key="xw"
          x={xCross}
          y={yMid}
          spanLength={spanLen}
          width={xwW}
          angle={90}
          style={leg.crosswalkStyle}
          color={palette.white}
        />,
      );

      // Perpendicular / Parallel ADA Curb Ramps centered strictly inside the crosswalk (UDOT DM 9.3)
      if (rampType !== 'diagonal_apex') {
        buckets.ramps.push(
          wrap(
            `${k}-rmp-leg-${name}`,
            <g transform={`rotate(${angle})`}>
              <CurbRamp
                x={xCross}
                y={-edges.outEdge - curbW * 0.25}
                angle={0}
                rampType={rampType}
                dwsColor={dwsColor}
                width={5.0}
                depth={4.5}
              />
              <CurbRamp
                x={xCross}
                y={edges.inBoxEdge + curbW * 0.25}
                angle={180}
                rampType={rampType}
                dwsColor={dwsColor}
                width={5.0}
                depth={4.5}
              />
            </g>,
          ),
        );
      }
    }

    // 4b. Finite Left-Turn Pocket & Center Median Geometry (UDOT DM 9.1)
    const hasLeftPocket = leg.leftTurnLanes > 0;
    const leftStorageLen = Math.min(availUpstream * 0.58, Math.min(Math.max(20, leg.turnBayLengthFt ?? 40), 46));
    const leftTaperLen = Math.min(Math.max(0, availUpstream - leftStorageLen), 18);
    const xLtSolidStart = xStop - leftStorageLen;
    const xLtTaperStart = xLtSolidStart - leftTaperLen;

    // Inbound Left-Turn Bay Y-Coordinates:
    // - Shared center bay (no LRT/bus): occupies [-axis.thruStart, +axis.thruStart] when leftTurnLanes === maxLeft,
    //   or [axis.thruStart - leg.leftTurnLanes * lw, axis.thruStart] anchored cleanly against inbound through lanes!
    // - Outside LRT/bus: occupies [axis.busEnd, axis.busEnd + leg.leftTurnLanes * lw].
    const leftY1 = axis.thruStart;
    const leftY0 = axis.sharedCenterLeftBay
      ? axis.thruStart - leg.leftTurnLanes * axis.lw
      : axis.busEnd;

    // Centerline / Median rendering
    if (axis.hasLrt) {
      mk.push(
        <g key="med-lrt" stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={xOuter} y1={-axis.lrtHalf} x2={xCrossBack} y2={-axis.lrtHalf} />
          <line x1={xOuter} y1={axis.lrtHalf} x2={xStop} y2={axis.lrtHalf} />
        </g>,
      );
    } else if (axis.hasBus) {
      // Double yellow centerline dividing opposing median busways
      if (axis.lrtHalf > 1.5 && leg.medianType === 'raised') {
        rmp.push(
          <rect
            key="med-bus-r"
            x={xOuter}
            y={-axis.lrtHalf}
            width={Math.max(0, xStop - xOuter - 1)}
            height={axis.lrtHalf * 2}
            fill={palette.medianRaised}
            stroke={palette.curbLine}
            strokeWidth={0.2}
          />,
        );
      } else {
        mk.push(
          <g key="med-bus-dy" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
            <line x1={xOuter} y1={-0.34} x2={xCrossBack} y2={-0.34} />
            <line x1={xOuter} y1={0.34} x2={xCrossBack} y2={0.34} />
          </g>,
        );
      }
      // If opposing leg has left-turn pocket outside busway, shade receiving median shadow so through lanes align 0.0 ft
      if (axis.maxLeft > 0) {
        const shadowW = axis.thruStart - axis.busEnd;
        const shadowSpan = Math.max(0, xCrossBack - xOuter);
        if (shadowW > 0.5 && shadowSpan > 2) {
          mk.push(
            <g key="bus-out-shadow" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
              <line x1={xOuter} y1={-axis.busEnd} x2={xCrossBack} y2={-axis.busEnd} />
              <line x1={xOuter} y1={-axis.thruStart} x2={xCrossBack} y2={-axis.thruStart} />
            </g>,
          );
        }
      }
    } else if (axis.sharedCenterLeftBay) {
      // Standard arterial with shared head-to-head center bay [-thruStart, +thruStart]
      const bayTop = -axis.thruStart;
      const bayBot = axis.thruStart;
      if (hasLeftPocket) {
        // Yellow double-line separating left-turn pocket from opposing outbound traffic along y = leftY0
        const ySep = leftY0;
        mk.push(
          <g key="lt-yel-sep" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
            <line x1={xLtSolidStart} y1={ySep - 0.34} x2={xStop} y2={ySep - 0.34} />
            <line x1={xLtSolidStart} y1={ySep + 0.34} x2={xStop} y2={ySep + 0.34} />
          </g>,
        );
        // Taper opening from xLtTaperStart to xLtSolidStart (diagonal bay taper line)
        if (leftTaperLen > 1) {
          mk.push(
            <g key="lt-taper" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
              <line x1={xLtTaperStart} y1={bayBot} x2={xLtSolidStart} y2={ySep} />
              <line x1={xLtTaperStart} y1={bayTop} x2={xLtSolidStart} y2={bayTop} />
            </g>,
          );
        }
        // Upstream of left-turn taper: normal midblock median (TWLTL, raised, or painted yellow median)
        const upSpan = xLtTaperStart - xOuter;
        if (upSpan > 1) {
          if (leg.medianType === 'raised') {
            rmp.push(
              <rect
                key="lt-up-raised"
                x={xOuter}
                y={bayTop + 0.4}
                width={upSpan}
                height={bayBot - bayTop - 0.8}
                fill={palette.medianRaised}
                stroke={palette.curbLine}
                strokeWidth={0.2}
              />,
            );
          } else if (leg.medianType === 'twltl' || leg.medianType === 'flex_lane') {
            const isFlex = leg.medianType === 'flex_lane';
            mk.push(
              <g key="lt-up-twltl" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
                <line x1={xOuter} y1={bayTop} x2={xLtTaperStart} y2={bayTop} strokeDasharray={isFlex ? '8 10' : undefined} />
                <line x1={xOuter} y1={bayTop + 0.7} x2={xLtTaperStart} y2={bayTop + 0.7} strokeDasharray="8 10" />
                <line x1={xOuter} y1={bayBot} x2={xLtTaperStart} y2={bayBot} strokeDasharray={isFlex ? '8 10' : undefined} />
                <line x1={xOuter} y1={bayBot - 0.7} x2={xLtTaperStart} y2={bayBot - 0.7} strokeDasharray="8 10" />
              </g>,
            );
          } else {
            // Painted yellow diagonal hatched median upstream of finite left-turn pocket
            const hatches: React.ReactNode[] = [];
            for (let hx = xOuter + 3; hx < xLtTaperStart - 2; hx += 6) {
              hatches.push(
                <line
                  key={`mh-${hx}`}
                  x1={hx}
                  y1={bayTop + 0.4}
                  x2={Math.min(xLtTaperStart, hx + 4)}
                  y2={bayBot - 0.4}
                  stroke={palette.yellow}
                  strokeWidth={0.38}
                  opacity={0.78}
                />,
              );
            }
            mk.push(
              <g key="lt-up-painted">
                <line x1={xOuter} y1={bayTop} x2={xLtTaperStart} y2={bayTop} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
                <line x1={xOuter} y1={bayBot} x2={xLtTaperStart} y2={bayBot} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
                {hatches}
              </g>,
            );
          }
        }
      } else {
        // Opposing leg has a left-turn pocket, this leg does not -> painted/raised median shadow across [-thruStart, +thruStart]
        const span = Math.max(0, xCrossBack - xOuter);
        if (leg.medianType === 'raised' && span > 2) {
          rmp.push(
            <rect
              key="med-shadow-r"
              x={xOuter}
              y={bayTop + 0.4}
              width={span}
              height={bayBot - bayTop - 0.8}
              fill={palette.medianRaised}
              stroke={palette.curbLine}
              strokeWidth={0.2}
            />,
          );
        } else if (span > 2) {
          const hatches: React.ReactNode[] = [];
          for (let hx = xOuter + 3; hx < xCrossBack - 2; hx += 6) {
            hatches.push(
              <line
                key={`sh-${hx}`}
                x1={hx}
                y1={bayTop + 0.4}
                x2={Math.min(xCrossBack, hx + 4)}
                y2={bayBot - 0.4}
                stroke={palette.yellow}
                strokeWidth={0.38}
                opacity={0.75}
              />,
            );
          }
          mk.push(
            <g key="med-shadow-p">
              <line x1={xOuter} y1={bayTop} x2={xCrossBack} y2={bayTop} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
              <line x1={xOuter} y1={bayBot} x2={xCrossBack} y2={bayBot} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
              {hatches}
            </g>,
          );
        }
      }
    } else {
      // No left-turn pockets, no LRT, no busway -> standard centerline / median
      if (axis.baseMedHalf > 0.1 && leg.medianType === 'raised') {
        rmp.push(
          <rect
            key="med-r"
            x={xOuter}
            y={-axis.baseMedHalf}
            width={Math.max(0, xStop - xOuter - 2)}
            height={axis.baseMedHalf * 2}
            fill={palette.medianRaised}
            stroke={palette.curbLine}
            strokeWidth={0.2}
          />,
        );
      } else if (axis.baseMedHalf > 0.1 && (leg.medianType === 'twltl' || leg.medianType === 'flex_lane')) {
        const isFlex = leg.medianType === 'flex_lane';
        mk.push(
          <g key="med-tw" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
            <line x1={xOuter} y1={-axis.baseMedHalf} x2={xStop - 1} y2={-axis.baseMedHalf} strokeDasharray={isFlex ? '8 10' : undefined} />
            <line x1={xOuter} y1={-axis.baseMedHalf + 0.7} x2={xStop - 1} y2={-axis.baseMedHalf + 0.7} strokeDasharray="8 10" />
            <line x1={xOuter} y1={axis.baseMedHalf} x2={xStop - 1} y2={axis.baseMedHalf} strokeDasharray={isFlex ? '8 10' : undefined} />
            <line x1={xOuter} y1={axis.baseMedHalf - 0.7} x2={xStop - 1} y2={axis.baseMedHalf - 0.7} strokeDasharray="8 10" />
          </g>,
        );
      } else if (axis.baseMedHalf > 0.1) {
        mk.push(
          <g key="med-p" stroke={palette.yellow} strokeWidth={0.35}>
            <line x1={xOuter} y1={-axis.baseMedHalf} x2={xStop - 1} y2={-axis.baseMedHalf} />
            <line x1={xOuter} y1={axis.baseMedHalf} x2={xStop - 1} y2={axis.baseMedHalf} />
          </g>,
        );
      } else {
        mk.push(
          <g key="cl-dy" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
            <line x1={xOuter} y1={-0.34} x2={xCrossBack} y2={-0.34} />
            <line x1={xOuter} y1={0.34} x2={xCrossBack} y2={0.34} />
          </g>,
        );
      }
    }

    // 4c. Inbound Median Bus Lane (CENTER MEDIAN — NOT shoulder!)
    if (edges.hasInBus) {
      const y0 = axis.busStart;
      const y1 = axis.busEnd;
      const ym = (y0 + y1) / 2;
      const bh = y1 - y0;
      const busSpan = Math.max(0, xStop - xOuter);
      if (leg.busRedPaint && busSpan > 1) {
        col.push(
          <rect key="in-bus-red" x={xOuter} y={y0} width={busSpan} height={bh} fill={palette.busRed} opacity={0.86} />,
        );
      }
      mk.push(
        <line
          key="in-bus-sep"
          x1={xOuter}
          y1={y1}
          x2={xStop - 0.6}
          y2={y1}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
        />,
      );
      if (busSpan >= 16) {
        mk.push(
          <MutcdLegend
            key="in-bus-lbl"
            x={xOuter + busSpan * 0.5}
            y={ym}
            angle={0}
            text="BUS ONLY"
            fontSize={Math.min(2.4, busSpan * 0.11)}
            color={palette.white}
          />,
        );
      }
    }

    // 4d. Outbound Receiving Median Bus Lane (CENTER MEDIAN — aligned 0.0 ft with opposing inbound bus lane!)
    if (edges.hasOutBus) {
      const y0 = -axis.busEnd;
      const y1 = -axis.busStart;
      const ym = (y0 + y1) / 2;
      const bh = y1 - y0;
      const busSpan = Math.max(0, xCrossBack - xOuter);
      if (oppLeg.busRedPaint && busSpan > 1) {
        col.push(
          <rect key="out-bus-red" x={xOuter} y={y0} width={busSpan} height={bh} fill={palette.busRed} opacity={0.84} />,
        );
      }
      mk.push(
        <line
          key="out-bus-sep"
          x1={xOuter}
          y1={y0}
          x2={xCrossBack}
          y2={y0}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
        />,
      );
      if (busSpan >= 16) {
        mk.push(
          <MutcdLegend
            key="out-bus-lbl"
            x={xOuter + busSpan * 0.5}
            y={ym}
            angle={180}
            text="BUS ONLY"
            fontSize={Math.min(2.3, busSpan * 0.11)}
            color={palette.white}
          />,
        );
      }
    }

    // 4e. Inbound Left-Turn Pocket Markings (8" SWL + 2 arrows, NO "ONLY" per UDOT DM 9.2 Note C)
    if (hasLeftPocket) {
      // 8" solid white line separating left-turn pocket from leftmost through lane
      mk.push(
        <line
          key="lt-swl"
          x1={xLtSolidStart}
          y1={leftY1}
          x2={xStop - 0.6}
          y2={leftY1}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
        />,
      );
      for (let i = 0; i < leg.leftTurnLanes; i++) {
        const y0 = leftY0 + i * axis.lw;
        const ym = y0 + axis.lw / 2;
        if (i > 0) {
          mk.push(
            <line
              key={`lt-div-${i}`}
              x1={xLtSolidStart}
              y1={y0}
              x2={xStop - 0.6}
              y2={y0}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
              strokeDasharray="10 12"
            />,
          );
        }
        // UDOT DM 9.2 Note C: 2 turn arrows in non-mandatory turn pocket, NO "ONLY"
        const ar1 = xStop - 7.5;
        if (ar1 > xLtSolidStart + 2) {
          mk.push(<MutcdArrow key={`lt-ar1-${i}`} x={ar1} y={ym} angle={0} kind="left" scale={0.78} color={palette.white} />);
        }
        const ar2 = xStop - Math.min(26, leftStorageLen * 0.72);
        if (leftStorageLen >= 22 && ar2 > xLtSolidStart + 3 && ar1 - ar2 >= 11) {
          mk.push(<MutcdArrow key={`lt-ar2-${i}`} x={ar2} y={ym} angle={0} kind="left" scale={0.78} color={palette.white} />);
        }
      }
      // Dual Left-Turn Dotted Turning Guide Arc (MUTCD Sec. 3B.08)
      if (leg.leftTurnLanes >= 2) {
        const divY = leftY0 + axis.lw;
        const targetX = -axis.lw;
        const targetY = -(name === 'west' || name === 'east' ? boxN : boxW);
        mk.push(
          <path
            key="dual-left-guide"
            d={`M ${xBox} ${divY.toFixed(2)} Q ${targetX.toFixed(2)} ${divY.toFixed(2)} ${targetX.toFixed(2)} ${targetY.toFixed(2)}`}
            fill="none"
            stroke={palette.white}
            strokeWidth={0.44}
            strokeDasharray="2 4"
          />,
        );
      }
    }

    // 4f. Inbound Through Lanes (starting at invariant axis.thruStart -> 0.0 ft straight-through alignment!)
    const totalThruIn = Math.max(1, leg.lanesIn);
    for (let i = 0; i < totalThruIn; i++) {
      const y0 = axis.thruStart + i * axis.lw;
      const ym = y0 + axis.lw / 2;
      if (i > 0) {
        mk.push(
          <line
            key={`thru-sep-${i}`}
            x1={xOuter}
            y1={y0}
            x2={xStop - 0.8}
            y2={y0}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.normal4in}
            strokeDasharray="10 12"
          />,
        );
      }
      const arrowX = xStop - 7.5;
      if (arrowX > xOuter + 3) {
        const isLeftmostShared = i === 0 && !hasLeftPocket && totalThruIn > 1;
        const isRightmostShared = i === totalThruIn - 1 && !rt.hasPocket && totalThruIn > 1;
        mk.push(
          <MutcdArrow
            key={`thru-ar-${i}`}
            x={arrowX}
            y={ym}
            angle={0}
            kind={isLeftmostShared ? 'thru_left' : isRightmostShared ? 'thru_right' : 'thru'}
            scale={0.76}
            color={palette.white}
          />,
        );
      }
    }

    // 4g. Straight-Through Inbound Bike Lane (6 ft, UDOT DM 4.7 & DM 9.4)
    if (edges.hasInBike) {
      const y0 = edges.thruEndIn;
      const y1 = y0 + axis.bikeW;
      const ym = (y0 + y1) / 2;
      const span = Math.max(0, xStop - xOuter);

      if (leg.bikeGreenPaint && span > 1) {
        if (rt.hasPocket) {
          // Solid green upstream of weave gap, dashed green across weave gap (DM 9.4), solid green alongside pocket
          if (rt.xGapStart > xOuter) {
            col.push(
              <rect key="bk-in-up" x={xOuter} y={y0} width={rt.xGapStart - xOuter} height={axis.bikeW} fill={palette.bikeGreen} opacity={0.85} />,
            );
          }
          if (rt.xSolidStart > rt.xGapStart) {
            col.push(
              <line
                key="bk-in-gap"
                x1={rt.xGapStart}
                y1={ym}
                x2={rt.xSolidStart}
                y2={ym}
                stroke={palette.bikeGreen}
                strokeWidth={axis.bikeW}
                strokeDasharray="2.8 2.4"
                opacity={0.94}
              />,
            );
          }
          if (xStop > rt.xSolidStart) {
            col.push(
              <rect key="bk-in-pkt" x={rt.xSolidStart} y={y0} width={xStop - rt.xSolidStart} height={axis.bikeW} fill={palette.bikeGreen} opacity={0.85} />,
            );
          }
        } else {
          col.push(
            <rect key="bk-in-full" x={xOuter} y={y0} width={span} height={axis.bikeW} fill={palette.bikeGreen} opacity={0.85} />,
          );
        }
        // Dashed green conflict extension across intersection edge
        col.push(
          <line
            key="bk-in-ext"
            x1={xStop}
            y1={ym}
            x2={xBox + 8}
            y2={ym}
            stroke={palette.bikeGreen}
            strokeWidth={axis.bikeW * 0.82}
            strokeDasharray="2.6 2.8"
            opacity={0.78}
          />,
        );
      }

      // Left edge of bike lane (separating bike lane from rightmost through lane):
      // Solid 6"/8" white upstream & alongside pocket, WIDE DOTTED WHITE across right-turn weave GAP (UDOT DM 9.4)
      if (rt.hasPocket) {
        if (rt.xGapStart > xOuter) {
          mk.push(
            <line key="bk-l-up" x1={xOuter} y1={y0} x2={rt.xGapStart} y2={y0} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
          );
        }
        mk.push(
          <line
            key="bk-l-gap"
            x1={rt.xGapStart}
            y1={y0}
            x2={rt.xSolidStart}
            y2={y0}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
            strokeDasharray="3 6"
          />,
          <line
            key="bk-l-pkt"
            x1={rt.xSolidStart}
            y1={y0}
            x2={xStop - 0.6}
            y2={y0}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
          />,
        );
      } else {
        mk.push(
          <line key="bk-l-full" x1={xOuter} y1={y0} x2={xStop - 0.6} y2={y0} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
        );
      }

      if (span >= 10) {
        mk.push(
          <MutcdBikeSymbol
            key="bk-in-sym"
            x={xOuter + Math.min(span * 0.45, Math.max(6, span - 8))}
            y={ym}
            angle={0}
            scale={0.74}
            color={palette.white}
          />,
        );
      }
    }

    // 4h. Finite Tapered Right-Turn Pocket (UDOT DM 9.1, DM 9.2 Note C, DM 9.4)
    if (rt.hasPocket) {
      const rtY0 = edges.inMidEdge;
      // 8" WIDE SOLID WHITE LINE along right-turn pocket storage + WIDE DOTTED WHITE across weave GAP (DM 9.4)
      mk.push(
        <line
          key="rt-swl"
          x1={rt.xSolidStart}
          y1={rtY0}
          x2={xStop - 0.6}
          y2={rtY0}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
        />,
      );
      if (rt.xSolidStart > rt.xGapStart + 0.5) {
        mk.push(
          <line
            key="rt-gap"
            x1={rt.xGapStart}
            y1={rtY0}
            x2={rt.xSolidStart}
            y2={rtY0}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
            strokeDasharray="3 6"
          />,
        );
      }
      const rtStorageLen = Math.max(0, xStop - rt.xSolidStart);
      for (let i = 0; i < leg.rightTurnLanes; i++) {
        const y0 = rtY0 + i * axis.lw;
        const ym = y0 + axis.lw / 2;
        if (i > 0) {
          mk.push(
            <line
              key={`rt-div-${i}`}
              x1={rt.xSolidStart}
              y1={y0}
              x2={xStop - 0.6}
              y2={y0}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
              strokeDasharray="10 12"
            />,
          );
        }
        // UDOT DM 9.2 Note C: 2 turn arrows in non-mandatory right-turn pocket, NO "ONLY"
        const ar1 = xStop - 7.5;
        if (ar1 > rt.xSolidStart + 2) {
          mk.push(<MutcdArrow key={`rt-ar1-${i}`} x={ar1} y={ym} angle={0} kind="right" scale={0.78} color={palette.white} />);
        }
        const ar2 = xStop - Math.min(25, rtStorageLen * 0.72);
        if (rtStorageLen >= 22 && ar2 > rt.xSolidStart + 3 && ar1 - ar2 >= 11) {
          mk.push(<MutcdArrow key={`rt-ar2-${i}`} x={ar2} y={ym} angle={0} kind="right" scale={0.78} color={palette.white} />);
        }
      }
    }

    // 4i. Inbound Stop Line (UDOT DM 9.2 Note F: 12" with marked crosswalk, 24" at school or unmarked)
    const stopWidth =
      leg.hasCrosswalk && leg.crosswalkStyle !== 'utah_school'
        ? MUTCD_LINE.stopBar12in
        : MUTCD_LINE.stopBar24in;
    const stopY0 = hasLeftPocket
      ? leftY0 + 0.3
      : edges.hasInBus
        ? axis.busStart + 0.3
        : axis.thruStart + 0.3;
    mk.push(
      <line
        key="stop-bar"
        x1={xStop}
        y1={stopY0}
        x2={xStop}
        y2={edges.inBoxEdge - 0.4}
        stroke={palette.white}
        strokeWidth={stopWidth}
      />,
    );

    // 4j. UDOT DM 9.11 Protected Far-Side Two-Stage Left-Turn Bike Box (8' x 8', 8" white border)
    if (leg.bikeLane && leg.twoStageBikeBox) {
      // Far-side protected corner: across the intersection box on the right-hand side ahead of the cross-street crosswalk
      const farBoxX = (name === 'west' ? boxE : name === 'east' ? boxW : name === 'north' ? boxS : boxN) - 9.5;
      const farBoxY = edges.thruEndIn + 0.3;
      col.push(
        <g key="bike-box-dm911">
          <rect
            x={farBoxX}
            y={farBoxY}
            width={8.0}
            height={Math.max(8.0, axis.bikeW)}
            fill={palette.bikeGreen}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
          />
          <MutcdBikeSymbol
            x={farBoxX + 4.0}
            y={farBoxY + 4.2}
            angle={-90}
            scale={0.65}
            color={palette.white}
            withArrow={false}
          />
          <MutcdArrow
            x={farBoxX + 4.0}
            y={farBoxY + 1.5}
            angle={-90}
            kind="thru"
            scale={0.34}
            color={palette.white}
          />
        </g>,
      );
    }

    // 4k. Outbound Receiving Through Lanes (starting at -axis.thruStart -> 0.0 ft offset!)
    const totalThruOut = Math.max(1, leg.lanesOut);
    for (let i = 1; i < totalThruOut; i++) {
      const yLine = -(axis.thruStart + i * axis.lw);
      mk.push(
        <line
          key={`out-sep-${i}`}
          x1={xOuter}
          y1={yLine}
          x2={xCrossBack}
          y2={yLine}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="10 12"
        />,
      );
    }

    // 4l. Outbound Receiving Bike Lane (6 ft, aligned 0.0 ft with opposing inbound bike lane!)
    if (edges.hasOutBike) {
      const yBot = -edges.thruEndOut;
      const yTop = -(edges.thruEndOut + axis.bikeW);
      const bikeSpan = Math.max(0, xCrossBack + 0.6 - xOuter);
      if ((leg.bikeGreenPaint || oppLeg.bikeGreenPaint) && bikeSpan > 1) {
        col.push(
          <rect
            key="out-bike"
            x={xOuter}
            y={yTop}
            width={bikeSpan}
            height={axis.bikeW}
            fill={palette.bikeGreen}
            opacity={0.84}
          />,
        );
      }
      mk.push(
        <line
          key="out-bike-line"
          x1={xOuter}
          y1={yBot}
          x2={xCrossBack + 0.6}
          y2={yBot}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.edge6in}
        />,
      );
      if (bikeSpan >= 10) {
        mk.push(
          <MutcdBikeSymbol
            key="out-bike-sym"
            x={xOuter + Math.min(20, bikeSpan * 0.45)}
            y={(yTop + yBot) / 2}
            angle={180}
            scale={0.74}
            color={palette.white}
          />,
        );
      }
    }

    if (col.length) {
      buckets.colored.push(wrap(`${k}-leg-${name}-col`, <g transform={`rotate(${angle})`}>{col}</g>));
    }
    if (rmp.length) {
      buckets.curbs.push(wrap(`${k}-leg-${name}-rmp`, <g transform={`rotate(${angle})`}>{rmp}</g>));
    }
    if (mk.length) {
      buckets.markings.push(wrap(`${k}-leg-${name}-mk`, <g transform={`rotate(${angle})`}>{mk}</g>));
    }
  }

  // 5. Light Rail straight across EB/WB or NB/SB centerline through intersection box
  if (hasEwLrt) {
    buckets.rail.push(
      wrap(
        `${k}-rail-ew`,
        <LightRailTrack
          x0={-halfLen}
          x1={halfLen}
          yCenter={0}
          dynamicEnvelope={block.profile.lightRailDynamicEnvelope !== false}
          platform={false}
          embedInAsphalt
        />,
      ),
    );
  }
  if (hasNsLrt) {
    buckets.rail.push(
      wrap(
        `${k}-rail-ns`,
        <g transform={`rotate(${90 + skewOffset})`}>
          <LightRailTrack
            x0={northLeg.enabled ? -halfLen : -boxN}
            x1={southLeg.enabled ? halfLen : boxS}
            yCenter={0}
            dynamicEnvelope={block.profile.lightRailDynamicEnvelope !== false}
            platform={false}
            embedInAsphalt
          />
        </g>,
      ),
    );
  }

  // 6. Subtle corner signal poles (aligned tightly to actual corner curb edges)
  if (block.showTrafficSignals !== false) {
    const poles: [number, number, boolean][] = [
      [-northEdges.inBoxEdge - 4.2, -westEdges.outEdge - 4.2, northLeg.enabled],
      [northEdges.outEdge + 4.2, -eastEdges.inBoxEdge - 4.2, northLeg.enabled],
      [-southEdges.outEdge - 4.2, westEdges.inBoxEdge + 4.2, southLeg.enabled],
      [southEdges.inBoxEdge + 4.2, eastEdges.outEdge + 4.2, southLeg.enabled],
    ];
    buckets.annotations.push(
      wrap(
        `${k}-poles`,
        <g fill="#424852" stroke="#1A2230" strokeWidth={0.22}>
          {poles.map(([px, py, en], i) => {
            if (!en) return null;
            return <circle key={i} cx={px} cy={py} r={1.05} fill={UDOT_COLORS.dwsYellow} />;
          })}
        </g>,
      ),
    );
  }
}

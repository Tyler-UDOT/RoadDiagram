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

interface LegGeometry {
  inAsphaltW: number;
  outAsphaltW: number;
  medianW: number;
  halfAsphalt: number;
  leftOffset: number; // negative Y in local leg coords (westward when leg is south)
  rightOffset: number; // positive Y
  sidewalkW: number;
  curbOuterHalf: number;
  totalHalf: number;
  inStart: number; // signed start of inbound lanes
  bikeInW: number;
  busInW: number;
  bikeOutW: number;
  busOutW: number;
}

function getLegGeom(leg: IntersectionLegConfig, lw: number, hasAxisLrt = false, receivingBus = false): LegGeometry {
  const med = hasAxisLrt
    ? Math.max(14, leg.medianWidth || 14)
    : leg.medianType === 'none' || leg.medianType === 'double_yellow'
      ? 0
      : Math.max(leg.medianType === 'twltl' || leg.medianType === 'flex_lane' ? 11 : 4, leg.medianWidth || 6);
  const busInW = leg.busLane ? Math.max(11, lw) : 0;
  const bikeInW = leg.bikeLane ? 5 : 0;
  const busOutW = receivingBus ? Math.max(11, lw) : 0;
  const bikeOutW = leg.bikeLane ? 5 : 0;
  const inLanesW = (leg.lanesIn + leg.leftTurnLanes + leg.rightTurnLanes) * lw;
  const outLanesW = leg.lanesOut * lw;
  const inAsphaltW = inLanesW + busInW + bikeInW;
  const outAsphaltW = outLanesW + busOutW + bikeOutW;
  const halfAsphalt = Math.max(inAsphaltW, outAsphaltW) + med / 2;
  const curb = MUTCD_LINE.curbGutterPanFt;
  const sw = Math.max(0, leg.sidewalkWidth || 6);
  return {
    inAsphaltW,
    outAsphaltW,
    medianW: med,
    halfAsphalt,
    leftOffset: -(outAsphaltW + med / 2),
    rightOffset: inAsphaltW + med / 2,
    sidewalkW: sw,
    curbOuterHalf: halfAsphalt + curb,
    totalHalf: halfAsphalt + curb + sw,
    inStart: med / 2,
    bikeInW,
    busInW,
    bikeOutW,
    busOutW,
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
    curbRadiusFt: 16,
    lightRail: false,
  };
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

  const westLeg = block.legs?.west ?? defaultLeg(block.profile.bottom.lanes, block.profile.top.lanes, block.profile.bottom.bikeLane, block.profile.bottom.busLane);
  const eastLeg = block.legs?.east ?? defaultLeg(block.profile.top.lanes, block.profile.bottom.lanes, block.profile.top.bikeLane, block.profile.top.busLane);
  const northLeg = {
    ...(block.legs?.north ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'north',
  };
  const southLeg = {
    ...(block.legs?.south ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'south',
  };

  const lrtAxis = block.lightRailAxis ?? 'ew';
  const hasEwLrt = Boolean((block.profile.lightRail && lrtAxis === 'ew') || westLeg.lightRail || eastLeg.lightRail);
  const hasNsLrt = Boolean((block.profile.lightRail && lrtAxis === 'ns') || northLeg.lightRail || southLeg.lightRail);

  const westGeom = getLegGeom(westLeg, lw, hasEwLrt, eastLeg.enabled && eastLeg.busLane);
  const eastGeom = getLegGeom(eastLeg, lw, hasEwLrt, westLeg.enabled && westLeg.busLane);
  const northGeom = getLegGeom(northLeg, lw, hasNsLrt, southLeg.enabled && southLeg.busLane);
  const southGeom = getLegGeom(southLeg, lw, hasNsLrt, northLeg.enabled && northLeg.busLane);

  // Match west/east port outer bounds cleanly to cross-section half widths
  const ewHalf = Math.max(westGeom.halfAsphalt, eastGeom.halfAsphalt);
  const nsHalf = Math.max(
    northLeg.enabled ? northGeom.halfAsphalt : 0,
    southLeg.enabled ? southGeom.halfAsphalt : 0,
  );
  const boxX = nsHalf + 4;
  const boxY = ewHalf + 4;
  const curbW = MUTCD_LINE.curbGutterPanFt;
  const swW = Math.max(westLeg.sidewalkWidth, eastLeg.sidewalkWidth, 6);

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  // 1. Concrete sidewalk backing pad around intersection box & arms
  const cornerR = 14;
  buckets.curbs.push(
    wrap(
      `${k}-sw-base`,
      <g fill={palette.sidewalk} stroke={palette.curbLine} strokeWidth={0.18}>
        <rect
          x={-halfLen}
          y={-(ewHalf + curbW + swW)}
          width={halfLen * 2}
          height={(ewHalf + curbW + swW) * 2}
        />
        {northLeg.enabled && (
          <rect
            x={-(nsHalf + curbW + swW)}
            y={-halfLen}
            width={(nsHalf + curbW + swW) * 2}
            height={halfLen}
          />
        )}
        {southLeg.enabled && (
          <rect
            x={-(nsHalf + curbW + swW)}
            y={0}
            width={(nsHalf + curbW + swW) * 2}
            height={halfLen}
          />
        )}
        <rect
          x={-halfLen}
          y={-(ewHalf + curbW)}
          width={halfLen * 2}
          height={(ewHalf + curbW) * 2}
          fill={palette.curb}
        />
        {northLeg.enabled && (
          <rect
            x={-(nsHalf + curbW)}
            y={-halfLen}
            width={(nsHalf + curbW) * 2}
            height={halfLen}
            fill={palette.curb}
          />
        )}
        {southLeg.enabled && (
          <rect
            x={-(nsHalf + curbW)}
            y={0}
            width={(nsHalf + curbW) * 2}
            height={halfLen}
            fill={palette.curb}
          />
        )}
      </g>,
    ),
  );

  // 2. Intersection Asphalt Box + Rounded Corner Curb Returns
  const cornerFillets: React.ReactNode[] = [];
  const filletPairs: { cx: number; cy: number; sx: number; sy: number; en: boolean }[] = [
    { cx: -nsHalf, cy: -ewHalf, sx: -1, sy: -1, en: northLeg.enabled },
    { cx: nsHalf, cy: -ewHalf, sx: 1, sy: -1, en: northLeg.enabled },
    { cx: -nsHalf, cy: ewHalf, sx: -1, sy: 1, en: southLeg.enabled },
    { cx: nsHalf, cy: ewHalf, sx: 1, sy: 1, en: southLeg.enabled },
  ];
  for (let i = 0; i < filletPairs.length; i++) {
    const f = filletPairs[i];
    if (!f.en) continue;
    const r = cornerR;
    cornerFillets.push(
      <path
        key={`fillet-${i}`}
        d={`M ${f.cx} ${f.cy} L ${f.cx + f.sx * r} ${f.cy} A ${r} ${r} 0 0 ${f.sx * f.sy > 0 ? 1 : 0} ${f.cx} ${f.cy + f.sy * r} Z`}
        fill={palette.asphalt}
      />,
    );
    cornerFillets.push(
      <path
        key={`fillet-curb-${i}`}
        d={`M ${f.cx + f.sx * r} ${f.cy} A ${r} ${r} 0 0 ${f.sx * f.sy > 0 ? 1 : 0} ${f.cx} ${f.cy + f.sy * r}`}
        fill="none"
        stroke={palette.curbLine}
        strokeWidth={0.45}
      />,
    );
    if (rampType === 'diagonal_apex') {
      const ang = Math.atan2(-f.sy, -f.sx) * (180 / Math.PI) - 90;
      buckets.ramps.push(
        wrap(
          `${k}-rmp-d-${i}`,
          <CurbRamp
            x={f.cx + f.sx * (r * 0.36)}
            y={f.cy + f.sy * (r * 0.36)}
            angle={ang}
            rampType="diagonal_apex"
            dwsColor={dwsColor}
            width={4.6}
            depth={4.6}
          />,
        ),
      );
    } else {
      buckets.ramps.push(
        wrap(
          `${k}-rmp-h-${i}`,
          <CurbRamp
            x={f.cx + f.sx * (curbW * 0.5)}
            y={f.cy + f.sy * (r + 3.5)}
            angle={f.sx === -1 ? -90 : 90}
            rampType={rampType}
            dwsColor={dwsColor}
            width={5.0}
            depth={4.6}
          />,
        ),
      );
      buckets.ramps.push(
        wrap(
          `${k}-rmp-v-${i}`,
          <CurbRamp
            x={f.cx + f.sx * (r + 3.5)}
            y={f.cy + f.sy * (curbW * 0.5)}
            angle={f.sy === -1 ? 0 : 180}
            rampType={rampType}
            dwsColor={dwsColor}
            width={5.0}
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
        <rect x={-halfLen} y={-ewHalf} width={halfLen * 2} height={ewHalf * 2} fill={palette.asphalt} />
        {northLeg.enabled && (
          <rect x={-nsHalf} y={-halfLen} width={nsHalf * 2} height={halfLen} fill={palette.asphalt} />
        )}
        {southLeg.enabled && (
          <rect x={-nsHalf} y={0} width={nsHalf * 2} height={halfLen} fill={palette.asphalt} />
        )}
        {cornerFillets}
      </g>,
    ),
  );

  const skewOffset = (block.skewAngleDeg ?? 90) - 90;

  // 3. Helper to draw each leg's lanes, turn pockets, colored bike/bus zones, crosswalk, stop bar & arrows!
  const renderLeg = (
    name: 'west' | 'east' | 'north' | 'south',
    leg: IntersectionLegConfig,
    oppLeg: IntersectionLegConfig,
    hasAxisLrt: boolean,
    legAngle: number,
    boxDist: number,
    outerHalf: number,
    crossBoxHalf: number,
  ) => {
    if (!leg.enabled) return;
    const armLen = halfLen - boxDist;
    if (armLen < 1) return;
    const effectiveAngle = name === 'north' || name === 'south' ? legAngle + skewOffset : legAngle;
    const xOuter = -halfLen;
    const xBox = -boxDist;
    const xwW = Math.min(MUTCD_LINE.crosswalkWidthFt, Math.max(5.5, armLen - 0.5));
    const xCross = Math.max(xOuter + xwW / 2 + 0.2, xBox - xwW / 2 - 0.8);
    const xStop = xCross - xwW / 2 - MUTCD_LINE.stopBarSetbackFt;
    const xCrossBack = xCross - xwW / 2 - 0.8;
    legAngle = effectiveAngle;

    const med = hasAxisLrt
      ? Math.max(14, leg.medianWidth || 14)
      : leg.medianType === 'none' || leg.medianType === 'double_yellow'
        ? 0
        : Math.max(leg.medianType === 'twltl' || leg.medianType === 'flex_lane' ? 11 : 4, leg.medianWidth || 6);
    const medH = med / 2;

    const mk: React.ReactNode[] = [];
    const col: React.ReactNode[] = [];
    const rmp: React.ReactNode[] = [];

    // Crosswalk across leg
    if (leg.hasCrosswalk) {
      mk.push(
        <Crosswalk
          key="xw"
          x={xCross}
          y={0}
          spanLength={outerHalf * 2 - 1.6}
          width={xwW}
          angle={90}
          style={leg.crosswalkStyle}
          color={palette.white}
        />,
      );
    }

    // Build Inbound Lane Bands (y = +medH outward)
    let cursor = medH;
    const totalIn = leg.leftTurnLanes + leg.lanesIn + leg.rightTurnLanes;
    const inBands: { kind: 'left' | 'thru' | 'right' | 'bus' | 'bike'; y0: number; y1: number }[] = [];

    for (let i = 0; i < leg.leftTurnLanes; i++) {
      inBands.push({ kind: 'left', y0: cursor, y1: cursor + lw });
      cursor += lw;
    }
    for (let i = 0; i < leg.lanesIn; i++) {
      inBands.push({ kind: 'thru', y0: cursor, y1: cursor + lw });
      cursor += lw;
    }
    const hasRightPocket = leg.rightTurnLanes > 0;
    if (leg.bikeLane && leg.bikeTreatment === 'keyhole_pocket' && hasRightPocket) {
      inBands.push({ kind: 'bike', y0: cursor, y1: cursor + 5 });
      cursor += 5;
    }
    for (let i = 0; i < leg.rightTurnLanes; i++) {
      inBands.push({ kind: 'right', y0: cursor, y1: cursor + lw });
      cursor += lw;
    }
    if (leg.busLane) {
      const bw = Math.max(11, lw);
      inBands.push({ kind: 'bus', y0: cursor, y1: cursor + bw });
      cursor += bw;
    }
    if (leg.bikeLane && !(leg.bikeTreatment === 'keyhole_pocket' && hasRightPocket)) {
      inBands.push({ kind: 'bike', y0: cursor, y1: cursor + 5 });
      cursor += 5;
    }

    // Outbound total width so scaleY fits whichever half is wider
    const receivingBus = oppLeg.enabled && oppLeg.busLane;
    const outTotalRaw =
      medH +
      leg.lanesOut * lw +
      (receivingBus ? Math.max(11, lw) : 0) +
      (leg.bikeLane ? 5 : 0);
    const maxAllowed = outerHalf - 0.5;
    const widestHalf = Math.max(cursor, outTotalRaw);
    const scaleY = widestHalf > maxAllowed ? maxAllowed / widestHalf : 1;

    // Centerline / Median (reserves 14' LRT median cleanly when center-running Light Rail is active!)
    if (hasAxisLrt) {
      mk.push(
        <g key="med-lrt" stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in}>
          <line x1={xOuter} y1={-medH * scaleY} x2={xCrossBack} y2={-medH * scaleY} />
          <line x1={xOuter} y1={medH * scaleY} x2={xStop} y2={medH * scaleY} />
        </g>,
      );
    } else if (med > 0 && leg.medianType === 'raised') {
      rmp.push(
        <rect
          key="med-r"
          x={xOuter}
          y={-medH * scaleY}
          width={Math.max(0, xStop - xOuter - 2)}
          height={med * scaleY}
          fill={palette.medianRaised}
          stroke={palette.curbLine}
          strokeWidth={0.2}
        />,
      );
      mk.push(
        <g key="med-ry" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
          <line x1={xOuter} y1={-medH * scaleY - 0.25} x2={Math.max(xOuter, xStop - 2)} y2={-medH * scaleY - 0.25} />
          <line x1={xOuter} y1={medH * scaleY + 0.25} x2={Math.max(xOuter, xStop - 2)} y2={medH * scaleY + 0.25} />
        </g>,
      );
    } else if (med > 0 && (leg.medianType === 'twltl' || leg.medianType === 'flex_lane')) {
      const isFlex = leg.medianType === 'flex_lane';
      mk.push(
        <g key="med-tw" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in}>
          <line x1={xOuter} y1={-medH * scaleY} x2={xStop - 1} y2={-medH * scaleY} strokeDasharray={isFlex ? '8 10' : undefined} />
          <line x1={xOuter} y1={(-medH + 0.7) * scaleY} x2={xStop - 1} y2={(-medH + 0.7) * scaleY} strokeDasharray="8 10" />
          <line x1={xOuter} y1={medH * scaleY} x2={xStop - 1} y2={medH * scaleY} strokeDasharray={isFlex ? '8 10' : undefined} />
          <line x1={xOuter} y1={(medH - 0.7) * scaleY} x2={xStop - 1} y2={(medH - 0.7) * scaleY} strokeDasharray="8 10" />
        </g>,
      );
    } else if (med > 0) {
      mk.push(
        <g key="med-p" stroke={palette.yellow} strokeWidth={0.35}>
          <line x1={xOuter} y1={-medH * scaleY} x2={xStop - 1} y2={-medH * scaleY} />
          <line x1={xOuter} y1={medH * scaleY} x2={xStop - 1} y2={medH * scaleY} />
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

    // Inbound Stop Bar
    mk.push(
      <line
        key="stop-bar"
        x1={xStop}
        y1={medH * scaleY + 0.3}
        x2={xStop}
        y2={Math.min(outerHalf - 0.4, cursor * scaleY)}
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.stopBar24in}
      />,
    );

    // MUTCD Sec. 3B.08 Dotted White Turning Guide Arc for Dual Left-Turn Lanes (leftTurnLanes >= 2)
    if (leg.leftTurnLanes >= 2 && inBands[0]?.kind === 'left') {
      const divY = inBands[0].y1 * scaleY;
      const targetX = -lw * scaleY;
      const targetY = -crossBoxHalf;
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

    // Draw each inbound lane band
    for (let idx = 0; idx < inBands.length; idx++) {
      const b = inBands[idx];
      const y0 = b.y0 * scaleY;
      const y1 = b.y1 * scaleY;
      const ym = (y0 + y1) / 2;
      const bh = y1 - y0;

      if (b.kind === 'bike' && leg.bikeGreenPaint) {
        const isMixing = leg.bikeTreatment === 'mixing_zone';
        const mixStart = Math.max(xOuter, xStop - 34);
        if (isMixing) {
          col.push(
            <rect key={`bk-s-${idx}`} x={xOuter} y={y0} width={Math.max(0, mixStart - xOuter)} height={bh} fill={palette.bikeGreen} opacity={0.85} />,
            <line
              key={`bk-m-${idx}`}
              x1={mixStart}
              y1={ym}
              x2={xStop - 0.5}
              y2={ym}
              stroke={palette.bikeGreen}
              strokeWidth={bh}
              strokeDasharray="2.8 2.4"
              opacity={0.95}
            />,
          );
        } else {
          col.push(
            <rect key={`bk-k-${idx}`} x={xOuter} y={y0} width={Math.max(0, xStop - xOuter)} height={bh} fill={palette.bikeGreen} opacity={0.85} />,
          );
        }
        col.push(
          <line
            key={`bk-ext-${idx}`}
            x1={xStop}
            y1={ym}
            x2={xBox + 8}
            y2={ym}
            stroke={palette.bikeGreen}
            strokeWidth={bh * 0.8}
            strokeDasharray="2.6 2.8"
            opacity={0.78}
          />,
        );
      }

      if (b.kind === 'bus' && leg.busRedPaint) {
        const conflictStart = Math.max(xOuter, xStop - 22);
        col.push(
          <rect key={`bs-s-${idx}`} x={xOuter} y={y0} width={Math.max(0, conflictStart - xOuter)} height={bh} fill={palette.busRed} opacity={0.85} />,
          <line
            key={`bs-d-${idx}`}
            x1={conflictStart}
            y1={ym}
            x2={xStop - 0.5}
            y2={ym}
            stroke={palette.busRed}
            strokeWidth={bh}
            strokeDasharray="3.2 2.6"
            opacity={0.92}
          />,
        );
      }

      // Lane separator lines
      if (idx > 0) {
        const prev = inBands[idx - 1];
        const isSolid =
          prev.kind !== b.kind ||
          b.kind === 'left' ||
          b.kind === 'right' ||
          b.kind === 'bike' ||
          b.kind === 'bus';
        mk.push(
          <line
            key={`sep-${idx}`}
            x1={isSolid ? Math.max(xOuter, xStop - 34) : xOuter}
            y1={y0}
            x2={xStop - 0.8}
            y2={y0}
            stroke={palette.white}
            strokeWidth={isSolid ? MUTCD_LINE.wide8in * 0.85 : MUTCD_LINE.normal4in}
            strokeDasharray={isSolid ? undefined : '10 12'}
          />,
        );
        if (isSolid && xStop - 34 > xOuter) {
          mk.push(
            <line
              key={`sep-pre-${idx}`}
              x1={xOuter}
              y1={y0}
              x2={xStop - 34}
              y2={y0}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
              strokeDasharray="8 10"
            />,
          );
        }
      }

      // Arrows & ONLY legends
      const arrowX = xStop - 7.5;
      if (arrowX > xOuter + 3) {
        if (b.kind === 'left') {
          mk.push(<MutcdArrow key={`ar-${idx}`} x={arrowX} y={ym} angle={0} kind="left" scale={0.8} color={palette.white} />);
          if (arrowX - 11 > xOuter + 4) {
            mk.push(<MutcdLegend key={`ol-${idx}`} x={arrowX - 11} y={ym} angle={0} text="ONLY" fontSize={2.9} color={palette.white} />);
          }
        } else if (b.kind === 'right') {
          mk.push(<MutcdArrow key={`ar-${idx}`} x={arrowX} y={ym} angle={0} kind="right" scale={0.8} color={palette.white} />);
          if (arrowX - 11 > xOuter + 4) {
            mk.push(<MutcdLegend key={`or-${idx}`} x={arrowX - 11} y={ym} angle={0} text="ONLY" fontSize={2.9} color={palette.white} />);
          }
        } else if (b.kind === 'thru') {
          const isLeftmostThru = idx === leg.leftTurnLanes && leg.leftTurnLanes === 0 && totalIn > 1;
          const isRightmostThru =
            idx === leg.leftTurnLanes + leg.lanesIn - 1 && leg.rightTurnLanes === 0 && leg.lanesIn > 1;
          mk.push(
            <MutcdArrow
              key={`ar-${idx}`}
              x={arrowX}
              y={ym}
              angle={0}
              kind={isLeftmostThru ? 'thru_left' : isRightmostThru ? 'thru_right' : 'thru'}
              scale={0.78}
              color={palette.white}
            />,
          );
        } else if (b.kind === 'bus') {
          const armAvail = xStop - xOuter;
          if (armAvail >= 16) {
            mk.push(
              <MutcdLegend
                key={`bl-${idx}`}
                x={xOuter + armAvail * 0.5}
                y={ym}
                angle={0}
                text="BUS ONLY"
                fontSize={Math.min(2.4, armAvail * 0.11)}
                color={palette.white}
              />,
            );
          }
        } else if (b.kind === 'bike') {
          const armAvail = xStop - xOuter;
          if (armAvail >= 8) {
            mk.push(
              <MutcdBikeSymbol
                key={`bk-${idx}`}
                x={xOuter + Math.min(armAvail * 0.5, armAvail - 4)}
                y={ym}
                angle={0}
                scale={0.7}
                color={palette.white}
              />,
            );
          }
        }
      }
    }

    // Optional Two-Stage Left-Turn Bike Box (UDOT / NACTO)
    if (leg.bikeLane && leg.twoStageBikeBox) {
      col.push(
        <g key="bike-box">
          <rect
            x={xCross + xwW / 2 + 1.5}
            y={medH * scaleY + 1}
            width={6.5}
            height={8.5}
            fill={palette.bikeGreen}
            stroke={palette.white}
            strokeWidth={0.45}
          />
          <MutcdBikeSymbol
            x={xCross + xwW / 2 + 4.8}
            y={medH * scaleY + 5.2}
            angle={-90}
            scale={0.62}
            color={palette.white}
            withArrow={false}
          />
        </g>,
      );
    }

    // Outbound lanes (y = -medH outward)
    let outCursor = medH;
    for (let i = 0; i < leg.lanesOut; i++) {
      if (i > 0) {
        mk.push(
          <line
            key={`out-sep-${i}`}
            x1={xOuter}
            y1={-outCursor * scaleY}
            x2={xCrossBack}
            y2={-outCursor * scaleY}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.normal4in}
            strokeDasharray="10 12"
          />,
        );
      }
      outCursor += lw;
    }

    // Outbound receiving Bus Lane (rendered whenever the opposing leg feeds a bus lane straight across!)
    if (receivingBus) {
      const busW = Math.max(11, lw);
      const yBusTop = -(outCursor + busW) * scaleY;
      const busSpan = Math.max(0, xCrossBack - xOuter);
      if (oppLeg.busRedPaint) {
        col.push(
          <rect
            key="out-bus"
            x={xOuter}
            y={yBusTop}
            width={busSpan}
            height={busW * scaleY}
            fill={palette.busRed}
            opacity={0.84}
          />,
        );
      }
      mk.push(
        <line
          key="out-bus-sep"
          x1={xOuter}
          y1={-outCursor * scaleY}
          x2={xCrossBack}
          y2={-outCursor * scaleY}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
        />,
      );
      if (busSpan >= 16) {
        mk.push(
          <MutcdLegend
            key="out-bus-lbl"
            x={xOuter + busSpan * 0.5}
            y={yBusTop + (busW * scaleY) / 2}
            angle={180}
            text="BUS ONLY"
            fontSize={Math.min(2.3, busSpan * 0.11)}
            color={palette.white}
          />,
        );
      }
      outCursor += busW;
    }

    if (leg.bikeLane) {
      const yTop = -(outCursor + 5) * scaleY;
      const bikeSpan = Math.max(0, xCrossBack + 0.8 - xOuter);
      if (leg.bikeGreenPaint) {
        col.push(
          <rect
            key="out-bike"
            x={xOuter}
            y={yTop}
            width={bikeSpan}
            height={5 * scaleY}
            fill={palette.bikeGreen}
            opacity={0.84}
          />,
        );
      }
      mk.push(
        <line
          key="out-bike-line"
          x1={xOuter}
          y1={-outCursor * scaleY}
          x2={xCrossBack + 0.8}
          y2={-outCursor * scaleY}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.edge6in}
        />,
      );
      if (bikeSpan >= 8) {
        mk.push(
          <MutcdBikeSymbol
            key="out-bike-sym"
            x={xOuter + Math.min(18, bikeSpan * 0.45)}
            y={yTop + 2.5 * scaleY}
            angle={180}
            scale={0.7}
            color={palette.white}
          />,
        );
      }
    }

    if (col.length) {
      buckets.colored.push(wrap(`${k}-leg-${name}-col`, <g transform={`rotate(${legAngle})`}>{col}</g>));
    }
    if (rmp.length) {
      buckets.curbs.push(wrap(`${k}-leg-${name}-rmp`, <g transform={`rotate(${legAngle})`}>{rmp}</g>));
    }
    if (mk.length) {
      buckets.markings.push(wrap(`${k}-leg-${name}-mk`, <g transform={`rotate(${legAngle})`}>{mk}</g>));
    }
  };

  renderLeg('west', westLeg, eastLeg, hasEwLrt, 0, boxX, ewHalf, boxY);
  renderLeg('east', eastLeg, westLeg, hasEwLrt, 180, boxX, ewHalf, boxY);
  renderLeg('north', northLeg, southLeg, hasNsLrt, 90, boxY, nsHalf, boxX);
  renderLeg('south', southLeg, northLeg, hasNsLrt, 270, boxY, nsHalf, boxX);

  // Light Rail straight across EB/WB or NB/SB centerline through intersection box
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
            x0={northLeg.enabled ? -halfLen : -boxY}
            x1={southLeg.enabled ? halfLen : boxY}
            yCenter={0}
            dynamicEnvelope={block.profile.lightRailDynamicEnvelope !== false}
            platform={false}
            embedInAsphalt
          />
        </g>,
      ),
    );
  }

  // Subtle corner signal poles (when enabled)
  if (block.showTrafficSignals !== false) {
    const poles: [number, number][] = [
      [-nsHalf - 4.5, -ewHalf - 4.5],
      [nsHalf + 4.5, -ewHalf - 4.5],
      [-nsHalf - 4.5, ewHalf + 4.5],
      [nsHalf + 4.5, ewHalf + 4.5],
    ];
    buckets.annotations.push(
      wrap(
        `${k}-poles`,
        <g fill="#424852" stroke="#1A2230" strokeWidth={0.22}>
          {poles.map(([px, py], i) => {
            if (isT && branchSide === 'south' && py < 0) return null;
            if (isT && branchSide === 'north' && py > 0) return null;
            return <circle key={i} cx={px} cy={py} r={1.05} fill={UDOT_COLORS.dwsYellow} />;
          })}
        </g>,
      ),
    );
  }
}

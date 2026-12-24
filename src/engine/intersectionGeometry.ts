import { MUTCD_LINE } from '../standards/udotMutcd';
import type {
  CrossSectionProfile,
  IntersectionLegConfig,
  IntersectionLegKey,
  RoadBlock,
} from '../types/road';
import { makeSideSpec } from './crossSection';

export interface AxisGeometry {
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

export interface LegEdges {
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
  parkStripW: number;
}

export function getOppositeLegKey(legKey: IntersectionLegKey): IntersectionLegKey {
  if (legKey === 'west') return 'east';
  if (legKey === 'east') return 'west';
  if (legKey === 'north') return 'south';
  return 'north';
}

export interface ResolvedIntersectionGeometry {
  lw: number;
  isT: boolean;
  branchSide: 'south' | 'north';
  skewOffset: number;
  legs: Record<IntersectionLegKey, IntersectionLegConfig>;
  hasEwLrt: boolean;
  hasNsLrt: boolean;
  ewAxis: AxisGeometry;
  nsAxis: AxisGeometry;
  edges: Record<IntersectionLegKey, LegEdges>;
  boxW: number;
  boxE: number;
  boxN: number;
  boxS: number;
}

export function getBaseMedianWidth(leg: IntersectionLegConfig): number {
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
export function computeAxisGeometry(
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

export function computeLegEdges(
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
  const swW = Math.max(0, leg.sidewalkWidth ?? 6);
  const parkStripW = Math.max(0, leg.parkStripWidth ?? 0);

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
    parkStripW,
  };
}

export function defaultLeg(
  lanesIn = 2,
  lanesOut = 2,
  bike = false,
  bus = false,
): IntersectionLegConfig {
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
    parkStripWidth: 0,
    multipurposeTrail: false,
    curbRadiusFt: 14,
    lightRail: false,
  };
}

/**
 * Computes finite right-turn pocket x-stations in local leg coordinates
 * (xOuter = -halfLen -> xStop -> xBox = -boxDist).
 * Extending block.length extends the normal midblock street upstream of xTaperStart
 * and NEVER stretches the turn pocket.
 */
export function computeRightPocketStations(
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
export function buildFlaredLegPolygon(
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

/**
 * Single source of truth resolving all 4 legs, shared axis geometries, leg curb edges,
 * and tight box dimensions for any intersection_4way or intersection_t block.
 */
export function resolveIntersectionGeometry(block: RoadBlock): ResolvedIntersectionGeometry {
  const isT = block.type === 'intersection_t';
  const branchSide = block.tBranchSide ?? 'south';
  const lw = Math.max(10, Math.min(12, block.profile.laneWidth || 12));
  const skewOffset = (block.skewAngleDeg ?? 90) - 90;

  const west =
    block.legs?.west ??
    defaultLeg(
      block.profile.bottom.lanes,
      block.profile.top.lanes,
      block.profile.bottom.bikeLane,
      block.profile.bottom.busLane,
    );
  const east =
    block.legs?.east ??
    defaultLeg(
      block.profile.top.lanes,
      block.profile.bottom.lanes,
      block.profile.top.bikeLane,
      block.profile.top.busLane,
    );
  const north: IntersectionLegConfig = {
    ...(block.legs?.north ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'north',
  };
  const south: IntersectionLegConfig = {
    ...(block.legs?.south ?? defaultLeg(1, 1)),
    enabled: !isT || branchSide === 'south',
  };

  const lrtAxis = block.lightRailAxis ?? 'ew';
  const hasEwLrt = Boolean((block.profile.lightRail && lrtAxis === 'ew') || west.lightRail || east.lightRail);
  const hasNsLrt = Boolean((block.profile.lightRail && lrtAxis === 'ns') || north.lightRail || south.lightRail);

  const ewAxis = computeAxisGeometry(west, east, lw, hasEwLrt);
  const nsAxis = computeAxisGeometry(north, south, lw, hasNsLrt);

  const westEdges = computeLegEdges(west, east, ewAxis);
  const eastEdges = computeLegEdges(east, west, ewAxis);
  const northEdges = computeLegEdges(north, south, nsAxis);
  const southEdges = computeLegEdges(south, north, nsAxis);

  const boxW = Math.max(
    north.enabled ? northEdges.inBoxEdge : 0,
    south.enabled ? southEdges.outEdge : 0,
    12,
  );
  const boxE = Math.max(
    north.enabled ? northEdges.outEdge : 0,
    south.enabled ? southEdges.inBoxEdge : 0,
    12,
  );
  const boxN = Math.max(westEdges.outEdge, eastEdges.inBoxEdge, 12);
  const boxS = Math.max(westEdges.inBoxEdge, eastEdges.outEdge, 12);

  return {
    lw,
    isT,
    branchSide,
    skewOffset,
    legs: { west, east, north, south },
    hasEwLrt,
    hasNsLrt,
    ewAxis,
    nsAxis,
    edges: { west: westEdges, east: eastEdges, north: northEdges, south: southEdges },
    boxW,
    boxE,
    boxN,
    boxS,
  };
}

/**
 * Builds the exact midblock CrossSectionProfile at the outer port edge of an intersection leg,
 * matching `renderIntersectionBlock`'s lateral band coordinates to 0.00 ft:
 *   - West & North ports: `bottom` = inbound, `top` = outbound
 *   - East & South ports: `bottom` = outbound, `top` = inbound
 */
export function buildLegPortProfile(
  block: RoadBlock,
  legKey: IntersectionLegKey,
  geom?: ResolvedIntersectionGeometry,
): CrossSectionProfile {
  const g = geom ?? resolveIntersectionGeometry(block);
  const leg = g.legs[legKey];
  const oppKey: IntersectionLegKey =
    legKey === 'west' ? 'east' : legKey === 'east' ? 'west' : legKey === 'north' ? 'south' : 'north';
  const oppLeg = g.legs[oppKey];
  const axis = legKey === 'west' || legKey === 'east' ? g.ewAxis : g.nsAxis;
  const edges = g.edges[legKey];

  // Determine exact center median width & type matching renderIntersection
  let medianType = leg.medianType;
  let medianWidth = 0;

  if (!axis.hasLrt && !axis.hasBus) {
    const exactMedW = axis.thruStart * 2;
    if (exactMedW > 0.05) {
      medianWidth = exactMedW;
      if (
        medianType === 'none' ||
        medianType === 'double_yellow' ||
        medianType === 'passing_both' ||
        medianType === 'passing_eb' ||
        medianType === 'passing_wb'
      ) {
        medianType = 'painted';
      }
    } else {
      medianWidth = 0;
    }
  } else {
    const exactCenterW = axis.lrtHalf * 2;
    medianWidth = exactCenterW;
    if (axis.hasLrt) {
      medianType = 'light_rail';
    } else if (exactCenterW > 0.05) {
      if (
        medianType === 'none' ||
        medianType === 'double_yellow' ||
        medianType === 'passing_both' ||
        medianType === 'passing_eb' ||
        medianType === 'passing_wb'
      ) {
        medianType = 'raised';
      }
    } else {
      medianType = 'double_yellow';
    }
  }

  // Separator between center transitway (bus/LRT) and through lanes (aligns with carved left-turn bays)
  const sepBeyondBus = axis.hasLrt || axis.hasBus ? Math.max(0, axis.thruStart - axis.busEnd) : 0;

  const makeLegSide = (
    lanes: number,
    hasBus: boolean,
    busRedPaint: boolean,
    hasBike: boolean,
    bikeGreenPaint: boolean,
  ) => {
    const missingBusW = axis.hasBus && !hasBus ? axis.busW : 0;
    const busMedianBufferWidth = sepBeyondBus + missingBusW;
    return makeSideSpec({
      lanes: Math.max(1, lanes),
      leftTurnLanes: 0,
      rightTurnLanes: 0,
      busLane: hasBus,
      busRedPaint,
      busWidth: axis.busW,
      busMedianBufferWidth: busMedianBufferWidth > 0.05 ? busMedianBufferWidth : 0,
      bikeLane: hasBike,
      bikeGreenPaint,
      bikeWidth: axis.bikeW,
      bikeBufferWidth: 0,
      curbAndGutter: true,
      shoulderWidth: 0,
      sidewalkWidth: edges.swW,
      parkStripWidth: edges.parkStripW,
      multipurposeTrail: leg.multipurposeTrail,
    });
  };

  const inboundSide = makeLegSide(
    leg.lanesIn,
    edges.hasInBus,
    leg.busRedPaint,
    edges.hasInBike,
    leg.bikeGreenPaint,
  );
  const outboundSide = makeLegSide(
    leg.lanesOut,
    edges.hasOutBus,
    oppLeg.busRedPaint ?? leg.busRedPaint,
    edges.hasOutBike,
    oppLeg.bikeGreenPaint ?? leg.bikeGreenPaint,
  );

  // West (bottom = South = inbound) & North (bottom = West = inbound)
  // East (bottom = South = outbound) & South (bottom = West = outbound)
  const bottomIsInbound = legKey === 'west' || legKey === 'north';

  return {
    ...block.profile,
    roadClass: 'urban',
    laneWidth: g.lw,
    medianType,
    medianWidth,
    lightRail: axis.hasLrt,
    top: bottomIsInbound ? outboundSide : inboundSide,
    bottom: bottomIsInbound ? inboundSide : outboundSide,
  };
}

/**
 * Ensures an intersection block has enough arm length outside its intersection box
 * so crosswalks, stop bars, and turn pockets never get crushed when widening approaches.
 */
export function ensureIntersectionArmClearance(block: RoadBlock): RoadBlock {
  if (block.type !== 'intersection_4way' && block.type !== 'intersection_t') return block;
  const g = resolveIntersectionGeometry(block);
  const maxBox = Math.max(g.boxW, g.boxE, g.boxN, g.boxS);
  const legs = [g.legs.west, g.legs.east, g.legs.north, g.legs.south].filter((lg) => lg.enabled);
  const hasLargeSplit = legs.some((lg) => lg.rightTurnSlipLane && lg.slipLaneStyle === 'large_split');
  const hasSlip = legs.some((lg) => lg.rightTurnSlipLane);
  const armExtra = hasLargeSplit ? 62 : hasSlip ? 48 : 38;
  const minHalfLen = maxBox + armExtra;
  const requiredLen = Math.min(480, Math.ceil((minHalfLen * 2) / 4) * 4);
  if (requiredLen <= block.length) return block;
  return {
    ...block,
    length: requiredLen,
    realLengthFt: block.realLengthFt ? Math.max(block.realLengthFt, requiredLen) : block.realLengthFt,
  };
}

/**
 * Atomically updates a single intersection leg while preserving straight-through lane continuity:
 * - Changing `lanesIn` automatically syncs the opposing leg's `lanesOut` (so straight-through
 *   traffic always has matching receiving lanes on the opposite side of the intersection).
 * - On a T-intersection stem (where the opposite leg is disabled), changing `lanesIn` syncs
 *   that stem's `lanesOut` unless `lanesOut` was explicitly specified.
 * - Automatically expands intersection arm length if needed so crosswalks & pockets stay crisp.
 */
export function updateIntersectionLeg(
  block: RoadBlock,
  legKey: IntersectionLegKey,
  patch: Partial<IntersectionLegConfig>,
): RoadBlock {
  if (!block.legs) return block;
  const currentLeg = block.legs[legKey];
  const oppKey = getOppositeLegKey(legKey);
  const currentOpp = block.legs[oppKey];

  const nextLeg: IntersectionLegConfig = {
    ...currentLeg,
    ...patch,
  };

  let nextOpp: IntersectionLegConfig = currentOpp;

  if (patch.lanesIn !== undefined) {
    if (currentOpp.enabled) {
      nextOpp = {
        ...currentOpp,
        lanesOut: patch.lanesIn,
      };
    } else if (patch.lanesOut === undefined) {
      nextLeg.lanesOut = patch.lanesIn;
    }
  }

  const nextBlock: RoadBlock = {
    ...block,
    legs: {
      ...block.legs,
      [legKey]: nextLeg,
      [oppKey]: nextOpp,
    },
  };
  return ensureIntersectionArmClearance(nextBlock);
}

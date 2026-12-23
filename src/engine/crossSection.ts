import { MUTCD_LINE } from '../standards/udotMutcd';
import type {
  CrossSectionEdgeContract,
  CrossSectionProfile,
  EdgeBand,
  SideSpec,
} from '../types/road';

export interface LateralBand {
  y0: number; // closer to centerline (smaller magnitude)
  y1: number; // further from centerline (larger magnitude)
  width: number;
  kind:
    | 'hov'
    | 'hov_buffer'
    | 'thru'
    | 'left_turn'
    | 'right_turn'
    | 'bus'
    | 'bus_buffer'
    | 'bike_buffer'
    | 'bike'
    | 'parking'
    | 'shoulder'
    | 'curb'
    | 'park_strip'
    | 'sidewalk'
    | 'trail';
  index?: number;
}

export interface SideLayout {
  sign: -1 | 1; // -1 for top (WB/NB), +1 for bottom (EB/SB)
  bands: LateralBand[];
  medianEdge: number; // signed y
  asphaltEdge: number; // signed y (includes lanes, bus, bike, parking, shoulder)
  curbOuterEdge: number; // signed y
  outerEdge: number; // signed y (includes park strip, sidewalk, trail)
  travelLaneBands: LateralBand[]; // thru + turn
  hovBand?: LateralBand;
  hovBufferBand?: LateralBand;
  busBand?: LateralBand;
  busBufferBand?: LateralBand;
  bikeBand?: LateralBand;
  bikeBufferBand?: LateralBand;
  parkingBand?: LateralBand;
  shoulderBand?: LateralBand;
  curbBand?: LateralBand;
  parkStripBand?: LateralBand;
  sidewalkBand?: LateralBand;
  trailBand?: LateralBand;
}

export interface CrossSectionLayout {
  medianHalfWidth: number;
  top: SideLayout;
  bottom: SideLayout;
  asphaltTop: number; // negative
  asphaltBottom: number; // positive
  outerTop: number; // negative
  outerBottom: number; // positive
  totalWidth: number; // outerBottom - outerTop
  asphaltWidth: number;
}

export function getEffectiveMedianWidth(profile: CrossSectionProfile): number {
  switch (profile.medianType) {
    case 'none':
    case 'double_yellow':
    case 'passing_both':
    case 'passing_eb':
    case 'passing_wb':
      return 0;
    case 'twltl':
      return Math.max(10, profile.medianWidth || 12);
    case 'flex_lane':
      return Math.max(11, (profile.flexLaneCount ?? 1) * (profile.laneWidth || 12));
    case 'light_rail':
      return Math.max(profile.lightRailPlatform ? 22 : 14, profile.medianWidth || 14);
    case 'jersey_barrier':
      return Math.max(3, profile.medianWidth || 4);
    case 'cable_barrier':
      return Math.max(5, profile.medianWidth || 6);
    case 'painted':
    case 'raised':
      return Math.max(4, profile.medianWidth || 8);
    case 'depressed_grass':
      return Math.max(10, profile.medianWidth || 14);
    default:
      return profile.medianWidth || 0;
  }
}

function buildSide(spec: SideSpec, laneWidth: number, startAbs: number, sign: -1 | 1): SideLayout {
  let cursor = startAbs;
  const bands: LateralBand[] = [];
  const pushBand = (kind: LateralBand['kind'], width: number, index?: number): LateralBand | undefined => {
    if (width <= 0.01) return undefined;
    const a = sign * cursor;
    const b = sign * (cursor + width);
    cursor += width;
    const band: LateralBand = { y0: a, y1: b, width, kind, index };
    bands.push(band);
    return band;
  };

  // Order from centerline outward (UDOT DM 4.7, DM 9.1, DM 10.5):
  // HOV (inside) -> Express 4' Buffer (DM 10.5) -> Median Busway (center-running BRT/bus lane)
  // -> Bus/Transit Median Buffer (aligns with carved intersection left-turn bays)
  // -> Left turn -> Through lanes -> Right turn -> Bike buffer -> Bike (6' std) -> Parking -> Shoulder -> Curb -> Park strip -> Sidewalk -> Trail
  const hovBand = spec.hovLane ? pushBand('hov', laneWidth) : undefined;
  const hovBufferBand =
    spec.hovLane && (spec.hovType === 'buffer_double_white' || spec.hovType === 'express_dotted_access')
      ? pushBand('hov_buffer', MUTCD_LINE.expressBufferFt)
      : undefined;

  // Dedicated bus lanes run in the center median (UTA BRT / center busway); curbside bus stops remain on the right curb
  const busBand = spec.busLane ? pushBand('bus', spec.busWidth ?? Math.max(11, laneWidth)) : undefined;
  const busBufferBand =
    (spec.busMedianBufferWidth ?? 0) > 0.05
      ? pushBand('bus_buffer', spec.busMedianBufferWidth!)
      : undefined;

  const travelLaneBands: LateralBand[] = [];
  for (let i = 0; i < Math.max(0, spec.leftTurnLanes); i++) {
    const b = pushBand('left_turn', Math.min(laneWidth, 11), i);
    if (b) travelLaneBands.push(b);
  }
  for (let i = 0; i < Math.max(0, spec.lanes); i++) {
    const b = pushBand('thru', laneWidth, i);
    if (b) travelLaneBands.push(b);
  }
  for (let i = 0; i < Math.max(0, spec.rightTurnLanes); i++) {
    const b = pushBand('right_turn', Math.min(laneWidth, 11.5), i);
    if (b) travelLaneBands.push(b);
  }

  const bikeBufferBand =
    spec.bikeLane && spec.bikeBufferWidth > 0 ? pushBand('bike_buffer', spec.bikeBufferWidth) : undefined;
  const bikeBand = spec.bikeLane ? pushBand('bike', Math.max(4, spec.bikeWidth || MUTCD_LINE.bikeWidthFt)) : undefined;
  const parkingBand = spec.parkingLane ? pushBand('parking', Math.max(7, spec.parkingWidth || 8)) : undefined;
  const shoulderBand = spec.shoulderWidth > 0 ? pushBand('shoulder', spec.shoulderWidth) : undefined;

  const asphaltEdge = sign * cursor;
  const curbBand = spec.curbAndGutter ? pushBand('curb', MUTCD_LINE.curbGutterPanFt) : undefined;
  const curbOuterEdge = sign * cursor;

  const parkStripBand = spec.parkStripWidth > 0 ? pushBand('park_strip', spec.parkStripWidth) : undefined;
  const sidewalkBand = spec.sidewalkWidth > 0 ? pushBand('sidewalk', spec.sidewalkWidth) : undefined;
  const trailBand = spec.multipurposeTrail ? pushBand('trail', Math.max(8, spec.trailWidth || 10)) : undefined;
  const outerEdge = sign * cursor;

  return {
    sign,
    bands,
    medianEdge: startAbs === 0 ? 0 : sign * startAbs,
    asphaltEdge,
    curbOuterEdge,
    outerEdge,
    travelLaneBands,
    hovBand,
    hovBufferBand,
    busBand,
    busBufferBand,
    bikeBand,
    bikeBufferBand,
    parkingBand,
    shoulderBand,
    curbBand,
    parkStripBand,
    sidewalkBand,
    trailBand,
  };
}

/**
 * Single source of truth for lateral cross-section geometry relative to centerline y = 0.
 * Keeping y = 0 pinned to the centerline ensures asymmetric passing lanes & turn bays
 * align straight centerlines across connected blocks.
 */
export function computeCrossSectionLayout(profile: CrossSectionProfile): CrossSectionLayout {
  const effectiveMedian = getEffectiveMedianWidth(profile);
  const medianHalfWidth = effectiveMedian / 2;
  const lw = Math.max(9, Math.min(14, profile.laneWidth || 12));

  // Add subtle half-gap if double yellow/no-median line sits at CL (paint overlaps centerline)
  const top = buildSide(profile.top, lw, medianHalfWidth, -1);
  const bottom = buildSide(profile.bottom, lw, medianHalfWidth, 1);

  return {
    medianHalfWidth,
    top,
    bottom,
    asphaltTop: top.asphaltEdge,
    asphaltBottom: bottom.asphaltEdge,
    outerTop: top.outerEdge,
    outerBottom: bottom.outerEdge,
    totalWidth: bottom.outerEdge - top.outerEdge,
    asphaltWidth: bottom.asphaltEdge - top.asphaltEdge,
  };
}

/**
 * Total vehicle travel lanes on a side (excluding bike/parking/shoulder, counting HOV + thru + turn + bus).
 */
export function countMotorizedLanes(side: SideSpec): number {
  return (
    Math.max(0, side.lanes) +
    Math.max(0, side.leftTurnLanes) +
    Math.max(0, side.rightTurnLanes) +
    (side.hovLane ? 1 : 0) +
    (side.busLane ? 1 : 0)
  );
}

/**
 * Helper to build a default SideSpec quickly.
 */
export function makeSideSpec(overrides: Partial<SideSpec> = {}): SideSpec {
  return {
    lanes: 1,
    leftTurnLanes: 0,
    rightTurnLanes: 0,
    hovLane: false,
    hovType: 'buffer_double_white',
    busLane: false,
    busRedPaint: true,
    bikeLane: false,
    bikeGreenPaint: true,
    bikeWidth: 6,
    bikeBufferWidth: 0,
    parkingLane: false,
    parkingWidth: 8,
    shoulderWidth: 0,
    rumbleStrips: false,
    curbAndGutter: true,
    sidewalkWidth: 6,
    parkStripWidth: 0,
    multipurposeTrail: false,
    trailWidth: 10,
    ...overrides,
  };
}

export function cloneProfile(profile: CrossSectionProfile): CrossSectionProfile {
  return {
    ...profile,
    top: { ...profile.top },
    bottom: { ...profile.bottom },
  };
}

/**
 * Returns true if `bottomNormalDeg` aligns with `targetNormalDeg` (dot product >= 0),
 * or false if they are opposite (~180° apart) meaning top/bottom must be swapped.
 */
export function isNormalAligned(bottomNormalDeg: number, targetNormalDeg: number): boolean {
  const radA = (bottomNormalDeg * Math.PI) / 180;
  const radB = (targetNormalDeg * Math.PI) / 180;
  return Math.cos(radA) * Math.cos(radB) + Math.sin(radA) * Math.sin(radB) >= 0;
}

/**
 * Projects a CrossSectionProfile whose `bottom` (+y) points along `bottomNormalDeg`
 * into a target coordinate frame whose `+y` points along `targetNormalDeg`.
 * Guarantees twist-free comparisons and transitions across any port/block rotation.
 */
export function alignProfileToNormal(
  profile: CrossSectionProfile,
  bottomNormalDeg: number,
  targetNormalDeg: number,
): CrossSectionProfile {
  if (isNormalAligned(bottomNormalDeg, targetNormalDeg)) {
    return profile;
  }
  return {
    ...profile,
    top: { ...profile.bottom },
    bottom: { ...profile.top },
  };
}

/**
 * Computes the canonical outward-facing CrossSectionEdgeContract for a port.
 * Looking outward along `outwardAngleDeg`:
 *   - negative offsets = left side
 *   - positive offsets = right side (outwardAngleDeg + 90°)
 */
export function buildEdgeContract(
  profile: CrossSectionProfile,
  bottomNormalDeg: number,
  outwardAngleDeg: number,
): CrossSectionEdgeContract {
  const rightNormalDeg = outwardAngleDeg + 90;
  const oriented = alignProfileToNormal(profile, bottomNormalDeg, rightNormalDeg);
  const layout = computeCrossSectionLayout(oriented);
  const bands: EdgeBand[] = [];

  if (layout.medianHalfWidth > 0.01) {
    bands.push({
      offset0: -layout.medianHalfWidth,
      offset1: layout.medianHalfWidth,
      width: layout.medianHalfWidth * 2,
      kind: 'median',
      side: 'center',
    });
  }

  for (const b of layout.top.bands) {
    bands.push({
      offset0: Math.min(b.y0, b.y1),
      offset1: Math.max(b.y0, b.y1),
      width: b.width,
      kind: b.kind,
      side: 'left',
    });
  }
  for (const b of layout.bottom.bands) {
    bands.push({
      offset0: Math.min(b.y0, b.y1),
      offset1: Math.max(b.y0, b.y1),
      width: b.width,
      kind: b.kind,
      side: 'right',
    });
  }

  bands.sort((a, b) => a.offset0 - b.offset0);

  return {
    medianHalfWidth: layout.medianHalfWidth,
    asphaltLeft: layout.asphaltTop,
    asphaltRight: layout.asphaltBottom,
    outerLeft: layout.outerTop,
    outerRight: layout.outerBottom,
    bands,
  };
}


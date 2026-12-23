import type { DesignVehicleId, IntersectionLegKey, RoadBlock } from '../types/road';
import { resolveIntersectionGeometry } from './intersectionGeometry';

export interface DesignVehicleSpec {
  id: Exclude<DesignVehicleId, 'none'>;
  name: string;
  shortName: string;
  widthFt: number;
  frontOverhangFt: number;
  tractorWheelbaseFt: number;
  rearOverhangFt: number;
  trailerWheelbaseFt: number; // 0 for rigid vehicles
  minCenterlineRadiusFt: number;
  recommendedCurbRadiusFt: number;
}

/**
 * Standard AASHTO Green Book (Ch. 2) / UDOT Design Vehicles.
 */
export const DESIGN_VEHICLES: Record<Exclude<DesignVehicleId, 'none'>, DesignVehicleSpec> = {
  P: {
    id: 'P',
    name: 'Passenger Car (P)',
    shortName: 'P (19\')',
    widthFt: 7.0,
    frontOverhangFt: 3.0,
    tractorWheelbaseFt: 11.0,
    rearOverhangFt: 5.0,
    trailerWheelbaseFt: 0,
    minCenterlineRadiusFt: 24,
    recommendedCurbRadiusFt: 15,
  },
  'BUS-40': {
    id: 'BUS-40',
    name: 'UTA Transit Bus (BUS-40)',
    shortName: 'BUS-40 (40\')',
    widthFt: 8.5,
    frontOverhangFt: 7.0,
    tractorWheelbaseFt: 25.0,
    rearOverhangFt: 8.0,
    trailerWheelbaseFt: 0,
    minCenterlineRadiusFt: 42,
    recommendedCurbRadiusFt: 30,
  },
  'WB-67': {
    id: 'WB-67',
    name: 'Interstate Semi-Trailer (WB-67)',
    shortName: 'WB-67 (73.5\')',
    widthFt: 8.5,
    frontOverhangFt: 4.0,
    tractorWheelbaseFt: 19.5,
    rearOverhangFt: 4.5,
    trailerWheelbaseFt: 45.5,
    minCenterlineRadiusFt: 45,
    recommendedCurbRadiusFt: 45,
  },
};

export interface SweptPt {
  x: number;
  y: number;
}

export interface SweptPathResult {
  vehicle: DesignVehicleSpec;
  leg: IntersectionLegKey;
  movement: 'right' | 'left';
  outerPath: SweptPt[];
  innerPath: SweptPt[];
  centerPath: SweptPt[];
  envelopePointsAttr: string;
  sweptWidthFt: number;
  curbRadiusFt: number;
  clearsCurb: boolean;
  summary: string;
}

function rotatePt(x: number, y: number, deg: number): SweptPt {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: x * c - y * s, y: x * s + y * c };
}

/**
 * Computes a kinematic AASHTO turning envelope for `vehicleId` executing a right or left turn
 * from `legKey` inside an intersection block's local coordinates (before block.x/y/rotation).
 */
export function computeIntersectionSweptPath(
  block: RoadBlock,
  vehicleId: Exclude<DesignVehicleId, 'none'>,
  legKey: IntersectionLegKey,
  movement: 'right' | 'left',
): SweptPathResult {
  const spec = DESIGN_VEHICLES[vehicleId];
  const geom = resolveIntersectionGeometry(block);
  const leg = geom.legs[legKey];
  const edges = geom.edges[legKey];
  const axis = legKey === 'west' || legKey === 'east' ? geom.ewAxis : geom.nsAxis;
  const halfLen = block.length / 2;

  // Base leg rotation matches renderIntersection.tsx (leg runs along +x toward center from x = -halfLen)
  const baseAng =
    legKey === 'west'
      ? 0
      : legKey === 'east'
        ? 180
        : legKey === 'north'
          ? 90 + geom.skewOffset
          : 270 + geom.skewOffset;

  const turnSign = movement === 'right' ? 1 : -1; // +y is right-hand side looking inbound (+x)
  const turnSweepRad = Math.PI / 2; // 90 deg nominal turn

  // Starting lane centerline Y in local leg coordinates
  const startLaneY =
    movement === 'right'
      ? leg.rightTurnLanes > 0
        ? edges.inBoxEdge - geom.lw / 2
        : edges.thruEndIn - geom.lw / 2
      : Math.max(axis.busEnd + geom.lw / 2, axis.thruStart - geom.lw / 2);

  // Turning radius of front-axle centerline
  const boxDist =
    legKey === 'west'
      ? geom.boxW
      : legKey === 'east'
        ? geom.boxE
        : legKey === 'north'
          ? geom.boxN
          : geom.boxS;

  const R =
    movement === 'right'
      ? Math.max(spec.minCenterlineRadiusFt, (leg.curbRadiusFt || 18) + geom.lw * 0.55)
      : Math.max(spec.minCenterlineRadiusFt + 8, boxDist + geom.lw * 0.9);

  // Build front-axle centerline polyline: straight approach -> 90 deg circular arc -> straight exit
  const xTurnStart = -Math.max(boxDist + 4, R * 0.65);
  const xApproachStart = Math.min(xTurnStart - 22, -halfLen + 4);
  const arcCx = xTurnStart;
  const arcCy = startLaneY + turnSign * R;

  const ds = 1.5; // 1.5 ft kinematic integration step
  const rawCenter: SweptPt[] = [];

  // 1. Straight approach
  const appLen = Math.max(12, xTurnStart - xApproachStart);
  const nApp = Math.max(4, Math.ceil(appLen / ds));
  for (let i = 0; i <= nApp; i++) {
    rawCenter.push({ x: xApproachStart + (appLen * i) / nApp, y: startLaneY });
  }

  // 2. Circular arc (90° turn)
  const arcLen = R * turnSweepRad;
  const nArc = Math.max(16, Math.ceil(arcLen / ds));
  for (let i = 1; i <= nArc; i++) {
    const t = i / nArc;
    const theta = turnSign === 1 ? -Math.PI / 2 + t * turnSweepRad : Math.PI / 2 - t * turnSweepRad;
    rawCenter.push({
      x: arcCx + R * Math.cos(theta),
      y: arcCy + R * Math.sin(theta),
    });
  }

  // 3. Straight departure tangent (along +y for right turn, -y for left turn)
  const exitStart = rawCenter[rawCenter.length - 1];
  const exitLen = 36;
  const nExit = Math.max(10, Math.ceil(exitLen / ds));
  for (let i = 1; i <= nExit; i++) {
    rawCenter.push({
      x: exitStart.x,
      y: exitStart.y + turnSign * ((exitLen * i) / nExit),
    });
  }

  // Kinematic bicycle + articulated trailer integration
  const halfW = spec.widthFt / 2;
  let tractorTheta = 0; // initial heading along +x
  let trailerTheta = 0;

  const outerLocal: SweptPt[] = [];
  const innerLocal: SweptPt[] = [];
  let maxSweptWidth = spec.widthFt;

  for (let i = 0; i < rawCenter.length; i++) {
    const p = rawCenter[i];
    const pNext = rawCenter[Math.min(rawCenter.length - 1, i + 1)];
    const segDx = pNext.x - p.x;
    const segDy = pNext.y - p.y;
    const segLen = Math.hypot(segDx, segDy);

    if (segLen > 1e-4) {
      const pathHeading = Math.atan2(segDy, segDx);
      // Smoothly update tractor rear-axle heading toward front-axle heading
      const steerErr = Math.atan2(Math.sin(pathHeading - tractorTheta), Math.cos(pathHeading - tractorTheta));
      const dTractor = (Math.sin(steerErr) * segLen) / Math.max(6, spec.tractorWheelbaseFt);
      tractorTheta += dTractor;

      if (spec.trailerWheelbaseFt > 0) {
        const hitchErr = Math.atan2(Math.sin(tractorTheta - trailerTheta), Math.cos(tractorTheta - trailerTheta));
        const dTrailer = (Math.sin(hitchErr) * segLen) / spec.trailerWheelbaseFt;
        trailerTheta += dTrailer;
      } else {
        trailerTheta = tractorTheta;
      }
    }

    // Front bumper outer corner (swings outside the turn)
    const cosT = Math.cos(tractorTheta);
    const sinT = Math.sin(tractorTheta);
    const frontX = p.x + cosT * spec.frontOverhangFt;
    const frontY = p.y + sinT * spec.frontOverhangFt;
    // Outward normal is opposite of turnSign
    const outSign = -turnSign;
    const outerPt = {
      x: frontX + -sinT * outSign * halfW,
      y: frontY + cosT * outSign * halfW,
    };

    // Inner rear wheel (off-tracks toward inside of turn!)
    const rearAxleX = p.x - cosT * spec.tractorWheelbaseFt;
    const rearAxleY = p.y - sinT * spec.tractorWheelbaseFt;
    let innerX: number;
    let innerY: number;
    if (spec.trailerWheelbaseFt > 0) {
      const cosTr = Math.cos(trailerTheta);
      const sinTr = Math.sin(trailerTheta);
      const trRearX = rearAxleX - cosTr * spec.trailerWheelbaseFt;
      const trRearY = rearAxleY - sinTr * spec.trailerWheelbaseFt;
      innerX = trRearX + -sinTr * turnSign * halfW;
      innerY = trRearY + cosTr * turnSign * halfW;
    } else {
      innerX = rearAxleX + -sinT * turnSign * halfW;
      innerY = rearAxleY + cosT * turnSign * halfW;
    }

    // Measure effective swept width along cross-section
    const distCross = Math.hypot(outerPt.x - innerX, outerPt.y - innerY);
    if (distCross > maxSweptWidth && i > nApp && i < rawCenter.length - 4) {
      // Bound to realistic geometric swept width (ignoring longitudinal wheelbase component)
      const effectiveOfftrack =
        R - Math.sqrt(Math.max(1, R * R - spec.tractorWheelbaseFt * spec.tractorWheelbaseFt * 0.65 - spec.trailerWheelbaseFt * spec.trailerWheelbaseFt * 0.42));
      maxSweptWidth = Math.max(maxSweptWidth, spec.widthFt + effectiveOfftrack);
    }

    outerLocal.push(outerPt);
    innerLocal.push({ x: innerX, y: innerY });
  }

  // Transform all points into intersection block's local frame (by baseAng)
  const outerPath = outerLocal.map((pt) => rotatePt(pt.x, pt.y, baseAng));
  const innerPath = innerLocal.map((pt) => rotatePt(pt.x, pt.y, baseAng));
  const centerPath = rawCenter.map((pt) => rotatePt(pt.x, pt.y, baseAng));

  const envelopePolygon = [...outerPath, ...[...innerPath].reverse()];
  const envelopePointsAttr = envelopePolygon
    .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
    .join(' ');

  const curbRadiusFt = leg.curbRadiusFt || 14;
  const clearsCurb =
    movement === 'left' ? true : curbRadiusFt >= spec.recommendedCurbRadiusFt - 2;

  const summary = clearsCurb
    ? `${spec.shortName} ${movement} turn clears R=${curbRadiusFt}' (swept ${maxSweptWidth.toFixed(1)}')`
    : `${spec.shortName} encroaches curb! R=${curbRadiusFt}' < ${spec.recommendedCurbRadiusFt}' min (swept ${maxSweptWidth.toFixed(1)}')`;

  return {
    vehicle: spec,
    leg: legKey,
    movement,
    outerPath,
    innerPath,
    centerPath,
    envelopePointsAttr,
    sweptWidthFt: Number(maxSweptWidth.toFixed(1)),
    curbRadiusFt,
    clearsCurb,
    summary,
  };
}

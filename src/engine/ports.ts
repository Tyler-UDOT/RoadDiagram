import { getEntranceRampMeta, getExitRampMeta } from '../standards/udotMutcd';
import type {
  CrossSectionProfile,
  Port,
  PortId,
  RoadBlock,
} from '../types/road';
import {
  buildEdgeContract,
  cloneProfile,
  computeCrossSectionLayout,
  makeSideSpec,
} from './crossSection';
import { buildLegPortProfile, resolveIntersectionGeometry } from './intersectionGeometry';

function rotatePoint(dx: number, dy: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: dx * c - dy * s,
    y: dx * s + dy * c,
  };
}

function normAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

export function getCurveExitLocal(block: RoadBlock): {
  x: number;
  y: number;
  angleDeg: number;
  startX: number;
  startY: number;
  radius: number;
  sweepRad: number;
  dir: 1 | -1;
} {
  const angleDeg = block.curveAngleDeg ?? 45;
  const dir: 1 | -1 = block.curveDirection === 'left' ? -1 : 1;
  const layout = computeCrossSectionLayout(block.profile);
  const minR = Math.max(42, Math.abs(layout.outerBottom) + Math.abs(layout.outerTop) + 12);
  const radius = Math.max(minR, block.curveRadiusFt ?? 78);
  const sweepRad = (angleDeg * Math.PI) / 180;
  const halfSweep = sweepRad / 2;
  // Local curve starts at x = -R*sin(halfSweep), curves toward dir (+y right turn, -y left turn)
  const cx = 0;
  const cy = dir * radius;
  const startAngle = dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
  const endAngle = dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;
  const startX = cx + radius * Math.cos(startAngle);
  const startY = cy + radius * Math.sin(startAngle);
  const endX = cx + radius * Math.cos(endAngle);
  const endY = cy + radius * Math.sin(endAngle);
  return { x: endX, y: endY, angleDeg, startX, startY, radius, sweepRad, dir };
}

/**
 * Computes exact east-end and west-end profiles for Exit/Entrance ramps so adjacent blocks
 * automatically detect lane drops, major forks, or lane adds in both EB (bottom -> east)
 * and WB (top -> west) travel directions!
 */
export function getRampDownstreamProfile(block: RoadBlock): CrossSectionProfile {
  const p = cloneProfile(block.profile);
  const side = block.rampSide ?? (block.exitRampDesign === 'left_exit' || block.entranceRampDesign === 'left_hov_slip' ? 'top' : 'bottom');
  if (block.type === 'exit_ramp' && block.exitRampDesign) {
    const meta = getExitRampMeta(block.exitRampDesign);
    const delta = meta.laneDeltaDownstream;
    if (side === 'bottom' || side === 'both') {
      p.bottom.lanes = Math.max(1, p.bottom.lanes + delta);
    }
    if (side === 'top') {
      p.top.lanes = Math.max(1, p.top.lanes + delta);
    }
  } else if (block.type === 'entrance_ramp' && block.entranceRampDesign) {
    const meta = getEntranceRampMeta(block.entranceRampDesign);
    const delta = meta.laneDeltaDownstream;
    if (side === 'bottom' || side === 'both') {
      p.bottom.lanes = Math.min(6, p.bottom.lanes + delta);
    }
    if (side === 'top') {
      p.top.lanes = Math.min(6, p.top.lanes + delta);
    }
  }
  return p;
}

function getRampWestProfile(block: RoadBlock): CrossSectionProfile {
  const p = cloneProfile(block.profile);
  if (block.rampSide !== 'both') return p;
  // When rampSide === 'both', WB (top) mirrors EB, so WB downstream exits/enters toward the west port!
  if (block.type === 'exit_ramp' && block.exitRampDesign) {
    const delta = getExitRampMeta(block.exitRampDesign).laneDeltaDownstream;
    p.top.lanes = Math.max(1, p.top.lanes + delta);
  } else if (block.type === 'entrance_ramp' && block.entranceRampDesign) {
    const delta = getEntranceRampMeta(block.entranceRampDesign).laneDeltaDownstream;
    p.top.lanes = Math.min(6, p.top.lanes + delta);
  }
  return p;
}

/**
 * Computes the world-space port coordinates, outward normals, bottomNormalDeg,
 * and canonical CrossSectionEdgeContract for any block.
 */
export function getBlockPorts(block: RoadBlock): Port[] {
  const rot = block.rotation || 0;
  const halfLen = (block.length || 60) / 2;

  const addLocal = (
    portId: PortId,
    dx: number,
    dy: number,
    localAngle: number,
    profile: CrossSectionProfile,
    role: Port['role'] = 'mainline',
    localBottomNormal = 90,
  ): Port => {
    const p = rotatePoint(dx, dy, rot);
    const angleDeg = normAngle(localAngle + rot);
    const bottomNormalDeg = normAngle(localBottomNormal + rot);
    return {
      blockId: block.id,
      portId,
      x: block.x + p.x,
      y: block.y + p.y,
      angleDeg,
      bottomNormalDeg,
      profile,
      edgeContract: buildEdgeContract(profile, bottomNormalDeg, angleDeg),
      role,
    };
  };

  if (block.type === 'intersection_4way' || block.type === 'intersection_t') {
    const geom = resolveIntersectionGeometry(block);
    const hw = halfLen;
    const skew = geom.skewOffset;

    const westProf = buildLegPortProfile(block, 'west', geom);
    const eastProf = buildLegPortProfile(block, 'east', geom);
    const northProf = buildLegPortProfile(block, 'north', geom);
    const southProf = buildLegPortProfile(block, 'south', geom);

    // North leg sits at angle 90+skew (xOuter = -halfLen -> local point rotated by 90+skew)
    const northPt = rotatePoint(-hw, 0, 90 + skew);
    // South leg sits at angle 270+skew (xOuter = -halfLen -> local point rotated by 270+skew)
    const southPt = rotatePoint(-hw, 0, 270 + skew);

    const ports: Port[] = [
      addLocal('west', -hw, 0, 180, westProf, 'mainline', 90),
      addLocal('east', hw, 0, 0, eastProf, 'mainline', 90),
    ];
    if (geom.legs.north.enabled) {
      ports.push(addLocal('north', northPt.x, northPt.y, 270 + skew, northProf, 'cross_street', 180 + skew));
    }
    if (geom.legs.south.enabled) {
      ports.push(addLocal('south', southPt.x, southPt.y, 90 + skew, southProf, 'cross_street', 180 + skew));
    }
    return ports;
  }

  if (block.type === 'roundabout') {
    const legs = block.roundaboutLegs ?? 4;
    const armHalf = Math.max((block.roundaboutDiameterFt ?? 62) / 2 + 24, halfLen);
    const prof = cloneProfile(block.profile);
    const ports: Port[] = [
      addLocal('west', -armHalf, 0, 180, prof, 'mainline', 90),
      addLocal('east', armHalf, 0, 0, prof, 'mainline', 90),
      addLocal('south', 0, armHalf, 90, prof, 'cross_street', 180),
    ];
    if (legs === 4) {
      ports.push(addLocal('north', 0, -armHalf, 270, prof, 'cross_street', 180));
    }
    return ports;
  }

  if (block.type === 'spui' || block.type === 'cfi') {
    const prof = cloneProfile(block.profile);
    const crossProf = cloneProfile(block.profile);
    crossProf.top = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 5 });
    crossProf.bottom = makeSideSpec({ lanes: 2, curbAndGutter: true, sidewalkWidth: 5 });
    crossProf.medianType = 'raised';
    crossProf.medianWidth = 6;
    return [
      addLocal('west', -halfLen, 0, 180, prof, 'mainline', 90),
      addLocal('east', halfLen, 0, 0, prof, 'mainline', 90),
      addLocal('north', 0, -halfLen * 0.72, 270, crossProf, 'cross_street', 180),
      addLocal('south', 0, halfLen * 0.72, 90, crossProf, 'cross_street', 180),
    ];
  }

  if (block.type === 'exit_ramp') {
    const westProf = getRampWestProfile(block);
    const eastProf = getRampDownstreamProfile(block);
    const layout = computeCrossSectionLayout(block.profile);
    const side = block.rampSide ?? (block.exitRampDesign === 'left_exit' ? 'top' : 'bottom');
    const rampAngle = block.exitRampDesign === 'loop_exit' ? 52 : 24;
    const rampLanes = block.rampLanes ?? getExitRampMeta(block.exitRampDesign ?? 'tapered_1lane').defaultLanes;
    const rampProfile: CrossSectionProfile = {
      roadClass: 'freeway',
      speedLimit: 35,
      laneWidth: 12,
      medianType: 'none',
      medianWidth: 0,
      lightRail: false,
      lightRailDynamicEnvelope: false,
      lightRailPlatform: false,
      top: makeSideSpec({ lanes: 0, shoulderWidth: 4, curbAndGutter: false, sidewalkWidth: 0 }),
      bottom: makeSideSpec({ lanes: rampLanes, shoulderWidth: 8, curbAndGutter: false, sidewalkWidth: 0 }),
    };
    const ports: Port[] = [
      addLocal('west', -halfLen, 0, 180, westProf, 'mainline', 90),
      addLocal('east', halfLen, 0, 0, eastProf, 'mainline', 90),
    ];
    if (side === 'bottom' || side === 'both') {
      ports.push(addLocal('ramp', halfLen * 0.72, layout.asphaltBottom + 20, rampAngle, rampProfile, 'ramp', rampAngle + 90));
    }
    if (side === 'top' || side === 'both') {
      ports.push(addLocal('ramp_top', -halfLen * 0.72, layout.asphaltTop - 20, 180 + rampAngle, rampProfile, 'ramp', 180 + rampAngle + 90));
    }
    return ports;
  }

  if (block.type === 'entrance_ramp') {
    const westProf = getRampWestProfile(block);
    const eastProf = getRampDownstreamProfile(block);
    const layout = computeCrossSectionLayout(block.profile);
    const side = block.rampSide ?? (block.entranceRampDesign === 'left_hov_slip' ? 'top' : 'bottom');
    const rampAngle = block.entranceRampDesign === 'loop_entrance' ? 128 : 156;
    const rampLanes =
      block.rampLanes ?? getEntranceRampMeta(block.entranceRampDesign ?? 'tapered_1lane').defaultLanes;
    const rampProfile: CrossSectionProfile = {
      roadClass: 'freeway',
      speedLimit: 35,
      laneWidth: 12,
      medianType: 'none',
      medianWidth: 0,
      lightRail: false,
      lightRailDynamicEnvelope: false,
      lightRailPlatform: false,
      top: makeSideSpec({ lanes: 0, shoulderWidth: 4, curbAndGutter: false, sidewalkWidth: 0 }),
      bottom: makeSideSpec({ lanes: rampLanes, shoulderWidth: 8, curbAndGutter: false, sidewalkWidth: 0 }),
    };
    const ports: Port[] = [
      addLocal('west', -halfLen, 0, 180, westProf, 'mainline', 90),
      addLocal('east', halfLen, 0, 0, eastProf, 'mainline', 90),
    ];
    if (side === 'bottom' || side === 'both') {
      ports.push(addLocal('ramp', -halfLen * 0.72, layout.asphaltBottom + 20, rampAngle, rampProfile, 'ramp', rampAngle - 90));
    }
    if (side === 'top' || side === 'both') {
      ports.push(addLocal('ramp_top', halfLen * 0.72, layout.asphaltTop - 20, -rampAngle + 180, rampProfile, 'ramp', -rampAngle + 90));
    }
    return ports;
  }

  if (block.type === 'curve') {
    const c = getCurveExitLocal(block);
    const prof = cloneProfile(block.profile);
    const startAngleOut = normAngle(180 + (c.dir === 1 ? -c.angleDeg / 2 : c.angleDeg / 2));
    const endAngleOut = normAngle(c.dir === 1 ? c.angleDeg / 2 : -c.angleDeg / 2);
    return [
      addLocal('west', c.startX, c.startY, startAngleOut, prof, 'mainline', startAngleOut - 90),
      addLocal('east', c.x, c.y, endAngleOut, prof, 'mainline', endAngleOut + 90),
    ];
  }

  // Default straight & corridor blocks: urban_street, rural_highway, rural_passing_lane, interstate, ddi, trail_crossing, bridge_river, runaway_truck_ramp, canyon_road, median_bus_station
  const westProf = cloneProfile(block.profile);
  const eastProf = cloneProfile(block.profile);
  return [
    addLocal('west', -halfLen, 0, 180, westProf, 'mainline'),
    addLocal('east', halfLen, 0, 0, eastProf, 'mainline'),
  ];
}

export function getPortById(block: RoadBlock, portId: PortId): Port | undefined {
  return getBlockPorts(block).find((p) => p.portId === portId);
}

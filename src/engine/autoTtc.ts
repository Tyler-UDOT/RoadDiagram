import { computeTtcMetrics } from '../standards/udotMutcd';
import type {
  RoadBlock,
  RoadsideAsset,
  RoadsideAssetKind,
  WorkZoneOverlay,
} from '../types/road';
import { computeCrossSectionLayout } from './crossSection';

const SIGN_ASSET_KINDS = new Set<RoadsideAssetKind>([
  'sign_stop',
  'sign_yield',
  'sign_speed_limit',
  'sign_one_way',
  'sign_do_not_enter',
  'sign_signal_ahead',
  'sign_lane_ends',
  'sign_merge',
  'sign_ped_crossing',
  'sign_exit_gantry',
  'ttc_sign_rwa',
  'ttc_sign_lane_closed',
  'ttc_sign_detour',
]);

export function isSignAsset(kind: RoadsideAssetKind): boolean {
  return SIGN_ASSET_KINDS.has(kind);
}

/**
 * Snaps a dropped MUTCD sign cleanly to the nearest roadside clear-zone setback
 * and rotates it to face oncoming traffic automatically!
 */
export function snapAssetToNearestRoadside(
  blocks: RoadBlock[],
  x: number,
  y: number,
  kind: RoadsideAssetKind,
): { x: number; y: number; rotation: number; snapped: boolean } {
  if (!isSignAsset(kind) || blocks.length === 0) {
    return { x, y, rotation: 0, snapped: false };
  }

  let bestDist = 42; // snap radius in world ft
  let result = { x, y, rotation: 0, snapped: false };

  for (const b of blocks) {
    if (b.type === 'intersection_4way' || b.type === 'intersection_t' || b.type === 'roundabout') {
      continue;
    }
    const rad = ((b.rotation || 0) * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const dx = x - b.x;
    const dy = y - b.y;
    const lx = dx * cosR + dy * sinR;
    const ly = -dx * sinR + dy * cosR;
    const halfLen = (b.length || 60) / 2;
    if (Math.abs(lx) > halfLen + 14) continue;

    const lay = computeCrossSectionLayout(b.profile);
    const isGantry = kind === 'sign_exit_gantry';
    const targetLocalY = isGantry
      ? ly >= 0
        ? (lay.asphaltBottom + lay.medianHalfWidth) / 2
        : (lay.asphaltTop - lay.medianHalfWidth) / 2
      : ly >= 0
        ? lay.asphaltBottom + 4.5
        : lay.asphaltTop - 4.5;

    const dist = Math.abs(ly - targetLocalY);
    if (dist < bestDist) {
      bestDist = dist;
      const clampedLx = Math.max(-halfLen + 4, Math.min(halfLen - 4, lx));
      const wx = b.x + clampedLx * cosR - targetLocalY * sinR;
      const wy = b.y + clampedLx * sinR + targetLocalY * cosR;
      // Bottom side (EB) faces West oncoming traffic (rotation = b.rotation); Top side (WB) faces East (+180°)
      const faceRot = ly >= 0 ? (b.rotation || 0) : ((b.rotation || 0) + 180) % 360;
      result = { x: wx, y: wy, rotation: faceRot, snapped: true };
    }
  }

  return result;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * One-click "Auto-Build MUTCD TTC Setup" generator for any Work Zone overlay.
 * Inspects the host road block (speed limit, lane width, road class, travel direction)
 * and lays down the Instructor Solution Layer:
 *  - Merging cone taper (MUTCD Table 6C-3)
 *  - Buffer & tangent cone line along the work box
 *  - Flashing Arrow Board at taper start
 *  - Advance Warning Sign series (A / B / C spacing per MUTCD Table 6C-1)
 */
export function generateMutcdTtcSetup(
  wz: WorkZoneOverlay,
  blocks: RoadBlock[],
): { assets: RoadsideAsset[]; summary: string } {
  // Find nearest road block under the work zone
  let hostBlock: RoadBlock | null = null;
  let bestD = Infinity;
  for (const b of blocks) {
    const d = Math.hypot(wz.x - b.x, wz.y - b.y);
    if (d < bestD) {
      bestD = d;
      hostBlock = b;
    }
  }

  const speed = hostBlock?.profile.speedLimit ?? 35;
  const laneW = hostBlock?.profile.laneWidth ?? 12;
  const roadClass = hostBlock?.profile.roadClass ?? 'urban';
  const metrics = computeTtcMetrics(speed, laneW, roadClass);

  const rotDeg = hostBlock ? hostBlock.rotation || 0 : wz.rotation || 0;
  const rad = (rotDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  // Determine whether work zone is on bottom (EB -> traffic moves +x, upstream is -x)
  // or top (WB -> traffic moves -x, upstream is +x)
  let onBottom = true;
  let roadsideYLocal = 22;
  let wzLx = 0;
  let wzLy = 6;

  if (hostBlock) {
    const dx = wz.x - hostBlock.x;
    const dy = wz.y - hostBlock.y;
    wzLx = dx * cosR + dy * sinR;
    wzLy = -dx * sinR + dy * cosR;
    onBottom = wzLy >= 0;
    const lay = computeCrossSectionLayout(hostBlock.profile);
    roadsideYLocal = onBottom ? lay.asphaltBottom + 5.0 : lay.asphaltTop - 5.0;
  }

  const originX = hostBlock ? hostBlock.x : wz.x;
  const originY = hostBlock ? hostBlock.y : wz.y;
  const toWorld = (lx: number, ly: number) => ({
    x: originX + lx * cosR - ly * sinR,
    y: originY + lx * sinR + ly * cosR,
  });

  // Upstream direction sign in block local X (-1 for EB bottom, +1 for WB top)
  const upDir = onBottom ? -1 : 1;
  const wzHalfL = Math.max(10, wz.widthFt / 2);
  const wzHalfH = Math.max(4, wz.heightFt / 2);

  // Tabletop-friendly visual taper & buffer lengths while labeling exact MUTCD L
  const visTaperLen = Math.min(48, Math.max(24, metrics.mergingTaperFt * 0.08));
  const visBufferLen = Math.min(22, Math.max(10, metrics.bufferSpaceFt * 0.06));
  const taperEndLx = wzLx + upDir * (wzHalfL + visBufferLen);
  const taperMidLx = taperEndLx + upDir * (visTaperLen / 2);
  const taperStartLx = taperEndLx + upDir * visTaperLen;

  // Taper angle: angles gently from outer shoulder/curb inward across the closed lane
  const taperAngleLocal = onBottom ? -14 : 166;
  const taperPt = toWorld(taperMidLx, wzLy);
  const tangentPt = toWorld(wzLx, onBottom ? wzLy - wzHalfH - 1.2 : wzLy + wzHalfH + 1.2);
  const arrowPt = toWorld(taperEndLx + upDir * 4, wzLy);

  const signStep = roadClass === 'freeway' ? 28 : 20;
  const sign1Pt = toWorld(taperStartLx + upDir * signStep, roadsideYLocal);
  const sign2Pt = toWorld(taperStartLx + upDir * (signStep * 2), roadsideYLocal);
  const sign3Pt = toWorld(taperStartLx + upDir * (signStep * 3), roadsideYLocal);
  const signRot = onBottom ? rotDeg : (rotDeg + 180) % 360;

  const assets: RoadsideAsset[] = [
    {
      id: uid('ttc-taper'),
      kind: 'ttc_cone_line',
      label: `Merging Taper (L=${metrics.mergingTaperFt}')`,
      x: taperPt.x,
      y: taperPt.y,
      rotation: (rotDeg + taperAngleLocal + 360) % 360,
      lengthFt: Math.round(visTaperLen),
      isSolutionDevice: true,
    },
    {
      id: uid('ttc-tang'),
      kind: 'ttc_cone_line',
      label: `Tangent Cones (${metrics.tangentConeSpacingFt}' OC)`,
      x: tangentPt.x,
      y: tangentPt.y,
      rotation: rotDeg,
      lengthFt: Math.round(wz.widthFt + visBufferLen),
      isSolutionDevice: true,
    },
    {
      id: uid('ttc-ab'),
      kind: 'ttc_arrow_board',
      label: 'Flashing Arrow Board',
      x: arrowPt.x,
      y: arrowPt.y,
      rotation: signRot,
      isSolutionDevice: true,
    },
    {
      id: uid('ttc-s1'),
      kind: 'ttc_sign_lane_closed',
      label: `LANE CLOSED (${metrics.signA}' A)`,
      x: sign1Pt.x,
      y: sign1Pt.y,
      rotation: signRot,
      isSolutionDevice: true,
    },
    {
      id: uid('ttc-s2'),
      kind: 'ttc_sign_rwa',
      label: `ROAD WORK AHEAD (${metrics.signB}' B)`,
      x: sign2Pt.x,
      y: sign2Pt.y,
      rotation: signRot,
      isSolutionDevice: true,
    },
  ];

  // Add 3rd advance warning sign or Flagger for rural/freeway
  if (roadClass === 'rural') {
    assets.push({
      id: uid('ttc-flg'),
      kind: 'ttc_flagger',
      label: 'Flagger Station',
      x: sign1Pt.x,
      y: sign1Pt.y,
      rotation: signRot,
      isSolutionDevice: true,
    });
  } else {
    assets.push({
      id: uid('ttc-s3'),
      kind: 'ttc_sign_detour',
      label: `ADVANCE WARN (${metrics.signC}' C)`,
      x: sign3Pt.x,
      y: sign3Pt.y,
      rotation: signRot,
      isSolutionDevice: true,
    });
  }

  return {
    assets,
    summary: `Generated MUTCD ${speed} mph TTC setup (L=${metrics.mergingTaperFt}' taper, ${metrics.bufferSpaceFt}' buffer, ${assets.length} devices)`,
  };
}

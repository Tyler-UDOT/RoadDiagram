import { computeCrossSectionLayout } from './crossSection';
import { computeTtcMetrics, getSheetWorldMetrics } from '../standards/udotMutcd';
import type {
  Connection,
  DimensionCallout,
  RoadBlock,
  RoadsideAsset,
  ScaleMode,
  SheetSettings,
  WorkZoneOverlay,
} from '../types/road';

/**
 * AASHTO Green Book Ch. 10 & UDOT RDM true longitudinal lengths (feet) by design speed.
 */
export function getGreenBookDecelFt(speedMph: number): number {
  if (speedMph >= 75) return 680;
  if (speedMph >= 70) return 615;
  if (speedMph >= 65) return 570;
  if (speedMph >= 60) return 530;
  if (speedMph >= 55) return 480;
  return 420;
}

export function getGreenBookAccelFt(speedMph: number): number {
  if (speedMph >= 75) return 1200;
  if (speedMph >= 70) return 1050;
  if (speedMph >= 65) return 960;
  if (speedMph >= 60) return 860;
  if (speedMph >= 55) return 720;
  return 580;
}

/**
 * Computes realistic real-life engineering length (ft) for any block based on speed & type.
 */
export function getRealBlockLengthFt(block: RoadBlock): number {
  if (block.realLengthFt && block.realLengthFt > 0) return block.realLengthFt;
  const spd = block.profile.speedLimit || 35;
  switch (block.type) {
    case 'exit_ramp':
      return getGreenBookDecelFt(spd);
    case 'entrance_ramp':
      return getGreenBookAccelFt(spd);
    case 'rural_passing_lane':
      return 1200;
    case 'runaway_truck_ramp':
      return block.escapeRampLengthFt ?? 650;
    case 'spui':
      return 280;
    case 'cfi':
      return 360;
    case 'ddi':
      return 380;
    case 'bridge_river':
      return Math.max(220, (block.riverWidthFt ?? 60) + 120);
    case 'canyon_road':
      return 480;
    case 'median_bus_station':
      return 340;
    case 'interstate':
      return 500;
    case 'rural_highway':
      return 400;
    case 'roundabout':
      return Math.max(180, (block.roundaboutDiameterFt ?? 60) * 2.5);
    case 'intersection_4way':
    case 'intersection_t':
      return 220;
    default:
      return Math.max(block.length, 240);
  }
}

/**
 * Effective rendered length of a block under the active ScaleMode.
 * - tabletop: compact tabletop length (keeps 2.5" miniature lanes)
 * - real_life / fit_to_page: uses true proportional engineering length (mildly normalized so ramps/interchanges look crisp & continuous)
 */
export function getRenderedBlockLength(block: RoadBlock, scaleMode: ScaleMode): number {
  if (scaleMode === 'tabletop') return block.length;
  // Use true real-world engineering length for real_life & fit_to_page!
  return getRealBlockLengthFt(block);
}

export function getRenderedTransitionGap(conn: Connection, scaleMode: ScaleMode): number {
  if (conn.spec.kind === 'flush') return 0;
  if (scaleMode === 'tabletop') {
    return conn.customLengthFt ?? conn.spec.recommendedLengthFt;
  }
  // In real_life & fit_to_page, use true MUTCD taper / weaving distance!
  if (conn.spec.kind === 'weaving_aux') {
    return Math.max(conn.spec.realMutcdTaperFt, 500);
  }
  const ttc = computeTtcMetrics(55, 12, 'urban');
  return conn.customLengthFt ?? Math.max(conn.spec.realMutcdTaperFt || ttc.mergingTaperFt, 60);
}

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/**
 * Computes bounding box of the entire road network in world feet.
 */
export function computeNetworkBounds(
  blocks: RoadBlock[],
  workZones: WorkZoneOverlay[] = [],
  assets: RoadsideAsset[] = [],
  dimensions: DimensionCallout[] = [],
): WorldBounds {
  if (blocks.length === 0) {
    return { minX: 0, minY: 0, maxX: 345.6, maxY: 115.2, width: 345.6, height: 115.2 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x0: number, y0: number, x1: number, y1: number) => {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };

  for (const b of blocks) {
    const lay = computeCrossSectionLayout(b.profile);
    const halfLen = b.length / 2;
    let halfH = Math.max(Math.abs(lay.outerTop), Math.abs(lay.outerBottom), 22);

    if (
      b.type === 'intersection_4way' ||
      b.type === 'intersection_t' ||
      b.type === 'roundabout' ||
      b.type === 'spui' ||
      b.type === 'cfi'
    ) {
      halfH = Math.max(halfH, halfLen);
    } else if (b.type === 'exit_ramp' || b.type === 'entrance_ramp') {
      halfH = Math.max(halfH, Math.abs(lay.asphaltBottom) + 38);
    } else if (b.type === 'runaway_truck_ramp') {
      halfH = Math.max(halfH, Math.abs(lay.asphaltBottom) + 40);
    } else if (b.type === 'bridge_river') {
      halfH = Math.max(halfH, 52);
    } else if (b.type === 'canyon_road') {
      halfH = Math.max(halfH, Math.abs(lay.outerBottom) + (b.canyonAmplitudeFt ?? 14) + 22);
    } else if (b.type === 'curve') {
      halfH = Math.max(halfH, 55);
    }

    const rad = ((b.rotation || 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(rad));
    const s = Math.abs(Math.sin(rad));
    const rx = halfLen * c + halfH * s;
    const ry = halfLen * s + halfH * c;
    include(b.x - rx, b.y - ry, b.x + rx, b.y + ry);
  }

  for (const wz of workZones) {
    include(wz.x - wz.widthFt / 2, wz.y - wz.heightFt / 2, wz.x + wz.widthFt / 2, wz.y + wz.heightFt / 2);
  }
  for (const a of assets) {
    const r = (a.lengthFt ?? 10) / 2;
    include(a.x - r, a.y - r, a.x + r, a.y + r);
  }
  for (const d of dimensions) {
    include(Math.min(d.x1, d.x2) - 4, Math.min(d.y1, d.y2) - 8, Math.max(d.x1, d.x2) + 4, Math.max(d.y1, d.y2) + 8);
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(10, maxX - minX),
    height: Math.max(10, maxY - minY),
  };
}

export interface EffectiveSheetScale {
  scaleMode: ScaleMode;
  viewBoxX: number;
  viewBoxY: number;
  viewBoxWidthFt: number;
  viewBoxHeightFt: number;
  effectiveInchesPerFoot: number;
  effectiveFeetPerInch: number;
  effectiveLaneWidthIn: number; // actual printed width of a 12 ft lane!
  engineeringScaleLabel: string;
  fitsOnSheet: boolean;
  requiredSheetWidthIn: number;
  requiredSheetHeightIn: number;
  networkBounds: WorldBounds;
}

/**
 * Single source of truth for computing SVG viewBox and effective printed scale
 * across all 3 Scale Modes:
 *  - 'tabletop': exact miniature lane width (2.5" default), compressed straight lengths
 *  - 'real_life': exact 1:1 miniature lane width + true Green Book / MUTCD lengths (reports overflow & auto-size sheet dimensions!)
 *  - 'fit_to_page': computes exact uniform engineering scale fitting the entire network cleanly inside W × H with margins
 */
export function computeEffectiveSheetScale(
  sheet: SheetSettings,
  blocks: RoadBlock[],
  workZones: WorkZoneOverlay[] = [],
  assets: RoadsideAsset[] = [],
  dimensions: DimensionCallout[] = [],
): EffectiveSheetScale {
  const base = getSheetWorldMetrics(sheet);
  const bounds = computeNetworkBounds(blocks, workZones, assets, dimensions);
  const padX = Math.max(12, bounds.width * 0.045);
  const padTop = Math.max(10, bounds.height * 0.08);
  const padBottom = Math.max(16, bounds.height * 0.14); // clear room for scale bar & title block

  const neededW = bounds.width + padX * 2;
  const neededH = bounds.height + padTop + padBottom;
  const requiredSheetWidthIn = Math.ceil(neededW * base.inchesPerFoot);
  const requiredSheetHeightIn = Math.ceil(neededH * base.inchesPerFoot);

  if (sheet.scaleMode === 'fit_to_page' && blocks.length > 0) {
    const scaleX = sheet.widthIn / neededW; // inches per foot
    const scaleY = sheet.heightIn / neededH;
    const effectiveInchesPerFoot = Math.min(scaleX, scaleY);
    const effectiveFeetPerInch = 1 / effectiveInchesPerFoot;
    const viewBoxWidthFt = sheet.widthIn / effectiveInchesPerFoot;
    const viewBoxHeightFt = sheet.heightIn / effectiveInchesPerFoot;

    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2 + (padBottom - padTop) * 0.25;
    const viewBoxX = cx - viewBoxWidthFt / 2;
    const viewBoxY = cy - viewBoxHeightFt / 2;
    const effectiveLaneWidthIn = effectiveInchesPerFoot * 12;

    return {
      scaleMode: 'fit_to_page',
      viewBoxX,
      viewBoxY,
      viewBoxWidthFt,
      viewBoxHeightFt,
      effectiveInchesPerFoot,
      effectiveFeetPerInch,
      effectiveLaneWidthIn,
      engineeringScaleLabel: `1" = ${effectiveFeetPerInch.toFixed(effectiveFeetPerInch >= 10 ? 0 : 1)}'`,
      fitsOnSheet: true,
      requiredSheetWidthIn,
      requiredSheetHeightIn,
      networkBounds: bounds,
    };
  }

  // 'tabletop' and 'real_life' both keep exact requested printedLaneWidthIn (2.5" default)
  const fitsOnSheet =
    bounds.minX >= -2 &&
    bounds.minY >= -2 &&
    bounds.maxX <= base.sheetWidthFt + 2 &&
    bounds.maxY <= base.sheetHeightFt + 2;

  return {
    scaleMode: sheet.scaleMode,
    viewBoxX: 0,
    viewBoxY: 0,
    viewBoxWidthFt: base.sheetWidthFt,
    viewBoxHeightFt: base.sheetHeightFt,
    effectiveInchesPerFoot: base.inchesPerFoot,
    effectiveFeetPerInch: base.feetPerInch,
    effectiveLaneWidthIn: sheet.printedLaneWidthIn,
    engineeringScaleLabel: base.engineeringScaleLabel,
    fitsOnSheet,
    requiredSheetWidthIn,
    requiredSheetHeightIn,
    networkBounds: bounds,
  };
}

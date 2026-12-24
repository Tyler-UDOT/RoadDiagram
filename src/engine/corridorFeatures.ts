import type {
  RoadBlock,
  UtilityKind,
  UtilityRunConfig,
  WorkZoneOverlay,
} from '../types/road';
import { createId } from '../utils/id';
import { computeCrossSectionLayout } from './crossSection';
import { getCurveExitLocal } from './ports';

export interface ApwaUtilityMeta {
  kind: UtilityKind;
  name: string;
  code: string;
  color: string;
  dashArray: string;
  defaultLabel: string;
  defaultDepthFt: number;
  hasManholes: boolean;
}

/**
 * APWA Uniform Color Code for Subsurface Utilities (OpenRoads SUE / Utah Blue Stakes 811).
 */
export const APWA_UTILITY_META: Record<UtilityKind, ApwaUtilityMeta> = {
  fiber_its: {
    kind: 'fiber_its',
    name: 'UDOT ATMS / ITS Fiber',
    code: 'ITS',
    color: '#F97316',
    dashArray: '5 2 1.2 2',
    defaultLabel: '2" UDOT ITS',
    defaultDepthFt: 3.0,
    hasManholes: false,
  },
  water: {
    kind: 'water',
    name: 'Culinary Water Main',
    code: 'W',
    color: '#2563EB',
    dashArray: '6 2.2',
    defaultLabel: '8" WATER',
    defaultDepthFt: 5.0,
    hasManholes: false,
  },
  storm: {
    kind: 'storm',
    name: 'Storm Drain Pipe',
    code: 'SD',
    color: '#16A34A',
    dashArray: '7 2.5',
    defaultLabel: '18" SD RCP',
    defaultDepthFt: 6.0,
    hasManholes: true,
  },
  sewer: {
    kind: 'sewer',
    name: 'Sanitary Sewer',
    code: 'SS',
    color: '#15803D',
    dashArray: '3.5 2',
    defaultLabel: '10" SS PVC',
    defaultDepthFt: 8.5,
    hasManholes: true,
  },
  gas: {
    kind: 'gas',
    name: 'Natural Gas Line',
    code: 'G',
    color: '#EAB308',
    dashArray: '4 1.8',
    defaultLabel: '6" GAS HP',
    defaultDepthFt: 3.5,
    hasManholes: false,
  },
  electric: {
    kind: 'electric',
    name: 'Underground Electric',
    code: 'UGP',
    color: '#DC2626',
    dashArray: '4 1.5 1.2 1.5',
    defaultLabel: 'UGP 12kV',
    defaultDepthFt: 3.5,
    hasManholes: false,
  },
};

function makeUtilId(prefix: string): string {
  return createId(`util-${prefix}`);
}

/**
 * Suggests a realistic lateral offset (ft from centerline) for a newly added APWA utility run.
 * When a grass park strip exists between the curb and sidewalk, routes dry/curbside utilities
 * (ITS fiber, gas, electric, water) cleanly inside the grass utility corridor!
 */
export function getSuggestedUtilityOffset(block: RoadBlock, kind: UtilityKind): number {
  const lay = computeCrossSectionLayout(block.profile);
  const botPark = lay.bottom.parkStripBand;
  const topPark = lay.top.parkStripBand;
  const botParkMid = botPark ? (botPark.y0 + botPark.y1) / 2 : lay.asphaltBottom + 3.5;
  const topParkMid = topPark ? (topPark.y0 + topPark.y1) / 2 : lay.asphaltTop - 4.0;

  switch (kind) {
    case 'fiber_its':
      return Number(botParkMid.toFixed(1));
    case 'electric':
      return Number((botPark ? botParkMid + Math.min(1.5, botPark.width * 0.22) : botParkMid + 1.5).toFixed(1));
    case 'gas':
      return Number(topParkMid.toFixed(1));
    case 'water':
      return Number((topPark ? topParkMid - Math.min(1.5, topPark.width * 0.22) : lay.asphaltTop + 3.5).toFixed(1));
    case 'storm':
      return Number((lay.asphaltBottom - 2.5).toFixed(1));
    case 'sewer':
      return 0;
  }
}

/**
 * Generates standard UDOT / municipal subsurface utility offsets for a block
 * (1-click "Typical Utilities" in Simple Mode, editable per-run in Engineer Mode).
 * Automatically routes curbside utilities inside the grass park strip when present.
 */
export function createTypicalUtilitiesForBlock(block: RoadBlock): UtilityRunConfig[] {
  const lay = computeCrossSectionLayout(block.profile);
  const rc = block.profile.roadClass;
  const botCurb = lay.asphaltBottom;
  const topCurb = lay.asphaltTop;

  if (rc === 'freeway') {
    return [
      {
        id: makeUtilId('its'),
        kind: 'fiber_its',
        offsetFt: Number((botCurb + 4).toFixed(1)),
        label: '2" UDOT ATMS FIBER',
        sueLevel: 'QL-B',
        depthFt: 3.0,
        hasManholes: false,
      },
      {
        id: makeUtilId('sd'),
        kind: 'storm',
        offsetFt: Number((topCurb - 3).toFixed(1)),
        label: '24" SD RCP',
        sueLevel: 'QL-B',
        depthFt: 6.5,
        hasManholes: true,
      },
    ];
  }

  if (rc === 'rural') {
    return [
      {
        id: makeUtilId('its'),
        kind: 'fiber_its',
        offsetFt: Number((botCurb + 4.5).toFixed(1)),
        label: '2" UDOT ITS',
        sueLevel: 'QL-C',
        depthFt: 3.0,
        hasManholes: false,
      },
      {
        id: makeUtilId('gas'),
        kind: 'gas',
        offsetFt: Number((topCurb - 4.5).toFixed(1)),
        label: '6" GAS HP',
        sueLevel: 'QL-B',
        depthFt: 3.5,
        hasManholes: false,
      },
    ];
  }

  // Urban arterial / street typical municipal cross-section:
  // Place curbside ITS Fiber, Gas, and Water cleanly inside grass park strips when available!
  const botPark = lay.bottom.parkStripBand;
  const topPark = lay.top.parkStripBand;
  const itsOff = botPark ? (botPark.y0 + botPark.y1) / 2 : botCurb + 3.5;
  const gasOff = topPark ? (topPark.y0 + topPark.y1) / 2 : topCurb - 4.0;
  const waterOff = topPark
    ? topPark.y0 + (topPark.y1 - topPark.y0) * 0.25
    : topCurb + 3.5;

  return [
    {
      id: makeUtilId('sd'),
      kind: 'storm',
      offsetFt: Number((botCurb - 2.5).toFixed(1)),
      label: '18" SD RCP',
      sueLevel: 'QL-B',
      depthFt: 6.0,
      hasManholes: true,
    },
    {
      id: makeUtilId('w'),
      kind: 'water',
      offsetFt: Number(waterOff.toFixed(1)),
      label: '8" WATER DIP',
      sueLevel: 'QL-B',
      depthFt: 5.0,
      hasManholes: false,
    },
    {
      id: makeUtilId('its'),
      kind: 'fiber_its',
      offsetFt: Number(itsOff.toFixed(1)),
      label: '2" UDOT ITS',
      sueLevel: 'QL-A',
      depthFt: 3.0,
      hasManholes: false,
    },
    {
      id: makeUtilId('gas'),
      kind: 'gas',
      offsetFt: Number(gasOff.toFixed(1)),
      label: '6" GAS',
      sueLevel: 'QL-B',
      depthFt: 3.5,
      hasManholes: false,
    },
  ];
}

export interface UtilityConflict {
  id: string;
  blockId: string;
  workZoneId: string;
  utility: UtilityRunConfig;
  worldX: number;
  worldY: number;
  message: string;
}

/**
 * Checks whether any excavation or manhole Work Zone overlaps a buried utility run
 * (Utah Blue Stakes 811 SUE Conflict Detection).
 */
export function detectUtilityConflicts(
  blocks: RoadBlock[],
  workZones: WorkZoneOverlay[],
): UtilityConflict[] {
  const conflicts: UtilityConflict[] = [];
  const digZones = workZones.filter((w) => w.kind === 'excavation' || w.kind === 'manhole');
  if (digZones.length === 0) return conflicts;

  for (const block of blocks) {
    const utils = block.utilities;
    if (!utils || utils.length === 0) continue;
    const halfLen = (block.length || 60) / 2;
    const rad = ((block.rotation || 0) * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    if (block.type === 'curve') {
      const c = getCurveExitLocal(block);
      const cy = c.dir * c.radius;
      const halfSweep = c.sweepRad / 2;
      const a0 = c.dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
      const a1 = c.dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;
      const aMin = Math.min(a0, a1);
      const aMax = Math.max(a0, a1);

      for (const wz of digZones) {
        const dx = wz.x - block.x;
        const dy = wz.y - block.y;
        const lx = dx * cosR + dy * sinR;
        const ly = -dx * sinR + dy * cosR;
        const wzRad = Math.max(4, Math.max(wz.widthFt, wz.heightFt) / 2);

        const relX = lx;
        const relY = ly - cy;
        const distFromCenter = Math.hypot(relX, relY);
        const angle = Math.atan2(relY, relX);
        const angMargin = wzRad / Math.max(12, c.radius);
        if (angle < aMin - angMargin || angle > aMax + angMargin) continue;

        for (const u of utils) {
          const rUtil = c.radius - c.dir * u.offsetFt;
          if (rUtil <= 4) continue;
          if (Math.abs(distFromCenter - rUtil) <= wzRad + 1.5) {
            const clampedAng = Math.max(aMin, Math.min(aMax, angle));
            const cxLocal = rUtil * Math.cos(clampedAng);
            const cyLocal = cy + rUtil * Math.sin(clampedAng);
            const worldX = block.x + cxLocal * cosR - cyLocal * sinR;
            const worldY = block.y + cxLocal * sinR + cyLocal * cosR;
            conflicts.push({
              id: `conf-${block.id}-${wz.id}-${u.id}`,
              blockId: block.id,
              workZoneId: wz.id,
              utility: u,
              worldX,
              worldY,
              message: `811 CONFLICT: ${u.label} (${u.sueLevel})`,
            });
          }
        }
      }
      continue;
    }

    for (const wz of digZones) {
      // Transform work zone center into block local coords
      const dx = wz.x - block.x;
      const dy = wz.y - block.y;
      const lx = dx * cosR + dy * sinR;
      const ly = -dx * sinR + dy * cosR;

      const wzHalfX = Math.max(4, wz.widthFt / 2);
      const wzHalfY = Math.max(4, wz.heightFt / 2);

      // Must overlap longitudinally along the block
      if (lx + wzHalfX < -halfLen || lx - wzHalfX > halfLen) continue;

      for (const u of utils) {
        if (Math.abs(ly - u.offsetFt) <= wzHalfY + 1.5) {
          // Exact conflict point projected onto utility line in world coords
          const cxLocal = Math.max(-halfLen + 4, Math.min(halfLen - 4, lx));
          const cyLocal = u.offsetFt;
          const worldX = block.x + cxLocal * cosR - cyLocal * sinR;
          const worldY = block.y + cxLocal * sinR + cyLocal * cosR;
          conflicts.push({
            id: `conf-${block.id}-${wz.id}-${u.id}`,
            blockId: block.id,
            workZoneId: wz.id,
            utility: u,
            worldX,
            worldY,
            message: `811 CONFLICT: ${u.label} (${u.sueLevel})`,
          });
        }
      }
    }
  }

  return conflicts;
}

export interface LightingPoleLocal {
  x: number;
  y: number;
  armDirY: number; // +1 points toward +y, -1 points toward -y, 0 = double-arm or high-mast
  armLenFt: number;
  poolRadiusFt: number;
  isDoubleArm: boolean;
  isHighMast: boolean;
}

/**
 * Computes auto-spaced roadway lighting pole positions in a block's local coordinates.
 */
export function computeBlockLightingPoles(block: RoadBlock): LightingPoleLocal[] {
  const cfg = block.lighting;
  if (!cfg || cfg.layout === 'none') return [];
  const lay = computeCrossSectionLayout(block.profile);
  const len = block.length || 80;
  const halfLen = len / 2;
  const spacing = Math.max(40, Math.min(300, cfg.spacingFt || (block.profile.roadClass === 'freeway' ? 160 : 100)));
  // Scale down spacing visually in tabletop lengths so poles are always visible on 80-240 ft blocks
  const visualStep = Math.min(spacing, Math.max(36, Math.min(spacing * 0.55, len * 0.45)));
  const count = Math.max(1, Math.floor(len / visualStep));
  const poles: LightingPoleLocal[] = [];

  for (let i = 0; i < count; i++) {
    const x = -halfLen + ((i + 0.5) / count) * len;
    if (cfg.layout === 'median_double') {
      poles.push({
        x,
        y: 0,
        armDirY: 0,
        armLenFt: 7,
        poolRadiusFt: 24,
        isDoubleArm: true,
        isHighMast: false,
      });
    } else if (cfg.layout === 'high_mast') {
      const side = i % 2 === 0 ? 1 : -1;
      const y = side === 1 ? lay.asphaltBottom + 9 : lay.asphaltTop - 9;
      poles.push({
        x,
        y,
        armDirY: -side,
        armLenFt: 0,
        poolRadiusFt: 44,
        isDoubleArm: false,
        isHighMast: true,
      });
    } else if (cfg.layout === 'curbside_opposite') {
      poles.push({
        x,
        y: lay.asphaltTop - 3.5,
        armDirY: 1,
        armLenFt: 8,
        poolRadiusFt: 20,
        isDoubleArm: false,
        isHighMast: false,
      });
      poles.push({
        x,
        y: lay.asphaltBottom + 3.5,
        armDirY: -1,
        armLenFt: 8,
        poolRadiusFt: 20,
        isDoubleArm: false,
        isHighMast: false,
      });
    } else {
      // curbside_staggered
      const side = i % 2 === 0 ? 1 : -1;
      const y = side === 1 ? lay.asphaltBottom + 3.5 : lay.asphaltTop - 3.5;
      poles.push({
        x,
        y,
        armDirY: -side,
        armLenFt: 8,
        poolRadiusFt: 20,
        isDoubleArm: false,
        isHighMast: false,
      });
    }
  }

  return poles;
}

export interface CurveOffsetArc {
  d: string;
  midX: number;
  midY: number;
  midTangentDeg: number;
  radiusEff: number;
}

/**
 * Samples an exact SVG circular arc path at signed lateral offset `offsetFt`
 * (+ = bottom/right of heading, - = top/left of heading) along a `'curve'` block.
 * Enables utilities, lighting, sound/retaining walls, and R/W lines to follow horizontal curves smoothly!
 */
export function buildCurveOffsetArcPath(block: RoadBlock, offsetFt: number): CurveOffsetArc | null {
  if (block.type !== 'curve') return null;
  const c = getCurveExitLocal(block);
  const rEff = Math.max(8, c.radius - c.dir * offsetFt);
  const cy = c.dir * c.radius;
  const halfSweep = c.sweepRad / 2;
  const startAngle = c.dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
  const endAngle = c.dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;
  const midAngle = (startAngle + endAngle) / 2;

  const x0 = rEff * Math.cos(startAngle);
  const y0 = cy + rEff * Math.sin(startAngle);
  const x1 = rEff * Math.cos(endAngle);
  const y1 = cy + rEff * Math.sin(endAngle);
  const midX = rEff * Math.cos(midAngle);
  const midY = cy + rEff * Math.sin(midAngle);
  const sweepFlag = c.dir === 1 ? 1 : 0;

  return {
    d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${rEff.toFixed(2)} ${rEff.toFixed(2)} 0 0 ${sweepFlag} ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    midX,
    midY,
    midTangentDeg: 0,
    radiusEff: rEff,
  };
}

export interface CurvedLightingPole {
  x: number;
  y: number;
  armEndX: number;
  armEndY: number;
  poolRadiusFt: number;
  isDoubleArm: boolean;
  arm2EndX?: number;
  arm2EndY?: number;
  isHighMast: boolean;
}

/**
 * Computes auto-spaced lighting poles arranged radially along a `'curve'` block's arc.
 */
export function computeCurvedLightingPoles(block: RoadBlock): CurvedLightingPole[] {
  const cfg = block.lighting;
  if (block.type !== 'curve' || !cfg || cfg.layout === 'none') return [];
  const c = getCurveExitLocal(block);
  const lay = computeCrossSectionLayout(block.profile);
  const arcLen = Math.max(20, c.radius * c.sweepRad);
  const spacing = Math.max(40, Math.min(300, cfg.spacingFt || 110));
  const visualStep = Math.min(spacing, Math.max(34, Math.min(spacing * 0.55, arcLen * 0.45)));
  const count = Math.max(1, Math.floor(arcLen / visualStep));

  const cy = c.dir * c.radius;
  const halfSweep = c.sweepRad / 2;
  const startAngle = c.dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
  const endAngle = c.dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;

  const ptAt = (ang: number, offsetFt: number) => {
    const r = Math.max(8, c.radius - c.dir * offsetFt);
    return { x: r * Math.cos(ang), y: cy + r * Math.sin(ang) };
  };

  const poles: CurvedLightingPole[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const ang = startAngle + (endAngle - startAngle) * t;

    if (cfg.layout === 'median_double') {
      const p = ptAt(ang, 0);
      const a1 = ptAt(ang, -7);
      const a2 = ptAt(ang, 7);
      poles.push({
        x: p.x,
        y: p.y,
        armEndX: a1.x,
        armEndY: a1.y,
        arm2EndX: a2.x,
        arm2EndY: a2.y,
        poolRadiusFt: 24,
        isDoubleArm: true,
        isHighMast: false,
      });
    } else if (cfg.layout === 'high_mast') {
      const off = i % 2 === 0 ? lay.asphaltBottom + 9 : lay.asphaltTop - 9;
      const p = ptAt(ang, off);
      poles.push({
        x: p.x,
        y: p.y,
        armEndX: p.x,
        armEndY: p.y,
        poolRadiusFt: 44,
        isDoubleArm: false,
        isHighMast: true,
      });
    } else if (cfg.layout === 'curbside_opposite') {
      const pT = ptAt(ang, lay.asphaltTop - 3.5);
      const eT = ptAt(ang, lay.asphaltTop + 4.5);
      const pB = ptAt(ang, lay.asphaltBottom + 3.5);
      const eB = ptAt(ang, lay.asphaltBottom - 4.5);
      poles.push(
        { x: pT.x, y: pT.y, armEndX: eT.x, armEndY: eT.y, poolRadiusFt: 20, isDoubleArm: false, isHighMast: false },
        { x: pB.x, y: pB.y, armEndX: eB.x, armEndY: eB.y, poolRadiusFt: 20, isDoubleArm: false, isHighMast: false },
      );
    } else {
      const isBot = i % 2 === 0;
      const p = ptAt(ang, isBot ? lay.asphaltBottom + 3.5 : lay.asphaltTop - 3.5);
      const e = ptAt(ang, isBot ? lay.asphaltBottom - 4.5 : lay.asphaltTop + 4.5);
      poles.push({ x: p.x, y: p.y, armEndX: e.x, armEndY: e.y, poolRadiusFt: 20, isDoubleArm: false, isHighMast: false });
    }
  }
  return poles;
}


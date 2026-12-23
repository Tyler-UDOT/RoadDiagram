import type {
  RoadBlock,
  UtilityKind,
  UtilityRunConfig,
  WorkZoneOverlay,
} from '../types/road';
import { computeCrossSectionLayout } from './crossSection';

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
  return `util-${prefix}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Generates standard UDOT / municipal subsurface utility offsets for a block
 * (1-click "Typical Utilities" in Simple Mode, editable per-run in Engineer Mode).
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

  // Urban arterial / street typical municipal cross-section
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
      offsetFt: Number((topCurb + 3.5).toFixed(1)),
      label: '8" WATER DIP',
      sueLevel: 'QL-B',
      depthFt: 5.0,
      hasManholes: false,
    },
    {
      id: makeUtilId('its'),
      kind: 'fiber_its',
      offsetFt: Number((botCurb + 3.5).toFixed(1)),
      label: '2" UDOT ITS',
      sueLevel: 'QL-A',
      depthFt: 3.0,
      hasManholes: false,
    },
    {
      id: makeUtilId('gas'),
      kind: 'gas',
      offsetFt: Number((topCurb - 4.0).toFixed(1)),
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

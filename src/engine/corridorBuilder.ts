import { createDefaultBlock } from '../standards/presets';
import type {
  BlockType,
  Connection,
  IntersectionLegConfig,
  PortId,
  RoadBlock,
} from '../types/road';
import { alignProfileToNormal, cloneProfile } from './crossSection';
import { defaultLeg } from './intersectionGeometry';
import { getPortById } from './ports';
import { analyzePortTransition } from './snapAndConnect';

export type PortExtensionOptionId =
  | 'continue_street'
  | 'curve_right'
  | 'curve_left'
  | 'next_intersection'
  | 't_intersection'
  | 'bus_station'
  | 'bridge_river'
  | 'trail_crossing'
  | 'lane_taper';

export interface PortExtensionOption {
  id: PortExtensionOptionId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
}

export const PORT_EXTENSION_OPTIONS: PortExtensionOption[] = [
  {
    id: 'continue_street',
    label: 'Continue Road',
    shortLabel: 'Road',
    description: 'Flush linked road matching this leg cross-section',
    icon: '🛣️',
  },
  {
    id: 'curve_right',
    label: 'Curve Right (45°)',
    shortLabel: 'Curve R',
    description: 'Smooth horizontal curve turning right',
    icon: '↪️',
  },
  {
    id: 'curve_left',
    label: 'Curve Left (45°)',
    shortLabel: 'Curve L',
    description: 'Smooth horizontal curve turning left',
    icon: '↩️',
  },
  {
    id: 'next_intersection',
    label: 'Next 4-Way Intersection',
    shortLabel: '4-Way',
    description: 'Signalized intersection matched to this approach',
    icon: '➕',
  },
  {
    id: 't_intersection',
    label: 'T-Intersection',
    shortLabel: 'T-Int',
    description: '3-leg T-intersection matched to this approach',
    icon: '┳',
  },
  {
    id: 'bus_station',
    label: 'Median BRT Station',
    shortLabel: 'BRT',
    description: 'Center-running bus/rail station platform',
    icon: '🚌',
  },
  {
    id: 'bridge_river',
    label: 'Bridge / Crossing',
    shortLabel: 'Bridge',
    description: 'Bridge deck over river or roadway',
    icon: '🌉',
  },
  {
    id: 'trail_crossing',
    label: 'Trail / Midblock Crosswalk',
    shortLabel: 'Crosswalk',
    description: 'Midblock pedestrian/trail crossing with RRFB',
    icon: '🚶',
  },
  {
    id: 'lane_taper',
    label: 'Lane Drop / Taper Segment',
    shortLabel: 'Taper',
    description: 'Independent segment with MUTCD taper transition',
    icon: '📐',
  },
];

function normAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Spawns a new RoadBlock directly off an open port with 0.00 ft flush alignment,
 * exact bearing/skew rotation, and matched cross-section profile.
 * Returns the new block and its Connection (defaulting to `syncMode: 'linked'`,
 * or `'independent'` for `'lane_taper'`).
 */
export function spawnExtensionFromPort(
  sourceBlock: RoadBlock,
  sourcePortId: PortId,
  optionId: PortExtensionOptionId,
): { block: RoadBlock; connection: Connection } | null {
  const srcPort = getPortById(sourceBlock, sourcePortId);
  if (!srcPort) return null;

  // Choose block type
  let targetType: BlockType = 'urban_street';
  if (optionId === 'continue_street' || optionId === 'lane_taper') {
    if (sourceBlock.profile.roadClass === 'freeway') targetType = 'interstate';
    else if (sourceBlock.profile.roadClass === 'rural') targetType = 'rural_highway';
    else targetType = 'urban_street';
  } else if (optionId === 'curve_right' || optionId === 'curve_left') {
    targetType = 'curve';
  } else if (optionId === 'next_intersection') {
    targetType = 'intersection_4way';
  } else if (optionId === 't_intersection') {
    targetType = 'intersection_t';
  } else if (optionId === 'bus_station') {
    targetType = 'median_bus_station';
  } else if (optionId === 'bridge_river') {
    targetType = 'bridge_river';
  } else if (optionId === 'trail_crossing') {
    targetType = 'trail_crossing';
  }

  // Decide orientation and mating port:
  // Extending from west (180°) or north (270°) keeps natural upright orientation by mating new block's 'east' port
  // and setting rotation = angleDeg + 180 (e.g. 0° for west, 90° for north).
  // Curves always start from their 'west' port along `angleDeg` so left/right turn direction matches the user's view.
  const outDeg = normAngle(srcPort.angleDeg);
  const preferEastMate =
    targetType !== 'curve' &&
    (sourcePortId === 'west' || sourcePortId === 'north' || (outDeg > 135 && outDeg < 315));
  const targetPortId: PortId = preferEastMate ? 'east' : 'west';
  const curveHalfSweep = targetType === 'curve' ? (optionId === 'curve_left' ? -22.5 : 22.5) : 0;
  const newRotation = preferEastMate ? normAngle(outDeg + 180) : normAngle(outDeg + curveHalfSweep);

  const newBlock = createDefaultBlock(targetType, srcPort.x, srcPort.y);
  newBlock.rotation = newRotation;

  if (optionId === 'curve_right') {
    newBlock.curveDirection = 'right';
    newBlock.curveAngleDeg = 45;
  } else if (optionId === 'curve_left') {
    newBlock.curveDirection = 'left';
    newBlock.curveAngleDeg = 45;
  }

  // Project source port's profile into the new block's canonical +y normal (newRotation + 90)
  const newBottomNormal = normAngle(newRotation + 90);
  const alignedProf = cloneProfile(
    alignProfileToNormal(srcPort.profile, srcPort.bottomNormalDeg, newBottomNormal),
  );

  // For lane_taper, drop 1 lane on the outbound side so an immediate MUTCD taper appears
  if (optionId === 'lane_taper') {
    const outSide = preferEastMate ? alignedProf.top : alignedProf.bottom;
    if (outSide.lanes > 1) {
      outSide.lanes -= 1;
    } else {
      outSide.lanes += 1;
    }
    newBlock.label = 'Lane Taper Segment';
  }

  newBlock.profile = alignedProf;

  // If spawning a new intersection, sync its E/W legs to the incoming corridor profile
  if (targetType === 'intersection_4way' || targetType === 'intersection_t') {
    const makeMatchedLeg = (inSide: typeof alignedProf.bottom, outSide: typeof alignedProf.top): IntersectionLegConfig => ({
      ...defaultLeg(inSide.lanes, outSide.lanes, inSide.bikeLane, inSide.busLane),
      busRedPaint: inSide.busRedPaint,
      bikeGreenPaint: inSide.bikeGreenPaint,
      medianType: alignedProf.medianType,
      medianWidth: alignedProf.medianWidth,
      sidewalkWidth: inSide.sidewalkWidth || 6,
      multipurposeTrail: inSide.multipurposeTrail,
      lightRail: alignedProf.lightRail,
    });
    newBlock.legs = {
      west: makeMatchedLeg(alignedProf.bottom, alignedProf.top),
      east: makeMatchedLeg(alignedProf.top, alignedProf.bottom),
      north: defaultLeg(1, 1, false, false),
      south: defaultLeg(1, 1, false, false),
    };
  }

  // Position newBlock so its mating port lands at exact (srcPort.x, srcPort.y) + recommended transition gap
  const tempTargetPort = getPortById(newBlock, targetPortId);
  if (!tempTargetPort) return null;

  const spec = analyzePortTransition(srcPort, tempTargetPort, sourceBlock, newBlock);
  const gap = spec.recommendedLengthFt;
  const rad = (outDeg * Math.PI) / 180;
  const desiredPortX = srcPort.x + Math.cos(rad) * gap;
  const desiredPortY = srcPort.y + Math.sin(rad) * gap;

  newBlock.x += desiredPortX - tempTargetPort.x;
  newBlock.y += desiredPortY - tempTargetPort.y;

  const finalTargetPort = getPortById(newBlock, targetPortId);
  const finalSpec = finalTargetPort
    ? analyzePortTransition(srcPort, finalTargetPort, sourceBlock, newBlock)
    : spec;

  const connection: Connection = {
    id: makeUid('conn'),
    fromBlockId: sourceBlock.id,
    fromPortId: sourcePortId,
    toBlockId: newBlock.id,
    toPortId: targetPortId,
    dropSide: 'outside',
    showMergeArrows: true,
    showBreakMarks: false,
    syncMode: optionId === 'lane_taper' ? 'independent' : 'linked',
    spec: finalSpec,
  };

  return { block: newBlock, connection };
}

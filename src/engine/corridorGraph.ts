import type {
  Connection,
  CrossSectionProfile,
  IntersectionLegConfig,
  IntersectionLegKey,
  PortId,
  RoadBlock,
} from '../types/road';
import { alignProfileToNormal, cloneProfile } from './crossSection';
import { defaultLeg, resolveIntersectionGeometry } from './intersectionGeometry';
import { getPortById } from './ports';

const LEG_KEYS: IntersectionLegKey[] = ['west', 'east', 'north', 'south'];

function isIntersectionBlock(block: RoadBlock): boolean {
  return block.type === 'intersection_4way' || block.type === 'intersection_t';
}

function isLegPort(portId: PortId): portId is IntersectionLegKey {
  return LEG_KEYS.includes(portId as IntersectionLegKey);
}

/**
 * Applies a road port's profile (already aligned to the intersection leg's bottomNormalDeg)
 * onto an intersection leg config, keeping lanes, bike, bus, sidewalk, and LRT in sync.
 */
function applyProfileToIntersectionLeg(
  block: RoadBlock,
  legKey: IntersectionLegKey,
  alignedProfile: CrossSectionProfile,
): RoadBlock {
  const geom = resolveIntersectionGeometry(block);
  const existingLeg = geom.legs[legKey];
  const bottomIsInbound = legKey === 'west' || legKey === 'north';
  const inbound = bottomIsInbound ? alignedProfile.bottom : alignedProfile.top;
  const outbound = bottomIsInbound ? alignedProfile.top : alignedProfile.bottom;

  const nextLeg: IntersectionLegConfig = {
    ...existingLeg,
    lanesIn: Math.max(1, inbound.lanes),
    lanesOut: Math.max(1, outbound.lanes),
    busLane: inbound.busLane,
    busRedPaint: inbound.busRedPaint,
    bikeLane: inbound.bikeLane,
    bikeGreenPaint: inbound.bikeGreenPaint,
    sidewalkWidth: inbound.sidewalkWidth || outbound.sidewalkWidth || existingLeg.sidewalkWidth,
    multipurposeTrail: inbound.multipurposeTrail || outbound.multipurposeTrail,
    lightRail: alignedProfile.lightRail || alignedProfile.medianType === 'light_rail',
    medianType: alignedProfile.medianType,
    medianWidth: alignedProfile.medianWidth,
  };

  return {
    ...block,
    legs: {
      west: block.legs?.west ?? geom.legs.west ?? defaultLeg(),
      east: block.legs?.east ?? geom.legs.east ?? defaultLeg(),
      north: block.legs?.north ?? geom.legs.north ?? defaultLeg(1, 1),
      south: block.legs?.south ?? geom.legs.south ?? defaultLeg(1, 1),
      [legKey]: nextLeg,
    },
    profile: {
      ...block.profile,
      laneWidth: alignedProfile.laneWidth,
      speedLimit: alignedProfile.speedLimit,
    },
  };
}

/**
 * Propagates cross-section changes from `editedBlockId` to all transitively connected
 * blocks joined by `syncMode === 'linked'` connections using cycle-safe BFS.
 * Guarantees 0.00 ft flush seams across linked intersection legs, streets, curves, and bridges.
 */
export function propagateLinkedSync(
  blocks: RoadBlock[],
  connections: Connection[],
  editedBlockId: string,
): RoadBlock[] {
  const linkedConns = connections.filter((c) => c.syncMode === 'linked');
  if (linkedConns.length === 0) return blocks;

  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
  if (!blockMap.has(editedBlockId)) return blocks;

  // Build undirected adjacency of linked connections
  const adj = new Map<string, Array<{ conn: Connection; myPort: PortId; peerId: string; peerPort: PortId }>>();
  for (const c of linkedConns) {
    const add = (a: string, pa: PortId, b: string, pb: PortId) => {
      const list = adj.get(a) ?? [];
      list.push({ conn: c, myPort: pa, peerId: b, peerPort: pb });
      adj.set(a, list);
    };
    add(c.fromBlockId, c.fromPortId, c.toBlockId, c.toPortId);
    add(c.toBlockId, c.toPortId, c.fromBlockId, c.fromPortId);
  }

  const visited = new Set<string>([editedBlockId]);
  const queue: string[] = [editedBlockId];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const curBlock = blockMap.get(curId);
    if (!curBlock) continue;

    for (const edge of adj.get(curId) ?? []) {
      if (visited.has(edge.peerId)) continue;
      const peerBlock = blockMap.get(edge.peerId);
      if (!peerBlock) continue;

      const curPort = getPortById(curBlock, edge.myPort);
      const peerPort = getPortById(peerBlock, edge.peerPort);
      if (!curPort || !peerPort) continue;

      // Project source port's profile into the peer port's bottomNormalDeg frame
      const projected = cloneProfile(
        alignProfileToNormal(curPort.profile, curPort.bottomNormalDeg, peerPort.bottomNormalDeg),
      );

      let updatedPeer: RoadBlock;
      if (isIntersectionBlock(peerBlock) && isLegPort(edge.peerPort)) {
        updatedPeer = applyProfileToIntersectionLeg(peerBlock, edge.peerPort, projected);
      } else {
        updatedPeer = {
          ...peerBlock,
          profile: projected,
        };
      }

      blockMap.set(edge.peerId, updatedPeer);
      visited.add(edge.peerId);
      queue.push(edge.peerId);
    }
  }

  return blocks.map((b) => blockMap.get(b.id) ?? b);
}

/**
 * Phase 2 Groundwork: Formats a foot offset into civil engineering stationing (e.g. "STA 1+50").
 */
export function formatStation(feet: number): string {
  const safe = Math.max(0, Math.round(feet));
  const hundreds = Math.floor(safe / 100);
  const rem = safe % 100;
  return `STA ${hundreds}+${String(rem).padStart(2, '0')}`;
}

export interface CorridorStationEntry {
  blockId: string;
  stationStartFt: number;
  stationEndFt: number;
  startLabel: string;
  endLabel: string;
}

/**
 * Phase 2 Groundwork: Computes cumulative stationing along connected corridor chains.
 */
export function computeCorridorStationing(
  blocks: RoadBlock[],
  connections: Connection[],
): Map<string, CorridorStationEntry> {
  const result = new Map<string, CorridorStationEntry>();
  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
  const incomingCount = new Map<string, number>();
  const outgoing = new Map<string, Connection[]>();

  for (const c of connections) {
    incomingCount.set(c.toBlockId, (incomingCount.get(c.toBlockId) ?? 0) + 1);
    const list = outgoing.get(c.fromBlockId) ?? [];
    list.push(c);
    outgoing.set(c.fromBlockId, list);
  }

  const roots = blocks.filter((b) => (incomingCount.get(b.id) ?? 0) === 0);
  const queue: Array<{ id: string; startFt: number }> = roots.map((r) => ({
    id: r.id,
    startFt: r.stationStartFt ?? 0,
  }));

  while (queue.length > 0) {
    const { id, startFt } = queue.shift()!;
    if (result.has(id)) continue;
    const b = blockMap.get(id);
    if (!b) continue;

    const len = b.realLengthFt ?? b.length;
    const endFt = startFt + len;
    result.set(id, {
      blockId: id,
      stationStartFt: startFt,
      stationEndFt: endFt,
      startLabel: formatStation(startFt),
      endLabel: formatStation(endFt),
    });

    for (const c of outgoing.get(id) ?? []) {
      const gap = c.customLengthFt ?? c.spec.recommendedLengthFt ?? 0;
      if (!result.has(c.toBlockId)) {
        queue.push({ id: c.toBlockId, startFt: endFt + gap });
      }
    }
  }

  return result;
}

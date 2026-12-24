import type {
  Connection,
  CrossSectionProfile,
  IntersectionLegConfig,
  IntersectionLegKey,
  PortId,
  RoadBlock,
} from '../types/road';
import { alignProfileToNormal, cloneProfile } from './crossSection';
import {
  defaultLeg,
  ensureIntersectionArmClearance,
  getOppositeLegKey,
  resolveIntersectionGeometry,
} from './intersectionGeometry';
import { getCurveExitLocal, getPortById } from './ports';

const LEG_KEYS: IntersectionLegKey[] = ['west', 'east', 'north', 'south'];

function isIntersectionBlock(block: RoadBlock): boolean {
  return block.type === 'intersection_4way' || block.type === 'intersection_t';
}

function isLegPort(portId: PortId): portId is IntersectionLegKey {
  return LEG_KEYS.includes(portId as IntersectionLegKey);
}

/**
 * Applies a road port's profile (already aligned to the intersection leg's bottomNormalDeg)
 * onto an intersection leg config, keeping lanes, bike, bus, sidewalk, park strip, and LRT in sync.
 */
function applyProfileToIntersectionLeg(
  block: RoadBlock,
  legKey: IntersectionLegKey,
  alignedProfile: CrossSectionProfile,
): RoadBlock {
  const geom = resolveIntersectionGeometry(block);
  const existingLeg = geom.legs[legKey];
  const oppKey = getOppositeLegKey(legKey);
  const existingOpp = geom.legs[oppKey];
  const bottomIsInbound = legKey === 'west' || legKey === 'north';
  const inbound = bottomIsInbound ? alignedProfile.bottom : alignedProfile.top;
  const outbound = bottomIsInbound ? alignedProfile.top : alignedProfile.bottom;

  const nextLanesIn = Math.max(1, inbound.lanes);
  const nextLanesOut = Math.max(1, outbound.lanes);
  const nextParkStrip = Math.max(0, inbound.parkStripWidth ?? 0, outbound.parkStripWidth ?? 0);

  const nextLeg: IntersectionLegConfig = {
    ...existingLeg,
    lanesIn: nextLanesIn,
    lanesOut: nextLanesOut,
    busLane: inbound.busLane,
    busRedPaint: inbound.busRedPaint,
    bikeLane: inbound.bikeLane,
    bikeGreenPaint: inbound.bikeGreenPaint,
    sidewalkWidth: inbound.sidewalkWidth ?? outbound.sidewalkWidth ?? existingLeg.sidewalkWidth,
    parkStripWidth: nextParkStrip,
    multipurposeTrail: inbound.multipurposeTrail || outbound.multipurposeTrail,
    lightRail: alignedProfile.lightRail || alignedProfile.medianType === 'light_rail',
    medianType: alignedProfile.medianType,
    medianWidth: alignedProfile.medianWidth,
  };

  // Maintain straight-through receiving lane continuity across the intersection
  const nextOpp: IntersectionLegConfig = existingOpp.enabled
    ? {
        ...existingOpp,
        lanesOut: nextLanesIn,
      }
    : existingOpp;

  const updated: RoadBlock = {
    ...block,
    legs: {
      west: block.legs?.west ?? geom.legs.west ?? defaultLeg(),
      east: block.legs?.east ?? geom.legs.east ?? defaultLeg(),
      north: block.legs?.north ?? geom.legs.north ?? defaultLeg(1, 1),
      south: block.legs?.south ?? geom.legs.south ?? defaultLeg(1, 1),
      [legKey]: nextLeg,
      [oppKey]: nextOpp,
    },
    profile: {
      ...block.profile,
      laneWidth: alignedProfile.laneWidth,
      speedLimit: alignedProfile.speedLimit,
    },
  };
  return ensureIntersectionArmClearance(updated);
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
  if (blocks.length === 0) return result;
  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
  const adj = new Map<string, Array<{ peerId: string; conn: Connection }>>();

  for (const c of connections) {
    if (!blockMap.has(c.fromBlockId) || !blockMap.has(c.toBlockId)) continue;
    const listA = adj.get(c.fromBlockId) ?? [];
    listA.push({ peerId: c.toBlockId, conn: c });
    adj.set(c.fromBlockId, listA);

    const listB = adj.get(c.toBlockId) ?? [];
    listB.push({ peerId: c.fromBlockId, conn: c });
    adj.set(c.toBlockId, listB);
  }

  // Group into undirected connected components so west-port extensions and reversed links are always stationed
  const seenComp = new Set<string>();
  for (const b of blocks) {
    if (seenComp.has(b.id)) continue;
    const compIds: string[] = [];
    const compQueue: string[] = [b.id];
    seenComp.add(b.id);
    while (compQueue.length > 0) {
      const cid = compQueue.shift()!;
      compIds.push(cid);
      for (const edge of adj.get(cid) ?? []) {
        if (!seenComp.has(edge.peerId)) {
          seenComp.add(edge.peerId);
          compQueue.push(edge.peerId);
        }
      }
    }

    // Pick root: explicit stationStartFt first, otherwise westernmost endpoint (degree <= 1), else westernmost block
    const compBlocks = compIds.map((id) => blockMap.get(id)!).filter(Boolean);
    const explicitRoot = compBlocks.find((cb) => cb.stationStartFt !== undefined);
    const endpoints = compBlocks.filter((cb) => (adj.get(cb.id)?.length ?? 0) <= 1);
    const pool = endpoints.length > 0 ? endpoints : compBlocks;
    const root =
      explicitRoot ??
      pool.reduce((best, cur) => (cur.x < best.x || (cur.x === best.x && cur.y < best.y) ? cur : best));

    const queue: Array<{ id: string; startFt: number }> = [
      { id: root.id, startFt: root.stationStartFt ?? 0 },
    ];
    while (queue.length > 0) {
      const { id, startFt } = queue.shift()!;
      if (result.has(id)) continue;
      const cur = blockMap.get(id);
      if (!cur) continue;

      const len = cur.realLengthFt ?? cur.length;
      const endFt = startFt + len;
      result.set(id, {
        blockId: id,
        stationStartFt: startFt,
        stationEndFt: endFt,
        startLabel: formatStation(startFt),
        endLabel: formatStation(endFt),
      });

      for (const edge of adj.get(id) ?? []) {
        if (result.has(edge.peerId)) continue;
        const gap = edge.conn.customLengthFt ?? edge.conn.spec.recommendedLengthFt ?? 0;
        queue.push({ id: edge.peerId, startFt: endFt + gap });
      }
    }
  }

  return result;
}

/**
 * Links every connection in the connected component containing `sourceBlockId`
 * and propagates `sourceBlockId`'s cross-section across the entire corridor chain.
 */
export function syncEntireCorridor(
  blocks: RoadBlock[],
  connections: Connection[],
  sourceBlockId: string,
): { blocks: RoadBlock[]; connections: Connection[] } {
  // Find connected component of sourceBlockId
  const comp = new Set<string>([sourceBlockId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of connections) {
      if (comp.has(c.fromBlockId) && !comp.has(c.toBlockId)) {
        comp.add(c.toBlockId);
        changed = true;
      } else if (comp.has(c.toBlockId) && !comp.has(c.fromBlockId)) {
        comp.add(c.fromBlockId);
        changed = true;
      }
    }
  }

  const nextConns = connections.map((c) =>
    comp.has(c.fromBlockId) && comp.has(c.toBlockId)
      ? { ...c, syncMode: 'linked' as const, customLengthFt: undefined }
      : c,
  );
  const nextBlocks = propagateLinkedSync(blocks, nextConns, sourceBlockId);
  return { blocks: nextBlocks, connections: nextConns };
}

export interface StationTickPoint {
  blockId: string;
  x: number;
  y: number;
  normalX: number;
  normalY: number;
  stationFt: number;
  label: string;
  kind: 'regular' | 'pc' | 'pt' | 'junction';
}

function rotateLocal(dx: number, dy: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/**
 * Samples world-space centerline station ticks (regular interval ticks, curve PC/PT markers,
 * and intersection junction stations) along all corridors in the network.
 */
export function buildCorridorStationTicks(
  blocks: RoadBlock[],
  connections: Connection[],
  intervalFt = 50,
): StationTickPoint[] {
  const stationMap = computeCorridorStationing(blocks, connections);
  const ticks: StationTickPoint[] = [];
  const step = Math.max(25, intervalFt);

  for (const block of blocks) {
    const entry = stationMap.get(block.id);
    if (!entry) continue;
    const rot = block.rotation || 0;
    const rotRad = (rot * Math.PI) / 180;
    const startFt = entry.stationStartFt;
    const endFt = entry.stationEndFt;
    const spanFt = Math.max(1, endFt - startFt);

    // Intersection / Roundabout / SPUI / CFI: emit junction station callout at center
    if (
      block.type === 'intersection_4way' ||
      block.type === 'intersection_t' ||
      block.type === 'roundabout' ||
      block.type === 'spui' ||
      block.type === 'cfi'
    ) {
      const midSta = startFt + spanFt / 2;
      ticks.push({
        blockId: block.id,
        x: block.x,
        y: block.y,
        normalX: -Math.sin(rotRad),
        normalY: Math.cos(rotRad),
        stationFt: midSta,
        label: `INT ${formatStation(midSta)}`,
        kind: 'junction',
      });
      continue;
    }

    // Horizontal Curve: emit PC (start), PT (end), and intermediate arc ticks
    if (block.type === 'curve') {
      const c = getCurveExitLocal(block);
      const halfSweep = c.sweepRad / 2;
      const startAng = c.dir === 1 ? -Math.PI / 2 - halfSweep : Math.PI / 2 + halfSweep;
      const endAng = c.dir === 1 ? -Math.PI / 2 + halfSweep : Math.PI / 2 - halfSweep;
      const cy = c.dir * c.radius;

      const emitArcPt = (t: number, sta: number, label: string, kind: StationTickPoint['kind']) => {
        const ang = startAng + (endAng - startAng) * t;
        const lx = c.radius * Math.cos(ang);
        const ly = cy + c.radius * Math.sin(ang);
        // Radial outward normal in local frame
        const lnx = Math.cos(ang) * (c.dir === 1 ? -1 : 1);
        const lny = Math.sin(ang) * (c.dir === 1 ? -1 : 1);
        const wp = rotateLocal(lx, ly, rot);
        const wn = rotateLocal(lnx, lny, rot);
        ticks.push({
          blockId: block.id,
          x: block.x + wp.x,
          y: block.y + wp.y,
          normalX: wn.x,
          normalY: wn.y,
          stationFt: sta,
          label,
          kind,
        });
      };

      emitArcPt(0, startFt, `PC ${formatStation(startFt)}`, 'pc');
      emitArcPt(1, endFt, `PT ${formatStation(endFt)}`, 'pt');
      const firstTick = Math.ceil(startFt / step) * step;
      for (let sta = firstTick; sta < endFt - 5; sta += step) {
        if (sta <= startFt + 5) continue;
        emitArcPt((sta - startFt) / spanFt, sta, formatStation(sta).replace('STA ', ''), 'regular');
      }
      continue;
    }

    // Straight / Freeway / Rural / Ramp / Bridge blocks: sample along local X axis [-L/2, +L/2]
    const halfLen = (block.length || 60) / 2;
    const ux = Math.cos(rotRad);
    const uy = Math.sin(rotRad);
    const nx = -uy;
    const ny = ux;

    const firstTick = Math.ceil(startFt / step) * step;
    for (let sta = firstTick; sta <= endFt + 0.01; sta += step) {
      const t = (sta - startFt) / spanFt;
      const lx = -halfLen + t * (block.length || 60);
      ticks.push({
        blockId: block.id,
        x: block.x + ux * lx,
        y: block.y + uy * lx,
        normalX: nx,
        normalY: ny,
        stationFt: sta,
        label: formatStation(sta).replace('STA ', ''),
        kind: 'regular',
      });
    }
  }

  return ticks;
}


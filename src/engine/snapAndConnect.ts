import { computeTtcMetrics } from '../standards/udotMutcd';
import type {
  Connection,
  Port,
  RoadBlock,
  TransitionKind,
  TransitionSpec,
} from '../types/road';
import { createId } from '../utils/id';
import { alignProfileToNormal, getEffectiveMedianWidth } from './crossSection';
import { getBlockPorts, getPortById } from './ports';

function normAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

function areAnglesOpposite(aDeg: number, bDeg: number, tolDeg = 22): boolean {
  const diff = Math.abs(normAngle(aDeg - bDeg) - 180);
  return diff <= tolDeg;
}

/**
 * Compares two opposing ports (portA → portB) in a shared world-consistent normal frame
 * and derives an automatic MUTCD transition spec.
 */
export function analyzePortTransition(
  portA: Port,
  portB: Port,
  blockA?: RoadBlock,
  blockB?: RoadBlock,
): TransitionSpec {
  const targetRightNormal = portA.angleDeg + 90;
  const pA = alignProfileToNormal(portA.profile, portA.bottomNormalDeg, targetRightNormal);
  const pB = alignProfileToNormal(portB.profile, portB.bottomNormalDeg, targetRightNormal);

  const topDelta = pB.top.lanes - pA.top.lanes;
  const bottomDelta = pB.bottom.lanes - pA.bottom.lanes;
  const medWA = getEffectiveMedianWidth(pA);
  const medWB = getEffectiveMedianWidth(pB);
  const medianChange =
    Math.abs(medWA - medWB) > 0.75 ||
    Math.abs((pA.top.busMedianBufferWidth || 0) - (pB.top.busMedianBufferWidth || 0)) > 0.75 ||
    Math.abs((pA.bottom.busMedianBufferWidth || 0) - (pB.bottom.busMedianBufferWidth || 0)) > 0.75 ||
    (pA.medianType !== pB.medianType && Math.max(medWA, medWB) > 0.5);
  const curbShoulderChange =
    pA.top.curbAndGutter !== pB.top.curbAndGutter ||
    pA.bottom.curbAndGutter !== pB.bottom.curbAndGutter ||
    Math.abs((pA.top.shoulderWidth || 0) - (pB.top.shoulderWidth || 0)) > 2 ||
    Math.abs((pA.bottom.shoulderWidth || 0) - (pB.bottom.shoulderWidth || 0)) > 2;
  const bikeBusChange =
    pA.top.bikeLane !== pB.top.bikeLane ||
    pA.bottom.bikeLane !== pB.bottom.bikeLane ||
    pA.top.busLane !== pB.top.busLane ||
    pA.bottom.busLane !== pB.bottom.busLane ||
    pA.top.hovLane !== pB.top.hovLane ||
    pA.bottom.hovLane !== pB.bottom.hovLane ||
    pA.top.multipurposeTrail !== pB.top.multipurposeTrail ||
    pA.bottom.multipurposeTrail !== pB.bottom.multipurposeTrail;

  // Detect automatic weaving auxiliary lane between entrance ramp and exit ramp
  const isWeaving =
    (blockA?.type === 'entrance_ramp' && blockB?.type === 'exit_ramp') ||
    (blockA?.type === 'exit_ramp' && blockB?.type === 'entrance_ramp');

  const speed = Math.max(pA.speedLimit || 35, pB.speedLimit || 35);
  const ttc = computeTtcMetrics(speed, Math.max(pA.laneWidth || 12, pB.laneWidth || 12), pA.roadClass);

  if (isWeaving) {
    return {
      kind: 'weaving_aux',
      topDelta,
      bottomDelta,
      medianChange,
      curbShoulderChange,
      bikeBusChange,
      recommendedLengthFt: 48,
      realMutcdTaperFt: Math.max(ttc.mergingTaperFt, 500),
      summary: 'Continuous Auxiliary Weaving Lane (3\'×9\' dotted)',
      citation: 'MUTCD Fig. 3B-8B / AASHTO Green Book Ch. 10',
    };
  }

  const maxLaneChange = Math.max(Math.abs(topDelta), Math.abs(bottomDelta));
  const hasAdd = topDelta > 0 || bottomDelta > 0;
  const hasDrop = topDelta < 0 || bottomDelta < 0;

  if (maxLaneChange === 0 && !medianChange && !curbShoulderChange && !bikeBusChange) {
    return {
      kind: 'flush',
      topDelta: 0,
      bottomDelta: 0,
      medianChange: false,
      curbShoulderChange: false,
      bikeBusChange: false,
      recommendedLengthFt: 0,
      realMutcdTaperFt: 0,
      summary: 'Flush Match — Continuous Cross-Section',
      citation: 'UDOT / MUTCD Standard Alignment',
    };
  }

  let kind: TransitionKind = 'cross_section_change';
  let summary = 'Cross-Section Transition';
  let citation = 'MUTCD Ch. 3B / UDOT RDM';
  let recLen = 28;

  if (hasDrop && !hasAdd) {
    kind = 'lane_drop';
    const parts: string[] = [];
    if (bottomDelta < 0) parts.push(`EB/SB ${Math.abs(bottomDelta)}L Merge`);
    if (topDelta < 0) parts.push(`WB/NB ${Math.abs(topDelta)}L Drop`);
    summary = `Lane Reduction Taper (${parts.join(', ')})`;
    citation = 'MUTCD Fig. 3B-14 / Table 6C-3';
    recLen = Math.min(64, 34 + maxLaneChange * 10);
  } else if (hasAdd && !hasDrop) {
    kind = 'lane_add';
    const parts: string[] = [];
    if (bottomDelta > 0) parts.push(`EB/SB +${bottomDelta}L`);
    if (topDelta > 0) parts.push(`WB/NB +${topDelta}L`);
    summary = `Lane-Add Diverging Taper (${parts.join(', ')})`;
    citation = 'MUTCD Sec. 3B.09 / UDOT RDM';
    recLen = Math.min(58, 30 + maxLaneChange * 10);
  } else if (hasAdd && hasDrop) {
    kind = 'lane_drop';
    summary = `Lane Transition (WB ${topDelta > 0 ? '+' : ''}${topDelta}L, EB ${bottomDelta > 0 ? '+' : ''}${bottomDelta}L)`;
    citation = 'MUTCD Fig. 3B-14';
    recLen = 46;
  } else if (medianChange) {
    summary = 'Median Transition & Gore Taper';
    citation = 'MUTCD Sec. 3B.10 / UDOT PM';
    recLen = 30;
  } else if (curbShoulderChange) {
    summary = 'Curb-to-Shoulder Transition';
    citation = 'AASHTO Green Book Ch. 4';
    recLen = 24;
  } else if (bikeBusChange) {
    summary = 'Bike / Bus / Trail Transition';
    citation = 'MUTCD Part 9 & Sec. 3H.06/.07';
    recLen = 24;
  }

  return {
    kind,
    topDelta,
    bottomDelta,
    medianChange,
    curbShoulderChange,
    bikeBusChange,
    recommendedLengthFt: recLen,
    realMutcdTaperFt: ttc.mergingTaperFt,
    summary,
    citation,
  };
}

export interface SnapCandidate {
  fromBlockId: string;
  fromPortId: Port['portId'];
  toBlockId: string;
  toPortId: Port['portId'];
  snappedX: number;
  snappedY: number;
  distanceFt: number;
  spec: TransitionSpec;
}

/**
 * Finds the best snap target between a moving block's open ports and existing blocks' ports.
 */
export function findSnapCandidate(
  movingBlock: RoadBlock,
  otherBlocks: RoadBlock[],
  existingConnections: Connection[],
  thresholdFt = 20,
): SnapCandidate | null {
  const occupied = new Set<string>();
  for (const c of existingConnections) {
    occupied.add(`${c.fromBlockId}:${c.fromPortId}`);
    occupied.add(`${c.toBlockId}:${c.toPortId}`);
  }

  const movingPorts = getBlockPorts(movingBlock).filter(
    (p) => !occupied.has(`${p.blockId}:${p.portId}`),
  );

  // Hoisted: compute each other block's free ports once (was recomputed per moving port).
  const otherFree: { ob: RoadBlock; ports: ReturnType<typeof getBlockPorts> }[] = [];
  for (const ob of otherBlocks) {
    if (ob.id === movingBlock.id) continue;
    otherFree.push({
      ob,
      ports: getBlockPorts(ob).filter((p) => !occupied.has(`${p.blockId}:${p.portId}`)),
    });
  }

  let best: SnapCandidate | null = null;
  for (const mp of movingPorts) {
    for (const { ob, ports: otherPorts } of otherFree) {
      for (const op of otherPorts) {
        if (!areAnglesOpposite(op.angleDeg, mp.angleDeg)) continue;
        const dist = Math.hypot(mp.x - op.x, mp.y - op.y);
        if (dist > thresholdFt) continue;

        const spec = analyzePortTransition(op, mp, ob, movingBlock);
        const gap = spec.recommendedLengthFt;
        const rad = (op.angleDeg * Math.PI) / 180;
        const targetPortX = op.x + Math.cos(rad) * gap;
        const targetPortY = op.y + Math.sin(rad) * gap;
        const snappedX = movingBlock.x + (targetPortX - mp.x);
        const snappedY = movingBlock.y + (targetPortY - mp.y);

        if (!best || dist < best.distanceFt) {
          best = {
            fromBlockId: ob.id,
            fromPortId: op.portId,
            toBlockId: movingBlock.id,
            toPortId: mp.portId,
            snappedX,
            snappedY,
            distanceFt: dist,
            spec,
          };
        }
      }
    }
  }
  return best;
}

/**
 * Recomputes every Connection's TransitionSpec and propagates gap-length displacements
 * and bearing rotations using cycle-safe BFS.
 * When `anchorBlockId` is provided, anchors that block in place and propagates outward
 * in BOTH directions (upstream and downstream) so editing a middle intersection or road
 * never jumps under the user's cursor. Preserves object references for untouched blocks.
 */
export function reconcileConnections(
  blocks: RoadBlock[],
  connections: Connection[],
  anchorBlockId?: string,
): { blocks: RoadBlock[]; connections: Connection[] } {
  const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));
  const cloned = new Set<string>();
  const ensureMutable = (id: string): RoadBlock | undefined => {
    const b = blockMap.get(id);
    if (!b) return undefined;
    if (!cloned.has(id)) {
      const copy = { ...b };
      blockMap.set(id, copy);
      cloned.add(id);
      return copy;
    }
    return b;
  };

  const nextConns: Connection[] = [];
  for (const conn of connections) {
    const bA = blockMap.get(conn.fromBlockId);
    const bB = blockMap.get(conn.toBlockId);
    if (!bA || !bB) continue;
    const pA = getPortById(bA, conn.fromPortId);
    const pB = getPortById(bB, conn.toPortId);
    if (!pA || !pB) continue;

    const spec = analyzePortTransition(pA, pB, bA, bB);
    nextConns.push({ ...conn, spec });
  }

  // Build bidirectional adjacency so anchor-based edits propagate seamlessly in all directions
  interface AdjEdge {
    conn: Connection;
    myPort: Port['portId'];
    peerId: string;
    peerPort: Port['portId'];
  }
  const adj = new Map<string, AdjEdge[]>();
  const addEdge = (from: string, myPort: Port['portId'], peerId: string, peerPort: Port['portId'], conn: Connection) => {
    const list = adj.get(from) ?? [];
    list.push({ conn, myPort, peerId, peerPort });
    adj.set(from, list);
  };
  for (const c of nextConns) {
    addEdge(c.fromBlockId, c.fromPortId, c.toBlockId, c.toPortId, c);
    addEdge(c.toBlockId, c.toPortId, c.fromBlockId, c.fromPortId, c);
  }

  // Seed BFS: start from anchorBlockId if provided, then any unvisited component roots
  const hasIncoming = new Set(nextConns.map((c) => c.toBlockId));
  const seedOrder: string[] = [];
  if (anchorBlockId && blockMap.has(anchorBlockId)) {
    seedOrder.push(anchorBlockId);
  }
  for (const b of blocks) {
    if (!hasIncoming.has(b.id) && !seedOrder.includes(b.id)) seedOrder.push(b.id);
  }
  for (const b of blocks) {
    if (!seedOrder.includes(b.id)) seedOrder.push(b.id);
  }

  const visited = new Set<string>();
  for (const seed of seedOrder) {
    if (visited.has(seed)) continue;
    visited.add(seed);
    const queue: string[] = [seed];

    while (queue.length > 0) {
      const currId = queue.shift()!;
      const currBlock = blockMap.get(currId);
      if (!currBlock) continue;

      for (const edge of adj.get(currId) ?? []) {
        if (visited.has(edge.peerId)) continue;
        const rawPeer = blockMap.get(edge.peerId);
        if (!rawPeer) continue;

        const pA = getPortById(currBlock, edge.myPort);
        const pB = getPortById(rawPeer, edge.peerPort);
        if (!pA || !pB) continue;

        const desiredPortAngle = normAngle(pA.angleDeg + 180);
        const rotDelta = ((desiredPortAngle - pB.angleDeg + 540) % 360) - 180;
        let peerBlock = rawPeer;
        if (Math.abs(rotDelta) > 0.05 && Math.abs(rotDelta) <= 65) {
          peerBlock = ensureMutable(edge.peerId)!;
          peerBlock.rotation = normAngle((peerBlock.rotation || 0) + rotDelta);
        }

        const pBAligned = getPortById(peerBlock, edge.peerPort);
        if (!pBAligned) continue;

        const gap = edge.conn.customLengthFt ?? edge.conn.spec.recommendedLengthFt;
        const rad = (pA.angleDeg * Math.PI) / 180;
        const desiredX = pA.x + Math.cos(rad) * gap;
        const desiredY = pA.y + Math.sin(rad) * gap;
        const dx = desiredX - pBAligned.x;
        const dy = desiredY - pBAligned.y;
        if (Math.hypot(dx, dy) > 0.05) {
          peerBlock = ensureMutable(edge.peerId)!;
          peerBlock.x += dx;
          peerBlock.y += dy;
        }

        visited.add(edge.peerId);
        queue.push(edge.peerId);
      }
    }
  }

  const nextBlocks = blocks.map((b) => blockMap.get(b.id) ?? b);

  // Re-evaluate connection specs after any rotation/displacement
  const finalConns = nextConns.map((conn) => {
    const bA = blockMap.get(conn.fromBlockId);
    const bB = blockMap.get(conn.toBlockId);
    if (!bA || !bB) return conn;
    const pA = getPortById(bA, conn.fromPortId);
    const pB = getPortById(bB, conn.toPortId);
    if (!pA || !pB) return conn;
    return { ...conn, spec: analyzePortTransition(pA, pB, bA, bB) };
  });

  return { blocks: nextBlocks, connections: finalConns };
}

/**
 * Translates all blocks, work zones, assets, and dimension callouts so the network
 * sits centered inside [0..sheetWidthFt, 0..sheetHeightFt] with bottom margin clearance.
 */
export function centerNetworkOffsets(
  blocks: RoadBlock[],
  sheetWidthFt: number,
  sheetHeightFt: number,
): { dx: number; dy: number } {
  if (blocks.length === 0) return { dx: 0, dy: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of blocks) {
    const hl = b.length / 2;
    if (b.x - hl < minX) minX = b.x - hl;
    if (b.x + hl > maxX) maxX = b.x + hl;
    if (b.y - 30 < minY) minY = b.y - 30;
    if (b.y + 30 > maxY) maxY = b.y + 30;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    dx: sheetWidthFt / 2 - cx,
    dy: sheetHeightFt * 0.46 - cy,
  };
}

/**
 * Helper to create a properly typed Connection between two blocks/ports.
 */
export function createConnection(
  fromBlock: RoadBlock,
  fromPortId: Port['portId'],
  toBlock: RoadBlock,
  toPortId: Port['portId'],
  id?: string,
): Connection | null {
  const pA = getPortById(fromBlock, fromPortId);
  const pB = getPortById(toBlock, toPortId);
  if (!pA || !pB) return null;
  const spec = analyzePortTransition(pA, pB, fromBlock, toBlock);
  return {
    id: id ?? createId(`conn-${fromBlock.id}-${toBlock.id}`),
    fromBlockId: fromBlock.id,
    fromPortId,
    toBlockId: toBlock.id,
    toPortId,
    dropSide: 'outside',
    showMergeArrows: true,
    showBreakMarks: false,
    spec,
  };
}

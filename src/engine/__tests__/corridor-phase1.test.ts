import { describe, expect, it } from 'vitest';
import { createDefaultBlock } from '../../standards/presets';
import type { IntersectionLegKey } from '../../types/road';
import { spawnExtensionFromPort } from '../corridorBuilder';
import { computeCorridorStationing, formatStation, propagateLinkedSync } from '../corridorGraph';
import { getPortById } from '../ports';
import { reconcileConnections } from '../snapAndConnect';

function assertFlushEdgeContracts(
  blockA: ReturnType<typeof createDefaultBlock>,
  portAId: IntersectionLegKey | 'west' | 'east',
  blockB: ReturnType<typeof createDefaultBlock>,
  portBId: 'west' | 'east',
  label: string,
) {
  const pA = getPortById(blockA, portAId)!;
  const pB = getPortById(blockB, portBId)!;
  expect(pA, `${label}: pA exists`).toBeTruthy();
  expect(pB, `${label}: pB exists`).toBeTruthy();

  // Exact 0.00 ft world coordinate match
  expect(Math.hypot(pA.x - pB.x, pA.y - pB.y), `${label}: port world distance`).toBeLessThan(0.01);

  // Opposite outward angles
  let diff = Math.abs(((pA.angleDeg - pB.angleDeg) % 360 + 360) % 360 - 180);
  if (diff > 180) diff = 360 - diff;
  expect(diff, `${label}: opposite port angles`).toBeLessThan(0.01);

  // Edge contracts mirror cleanly (pA's left === -pB's right, pA's right === -pB's left)
  const ecA = pA.edgeContract!;
  const ecB = pB.edgeContract!;
  expect(Math.abs(ecA.asphaltLeft + ecB.asphaltRight), `${label}: asphaltLeft/Right match`).toBeLessThan(0.01);
  expect(Math.abs(ecA.asphaltRight + ecB.asphaltLeft), `${label}: asphaltRight/Left match`).toBeLessThan(0.01);
  expect(Math.abs(ecA.outerLeft + ecB.outerRight), `${label}: outerLeft/Right match`).toBeLessThan(0.01);
  expect(Math.abs(ecA.outerRight + ecB.outerLeft), `${label}: outerRight/Left match`).toBeLessThan(0.01);
}

describe('Phase 1: Unified Edge Contract, + Leg Builder & Linked Sync', () => {
  it('extends flush 0.00 ft seams off all 4 intersection legs (standard + turn pockets)', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    for (const leg of ['west', 'east', 'north', 'south'] as IntersectionLegKey[]) {
      const res = spawnExtensionFromPort(inter, leg, 'continue_street');
      expect(res, `spawn ${leg}`).not.toBeNull();
      expect(res!.connection.syncMode).toBe('linked');
      expect(res!.connection.spec.kind, `flush ${leg}`).toBe('flush');
      assertFlushEdgeContracts(
        inter,
        leg,
        res!.block,
        res!.connection.toPortId as 'west' | 'east',
        `4-way ${leg}`,
      );
    }
  });

  it('extends flush 0.00 ft seams with median bus lanes, bike lanes, asymmetric lanes, and center LRT', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.legs!.west.lanesIn = 3;
    inter.legs!.west.lanesOut = 1;
    inter.legs!.west.busLane = true;
    inter.legs!.west.bikeLane = true;
    inter.legs!.west.leftTurnLanes = 1;
    inter.legs!.west.rightTurnLanes = 1;
    inter.legs!.west.lightRail = true;
    inter.legs!.east.busLane = true;
    inter.legs!.east.bikeLane = true;
    inter.legs!.north.lanesIn = 2;
    inter.legs!.north.lanesOut = 1;
    inter.legs!.north.bikeLane = true;
    inter.legs!.south.busLane = true;

    for (const leg of ['west', 'east', 'north', 'south'] as IntersectionLegKey[]) {
      const res = spawnExtensionFromPort(inter, leg, 'continue_street')!;
      expect(res.connection.spec.kind, `multimodal ${leg}`).toBe('flush');
      assertFlushEdgeContracts(
        inter,
        leg,
        res.block,
        res.connection.toPortId as 'west' | 'east',
        `multimodal ${leg}`,
      );
    }
  });

  it('extends flush on skewed intersections (skewAngleDeg = 75)', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.skewAngleDeg = 75;
    for (const leg of ['north', 'south'] as IntersectionLegKey[]) {
      const res = spawnExtensionFromPort(inter, leg, 'continue_street')!;
      expect(res.connection.spec.kind, `skewed ${leg}`).toBe('flush');
      assertFlushEdgeContracts(
        inter,
        leg,
        res.block,
        res.connection.toPortId as 'west' | 'east',
        `skewed ${leg}`,
      );
    }
  });

  it('spawns tangent-aligned curves (left and right) with 0.00 ft seam', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    for (const opt of ['curve_right', 'curve_left'] as const) {
      const res = spawnExtensionFromPort(inter, 'east', opt)!;
      expect(res.connection.spec.kind, opt).toBe('flush');
      assertFlushEdgeContracts(
        inter,
        'east',
        res.block,
        res.connection.toPortId as 'west' | 'east',
        opt,
      );
    }
  });

  it('propagates linked sync bidirectionally and allows independent tapers when unlinked', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    const res = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    let blocks = [inter, res.block];
    let conns = [res.connection];

    // 1. Edit intersection east leg: add bike lane + increase lanesOut -> linked street updates automatically
    blocks = blocks.map((b) =>
      b.id === inter.id
        ? {
            ...b,
            legs: {
              ...b.legs!,
              east: { ...b.legs!.east, lanesOut: 3, bikeLane: true },
            },
          }
        : b,
    );
    blocks = propagateLinkedSync(blocks, conns, inter.id);
    const rec1 = reconcileConnections(blocks, conns);
    expect(rec1.connections[0].spec.kind).toBe('flush');
    const syncedStreet = rec1.blocks.find((b) => b.id === res.block.id)!;
    expect(syncedStreet.profile.bottom.lanes).toBe(3);
    expect(syncedStreet.profile.bottom.bikeLane).toBe(true);

    // 2. Edit linked street: add a lane on top (inbound to east leg) -> intersection leg updates automatically
    blocks = rec1.blocks.map((b) =>
      b.id === res.block.id
        ? {
            ...b,
            profile: {
              ...b.profile,
              top: { ...b.profile.top, lanes: 3 },
            },
          }
        : b,
    );
    blocks = propagateLinkedSync(blocks, rec1.connections, res.block.id);
    const rec2 = reconcileConnections(blocks, rec1.connections);
    expect(rec2.connections[0].spec.kind).toBe('flush');
    const syncedInter = rec2.blocks.find((b) => b.id === inter.id)!;
    expect(syncedInter.legs!.east.lanesIn).toBe(3);

    // 3. Switch to independent mode: dropping a lane on the street creates a lane_drop taper without mutating intersection
    conns = rec2.connections.map((c) => ({ ...c, syncMode: 'independent' as const }));
    blocks = rec2.blocks.map((b) =>
      b.id === res.block.id
        ? {
            ...b,
            profile: {
              ...b.profile,
              bottom: { ...b.profile.bottom, lanes: 1 },
            },
          }
        : b,
    );
    blocks = propagateLinkedSync(blocks, conns, res.block.id);
    const rec3 = reconcileConnections(blocks, conns);
    expect(rec3.connections[0].spec.kind).toBe('lane_drop');
    expect(rec3.blocks.find((b) => b.id === inter.id)!.legs!.east.lanesOut).toBe(3);
  });

  it('computes Phase 2 corridor stationing along chained blocks', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.realLengthFt = 120;
    const ext1 = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    ext1.block.realLengthFt = 200;
    const ext2 = spawnExtensionFromPort(ext1.block, 'east', 'continue_street')!;
    ext2.block.realLengthFt = 150;

    const stations = computeCorridorStationing(
      [inter, ext1.block, ext2.block],
      [ext1.connection, ext2.connection],
    );
    expect(stations.get(inter.id)?.startLabel).toBe('STA 0+00');
    expect(stations.get(inter.id)?.endLabel).toBe('STA 1+20');
    expect(stations.get(ext1.block.id)?.startLabel).toBe('STA 1+20');
    expect(stations.get(ext1.block.id)?.endLabel).toBe('STA 3+20');
    expect(stations.get(ext2.block.id)?.endLabel).toBe('STA 4+70');
    expect(formatStation(505)).toBe('STA 5+05');
  });
});

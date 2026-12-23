import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import { createBlankProject, createDefaultBlock } from '../../standards/presets';
import { getPortExtensionOptionsForBlock, spawnExtensionFromPort } from '../corridorBuilder';
import { buildCorridorStationTicks, syncEntireCorridor } from '../corridorGraph';
import { getPortById } from '../ports';
import { reconcileConnections } from '../snapAndConnect';
import { computeIntersectionSweptPath } from '../sweptPath';

describe('Phase 2: Corridors, Skew Propagation, QA Overlays, Road-Class + Menu & AASHTO Swept Paths', () => {
  it('adapts + port options to Interstate, Rural Highway, and Urban road classes', () => {
    const fwy = createDefaultBlock('interstate', 100, 100);
    const rural = createDefaultBlock('rural_highway', 100, 100);
    const urban = createDefaultBlock('intersection_4way', 100, 100);

    const fwyOpts = getPortExtensionOptionsForBlock(fwy).map((o) => o.id);
    expect(fwyOpts).toContain('exit_ramp');
    expect(fwyOpts).toContain('entrance_ramp');

    const ruralOpts = getPortExtensionOptionsForBlock(rural).map((o) => o.id);
    expect(ruralOpts).toContain('rural_passing_lane');
    expect(ruralOpts).toContain('runaway_truck_ramp');

    const urbanOpts = getPortExtensionOptionsForBlock(urban).map((o) => o.id);
    expect(urbanOpts).toContain('bus_station');
    expect(urbanOpts).toContain('trail_crossing');

    // Spawning an exit ramp off an interstate stays 0.00 ft flush
    const rampExt = spawnExtensionFromPort(fwy, 'east', 'exit_ramp')!;
    expect(rampExt.block.type).toBe('exit_ramp');
    expect(rampExt.connection.spec.kind).toBe('flush');
  });

  it('automatically rotates and keeps connected N/S streets 0.00 ft flush when intersection skew changes', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 120);
    const northExt = spawnExtensionFromPort(inter, 'north', 'continue_street')!;
    const southExt = spawnExtensionFromPort(inter, 'south', 'continue_street')!;

    // Skew the intersection from 90° to 75° (-15° offset)
    const skewedInter = { ...inter, skewAngleDeg: 75 };
    const rec = reconcileConnections(
      [skewedInter, northExt.block, southExt.block],
      [northExt.connection, southExt.connection],
    );

    const rInter = rec.blocks.find((b) => b.id === inter.id)!;
    const rNorth = rec.blocks.find((b) => b.id === northExt.block.id)!;
    const rSouth = rec.blocks.find((b) => b.id === southExt.block.id)!;

    expect(rNorth.rotation).toBeCloseTo(75, 1);
    expect(rSouth.rotation).toBeCloseTo(75, 1);

    const pIN = getPortById(rInter, 'north')!;
    const pN = getPortById(rNorth, northExt.connection.toPortId)!;
    expect(Math.hypot(pIN.x - pN.x, pIN.y - pN.y)).toBeLessThan(0.05);

    const pIS = getPortById(rInter, 'south')!;
    const pS = getPortById(rSouth, southExt.connection.toPortId)!;
    expect(Math.hypot(pIS.x - pS.x, pIS.y - pS.y)).toBeLessThan(0.05);

    expect(rec.connections.every((c) => c.spec.kind === 'flush')).toBe(true);
  });

  it('samples centerline stationing ticks including curve PC/PT and intersection junction stations', () => {
    const inter = createDefaultBlock('intersection_4way', 100, 100);
    inter.stationStartFt = 1000;
    inter.realLengthFt = 120;
    const st = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    st.block.realLengthFt = 150;
    const cv = spawnExtensionFromPort(st.block, 'east', 'curve_right')!;
    cv.block.realLengthFt = 100;

    const ticks = buildCorridorStationTicks(
      [inter, st.block, cv.block],
      [st.connection, cv.connection],
      50,
    );
    expect(ticks.some((t) => t.kind === 'junction' && t.label.includes('INT STA 10+60'))).toBe(true);
    expect(ticks.some((t) => t.kind === 'pc' && t.label.includes('PC STA 12+70'))).toBe(true);
    expect(ticks.some((t) => t.kind === 'pt' && t.label.includes('PT STA 13+70'))).toBe(true);
    expect(ticks.filter((t) => t.kind === 'regular').length).toBeGreaterThanOrEqual(3);
  });

  it('syncs an entire corridor chain to flush via syncEntireCorridor', () => {
    const a = createDefaultBlock('interstate', 100, 100);
    const b = spawnExtensionFromPort(a, 'east', 'lane_taper')!;
    expect(b.connection.syncMode).toBe('independent');
    expect(b.connection.spec.kind).not.toBe('flush');

    const synced = syncEntireCorridor([a, b.block], [b.connection], a.id);
    const rec = reconcileConnections(synced.blocks, synced.connections);
    expect(rec.connections[0].syncMode).toBe('linked');
    expect(rec.connections[0].spec.kind).toBe('flush');
  });

  it('computes AASHTO swept paths (P, BUS-40, WB-67) and detects curb encroachment accurately', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.legs!.west.curbRadiusFt = 14;

    const pRes = computeIntersectionSweptPath(inter, 'P', 'west', 'right');
    const busRes = computeIntersectionSweptPath(inter, 'BUS-40', 'west', 'right');
    const wbRes = computeIntersectionSweptPath(inter, 'WB-67', 'west', 'right');

    expect(pRes.envelopePointsAttr.length).toBeGreaterThan(40);
    expect(wbRes.sweptWidthFt).toBeGreaterThan(busRes.sweptWidthFt);
    expect(busRes.sweptWidthFt).toBeGreaterThan(pRes.sweptWidthFt);
    expect(pRes.clearsCurb).toBe(true);
    expect(wbRes.clearsCurb).toBe(false);

    // Increasing curb radius to 48 ft clears WB-67
    inter.legs!.west.curbRadiusFt = 48;
    const wbWide = computeIntersectionSweptPath(inter, 'WB-67', 'west', 'right');
    expect(wbWide.clearsCurb).toBe(true);
  });

  it('renders Engineering QA, centerline stationing, and WB-67 swept path with zero NaN/undefined', () => {
    const proj = createBlankProject();
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.sweptPathCheck = { vehicle: 'WB-67', leg: 'west', movement: 'right' };
    const ext = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    const cv = spawnExtensionFromPort(ext.block, 'east', 'curve_right')!;
    proj.sheet.showStationTicks = true;
    proj.sheet.showEngineeringQa = true;
    proj.blocks = [inter, ext.block, cv.block];
    proj.connections = [ext.connection, cv.connection];

    const svg = renderToStaticMarkup(
      <RoadMapSvg
        svgId="p2-test"
        sheet={proj.sheet}
        blocks={proj.blocks}
        connections={proj.connections}
        workZones={proj.workZones}
        assets={proj.assets}
        dimensions={proj.dimensions}
      />,
    );

    expect(svg).toContain('layer-engineering-overlays');
    expect(svg).toContain('udot-dm91-qa-overlay');
    expect(svg).toContain('aashto-swept-path-layer');
    expect(svg).not.toMatch(/NaN/);
    expect(svg).not.toMatch(/="undefined"|undefined,|,undefined/);
    expect(svg).not.toMatch(/Infinity/);
  });
});

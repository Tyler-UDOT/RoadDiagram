import { describe, expect, it } from 'vitest';
import { computeCrossSectionLayout } from '../crossSection';
import { getBlockPorts } from '../ports';
import { computeEffectiveSheetScale } from '../scaleEngine';
import { analyzePortTransition, createConnection, reconcileConnections } from '../snapAndConnect';
import { mergeCustomBlocks, parseDesignJson, serializeDesignJson } from '../../export/projectIo';
import { createBlankProject, createDefaultBlock, PRESETS } from '../../standards/presets';
import { runUdotComplianceCheck } from '../../standards/validator';
import {
  computeTtcMetrics,
  ENTRANCE_RAMP_CATALOG,
  EXIT_RAMP_CATALOG,
  getSheetWorldMetrics,
} from '../../standards/udotMutcd';

describe('RoadCraft TTC Studio Engine', () => {
  it('computes exact scale math for 6ft x 2ft sheet @ 2.5" per 12ft lane', () => {
    const metrics = getSheetWorldMetrics({
      widthIn: 72,
      heightIn: 24,
      printedLaneWidthIn: 2.5,
    });
    expect(metrics.inchesPerFoot).toBeCloseTo(2.5 / 12, 6);
    expect(metrics.feetPerInch).toBeCloseTo(4.8, 4);
    expect(metrics.sheetWidthFt).toBeCloseTo(345.6, 4);
    expect(metrics.sheetHeightFt).toBeCloseTo(115.2, 4);
  });

  it('pins roadway centerline to y = 0 for asymmetric passing lanes', () => {
    const block = createDefaultBlock('rural_passing_lane', 100, 50);
    const lay = computeCrossSectionLayout(block.profile);
    expect(lay.top.travelLaneBands.length).toBe(1);
    expect(lay.bottom.travelLaneBands.length).toBe(2);
    expect(lay.top.medianEdge).toBe(0);
    expect(lay.bottom.medianEdge).toBe(0);
    expect(Math.abs(lay.asphaltBottom)).toBeGreaterThan(Math.abs(lay.asphaltTop));
  });

  it('detects automatic lane-add and lane-drop merge transitions between 2-lane and 3-lane blocks', () => {
    const r2 = createDefaultBlock('rural_highway', 40, 50);
    const p3 = createDefaultBlock('rural_passing_lane', 160, 50);
    const r2East = createDefaultBlock('rural_highway', 280, 50);

    const pA = getBlockPorts(r2).find((p) => p.portId === 'east')!;
    const pB = getBlockPorts(p3).find((p) => p.portId === 'west')!;
    const specAdd = analyzePortTransition(pA, pB, r2, p3);
    expect(specAdd.kind).toBe('lane_add');
    expect(specAdd.bottomDelta).toBe(1);
    expect(specAdd.recommendedLengthFt).toBeGreaterThan(0);

    const pC = getBlockPorts(p3).find((p) => p.portId === 'east')!;
    const pD = getBlockPorts(r2East).find((p) => p.portId === 'west')!;
    const specDrop = analyzePortTransition(pC, pD, p3, r2East);
    expect(specDrop.kind).toBe('lane_drop');
    expect(specDrop.bottomDelta).toBe(-1);
    expect(specDrop.recommendedLengthFt).toBeGreaterThan(0);
  });

  it('reconciles connections live when a connected block lane count changes', () => {
    const b1 = createDefaultBlock('urban_street', 60, 50);
    const b2 = createDefaultBlock('urban_street', 144, 50);
    b1.profile.bottom.lanes = 2;
    b2.profile.bottom.lanes = 2;
    const conn = createConnection(b1, 'east', b2, 'west', 'c1')!;
    expect(conn.spec.kind).toBe('flush');

    // Edit b2 from 2 -> 3 lanes: engine should auto-insert lane_add taper & displace b2 downstream!
    b2.profile.bottom.lanes = 3;
    const rec = reconcileConnections([b1, b2], [conn]);
    expect(rec.connections[0].spec.kind).toBe('lane_add');
    expect(rec.blocks[1].x).toBeGreaterThan(b2.x);
  });

  it('detects weaving auxiliary lane between entrance ramp and exit ramp', () => {
    const ent = createDefaultBlock('entrance_ramp', 60, 50, { entranceRampDesign: 'metered_hov_bypass' });
    const ext = createDefaultBlock('exit_ramp', 200, 50, { exitRampDesign: 'parallel_decel_1lane' });
    const conn = createConnection(ent, 'east', ext, 'west')!;
    expect(conn.spec.kind).toBe('weaving_aux');
  });

  it('generates valid finite ports for all 8 Exit ramps, 8 Entrance ramps, 6 new Utah blocks & 8 Presets', () => {
    for (const meta of EXIT_RAMP_CATALOG) {
      const blk = createDefaultBlock('exit_ramp', 100, 50, { exitRampDesign: meta.id });
      const ports = getBlockPorts(blk);
      expect(ports.length).toBeGreaterThanOrEqual(3);
      for (const p of ports) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
    for (const meta of ENTRANCE_RAMP_CATALOG) {
      const blk = createDefaultBlock('entrance_ramp', 100, 50, { entranceRampDesign: meta.id });
      const ports = getBlockPorts(blk);
      expect(ports.length).toBeGreaterThanOrEqual(3);
      for (const p of ports) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
    const newTypes = [
      'spui',
      'cfi',
      'bridge_river',
      'runaway_truck_ramp',
      'canyon_road',
      'median_bus_station',
    ] as const;
    for (const bt of newTypes) {
      const blk = createDefaultBlock(bt, 120, 60);
      const ports = getBlockPorts(blk);
      expect(ports.length).toBeGreaterThanOrEqual(2);
      for (const p of ports) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
    // Dual-side ramp (both EB and WB) exposes ramp and ramp_top ports
    const dualExit = createDefaultBlock('exit_ramp', 120, 60, { rampSide: 'both' });
    const dualPorts = getBlockPorts(dualExit).map((p) => p.portId);
    expect(dualPorts).toContain('ramp');
    expect(dualPorts).toContain('ramp_top');

    expect(PRESETS.length).toBe(21);
    expect(PRESETS.filter((p) => p.category === 'interstate').length).toBeGreaterThanOrEqual(5);
    expect(PRESETS.filter((p) => p.category === 'intersection').length).toBeGreaterThanOrEqual(12);
    expect(PRESETS.filter((p) => p.category === 'rural_highway').length).toBeGreaterThanOrEqual(4);
    for (const preset of PRESETS) {
      const state = preset.build();
      expect(state.blocks.length).toBeGreaterThanOrEqual(2);
      for (const b of state.blocks) {
        expect(Number.isFinite(b.x)).toBe(true);
        expect(Number.isFinite(b.y)).toBe(true);
      }
    }

    // Blank sheet project computes finite 6ft x 2ft world bounds with 0 blocks
    const blank = createBlankProject();
    expect(blank.blocks.length).toBe(0);
    const blankEff = computeEffectiveSheetScale(blank.sheet, blank.blocks);
    expect(blankEff.fitsOnSheet).toBe(true);
    expect(blankEff.viewBoxWidthFt).toBeCloseTo(345.6, 3);

    // Intersection with center Light Rail reserves >=14ft LRT median on EW ports
    const lrtInt = createDefaultBlock('intersection_4way', 180, 60);
    lrtInt.profile.lightRail = true;
    lrtInt.lightRailAxis = 'ew';
    const westPort = getBlockPorts(lrtInt).find((p) => p.portId === 'west')!;
    expect(westPort.profile.medianType).toBe('light_rail');
    expect(westPort.profile.medianWidth).toBeGreaterThanOrEqual(14);
  });

  it('computes 3-mode Scale Engine fit-to-page vs real-life overflow on I-15 Dual-Interchange', () => {
    const dualPreset = PRESETS.find((p) => p.id === 'i15-dual-interchange')!;
    const state = dualPreset.build();
    expect(state.sheet.scaleMode).toBe('fit_to_page');

    const fitEff = computeEffectiveSheetScale(
      state.sheet,
      state.blocks,
      state.workZones,
      state.assets,
      state.dimensions,
    );
    expect(fitEff.fitsOnSheet).toBe(true);
    expect(fitEff.effectiveLaneWidthIn).toBeLessThan(state.sheet.printedLaneWidthIn);

    const realSheet = { ...state.sheet, scaleMode: 'real_life' as const };
    const realEff = computeEffectiveSheetScale(
      realSheet,
      state.blocks,
      state.workZones,
      state.assets,
      state.dimensions,
    );
    expect(realEff.fitsOnSheet).toBe(false);
    expect(realEff.requiredSheetWidthIn).toBeGreaterThan(realSheet.widthIn);
  });

  it('runs UDOT compliance validator and flags sub-11ft bus lanes and real-life overflow', () => {
    const dualPreset = PRESETS.find((p) => p.id === 'i15-dual-interchange')!;
    const state = dualPreset.build();
    state.sheet.scaleMode = 'real_life';
    const findingsOverflow = runUdotComplianceCheck(state);
    expect(findingsOverflow.some((f) => f.id === 'scale-overflow')).toBe(true);

    const street = createDefaultBlock('urban_street', 120, 60);
    street.profile.bottom.busLane = true;
    street.profile.bottom.busWidth = 10;
    const busFindings = runUdotComplianceCheck({
      ...state,
      sheet: { ...state.sheet, scaleMode: 'tabletop' },
      blocks: [street],
      connections: [],
    });
    expect(busFindings.some((f) => f.id.startsWith('bus-w-'))).toBe(true);
  });

  it('computes UDOT TC Series / Part 6 TTC metrics including 80 mph Utah I-15 speed limit', () => {
    const urban = computeTtcMetrics(35, 12, 'urban');
    expect(urban.mergingTaperFt).toBe(245); // ceil((12 * 35^2 / 60)/5)*5 = 245
    expect(urban.signA).toBe(100);

    const i15 = computeTtcMetrics(80, 12, 'freeway');
    expect(i15.mergingTaperFt).toBe(960); // 12 * 80
    expect(i15.bufferSpaceFt).toBe(910);
    expect(i15.signC).toBe(2640);
  });

  it('round-trips v2 .roadmat.json design bundles with custom blocks and upgrades legacy v1 files', () => {
    const preset = PRESETS.find((p) => p.id === 'udot-spui-brt')!;
    const state = preset.build();
    const { id: _id, x: _x, y: _y, ...tplBlock } = state.blocks[0];
    const customTpl = {
      id: 'tpl-spui-1',
      name: 'Standard UDOT SPUI',
      savedAt: '2026-12-22T00:00:00.000Z',
      block: tplBlock,
    };

    const json = serializeDesignJson(state, {
      name: 'My SPUI Training Mat',
      description: 'Saved for later review',
      customBlocks: [customTpl],
    });
    const parsed = parseDesignJson(json);
    expect(parsed.meta.name).toBe('My SPUI Training Mat');
    expect(parsed.meta.blockCount).toBe(state.blocks.length);
    expect(parsed.project.blocks.length).toBe(state.blocks.length);
    expect(parsed.customBlocks.length).toBe(1);
    expect(parsed.warnings.length).toBe(0);

    // Deduplicate custom blocks when merging
    const merged = mergeCustomBlocks([customTpl], parsed.customBlocks);
    expect(merged.length).toBe(1);

    // Legacy v1 raw ProjectState JSON upgrades cleanly with advisory warning
    const v1Parsed = parseDesignJson(JSON.stringify(state));
    expect(v1Parsed.project.blocks.length).toBe(state.blocks.length);
    expect(v1Parsed.warnings.length).toBeGreaterThan(0);

    // Malformed JSON throws descriptive error
    expect(() => parseDesignJson('{ not json')).toThrow(/not valid JSON/i);
    expect(() => parseDesignJson('{"hello":"world"}')).toThrow(/Unrecognized file format/i);
  });

  it('enforces UDOT DM cross-section standards: median bus lane, 4 ft Express buffer, 6 ft bike lane, and BA 5B2 cable median', () => {
    // 1. Center median bus lane sits INSIDE through lanes (not on outside shoulder)
    const street = createDefaultBlock('urban_street', 120, 60);
    street.profile.bottom.busLane = true;
    street.profile.bottom.bikeLane = true;
    const lay = computeCrossSectionLayout(street.profile);
    expect(lay.bottom.busBand).toBeDefined();
    expect(lay.bottom.travelLaneBands.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(lay.bottom.busBand!.y1)).toBeLessThanOrEqual(Math.abs(lay.bottom.travelLaneBands[0].y0) + 1e-6);

    // 2. UDOT DM 4.7 Table 1: standard bike lane width is 6 ft
    expect(lay.bottom.bikeBand?.width).toBe(6);

    // 3. UDOT DM 10.5: 4 ft Express Lane buffer band
    const fwy = createDefaultBlock('interstate', 120, 60);
    const fwyLay = computeCrossSectionLayout(fwy.profile);
    expect(fwyLay.bottom.hovBand).toBeDefined();
    expect(fwyLay.bottom.hovBufferBand?.width).toBe(4);
    expect(fwyLay.bottom.shoulderBand?.width).toBe(10);

    // 4. UDOT BA 5B2: cable barrier median < 16 ft triggers compliance warning
    fwy.profile.medianType = 'cable_barrier';
    fwy.profile.medianWidth = 10;
    const blank = createBlankProject();
    const findings = runUdotComplianceCheck({ ...blank, blocks: [fwy] });
    expect(findings.some((f) => f.id.startsWith('cable-med-'))).toBe(true);
  });
});

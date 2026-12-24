import { describe, expect, it } from 'vitest';
import { normalizeProjectState, parseDesignJson, serializeDesignJson } from '../../export/projectIo';
import { createBlankProject, createDefaultBlock, createWorkZoneOverlay } from '../../standards/presets';
import { createId } from '../../utils/id';
import { spawnExtensionFromPort } from '../corridorBuilder';
import { createTypicalUtilitiesForBlock, detectUtilityConflicts } from '../corridorFeatures';
import { computeCorridorStationing } from '../corridorGraph';
import { getCurveExitLocal } from '../ports';

describe('Code Review Fixes Regression Suite', () => {
  it('P0: preserves Phase 2-4 SheetSettings toggles and 100/200ft station intervals through JSON round-trip', () => {
    const base = createBlankProject();
    base.sheet.showEngineeringQa = true;
    base.sheet.showUtilities = false;
    base.sheet.showLighting = false;
    base.sheet.showBomTable = true;
    base.sheet.stationIntervalFt = 100;

    const json = serializeDesignJson(base);
    const parsed = parseDesignJson(json);
    const norm = normalizeProjectState(parsed.project);

    expect(norm.sheet.showEngineeringQa).toBe(true);
    expect(norm.sheet.showUtilities).toBe(false);
    expect(norm.sheet.showLighting).toBe(false);
    expect(norm.sheet.showBomTable).toBe(true);
    expect(norm.sheet.stationIntervalFt).toBe(100);
  });

  it('P1: detects Blue Stakes 811 utility conflicts accurately along curved blocks using polar arc geometry', () => {
    const curve = createDefaultBlock('curve', 200, 120);
    curve.curveAngleDeg = 90;
    curve.curveDirection = 'right';
    curve.curveRadiusFt = 80;
    curve.utilities = createTypicalUtilitiesForBlock(curve);

    const targetUtil = curve.utilities[0];
    const c = getCurveExitLocal(curve);
    const rUtil = c.radius - c.dir * targetUtil.offsetFt;
    // Mid-curve point at angle = -PI/2 (top of right-turn circle): local (0, cy - rUtil) = (0, targetUtil.offsetFt)
    const wzOnArc = createWorkZoneOverlay('excavation', curve.x, curve.y + targetUtil.offsetFt);
    const conflictsOnArc = detectUtilityConflicts([curve], [wzOnArc]);
    expect(conflictsOnArc.some((cf) => cf.utility.id === targetUtil.id)).toBe(true);

    // Excavation far outside the arc radius should NOT trigger a conflict
    const wzOffArc = createWorkZoneOverlay('excavation', curve.x, curve.y + c.dir * c.radius);
    const conflictsOffArc = detectUtilityConflicts([curve], [wzOffArc]);
    expect(conflictsOffArc.length).toBe(0);
    expect(rUtil).toBeGreaterThan(4);
  });

  it('P1: stations west-port extensions monotonically from westernmost block to east', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    inter.realLengthFt = 120;
    const westExt = spawnExtensionFromPort(inter, 'west', 'continue_street')!;
    westExt.block.realLengthFt = 150;
    const eastExt = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    eastExt.block.realLengthFt = 200;

    // Note: westExt connection has fromBlockId = inter, toBlockId = westExt.block (reverse directed!)
    const stations = computeCorridorStationing(
      [inter, westExt.block, eastExt.block],
      [westExt.connection, eastExt.connection],
    );

    expect(stations.get(westExt.block.id)?.startLabel).toBe('STA 0+00');
    expect(stations.get(westExt.block.id)?.endLabel).toBe('STA 1+50');
    expect(stations.get(inter.id)?.startLabel).toBe('STA 1+50');
    expect(stations.get(inter.id)?.endLabel).toBe('STA 2+70');
    expect(stations.get(eastExt.block.id)?.startLabel).toBe('STA 2+70');
    expect(stations.get(eastExt.block.id)?.endLabel).toBe('STA 4+70');
  });

  it('P2: createId produces unique prefixed IDs', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createId('blk')));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id.startsWith('blk-')).toBe(true);
    }
  });
});

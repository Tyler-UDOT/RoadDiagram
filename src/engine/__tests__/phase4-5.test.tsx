import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuickActionBar } from '../../components/QuickActionBar';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import {
  createBlankProject,
  createDefaultBlock,
  createWorkZoneOverlay,
} from '../../standards/presets';
import { computeAashtoMinCurveRadiusFt, runUdotComplianceCheck } from '../../standards/validator';
import { spawnExtensionFromPort } from '../corridorBuilder';
import {
  buildCurveOffsetArcPath,
  computeCurvedLightingPoles,
  createTypicalUtilitiesForBlock,
} from '../corridorFeatures';
import { getPortById } from '../ports';
import { reconcileConnections } from '../snapAndConnect';

describe('Phase 4 & 5: Studio UI, Bidirectional Reconciler, Curved Corridors & AASHTO Validator', () => {
  it('anchors the edited middle block and reconciles connected neighbors bidirectionally while preserving untouched block references', () => {
    const westStreet = createDefaultBlock('urban_street', 100, 100);
    const interExt = spawnExtensionFromPort(westStreet, 'east', 'next_intersection')!;
    const eastExt = spawnExtensionFromPort(interExt.block, 'east', 'continue_street')!;
    const unrelated = createDefaultBlock('rural_highway', 500, 400);

    const blocks = [westStreet, interExt.block, eastExt.block, unrelated];
    const conns = [interExt.connection, eastExt.connection];

    // Grow the middle intersection by +40 ft while anchoring IT in place
    const origInterX = interExt.block.x;
    const origInterY = interExt.block.y;
    const resizedBlocks = blocks.map((b) =>
      b.id === interExt.block.id ? { ...b, length: b.length + 40 } : b,
    );
    const rec = reconcileConnections(resizedBlocks, conns, interExt.block.id);

    const rWest = rec.blocks.find((b) => b.id === westStreet.id)!;
    const rInter = rec.blocks.find((b) => b.id === interExt.block.id)!;
    const rEast = rec.blocks.find((b) => b.id === eastExt.block.id)!;
    const rUnrelated = rec.blocks.find((b) => b.id === unrelated.id)!;

    // Edited middle intersection stays anchored right where it was!
    expect(rInter.x).toBeCloseTo(origInterX, 3);
    expect(rInter.y).toBeCloseTo(origInterY, 3);

    // Both upstream (west) and downstream (east) neighbors pushed outward to stay 0.00 ft flush!
    expect(rWest.x).toBeLessThan(westStreet.x - 15);
    expect(rEast.x).toBeGreaterThan(eastExt.block.x + 15);
    const pWI = getPortById(rWest, 'east')!;
    const pIW = getPortById(rInter, 'west')!;
    expect(Math.hypot(pWI.x - pIW.x, pWI.y - pIW.y)).toBeLessThan(0.05);

    // Untouched block retains exact object identity for WeakMap SVG cache hits!
    expect(rUnrelated).toBe(unrelated);
  });

  it('samples curved-corridor arcs and renders APWA utilities, lighting, walls, and R/W on curves cleanly', () => {
    const proj = createBlankProject();
    const curve = createDefaultBlock('curve', 200, 120);
    curve.curveAngleDeg = 45;
    curve.curveDirection = 'right';
    curve.utilities = createTypicalUtilitiesForBlock(curve);
    curve.lighting = { layout: 'curbside_staggered', spacingFt: 90, showLightPools: true };
    curve.civilFeatures = {
      showRowLines: true,
      rowOffsetFt: 10,
      soundWallSide: 'both',
      retainingWallSide: 'top',
    };

    const arc = buildCurveOffsetArcPath(curve, 18);
    expect(arc).not.toBeNull();
    expect(arc!.d).toContain('A ');
    const poles = computeCurvedLightingPoles(curve);
    expect(poles.length).toBeGreaterThanOrEqual(1);

    proj.blocks = [curve];
    proj.sheet.showUtilities = true;
    proj.sheet.showLighting = true;

    const svg = renderToStaticMarkup(
      <RoadMapSvg
        svgId="p5-curve"
        sheet={proj.sheet}
        blocks={proj.blocks}
        connections={[]}
        workZones={[]}
      />,
    );
    expect(svg).toContain('cf-curve-');
    expect(svg).not.toMatch(/NaN/);
    expect(svg).not.toMatch(/="undefined"|undefined,|,undefined/);
    expect(svg).not.toMatch(/Infinity/);
  });

  it('validates AASHTO Green Book Table 3-7 minimum curve radius, 811 utility conflicts, and high-speed SSD TTC', () => {
    const r35 = computeAashtoMinCurveRadiusFt(35, 'urban');
    const r70 = computeAashtoMinCurveRadiusFt(70, 'freeway');
    expect(r70).toBeGreaterThan(r35 * 3);

    const proj = createBlankProject();
    const sharpCurve = createDefaultBlock('curve', 150, 100);
    sharpCurve.profile.speedLimit = 60;
    sharpCurve.curveRadiusFt = 90; // way below AASHTO R_min for 60 mph!
    sharpCurve.utilities = createTypicalUtilitiesForBlock(sharpCurve);

    const street = createDefaultBlock('interstate', 350, 100);
    street.profile.speedLimit = 70;
    street.utilities = createTypicalUtilitiesForBlock(street);
    const exc = createWorkZoneOverlay('excavation', 350, 100 + street.utilities[0].offsetFt);
    const laneWz = createWorkZoneOverlay('lane_closure', 350, 110);

    proj.blocks = [sharpCurve, street];
    proj.workZones = [exc, laneWz];

    const findings = runUdotComplianceCheck(proj);
    expect(findings.some((f) => f.id.startsWith('curve-r-'))).toBe(true);
    expect(findings.some((f) => f.title.includes('Blue Stakes 811 Conflict'))).toBe(true);
    expect(findings.some((f) => f.id === 'wz-ssd-ttc')).toBe(true);
  });

  it('renders QuickActionBar cleanly for selected block, intersection, and work zone', () => {
    const proj = createBlankProject();
    const street = createDefaultBlock('urban_street', 150, 100);
    const wz = createWorkZoneOverlay('lane_closure', 150, 110);
    proj.blocks = [street];
    proj.workZones = [wz];
    const noop = () => {};

    const roadHtml = renderToStaticMarkup(
      <QuickActionBar
        sheet={proj.sheet}
        blocks={proj.blocks}
        connections={[]}
        workZones={proj.workZones}
        assets={[]}
        selection={{ type: 'block', id: street.id }}
        onUpdateSheet={noop}
        onUpdateBlock={noop}
        onDuplicateBlock={noop}
        onRotateBlock={noop}
        onDeleteBlock={noop}
        onUpdateConnection={noop}
        onDeleteConnection={noop}
        onAutoBuildTtc={noop}
        onDeleteWorkZone={noop}
        onUpdateAsset={noop}
        onDeleteAsset={noop}
      />,
    );
    expect(roadHtml).toContain('quick-action-bar');
    expect(roadHtml).toContain('+ Lane');
    expect(roadHtml).toContain('Utilities');

    const wzHtml = renderToStaticMarkup(
      <QuickActionBar
        sheet={proj.sheet}
        blocks={proj.blocks}
        connections={[]}
        workZones={proj.workZones}
        assets={[]}
        selection={{ type: 'workzone', id: wz.id }}
        onUpdateSheet={noop}
        onUpdateBlock={noop}
        onDuplicateBlock={noop}
        onRotateBlock={noop}
        onDeleteBlock={noop}
        onUpdateConnection={noop}
        onDeleteConnection={noop}
        onAutoBuildTtc={noop}
        onDeleteWorkZone={noop}
        onUpdateAsset={noop}
        onDeleteAsset={noop}
      />,
    );
    expect(wzHtml).toContain('Auto-Build MUTCD TTC');
  });
});

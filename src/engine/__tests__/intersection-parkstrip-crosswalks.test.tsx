import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import { createBlankProject, createDefaultBlock } from '../../standards/presets';
import { CROSSWALK_STYLE_CATALOG, UDOT_COLORS } from '../../standards/udotMutcd';
import type { CrosswalkStyle } from '../../types/road';
import { spawnExtensionFromPort } from '../corridorBuilder';
import { createTypicalUtilitiesForBlock, getSuggestedUtilityOffset } from '../corridorFeatures';
import { propagateLinkedSync } from '../corridorGraph';
import { computeCrossSectionLayout } from '../crossSection';
import {
  resolveIntersectionGeometry,
  updateIntersectionLeg,
} from '../intersectionGeometry';
import { reconcileConnections } from '../snapAndConnect';

function renderScene(blocks: ReturnType<typeof createDefaultBlock>[], connections: ReturnType<typeof reconcileConnections>['connections'] = [], visualStyle: 'textured' | 'vector' = 'vector') {
  const baseSheet = createBlankProject().sheet;
  return renderToStaticMarkup(
    <RoadMapSvg
      svgId="test-scene"
      sheet={{ ...baseSheet, visualStyle }}
      blocks={blocks}
      connections={connections}
      workZones={[]}
    />,
  );
}

describe('Intersection Opposing-Leg Lane Sync, Grass Park Strips & 9 Crosswalk Types', () => {
  it('automatically syncs opposing-leg receiving lanes (lanesOut) when adding N/S or E/W through lanes', () => {
    let inter = createDefaultBlock('intersection_4way', 200, 100);
    // Start with 1 lane each way on North & South
    expect(inter.legs!.north.lanesIn).toBe(1);
    expect(inter.legs!.south.lanesOut).toBe(1);

    // User adds 3 through lanes + 2 left-turn lanes on North approach
    inter = updateIntersectionLeg(inter, 'north', { lanesIn: 3 });
    inter = updateIntersectionLeg(inter, 'north', { leftTurnLanes: 2 });
    expect(inter.legs!.north.lanesIn).toBe(3);
    expect(inter.legs!.south.lanesOut).toBe(3); // Opposite side receiving lanes MUST match!

    // User adds 3 through lanes + 2 left-turn lanes on South approach
    inter = updateIntersectionLeg(inter, 'south', { lanesIn: 3 });
    inter = updateIntersectionLeg(inter, 'south', { leftTurnLanes: 2 });
    expect(inter.legs!.south.lanesIn).toBe(3);
    expect(inter.legs!.north.lanesOut).toBe(3); // Opposite side receiving lanes MUST match!

    // Verify arm clearance auto-expanded so crosswalks & pockets are not crushed
    const geom = resolveIntersectionGeometry(inter);
    const maxBox = Math.max(geom.boxW, geom.boxE, geom.boxN, geom.boxS);
    expect(inter.length / 2).toBeGreaterThanOrEqual(maxBox + 36);

    // Verify linked roads extended off North & South stay flush with 3+3 lanes
    const nExt = spawnExtensionFromPort(inter, 'north', 'continue_street')!;
    const sExt = spawnExtensionFromPort(inter, 'south', 'continue_street')!;
    expect(nExt.connection.spec.kind).toBe('flush');
    expect(sExt.connection.spec.kind).toBe('flush');
    expect(nExt.block.profile.bottom.lanes).toBe(3);
    expect(nExt.block.profile.top.lanes).toBe(3);
    expect(sExt.block.profile.bottom.lanes).toBe(3);
    expect(sExt.block.profile.top.lanes).toBe(3);

    const svg = renderScene([inter, nExt.block, sExt.block], [nExt.connection, sExt.connection]);
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
  });

  it('syncs T-intersection stem outbound lanes when opposing leg is disabled', () => {
    let tInt = createDefaultBlock('intersection_t', 200, 100);
    expect(tInt.legs!.north.enabled).toBe(false);
    tInt = updateIntersectionLeg(tInt, 'south', { lanesIn: 3 });
    expect(tInt.legs!.south.lanesIn).toBe(3);
    expect(tInt.legs!.south.lanesOut).toBe(3);
  });

  it('propagates linked street lane expansion across intersection into opposing receiving side', () => {
    const inter = createDefaultBlock('intersection_4way', 200, 100);
    const northExt = spawnExtensionFromPort(inter, 'north', 'continue_street')!;
    const southExt = spawnExtensionFromPort(inter, 'south', 'continue_street')!;
    let blocks = [inter, northExt.block, southExt.block];
    const conns = [northExt.connection, southExt.connection];

    // Widen North approach street inbound (bottom -> SB entering intersection) to 3 lanes
    blocks = blocks.map((b) =>
      b.id === northExt.block.id
        ? { ...b, profile: { ...b.profile, bottom: { ...b.profile.bottom, lanes: 3 } } }
        : b,
    );
    blocks = propagateLinkedSync(blocks, conns, northExt.block.id);
    const updatedInter = blocks.find((b) => b.id === inter.id)!;
    expect(updatedInter.legs!.north.lanesIn).toBe(3);
    expect(updatedInter.legs!.south.lanesOut).toBe(3);
  });

  it('renders grass park strips across intersections, streets, curves & transitions and routes utilities inside them', () => {
    let inter = createDefaultBlock('intersection_4way', 200, 100);
    inter = {
      ...inter,
      legs: {
        west: { ...inter.legs!.west, parkStripWidth: 6, sidewalkWidth: 6 },
        east: { ...inter.legs!.east, parkStripWidth: 6, sidewalkWidth: 6 },
        north: { ...inter.legs!.north, parkStripWidth: 6, sidewalkWidth: 6 },
        south: { ...inter.legs!.south, parkStripWidth: 6, sidewalkWidth: 6 },
      },
    };

    const streetExt = spawnExtensionFromPort(inter, 'east', 'continue_street')!;
    expect(streetExt.connection.spec.kind).toBe('flush');
    expect(streetExt.block.profile.bottom.parkStripWidth).toBe(6);
    expect(streetExt.block.profile.top.parkStripWidth).toBe(6);

    const curveExt = spawnExtensionFromPort(streetExt.block, 'east', 'curve_right')!;
    expect(curveExt.connection.spec.kind).toBe('flush');
    expect(curveExt.block.profile.bottom.parkStripWidth).toBe(6);

    // Verify typical utilities auto-route inside the grass park strip band!
    const lay = computeCrossSectionLayout(streetExt.block.profile);
    expect(lay.bottom.parkStripBand).toBeTruthy();
    expect(lay.top.parkStripBand).toBeTruthy();

    const utils = createTypicalUtilitiesForBlock(streetExt.block);
    const its = utils.find((u) => u.kind === 'fiber_its')!;
    const gas = utils.find((u) => u.kind === 'gas')!;
    const botMin = Math.min(lay.bottom.parkStripBand!.y0, lay.bottom.parkStripBand!.y1);
    const botMax = Math.max(lay.bottom.parkStripBand!.y0, lay.bottom.parkStripBand!.y1);
    const topMin = Math.min(lay.top.parkStripBand!.y0, lay.top.parkStripBand!.y1);
    const topMax = Math.max(lay.top.parkStripBand!.y0, lay.top.parkStripBand!.y1);

    expect(its.offsetFt).toBeGreaterThanOrEqual(botMin);
    expect(its.offsetFt).toBeLessThanOrEqual(botMax);
    expect(gas.offsetFt).toBeGreaterThanOrEqual(topMin);
    expect(gas.offsetFt).toBeLessThanOrEqual(topMax);

    const suggestedElec = getSuggestedUtilityOffset(streetExt.block, 'electric');
    expect(suggestedElec).toBeGreaterThanOrEqual(botMin);
    expect(suggestedElec).toBeLessThanOrEqual(botMax);

    // Render in both vector and textured modes
    const vectorSvg = renderScene(
      [inter, streetExt.block, curveExt.block],
      [streetExt.connection, curveExt.connection],
      'vector',
    );
    expect(vectorSvg).toContain(UDOT_COLORS.vectorParkStrip); // vectorParkStrip fill present
    expect(vectorSvg).not.toContain('NaN');

    const texturedSvg = renderScene(
      [inter, streetExt.block, curveExt.block],
      [streetExt.connection, curveExt.connection],
      'textured',
    );
    expect(texturedSvg).toContain('url(#pat-grass)');
    expect(texturedSvg).not.toContain('NaN');
  });

  it('renders all 9 MUTCD / UDOT / NACTO crosswalk styles cleanly and distinctly', () => {
    expect(CROSSWALK_STYLE_CATALOG.length).toBe(9);
    const outputs = new Map<CrosswalkStyle, string>();

    for (const meta of CROSSWALK_STYLE_CATALOG) {
      const inter = createDefaultBlock('intersection_4way', 180, 100);
      inter.legs!.west.crosswalkStyle = meta.id;
      inter.legs!.east.crosswalkStyle = meta.id;
      inter.legs!.north.crosswalkStyle = meta.id;
      inter.legs!.south.crosswalkStyle = meta.id;

      const trail = createDefaultBlock('trail_crossing', 340, 100);
      trail.trailCrosswalkStyle = meta.id;

      const svg = renderScene([inter, trail], [], 'vector');
      expect(svg, `style ${meta.id} has no NaN`).not.toContain('NaN');
      expect(svg, `style ${meta.id} has no Infinity`).not.toContain('Infinity');
      expect(svg, `style ${meta.id} has no undefined`).not.toContain('undefined');
      outputs.set(meta.id, svg);
    }

    // Continental (no transverse borders) and Ladder (with 12" borders) must produce distinct SVGs
    expect(outputs.get('continental')).not.toBe(outputs.get('ladder'));
    expect(outputs.get('zebra')).not.toBe(outputs.get('ladder'));
    expect(outputs.get('bar_pairs')).not.toBe(outputs.get('continental'));
    expect(outputs.get('raised_table')).toContain('#CBD5E1');
    expect(outputs.get('brick_aesthetic')).toContain('#B4533C');
    expect(outputs.get('bike_crossbike')).toContain(UDOT_COLORS.bikeGreen);
  });

  it('builds and renders all 17 real Utah intersection presets cleanly and supports city & road search', async () => {
    const { PRESETS, searchPresets } = await import('../../standards/presets');
    const realIds = [
      'bangerter-3500s-cfi',
      'i15-n-hill-field-spui',
      'main-st-hill-field-rd',
      'harrison-blvd-3850s-dixon-pkwy',
      'harrison-blvd-sr203-1550e',
      'us89-skyline-dr',
      'harrison-blvd-36th-st-ogx',
      'sr118-i70bus-w1300s-richfield',
      'w-telegraph-green-spring-washington',
      'i15-st-george-blvd-ddi',
      'us189-university-pkwy-provo',
      's-state-st-e-university-pkwy-orem',
      'us191-main-st-vernal-ave-vernal',
      'us6-carbon-ave-diamond-price',
      'us6-us191-westwood-blvd-diamond-price',
      'us191-arches-entrance-moab',
      'us191-main-st-w100n-moab',
    ];

    for (const id of realIds) {
      const preset = PRESETS.find((p) => p.id === id);
      expect(preset, `preset ${id} exists`).toBeTruthy();
      expect(preset!.city, `preset ${id} has city`).toBeTruthy();
      const proj = preset!.build();
      expect(proj.blocks.length, `preset ${id} has blocks`).toBeGreaterThanOrEqual(2);
      const svg = renderToStaticMarkup(
        <RoadMapSvg
          svgId={`real-${id}`}
          sheet={proj.sheet}
          blocks={proj.blocks}
          connections={proj.connections}
          workZones={proj.workZones}
        />,
      );
      expect(svg, `${id} no NaN`).not.toContain('NaN');
      expect(svg, `${id} no Infinity`).not.toContain('Infinity');
      expect(svg, `${id} no undefined`).not.toContain('undefined');
    }

    // Verify city & road search
    expect(searchPresets('Moab').map((p) => p.id)).toEqual(
      expect.arrayContaining(['us191-arches-entrance-moab', 'us191-main-st-w100n-moab']),
    );
    expect(searchPresets('Price').map((p) => p.id)).toEqual(
      expect.arrayContaining(['us6-carbon-ave-diamond-price', 'us6-us191-westwood-blvd-diamond-price']),
    );
    expect(searchPresets('Layton').map((p) => p.id)).toEqual(
      expect.arrayContaining(['i15-n-hill-field-spui', 'main-st-hill-field-rd']),
    );
    expect(searchPresets('St. George').map((p) => p.id)).toContain('i15-st-george-blvd-ddi');
    expect(searchPresets('Skyline Dr').map((p) => p.id)).toContain('us89-skyline-dr');
    expect(searchPresets('West Valley City').map((p) => p.id)).toContain('bangerter-3500s-cfi');
  });
});

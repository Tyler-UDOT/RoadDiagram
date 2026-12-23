import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TypicalSectionPreview } from '../../components/TypicalSectionPreview';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import {
  createBlankProject,
  createDefaultBlock,
  createRoadsideAsset,
  createWorkZoneOverlay,
} from '../../standards/presets';
import { generateMutcdTtcSetup, snapAssetToNearestRoadside } from '../autoTtc';
import {
  computeBlockLightingPoles,
  createTypicalUtilitiesForBlock,
  detectUtilityConflicts,
} from '../corridorFeatures';
import { computeQuantityTakeoff, formatQuantityTakeoffCsv } from '../quantityTakeoff';

describe('Phase 3: OpenRoads Civil Suite (Utilities, Lighting, Signs, Auto-TTC, Typical Section & BOM)', () => {
  it('generates APWA typical utilities and detects Utah Blue Stakes 811 excavation conflicts', () => {
    const street = createDefaultBlock('urban_street', 200, 100);
    street.utilities = createTypicalUtilitiesForBlock(street);
    expect(street.utilities.length).toBeGreaterThanOrEqual(3);

    const storm = street.utilities.find((u) => u.kind === 'storm')!;
    // Excavation directly over storm drain -> conflict!
    const digOnStorm = createWorkZoneOverlay('excavation', 200, 100 + storm.offsetFt);
    const conflictsHit = detectUtilityConflicts([street], [digOnStorm]);
    expect(conflictsHit.length).toBeGreaterThanOrEqual(1);
    expect(conflictsHit[0].message).toContain('811 CONFLICT');

    // Excavation far outside the road -> no conflict
    const digFar = createWorkZoneOverlay('excavation', 200, 300);
    expect(detectUtilityConflicts([street], [digFar]).length).toBe(0);
  });

  it('auto-spaces lighting poles across curbside, median, and high-mast layouts', () => {
    const fwy = createDefaultBlock('interstate', 200, 100);
    fwy.length = 220;
    fwy.lighting = { layout: 'curbside_opposite', spacingFt: 120, showLightPools: true };
    const oppPoles = computeBlockLightingPoles(fwy);
    expect(oppPoles.length).toBeGreaterThanOrEqual(4);
    expect(oppPoles.length % 2).toBe(0);

    fwy.lighting = { layout: 'high_mast', spacingFt: 180, showLightPools: true };
    const hmPoles = computeBlockLightingPoles(fwy);
    expect(hmPoles.every((p) => p.isHighMast)).toBe(true);
  });

  it('auto-snaps dropped MUTCD signs to roadside facing oncoming traffic', () => {
    const street = createDefaultBlock('urban_street', 200, 100);
    const snapBottom = snapAssetToNearestRoadside([street], 210, 118, 'sign_speed_limit');
    expect(snapBottom.snapped).toBe(true);
    expect(snapBottom.rotation).toBe(0);

    const snapTop = snapAssetToNearestRoadside([street], 210, 82, 'sign_stop');
    expect(snapTop.snapped).toBe(true);
    expect(snapTop.rotation).toBe(180);
  });

  it('generates full speed-based MUTCD TTC setup for Urban, Rural, and Interstate work zones', () => {
    const fwy = createDefaultBlock('interstate', 200, 100);
    fwy.profile.speedLimit = 70;
    const wz = createWorkZoneOverlay('lane_closure', 210, 114);

    const ttc = generateMutcdTtcSetup(wz, [fwy]);
    expect(ttc.assets.length).toBeGreaterThanOrEqual(5);
    expect(ttc.assets.every((a) => a.isSolutionDevice)).toBe(true);
    expect(ttc.assets.some((a) => a.kind === 'ttc_cone_line')).toBe(true);
    expect(ttc.assets.some((a) => a.kind === 'ttc_arrow_board')).toBe(true);
    expect(ttc.summary).toContain('70 mph');

    // Rural highway work zone adds a certified flagger station
    const rural = createDefaultBlock('rural_highway', 200, 100);
    const ruralTtc = generateMutcdTtcSetup(wz, [rural]);
    expect(ruralTtc.assets.some((a) => a.kind === 'ttc_flagger')).toBe(true);
  });

  it('computes Quantity Takeoff BOM across utilities, lighting, walls, signs & TTC and formats valid CSV', () => {
    const fwy = createDefaultBlock('interstate', 200, 100);
    fwy.realLengthFt = 500;
    fwy.utilities = createTypicalUtilitiesForBlock(fwy);
    fwy.lighting = { layout: 'median_double', spacingFt: 150, showLightPools: true };
    fwy.civilFeatures = {
      showRowLines: true,
      soundWallSide: 'both',
      retainingWallSide: 'bottom',
      cutFillSlopes: 'fill',
      culvertCount: 2,
    };
    const wz = createWorkZoneOverlay('excavation', 200, 120);
    const ttc = generateMutcdTtcSetup(wz, [fwy]);
    const vms = createRoadsideAsset('its_vms_gantry', 180, 100);
    const sign = createRoadsideAsset('sign_speed_limit', 230, 130);

    const bom = computeQuantityTakeoff([fwy], [wz], [...ttc.assets, vms, sign]);
    expect(bom.rows.length).toBeGreaterThanOrEqual(8);
    expect(bom.rows.find((r) => r.id === 'civil-soundwall')?.quantity).toBe(1000);
    expect(bom.rows.find((r) => r.id === 'civil-culvert')?.quantity).toBe(2);
    expect(bom.rows.some((r) => r.id === 'its-vms')).toBe(true);

    const csv = formatQuantityTakeoffCsv(bom.rows);
    expect(csv).toContain('Category,Item Description,Quantity,Unit,Notes');
    expect(csv).toContain('Acoustic Sound / Noise Wall');
  });

  it('renders all Phase 3 layers, BOM schedule, ITS/signs, and TypicalSectionPreview with zero NaN/undefined', () => {
    const proj = createBlankProject();
    const street = createDefaultBlock('urban_street', 200, 100);
    street.utilities = createTypicalUtilitiesForBlock(street);
    street.lighting = { layout: 'curbside_staggered', spacingFt: 100, showLightPools: true };
    street.civilFeatures = {
      showRowLines: true,
      rowOffsetFt: 10,
      pueOffsetFt: 8,
      soundWallSide: 'top',
      retainingWallSide: 'bottom',
      cutFillSlopes: 'cut',
      culvertCount: 1,
    };
    const wz = createWorkZoneOverlay('excavation', 200, 100 + street.utilities[0].offsetFt);
    const ttc = generateMutcdTtcSetup(wz, [street]);
    const extraAssets = [
      createRoadsideAsset('its_vms_gantry', 160, 100),
      createRoadsideAsset('its_cctv_pole', 170, 75),
      createRoadsideAsset('signal_cabinet', 180, 130),
      createRoadsideAsset('hawk_beacon', 220, 128),
      createRoadsideAsset('streetlight_pole', 235, 130),
      createRoadsideAsset('utility_manhole', 240, 102),
      createRoadsideAsset('culvert_headwall', 245, 72),
      createRoadsideAsset('sign_stop', 150, 128),
      createRoadsideAsset('sign_yield', 158, 128),
      createRoadsideAsset('sign_speed_limit', 166, 128),
      createRoadsideAsset('sign_one_way', 174, 128),
      createRoadsideAsset('sign_do_not_enter', 182, 128),
      createRoadsideAsset('sign_signal_ahead', 190, 128),
      createRoadsideAsset('sign_lane_ends', 198, 128),
      createRoadsideAsset('sign_merge', 206, 128),
      createRoadsideAsset('sign_ped_crossing', 214, 128),
      createRoadsideAsset('sign_exit_gantry', 226, 100),
    ];

    proj.sheet.showUtilities = true;
    proj.sheet.showLighting = true;
    proj.sheet.showBomTable = true;
    proj.sheet.showRoadsideAssets = true;
    proj.sheet.showSolutionOverlay = true;
    proj.blocks = [street];
    proj.workZones = [wz];
    proj.assets = [...ttc.assets, ...extraAssets];

    const svg = renderToStaticMarkup(
      <RoadMapSvg
        svgId="p3-test"
        sheet={proj.sheet}
        blocks={proj.blocks}
        connections={proj.connections}
        workZones={proj.workZones}
        assets={proj.assets}
        dimensions={proj.dimensions}
      />,
    );
    expect(svg).toContain('layer-corridor-civil-features');
    expect(svg).toContain('layer-bom-schedule');
    expect(svg).toContain('811 CONFLICT');
    expect(svg).not.toMatch(/NaN/);
    expect(svg).not.toMatch(/="undefined"|undefined,|,undefined/);
    expect(svg).not.toMatch(/Infinity/);

    const sectionHtml = renderToStaticMarkup(
      <TypicalSectionPreview block={street} isEngineer={true} />,
    );
    expect(sectionHtml).toContain('Typical Cross-Section');
    expect(sectionHtml).not.toMatch(/NaN/);
  });
});

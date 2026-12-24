import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildDxfString, UDOT_DXF_LAYERS } from '../../export/exportDxf';
import { ENGINEERING_SHEET_SIZES } from '../../export/exportEngineeringPlan';
import { normalizeProjectState } from '../../export/projectIo';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import { getRenderPalette } from '../../renderer/theme';
import { createDefaultBlock, PRESETS } from '../../standards/presets';
import type { ProjectState } from '../../types/road';
import { reconcileConnections } from '../snapAndConnect';

function makeEngineeringProject(): ProjectState {
  const preset = PRESETS.find((p) => p.id === 'utah-main-36th-ogden') ?? PRESETS[0];
  const base = preset.build();
  const curve = createDefaultBlock('curve', 450, 120);
  curve.curveRadiusFt = 160;
  curve.curveAngleDeg = 45;
  curve.utilities = [
    { id: 'u-w', kind: 'water', offsetFt: -34, sueLevel: 'QL-B', label: '12" WATER' },
    { id: 'u-its', kind: 'fiber_its', offsetFt: 34, sueLevel: 'QL-A', label: 'UDOT ITS' },
  ];
  curve.lighting = { layout: 'curbside_staggered', spacingFt: 100, showLightPools: false };
  curve.civilFeatures = { showRowLines: true, rowOffsetFt: 10, pueOffsetFt: 10 };

  const blocks = [...base.blocks, curve];
  const firstStraight = blocks.find((b) => b.type === 'urban_street');
  if (firstStraight) {
    firstStraight.utilities = [
      { id: 'u-s1', kind: 'storm', offsetFt: -32, sueLevel: 'QL-B', label: '24" STORM' },
      { id: 'u-s2', kind: 'gas', offsetFt: 32, sueLevel: 'QL-C', label: '6" GAS' },
    ];
    firstStraight.lighting = { layout: 'curbside_staggered', spacingFt: 80, showLightPools: false };
    firstStraight.civilFeatures = { showRowLines: true, rowOffsetFt: 8, pueOffsetFt: 8 };
  }

  const { connections } = reconcileConnections(blocks, base.connections);
  return {
    ...base,
    blocks,
    connections,
    sheet: {
      ...base.sheet,
      visualStyle: 'engineering',
      showStationTicks: true,
    },
  };
}

describe('Phase 6: Road Engineering Drawing View & Exports', () => {
  it('returns high-contrast CAD palette for engineering visual style', () => {
    const pal = getRenderPalette('engineering');
    expect(pal.isEngineering).toBe(true);
    expect(pal.bg).toBe('#FFFFFF');
    expect(pal.white).toBe('#0F172A');
  });

  it('renders RoadMapSvg in engineering CAD Plan mode without NaN/undefined and with UDOT title block', () => {
    const project = makeEngineeringProject();
    const html = renderToStaticMarkup(
      <RoadMapSvg
        sheet={project.sheet}
        blocks={project.blocks}
        connections={project.connections}
        workZones={project.workZones}
        assets={project.assets ?? []}
        dimensions={project.dimensions ?? []}
        forExport={true}
      />,
    );

    expect(html).toContain('id="layer-engineering-plan-sheet"');
    expect(html).toContain('id="cad-title-block"');
    expect(html).toContain('id="cad-north-arrow"');
    expect(html).toContain('id="cad-symbol-legend"');
    expect(html).toContain('C-101');
    expect(html).toContain('UTAH DEPARTMENT OF TRANSPORTATION');
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('Infinity');
  });

  it('exports valid AutoCAD R12 (AC1009) ASCII DXF with all 12 NCS/UDOT CAD layers and entities', () => {
    const project = makeEngineeringProject();
    const dxf = buildDxfString(project);

    expect(dxf).toContain('AC1009');
    expect(dxf).toContain('SECTION');
    expect(dxf).toContain('TABLES');
    expect(dxf).toContain('ENTITIES');
    expect(dxf).toContain('EOF');

    for (const layer of UDOT_DXF_LAYERS) {
      expect(dxf).toContain(layer.name);
    }

    expect(dxf).toContain('\nLINE\n');
    expect(dxf).toContain('\nARC\n');
    expect(dxf).toContain('\nCIRCLE\n');
    expect(dxf).toContain('\nTEXT\n');
    expect(dxf).toContain('C-ROAD-CL');
    expect(dxf).toContain('C-ROAD-EOP');
    expect(dxf).toContain('C-UTIL-WATR');
    expect(dxf).toContain('C-UTIL-ITS');
    expect(dxf).toContain('C-LITE-POLE');
    expect(dxf).toContain('C-PROP-ROW');
    expect(dxf).toContain('C-ANNO-STA');
    expect(dxf).not.toContain('NaN');
    expect(dxf).not.toContain('Infinity');
  });

  it('preserves visualStyle === "engineering" through normalizeProjectState round-trip', () => {
    const project = makeEngineeringProject();
    const normalized = normalizeProjectState(project);
    expect(normalized).not.toBeNull();
    expect(normalized?.sheet.visualStyle).toBe('engineering');
  });

  it('defines standard ANSI B, ANSI D, and ARCH D engineering sheet sizes', () => {
    expect(ENGINEERING_SHEET_SIZES.ansi_b).toMatchObject({ widthIn: 17, heightIn: 11 });
    expect(ENGINEERING_SHEET_SIZES.ansi_d).toMatchObject({ widthIn: 34, heightIn: 22 });
    expect(ENGINEERING_SHEET_SIZES.arch_d).toMatchObject({ widthIn: 36, heightIn: 24 });
  });
});

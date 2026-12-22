import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoadMapSvg } from '../../renderer/RoadMapSvg';
import { createDefaultBlock, PRESETS } from '../../standards/presets';
import type { ProjectState } from '../../types/road';

function render(state: ProjectState): string {
  return renderToStaticMarkup(
    <RoadMapSvg
      svgId="t"
      sheet={state.sheet}
      blocks={state.blocks}
      connections={state.connections}
      workZones={state.workZones}
      assets={state.assets}
      dimensions={state.dimensions}
    />,
  );
}

function assertClean(svg: string, label: string) {
  expect(svg.length, label).toBeGreaterThan(500);
  expect(svg, `${label} NaN`).not.toMatch(/NaN/);
  expect(svg, `${label} undefined`).not.toMatch(/="undefined"|undefined,|,undefined/);
  expect(svg, `${label} Infinity`).not.toMatch(/Infinity/);
}

describe('render smoke', () => {
  for (const p of PRESETS) {
    it(`preset ${p.id} renders cleanly`, () => {
      assertClean(render(p.build()), p.id);
    });
  }

  it('intersection variants render cleanly', () => {
    const base = PRESETS[0].build();
    for (const type of ['intersection_4way', 'intersection_t'] as const) {
      for (const bus of [false, true]) {
        for (const bike of [false, true]) {
          for (const lt of [0, 1, 2]) {
            for (const rt of [0, 1, 2]) {
              for (const len of [60, 112, 220, 300]) {
                const b = createDefaultBlock(type, 172, 57.6);
                b.length = len;
                for (const k of ['west', 'east', 'north', 'south'] as const) {
                  const leg = b.legs?.[k];
                  if (!leg) continue;
                  leg.busLane = bus;
                  leg.bikeLane = bike;
                  leg.leftTurnLanes = lt;
                  leg.rightTurnLanes = rt;
                }
                assertClean(
                  render({ ...base, blocks: [b], connections: [] }),
                  `${type} bus=${bus} bike=${bike} lt=${lt} rt=${rt} len=${len}`,
                );
              }
            }
          }
        }
      }
    }
  });
});

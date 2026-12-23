import { alignProfileToNormal, computeCrossSectionLayout } from '../engine/crossSection';
import { getPortById } from '../engine/ports';
import { MUTCD_LINE } from '../standards/udotMutcd';
import type { Connection, RoadBlock } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { BreakIndicator, MutcdArrow } from './symbols';
import type { RenderPalette } from './theme';

function toLocalVec(angleDeg: number): { ux: number; uy: number; nx: number; ny: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  // Right-hand normal (matches positive y in road block local coords when angle = 0)
  return { ux, uy, nx: -uy, ny: ux };
}

/**
 * Renders an automatic MUTCD transition connector between two connected ports:
 *  - Asphalt, shoulder, curb & sidewalk taper polygons
 *  - Lane-drop merge taper + MUTCD Fig. 3B-14 curved merge arrows
 *  - Lane-add diverging taper + dotted lane-add guide line
 *  - Continuous weaving auxiliary lane between entrance & exit ramps
 *  - Median chevron gore transitions
 *  - Bike/bus colored pavement tapers
 */
export function renderTransition(
  conn: Connection,
  blockMap: Map<string, RoadBlock>,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
  isSelected: boolean,
  onSelect?: () => void,
) {
  const bA = blockMap.get(conn.fromBlockId);
  const bB = blockMap.get(conn.toBlockId);
  if (!bA || !bB) return;
  const pA = getPortById(bA, conn.fromPortId);
  const pB = getPortById(bB, conn.toPortId);
  if (!pA || !pB) return;

  const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
  if (dist < 0.8 && conn.spec.kind === 'flush') return;

  const targetRightNormal = pA.angleDeg + 90;
  const profA = alignProfileToNormal(pA.profile, pA.bottomNormalDeg, targetRightNormal);
  const profB = alignProfileToNormal(pB.profile, pB.bottomNormalDeg, targetRightNormal);

  const layA = computeCrossSectionLayout(profA);
  const layB = computeCrossSectionLayout(profB);
  const vA = toLocalVec(pA.angleDeg);
  const vB = toLocalVec(pB.angleDeg + 180); // align normal in same direction as pA -> pB
  const k = `tr-${conn.id}`;

  const pt = (p: { x: number; y: number }, v: { nx: number; ny: number }, offset: number) =>
    `${p.x + v.nx * offset},${p.y + v.ny * offset}`;

  const quad = (a0: number, a1: number, b0: number, b1: number) =>
    `${pt(pA, vA, a0)} ${pt(pB, vB, b0)} ${pt(pB, vB, b1)} ${pt(pA, vA, a1)}`;

  // 1. Grass park strip, sidewalk & curb transition skirts
  const topParkEndA = layA.top.parkStripBand ? layA.top.parkStripBand.y1 : layA.top.curbOuterEdge;
  const topParkEndB = layB.top.parkStripBand ? layB.top.parkStripBand.y1 : layB.top.curbOuterEdge;
  const botParkEndA = layA.bottom.parkStripBand ? layA.bottom.parkStripBand.y1 : layA.bottom.curbOuterEdge;
  const botParkEndB = layB.bottom.parkStripBand ? layB.bottom.parkStripBand.y1 : layB.bottom.curbOuterEdge;

  if (layA.top.parkStripBand || layB.top.parkStripBand) {
    buckets.landscape.push(
      <polygon
        key={`${k}-pkt`}
        points={quad(layA.top.curbOuterEdge, topParkEndA, layB.top.curbOuterEdge, topParkEndB)}
        fill={palette.parkStrip}
        stroke={palette.curbLine}
        strokeWidth={0.12}
      />,
    );
  }
  if (layA.bottom.parkStripBand || layB.bottom.parkStripBand) {
    buckets.landscape.push(
      <polygon
        key={`${k}-pkb`}
        points={quad(layA.bottom.curbOuterEdge, botParkEndA, layB.bottom.curbOuterEdge, botParkEndB)}
        fill={palette.parkStrip}
        stroke={palette.curbLine}
        strokeWidth={0.12}
      />,
    );
  }
  if (layA.top.sidewalkBand || layB.top.sidewalkBand) {
    buckets.curbs.push(
      <polygon
        key={`${k}-swt`}
        points={quad(topParkEndA, layA.outerTop, topParkEndB, layB.outerTop)}
        fill={palette.sidewalk}
        stroke={palette.curbLine}
        strokeWidth={0.16}
      />,
    );
  }
  if (layA.bottom.sidewalkBand || layB.bottom.sidewalkBand) {
    buckets.curbs.push(
      <polygon
        key={`${k}-swb`}
        points={quad(botParkEndA, layA.outerBottom, botParkEndB, layB.outerBottom)}
        fill={palette.sidewalk}
        stroke={palette.curbLine}
        strokeWidth={0.16}
      />,
    );
  }
  if (layA.top.curbBand || layB.top.curbBand) {
    buckets.curbs.push(
      <polygon
        key={`${k}-cbt`}
        points={quad(layA.asphaltTop, layA.top.curbOuterEdge, layB.asphaltTop, layB.top.curbOuterEdge)}
        fill={palette.curb}
        stroke={palette.curbLine}
        strokeWidth={0.16}
      />,
    );
  }
  if (layA.bottom.curbBand || layB.bottom.curbBand) {
    buckets.curbs.push(
      <polygon
        key={`${k}-cbb`}
        points={quad(layA.asphaltBottom, layA.bottom.curbOuterEdge, layB.asphaltBottom, layB.bottom.curbOuterEdge)}
        fill={palette.curb}
        stroke={palette.curbLine}
        strokeWidth={0.16}
      />,
    );
  }

  // 2. Main asphalt taper polygon + paved shoulder taper strips
  const topTravelEdgeA = layA.top.shoulderBand ? layA.top.shoulderBand.y0 : layA.asphaltTop;
  const topTravelEdgeB = layB.top.shoulderBand ? layB.top.shoulderBand.y0 : layB.asphaltTop;
  const botTravelEdgeA = layA.bottom.shoulderBand ? layA.bottom.shoulderBand.y0 : layA.asphaltBottom;
  const botTravelEdgeB = layB.bottom.shoulderBand ? layB.bottom.shoulderBand.y0 : layB.asphaltBottom;

  buckets.asphalt.push(
    <g key={`${k}-asph`}>
      <polygon
        points={quad(layA.asphaltTop, layA.asphaltBottom, layB.asphaltTop, layB.asphaltBottom)}
        fill={palette.asphalt}
      />
      {(layA.top.shoulderBand || layB.top.shoulderBand) && (
        <polygon
          points={quad(layA.asphaltTop, topTravelEdgeA, layB.asphaltTop, topTravelEdgeB)}
          fill={palette.shoulder}
        />
      )}
      {(layA.bottom.shoulderBand || layB.bottom.shoulderBand) && (
        <polygon
          points={quad(botTravelEdgeA, layA.asphaltBottom, botTravelEdgeB, layB.asphaltBottom)}
          fill={palette.shoulder}
        />
      )}
    </g>,
  );

  // 3. Colored bike / bus transitions (both sides)
  if (layA.bottom.bikeBand && layB.bottom.bikeBand && profA.bottom.bikeGreenPaint) {
    buckets.colored.push(
      <polygon
        key={`${k}-bkb`}
        points={quad(layA.bottom.bikeBand.y0, layA.bottom.bikeBand.y1, layB.bottom.bikeBand.y0, layB.bottom.bikeBand.y1)}
        fill={palette.bikeGreen}
        opacity={0.78}
      />,
    );
  }
  if (layA.top.bikeBand && layB.top.bikeBand && profA.top.bikeGreenPaint) {
    buckets.colored.push(
      <polygon
        key={`${k}-bkt`}
        points={quad(layA.top.bikeBand.y0, layA.top.bikeBand.y1, layB.top.bikeBand.y0, layB.top.bikeBand.y1)}
        fill={palette.bikeGreen}
        opacity={0.78}
      />,
    );
  }
  if (layA.bottom.busBand && layB.bottom.busBand && profA.bottom.busRedPaint) {
    buckets.colored.push(
      <polygon
        key={`${k}-bsb`}
        points={quad(layA.bottom.busBand.y0, layA.bottom.busBand.y1, layB.bottom.busBand.y0, layB.bottom.busBand.y1)}
        fill={palette.busRed}
        opacity={0.78}
      />,
    );
  }
  if (layA.top.busBand && layB.top.busBand && profA.top.busRedPaint) {
    buckets.colored.push(
      <polygon
        key={`${k}-bst`}
        points={quad(layA.top.busBand.y0, layA.top.busBand.y1, layB.top.busBand.y0, layB.top.busBand.y1)}
        fill={palette.busRed}
        opacity={0.78}
      />,
    );
  }

  // 4. Tapered lane, shoulder & edge markings + MUTCD Fig. 3B-14 merge arrows!
  const mk: React.ReactNode[] = [];
  const line = (key: string, aOff: number, bOff: number, color: string, width: number, dash?: string) => (
    <line
      key={key}
      x1={pA.x + vA.nx * aOff}
      y1={pA.y + vA.ny * aOff}
      x2={pB.x + vB.nx * bOff}
      y2={pB.y + vB.ny * bOff}
      stroke={color}
      strokeWidth={width}
      strokeDasharray={dash}
    />
  );

  // Outer 6" white shoulder / travelway edge lines (at shoulderBand.y0 when shoulder exists, or uncurbed pavement edge)
  const hasTopWhiteEdge =
    Boolean(layA.top.shoulderBand || layB.top.shoulderBand) ||
    (!layA.top.curbBand && !layB.top.curbBand);
  const hasBotWhiteEdge =
    Boolean(layA.bottom.shoulderBand || layB.bottom.shoulderBand) ||
    (!layA.bottom.curbBand && !layB.bottom.curbBand);

  const edTopA = layA.top.shoulderBand ? layA.top.shoulderBand.y0 : layA.asphaltTop + 0.45;
  const edTopB = layB.top.shoulderBand ? layB.top.shoulderBand.y0 : layB.asphaltTop + 0.45;
  const edBotA = layA.bottom.shoulderBand ? layA.bottom.shoulderBand.y0 : layA.asphaltBottom - 0.45;
  const edBotB = layB.bottom.shoulderBand ? layB.bottom.shoulderBand.y0 : layB.asphaltBottom - 0.45;

  if (hasTopWhiteEdge) {
    mk.push(line('ed-t', edTopA, edTopB, palette.white, MUTCD_LINE.edge6in));
  }
  if (hasBotWhiteEdge) {
    mk.push(line('ed-b', edBotA, edBotB, palette.white, MUTCD_LINE.edge6in));
  }

  // Shoulder rumble strips across transition when both ends use milled rumble strips
  if (layA.top.shoulderBand && layB.top.shoulderBand && profA.top.rumbleStrips && profB.top.rumbleStrips) {
    const rSteps = Math.floor(dist / 1.8);
    for (let i = 1; i < rSteps; i++) {
      const t = i / rSteps;
      const mx = pA.x + (pB.x - pA.x) * t;
      const my = pA.y + (pB.y - pA.y) * t;
      const ed = edTopA + (edTopB - edTopA) * t;
      mk.push(
        <line
          key={`rmt-${i}`}
          x1={mx + vA.nx * (ed - 0.55)}
          y1={my + vA.ny * (ed - 0.55)}
          x2={mx + vA.nx * (ed - 1.45)}
          y2={my + vA.ny * (ed - 1.45)}
          stroke="rgba(30, 33, 38, 0.42)"
          strokeWidth={0.42}
        />,
      );
    }
  }
  if (
    layA.bottom.shoulderBand &&
    layB.bottom.shoulderBand &&
    profA.bottom.rumbleStrips &&
    profB.bottom.rumbleStrips
  ) {
    const rSteps = Math.floor(dist / 1.8);
    for (let i = 1; i < rSteps; i++) {
      const t = i / rSteps;
      const mx = pA.x + (pB.x - pA.x) * t;
      const my = pA.y + (pB.y - pA.y) * t;
      const ed = edBotA + (edBotB - edBotA) * t;
      mk.push(
        <line
          key={`rmb-${i}`}
          x1={mx + vA.nx * (ed + 0.55)}
          y1={my + vA.ny * (ed + 0.55)}
          x2={mx + vA.nx * (ed + 1.45)}
          y2={my + vA.ny * (ed + 1.45)}
          stroke="rgba(30, 33, 38, 0.42)"
          strokeWidth={0.42}
        />,
      );
    }
  }

  // Bike lane boundary lines across transitions
  if (layA.top.bikeBand && layB.top.bikeBand) {
    mk.push(line('bkl-t', layA.top.bikeBand.y0, layB.top.bikeBand.y0, palette.white, MUTCD_LINE.edge6in));
  }
  if (layA.bottom.bikeBand && layB.bottom.bikeBand) {
    mk.push(line('bkl-b', layA.bottom.bikeBand.y0, layB.bottom.bikeBand.y0, palette.white, MUTCD_LINE.edge6in));
  }

  // Continuing HOV / UDOT Express Lane (DM 10.5 4 ft buffer w/ 10" lines) across transitions
  const lw10 = MUTCD_LINE.express10in;
  if (layA.top.hovBand && layB.top.hovBand) {
    const isDot = profA.top.hovType === 'express_dotted_access' || profB.top.hovType === 'express_dotted_access';
    const bA = layA.top.hovBufferBand;
    const bB = layB.top.hovBufferBand;
    if (bA && bB) {
      const yOutA = bA.y1 + lw10 / 2;
      const yOutB = bB.y1 + lw10 / 2;
      if (isDot) {
        mk.push(line('hov-t-dot', yOutA, yOutB, palette.white, lw10, `${MUTCD_LINE.expressAccessLen} ${MUTCD_LINE.expressAccessGap}`));
      } else {
        mk.push(line('hov-t-in', bA.y0 - lw10 / 2, bB.y0 - lw10 / 2, palette.white, lw10));
        mk.push(line('hov-t-out', yOutA, yOutB, palette.white, lw10));
      }
    } else {
      mk.push(line('hov-t', layA.top.hovBand.y1, layB.top.hovBand.y1, palette.white, MUTCD_LINE.wide8in));
    }
  }
  if (layA.bottom.hovBand && layB.bottom.hovBand) {
    const isDot = profA.bottom.hovType === 'express_dotted_access' || profB.bottom.hovType === 'express_dotted_access';
    const bA = layA.bottom.hovBufferBand;
    const bB = layB.bottom.hovBufferBand;
    if (bA && bB) {
      const yOutA = bA.y1 - lw10 / 2;
      const yOutB = bB.y1 - lw10 / 2;
      if (isDot) {
        mk.push(line('hov-b-dot', yOutA, yOutB, palette.white, lw10, `${MUTCD_LINE.expressAccessLen} ${MUTCD_LINE.expressAccessGap}`));
      } else {
        mk.push(line('hov-b-in', bA.y0 + lw10 / 2, bB.y0 + lw10 / 2, palette.white, lw10));
        mk.push(line('hov-b-out', yOutA, yOutB, palette.white, lw10));
      }
    } else {
      mk.push(line('hov-b', layA.bottom.hovBand.y1, layB.bottom.hovBand.y1, palette.white, MUTCD_LINE.wide8in));
    }
  }

  // Continuing center median busway outer boundary lines across transitions
  if (layA.top.busBand && layB.top.busBand) {
    mk.push(line('bus-sep-t', layA.top.busBand.y1, layB.top.busBand.y1, palette.white, MUTCD_LINE.wide8in));
  }
  if (layA.bottom.busBand && layB.bottom.busBand) {
    mk.push(line('bus-sep-b', layA.bottom.busBand.y1, layB.bottom.busBand.y1, palette.white, MUTCD_LINE.wide8in));
  }

  // Continuing interior broken white travel lane lines across transition!
  const minTopThru = Math.min(layA.top.travelLaneBands.length, layB.top.travelLaneBands.length);
  for (let i = 0; i < minTopThru - 1; i++) {
    mk.push(
      line(
        `ct-t-${i}`,
        layA.top.travelLaneBands[i].y1,
        layB.top.travelLaneBands[i].y1,
        palette.white,
        MUTCD_LINE.normal4in,
        `${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`,
      ),
    );
  }
  const minBotThru = Math.min(layA.bottom.travelLaneBands.length, layB.bottom.travelLaneBands.length);
  for (let i = 0; i < minBotThru - 1; i++) {
    mk.push(
      line(
        `ct-b-${i}`,
        layA.bottom.travelLaneBands[i].y1,
        layB.bottom.travelLaneBands[i].y1,
        palette.white,
        MUTCD_LINE.normal4in,
        `${MUTCD_LINE.laneDashLen} ${MUTCD_LINE.laneDashGap}`,
      ),
    );
  }

  // Centerline / median transition with yellow chevron gore if splitting
  if (layA.medianHalfWidth < 0.5 && layB.medianHalfWidth < 0.5) {
    mk.push(line('cl-1', -0.35, -0.35, palette.yellow, MUTCD_LINE.normal4in));
    mk.push(line('cl-2', 0.35, 0.35, palette.yellow, MUTCD_LINE.normal4in));
  } else {
    mk.push(line('med-t', -layA.medianHalfWidth, -layB.medianHalfWidth, palette.yellow, MUTCD_LINE.edge6in));
    mk.push(line('med-b', layA.medianHalfWidth, layB.medianHalfWidth, palette.yellow, MUTCD_LINE.edge6in));
    // Yellow diagonal gore chevrons inside median transition
    const chCount = Math.max(2, Math.floor(dist / 7));
    for (let i = 1; i < chCount; i++) {
      const t = i / chCount;
      const mx = pA.x + (pB.x - pA.x) * t;
      const my = pA.y + (pB.y - pA.y) * t;
      const hw = layA.medianHalfWidth + (layB.medianHalfWidth - layA.medianHalfWidth) * t;
      if (hw > 1.2) {
        mk.push(
          <line
            key={`mc-${i}`}
            x1={mx + vA.nx * (-hw + 0.4)}
            y1={my + vA.ny * (-hw + 0.4)}
            x2={mx + vA.nx * (hw - 0.4) + vA.ux * 3}
            y2={my + vA.ny * (hw - 0.4) + vA.uy * 3}
            stroke={palette.yellow}
            strokeWidth={0.55}
          />,
        );
      }
    }
  }

  // Weaving auxiliary lane between entrance & exit ramp
  if (conn.spec.kind === 'weaving_aux') {
    mk.push(
      line(
        'aux-dot',
        layA.bottom.travelLaneBands[layA.bottom.travelLaneBands.length - 1]?.y1 ?? 24,
        layB.bottom.travelLaneBands[layB.bottom.travelLaneBands.length - 1]?.y1 ?? 24,
        palette.white,
        MUTCD_LINE.wide8in,
        `${MUTCD_LINE.dottedLen} ${MUTCD_LINE.dottedGap}`,
      ),
    );
  }

  // Lane-drop / Lane-add markings & MUTCD Fig. 3B-14 curved merge arrows
  const ang = pA.angleDeg;
  const { bottomDelta, topDelta } = conn.spec;

  // EB/SB (bottom side, traveling A -> B)
  if (bottomDelta < 0) {
    const dropBand = layA.bottom.travelLaneBands[layA.bottom.travelLaneBands.length - 1];
    if (dropBand) {
      const midLane = (dropBand.y0 + dropBand.y1) / 2;
      if (conn.showMergeArrows) {
        for (const t of [0.24, 0.56]) {
          mk.push(
            <MutcdArrow
              key={`mb-${t}`}
              x={pA.x + (pB.x - pA.x) * t + vA.nx * (midLane * (1 - t * 0.25))}
              y={pA.y + (pB.y - pA.y) * t + vA.ny * (midLane * (1 - t * 0.25))}
              angle={ang}
              kind={conn.dropSide === 'inside' ? 'merge_right' : 'merge_left'}
              scale={0.85}
              color={palette.white}
            />,
          );
        }
      }
      mk.push(
        <line
          key="drop-line-b"
          x1={pA.x + vA.nx * dropBand.y0}
          y1={pA.y + vA.ny * dropBand.y0}
          x2={pA.x + (pB.x - pA.x) * 0.48 + vA.nx * dropBand.y0}
          y2={pA.y + (pB.y - pA.y) * 0.48 + vA.ny * dropBand.y0}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="6 6"
        />,
      );
    }
  } else if (bottomDelta > 0) {
    const addBand = layB.bottom.travelLaneBands[layB.bottom.travelLaneBands.length - 1];
    if (addBand) {
      mk.push(
        line('add-b', addBand.y0, addBand.y0, palette.white, MUTCD_LINE.normal4in, '3 7'),
      );
    }
  }

  // WB/NB (top side, traveling B -> A)
  if (topDelta > 0) {
    const dropBand = layB.top.travelLaneBands[layB.top.travelLaneBands.length - 1];
    if (dropBand) {
      if (conn.showMergeArrows) {
        const midLane = (dropBand.y0 + dropBand.y1) / 2;
        for (const t of [0.76, 0.44]) {
          mk.push(
            <MutcdArrow
              key={`mt-${t}`}
              x={pA.x + (pB.x - pA.x) * t + vA.nx * (midLane * (0.75 + t * 0.25))}
              y={pA.y + (pB.y - pA.y) * t + vA.ny * (midLane * (0.75 + t * 0.25))}
              angle={ang + 180}
              kind={conn.dropSide === 'inside' ? 'merge_right' : 'merge_left'}
              scale={0.85}
              color={palette.white}
            />,
          );
        }
      }
      mk.push(
        <line
          key="drop-line-t"
          x1={pB.x + vB.nx * dropBand.y0}
          y1={pB.y + vB.ny * dropBand.y0}
          x2={pA.x + (pB.x - pA.x) * 0.52 + vB.nx * dropBand.y0}
          y2={pA.y + (pB.y - pA.y) * 0.52 + vB.ny * dropBand.y0}
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="6 6"
        />,
      );
    }
  } else if (topDelta < 0) {
    const addBand = layA.top.travelLaneBands[layA.top.travelLaneBands.length - 1];
    if (addBand) {
      mk.push(line('add-t', addBand.y0, addBand.y0, palette.white, MUTCD_LINE.normal4in, '3 7'));
    }
  }

  buckets.markings.push(<g key={`${k}-mk`}>{mk}</g>);

  // Break marks if tabletop-compressed
  if (conn.showBreakMarks && ctx.showBreakIndicators) {
    const mx = (pA.x + pB.x) / 2;
    const my = (pA.y + pB.y) / 2;
    buckets.annotations.push(
      <g key={`${k}-brk`} transform={`translate(${mx} ${my}) rotate(${ang})`}>
        <BreakIndicator x={0} yTop={Math.min(layA.outerTop, layB.outerTop)} yBottom={Math.max(layA.outerBottom, layB.outerBottom)} />
      </g>,
    );
  }

  // Interactive on-screen auto-transition badge (hidden on export!)
  if (!ctx.forExport && conn.spec.kind !== 'flush') {
    const mx = (pA.x + pB.x) / 2;
    const my = (pA.y + pB.y) / 2 - Math.max(Math.abs(layA.outerTop), Math.abs(layB.outerTop)) - 6;
    const badgeW = 28;
    const label =
      conn.spec.kind === 'weaving_aux'
        ? 'AUX WEAVE'
        : conn.spec.kind === 'lane_drop'
          ? 'AUTO MERGE'
          : conn.spec.kind === 'lane_add'
            ? 'AUTO LANE ADD'
            : 'TRANSITION';
    buckets.annotations.push(
      <g
        key={`${k}-badge`}
        className="transition-badge-group"
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.();
        }}
      >
        <rect
          x={mx - badgeW / 2}
          y={my - 3}
          width={badgeW}
          height={6}
          rx={1.5}
          fill={isSelected ? '#D95F02' : '#FFFFFF'}
          stroke={isSelected ? '#9A3F00' : '#4A5568'}
          strokeWidth={isSelected ? 0.5 : 0.3}
          opacity={0.95}
        />
        <text
          x={mx}
          y={my + 0.2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={isSelected ? '#FFFFFF' : '#1A2230'}
          fontSize={2.2}
          fontWeight={700}
          fontFamily="Inter, Arial, sans-serif"
          letterSpacing="0.04em"
        >
          {label}
        </text>
      </g>,
    );
  }
}

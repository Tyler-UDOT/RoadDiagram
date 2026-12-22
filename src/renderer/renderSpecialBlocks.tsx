import { computeCrossSectionLayout } from '../engine/crossSection';
import { MUTCD_LINE, UDOT_COLORS } from '../standards/udotMutcd';
import type { RoadBlock } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { RoadsideBarrierStrip } from './renderSafetyAndAssets';
import {
  Crosswalk,
  CurbRamp,
  DwsPad,
  LightRailTrack,
  MutcdArrow,
  MutcdLegend,
} from './symbols';
import type { RenderPalette } from './theme';

function wrap(block: RoadBlock, key: string, node: React.ReactNode) {
  return (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );
}

/**
 * 1. UDOT Single-Point Urban Interchange (SPUI) — iconic Utah interchange (I-15 / Bangerter / SR-201).
 * Wide single-signal central deck with opposing sweeping dual left-turn guide curves, 4 ramp flares,
 * concrete bridge parapets, sidewalks, and PROWAG curb ramps + DWS.
 */
export function renderSpuiBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const halfLen = block.length / 2;
  const crossHalf = halfLen * 0.72;
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const ewW = 24;
  const nsW = 26;
  const k = `spui-${block.id}`;

  // Outer concrete sidewalks & ramp islands
  buckets.curbs.push(
    wrap(
      block,
      `${k}-sw`,
      <g fill={palette.sidewalk} stroke={palette.curbLine} strokeWidth={0.2}>
        <rect x={-halfLen} y={-(ewW + 6)} width={block.length} height={(ewW + 6) * 2} />
        <rect x={-(nsW + 6)} y={-crossHalf} width={(nsW + 6) * 2} height={crossHalf * 2} />
      </g>,
    ),
  );

  // Sweeping SPUI asphalt diamond apron
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <rect x={-halfLen} y={-ewW} width={block.length} height={ewW * 2} fill={palette.asphalt} />
        <rect x={-nsW} y={-crossHalf} width={nsW * 2} height={crossHalf * 2} fill={palette.asphalt} />
        {/* Wide flared central diamond throat for sweeping left turns */}
        <polygon
          points={`${-nsW - 22},${-ewW} ${-nsW},${-ewW - 18} ${nsW},${-ewW - 18} ${nsW + 22},${-ewW} ${nsW + 22},${ewW} ${nsW},${ewW + 18} ${-nsW},${ewW + 18} ${-nsW - 22},${ewW}`}
          fill={palette.asphalt}
        />
      </g>,
    ),
  );

  // Curbed directional channelizing islands in the 4 corners + central bridge deck joints
  buckets.curbs.push(
    wrap(
      block,
      `${k}-isl`,
      <g fill={palette.medianRaised} stroke={palette.curbLine} strokeWidth={0.24}>
        {/* 4 SPUI right-turn channelization islands */}
        <polygon points={`${-nsW - 14},${-ewW - 1} ${-nsW - 2},${-ewW - 14} ${-nsW - 2},${-ewW - 1}`} />
        <polygon points={`${nsW + 14},${-ewW - 1} ${nsW + 2},${-ewW - 14} ${nsW + 2},${-ewW - 1}`} />
        <polygon points={`${-nsW - 14},${ewW + 1} ${-nsW - 2},${ewW + 14} ${-nsW - 2},${ewW + 1}`} />
        <polygon points={`${nsW + 14},${ewW + 1} ${nsW + 2},${ewW + 14} ${nsW + 2},${ewW + 1}`} />
        {/* Raised approach medians */}
        <rect x={-halfLen} y={-2.6} width={halfLen - nsW - 14} height={5.2} />
        <rect x={nsW + 14} y={-2.6} width={halfLen - nsW - 14} height={5.2} />
      </g>,
    ),
  );

  // Ramps + DWS at crosswalks
  buckets.ramps.push(
    wrap(
      block,
      `${k}-rmp`,
      <g>
        <CurbRamp x={-nsW - 12} y={-ewW} angle={180} dwsColor={dwsColor} width={4.8} depth={4.2} />
        <CurbRamp x={-nsW - 12} y={ewW} angle={0} dwsColor={dwsColor} width={4.8} depth={4.2} />
        <CurbRamp x={nsW + 12} y={-ewW} angle={180} dwsColor={dwsColor} width={4.8} depth={4.2} />
        <CurbRamp x={nsW + 12} y={ewW} angle={0} dwsColor={dwsColor} width={4.8} depth={4.2} />
      </g>,
    ),
  );

  // Iconic SPUI opposing sweeping dotted left-turn guide paths + crosswalks + stop bars
  buckets.markings.push(
    wrap(
      block,
      `${k}-mk`,
      <g>
        {/* Simultaneous opposing left-turn sweeping dotted arcs */}
        <path
          d={`M ${-nsW - 10} 6 Q 0 6 8 ${-ewW - 12}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.48}
          strokeDasharray="2.5 3"
        />
        <path
          d={`M ${nsW + 10} -6 Q 0 -6 -8 ${ewW + 12}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.48}
          strokeDasharray="2.5 3"
        />
        <path
          d={`M -8 ${-ewW - 12} Q -8 0 ${nsW + 10} 8`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2.5 3"
        />
        <path
          d={`M 8 ${ewW + 12} Q 8 0 ${-nsW - 10} -8`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2.5 3"
        />
        {/* Crosswalks & stop bars on EW approaches */}
        <Crosswalk x={-nsW - 12} y={0} spanLength={ewW * 2 - 2} width={8} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={nsW + 12} y={0} spanLength={ewW * 2 - 2} width={8} angle={90} style="continental" color={palette.white} />
        <line x1={-nsW - 19} y1={3} x2={-nsW - 19} y2={ewW - 1} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={nsW + 19} y1={-ewW + 1} x2={nsW + 19} y2={-3} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        {/* Ramp stop bars (N/S) */}
        <line x1={-nsW + 2} y1={-ewW - 12} x2={-2} y2={-ewW - 12} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={2} y1={ewW + 12} x2={nsW - 2} y2={ewW + 12} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        {/* Central signal island dot + high-contrast label badge */}
        <circle cx={0} cy={0} r={2.2} fill={UDOT_COLORS.dwsYellow} stroke="#1A2230" strokeWidth={0.35} />
        <g transform="translate(0 -5.6)">
          <rect x={-9.5} y={-2.2} width={19} height={4.4} rx={0.9} fill="rgba(26, 34, 48, 0.88)" />
          <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={2.05} fontWeight={800} fontFamily="Inter, Arial, sans-serif" letterSpacing="0.04em">
            UDOT SPUI
          </text>
        </g>
      </g>,
    ),
  );
}

/**
 * 2. UDOT Continuous Flow Intersection (CFI / Displaced Left-Turn — e.g., Bangerter Hwy & Redwood Rd).
 * Upstream crossover shifts left-turn traffic across opposing through lanes onto a displaced left-turn bay!
 */
export function renderCfiBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const halfLen = block.length / 2;
  const crossHalf = halfLen * 0.65;
  const ewW = 28;
  const nsW = 20;
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const xCrossW = -halfLen * 0.56;
  const xCrossE = halfLen * 0.56;
  const k = `cfi-${block.id}`;

  buckets.curbs.push(
    wrap(
      block,
      `${k}-sw`,
      <g fill={palette.sidewalk} stroke={palette.curbLine} strokeWidth={0.18}>
        <rect x={-halfLen} y={-(ewW + 5.5)} width={block.length} height={(ewW + 5.5) * 2} />
        <rect x={-(nsW + 5.5)} y={-crossHalf} width={(nsW + 5.5) * 2} height={crossHalf * 2} />
      </g>,
    ),
  );

  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <rect x={-halfLen} y={-ewW} width={block.length} height={ewW * 2} fill={palette.asphalt} />
        <rect x={-nsW} y={-crossHalf} width={nsW * 2} height={crossHalf * 2} fill={palette.asphalt} />
      </g>,
    ),
  );

  // Raised channelizing divider islands separating displaced left-turn bays from opposing traffic!
  buckets.curbs.push(
    wrap(
      block,
      `${k}-isl`,
      <g fill={palette.medianRaised} stroke={palette.curbLine} strokeWidth={0.22}>
        {/* West displaced left-turn separator (top side of EB approach -> displaced left sits along far top edge!) */}
        <rect x={xCrossW + 6} y={-ewW + 11.5} width={Math.max(10, -nsW - 9 - (xCrossW + 6))} height={3.2} rx={1.2} />
        {/* East displaced left-turn separator (bottom side for WB left turns!) */}
        <rect x={nsW + 9} y={ewW - 14.7} width={Math.max(10, xCrossE - 6 - (nsW + 9))} height={3.2} rx={1.2} />
        {/* Center median */}
        <rect x={-halfLen} y={-1.8} width={halfLen - nsW - 8} height={3.6} />
        <rect x={nsW + 8} y={-1.8} width={halfLen - nsW - 8} height={3.6} />
      </g>,
    ),
  );

  buckets.ramps.push(
    wrap(
      block,
      `${k}-rmp`,
      <g>
        <CurbRamp x={-nsW - 5} y={-ewW} angle={180} dwsColor={dwsColor} width={4.6} depth={4.2} />
        <CurbRamp x={-nsW - 5} y={ewW} angle={0} dwsColor={dwsColor} width={4.6} depth={4.2} />
        <CurbRamp x={nsW + 5} y={-ewW} angle={180} dwsColor={dwsColor} width={4.6} depth={4.2} />
        <CurbRamp x={nsW + 5} y={ewW} angle={0} dwsColor={dwsColor} width={4.6} depth={4.2} />
      </g>,
    ),
  );

  buckets.markings.push(
    wrap(
      block,
      `${k}-mk`,
      <g>
        {/* Displaced Left-Turn Crossover Paths (dotted guide curves) */}
        <path
          d={`M ${xCrossW - 14} 5 C ${xCrossW - 2} 5, ${xCrossW + 2} ${-ewW + 6}, ${xCrossW + 12} ${-ewW + 6}`}
          fill="none"
          stroke={palette.yellow}
          strokeWidth={0.55}
          strokeDasharray="2.5 2.5"
        />
        <path
          d={`M ${xCrossE + 14} -5 C ${xCrossE + 2} -5, ${xCrossE - 2} ${ewW - 6}, ${xCrossE - 12} ${ewW - 6}`}
          fill="none"
          stroke={palette.yellow}
          strokeWidth={0.55}
          strokeDasharray="2.5 2.5"
        />
        {/* Displaced left arrows */}
        <MutcdArrow x={-nsW - 16} y={-ewW + 6} angle={0} kind="left" scale={0.72} color={palette.white} />
        <MutcdArrow x={nsW + 16} y={ewW - 6} angle={180} kind="left" scale={0.72} color={palette.white} />
        {/* Through arrows */}
        <MutcdArrow x={-nsW - 16} y={10} angle={0} kind="thru" scale={0.72} color={palette.white} />
        <MutcdArrow x={nsW + 16} y={-10} angle={180} kind="thru" scale={0.72} color={palette.white} />
        {/* Main intersection crosswalks & stop bars */}
        <Crosswalk x={-nsW - 5} y={0} spanLength={ewW * 2 - 2} width={7} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={nsW + 5} y={0} spanLength={ewW * 2 - 2} width={7} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={0} y={-ewW - 4.5} spanLength={nsW * 2 - 2} width={7} angle={0} style="continental" color={palette.white} />
        <Crosswalk x={0} y={ewW + 4.5} spanLength={nsW * 2 - 2} width={7} angle={0} style="continental" color={palette.white} />
        {/* Crossover stop bars */}
        <line x1={xCrossW - 6} y1={-ewW + 15} x2={xCrossW - 6} y2={-2} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={xCrossE + 6} y1={2} x2={xCrossE + 6} y2={ewW - 15} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <g transform="translate(0 0)">
          <rect x={-9} y={-2.3} width={18} height={4.6} rx={0.9} fill="rgba(26, 34, 48, 0.88)" />
          <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={2.1} fontWeight={800} fontFamily="Inter, Arial, sans-serif" letterSpacing="0.04em">
            UDOT CFI
          </text>
        </g>
      </g>,
    ),
  );
}

/**
 * 3. Bridge Overpass & River Crossing — renders a flowing river with ripples & stone banks
 * (or lower roadway / canyon gorge) underneath a concrete bridge deck with parapets, expansion joints & guardrails!
 */
export function renderBridgeRiverBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const layout = computeCrossSectionLayout(block.profile);
  const crossing = block.bridgeCrossing ?? 'river';
  const riverW = Math.min(block.length * 0.72, Math.max(24, block.riverWidthFt ?? 46));
  const riverAngle = block.riverAngleDeg ?? 14;
  const bridgeStart = -riverW / 2 - 6;
  const bridgeEnd = riverW / 2 + 6;
  const k = `brg-${block.id}`;

  // 1. River / Underpass graphics placed on landscape layer (UNDER the bridge!)
  if (crossing === 'river' || crossing === 'canyon_gorge') {
    const rw = riverW;
    const rh = 110;
    buckets.landscape.push(
      wrap(
        block,
        `${k}-river`,
        <g transform={`rotate(${riverAngle})`}>
          {/* Stone / Rip-rap riverbanks */}
          <path
            d={`M ${-rw / 2 - 7} ${-rh} Q ${-rw / 2 - 12} ${-rh * 0.35} ${-rw / 2 - 5} 0 T ${-rw / 2 - 8} ${rh} L ${rw / 2 + 8} ${rh} Q ${rw / 2 + 12} ${rh * 0.35} ${rw / 2 + 5} 0 T ${rw / 2 + 7} ${-rh} Z`}
            fill={crossing === 'canyon_gorge' ? palette.rock : '#B4A997'}
            stroke="#8B7E6D"
            strokeWidth={0.45}
          />
          {/* Flowing water channel */}
          <path
            d={`M ${-rw / 2} ${-rh} Q ${-rw / 2 - 6} ${-rh * 0.35} ${-rw / 2 + 1} 0 T ${-rw / 2 - 2} ${rh} L ${rw / 2 + 2} ${rh} Q ${rw / 2 + 6} ${rh * 0.35} ${rw / 2 - 1} 0 T ${rw / 2} ${-rh} Z`}
            fill={palette.water}
          />
          {/* Flowing current ripple highlights */}
          {[-rw * 0.28, 0, rw * 0.28].map((rx, idx) => (
            <g key={idx} stroke="rgba(235, 248, 255, 0.55)" strokeWidth={0.45} fill="none" strokeLinecap="round">
              <path d={`M ${rx} -54 Q ${rx + 1.8} -44 ${rx} -34`} />
              <path d={`M ${rx - 1} 30 Q ${rx + 1.4} 40 ${rx - 0.8} 50`} />
            </g>
          ))}
          {/* Subtle river current arrow */}
          <path d="M 0 -46 L 0 -36 M -1.6 -38.5 L 0 -35.5 L 1.6 -38.5" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={0.5} />
        </g>,
      ),
    );
  } else {
    // Grade-separated lower roadway underpass!
    const underW = 28;
    buckets.landscape.push(
      wrap(
        block,
        `${k}-underpass`,
        <g transform={`rotate(${riverAngle})`}>
          <rect x={-underW / 2} y={-95} width={underW} height={190} fill={palette.asphaltSolid} opacity={0.92} />
          <line x1={-0.35} y1={-95} x2={-0.35} y2={95} stroke={palette.yellow} strokeWidth={0.35} />
          <line x1={0.35} y1={-95} x2={0.35} y2={95} stroke={palette.yellow} strokeWidth={0.35} />
          <line x1={-underW / 2 + 1} y1={-95} x2={-underW / 2 + 1} y2={95} stroke={palette.white} strokeWidth={0.45} />
          <line x1={underW / 2 - 1} y1={-95} x2={underW / 2 - 1} y2={95} stroke={palette.white} strokeWidth={0.45} />
        </g>,
      ),
    );
  }

  // 2. Bridge Drop Shadow over river/underpass + Approach & Deck Asphalt
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-deck`,
      <g>
        {/* Drop shadow cast by bridge span onto water */}
        <rect
          x={bridgeStart}
          y={layout.outerTop + 2.5}
          width={bridgeEnd - bridgeStart}
          height={layout.totalWidth + 2}
          fill="rgba(15, 23, 42, 0.3)"
        />
        {/* Full roadway asphalt */}
        <rect x={x0} y={layout.asphaltTop} width={block.length} height={layout.asphaltWidth} fill={palette.asphalt} />
        {/* Slightly lighter concrete bridge deck surface */}
        <rect
          x={bridgeStart}
          y={layout.asphaltTop}
          width={bridgeEnd - bridgeStart}
          height={layout.asphaltWidth}
          fill={palette.isTextured ? 'rgba(218, 222, 226, 0.25)' : '#B2B6BC'}
        />
        {/* Bridge deck expansion joints at abutments */}
        <line x1={bridgeStart} y1={layout.outerTop} x2={bridgeStart} y2={layout.outerBottom} stroke="#475569" strokeWidth={0.65} />
        <line x1={bridgeEnd} y1={layout.outerTop} x2={bridgeEnd} y2={layout.outerBottom} stroke="#475569" strokeWidth={0.65} />
      </g>,
    ),
  );

  // 3. Concrete Bridge Parapet Walls, Wing Walls & Approach W-Beam Guardrails!
  buckets.curbs.push(
    wrap(
      block,
      `${k}-parapets`,
      <g>
        {/* Concrete bridge parapets */}
        <rect x={bridgeStart - 2} y={layout.asphaltTop - 2.6} width={bridgeEnd - bridgeStart + 4} height={2.6} fill={UDOT_COLORS.barrierConcrete} stroke="#475569" strokeWidth={0.28} />
        <rect x={bridgeStart - 2} y={layout.asphaltBottom} width={bridgeEnd - bridgeStart + 4} height={2.6} fill={UDOT_COLORS.barrierConcrete} stroke="#475569" strokeWidth={0.28} />
        {/* Approach W-beam guardrail transitions (UDOT GR/BA standard) */}
        {block.bridgeGuardrailApproach !== false && (
          <>
            <RoadsideBarrierStrip x0={x0 + 1} x1={bridgeStart - 2} y={layout.asphaltTop - 1.3} type="guardrail" sign={-1} />
            <RoadsideBarrierStrip x0={bridgeEnd + 2} x1={x1 - 1} y={layout.asphaltTop - 1.3} type="guardrail" sign={-1} />
            <RoadsideBarrierStrip x0={x0 + 1} x1={bridgeStart - 2} y={layout.asphaltBottom + 1.3} type="guardrail" sign={1} />
            <RoadsideBarrierStrip x0={bridgeEnd + 2} x1={x1 - 1} y={layout.asphaltBottom + 1.3} type="guardrail" sign={1} />
          </>
        )}
      </g>,
    ),
  );

  // 4. Roadway lane lines & centerline across bridge
  const mk: React.ReactNode[] = [
    <line key="cl1" x1={x0} y1={-0.35} x2={x1} y2={-0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <line key="cl2" x1={x0} y1={0.35} x2={x1} y2={0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <line key="ed1" x1={x0} y1={layout.asphaltTop + 0.5} x2={x1} y2={layout.asphaltTop + 0.5} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
    <line key="ed2" x1={x0} y1={layout.asphaltBottom - 0.5} x2={x1} y2={layout.asphaltBottom - 0.5} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
  ];
  for (const side of [layout.top, layout.bottom]) {
    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      const y = side.travelLaneBands[i].y1;
      mk.push(
        <line key={`bl-${side.sign}-${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 30" />,
      );
    }
  }
  buckets.markings.push(wrap(block, `${k}-mk`, <g>{mk}</g>));
}

/**
 * 4. Utah Canyon Runaway Truck Ramp (Emergency Escape Ramp — I-80 Parleys / US-40 / I-70).
 * Highway mainline + red/white checkered approach + loose-gravel arrester bed + deceleration markers + end berm!
 */
export function renderRunawayTruckRampBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const layout = computeCrossSectionLayout(block.profile);
  const sign = block.escapeRampSide === 'top' ? -1 : 1;
  const yEdge = sign === 1 ? layout.asphaltBottom : layout.asphaltTop;
  const yAbs = Math.abs(yEdge);
  const k = `rtr-${block.id}`;

  // Mainline highway asphalt
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <rect x={x0} y={layout.asphaltTop} width={block.length} height={layout.asphaltWidth} fill={palette.asphalt} />
        {/* Diverging paved escape ramp throat */}
        <g transform={`scale(1 ${sign})`}>
          <polygon
            points={`${x0 + 6},${yAbs - 0.5} ${x0 + 36},${yAbs + 10} ${x0 + 36},${yAbs + 24} ${x0 + 6},${yAbs + 12}`}
            fill={palette.asphalt}
          />
          {/* Deep loose-aggregate gravel arrester bed */}
          <polygon
            points={`${x0 + 35},${yAbs + 10} ${x1 - 4},${yAbs + 20} ${x1 - 4},${yAbs + 36} ${x0 + 35},${yAbs + 24}`}
            fill={palette.gravel}
            stroke="#786E60"
            strokeWidth={0.45}
          />
          {/* End containment earth berm + crash cushion barrels */}
          <rect x={x1 - 6} y={yAbs + 19} width={5.5} height={18} rx={1.8} fill="#8F7C66" stroke="#5A4C3C" strokeWidth={0.35} />
          {[yAbs + 22, yAbs + 26, yAbs + 30, yAbs + 34].map((by, idx) => (
            <circle key={idx} cx={x1 - 6.8} cy={by} r={1.2} fill="#F5C400" stroke="#1A2230" strokeWidth={0.22} />
          ))}
        </g>
      </g>,
    ),
  );

  // Red & White checkered runaway truck ramp approach band (aligned along ramp angle flush from shoulder)
  const checkers: React.ReactNode[] = [];
  for (let i = 0; i < 6; i++) {
    const cx = i * 3.0;
    checkers.push(
      <rect key={`c1-${i}`} x={cx} y={0} width={3.0} height={2.8} fill={i % 2 === 0 ? '#DC2626' : '#FFFFFF'} />,
      <rect key={`c2-${i}`} x={cx} y={2.8} width={3.0} height={2.8} fill={i % 2 === 0 ? '#FFFFFF' : '#DC2626'} />,
    );
  }

  buckets.markings.push(
    wrap(
      block,
      `${k}-mk`,
      <g>
        {/* Mainline lines */}
        <line x1={x0} y1={-0.35} x2={x1} y2={-0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={x0} y1={0.35} x2={x1} y2={0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={x0} y1={layout.asphaltTop + 0.5} x2={x1} y2={layout.asphaltTop + 0.5} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />
        <line x1={x0} y1={layout.asphaltBottom - 0.5} x2={x1} y2={layout.asphaltBottom - 0.5} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />
        {layout.bottom.travelLaneBands.length > 1 && (
          <line x1={x0} y1={layout.bottom.travelLaneBands[0].y1} x2={x1} y2={layout.bottom.travelLaneBands[0].y1} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 30" />
        )}

        <g transform={`scale(1 ${sign})`}>
          <g transform={`translate(${x0 + 16} ${yAbs + 4.5}) rotate(18)`}>
            {checkers}
          </g>
          {/* Red-and-white border along arrester bed */}
          <line x1={x0 + 35} y1={yAbs + 10} x2={x1 - 5} y2={yAbs + 20} stroke="#DC2626" strokeWidth={0.7} strokeDasharray="4 4" />
          <line x1={x0 + 35} y1={yAbs + 24} x2={x1 - 5} y2={yAbs + 36} stroke="#DC2626" strokeWidth={0.7} strokeDasharray="4 4" />
          {/* Distance markers along arrester bed */}
          {[
            { frac: 0.25, lbl: "100'" },
            { frac: 0.55, lbl: "250'" },
            { frac: 0.85, lbl: "400'" },
          ].map((m, idx) => {
            const mx = x0 + 36 + m.frac * (x1 - x0 - 44);
            const my = yAbs + 17 + m.frac * 11;
            return (
              <g key={idx} transform={`translate(${mx} ${my}) scale(1 ${sign})`}>
                <text x={0} y={0} fill="#1A2230" fontSize={2.0} fontWeight={800} fontFamily="JetBrains Mono, monospace">
                  {m.lbl}
                </text>
              </g>
            );
          })}
          {/* Non-overlapping pill callout cleanly below the gravel bed */}
          <g transform={`translate(${x0 + 62} ${yAbs + 38.5}) scale(1 ${sign})`}>
            <rect x={-23} y={-2.3} width={46} height={4.6} rx={1.0} fill="rgba(153, 27, 27, 0.92)" />
            <text
              x={0}
              y={0.15}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#FFFFFF"
              fontSize={2.05}
              fontWeight={800}
              fontFamily="Inter, Arial, sans-serif"
            >
              RUNAWAY TRUCK RAMP ({block.escapeGradePercent ?? 6}% GRADE)
            </text>
          </g>
        </g>
      </g>,
    ),
  );
}

/**
 * 5. Winding Utah Canyon Driving Roadway — parametric S-curve spline canyon road
 * with Utah sandstone/granite rock-cut cliff face, valley river/drop-off, rumble strips, and roadside barrier!
 */
export function renderCanyonRoadBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const layout = computeCrossSectionLayout(block.profile);
  const amp = block.canyonAmplitudeFt ?? 14;
  const waves = block.canyonWaves ?? 1;
  const rockSide = block.canyonRockSide ?? 'top';
  const riverSide = block.canyonRiverSide ?? 'bottom';
  const barrier = block.canyonBarrierType ?? 'guardrail';
  const k = `cyn-${block.id}`;

  // Smooth C1 sinusoidal canyon centerline y(t) where y(0)=0, y(1)=0 so ends connect seamlessly to straight ports!
  const samples = 40;
  const centerPts: { x: number; y: number; nx: number; ny: number; t: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = x0 + t * block.length;
    // Windowed sine: sin(2*pi*waves*t) * sin(pi*t) starts & ends smoothly at y=0 with tangent=0!
    const env = Math.sin(Math.PI * t);
    const y = amp * Math.sin(2 * Math.PI * waves * t) * Math.pow(env, 0.75);
    // Finite difference derivative for unit normal
    const dt = 0.002;
    const t2 = Math.min(1, t + dt);
    const t1 = Math.max(0, t - dt);
    const y2 = amp * Math.sin(2 * Math.PI * waves * t2) * Math.pow(Math.sin(Math.PI * t2), 0.75);
    const y1 = amp * Math.sin(2 * Math.PI * waves * t1) * Math.pow(Math.sin(Math.PI * t1), 0.75);
    const dx = (t2 - t1) * block.length;
    const dy = y2 - y1;
    const mag = Math.hypot(dx, dy) || 1;
    centerPts.push({ x, y, nx: -dy / mag, ny: dx / mag, t });
  }

  const offsetPath = (off: number) =>
    centerPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x + p.nx * off).toFixed(2)} ${(p.y + p.ny * off).toFixed(2)}`)
      .join(' ');

  const stripPolygon = (offA: number, offB: number) => {
    const fwd = centerPts.map((p) => `${(p.x + p.nx * offA).toFixed(2)},${(p.y + p.ny * offA).toFixed(2)}`);
    const rev = [...centerPts]
      .reverse()
      .map((p) => `${(p.x + p.nx * offB).toFixed(2)},${(p.y + p.ny * offB).toFixed(2)}`);
    return `${fwd.join(' ')} ${rev.join(' ')}`;
  };

  // 1. Canyon Rock Cliff Wall & Optional Canyon River on Landscape layer
  const landNodes: React.ReactNode[] = [];
  if (rockSide === 'top' || rockSide === 'both') {
    landNodes.push(
      <polygon key="rk-t" points={stripPolygon(layout.asphaltTop - 24, layout.asphaltTop - 2)} fill={palette.rock} stroke="#6E5A4B" strokeWidth={0.4} />,
      <path key="rk-t-c1" d={offsetPath(layout.asphaltTop - 8)} fill="none" stroke="rgba(68, 52, 40, 0.35)" strokeWidth={0.6} strokeDasharray="6 4" />,
      <path key="rk-t-c2" d={offsetPath(layout.asphaltTop - 16)} fill="none" stroke="rgba(68, 52, 40, 0.4)" strokeWidth={0.75} strokeDasharray="9 5" />,
    );
  }
  if (rockSide === 'bottom' || rockSide === 'both') {
    landNodes.push(
      <polygon key="rk-b" points={stripPolygon(layout.asphaltBottom + 2, layout.asphaltBottom + 24)} fill={palette.rock} stroke="#6E5A4B" strokeWidth={0.4} />,
    );
  }
  if (riverSide === 'bottom' || riverSide === 'top') {
    const s = riverSide === 'bottom' ? 1 : -1;
    const edge = s === 1 ? layout.asphaltBottom : layout.asphaltTop;
    // Smoothly curve valley river outward toward the bridge crossing on the east end so it never chops off bluntly!
    const riverBend = (t: number) => (t > 0.72 ? s * 22 * Math.pow((t - 0.72) / 0.28, 2) : 0);
    const riverPoly = (d0: number, d1: number) => {
      const fwd = centerPts.map((p) => {
        const b = riverBend(p.t);
        return `${(p.x + p.nx * (edge + s * d0)).toFixed(2)},${(p.y + p.ny * (edge + s * d0) + b).toFixed(2)}`;
      });
      const rev = [...centerPts].reverse().map((p) => {
        const b = riverBend(p.t);
        return `${(p.x + p.nx * (edge + s * d1)).toFixed(2)},${(p.y + p.ny * (edge + s * d1) + b).toFixed(2)}`;
      });
      return `${fwd.join(' ')} ${rev.join(' ')}`;
    };
    const riverMidPath = centerPts
      .map((p, i) => {
        const b = riverBend(p.t);
        return `${i === 0 ? 'M' : 'L'} ${(p.x + p.nx * (edge + s * 14)).toFixed(2)} ${(p.y + p.ny * (edge + s * 14) + b).toFixed(2)}`;
      })
      .join(' ');
    landNodes.push(
      <polygon key="cr-bank" points={riverPoly(4, 23)} fill="#AFA390" />,
      <polygon key="cr-water" points={riverPoly(6.5, 20.5)} fill={palette.water} />,
      <path key="cr-rip" d={riverMidPath} fill="none" stroke="rgba(235, 248, 255, 0.55)" strokeWidth={0.45} strokeDasharray="5 7" />,
    );
  }
  buckets.landscape.push(wrap(block, `${k}-land`, <g>{landNodes}</g>));

  // 2. Winding Asphalt Ribbon
  buckets.asphalt.push(
    wrap(block, `${k}-asph`, <polygon points={stripPolygon(layout.asphaltTop, layout.asphaltBottom)} fill={palette.asphalt} />),
  );

  // 3. Continuous Roadside Barrier along valley/dropoff edge
  if (barrier !== 'none') {
    const bSide = riverSide !== 'none' ? (riverSide === 'bottom' ? 1 : -1) : rockSide === 'top' ? 1 : -1;
    const bOff = bSide === 1 ? layout.asphaltBottom + 1.2 : layout.asphaltTop - 1.2;
    const bColor = barrier === 'concrete' ? UDOT_COLORS.barrierConcrete : barrier === 'cable' ? '#94A3B8' : '#C6CDD4';
    buckets.curbs.push(
      wrap(
        block,
        `${k}-bar`,
        <g>
          <path d={offsetPath(bOff)} fill="none" stroke="#475569" strokeWidth={barrier === 'concrete' ? 2.2 : 1.3} />
          <path d={offsetPath(bOff)} fill="none" stroke={bColor} strokeWidth={barrier === 'concrete' ? 1.5 : 0.85} strokeDasharray={barrier === 'delineators' ? '1.5 6' : undefined} />
        </g>,
      ),
    );
  }

  // 4. Centerline double yellow (no-passing canyon curve) + white edges + lane lines
  const mk: React.ReactNode[] = [
    <path key="cy1" d={offsetPath(-0.36)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <path key="cy2" d={offsetPath(0.36)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <path key="et" d={offsetPath(layout.top.shoulderBand ? layout.top.shoulderBand.y0 : layout.asphaltTop + 0.5)} fill="none" stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
    <path key="eb" d={offsetPath(layout.bottom.shoulderBand ? layout.bottom.shoulderBand.y0 : layout.asphaltBottom - 0.5)} fill="none" stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
  ];
  for (const side of [layout.top, layout.bottom]) {
    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      mk.push(
        <path
          key={`cll-${side.sign}-${i}`}
          d={offsetPath(side.travelLaneBands[i].y1)}
          fill="none"
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.normal4in}
          strokeDasharray="10 26"
        />,
      );
    }
  }
  buckets.markings.push(wrap(block, `${k}-mk`, <g>{mk}</g>));
}

/**
 * 6. UTA Median Transit Station (BRT Bus Crossover Station OR Center TRAX Station)!
 * CRITICAL TRANSIT ENGINEERING DETAIL:
 * Because US buses ONLY have passenger doors on the RIGHT side, a center island BRT station
 * requires the EB and WB bus lanes to CROSS OVER (contraflow/braid) just before and after
 * the center island so buses pull up with their RIGHT-SIDE DOORS directly against the median platform!
 */
export function renderMedianBusStationBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const platLen = Math.min(block.length * 0.44, Math.max(28, block.stationPlatformLengthFt ?? 46));
  const hp = platLen / 2;
  const mode = block.stationCrossoverMode ?? 'bus_crossover';
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const platHalfW = 5.0; // 10 ft wide center island platform
  const transitLaneW = 12; // 12 ft red bus / rail guideway on each side of island
  const gpLanesTop = Math.max(1, block.profile.top.lanes);
  const gpLanesBot = Math.max(1, block.profile.bottom.lanes);
  const lw = block.profile.laneWidth || 12;
  const topAsph = -(platHalfW + transitLaneW + gpLanesTop * lw);
  const botAsph = platHalfW + transitLaneW + gpLanesBot * lw;
  const swW = 6;
  const k = `mbs-${block.id}`;

  // Sidewalks
  buckets.curbs.push(
    wrap(
      block,
      `${k}-sw`,
      <g fill={palette.sidewalk} stroke={palette.curbLine} strokeWidth={0.18}>
        <rect x={x0} y={topAsph - swW} width={block.length} height={swW} />
        <rect x={x0} y={botAsph} width={block.length} height={swW} />
      </g>,
    ),
  );

  // Full asphalt deck
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <rect x={x0} y={topAsph} width={block.length} height={botAsph - topAsph} fill={palette.asphalt} />,
    ),
  );

  // Transit guideways (Red Bus Crossover vs TRAX center rail)
  const yBusTopMid = -(platHalfW + transitLaneW / 2); // -11
  const yBusBotMid = platHalfW + transitLaneW / 2; // +11
  const xCrossW = -hp - 12;
  const xCrossE = hp + 12;

  if (mode === 'bus_crossover') {
    // Red-painted BRT busway with contraflow crossover X-braid before & after the center island!
    buckets.colored.push(
      wrap(
        block,
        `${k}-brt-red`,
        <g opacity={palette.isTextured ? 0.78 : 0.88}>
          {/* Red bus lanes alongside platform */}
          <rect x={x0} y={-(platHalfW + transitLaneW)} width={block.length} height={transitLaneW} fill={palette.busRed} />
          <rect x={x0} y={platHalfW} width={block.length} height={transitLaneW} fill={palette.busRed} />
          {/* Red crossover aprons at both ends of platform */}
          <rect x={x0} y={-platHalfW} width={Math.max(0, -hp - x0)} height={platHalfW * 2} fill={palette.busRed} />
          <rect x={hp} y={-platHalfW} width={Math.max(0, x1 - hp)} height={platHalfW * 2} fill={palette.busRed} />
        </g>,
      ),
    );

    // Crossover directional guide paths at West & East X-braids + unobstructed contraflow boarding arrows & BUS ONLY!
    buckets.markings.push(
      wrap(
        block,
        `${k}-brt-cross`,
        <g>
          {/* West X-Braid: EB enters bottom (+11) -> crosses to top (-11); WB leaves bottom (+11) -> crosses to top (-11) */}
          <path
            d={`M ${x0 + 2} ${yBusBotMid} C ${xCrossW - 5} ${yBusBotMid}, ${xCrossW + 5} ${yBusTopMid}, ${-hp - 1} ${yBusTopMid}`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={0.6}
            strokeDasharray="2.5 2.5"
          />
          <path
            d={`M ${-hp - 1} ${yBusBotMid} C ${xCrossW + 5} ${yBusBotMid}, ${xCrossW - 5} ${yBusTopMid}, ${x0 + 2} ${yBusTopMid}`}
            fill="none"
            stroke="#FDE047"
            strokeWidth={0.6}
            strokeDasharray="2.5 2.5"
          />
          {/* East X-Braid: EB leaves top (-11) -> crosses back to bottom (+11); WB enters top (-11) -> crosses to bottom (+11) */}
          <path
            d={`M ${hp + 1} ${yBusTopMid} C ${xCrossE - 5} ${yBusTopMid}, ${xCrossE + 5} ${yBusBotMid}, ${x1 - 2} ${yBusBotMid}`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={0.6}
            strokeDasharray="2.5 2.5"
          />
          <path
            d={`M ${x1 - 2} ${yBusTopMid} C ${xCrossE + 5} ${yBusTopMid}, ${xCrossE - 5} ${yBusBotMid}, ${hp + 1} ${yBusBotMid}`}
            fill="none"
            stroke="#FDE047"
            strokeWidth={0.6}
            strokeDasharray="2.5 2.5"
          />
          {/* Unobstructed contraflow arrows & upright BUS ONLY legends alongside platform */}
          <MutcdArrow x={hp * 0.48} y={yBusTopMid} angle={0} kind="thru" scale={0.72} color="#FFFFFF" />
          <MutcdArrow x={-hp * 0.48} y={yBusBotMid} angle={180} kind="thru" scale={0.72} color="#FFFFFF" />
          <MutcdLegend x={-hp * 0.35} y={yBusTopMid} angle={0} text="BUS ONLY" fontSize={2.2} color="#FFFFFF" />
          <MutcdLegend x={hp * 0.35} y={yBusBotMid} angle={0} text="BUS ONLY" fontSize={2.2} color="#FFFFFF" />
        </g>,
      ),
    );
  } else {
    // Center TRAX Light Rail Station (double track framing center island platform!)
    buckets.rail.push(
      wrap(
        block,
        `${k}-trax-dual`,
        <g>
          <LightRailTrack x0={x0} x1={x1} yCenter={yBusTopMid} dynamicEnvelope={block.profile.lightRailDynamicEnvelope} embedInAsphalt />
          <LightRailTrack x0={x0} x1={x1} yCenter={yBusBotMid} dynamicEnvelope={block.profile.lightRailDynamicEnvelope} embedInAsphalt />
        </g>,
      ),
    );
  }

  // Center Median Raised Island Station Platform + Yellow Tactile Boarding Edges + Canopy!
  buckets.curbs.push(
    wrap(
      block,
      `${k}-plat`,
      <g>
        <rect
          x={-hp}
          y={-platHalfW}
          width={platLen}
          height={platHalfW * 2}
          rx={1.8}
          fill={palette.sidewalk}
          stroke={palette.curbLine}
          strokeWidth={0.3}
        />
        {/* Full-length PROWAG yellow tactile platform warning strips along both boarding edges */}
        <rect x={-hp + 2} y={-platHalfW + 0.35} width={platLen - 4} height={1.45} fill={UDOT_COLORS.dwsYellow} />
        <rect x={-hp + 2} y={platHalfW - 1.8} width={platLen - 4} height={1.45} fill={UDOT_COLORS.dwsYellow} />
        {/* Station shelter canopy with crisp 2-line centered label that fits inside the canopy */}
        {block.stationHasCanopy !== false && (
          <g>
            <rect
              x={-hp * 0.72}
              y={-2.8}
              width={platLen * 0.72}
              height={5.6}
              rx={0.8}
              fill="#1E3A5F"
              stroke="#FFFFFF"
              strokeWidth={0.28}
              opacity={0.94}
            />
            {mode === 'bus_crossover' ? (
              <>
                <text x={0} y={-0.9} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={1.65} fontWeight={800} fontFamily="Inter, Arial, sans-serif">
                  BRT MEDIAN STATION
                </text>
                <text x={0} y={1.15} textAnchor="middle" dominantBaseline="central" fill="#FDE047" fontSize={1.35} fontWeight={700} fontFamily="Inter, Arial, sans-serif">
                  RIGHT-SIDE DOOR CROSSOVER
                </text>
              </>
            ) : (
              <text x={0} y={0.15} textAnchor="middle" dominantBaseline="central" fill="#FFFFFF" fontSize={1.7} fontWeight={800} fontFamily="Inter, Arial, sans-serif">
                TRAX MEDIAN STATION
              </text>
            )}
          </g>
        )}
      </g>,
    ),
  );

  // Pedestrian access crosswalks & DWS pads connecting sidewalks to both ends of the median station!
  buckets.ramps.push(
    wrap(
      block,
      `${k}-ped`,
      <g>
        <DwsPad x={-hp + 1.2} y={0} width={platHalfW * 1.4} depth={1.8} angle={90} color={dwsColor} />
        <DwsPad x={hp - 1.2} y={0} width={platHalfW * 1.4} depth={1.8} angle={90} color={dwsColor} />
        <CurbRamp x={-hp - 3.5} y={topAsph} angle={180} dwsColor={dwsColor} width={5} depth={4.2} />
        <CurbRamp x={-hp - 3.5} y={botAsph} angle={0} dwsColor={dwsColor} width={5} depth={4.2} />
      </g>,
    ),
  );

  // Outer GP lane markings + pedestrian crosswalk at west platform end
  const mk: React.ReactNode[] = [
    <line key="sep-t" x1={x0} y1={-(platHalfW + transitLaneW)} x2={x1} y2={-(platHalfW + transitLaneW)} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />,
    <line key="sep-b" x1={x0} y1={platHalfW + transitLaneW} x2={x1} y2={platHalfW + transitLaneW} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />,
    <Crosswalk key="xw-st" x={-hp - 3.5} y={0} spanLength={botAsph - topAsph - 2} width={6.5} angle={90} style="continental" color={palette.white} />,
  ];
  for (let i = 1; i < gpLanesTop; i++) {
    const y = -(platHalfW + transitLaneW + i * lw);
    mk.push(<line key={`gt-${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 26" />);
  }
  for (let i = 1; i < gpLanesBot; i++) {
    const y = platHalfW + transitLaneW + i * lw;
    mk.push(<line key={`gb-${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 26" />);
  }
  buckets.markings.push(wrap(block, `${k}-mk`, <g>{mk}</g>));
}

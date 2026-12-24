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

  // Curbed directional channelizing islands ("pork-chop" islands) in all 4 corners + raised medians
  const spuiCorners = [
    { id: 'nw', sx: -1, sy: -1 },
    { id: 'ne', sx: 1, sy: -1 },
    { id: 'sw', sx: -1, sy: 1 },
    { id: 'se', sx: 1, sy: 1 },
  ] as const;

  buckets.curbs.push(
    wrap(
      block,
      `${k}-isl`,
      <g>
        {/* 4 SPUI right-turn channelization ("pork-chop") islands with landscaped/concrete centers */}
        {spuiCorners.map((c) => {
          const x0 = c.sx * (nsW + 3);
          const y0 = c.sy * (ewW + 2);
          const x1 = c.sx * (nsW + 17);
          const y1 = y0;
          const x2 = x0;
          const y2 = c.sy * (ewW + 16);
          const cx = c.sx * (nsW + 8);
          const cy = c.sy * (ewW + 7.5);
          const d = `M ${x0} ${y0} L ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2} Z`;
          return (
            <g key={`sp-isl-${c.id}`}>
              <path d={d} fill={palette.parkStrip} stroke={palette.curb} strokeWidth={1.6} strokeLinejoin="round" />
              <path d={d} fill="none" stroke={palette.curbLine} strokeWidth={0.28} strokeLinejoin="round" />
            </g>
          );
        })}
        {/* Raised approach medians */}
        <g fill={palette.medianRaised} stroke={palette.curbLine} strokeWidth={0.24}>
          <rect x={-halfLen} y={-2.6} width={halfLen - nsW - 14} height={5.2} />
          <rect x={nsW + 14} y={-2.6} width={halfLen - nsW - 14} height={5.2} />
        </g>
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

  // Iconic SPUI opposing sweeping dotted left-turn guide paths + approach lanes + crosswalks + stop bars
  buckets.markings.push(
    wrap(
      block,
      `${k}-mk`,
      <g>
        {/* EW & NS approach lane lines & 8" solid white turn-bay channelizing lines (MUTCD Sec. 3B.04) */}
        <line x1={-halfLen} y1={12} x2={-nsW - 20} y2={12} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={-halfLen} y1={-12} x2={-nsW - 20} y2={-12} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={nsW + 20} y1={12} x2={halfLen} y2={12} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={nsW + 20} y1={-12} x2={halfLen} y2={-12} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={-nsW - 36} y1={9.5} x2={-nsW - 19.5} y2={9.5} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />
        <line x1={nsW + 19.5} y1={-9.5} x2={nsW + 36} y2={-9.5} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />
        {/* NS off-ramp dual-turn channelizing lines */}
        <line x1={-13} y1={-crossHalf} x2={-13} y2={-ewW - 12.5} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />
        <line x1={13} y1={ewW + 12.5} x2={13} y2={crossHalf} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />
        <line x1={0} y1={-crossHalf} x2={0} y2={-ewW - 13} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={0} y1={ewW + 13} x2={0} y2={crossHalf} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />

        {/* Approach arrows (MUTCD Fig. 3B-24) */}
        {halfLen > nsW + 26 && (
          <>
            <MutcdArrow x={-nsW - 27} y={6} angle={0} kind="left" scale={0.66} color={palette.white} />
            <MutcdArrow x={-nsW - 27} y={16.5} angle={0} kind="thru" scale={0.66} color={palette.white} />
            <MutcdArrow x={nsW + 27} y={-6} angle={180} kind="left" scale={0.66} color={palette.white} />
            <MutcdArrow x={nsW + 27} y={-16.5} angle={180} kind="thru" scale={0.66} color={palette.white} />
          </>
        )}
        {crossHalf > ewW + 18 && (
          <>
            <MutcdArrow x={-7} y={-ewW - 18} angle={90} kind="left" scale={0.62} color={palette.white} />
            <MutcdArrow x={-19} y={-ewW - 18} angle={90} kind="right" scale={0.62} color={palette.white} />
            <MutcdArrow x={7} y={ewW + 18} angle={270} kind="left" scale={0.62} color={palette.white} />
            <MutcdArrow x={19} y={ewW + 18} angle={270} kind="right" scale={0.62} color={palette.white} />
          </>
        )}

        {/* Simultaneous opposing left-turn sweeping dotted arcs (MUTCD Sec. 3B.08 2' dash / 4' gap) */}
        <path
          d={`M ${-nsW - 10} 6 Q 0 6 8 ${-ewW - 12}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.48}
          strokeDasharray="2 4"
        />
        <path
          d={`M ${nsW + 10} -6 Q 0 -6 -8 ${ewW + 12}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.48}
          strokeDasharray="2 4"
        />
        <path
          d={`M -8 ${-ewW - 12} Q -8 0 ${nsW + 10} 8`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2 4"
        />
        <path
          d={`M 8 ${ewW + 12} Q 8 0 ${-nsW - 10} -8`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2 4"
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
 * 2. UDOT Continuous Flow Intersection (CFI / Displaced Left-Turn — e.g., Bangerter Hwy & 3500 S).
 * Upstream crossover shifts left-turn traffic across opposing through lanes onto a displaced left-turn bay!
 * Supports optional cross-street skewAngleDeg (70..110) and channelized right-turn slip lanes.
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
  const skewOffset = (block.skewAngleDeg ?? 90) - 90;
  const hasSlip = Boolean(block.cfiRightTurnSlip);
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
        <g transform={`rotate(${skewOffset})`}>
          <rect x={-(nsW + 5.5)} y={-crossHalf} width={(nsW + 5.5) * 2} height={crossHalf * 2} />
        </g>
      </g>,
    ),
  );

  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <rect x={-halfLen} y={-ewW} width={block.length} height={ewW * 2} fill={palette.asphalt} />
        <g transform={`rotate(${skewOffset})`}>
          <rect x={-nsW} y={-crossHalf} width={nsW * 2} height={crossHalf * 2} fill={palette.asphalt} />
        </g>
        {hasSlip && (
          <>
            {/* Channelized right-turn slip lanes on NE & SW corners */}
            <path
              d={`M ${-nsW - 22} ${ewW} Q ${-nsW - 10} ${ewW + 10} ${-nsW} ${ewW + 22}`}
              fill="none"
              stroke={palette.asphalt}
              strokeWidth={11.5}
              strokeLinecap="round"
            />
            <path
              d={`M ${nsW + 22} ${-ewW} Q ${nsW + 10} ${-ewW - 10} ${nsW} ${-ewW - 22}`}
              fill="none"
              stroke={palette.asphalt}
              strokeWidth={11.5}
              strokeLinecap="round"
            />
          </>
        )}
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
        {/* Optional CFI channelized right-turn pork-chop islands */}
        {hasSlip && (
          <>
            <polygon points={`${-nsW - 2},${ewW + 2} ${-nsW - 15},${ewW + 2} ${-nsW - 2},${ewW + 15}`} />
            <polygon points={`${nsW + 2},${-ewW - 2} ${nsW + 15},${-ewW - 2} ${nsW + 2},${-ewW - 15}`} />
          </>
        )}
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
        {/* Approach multi-lane dashed lines & N/S cross-street lines */}
        <line x1={-halfLen} y1={15} x2={-nsW - 11} y2={15} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={nsW + 11} y1={-15} x2={halfLen} y2={-15} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={-0.35} y1={-crossHalf} x2={-0.35} y2={-ewW - 10} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={0.35} y1={-crossHalf} x2={0.35} y2={-ewW - 10} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={-0.35} y1={ewW + 10} x2={-0.35} y2={crossHalf} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={0.35} y1={ewW + 10} x2={0.35} y2={crossHalf} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />
        <line x1={-10} y1={-crossHalf} x2={-10} y2={-ewW - 10} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />
        <line x1={10} y1={ewW + 10} x2={10} y2={crossHalf} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="8 10" />

        {/* Displaced Left-Turn Crossover Paths + turning guide arcs through main box */}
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
        <path
          d={`M ${-nsW - 9} ${-ewW + 6} Q -4 ${-ewW + 6} -5 ${-ewW - 9}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2 4"
        />
        <path
          d={`M ${nsW + 9} ${ewW - 6} Q 4 ${ewW - 6} 5 ${ewW + 9}`}
          fill="none"
          stroke={palette.white}
          strokeWidth={0.42}
          strokeDasharray="2 4"
        />

        {/* Displaced left arrows & through arrows */}
        <MutcdArrow x={-nsW - 16} y={-ewW + 6} angle={0} kind="left" scale={0.72} color={palette.white} />
        <MutcdArrow x={nsW + 16} y={ewW - 6} angle={180} kind="left" scale={0.72} color={palette.white} />
        <MutcdArrow x={-nsW - 16} y={9.5} angle={0} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={-nsW - 16} y={20.5} angle={0} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={nsW + 16} y={-9.5} angle={180} kind="thru" scale={0.68} color={palette.white} />
        <MutcdArrow x={nsW + 16} y={-20.5} angle={180} kind="thru" scale={0.68} color={palette.white} />
        {crossHalf > ewW + 18 && (
          <>
            <MutcdArrow x={-5} y={-ewW - 16} angle={90} kind="thru" scale={0.64} color={palette.white} />
            <MutcdArrow x={5} y={ewW + 16} angle={270} kind="thru" scale={0.64} color={palette.white} />
          </>
        )}

        {/* Main intersection crosswalks */}
        <Crosswalk x={-nsW - 5} y={0} spanLength={ewW * 2 - 2} width={7} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={nsW + 5} y={0} spanLength={ewW * 2 - 2} width={7} angle={90} style="continental" color={palette.white} />
        <Crosswalk x={0} y={-ewW - 4.5} spanLength={nsW * 2 - 2} width={7} angle={0} style="continental" color={palette.white} />
        <Crosswalk x={0} y={ewW + 4.5} spanLength={nsW * 2 - 2} width={7} angle={0} style="continental" color={palette.white} />

        {/* Main signal stop bars behind all 4 crosswalks (MUTCD Sec. 3B.19 24" solid white) */}
        <line x1={-nsW - 11} y1={-ewW + 1} x2={-nsW - 11} y2={-ewW + 11} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={-nsW - 11} y1={2.2} x2={-nsW - 11} y2={ewW - 1} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={nsW + 11} y1={-ewW + 1} x2={nsW + 11} y2={-2.2} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={nsW + 11} y1={ewW - 11} x2={nsW + 11} y2={ewW - 1} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={-nsW + 1} y1={-ewW - 10} x2={-0.8} y2={-ewW - 10} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />
        <line x1={0.8} y1={ewW + 10} x2={nsW - 1} y2={ewW + 10} stroke={palette.white} strokeWidth={MUTCD_LINE.stopBar24in} />

        {/* Upstream crossover stop bars */}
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
 * Helper: MUTCD Type 3 Bridge-End Hazard Object Marker (OM-3L / OM-3R, Sec. 2C.63)
 */
function BridgeObjectMarker({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-1.1} y={-1.35} width={2.2} height={2.7} rx={0.25} fill="#F5C400" stroke="#1A2230" strokeWidth={0.22} />
      <line x1={-0.85} y1={-0.85} x2={0.85} y2={0.15} stroke="#1A2230" strokeWidth={0.42} />
      <line x1={-0.85} y1={0.15} x2={0.85} y2={1.1} stroke="#1A2230" strokeWidth={0.42} />
    </g>
  );
}

/**
 * 3. Bridge Overpass & River Crossing — renders a flowing river with ripples & stone banks
 * (or lower roadway / canyon gorge) underneath a concrete bridge deck with paved shoulders,
 * continuous 6" white shoulder edge lines, parapets, OM-3 object markers, expansion joints & guardrails!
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
  const hw = layout.medianHalfWidth;
  const mt = block.profile.medianType;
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
            <g key={idx} stroke="rgba(235, 248, 255, 0.42)" strokeWidth={0.4} fill="none" strokeLinecap="round">
              <path d={`M ${rx} -54 Q ${rx + 1.8} -44 ${rx} -34`} />
              <path d={`M ${rx - 1} 30 Q ${rx + 1.4} 40 ${rx - 0.8} 50`} />
            </g>
          ))}
          {/* Subtle river current arrow */}
          <path d="M 0 -46 L 0 -36 M -1.6 -38.5 L 0 -35.5 L 1.6 -38.5" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth={0.48} />
        </g>,
      ),
    );
  } else {
    // Grade-separated lower roadway underpass!
    const underW = 32;
    buckets.landscape.push(
      wrap(
        block,
        `${k}-underpass`,
        <g transform={`rotate(${riverAngle})`}>
          <rect x={-underW / 2} y={-95} width={underW} height={190} fill={palette.asphaltSolid} opacity={0.94} />
          <line x1={-0.35} y1={-95} x2={-0.35} y2={95} stroke={palette.yellow} strokeWidth={0.35} />
          <line x1={0.35} y1={-95} x2={0.35} y2={95} stroke={palette.yellow} strokeWidth={0.35} />
          <line x1={-underW / 2 + 3.5} y1={-95} x2={-underW / 2 + 3.5} y2={95} stroke={palette.white} strokeWidth={0.45} />
          <line x1={underW / 2 - 3.5} y1={-95} x2={underW / 2 - 3.5} y2={95} stroke={palette.white} strokeWidth={0.45} />
        </g>,
      ),
    );
  }

  // 2. Bridge Drop Shadow over river/underpass + Approach Asphalt, Paved Shoulders & Concrete Deck!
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
        {/* Distinct paved shoulders across bridge approaches & deck (AASHTO Green Book Ch. 7 full bridge shoulder width) */}
        {layout.top.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(layout.top.shoulderBand.y0, layout.top.shoulderBand.y1)}
            width={block.length}
            height={layout.top.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}
        {layout.bottom.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(layout.bottom.shoulderBand.y0, layout.bottom.shoulderBand.y1)}
            width={block.length}
            height={layout.bottom.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}
        {/* Slightly lighter concrete bridge deck overlay */}
        <rect
          x={bridgeStart}
          y={layout.asphaltTop}
          width={bridgeEnd - bridgeStart}
          height={layout.asphaltWidth}
          fill={palette.isTextured ? 'rgba(222, 226, 232, 0.28)' : 'rgba(206, 211, 218, 0.48)'}
        />
        {/* Bridge deck transverse expansion joints at abutments */}
        <line x1={bridgeStart} y1={layout.asphaltTop} x2={bridgeStart} y2={layout.asphaltBottom} stroke="#475569" strokeWidth={0.7} />
        <line x1={bridgeEnd} y1={layout.asphaltTop} x2={bridgeEnd} y2={layout.asphaltBottom} stroke="#475569" strokeWidth={0.7} />
      </g>,
    ),
  );

  // Colored bike/bus lanes if present on urban/multimodal bridge
  for (const side of [layout.top, layout.bottom]) {
    const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
    if (side.bikeBand && spec.bikeGreenPaint) {
      buckets.colored.push(
        wrap(
          block,
          `${k}-bk-${side.sign}`,
          <rect
            x={x0}
            y={Math.min(side.bikeBand.y0, side.bikeBand.y1)}
            width={block.length}
            height={side.bikeBand.width}
            fill={palette.bikeGreen}
            opacity={0.82}
          />,
        ),
      );
    }
    if (side.busBand && spec.busRedPaint) {
      buckets.colored.push(
        wrap(
          block,
          `${k}-bs-${side.sign}`,
          <rect
            x={x0}
            y={Math.min(side.busBand.y0, side.busBand.y1)}
            width={block.length}
            height={side.busBand.width}
            fill={palette.busRed}
            opacity={0.82}
          />,
        ),
      );
    }
  }

  // 3. Concrete Bridge Parapet Walls, Median Barrier (if divided), OM-3 Hazard Markers & Approach W-Beam Guardrails!
  buckets.curbs.push(
    wrap(
      block,
      `${k}-parapets`,
      <g>
        {hw > 0.5 && (mt === 'jersey_barrier' || mt === 'raised' || mt === 'cable_barrier' || mt === 'depressed_grass') && (
          <rect
            x={x0}
            y={-hw * 0.72}
            width={block.length}
            height={hw * 1.44}
            fill={UDOT_COLORS.barrierConcrete}
            stroke="#475569"
            strokeWidth={0.22}
          />
        )}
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
        {/* MUTCD OM-3 Bridge End Hazard Object Markers at parapet corners */}
        <BridgeObjectMarker x={bridgeStart - 2.2} y={layout.asphaltTop - 1.3} />
        <BridgeObjectMarker x={bridgeEnd + 2.2} y={layout.asphaltTop - 1.3} />
        <BridgeObjectMarker x={bridgeStart - 2.2} y={layout.asphaltBottom + 1.3} />
        <BridgeObjectMarker x={bridgeEnd + 2.2} y={layout.asphaltBottom + 1.3} />
      </g>,
    ),
  );

  // 4. Centerline / Median lines, Travel lane lines, and 6" White Shoulder Edge Lines (at travelway/shoulder boundary!)
  const topShoulderEdgeY = layout.top.shoulderBand ? layout.top.shoulderBand.y0 : layout.asphaltTop + 0.5;
  const botShoulderEdgeY = layout.bottom.shoulderBand ? layout.bottom.shoulderBand.y0 : layout.asphaltBottom - 0.5;
  const mk: React.ReactNode[] = [];

  if (hw > 0.5) {
    mk.push(
      <line key="med1" x1={x0} y1={-hw - 0.35} x2={x1} y2={-hw - 0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
      <line key="med2" x1={x0} y1={hw + 0.35} x2={x1} y2={hw + 0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
    );
  } else {
    mk.push(
      <line key="cl1" x1={x0} y1={-0.35} x2={x1} y2={-0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
      <line key="cl2" x1={x0} y1={0.35} x2={x1} y2={0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    );
  }

  mk.push(
    <line key="ed-top" x1={x0} y1={topShoulderEdgeY} x2={x1} y2={topShoulderEdgeY} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
    <line key="ed-bot" x1={x0} y1={botShoulderEdgeY} x2={x1} y2={botShoulderEdgeY} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
  );

  for (const side of [layout.top, layout.bottom]) {
    const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
    if (side.hovBand) {
      mk.push(
        <line key={`hov-${side.sign}`} x1={x0} y1={side.hovBand.y1} x2={x1} y2={side.hovBand.y1} stroke={palette.white} strokeWidth={MUTCD_LINE.wide8in} />,
      );
    }
    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      const y = side.travelLaneBands[i].y1;
      mk.push(
        <line key={`bl-${side.sign}-${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 30" />,
      );
    }
    if (side.bikeBand) {
      mk.push(
        <line key={`bke-${side.sign}`} x1={x0} y1={side.bikeBand.y0} x2={x1} y2={side.bikeBand.y0} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
      );
    }
    // Approach shoulder rumble strips outside the concrete bridge span
    if (side.shoulderBand && spec.rumbleStrips) {
      const edY = side.shoulderBand.y0;
      for (let rx = x0 + 1.5; rx < x1 - 1; rx += 1.6) {
        if (rx > bridgeStart - 1.5 && rx < bridgeEnd + 1.5) continue;
        mk.push(
          <line
            key={`rm-${side.sign}-${rx.toFixed(1)}`}
            x1={rx}
            y1={edY + side.sign * 0.6}
            x2={rx}
            y2={edY + side.sign * 1.5}
            stroke="rgba(26, 34, 48, 0.45)"
            strokeWidth={0.42}
          />,
        );
      }
    }
  }
  buckets.markings.push(wrap(block, `${k}-mk`, <g>{mk}</g>));
}

/**
 * 4. Utah Canyon Runaway Truck Ramp (Emergency Escape Ramp — AASHTO Green Book Sec. 3.4.4 / MUTCD Sec. 2C.15).
 * Highway mainline w/ marked paved shoulders + seamless paved diverge throat off outside travel lane
 * + dotted edge extension + chevron neutral gore + flush full-width red/white checkered entrance pad
 * + loose pea-gravel arrester bed + deceleration distance markers + sand-barrel end berm!
 */
export function renderRunawayTruckRampBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
) {
  const halfLen = block.length / 2;
  const x0 = -halfLen;
  const x1 = halfLen;
  const len = block.length;
  const layout = computeCrossSectionLayout(block.profile);
  const hw = layout.medianHalfWidth;
  const sign = block.escapeRampSide === 'top' ? -1 : 1;
  const rampSideLayout = sign === 1 ? layout.bottom : layout.top;
  const oppSideLayout = sign === 1 ? layout.top : layout.bottom;
  const yTravelAbs = Math.abs(
    rampSideLayout.shoulderBand ? rampSideLayout.shoulderBand.y0 : rampSideLayout.asphaltEdge - sign * 0.5,
  );
  const yAsphAbs = Math.abs(rampSideLayout.asphaltEdge);
  const oppShoulderEdgeY = oppSideLayout.shoulderBand
    ? oppSideLayout.shoulderBand.y0
    : oppSideLayout.asphaltEdge - oppSideLayout.sign * 0.5;
  const k = `rtr-${block.id}`;

  // Seamless ramp diverge coordinates (scaled proportionally to block length so throat & gravel bed always fit & connect!)
  const xDivOuter = x0 + Math.max(4, len * 0.06); // outer edge flares smoothly from yAsphAbs (ZERO vertical step!)
  const xGoreApex = x0 + Math.max(18, len * 0.25); // neutral gore apex right on yTravelAbs
  const xGoreEnd = xGoreApex + 11;
  const xBedStart = x0 + Math.max(36, len * 0.41);
  const xBedEnd = x1 - 5.5;
  const rampW = 14; // 14 ft wide escape ramp throat & arrester bed
  const yBedIn0 = yAsphAbs + 4.5;
  const yBedOut0 = yBedIn0 + rampW;
  const bedDrop = Math.max(8, (xBedEnd - xBedStart) * 0.22);
  const yBedIn1 = yBedIn0 + bedDrop;
  const yBedOut1 = yBedOut0 + bedDrop;

  // Threshold checkerboard geometry aligned flush along [xBedStart - 7.5 .. xBedStart] across the full 14' throat
  const throatAngleRad = Math.atan2(yBedOut0 - yAsphAbs, xBedStart - xDivOuter);
  const throatAngleDeg = (throatAngleRad * 180) / Math.PI;

  // 1. Mainline highway asphalt, paved shoulders & connected escape ramp throat + gravel arrester bed
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <rect x={x0} y={layout.asphaltTop} width={len} height={layout.asphaltWidth} fill={palette.asphalt} />
        {/* Opposite-side paved shoulder */}
        {oppSideLayout.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(oppSideLayout.shoulderBand.y0, oppSideLayout.shoulderBand.y1)}
            width={len}
            height={oppSideLayout.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}
        {/* Ramp-side paved shoulder (continuous upstream & downstream of diverge throat) */}
        {rampSideLayout.shoulderBand && (
          <rect
            x={x0}
            y={Math.min(rampSideLayout.shoulderBand.y0, rampSideLayout.shoulderBand.y1)}
            width={len}
            height={rampSideLayout.shoulderBand.width}
            fill={palette.shoulder}
          />
        )}

        {/* Diverging paved escape ramp throat — starts flush at (xDivOuter, yTravelAbs) -> (xBedStart, yBedIn0..yBedOut0) */}
        <g transform={`scale(1 ${sign})`}>
          <polygon
            points={`${xDivOuter},${yTravelAbs} ${xGoreApex},${yTravelAbs} ${xBedStart + 0.5},${yBedIn0} ${xBedStart + 0.5},${yBedOut0} ${xDivOuter},${yAsphAbs}`}
            fill={palette.asphalt}
          />
          {/* Deep loose-aggregate pea-gravel arrester bed — exact vertex match at xBedStart! */}
          <polygon
            points={`${xBedStart},${yBedIn0} ${xBedEnd},${yBedIn1} ${xBedEnd},${yBedOut1} ${xBedStart},${yBedOut0}`}
            fill={palette.gravel}
            stroke="#786E60"
            strokeWidth={0.5}
          />
          {/* End containment earth mound + yellow sand-barrel crash attenuator array */}
          <rect
            x={xBedEnd - 0.5}
            y={yBedIn1 - 1.2}
            width={5.6}
            height={rampW + 2.4}
            rx={1.8}
            fill="#8F7C66"
            stroke="#5A4C3C"
            strokeWidth={0.35}
          />
          {[0.16, 0.39, 0.62, 0.85].map((f, idx) => (
            <circle
              key={idx}
              cx={xBedEnd - 1.3}
              cy={yBedIn1 + f * rampW}
              r={1.15}
              fill="#F5C400"
              stroke="#1A2230"
              strokeWidth={0.22}
            />
          ))}
        </g>
      </g>,
    ),
  );

  // If divided median exists on mainline, draw median barrier/island
  if (hw > 0.5 && (block.profile.medianType === 'jersey_barrier' || block.profile.medianType === 'raised')) {
    buckets.curbs.push(
      wrap(
        block,
        `${k}-med`,
        <rect x={x0} y={-hw * 0.72} width={len} height={hw * 1.44} fill={UDOT_COLORS.barrierConcrete} stroke="#6C7178" strokeWidth={0.2} />,
      ),
    );
  }

  // Full-width 2-row red & white checkered threshold pad spanning 14 ft throat width right into gravel bed
  const checkerCols = 2;
  const checkerRows = 5;
  const cellLen = 3.2;
  const cellW = (rampW - 0.8) / checkerRows;
  const checkers: React.ReactNode[] = [];
  for (let c = 0; c < checkerCols; c++) {
    for (let r = 0; r < checkerRows; r++) {
      checkers.push(
        <rect
          key={`ck-${c}-${r}`}
          x={-checkerCols * cellLen + c * cellLen}
          y={-rampW / 2 + 0.4 + r * cellW}
          width={cellLen}
          height={cellW}
          fill={(c + r) % 2 === 0 ? '#DC2626' : '#FFFFFF'}
        />,
      );
    }
  }

  const mk: React.ReactNode[] = [];
  // Centerline / median lines
  if (hw > 0.5) {
    mk.push(
      <line key="my1" x1={x0} y1={-hw - 0.35} x2={x1} y2={-hw - 0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
      <line key="my2" x1={x0} y1={hw + 0.35} x2={x1} y2={hw + 0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />,
    );
  } else {
    mk.push(
      <line key="cl1" x1={x0} y1={-0.35} x2={x1} y2={-0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
      <line key="cl2" x1={x0} y1={0.35} x2={x1} y2={0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    );
  }

  // Opposite-side continuous 6" white shoulder edge line
  mk.push(
    <line key="ed-opp" x1={x0} y1={oppShoulderEdgeY} x2={x1} y2={oppShoulderEdgeY} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
  );

  // All travel lane lines on BOTH sides + shoulder rumble strips
  for (const side of [layout.top, layout.bottom]) {
    const spec = side.sign === -1 ? block.profile.top : block.profile.bottom;
    for (let i = 0; i < side.travelLaneBands.length - 1; i++) {
      const y = side.travelLaneBands[i].y1;
      mk.push(
        <line key={`tl-${side.sign}-${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke={palette.white} strokeWidth={MUTCD_LINE.normal4in} strokeDasharray="10 30" />,
      );
    }
    if (side.shoulderBand && spec.rumbleStrips) {
      const edY = side.shoulderBand.y0;
      for (let rx = x0 + 1.5; rx < x1 - 1; rx += 1.8) {
        // Pause rumble strips across the open escape-ramp diverge mouth!
        if (side.sign === sign && rx >= xDivOuter - 1 && rx <= xGoreEnd + 1) continue;
        mk.push(
          <line
            key={`rm-${side.sign}-${rx.toFixed(1)}`}
            x1={rx}
            y1={edY + side.sign * 0.55}
            x2={rx}
            y2={edY + side.sign * 1.45}
            stroke="rgba(30, 33, 38, 0.45)"
            strokeWidth={0.42}
          />,
        );
      }
    }
  }

  buckets.markings.push(
    wrap(
      block,
      `${k}-mk`,
      <g>
        {mk}

        {/* Escape-ramp side shoulder edge line, dotted diverge opening, chevron gore, ramp edges & arrester bed details */}
        <g transform={`scale(1 ${sign})`}>
          {/* Upstream 6" white shoulder edge line leading to diverge */}
          <line x1={x0} y1={yTravelAbs} x2={xDivOuter} y2={yTravelAbs} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />
          {/* 8" dotted white edge-extension line across escape ramp opening (MUTCD Sec. 3B.08) */}
          <line
            x1={xDivOuter}
            y1={yTravelAbs}
            x2={xGoreApex}
            y2={yTravelAbs}
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
            strokeDasharray="3 6"
          />
          {/* Downstream 6" white mainline shoulder edge line continuing past neutral gore */}
          <line x1={xGoreApex} y1={yTravelAbs} x2={x1} y2={yTravelAbs} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />

          {/* Triangular Neutral Gore + diagonal white chevrons between mainline shoulder & escape throat */}
          <polyline
            points={`${xGoreEnd},${yTravelAbs} ${xGoreApex},${yTravelAbs} ${xBedStart},${yBedIn0}`}
            fill="none"
            stroke={palette.white}
            strokeWidth={MUTCD_LINE.wide8in}
          />
          {[0.38, 0.68].map((t, idx) => {
            const gx = xGoreApex + t * (xGoreEnd - xGoreApex);
            const gyBot = yTravelAbs + t * (yBedIn0 - yTravelAbs) * 0.62;
            return (
              <polyline
                key={`gc-${idx}`}
                points={`${gx + 1.5},${yTravelAbs + 0.35} ${gx - 1.2},${(yTravelAbs + gyBot) / 2} ${gx + 1.5},${gyBot - 0.2}`}
                fill="none"
                stroke={palette.white}
                strokeWidth={0.5}
              />
            );
          })}

          {/* Escape ramp throat outer 6" white edge line & inner 6" yellow left edge line (MUTCD Sec. 3B.06) */}
          <line x1={xDivOuter} y1={yAsphAbs - 0.3} x2={xBedStart} y2={yBedOut0 - 0.3} stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />
          <line x1={xGoreEnd - 1} y1={yTravelAbs + (yBedIn0 - yTravelAbs) * 0.52} x2={xBedStart} y2={yBedIn0 + 0.35} stroke={palette.yellow} strokeWidth={MUTCD_LINE.edge6in} />

          {/* Diverging guide arrow inside escape ramp throat */}
          <MutcdArrow
            x={(xDivOuter + xBedStart) * 0.48}
            y={(yTravelAbs + (yBedIn0 + yBedOut0) / 2) * 0.5}
            angle={throatAngleDeg}
            kind="thru"
            scale={0.68}
            color={palette.white}
          />

          {/* Full-width red/white checkered entrance pad flush against gravel bed start */}
          <g transform={`translate(${xBedStart - 0.4} ${(yBedIn0 + yBedOut0) / 2}) rotate(${throatAngleDeg})`}>
            {checkers}
          </g>

          {/* Red-and-white delineator borders along gravel arrester bed */}
          <line x1={xBedStart} y1={yBedIn0} x2={xBedEnd} y2={yBedIn1} stroke="#DC2626" strokeWidth={0.75} strokeDasharray="4 3.5" />
          <line x1={xBedStart} y1={yBedOut0} x2={xBedEnd} y2={yBedOut1} stroke="#DC2626" strokeWidth={0.75} strokeDasharray="4 3.5" />

          {/* Distance markers along arrester bed */}
          {[
            { frac: 0.22, lbl: "100'" },
            { frac: 0.52, lbl: "250'" },
            { frac: 0.82, lbl: "400'" },
          ].map((m, idx) => {
            const mx = xBedStart + m.frac * (xBedEnd - xBedStart);
            const my = (yBedIn0 + yBedOut0) / 2 + m.frac * bedDrop;
            return (
              <g key={idx} transform={`translate(${mx} ${my}) scale(1 ${sign})`}>
                <text x={0} y={0} textAnchor="middle" dominantBaseline="central" fill="#1A2230" fontSize={2.0} fontWeight={800} fontFamily="JetBrains Mono, monospace">
                  {m.lbl}
                </text>
              </g>
            );
          })}

          {/* Non-overlapping pill callout cleanly below the gravel bed */}
          <g transform={`translate(${(xBedStart + xBedEnd) / 2} ${yBedOut1 + 4.8}) scale(1 ${sign})`}>
            <rect x={-23.5} y={-2.3} width={47} height={4.6} rx={1.0} fill="rgba(153, 27, 27, 0.92)" />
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
 * with sculpted Utah sandstone/granite rock-cut cliff face (no road-like dashes!), natural flowing valley river,
 * paved shoulders, milled centerline & shoulder rumble strips, and posted W-beam roadside barrier!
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
  const samples = 44;
  const centerPts: { x: number; y: number; ux: number; uy: number; nx: number; ny: number; t: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = x0 + t * block.length;
    const env = Math.sin(Math.PI * t);
    const y = amp * Math.sin(2 * Math.PI * waves * t) * Math.pow(env, 0.75);
    const dt = 0.002;
    const t2 = Math.min(1, t + dt);
    const t1 = Math.max(0, t - dt);
    const y2 = amp * Math.sin(2 * Math.PI * waves * t2) * Math.pow(Math.sin(Math.PI * t2), 0.75);
    const y1 = amp * Math.sin(2 * Math.PI * waves * t1) * Math.pow(Math.sin(Math.PI * t1), 0.75);
    const dx = (t2 - t1) * block.length;
    const dy = y2 - y1;
    const mag = Math.hypot(dx, dy) || 1;
    centerPts.push({ x, y, ux: dx / mag, uy: dy / mag, nx: -dy / mag, ny: dx / mag, t });
  }

  const offsetPath = (off: number) =>
    centerPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x + p.nx * off).toFixed(2)} ${(p.y + p.ny * off).toFixed(2)}`)
      .join(' ');

  const subOffsetPath = (iStart: number, iEnd: number, offFn: (t: number) => number, bendFn?: (t: number) => number) => {
    const slice = centerPts.slice(iStart, iEnd + 1);
    return slice
      .map((p, idx) => {
        const off = offFn(p.t);
        const b = bendFn ? bendFn(p.t) : 0;
        return `${idx === 0 ? 'M' : 'L'} ${(p.x + p.nx * off).toFixed(2)} ${(p.y + p.ny * off + b).toFixed(2)}`;
      })
      .join(' ');
  };

  const stripPolygon = (offA: number, offB: number) => {
    const fwd = centerPts.map((p) => `${(p.x + p.nx * offA).toFixed(2)},${(p.y + p.ny * offA).toFixed(2)}`);
    const rev = [...centerPts]
      .reverse()
      .map((p) => `${(p.x + p.nx * offB).toFixed(2)},${(p.y + p.ny * offB).toFixed(2)}`);
    return `${fwd.join(' ')} ${rev.join(' ')}`;
  };

  // Helper to build organic sculpted rock-strata shelf polygon (no dashed lines!)
  const rockShelfPolygon = (baseOff: number, depthSign: -1 | 1) => {
    const outer = centerPts.map((p, idx) => {
      const jag = Math.sin(idx * 1.7) * 2.1 + Math.cos(idx * 0.9) * 1.4;
      const off = baseOff + depthSign * (11 + jag);
      return `${(p.x + p.nx * off).toFixed(2)},${(p.y + p.ny * off).toFixed(2)}`;
    });
    const inner = [...centerPts].reverse().map((p, idx) => {
      const jag = Math.cos(idx * 1.3) * 1.2;
      const off = baseOff + depthSign * (3.5 + jag);
      return `${(p.x + p.nx * off).toFixed(2)},${(p.y + p.ny * off).toFixed(2)}`;
    });
    return `${outer.join(' ')} ${inner.join(' ')}`;
  };

  // 1. Canyon Rock Cliff Wall & Natural Flowing Valley River on Landscape layer
  const landNodes: React.ReactNode[] = [];
  if (rockSide === 'top' || rockSide === 'both') {
    landNodes.push(
      <polygon key="rk-t" points={stripPolygon(layout.asphaltTop - 25, layout.asphaltTop - 2)} fill={palette.rock} stroke="#6E5A4B" strokeWidth={0.4} />,
      <polygon key="rk-t-shelf1" points={rockShelfPolygon(layout.asphaltTop - 4, -1)} fill="rgba(76, 56, 42, 0.18)" />,
      <polygon key="rk-t-shelf2" points={rockShelfPolygon(layout.asphaltTop - 11, -1)} fill="rgba(255, 244, 230, 0.12)" />,
    );
  }
  if (rockSide === 'bottom' || rockSide === 'both') {
    landNodes.push(
      <polygon key="rk-b" points={stripPolygon(layout.asphaltBottom + 2, layout.asphaltBottom + 25)} fill={palette.rock} stroke="#6E5A4B" strokeWidth={0.4} />,
      <polygon key="rk-b-shelf1" points={rockShelfPolygon(layout.asphaltBottom + 4, 1)} fill="rgba(76, 56, 42, 0.18)" />,
    );
  }
  if (riverSide === 'bottom' || riverSide === 'top') {
    const s = riverSide === 'bottom' ? 1 : -1;
    const edge = s === 1 ? layout.asphaltBottom : layout.asphaltTop;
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

    landNodes.push(
      <polygon key="cr-bank" points={riverPoly(4, 23.5)} fill="#AFA390" stroke="#8B7E6D" strokeWidth={0.32} />,
      <polygon key="cr-water" points={riverPoly(6.5, 21)} fill={palette.water} />,
      // Soft organic staggered water current ribbons (varied lateral offsets & curved tapers — never looks like lane dashes!)
      <path
        key="cr-sheen-1"
        d={subOffsetPath(3, 13, (t) => edge + s * (10.5 + Math.sin(t * 18) * 1.1), riverBend)}
        fill="none"
        stroke="rgba(235, 248, 255, 0.34)"
        strokeWidth={0.42}
        strokeLinecap="round"
      />,
      <path
        key="cr-sheen-2"
        d={subOffsetPath(10, 22, (t) => edge + s * (16.5 + Math.cos(t * 15) * 1.2), riverBend)}
        fill="none"
        stroke="rgba(235, 248, 255, 0.28)"
        strokeWidth={0.38}
        strokeLinecap="round"
      />,
      <path
        key="cr-sheen-3"
        d={subOffsetPath(20, 31, (t) => edge + s * (12.2 + Math.sin(t * 16) * 1.0), riverBend)}
        fill="none"
        stroke="rgba(235, 248, 255, 0.34)"
        strokeWidth={0.42}
        strokeLinecap="round"
      />,
      <path
        key="cr-sheen-4"
        d={subOffsetPath(29, 40, (t) => edge + s * (17.2 + Math.cos(t * 14) * 1.1), riverBend)}
        fill="none"
        stroke="rgba(235, 248, 255, 0.3)"
        strokeWidth={0.38}
        strokeLinecap="round"
      />,
    );
  }
  buckets.landscape.push(wrap(block, `${k}-land`, <g>{landNodes}</g>));

  // 2. Winding Asphalt Ribbon + Distinct Paved Shoulder Strips
  buckets.asphalt.push(
    wrap(
      block,
      `${k}-asph`,
      <g>
        <polygon points={stripPolygon(layout.asphaltTop, layout.asphaltBottom)} fill={palette.asphalt} />
        {layout.top.shoulderBand && (
          <polygon
            points={stripPolygon(layout.asphaltTop, layout.top.shoulderBand.y0)}
            fill={palette.shoulder}
          />
        )}
        {layout.bottom.shoulderBand && (
          <polygon
            points={stripPolygon(layout.bottom.shoulderBand.y0, layout.asphaltBottom)}
            fill={palette.shoulder}
          />
        )}
      </g>,
    ),
  );

  // 3. Continuous Roadside Barrier w/ Steel Posts & Yellow Terminal Heads along valley/dropoff edge
  if (barrier !== 'none') {
    const bSide = riverSide !== 'none' ? (riverSide === 'bottom' ? 1 : -1) : rockSide === 'top' ? 1 : -1;
    const bOff = bSide === 1 ? layout.asphaltBottom + 1.25 : layout.asphaltTop - 1.25;
    const bColor = barrier === 'concrete' ? UDOT_COLORS.barrierConcrete : barrier === 'cable' ? '#94A3B8' : '#C6CDD4';
    const postTicks: React.ReactNode[] = [];
    if (barrier === 'guardrail' || barrier === 'cable') {
      for (let i = 1; i < centerPts.length - 1; i += 2) {
        const p = centerPts[i];
        const px = p.x + p.nx * bOff;
        const py = p.y + p.ny * bOff;
        postTicks.push(
          <circle key={`gp-${i}`} cx={px} cy={py} r={0.42} fill="#334155" />,
        );
      }
    }
    const pStart = centerPts[1];
    const pEnd = centerPts[centerPts.length - 2];
    buckets.curbs.push(
      wrap(
        block,
        `${k}-bar`,
        <g>
          <path d={offsetPath(bOff)} fill="none" stroke="#475569" strokeWidth={barrier === 'concrete' ? 2.2 : 1.35} />
          <path d={offsetPath(bOff)} fill="none" stroke={bColor} strokeWidth={barrier === 'concrete' ? 1.5 : 0.85} strokeDasharray={barrier === 'delineators' ? '1.5 6' : undefined} />
          {postTicks}
          {barrier === 'guardrail' && (
            <>
              <rect x={pStart.x + pStart.nx * bOff - 1.0} y={pStart.y + pStart.ny * bOff - 0.85} width={2.0} height={1.7} rx={0.3} fill="#F5C400" stroke="#1A2230" strokeWidth={0.2} />
              <rect x={pEnd.x + pEnd.nx * bOff - 1.0} y={pEnd.y + pEnd.ny * bOff - 0.85} width={2.0} height={1.7} rx={0.3} fill="#F5C400" stroke="#1A2230" strokeWidth={0.2} />
            </>
          )}
        </g>,
      ),
    );
  }

  // 4. Centerline double yellow + 6" white shoulder edge lines + lane lines + milled rumble strips
  const topEdOff = layout.top.shoulderBand ? layout.top.shoulderBand.y0 : layout.asphaltTop + 0.5;
  const botEdOff = layout.bottom.shoulderBand ? layout.bottom.shoulderBand.y0 : layout.asphaltBottom - 0.5;
  const mk: React.ReactNode[] = [
    <path key="cy1" d={offsetPath(-0.36)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <path key="cy2" d={offsetPath(0.36)} fill="none" stroke={palette.yellow} strokeWidth={MUTCD_LINE.normal4in} />,
    <path key="et" d={offsetPath(topEdOff)} fill="none" stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
    <path key="eb" d={offsetPath(botEdOff)} fill="none" stroke={palette.white} strokeWidth={MUTCD_LINE.edge6in} />,
  ];

  // Milled centerline & shoulder rumble strips sampled perpendicular to the canyon spline
  if (block.profile.centerlineRumbleStrips) {
    for (let i = 1; i < centerPts.length; i++) {
      const p = centerPts[i];
      mk.push(
        <line
          key={`crm-${i}`}
          x1={p.x - p.nx * 0.62}
          y1={p.y - p.ny * 0.62}
          x2={p.x + p.nx * 0.62}
          y2={p.y + p.ny * 0.62}
          stroke="rgba(26, 34, 48, 0.42)"
          strokeWidth={0.42}
        />,
      );
    }
  }
  for (const [side, spec, edOff] of [
    [layout.top, block.profile.top, topEdOff],
    [layout.bottom, block.profile.bottom, botEdOff],
  ] as const) {
    if (side.shoulderBand && spec.rumbleStrips) {
      for (let i = 1; i < centerPts.length; i++) {
        const p = centerPts[i];
        const r0 = edOff + side.sign * 0.55;
        const r1 = edOff + side.sign * 1.45;
        mk.push(
          <line
            key={`srm-${side.sign}-${i}`}
            x1={p.x + p.nx * r0}
            y1={p.y + p.ny * r0}
            x2={p.x + p.nx * r1}
            y2={p.y + p.ny * r1}
            stroke="rgba(30, 33, 38, 0.42)"
            strokeWidth={0.42}
          />,
        );
      }
    }
  }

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

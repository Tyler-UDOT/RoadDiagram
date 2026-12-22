import { computeCrossSectionLayout } from '../engine/crossSection';
import { MUTCD_LINE } from '../standards/udotMutcd';
import type { RoadBlock } from '../types/road';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { Crosswalk, CurbRamp, DwsPad, MutcdArrow, YieldSharkTeeth } from './symbols';
import type { RenderPalette } from './theme';

export function renderRoundaboutBlock(
  block: RoadBlock,
  palette: RenderPalette,
  buckets: LayerBuckets,
  ctx: RenderContext,
) {
  const lanes = block.roundaboutLanes ?? 1;
  const icd = block.roundaboutDiameterFt ?? (lanes === 2 ? 78 : 62);
  const outerR = icd / 2;
  const circW = lanes === 2 ? 26 : 16;
  const apronW = block.truckApronWidthFt ?? 6.5;
  const apronOuterR = Math.max(12, outerR - circW);
  const islandR = Math.max(6, apronOuterR - apronW);
  const legCount = block.roundaboutLegs ?? 4;
  const armHalf = Math.max(outerR + 24, block.length / 2);
  const layout = computeCrossSectionLayout(block.profile);
  const legHalf = Math.max(14, Math.min(24, Math.max(Math.abs(layout.asphaltTop), Math.abs(layout.asphaltBottom))));
  const curbW = MUTCD_LINE.curbGutterPanFt;
  const swW = 5.5;
  const dwsColor = block.dwsColor ?? ctx.defaultDwsColor;
  const k = `rbt-${block.id}`;

  const wrap = (key: string, node: React.ReactNode) => (
    <g key={key} transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}>
      {node}
    </g>
  );

  const legAngles = legCount === 4 ? [0, 90, 180, 270] : [0, 90, 180];

  // 1. Perimeter sidewalk ring & leg sidewalks
  buckets.curbs.push(
    wrap(
      `${k}-sw`,
      <g>
        <circle
          cx={0}
          cy={0}
          r={outerR + curbW + swW}
          fill={palette.sidewalk}
          stroke={palette.curbLine}
          strokeWidth={0.22}
        />
        {legAngles.map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <rect
              x={outerR - 6}
              y={-(legHalf + curbW + swW)}
              width={armHalf - outerR + 6}
              height={(legHalf + curbW + swW) * 2}
              fill={palette.sidewalk}
              stroke={palette.curbLine}
              strokeWidth={0.18}
            />
            <rect
              x={outerR - 6}
              y={-(legHalf + curbW)}
              width={armHalf - outerR + 6}
              height={(legHalf + curbW) * 2}
              fill={palette.curb}
            />
          </g>
        ))}
        <circle cx={0} cy={0} r={outerR + curbW} fill={palette.curb} stroke={palette.curbLine} strokeWidth={0.22} />
      </g>,
    ),
  );

  // 2. Outer asphalt circulatory ring + approach flares
  buckets.asphalt.push(
    wrap(
      `${k}-asph`,
      <g>
        <circle cx={0} cy={0} r={outerR} fill={palette.asphalt} />
        {legAngles.map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <rect x={outerR - 10} y={-legHalf} width={armHalf - outerR + 10} height={legHalf * 2} fill={palette.asphalt} />
            {/* Flared curb-to-circle entry throat */}
            <polygon
              points={`${outerR - 3},${-legHalf - 7} ${outerR + 11},${-legHalf} ${outerR + 11},${legHalf} ${outerR - 3},${legHalf + 7}`}
              fill={palette.asphalt}
            />
          </g>
        ))}
        {/* Optional right-turn bypass lane on SE quadrant */}
        {block.roundaboutBypassLane && (
          <path
            d={`M ${outerR + 18} ${legHalf - 2} Q ${outerR + 8} ${outerR + 8} ${legHalf - 2} ${outerR + 18}`}
            fill="none"
            stroke={palette.asphalt}
            strokeWidth={11}
            strokeLinecap="round"
          />
        )}
      </g>,
    ),
  );

  // 3. Central Mountable Truck Apron (stamped terracotta brick in Textured mode) + Landscaped Island
  buckets.curbs.push(
    wrap(
      `${k}-island`,
      <g>
        <circle
          cx={0}
          cy={0}
          r={apronOuterR}
          fill={palette.apron}
          stroke={palette.curbLine}
          strokeWidth={0.35}
        />
        <circle
          cx={0}
          cy={0}
          r={islandR}
          fill={palette.grass}
          stroke="#BFC3BE"
          strokeWidth={0.55}
        />
      </g>,
    ),
  );

  // 4. Circulatory markings + circulating arrows
  const circMk: React.ReactNode[] = [];
  // Yellow inside edge line around truck apron
  circMk.push(
    <circle
      key="apron-edge"
      cx={0}
      cy={0}
      r={apronOuterR + 0.45}
      fill="none"
      stroke={palette.yellow}
      strokeWidth={MUTCD_LINE.edge6in}
    />,
  );
  // Dashed concentric lane line for 2-lane roundabout
  if (lanes === 2) {
    const midR = apronOuterR + circW / 2;
    circMk.push(
      <circle
        key="circ-dash"
        cx={0}
        cy={0}
        r={midR}
        fill="none"
        stroke={palette.white}
        strokeWidth={MUTCD_LINE.edge6in}
        strokeDasharray="6 6"
      />,
    );
  }
  // Counterclockwise circulating arrows
  for (const angDeg of [45, 135, 225, 315]) {
    const rad = (angDeg * Math.PI) / 180;
    const arR = apronOuterR + circW / 2;
    circMk.push(
      <MutcdArrow
        key={`ca-${angDeg}`}
        x={Math.cos(rad) * arR}
        y={Math.sin(rad) * arR}
        angle={angDeg - 90} // counterclockwise tangent
        kind="thru"
        scale={0.68}
        color={palette.white}
      />,
    );
  }

  // 5. Splitter islands w/ pedestrian cut-throughs + DWS, setback continental crosswalks & yield shark's teeth!
  const splitterNodes: React.ReactNode[] = [];
  const rampNodes: React.ReactNode[] = [];

  for (const a of legAngles) {
    const xStart = outerR + 1.5;
    const xEnd = armHalf - 2;
    const xWalk = outerR + 11.5;
    const ySplitW = 4.2;

    splitterNodes.push(
      <g key={`sp-${a}`} transform={`rotate(${a})`}>
        {/* Triangular curbed splitter island (split around crosswalk cut-through!) */}
        <polygon
          points={`${xStart},0 ${xWalk - 3.6},${-ySplitW * 0.72} ${xWalk - 3.6},${ySplitW * 0.72}`}
          fill={palette.medianRaised}
          stroke={palette.curbLine}
          strokeWidth={0.22}
        />
        <polygon
          points={`${xWalk + 3.6},${-ySplitW * 0.75} ${xEnd},${-1.1} ${xEnd},${1.1} ${xWalk + 3.6},${ySplitW * 0.75}`}
          fill={palette.medianRaised}
          stroke={palette.curbLine}
          strokeWidth={0.22}
        />
        {/* Cut-through refuge concrete paving */}
        <rect
          x={xWalk - 3.6}
          y={-ySplitW * 0.72}
          width={7.2}
          height={ySplitW * 1.44}
          fill={palette.sidewalk}
        />
      </g>,
    );

    // Pedestrian DWS inside splitter refuge & curb ramps at perimeter sidewalk
    rampNodes.push(
      <g key={`rbt-rmp-${a}`} transform={`rotate(${a})`}>
        <DwsPad x={xWalk - 2.6} y={0} width={5.2} depth={1.8} angle={90} color={dwsColor} />
        <DwsPad x={xWalk + 2.6} y={0} width={5.2} depth={1.8} angle={90} color={dwsColor} />
        <CurbRamp x={xWalk} y={-legHalf} angle={180} rampType="perpendicular_dual" dwsColor={dwsColor} width={6.0} depth={4.4} />
        <CurbRamp x={xWalk} y={legHalf} angle={0} rampType="perpendicular_dual" dwsColor={dwsColor} width={6.0} depth={4.4} />
      </g>,
    );

    // Setback crosswalk + shark's-teeth yield line + MUTCD Fig. 3C-1 wide dotted circulatory entry edge line
    const rCirc = outerR + 0.35;
    const halfAng = Math.asin(Math.min(0.85, (legHalf - 1.2) / rCirc));
    const entryArcY0 = -rCirc * Math.sin(halfAng);
    const entryArcX0 = rCirc * Math.cos(halfAng);
    circMk.push(
      <g key={`lmk-${a}`} transform={`rotate(${a})`}>
        <Crosswalk
          x={xWalk}
          y={0}
          spanLength={legHalf * 2 - 1.5}
          width={7.5}
          angle={90}
          style="continental"
          color={palette.white}
        />
        {/* MUTCD Fig. 3C-1 wide dotted circulatory roadway edge line across entry throat */}
        <path
          d={`M ${entryArcX0.toFixed(2)} ${entryArcY0.toFixed(2)} A ${rCirc} ${rCirc} 0 0 1 ${rCirc.toFixed(2)} -0.6`}
          fill="none"
          stroke={palette.white}
          strokeWidth={MUTCD_LINE.wide8in}
          strokeDasharray="2 2"
        />
        {/* Yield shark's teeth facing approaching traffic on entry side (negative y side = heading toward center) */}
        <YieldSharkTeeth
          x={outerR + 2.2}
          y={-(legHalf / 2) - 0.8}
          spanLength={Math.max(8, legHalf - 4)}
          angle={-90}
          color={palette.white}
        />
        {/* 2-Lane approach broken white lane lines & entry arrows (MUTCD Fig. 3C-4) */}
        {lanes === 2 && xEnd > xWalk + 8 && (
          <>
            <line
              x1={xWalk + 5}
              y1={-legHalf * 0.52}
              x2={xEnd}
              y2={-legHalf * 0.52}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
              strokeDasharray="6 6"
            />
            <line
              x1={xWalk + 5}
              y1={legHalf * 0.52}
              x2={xEnd}
              y2={legHalf * 0.52}
              stroke={palette.white}
              strokeWidth={MUTCD_LINE.normal4in}
              strokeDasharray="6 6"
            />
          </>
        )}
        {xEnd > xWalk + 10 && (
          <MutcdArrow
            x={Math.min(xEnd - 4, xWalk + 10)}
            y={-legHalf * 0.52}
            angle={180}
            kind="thru"
            scale={0.62}
            color={palette.white}
          />
        )}
        {/* Yellow edge lines framing splitter */}
        <line x1={xEnd} y1={-1.4} x2={xWalk + 3.6} y2={-ySplitW * 0.85} stroke={palette.yellow} strokeWidth={0.32} />
        <line x1={xEnd} y1={1.4} x2={xWalk + 3.6} y2={ySplitW * 0.85} stroke={palette.yellow} strokeWidth={0.32} />
      </g>,
    );
  }

  buckets.curbs.push(wrap(`${k}-splitters`, <g>{splitterNodes}</g>));
  buckets.ramps.push(wrap(`${k}-ramps`, <g>{rampNodes}</g>));
  buckets.markings.push(wrap(`${k}-mk`, <g>{circMk}</g>));
}

import {
  APWA_UTILITY_META,
  buildCurveOffsetArcPath,
  computeBlockLightingPoles,
  computeCurvedLightingPoles,
  detectUtilityConflicts,
} from '../engine/corridorFeatures';
import { computeCrossSectionLayout } from '../engine/crossSection';
import { computeQuantityTakeoff } from '../engine/quantityTakeoff';
import type { RoadBlock, RoadsideAsset, SheetSettings, WorkZoneOverlay } from '../types/road';

/**
 * Renders OpenRoads-grade corridor features across all straight & curved blocks:
 *  - Right-of-Way (R/W) & Public Utility Easement (PUE) boundary lines
 *  - Cut / Fill embankment slope hatch ticks (OpenRoads tadpole ticks)
 *  - Acoustic Sound / Noise Walls, Retaining Walls & Cross-Road Culverts
 *  - APWA Color-Coded Subsurface Utility Runs + Manholes + Blue Stakes 811 Conflict Alerts
 *  - Auto-Spaced Roadway Lighting Poles + Optional Photometric Light Pools
 */
export function CorridorFeaturesLayer({
  sheet,
  blocks,
  workZones,
  uiScale,
}: {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  workZones: WorkZoneOverlay[];
  uiScale: number;
}) {
  const showUtilities =
    sheet.showUtilities !== false && sheet.layerVisibility?.utilities !== false;
  const showLighting =
    sheet.showLighting !== false && sheet.layerVisibility?.lighting !== false;

  const conflicts = showUtilities ? detectUtilityConflicts(blocks, workZones) : [];

  return (
    <g id="layer-corridor-civil-features" pointerEvents="none">
      {blocks.map((block) => {
        // PHASE 5: Curved-Corridor OpenRoads Support (Utilities, Lighting, Sound/Retaining Walls, R/W)
        if (block.type === 'curve') {
          const lay = computeCrossSectionLayout(block.profile);
          const cf = block.civilFeatures;
          const utils = showUtilities ? block.utilities ?? [] : [];
          const poles = showLighting ? computeCurvedLightingPoles(block) : [];
          const showPools = Boolean(block.lighting?.showLightPools);
          if (!cf && utils.length === 0 && poles.length === 0) return null;
          const rowPad = cf?.rowOffsetFt ?? 10;
          const rowTopArc = cf?.showRowLines ? buildCurveOffsetArcPath(block, lay.outerTop - rowPad) : null;
          const rowBotArc = cf?.showRowLines ? buildCurveOffsetArcPath(block, lay.outerBottom + rowPad) : null;
          const swTopArc =
            cf?.soundWallSide === 'top' || cf?.soundWallSide === 'both'
              ? buildCurveOffsetArcPath(block, lay.outerTop - 3.5)
              : null;
          const swBotArc =
            cf?.soundWallSide === 'bottom' || cf?.soundWallSide === 'both'
              ? buildCurveOffsetArcPath(block, lay.outerBottom + 3.5)
              : null;
          const rwTopArc =
            cf?.retainingWallSide === 'top' || cf?.retainingWallSide === 'both'
              ? buildCurveOffsetArcPath(block, lay.outerTop - 2.2)
              : null;
          const rwBotArc =
            cf?.retainingWallSide === 'bottom' || cf?.retainingWallSide === 'both'
              ? buildCurveOffsetArcPath(block, lay.outerBottom + 2.2)
              : null;

          return (
            <g
              key={`cf-curve-${block.id}`}
              id={`cf-curve-${block.id}`}
              transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}
            >
              {[swTopArc, swBotArc].map(
                (arc, idx) =>
                  arc && (
                    <path
                      key={`csw-${idx}`}
                      d={arc.d}
                      fill="none"
                      stroke="#64748B"
                      strokeWidth={2.0}
                    />
                  ),
              )}
              {[rwTopArc, rwBotArc].map(
                (arc, idx) =>
                  arc && (
                    <path
                      key={`crw-${idx}`}
                      d={arc.d}
                      fill="none"
                      stroke="#475569"
                      strokeWidth={1.6}
                      strokeDasharray="6 1.5"
                    />
                  ),
              )}
              {[rowTopArc, rowBotArc].map(
                (arc, idx) =>
                  arc && (
                    <g key={`crow-${idx}`}>
                      <path
                        d={arc.d}
                        fill="none"
                        stroke="#DB2777"
                        strokeWidth={0.48}
                        strokeDasharray="9 2.2 1.8 2.2 1.8 2.2"
                      />
                      <text
                        x={arc.midX}
                        y={arc.midY + (idx === 0 ? -1.8 : 2.8)}
                        textAnchor="middle"
                        fill="#BE185D"
                        fontSize={1.8 * uiScale}
                        fontWeight={800}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        R/W
                      </text>
                    </g>
                  ),
              )}
              {utils.map((u) => {
                const meta = APWA_UTILITY_META[u.kind];
                const arc = buildCurveOffsetArcPath(block, u.offsetFt);
                if (!arc) return null;
                return (
                  <g key={u.id}>
                    <path d={arc.d} fill="none" stroke="#FFFFFF" strokeWidth={1.1} opacity={0.45} />
                    <path
                      d={arc.d}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={0.62}
                      strokeDasharray={meta.dashArray}
                    />
                    <rect
                      x={arc.midX - 10 * uiScale}
                      y={arc.midY - 1.5 * uiScale}
                      width={20 * uiScale}
                      height={3.0 * uiScale}
                      rx={0.7 * uiScale}
                      fill="#FFFFFF"
                      stroke={meta.color}
                      strokeWidth={0.28 * uiScale}
                      opacity={0.93}
                    />
                    <text
                      x={arc.midX}
                      y={arc.midY + 0.65 * uiScale}
                      textAnchor="middle"
                      fill={meta.color}
                      fontSize={1.6 * uiScale}
                      fontWeight={800}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {u.label.slice(0, 12)}
                    </text>
                  </g>
                );
              })}
              {poles.map((p, idx) => (
                <g key={`clp-${idx}`}>
                  {showPools && (
                    <circle
                      cx={p.isDoubleArm || p.isHighMast ? p.x : p.armEndX}
                      cy={p.isDoubleArm || p.isHighMast ? p.y : p.armEndY}
                      r={p.poolRadiusFt}
                      fill="#FEF08A"
                      opacity={0.18}
                      stroke="#FACC15"
                      strokeWidth={0.25}
                      strokeDasharray="2.5 2"
                    />
                  )}
                  {p.isHighMast ? (
                    <circle cx={p.x} cy={p.y} r={2.2} fill="#334155" stroke="#FEF08A" strokeWidth={0.5} />
                  ) : (
                    <>
                      <line x1={p.x} y1={p.y} x2={p.armEndX} y2={p.armEndY} stroke="#64748B" strokeWidth={0.5} />
                      <circle cx={p.armEndX} cy={p.armEndY} r={1.0} fill="#FEF08A" stroke="#1E293B" strokeWidth={0.22} />
                      {p.isDoubleArm && p.arm2EndX !== undefined && p.arm2EndY !== undefined && (
                        <>
                          <line x1={p.x} y1={p.y} x2={p.arm2EndX} y2={p.arm2EndY} stroke="#64748B" strokeWidth={0.5} />
                          <circle cx={p.arm2EndX} cy={p.arm2EndY} r={1.0} fill="#FEF08A" stroke="#1E293B" strokeWidth={0.22} />
                        </>
                      )}
                      <circle cx={p.x} cy={p.y} r={1.1} fill="#334155" stroke="#E2E8F0" strokeWidth={0.28} />
                    </>
                  )}
                </g>
              ))}
            </g>
          );
        }

        const isStraightLike =
          block.type !== 'intersection_4way' &&
          block.type !== 'intersection_t' &&
          block.type !== 'roundabout' &&
          block.type !== 'spui' &&
          block.type !== 'cfi';
        if (!isStraightLike) return null;

        const halfLen = (block.length || 60) / 2;
        const x0 = -halfLen;
        const x1 = halfLen;
        const len = block.length || 60;
        const lay = computeCrossSectionLayout(block.profile);
        const cf = block.civilFeatures;
        const utils = showUtilities ? block.utilities ?? [] : [];
        const poles = showLighting ? computeBlockLightingPoles(block) : [];
        const showPools = Boolean(block.lighting?.showLightPools);

        if (!cf && utils.length === 0 && poles.length === 0) return null;

        const rowPad = cf?.rowOffsetFt ?? 10;
        const rowTopY = lay.outerTop - rowPad;
        const rowBotY = lay.outerBottom + rowPad;
        const pueOff = cf?.pueOffsetFt ?? 0;

        return (
          <g
            key={`cf-${block.id}`}
            transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}
          >
            {/* 1. OPENROADS CUT / FILL EMBANKMENT SLOPE TICKS */}
            {cf?.cutFillSlopes && cf.cutFillSlopes !== 'none' && (() => {
              const tickStep = 6;
              const n = Math.max(2, Math.floor(len / tickStep));
              const isCut = cf.cutFillSlopes === 'cut';
              const slopeW = 7;
              const renderSlopeSide = (yBase: number, sign: -1 | 1, keyPrefix: string) => {
                const items = [];
                for (let i = 0; i <= n; i++) {
                  const tx = x0 + (i / n) * len;
                  const longTick = i % 2 === 0;
                  const tickLen = longTick ? slopeW : slopeW * 0.52;
                  // Cut ticks start heavy at outer top of cut; fill ticks start heavy at road edge
                  const yStart = isCut ? yBase + sign * slopeW : yBase;
                  const yEnd = isCut ? yStart - sign * tickLen : yBase + sign * tickLen;
                  items.push(
                    <line
                      key={`${keyPrefix}-${i}`}
                      x1={tx}
                      y1={yStart}
                      x2={tx}
                      y2={yEnd}
                      stroke={isCut ? '#92400E' : '#4D7C0F'}
                      strokeWidth={longTick ? 0.36 : 0.24}
                      opacity={0.72}
                    />,
                  );
                }
                return (
                  <g key={keyPrefix}>
                    <line
                      x1={x0}
                      y1={yBase + sign * slopeW}
                      x2={x1}
                      y2={yBase + sign * slopeW}
                      stroke={isCut ? '#92400E' : '#4D7C0F'}
                      strokeWidth={0.32}
                      strokeDasharray="3 1.5"
                      opacity={0.65}
                    />
                    {items}
                  </g>
                );
              };
              return (
                <g>
                  {renderSlopeSide(lay.outerTop - 1, -1, 'slope-top')}
                  {renderSlopeSide(lay.outerBottom + 1, 1, 'slope-bot')}
                </g>
              );
            })()}

            {/* 2. CROSS-ROAD DRAINAGE CULVERTS */}
            {(cf?.culvertCount ?? 0) > 0 &&
              Array.from({ length: Math.min(3, cf!.culvertCount!) }).map((_, idx) => {
                const cx = x0 + ((idx + 1) / (Math.min(3, cf!.culvertCount!) + 1)) * len;
                const yT = lay.outerTop - 4;
                const yB = lay.outerBottom + 4;
                return (
                  <g key={`culv-${idx}`} opacity={0.85}>
                    <line x1={cx - 1.4} y1={yT} x2={cx - 1.4} y2={yB} stroke="#0EA5E9" strokeWidth={0.45} strokeDasharray="3 2" />
                    <line x1={cx + 1.4} y1={yT} x2={cx + 1.4} y2={yB} stroke="#0EA5E9" strokeWidth={0.45} strokeDasharray="3 2" />
                    {/* Wingwall headwalls at both ends */}
                    <path d={`M ${cx - 3} ${yT - 2} L ${cx - 1.4} ${yT} L ${cx + 1.4} ${yT} L ${cx + 3} ${yT - 2}`} fill="none" stroke="#475569" strokeWidth={0.65} />
                    <path d={`M ${cx - 3} ${yB + 2} L ${cx - 1.4} ${yB} L ${cx + 1.4} ${yB} L ${cx + 3} ${yB + 2}`} fill="none" stroke="#475569" strokeWidth={0.65} />
                    <text
                      x={cx}
                      y={yB + 4.8}
                      textAnchor="middle"
                      fill="#0369A1"
                      fontSize={1.7 * uiScale}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      36&quot; CULV
                    </text>
                  </g>
                );
              })}

            {/* 3. ACOUSTIC SOUND / NOISE WALLS */}
            {cf?.soundWallSide && cf.soundWallSide !== 'none' && (() => {
              const renderSoundWall = (y: number, key: string) => {
                const panels = Math.max(4, Math.floor(len / 12));
                return (
                  <g key={key}>
                    <rect x={x0} y={y - 1.0} width={len} height={2.0} fill="#94A3B8" stroke="#334155" strokeWidth={0.28} />
                    {Array.from({ length: panels + 1 }).map((_, i) => {
                      const px = x0 + (i / panels) * len;
                      return <rect key={i} x={px - 0.5} y={y - 1.3} width={1.0} height={2.6} fill="#475569" />;
                    })}
                    <text
                      x={0}
                      y={y < 0 ? y - 2.3 : y + 3.4}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize={1.75 * uiScale}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      SOUND WALL
                    </text>
                  </g>
                );
              };
              return (
                <g>
                  {(cf.soundWallSide === 'top' || cf.soundWallSide === 'both') &&
                    renderSoundWall(lay.outerTop - 3.5, 'sw-top')}
                  {(cf.soundWallSide === 'bottom' || cf.soundWallSide === 'both') &&
                    renderSoundWall(lay.outerBottom + 3.5, 'sw-bot')}
                </g>
              );
            })()}

            {/* 4. CONCRETE RETAINING WALLS */}
            {cf?.retainingWallSide && cf.retainingWallSide !== 'none' && (() => {
              const renderRetWall = (y: number, sign: -1 | 1, key: string) => {
                const ribs = Math.max(4, Math.floor(len / 10));
                return (
                  <g key={key}>
                    <rect x={x0} y={y - 0.9} width={len} height={1.8} fill="#CBD5E1" stroke="#1E293B" strokeWidth={0.32} />
                    {Array.from({ length: ribs }).map((_, i) => {
                      const rx = x0 + ((i + 0.5) / ribs) * len;
                      return (
                        <line
                          key={i}
                          x1={rx}
                          y1={y + sign * 0.9}
                          x2={rx}
                          y2={y + sign * 2.6}
                          stroke="#475569"
                          strokeWidth={0.38}
                        />
                      );
                    })}
                  </g>
                );
              };
              return (
                <g>
                  {(cf.retainingWallSide === 'top' || cf.retainingWallSide === 'both') &&
                    renderRetWall(lay.outerTop - 2.2, -1, 'rw-top')}
                  {(cf.retainingWallSide === 'bottom' || cf.retainingWallSide === 'both') &&
                    renderRetWall(lay.outerBottom + 2.2, 1, 'rw-bot')}
                </g>
              );
            })()}

            {/* 5. RIGHT-OF-WAY (R/W) & PUBLIC UTILITY EASEMENT (PUE) LINES */}
            {cf?.showRowLines && (
              <g id={`row-${block.id}`}>
                {[rowTopY, rowBotY].map((ry, idx) => (
                  <g key={`rw-${idx}`}>
                    <line
                      x1={x0}
                      y1={ry}
                      x2={x1}
                      y2={ry}
                      stroke="#DB2777"
                      strokeWidth={0.48}
                      strokeDasharray="9 2.2 1.8 2.2 1.8 2.2"
                    />
                    <text
                      x={0}
                      y={ry + (idx === 0 ? -1.4 : 2.6)}
                      textAnchor="middle"
                      fill="#BE185D"
                      fontSize={1.85 * uiScale}
                      fontWeight={800}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      R/W
                    </text>
                  </g>
                ))}
                {pueOff > 0 &&
                  [rowTopY + pueOff * 0.45, rowBotY - pueOff * 0.45].map((py, idx) => (
                    <g key={`pue-${idx}`}>
                      <line
                        x1={x0}
                        y1={py}
                        x2={x1}
                        y2={py}
                        stroke="#9333EA"
                        strokeWidth={0.32}
                        strokeDasharray="4 2.5"
                        opacity={0.78}
                      />
                      <text
                        x={x0 + len * 0.25}
                        y={py + (idx === 0 ? -1.1 : 2.1)}
                        textAnchor="middle"
                        fill="#7E22CE"
                        fontSize={1.5 * uiScale}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        PUE
                      </text>
                    </g>
                  ))}
              </g>
            )}

            {/* 6. APWA SUBSURFACE UTILITY RUNS */}
            {utils.map((u) => {
              const meta = APWA_UTILITY_META[u.kind];
              const y = u.offsetFt;
              const mhCount = u.hasManholes ? Math.max(1, Math.floor(len / 80)) : 0;
              return (
                <g key={u.id}>
                  <line
                    x1={x0}
                    y1={y}
                    x2={x1}
                    y2={y}
                    stroke="#FFFFFF"
                    strokeWidth={1.1}
                    opacity={0.45}
                  />
                  <line
                    x1={x0}
                    y1={y}
                    x2={x1}
                    y2={y}
                    stroke={meta.color}
                    strokeWidth={0.62}
                    strokeDasharray={meta.dashArray}
                  />
                  {/* Inline APWA Utility Tag */}
                  <rect
                    x={-11.5 * uiScale}
                    y={y - 1.55 * uiScale}
                    width={23 * uiScale}
                    height={3.1 * uiScale}
                    rx={0.7 * uiScale}
                    fill="#FFFFFF"
                    stroke={meta.color}
                    strokeWidth={0.28 * uiScale}
                    opacity={0.93}
                  />
                  <text
                    x={0}
                    y={y + 0.65 * uiScale}
                    textAnchor="middle"
                    fill={meta.color}
                    fontSize={1.65 * uiScale}
                    fontWeight={800}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {u.label.slice(0, 14)}
                  </text>
                  {/* Manhole rings along storm/sewer runs */}
                  {Array.from({ length: mhCount }).map((_, mi) => {
                    const mx = x0 + ((mi + 0.5) / mhCount) * len;
                    return (
                      <g key={`mh-${mi}`} transform={`translate(${mx} ${y})`}>
                        <circle r={1.65} fill="#FFFFFF" stroke={meta.color} strokeWidth={0.42} />
                        <text
                          x={0}
                          y={0.45}
                          textAnchor="middle"
                          fill={meta.color}
                          fontSize={1.2}
                          fontWeight={800}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {meta.code}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* 7. AUTO-SPACED ROADWAY LIGHTING POLES & PHOTOMETRIC LIGHT POOLS */}
            {poles.map((p, idx) => (
              <g key={`lp-${idx}`} transform={`translate(${p.x} ${p.y})`}>
                {showPools && (
                  <circle
                    cx={0}
                    cy={p.isDoubleArm || p.isHighMast ? 0 : p.armDirY * p.armLenFt}
                    r={p.poolRadiusFt}
                    fill="#FEF08A"
                    opacity={0.18}
                    stroke="#FACC15"
                    strokeWidth={0.25}
                    strokeDasharray="2.5 2"
                  />
                )}
                {p.isHighMast ? (
                  <>
                    <circle r={2.2} fill="#334155" stroke="#FEF08A" strokeWidth={0.5} />
                    {[0, 60, 120, 180, 240, 300].map((a) => {
                      const ar = (a * Math.PI) / 180;
                      return (
                        <circle
                          key={a}
                          cx={Math.cos(ar) * 2.8}
                          cy={Math.sin(ar) * 2.8}
                          r={0.65}
                          fill="#FEF08A"
                          stroke="#1E293B"
                          strokeWidth={0.18}
                        />
                      );
                    })}
                  </>
                ) : p.isDoubleArm ? (
                  <>
                    <line x1={0} y1={-p.armLenFt} x2={0} y2={p.armLenFt} stroke="#64748B" strokeWidth={0.55} />
                    <ellipse cx={0} cy={-p.armLenFt} rx={1.2} ry={0.75} fill="#FEF08A" stroke="#1E293B" strokeWidth={0.22} />
                    <ellipse cx={0} cy={p.armLenFt} rx={1.2} ry={0.75} fill="#FEF08A" stroke="#1E293B" strokeWidth={0.22} />
                    <circle r={1.15} fill="#334155" stroke="#E2E8F0" strokeWidth={0.28} />
                  </>
                ) : (
                  <>
                    <line x1={0} y1={0} x2={0} y2={p.armDirY * p.armLenFt} stroke="#64748B" strokeWidth={0.5} />
                    <ellipse
                      cx={0}
                      cy={p.armDirY * p.armLenFt}
                      rx={1.25}
                      ry={0.75}
                      fill="#FEF08A"
                      stroke="#1E293B"
                      strokeWidth={0.22}
                    />
                    <circle r={1.1} fill="#334155" stroke="#E2E8F0" strokeWidth={0.28} />
                  </>
                )}
              </g>
            ))}
          </g>
        );
      })}

      {/* 8. UTAH BLUE STAKES 811 UTILITY CONFLICT WARNING BADGES */}
      {conflicts.map((c) => (
        <g key={c.id} transform={`translate(${c.worldX} ${c.worldY})`}>
          <circle r={3.2 * uiScale} fill="rgba(220, 38, 38, 0.25)" stroke="#DC2626" strokeWidth={0.5 * uiScale} />
          <rect
            x={-18 * uiScale}
            y={-7.8 * uiScale}
            width={36 * uiScale}
            height={4.2 * uiScale}
            rx={1.0 * uiScale}
            fill="#991B1B"
            stroke="#FCA5A5"
            strokeWidth={0.35 * uiScale}
          />
          <text
            x={0}
            y={-5.0 * uiScale}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={1.85 * uiScale}
            fontWeight={800}
            fontFamily="JetBrains Mono, monospace"
          >
            {`⚠ ${c.message.slice(0, 28)}`}
          </text>
        </g>
      ))}
    </g>
  );
}

/**
 * Compact Engineering Materials / Device Schedule (BOM) stamped on the sheet when `sheet.showBomTable` is enabled.
 */
export function BomScheduleOverlay({
  sheet,
  blocks,
  workZones,
  assets,
  viewBoxX,
  viewBoxY,
  viewBoxWidthFt,
  uiScale,
}: {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  workZones: WorkZoneOverlay[];
  assets: RoadsideAsset[];
  viewBoxX: number;
  viewBoxY: number;
  viewBoxWidthFt: number;
  uiScale: number;
}) {
  if (!sheet.showBomTable) return null;
  const takeoff = computeQuantityTakeoff(blocks, workZones, assets);
  const rows = takeoff.rows.slice(0, 12);
  if (rows.length === 0) return null;

  const boxW = 68 * uiScale;
  const rowH = 3.2 * uiScale;
  const headerH = 5.4 * uiScale;
  const boxH = headerH + rows.length * rowH + 2.2 * uiScale;
  const bx = viewBoxX + viewBoxWidthFt - boxW - 2.4 * uiScale;
  const by = viewBoxY + 2.4 * uiScale;

  return (
    <g id="layer-bom-schedule" transform={`translate(${bx} ${by})`} pointerEvents="none">
      <rect
        x={0}
        y={0}
        width={boxW}
        height={boxH}
        rx={1.2 * uiScale}
        fill="rgba(255,255,255,0.95)"
        stroke="#0F172A"
        strokeWidth={0.4 * uiScale}
      />
      <rect x={0} y={0} width={boxW} height={headerH} rx={1.0 * uiScale} fill="#0F172A" />
      <text
        x={2.2 * uiScale}
        y={3.5 * uiScale}
        fill="#FFFFFF"
        fontSize={2.05 * uiScale}
        fontWeight={800}
        fontFamily="Inter, sans-serif"
      >
        MATERIALS &amp; DEVICE SCHEDULE
      </text>
      {rows.map((r, i) => {
        const ry = headerH + (i + 0.72) * rowH;
        return (
          <g key={r.id}>
            {i > 0 && (
              <line
                x1={1.5 * uiScale}
                y1={headerH + i * rowH}
                x2={boxW - 1.5 * uiScale}
                y2={headerH + i * rowH}
                stroke="#E2E8F0"
                strokeWidth={0.2 * uiScale}
              />
            )}
            <text
              x={2.2 * uiScale}
              y={ry}
              fill="#1E293B"
              fontSize={1.75 * uiScale}
              fontWeight={600}
              fontFamily="Inter, sans-serif"
            >
              {r.item.slice(0, 28)}
            </text>
            <text
              x={boxW - 2.2 * uiScale}
              y={ry}
              textAnchor="end"
              fill="#0F172A"
              fontSize={1.75 * uiScale}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
            >
              {`${r.quantity} ${r.unit}`}
            </text>
          </g>
        );
      })}
    </g>
  );
}

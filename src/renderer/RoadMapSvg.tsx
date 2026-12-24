import { memo, useMemo } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { computeCrossSectionLayout } from '../engine/crossSection';
import { getBlockPorts } from '../engine/ports';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { getTextureBundle } from '../engine/textures';
import { UDOT_COLORS } from '../standards/udotMutcd';
import type {
  Connection,
  DimensionCallout,
  IntersectionLegKey,
  LayerKey,
  PortId,
  RoadBlock,
  RoadsideAsset,
  SelectionState,
  SheetSettings,
  WorkZoneOverlay,
} from '../types/road';
import { createEmptyBuckets } from './layerTypes';
import type { LayerBuckets, RenderContext } from './layerTypes';
import { BomScheduleOverlay, CorridorFeaturesLayer } from './renderCorridorFeatures';

const BLOCK_BUCKET_CACHE = new WeakMap<RoadBlock, Map<string, LayerBuckets>>();
import { renderCurveBlock } from './renderCurve';
import { EngineeringOverlaysLayer } from './renderEngineeringOverlays';
import { EngineeringSheetOverlay } from './renderEngineeringSheet';
import { renderIntersectionBlock } from './renderIntersection';
import { renderDdiBlock, renderEntranceRampBlock, renderExitRampBlock } from './renderRamps';
import { renderRoundaboutBlock } from './renderRoundabout';
import { DimensionCalloutItem, RoadsideAssetItem } from './renderSafetyAndAssets';
import {
  renderBridgeRiverBlock,
  renderCanyonRoadBlock,
  renderCfiBlock,
  renderMedianBusStationBlock,
  renderRunawayTruckRampBlock,
  renderSpuiBlock,
} from './renderSpecialBlocks';
import { renderStraightBlock } from './renderStraight';
import { renderTransition } from './renderTransition';
import { WorkZoneItem } from './renderWorkZones';
import { getRenderPalette } from './theme';

export interface RoadMapSvgProps {
  svgId?: string;
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  workZones: WorkZoneOverlay[];
  assets?: RoadsideAsset[];
  dimensions?: DimensionCallout[];
  selection?: SelectionState;
  pendingDimStart?: { x: number; y: number } | null;
  forExport?: boolean;
  includeSolutionOnExport?: boolean;
  activePortMenu?: { blockId: string; portId: PortId } | null;
  liveDragLabel?: { x: number; y: number; text: string } | null;
  onSelect?: (sel: SelectionState) => void;
  onBlockMouseDown?: (blockId: string, e: ReactMouseEvent) => void;
  onBlockContextMenu?: (blockId: string, e: ReactMouseEvent) => void;
  onBlockResizeMouseDown?: (blockId: string, edge: 'west' | 'east', e: ReactMouseEvent) => void;
  onTurnPocketResizeMouseDown?: (blockId: string, legKey: IntersectionLegKey, e: ReactMouseEvent) => void;
  onIntersectionSkewMouseDown?: (blockId: string, e: ReactMouseEvent) => void;
  onCurbRadiusMouseDown?: (blockId: string, e: ReactMouseEvent) => void;
  onPortAddClick?: (blockId: string, portId: PortId, e: ReactMouseEvent) => void;
  onDrivewayMouseDown?: (blockId: string, drivewayId: string, e: ReactMouseEvent) => void;
  onWorkZoneMouseDown?: (wzId: string, e: ReactMouseEvent) => void;
  onAssetMouseDown?: (assetId: string, e: ReactMouseEvent) => void;
  onCanvasWorldClick?: (worldX: number, worldY: number, e: ReactMouseEvent) => void;
}

function RoadMapSvgImpl({
  svgId,
  sheet,
  blocks,
  connections,
  workZones,
  assets = [],
  dimensions = [],
  selection = null,
  pendingDimStart = null,
  forExport = false,
  includeSolutionOnExport = false,
  activePortMenu = null,
  liveDragLabel = null,
  onSelect,
  onBlockMouseDown,
  onBlockContextMenu,
  onBlockResizeMouseDown,
  onTurnPocketResizeMouseDown,
  onIntersectionSkewMouseDown,
  onCurbRadiusMouseDown,
  onPortAddClick,
  onDrivewayMouseDown,
  onWorkZoneMouseDown,
  onAssetMouseDown,
  onCanvasWorldClick,
}: RoadMapSvgProps) {
  const eff = useMemo(
    () => computeEffectiveSheetScale(sheet, blocks, workZones, assets, dimensions),
    [sheet, blocks, workZones, assets, dimensions],
  );
  const selConnId = selection?.type === 'connection' ? selection.id : null;
  const {
    viewBoxX,
    viewBoxY,
    viewBoxWidthFt,
    viewBoxHeightFt,
    effectiveInchesPerFoot,
    effectiveFeetPerInch,
    effectiveLaneWidthIn,
  } = eff;

  const palette = useMemo(() => getRenderPalette(sheet.visualStyle), [sheet.visualStyle]);
  const textures = sheet.visualStyle === 'textured' ? getTextureBundle() : null;

  const vis = (layer: LayerKey) => sheet.layerVisibility?.[layer] !== false;

  const {
    standardsProfile,
    defaultDwsColor,
    scaleMode,
    showBreakIndicators,
    showRealDistanceCallouts,
  } = sheet;

  const buckets = useMemo(() => {
    const buckets = createEmptyBuckets();
    const ctx: RenderContext = {
      standardsProfile,
      defaultDwsColor,
      scaleMode,
      showBreakIndicators,
      showRealDistanceCallouts,
      forExport,
    };
    const cacheKey = `${palette.style}|${ctx.standardsProfile}|${ctx.defaultDwsColor}|${ctx.scaleMode}|${ctx.showBreakIndicators ? 1 : 0}|${ctx.showRealDistanceCallouts ? 1 : 0}|${forExport ? 1 : 0}`;

    const blockMap = new Map<string, RoadBlock>(blocks.map((b) => [b.id, b]));

    // 1. Render all transitions
    for (const conn of connections) {
      renderTransition(
        conn,
        blockMap,
        palette,
        buckets,
        ctx,
        selConnId === conn.id,
        onSelect ? () => onSelect({ type: 'connection', id: conn.id }) : undefined,
      );
    }

    // 2. Render all blocks using per-block WeakMap cache (untouched blocks skip full SVG rebuild!)
    for (const block of blocks) {
      let byKey = BLOCK_BUCKET_CACHE.get(block);
      let cached = byKey?.get(cacheKey);
      if (!cached) {
        cached = createEmptyBuckets();
        switch (block.type) {
          case 'urban_street':
          case 'rural_highway':
          case 'rural_passing_lane':
          case 'interstate':
          case 'trail_crossing':
            renderStraightBlock(block, palette, cached, ctx);
            break;
          case 'intersection_4way':
          case 'intersection_t':
            renderIntersectionBlock(block, palette, cached, ctx);
            break;
          case 'roundabout':
            renderRoundaboutBlock(block, palette, cached, ctx);
            break;
          case 'exit_ramp':
            renderExitRampBlock(block, palette, cached);
            break;
          case 'entrance_ramp':
            renderEntranceRampBlock(block, palette, cached);
            break;
          case 'ddi':
            renderDdiBlock(block, palette, cached, ctx);
            break;
          case 'spui':
            renderSpuiBlock(block, palette, cached, ctx);
            break;
          case 'cfi':
            renderCfiBlock(block, palette, cached, ctx);
            break;
          case 'bridge_river':
            renderBridgeRiverBlock(block, palette, cached);
            break;
          case 'runaway_truck_ramp':
            renderRunawayTruckRampBlock(block, palette, cached);
            break;
          case 'canyon_road':
            renderCanyonRoadBlock(block, palette, cached);
            break;
          case 'median_bus_station':
            renderMedianBusStationBlock(block, palette, cached, ctx);
            break;
          case 'curve':
            renderCurveBlock(block, palette, cached);
            break;
        }
        if (!byKey) {
          byKey = new Map();
          BLOCK_BUCKET_CACHE.set(block, byKey);
        }
        byKey.set(cacheKey, cached);
      }
      buckets.landscape.push(...cached.landscape);
      buckets.asphalt.push(...cached.asphalt);
      buckets.curbs.push(...cached.curbs);
      buckets.colored.push(...cached.colored);
      buckets.rail.push(...cached.rail);
      buckets.markings.push(...cached.markings);
      buckets.ramps.push(...cached.ramps);
      buckets.annotations.push(...cached.annotations);
    }

    return buckets;
  }, [
    blocks,
    connections,
    standardsProfile,
    defaultDwsColor,
    scaleMode,
    showBreakIndicators,
    showRealDistanceCallouts,
    palette,
    selConnId,
    onSelect,
    forExport,
  ]);

  const occupiedPorts = new Set<string>();
  for (const c of connections) {
    occupiedPorts.add(`${c.fromBlockId}:${c.fromPortId}`);
    occupiedPorts.add(`${c.toBlockId}:${c.toPortId}`);
  }

  // Scale-adaptive station ticks & HUD annotations so Fit-to-Page on 1500 ft corridors stays crisp!
  const uiScale = Math.max(0.75, Math.min(3.4, viewBoxWidthFt / 345.6));
  const stationInterval =
    viewBoxWidthFt > 1200 ? 200 : viewBoxWidthFt > 600 ? 100 : sheet.stationIntervalFt || 50;
  const stationCount = Math.floor(viewBoxWidthFt / stationInterval);

  const scaleFt =
    effectiveFeetPerInch <= 6 ? 12 : effectiveFeetPerInch <= 14 ? 25 : effectiveFeetPerInch <= 30 ? 50 : 100;
  const scaleBarIn = scaleFt * effectiveInchesPerFoot;

  const sbX = viewBoxX + 5 * uiScale;
  const sbY = viewBoxY + viewBoxHeightFt - 6.5 * uiScale;
  const tbW = 94 * uiScale;
  const tbH = 8.4 * uiScale;
  const tbX = viewBoxX + viewBoxWidthFt - tbW - 3 * uiScale;
  const tbY = viewBoxY + viewBoxHeightFt - tbH - 2.2 * uiScale;

  const fmtSize =
    sheet.displayUnit === 'ft'
      ? `${(sheet.widthIn / 12).toFixed(sheet.widthIn % 12 === 0 ? 0 : 1)} ft × ${(sheet.heightIn / 12).toFixed(sheet.heightIn % 12 === 0 ? 0 : 1)} ft`
      : `${sheet.widthIn.toFixed(sheet.widthIn % 1 === 0 ? 0 : 1)}" × ${sheet.heightIn.toFixed(sheet.heightIn % 1 === 0 ? 0 : 1)}"`;

  const modeBadge =
    sheet.scaleMode === 'real_life'
      ? 'REAL-LIFE 1:1'
      : sheet.scaleMode === 'fit_to_page'
        ? 'FIT TO PAGE'
        : 'TABLETOP SCALE';

  const fieldAssets = assets.filter((a) => !a.isSolutionDevice);
  const solutionAssets = assets.filter((a) => a.isSolutionDevice);
  const renderSolution = (forExport ? includeSolutionOnExport : sheet.showSolutionOverlay) && vis('solution');

  const selectedIds = new Set<string>();
  if (selection?.type === 'block') {
    selectedIds.add(selection.id);
    for (const ex of selection.extraIds ?? []) selectedIds.add(ex);
  }

  return (
    <svg
      id={svgId}
      xmlns="http://www.w3.org/2000/svg"
      width={`${sheet.widthIn}in`}
      height={`${sheet.heightIn}in`}
      viewBox={`${viewBoxX} ${viewBoxY} ${viewBoxWidthFt} ${viewBoxHeightFt}`}
      onClick={(e) => {
        if (forExport) return;
        if (onCanvasWorldClick) {
          const svg = e.currentTarget;
          const rect = svg.getBoundingClientRect();
          const wx = viewBoxX + ((e.clientX - rect.left) / rect.width) * viewBoxWidthFt;
          const wy = viewBoxY + ((e.clientY - rect.top) / rect.height) * viewBoxHeightFt;
          onCanvasWorldClick(wx, wy, e);
          return;
        }
        onSelect?.(null);
      }}
    >
      <defs>
        {textures && (
          <>
            <pattern id="pat-asphalt" width="18" height="18" patternUnits="userSpaceOnUse">
              <image href={textures.asphalt} width="18" height="18" />
            </pattern>
            <pattern id="pat-asphalt-dark" width="18" height="18" patternUnits="userSpaceOnUse">
              <image href={textures.asphaltDark} width="18" height="18" />
            </pattern>
            <pattern id="pat-concrete" width="20" height="20" patternUnits="userSpaceOnUse">
              <image href={textures.concrete} width="20" height="20" />
            </pattern>
            <pattern id="pat-grass" width="22" height="22" patternUnits="userSpaceOnUse">
              <image href={textures.grass} width="22" height="22" />
            </pattern>
            <pattern id="pat-apron" width="8" height="8" patternUnits="userSpaceOnUse">
              <image href={textures.apronBrick} width="8" height="8" />
            </pattern>
            <pattern id="pat-water" width="26" height="26" patternUnits="userSpaceOnUse">
              <image href={textures.water} width="26" height="26" />
            </pattern>
            <pattern id="pat-rock" width="24" height="24" patternUnits="userSpaceOnUse">
              <image href={textures.rock} width="24" height="24" />
            </pattern>
            <pattern id="pat-gravel" width="14" height="14" patternUnits="userSpaceOnUse">
              <image href={textures.gravel} width="14" height="14" />
            </pattern>
          </>
        )}
        <pattern
          id="pat-workzone-hatch"
          width="4"
          height="4"
          patternTransform="rotate(45)"
          patternUnits="userSpaceOnUse"
        >
          <line x1="0" y1="0" x2="0" y2="4" stroke={UDOT_COLORS.workZoneOrange} strokeWidth="1.2" opacity="0.5" />
        </pattern>
      </defs>

      {/* LAYER 1: Landscape, Rivers, Canyon Walls */}
      {vis('landscape') && (
        <g id="layer-landscape">
          <rect x={viewBoxX} y={viewBoxY} width={viewBoxWidthFt} height={viewBoxHeightFt} fill={palette.bg} />
          {buckets.landscape}
        </g>
      )}

      {/* LAYER 2: Asphalt Pavement & Shoulders */}
      {vis('asphalt') && <g id="layer-asphalt">{buckets.asphalt}</g>}

      {/* LAYER 3: Curbs, Sidewalks, Medians, Parapets, Barriers, Bus Stops */}
      {vis('curbs') && <g id="layer-curbs-sidewalks">{buckets.curbs}</g>}

      {/* LAYER 4: Colored Pavement (Green Bike Lanes, Red Bus Lanes & BRT Crossovers) */}
      {vis('colored') && <g id="layer-colored-pavement">{buckets.colored}</g>}

      {/* LAYER 5: Light Rail Trackway & Dynamic Envelope */}
      {vis('rail') && <g id="layer-light-rail">{buckets.rail}</g>}

      {/* LAYER 6: MUTCD / UDOT Pavement Markings, Arrows, Crosswalks, Gores */}
      {vis('markings') && <g id="layer-markings">{buckets.markings}</g>}

      {/* LAYER 7: PROWAG / UDOT Pedestrian Curb Ramps & Truncated-Dome DWS Pads */}
      {vis('ramps') && <g id="layer-ramps-dws">{buckets.ramps}</g>}

      {/* LAYER 8: Roadside Safety Hardware & Field Utility Assets */}
      {sheet.showRoadsideAssets && vis('assets') && (
        <g id="layer-roadside-assets">
          {fieldAssets.map((asset) => (
            <RoadsideAssetItem
              key={asset.id}
              asset={asset}
              isSelected={selection?.type === 'asset' && selection.id === asset.id}
              forExport={forExport}
              onMouseDown={
                onAssetMouseDown
                  ? (e) => {
                      e.stopPropagation();
                      onAssetMouseDown(asset.id, e);
                    }
                  : undefined
              }
            />
          ))}
        </g>
      )}

      {/* LAYER 9: Work Zone Overlays */}
      {sheet.showWorkZones && vis('workZones') && (
        <g id="layer-work-zones">
          {workZones.map((wz) => (
            <WorkZoneItem
              key={wz.id}
              wz={wz}
              isSelected={selection?.type === 'workzone' && selection.id === wz.id}
              forExport={forExport}
              onMouseDown={
                onWorkZoneMouseDown
                  ? (e) => {
                      e.stopPropagation();
                      onWorkZoneMouseDown(wz.id, e);
                    }
                  : undefined
              }
            />
          ))}
        </g>
      )}

      {/* LAYER 10: Instructor Solution Overlay (Cones, Arrow Boards, Signs, Temp Ramps) */}
      {renderSolution && (
        <g id="layer-solution-ttc">
          {solutionAssets.map((asset) => (
            <RoadsideAssetItem
              key={asset.id}
              asset={asset}
              isSelected={selection?.type === 'asset' && selection.id === asset.id}
              forExport={forExport}
              onMouseDown={
                onAssetMouseDown
                  ? (e) => {
                      e.stopPropagation();
                      onAssetMouseDown(asset.id, e);
                    }
                  : undefined
              }
            />
          ))}
        </g>
      )}

      {/* LAYER 11: CAD Dimension Callouts */}
      {sheet.showDimensions && vis('dimensions') && (
        <g id="layer-dimensions">
          {dimensions.map((d) => (
            <DimensionCalloutItem
              key={d.id}
              dim={d}
              isSelected={selection?.type === 'dimension' && selection.id === d.id}
              forExport={forExport}
              onClick={() => onSelect?.({ type: 'dimension', id: d.id })}
            />
          ))}
          {!forExport && pendingDimStart && (
            <circle cx={pendingDimStart.x} cy={pendingDimStart.y} r={1.6 * uiScale} fill="#D81B60" stroke="#FFFFFF" strokeWidth={0.4 * uiScale} />
          )}
        </g>
      )}

      {/* LAYER 12: Annotations, Station Ticks, Calibrated Scale Bar, Scenario Title Block */}
      {vis('annotations') && (
        <g id="layer-annotations">
          {buckets.annotations}

          {sheet.showStationTicks && (
            <g>
              {Array.from({ length: stationCount + 1 }).map((_, i) => {
                const distFromLeft = i * stationInterval;
                const sx = viewBoxX + distFromLeft;
                const label = `${Math.floor(distFromLeft / 100)}+${String(Math.round(distFromLeft % 100)).padStart(2, '0')}`;
                const tx = Math.min(viewBoxX + viewBoxWidthFt - 10 * uiScale, sx + 0.6 * uiScale);
                return (
                  <g key={i}>
                    <line
                      x1={sx}
                      y1={viewBoxY}
                      x2={sx}
                      y2={viewBoxY + 2.4 * uiScale}
                      stroke="#1A2230"
                      strokeWidth={0.32 * uiScale}
                      opacity={0.8}
                    />
                    <rect
                      x={tx - 0.5 * uiScale}
                      y={viewBoxY + 1.8 * uiScale}
                      width={7.6 * uiScale}
                      height={3.0 * uiScale}
                      rx={0.5 * uiScale}
                      fill="rgba(255,255,255,0.86)"
                    />
                    <text
                      x={tx + 3.3 * uiScale}
                      y={viewBoxY + 3.35 * uiScale}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#1A2230"
                      fontSize={1.75 * uiScale}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={700}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Graphic Scale Bar (calibrated to exact effective printed scale!) */}
          {!palette.isEngineering && sheet.showScaleBar && (
            <g transform={`translate(${sbX} ${sbY})`}>
              <rect
                x={-1.5 * uiScale}
                y={-3.4 * uiScale}
                width={scaleFt + 26 * uiScale}
                height={7.2 * uiScale}
                rx={0.8 * uiScale}
                fill="rgba(255,255,255,0.94)"
                stroke="#4A5568"
                strokeWidth={0.25 * uiScale}
              />
              <rect x={0} y={0} width={scaleFt / 2} height={1.4 * uiScale} fill="#1A2230" />
              <rect
                x={scaleFt / 2}
                y={0}
                width={scaleFt / 2}
                height={1.4 * uiScale}
                fill="#FFFFFF"
                stroke="#1A2230"
                strokeWidth={0.22 * uiScale}
              />
              <text x={0} y={-1.2 * uiScale} fill="#1A2230" fontSize={1.65 * uiScale} fontFamily="JetBrains Mono, monospace" fontWeight={700}>
                0
              </text>
              <text
                x={scaleFt}
                y={-1.2 * uiScale}
                textAnchor="end"
                fill="#1A2230"
                fontSize={1.65 * uiScale}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={700}
              >
                {scaleFt} ft ({scaleBarIn.toFixed(scaleBarIn >= 10 ? 1 : 2)} in)
              </text>
              <text
                x={scaleFt + 2 * uiScale}
                y={1.1 * uiScale}
                fill="#4A5568"
                fontSize={1.5 * uiScale}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                12&apos; LANE = {effectiveLaneWidthIn.toFixed(2)}&quot;
              </text>
            </g>
          )}

          {/* Scenario Title Block (replaced by full CAD Title Block in Engineering Drawing mode) */}
          {!palette.isEngineering && sheet.showTitleBlock && (
            <g transform={`translate(${tbX} ${tbY})`}>
              <rect
                x={0}
                y={0}
                width={tbW}
                height={tbH}
                rx={0.8 * uiScale}
                fill="rgba(255,255,255,0.95)"
                stroke="#1A2230"
                strokeWidth={0.35 * uiScale}
              />
              <rect x={0} y={0} width={1.5 * uiScale} height={tbH} fill="#D95F02" rx={0.3 * uiScale} />
              <text
                x={3.2 * uiScale}
                y={2.9 * uiScale}
                fill="#1A2230"
                fontSize={2.35 * uiScale}
                fontWeight={800}
                fontFamily="Inter, Arial, sans-serif"
              >
                {sheet.title}
              </text>
              <text
                x={3.2 * uiScale}
                y={5.35 * uiScale}
                fill="#4A5568"
                fontSize={1.45 * uiScale}
                fontFamily="Inter, Arial, sans-serif"
                fontWeight={500}
              >
                {sheet.subtitle}
              </text>
              <text
                x={3.2 * uiScale}
                y={7.35 * uiScale}
                fill="#64748B"
                fontSize={1.35 * uiScale}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {sheet.standardsProfile === 'udot' ? 'UDOT / UTAH MUTCD' : 'FHWA MUTCD 11TH'} · {modeBadge} · {fmtSize} · {eff.engineeringScaleLabel}
              </text>
            </g>
          )}

          {/* Sheet border (replaced by double-line CAD border in Engineering mode) */}
          {!palette.isEngineering && (
            <rect
              x={viewBoxX + 0.2 * uiScale}
              y={viewBoxY + 0.2 * uiScale}
              width={viewBoxWidthFt - 0.4 * uiScale}
              height={viewBoxHeightFt - 0.4 * uiScale}
              fill="none"
              stroke={palette.isTextured ? 'rgba(26,34,48,0.4)' : '#94A3B8'}
              strokeWidth={0.35 * uiScale}
            />
          )}
        </g>
      )}

      {/* PHASE 3 OPENROADS CORRIDOR FEATURES: Utilities, Lighting, R/W, Walls, Cut/Fill, 811 Conflicts */}
      <CorridorFeaturesLayer
        sheet={sheet}
        blocks={blocks}
        workZones={workZones}
        uiScale={uiScale}
      />

      {/* PHASE 2 ENGINEERING OVERLAYS: Corridor Centerline Stationing, DM 9.1 QA & AASHTO Swept Paths */}
      <EngineeringOverlaysLayer
        sheet={palette.isEngineering ? { ...sheet, showStationTicks: true } : sheet}
        blocks={blocks}
        connections={connections}
        uiScale={uiScale}
      />

      {/* PHASE 6: UDOT-STYLE ROAD ENGINEERING PLAN SHEET FRAME, AUTO-CALLOUTS & TITLE BLOCK */}
      {palette.isEngineering && (
        <EngineeringSheetOverlay
          sheet={sheet}
          blocks={blocks}
          viewBoxX={viewBoxX}
          viewBoxY={viewBoxY}
          viewBoxWidthFt={viewBoxWidthFt}
          viewBoxHeightFt={viewBoxHeightFt}
          effectiveFeetPerInch={effectiveFeetPerInch}
        />
      )}

      {/* PHASE 3 MATERIALS / DEVICE SCHEDULE (BOM) STAMP */}
      <BomScheduleOverlay
        sheet={sheet}
        blocks={blocks}
        workZones={workZones}
        assets={assets}
        viewBoxX={viewBoxX}
        viewBoxY={viewBoxY}
        viewBoxWidthFt={viewBoxWidthFt}
        uiScale={uiScale}
      />

      {/* INTERACTIVE HIT, MULTI-SELECT & DIRECT RESIZE/DRIVEWAY HANDLES (never included in exports!) */}
      {!forExport && (
        <g id="interactive-ui-layer">
          {blocks.map((block) => {
            const isSel = selectedIds.has(block.id);
            const isPrimarySel = selection?.type === 'block' && selection.id === block.id;
            const hitH =
              block.type === 'intersection_4way' ||
              block.type === 'roundabout' ||
              block.type === 'spui' ||
              block.type === 'cfi'
                ? block.length
                : 48;
            const ports = getBlockPorts(block);
            const lay = isPrimarySel ? computeCrossSectionLayout(block.profile) : null;

            return (
              <g key={`hit-${block.id}`}>
                <g
                  transform={`translate(${block.x} ${block.y}) rotate(${block.rotation || 0})`}
                  className="road-block-hit"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onBlockMouseDown?.(block.id, e);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onBlockContextMenu?.(block.id, e);
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <rect
                    x={-block.length / 2}
                    y={-hitH / 2}
                    width={block.length}
                    height={hitH}
                    fill="transparent"
                    stroke={isSel ? '#2563EB' : 'transparent'}
                    strokeWidth={isSel ? 0.65 * uiScale : 0}
                    strokeDasharray={isSel ? `${2.5 * uiScale} ${1.5 * uiScale}` : undefined}
                    rx={1.5}
                  />
                  {isSel && (
                    <text
                      x={0}
                      y={-hitH / 2 - 2.2 * uiScale}
                      textAnchor="middle"
                      fill="#1D4ED8"
                      fontSize={2.3 * uiScale}
                      fontWeight={700}
                      fontFamily="Inter, Arial, sans-serif"
                    >
                      {block.label}
                    </text>
                  )}

                  {/* Direct Endpoint Length Stretch Handles on Primary Selected Block */}
                  {isPrimarySel && onBlockResizeMouseDown && (
                    <>
                      <rect
                        x={-block.length / 2 - 1.4 * uiScale}
                        y={-4.5 * uiScale}
                        width={2.8 * uiScale}
                        height={9 * uiScale}
                        rx={0.8 * uiScale}
                        fill="#FFFFFF"
                        stroke="#2563EB"
                        strokeWidth={0.55 * uiScale}
                        style={{ cursor: 'ew-resize' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          onBlockResizeMouseDown(block.id, 'west', e);
                        }}
                      />
                      <rect
                        x={block.length / 2 - 1.4 * uiScale}
                        y={-4.5 * uiScale}
                        width={2.8 * uiScale}
                        height={9 * uiScale}
                        rx={0.8 * uiScale}
                        fill="#FFFFFF"
                        stroke="#2563EB"
                        strokeWidth={0.55 * uiScale}
                        style={{ cursor: 'ew-resize' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          onBlockResizeMouseDown(block.id, 'east', e);
                        }}
                      />
                    </>
                  )}

                  {/* Direct Driveway Drag Handles along the curb */}
                  {isPrimarySel &&
                    lay &&
                    onDrivewayMouseDown &&
                    (block.driveways ?? []).map((dw) => {
                      const dwX = -block.length / 2 + dw.offsetRatio * block.length;
                      const dwY = dw.side === 'top' ? lay.outerTop - 2.5 : lay.outerBottom + 2.5;
                      return (
                        <circle
                          key={`dwh-${dw.id}`}
                          cx={dwX}
                          cy={dwY}
                          r={2.2 * uiScale}
                          fill="#D95F02"
                          stroke="#FFFFFF"
                          strokeWidth={0.5 * uiScale}
                          style={{ cursor: 'ew-resize' }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            onDrivewayMouseDown(block.id, dw.id, e);
                          }}
                        />
                      );
                    })}
                  {/* Direct Turn-Pocket Storage Grips on Primary Selected Intersection */}
                  {isPrimarySel &&
                    onTurnPocketResizeMouseDown &&
                    (block.type === 'intersection_4way' || block.type === 'intersection_t') &&
                    (['west', 'east', 'north', 'south'] as IntersectionLegKey[]).map((legKey) => {
                      const leg = block.legs?.[legKey];
                      if (!leg || !leg.enabled) return null;
                      if ((leg.leftTurnLanes || 0) <= 0 && (leg.rightTurnLanes || 0) <= 0) return null;
                      const half = block.length / 2;
                      const skew = (block.skewAngleDeg ?? 90) - 90;
                      const baseAng =
                        legKey === 'west'
                          ? 0
                          : legKey === 'east'
                            ? 180
                            : legKey === 'north'
                              ? 90 + skew
                              : 270 + skew;
                      const storage = Math.min(Math.max(18, leg.turnBayLengthFt ?? 36), Math.max(20, half - 18));
                      // Place amber diamond grip at upstream end of turn pocket storage
                      const localX = -Math.min(half - 6, storage + 22);
                      const localY = leg.rightTurnLanes > 0 ? 18 : 4;
                      const s = 2.1 * uiScale;
                      return (
                        <g
                          key={`tp-grip-${block.id}-${legKey}`}
                          transform={`rotate(${baseAng}) translate(${localX} ${localY})`}
                          style={{ cursor: 'ew-resize' }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            onTurnPocketResizeMouseDown(block.id, legKey, e);
                          }}
                        >
                          <title>{`Drag to adjust ${legKey} turn-pocket storage length (${Math.round(leg.turnBayLengthFt ?? 36)} ft)`}</title>
                          <polygon
                            points={`0,${-s} ${s},0 0,${s} ${-s},0`}
                            fill="#F59E0B"
                            stroke="#FFFFFF"
                            strokeWidth={0.45 * uiScale}
                          />
                        </g>
                      );
                    })}

                  {/* Direct Approach Skew Grip (Cyan) on Primary Selected Intersection */}
                  {isPrimarySel &&
                    onIntersectionSkewMouseDown &&
                    (block.type === 'intersection_4way' || block.type === 'intersection_t') && (() => {
                      const skew = (block.skewAngleDeg ?? 90) - 90;
                      const rad = ((270 + skew) * Math.PI) / 180;
                      const dist = block.length * 0.36;
                      const gx = Math.cos(rad) * dist;
                      const gy = Math.sin(rad) * dist;
                      return (
                        <g
                          key={`skew-grip-${block.id}`}
                          transform={`translate(${gx} ${gy})`}
                          style={{ cursor: 'grab' }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            onIntersectionSkewMouseDown(block.id, e);
                          }}
                        >
                          <title>{`Drag to skew cross-street angle (${Math.round(block.skewAngleDeg ?? 90)}°)`}</title>
                          <circle
                            r={2.3 * uiScale}
                            fill="#06B6D4"
                            stroke="#FFFFFF"
                            strokeWidth={0.5 * uiScale}
                          />
                          <circle r={0.7 * uiScale} fill="#FFFFFF" />
                        </g>
                      );
                    })()}

                  {/* Direct Corner Curb-Radius Grip (Emerald) on Primary Selected Intersection */}
                  {isPrimarySel &&
                    onCurbRadiusMouseDown &&
                    (block.type === 'intersection_4way' || block.type === 'intersection_t') && (() => {
                      const rFt = block.legs?.west?.curbRadiusFt ?? 14;
                      const offset = Math.min(block.length * 0.36, 22 + rFt * 0.35);
                      return (
                        <g
                          key={`rad-grip-${block.id}`}
                          transform={`translate(${-offset} ${offset})`}
                          style={{ cursor: 'nwse-resize' }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            onCurbRadiusMouseDown(block.id, e);
                          }}
                        >
                          <title>{`Drag to adjust corner curb radius (R = ${Math.round(rFt)} ft)`}</title>
                          <rect
                            x={-1.9 * uiScale}
                            y={-1.9 * uiScale}
                            width={3.8 * uiScale}
                            height={3.8 * uiScale}
                            rx={0.9 * uiScale}
                            fill="#10B981"
                            stroke="#FFFFFF"
                            strokeWidth={0.5 * uiScale}
                          />
                        </g>
                      );
                    })()}
                </g>

                {/* Interactive "+" Port Extension Buttons on open ports */}
                {ports.map((p) => {
                  const isConn = occupiedPorts.has(`${p.blockId}:${p.portId}`);
                  if (isConn) return null;
                  const isMenuOpen =
                    activePortMenu?.blockId === p.blockId && activePortMenu?.portId === p.portId;
                  const rad = (p.angleDeg * Math.PI) / 180;
                  const btnOffset = (isSel || isMenuOpen ? 5.2 : 3.2) * uiScale;
                  const bx = p.x + Math.cos(rad) * btnOffset;
                  const by = p.y + Math.sin(rad) * btnOffset;
                  const r = (isSel || isMenuOpen ? 3.2 : 2.1) * uiScale;
                  const plus = r * 0.52;
                  return (
                    <g
                      key={`pt-${p.blockId}-${p.portId}`}
                      className="port-add-btn"
                      style={{ cursor: onPortAddClick ? 'pointer' : 'default' }}
                      onMouseDown={(e) => {
                        if (onPortAddClick) e.stopPropagation();
                      }}
                      onClick={(e) => {
                        if (!onPortAddClick) return;
                        e.stopPropagation();
                        onPortAddClick(p.blockId, p.portId, e);
                      }}
                    >
                      <title>{`Extend road from ${p.portId} port (+)`}</title>
                      {/* Connector stem from port edge to + button */}
                      <line
                        x1={p.x}
                        y1={p.y}
                        x2={bx}
                        y2={by}
                        stroke={isMenuOpen ? '#1D4ED8' : isSel ? '#2563EB' : 'rgba(217, 95, 2, 0.55)'}
                        strokeWidth={0.45 * uiScale}
                        strokeDasharray={`${0.9 * uiScale} ${0.7 * uiScale}`}
                      />
                      {/* Anchor dot right on the port seam */}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={0.85 * uiScale}
                        fill={isMenuOpen || isSel ? '#2563EB' : '#D95F02'}
                      />
                      {/* Clickable + badge */}
                      <circle
                        cx={bx}
                        cy={by}
                        r={r}
                        fill={isMenuOpen ? '#1D4ED8' : isSel ? '#2563EB' : 'rgba(37, 99, 235, 0.78)'}
                        stroke="#FFFFFF"
                        strokeWidth={0.5 * uiScale}
                      />
                      <line
                        x1={bx - plus}
                        y1={by}
                        x2={bx + plus}
                        y2={by}
                        stroke="#FFFFFF"
                        strokeWidth={0.62 * uiScale}
                        strokeLinecap="round"
                      />
                      <line
                        x1={bx}
                        y1={by - plus}
                        x2={bx}
                        y2={by + plus}
                        stroke="#FFFFFF"
                        strokeWidth={0.62 * uiScale}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Live engineering readout pill while dragging length or turn-pocket grips */}
          {liveDragLabel && (
            <g transform={`translate(${liveDragLabel.x} ${liveDragLabel.y})`} pointerEvents="none">
              <rect
                x={-15 * uiScale}
                y={-3.6 * uiScale}
                width={30 * uiScale}
                height={7.2 * uiScale}
                rx={2 * uiScale}
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth={0.4 * uiScale}
                opacity={0.94}
              />
              <text
                x={0}
                y={1.0 * uiScale}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={2.6 * uiScale}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
              >
                {liveDragLabel.text}
              </text>
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

export const RoadMapSvg = memo(RoadMapSvgImpl);

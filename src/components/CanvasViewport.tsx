import { AlignCenter, Bookmark, Copy, Maximize2, Minus, Plus, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPortExtensionOptionsForBlock } from '../engine/corridorBuilder';
import type { PortExtensionOptionId } from '../engine/corridorBuilder';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { RoadMapSvg } from '../renderer/RoadMapSvg';
import type {
  BlockType,
  Connection,
  DimensionCallout,
  EntranceRampType,
  ExitRampType,
  IntersectionLegKey,
  PortId,
  RoadBlock,
  RoadsideAsset,
  RoadsideAssetKind,
  SelectionState,
  SheetSettings,
  WorkZoneKind,
  WorkZoneOverlay,
} from '../types/road';

interface CanvasViewportProps {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  workZones: WorkZoneOverlay[];
  assets: RoadsideAsset[];
  dimensions: DimensionCallout[];
  selection: SelectionState;
  dimToolActive: boolean;
  pendingDimStart: { x: number; y: number } | null;
  onSelect: (sel: SelectionState) => void;
  onMoveBlocks: (ids: string[], dx: number, dy: number, commit?: boolean) => void;
  onResizeBlock: (blockId: string, newLength: number, commit?: boolean) => void;
  onResizeTurnPocket: (blockId: string, legKey: IntersectionLegKey, newBayLengthFt: number, commit?: boolean) => void;
  onSkewIntersection: (blockId: string, newSkewDeg: number, commit?: boolean) => void;
  onCurbRadiusIntersection: (blockId: string, newRadiusFt: number, commit?: boolean) => void;
  onExtendPort: (blockId: string, portId: PortId, optionId: PortExtensionOptionId) => void;
  onMoveDriveway: (blockId: string, drivewayId: string, newOffsetRatio: number) => void;
  onMoveWorkZone: (wzId: string, x: number, y: number, commit?: boolean) => void;
  onMoveAsset: (assetId: string, x: number, y: number, commit?: boolean) => void;
  onCanvasWorldClick: (worldX: number, worldY: number) => void;
  onCenterNetwork: () => void;
  onAutoSizeSheet: (widthIn: number, heightIn: number) => void;
  onSwitchFitToPage: () => void;
  onDuplicateBlock: (blockId: string) => void;
  onRotateBlock: (blockId: string) => void;
  onSaveCustomBlock: (blockId: string) => void;
  onDeleteBlock: (blockId: string) => void;
  onDropPaletteItem: (
    payload: {
      blockType?: BlockType;
      exitRampDesign?: ExitRampType;
      entranceRampDesign?: EntranceRampType;
      workZoneKind?: WorkZoneKind;
      assetKind?: RoadsideAssetKind;
    },
    worldX: number,
    worldY: number,
  ) => void;
  onFitRequestRef?: React.MutableRefObject<(() => void) | null>;
  quickActionBar?: React.ReactNode;
}

const BASE_PX_PER_INCH = 16;

export function CanvasViewport({
  sheet,
  blocks,
  connections,
  workZones,
  assets,
  dimensions,
  selection,
  dimToolActive,
  pendingDimStart,
  onSelect,
  onMoveBlocks,
  onResizeBlock,
  onResizeTurnPocket,
  onSkewIntersection,
  onCurbRadiusIntersection,
  onExtendPort,
  onMoveDriveway,
  onMoveWorkZone,
  onMoveAsset,
  onCanvasWorldClick,
  onCenterNetwork,
  onAutoSizeSheet,
  onSwitchFitToPage,
  onDuplicateBlock,
  onRotateBlock,
  onSaveCustomBlock,
  onDeleteBlock,
  onDropPaletteItem,
  onFitRequestRef,
  quickActionBar,
}: CanvasViewportProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.72);
  const [pan, setPan] = useState({ x: 36, y: 70 });
  const [isPanning, setIsPanning] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; blockId: string } | null>(null);
  const [portMenu, setPortMenu] = useState<{ x: number; y: number; blockId: string; portId: PortId } | null>(null);
  const [liveDragLabel, setLiveDragLabel] = useState<{ x: number; y: number; text: string } | null>(null);

  const eff = computeEffectiveSheetScale(sheet, blocks, workZones, assets, dimensions);
  const sheetPxW = sheet.widthIn * BASE_PX_PER_INCH;
  const sheetPxH = sheet.heightIn * BASE_PX_PER_INCH;

  const dragState = useRef<{
    kind: 'pan' | 'blocks' | 'resize' | 'turn_pocket' | 'skew' | 'curb_radius' | 'driveway' | 'workzone' | 'asset';
    ids?: string[];
    id?: string;
    legKey?: IntersectionLegKey;
    legAngleRad?: number;
    drivewayId?: string;
    edge?: 'west' | 'east';
    startClientX: number;
    startClientY: number;
    lastClientX: number;
    lastClientY: number;
    origX: number;
    origY: number;
    origLength?: number;
    origBayLength?: number;
    origSkewDeg?: number;
    origCurbRadius?: number;
    origRatio?: number;
  } | null>(null);

  const fitToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const padX = 76;
    const padY = 92;
    const zx = (rect.width - padX) / sheetPxW;
    const zy = (rect.height - padY) / sheetPxH;
    const nextZoom = Math.max(0.14, Math.min(2.8, Math.min(zx, zy)));
    const nextPanX = (rect.width - sheetPxW * nextZoom) / 2;
    const nextPanY = (rect.height - sheetPxH * nextZoom) / 2;
    setZoom(nextZoom);
    setPan({ x: nextPanX, y: nextPanY });
  }, [sheetPxW, sheetPxH]);

  useEffect(() => {
    fitToViewport();
    const onResize = () => fitToViewport();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitToViewport]);

  useEffect(() => {
    if (onFitRequestRef) onFitRequestRef.current = fitToViewport;
  }, [onFitRequestRef, fitToViewport]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return { x: 0, y: 0 };
      const rect = vp.getBoundingClientRect();
      const stageX = (clientX - rect.left - pan.x) / zoom;
      const stageY = (clientY - rect.top - pan.y) / zoom;
      return {
        x: eff.viewBoxX + (stageX / sheetPxW) * eff.viewBoxWidthFt,
        y: eff.viewBoxY + (stageY / sheetPxH) * eff.viewBoxHeightFt,
      };
    },
    [pan.x, pan.y, zoom, sheetPxW, sheetPxH, eff.viewBoxX, eff.viewBoxY, eff.viewBoxWidthFt, eff.viewBoxHeightFt],
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom((prev) => {
      const next = Math.max(0.12, Math.min(4.0, prev * factor));
      const ratio = next / prev;
      setPan((p) => ({
        x: mx - (mx - p.x) * ratio,
        y: my - (my - p.y) * ratio,
      }));
      return next;
    });
  };

  const handleViewportMouseDown = (e: React.MouseEvent) => {
    setCtxMenu(null);
    setPortMenu(null);
    if (e.button !== 0 && e.button !== 1) return;
    dragState.current = {
      kind: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    setIsPanning(true);
  };

  const handleBlockMouseDown = (blockId: string, e: React.MouseEvent) => {
    setCtxMenu(null);
    setPortMenu(null);
    if (e.button !== 0) return;
    if (dimToolActive) {
      const w = clientToWorld(e.clientX, e.clientY);
      onCanvasWorldClick(w.x, w.y);
      return;
    }
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;

    // Multi-select with Shift+Click!
    let activeIds: string[] = [blockId];
    if (e.shiftKey && selection?.type === 'block') {
      const existing = new Set([selection.id, ...(selection.extraIds ?? [])]);
      if (existing.has(blockId) && existing.size > 1) {
        existing.delete(blockId);
      } else {
        existing.add(blockId);
      }
      const arr = Array.from(existing);
      onSelect({ type: 'block', id: arr[0], extraIds: arr.slice(1) });
      activeIds = arr;
    } else if (
      selection?.type === 'block' &&
      (selection.id === blockId || selection.extraIds?.includes(blockId))
    ) {
      activeIds = [selection.id, ...(selection.extraIds ?? [])];
    } else {
      onSelect({ type: 'block', id: blockId });
    }

    dragState.current = {
      kind: 'blocks',
      ids: activeIds,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
    };
  };

  const handleBlockResizeMouseDown = (blockId: string, edge: 'west' | 'east', e: React.MouseEvent) => {
    setPortMenu(null);
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;
    dragState.current = {
      kind: 'resize',
      id: blockId,
      edge,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
      origLength: blk.length,
    };
  };

  const handleTurnPocketResizeMouseDown = (
    blockId: string,
    legKey: IntersectionLegKey,
    e: React.MouseEvent,
  ) => {
    setPortMenu(null);
    const blk = blocks.find((b) => b.id === blockId);
    const leg = blk?.legs?.[legKey];
    if (!blk || !leg) return;
    const skew = (blk.skewAngleDeg ?? 90) - 90;
    const baseAng =
      legKey === 'west'
        ? 0
        : legKey === 'east'
          ? 180
          : legKey === 'north'
            ? 90 + skew
            : 270 + skew;
    // Outward direction along the leg (away from intersection center) is baseAng + 180 + blk.rotation
    const outwardDeg = baseAng + 180 + (blk.rotation || 0);
    dragState.current = {
      kind: 'turn_pocket',
      id: blockId,
      legKey,
      legAngleRad: (outwardDeg * Math.PI) / 180,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
      origBayLength: leg.turnBayLengthFt ?? 36,
    };
  };

  const handleIntersectionSkewMouseDown = (blockId: string, e: React.MouseEvent) => {
    setPortMenu(null);
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;
    dragState.current = {
      kind: 'skew',
      id: blockId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
      origSkewDeg: blk.skewAngleDeg ?? 90,
    };
  };

  const handleCurbRadiusMouseDown = (blockId: string, e: React.MouseEvent) => {
    setPortMenu(null);
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;
    dragState.current = {
      kind: 'curb_radius',
      id: blockId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
      origCurbRadius: blk.legs?.west?.curbRadiusFt ?? 14,
    };
  };

  const handleDrivewayMouseDown = (blockId: string, drivewayId: string, e: React.MouseEvent) => {
    const blk = blocks.find((b) => b.id === blockId);
    const dw = blk?.driveways?.find((d) => d.id === drivewayId);
    if (!blk || !dw) return;
    dragState.current = {
      kind: 'driveway',
      id: blockId,
      drivewayId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: blk.x,
      origY: blk.y,
      origLength: blk.length,
      origRatio: dw.offsetRatio,
    };
  };

  const handleWorkZoneMouseDown = (wzId: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const wz = workZones.find((w) => w.id === wzId);
    if (!wz) return;
    onSelect({ type: 'workzone', id: wzId });
    dragState.current = {
      kind: 'workzone',
      id: wzId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: wz.x,
      origY: wz.y,
    };
  };

  const handleAssetMouseDown = (assetId: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const ast = assets.find((a) => a.id === assetId);
    if (!ast) return;
    onSelect({ type: 'asset', id: assetId });
    dragState.current = {
      kind: 'asset',
      id: assetId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      origX: ast.x,
      origY: ast.y,
    };
  };

  useEffect(() => {
    let rafId: number | null = null;
    let pendingApply: (() => void) | null = null;
    const pendingBlockDelta = { dx: 0, dy: 0 };
    const flushPending = () => {
      rafId = null;
      const fn = pendingApply;
      pendingApply = null;
      fn?.();
    };
    const flushNow = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      flushPending();
    };
    const onMove = (e: MouseEvent) => {
      const ds = dragState.current;
      if (!ds) return;
      const dxPx = e.clientX - ds.startClientX;
      const dyPx = e.clientY - ds.startClientY;
      const stepDxPx = e.clientX - ds.lastClientX;
      const stepDyPx = e.clientY - ds.lastClientY;
      ds.lastClientX = e.clientX;
      ds.lastClientY = e.clientY;

      const worldPerPxX = eff.viewBoxWidthFt / (sheetPxW * zoom);
      const worldPerPxY = eff.viewBoxHeightFt / (sheetPxH * zoom);

      // Coalesce to one state update per animation frame (mouse events can fire >100 Hz).
      if (ds.kind === 'blocks' && ds.ids) {
        const ids = ds.ids;
        pendingBlockDelta.dx += stepDxPx * worldPerPxX;
        pendingBlockDelta.dy += stepDyPx * worldPerPxY;
        pendingApply = () => {
          const { dx, dy } = pendingBlockDelta;
          pendingBlockDelta.dx = 0;
          pendingBlockDelta.dy = 0;
          if (dx !== 0 || dy !== 0) onMoveBlocks(ids, dx, dy, false);
        };
      } else if (ds.kind === 'pan') {
        pendingApply = () => setPan({ x: ds.origX + dxPx, y: ds.origY + dyPx });
      } else if (ds.kind === 'resize' && ds.id && ds.origLength) {
        const deltaFt = dxPx * worldPerPxX * (ds.edge === 'east' ? 2 : -2);
        const nextLen = Math.max(40, Math.min(320, Math.round((ds.origLength + deltaFt) / 2) * 2));
        pendingApply = () => {
          onResizeBlock(ds.id!, nextLen, false);
          setLiveDragLabel({ x: ds.origX, y: ds.origY - 26, text: `L = ${nextLen} ft` });
        };
      } else if (
        ds.kind === 'turn_pocket' &&
        ds.id &&
        ds.legKey &&
        ds.origBayLength !== undefined &&
        ds.legAngleRad !== undefined
      ) {
        const deltaWorldX = dxPx * worldPerPxX;
        const deltaWorldY = dyPx * worldPerPxY;
        const proj =
          deltaWorldX * Math.cos(ds.legAngleRad) + deltaWorldY * Math.sin(ds.legAngleRad);
        const nextBay = Math.max(16, Math.min(120, Math.round((ds.origBayLength + proj) / 2) * 2));
        pendingApply = () => {
          onResizeTurnPocket(ds.id!, ds.legKey!, nextBay, false);
          setLiveDragLabel({ x: ds.origX, y: ds.origY - 30, text: `Bay ${nextBay} ft` });
        };
      } else if (ds.kind === 'skew' && ds.id && ds.origSkewDeg !== undefined) {
        let nextSkew = Math.max(60, Math.min(120, Math.round(ds.origSkewDeg + dxPx * 0.35)));
        if (Math.abs(nextSkew - 90) <= 2) nextSkew = 90; // magnetic snap to orthogonal 90°
        pendingApply = () => {
          onSkewIntersection(ds.id!, nextSkew, false);
          setLiveDragLabel({ x: ds.origX, y: ds.origY - 34, text: `Skew ${nextSkew}°` });
        };
      } else if (ds.kind === 'curb_radius' && ds.id && ds.origCurbRadius !== undefined) {
        const deltaFt = (-dxPx * worldPerPxX + dyPx * worldPerPxY) * 0.65;
        const nextR = Math.max(10, Math.min(55, Math.round(ds.origCurbRadius + deltaFt)));
        pendingApply = () => {
          onCurbRadiusIntersection(ds.id!, nextR, false);
          setLiveDragLabel({ x: ds.origX, y: ds.origY - 34, text: `R = ${nextR} ft` });
        };
      } else if (ds.kind === 'driveway' && ds.id && ds.drivewayId && ds.origLength && ds.origRatio !== undefined) {
        const deltaFt = dxPx * worldPerPxX;
        const nextRatio = Math.max(0.14, Math.min(0.86, ds.origRatio + deltaFt / ds.origLength));
        pendingApply = () => onMoveDriveway(ds.id!, ds.drivewayId!, nextRatio);
      } else if (ds.kind === 'workzone' && ds.id) {
        const nx = ds.origX + dxPx * worldPerPxX;
        const ny = ds.origY + dyPx * worldPerPxY;
        pendingApply = () => onMoveWorkZone(ds.id!, nx, ny, false);
      } else if (ds.kind === 'asset' && ds.id) {
        const nx = ds.origX + dxPx * worldPerPxX;
        const ny = ds.origY + dyPx * worldPerPxY;
        pendingApply = () => onMoveAsset(ds.id!, nx, ny, false);
      }
      if (pendingApply && rafId === null) rafId = requestAnimationFrame(flushPending);
    };

    const onUp = (e: MouseEvent) => {
      const ds = dragState.current;
      if (!ds) return;
      flushNow(); // apply any queued frame so commit sees the final position
      const dxPx = e.clientX - ds.startClientX;
      const dyPx = e.clientY - ds.startClientY;
      const worldPerPxX = eff.viewBoxWidthFt / (sheetPxW * zoom);
      const worldPerPxY = eff.viewBoxHeightFt / (sheetPxH * zoom);

      if (Math.hypot(dxPx, dyPx) > 2) {
        if (ds.kind === 'blocks' && ds.ids) {
          onMoveBlocks(ds.ids, 0, 0, true);
        } else if (ds.kind === 'resize' && ds.id && ds.origLength) {
          const deltaFt = dxPx * worldPerPxX * (ds.edge === 'east' ? 2 : -2);
          const nextLen = Math.max(40, Math.min(320, Math.round((ds.origLength + deltaFt) / 2) * 2));
          onResizeBlock(ds.id, nextLen, true);
        } else if (
          ds.kind === 'turn_pocket' &&
          ds.id &&
          ds.legKey &&
          ds.origBayLength !== undefined &&
          ds.legAngleRad !== undefined
        ) {
          const deltaWorldX = dxPx * worldPerPxX;
          const deltaWorldY = dyPx * worldPerPxY;
          const proj =
            deltaWorldX * Math.cos(ds.legAngleRad) + deltaWorldY * Math.sin(ds.legAngleRad);
          const nextBay = Math.max(16, Math.min(120, Math.round((ds.origBayLength + proj) / 2) * 2));
          onResizeTurnPocket(ds.id, ds.legKey, nextBay, true);
        } else if (ds.kind === 'skew' && ds.id && ds.origSkewDeg !== undefined) {
          let nextSkew = Math.max(60, Math.min(120, Math.round(ds.origSkewDeg + dxPx * 0.35)));
          if (Math.abs(nextSkew - 90) <= 2) nextSkew = 90;
          onSkewIntersection(ds.id, nextSkew, true);
        } else if (ds.kind === 'curb_radius' && ds.id && ds.origCurbRadius !== undefined) {
          const deltaFt = (-dxPx * worldPerPxX + dyPx * worldPerPxY) * 0.65;
          const nextR = Math.max(10, Math.min(55, Math.round(ds.origCurbRadius + deltaFt)));
          onCurbRadiusIntersection(ds.id, nextR, true);
        } else if (ds.kind === 'workzone' && ds.id) {
          onMoveWorkZone(ds.id, ds.origX + dxPx * worldPerPxX, ds.origY + dyPx * worldPerPxY, true);
        } else if (ds.kind === 'asset' && ds.id) {
          onMoveAsset(ds.id, ds.origX + dxPx * worldPerPxX, ds.origY + dyPx * worldPerPxY, true);
        }
      }
      dragState.current = null;
      setIsPanning(false);
      setLiveDragLabel(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      flushNow();
    };
  }, [
    zoom,
    sheetPxW,
    sheetPxH,
    eff.viewBoxWidthFt,
    eff.viewBoxHeightFt,
    onMoveBlocks,
    onResizeBlock,
    onResizeTurnPocket,
    onSkewIntersection,
    onCurbRadiusIntersection,
    onMoveDriveway,
    onMoveWorkZone,
    onMoveAsset,
  ]);

  // Physical rulers
  const rulerStepIn = sheet.widthIn >= 48 ? 12 : 6;
  const topTicks = [];
  for (let i = 0; i <= Math.floor(sheet.widthIn / rulerStepIn); i++) {
    const val = i * rulerStepIn;
    topTicks.push({
      val,
      pct: (val / sheet.widthIn) * 100,
      label: sheet.displayUnit === 'ft' ? `${val / 12}'` : `${val}"`,
    });
  }
  const leftTicks = [];
  const leftStepIn = sheet.heightIn >= 24 ? 6 : 4;
  for (let i = 0; i <= Math.floor(sheet.heightIn / leftStepIn); i++) {
    const val = i * leftStepIn;
    leftTicks.push({
      val,
      pct: (val / sheet.heightIn) * 100,
      label: sheet.displayUnit === 'ft' ? `${(val / 12).toFixed(val % 12 === 0 ? 0 : 1)}'` : `${val}"`,
    });
  }

  return (
    <main
      ref={viewportRef}
      className={`canvas-viewport ${isPanning ? 'panning' : ''} ${isDragOver ? 'drag-over' : ''}`}
      style={{ cursor: dimToolActive ? 'crosshair' : undefined }}
      onWheel={handleWheel}
      onMouseDown={handleViewportMouseDown}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-roadcraft-item')) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const raw = e.dataTransfer.getData('application/x-roadcraft-item');
        if (!raw) return;
        try {
          const payload = JSON.parse(raw);
          const world = clientToWorld(e.clientX, e.clientY);
          onDropPaletteItem(payload, world.x, world.y);
        } catch {
          // ignore
        }
      }}
    >
      {quickActionBar}
      {/* Real-Life Scale Overflow Action Banner */}
      {sheet.scaleMode === 'real_life' && !eff.fitsOnSheet && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
            background: 'rgba(255, 251, 235, 0.97)',
            border: '1px solid #F59E0B',
            borderRadius: 8,
            padding: '6px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: 'var(--shadow-sm)',
            fontSize: 11.5,
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span>
            <strong>Real-Life 1:1</strong> exceeds sheet (needs ~
            <strong>
              {(eff.requiredSheetWidthIn / 12).toFixed(1)} ft × {(eff.requiredSheetHeightIn / 12).toFixed(1)} ft
            </strong>
            )
          </span>
          <button
            type="button"
            className="btn sm primary"
            onClick={onSwitchFitToPage}
          >
            Fit to Page
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => onAutoSizeSheet(eff.requiredSheetWidthIn, eff.requiredSheetHeightIn)}
          >
            Auto-Size Sheet
          </button>
        </div>
      )}

      <div
        className="canvas-stage"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        <div
          className="sheet-paper"
          style={{ width: sheetPxW, height: sheetPxH }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onSelect(null);
          }}
        >
          <div className="sheet-ruler-top">
            {topTicks.map((t) => (
              <div
                key={t.val}
                style={{
                  position: 'absolute',
                  left: `${t.pct}%`,
                  bottom: 0,
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: Math.max(9, Math.min(18, 10 / zoom)),
                    fontWeight: 600,
                    color: '#475569',
                    marginBottom: 2,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t.label}
                </span>
                <div style={{ width: 1, height: 6, background: '#64748B' }} />
              </div>
            ))}
          </div>

          <div className="sheet-ruler-left">
            {leftTicks.map((t) => (
              <div
                key={t.val}
                style={{
                  position: 'absolute',
                  top: `${t.pct}%`,
                  right: 0,
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: Math.max(9, Math.min(18, 10 / zoom)),
                    fontWeight: 600,
                    color: '#475569',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t.label}
                </span>
                <div style={{ width: 6, height: 1, background: '#64748B' }} />
              </div>
            ))}
          </div>

          <div style={{ width: sheetPxW, height: sheetPxH }} className="live-svg-wrap">
            <RoadMapSvg
              svgId="live-roadmap-svg"
              sheet={sheet}
              blocks={blocks}
              connections={connections}
              workZones={workZones}
              assets={assets}
              dimensions={dimensions}
              selection={selection}
              pendingDimStart={pendingDimStart}
              forExport={false}
              activePortMenu={portMenu ? { blockId: portMenu.blockId, portId: portMenu.portId } : null}
              liveDragLabel={liveDragLabel}
              onSelect={onSelect}
              onBlockMouseDown={handleBlockMouseDown}
              onBlockContextMenu={(blockId, e) => {
                onSelect({ type: 'block', id: blockId });
                setPortMenu(null);
                setCtxMenu({ x: e.clientX, y: e.clientY, blockId });
              }}
              onBlockResizeMouseDown={handleBlockResizeMouseDown}
              onTurnPocketResizeMouseDown={handleTurnPocketResizeMouseDown}
              onIntersectionSkewMouseDown={handleIntersectionSkewMouseDown}
              onCurbRadiusMouseDown={handleCurbRadiusMouseDown}
              onPortAddClick={(blockId, portId, e) => {
                setCtxMenu(null);
                setPortMenu((curr) =>
                  curr && curr.blockId === blockId && curr.portId === portId
                    ? null
                    : { x: e.clientX, y: e.clientY, blockId, portId },
                );
              }}
              onDrivewayMouseDown={handleDrivewayMouseDown}
              onWorkZoneMouseDown={handleWorkZoneMouseDown}
              onAssetMouseDown={handleAssetMouseDown}
              onCanvasWorldClick={dimToolActive ? (wx, wy) => onCanvasWorldClick(wx, wy) : undefined}
            />
          </div>

          <div className="sheet-meta-banner" style={{ fontSize: Math.max(10, Math.min(20, 11 / zoom)) }}>
            <span>
              SHEET: {(sheet.widthIn / 12).toFixed(sheet.widthIn % 12 === 0 ? 0 : 1)} ft ×{' '}
              {(sheet.heightIn / 12).toFixed(sheet.heightIn % 12 === 0 ? 0 : 1)} ft ({sheet.widthIn}&quot; × {sheet.heightIn}&quot;)
            </span>
            <span>·</span>
            <span>MODE: {sheet.scaleMode.replace(/_/g, ' ').toUpperCase()}</span>
            <span>·</span>
            <span>12&apos; LANE = {eff.effectiveLaneWidthIn.toFixed(2)}&quot; ({eff.engineeringScaleLabel})</span>
          </div>
        </div>
      </div>

      <style>{`
        .live-svg-wrap > svg {
          width: 100% !important;
          height: 100% !important;
          display: block;
        }
      `}</style>

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          style={{
            position: 'fixed',
            top: ctxMenu.y,
            left: ctxMenu.x,
            background: 'var(--surface-elevated)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            boxShadow: 'var(--shadow-modal)',
            padding: 4,
            zIndex: 120,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 170,
            gap: 2,
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'flex-start', border: 'none' }}
            onClick={() => {
              onDuplicateBlock(ctxMenu.blockId);
              setCtxMenu(null);
            }}
          >
            <Copy size={13} /> Duplicate Block
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'flex-start', border: 'none' }}
            onClick={() => {
              onRotateBlock(ctxMenu.blockId);
              setCtxMenu(null);
            }}
          >
            <RotateCw size={13} /> Rotate +90°
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'flex-start', border: 'none' }}
            onClick={() => {
              onSaveCustomBlock(ctxMenu.blockId);
              setCtxMenu(null);
            }}
          >
            <Bookmark size={13} /> Save to My Blocks
          </button>
          <button
            type="button"
            className="btn sm danger"
            style={{ justifyContent: 'flex-start', border: 'none' }}
            onClick={() => {
              onDeleteBlock(ctxMenu.blockId);
              setCtxMenu(null);
            }}
          >
            <Trash2 size={13} /> Delete Block
          </button>
        </div>
      )}

      {/* Floating "+" Port Extension Builder Popover */}
      {portMenu && (
        <div
          role="menu"
          aria-label={`Extend road from ${portMenu.portId} port`}
          style={{
            position: 'fixed',
            top: Math.min(portMenu.y + 8, Math.max(12, window.innerHeight - 360)),
            left: Math.min(portMenu.x + 8, Math.max(12, window.innerWidth - 260)),
            background: 'var(--surface-elevated)',
            border: '1px solid var(--border-default)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-modal)',
            padding: 6,
            zIndex: 130,
            display: 'flex',
            flexDirection: 'column',
            width: 244,
            gap: 2,
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 8px 6px',
              borderBottom: '1px solid var(--border-subtle)',
              marginBottom: 2,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Extend {portMenu.portId} Leg
            </span>
            <span style={{ fontSize: 10, fontWeight: 600, color: '#2563EB', background: 'rgba(37,99,235,0.1)', padding: '1px 6px', borderRadius: 99 }}>
              Linked Flush
            </span>
          </div>
          {getPortExtensionOptionsForBlock(blocks.find((b) => b.id === portMenu.blockId)).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="btn sm"
              style={{
                justifyContent: 'flex-start',
                border: 'none',
                padding: '6px 8px',
                height: 'auto',
                textAlign: 'left',
                gap: 8,
              }}
              onClick={() => {
                onExtendPort(portMenu.blockId, portMenu.portId, opt.id);
                setPortMenu(null);
              }}
            >
              <span style={{ fontSize: 14, lineHeight: 1 }}>{opt.icon}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {opt.label}
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 400 }}>
                  {opt.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Floating Zoom & Center HUD */}
      <div className="canvas-hud" role="toolbar" aria-label="Canvas zoom controls">
        <button id="zoom-out-btn" type="button" onClick={() => setZoom((z) => Math.max(0.12, z / 1.18))} title="Zoom out" aria-label="Zoom out">
          <Minus size={14} />
        </button>
        <span className="canvas-hud-zoom">{Math.round(zoom * 100)}%</span>
        <button id="zoom-in-btn" type="button" onClick={() => setZoom((z) => Math.min(4, z * 1.18))} title="Zoom in" aria-label="Zoom in">
          <Plus size={14} />
        </button>
        <button id="zoom-fit-btn" type="button" onClick={fitToViewport} title="Fit sheet to screen (F)">
          <Maximize2 size={13} />
          Fit
        </button>
        <button id="center-network-btn" type="button" onClick={onCenterNetwork} title="Center entire road network inside sheet">
          <AlignCenter size={13} />
          Center
        </button>
        <button id="zoom-reset-btn" type="button" onClick={() => { setZoom(1); setPan({ x: 32, y: 50 }); }} title="Reset to 100% view" aria-label="Reset zoom">
          <RotateCcw size={13} />
        </button>
      </div>
    </main>
  );
}

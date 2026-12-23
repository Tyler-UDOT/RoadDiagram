import { Copy, RotateCw, Trash2, Unlink, Zap } from 'lucide-react';
import { createTypicalUtilitiesForBlock } from '../engine/corridorFeatures';
import type {
  Connection,
  RoadBlock,
  RoadsideAsset,
  SelectionState,
  SheetSettings,
  WorkZoneOverlay,
} from '../types/road';

interface QuickActionBarProps {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  workZones: WorkZoneOverlay[];
  assets: RoadsideAsset[];
  selection: SelectionState;
  onUpdateSheet: (patch: Partial<SheetSettings>) => void;
  onUpdateBlock: (id: string, updater: (b: RoadBlock) => RoadBlock) => void;
  onDuplicateBlock: (id: string) => void;
  onRotateBlock: (id: string) => void;
  onDeleteBlock: (id: string) => void;
  onUpdateConnection: (id: string, patch: Partial<Connection>) => void;
  onDeleteConnection: (id: string) => void;
  onAutoBuildTtc: (wzId: string) => void;
  onDeleteWorkZone: (wzId: string) => void;
  onUpdateAsset: (id: string, patch: Partial<RoadsideAsset>) => void;
  onDeleteAsset: (id: string) => void;
}

/**
 * Floating Figma-style contextual toolbar at the top-center of the canvas.
 * Lets non-engineers & engineers perform the most common edits in 1 click without hunting in sidebars.
 */
export function QuickActionBar({
  sheet,
  blocks,
  connections,
  workZones,
  assets,
  selection,
  onUpdateSheet,
  onUpdateBlock,
  onDuplicateBlock,
  onRotateBlock,
  onDeleteBlock,
  onUpdateConnection,
  onDeleteConnection,
  onAutoBuildTtc,
  onDeleteWorkZone,
  onUpdateAsset,
  onDeleteAsset,
}: QuickActionBarProps) {
  if (!selection) return null;

  if (selection.type === 'block') {
    const b = blocks.find((x) => x.id === selection.id);
    if (!b) return null;
    const isInt = b.type === 'intersection_4way' || b.type === 'intersection_t';
    const isRoad =
      !isInt &&
      b.type !== 'roundabout' &&
      b.type !== 'spui' &&
      b.type !== 'cfi';
    const hasUtils = (b.utilities?.length ?? 0) > 0;
    const hasLights = Boolean(b.lighting && b.lighting.layout !== 'none');
    const hasBike = b.profile.bottom.bikeLane || b.profile.top.bikeLane;
    const hasBus = b.profile.bottom.busLane || b.profile.top.busLane;
    const sweptActive = Boolean(b.sweptPathCheck && b.sweptPathCheck.vehicle !== 'none');

    return (
      <div className="quick-action-bar" role="toolbar" aria-label="Selected block quick actions" onMouseDown={(e) => e.stopPropagation()}>
        <span className="quick-action-label">{b.label}</span>

        {isRoad && (
          <>
            <button
              type="button"
              className="quick-action-pill"
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  profile: {
                    ...p.profile,
                    top: { ...p.profile.top, lanes: Math.max(1, p.profile.top.lanes - 1) },
                    bottom: { ...p.profile.bottom, lanes: Math.max(1, p.profile.bottom.lanes - 1) },
                  },
                }))
              }
              title="Remove 1 lane per direction"
            >
              − Lane
            </button>
            <button
              type="button"
              className="quick-action-pill"
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  profile: {
                    ...p.profile,
                    top: { ...p.profile.top, lanes: Math.min(5, p.profile.top.lanes + 1) },
                    bottom: { ...p.profile.bottom, lanes: Math.min(5, p.profile.bottom.lanes + 1) },
                  },
                }))
              }
              title="Add 1 lane per direction"
            >
              + Lane
            </button>
            <button
              type="button"
              className={`quick-action-pill ${hasBike ? 'active' : ''}`}
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  profile: {
                    ...p.profile,
                    top: { ...p.profile.top, bikeLane: !hasBike },
                    bottom: { ...p.profile.bottom, bikeLane: !hasBike },
                  },
                }))
              }
              title="Toggle 6 ft bike lanes"
            >
              Bike
            </button>
            <button
              type="button"
              className={`quick-action-pill ${hasBus ? 'active' : ''}`}
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  profile: {
                    ...p.profile,
                    top: { ...p.profile.top, busLane: !hasBus },
                    bottom: { ...p.profile.bottom, busLane: !hasBus },
                  },
                }))
              }
              title="Toggle center median bus lanes"
            >
              Bus
            </button>
            <button
              type="button"
              className={`quick-action-pill ${hasLights ? 'active' : ''}`}
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  lighting: hasLights
                    ? { layout: 'none', spacingFt: 120, showLightPools: false }
                    : {
                        layout: p.profile.roadClass === 'freeway' ? 'high_mast' : 'curbside_staggered',
                        spacingFt: p.profile.roadClass === 'freeway' ? 160 : 100,
                        showLightPools: true,
                      },
                }))
              }
              title="Toggle auto-spaced streetlights"
            >
              Lights
            </button>
            <button
              type="button"
              className={`quick-action-pill ${hasUtils ? 'active' : ''}`}
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  utilities: hasUtils ? [] : createTypicalUtilitiesForBlock(p),
                }))
              }
              title="Toggle APWA typical subsurface utilities"
            >
              Utilities
            </button>
          </>
        )}

        {isInt && (
          <>
            <button
              type="button"
              className={`quick-action-pill ${sweptActive ? 'active' : ''}`}
              onClick={() =>
                onUpdateBlock(b.id, (p) => ({
                  ...p,
                  sweptPathCheck: sweptActive
                    ? { vehicle: 'none', leg: 'west', movement: 'right' }
                    : { vehicle: 'WB-67', leg: 'west', movement: 'right' },
                }))
              }
              title="Toggle WB-67 semi-trailer swept-path turning envelope"
            >
              WB-67 Sweep
            </button>
            <button
              type="button"
              className={`quick-action-pill ${sheet.showEngineeringQa ? 'active' : ''}`}
              onClick={() => onUpdateSheet({ showEngineeringQa: !sheet.showEngineeringQa })}
              title="Toggle UDOT DM 9.1 alignment tracking overlay"
            >
              DM 9.1 QA
            </button>
          </>
        )}

        <button type="button" className="quick-action-pill" onClick={() => onRotateBlock(b.id)} title="Rotate +90°">
          <RotateCw size={11} /> 90°
        </button>
        <button type="button" className="quick-action-pill" onClick={() => onDuplicateBlock(b.id)} title="Duplicate block">
          <Copy size={11} />
        </button>
        <button type="button" className="quick-action-pill danger" onClick={() => onDeleteBlock(b.id)} title="Delete block">
          <Trash2 size={11} />
        </button>
      </div>
    );
  }

  if (selection.type === 'workzone') {
    const wz = workZones.find((w) => w.id === selection.id);
    if (!wz) return null;
    return (
      <div className="quick-action-bar" role="toolbar" aria-label="Selected work zone quick actions" onMouseDown={(e) => e.stopPropagation()}>
        <span className="quick-action-label">{wz.label}</span>
        <button
          type="button"
          className="quick-action-pill accent"
          onClick={() => onAutoBuildTtc(wz.id)}
          title="Auto-generate speed-based MUTCD merging taper, cones, arrow board & A/B/C signs"
        >
          <Zap size={11} /> Auto-Build MUTCD TTC
        </button>
        <button type="button" className="quick-action-pill danger" onClick={() => onDeleteWorkZone(wz.id)} title="Delete work zone">
          <Trash2 size={11} /> Delete
        </button>
      </div>
    );
  }

  if (selection.type === 'connection') {
    const conn = connections.find((c) => c.id === selection.id);
    if (!conn) return null;
    const isLinked = conn.syncMode === 'linked';
    return (
      <div className="quick-action-bar" role="toolbar" aria-label="Selected connection quick actions" onMouseDown={(e) => e.stopPropagation()}>
        <span className="quick-action-label">{conn.spec.kind === 'flush' ? 'Flush Joint' : 'MUTCD Taper'}</span>
        <button
          type="button"
          className={`quick-action-pill ${isLinked ? 'active' : ''}`}
          onClick={() => onUpdateConnection(conn.id, { syncMode: isLinked ? 'independent' : 'linked', customLengthFt: isLinked ? conn.customLengthFt : undefined })}
        >
          {isLinked ? 'Linked (Flush) — Switch to Taper' : 'Independent — Lock Linked Flush'}
        </button>
        <button type="button" className="quick-action-pill danger" onClick={() => onDeleteConnection(conn.id)} title="Disconnect blocks">
          <Unlink size={11} /> Disconnect
        </button>
      </div>
    );
  }

  if (selection.type === 'asset') {
    const ast = assets.find((a) => a.id === selection.id);
    if (!ast) return null;
    return (
      <div className="quick-action-bar" role="toolbar" aria-label="Selected asset quick actions" onMouseDown={(e) => e.stopPropagation()}>
        <span className="quick-action-label">{ast.label}</span>
        <button type="button" className="quick-action-pill" onClick={() => onUpdateAsset(ast.id, { rotation: (ast.rotation + 45) % 360 })}>
          <RotateCw size={11} /> +45°
        </button>
        <button type="button" className="quick-action-pill" onClick={() => onUpdateAsset(ast.id, { rotation: (ast.rotation + 180) % 360 })}>
          Flip 180°
        </button>
        <button type="button" className="quick-action-pill danger" onClick={() => onDeleteAsset(ast.id)} title="Delete asset">
          <Trash2 size={11} />
        </button>
      </div>
    );
  }

  return null;
}

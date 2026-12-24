import { Bookmark, Eye, Plus, RotateCw, SlidersHorizontal, Trash2, Unlink } from 'lucide-react';
import { useState } from 'react';
import {
  APWA_UTILITY_META,
  createTypicalUtilitiesForBlock,
  getSuggestedUtilityOffset,
} from '../engine/corridorFeatures';
import { computeCorridorStationing } from '../engine/corridorGraph';
import { ensureIntersectionArmClearance, updateIntersectionLeg } from '../engine/intersectionGeometry';
import { computeEffectiveSheetScale } from '../engine/scaleEngine';
import { computeIntersectionSweptPath, DESIGN_VEHICLES } from '../engine/sweptPath';
import { nextId } from '../standards/presets';
import {
  CROSSWALK_STYLE_CATALOG,
  ENTRANCE_RAMP_CATALOG,
  EXIT_RAMP_CATALOG,
} from '../standards/udotMutcd';
import type {
  BikeTreatment,
  Connection,
  CrosswalkStyle,
  DesignVehicleId,
  DimensionCallout,
  DwsColor,
  EntranceRampType,
  ExitRampType,
  HovType,
  IntersectionLegConfig,
  IntersectionLegKey,
  LayerKey,
  LightingLayout,
  MedianType,
  RampType,
  RoadBlock,
  RoadsideAsset,
  RoadsideBarrierType,
  ScaleMode,
  SelectionState,
  SheetSettings,
  SideSpec,
  StandardsProfile,
  SueQualityLevel,
  UtilityKind,
  VisualStyle,
  WorkZoneOverlay,
} from '../types/road';
import { TypicalSectionPreview } from './TypicalSectionPreview';

interface RightInspectorProps {
  sheet: SheetSettings;
  blocks: RoadBlock[];
  connections: Connection[];
  workZones: WorkZoneOverlay[];
  assets: RoadsideAsset[];
  dimensions: DimensionCallout[];
  selection: SelectionState;
  onUpdateSheet: (patch: Partial<SheetSettings>) => void;
  onChangeScaleMode: (mode: ScaleMode) => void;
  onUpdateBlock: (id: string, updater: (b: RoadBlock) => RoadBlock) => void;
  onSyncCorridor: (blockId: string) => void;
  onSaveCustomBlock: (id: string) => void;
  onDeleteBlock: (id: string) => void;
  onUpdateConnection: (id: string, patch: Partial<Connection>) => void;
  onDeleteConnection: (id: string) => void;
  onUpdateWorkZone: (id: string, patch: Partial<WorkZoneOverlay>) => void;
  onAutoBuildTtc: (wzId: string) => void;
  onDeleteWorkZone: (id: string) => void;
  onUpdateAsset: (id: string, patch: Partial<RoadsideAsset>) => void;
  onDeleteAsset: (id: string) => void;
  onUpdateDimension: (id: string, patch: Partial<DimensionCallout>) => void;
  onDeleteDimension: (id: string) => void;
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span>{value}</span>
      <button type="button" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

function Toggle({
  label,
  checked,
  variant,
  onChange,
}: {
  label: string;
  checked: boolean;
  variant?: 'bike' | 'bus';
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="toggle-row" onClick={() => onChange(!checked)}>
      <span className="insp-label">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'on' : ''} ${variant ?? ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onChange(!checked);
        }}
      />
    </div>
  );
}

const LAYER_LABELS: [LayerKey, string][] = [
  ['landscape', 'Landscape, Rivers & Cliffs'],
  ['asphalt', 'Asphalt Pavement'],
  ['curbs', 'Curbs, Sidewalks & Barriers'],
  ['colored', 'Green Bike & Red Bus Paint'],
  ['rail', 'TRAX Light Rail'],
  ['markings', 'MUTCD Stripes & Arrows'],
  ['ramps', 'Curb Ramps & DWS Pads'],
  ['utilities', 'APWA Subsurface Utilities'],
  ['lighting', 'Roadway Lighting & Pools'],
  ['assets', 'Safety, ITS & Sign Stamps'],
  ['workZones', 'Work Zone Boxes'],
  ['solution', 'Instructor TTC Solution'],
  ['dimensions', 'CAD Dimension Callouts'],
  ['annotations', 'Scale Bar & Title Block'],
];

export function RightInspector({
  sheet,
  blocks,
  connections,
  workZones,
  assets,
  dimensions,
  selection,
  onUpdateSheet,
  onChangeScaleMode,
  onUpdateBlock,
  onSyncCorridor,
  onSaveCustomBlock,
  onDeleteBlock,
  onUpdateConnection,
  onDeleteConnection,
  onUpdateWorkZone,
  onAutoBuildTtc,
  onDeleteWorkZone,
  onUpdateAsset,
  onDeleteAsset,
  onUpdateDimension,
  onDeleteDimension,
}: RightInspectorProps) {
  const [blockTab, setBlockTab] = useState<'geometry' | 'civil' | 'corridor' | 'details'>('geometry');
  const isEngineer = sheet.uiMode === 'engineer';
  const selectedBlock = selection?.type === 'block' ? blocks.find((b) => b.id === selection.id) : null;
  const selectedConn = selection?.type === 'connection' ? connections.find((c) => c.id === selection.id) : null;
  const selectedWz = selection?.type === 'workzone' ? workZones.find((w) => w.id === selection.id) : null;
  const selectedAsset = selection?.type === 'asset' ? assets.find((a) => a.id === selection.id) : null;
  const selectedDim = selection?.type === 'dimension' ? dimensions.find((d) => d.id === selection.id) : null;

  // --- DIMENSION CALLOUT INSPECTOR ---
  if (selectedDim) {
    return (
      <aside className="side-panel right-panel" aria-label="Dimension callout inspector">
        <div className="panel-header">
          <span className="panel-header-title">CAD Dimension Callout</span>
          <span className="panel-header-tag">CALLOUT</span>
        </div>
        <div className="panel-scroll">
          <div className="insp-section">
            <div className="insp-field">
              <label className="insp-label">Callout Text</label>
              <input className="insp-input" value={selectedDim.label} onChange={(e) => onUpdateDimension(selectedDim.id, { label: e.target.value })} />
            </div>
            <div className="insp-row">
              <span className="insp-label">Offset Distance (ft)</span>
              <input
                type="number"
                className="insp-input mono"
                style={{ width: 68 }}
                value={selectedDim.offsetFt}
                onChange={(e) => onUpdateDimension(selectedDim.id, { offsetFt: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="insp-row">
              <span className="insp-label">Color</span>
              <div className="swatch-row" style={{ width: 140 }}>
                {['#D81B60', '#2563EB', '#1A2230'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch-btn ${selectedDim.color === c ? 'active' : ''}`}
                    onClick={() => onUpdateDimension(selectedDim.id, { color: c })}
                  >
                    <span className="swatch-dot" style={{ background: c }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button type="button" className="btn danger" onClick={() => onDeleteDimension(selectedDim.id)}>
            <Trash2 size={14} /> Delete Callout
          </button>
        </div>
      </aside>
    );
  }

  // --- ROADSIDE ASSET / SOLUTION TTC DEVICE INSPECTOR ---
  if (selectedAsset) {
    return (
      <aside className="side-panel right-panel" aria-label="Roadside asset inspector">
        <div className="panel-header">
          <span className="panel-header-title">{selectedAsset.label}</span>
          <span className="panel-header-tag">{selectedAsset.isSolutionDevice ? 'SOLUTION TTC' : 'ASSET'}</span>
        </div>
        <div className="panel-scroll">
          <div className="insp-section">
            <div className="insp-field">
              <label className="insp-label">Label</label>
              <input className="insp-input" value={selectedAsset.label} onChange={(e) => onUpdateAsset(selectedAsset.id, { label: e.target.value })} />
            </div>
            {selectedAsset.lengthFt !== undefined && (
              <div className="insp-row">
                <span className="insp-label">Run Length (ft)</span>
                <input
                  type="number"
                  className="insp-input mono"
                  style={{ width: 72 }}
                  min={8}
                  max={240}
                  step={4}
                  value={selectedAsset.lengthFt}
                  onChange={(e) => onUpdateAsset(selectedAsset.id, { lengthFt: Math.max(8, Number(e.target.value) || 32) })}
                />
              </div>
            )}
            <div className="insp-row">
              <span className="insp-label">Rotation ({selectedAsset.rotation}°)</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn sm" onClick={() => onUpdateAsset(selectedAsset.id, { rotation: (selectedAsset.rotation + 15) % 360 })}>+15°</button>
                <button type="button" className="btn sm" onClick={() => onUpdateAsset(selectedAsset.id, { rotation: (selectedAsset.rotation + 90) % 360 })}>+90°</button>
              </div>
            </div>
          </div>
          <button type="button" className="btn danger" onClick={() => onDeleteAsset(selectedAsset.id)}>
            <Trash2 size={14} /> Delete Asset
          </button>
        </div>
      </aside>
    );
  }

  // --- TRANSITION CONNECTOR INSPECTOR ---
  if (selectedConn) {
    return (
      <aside className="side-panel right-panel" aria-label="Transition inspector">
        <div className="panel-header">
          <span className="panel-header-title">Auto-Transition Connector</span>
          <span className="panel-header-tag">{selectedConn.spec.kind.replace(/_/g, ' ')}</span>
        </div>
        <div className="panel-scroll">
          <div className="callout ok">
            <strong>{selectedConn.spec.summary}</strong>
            <br />
            {selectedConn.spec.citation}
          </div>
          <div className="insp-section">
            <div className="insp-section-title">Cross-Section Sync</div>
            <div className="insp-row">
              <span className="insp-label">Seam Mode</span>
              <div className="segmented">
                <button
                  type="button"
                  className={selectedConn.syncMode === 'linked' ? 'active' : ''}
                  onClick={() => onUpdateConnection(selectedConn.id, { syncMode: 'linked', customLengthFt: undefined })}
                  title="Keep both connected blocks 0.0 ft flush when editing either side"
                >
                  Linked (Flush)
                </button>
                <button
                  type="button"
                  className={selectedConn.syncMode !== 'linked' ? 'active' : ''}
                  onClick={() => onUpdateConnection(selectedConn.id, { syncMode: 'independent' })}
                  title="Allow independent cross-sections with an automatic MUTCD taper"
                >
                  Independent
                </button>
              </div>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0', lineHeight: 1.4 }}>
              {selectedConn.syncMode === 'linked'
                ? 'Editing lanes, bike, bus, or median on either side keeps this joint 0.0 ft flush.'
                : 'Independent mode lets you add/drop lanes or change medians with an automatic MUTCD taper.'}
            </p>
          </div>
          <div className="insp-section">
            <div className="insp-section-title">Taper Geometry</div>
            <div className="insp-row">
              <span className="insp-label">Rendered Length (ft)</span>
              <input
                type="number"
                className="insp-input mono"
                style={{ width: 72 }}
                min={0}
                max={400}
                value={selectedConn.customLengthFt ?? selectedConn.spec.recommendedLengthFt}
                onChange={(e) => onUpdateConnection(selectedConn.id, { customLengthFt: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div className="insp-row">
              <span className="insp-label">Full MUTCD Taper (L)</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{selectedConn.spec.realMutcdTaperFt} ft</span>
            </div>
            <div className="insp-row">
              <span className="insp-label">Drop Side</span>
              <div className="segmented">
                <button type="button" className={selectedConn.dropSide === 'outside' ? 'active' : ''} onClick={() => onUpdateConnection(selectedConn.id, { dropSide: 'outside' })}>Outside</button>
                <button type="button" className={selectedConn.dropSide === 'inside' ? 'active' : ''} onClick={() => onUpdateConnection(selectedConn.id, { dropSide: 'inside' })}>Inside</button>
              </div>
            </div>
            <Toggle label="MUTCD Fig. 3B-14 Merge Arrows" checked={selectedConn.showMergeArrows} onChange={(v) => onUpdateConnection(selectedConn.id, { showMergeArrows: v })} />
            <Toggle label="Compression Break Marks (//)" checked={selectedConn.showBreakMarks} onChange={(v) => onUpdateConnection(selectedConn.id, { showBreakMarks: v })} />
          </div>
          <button type="button" className="btn danger" onClick={() => onDeleteConnection(selectedConn.id)}>
            <Unlink size={14} /> Disconnect Blocks
          </button>
        </div>
      </aside>
    );
  }

  // --- WORK ZONE INSPECTOR ---
  if (selectedWz) {
    return (
      <aside className="side-panel right-panel" aria-label="Work zone inspector">
        <div className="panel-header">
          <span className="panel-header-title">Work Zone Overlay</span>
          <span className="panel-header-tag">{selectedWz.kind.replace('_', ' ')}</span>
        </div>
        <div className="panel-scroll">
          <div className="insp-section">
            <div className="insp-field">
              <label className="insp-label">Label</label>
              <input className="insp-input" value={selectedWz.label} onChange={(e) => onUpdateWorkZone(selectedWz.id, { label: e.target.value })} />
            </div>
            <div className="insp-grid-2">
              <div className="insp-field">
                <label className="insp-label">Width (ft)</label>
                <input type="number" className="insp-input mono" min={4} max={120} value={selectedWz.widthFt} onChange={(e) => onUpdateWorkZone(selectedWz.id, { widthFt: Math.max(4, Number(e.target.value) || 8) })} />
              </div>
              <div className="insp-field">
                <label className="insp-label">Height (ft)</label>
                <input type="number" className="insp-input mono" min={3} max={60} value={selectedWz.heightFt} onChange={(e) => onUpdateWorkZone(selectedWz.id, { heightFt: Math.max(3, Number(e.target.value) || 6) })} />
              </div>
            </div>
            <div className="insp-field">
              <label className="insp-label">Rotation (°)</label>
              <input type="number" className="insp-input mono" step={15} value={selectedWz.rotation} onChange={(e) => onUpdateWorkZone(selectedWz.id, { rotation: Number(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="insp-section">
            <div className="insp-section-title">MUTCD Part 6 Automation</div>
            <button
              type="button"
              className="btn primary"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => onAutoBuildTtc(selectedWz.id)}
            >
              ⚡ Auto-Build MUTCD TTC Setup
            </button>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '6px 0 0', lineHeight: 1.4 }}>
              Automatically places speed-based merging taper cones, buffer space, flashing arrow board, and A/B/C advance warning signs on the Instructor Solution Layer.
            </p>
          </div>
          <button type="button" className="btn danger" onClick={() => onDeleteWorkZone(selectedWz.id)}>
            <Trash2 size={14} /> Delete Work Zone
          </button>
        </div>
      </aside>
    );
  }

  // --- BLOCK INSPECTOR ---
  if (selectedBlock) {
    const b = selectedBlock;
    const isIntersection = b.type === 'intersection_4way' || b.type === 'intersection_t';
    const isStraight =
      b.type === 'urban_street' ||
      b.type === 'rural_highway' ||
      b.type === 'rural_passing_lane' ||
      b.type === 'interstate' ||
      b.type === 'trail_crossing' ||
      b.type === 'curve' ||
      b.type === 'bridge_river' ||
      b.type === 'canyon_road' ||
      b.type === 'runaway_truck_ramp';

    const updateSide = (side: 'top' | 'bottom', patch: Partial<SideSpec>) => {
      onUpdateBlock(b.id, (prev) => ({
        ...prev,
        profile: { ...prev.profile, [side]: { ...prev.profile[side], ...patch } },
      }));
    };

    const updateBothSides = (patch: Partial<SideSpec>) => {
      onUpdateBlock(b.id, (prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          top: { ...prev.profile.top, ...patch },
          bottom: { ...prev.profile.bottom, ...patch },
        },
      }));
    };

    const updateLeg = (legKey: 'west' | 'east' | 'north' | 'south', patch: Partial<IntersectionLegConfig>) => {
      onUpdateBlock(b.id, (prev) => updateIntersectionLeg(prev, legKey, patch));
    };

    const updateAllLegs = (patch: Partial<IntersectionLegConfig>) => {
      onUpdateBlock(b.id, (prev) => {
        if (!prev.legs) return prev;
        const next: RoadBlock = {
          ...prev,
          legs: {
            west: prev.legs.west.enabled ? { ...prev.legs.west, ...patch } : prev.legs.west,
            east: prev.legs.east.enabled ? { ...prev.legs.east, ...patch } : prev.legs.east,
            north: prev.legs.north.enabled ? { ...prev.legs.north, ...patch } : prev.legs.north,
            south: prev.legs.south.enabled ? { ...prev.legs.south, ...patch } : prev.legs.south,
          },
        };
        return ensureIntersectionArmClearance(next);
      });
    };

    return (
      <aside className="side-panel right-panel" aria-label="Selected block inspector">
        <div className="panel-header">
          <span className="panel-header-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.label}</span>
          <span className="panel-header-tag">{b.type.replace(/_/g, ' ')}</span>
        </div>

        <div className="inspector-subtabs" role="tablist" aria-label="Block inspector sections">
          {(
            [
              ['geometry', 'Geometry'],
              ['civil', 'Civil'],
              ['corridor', 'Corridor'],
              ['details', 'Details'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={blockTab === id}
              className={`inspector-subtab ${blockTab === id ? 'active' : ''}`}
              onClick={() => setBlockTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="panel-scroll">
          {blockTab === 'geometry' &&
            !isIntersection &&
            b.type !== 'roundabout' &&
            b.type !== 'spui' &&
            b.type !== 'cfi' && <TypicalSectionPreview block={b} isEngineer={isEngineer} />}

          {/* General Geometry */}
          {blockTab === 'geometry' && (
            <div className="insp-section">
            <div className="insp-section-title">
              <span>Block Geometry</span>
              <button type="button" className="btn sm" onClick={() => onSaveCustomBlock(b.id)} title="Save to My Agency Blocks">
                <Bookmark size={11} /> Save
              </button>
            </div>
            <div className="insp-field">
              <label className="insp-label">Block Label</label>
              <input className="insp-input" value={b.label} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, label: e.target.value }))} />
            </div>
            <div className="insp-grid-2">
              <div className="insp-field">
                <label className="insp-label">Length (ft)</label>
                <input
                  type="number"
                  className="insp-input mono"
                  min={40}
                  max={480}
                  step={4}
                  value={b.length}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, length: Math.max(40, Math.min(480, Number(e.target.value) || 60)) }))}
                />
              </div>
              <div className="insp-field">
                <label className="insp-label">Speed (mph)</label>
                <select
                  className="insp-select"
                  value={b.profile.speedLimit}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, speedLimit: Number(e.target.value) } }))}
                >
                  {[20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80].map((s) => (
                    <option key={s} value={s}>{s} mph</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Power User Numeric Position & Lane Width Overrides */}
            {isEngineer && (
              <>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label">Center X (ft)</label>
                    <input type="number" className="insp-input mono" value={Math.round(b.x)} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, x: Number(e.target.value) || 0 }))} />
                  </div>
                  <div className="insp-field">
                    <label className="insp-label">Center Y (ft)</label>
                    <input type="number" className="insp-input mono" value={Math.round(b.y)} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, y: Number(e.target.value) || 0 }))} />
                  </div>
                </div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label">Lane Width (ft)</label>
                    <input
                      type="number"
                      className="insp-input mono"
                      min={9}
                      max={14}
                      step={0.5}
                      value={b.profile.laneWidth}
                      onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, laneWidth: Math.max(9, Math.min(14, Number(e.target.value) || 12)) } }))}
                    />
                  </div>
                  <div className="insp-field">
                    <label className="insp-label">Real Length (ft)</label>
                    <input
                      type="number"
                      className="insp-input mono"
                      min={40}
                      max={2500}
                      step={20}
                      value={b.realLengthFt ?? b.length}
                      onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, realLengthFt: Math.max(40, Number(e.target.value) || p.length) }))}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="insp-row">
              <span className="insp-label">Rotation ({b.rotation}°)</span>
              <button type="button" className="btn sm" onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))}>
                <RotateCw size={12} /> +90°
              </button>
            </div>
            <Toggle label="Compression Break Marks (//)" checked={!!b.showBreakMarks} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, showBreakMarks: v }))} />
            </div>
          )}

          {/* PHASE 2: CORRIDOR & STATIONING */}
          {blockTab === 'corridor' && (() => {
            const staMap = computeCorridorStationing(blocks, connections);
            const sta = staMap.get(b.id);
            const linkedEdges = connections.filter((c) => c.fromBlockId === b.id || c.toBlockId === b.id);
            const hasLinks = linkedEdges.length > 0;
            const isRoot = !connections.some((c) => c.toBlockId === b.id);
            return (
              <div className="insp-section">
                <div className="insp-section-title">Corridor &amp; Stationing</div>
                {sta && (
                  <div className="insp-row">
                    <span className="insp-label">Station Range</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#2563EB' }}>
                      {sta.startLabel} → {sta.endLabel}
                    </span>
                  </div>
                )}
                {isRoot && (
                  <div className="insp-row">
                    <span className="insp-label">Start Station (ft)</span>
                    <input
                      type="number"
                      className="insp-input mono"
                      style={{ width: 78 }}
                      min={0}
                      max={50000}
                      step={100}
                      value={b.stationStartFt ?? 0}
                      onChange={(e) =>
                        onUpdateBlock(b.id, (p) => ({
                          ...p,
                          stationStartFt: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                  </div>
                )}
                <div className="insp-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={`btn sm ${sheet.showEngineeringQa ? 'primary' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => onUpdateSheet({ showEngineeringQa: !sheet.showEngineeringQa })}
                  >
                    {sheet.showEngineeringQa ? '✓ QA Overlay On' : 'Engineering QA'}
                  </button>
                  {hasLinks && (
                    <button
                      type="button"
                      className="btn sm"
                      style={{ flex: 1 }}
                      onClick={() => onSyncCorridor(b.id)}
                      title="Link and sync this block's cross-section across the entire connected corridor"
                    >
                      Sync Corridor
                    </button>
                  )}
                </div>
                {hasLinks && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                    {linkedEdges.map((c) => {
                      const portName = c.fromBlockId === b.id ? c.fromPortId : c.toPortId;
                      const isLinked = c.syncMode === 'linked';
                      return (
                        <div key={c.id} className="insp-row" style={{ background: 'var(--surface-subtle)', padding: '4px 6px', borderRadius: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase' }}>{portName} Joint</span>
                          <button
                            type="button"
                            className={`btn sm ${isLinked ? 'primary' : ''}`}
                            onClick={() => onUpdateConnection(c.id, { syncMode: isLinked ? 'independent' : 'linked', customLengthFt: isLinked ? c.customLengthFt : undefined })}
                          >
                            {isLinked ? 'Linked Flush' : 'Independent'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* PHASE 2: AASHTO SWEPT-PATH TURNING CHECK (Intersections) */}
          {blockTab === 'corridor' && (b.type === 'intersection_4way' || b.type === 'intersection_t') && (() => {
            const sp = b.sweptPathCheck ?? { vehicle: 'none' as DesignVehicleId, leg: 'west' as IntersectionLegKey, movement: 'right' as const };
            const activeResult =
              sp.vehicle !== 'none'
                ? computeIntersectionSweptPath(b, sp.vehicle, sp.leg, sp.movement)
                : null;
            const updateSp = (patch: Partial<typeof sp>) =>
              onUpdateBlock(b.id, (p) => ({
                ...p,
                sweptPathCheck: { ...sp, ...patch },
              }));
            return (
              <div className="insp-section">
                <div className="insp-section-title">AASHTO Swept-Path Turning Check</div>
                <div className="insp-row">
                  <span className="insp-label">Design Vehicle</span>
                  <div className="segmented">
                    {(['none', 'P', 'BUS-40', 'WB-67'] as DesignVehicleId[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={sp.vehicle === v ? 'active' : ''}
                        onClick={() => updateSp({ vehicle: v })}
                        title={v === 'none' ? 'Hide turning template' : DESIGN_VEHICLES[v].name}
                      >
                        {v === 'none' ? 'Off' : v}
                      </button>
                    ))}
                  </div>
                </div>
                {sp.vehicle !== 'none' && (
                  <>
                    <div className="insp-row">
                      <span className="insp-label">Approach Leg</span>
                      <div className="segmented">
                        {(['west', 'east', 'north', 'south'] as IntersectionLegKey[]).map((lg) => (
                          <button
                            key={lg}
                            type="button"
                            className={sp.leg === lg ? 'active' : ''}
                            onClick={() => updateSp({ leg: lg })}
                          >
                            {lg[0].toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="insp-row">
                      <span className="insp-label">Turn Movement</span>
                      <div className="segmented">
                        <button
                          type="button"
                          className={sp.movement === 'right' ? 'active' : ''}
                          onClick={() => updateSp({ movement: 'right' })}
                        >
                          Right Turn
                        </button>
                        <button
                          type="button"
                          className={sp.movement === 'left' ? 'active' : ''}
                          onClick={() => updateSp({ movement: 'left' })}
                        >
                          Left Turn
                        </button>
                      </div>
                    </div>
                    {activeResult && (
                      <div className={`callout ${activeResult.clearsCurb ? 'ok' : 'warn'}`} style={{ marginTop: 6 }}>
                        <strong>{activeResult.clearsCurb ? '✓ Clears Curb Return' : '⚠ Curb Encroachment'}</strong>
                        <br />
                        {activeResult.summary}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* PHASE 3: LIVE TYPICAL CROSS-SECTION & OPENROADS CIVIL FEATURES (Straight / Corridor Blocks) */}
          {blockTab === 'civil' && (isIntersection || b.type === 'roundabout' || b.type === 'spui' || b.type === 'cfi') && (
            <div className="insp-section">
              <div className="insp-section-title">Junction Civil &amp; Overlays</div>
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 8px', lineHeight: 1.45 }}>
                Extend roads off this junction using the blue <strong>+</strong> port buttons to add subsurface utilities, auto-spaced streetlights, sound walls, and R/W lines along each approach corridor.
              </p>
              <Toggle
                label="Engineering QA Overlay (DM 9.1)"
                checked={!!sheet.showEngineeringQa}
                onChange={(v) => onUpdateSheet({ showEngineeringQa: v })}
              />
              <Toggle
                label="Materials / BOM Schedule Table"
                checked={!!sheet.showBomTable}
                onChange={(v) => onUpdateSheet({ showBomTable: v })}
              />
            </div>
          )}

          {blockTab === 'civil' && !isIntersection && b.type !== 'roundabout' && b.type !== 'spui' && b.type !== 'cfi' && (() => {
            const utils = b.utilities ?? [];
            const hasTypical = utils.length > 0;
            const light = b.lighting ?? { layout: 'none' as LightingLayout, spacingFt: b.profile.roadClass === 'freeway' ? 160 : 100, showLightPools: false };
            const cf = b.civilFeatures ?? {};
            const updateCf = (patch: Partial<typeof cf>) =>
              onUpdateBlock(b.id, (p) => ({
                ...p,
                civilFeatures: { ...(p.civilFeatures ?? {}), ...patch },
              }));
            const updateLight = (patch: Partial<typeof light>) =>
              onUpdateBlock(b.id, (p) => ({
                ...p,
                lighting: { ...light, ...patch },
              }));
            const addUtility = (kind: UtilityKind) => {
              const meta = APWA_UTILITY_META[kind];
              onUpdateBlock(b.id, (p) => ({
                ...p,
                utilities: [
                  ...(p.utilities ?? []),
                  {
                    id: nextId('utl'),
                    kind,
                    offsetFt: getSuggestedUtilityOffset(p, kind),
                    label: meta.defaultLabel,
                    sueLevel: 'QL-B' as SueQualityLevel,
                    depthFt: meta.defaultDepthFt,
                    hasManholes: meta.hasManholes,
                  },
                ],
              }));
            };
            const hasGrassStrip = (b.profile.bottom.parkStripWidth ?? 0) > 0 || (b.profile.top.parkStripWidth ?? 0) > 0;

            return (
              <>
                <TypicalSectionPreview block={b} isEngineer={isEngineer} />

                <div className="insp-section">
                  <div className="insp-section-title">Utilities, Lighting &amp; Civil</div>
                  {hasGrassStrip && (
                    <div className="callout ok" style={{ marginBottom: 6, fontSize: 10.5 }}>
                      Grass park strip active ({Math.max(b.profile.bottom.parkStripWidth, b.profile.top.parkStripWidth)}&apos;) — curbside utilities auto-routed inside the grass utility corridor.
                    </div>
                  )}

                  {/* SIMPLE + ENGINEER: 1-Click Typical Utilities */}
                  <Toggle
                    label="Typical Subsurface Utilities (APWA)"
                    checked={hasTypical}
                    onChange={(v) =>
                      onUpdateBlock(b.id, (p) => ({
                        ...p,
                        utilities: v ? createTypicalUtilitiesForBlock(p) : [],
                      }))
                    }
                  />

                  {/* ENGINEER MODE: Fine-grained APWA Utility Run Editor */}
                  {isEngineer && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4, marginBottom: 6 }}>
                      {utils.map((u) => {
                        const meta = APWA_UTILITY_META[u.kind];
                        return (
                          <div
                            key={u.id}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '10px 1fr 48px 54px 20px',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 4px',
                              background: 'var(--surface-subtle)',
                              borderRadius: 5,
                            }}
                          >
                            <span style={{ width: 8, height: 8, borderRadius: 99, background: meta.color }} />
                            <input
                              className="insp-input"
                              style={{ fontSize: 10.5, padding: '2px 4px' }}
                              value={u.label}
                              onChange={(e) =>
                                onUpdateBlock(b.id, (p) => ({
                                  ...p,
                                  utilities: (p.utilities ?? []).map((x) =>
                                    x.id === u.id ? { ...x, label: e.target.value } : x,
                                  ),
                                }))
                              }
                            />
                            <input
                              type="number"
                              className="insp-input mono"
                              style={{ fontSize: 10.5, padding: '2px 4px' }}
                              title="Offset from centerline (ft)"
                              value={u.offsetFt}
                              onChange={(e) =>
                                onUpdateBlock(b.id, (p) => ({
                                  ...p,
                                  utilities: (p.utilities ?? []).map((x) =>
                                    x.id === u.id ? { ...x, offsetFt: Number(e.target.value) || 0 } : x,
                                  ),
                                }))
                              }
                            />
                            <select
                              className="insp-select"
                              style={{ fontSize: 10, padding: '2px' }}
                              value={u.sueLevel}
                              onChange={(e) =>
                                onUpdateBlock(b.id, (p) => ({
                                  ...p,
                                  utilities: (p.utilities ?? []).map((x) =>
                                    x.id === u.id ? { ...x, sueLevel: e.target.value as SueQualityLevel } : x,
                                  ),
                                }))
                              }
                            >
                              <option value="QL-A">QL-A</option>
                              <option value="QL-B">QL-B</option>
                              <option value="QL-C">QL-C</option>
                              <option value="QL-D">QL-D</option>
                            </select>
                            <button
                              type="button"
                              className="btn sm danger"
                              style={{ padding: 2, minWidth: 18 }}
                              onClick={() =>
                                onUpdateBlock(b.id, (p) => ({
                                  ...p,
                                  utilities: (p.utilities ?? []).filter((x) => x.id !== u.id),
                                }))
                              }
                              title="Remove utility run"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                        {(['fiber_its', 'water', 'storm', 'sewer', 'gas', 'electric'] as UtilityKind[]).map((uk) => (
                          <button
                            key={uk}
                            type="button"
                            className="btn sm"
                            style={{ fontSize: 10, padding: '2px 5px' }}
                            onClick={() => addUtility(uk)}
                          >
                            + {APWA_UTILITY_META[uk].code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SIMPLE + ENGINEER: Corridor Roadway Lighting */}
                  <div className="insp-row">
                    <span className="insp-label">Streetlights</span>
                    <select
                      className="insp-select"
                      style={{ width: 132 }}
                      value={light.layout}
                      onChange={(e) => updateLight({ layout: e.target.value as LightingLayout })}
                    >
                      <option value="none">Off</option>
                      <option value="curbside_staggered">Curbside Staggered</option>
                      <option value="curbside_opposite">Curbside Opposite</option>
                      <option value="median_double">Median Double-Arm</option>
                      <option value="high_mast">High-Mast Freeway</option>
                    </select>
                  </div>
                  {light.layout !== 'none' && (
                    <>
                      <Toggle
                        label="Photometric Light Pools"
                        checked={!!light.showLightPools}
                        onChange={(v) => updateLight({ showLightPools: v })}
                      />
                      {isEngineer && (
                        <div className="insp-row">
                          <span className="insp-label">Pole Spacing (ft)</span>
                          <input
                            type="number"
                            className="insp-input mono"
                            style={{ width: 68 }}
                            min={40}
                            max={300}
                            step={10}
                            value={light.spacingFt}
                            onChange={(e) => updateLight({ spacingFt: Math.max(40, Number(e.target.value) || 120) })}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* SIMPLE + ENGINEER: Sound Walls & R/W */}
                  <div className="insp-row">
                    <span className="insp-label">Sound / Noise Wall</span>
                    <select
                      className="insp-select"
                      style={{ width: 112 }}
                      value={cf.soundWallSide ?? 'none'}
                      onChange={(e) => updateCf({ soundWallSide: e.target.value as 'none' | 'top' | 'bottom' | 'both' })}
                    >
                      <option value="none">None</option>
                      <option value="top">Top Side</option>
                      <option value="bottom">Bottom Side</option>
                      <option value="both">Both Sides</option>
                    </select>
                  </div>

                  <Toggle
                    label="Right-of-Way (R/W) Lines"
                    checked={!!cf.showRowLines}
                    onChange={(v) => updateCf({ showRowLines: v, rowOffsetFt: cf.rowOffsetFt ?? 10, pueOffsetFt: v ? (cf.pueOffsetFt ?? 8) : 0 })}
                  />

                  {/* ENGINEER MODE: Retaining Walls, Cut/Fill Slope Ticks & Cross-Road Culverts */}
                  {isEngineer && (
                    <>
                      <div className="insp-row">
                        <span className="insp-label">Retaining Wall</span>
                        <select
                          className="insp-select"
                          style={{ width: 112 }}
                          value={cf.retainingWallSide ?? 'none'}
                          onChange={(e) => updateCf({ retainingWallSide: e.target.value as 'none' | 'top' | 'bottom' | 'both' })}
                        >
                          <option value="none">None</option>
                          <option value="top">Top Side</option>
                          <option value="bottom">Bottom Side</option>
                          <option value="both">Both Sides</option>
                        </select>
                      </div>
                      <div className="insp-row">
                        <span className="insp-label">Cut / Fill Slopes</span>
                        <select
                          className="insp-select"
                          style={{ width: 112 }}
                          value={cf.cutFillSlopes ?? 'none'}
                          onChange={(e) => updateCf({ cutFillSlopes: e.target.value as 'none' | 'cut' | 'fill' | 'both' })}
                        >
                          <option value="none">None</option>
                          <option value="fill">Fill Embankment</option>
                          <option value="cut">Cut Slope</option>
                        </select>
                      </div>
                      <div className="insp-row">
                        <span className="insp-label">Cross-Road Culverts</span>
                        <Stepper
                          value={cf.culvertCount ?? 0}
                          min={0}
                          max={3}
                          onChange={(n) => updateCf({ culvertCount: n })}
                        />
                      </div>
                    </>
                  )}
                </div>
              </>
            );
          })()}

          {/* RIVER BRIDGE CONTROLS */}
          {blockTab === 'geometry' && (
            <>
          {b.type === 'bridge_river' && (
            <div className="insp-section">
              <div className="insp-section-title">Bridge &amp; River Crossing</div>
              <div className="insp-field">
                <label className="insp-label">Crossing Beneath Bridge</label>
                <select
                  className="insp-select"
                  value={b.bridgeCrossing ?? 'river'}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, bridgeCrossing: e.target.value as 'river' | 'roadway' | 'canyon_gorge' }))}
                >
                  <option value="river">Flowing River (Ripples &amp; Rip-Rap Banks)</option>
                  <option value="canyon_gorge">Canyon Gorge River (Rock Walls)</option>
                  <option value="roadway">Grade-Separated Roadway Underpass</option>
                </select>
              </div>
              <div className="insp-row">
                <span className="insp-label">River / Span Width ({b.riverWidthFt ?? 48}&apos;)</span>
                <input
                  type="range"
                  className="range-input"
                  style={{ width: 110 }}
                  min={24}
                  max={80}
                  value={b.riverWidthFt ?? 48}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, riverWidthFt: Number(e.target.value) }))}
                />
              </div>
              <div className="insp-row">
                <span className="insp-label">River Skew ({b.riverAngleDeg ?? 14}°)</span>
                <input
                  type="range"
                  className="range-input"
                  style={{ width: 110 }}
                  min={-35}
                  max={35}
                  value={b.riverAngleDeg ?? 14}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, riverAngleDeg: Number(e.target.value) }))}
                />
              </div>
              <Toggle
                label="Approach W-Beam Guardrails"
                checked={b.bridgeGuardrailApproach !== false}
                onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, bridgeGuardrailApproach: v }))}
              />
            </div>
          )}

          {/* CANYON DRIVING ROADWAY SHAPING */}
          {b.type === 'canyon_road' && (
            <div className="insp-section">
              <div className="insp-section-title">Canyon Roadway Shaping</div>
              <div className="insp-row">
                <span className="insp-label">S-Curve Swing ({b.canyonAmplitudeFt ?? 14}&apos;)</span>
                <input
                  type="range"
                  className="range-input"
                  style={{ width: 115 }}
                  min={0}
                  max={24}
                  value={b.canyonAmplitudeFt ?? 14}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, canyonAmplitudeFt: Number(e.target.value) }))}
                />
              </div>
              <div className="insp-row">
                <span className="insp-label">Curve Waves</span>
                <div className="segmented">
                  <button type="button" className={(b.canyonWaves ?? 1) === 1 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, canyonWaves: 1 }))}>1 S-Bend</button>
                  <button type="button" className={b.canyonWaves === 2 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, canyonWaves: 2 }))}>2 S-Curves</button>
                </div>
              </div>
              <div className="insp-grid-2">
                <div className="insp-field">
                  <label className="insp-label">Rock Cliff Wall</label>
                  <select className="insp-select" value={b.canyonRockSide ?? 'top'} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, canyonRockSide: e.target.value as 'top' | 'bottom' | 'both' }))}>
                    <option value="top">North / Top</option>
                    <option value="bottom">South / Bottom</option>
                    <option value="both">Both (Narrow Gorge)</option>
                  </select>
                </div>
                <div className="insp-field">
                  <label className="insp-label">Canyon River</label>
                  <select className="insp-select" value={b.canyonRiverSide ?? 'bottom'} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, canyonRiverSide: e.target.value as 'none' | 'top' | 'bottom' }))}>
                    <option value="bottom">South / Valley</option>
                    <option value="top">North / Top</option>
                    <option value="none">No River</option>
                  </select>
                </div>
              </div>
              <div className="insp-field">
                <label className="insp-label">Drop-Off Safety Barrier</label>
                <select className="insp-select" value={b.canyonBarrierType ?? 'guardrail'} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, canyonBarrierType: e.target.value as RoadsideBarrierType }))}>
                  <option value="guardrail">W-Beam Guardrail</option>
                  <option value="concrete">Concrete Jersey Barrier</option>
                  <option value="cable">High-Tension Cable Barrier</option>
                  <option value="delineators">Delineator Posts</option>
                  <option value="none">None</option>
                </select>
              </div>
            </div>
          )}

          {/* RUNAWAY TRUCK RAMP CONTROLS */}
          {b.type === 'runaway_truck_ramp' && (
            <div className="insp-section">
              <div className="insp-section-title">Runaway Truck Ramp (Escape Bed)</div>
              <div className="insp-row">
                <span className="insp-label">Ramp Side</span>
                <div className="segmented">
                  <button type="button" className={(b.escapeRampSide ?? 'bottom') === 'bottom' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, escapeRampSide: 'bottom' }))}>EB Right</button>
                  <button type="button" className={b.escapeRampSide === 'top' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, escapeRampSide: 'top' }))}>WB Right</button>
                </div>
              </div>
              <div className="insp-row">
                <span className="insp-label">Downgrade (%)</span>
                <Stepper value={b.escapeGradePercent ?? 6} min={3} max={10} onChange={(n) => onUpdateBlock(b.id, (p) => ({ ...p, escapeGradePercent: n }))} />
              </div>
            </div>
          )}

          {/* MEDIAN BRT / TRAX STATION CONTROLS */}
          {b.type === 'median_bus_station' && (
            <div className="insp-section">
              <div className="insp-section-title">UTA Median Transit Station</div>
              <div className="segmented full">
                <button
                  type="button"
                  className={(b.stationCrossoverMode ?? 'bus_crossover') === 'bus_crossover' ? 'active' : ''}
                  onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, stationCrossoverMode: 'bus_crossover' }))}
                >
                  BRT Bus (R-Door X)
                </button>
                <button
                  type="button"
                  className={b.stationCrossoverMode === 'trax_center' ? 'active' : ''}
                  onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, stationCrossoverMode: 'trax_center' }))}
                >
                  TRAX Center Rail
                </button>
              </div>
              <div className="callout">
                {(b.stationCrossoverMode ?? 'bus_crossover') === 'bus_crossover'
                  ? 'EB & WB bus lanes braid before & after the center island so right-side bus doors open directly onto the median platform.'
                  : 'Double-track UTA TRAX light rail frames a center island platform with yellow tactile boarding edges.'}
              </div>
              <Toggle label="Station Shelter Canopy" checked={b.stationHasCanopy !== false} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, stationHasCanopy: v }))} />
            </div>
          )}

          {/* EXIT RAMP DESIGN PICKER */}
          {b.type === 'exit_ramp' && (
            <div className="insp-section">
              <div className="insp-section-title">US Exit Ramp Design (8 Types)</div>
              <select
                id="exit-ramp-select"
                className="insp-select"
                value={b.exitRampDesign ?? 'parallel_decel_1lane'}
                onChange={(e) => {
                  const val = e.target.value as ExitRampType;
                  onUpdateBlock(b.id, (p) => ({ ...p, exitRampDesign: val }));
                }}
              >
                {EXIT_RAMP_CATALOG.map((m) => (<option key={m.id} value={m.id}>{m.label}</option>))}
              </select>
              <div className="insp-row">
                <span className="insp-label">Ramp Placement</span>
                <div className="segmented">
                  <button type="button" className={(b.rampSide ?? 'bottom') === 'bottom' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'bottom' }))}>EB</button>
                  <button type="button" className={b.rampSide === 'top' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'top' }))}>WB</button>
                  <button type="button" className={b.rampSide === 'both' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'both' }))}>Both</button>
                </div>
              </div>
              <Toggle label="UDOT Express Dotted Access" checked={b.expressDottedAccess !== false} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, expressDottedAccess: v }))} />
              <Toggle label="Gore Chevron Hatching" checked={b.goreChevrons !== false} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, goreChevrons: v }))} />
            </div>
          )}

          {/* ENTRANCE RAMP DESIGN PICKER */}
          {b.type === 'entrance_ramp' && (
            <div className="insp-section">
              <div className="insp-section-title">US Entrance Ramp Design (8 Types)</div>
              <select
                id="entrance-ramp-select"
                className="insp-select"
                value={b.entranceRampDesign ?? 'parallel_accel_1lane'}
                onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, entranceRampDesign: e.target.value as EntranceRampType }))}
              >
                {ENTRANCE_RAMP_CATALOG.map((m) => (<option key={m.id} value={m.id}>{m.label}</option>))}
              </select>
              <div className="insp-row">
                <span className="insp-label">Ramp Placement</span>
                <div className="segmented">
                  <button type="button" className={(b.rampSide ?? 'bottom') === 'bottom' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'bottom' }))}>EB</button>
                  <button type="button" className={b.rampSide === 'top' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'top' }))}>WB</button>
                  <button type="button" className={b.rampSide === 'both' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, rampSide: 'both' }))}>Both</button>
                </div>
              </div>
              <Toggle label="UDOT Express Dotted Access" checked={b.expressDottedAccess !== false} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, expressDottedAccess: v }))} />
              <Toggle label="Gore Chevron Hatching" checked={b.goreChevrons !== false} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, goreChevrons: v }))} />
            </div>
          )}

          {/* ROUNDABOUT CONTROLS */}
          {b.type === 'roundabout' && (
            <div className="insp-section">
              <div className="insp-section-title">Roundabout Geometry</div>
              <div className="insp-row">
                <span className="insp-label">Circulatory Lanes</span>
                <div className="segmented">
                  <button type="button" className={(b.roundaboutLanes ?? 1) === 1 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, roundaboutLanes: 1, roundaboutDiameterFt: 56 }))}>1-Lane</button>
                  <button type="button" className={b.roundaboutLanes === 2 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, roundaboutLanes: 2, roundaboutDiameterFt: 74 }))}>2-Lane</button>
                </div>
              </div>
              <div className="insp-row">
                <span className="insp-label">Legs</span>
                <div className="segmented">
                  <button type="button" className={b.roundaboutLegs === 3 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, roundaboutLegs: 3 }))}>3-Leg</button>
                  <button type="button" className={(b.roundaboutLegs ?? 4) === 4 ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, roundaboutLegs: 4 }))}>4-Leg</button>
                </div>
              </div>
              <Toggle label="Right-Turn Bypass Lane" checked={!!b.roundaboutBypassLane} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, roundaboutBypassLane: v }))} />
            </div>
          )}

          {/* CFI (CONTINUOUS FLOW INTERSECTION) CONTROLS */}
          {b.type === 'cfi' && (
            <div className="insp-section">
              <div className="insp-section-title">CFI Displaced Left-Turn Geometry</div>
              <div className="insp-row">
                <span className="insp-label">Cross-Street Skew ({b.skewAngleDeg ?? 90}°)</span>
                <input
                  type="range"
                  className="range-input"
                  style={{ width: 115 }}
                  min={70}
                  max={110}
                  step={2}
                  value={b.skewAngleDeg ?? 90}
                  onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, skewAngleDeg: Number(e.target.value) }))}
                />
              </div>
              <Toggle
                label="Channelized Right-Turn Slip Lanes"
                checked={!!b.cfiRightTurnSlip}
                onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, cfiRightTurnSlip: v }))}
              />
            </div>
          )}

          {/* CURVE CONTROLS */}
          {b.type === 'curve' && (
            <div className="insp-section">
              <div className="insp-section-title">Curve Geometry</div>
              <div className="insp-row">
                <span className="insp-label">Angle</span>
                <div className="segmented">
                  {([30, 45, 90] as const).map((a) => (
                    <button key={a} type="button" className={(b.curveAngleDeg ?? 45) === a ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, curveAngleDeg: a }))}>{a}°</button>
                  ))}
                </div>
              </div>
              <div className="insp-row">
                <span className="insp-label">Direction</span>
                <div className="segmented">
                  <button type="button" className={(b.curveDirection ?? 'right') === 'left' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, curveDirection: 'left' }))}>Left</button>
                  <button type="button" className={(b.curveDirection ?? 'right') === 'right' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, curveDirection: 'right' }))}>Right</button>
                </div>
              </div>
            </div>
          )}

          {/* STRAIGHT / CORRIDOR LANES, FLEX LANES, BARRIERS & TRANSIT */}
          {(isStraight || b.type === 'exit_ramp' || b.type === 'entrance_ramp' || b.type === 'median_bus_station') && (
            <>
              <div className="insp-section">
                <div className="insp-section-title">Lanes &amp; Median (Auto-Reconnects!)</div>
                <div className="insp-row">
                  <span className="insp-label">WB / NB Through Lanes</span>
                  <Stepper value={b.profile.top.lanes} min={1} max={5} onChange={(n) => updateSide('top', { lanes: n })} />
                </div>
                <div className="insp-row">
                  <span className="insp-label">EB / SB Through Lanes</span>
                  <Stepper value={b.profile.bottom.lanes} min={1} max={5} onChange={(n) => updateSide('bottom', { lanes: n })} />
                </div>
                {b.type !== 'median_bus_station' && (
                  <div className="insp-field">
                    <label className="insp-label">Median / Centerline</label>
                    <select
                      className="insp-select"
                      value={b.profile.medianType}
                      onChange={(e) =>
                        onUpdateBlock(b.id, (p) => ({
                          ...p,
                          profile: {
                            ...p.profile,
                            medianType: e.target.value as MedianType,
                            lightRail: e.target.value === 'light_rail' ? true : p.profile.lightRail,
                          },
                        }))
                      }
                    >
                      <option value="double_yellow">Double Solid Yellow</option>
                      <option value="passing_both">Rural Passing (Broken Yellow)</option>
                      <option value="passing_eb">Passing EB Only</option>
                      <option value="passing_wb">Passing WB Only</option>
                      <option value="twltl">Two-Way Left Turn (TWLTL)</option>
                      <option value="flex_lane">UDOT Reversible Flex Lane</option>
                      <option value="painted">Painted Hatch Median</option>
                      <option value="raised">Raised Concrete Median</option>
                      <option value="jersey_barrier">Jersey Concrete Barrier</option>
                      <option value="cable_barrier">High-Tension Cable Barrier</option>
                      <option value="depressed_grass">Depressed Grass Median</option>
                      <option value="light_rail">UTA TRAX Light Rail Center</option>
                    </select>
                  </div>
                )}
                {b.profile.medianType === 'flex_lane' && (
                  <div className="insp-row">
                    <span className="insp-label">Flex Lane Flow</span>
                    <div className="segmented">
                      <button type="button" className={(b.profile.flexDirection ?? 'eb') === 'eb' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, flexDirection: 'eb' } }))}>EB →</button>
                      <button type="button" className={b.profile.flexDirection === 'wb' ? 'active' : ''} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, flexDirection: 'wb' } }))}>← WB</button>
                    </div>
                  </div>
                )}
              </div>

              {b.type !== 'median_bus_station' && (
                <div className="insp-section">
                  <div className="insp-section-title">Paint, Bike, Bus, Safety &amp; Rail</div>
                  <Toggle label="Green Bike Lane (EB/SB)" checked={b.profile.bottom.bikeLane} variant="bike" onChange={(v) => updateSide('bottom', { bikeLane: v, bikeGreenPaint: true })} />
                  <Toggle label="Green Bike Lane (WB/NB)" checked={b.profile.top.bikeLane} variant="bike" onChange={(v) => updateSide('top', { bikeLane: v, bikeGreenPaint: true })} />
                  <Toggle label="Red Bus Lane (EB/SB)" checked={b.profile.bottom.busLane} variant="bus" onChange={(v) => updateSide('bottom', { busLane: v, busRedPaint: true })} />
                  <Toggle label="Red Bus Lane (WB/NB)" checked={b.profile.top.busLane} variant="bus" onChange={(v) => updateSide('top', { busLane: v, busRedPaint: true })} />
                  <Toggle label="Multipurpose Trail (Top)" checked={b.profile.top.multipurposeTrail} onChange={(v) => updateSide('top', { multipurposeTrail: v })} />
                  <Toggle label="Light Rail (UTA TRAX)" checked={b.profile.lightRail} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, lightRail: v } }))} />
                  {b.profile.lightRail && (
                    <Toggle label="TRAX Station Platform" checked={b.profile.lightRailPlatform} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, lightRailPlatform: v } }))} />
                  )}
                  <Toggle label="HOV / UDOT Express Lane" checked={b.profile.bottom.hovLane} onChange={(v) => { updateSide('bottom', { hovLane: v }); updateSide('top', { hovLane: v }); }} />
                  {b.profile.bottom.hovLane && isEngineer && (
                    <select className="insp-select" value={b.profile.bottom.hovType} onChange={(e) => { const ht = e.target.value as HovType; updateSide('bottom', { hovType: ht }); updateSide('top', { hovType: ht }); }}>
                      <option value="buffer_double_white">UDOT 8&quot; Double Solid White</option>
                      <option value="express_dotted_access">UDOT 8&quot; Dotted Access Zone</option>
                      <option value="continuous">Continuous Access</option>
                      <option value="barrier">Barrier-Separated</option>
                    </select>
                  )}
                  <Toggle label="Shoulder Rumble Strips" checked={b.profile.bottom.rumbleStrips} onChange={(v) => { updateSide('bottom', { rumbleStrips: v }); updateSide('top', { rumbleStrips: v }); }} />
                  <Toggle label="Centerline Rumble Strips" checked={!!b.profile.centerlineRumbleStrips} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, centerlineRumbleStrips: v } }))} />

                  {/* Roadside Safety Barriers (Guardrail, Concrete, Cable, Delineators) */}
                  <div className="insp-grid-2">
                    <div className="insp-field">
                      <label className="insp-label">Top Barrier</label>
                      <select className="insp-select" value={b.profile.top.barrierType ?? 'none'} onChange={(e) => updateSide('top', { barrierType: e.target.value as RoadsideBarrierType })}>
                        <option value="none">None</option>
                        <option value="guardrail">Guardrail</option>
                        <option value="concrete">Concrete</option>
                        <option value="cable">Cable</option>
                        <option value="delineators">Delineators</option>
                      </select>
                    </div>
                    <div className="insp-field">
                      <label className="insp-label">Bottom Barrier</label>
                      <select className="insp-select" value={b.profile.bottom.barrierType ?? 'none'} onChange={(e) => updateSide('bottom', { barrierType: e.target.value as RoadsideBarrierType })}>
                        <option value="none">None</option>
                        <option value="guardrail">Guardrail</option>
                        <option value="concrete">Concrete</option>
                        <option value="cable">Cable</option>
                        <option value="delineators">Delineators</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* SIDEWALKS & GRASS PARK STRIP (UTILITY CORRIDOR) */}
              {b.profile.roadClass !== 'freeway' && b.type !== 'bridge_river' && b.type !== 'canyon_road' && b.type !== 'runaway_truck_ramp' && (() => {
                const hasSw = (b.profile.bottom.sidewalkWidth ?? 0) > 0 || (b.profile.top.sidewalkWidth ?? 0) > 0;
                const parkW = Math.max(b.profile.bottom.parkStripWidth ?? 0, b.profile.top.parkStripWidth ?? 0);
                const hasPark = parkW > 0;
                return (
                  <div className="insp-section">
                    <div className="insp-section-title">Sidewalks &amp; Grass Park Strip</div>
                    <Toggle
                      label="Curb & Sidewalks"
                      checked={hasSw}
                      onChange={(v) =>
                        updateBothSides({
                          curbAndGutter: v ? true : b.profile.bottom.curbAndGutter,
                          sidewalkWidth: v ? 6 : 0,
                          parkStripWidth: v ? b.profile.bottom.parkStripWidth : 0,
                        })
                      }
                    />
                    <Toggle
                      label="Grass Park Strip (Utilities)"
                      checked={hasPark}
                      onChange={(v) =>
                        updateBothSides({
                          curbAndGutter: v ? true : b.profile.bottom.curbAndGutter,
                          sidewalkWidth: v ? Math.max(5, b.profile.bottom.sidewalkWidth || 6) : b.profile.bottom.sidewalkWidth,
                          parkStripWidth: v ? 6 : 0,
                        })
                      }
                    />
                    {hasPark && (
                      <div className="insp-row">
                        <span className="insp-label">Grass Strip ({parkW}&apos;)</span>
                        <input
                          type="range"
                          className="range-input"
                          style={{ width: 115 }}
                          min={3}
                          max={10}
                          step={1}
                          value={parkW}
                          onChange={(e) => updateBothSides({ parkStripWidth: Number(e.target.value) })}
                        />
                      </div>
                    )}
                    {isEngineer && hasSw && (
                      <div className="insp-grid-2">
                        <div className="insp-field">
                          <label className="insp-label">Top Sw ({b.profile.top.sidewalkWidth}&apos;)</label>
                          <input
                            type="range"
                            className="range-input"
                            min={0}
                            max={10}
                            step={1}
                            value={b.profile.top.sidewalkWidth}
                            onChange={(e) => updateSide('top', { sidewalkWidth: Number(e.target.value) })}
                          />
                        </div>
                        <div className="insp-field">
                          <label className="insp-label">Bot Sw ({b.profile.bottom.sidewalkWidth}&apos;)</label>
                          <input
                            type="range"
                            className="range-input"
                            min={0}
                            max={10}
                            step={1}
                            value={b.profile.bottom.sidewalkWidth}
                            onChange={(e) => updateSide('bottom', { sidewalkWidth: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* MID-BLOCK TRAIL / SCHOOL CROSSING STYLE */}
              {b.type === 'trail_crossing' && (
                <div className="insp-section">
                  <div className="insp-section-title">Mid-Block Crosswalk Type</div>
                  <select
                    className="insp-select"
                    value={b.trailCrosswalkStyle ?? 'utah_school'}
                    onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, trailCrosswalkStyle: e.target.value as CrosswalkStyle }))}
                  >
                    {CROSSWALK_STYLE_CATALOG.map((cw) => (
                      <option key={cw.id} value={cw.id}>{cw.label}</option>
                    ))}
                  </select>
                  <Toggle
                    label="RRFB Flashing Beacons"
                    checked={b.hasRrfbBeacons !== false}
                    onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, hasRrfbBeacons: v }))}
                  />
                </div>
              )}
            </>
          )}
            </>
          )}

          {/* TRADITIONAL RIGHT-SIDE BUS STOPS & DRIVEWAYS (Details Tab) */}
          {blockTab === 'details' && (
            <>
              {b.type !== 'urban_street' && (
                <div className="insp-section">
                  <div className="insp-section-title">Block Details &amp; Template</div>
                  <Toggle label="Compression Break Marks (//)" checked={!!b.showBreakMarks} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, showBreakMarks: v }))} />
                  <div className="insp-row" style={{ marginTop: 4 }}>
                    <span className="insp-label">Save to My Blocks</span>
                    <button type="button" className="btn sm" onClick={() => onSaveCustomBlock(b.id)}>
                      <Bookmark size={11} /> Save Template
                    </button>
                  </div>
                </div>
              )}
          {b.type === 'urban_street' && (
            <div className="insp-section">
              <div className="insp-section-title">
                <span>Right-Side Bus Stops</span>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    onUpdateBlock(b.id, (p) => ({
                      ...p,
                      busStops: [
                        ...(p.busStops ?? []),
                        { id: nextId('bs'), side: 'bottom', offsetRatio: 0.5, pulloutBay: true, hasShelter: true, lengthFt: 32 },
                      ],
                    }))
                  }
                >
                  <Plus size={12} /> Add Stop
                </button>
              </div>
              {(b.busStops ?? []).map((bs, idx) => (
                <div className="driveway-item" key={bs.id}>
                  <div className="driveway-item-head">
                    <span>Bus Stop #{idx + 1} ({bs.side === 'top' ? 'WB Right' : 'EB Right'})</span>
                    <button type="button" className="btn sm danger" style={{ height: 20, padding: '0 5px' }} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, busStops: (p.busStops ?? []).filter((x) => x.id !== bs.id) }))}>×</button>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Position</span>
                    <input type="range" className="range-input" style={{ width: 115 }} min={0.18} max={0.82} step={0.02} value={bs.offsetRatio} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, busStops: (p.busStops ?? []).map((x) => x.id === bs.id ? { ...x, offsetRatio: Number(e.target.value) } : x) }))} />
                  </div>
                  <div className="insp-row">
                    <button type="button" className="btn sm" onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, busStops: (p.busStops ?? []).map((x) => x.id === bs.id ? { ...x, side: x.side === 'top' ? 'bottom' : 'top' } : x) }))}>Flip</button>
                    <Toggle label="Pullout Bay" checked={bs.pulloutBay} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, busStops: (p.busStops ?? []).map((x) => x.id === bs.id ? { ...x, pulloutBay: v } : x) }))} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* BUSINESS ACCESS DRIVEWAYS */}
          {b.type === 'urban_street' && (
            <div className="insp-section">
              <div className="insp-section-title">
                <span>Business Driveways (R930-6)</span>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    onUpdateBlock(b.id, (p) => ({
                      ...p,
                      driveways: [
                        ...(p.driveways ?? []),
                        { id: nextId('dw'), side: 'bottom', offsetRatio: 0.5, widthFt: 22, flareFt: 6, rightInRightOut: false },
                      ],
                    }))
                  }
                >
                  <Plus size={12} /> Add
                </button>
              </div>
              {(b.driveways ?? []).map((dw, i) => (
                <div className="driveway-item" key={dw.id}>
                  <div className="driveway-item-head">
                    <span>Driveway #{i + 1} ({dw.side === 'top' ? 'North' : 'South'})</span>
                    <button type="button" className="btn sm danger" style={{ height: 20, padding: '0 5px' }} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, driveways: (p.driveways ?? []).filter((x) => x.id !== dw.id) }))}>×</button>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Position</span>
                    <input type="range" className="range-input" style={{ width: 115 }} min={0.14} max={0.86} step={0.02} value={dw.offsetRatio} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, driveways: (p.driveways ?? []).map((x) => x.id === dw.id ? { ...x, offsetRatio: Number(e.target.value) } : x) }))} />
                  </div>
                  <div className="insp-row">
                    <button type="button" className="btn sm" onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, driveways: (p.driveways ?? []).map((x) => x.id === dw.id ? { ...x, side: x.side === 'top' ? 'bottom' : 'top' } : x) }))}>Flip</button>
                    <Toggle label="RI/RO Island" checked={dw.rightInRightOut} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, driveways: (p.driveways ?? []).map((x) => x.id === dw.id ? { ...x, rightInRightOut: v } : x) }))} />
                  </div>
                </div>
              ))}
            </div>
          )}
            </>
          )}

          {/* INTERSECTION CONTROLS (Crosswalks, Grass Park Strip, Ramps, Skew & Per-Leg Geometry) */}
          {blockTab === 'geometry' && isIntersection && b.legs && (() => {
            const enabledLegs = (['west', 'east', 'north', 'south'] as const)
              .map((k) => b.legs![k])
              .filter((lg) => lg.enabled);
            const maxLegPark = Math.max(0, ...enabledLegs.map((lg) => lg.parkStripWidth ?? 0));
            const hasLegPark = maxLegPark > 0;
            const commonCwStyle = enabledLegs[0]?.crosswalkStyle ?? 'continental';
            return (
              <>
                <div className="insp-section">
                  <div className="insp-section-title">Crosswalks, Ramps &amp; Park Strip</div>
                  <div className="insp-field">
                    <label className="insp-label">Crosswalk Style (All Legs)</label>
                    <select
                      className="insp-select"
                      value={commonCwStyle}
                      onChange={(e) => updateAllLegs({ crosswalkStyle: e.target.value as CrosswalkStyle, hasCrosswalk: true })}
                    >
                      {CROSSWALK_STYLE_CATALOG.map((cw) => (
                        <option key={cw.id} value={cw.id}>{cw.label}</option>
                      ))}
                    </select>
                  </div>
                  <Toggle
                    label="Grass Park Strip (Utilities)"
                    checked={hasLegPark}
                    onChange={(v) =>
                      updateAllLegs({
                        parkStripWidth: v ? 6 : 0,
                        sidewalkWidth: v ? Math.max(5, enabledLegs[0]?.sidewalkWidth || 6) : enabledLegs[0]?.sidewalkWidth ?? 6,
                      })
                    }
                  />
                  {hasLegPark && (
                    <div className="insp-row">
                      <span className="insp-label">Grass Strip ({maxLegPark}&apos;)</span>
                      <input
                        type="range"
                        className="range-input"
                        style={{ width: 115 }}
                        min={3}
                        max={10}
                        step={1}
                        value={maxLegPark}
                        onChange={(e) => updateAllLegs({ parkStripWidth: Number(e.target.value) })}
                      />
                    </div>
                  )}
                  <div className="insp-field">
                    <label className="insp-label">ADA Curb Ramp Style</label>
                    <select className="insp-select" value={b.rampType ?? 'perpendicular_dual'} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, rampType: e.target.value as RampType }))}>
                      <option value="perpendicular_dual">Dual Perpendicular (UDOT Std)</option>
                      <option value="diagonal_apex">Single Diagonal / Apex</option>
                      <option value="parallel">Parallel Curb Ramp</option>
                      <option value="blended">Blended Transition</option>
                    </select>
                  </div>
                  {isEngineer && (
                    <div className="insp-row">
                      <span className="insp-label">Skew Angle ({b.skewAngleDeg ?? 90}°)</span>
                      <input type="range" className="range-input" style={{ width: 115 }} min={60} max={120} step={5} value={b.skewAngleDeg ?? 90} onChange={(e) => onUpdateBlock(b.id, (p) => ({ ...p, skewAngleDeg: Number(e.target.value) }))} />
                    </div>
                  )}
                  <div className="swatch-row">
                    {(['yellow', 'charcoal'] as DwsColor[]).map((dc) => (
                      <button key={dc} type="button" className={`swatch-btn ${(b.dwsColor ?? sheet.defaultDwsColor) === dc ? 'active' : ''}`} onClick={() => onUpdateBlock(b.id, (p) => ({ ...p, dwsColor: dc }))}>
                        <span className="swatch-dot" style={{ background: dc === 'yellow' ? '#F5C400' : '#3D4249' }} />
                        {dc === 'yellow' ? 'Safety Yellow' : 'Charcoal'}
                      </button>
                    ))}
                  </div>
                  <Toggle label="TRAX Light Rail Crossing" checked={b.profile.lightRail} onChange={(v) => onUpdateBlock(b.id, (p) => ({ ...p, profile: { ...p.profile, lightRail: v } }))} />
                </div>

                {(['west', 'east', 'north', 'south'] as const).map((legKey) => {
                  const leg = b.legs![legKey];
                  if (!leg.enabled) return null;
                  return (
                    <div className="insp-section" key={legKey}>
                      <div className="insp-section-title">{legKey.toUpperCase()} Approach</div>
                      <div className="insp-row">
                        <span className="insp-label" title="Automatically matches receiving lanes on the opposite side of the intersection">
                          Through Lanes
                        </span>
                        <Stepper value={leg.lanesIn} min={1} max={4} onChange={(n) => updateLeg(legKey, { lanesIn: n })} />
                      </div>
                      {isEngineer && (
                        <div className="insp-row">
                          <span className="insp-label" title="Outbound receiving lanes exiting on this leg">
                            Receiving (Exit) Lanes
                          </span>
                          <Stepper value={leg.lanesOut} min={1} max={4} onChange={(n) => updateLeg(legKey, { lanesOut: n })} />
                        </div>
                      )}
                      <div className="insp-row">
                        <span className="insp-label">Left-Turn Lanes</span>
                        <Stepper value={leg.leftTurnLanes} min={0} max={2} onChange={(n) => updateLeg(legKey, { leftTurnLanes: n })} />
                      </div>
                      <div className="insp-row">
                        <span className="insp-label">Right-Turn Lanes</span>
                        <Stepper value={leg.rightTurnLanes} min={0} max={2} onChange={(n) => updateLeg(legKey, { rightTurnLanes: n })} />
                      </div>
                      <Toggle
                        label="Right-Turn Slip Lane (Pork-Chop)"
                        checked={!!leg.rightTurnSlipLane}
                        onChange={(v) =>
                          updateLeg(legKey, {
                            rightTurnSlipLane: v,
                            slipLaneStyle: leg.slipLaneStyle ?? 'pork_chop',
                          })
                        }
                      />
                      {leg.rightTurnSlipLane && (
                        <div className="insp-row">
                          <span className="insp-label">Island Style</span>
                          <div className="segmented">
                            <button
                              type="button"
                              className={(leg.slipLaneStyle ?? 'pork_chop') === 'pork_chop' ? 'active' : ''}
                              onClick={() => updateLeg(legKey, { slipLaneStyle: 'pork_chop' })}
                            >
                              Pork-Chop
                            </button>
                            <button
                              type="button"
                              className={leg.slipLaneStyle === 'large_split' ? 'active' : ''}
                              onClick={() => updateLeg(legKey, { slipLaneStyle: 'large_split' })}
                            >
                              Large Split
                            </button>
                          </div>
                        </div>
                      )}
                      <Toggle label="Green Bike Lane" checked={leg.bikeLane} variant="bike" onChange={(v) => updateLeg(legKey, { bikeLane: v, bikeGreenPaint: true })} />
                      {leg.bikeLane && (
                        <select className="insp-select" value={leg.bikeTreatment} onChange={(e) => updateLeg(legKey, { bikeTreatment: e.target.value as BikeTreatment })}>
                          <option value="keyhole_pocket">Keyhole / Pocket Through</option>
                          <option value="mixing_zone">Dashed Mixing Zone</option>
                          <option value="none">Curbside Bike Lane</option>
                        </select>
                      )}
                      <Toggle label="Red Bus Lane" checked={leg.busLane} variant="bus" onChange={(v) => updateLeg(legKey, { busLane: v, busRedPaint: true })} />
                      <Toggle label="Marked Crosswalk" checked={leg.hasCrosswalk} onChange={(v) => updateLeg(legKey, { hasCrosswalk: v })} />
                      {leg.hasCrosswalk && (
                        <select className="insp-select" value={leg.crosswalkStyle} onChange={(e) => updateLeg(legKey, { crosswalkStyle: e.target.value as CrosswalkStyle })}>
                          {CROSSWALK_STYLE_CATALOG.map((cw) => (
                            <option key={cw.id} value={cw.id}>{cw.label}</option>
                          ))}
                        </select>
                      )}
                      {isEngineer && (
                        <div className="insp-grid-2">
                          <div className="insp-field">
                            <label className="insp-label">Grass ({leg.parkStripWidth ?? 0}&apos;)</label>
                            <input
                              type="range"
                              className="range-input"
                              min={0}
                              max={10}
                              step={1}
                              value={leg.parkStripWidth ?? 0}
                              onChange={(e) => updateLeg(legKey, { parkStripWidth: Number(e.target.value) })}
                            />
                          </div>
                          <div className="insp-field">
                            <label className="insp-label">Sidewalk ({leg.sidewalkWidth ?? 6}&apos;)</label>
                            <input
                              type="range"
                              className="range-input"
                              min={0}
                              max={10}
                              step={1}
                              value={leg.sidewalkWidth ?? 6}
                              onChange={(e) => updateLeg(legKey, { sidewalkWidth: Number(e.target.value) })}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            );
          })()}

          <button type="button" className="btn danger" onClick={() => onDeleteBlock(b.id)}>
            <Trash2 size={14} /> Delete Block
          </button>
        </div>
      </aside>
    );
  }

  // --- DEFAULT SHEET, SCALE MODE & LAYER MANAGER INSPECTOR ---
  const eff = computeEffectiveSheetScale(sheet, blocks, workZones, assets, dimensions);

  return (
    <aside className="side-panel right-panel" aria-label="Sheet and print settings">
      <div className="panel-header">
        <span className="panel-header-title">
          <SlidersHorizontal size={13} />
          Sheet &amp; Scale Settings
        </span>
        <span className="panel-header-tag">{sheet.uiMode.toUpperCase()}</span>
      </div>

      <div className="panel-scroll">
        {/* 3-Mode Scale Controls */}
        <div className="insp-section">
          <div className="insp-section-title">Scale Mode</div>
          <div className="segmented full">
            <button type="button" className={sheet.scaleMode === 'real_life' ? 'active' : ''} onClick={() => onChangeScaleMode('real_life')}>Real-Life</button>
            <button type="button" className={sheet.scaleMode === 'fit_to_page' ? 'active' : ''} onClick={() => onChangeScaleMode('fit_to_page')}>Fit Page</button>
            <button type="button" className={sheet.scaleMode === 'tabletop' ? 'active' : ''} onClick={() => onChangeScaleMode('tabletop')}>Tabletop</button>
          </div>
          <div className="callout">
            World View: <strong>{eff.viewBoxWidthFt.toFixed(0)} ft × {eff.viewBoxHeightFt.toFixed(0)} ft</strong>
            <br />
            12&apos; Lane Prints at <strong>{eff.effectiveLaneWidthIn.toFixed(2)}&quot;</strong> ({eff.engineeringScaleLabel})
          </div>
          <div className="insp-grid-2">
            <div className="insp-field">
              <label className="insp-label">Width ({sheet.displayUnit})</label>
              <input
                type="number"
                className="insp-input mono"
                min={sheet.displayUnit === 'ft' ? 1 : 8}
                step={sheet.displayUnit === 'ft' ? 0.5 : 1}
                value={Number((sheet.widthIn / (sheet.displayUnit === 'ft' ? 12 : 1)).toFixed(2))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v) && v > 0) {
                    onUpdateSheet({ widthIn: Math.max(6, Math.min(360, v * (sheet.displayUnit === 'ft' ? 12 : 1))) });
                  }
                }}
              />
            </div>
            <div className="insp-field">
              <label className="insp-label">Height ({sheet.displayUnit})</label>
              <input
                type="number"
                className="insp-input mono"
                min={sheet.displayUnit === 'ft' ? 0.5 : 6}
                step={sheet.displayUnit === 'ft' ? 0.5 : 1}
                value={Number((sheet.heightIn / (sheet.displayUnit === 'ft' ? 12 : 1)).toFixed(2))}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v) && v > 0) {
                    onUpdateSheet({ heightIn: Math.max(6, Math.min(240, v * (sheet.displayUnit === 'ft' ? 12 : 1))) });
                  }
                }}
              />
            </div>
          </div>
          <div className="insp-row">
            <span className="insp-label">Target 12&apos; Lane (in)</span>
            <input
              type="number"
              className="insp-input mono"
              style={{ width: 68 }}
              min={0.5}
              max={6}
              step={0.1}
              value={sheet.printedLaneWidthIn}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0.4 && v <= 8) onUpdateSheet({ printedLaneWidthIn: v });
              }}
            />
          </div>
        </div>

        <div className="insp-section">
          <div className="insp-section-title">Scenario Title Block</div>
          <div className="insp-field">
            <label className="insp-label">Title</label>
            <input className="insp-input" value={sheet.title} onChange={(e) => onUpdateSheet({ title: e.target.value })} />
          </div>
          <div className="insp-field">
            <label className="insp-label">Subtitle</label>
            <input className="insp-input" value={sheet.subtitle} onChange={(e) => onUpdateSheet({ subtitle: e.target.value })} />
          </div>
        </div>

        <div className="insp-section">
          <div className="insp-section-title">Visual Style &amp; Standards</div>
          <div className="segmented full">
            <button type="button" className={sheet.visualStyle === 'textured' ? 'active' : ''} onClick={() => onUpdateSheet({ visualStyle: 'textured' as VisualStyle })}>Textured</button>
            <button type="button" className={sheet.visualStyle === 'vector' ? 'active' : ''} onClick={() => onUpdateSheet({ visualStyle: 'vector' as VisualStyle })}>Vector</button>
            <button type="button" className={sheet.visualStyle === 'engineering' ? 'active' : ''} onClick={() => onUpdateSheet({ visualStyle: 'engineering' as VisualStyle })}>CAD Plan</button>
          </div>
          <div className="insp-row">
            <span className="insp-label">Standards</span>
            <select className="insp-select" style={{ width: 158 }} value={sheet.standardsProfile} onChange={(e) => onUpdateSheet({ standardsProfile: e.target.value as StandardsProfile })}>
              <option value="udot">UDOT / UT MUTCD</option>
              <option value="fhwa">FHWA MUTCD 11th</option>
            </select>
          </div>
          <div className="swatch-row">
            {(['yellow', 'charcoal'] as DwsColor[]).map((dc) => (
              <button key={dc} type="button" className={`swatch-btn ${sheet.defaultDwsColor === dc ? 'active' : ''}`} onClick={() => onUpdateSheet({ defaultDwsColor: dc })}>
                <span className="swatch-dot" style={{ background: dc === 'yellow' ? '#F5C400' : '#3D4249' }} />
                {dc === 'yellow' ? 'DWS Yellow' : 'DWS Charcoal'}
              </button>
            ))}
          </div>
        </div>

        <div className="insp-section">
          <div className="insp-section-title">Map Overlays</div>
          <Toggle label="Instructor TTC Solution Layer" checked={sheet.showSolutionOverlay} onChange={(v) => onUpdateSheet({ showSolutionOverlay: v })} />
          <Toggle label="Roadside Safety & Utility Assets" checked={sheet.showRoadsideAssets} onChange={(v) => onUpdateSheet({ showRoadsideAssets: v })} />
          <Toggle label="CAD Dimension Callouts" checked={sheet.showDimensions} onChange={(v) => onUpdateSheet({ showDimensions: v })} />
          <Toggle label="Tabletop Real-Distance Callouts" checked={sheet.showRealDistanceCallouts} onChange={(v) => onUpdateSheet({ showRealDistanceCallouts: v })} />
          <Toggle label="Graphic Scale Bar" checked={sheet.showScaleBar} onChange={(v) => onUpdateSheet({ showScaleBar: v })} />
          <Toggle label="Station Ticks (0+00…)" checked={sheet.showStationTicks} onChange={(v) => onUpdateSheet({ showStationTicks: v })} />
          <Toggle label="Engineering QA Overlay (DM 9.1)" checked={!!sheet.showEngineeringQa} onChange={(v) => onUpdateSheet({ showEngineeringQa: v })} />
          <Toggle label="APWA Subsurface Utilities" checked={sheet.showUtilities !== false} onChange={(v) => onUpdateSheet({ showUtilities: v })} />
          <Toggle label="Roadway Lighting Poles" checked={sheet.showLighting !== false} onChange={(v) => onUpdateSheet({ showLighting: v })} />
          <Toggle label="Materials / BOM Schedule Table" checked={!!sheet.showBomTable} onChange={(v) => onUpdateSheet({ showBomTable: v })} />
          <Toggle label="Scenario Title Block" checked={sheet.showTitleBlock} onChange={(v) => onUpdateSheet({ showTitleBlock: v })} />
          <Toggle label="Work Zone Overlays" checked={sheet.showWorkZones} onChange={(v) => onUpdateSheet({ showWorkZones: v })} />
        </div>

        {/* ENGINEER MODE LAYER MANAGER */}
        {isEngineer && (
          <div className="insp-section">
            <div className="insp-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Eye size={12} /> Layer Manager</span>
            </div>
            {LAYER_LABELS.map(([key, label]) => (
              <Toggle
                key={key}
                label={label}
                checked={sheet.layerVisibility?.[key] !== false}
                onChange={(v) =>
                  onUpdateSheet({
                    layerVisibility: { ...(sheet.layerVisibility ?? {}), [key]: v },
                  })
                }
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

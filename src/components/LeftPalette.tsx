import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Bus,
  CircleDot,
  CornerDownRight,
  GitFork,
  GitMerge,
  HardHat,
  Layers,
  Minus,
  Mountain,
  Plus,
  Route,
  Ruler,
  Search,
  Shield,
  Spline,
  Trash2,
  TrainFront,
  Waves,
} from 'lucide-react';
import { useState } from 'react';
import { computeTtcMetrics, UDOT_CHECKLIST } from '../standards/udotMutcd';
import type { ComplianceFinding } from '../standards/validator';
import type {
  BlockType,
  CustomBlockTemplate,
  EntranceRampType,
  ExitRampType,
  RoadClass,
  RoadsideAssetKind,
  UiMode,
  WorkZoneKind,
} from '../types/road';

interface PaletteItem {
  id: string;
  name: string;
  meta: string;
  category: 'urban' | 'junction' | 'utah' | 'rural' | 'freeway' | 'safety' | 'workzone' | 'solution';
  blockType?: BlockType;
  exitRampDesign?: ExitRampType;
  entranceRampDesign?: EntranceRampType;
  workZoneKind?: WorkZoneKind;
  assetKind?: RoadsideAssetKind;
  icon: React.ReactNode;
}

const PALETTE_ITEMS: PaletteItem[] = [
  // Urban & Multimodal
  { id: 'urban_street', name: 'Urban Arterial', meta: 'Bike, bus, Flex Lane, bus stops', category: 'urban', blockType: 'urban_street', icon: <Minus size={15} /> },
  { id: 'median_bus_station', name: 'UTA Median BRT Station', meta: 'Right-side door bus crossover / TRAX', category: 'urban', blockType: 'median_bus_station', icon: <Bus size={15} /> },
  { id: 'trail_crossing', name: 'Trail / School Crossing', meta: 'Utah MUTCD Pt. 7 + RRFB + DWS', category: 'urban', blockType: 'trail_crossing', icon: <TrainFront size={15} /> },
  { id: 'curve', name: 'Curved Connector', meta: '30° / 45° / 90° smooth arc', category: 'urban', blockType: 'curve', icon: <Spline size={15} /> },

  // Intersections & Roundabouts
  { id: 'intersection_4way', name: '4-Way Intersection', meta: 'Turn pockets, skew, dual DWS ramps', category: 'junction', blockType: 'intersection_4way', icon: <Plus size={15} /> },
  { id: 'intersection_t', name: 'T-Intersection', meta: 'Mixing zone bike + turn bays', category: 'junction', blockType: 'intersection_t', icon: <GitFork size={15} /> },
  { id: 'roundabout', name: 'Modern Roundabout', meta: '1L/2L, brick apron, splitters', category: 'junction', blockType: 'roundabout', icon: <CircleDot size={15} /> },

  // Utah Innovative Interchanges & Canyon
  { id: 'spui', name: 'UDOT SPUI Interchange', meta: 'Single-Point Urban Interchange', category: 'utah', blockType: 'spui', icon: <Layers size={15} /> },
  { id: 'cfi', name: 'UDOT Continuous Flow (CFI)', meta: 'Displaced left-turn crossover', category: 'utah', blockType: 'cfi', icon: <GitFork size={15} /> },
  { id: 'ddi', name: 'Diverging Diamond (DDI)', meta: 'UDOT crossover bridge deck', category: 'utah', blockType: 'ddi', icon: <Layers size={15} /> },
  { id: 'bridge_river', name: 'River Crossing Bridge', meta: 'River ripples, banks & guardrails', category: 'utah', blockType: 'bridge_river', icon: <Waves size={15} /> },
  { id: 'canyon_road', name: 'Utah Canyon Roadway', meta: 'S-curve cliff, river & guardrail', category: 'utah', blockType: 'canyon_road', icon: <Mountain size={15} /> },
  { id: 'runaway_truck_ramp', name: 'Runaway Truck Ramp', meta: 'Checkered gravel arrester bed', category: 'utah', blockType: 'runaway_truck_ramp', icon: <AlertTriangle size={15} /> },

  // Rural Highways
  { id: 'rural_highway', name: 'Rural Highway (2-Lane)', meta: 'CL + edge rumble strips, passing', category: 'rural', blockType: 'rural_highway', icon: <Route size={15} /> },
  { id: 'rural_passing_lane', name: 'Passing / Climbing Lane', meta: '2+1 w/ auto merge arrows', category: 'rural', blockType: 'rural_passing_lane', icon: <ArrowUpRight size={15} /> },

  // Interstate & US Ramps
  { id: 'interstate', name: 'I-15 Freeway + Express', meta: '8" double white, cable/Jersey', category: 'freeway', blockType: 'interstate', icon: <Layers size={15} /> },
  { id: 'exit_ramp', name: 'Exit Ramp (8 US Types)', meta: 'Tapered, decel, drop, loop, CD', category: 'freeway', blockType: 'exit_ramp', exitRampDesign: 'parallel_decel_1lane', icon: <CornerDownRight size={15} /> },
  { id: 'exit_lane_drop', name: 'EXIT ONLY Lane Drop', meta: 'Reduces downstream lanes by 1', category: 'freeway', blockType: 'exit_ramp', exitRampDesign: 'lane_drop_1lane', icon: <CornerDownRight size={15} /> },
  { id: 'entrance_ramp', name: 'Entrance Ramp (8 Types)', meta: 'Tapered, accel, add, 2L, loop', category: 'freeway', blockType: 'entrance_ramp', entranceRampDesign: 'parallel_accel_1lane', icon: <GitMerge size={15} /> },
  { id: 'metered_ramp', name: 'UDOT Metered + HOV', meta: '2-lane queue + bypass diamond', category: 'freeway', blockType: 'entrance_ramp', entranceRampDesign: 'metered_hov_bypass', icon: <GitMerge size={15} /> },

  // Safety Hardware & Field Inspection Assets
  { id: 'ast_guardrail', name: 'W-Beam Guardrail Run', meta: 'Galvanized rail + MASH end nose', category: 'safety', assetKind: 'guardrail_run', icon: <Shield size={14} /> },
  { id: 'ast_concrete', name: 'Concrete Jersey Barrier', meta: 'Linear precast barrier run', category: 'safety', assetKind: 'concrete_barrier_run', icon: <Shield size={14} /> },
  { id: 'ast_cable', name: 'High-Tension Cable Barrier', meta: '3-strand cable + steel posts', category: 'safety', assetKind: 'cable_barrier_run', icon: <Shield size={14} /> },
  { id: 'ast_sand', name: 'Crash Cushion (Sand Barrels)', meta: 'Gore nose attenuator array', category: 'safety', assetKind: 'crash_cushion_sand', icon: <Shield size={14} /> },
  { id: 'ast_quad', name: 'QuadGuard Crash Cushion', meta: 'Redirective gore attenuator', category: 'safety', assetKind: 'crash_cushion_quadguard', icon: <Shield size={14} /> },
  { id: 'ast_delin', name: 'Gore Delineator Posts', meta: 'Tubular channelizer posts', category: 'safety', assetKind: 'gore_delineators', icon: <Shield size={14} /> },
  { id: 'ast_inlet', name: 'Storm Drain Inlet', meta: 'Curb catch basin grate', category: 'safety', assetKind: 'storm_inlet', icon: <CircleDot size={14} /> },
  { id: 'ast_hydrant', name: 'Fire Hydrant', meta: 'Roadside clearance check', category: 'safety', assetKind: 'fire_hydrant', icon: <CircleDot size={14} /> },
  { id: 'ast_aps', name: 'APS Ped Pushbutton Pole', meta: 'Accessible signal pole', category: 'safety', assetKind: 'aps_pushbutton', icon: <CircleDot size={14} /> },
  { id: 'ast_bus', name: 'UTA Bus Stop Shelter', meta: 'Curbside transit shelter stamp', category: 'safety', assetKind: 'bus_stop_shelter', icon: <Bus size={14} /> },
  { id: 'ast_rr', name: 'UDOT ST-7 Railroad Gate', meta: 'Crossing gate arm & mast', category: 'safety', assetKind: 'rail_crossing_gate', icon: <TrainFront size={14} /> },

  // Work Zone Overlays
  { id: 'wz_exc', name: 'Excavation Area', meta: 'Hatched orange work box', category: 'workzone', workZoneKind: 'excavation', icon: <HardHat size={14} /> },
  { id: 'wz_sw', name: 'Sidewalk Closure / TPAR', meta: 'Pedestrian detour overlay', category: 'workzone', workZoneKind: 'sidewalk_closure', icon: <AlertTriangle size={14} /> },
  { id: 'wz_mh', name: 'Manhole Access', meta: 'Utility ring work zone', category: 'workzone', workZoneKind: 'manhole', icon: <CircleDot size={14} /> },
  { id: 'wz_lrt', name: 'TRAX Rail Work Zone', meta: 'Dynamic envelope clearance', category: 'workzone', workZoneKind: 'rail_work', icon: <TrainFront size={14} /> },
  { id: 'wz_lane', name: 'Lane Closure Box', meta: 'Freeway/arterial work area', category: 'workzone', workZoneKind: 'lane_closure', icon: <AlertTriangle size={14} /> },

  // Instructor Solution Overlay TTC Devices
  { id: 'ttc_cones', name: 'TTC Cone Taper Line', meta: 'Instructor solution layer', category: 'solution', assetKind: 'ttc_cone_line', icon: <AlertTriangle size={14} /> },
  { id: 'ttc_arrow', name: 'Flashing Arrow Board', meta: 'Instructor solution layer', category: 'solution', assetKind: 'ttc_arrow_board', icon: <ArrowUpRight size={14} /> },
  { id: 'ttc_sign', name: 'ROAD WORK AHEAD Sign', meta: 'Orange diamond W20-1', category: 'solution', assetKind: 'ttc_sign_rwa', icon: <AlertTriangle size={14} /> },
  { id: 'ttc_ramp', name: 'Temp ADA Curb Ramp', meta: 'Yellow TPAR ramp overlay', category: 'solution', assetKind: 'ttc_temp_ramp', icon: <HardHat size={14} /> },
  { id: 'ttc_bar', name: 'Type III Barricade', meta: 'Closure barricade device', category: 'solution', assetKind: 'ttc_barricade_t3', icon: <Shield size={14} /> },
  { id: 'ttc_flag', name: 'Flagger Station', meta: 'Rural / canyon flagger', category: 'solution', assetKind: 'ttc_flagger', icon: <HardHat size={14} /> },
];

const CATEGORIES: { key: PaletteItem['category']; title: string }[] = [
  { key: 'urban', title: 'Urban & Transit' },
  { key: 'junction', title: 'Intersections & Roundabouts' },
  { key: 'utah', title: 'Utah Interchanges, Bridges & Canyon' },
  { key: 'rural', title: 'Rural Highways' },
  { key: 'freeway', title: 'Interstate & US Ramps' },
  { key: 'safety', title: 'Safety Hardware & Field Assets' },
  { key: 'workzone', title: 'Work Zone Overlays' },
  { key: 'solution', title: 'Instructor TTC Solution Layer' },
];

interface LeftPaletteProps {
  uiMode: UiMode;
  dimToolActive: boolean;
  customBlocks: CustomBlockTemplate[];
  complianceFindings: ComplianceFinding[];
  onToggleDimTool: () => void;
  onAddBlock: (type: BlockType, opts?: { exitRampDesign?: ExitRampType; entranceRampDesign?: EntranceRampType }) => void;
  onAddCustomBlock: (tpl: CustomBlockTemplate) => void;
  onDeleteCustomBlock: (id: string) => void;
  onAddWorkZone: (kind: WorkZoneKind) => void;
  onAddAsset: (kind: RoadsideAssetKind) => void;
  defaultSpeedLimit?: number;
  defaultRoadClass?: RoadClass;
}

export function LeftPalette({
  uiMode,
  dimToolActive,
  customBlocks,
  complianceFindings,
  onToggleDimTool,
  onAddBlock,
  onAddCustomBlock,
  onDeleteCustomBlock,
  onAddWorkZone,
  onAddAsset,
  defaultSpeedLimit = 35,
  defaultRoadClass = 'urban',
}: LeftPaletteProps) {
  const [tab, setTab] = useState<'blocks' | 'myblocks' | 'specs'>('blocks');
  const [query, setQuery] = useState('');
  const [calcSpeed, setCalcSpeed] = useState(defaultSpeedLimit);
  const [calcClass, setCalcClass] = useState<RoadClass>(defaultRoadClass);
  const [calcLaneW, setCalcLaneW] = useState(12);

  const ttc = computeTtcMetrics(calcSpeed, calcLaneW, calcClass);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? PALETTE_ITEMS.filter(
        (it) => it.name.toLowerCase().includes(q) || it.meta.toLowerCase().includes(q),
      )
    : PALETTE_ITEMS;

  const warnCount = complianceFindings.filter((f) => f.level === 'warn').length;

  return (
    <aside className="side-panel left-panel" aria-label="Block palette and UDOT standards">
      <div className="panel-tabs">
        <button id="palette-tab-blocks" type="button" className={`panel-tab ${tab === 'blocks' ? 'active' : ''}`} onClick={() => setTab('blocks')}>
          <Layers size={13} />
          Blocks
        </button>
        <button id="palette-tab-myblocks" type="button" className={`panel-tab ${tab === 'myblocks' ? 'active' : ''}`} onClick={() => setTab('myblocks')}>
          <Bookmark size={13} />
          Saved ({customBlocks.length})
        </button>
        <button id="palette-tab-specs" type="button" className={`panel-tab ${tab === 'specs' ? 'active' : ''}`} onClick={() => setTab('specs')}>
          <BookOpen size={13} />
          Specs{warnCount > 0 ? ` (${warnCount})` : ''}
        </button>
      </div>

      {tab === 'blocks' && (
        <div className="panel-scroll">
          <div style={{ display: 'flex', gap: 5 }}>
            <div className="palette-search" style={{ flex: 1 }}>
              <Search size={13} color="var(--ink-muted)" />
              <input
                type="text"
                placeholder="Search SPUI, canyon, bridge…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search blocks"
              />
            </div>
            <button
              id="dim-tool-btn"
              type="button"
              className={`btn icon-only ${dimToolActive ? 'primary' : ''}`}
              onClick={onToggleDimTool}
              title="CAD Dimension Callout Tool (click 2 points on canvas)"
              aria-label="Dimension Callout Tool"
            >
              <Ruler size={14} />
            </button>
          </div>

          {dimToolActive && (
            <div className="callout warn">
              <strong>Dimension Tool Active:</strong> Click two points on the map to place a CAD measurement callout. Click Ruler again or press Esc to exit.
            </div>
          )}

          <div className="palette-hint">
            <strong>Drag onto canvas</strong> or <strong>click</strong> to auto-snap. {uiMode === 'simple' ? 'Switch to Engineer mode for skews, layers & CAD specs.' : 'Engineer mode: drag block handles, Shift+Click multi-select, right-click for menu.'}
          </div>

          {CATEGORIES.map((cat) => {
            const items = filtered.filter((i) => i.category === cat.key);
            if (!items.length) return null;
            return (
              <div className="palette-cat" key={cat.key}>
                <div className="palette-cat-title">
                  <span>{cat.title}</span>
                  <span>{items.length}</span>
                </div>
                <div className="palette-grid">
                  {items.map((it) => (
                    <button
                      key={it.id}
                      id={`palette-item-${it.id}`}
                      type="button"
                      className="block-card"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-roadcraft-item',
                          JSON.stringify({
                            blockType: it.blockType,
                            exitRampDesign: it.exitRampDesign,
                            entranceRampDesign: it.entranceRampDesign,
                            workZoneKind: it.workZoneKind,
                            assetKind: it.assetKind,
                          }),
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => {
                        if (it.blockType) {
                          onAddBlock(it.blockType, {
                            exitRampDesign: it.exitRampDesign,
                            entranceRampDesign: it.entranceRampDesign,
                          });
                        } else if (it.workZoneKind) {
                          onAddWorkZone(it.workZoneKind);
                        } else if (it.assetKind) {
                          onAddAsset(it.assetKind);
                        }
                      }}
                    >
                      <div
                        className={`block-card-icon ${
                          it.category === 'utah'
                            ? 'junction'
                            : it.category === 'safety' || it.category === 'solution'
                              ? 'workzone'
                              : it.category
                        }`}
                      >
                        {it.icon}
                      </div>
                      <div className="block-card-body">
                        <div className="block-card-name">{it.name}</div>
                        <div className="block-card-meta">{it.meta}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'myblocks' && (
        <div className="panel-scroll">
          <div className="palette-hint">
            Save any configured block (e.g., your district&apos;s standard 5-lane arterial w/ TRAX or Flex Lane) from the Right Inspector or right-click menu to build a reusable agency library.
          </div>
          {customBlocks.length === 0 ? (
            <div className="callout">No saved agency blocks yet. Select a block on the canvas and click <strong>Save to My Blocks</strong>.</div>
          ) : (
            customBlocks.map((tpl) => (
              <div className="block-card" key={tpl.id} style={{ cursor: 'default' }}>
                <div className="block-card-icon urban"><Bookmark size={14} /></div>
                <div className="block-card-body" style={{ cursor: 'pointer' }} onClick={() => onAddCustomBlock(tpl)}>
                  <div className="block-card-name">{tpl.name}</div>
                  <div className="block-card-meta">{tpl.block.type.replace(/_/g, ' ')} · {tpl.block.length}&apos;</div>
                </div>
                <button type="button" className="btn sm danger" onClick={() => onDeleteCustomBlock(tpl.id)} aria-label="Delete saved block">
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'specs' && (
        <div className="panel-scroll">
          {/* Live UDOT Compliance Audit */}
          <div className="spec-card">
            <div className="spec-card-title">Live UDOT / MUTCD Compliance Audit</div>
            {complianceFindings.map((f) => (
              <div key={f.id} className={`callout ${f.level === 'warn' ? 'warn' : 'ok'}`}>
                <strong>{f.title}</strong>
                <br />
                {f.detail}
                <div style={{ fontSize: 10, opacity: 0.78, marginTop: 2 }}>{f.citation}</div>
              </div>
            ))}
          </div>

          <div className="spec-card">
            <div className="spec-card-title">UDOT TC Series / Part 6 Calculator</div>
            <div className="insp-grid-2">
              <div className="insp-field">
                <label className="insp-label" htmlFor="calc-speed">Speed (mph)</label>
                <select
                  id="calc-speed"
                  className="insp-select"
                  value={calcSpeed}
                  onChange={(e) => setCalcSpeed(Number(e.target.value))}
                >
                  {[20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80].map((s) => (
                    <option key={s} value={s}>
                      {s} mph{s >= 75 ? ' (I-15)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="insp-field">
                <label className="insp-label" htmlFor="calc-class">Road Class</label>
                <select
                  id="calc-class"
                  className="insp-select"
                  value={calcClass}
                  onChange={(e) => setCalcClass(e.target.value as RoadClass)}
                >
                  <option value="urban">Urban</option>
                  <option value="rural">Rural Hwy</option>
                  <option value="freeway">Freeway</option>
                </select>
              </div>
            </div>
            <div className="insp-row">
              <label className="insp-label" htmlFor="calc-lw">Lane Width (ft)</label>
              <input
                id="calc-lw"
                type="number"
                className="insp-input mono"
                style={{ width: 64 }}
                min={9}
                max={14}
                step={0.5}
                value={calcLaneW}
                onChange={(e) => setCalcLaneW(Number(e.target.value) || 12)}
              />
            </div>

            <div className="metric-grid">
              <div className="metric-tile">
                <div className="metric-tile-label">Merging Taper (L)</div>
                <div className="metric-tile-value">{ttc.mergingTaperFt} ft</div>
                <div className="metric-tile-sub">{ttc.formulaUsed}</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Shifting (L/2)</div>
                <div className="metric-tile-value">{ttc.shiftingTaperFt} ft</div>
                <div className="metric-tile-sub">Shoulder L/3: {ttc.shoulderTaperFt} ft</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Buffer Space</div>
                <div className="metric-tile-value">{ttc.bufferSpaceFt} ft</div>
                <div className="metric-tile-sub">Table 6C-2 SSD</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Sign Spacing</div>
                <div className="metric-tile-value" style={{ fontSize: 11.5 }}>
                  {ttc.signA}/{ttc.signB}/{ttc.signC}
                </div>
                <div className="metric-tile-sub">A / B / C (ft)</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Taper Cones</div>
                <div className="metric-tile-value">{ttc.taperConeSpacingFt} ft</div>
                <div className="metric-tile-sub">max spacing</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Tangent Cones</div>
                <div className="metric-tile-value">{ttc.tangentConeSpacingFt} ft</div>
                <div className="metric-tile-sub">max spacing</div>
              </div>
            </div>
          </div>

          <div className="spec-card">
            <div className="spec-card-title">UDOT &amp; MUTCD Reference Checklist</div>
            <div className="checklist">
              {UDOT_CHECKLIST.map((item, i) => (
                <div className="checklist-item" key={i}>
                  <span className="checklist-dot" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

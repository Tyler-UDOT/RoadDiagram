import { Sparkles, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { makeSideSpec } from '../engine/crossSection';
import { createConnection, reconcileConnections } from '../engine/snapAndConnect';
import { createDefaultBlock, defaultSheetSettings } from '../standards/presets';
import type { ProjectState, ScaleMode, VisualStyle } from '../types/road';

type ScenarioKind = 'urban_arterial' | 'freeway_dual_ramps' | 'canyon_river' | 'transit_brt' | 'utah_interchange';

interface CorridorWizardModalProps {
  currentStyle: VisualStyle;
  onApply: (project: ProjectState) => void;
  onClose: () => void;
}

export function CorridorWizardModal({ currentStyle, onApply, onClose }: CorridorWizardModalProps) {
  const [scenario, setScenario] = useState<ScenarioKind>('freeway_dual_ramps');
  const [speed, setSpeed] = useState(65);
  const [greenBike, setGreenBike] = useState(true);
  const [redBus, setRedBus] = useState(true);
  const [busStop, setBusStop] = useState(true);
  const [guardrail, setGuardrail] = useState(true);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('fit_to_page');
  const [widthFt, setWidthFt] = useState(6);
  const [heightFt, setHeightFt] = useState(2);

  const handleGenerate = () => {
    const blocks = [];
    const conns = [];
    let title = 'Custom UDOT Training Corridor';
    let subtitle = 'Generated via Quick Corridor Wizard';

    if (scenario === 'freeway_dual_ramps') {
      title = 'I-15 Dual-Ramp Training Corridor';
      subtitle = `${speed} mph Express Lanes · On-Ramp + Weave + Off-Ramp`;
      const en = createDefaultBlock('entrance_ramp', 70, 62, { entranceRampDesign: 'metered_hov_bypass' });
      en.length = 104;
      en.rampSide = 'both';
      en.profile.speedLimit = speed;
      const ex = createDefaultBlock('exit_ramp', 240, 62, { exitRampDesign: 'parallel_decel_1lane' });
      ex.length = 104;
      ex.rampSide = 'both';
      ex.profile.speedLimit = speed;
      blocks.push(en, ex);
      const c = createConnection(en, 'east', ex, 'west');
      if (c) conns.push(c);
    } else if (scenario === 'canyon_river') {
      title = 'Utah Canyon & River Crossing Scenario';
      subtitle = `${speed} mph Winding Canyon → River Bridge → Runaway Truck Ramp`;
      const cyn = createDefaultBlock('canyon_road', 62, 54);
      cyn.profile.speedLimit = speed;
      cyn.canyonBarrierType = guardrail ? 'guardrail' : 'none';
      const brg = createDefaultBlock('bridge_river', 170, 54);
      brg.profile.speedLimit = speed;
      brg.bridgeGuardrailApproach = guardrail;
      const rtr = createDefaultBlock('runaway_truck_ramp', 280, 54);
      rtr.profile.speedLimit = speed;
      blocks.push(cyn, brg, rtr);
      const c1 = createConnection(cyn, 'east', brg, 'west');
      const c2 = createConnection(brg, 'east', rtr, 'west');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
    } else if (scenario === 'transit_brt') {
      title = 'UTA Median BRT & Multimodal Corridor';
      subtitle = 'Right-Side Bus Door Crossover Station + Arterial & Intersection';
      const st = createDefaultBlock('urban_street', 64, 54);
      st.length = 80;
      st.profile.speedLimit = Math.min(45, speed);
      st.profile.medianType = 'flex_lane';
      st.profile.top = makeSideSpec({ lanes: 1, bikeLane: greenBike, bikeGreenPaint: greenBike, curbAndGutter: true, sidewalkWidth: 6 });
      st.profile.bottom = makeSideSpec({ lanes: 1, bikeLane: greenBike, bikeGreenPaint: greenBike, busLane: redBus, busRedPaint: redBus, curbAndGutter: true, sidewalkWidth: 6 });
      st.busStops = busStop ? [{ id: 'wiz-bs-1', side: 'bottom', offsetRatio: 0.5, pulloutBay: true, hasShelter: true, lengthFt: 32 }] : [];
      const brt = createDefaultBlock('median_bus_station', 176, 54);
      brt.stationCrossoverMode = 'bus_crossover';
      const inter = createDefaultBlock('intersection_4way', 290, 54);
      inter.length = 96;
      blocks.push(st, brt, inter);
      const c1 = createConnection(st, 'east', brt, 'west');
      const c2 = createConnection(brt, 'east', inter, 'west');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
    } else if (scenario === 'utah_interchange') {
      title = 'UDOT Innovative Interchange (SPUI + CFI)';
      subtitle = 'Single-Point Urban Interchange Connected to Displaced Left-Turn CFI';
      const spui = createDefaultBlock('spui', 78, 56);
      const cfi = createDefaultBlock('cfi', 238, 56);
      blocks.push(spui, cfi);
      const c = createConnection(spui, 'east', cfi, 'west');
      if (c) conns.push(c);
    } else {
      title = 'Urban Multimodal Inspection Corridor';
      subtitle = 'Roundabout → Business Driveways & Bus Stop → 4-Way Intersection';
      const rbt = createDefaultBlock('roundabout', 54, 54);
      rbt.length = 88;
      const art = createDefaultBlock('urban_street', 160, 54);
      art.length = 74;
      art.profile.speedLimit = Math.min(45, speed);
      art.profile.bottom = makeSideSpec({ lanes: 1, bikeLane: greenBike, bikeGreenPaint: greenBike, busLane: redBus, busRedPaint: redBus, curbAndGutter: true, sidewalkWidth: 6 });
      art.profile.top = makeSideSpec({ lanes: 1, bikeLane: greenBike, bikeGreenPaint: greenBike, curbAndGutter: true, sidewalkWidth: 6 });
      art.busStops = busStop ? [{ id: 'wiz-bs-u', side: 'bottom', offsetRatio: 0.7, pulloutBay: false, hasShelter: true, lengthFt: 28 }] : [];
      const inter = createDefaultBlock('intersection_4way', 274, 54);
      inter.length = 94;
      blocks.push(rbt, art, inter);
      const c1 = createConnection(rbt, 'east', art, 'west');
      const c2 = createConnection(art, 'east', inter, 'west');
      if (c1) conns.push(c1);
      if (c2) conns.push(c2);
    }

    const rec = reconcileConnections(blocks, conns);
    onApply({
      version: 1,
      sheet: defaultSheetSettings({
        title,
        subtitle,
        widthIn: Math.max(12, widthFt * 12),
        heightIn: Math.max(12, heightFt * 12),
        scaleMode,
        visualStyle: currentStyle,
      }),
      blocks: rec.blocks,
      connections: rec.connections,
      workZones: [],
      assets: [],
      dimensions: [],
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="wizard-title" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="wizard-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Wand2 size={16} color="var(--accent)" />
            Quick Corridor Builder Wizard
          </h2>
          <button type="button" className="btn icon-only" onClick={onClose} aria-label="Close wizard">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="insp-section">
            <div className="insp-section-title">1. Choose Roadway Training Scenario</div>
            <div className="insp-grid-2">
              {(
                [
                  ['freeway_dual_ramps', 'Freeway Dual On/Off Ramps', 'I-15 Express + Metered + Exit'],
                  ['canyon_river', 'Canyon + River Bridge + Escape', 'S-curve + river + truck ramp'],
                  ['transit_brt', 'UTA Median BRT + Flex Lane', 'Right-side door bus crossover'],
                  ['utah_interchange', 'UDOT SPUI + CFI Corridor', 'Innovative Utah interchanges'],
                  ['urban_arterial', 'Urban Multimodal Corridor', 'Roundabout + Driveways + 4-Way'],
                ] as const
              ).map(([id, name, desc]) => (
                <button
                  key={id}
                  type="button"
                  className={`export-option ${scenario === id ? 'selected' : ''}`}
                  style={{ padding: '8px 10px' }}
                  onClick={() => {
                    setScenario(id);
                    if (id === 'freeway_dual_ramps') setSpeed(70);
                    else if (id === 'canyon_river') setSpeed(50);
                    else setSpeed(35);
                  }}
                >
                  <div>
                    <div className="export-option-title" style={{ fontSize: 12 }}>{name}</div>
                    <div className="export-option-desc" style={{ fontSize: 10.5 }}>{desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="insp-section">
            <div className="insp-section-title">2. Speed &amp; Features</div>
            <div className="insp-row">
              <span className="insp-label">Posted Speed Limit</span>
              <select className="insp-select" style={{ width: 120 }} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {[25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80].map((s) => (
                  <option key={s} value={s}>{s} mph</option>
                ))}
              </select>
            </div>
            <div className="insp-grid-2">
              <label className="toggle-row">
                <span className="insp-label">Green Bike Lanes</span>
                <input type="checkbox" checked={greenBike} onChange={(e) => setGreenBike(e.target.checked)} />
              </label>
              <label className="toggle-row">
                <span className="insp-label">Red Bus Lanes</span>
                <input type="checkbox" checked={redBus} onChange={(e) => setRedBus(e.target.checked)} />
              </label>
              <label className="toggle-row">
                <span className="insp-label">Right-Side Bus Stop</span>
                <input type="checkbox" checked={busStop} onChange={(e) => setBusStop(e.target.checked)} />
              </label>
              <label className="toggle-row">
                <span className="insp-label">Roadside Guardrail</span>
                <input type="checkbox" checked={guardrail} onChange={(e) => setGuardrail(e.target.checked)} />
              </label>
            </div>
          </div>

          <div className="insp-section">
            <div className="insp-section-title">3. Printout Size &amp; Scale Mode</div>
            <div className="segmented full">
              <button type="button" className={scaleMode === 'fit_to_page' ? 'active' : ''} onClick={() => setScaleMode('fit_to_page')}>
                Fit to Page
              </button>
              <button type="button" className={scaleMode === 'tabletop' ? 'active' : ''} onClick={() => setScaleMode('tabletop')}>
                Tabletop (2.5&quot; Lanes)
              </button>
              <button type="button" className={scaleMode === 'real_life' ? 'active' : ''} onClick={() => setScaleMode('real_life')}>
                Real-Life 1:1
              </button>
            </div>
            <div className="insp-grid-2">
              <div className="insp-field">
                <label className="insp-label">Printout Width (ft)</label>
                <input type="number" className="insp-input mono" min={1} max={20} step={0.5} value={widthFt} onChange={(e) => setWidthFt(Number(e.target.value) || 6)} />
              </div>
              <div className="insp-field">
                <label className="insp-label">Printout Height (ft)</label>
                <input type="number" className="insp-input mono" min={1} max={12} step={0.5} value={heightFt} onChange={(e) => setHeightFt(Number(e.target.value) || 2)} />
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button id="wizard-generate-btn" type="button" className="btn primary" onClick={handleGenerate}>
            <Sparkles size={14} />
            Generate Training Map
          </button>
        </div>
      </div>
    </div>
  );
}

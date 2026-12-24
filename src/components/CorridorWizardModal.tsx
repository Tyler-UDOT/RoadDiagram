import { Compass, GitFork, Mountain, Sparkles, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { makeSideSpec } from '../engine/crossSection';
import { createConnection, reconcileConnections } from '../engine/snapAndConnect';
import {
  type BuilderCategory,
  createDefaultBlock,
  defaultSheetSettings,
} from '../standards/presets';
import type {
  BikeTreatment,
  DwsColor,
  EntranceRampType,
  ExitRampType,
  IntersectionLegConfig,
  MedianType,
  ProjectState,
  RampType,
  RoadBlock,
  ScaleMode,
  VisualStyle,
} from '../types/road';

interface CorridorWizardModalProps {
  currentStyle: VisualStyle;
  initialCategory?: BuilderCategory;
  onApply: (project: ProjectState) => void;
  onClose: () => void;
}

type IntersectionKind = '4way' | 't_south' | 't_north' | 'roundabout';
type BikeScope = 'none' | 'main_only' | 'all_legs';
type TransitThroughMode = 'none' | 'bus_lane' | 'light_rail' | 'both';

export function CorridorWizardModal({
  currentStyle,
  initialCategory = 'intersection',
  onApply,
  onClose,
}: CorridorWizardModalProps) {
  const [builderTab, setBuilderTab] = useState<BuilderCategory>(initialCategory);
  useModalEscape(onClose);

  // =========================================================================
  // 1. INTERSECTION BUILDER STATE
  // =========================================================================
  const [intKind, setIntKind] = useState<IntersectionKind>('4way');
  // Directional through travel lanes (both directions explicitly!)
  const [ebLanes, setEbLanes] = useState(2);
  const [wbLanes, setWbLanes] = useState(2);
  const [nbLanes, setNbLanes] = useState(1);
  const [sbLanes, setSbLanes] = useState(1);
  // Dedicated turn lanes
  const [mainLeftLanes, setMainLeftLanes] = useState<0 | 1 | 2>(1);
  const [mainRightLanes, setMainRightLanes] = useState<0 | 1>(1);
  const [crossLeftLanes, setCrossLeftLanes] = useState<0 | 1 | 2>(1);
  const [crossRightLanes, setCrossRightLanes] = useState<0 | 1>(0);
  const [mainMedian, setMainMedian] = useState<'double_yellow' | 'twltl' | 'raised' | 'flex_lane'>('double_yellow');
  // Bike lanes
  const [bikeScope, setBikeScope] = useState<BikeScope>('all_legs');
  const [bikeGreen, setBikeGreen] = useState(true);
  const [bikeTreatment, setBikeTreatment] = useState<BikeTreatment>('keyhole_pocket');
  const [twoStageBikeBox, setTwoStageBikeBox] = useState(false);
  // Light rail or bus lanes running through intersection
  const [transitMode, setTransitMode] = useState<TransitThroughMode>('none');
  const [busRedPaint, setBusRedPaint] = useState(true);
  const [includeMedianBrtStation, setIncludeMedianBrtStation] = useState(false);
  const [lrtAxis, setLrtAxis] = useState<'ew' | 'ns'>('ew');
  // Pedestrian ADA & approach blocks
  const [rampType, setRampType] = useState<RampType>('perpendicular_dual');
  const [dwsColor, setDwsColor] = useState<DwsColor>('yellow');
  const [includeApproaches, setIncludeApproaches] = useState(true);
  const [intSpeed, setIntSpeed] = useState(35);

  // =========================================================================
  // 2. INTERSTATE BUILDER STATE
  // =========================================================================
  const [fwyEbLanes, setFwyEbLanes] = useState(3);
  const [fwyWbLanes, setFwyWbLanes] = useState(3);
  const [fwyExpressLane, setFwyExpressLane] = useState(true);
  const [fwyMedian, setFwyMedian] = useState<'jersey_barrier' | 'cable_barrier' | 'depressed_grass'>('jersey_barrier');
  const [fwyEntrance, setFwyEntrance] = useState<'none' | EntranceRampType>('metered_hov_bypass');
  const [fwyExit, setFwyExit] = useState<'none' | ExitRampType>('parallel_decel_1lane');
  const [fwyRampSide, setFwyRampSide] = useState<'bottom' | 'both'>('bottom');
  const [fwySpeed, setFwySpeed] = useState(70);

  // =========================================================================
  // 3. RURAL HIGHWAY BUILDER STATE
  // =========================================================================
  const [ruralDivided, setRuralDivided] = useState(false);
  const [ruralPassing, setRuralPassing] = useState<'none' | 'eb' | 'wb'>('eb');
  const [ruralShoulderFt, setRuralShoulderFt] = useState(6);
  const [ruralRumble, setRuralRumble] = useState(true);
  const [ruralCanyon, setRuralCanyon] = useState(false);
  const [ruralBridge, setRuralBridge] = useState(false);
  const [ruralTruckRamp, setRuralTruckRamp] = useState(false);
  const [ruralGuardrail, setRuralGuardrail] = useState(true);
  const [ruralSpeed, setRuralSpeed] = useState(55);

  // =========================================================================
  // SHARED PRINTOUT & SCALE SETTINGS
  // =========================================================================
  const [scaleMode, setScaleMode] = useState<ScaleMode>('fit_to_page');
  const [widthFt, setWidthFt] = useState(6);
  const [heightFt, setHeightFt] = useState(2);

  const buildIntersectionProject = (): { blocks: RoadBlock[]; title: string; subtitle: string } => {
    const hasBus = transitMode === 'bus_lane' || transitMode === 'both';
    const hasLrt = transitMode === 'light_rail' || transitMode === 'both';
    const mainBike = bikeScope === 'main_only' || bikeScope === 'all_legs';
    const crossBike = bikeScope === 'all_legs';

    if (intKind === 'roundabout') {
      const multiLane = Math.max(ebLanes, wbLanes) >= 2;
      const rbt = createDefaultBlock('roundabout', 180, 58);
      rbt.roundaboutLanes = multiLane ? 2 : 1;
      rbt.roundaboutDiameterFt = multiLane ? 78 : 60;
      rbt.length = multiLane ? 126 : 108;
      rbt.dwsColor = dwsColor;
      rbt.profile.speedLimit = Math.min(30, intSpeed);
      rbt.profile.top = makeSideSpec({ lanes: wbLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, curbAndGutter: true, sidewalkWidth: 6 });
      rbt.profile.bottom = makeSideSpec({ lanes: ebLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, curbAndGutter: true, sidewalkWidth: 6 });

      if (!includeApproaches) {
        return {
          blocks: [rbt],
          title: `Modern ${multiLane ? '2-Lane' : 'Single-Lane'} Roundabout`,
          subtitle: `MUTCD Ch. 3C Roundabout · ${ebLanes} EB / ${wbLanes} WB Approach Lanes`,
        };
      }

      const west = createDefaultBlock('urban_street', 56, 58);
      west.length = 74;
      west.driveways = [];
      west.profile.speedLimit = intSpeed;
      west.profile.medianType = 'raised';
      west.profile.medianWidth = 6;
      west.profile.top = makeSideSpec({ lanes: wbLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, busLane: hasBus, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });
      west.profile.bottom = makeSideSpec({ lanes: ebLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, busLane: hasBus, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });

      const east = createDefaultBlock('urban_street', 304, 58);
      east.length = 74;
      east.driveways = [];
      east.profile.speedLimit = intSpeed;
      east.profile.medianType = 'raised';
      east.profile.medianWidth = 6;
      east.profile.top = makeSideSpec({ lanes: wbLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, busLane: hasBus, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });
      east.profile.bottom = makeSideSpec({ lanes: ebLanes >= 2 ? 2 : 1, bikeLane: mainBike, bikeGreenPaint: bikeGreen, busLane: hasBus, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });

      return {
        blocks: [west, rbt, east],
        title: `Modern ${multiLane ? '2-Lane' : '1-Lane'} Roundabout Corridor`,
        subtitle: `MUTCD Ch. 3C Truck Apron, Splitter Islands & DWS`,
      };
    }

    // 4-Way or T-Intersection
    const isT = intKind === 't_south' || intKind === 't_north';
    const inter = createDefaultBlock(isT ? 'intersection_t' : 'intersection_4way', 180, 58);
    const maxMainSide = Math.max(ebLanes, wbLanes) + mainLeftLanes + mainRightLanes + (hasBus ? 1 : 0);
    inter.length = Math.max(114, Math.min(148, 92 + maxMainSide * 10));
    inter.rampType = rampType;
    inter.dwsColor = dwsColor;
    inter.lightRailAxis = lrtAxis;
    if (isT) {
      inter.tBranchSide = intKind === 't_north' ? 'north' : 'south';
    }

    const ewHasLrt = hasLrt && lrtAxis === 'ew';
    const nsHasLrt = hasLrt && lrtAxis === 'ns';
    const effMainMedian: MedianType = ewHasLrt ? 'light_rail' : mainMedian;
    const effMainMedW = ewHasLrt ? 14 : mainMedian === 'double_yellow' ? 0 : mainMedian === 'raised' ? 6 : 12;

    inter.profile.speedLimit = intSpeed;
    inter.profile.medianType = effMainMedian;
    inter.profile.medianWidth = effMainMedW;
    inter.profile.lightRail = ewHasLrt;
    inter.profile.lightRailDynamicEnvelope = true;
    inter.profile.top = makeSideSpec({
      lanes: wbLanes,
      busLane: hasBus,
      busRedPaint,
      bikeLane: mainBike,
      bikeGreenPaint: bikeGreen,
      curbAndGutter: true,
      sidewalkWidth: 6,
    });
    inter.profile.bottom = makeSideSpec({
      lanes: ebLanes,
      busLane: hasBus,
      busRedPaint,
      bikeLane: mainBike,
      bikeGreenPaint: bikeGreen,
      curbAndGutter: true,
      sidewalkWidth: 6,
    });

    const mkLeg = (
      enabled: boolean,
      lanesIn: number,
      lanesOut: number,
      leftL: number,
      rightL: number,
      hasBk: boolean,
      hasBs: boolean,
      hasRail: boolean,
      medType: MedianType,
      medW: number,
    ): IntersectionLegConfig => ({
      enabled,
      lanesIn,
      lanesOut,
      leftTurnLanes: enabled ? leftL : 0,
      rightTurnLanes: enabled ? rightL : 0,
      busLane: enabled && hasBs,
      busRedPaint,
      bikeLane: enabled && hasBk,
      bikeGreenPaint: bikeGreen,
      bikeTreatment: enabled && hasBk ? bikeTreatment : 'none',
      twoStageBikeBox: enabled && hasBk && twoStageBikeBox,
      medianType: medType,
      medianWidth: medW,
      crosswalkStyle: 'continental',
      hasCrosswalk: true,
      sidewalkWidth: 6,
      multipurposeTrail: false,
      curbRadiusFt: 16,
      lightRail: enabled && hasRail,
    });

    // West leg: inbound = Eastbound (ebLanes), outbound = Westbound (wbLanes)
    // East leg: inbound = Westbound (wbLanes), outbound = Eastbound (ebLanes)
    // South leg: inbound = Northbound (nbLanes), outbound = Southbound (sbLanes)
    // North leg: inbound = Southbound (sbLanes), outbound = Northbound (nbLanes)
    const northEnabled = !isT || intKind === 't_north';
    const southEnabled = !isT || intKind === 't_south';

    inter.legs = {
      west: mkLeg(
        true,
        ebLanes,
        wbLanes,
        isT && intKind === 't_south' ? 0 : mainLeftLanes,
        mainRightLanes,
        mainBike,
        hasBus,
        ewHasLrt,
        effMainMedian,
        effMainMedW,
      ),
      east: mkLeg(
        true,
        wbLanes,
        ebLanes,
        isT && intKind === 't_north' ? 0 : mainLeftLanes,
        mainRightLanes,
        mainBike,
        hasBus,
        ewHasLrt,
        effMainMedian,
        effMainMedW,
      ),
      north: mkLeg(
        northEnabled,
        sbLanes,
        nbLanes,
        crossLeftLanes,
        crossRightLanes,
        crossBike,
        false,
        nsHasLrt,
        nsHasLrt ? 'light_rail' : 'double_yellow',
        nsHasLrt ? 14 : 0,
      ),
      south: mkLeg(
        southEnabled,
        nbLanes,
        sbLanes,
        crossLeftLanes,
        crossRightLanes,
        crossBike,
        false,
        nsHasLrt,
        nsHasLrt ? 'light_rail' : 'double_yellow',
        nsHasLrt ? 14 : 0,
      ),
    };

    const blocks: RoadBlock[] = [];
    if (includeApproaches) {
      if (hasBus && includeMedianBrtStation && !ewHasLrt) {
        const brt = createDefaultBlock('median_bus_station', 52, 58);
        brt.length = 110;
        brt.stationCrossoverMode = 'bus_crossover';
        brt.profile.top = makeSideSpec({ lanes: wbLanes, busLane: true, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });
        brt.profile.bottom = makeSideSpec({ lanes: ebLanes, busLane: true, busRedPaint, curbAndGutter: true, sidewalkWidth: 6 });
        blocks.push(brt);
      } else {
        const appW = createDefaultBlock('urban_street', 54, 58);
        appW.length = 78;
        appW.label = 'West Approach';
        appW.driveways = [];
        appW.profile = {
          ...inter.profile,
          top: { ...inter.profile.top },
          bottom: { ...inter.profile.bottom },
        };
        blocks.push(appW);
      }

      blocks.push(inter);

      const appE = createDefaultBlock('urban_street', 306, 58);
      appE.length = 78;
      appE.label = 'East Approach';
      appE.driveways = [];
      appE.profile = {
        ...inter.profile,
        top: { ...inter.profile.top },
        bottom: { ...inter.profile.bottom },
      };
      blocks.push(appE);
    } else {
      blocks.push(inter);
    }

    const transitDesc =
      transitMode === 'both'
        ? ' · TRAX LRT + Red Bus Lanes'
        : transitMode === 'light_rail'
          ? ` · Center TRAX LRT (${lrtAxis.toUpperCase()})`
          : transitMode === 'bus_lane'
            ? ' · Dedicated Bus Lanes'
            : '';
    const bikeDesc = bikeScope !== 'none' ? ` · ${bikeGreen ? 'Green ' : ''}Bike Lanes` : '';

    return {
      blocks,
      title: isT ? 'Custom Signalized T-Intersection' : 'Custom 4-Way Signalized Intersection',
      subtitle: `${ebLanes} EB / ${wbLanes} WB & ${nbLanes} NB / ${sbLanes} SB Travel Lanes${bikeDesc}${transitDesc}`,
    };
  };

  const buildInterstateProject = (): { blocks: RoadBlock[]; title: string; subtitle: string } => {
    const blocks: RoadBlock[] = [];
    const mkFreewaySide = (lanes: number, dotted: boolean) =>
      makeSideSpec({
        lanes,
        hovLane: fwyExpressLane,
        hovType: dotted ? 'express_dotted_access' : 'buffer_double_white',
        shoulderWidth: 10,
        rumbleStrips: true,
        curbAndGutter: false,
        sidewalkWidth: 0,
      });

    if (fwyEntrance !== 'none') {
      const en = createDefaultBlock('entrance_ramp', 80, 60, {
        entranceRampDesign: fwyEntrance,
        rampSide: fwyRampSide,
      });
      en.length = 104;
      en.profile.speedLimit = fwySpeed;
      en.profile.medianType = fwyMedian;
      en.profile.medianWidth = fwyMedian === 'depressed_grass' ? 16 : fwyMedian === 'cable_barrier' ? 16 : 4;
      en.profile.top = mkFreewaySide(fwyWbLanes, true);
      en.profile.bottom = mkFreewaySide(fwyEbLanes, true);
      blocks.push(en);
    }

    if (blocks.length === 0 || (fwyEntrance === 'none' && fwyExit === 'none')) {
      const ml = createDefaultBlock('interstate', 175, 60);
      ml.length = 110;
      ml.profile.speedLimit = fwySpeed;
      ml.profile.medianType = fwyMedian;
      ml.profile.medianWidth = fwyMedian === 'depressed_grass' ? 14 : fwyMedian === 'cable_barrier' ? 8 : 4;
      ml.profile.top = mkFreewaySide(fwyWbLanes, false);
      ml.profile.bottom = mkFreewaySide(fwyEbLanes, false);
      blocks.push(ml);
    }

    if (fwyExit !== 'none') {
      const ex = createDefaultBlock('exit_ramp', 240, 60, {
        exitRampDesign: fwyExit,
        rampSide: fwyRampSide,
      });
      ex.length = 104;
      ex.profile.speedLimit = fwySpeed;
      ex.profile.medianType = fwyMedian;
      ex.profile.medianWidth = fwyMedian === 'depressed_grass' ? 14 : fwyMedian === 'cable_barrier' ? 8 : 4;
      ex.profile.top = mkFreewaySide(fwyWbLanes, true);
      ex.profile.bottom = mkFreewaySide(fwyEbLanes, true);
      blocks.push(ex);
    }

    return {
      blocks,
      title: `Custom Interstate Freeway (${fwyEbLanes} EB / ${fwyWbLanes} WB${fwyExpressLane ? ' + Express' : ''})`,
      subtitle: `${fwySpeed} mph AASHTO Green Book Ch. 10 Freeway Corridor`,
    };
  };

  const buildRuralProject = (): { blocks: RoadBlock[]; title: string; subtitle: string } => {
    const blocks: RoadBlock[] = [];
    const baseLanes = ruralDivided ? 2 : 1;
    const medType: MedianType = ruralDivided ? 'cable_barrier' : 'double_yellow';
    const medW = ruralDivided ? 10 : 0;

    const applyRuralProfile = (b: RoadBlock, ebExtra = 0, wbExtra = 0) => {
      b.profile.speedLimit = ruralSpeed;
      b.profile.medianType = ebExtra > 0 ? 'passing_eb' : wbExtra > 0 ? 'passing_wb' : medType;
      b.profile.medianWidth = medW;
      b.profile.centerlineRumbleStrips = ruralRumble && !ruralDivided;
      b.profile.top = makeSideSpec({
        lanes: baseLanes + wbExtra,
        shoulderWidth: ruralShoulderFt,
        rumbleStrips: ruralRumble,
        barrierType: ruralGuardrail && b.type !== 'bridge_river' && b.type !== 'canyon_road' ? 'none' : 'none',
        curbAndGutter: false,
        sidewalkWidth: 0,
      });
      b.profile.bottom = makeSideSpec({
        lanes: baseLanes + ebExtra,
        shoulderWidth: ruralShoulderFt,
        rumbleStrips: ruralRumble,
        curbAndGutter: false,
        sidewalkWidth: 0,
      });
    };

    if (ruralCanyon) {
      const cyn = createDefaultBlock('canyon_road', 62, 56);
      cyn.length = 108;
      cyn.canyonBarrierType = ruralGuardrail ? 'guardrail' : 'none';
      applyRuralProfile(cyn);
      blocks.push(cyn);
    } else {
      const r1 = createDefaultBlock('rural_highway', 62, 56);
      r1.length = 80;
      applyRuralProfile(r1);
      if (ruralGuardrail) r1.profile.bottom.barrierType = 'guardrail';
      blocks.push(r1);
    }

    if (ruralPassing !== 'none') {
      const pass = createDefaultBlock('rural_passing_lane', 175, 56);
      pass.length = 92;
      pass.passingDirection = ruralPassing;
      applyRuralProfile(pass, ruralPassing === 'eb' ? 1 : 0, ruralPassing === 'wb' ? 1 : 0);
      blocks.push(pass);
    }

    if (ruralBridge) {
      const brg = createDefaultBlock('bridge_river', 280, 56);
      brg.length = 98;
      brg.bridgeGuardrailApproach = ruralGuardrail;
      applyRuralProfile(brg);
      if (ruralDivided) {
        brg.profile.medianType = 'jersey_barrier';
        brg.profile.medianWidth = 6;
      }
      blocks.push(brg);
    }

    if (ruralTruckRamp) {
      const rtr = createDefaultBlock('runaway_truck_ramp', 390, 56);
      rtr.length = 112;
      applyRuralProfile(rtr, 1, 0);
      blocks.push(rtr);
    } else if (!ruralBridge && ruralPassing !== 'none') {
      const r2 = createDefaultBlock('rural_highway', 290, 56);
      r2.length = 80;
      applyRuralProfile(r2);
      blocks.push(r2);
    }

    return {
      blocks,
      title: ruralCanyon
        ? 'Custom Utah Canyon & Rural Highway Corridor'
        : `Custom ${ruralDivided ? '4-Lane Divided' : '2-Lane'} Rural Highway`,
      subtitle: `${ruralSpeed} mph · ${ruralShoulderFt}' Paved Shoulders${ruralRumble ? ' + Milled Rumble Strips' : ''}`,
    };
  };

  const handleGenerate = () => {
    const built =
      builderTab === 'intersection'
        ? buildIntersectionProject()
        : builderTab === 'interstate'
          ? buildInterstateProject()
          : buildRuralProject();

    const conns = [];
    for (let i = 0; i < built.blocks.length - 1; i++) {
      const c = createConnection(built.blocks[i], 'east', built.blocks[i + 1], 'west');
      if (c) conns.push(c);
    }
    const rec = reconcileConnections(built.blocks, conns);

    onApply({
      version: 1,
      sheet: defaultSheetSettings({
        title: built.title,
        subtitle: built.subtitle,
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
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="wizard-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Wand2 size={16} color="var(--accent)" />
            Guided Roadway &amp; Intersection Builder
          </h2>
          <button type="button" className="btn icon-only" onClick={onClose} aria-label="Close wizard">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {/* Top-level Builder Category Switcher */}
          <div className="segmented full" role="tablist" aria-label="Builder type">
            <button
              id="wiz-tab-intersection"
              type="button"
              role="tab"
              aria-selected={builderTab === 'intersection'}
              className={builderTab === 'intersection' ? 'active' : ''}
              onClick={() => setBuilderTab('intersection')}
            >
              <GitFork size={12} /> Intersection Builder
            </button>
            <button
              id="wiz-tab-interstate"
              type="button"
              role="tab"
              aria-selected={builderTab === 'interstate'}
              className={builderTab === 'interstate' ? 'active' : ''}
              onClick={() => setBuilderTab('interstate')}
            >
              <Compass size={12} /> Interstate Builder
            </button>
            <button
              id="wiz-tab-rural"
              type="button"
              role="tab"
              aria-selected={builderTab === 'rural_highway'}
              className={builderTab === 'rural_highway' ? 'active' : ''}
              onClick={() => setBuilderTab('rural_highway')}
            >
              <Mountain size={12} /> Rural Highway Builder
            </button>
          </div>

          {/* ============================================================== */}
          {/* INTERSECTION BUILDER */}
          {/* ============================================================== */}
          {builderTab === 'intersection' && (
            <>
              <div className="insp-section">
                <div className="insp-section-title">1. Intersection Configuration</div>
                <div className="insp-grid-2">
                  {(
                    [
                      ['4way', '4-Way Signalized', 'Orthogonal 4-leg urban intersection'],
                      ['t_south', 'T-Intersection (South Stem)', '3-leg junction branching south'],
                      ['t_north', 'T-Intersection (North Stem)', '3-leg junction branching north'],
                      ['roundabout', 'Modern Roundabout', 'MUTCD Ch. 3C circulatory island'],
                    ] as const
                  ).map(([id, title, desc]) => (
                    <button
                      key={id}
                      type="button"
                      className={`export-option ${intKind === id ? 'selected' : ''}`}
                      style={{ padding: '7px 10px' }}
                      onClick={() => setIntKind(id)}
                    >
                      <div>
                        <div className="export-option-title" style={{ fontSize: 12 }}>{title}</div>
                        <div className="export-option-desc" style={{ fontSize: 10.5 }}>{desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-section-title">2. Through Travel Lanes (Both Directions)</div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wiz-eb-lanes">Main St — Eastbound Travel Lanes</label>
                    <select id="wiz-eb-lanes" className="insp-select" value={ebLanes} onChange={(e) => setEbLanes(Number(e.target.value))}>
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>{n} {n === 1 ? 'lane' : 'lanes'} EB</option>
                      ))}
                    </select>
                  </div>
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wiz-wb-lanes">Main St — Westbound Travel Lanes</label>
                    <select id="wiz-wb-lanes" className="insp-select" value={wbLanes} onChange={(e) => setWbLanes(Number(e.target.value))}>
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>{n} {n === 1 ? 'lane' : 'lanes'} WB</option>
                      ))}
                    </select>
                  </div>
                  {intKind !== 'roundabout' && (
                    <>
                      <div className="insp-field">
                        <label className="insp-label" htmlFor="wiz-nb-lanes">Cross St — Northbound Travel Lanes</label>
                        <select id="wiz-nb-lanes" className="insp-select" value={nbLanes} onChange={(e) => setNbLanes(Number(e.target.value))}>
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>{n} {n === 1 ? 'lane' : 'lanes'} NB</option>
                          ))}
                        </select>
                      </div>
                      <div className="insp-field">
                        <label className="insp-label" htmlFor="wiz-sb-lanes">Cross St — Southbound Travel Lanes</label>
                        <select id="wiz-sb-lanes" className="insp-select" value={sbLanes} onChange={(e) => setSbLanes(Number(e.target.value))}>
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>{n} {n === 1 ? 'lane' : 'lanes'} SB</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {intKind !== 'roundabout' && (
                <div className="insp-section">
                  <div className="insp-section-title">3. Dedicated Turn Lanes &amp; Median</div>
                  <div className="insp-grid-2">
                    <div className="insp-field">
                      <label className="insp-label" htmlFor="wiz-main-left">Main St Left-Turn Lanes</label>
                      <select
                        id="wiz-main-left"
                        className="insp-select"
                        value={mainLeftLanes}
                        onChange={(e) => setMainLeftLanes(Number(e.target.value) as 0 | 1 | 2)}
                      >
                        <option value={0}>0 (None)</option>
                        <option value={1}>1 Left-Turn Pocket</option>
                        <option value={2}>2 Dual Left-Turn Lanes</option>
                      </select>
                    </div>
                    <div className="insp-field">
                      <label className="insp-label" htmlFor="wiz-main-right">Main St Right-Turn Lanes</label>
                      <select
                        id="wiz-main-right"
                        className="insp-select"
                        value={mainRightLanes}
                        onChange={(e) => setMainRightLanes(Number(e.target.value) as 0 | 1)}
                      >
                        <option value={0}>0 (Shared Right)</option>
                        <option value={1}>1 Dedicated Right Pocket</option>
                      </select>
                    </div>
                    <div className="insp-field">
                      <label className="insp-label" htmlFor="wiz-cross-left">Cross St Left-Turn Lanes</label>
                      <select
                        id="wiz-cross-left"
                        className="insp-select"
                        value={crossLeftLanes}
                        onChange={(e) => setCrossLeftLanes(Number(e.target.value) as 0 | 1 | 2)}
                      >
                        <option value={0}>0 (None)</option>
                        <option value={1}>1 Left-Turn Pocket</option>
                        <option value={2}>2 Dual Left-Turn Lanes</option>
                      </select>
                    </div>
                    <div className="insp-field">
                      <label className="insp-label" htmlFor="wiz-cross-right">Cross St Right-Turn Lanes</label>
                      <select
                        id="wiz-cross-right"
                        className="insp-select"
                        value={crossRightLanes}
                        onChange={(e) => setCrossRightLanes(Number(e.target.value) as 0 | 1)}
                      >
                        <option value={0}>0 (Shared Right)</option>
                        <option value={1}>1 Dedicated Right Pocket</option>
                      </select>
                    </div>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Main Street Median Treatment</span>
                    <select
                      className="insp-select"
                      style={{ width: 200 }}
                      value={mainMedian}
                      onChange={(e) => setMainMedian(e.target.value as typeof mainMedian)}
                    >
                      <option value="double_yellow">Double Yellow Centerline</option>
                      <option value="twltl">Center Two-Way Left-Turn (TWLTL)</option>
                      <option value="raised">Raised Curbed Median Island</option>
                      <option value="flex_lane">UDOT Reversible Flex Lane</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="insp-section">
                <div className="insp-section-title">4. Bike Lanes &amp; Transit (Light Rail / Bus Lanes)</div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wiz-bike-scope">Bike Lanes</label>
                    <select
                      id="wiz-bike-scope"
                      className="insp-select"
                      value={bikeScope}
                      onChange={(e) => setBikeScope(e.target.value as BikeScope)}
                    >
                      <option value="none">No Bike Lanes</option>
                      <option value="main_only">Main Street Only (EB &amp; WB)</option>
                      <option value="all_legs">All Approaches (Main &amp; Cross)</option>
                    </select>
                  </div>
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wiz-transit-mode">Light Rail or Bus Lane Through It</label>
                    <select
                      id="wiz-transit-mode"
                      className="insp-select"
                      value={transitMode}
                      onChange={(e) => setTransitMode(e.target.value as TransitThroughMode)}
                    >
                      <option value="none">No Dedicated Transit</option>
                      <option value="bus_lane">Bus Lane Running Through</option>
                      <option value="light_rail">Light Rail (TRAX LRT) Through</option>
                      <option value="both">Both Light Rail + Bus Lanes</option>
                    </select>
                  </div>
                </div>

                {bikeScope !== 'none' && (
                  <div className="insp-grid-2">
                    <label className="toggle-row">
                      <span className="insp-label">Paint Bike Lanes Green</span>
                      <input type="checkbox" checked={bikeGreen} onChange={(e) => setBikeGreen(e.target.checked)} />
                    </label>
                    {intKind !== 'roundabout' && (
                      <div className="insp-field">
                        <select
                          aria-label="Bike intersection treatment"
                          className="insp-select"
                          value={bikeTreatment}
                          onChange={(e) => setBikeTreatment(e.target.value as BikeTreatment)}
                        >
                          <option value="keyhole_pocket">Keyhole Bike Pocket</option>
                          <option value="mixing_zone">Dashed Bike Mixing Zone</option>
                        </select>
                      </div>
                    )}
                    {intKind !== 'roundabout' && (
                      <label className="toggle-row">
                        <span className="insp-label">Two-Stage Turn Bike Box</span>
                        <input type="checkbox" checked={twoStageBikeBox} onChange={(e) => setTwoStageBikeBox(e.target.checked)} />
                      </label>
                    )}
                  </div>
                )}

                {(transitMode === 'bus_lane' || transitMode === 'both') && (
                  <div className="insp-grid-2">
                    <label className="toggle-row">
                      <span className="insp-label">Paint Bus Lanes Red</span>
                      <input type="checkbox" checked={busRedPaint} onChange={(e) => setBusRedPaint(e.target.checked)} />
                    </label>
                    {transitMode === 'bus_lane' && intKind !== 'roundabout' && (
                      <label className="toggle-row">
                        <span className="insp-label">Include Median BRT Station</span>
                        <input
                          type="checkbox"
                          checked={includeMedianBrtStation}
                          onChange={(e) => {
                            setIncludeMedianBrtStation(e.target.checked);
                            if (e.target.checked) setIncludeApproaches(true);
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}

                {(transitMode === 'light_rail' || transitMode === 'both') && intKind !== 'roundabout' && (
                  <div className="insp-row">
                    <span className="insp-label">Light Rail Alignment</span>
                    <select
                      className="insp-select"
                      style={{ width: 210 }}
                      value={lrtAxis}
                      onChange={(e) => setLrtAxis(e.target.value as 'ew' | 'ns')}
                    >
                      <option value="ew">Main Street (East–West Center LRT)</option>
                      <option value="ns">Cross Street (North–South Center LRT)</option>
                    </select>
                  </div>
                )}

                <div className="insp-grid-2">
                  <label className="toggle-row">
                    <span className="insp-label">Include Approach Street Blocks</span>
                    <input type="checkbox" checked={includeApproaches} onChange={(e) => setIncludeApproaches(e.target.checked)} />
                  </label>
                  <div className="insp-row">
                    <span className="insp-label">ADA Ramps / DWS</span>
                    <select
                      className="insp-select"
                      style={{ width: 135 }}
                      value={`${rampType}:${dwsColor}`}
                      onChange={(e) => {
                        const [rt, dc] = e.target.value.split(':') as [RampType, DwsColor];
                        setRampType(rt);
                        setDwsColor(dc);
                      }}
                    >
                      <option value="perpendicular_dual:yellow">Dual Ramps (Yellow)</option>
                      <option value="diagonal_apex:yellow">Apex Ramp (Yellow)</option>
                      <option value="perpendicular_dual:charcoal">Dual Ramps (Charcoal)</option>
                    </select>
                  </div>
                </div>
                <div className="insp-row">
                  <span className="insp-label">Posted Speed Limit</span>
                  <select className="insp-select" style={{ width: 110 }} value={intSpeed} onChange={(e) => setIntSpeed(Number(e.target.value))}>
                    {[25, 30, 35, 40, 45, 50].map((s) => (
                      <option key={s} value={s}>{s} mph</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* INTERSTATE BUILDER */}
          {/* ============================================================== */}
          {builderTab === 'interstate' && (
            <>
              <div className="insp-section">
                <div className="insp-section-title">1. Mainline Lanes &amp; Express / Median</div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label">Eastbound GP Lanes</label>
                    <select className="insp-select" value={fwyEbLanes} onChange={(e) => setFwyEbLanes(Number(e.target.value))}>
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n} GP lanes EB</option>
                      ))}
                    </select>
                  </div>
                  <div className="insp-field">
                    <label className="insp-label">Westbound GP Lanes</label>
                    <select className="insp-select" value={fwyWbLanes} onChange={(e) => setFwyWbLanes(Number(e.target.value))}>
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n} GP lanes WB</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="insp-grid-2">
                  <label className="toggle-row">
                    <span className="insp-label">HOV / UDOT Express Lanes</span>
                    <input type="checkbox" checked={fwyExpressLane} onChange={(e) => setFwyExpressLane(e.target.checked)} />
                  </label>
                  <div className="insp-field">
                    <select className="insp-select" value={fwyMedian} onChange={(e) => setFwyMedian(e.target.value as typeof fwyMedian)}>
                      <option value="jersey_barrier">Concrete Jersey Barrier</option>
                      <option value="cable_barrier">High-Tension Cable Median</option>
                      <option value="depressed_grass">Depressed Grass Median</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-section-title">2. Entrance &amp; Exit Ramp Types (Green Book Ch. 10)</div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label">Entrance (On-Ramp)</label>
                    <select className="insp-select" value={fwyEntrance} onChange={(e) => setFwyEntrance(e.target.value as typeof fwyEntrance)}>
                      <option value="none">None (Mainline Only)</option>
                      <option value="metered_hov_bypass">UDOT Metered + HOV Bypass</option>
                      <option value="parallel_accel_1lane">1-Lane Parallel Accel</option>
                      <option value="tapered_1lane">1-Lane Tapered Merge</option>
                      <option value="lane_add_1lane">1-Lane Continuous Lane-Add</option>
                      <option value="loop_entrance">Cloverleaf Loop Entrance</option>
                    </select>
                  </div>
                  <div className="insp-field">
                    <label className="insp-label">Exit (Off-Ramp)</label>
                    <select className="insp-select" value={fwyExit} onChange={(e) => setFwyExit(e.target.value as typeof fwyExit)}>
                      <option value="none">None (Mainline Only)</option>
                      <option value="parallel_decel_1lane">1-Lane Parallel Decel</option>
                      <option value="lane_drop_1lane">Mandatory EXIT ONLY Drop</option>
                      <option value="two_lane_optional">2-Lane Optional Exit</option>
                      <option value="two_lane_drop">2-Lane Major Fork Split</option>
                      <option value="cd_split">Barrier C-D Road Split</option>
                      <option value="loop_exit">Cloverleaf Loop Exit</option>
                    </select>
                  </div>
                </div>
                <div className="insp-grid-2">
                  <div className="insp-row">
                    <span className="insp-label">Ramps On</span>
                    <select className="insp-select" style={{ width: 145 }} value={fwyRampSide} onChange={(e) => setFwyRampSide(e.target.value as 'bottom' | 'both')}>
                      <option value="bottom">Eastbound Side</option>
                      <option value="both">Both Sides (EB &amp; WB)</option>
                    </select>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Freeway Speed</span>
                    <select className="insp-select" style={{ width: 110 }} value={fwySpeed} onChange={(e) => setFwySpeed(Number(e.target.value))}>
                      {[60, 65, 70, 75, 80].map((s) => (
                        <option key={s} value={s}>{s} mph</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* RURAL HIGHWAY BUILDER */}
          {/* ============================================================== */}
          {builderTab === 'rural_highway' && (
            <>
              <div className="insp-section">
                <div className="insp-section-title">1. Rural Cross-Section, Passing Lane &amp; Shoulders</div>
                <div className="insp-grid-2">
                  <div className="insp-field">
                    <label className="insp-label">Highway Configuration</label>
                    <select className="insp-select" value={ruralDivided ? '4lane' : '2lane'} onChange={(e) => setRuralDivided(e.target.value === '4lane')}>
                      <option value="2lane">2-Lane Undivided Highway</option>
                      <option value="4lane">4-Lane Divided Expressway</option>
                    </select>
                  </div>
                  <div className="insp-field">
                    <label className="insp-label">Passing / Climbing Lane</label>
                    <select className="insp-select" value={ruralPassing} onChange={(e) => setRuralPassing(e.target.value as typeof ruralPassing)}>
                      <option value="none">No Passing Zone Block</option>
                      <option value="eb">Eastbound Passing Lane (2+1)</option>
                      <option value="wb">Westbound Passing Lane (2+1)</option>
                    </select>
                  </div>
                </div>
                <div className="insp-grid-2">
                  <div className="insp-row">
                    <span className="insp-label">Paved Shoulder</span>
                    <select className="insp-select" style={{ width: 105 }} value={ruralShoulderFt} onChange={(e) => setRuralShoulderFt(Number(e.target.value))}>
                      <option value={4}>4 ft</option>
                      <option value={6}>6 ft</option>
                      <option value={8}>8 ft</option>
                      <option value={10}>10 ft</option>
                    </select>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Design Speed</span>
                    <select className="insp-select" style={{ width: 105 }} value={ruralSpeed} onChange={(e) => setRuralSpeed(Number(e.target.value))}>
                      {[45, 50, 55, 60, 65].map((s) => (
                        <option key={s} value={s}>{s} mph</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-section-title">2. Canyon, River Bridge, Escape Ramp &amp; Safety</div>
                <div className="insp-grid-2">
                  <label className="toggle-row">
                    <span className="insp-label">Winding Canyon S-Curve</span>
                    <input type="checkbox" checked={ruralCanyon} onChange={(e) => setRuralCanyon(e.target.checked)} />
                  </label>
                  <label className="toggle-row">
                    <span className="insp-label">River Crossing Bridge</span>
                    <input type="checkbox" checked={ruralBridge} onChange={(e) => setRuralBridge(e.target.checked)} />
                  </label>
                  <label className="toggle-row">
                    <span className="insp-label">Runaway Truck Ramp</span>
                    <input type="checkbox" checked={ruralTruckRamp} onChange={(e) => setRuralTruckRamp(e.target.checked)} />
                  </label>
                  <label className="toggle-row">
                    <span className="insp-label">Milled Rumble Strips</span>
                    <input type="checkbox" checked={ruralRumble} onChange={(e) => setRuralRumble(e.target.checked)} />
                  </label>
                  <label className="toggle-row">
                    <span className="insp-label">W-Beam Guardrail</span>
                    <input type="checkbox" checked={ruralGuardrail} onChange={(e) => setRuralGuardrail(e.target.checked)} />
                  </label>
                </div>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* SHARED PRINTOUT SIZE & SCALE */}
          {/* ============================================================== */}
          <div className="insp-section">
            <div className="insp-section-title">
              <span>Printout Size &amp; Scale Mode</span>
              <span style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className="btn compact"
                  style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                  onClick={() => {
                    setWidthFt(6);
                    setHeightFt(2);
                  }}
                >
                  6&apos; × 2&apos; Corridor
                </button>
                <button
                  type="button"
                  className="btn compact"
                  style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                  onClick={() => {
                    setWidthFt(4);
                    setHeightFt(4);
                  }}
                >
                  4&apos; × 4&apos; Intersection
                </button>
              </span>
            </div>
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
            Generate Diagram
          </button>
        </div>
      </div>
    </div>
  );
}
